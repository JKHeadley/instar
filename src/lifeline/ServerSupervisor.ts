/**
 * Server Supervisor — manages the full Instar server as a child process.
 *
 * Starts, monitors, and auto-restarts the server. Reports health status
 * back to the lifeline so it can inform users via Telegram.
 *
 * The supervisor spawns the server in a tmux session (same as `instar server start`)
 * and monitors it via health checks.
 *
 * RESTART ARCHITECTURE (v0.9.63):
 * The server NEVER restarts itself. When the AutoUpdater installs an update,
 * it writes a `restart-requested.json` flag. The supervisor detects this flag
 * during its health check polling and performs a graceful restart. This eliminates
 * the entire category of self-restart bugs (PATH mismatch, launchd confusion,
 * binary resolution failures, restart loops).
 */

import { meteredKeyTmuxArgs } from '../core/meteredAnthropicKey.js';
import { removeActiveRestartRequestFile } from '../core/restartRequestFile.js';
import { describeRestartRequester, recordRestartRequest } from '../core/restartRequestAttribution.js';
import { markRestartAdmissionTimeout, restartAdmissionTimedOut } from '../core/plannedRestartAdmissionTimeout.js';
import { BOOT_STATE_HEADER } from '../server/BootReadiness.js';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { detectTmuxPath } from '../core/Config.js';
import { SlowRetrySentinelEscalation } from './SlowRetrySentinelEscalation.js';
import { SleepWakeDetector } from '../core/SleepWakeDetector.js';
import { cpuLoadRatio, DEFAULT_MAX_LOAD_RATIO } from '../core/cpuStarvation.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { resolveNpmInvocation } from '../utils/npmInvocation.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
// Cross-process reader for the in-flight-sync-op marker mirror file (amplifier #2,
// spec §A.5). Dependency-light (fs+path only) so the lifeline process never loads
// the server module graph — the in-memory marker singleton is dead across the
// process boundary, so the supervisor reads the file the server's SessionManager
// mirrors on every depth transition.
import { defaultInflightMarkerReader } from '../core/InFlightSyncOpMarker.js';
import { markPlannedRestartDeferred, plannedRestartVerifyState, recentlyRequestedPlannedRestart } from '../core/PlannedRestartVerifyGuard.js';
// threadline-machine-local-pairing-policy item 6: the single synchronous, fail-closed
// "restricted" predicate, usable from the lifeline without the server.
import { isHostRestricted, POLICY_CAPABILITY } from '../threadline/MachineLocalPairingPolicy.js';

/**
 * A security-class incident: the supervisor is holding the server stopped because this host is
 * restricted by its machine-local pairing policy and the build that would run (or be restored)
 * does not declare the `machine-local-pairing-policy` capability. Emitted as `policyHold`.
 */
export interface PairingPolicyHoldIncident {
  severity: 'security';
  kind: 'machine-pairing-policy-hold';
  /** `restore`: shadow-install.previous was not promoted. `spawn`: the build to run was not started. */
  stage: 'restore' | 'spawn';
  /** The package.json the decision was read from. */
  buildPackageJson: string;
  /** Its declared version, or null when unreadable. */
  buildVersion: string | null;
  at: string;
  /** Plain words for the operator. */
  message: string;
}

/** macOS's own program for starting another one under a given processor policy. */
const TASKPOLICY = '/usr/sbin/taskpolicy';

/** Size cap for the appended server stderr crash log (see start()). */
const SERVER_STDERR_MAX_BYTES = 4 * 1024 * 1024;
/** Bytes retained from the end of the crash log when the cap trims it. */
const SERVER_STDERR_KEEP_BYTES = 512 * 1024;

/** Execute a shell command safely, returning stdout. */
function shellExec(cmd: string, timeout = 5000): string {
  const shell = process.env.SHELL || '/bin/zsh';
  return spawnSync(shell, ['-c', cmd], { encoding: 'utf-8', timeout }).stdout ?? '';
}

export interface SupervisorEvents {
  serverUp: [];
  serverDown: [reason: string];
  serverRestarting: [attempt: number];
  circuitBroken: [totalFailures: number, lastCrashOutput: string];
  debugRestartRequested: [request: { fixDescription: string; requestedBy: string }];
  debugRestartSkipped: [info: { fixDescription: string; reason: string }];
  /** Emitted when the server recovers after a planned update restart.
   *  The lifeline should self-restart to pick up new code from the shadow install. */
  updateApplied: [targetVersion: string];
}

// ── F-6: Remediator ↔ ServerSupervisor handshake ─────────────────────
//
// Per v2 spec §A15 (partial-upgrade window) + v3 §3 (state-file taxonomy:
// `.instar/state/supervisor-handshake.json` and `restart-requested.json`
// extended with HMAC). The Remediator signs a `restart-requested` request
// with the capability-context leaf key from F-1 RemediationKeyVault; the
// supervisor verifies the HMAC before honouring the request and notifies
// the Remediator once the restart cycle completes (so the attempt state
// machine can advance to verify-phase).

/**
 * The signed payload a Remediator sends to the supervisor to request a
 * planned restart. The HMAC covers the canonical serialization of
 * `{requestId, runbookId, attemptId, blastRadius, requestedAt, monotonicTs,
 * handshakeVersion}` using the Remediator's per-call capability leaf key
 * (RemediationKeyVault.deriveLeafKey('capability', runbookId)).
 */
export interface RestartRequestedPayload {
  requestId: string;
  runbookId: string;
  attemptId: string;
  blastRadius: 'process' | 'machine' | 'fleet';
  /** Wall-clock ms (Date.now()). Used for staleness rejection. */
  requestedAt: number;
  /** `process.hrtime.bigint()` at request issuance. Informational. */
  monotonicTs: bigint;
  /** Handshake protocol version the Remediator is speaking. */
  handshakeVersion: number;
  /** HMAC-SHA256 over canonical payload using the Remediator's capability leaf. */
  hmac: Buffer;
}

/** Reply the supervisor returns from `handleRestartRequested`. */
export interface RestartRequestedReply {
  requestId: string;
  accepted: boolean;
  /** Machine-readable reason code, e.g. `'accepted'`, `'invalid-hmac'`,
   *  `'stale'`, `'blast-radius-out-of-scope'`, `'handshake-version-mismatch'`. */
  reason: string;
  /** Supervisor's handshake protocol version (informational). */
  supervisorHandshakeVersion: number;
  /** Supervisor's build id (informational; A15 lag check). */
  supervisorBuildId: string;
}

// ── W-2: supervisor-preflight runbook surface (Tier-2) ──────────────
//
// Per v2 spec §A34 — the W-2 runbook is a SINGLE wrapper around the
// existing private `preflightSelfHeal()` body (six in-line heal steps).
// Mirrors `RemediatorInvocationContext` from `src/memory/NativeModuleHealer.ts`
// so this file stays runtime-decoupled from `src/remediation/*` — same
// structural-typing rationale as the W-1 NativeModuleHealer surface.

/**
 * Lightweight structural type compatible with F-8 Remediator's
 * `RemediationContext`. Imported as a type-only reference; runtime
 * decoupling lets us avoid a hard dependency from `src/lifeline/*` onto
 * `src/remediation/*` (the legacy spawn-time `preflightSelfHeal()` path
 * must keep working even if remediation files are absent).
 */
export interface SupervisorRemediatorInvocationContext {
  attemptId: string;
  runbookId: string;
  abortSignal: AbortSignal;
  /** `process.hrtime.bigint()` issued + expectedRuntimeMs converted to ns. */
  monotonicDeadline: bigint;
  /** §A3 capability-token HMAC — present on Tier-2 dispatched ctxs. */
  hmac?: Buffer;
  /** Wall-clock expiry, mirrors `RemediationContext.expiresAt`. */
  expiresAt?: number;
}

/**
 * Optional keyVault dependency for `invokeFromRemediator` §A3 / §A23
 * verification. Structural so `src/lifeline/*` doesn't pull in
 * `src/remediation/*` at module load.
 */
export interface SupervisorInvocationContextKeyVault {
  deriveLeafKey(context: 'capability', scopeId: string): Buffer;
}

export interface SupervisorRemediatorExecutionResult {
  outcome: 'success' | 'failure';
  details: Record<string, unknown>;
}

/**
 * §A3 verify the HMAC on a `SupervisorRemediatorInvocationContext`.
 * Mirrors the canonical body layout in
 * `src/remediation/RemediationContext.ts`. We inline rather than import
 * to avoid the `src/lifeline/*` → `src/remediation/*` dependency that
 * would break the legacy `preflightSelfHeal()` path on installs without
 * the remediation tree.
 */
function verifySupervisorContextHmac(
  ctx: SupervisorRemediatorInvocationContext,
  keyVault: SupervisorInvocationContextKeyVault,
): boolean {
  if (!ctx.hmac || !Buffer.isBuffer(ctx.hmac) || ctx.hmac.length === 0) {
    return false;
  }
  if (!ctx.runbookId) return false;
  let leaf: Buffer;
  try {
    leaf = keyVault.deriveLeafKey('capability', ctx.runbookId);
  } catch {
    // @silent-fallback-ok — §A3 verification is fail-closed by design.
    return false;
  }
  const HMAC_TAG = Buffer.from('instar-f8-ctx-v1\x00', 'utf-8');
  const writeStr = (s: string): Buffer => {
    const body = Buffer.from(s, 'utf-8');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(body.length, 0);
    return Buffer.concat([len, body]);
  };
  const expiresAtBuf = Buffer.alloc(8);
  expiresAtBuf.writeBigUInt64BE(
    BigInt(Math.max(0, Math.floor(ctx.expiresAt ?? 0))),
    0,
  );
  const monoBuf = Buffer.alloc(8);
  const mono = ctx.monotonicDeadline >= 0n ? ctx.monotonicDeadline : 0n;
  monoBuf.writeBigUInt64BE(mono, 0);
  const body = Buffer.concat([
    HMAC_TAG,
    writeStr(ctx.attemptId),
    writeStr(ctx.runbookId),
    expiresAtBuf,
    monoBuf,
  ]);
  const expected = crypto.createHmac('sha256', leaf).update(body).digest();
  if (expected.length !== ctx.hmac.length) return false;
  try {
    return crypto.timingSafeEqual(expected, ctx.hmac);
  } catch {
    // @silent-fallback-ok — fail-closed.
    return false;
  }
}

/** The Remediator instance interface the supervisor calls back into. */
export interface RegisteredRemediator {
  /** Called by supervisor after a planned restart completes. */
  onRestartComplete: (req: { requestId: string }) => void;
  /** Returns the leaf key the Remediator used to sign restart-requested. */
  getCapabilityLeafKey: () => Buffer;
}

type WakePlan = { wakeAt?: number; wakeLeadMs?: number };

// Older markers and agents without scheduled work have no timer. A broken plan wakes now.
function wakeDeadline(plan: WakePlan): number {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return 0;
  const { wakeAt, wakeLeadMs } = plan;
  if (wakeAt === undefined && wakeLeadMs === undefined) return Infinity;
  if (typeof wakeAt !== 'number' || !Number.isSafeInteger(wakeAt) ||
      typeof wakeLeadMs !== 'number' || !Number.isSafeInteger(wakeLeadMs) || wakeLeadMs < 0) return 0;
  return wakeAt - wakeLeadMs;
}

export class ServerSupervisor extends EventEmitter {
  private projectDir: string;
  private projectName: string;
  private port: number;
  private tmuxPath: string | null;
  private serverSessionName: string;
  private healthCheckInterval: ReturnType<typeof setInterval> | null = null;
  private lastHealthCheckAt = 0; // Wall-clock ms for sleep/wake detection
  private readonly sleepWakeGapMs = 2 * 60_000; // Gap > 2 min between 10s intervals = machine was suspended
  private restartAttempts = 0;
  private maxRestartAttempts = 5;
  private restartBackoffMs = 5000;
  private isRunning = false;
  private lastHealthy = 0;
  // 10-minute startup grace. Earned 2026-06-07 (topic 21816): the prior 3-minute
  // grace was SHORTER than a heavy boot on a loaded box — the server synchronously
  // loads large memory/state (TopicMemory with tens of thousands of messages,
  // SemanticMemory) and reconciles dozens of sessions BEFORE it binds /health, so a
  // full boot can take 5-6 min. With a 3-min grace the supervisor began acting on
  // health failures mid-boot and restarted the server before it ever finished → an
  // endless restart-before-boot loop (the "server temporarily down on every message"
  // incident). 10 min comfortably exceeds a slow boot so a legitimate boot always
  // completes; a genuinely hung boot is still caught after the grace. Tunable via
  // startupGraceSeconds. (Deeper fix — bind /health before the heavy load — tracked
  // separately; this grace makes restarts safe in the meantime.)
  private startupGraceMs = 600_000;
  private spawnedAt = 0;
  // Fix C (supervisor-respawn-guarantee): wall-clock of the FIRST spawn in the
  // current not-yet-healthy episode. `spawnedAt` can be repeatedly reset to now
  // by sleep/wake handling, which re-arms the startup-grace window indefinitely;
  // `firstSpawnedAt` is NOT reset by those handlers, so it anchors an absolute
  // ceiling on cumulative grace (startupGraceMs * graceCeilingMultiplier). Past
  // the ceiling, failures are acted on normally even if `spawnedAt` was just
  // reset — a server that has never gone healthy after 3× the grace window is
  // hung, not booting. Cleared on the first healthy tick.
  private firstSpawnedAt = 0;
  // Listen early: when the boot beacon first answered `starting` in this episode (0 = not booting).
  private bootingSince = 0;
  /** What the last /health probe saw (set by checkHealth). */
  private lastHealthProbe: 'healthy' | 'starting' | 'down' = 'down';
  private readonly graceCeilingMultiplier = 3;
  // A start that hangs (27 December 2026: 7 minutes in one step, the process 95 % idle). A beacon
  // that answers at once shows a free event loop, so nothing is being computed; when it also names
  // the same step for five minutes, the start waits for something that does not come. A start that
  // computes answers late or not at all, which begins the five minutes anew and leaves it the long
  // bound above (the loop of June 2026). Once per episode: if the next start hangs as well, the
  // long bound applies.
  private readonly stuckStartMs = 5 * 60_000;
  private readonly promptAnswerMs = 1000;
  /** The step the last probe's "starting" answer named; null when it answered late, otherwise or not at all. */
  private startingStep: string | null = null;
  private sameStep: { step: string; since: number; lastAt: number } | null = null;
  private stuckStartReplaced = false;
  private retryCooldownMs = 5 * 60_000; // 5 minutes cooldown after max retries exhausted
  private maxRetriesExhaustedAt = 0;
  private consecutiveFailures = 0; // Hysteresis: require 2 consecutive failures before marking unhealthy
  private readonly unhealthyThreshold = 2;
  // Bind-failure escalation — incremented when a spawn produces a server that
  // never reaches a healthy /health response before crashing. After 2+ in a
  // row, the next preflight forces an aggressive better-sqlite3 rebuild
  // regardless of what the require-load probe reports. Reset on any healthy
  // tick. See preflightSelfHeal native-module branch.
  private consecutiveBindFailures = 0;
  private readonly bindFailureEscalationThreshold = 2;
  private readonly liveServerMissLimit: number | undefined;
  // CPU-starvation restart guard: when the box is so oversubscribed (load >>
  // cores) that the live server can't answer /health, restarting it does NOT
  // cure the starvation — the fresh server is starved too, it just drops the
  // in-flight message and loops (the 2026-05-29 restart-loop incident). So while
  // CPU-starved we DEFER the restart up to a hard cap, then force it (in case
  // the server is genuinely hung rather than merely starved). Same load-ratio
  // signal SleepWakeDetector uses (see core/cpuStarvation).
  private readonly maxLoadRatio = DEFAULT_MAX_LOAD_RATIO; // loadavg[0]/cpuCount above this = starved
  private readonly starvationRestartThreshold = 30; // ~5min at 10s checks — force a restart even if starved if unresponsiveness persists this long
  // Starved AND a local-verify run in flight on this machine: the cap is longer than one
  // full run (a main verify takes ~30-33 min). On 11 Dec 2026 the Studio lead was starved
  // by its own main verify; the 30-check cap restarted the server every ~17 min, which
  // cancelled the run each time, so the run that caused the starvation never finished and
  // the loop fed itself. Cost: a truly hung server on a starved box with a run in flight
  // restarts up to 40 min later than before. Not starved, or no run in flight: 30, unchanged.
  private readonly starvedRunRestartThreshold = 270; // ~45min at 10s checks
  private readonly localVerifyRunInFlight: () => boolean;
  private readonly loadRatioProvider: () => number; // injectable for tests; default cpuLoadRatio
  // Sustained-starvation window. The starvation guard must judge load over the
  // unresponsive window, NOT a single instant: the 1-min loadavg oscillates
  // around the threshold on an oversubscribed box, and a momentary dip below it
  // must not authorize restarting a server that has been starved the whole time
  // — that restart only deepens the starvation and loops (the 2026-06-17
  // restart-loop incident: restarts fired at "10 checks", below the hard cap,
  // because the instantaneous ratio dipped under the line for one sample). We
  // sample the ratio on each unresponsive tick and treat the box as starved if
  // it was starved at ANY point in the recent window.
  private readonly loadSampleWindow = 6; // ~60s at 10s checks
  private recentLoadRatios: number[] = [];
  private lastStarvationCheckFailures = 0; // detect a failure-streak reset to drop stale samples
  private lastSustainedLoadRatio = 0; // windowed max from the most recent defer check (for the log line)
  // In-flight-sync-op restart-defer guard (amplifier #2, spec §A.5). A synchronous
  // tmux/tunnel block burns ~0 CPU in the server process — so the CPU-starvation
  // guard above CANNOT see it, and the supervisor would force-restart a server that
  // is merely wedged inside a SIGKILL-bounded sync subprocess wait (dropping the
  // in-flight message). The marker is the cross-process signal: the server mirrors
  // an in-flight-op depth/timestamp to a file on every depth transition; the
  // supervisor reads it here. Gated behind the dev-resolved flag (off ⇒ legacy);
  // bounded by the SAME starvationRestartThreshold hard cap as the CPU defer; the
  // marker's own 2×timeout TTL self-heal keeps a leaked marker from blinding the
  // supervisor forever (a stale marker reads !inFlight ⇒ restart proceeds).
  private readonly inflightMarkerProvider: () => { inFlight: boolean; ageMs: number; stale: boolean } | null;
  private readonly inflightDeferEnabled: boolean;
  private inflightDeferCount = 0; // observability: how many ticks the marker held off a restart
  private stateDir: string | null;

  // Planned restart / maintenance wait — suppress alerts during expected downtime
  private maintenanceWaitStartedAt = 0;
  private maintenanceWaitMs = 5 * 60_000; // 5 minutes default (configurable via maintenanceWaitMinutes)
  private pendingUpdateVersion: string | null = null; // Version being applied — triggers lifeline self-restart on recovery
  private deferredRestartRequestedAt: string | null = null;
  private deferredLeaseRequest: string | null = null;
  private failedLeaseAdmissionRequest: string | null = null;
  private readonly plannedLeaseAdmission?: (request: { requestedBy: string; requestedAt: string }) =>
    'ready' | 'wait' | 'not-applicable' | Promise<'ready' | 'wait' | 'not-applicable'>;

  // Agent hard-sleep (Stage B mechanism; docs/specs/agent-hard-sleep-mechanism.md).
  // When `slept` is true the server was INTENTIONALLY stopped to save resources —
  // the health loop must NOT treat it as down or auto-respawn it; it only watches
  // for a wake-request. Gated upstream by the SleepController, which writes the
  // sleep-request flag only in live mode (enabled + !dryRun). Always-off here until
  // a sleep-request flag is honored, so existing crash-recovery behavior is intact.
  private slept = false;
  private wakeDue = Infinity;

  // Circuit breaker — give up after too many total failures, but retry periodically
  private totalFailures = 0;
  private totalFailureWindowStart = 0;
  private readonly circuitBreakerThreshold = 20; // Total failures before tripping
  private readonly circuitBreakerWindowMs = 60 * 60_000; // 1-hour window
  private circuitBroken = false;
  private circuitBreakerTrippedAt = 0;
  private circuitBreakerRetryCount = 0;
  private readonly circuitBreakerRetryIntervalMs = 30 * 60_000; // 30 min between retries
  private readonly maxCircuitBreakerRetries = 3; // Try 3 times at 30-min intervals before entering slow-retry
  private readonly slowRetryIntervalMs = 2 * 60 * 60_000; // 2 hours between slow retries (never truly give up)
  private slowRetryStartedAt = 0; // When slow retry mode started
  /**
   * Eternal Sentinel condition 4 ("No Unbounded Loops", P19): never-give-up
   * must not mean never-tell-anyone. Fires the one-per-episode 'sentinelStalled'
   * escalation after a sustained-failure threshold; the retrying continues.
   */
  private readonly sentinelEscalation: SlowRetrySentinelEscalation;
  private lastCrashOutput = ''; // Last captured crash output for diagnostics
  private doctorSessionSecret: string | null = null; // HMAC secret for doctor restart requests
  private sleepWakeDetector: SleepWakeDetector | null = null; // Detects short sleeps that gap-based detection misses
  private wakeTransitionUntil = 0; // Timestamp until which we're in a wake transition (lenient health checks)
  private readonly wakeTransitionMs = 60_000; // 60 seconds of lenient health checking after wake

  // ── F-6 handshake state ────────────────────────────────────────────
  /** Current handshake protocol version. Bump on any wire-format change. */
  static readonly HANDSHAKE_PROTOCOL_VERSION = 1;
  /** Max staleness of a restart-requested payload before it's rejected. */
  static readonly RESTART_REQUEST_MAX_AGE_MS = 5 * 60_000;
  private registeredRemediator: RegisteredRemediator | null = null;
  /** Pending restart requests awaiting completion notification, keyed by requestId. */
  private pendingRemediatorRequests = new Map<string, { requestId: string; runbookId: string; attemptId: string; }>();
  /** Build id surfaced via handshake. Tests inject; production reads package.json. */
  private supervisorBuildId: string = process.env.INSTAR_SUPERVISOR_BUILD_ID || 'unknown';

  constructor(options: {
    projectDir: string;
    projectName: string;
    port: number;
    stateDir?: string;
    /** How long to wait for server recovery during a planned restart before alerting. Default: 5 minutes. */
    maintenanceWaitMinutes?: number;
    /** How long to wait after spawning before starting health checks. Default: 180 seconds (3 minutes). */
    startupGraceSeconds?: number;
    /** Consecutive misses for a still-live server, including during wake. */
    liveServerMissLimit?: number;
    /** Injectable CPU-load-ratio source (loadavg[0]/cpuCount) for tests. Default: cpuLoadRatio. */
    loadRatioProvider?: () => number;
    /** Sustained-failure threshold before the one-per-episode slow-retry escalation. Default: 12h. */
    slowRetryEscalateAfterMs?: number;
    /**
     * Cross-process in-flight-sync-op marker reader (amplifier #2, spec §A.5).
     * Injectable for tests; defaults to `defaultInflightMarkerReader(stateDir)`,
     * which reads the mirror file the server writes. Returns null on an
     * absent/unparseable marker ⇒ fail-OPEN (the supervisor restarts a genuinely
     * dead server).
     */
    inflightMarkerProvider?: () => { inFlight: boolean; ageMs: number; stale: boolean } | null;
    /**
     * When true, the supervisor defers a restart while an in-flight sync-op marker
     * is set (and not stale). Resolved via the developmentAgent dark-gate in
     * TelegramLifeline (the supervisor is config-less) and passed as a plain
     * boolean. Default false ⇒ legacy behavior (no inflight defer).
     */
    inflightDeferEnabled?: boolean;
    /** Default off. The trusted provider checks the live preferred holder and exact confirmed window. */
    plannedLeaseAdmission?: (request: { requestedBy: string; requestedAt: string }) =>
      'ready' | 'wait' | 'not-applicable' | Promise<'ready' | 'wait' | 'not-applicable'>;
    /** How often a pairing-policy hold re-checks whether a capable build is now in place. Default 60s. */
    policyHoldRecheckMs?: number;
    /**
     * Whether a local-verify run is in flight on this machine. Injectable for tests; defaults to
     * `defaultLocalVerifyRunInFlight(stateDir)`. Any error reads as false (the 30-check cap).
     */
    localVerifyRunInFlight?: () => boolean;
  }) {
    super();
    const missLimit = options.liveServerMissLimit;
    if (missLimit !== undefined) {
      if (!Number.isInteger(missLimit) || missLimit < this.unhealthyThreshold ||
          missLimit >= this.starvationRestartThreshold) {
        console.warn('[Supervisor] Ignoring invalid lifelineLiveServerMissLimit (expected integer 2–29)');
      } else {
        this.liveServerMissLimit = missLimit;
        console.log(`[Supervisor] Configured live-server miss limit: ${missLimit} (including wake)`);
      }
    }
    this.projectDir = options.projectDir;
    this.projectName = options.projectName;
    this.port = options.port;
    this.stateDir = options.stateDir ?? null;
    this.tmuxPath = detectTmuxPath();
    this.serverSessionName = `${this.projectName}-server`;
    this.loadRatioProvider = options.loadRatioProvider ?? (() => cpuLoadRatio());
    // Amplifier #2 wiring (spec §A.5). The default reader is bound to THIS
    // supervisor's stateDir (already assigned above) so it reads the mirror file
    // the server writes. `inflightDeferEnabled` is resolved upstream (TelegramLifeline
    // has projectConfig; the supervisor is config-less) and passed as a plain boolean.
    this.inflightMarkerProvider = options.inflightMarkerProvider ?? defaultInflightMarkerReader(this.stateDir);
    this.inflightDeferEnabled = options.inflightDeferEnabled ?? false;
    this.localVerifyRunInFlight = options.localVerifyRunInFlight ?? defaultLocalVerifyRunInFlight(this.stateDir);
    this.plannedLeaseAdmission = options.plannedLeaseAdmission;
    this.sentinelEscalation = new SlowRetrySentinelEscalation({
      escalateAfterMs: options.slowRetryEscalateAfterMs,
    });
    if (options.policyHoldRecheckMs !== undefined && options.policyHoldRecheckMs > 0) {
      this.policyHoldRecheckMs = options.policyHoldRecheckMs;
    }

    if (options.maintenanceWaitMinutes !== undefined) {
      this.maintenanceWaitMs = options.maintenanceWaitMinutes * 60_000;
    }
    if (options.startupGraceSeconds !== undefined) {
      this.startupGraceMs = options.startupGraceSeconds * 1000;
    }
  }

  /**
   * Start the server and begin monitoring.
   */
  async start(): Promise<boolean> {
    if (!this.tmuxPath) {
      console.error('[Supervisor] tmux not found');
      return false;
    }

    // Check if already running.
    //
    // A bare `tmux has-session` check races with a dying session right after a
    // `kickstart -k` of the lifeline: the old server is SIGKILLed but its tmux
    // session lingers for a beat, so has-session returns true and this branch
    // would trust it — setting isRunning=true and never respawning. Observed
    // 2026-05-23: the server then fully exits, the supervisor believes it is
    // running, and it stays dead ~3min until a second kickstart spawns it
    // cleanly. Verify the server actually answers /health before trusting the
    // session; a stale/dying session short-circuits and falls through to a
    // fresh spawn (spawnServer kills the lingering session first).
    //
    // Two outcomes of the probes, told apart by whether the SESSION outlived them:
    //   - session gone by the end of the probes → it was dying (the P1 race) → spawn.
    //   - session still alive but not answering → a live server that is busy (event loop
    //     stalled under load; a lifeline-only restart left it running mid-work) → ADOPT it
    //     and let the health loop's process-alive rules decide. start() never kills a live
    //     session itself: on 2026-10-26 that would have killed the 23-minute local verify
    //     the keep-server restart had just preserved.
    const sessionAlive = this.isServerSessionAlive();
    // Restore intentional sleep before the missing-server branch can spawn it.
    if (!this.detached && this.sleptMarkerPresent()) {
      if (!sessionAlive) {
        try {
          this.wakeDue = wakeDeadline(JSON.parse(fs.readFileSync(path.join(this.stateDir!, 'state', 'slept-marker.json'), 'utf8')));
        } catch {
          this.wakeDue = 0; // @silent-fallback-ok — do not strand a job behind an unreadable marker.
        }
        this.slept = true;
        this.startHealthChecks();
        this.checkWakeRequest();
        return true;
      }
      this.wakeFromSleep(); // A live server supersedes the stale marker.
    }
    const responding = sessionAlive && (await this.verifyServerResponding());
    if (this.detached) { console.log('[Supervisor] detached while start() was probing — not re-arming supervision'); return true; }
    if (sessionAlive && (responding || this.isServerSessionAlive())) {
      if (responding) console.log(`[Supervisor] Server already running and healthy in tmux session: ${this.serverSessionName}`);
      else console.log(`[Supervisor] Server session ${this.serverSessionName} is alive but not answering /health yet — adopting it; the health loop decides (never killed from start)`);
      this.isRunning = true;
      if (responding) this.lastHealthy = Date.now();
      // Set spawnedAt so the startup grace period applies. Without this, a fresh
      // Supervisor (e.g., after Lifeline self-restart for an update) has spawnedAt=0,
      // which disables the grace check and can cause false serverDown alerts if the
      // server responds slowly during the transition window.
      this.spawnedAt = Date.now();
      // Check for planned-exit-marker or restart-requested flag — if present,
      // pre-set maintenance wait so handleUnhealthy() suppresses alerts.
      if (this.stateDir) {
        const markerPath = path.join(this.stateDir, 'state', 'planned-exit-marker.json');
        const restartPath = path.join(this.stateDir, 'state', 'restart-requested.json');
        try {
          if (fs.existsSync(markerPath)) {
            const data = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));
            const markerAge = Date.now() - (new Date(data.exitedAt).getTime() || Date.now());
            if (markerAge < 10 * 60_000) {
              console.log(`[Supervisor] Found planned-exit marker on start — entering maintenance wait`);
              this.maintenanceWaitStartedAt = new Date(data.exitedAt).getTime() || Date.now();
              this.pendingUpdateVersion = data.targetVersion ?? null;
            }
          } else if (fs.existsSync(restartPath)) {
            const raw = fs.readFileSync(restartPath, 'utf-8');
            const data = JSON.parse(raw);
            if (!restartAdmissionTimedOut(restartPath, raw) && data.plannedRestart && (!data.expiresAt || new Date(data.expiresAt).getTime() > Date.now())) {
              console.log(`[Supervisor] Found restart-requested flag on start — entering maintenance wait`);
              this.maintenanceWaitStartedAt = Date.now();
              this.pendingUpdateVersion = data.targetVersion ?? null;
            }
          }
        } catch { /* best-effort marker check */ }
      }
      this.startHealthChecks();
      return true;
    }

    return this.spawnServer();
  }

  /**
   * Stop the server and monitoring.
   */
  /**
   * Operator-explicit wake from agent hard-sleep. Clears the `slept` state + the
   * slept-marker so a manual `/lifeline restart` (or `/restart`) actually brings the
   * server back up — without this, start() re-reads the marker and the
   * supervisor immediately re-enters `slept`, leaving an un-monitored server and no
   * in-band recovery. Distinct from a fleet-watchdog auto-bounce (which intentionally
   * stays asleep via the boot-marker); this is reached only from an explicit command.
   */
  wakeFromSleep(): void {
    if (this.slept || this.sleptMarkerPresent()) {
      this.clearSleptMarker();
      this.slept = false;
      console.log('[Supervisor] Explicit wake — cleared slept state for operator restart');
    }
  }

  /**
   * Stop watching the server WITHOUT stopping it: the lifeline is about to exit and its
   * successor adopts the running server (start() trusts a session that answers /health).
   * Used by a lifeline-only restart, where the server is already current and bouncing it
   * would only kill its in-flight work (a running local verify, 2026-10-26).
   */
  detach(): void {
    this.detached = true;
    this.stopHealthChecks();
    this.stopPolicyHoldTimer();
    this.isRunning = false;
  }

  /**
   * Set by detach(): a probe or restart timer still in flight when the lifeline let go
   * of the server must not act on it afterwards.
   */
  private detached = false;

  /**
   * `evenIfDetached`: a competing stop request won over a keep-server quiesce (see
   * RestartOrchestrator.stopServer) — the server must be stopped after all.
   */
  async stop(opts: { evenIfDetached?: boolean } = {}): Promise<void> {
    if (this.detached && !opts.evenIfDetached) { console.log('[Supervisor] stop() after detach — the server was left to the next lifeline; not stopping it'); return; }
    this.stopHealthChecks();
    this.stopPolicyHoldTimer();

    if (this.tmuxPath && this.isServerSessionAlive()) {
      try {
        // Graceful: send C-c
        execFileSync(this.tmuxPath, ['send-keys', '-t', `=${this.serverSessionName}:`, 'C-c'], {
          stdio: 'ignore', timeout: 5000,
        });

        // Wait briefly for graceful shutdown
        await new Promise(r => setTimeout(r, 3000));
        // A lifeline-only restart detached during the wait: the server is the next lifeline's now.
        if (this.detached && !opts.evenIfDetached) { console.log('[Supervisor] detached during stop() — not force-killing the server'); this.isRunning = false; return; }

        // Force kill if still alive
        if (this.isServerSessionAlive()) {
          execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], {
            stdio: 'ignore',
          });
        }
      } catch { /* ignore */ }
    }

    this.isRunning = false;
  }

  /** A completed stop() can swallow tmux errors; only an independent read proves absence. */
  observeServerStopped(): boolean | null {
    if (!this.tmuxPath) return null;
    try {
      const sessions = execFileSync(this.tmuxPath, ['list-sessions', '-F', '#{session_name}'], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 1000,
      }).trim().split('\n');
      return !sessions.includes(this.serverSessionName);
    } catch { return null; } // @silent-fallback-ok: no measurable session list means unknown, never proof of a stop
  }

  /**
   * Check if the server is currently healthy.
   */
  get healthy(): boolean {
    return this.isRunning && (Date.now() - this.lastHealthy) < 30_000;
  }

  /**
   * Get supervisor status.
   */
  getStatus(): {
    running: boolean;
    healthy: boolean;
    restartAttempts: number;
    lastHealthy: number;
    serverSession: string;
    coolingDown: boolean;
    cooldownRemainingMs: number;
    circuitBroken: boolean;
    totalFailures: number;
    lastCrashOutput: string;
    circuitBreakerRetryCount: number;
    maxCircuitBreakerRetries: number;
    inMaintenanceWait: boolean;
    maintenanceWaitElapsedMs: number;
    inWakeTransition: boolean;
    wakeTransitionRemainingMs: number;
  } {
    const coolingDown = this.maxRetriesExhaustedAt > 0;
    const cooldownRemainingMs = coolingDown
      ? Math.max(0, this.retryCooldownMs - (Date.now() - this.maxRetriesExhaustedAt))
      : 0;
    // A quick planned restart is never seen as down, so nothing clears its mark: it holds for its window only.
    const inMaintenanceWait = Date.now() - this.maintenanceWaitStartedAt <= this.maintenanceWaitMs;
    const inWakeTransition = Date.now() < this.wakeTransitionUntil;
    return {
      running: this.isRunning,
      healthy: this.healthy,
      restartAttempts: this.restartAttempts,
      lastHealthy: this.lastHealthy,
      serverSession: this.serverSessionName,
      coolingDown,
      cooldownRemainingMs,
      circuitBroken: this.circuitBroken,
      totalFailures: this.totalFailures,
      lastCrashOutput: this.lastCrashOutput,
      circuitBreakerRetryCount: this.circuitBreakerRetryCount,
      maxCircuitBreakerRetries: this.maxCircuitBreakerRetries,
      inMaintenanceWait,
      maintenanceWaitElapsedMs: inMaintenanceWait ? Date.now() - this.maintenanceWaitStartedAt : 0,
      inWakeTransition,
      wakeTransitionRemainingMs: inWakeTransition ? this.wakeTransitionUntil - Date.now() : 0,
    };
  }

  /**
   * Reset the circuit breaker — allows restart attempts to resume.
   * Call this after fixing the underlying issue (e.g., via /lifeline restart).
   */
  resetCircuitBreaker(): void {
    this.circuitBroken = false;
    this.circuitBreakerTrippedAt = 0;
    this.circuitBreakerRetryCount = 0;
    this.totalFailures = 0;
    this.totalFailureWindowStart = 0;
    this.restartAttempts = 0;
    this.maxRetriesExhaustedAt = 0;
    this.slowRetryStartedAt = 0;
    this.sentinelEscalation.reset(); // episode over — re-arm the one-shot escalation
    this.wakeTransitionUntil = 0;
    console.log('[Supervisor] Circuit breaker reset');
  }

  /**
   * Set the HMAC secret for validating doctor session restart requests.
   * Called by TelegramLifeline when a doctor session is spawned.
   */
  setDoctorSessionSecret(secret: string): void {
    this.doctorSessionSecret = secret;
  }

  /**
   * Gracefully restart the server: capture output, kill tmux session,
   * clean up child processes, then spawn fresh.
   *
   * Used by: restart-request handling (auto-update), /lifeline restart command.
   */
  async performGracefulRestart(reason: string): Promise<boolean> {
    if (this.detached) { console.log('[Supervisor] graceful restart after detach — the server was left to the next lifeline; not touching it'); return false; }
    console.log(`[Supervisor] Graceful restart initiated: ${reason}`);
    this.emit('serverRestarting', 0);

    if (this.tmuxPath && this.isServerSessionAlive()) {
      this.captureCrashOutput();
      // Only listed here: the server is one of them, and a second signal cuts its orderly shutdown short.
      const children = this.listChildProcesses();
      try {
        // Send C-c for graceful shutdown
        execFileSync(this.tmuxPath, ['send-keys', '-t', `=${this.serverSessionName}:`, 'C-c'], {
          stdio: 'ignore', timeout: 5000,
        });
      } catch { /* @silent-fallback-ok — the signals below still end it */ }
      await new Promise(r => setTimeout(r, 3000));
      if (this.detached) { console.log('[Supervisor] detached during graceful restart — leaving the server to the next lifeline'); return false; }

      const tooSlow = this.isServerSessionAlive();
      // Whatever outlived the Ctrl-C. A server among them closes its databases on this second signal and exits.
      this.endProcesses(children);
      if (tooSlow) {
        await new Promise(r => setTimeout(r, 1000));
        if (this.detached) return false;
        // Force kill if still alive
        if (this.isServerSessionAlive()) {
          try {
            execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], {
              stdio: 'ignore',
            });
          } catch { /* ignore */ }
        }
      }
    }

    // Wait for port release
    await new Promise(r => setTimeout(r, 2000));
    if (this.detached) return false; // the successor spawns if the session is gone

    // Spawn fresh server — uses the updated binary since spawnServer resolves
    // cli.js relative to import.meta.url (the globally installed package)
    this.restartAttempts = 0;
    return this.spawnServer();
  }

  // ── Pre-spawn self-healing ──────────────────────────────────────
  //
  // Before starting the server, check prerequisites and fix common issues
  // that would otherwise cause the server to crash immediately. This makes
  // `/lifeline restart` actually useful for recovery — not just a blind retry.

  /**
   * Remediator-orchestrated entry point for the preflight self-heal.
   *
   * Wraps the existing private `preflightSelfHeal()` (six in-line heal steps:
   * shadow-install reinstall, node-symlink repair, stuck-git-rebase abort,
   * better-sqlite3 ABI rebuild, stale lifeline-lock cleanup, settings.json
   * merge-conflict repair) and exposes it as the W-2 `supervisor-preflight`
   * runbook's `surfaceCallable`.
   *
   * SELF-HEALING-REMEDIATOR-V2-SPEC §A34 mandates the runbook is a SINGLE
   * runbook composing all six heal steps rather than six separate runbooks —
   * the verify step asserts the durable lifeline state (not per-step liveness)
   * AFTER all six attempt their fix, mirroring how the in-line path is wired
   * into `spawnServer()`.
   *
   * §A3 capability-token enforcement. When `keyVault` is wired AND `ctx.hmac`
   * is present, the HMAC is verified at entry. An invalid ctx returns an
   * error result and does NOT run the preflight side-effects — falling back
   * to the legacy in-line path is the supervisor's spawn-time concern, not
   * this Remediator path's. This is fail-closed by design.
   *
   * Honours `ctx.abortSignal` at the boundary; the existing preflight body
   * itself is synchronous-leaning and not interruptible mid-step. Surfaces a
   * pre-step abort check so an already-aborted ctx returns immediately.
   *
   * The legacy `private preflightSelfHeal()` stays unchanged. The in-line
   * `spawnServer()` path keeps calling it directly — both entry points share
   * the same body, satisfying the §A2 lock-bound co-existence invariant at
   * the process level (and the MachineLock prevents two simultaneous
   * supervisor-preflight runs across processes).
   */
  async invokeFromRemediator(
    ctx: SupervisorRemediatorInvocationContext,
    keyVault?: SupervisorInvocationContextKeyVault,
  ): Promise<SupervisorRemediatorExecutionResult> {
    // §A3 — verify the capability HMAC when both keyVault and ctx.hmac are
    // present. Fail-closed: invalid ctx does NOT touch any heal step.
    if (keyVault && ctx.hmac !== undefined) {
      const ok = verifySupervisorContextHmac(ctx, keyVault);
      if (!ok) {
        console.warn(
          `[Supervisor] remediation.surface.invalid-context ` +
            `runbookId=${ctx.runbookId} attemptId=${ctx.attemptId} — ` +
            `refusing Remediator-orchestrated preflight`,
        );
        return {
          outcome: 'failure',
          details: {
            reason: 'invalid-context',
            attemptId: ctx.attemptId,
            invalidContext: true,
          },
        };
      }
    }

    if (ctx.abortSignal.aborted) {
      return {
        outcome: 'failure',
        details: {
          reason: 'aborted-before-start',
          attemptId: ctx.attemptId,
        },
      };
    }

    if (!this.stateDir) {
      return {
        outcome: 'failure',
        details: {
          reason: 'no-state-dir',
          attemptId: ctx.attemptId,
        },
      };
    }

    // Check deadline budget — preflight can take up to ~120s on a cold-cache
    // npm install + better-sqlite3 rebuild. Refuse if the ctx has < 5s left.
    const nowHr = process.hrtime.bigint();
    if (ctx.monotonicDeadline > 0n && ctx.monotonicDeadline <= nowHr) {
      return {
        outcome: 'failure',
        details: {
          reason: 'deadline-already-elapsed',
          attemptId: ctx.attemptId,
        },
      };
    }

    let summary = '';
    let threw: Error | null = null;
    try {
      // Delegate to the existing six-step heal body. Synchronous; returns
      // a human-readable summary (empty string if nothing was healed).
      summary = this.preflightSelfHeal();
    } catch (err) {
      threw = err instanceof Error ? err : new Error(String(err));
    }

    if (ctx.abortSignal.aborted) {
      // The abort fired during the synchronous body — record the partial
      // attempt but report aborted so the Remediator's verify step is skipped
      // by the dispatcher's deadline-race path.
      return {
        outcome: 'failure',
        details: {
          reason: 'aborted-mid-step',
          attemptId: ctx.attemptId,
          partialSummary: summary,
        },
      };
    }

    if (threw) {
      return {
        outcome: 'failure',
        details: {
          reason: `preflight-threw: ${threw.message.slice(0, 200)}`,
          attemptId: ctx.attemptId,
        },
      };
    }

    return {
      outcome: 'success',
      details: {
        attemptId: ctx.attemptId,
        healed: summary,
        anyHealed: summary.length > 0,
      },
    };
  }

  /**
   * Run preflight checks and attempt to fix broken prerequisites.
   * Returns a summary of what was healed (empty string if nothing needed fixing).
   */
  private preflightSelfHeal(): string {
    if (!this.stateDir) return '';

    const healed: string[] = [];

    // 1. Shadow install — the most common failure mode.
    //    If the shadow install is missing or corrupt, the server can't start at all.
    const shadowDir = path.join(this.stateDir, 'shadow-install');
    const shadowCli = path.join(shadowDir, 'node_modules', 'instar', 'dist', 'cli.js');

    if (!fs.existsSync(shadowCli)) {
      console.log('[Supervisor] Preflight: shadow install missing — restoring its recorded version');
      try {
        // Restore the RECORDED version only (docs/specs/watchdog-heal-keeps-version.md).
        // The helper beside the boot wrappers copies a matching local copy, installs
        // that exact plain release, or refuses and changes nothing. Never `npm install instar`.
        const helper = path.join(this.stateDir, 'instar-shadow-restore.mjs');
        if (!fs.existsSync(helper)) {
          console.error(`[Supervisor] Preflight: restore refused — no restore helper at ${helper}; not choosing a version`);
        } else {
          // --local-only: this runs on the lifeline's own thread, so it restores from a
          // matching local copy (seconds) and leaves a registry install to the boot wrapper
          // and the fleet watchdog, which may take minutes.
          const result = spawnSync(process.execPath, [helper, this.stateDir, '--local-only'], {
            encoding: 'utf-8',
            timeout: 120_000, // a local copy of one install; a killed run's lock is taken over at once (its pid is gone)
            cwd: this.projectDir,
          });
          const line = (result.stdout || '').trim();
          if (result.status === 0 && fs.existsSync(shadowCli)) {
            healed.push('shadow install restored');
            console.log(`[Supervisor] Preflight: ${line}`);
          } else if (result.status === 3) {
            console.error(`[Supervisor] Preflight: restore refused — ${line}`);
          } else {
            console.error(`[Supervisor] Preflight: restore failed (exit ${result.status}): ${line || (result.stderr || '').slice(-200)}`);
          }
        }
      } catch (err) {
        console.error(`[Supervisor] Preflight: shadow install repair failed: ${err}`);
      }
    }

    // 2. Node symlink — if broken, the launchd boot wrapper will fail on next restart.
    const nodeSymlink = path.join(this.stateDir, 'bin', 'node');
    try {
      if (!fs.existsSync(nodeSymlink) || spawnSync(nodeSymlink, ['--version'], { timeout: 5000 }).status !== 0) {
        console.log('[Supervisor] Preflight: node symlink missing or broken — attempting fix');
        const nodePath = this.findNodePath();
        if (nodePath) {
          fs.mkdirSync(path.dirname(nodeSymlink), { recursive: true });
          try { SafeFsExecutor.safeUnlinkSync(nodeSymlink, { operation: 'src/lifeline/ServerSupervisor.ts:365' }); } catch { /* may not exist */ }
          fs.symlinkSync(nodePath, nodeSymlink);
          healed.push('node symlink repaired');
          console.log(`[Supervisor] Preflight: node symlink → ${nodePath}`);
        }
      }
    } catch (err) {
      console.error(`[Supervisor] Preflight: node symlink check failed: ${err}`);
    }

    // 3. Stuck git rebase — prevents git-sync from working, blocks updates
    try {
      const statusText = SafeGitExecutor.readSync(['status'], {
        encoding: 'utf-8',
        timeout: 5000,
        cwd: this.projectDir,
        operation: 'src/lifeline/ServerSupervisor.ts:378',
        // Read-only check. On a dogfooding agent (projectDir IS the instar
        // source tree) the SourceTreeGuard otherwise rejects this call and
        // the thrown error aborts recovery — prolonging the exact outage the
        // preflight exists to end (live: echo, 2026-06-05). Same opt-in class
        // as the failure-learning loop's git reads (#550).
        sourceTreeReadOk: true,
      });
      if (statusText.includes('rebase in progress') || statusText.includes('interactive rebase in progress')) {
        console.log('[Supervisor] Preflight: stuck git rebase detected — aborting');
        try {
          SafeGitExecutor.execSync(['rebase', '--abort'], {
            encoding: 'utf-8',
            timeout: 10_000,
            cwd: this.projectDir,
            operation: 'src/lifeline/ServerSupervisor.ts:387',
          });
          healed.push('stuck git rebase aborted');
          console.log('[Supervisor] Preflight: git rebase aborted successfully');
        } catch (abortErr) {
          const message = abortErr instanceof Error ? abortErr.message : String(abortErr);
          console.error(`[Supervisor] Preflight: git rebase --abort failed: ${message}`);
        }
      }
    } catch (err) {
      console.error(`[Supervisor] Preflight: git state check failed: ${err}`);
    }

    // 4. Native module mismatch — better-sqlite3 compiled for wrong Node version.
    //    This is the #1 cause of server crash-loops after a Node upgrade.
    //
    //    IMPORTANT: Test with the node binary the SERVER will use (.instar/bin/node),
    //    not process.execPath (the lifeline's node), since these may differ.
    //
    //    IMPORTANT: Scan ALL nested copies under shadow-install/node_modules.
    //    A previous version checked only the top-level hoisted path
    //    `shadow-install/node_modules/better-sqlite3/...`, but npm does not
    //    always hoist; the actually-loaded copy can live at the nested path
    //    `shadow-install/node_modules/instar/node_modules/better-sqlite3/...`.
    //    This was the root cause of the Inspec 2026-04-29 silent crash-loop.
    if (this.stateDir) {
      const serverNode = path.join(this.stateDir, 'bin', 'node');
      const checkNode = (fs.existsSync(serverNode)) ? serverNode : process.execPath;
      const shadowNodeModules = path.join(this.stateDir, 'shadow-install', 'node_modules');
      const sqliteCopies = findBetterSqlite3Copies(shadowNodeModules);
      // FLEET FIX (native-module rebuild-loop, 2026-05-29): a BIND failure (e.g.
      // EADDRINUSE from a held/duplicate listener.sock or HTTP port) is NOT
      // evidence of a native-module ABI problem. Previously we force-rebuilt
      // better-sqlite3 on any >=2 consecutive bind failures EVEN when the module
      // loaded fine — turning a held-socket situation into hundreds of futile,
      // CPU-heavy node-gyp rebuilds (observed fleet-wide: sagemind 202,
      // deep-signal 144, inspec 112, ai-guy 104). We now rebuild ONLY a copy that
      // actually fails to load with a NODE_MODULE_VERSION ABI mismatch. Genuine
      // native-module crash-loops still self-heal (the load check below catches a
      // server that crashed before binding because the module failed to load); a
      // held-socket bind failure no longer burns the machine on a futile rebuild.
      let anyAbiMismatch = false;
      for (const copy of sqliteCopies) {
        try {
          // Try loading the native module with the SERVER's Node — rebuild only
          // if it ACTUALLY fails to load with an ABI mismatch.
          const result = spawnSync(checkNode, ['-e', `require('${copy.binaryPath.replace(/'/g, "\\'")}')`], {
            encoding: 'utf-8',
            timeout: 10_000,
            cwd: this.projectDir,
          });
          const needsRebuild = result.status !== 0 && (result.stderr?.includes('NODE_MODULE_VERSION') ?? false);
          if (!needsRebuild) continue;
          anyAbiMismatch = true;
          console.log(`[Supervisor] Preflight: better-sqlite3 version mismatch at ${copy.packageDir} — rebuilding (server node: ${checkNode})`);
          const npmPath = this.findNpmPath();
          if (!npmPath) {
            console.error('[Supervisor] Preflight: no npm binary found — cannot rebuild better-sqlite3');
            continue;
          }
          // FLEET FIX (wrong-ABI rebuild + binary-deletion footgun, 2026-05-29 —
          // instar-codey sqlite offline 16h). Three problems the old single
          // `--build-from-source` path had:
          //  (1) node-gyp / prebuild-install resolve `node` from PATH. If a
          //      different Node (e.g. an asdf-managed 22.x, ABI 127) is ahead of
          //      the server's Node (e.g. 25.x, ABI 141) on PATH, the rebuild
          //      "succeeds" but targets the WRONG ABI — the server's Node then
          //      can't load it ("rebuild succeeded but module still fails to
          //      load"). Pin the toolchain to the server Node's dir so every
          //      `env node` in the chain resolves the correct ABI.
          //  (2) from-source compile can fail entirely on a box without a
          //      working C++ toolchain. Prefer the PREBUILT (fast, no compiler);
          //      with the toolchain pinned, the prebuilt fetched is the correct
          //      ABI. Only compile from source as a fallback.
          //  (3) `--build-from-source` deletes build/Release/*.node before
          //      compiling — a failed compile left the agent with NO module at
          //      all (worse than the wrong-ABI degradation it started from). Back
          //      the binary up first and RESTORE it if the rebuild can't produce
          //      a loadable module.
          const serverNodeDir = path.dirname(checkNode);
          const rebuildEnv: Record<string, string | undefined> = {
            ...process.env,
            npm_config_node_gyp: undefined,
            npm_node_execpath: checkNode,
            // Server Node dir FIRST so node-gyp / prebuild-install / any
            // `#!/usr/bin/env node` shebang resolves the server's Node ABI.
            PATH: `${serverNodeDir}${path.delimiter}${process.env.PATH ?? ''}`,
          };
          const verifyLoadable = (): boolean =>
            spawnSync(checkNode, ['-e', `require('${copy.binaryPath.replace(/'/g, "\\'")}')`], {
              encoding: 'utf-8', timeout: 10_000, cwd: this.projectDir,
            }).status === 0;
          // Back up the current (wrong-ABI) binary so a failed rebuild can't
          // leave the agent with no module.
          const backupPath = `${copy.binaryPath}.heal-bak`;
          let hasBackup = false;
          try {
            if (fs.existsSync(copy.binaryPath)) { fs.copyFileSync(copy.binaryPath, backupPath); hasBackup = true; }
          } catch { /* best-effort backup */ }
          // Prebuilt-first, then compile-fallback. `npm install` runs
          // better-sqlite3's install script (`prebuild-install`), which fetches
          // the prebuilt for the SERVER Node's ABI — NO compiler needed and ~2s.
          // (`npm rebuild` always node-gyp-compiles and never fetches a prebuilt,
          // so it can't heal a box without a working toolchain — which is exactly
          // where instar-codey was stuck.) Pin to the exact version instar ships.
          // The from-source fallback keeps `--ignore-scripts` (no arbitrary
          // postinstalls; supply-chain per SELF-HEALING-REMEDIATOR-V3 §A45).
          let pkgVersion = '';
          try {
            pkgVersion = (JSON.parse(fs.readFileSync(path.join(copy.packageDir, 'package.json'), 'utf-8')).version as string) || '';
          } catch { /* no version → install whatever resolves */ }
          const installSpec = pkgVersion ? `better-sqlite3@${pkgVersion}` : 'better-sqlite3';
          const attempts: string[][] = [
            ['install', installSpec, '--no-save', '--prefix', copy.prefixDir],
            ['rebuild', '--build-from-source', '--ignore-scripts', 'better-sqlite3', '--prefix', copy.prefixDir],
          ];
          // npm on disk is not always a JS entry point: version managers
          // (mise, asdf) ship `bin/npm` as a bash wrapper, and
          // `spawnSync(checkNode, [npmPath, ...])` then parses bash as JS and
          // dies with a SyntaxError before npm ever runs — so the heal could
          // NEVER succeed on those installs and re-restored the wrong-ABI
          // binary on every boot (observed on ln 2026-07-24, mise-managed
          // node). Resolve the real npm-cli.js (or fall back to executing npm
          // directly under the pinned PATH) instead.
          const npmInvocation = resolveNpmInvocation(npmPath, checkNode);
          if (!npmInvocation) {
            console.error('[Supervisor] Preflight: could not resolve an npm invocation — cannot rebuild better-sqlite3');
            continue;
          }
          let rebuilt = false;
          let lastErr = '';
          for (const args of attempts) {
            const r = spawnSync(npmInvocation.command, [...npmInvocation.argsPrefix, ...args], {
              encoding: 'utf-8', timeout: 120_000, cwd: this.projectDir, env: rebuildEnv,
            });
            if (r.status === 0 && verifyLoadable()) { rebuilt = true; break; }
            lastErr = (r.stderr || '').slice(-200);
          }
          if (rebuilt) {
            try { if (hasBackup) SafeFsExecutor.safeUnlinkSync(backupPath, { operation: 'ServerSupervisor.preflight:bsq-backup-cleanup' }); } catch { /* ignore */ }
            healed.push(`better-sqlite3 rebuilt at ${path.relative(this.stateDir, copy.packageDir)}`);
            console.log(`[Supervisor] Preflight: better-sqlite3 rebuilt and verified at ${copy.packageDir}`);
          } else {
            // Restore the prior binary — wrong-ABI degraded beats a missing
            // module that crashes subsystem init.
            let restored = false;
            try {
              if (hasBackup) { fs.copyFileSync(backupPath, copy.binaryPath); SafeFsExecutor.safeUnlinkSync(backupPath, { operation: 'ServerSupervisor.preflight:bsq-backup-restore' }); restored = true; }
            } catch { /* ignore */ }
            console.error(`[Supervisor] Preflight: better-sqlite3 rebuild could not produce a loadable module at ${copy.packageDir}${restored ? ' — restored prior binary (sqlite stays degraded, not bricked)' : ''}: ${lastErr}`);
          }
        } catch (err) {
          console.error(`[Supervisor] Preflight: native module check failed at ${copy.packageDir}: ${err}`);
        }
      }
      // Diagnostic: repeated bind failures while better-sqlite3 loads fine means
      // the failure is NOT a native-module problem (almost always a held/stale
      // listener.sock or HTTP port from a duplicate/stuck instance). Say so loudly
      // instead of silently rebuilding — the real remedy is freeing the socket
      // (WakeSocketServer now degrades gracefully instead of crash-looping).
      if (this.consecutiveBindFailures >= this.bindFailureEscalationThreshold && !anyAbiMismatch && sqliteCopies.length > 0) {
        console.log(`[Supervisor] Preflight: ${this.consecutiveBindFailures} consecutive bind failures but better-sqlite3 loads fine — NOT a native-module problem (likely a held socket/port from a duplicate or stuck instance). Skipping native rebuild.`);
      }
    }

    // 5. Stale lifeline lock — can prevent the lifeline from restarting properly.
    const lockFile = path.join(this.stateDir, 'state', 'lifeline.lock');
    try {
      if (fs.existsSync(lockFile)) {
        const lockAge = Date.now() - fs.statSync(lockFile).mtimeMs;
        if (lockAge > 10 * 60_000) { // 10 minutes
          SafeFsExecutor.safeUnlinkSync(lockFile, { operation: 'src/lifeline/ServerSupervisor.ts:463' });
          healed.push('stale lifeline lock removed');
          console.log(`[Supervisor] Preflight: removed stale lifeline lock (${Math.round(lockAge / 60_000)}m old)`);
        }
      }
    } catch { /* ignore */ }

    // 6. Corrupted .claude/settings.json — unresolved merge conflicts crash every
    // Claude Code session silently. The server stays healthy but no session responds.
    const settingsPath = path.join(this.projectDir, '.claude', 'settings.json');
    try {
      if (fs.existsSync(settingsPath)) {
        const raw = fs.readFileSync(settingsPath, 'utf-8');
        if (raw.includes('<<<<<<<') || raw.includes('>>>>>>>')) {
          console.warn('[Supervisor] Preflight: .claude/settings.json has merge conflicts — repairing');
          const repaired = raw
            .replace(/^<<<<<<< .*\n/gm, '')
            .replace(/^=======\n/gm, '')
            .replace(/^>>>>>>> .*\n/gm, '');
          try {
            JSON.parse(repaired);
            fs.copyFileSync(settingsPath, `${settingsPath}.merge-conflict-backup`);
            fs.writeFileSync(settingsPath, repaired);
            healed.push('settings.json merge conflicts resolved');
            console.log('[Supervisor] Preflight: settings.json repaired');
          } catch {
            console.error('[Supervisor] Preflight: settings.json auto-repair failed — manual fix needed');
          }
        } else {
          JSON.parse(raw); // Validate JSON
        }
      }
    } catch (err) {
      console.error(`[Supervisor] Preflight: .claude/settings.json is invalid JSON: ${err}`);
    }

    if (healed.length > 0) {
      const summary = healed.join(', ');
      console.log(`[Supervisor] Preflight self-heal: ${summary}`);
      return summary;
    }
    return '';
  }

  /**
   * Find a working npm binary. Checks common locations.
   */
  private findNpmPath(): string | null {
    // Try the node that's running us — npm is usually a sibling
    const currentNodeDir = path.dirname(process.execPath);
    const siblingNpm = path.join(currentNodeDir, 'npm');
    if (fs.existsSync(siblingNpm)) return siblingNpm;

    // Common paths
    for (const candidate of ['/opt/homebrew/bin/npm', '/usr/local/bin/npm']) {
      if (fs.existsSync(candidate)) return candidate;
    }

    // Fall back to PATH lookup
    try {
      const which = spawnSync('which', ['npm'], { encoding: 'utf-8', timeout: 5000 });
      if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
    } catch { /* ignore */ }

    return null;
  }

  /**
   * Find a working node binary. Checks common locations.
   */
  private findNodePath(): string | null {
    // Current process is always valid
    if (process.execPath) return process.execPath;

    for (const candidate of ['/opt/homebrew/bin/node', '/usr/local/bin/node']) {
      if (fs.existsSync(candidate)) return candidate;
    }

    try {
      const which = spawnSync('which', ['node'], { encoding: 'utf-8', timeout: 5000 });
      if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
    } catch { /* ignore */ }

    return null;
  }

  // ── Machine-local pairing policy hold (threadline-machine-local-pairing-policy item 6) ──

  /** The open hold, or null. While set, the server is deliberately not started. */
  private policyHold: PairingPolicyHoldIncident | null = null;
  /** The decision key the last incident was raised for, so a re-check does not re-raise it. */
  private policyHoldKey: string | null = null;
  private policyHoldTimer: ReturnType<typeof setInterval> | null = null;
  private policyHoldRecheckMs = 60_000;

  /** The open pairing-policy hold, or null when the supervisor is not holding the server. */
  getPolicyHold(): PairingPolicyHoldIncident | null {
    return this.policyHold;
  }

  /**
   * The single "restricted" reading, from the policy module. A predicate that throws counts as
   * restricted (fail-closed). Without a state directory there is no host policy to read and no
   * managed install either, so the supervisor behaves as today.
   */
  private hostRestrictedByPairingPolicy(): boolean {
    if (!this.stateDir) return false;
    try {
      return isHostRestricted(this.stateDir);
    } catch (err) {
      console.error(`[Supervisor] pairing-policy state unreadable, treating this host as restricted: ${err instanceof Error ? err.message : String(err)}`);
      return true;
    }
  }

  /** Read a build's package.json: whether it declares the policy capability, and its version. Unreadable = lacking. */
  private static readBuildPolicyMarker(packageJsonPath: string): { capable: boolean; version: string | null } {
    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as { version?: unknown; instar?: { capabilities?: unknown } };
      const caps = pkg?.instar?.capabilities;
      return {
        capable: Array.isArray(caps) && caps.includes(POLICY_CAPABILITY),
        version: typeof pkg?.version === 'string' ? pkg.version : null,
      };
    } catch {
      // @silent-fallback-ok — an unmeasurable build counts as lacking the capability (fail-closed).
      return { capable: false, version: null };
    }
  }

  /** The package.json of the build whose `dist/cli.js` is `cliPath`. */
  private static packageJsonForCli(cliPath: string): string {
    return path.join(path.dirname(path.dirname(cliPath)), 'package.json');
  }

  /**
   * The instar CLI the next spawn would run — resolution order:
   *   1. Shadow install (agent's own managed version from AutoUpdater)
   *   2. Current binary location (how the lifeline was started)
   *
   * Shadow install is the agent's private copy at {stateDir}/shadow-install/.
   * The AutoUpdater installs updates there instead of globally, so each agent
   * manages its own version independently.
   */
  private resolveServerCliPath(log: boolean): string {
    let cliPath = path.resolve(__dirname, '../cli.js');
    if (this.stateDir) {
      const shadowCli = path.join(this.stateDir, 'shadow-install', 'node_modules', 'instar', 'dist', 'cli.js');
      if (fs.existsSync(shadowCli)) {
        if (log) console.log(`[Supervisor] Using shadow install: ${shadowCli}`);
        cliPath = shadowCli;
      }
    }
    return cliPath;
  }

  /**
   * Hold the server: do not promote, do not spawn, raise the security-class incident once per
   * distinct decision, and re-check on a timer so a capable install made from the host shell
   * brings the server back without anyone restarting the lifeline. The lifeline stays up.
   */
  private enterPolicyHold(stage: 'restore' | 'spawn', buildPackageJson: string, buildVersion: string | null): false {
    const key = `${stage}|${buildPackageJson}|${buildVersion ?? 'unreadable'}`;
    const built = buildVersion ? `v${buildVersion}` : 'a build whose version could not be read';
    const message = stage === 'restore'
      ? `This machine's server is being held stopped. Its active install is missing, and the earlier build that would normally be put back (${built}) does not carry this machine's Threadline pairing policy, so starting it would release that policy. Jobs on this machine wait, and messages still reach the operator through the lifeline, until a build that carries the policy is installed from the machine itself.`
      : `This machine's server is being held stopped. The build that would start (${built}) does not carry this machine's Threadline pairing policy, so starting it would release that policy. Jobs on this machine wait, and messages still reach the operator through the lifeline, until a build that carries the policy is installed from the machine itself.`;
    const incident: PairingPolicyHoldIncident = {
      severity: 'security', kind: 'machine-pairing-policy-hold', stage, buildPackageJson, buildVersion,
      at: new Date().toISOString(), message,
    };
    this.policyHold = incident;
    this.isRunning = false;
    if (this.policyHoldKey !== key) {
      this.policyHoldKey = key;
      console.error(`[Supervisor] SECURITY: pairing-policy hold (${stage}) — ${message}`);
      this.recordPolicyHoldIncident(incident);
      try {
        this.emit('policyHold', incident);
      } catch (err) {
        console.error(`[Supervisor] policyHold listener failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    this.armPolicyHoldTimer();
    return false;
  }

  /** A durable line in logs/, so the incident survives even if no listener delivered it. */
  private recordPolicyHoldIncident(incident: PairingPolicyHoldIncident): void {
    if (!this.stateDir) return;
    try {
      const logDir = path.join(this.stateDir, 'logs');
      fs.mkdirSync(logDir, { recursive: true });
      fs.appendFileSync(path.join(logDir, 'pairing-policy-hold.jsonl'), JSON.stringify(incident) + '\n');
    } catch (err) {
      console.error(`[Supervisor] could not record the pairing-policy hold incident: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private clearPolicyHold(): void {
    if (!this.policyHold) return;
    console.log('[Supervisor] pairing-policy hold lifted: the build to run now carries the policy, or this host is no longer restricted');
    this.policyHold = null;
    this.policyHoldKey = null;
    this.stopPolicyHoldTimer();
    try { this.emit('policyHoldCleared'); } catch { /* @silent-fallback-ok — observability only */ }
  }

  private armPolicyHoldTimer(): void {
    if (this.policyHoldTimer) return;
    this.policyHoldTimer = setInterval(() => {
      if (this.detached || !this.policyHold) { this.stopPolicyHoldTimer(); return; }
      // Cheap pre-check; spawnServer re-decides authoritatively (after its own restore/preflight).
      if (this.policyHoldStillApplies()) return;
      this.spawnServer();
    }, this.policyHoldRecheckMs);
    this.policyHoldTimer.unref?.();
  }

  private stopPolicyHoldTimer(): void {
    if (this.policyHoldTimer) {
      clearInterval(this.policyHoldTimer);
      this.policyHoldTimer = null;
    }
  }

  /** Whether the disk still calls for a hold (no side effects: no rename, no heal, no event). */
  private policyHoldStillApplies(): boolean {
    if (!this.stateDir || !this.hostRestrictedByPairingPolicy()) return false;
    const active = path.join(this.stateDir, 'shadow-install');
    const previous = path.join(this.stateDir, 'shadow-install.previous');
    if (!fs.existsSync(active) && fs.existsSync(previous)) {
      return !ServerSupervisor.readBuildPolicyMarker(path.join(previous, 'node_modules', 'instar', 'package.json')).capable;
    }
    return !ServerSupervisor.readBuildPolicyMarker(ServerSupervisor.packageJsonForCli(this.resolveServerCliPath(false))).capable;
  }

  private spawnServer(): boolean {
    if (this.detached) { console.log('[Supervisor] spawnServer() after detach — refusing to touch the server session'); return false; }
    if (!this.tmuxPath) return false;

    // An interrupted two-rename update can leave the validated candidate
    // unpromoted. Restore the previous runnable install before any heal/spawn.
    // On a host restricted by its machine-local pairing policy, a predecessor that does not
    // declare the policy capability is NOT restored and nothing is spawned (item 6): the
    // preflight heal is skipped too, so no automatic reinstall fills the slot behind the hold.
    if (this.stateDir) {
      const active = path.join(this.stateDir, 'shadow-install');
      const previous = path.join(this.stateDir, 'shadow-install.previous');
      if (!fs.existsSync(active) && fs.existsSync(previous)) {
        const prevPkg = path.join(previous, 'node_modules', 'instar', 'package.json');
        const marker = ServerSupervisor.readBuildPolicyMarker(prevPkg);
        if (!marker.capable && this.hostRestrictedByPairingPolicy()) {
          return this.enterPolicyHold('restore', prevPkg, marker.version);
        }
        try { fs.renameSync(previous, active); }
        catch (err) { console.error(`[Supervisor] Could not restore previous shadow install: ${err instanceof Error ? err.message : String(err)}`); }
      }
    }

    // Run preflight self-heal before every spawn attempt
    this.preflightSelfHeal();

    try {
      const cliPath = this.resolveServerCliPath(true);

      // Before EVERY spawn, not only a restoring one: on a restricted host the build to run must
      // declare the policy capability, so a crash after an earlier promotion of an older build
      // cannot let a later respawn start it. An unrestricted host spawns exactly as today.
      if (this.stateDir) {
        const buildPkg = ServerSupervisor.packageJsonForCli(cliPath);
        const marker = ServerSupervisor.readBuildPolicyMarker(buildPkg);
        if (!marker.capable && this.hostRestrictedByPairingPolicy()) {
          return this.enterPolicyHold('spawn', buildPkg, marker.version);
        }
      }
      this.clearPolicyHold();

      // Stderr capture: tee to crash log file for fast-exit diagnostics.
      //
      // APPEND, never truncate (2026-10-12, inspec): a truncating `tee` keeps only
      // the LAST spawn's stderr, so in a crash loop every attempt erases the
      // evidence of the one before it and the surviving file describes whichever
      // boot happened to succeed. inspec refused 42 consecutive spawns — each one
      // printing its reason to stderr — and the file still held three unrelated
      // lines from a prior boot, which is why the cause was invisible for hours.
      // Bounded by a size cap so a tight crash loop cannot fill the disk.
      const crashLogDir = this.stateDir ? path.join(this.stateDir, 'logs') : '/tmp';
      try { fs.mkdirSync(crashLogDir, { recursive: true }); } catch { /* ignore */ }
      const crashLogPath = path.join(crashLogDir, 'server-stderr.log');
      try {
        if (fs.statSync(crashLogPath).size > SERVER_STDERR_MAX_BYTES) {
          // Keep the newest slice: at the moment a crash loop has produced the
          // most evidence is exactly the wrong moment to discard all of it.
          const tail = ServerSupervisor.readTailBytes(crashLogPath, SERVER_STDERR_KEEP_BYTES);
          fs.writeFileSync(crashLogPath, tail, 'utf-8');
          console.log(`[Supervisor] server-stderr.log exceeded ${SERVER_STDERR_MAX_BYTES} bytes — kept the last ${SERVER_STDERR_KEEP_BYTES} bytes.`);
        }
      } catch { /* @silent-fallback-ok: no file yet, or unreadable — tee creates it */ }

      // --no-telegram: lifeline owns the Telegram connection, server should not poll
      // Use the agent's node symlink (.instar/bin/node) instead of bare `node` so the
      // server runs the same Node version the native modules were compiled against.
      // Bare `node` resolves to whatever is on PATH in the tmux session, which may be
      // a different major version (e.g. v25 via Homebrew when shadow-install was built
      // with v22), causing better-sqlite3 ABI mismatches and event loop deadlocks.
      const nodeSymlink = this.stateDir ? path.join(this.stateDir, 'bin', 'node') : null;
      const nodeExe = (nodeSymlink && fs.existsSync(nodeSymlink)) ? nodeSymlink : 'node';
      const quotedNode = nodeExe.replace(/'/g, "'\\''");
      const quotedCli = cliPath.replace(/'/g, "'\\''");
      const applicationClass = this.canStartInApplicationClass();
      const nodeCmd = `${applicationClass ? `${TASKPOLICY} -a ` : ''}'${quotedNode}' '${quotedCli}' 'server' 'start' '--foreground' '--no-telegram' 2> >(tee -a '${crashLogPath}' >&2)`;

      // GIT_TERMINAL_PROMPT=0 prevents git operations performed during startup
      // (auto-pull / git-sync) from falling through to an interactive terminal
      // prompt when GIT_ASKPASS fails. Without it, a missing/expired credential
      // helper hangs the bash command behind "Username for 'https://github.com':",
      // which fails the health check and produces a runaway restart loop. tmux
      // `-e` is per-session and survives an existing tmux server (process.env
      // alone does not propagate once tmux is already running).
      //
      // Kill any pre-existing session of this name first. `tmux new-session`
      // fails on a duplicate name, so a lingering/stale session (e.g. a dying
      // server still registered after `kickstart -k`) would otherwise make
      // every respawn attempt throw "duplicate session" and leave the server
      // down. Killing first makes respawn idempotent and race-safe — this is
      // the second half of the P1 fix (the first being start()'s health gate).
      if (this.isServerSessionAlive()) {
        try {
          execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], {
            stdio: 'ignore', timeout: 5000,
          });
          console.log(`[Supervisor] Killed lingering tmux session before respawn: ${this.serverSessionName}`);
        } catch { /* best-effort — new-session below will surface a real failure */ }
      }
      execFileSync(this.tmuxPath, [
        'new-session', '-d',
        '-s', this.serverSessionName,
        '-c', this.projectDir,
        '-e', 'GIT_TERMINAL_PROMPT=0',
        '-e', `INSTAR_SERVER_PROCESSOR_CLASS=${applicationClass ? 'application' : 'ordinary'}`, // shown by GET /health
        ...meteredKeyTmuxArgs(),
        `bash`, '-c', nodeCmd,
      ], { stdio: 'ignore' });

      console.log(`[Supervisor] Server started in tmux session: ${this.serverSessionName}`);
      this.isRunning = true;
      this.spawnedAt = Date.now();
      this.bootingSince = 0; // a fresh process starts a fresh boot episode
      this.startHealthChecks();
      return true;
    } catch (err) {
      console.error(`[Supervisor] Failed to start server: ${err}`);
      return false;
    }
  }

  /**
   * macOS: may the server start with the processor policy of an application? The launchd
   * job's ProcessType does not reach it, because it starts inside tmux; at the ordinary
   * priority its main thread queues behind every build on a busy machine and all
   * conversations stand still. Programs the server starts keep the ordinary priority.
   * Tried on a harmless program before each start: if that fails, the server starts without it.
   */
  private canStartInApplicationClass(): boolean {
    if (process.platform !== 'darwin') return false;
    try {
      execFileSync(TASKPOLICY, ['-a', '/usr/bin/true'], { stdio: 'ignore', timeout: 5000 });
      return true;
    } catch (err) {
      console.warn(`[Supervisor] Server starts at the ordinary processor priority: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /**
   * False only when tmux itself says the session is missing. A probe that could
   * not get an answer (spawn EAGAIN, timeout, tmux socket busy) says nothing about
   * the server, so it counts as alive and the /health checks decide, on their slower
   * clocks (about 60s, longer under load or in startup grace). One clean tmux answer
   * ends the wait. Reading a failed probe as death is what the 2026-11-06 restarts
   * of healthy servers point to.
   */
  private isServerSessionAlive(): boolean {
    if (!this.tmuxPath) return false;
    try {
      execFileSync(this.tmuxPath, ['has-session', '-t', `=${this.serverSessionName}`], {
        stdio: ['ignore', 'ignore', 'pipe'], timeout: 5000,
      });
      return true;
    } catch (err) {
      if (tmuxReportedSessionMissing(err)) {
        // Keep tmux's own words: the 2026-11-06 false restarts left no record of what the probe said.
        console.log(`[Supervisor] tmux says the session is missing: ${String((err as { stderr?: unknown }).stderr).trim()}`);
        return false;
      }
      const reason = err instanceof Error ? err.message.split('\n')[0] : String(err);
      console.warn(`[Supervisor] tmux session check got no answer (${reason}) — not treating the server as gone`);
      return true;
    }
  }

  private startHealthChecks(): void {
    if (this.healthCheckInterval) return;

    // Start SleepWakeDetector to catch short sleeps (10-30s) that the gap-based
    // detection below misses (its 2-minute threshold is too high for brief suspends).
    // On wake, reset failure counters so stale pre-sleep failures don't cascade.
    if (!this.sleepWakeDetector) {
      // Use 15s drift threshold — low enough to catch real sleeps but high enough
      // to avoid false positives from normal OS scheduling jitter (~5-10s on loaded systems)
      // that still cause health check failures during the transition.
      this.sleepWakeDetector = new SleepWakeDetector({ driftThresholdMs: 15_000 });
      this.sleepWakeDetector.on('wake', (event: { sleepDurationSeconds: number }) => {
        // Fix B (supervisor-respawn-guarantee): the same load guard the gap-based
        // check uses. SleepWakeDetector infers a wake from a monotonic-clock drift,
        // which CPU starvation can also produce. Always reset the (possibly stale)
        // failure counters, but only re-arm the startup-grace window (`spawnedAt =
        // now`) when the box is NOT starved — otherwise a starvation false-wake
        // would pin the supervisor in grace and suppress Fix A's recovery of a
        // genuinely-dead server.
        const loadPerCore = this.loadRatioProvider();
        const starved = loadPerCore > this.maxLoadRatio;
        console.log(`[Supervisor] SleepWakeDetector: wake after ~${event.sleepDurationSeconds}s (load ratio ${loadPerCore.toFixed(2)}). Resetting failure counters${starved ? ' (CPU-starved — NOT re-arming startup grace)' : ''}.`);
        this.restartAttempts = 0;
        this.maxRetriesExhaustedAt = 0;
        this.consecutiveFailures = 0;
        this.totalFailures = 0;
        this.totalFailureWindowStart = 0;
        if (!starved) {
          this.spawnedAt = Date.now();
          this.firstSpawnedAt = this.spawnedAt; // fresh episode — re-anchor Fix C ceiling (see gap-check)
          this.wakeTransitionUntil = Date.now() + this.wakeTransitionMs;
        }
      });
      this.sleepWakeDetector.start();
    }

    this.healthCheckInterval = setInterval(() => { void this.runHealthTick(); }, 10_000); // Check every 10 seconds
  }

  /**
   * One health-check tick — extracted from the setInterval callback so a single
   * tick can be driven directly in unit tests (Fix A/B/C, supervisor-respawn-
   * guarantee) and so the wiring-integrity test can assert the loop probes
   * isServerSessionAlive() before honoring any startup-grace early-return.
   */
  private async runHealthTick(): Promise<void> {
      if (this.detached) return; // the lifeline let go of the server (a lifeline-only restart)
      const now = Date.now();

      // Sleep/wake detection: if the gap between health checks is much larger than
      // the poll interval, the machine was likely suspended (e.g., lid close after
      // an auto-update restart). Reset failure counters so brief wake cycles don't
      // exhaust restart attempts before the machine is fully awake.
      if (this.lastHealthCheckAt > 0 && (now - this.lastHealthCheckAt) > this.sleepWakeGapMs) {
        const gapSec = Math.round((now - this.lastHealthCheckAt) / 1000);
        // Fix B (supervisor-respawn-guarantee): a large inter-tick gap is NOT
        // necessarily a machine suspend. Under sustained CPU starvation the event
        // loop stalls for minutes, so 10s ticks arrive 300-980s apart — and the
        // unconditional `spawnedAt = now` below would pin the supervisor in
        // startup-grace forever (the 2026-06-14 trap), suppressing recovery of a
        // server that has actually crashed. Consult system load (the same signal
        // SleepWakeDetector and the CPU-starvation defer already use): if the box
        // is starved, classify the gap as a STALLED EVENT LOOP, not a suspend —
        // reset the failure counters (safe; they may be stale) but do NOT reset
        // `spawnedAt`, so the grace window is not re-armed and Fix A below can act
        // on a genuinely-missing server on this very tick.
        const loadPerCore = this.loadRatioProvider();
        const starvedGap = loadPerCore > this.maxLoadRatio;
        if (starvedGap) {
          console.log(`[Supervisor] Large health-check gap (${gapSec}s) under CPU starvation (load ratio ${loadPerCore.toFixed(2)} > ${this.maxLoadRatio}) — classifying as a stalled event loop, NOT sleep/wake. Resetting failure counters but NOT re-arming startup grace.`);
          this.restartAttempts = 0;
          this.maxRetriesExhaustedAt = 0;
          this.consecutiveFailures = 0;
          this.totalFailures = 0;
          this.totalFailureWindowStart = 0;
          // Deliberately NOT resetting spawnedAt / firstSpawnedAt — see Fix B above.
        } else {
          console.log(`[Supervisor] Sleep/wake detected (${gapSec}s gap). Resetting failure counters.`);
          this.restartAttempts = 0;
          this.maxRetriesExhaustedAt = 0;
          this.consecutiveFailures = 0;
          this.totalFailures = 0;
          this.totalFailureWindowStart = 0;
          // Give the server the full startup grace period from wake time. A
          // genuine suspend/wake is a fresh boot episode, so re-anchor the Fix C
          // grace ceiling too (firstSpawnedAt = now) — otherwise a long sleep
          // would make the wall-clock ceiling fire immediately on the post-wake
          // boot and deny a legitimately slow wake its grace.
          this.spawnedAt = now;
          this.firstSpawnedAt = now;
          this.wakeTransitionUntil = now + this.wakeTransitionMs;
        }
      }
      this.lastHealthCheckAt = now;

      // Agent hard-sleep: when intentionally slept, the server is down BY DESIGN.
      // Skip all health/respawn logic and only watch for a wake-request. This is
      // the single change to the loop's control flow — a pure short-circuit that is
      // a no-op unless a sleep-request was honored (slept === false otherwise).
      if (this.slept) {
        this.checkWakeRequest();
        return;
      }

      // Fix A (supervisor-respawn-guarantee) — MISSING-SESSION OVERRIDE (primary,
      // load-bearing). A startup grace period is a promise about a process that
      // EXISTS and is booting; it must never apply to a process that does not
      // exist. A missing server tmux session is unambiguous death — not subject
      // to sleep/wake or load interpretation. Probe it BEFORE the startup-grace
      // early-return below, so a crashed server is respawned on the very next 10s
      // tick regardless of any spawnedAt reset that pinned us in grace (the exact
      // 2026-06-14 trap that left the server dead for ~2h). A normally-booting
      // server DOES have a live tmux session (created synchronously at spawn; the
      // HTTP listener binds later), so this never fights a legitimate boot — it
      // only fires when the process is genuinely gone. handleUnhealthy() carries
      // the full circuit-breaker / restart-attempt / cooldown accounting, so a
      // genuine crash-loop still trips the breaker rather than hot-spinning.
      if (!this.isServerSessionAlive()) {
        console.log('[Supervisor] Server tmux session is GONE — overriding startup grace and respawning (a missing process is unambiguous death, not a boot).');
        this.handleUnhealthy();
        return;
      }

      // Fix C (supervisor-respawn-guarantee) — ABSOLUTE GRACE CEILING
      // (belt-and-suspenders). Anchor the first spawn of this not-yet-healthy
      // episode so repeated `spawnedAt` resets can never extend the
      // ignore-failures window beyond startupGraceMs × graceCeilingMultiplier of
      // real wall-clock. A server whose session is alive but has NEVER answered
      // /health after 3× the grace window is hung, not booting — past the ceiling
      // we fall through to act on failures normally.
      //
      // Anchor ONLY when the current spawn has not yet answered healthy
      // (lastHealthy < spawnedAt). A healthy tick clears the anchor; without this
      // guard the next tick re-anchored it to the long-past spawnedAt of the
      // running server, so a server healthy for more than 3× grace met its first
      // outage with the ceiling already exceeded, and every respawn in that outage
      // (which resets spawnedAt, not firstSpawnedAt) got only the ~60s
      // alive-but-unresponsive allowance instead of the startup grace (Echo
      // Laptop, 2026-11-21 03:00 PST, fb-6b354765-24a). With the guard, the
      // episode anchors at its first respawn and keeps that anchor across later
      // respawns until the server answers healthy again.
      if (this.spawnedAt > 0 && this.firstSpawnedAt === 0 && this.lastHealthy < this.spawnedAt) {
        this.firstSpawnedAt = this.spawnedAt;
      }
      const graceCeilingExceeded =
        this.firstSpawnedAt > 0 &&
        (now - this.firstSpawnedAt) >= this.startupGraceMs * this.graceCeilingMultiplier;

      // During startup grace period: probe health optimistically but don't act on failures.
      // This allows `lastHealthy` to update as soon as the server is responsive, so
      // TelegramLifeline can forward messages immediately instead of queuing them for
      // the entire grace period. Failures are ignored — the server is still booting.
      if (!graceCeilingExceeded && this.spawnedAt > 0 && (now - this.spawnedAt) < this.startupGraceMs) {
        await this.checkRestartRequest();
        // Optimistic health probe — update lastHealthy on success, ignore failures
        try {
          const alive = await this.checkHealth();
      if (this.detached) return; // detached while the probe was in flight: nothing below may act
          if (alive) {
            this.lastHealthy = Date.now();
            this.firstSpawnedAt = 0; // Fix C: episode resolved healthy — re-anchor next episode
            this.bootingSince = 0;
            this.stuckStartReplaced = false;
            if (!this.isRunning) {
              this.isRunning = true;
              this.emit('serverUp');
            }
          }
          this.replaceStuckStart(now);
        } catch { /* expected during boot — ignore */ }
        return;
      }

      try {
        this.lastHealthProbe = 'down';
        const healthy = await this.checkHealth();
        // (cast: TS keeps the 'down' narrowing from the line above across the awaited call)
        const probe = healthy ? 'healthy' : (this.lastHealthProbe as 'healthy' | 'starting' | 'down');
      if (this.detached) return; // detached while the probe was in flight: nothing below may act
        // Listen early: the boot beacon says the process is alive and still booting. That is
        // not a failure (a slow boot past the grace window must not be restarted mid-boot,
        // topic 21816) and not "up" (nothing may be forwarded into it yet). Bounded: a boot
        // still "starting" after the grace ceiling is treated as a failure like any other.
        // The bound runs from the episode's first spawn (the existing Fix C ceiling) when the
        // supervisor spawned it, else from the first "starting" probe (an adopted server). It is
        // cleared only when the server answers healthy, never by a "down" probe in between.
        // A "starting" answer is progress evidence, so it clears earlier failures: a sync-heavy
        // boot step blocks the beacon too, and its timed-out probes must not add up to a restart
        // of a healthy boot (second review, 2026-11-17). The ceiling stays the backstop: a boot
        // alternating starting and down is restarted once the ceiling passes.
        if (this.replaceStuckStart(now)) return;
        if (probe === 'starting') {
          if (this.bootingSince === 0) this.bootingSince = now;
          const anchor = this.firstSpawnedAt > 0 ? Math.min(this.firstSpawnedAt, this.bootingSince) : this.bootingSince;
          if (!graceCeilingExceeded && now - anchor < this.startupGraceMs * this.graceCeilingMultiplier) {
            this.consecutiveFailures = 0;
            await this.checkRestartRequest();
            return;
          }
        }
        if (healthy) {
          if (!this.isRunning) {
            if (this.maintenanceWaitStartedAt > 0) {
              // Recovering from planned restart — quiet recovery, no notification
              const elapsedMs = Date.now() - this.maintenanceWaitStartedAt;
              console.log(`[Supervisor] Server recovered after planned restart (${Math.round(elapsedMs / 1000)}s downtime)`);
              this.maintenanceWaitStartedAt = 0;
              this.clearPlannedExitMarker();
              // Still replay queued messages (important!) but skip serverDown notification
              this.emit('serverUp');
              // Signal the lifeline to self-restart so it picks up new code
              if (this.pendingUpdateVersion) {
                console.log(`[Supervisor] Update to v${this.pendingUpdateVersion} applied — signaling lifeline self-restart`);
                this.emit('updateApplied', this.pendingUpdateVersion);
                this.pendingUpdateVersion = null;
              }
            } else {
              this.emit('serverUp');
            }
          }
          this.isRunning = true;
          this.lastHealthy = Date.now();
          this.restartAttempts = 0;
          this.consecutiveFailures = 0;
          this.consecutiveBindFailures = 0;
          this.firstSpawnedAt = 0; // Fix C: episode resolved healthy — re-anchor next episode
          this.bootingSince = 0; // listen early: the boot episode is over
          this.stuckStartReplaced = false;

          // F-6: notify any pending Remediator restart-requested entries
          // that the planned restart has completed. Idempotent.
          this.notifyPendingRemediatorRequestsOnHealthy();

          // If circuit breaker was tripped and we recovered, reset it
          if (this.circuitBroken) {
            console.log('[Supervisor] Server recovered after circuit breaker — resetting');
            this.resetCircuitBreaker();
          }
        } else {
          this.consecutiveFailures++;
          if (this.consecutiveFailures >= this.unhealthyThreshold) {
            this.evaluateUnhealthyServer();
          }
        }
      } catch {
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= this.unhealthyThreshold) {
          this.evaluateUnhealthyServer();
        }
      }

      // Check for restart requests from the server (e.g., auto-updater)
      await this.checkRestartRequest();
      // Check for debug restart requests from doctor sessions
      this.checkDebugRestartRequest();
      // Agent hard-sleep: honor a sleep-request written by the live SleepController
      this.checkSleepRequest();
  }

  private stopHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
    if (this.sleepWakeDetector) {
      this.sleepWakeDetector.stop();
      this.sleepWakeDetector = null;
    }
  }

  private async checkHealth(): Promise<boolean> {
    this.lastHealthProbe = await this.probeHealth();
    return this.lastHealthProbe === 'healthy';
  }

  /**
   * One /health probe. `starting`: the boot beacon answered (a 503 marked
   * `x-instar-boot-state: starting`, BootReadiness), so the process is alive and
   * booting but not serving. Since 2026-11-16 the beacon no longer answers 200 there,
   * so every caller that reads 200 as "serving" stays right.
   */
  private async probeHealth(): Promise<'healthy' | 'starting' | 'down'> {
    this.startingStep = null;
    const askedAt = Date.now();
    try {
      const controller = new AbortController();
      // Use 8s timeout — 5s is too aggressive under high CPU load where even localhost
      // HTTP can be delayed by event loop stalls. The health check interval is 10s so
      // 8s still leaves a gap between checks.
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`http://127.0.0.1:${this.port}/health`, {
          signal: controller.signal,
        });
        if (response.ok) return 'healthy';
        if (response.status !== 503 || response.headers.get(BOOT_STATE_HEADER) !== 'starting') return 'down';
        const answer = await response.text(); // bootReadiness (BootHealthBeacon); an answer without a step keeps the long bound
        const [startedAt, phase] = ['startedAt', 'phase'].map((k) => new RegExp(`"${k}":\\s*"([^"]+)"`).exec(answer)?.[1]);
        if (startedAt && phase && Date.now() - askedAt <= this.promptAnswerMs) this.startingStep = `${startedAt} ${phase}`;
        return 'starting';
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return 'down';
    }
  }

  /**
   * Verify the server actually answers /health, retrying a few times so a
   * momentarily-stalled-but-healthy server is not needlessly respawned.
   *
   * Used by start() to distinguish a genuinely-running server (lifeline
   * self-restart while the server stays up → no-op) from a dying/stale tmux
   * session that merely still registers with `has-session` right after a
   * `kickstart -k` (→ must respawn). A live server answers on the first probe;
   * a dead/dying one fails every attempt. Bias: prefer respawning a possibly
   * stalled server over leaving a dead one running invisibly (the P1 bug).
   */
  private async verifyServerResponding(attempts = 3, delayMs = 1500): Promise<boolean> {
    for (let i = 0; i < attempts; i++) {
      if (await this.checkHealth()) return true;
      if (i < attempts - 1) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }
    return false;
  }

  /**
   * Replaces a start that hangs (see stuckStartMs), the way any failed server is replaced. True: this
   * tick is dealt with. A planned restart keeps its own waiting time, so there it can take longer.
   */
  private replaceStuckStart(now: number): boolean {
    const step = this.startingStep;
    const same = this.sameStep;
    // More than a minute without a probe (sleep, a stalled lifeline) proves nothing about the time between.
    if (!step || !same || same.step !== step || now - same.lastAt > 60_000) {
      this.sameStep = step ? { step, since: now, lastAt: now } : null;
      return false;
    }
    same.lastAt = now;
    if (this.stuckStartReplaced || now - same.since < this.stuckStartMs) return false;
    const attempts = this.restartAttempts;
    this.handleUnhealthy();
    if (this.restartAttempts !== attempts) {
      this.stuckStartReplaced = true;
      console.log(`[Supervisor] The start hangs: free to answer, but in the same step ("${step.split(' ')[1]}") for ${Math.round((now - same.since) / 60_000)} minutes. Replacing the server, once.`);
    }
    return true;
  }

  // ── Agent hard-sleep: sleep/wake request handling ─────────────────
  //
  // Mirrors the restart-requested.json lifecycle. The live SleepController writes
  // `state/sleep-requested.json` on a would-sleep verdict; this honors it by
  // STOPPING the server (no respawn) and entering `slept`. The lifeline writes
  // `state/wake-requested.json` on the next inbound message; checkWakeRequest()
  // (called only while slept) respawns the server. A `state/slept-marker.json`
  // records the intentional-sleep so a supervisor reboot — or the fleet watchdog —
  // recognizes "asleep", not "crashed". Spec: docs/specs/agent-hard-sleep-mechanism.md.

  /** Stop the server tmux session and enter `slept`. Honors sleep-requested.json. */
  private checkSleepRequest(): void {
    if (this.detached) return; // the lifeline let go of the server
    if (!this.stateDir || this.slept) return;
    const flagPath = path.join(this.stateDir, 'state', 'sleep-requested.json');
    try {
      if (!fs.existsSync(flagPath)) return;
      const data: WakePlan & { reason?: string; expiresAt?: string } = JSON.parse(fs.readFileSync(flagPath, 'utf-8'));
      // Consume the flag before acting so a processed request cannot loop.
      try { SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'src/lifeline/ServerSupervisor.ts:checkSleepRequest' }); } catch { /* ignore */ }
      const due = wakeDeadline(data);
      if (due <= Date.now() || (data.expiresAt !== undefined && !(Date.parse(data.expiresAt) > Date.now()))) {
        console.log('[Supervisor] Sleep request expired or wake already due — ignoring');
        return;
      }
      console.log(`[Supervisor] Sleep requested (${data.reason ?? 'deep-idle'}) — stopping server to save resources`);
      // Record the intentional sleep BEFORE stopping, so a reboot/watchdog sees it.
      this.writeSleptMarker(data.reason ?? 'deep-idle', data);
      this.wakeDue = due;
      this.slept = true;
      this.isRunning = false;
      // Stop the server tmux session WITHOUT respawning (the wake path respawns).
      if (this.tmuxPath) {
        try {
          execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], { stdio: 'ignore', timeout: 10_000 });
        } catch { /* @silent-fallback-ok — session may already be gone */ }
      }
      this.emit('serverSlept');
    } catch {
      try { SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'src/lifeline/ServerSupervisor.ts:checkSleepRequest:catch' }); } catch { /* ignore */ }
    }
  }

  /** Respawn the server on a wake-request. Called from the health loop ONLY while slept. */
  private checkWakeRequest(): void {
    if (!this.stateDir || !this.slept) return;
    const flagPath = path.join(this.stateDir, 'state', 'wake-requested.json');
    try {
      const requested = fs.existsSync(flagPath);
      if (!requested && Date.now() < this.wakeDue) return;
      if (requested) {
        try { SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'src/lifeline/ServerSupervisor.ts:checkWakeRequest' }); } catch { /* ignore */ }
      }
      console.log('[Supervisor] Wake requested — respawning server');
      this.clearSleptMarker();
      this.slept = false;
      // Give the fresh server the full startup grace from now (mirrors restart path).
      this.spawnedAt = Date.now();
      this.bootingSince = 0;
      this.consecutiveFailures = 0;
      this.restartAttempts = 0;
      this.spawnServer();
      this.emit('serverWoke');
    } catch {
      try { SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'src/lifeline/ServerSupervisor.ts:checkWakeRequest:catch' }); } catch { /* ignore */ }
    }
  }

  private writeSleptMarker(reason: string, { wakeAt, wakeLeadMs }: WakePlan): void {
    const dir = path.join(this.stateDir!, 'state');
    // Let the caller abandon sleep if the supervisor cannot persist the wake plan.
    fs.writeFileSync(path.join(dir, 'slept-marker.json'), JSON.stringify({ sleptAt: new Date().toISOString(), reason, wakeAt, wakeLeadMs }));
  }

  private clearSleptMarker(): void {
    if (!this.stateDir) return;
    try { SafeFsExecutor.safeUnlinkSync(path.join(this.stateDir, 'state', 'slept-marker.json'), { operation: 'src/lifeline/ServerSupervisor.ts:clearSleptMarker' }); } catch { /* ignore */ }
  }

  /** True when a slept-marker is on disk — read at boot so a reboot stays asleep. */
  private sleptMarkerPresent(): boolean {
    if (!this.stateDir) return false;
    try { return fs.existsSync(path.join(this.stateDir, 'state', 'slept-marker.json')); } catch { return false; }
  }

  // ── Restart request handling ──────────────────────────────────────

  /**
   * Check if the server (AutoUpdater) has requested a restart.
   * Called during the health check loop. If a valid request exists,
   * initiate a graceful restart of the server tmux session.
   */
  private async checkRestartRequest(): Promise<void> {
    if (this.detached) return; // the lifeline let go of the server
    if (!this.stateDir) return;
    const flagPath = path.join(this.stateDir, 'state', 'restart-requested.json');

    try {
      if (!fs.existsSync(flagPath)) {
        this.deferredRestartRequestedAt = null;
        this.deferredLeaseRequest = null;
        return;
      }
      const raw = fs.readFileSync(flagPath, 'utf-8');
      if (restartAdmissionTimedOut(flagPath, raw)) return;
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        removeActiveRestartRequestFile(flagPath, raw);
        return;
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        removeActiveRestartRequestFile(flagPath, raw);
        return;
      }


      // Every planned restart writer uses this file, while only AutoUpdater
      // consults its in-process Local Verify hold. The verifier's durable
      // in-flight marker closes that gap for this separate supervisor process.
      const verify = plannedRestartVerifyState(this.stateDir, data);
      if (verify.hold && markPlannedRestartDeferred(this.stateDir, data)) {
        if (this.deferredRestartRequestedAt !== data.requestedAt) {
          this.deferredRestartRequestedAt = data.requestedAt ?? null;
          console.log('[Supervisor] Planned restart deferred for active local verification');
        }
        return; // leave the flag intact; the next health tick rechecks it
      }
      this.deferredRestartRequestedAt = null;

      // Check TTL
      if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()
        && !recentlyRequestedPlannedRestart(this.stateDir, data)) {
        if (!removeActiveRestartRequestFile(flagPath, raw)) return;
        console.log('[Supervisor] Expired restart request — ignoring');
        return;
      }

      // Name the requester plainly. A hand-written flag names nobody; it still restarts
      // (refusing would leave its change unapplied, unannounced), but it is said and recorded.
      const requester = describeRestartRequester(data);
      if (this.plannedLeaseAdmission && data.plannedRestart === true && data.bypassHolds !== true &&
          data.requestedBy !== 'role-change') {
        let admission: 'ready' | 'wait' | 'not-applicable' = 'wait';
        if (requester.attributed && typeof data.requestedAt === 'string') {
          try { admission = await this.plannedLeaseAdmission({ requestedBy: requester.label, requestedAt: data.requestedAt }); }
          catch {
            // @silent-fallback-ok: log once per exact request and continue through the normal hold deadline.
            if (this.failedLeaseAdmissionRequest !== raw) {
              this.failedLeaseAdmissionRequest = raw;
              console.warn('[Supervisor] Could not check planned restart admission; keeping the server running');
            }
          }
        }
        try {
          if (this.detached || fs.readFileSync(flagPath, 'utf-8') !== raw || restartAdmissionTimedOut(flagPath, raw)) return;
        } catch {
          return; // The exact request was withdrawn or cannot still be read.
        }
        if (admission !== 'ready' && admission !== 'not-applicable') {
          if (markRestartAdmissionTimeout(flagPath, raw)) {
            console.warn('[Supervisor] Planned restart admission timed out; keeping the server running');
            return;
          }
          const key = JSON.stringify([requester.label, data.requestedAt]);
          if (this.deferredLeaseRequest !== key) {
            this.deferredLeaseRequest = key;
            console.log('[Supervisor] Planned restart deferred for preferred-holder lease confirmation');
          }
          return;
        }
      }
      this.deferredLeaseRequest = null;
      console.log(typeof data.targetVersion === 'string' && data.targetVersion
        ? `[Supervisor] Restart requested by ${requester.label} for v${data.targetVersion}`
        : `[Supervisor] Restart requested by ${requester.label} (no version change${typeof data.reason === 'string' && data.reason ? `: ${String(data.reason).slice(0, 200)}` : ''})`);

      // RESTART LOOP DETECTION: If we've already restarted for this version,
      // the binary isn't actually updating (npx cache mismatch). Don't loop.
      // Only an UPDATE restart (one naming a targetVersion) can loop that way.
      // A config restart (money-layer enable, threadline connect-enable, the
      // fix command) names none; counting those under one shared "undefined"
      // version that never resets silently skipped every third one.
      const restartCountFile = path.join(this.stateDir!, 'state', 'restart-version-count.json');
      const isUpdateRestart = typeof data.targetVersion === 'string' && data.targetVersion.length > 0;
      let restartCount = 0;
      try {
        if (isUpdateRestart && fs.existsSync(restartCountFile)) {
          const countData = JSON.parse(fs.readFileSync(restartCountFile, 'utf-8'));
          if (countData.targetVersion === data.targetVersion) {
            restartCount = (countData.count ?? 0);
          }
        }
      } catch { /* fresh count */ }

      if (restartCount >= 2) {
        console.log(`[Supervisor] Restart loop detected — already restarted ${restartCount}x for v${data.targetVersion}. Skipping.`);
        if (!removeActiveRestartRequestFile(flagPath, raw)) return;
        // Clean up the count file so it doesn't block future real updates
        try { SafeFsExecutor.safeUnlinkSync(restartCountFile, { operation: 'src/lifeline/ServerSupervisor.ts:853' }); } catch { /* ignore */ }
        return;
      }

      if (!removeActiveRestartRequestFile(flagPath, raw)) return;

      // Increment restart count for this version (update restarts only)
      if (isUpdateRestart) try {
        const stateSubdir = path.join(this.stateDir!, 'state');
        fs.mkdirSync(stateSubdir, { recursive: true });
        fs.writeFileSync(restartCountFile, JSON.stringify({
          targetVersion: data.targetVersion,
          count: restartCount + 1,
          lastRestartAt: new Date().toISOString(),
        }));
      } catch { /* best-effort */ }

      // Enter maintenance wait if this is a planned restart (suppress serverDown alerts)
      if (data.plannedRestart) {
        this.maintenanceWaitStartedAt = Date.now();
        this.pendingUpdateVersion = data.targetVersion ?? null;
        console.log(`[Supervisor] Planned restart — entering maintenance wait (${Math.round(this.maintenanceWaitMs / 60_000)}m window)`);
      }

      // Recorded only once the restart is really going ahead (a request skipped as a loop is
      // not the one that ended this process, so it must never show as previousRestart).
      recordRestartRequest(this.stateDir, data, 'supervisor');

      // Also clean up legacy flag if present
      this.clearLegacyRestartFlag();

      // Clean up any planned-exit marker from ForegroundRestartWatcher
      this.clearPlannedExitMarker();

      // Initiate graceful restart
      this.performGracefulRestart(isUpdateRestart
        ? `update to v${data.targetVersion}`
        : `restart requested by ${requester.label}`);
    } catch {
      // The request may have been replaced after the read. Leave it for the next poll.
    }
  }

  // ── Debug restart request handling (doctor session) ─────────────

  /**
   * Check if a doctor session has requested a restart via HMAC-signed file.
   * Called during the health check loop alongside checkRestartRequest().
   */
  private checkDebugRestartRequest(): void {
    if (!this.stateDir) return;
    const requestPath = path.join(this.stateDir, 'debug-restart-request.json');

    try {
      if (!fs.existsSync(requestPath)) return;

      const raw = fs.readFileSync(requestPath, 'utf-8');
      SafeFsExecutor.safeUnlinkSync(requestPath, { operation: 'src/lifeline/ServerSupervisor.ts:909' }); // consume the request immediately

      const request = JSON.parse(raw);

      // TTL check — reject requests older than 30 minutes
      const requestAge = Date.now() - new Date(request.requestedAt).getTime();
      if (requestAge > 30 * 60_000) {
        console.log(`[Supervisor] Stale debug restart request (${Math.round(requestAge / 60_000)}m old) — discarded`);
        return;
      }

      // HMAC validation
      if (!this.validateRestartHmac(request)) {
        console.warn(`[Supervisor] Invalid HMAC on debug restart request — rejected`);
        return;
      }

      // Sanitize fixDescription before display (self-reported, untrusted)
      const safeDescription = (request.fixDescription || 'no description')
        .replace(/[<>&"']/g, '') // strip HTML-like chars
        .slice(0, 200); // cap length

      console.log(`[Supervisor] Debug session fix (self-reported): ${safeDescription}`);

      // Check if server already recovered
      if (this.healthy) {
        console.log(`[Supervisor] Server already healthy — skipping restart, noting fix`);
        this.emit('debugRestartSkipped', { fixDescription: safeDescription, reason: 'server_already_healthy' });
        return;
      }

      this.emit('debugRestartRequested', { fixDescription: safeDescription, requestedBy: request.requestedBy || 'doctor-session' });

      // Reset circuit breaker and restart
      this.resetCircuitBreaker();
      this.stop().then(() => this.start());
    } catch (err) {
      console.error(`[Supervisor] Error processing debug restart request: ${err}`);
    }
  }

  /**
   * Validate HMAC on a debug restart request using the doctor session secret.
   */
  private validateRestartHmac(request: { requestedAt?: string; fixDescription?: string; hmac?: string }): boolean {
    if (!this.doctorSessionSecret || !request.hmac || !request.requestedAt) return false;

    try {
      const expectedPayload = request.requestedAt + (request.fixDescription || '');
      const expectedHmac = crypto
        .createHmac('sha256', this.doctorSessionSecret)
        .update(expectedPayload)
        .digest('hex');

      // Use timing-safe comparison to prevent timing attacks
      const hmacBuf = Buffer.from(request.hmac, 'hex');
      const expectedBuf = Buffer.from(expectedHmac, 'hex');

      if (hmacBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(hmacBuf, expectedBuf);
    } catch {
      return false;
    }
  }

  // ── F-6: Remediator handshake ───────────────────────────────────
  //
  // Per v2 spec §A15 + v3 §3. The Remediator registers itself, providing
  // a `getCapabilityLeafKey()` callback so the supervisor can verify
  // HMACs on `restart-requested` requests, and a `onRestartComplete`
  // callback so the supervisor can notify the Remediator when a planned
  // restart cycle finishes (advancing the attempt to verify-phase).
  //
  // Registration also writes `.instar/state/supervisor-handshake.json`
  // so a freshly-spawned Remediator can detect the supervisor's
  // handshake protocol version + build id without an in-process handle.
  // The A15 partial-upgrade rule lives Remediator-side: a Remediator
  // whose handshakeVersion is NEWER than the supervisor's must refuse to
  // issue `restart-requested` and fall back to alert-only.

  /**
   * Register a Remediator instance for the handshake. Idempotent; calling
   * twice with the same instance is a no-op. Calling with a different
   * instance replaces the previous registration (last-writer-wins is
   * fine because there is only ever one Remediator per process).
   */
  registerRemediator(remediator: RegisteredRemediator): void {
    this.registeredRemediator = remediator;
    this.writeSupervisorHandshakeFile();
  }

  /** Current handshake protocol version (instance accessor). */
  getHandshakeProtocolVersion(): number {
    return ServerSupervisor.HANDSHAKE_PROTOCOL_VERSION;
  }

  /** Build id used for the A15 partial-upgrade lag check. */
  getSupervisorBuildId(): string {
    return this.supervisorBuildId;
  }

  /** Tests inject; production callers should not need to set this. */
  setSupervisorBuildId(buildId: string): void {
    this.supervisorBuildId = buildId;
    if (this.registeredRemediator) this.writeSupervisorHandshakeFile();
  }

  /**
   * Receive a restart-requested from a Remediator. Verifies, in order:
   *   1. A Remediator is registered.
   *   2. Required fields are present and well-typed.
   *   3. `handshakeVersion` matches the supervisor's (A15 rule).
   *   4. `requestedAt` is within RESTART_REQUEST_MAX_AGE_MS of now.
   *   5. `blastRadius` is in {process, machine}. Tier-2 refuses 'fleet'.
   *   6. The HMAC verifies against the canonical payload using the
   *      Remediator's capability leaf key.
   *
   * On accept, the request is tracked under `pendingRemediatorRequests`
   * and a planned graceful restart is initiated. The Remediator's
   * `onRestartComplete` callback fires once the supervisor sees the
   * restart cycle finish (next healthy tick after a serverRestarting).
   */
  async handleRestartRequested(payload: RestartRequestedPayload): Promise<RestartRequestedReply> {
    const supervisorBuildId = this.supervisorBuildId;
    const supervisorHandshakeVersion = ServerSupervisor.HANDSHAKE_PROTOCOL_VERSION;
    const requestId = (payload && typeof payload.requestId === 'string') ? payload.requestId : '';

    const reject = (reason: string): RestartRequestedReply => ({
      requestId,
      accepted: false,
      reason,
      supervisorHandshakeVersion,
      supervisorBuildId,
    });

    if (!this.registeredRemediator) {
      return reject('no-remediator-registered');
    }

    if (!payload || typeof payload !== 'object') {
      return reject('malformed-payload');
    }
    if (
      typeof payload.requestId !== 'string' || !payload.requestId ||
      typeof payload.runbookId !== 'string' || !payload.runbookId ||
      typeof payload.attemptId !== 'string' || !payload.attemptId ||
      typeof payload.blastRadius !== 'string' ||
      typeof payload.requestedAt !== 'number' || !Number.isFinite(payload.requestedAt) ||
      typeof payload.monotonicTs !== 'bigint' ||
      typeof payload.handshakeVersion !== 'number' || !Number.isInteger(payload.handshakeVersion) ||
      !Buffer.isBuffer(payload.hmac)
    ) {
      return reject('malformed-payload');
    }

    // A15: handshake-version mismatch. We accept ONLY exact equality.
    // A Remediator running a newer handshake than the supervisor must
    // fall back to alert-only (rejection is informative, not negotiation).
    if (payload.handshakeVersion !== supervisorHandshakeVersion) {
      return reject(
        `handshake-version-mismatch: remediator=${payload.handshakeVersion} supervisor=${supervisorHandshakeVersion} ` +
        `(A15 partial-upgrade rule — Remediator must fall back to alert-only)`,
      );
    }

    // Staleness check — requestedAt must be within the window. Future
    // timestamps are also rejected to bound clock-skew abuse.
    const ageMs = Date.now() - payload.requestedAt;
    if (ageMs > ServerSupervisor.RESTART_REQUEST_MAX_AGE_MS || ageMs < -ServerSupervisor.RESTART_REQUEST_MAX_AGE_MS) {
      return reject(`stale: ageMs=${ageMs}`);
    }

    // Blast radius — Tier-2 supervisor handles process + machine restarts.
    // 'fleet' is reserved for a future coordination-protocol surface and
    // is refused by Tier-2 unconditionally.
    if (payload.blastRadius !== 'process' && payload.blastRadius !== 'machine') {
      return reject(`blast-radius-out-of-scope: ${payload.blastRadius}`);
    }

    // HMAC verification — use the Remediator's capability leaf key.
    // Canonical payload format MUST be deterministic; see
    // canonicalRestartRequestedBody() below.
    let expected: Buffer;
    try {
      const key = this.registeredRemediator.getCapabilityLeafKey();
      if (!Buffer.isBuffer(key) || key.length === 0) {
        return reject('invalid-leaf-key');
      }
      const body = canonicalRestartRequestedBody(payload);
      expected = crypto.createHmac('sha256', key).update(body).digest();
    } catch (err) {
      return reject(`hmac-compute-failed: ${(err as Error).message}`);
    }

    if (
      expected.length !== payload.hmac.length ||
      !crypto.timingSafeEqual(expected, payload.hmac)
    ) {
      return reject('invalid-hmac');
    }

    // Accepted. Track the pending request for completion notification,
    // then initiate the planned restart. The graceful-restart path
    // already emits `serverRestarting` and pre-sets maintenance wait via
    // performGracefulRestart(); we wire the completion callback through
    // the next healthy tick (see notifyPendingRemediatorRequestsOnHealthy).
    this.pendingRemediatorRequests.set(payload.requestId, {
      requestId: payload.requestId,
      runbookId: payload.runbookId,
      attemptId: payload.attemptId,
    });

    // Fire-and-forget restart; the request is already tracked and the
    // completion callback fires on the next healthy tick.
    this.maintenanceWaitStartedAt = Date.now();
    void this.performGracefulRestart(`remediator:${payload.runbookId}:${payload.attemptId}`);

    return {
      requestId: payload.requestId,
      accepted: true,
      reason: 'accepted',
      supervisorHandshakeVersion,
      supervisorBuildId,
    };
  }

  /**
   * Notify any pending Remediator restart-requested entries that the
   * server is healthy again. Called from the health-check loop after a
   * serverRestarting → healthy transition. Safe to call repeatedly; each
   * entry is removed after its callback fires so subsequent ticks are
   * no-ops.
   */
  private notifyPendingRemediatorRequestsOnHealthy(): void {
    if (this.pendingRemediatorRequests.size === 0) return;
    if (!this.registeredRemediator) {
      // Lost the registration mid-flight; drop the pending entries so we
      // don't leak memory. The Remediator will time out attempt-side.
      this.pendingRemediatorRequests.clear();
      return;
    }
    for (const [, entry] of this.pendingRemediatorRequests) {
      try {
        this.registeredRemediator.onRestartComplete({ requestId: entry.requestId });
      } catch (err) {
        console.error(`[Supervisor] Remediator onRestartComplete threw: ${(err as Error).message}`);
      }
    }
    this.pendingRemediatorRequests.clear();
  }

  /**
   * Write the supervisor-handshake state file so a freshly-spawned
   * Remediator (post-restart, post-crash, cross-process) can read the
   * supervisor's protocol version + build id without an in-process
   * handle. Best-effort; failure is logged and ignored — the
   * Remediator's A15 fallback then trips, which is the correct fail-safe
   * shape.
   */
  private writeSupervisorHandshakeFile(): void {
    if (!this.stateDir) return;
    try {
      const stateSubdir = path.join(this.stateDir, 'state');
      fs.mkdirSync(stateSubdir, { recursive: true });
      const filePath = path.join(stateSubdir, 'supervisor-handshake.json');
      const body = {
        version: ServerSupervisor.HANDSHAKE_PROTOCOL_VERSION,
        supervisorBuildId: this.supervisorBuildId,
        writtenAt: new Date().toISOString(),
      };
      fs.writeFileSync(filePath, JSON.stringify(body, null, 2));
    } catch (err) {
      console.error(`[Supervisor] Failed to write supervisor-handshake.json: ${(err as Error).message}`);
    }
  }

  /** Test helper — surface pending-request count for assertions. */
  getPendingRemediatorRequestCount(): number {
    return this.pendingRemediatorRequests.size;
  }

  /** Test helper — simulate a healthy tick driving completion notifications. */
  triggerHealthyTickForTests(): void {
    this.notifyPendingRemediatorRequestsOnHealthy();
  }

  // ── Unhealthy handling ──────────────────────────────────────────

  /**
   * Decide what to do about a server that has failed `>= unhealthyThreshold`
   * consecutive health checks. Shared by the health-check loop's two failure
   * paths (unhealthy /health response, and a thrown check).
   *
   *   - Process dead → restart immediately.
   *   - Process alive but unresponsive, below the (load-lenient) threshold →
   *     keep waiting.
   *   - Process alive, threshold reached, but the box is CPU-starved → DEFER the
   *     restart (restarting a starved server only drops the in-flight message
   *     and loops) until starvation eases or the hard cap forces it.
   *   - Process alive, threshold reached, not starved → restart.
   */
  private evaluateUnhealthyServer(): void {
    if (this.detached) return; // the lifeline let go of the server
    if (!this.isServerSessionAlive()) {
      // Process is genuinely gone — restart immediately.
      this.handleUnhealthy();
      return;
    }

    // Server process exists but isn't responding to health checks. Under high
    // CPU load (or during wake transitions), this is normal — the event loop is
    // stalled, not the process dead. Use a much higher threshold to avoid
    // killing a server that would recover on its own.
    const inWakeTransition = Date.now() < this.wakeTransitionUntil;
    const legacyWake = inWakeTransition && this.liveServerMissLimit === undefined;
    const effectiveThreshold = this.liveServerMissLimit ?? (legacyWake ? this.unhealthyThreshold : 6);

    if (this.consecutiveFailures < effectiveThreshold) {
      if (this.consecutiveFailures === this.unhealthyThreshold) {
        console.log(`[Supervisor] Health check failed but server process is alive — waiting for ${effectiveThreshold} consecutive failures before restart (${this.consecutiveFailures}/${effectiveThreshold})`);
      }
    } else if (this.deferRestartForCpuStarvation() || this.deferRestartForInflightSyncOp()) {
      // Defer the restart — either the box is CPU-starved OR a synchronous tmux/tunnel
      // op is in flight on the server's event loop (a ~0-CPU I/O-wait block the CPU
      // guard can't see). In both cases bouncing the server won't help — it only drops
      // the in-flight message and loops. Defer; the next healthy tick resets the counter.
      //
      // `||` ORDER IS LOAD-BEARING: deferRestartForCpuStarvation() has side effects
      // (it samples + accumulates recentLoadRatios / lastSustainedLoadRatio on EVERY
      // call), so it MUST stay the LEFT operand — short-circuiting it would freeze the
      // windowed-load bookkeeping the starvation log + threshold rely on. The inflight
      // defer is a pure read with no such side effect, so it is correct on the right.
      // This CPU-starvation log only fires when the windowed load actually exceeded the
      // threshold (the genuine CPU-starved cause); when the defer was instead due to the
      // in-flight marker, deferRestartForInflightSyncOp() already emitted its own log line.
      if (this.consecutiveFailures === effectiveThreshold && this.lastSustainedLoadRatio > this.maxLoadRatio) {
        console.log(`[Supervisor] Server alive but unresponsive (${this.consecutiveFailures} checks) AND the box is CPU-starved (sustained load ratio ${this.lastSustainedLoadRatio.toFixed(2)} > ${this.maxLoadRatio} over the last ~${this.loadSampleWindow * 10}s) — DEFERRING restart; restarting a starved server only drops in-flight messages. Will force-restart at ${this.starvedRestartCap()} checks (~${this.starvedRestartCap() * 10}s) if it persists.`);
      }
    } else {
      console.log(`[Supervisor] Server process alive but unresponsive for ${this.consecutiveFailures} checks (~${this.consecutiveFailures * 10}s) — restarting`);
      this.handleUnhealthy();
    }

    if (legacyWake) {
      this.consecutiveFailures = 0; // Preserve the existing wake behavior when no override is set.
    }
  }

  /**
   * True when we should hold off restarting an alive-but-unresponsive server
   * because the machine is CPU-starved — but only up to the hard cap. Past the
   * cap we restart regardless (the server may be genuinely hung, not starved).
   *
   * The starvation signal is SUSTAINED, not instantaneous: we record the load
   * ratio on each unresponsive tick and treat the box as starved if it exceeded
   * the threshold at any point in the recent window. This prevents a momentary
   * dip in the oscillating 1-min loadavg from triggering a pointless restart of
   * a server that has been starved the whole time (the 2026-06-17 loop). The
   * window is dropped when the failure streak resets (the server recovered), so
   * stale high samples can't over-defer a later, unrelated unresponsive episode.
   */
  private deferRestartForCpuStarvation(): boolean {
    // Within one unresponsive streak the failure counter strictly increases on
    // each tick (++ before this runs); a new episode restarts at the threshold.
    // So a non-increase means the prior streak ended (the server recovered) —
    // drop the stale samples so they can't over-defer this fresh episode.
    if (this.consecutiveFailures <= this.lastStarvationCheckFailures) {
      this.recentLoadRatios = [];
    }
    this.lastStarvationCheckFailures = this.consecutiveFailures;

    this.recentLoadRatios.push(this.loadRatioProvider());
    if (this.recentLoadRatios.length > this.loadSampleWindow) {
      this.recentLoadRatios.shift();
    }
    this.lastSustainedLoadRatio = Math.max(...this.recentLoadRatios);

    if (!(this.lastSustainedLoadRatio > this.maxLoadRatio)) return false;
    return this.consecutiveFailures < this.starvedRestartCap(); // hard cap — restart even if starved
  }

  /** The force-restart cap while starved: longer than one run when a local-verify run is in flight here. */
  private starvedRestartCap(): number {
    let running = false;
    try { running = this.localVerifyRunInFlight() === true; } catch { running = false; } // @silent-fallback-ok: an unreadable run marker keeps today's 30-check cap
    return running ? this.starvedRunRestartThreshold : this.starvationRestartThreshold;
  }

  /**
   * True when we should hold off restarting an alive-but-unresponsive server
   * because a SYNCHRONOUS subprocess op (a tmux/tunnel call) is in flight on the
   * server's event loop — the ~0-CPU I/O-wait block the CPU-starvation guard
   * cannot see (a sync-spawn wait burns ~0 CPU in the parent, so the load ratio
   * stays low and `deferRestartForCpuStarvation()` returns false). Restarting in
   * that window only drops the in-flight message and loops; the bounded 9s+SIGKILL
   * per-call timeout means the block self-clears, so deferring is the right call.
   *
   * The signal is the cross-process marker mirror file the server writes on every
   * in-flight-op depth transition; the supervisor reads it (the in-memory marker
   * singleton is dead across the process boundary). Bounded the SAME way as the
   * CPU defer — once the unresponsive streak reaches `starvationRestartThreshold`
   * we restart regardless (the server may be genuinely hung, not merely blocked).
   * Both-directions-safe: a marker older than 2×timeout reads `stale` (the marker's
   * own TTL self-heal) ⇒ no defer, and a null/throwing read fails OPEN to restart —
   * so a leaked or unreadable marker can never wedge the supervisor into never
   * restarting a truly dead server.
   */
  private deferRestartForInflightSyncOp(): boolean {
    if (!this.inflightDeferEnabled) return false; // gate off ⇒ legacy (no inflight defer)
    if (this.consecutiveFailures >= this.starvationRestartThreshold) return false; // SAME hard cap as the CPU defer
    let m: { inFlight: boolean; ageMs: number; stale: boolean } | null = null;
    try {
      m = this.inflightMarkerProvider();
    } catch {
      return false; // fail-OPEN to restart — an unreadable marker never blocks recovery of a dead server
    }
    if (!m || !m.inFlight || m.stale) return false;
    this.inflightDeferCount += 1;
    if (this.consecutiveFailures === (this.liveServerMissLimit ?? 6)) {
      console.log(`[Supervisor] Server alive but unresponsive (${this.consecutiveFailures} checks) AND an in-flight sync-op marker is set (ageMs=${m.ageMs}) — DEFERRING restart; a synchronous tmux/tunnel block burns ~0 CPU so the CPU-starvation guard can't see it. Will force-restart at ${this.starvationRestartThreshold} checks if it persists.`);
    }
    return true;
  }

  private handleUnhealthy(): void {
    if (this.detached) return; // a probe that was in flight when the lifeline let go of the server
    // A pairing-policy hold is deliberate, not a crash: its own re-check timer brings the server
    // back once a capable build is in place, so the restart/circuit-breaker ladder stays out of it.
    if (this.policyHold) return;
    // Circuit breaker — periodic retry instead of permanent death
    if (this.circuitBroken) {
      // Phase 1: Fast retries (every 30 min, 3x)
      if (this.circuitBreakerRetryCount < this.maxCircuitBreakerRetries) {
        const elapsed = Date.now() - this.circuitBreakerTrippedAt;
        const nextRetryAt = this.circuitBreakerRetryIntervalMs * (this.circuitBreakerRetryCount + 1);

        if (elapsed >= nextRetryAt) {
          this.circuitBreakerRetryCount++;
          console.log(`[Supervisor] Circuit breaker retry ${this.circuitBreakerRetryCount}/${this.maxCircuitBreakerRetries}`);
          this.emit('serverRestarting', this.circuitBreakerRetryCount);

          // Kill existing session if alive
          if (this.tmuxPath && this.isServerSessionAlive()) {
            this.captureCrashOutput();
            this.cleanupChildProcesses();
            try {
              execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], {
                stdio: 'ignore',
              });
            } catch { /* ignore */ }
          }

          this.spawnServer();
        }
        return;
      }

      // Phase 2: Slow retry — never truly give up. Transient issues (Node version change,
      // disk full, port conflict) often resolve themselves. Try every 2 hours forever.
      //
      // ETERNAL SENTINEL (declared per "No Unbounded Loops" / P19): this loop is the
      // healer of last resort for the server — the sanctioned never-give-up class.
      // Its brakes: rate floor (one attempt per slowRetryIntervalMs, constant cost),
      // and condition-4 observability below — after escalateAfterMs of sustained
      // failure it tells the operator ONCE per episode, then keeps quietly trying.
      if (this.slowRetryStartedAt === 0) {
        this.slowRetryStartedAt = Date.now();
        console.log(`[Supervisor] Circuit breaker fast retries exhausted. Entering slow-retry mode (every ${this.slowRetryIntervalMs / 3600_000}h). Use /lifeline reset for immediate retry.`);
      }

      // Condition 4 — never-give-up must not mean never-tell-anyone. One
      // escalation per episode after the sustained-failure threshold; the
      // latch lives in SlowRetrySentinelEscalation, keyed on this episode.
      if (this.sentinelEscalation.shouldEscalate(this.slowRetryStartedAt)) {
        const hoursStalled = Math.round((Date.now() - this.slowRetryStartedAt) / 3600_000);
        console.log(`[Supervisor] Slow-retry sentinel stalled ${hoursStalled}h without recovery — escalating once (retries continue)`);
        this.emit('sentinelStalled', { hoursStalled, retryIntervalHours: this.slowRetryIntervalMs / 3600_000 });
      }

      const slowElapsed = Date.now() - (this.slowRetryStartedAt + this.slowRetryIntervalMs * Math.floor((Date.now() - this.slowRetryStartedAt) / this.slowRetryIntervalMs));
      if (slowElapsed < 60_000) { // Within 60s of a 2-hour boundary (wider window to avoid missed retries)
        console.log(`[Supervisor] Slow retry attempt (${Math.round((Date.now() - this.slowRetryStartedAt) / 3600_000)}h since circuit breaker exhaustion)`);

        // Kill existing session if alive
        if (this.tmuxPath && this.isServerSessionAlive()) {
          this.captureCrashOutput();
          this.cleanupChildProcesses();
          try {
            execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], {
              stdio: 'ignore',
            });
          } catch { /* ignore */ }
        }

        this.spawnServer();
      }
      return;
    }

    // Check for legacy planned restart flag (backward compatibility with old AutoUpdater)
    if (this.isLegacyPlannedRestart()) {
      if (!this.isServerSessionAlive()) {
        console.log('[Supervisor] Legacy planned restart detected — server session dead. Respawning.');
        this.clearLegacyRestartFlag();
        this.consecutiveFailures = 0;
        this.spawnServer();
        return;
      }
      console.log('[Supervisor] Health check failed but legacy update-restart flag is active — suppressing alert');
      this.consecutiveFailures = 0;
      this.spawnedAt = Date.now();
      return;
    }

    // Check for planned restart (new AutoUpdater with plannedRestart: true, or
    // ForegroundRestartWatcher exit marker). Suppress serverDown during the
    // maintenance wait window — this is expected downtime, not a crash.
    if (this.isPendingPlannedRestart()) {
      if (!this.isServerSessionAlive()) {
        console.log('[Supervisor] Planned restart in progress — server session dead. Respawning.');
        this.consecutiveFailures = 0;
        this.spawnServer();
        return;
      }
      console.log('[Supervisor] Health check failed during planned restart — suppressing alert');
      this.consecutiveFailures = 0;
      return;
    }

    if (this.isRunning) {
      this.isRunning = false;
      this.emit('serverDown', 'Health check failed');
    }
    this.consecutiveFailures = 0; // Reset after triggering action

    // Bind-failure tracking — if the server never reached a healthy /health
    // tick during this spawn cycle (lastHealthy is older than spawnedAt),
    // the spawn produced a process that crashed before binding. After 2+ in
    // a row, preflightSelfHeal will force an aggressive better-sqlite3
    // rebuild on the next attempt.
    if (this.spawnedAt > 0 && this.lastHealthy < this.spawnedAt) {
      this.consecutiveBindFailures++;
      if (this.consecutiveBindFailures >= this.bindFailureEscalationThreshold) {
        console.log(`[Supervisor] Bind-failure escalation armed: ${this.consecutiveBindFailures} consecutive spawns failed before binding. Next preflight will force-rebuild native modules.`);
      }
    }

    // After max retries exhausted, wait for cooldown before trying again.
    // IMPORTANT: Check cooldown BEFORE incrementing totalFailures. Otherwise, passive health check
    // failures during cooldown accumulate and trip the circuit breaker, escalating a recoverable
    // 5-min cooldown into a 30-min circuit breaker stall. Only actual restart failures should
    // count toward the circuit breaker threshold.
    if (this.restartAttempts >= this.maxRestartAttempts) {
      if (this.maxRetriesExhaustedAt === 0) {
        this.maxRetriesExhaustedAt = Date.now();
        console.error(`[Supervisor] Max restart attempts (${this.maxRestartAttempts}) reached. Cooling down for ${this.retryCooldownMs / 1000}s before retrying.`);
      }

      if ((Date.now() - this.maxRetriesExhaustedAt) >= this.retryCooldownMs) {
        console.log(`[Supervisor] Cooldown elapsed. Resetting restart counter.`);
        this.restartAttempts = 0;
        this.maxRetriesExhaustedAt = 0;
      } else {
        return; // Still cooling down — skip totalFailures increment
      }
    }

    // Track total failures for circuit breaker (only incremented for active failure handling, not passive cooldown)
    const now = Date.now();
    if (this.totalFailureWindowStart === 0 || (now - this.totalFailureWindowStart) > this.circuitBreakerWindowMs) {
      // Reset window
      this.totalFailureWindowStart = now;
      this.totalFailures = 0;
    }
    this.totalFailures++;

    // Circuit breaker: too many total failures in the window → trip (but with periodic retry)
    if (this.totalFailures >= this.circuitBreakerThreshold) {
      this.circuitBroken = true;
      this.circuitBreakerTrippedAt = Date.now();
      this.circuitBreakerRetryCount = 0;
      console.error(`[Supervisor] CIRCUIT BREAKER: ${this.totalFailures} failures in ${Math.round(this.circuitBreakerWindowMs / 60000)}m window. Will retry every ${this.circuitBreakerRetryIntervalMs / 60000}m (${this.maxCircuitBreakerRetries}x).`);
      console.error(`[Supervisor] Last crash output:\n${this.lastCrashOutput}`);
      this.emit('circuitBroken', this.totalFailures, this.lastCrashOutput);
      return;
    }

    // Auto-restart with backoff
    this.restartAttempts++;
    const delay = this.restartBackoffMs * Math.pow(2, this.restartAttempts - 1);
    console.log(`[Supervisor] Server unhealthy. Restart attempt ${this.restartAttempts}/${this.maxRestartAttempts} in ${delay}ms`);
    this.emit('serverRestarting', this.restartAttempts);

    setTimeout(() => {
      if (this.detached) return; // the lifeline let go of the server while this restart waited
      // Capture crash output BEFORE killing the tmux session
      if (this.tmuxPath && this.isServerSessionAlive()) {
        this.captureCrashOutput();
        this.cleanupChildProcesses();
        try {
          execFileSync(this.tmuxPath, ['kill-session', '-t', `=${this.serverSessionName}`], {
            stdio: 'ignore',
          });
        } catch { /* ignore */ }
      }

      this.spawnServer();
    }, delay);
  }

  // ── Crash diagnostics ──────────────────────────────────────────

  /**
   * Capture crash output from multiple sources:
   * 1. tmux pane capture (last 50 lines of terminal output)
   * 2. stderr crash log file (tee'd from server process)
   */
  // RULE 3: EXEMPT — this `tmux capture-pane` is a forensic best-effort
  // read of the dead server's terminal scrollback, NOT a state-detector
  // that gates behavior. The result is logged for human triage only; no
  // restart / heal / authority decision branches on its content. It also
  // pre-exists this PR (lifeline-version-skew-recovery) — modifying it
  // is out of scope. See specs/provider-portability/05-state-detection-robustness.md.
  private captureCrashOutput(): void {
    // Try tmux pane capture first
    if (this.tmuxPath) {
      try {
        const output = execFileSync(this.tmuxPath, [
          'capture-pane', '-t', `=${this.serverSessionName}:`, '-p', '-S', '-50',
        ], { encoding: 'utf-8', timeout: 5000 });
        if (output.trim()) {
          this.lastCrashOutput = output.trim();
          console.log(`[Supervisor] Crash output from tmux:\n${this.lastCrashOutput.slice(-500)}`);
          return;
        }
      } catch { // @silent-fallback-ok — capture may fail if session already dead
      }
    }

    // Fallback: read the stderr crash log
    if (this.stateDir) {
      const crashLogPath = path.join(this.stateDir, 'logs', 'server-stderr.log');
      try {
        if (fs.existsSync(crashLogPath)) {
          // Bounded: the log now appends across spawns, so never read it whole.
          const content = ServerSupervisor.readTailBytes(crashLogPath, 65_536);
          const last500 = content.slice(-500).trim();
          if (last500) {
            this.lastCrashOutput = last500;
            console.log(`[Supervisor] Crash output from stderr log:\n${last500}`);
          }
        }
      } catch { /* ignore */ }
    }
  }

  /** Read at most the last `maxBytes` of a file (seek-based; never the whole file). */
  static readTailBytes(filePath: string, maxBytes: number): string {
    const size = fs.statSync(filePath).size;
    const want = Math.min(maxBytes, size);
    if (want <= 0) return '';
    const buf = Buffer.alloc(want);
    const fd = fs.openSync(filePath, 'r');
    try {
      fs.readSync(fd, buf, 0, want, size - want);
    } finally {
      fs.closeSync(fd);
    }
    return buf.toString('utf-8');
  }

  /**
   * Kill child processes (cloudflared, etc.) that were spawned by the server
   * but will become orphans when the tmux session is killed.
   */
  private cleanupChildProcesses(): void {
    this.endProcesses(this.listChildProcesses());
  }

  /** The processes below the server's pane, each with its start time: a number alone can be given to a new process. */
  private listChildProcesses(): Map<number, string> {
    if (!this.tmuxPath) return new Map();
    try {
      const panePid = execFileSync(this.tmuxPath, [
        'list-panes', '-t', `=${this.serverSessionName}`, '-F', '#{pane_pid}',
      ], { encoding: 'utf-8', timeout: 5000 }).trim().split('\n')[0];

      if (!panePid) return new Map();

      const descendants = shellExec(
        `pgrep -P ${panePid} 2>/dev/null; pgrep -g ${panePid} 2>/dev/null`,
      ).trim().split('\n').filter(Boolean).map(Number).filter(n => !isNaN(n));

      return this.processStartTimes([...new Set(descendants)].filter(pid => pid !== parseInt(panePid)));
    } catch { // @silent-fallback-ok — cleanup is best-effort
      return new Map();
    }
  }

  private processStartTimes(pids: number[]): Map<number, string> {
    if (pids.length === 0) return new Map();
    const rows = shellExec(`ps -o pid=,lstart= -p ${pids.join(',')}`).trim().split('\n');
    return new Map(rows.map(row => /^\s*(\d+)\s+(\S.*?)\s*$/.exec(row)).filter(m => m !== null).map(m => [Number(m[1]), m[2]]));
  }

  /** SIGTERM now and SIGKILL after 3 s, only to those that are still the same process. */
  private endProcesses(listed: Map<number, string>): void {
    const same = (): number[] => {
      const now = this.processStartTimes([...listed.keys()]);
      return [...listed.keys()].filter(pid => now.get(pid) === listed.get(pid));
    };
    const remaining = same();
    if (remaining.length === 0) return;
    console.log(`[Supervisor] Cleaning up ${remaining.length} child process(es) before restart: ${remaining.join(', ')}`);
    for (const pid of remaining) {
      try { process.kill(pid, 'SIGTERM'); } catch { /* already dead */ }
    }
    setTimeout(() => {
      if (this.detached) return; // the lifeline let go of the server (and its children) meanwhile
      for (const pid of same()) {
        try { process.kill(pid, 'SIGKILL'); } catch { /* dead */ }
      }
    }, 3000);
  }

  // ── Legacy flag handling (backward compatibility) ──────────────

  /**
   * Check for the legacy update-restart.json flag (written by old AutoUpdater versions).
   * New versions write restart-requested.json instead, handled by checkRestartRequest().
   */
  private isLegacyPlannedRestart(): boolean {
    if (!this.stateDir) return false;
    const flagPath = path.join(this.stateDir, 'state', 'update-restart.json');
    try {
      if (!fs.existsSync(flagPath)) return false;
      const data = JSON.parse(fs.readFileSync(flagPath, 'utf-8'));
      if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()) {
        try { SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'src/lifeline/ServerSupervisor.ts:1217' }); } catch { /* ignore */ }
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  private clearLegacyRestartFlag(): void {
    if (!this.stateDir) return;
    const flagPath = path.join(this.stateDir, 'state', 'update-restart.json');
    try {
      if (fs.existsSync(flagPath)) {
        SafeFsExecutor.safeUnlinkSync(flagPath, { operation: 'src/lifeline/ServerSupervisor.ts:1232' });
        console.log('[Supervisor] Cleared legacy update-restart flag');
      }
    } catch { /* ignore */ }
  }

  // ── Planned restart detection ──────────────────────────────

  /**
   * Check if a planned restart is in progress.
   *
   * Two sources of truth (covers both race scenarios):
   * 1. Internal state: set by checkRestartRequest() when it sees plannedRestart: true
   * 2. Planned-exit marker: written by ForegroundRestartWatcher before process.exit()
   *    when it consumed the restart-requested.json before us
   *
   * Auto-expires after maintenanceWaitMs (default 5 min). If the server doesn't
   * come back within the window, fall back to normal alerting.
   */
  private isPendingPlannedRestart(): boolean {
    // Source 1: Internal state (supervisor saw the flag directly)
    if (this.maintenanceWaitStartedAt > 0) {
      const elapsed = Date.now() - this.maintenanceWaitStartedAt;
      if (elapsed > this.maintenanceWaitMs) {
        console.warn(`[Supervisor] Maintenance wait expired after ${Math.round(elapsed / 1000)}s — falling back to normal alerting`);
        this.maintenanceWaitStartedAt = 0;
        return false;
      }
      return true;
    }

    // Source 2: Planned-exit marker (ForegroundRestartWatcher consumed the flag first)
    if (!this.stateDir) return false;
    const markerPath = path.join(this.stateDir, 'state', 'planned-exit-marker.json');
    try {
      if (!fs.existsSync(markerPath)) return false;
      const data = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));

      // TTL check: marker expires after 10 minutes. If the server hasn't recovered
      // by then, the marker is stale and should not keep suppressing alerts or
      // triggering maintenance-mode respawns indefinitely.
      const markerAge = Date.now() - (new Date(data.exitedAt).getTime() || Date.now());
      const markerTtlMs = 10 * 60_000; // 10 minutes
      if (markerAge > markerTtlMs) {
        console.warn(`[Supervisor] Planned-exit marker expired (${Math.round(markerAge / 60_000)}m old) — clearing and falling back to normal alerting`);
        try { SafeFsExecutor.safeUnlinkSync(markerPath, { operation: 'src/lifeline/ServerSupervisor.ts:1278' }); } catch { /* ignore */ }
        return false;
      }

      // Marker exists and is fresh — enter maintenance wait mode
      console.log(`[Supervisor] Found planned-exit marker (target: v${data.targetVersion}) — entering maintenance wait`);
      this.maintenanceWaitStartedAt = new Date(data.exitedAt).getTime() || Date.now();
      this.pendingUpdateVersion = data.targetVersion ?? null;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Clean up the planned-exit marker written by ForegroundRestartWatcher.
   */
  private clearPlannedExitMarker(): void {
    if (!this.stateDir) return;
    const markerPath = path.join(this.stateDir, 'state', 'planned-exit-marker.json');
    try {
      if (fs.existsSync(markerPath)) {
        SafeFsExecutor.safeUnlinkSync(markerPath, { operation: 'src/lifeline/ServerSupervisor.ts:1301' });
      }
    } catch { /* ignore */ }
  }
}

/**
 * Information about a discovered better-sqlite3 install copy.
 */
export interface BetterSqlite3Copy {
  /** Absolute path to the package directory (contains package.json). */
  packageDir: string;
  /** Absolute path to the compiled .node binary. */
  binaryPath: string;
  /** Absolute path to use as `--prefix` when invoking npm rebuild. */
  prefixDir: string;
}

/**
 * True when a failed `tmux has-session` is tmux answering "no such session" or
 * "no server". tmux also exits 1 when it cannot reach its server, so the exit
 * code alone cannot tell the two apart; the message can.
 */
export function tmuxReportedSessionMissing(err: unknown): boolean {
  const { status, stderr } = (err ?? {}) as { status?: unknown; stderr?: unknown };
  if (typeof status !== 'number') return false; // never ran to an answer
  // With exit-empty off, tmux stays up after its last session ends.
  if (String(stderr ?? '').trim() === 'no current target') return true;
  return /can't find session|no server running|error connecting to .*\(No such file or directory\)/.test(String(stderr ?? ''));
}

/**
 * Scan a node_modules tree for every copy of better-sqlite3 that has a
 * compiled binary. Bounded depth (5) and bounded count (5) to guarantee
 * termination on pathological trees.
 *
 * Why this exists: npm does not always hoist `better-sqlite3` to the top of
 * `shadow-install/node_modules/`. A common shape is the package nested under
 * `instar/node_modules/better-sqlite3/...`. The previous preflight only
 * checked the hoisted path and silently missed the nested copy that was
 * actually being loaded — root cause of the Inspec 2026-04-29 silent
 * crash-loop.
 *
 * Exported for testing.
 */
export function findBetterSqlite3Copies(nodeModulesRoot: string): BetterSqlite3Copy[] {
  const found: BetterSqlite3Copy[] = [];
  const MAX_DEPTH = 5;
  const MAX_COPIES = 5;

  if (!fs.existsSync(nodeModulesRoot)) return found;

  let capHit = false;
  const visit = (dir: string, depth: number): void => {
    if (depth > MAX_DEPTH) return;
    if (found.length >= MAX_COPIES) {
      capHit = true;
      return;
    }
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= MAX_COPIES) return;
      if (!entry.isDirectory()) continue;
      const childPath = path.join(dir, entry.name);
      if (entry.name === 'better-sqlite3') {
        const binaryPath = path.join(childPath, 'build', 'Release', 'better_sqlite3.node');
        if (fs.existsSync(binaryPath)) {
          // The prefix for `npm rebuild` is the parent of the package's
          // node_modules dir — i.e., the package whose deps contain the copy.
          // For a top-level copy (`shadow-install/node_modules/better-sqlite3`),
          // prefix = shadow-install. For a nested copy
          // (`shadow-install/node_modules/instar/node_modules/better-sqlite3`),
          // prefix = shadow-install/node_modules/instar.
          const prefixDir = path.dirname(path.dirname(childPath));
          found.push({ packageDir: childPath, binaryPath, prefixDir });
        }
        // Don't descend into better-sqlite3's own node_modules; deps of
        // better-sqlite3 itself are not better-sqlite3.
        continue;
      }
      // Descend into nested node_modules trees only.
      const nestedNodeModules = path.join(childPath, 'node_modules');
      if (fs.existsSync(nestedNodeModules)) {
        visit(nestedNodeModules, depth + 1);
      }
    }
  };

  visit(nodeModulesRoot, 0);
  if (capHit) {
    console.warn(`[Supervisor] findBetterSqlite3Copies: hit MAX_COPIES=${MAX_COPIES} cap under ${nodeModulesRoot} — additional copies will not be checked. If this is a real install layout (not pathological), raise the cap.`);
  }
  return found;
}

// ── F-6 handshake helpers ───────────────────────────────────────────

/**
 * Canonical, deterministic serialization of a restart-requested payload
 * EXCLUDING the `hmac` field, used as the HMAC input on both sides of
 * the handshake. Field order is fixed and lengths are length-prefixed
 * so a malicious crafter cannot shift bytes across field boundaries.
 *
 * Format (network byte order, big-endian):
 *   "instar-f6-restart-v1\0"          // 21-byte version tag
 *   uint32 version                    // 4 bytes — handshakeVersion
 *   uint8  blastRadiusTag             // 1 = process, 2 = machine, 3 = fleet
 *   uint64 requestedAt (BE)           // wall-clock ms
 *   uint64 monotonicTs (BE)           // hrtime ns
 *   uint32 requestIdLen + requestId   // utf-8
 *   uint32 runbookIdLen + runbookId   // utf-8
 *   uint32 attemptIdLen + attemptId   // utf-8
 *
 * The tag byte for `blastRadius` ensures unknown future values cannot
 * be silently re-cast to a known value at canonicalization time.
 */
export function canonicalRestartRequestedBody(payload: RestartRequestedPayload): Buffer {
  const tag = Buffer.from('instar-f6-restart-v1\x00', 'utf-8');

  const versionBuf = Buffer.alloc(4);
  versionBuf.writeUInt32BE(payload.handshakeVersion >>> 0, 0);

  let blastTag = 0;
  if (payload.blastRadius === 'process') blastTag = 1;
  else if (payload.blastRadius === 'machine') blastTag = 2;
  else if (payload.blastRadius === 'fleet') blastTag = 3;
  // Unknown values become 0 → HMAC mismatch on legitimate side, which is
  // the intended fail-closed shape.
  const blastBuf = Buffer.from([blastTag]);

  const requestedAtBuf = Buffer.alloc(8);
  requestedAtBuf.writeBigUInt64BE(BigInt(Math.max(0, Math.floor(payload.requestedAt))), 0);

  const monoBuf = Buffer.alloc(8);
  // monotonicTs is `bigint`; clamp non-negative for unsigned write.
  const mono = payload.monotonicTs >= 0n ? payload.monotonicTs : 0n;
  monoBuf.writeBigUInt64BE(mono, 0);

  const writeStr = (s: string): Buffer => {
    const body = Buffer.from(s, 'utf-8');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(body.length, 0);
    return Buffer.concat([len, body]);
  };

  return Buffer.concat([
    tag,
    versionBuf,
    blastBuf,
    requestedAtBuf,
    monoBuf,
    writeStr(payload.requestId),
    writeStr(payload.runbookId),
    writeStr(payload.attemptId),
  ]);
}

/**
 * True when a local-verify run is in flight on this machine: the service's
 * `<stateDir>/state/local-verify/inflight.json` exists and names a live pid. Absent,
 * unparseable, no pid or a dead pid all read false (the supervisor keeps its 30-check cap).
 */
export function defaultLocalVerifyRunInFlight(stateDir: string | null): () => boolean {
  return () => {
    if (!stateDir) return false;
    return ['inflight.json', 'inflight.json.slot1'].some(name => {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'local-verify', name), 'utf-8')) as { pid?: unknown };
        const pid = raw?.pid;
        if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 1) return false;
        process.kill(pid, 0);
        return true;
      } catch {
        return false; // @silent-fallback-ok: no readable live run marker means no run in flight
      }
    });
  };
}
