/**
 * Multi-machine coordinator — orchestrates distributed agent lifecycle.
 *
 * Brings together HeartbeatManager, MachineIdentityManager, SecurityLog,
 * and NonceStore into a single coordinator that the server lifecycle uses.
 *
 * Responsibilities:
 * - Determine this machine's role on startup (awake/standby)
 * - Periodic heartbeat writes (awake) / monitoring (standby)
 * - Auto-failover when the awake machine goes silent
 * - StateManager read-only enforcement on standby
 * - Graceful shutdown handoff attempt
 *
 * Part of Phase 5 (distributed coordination).
 */

import { isBelowFence } from './meshVerbFenceClass.js';
import { EventEmitter } from 'node:events';
import { classifyCadenceLiveness } from './cadenceLiveness.js';
import fs from 'node:fs';
import path from 'node:path';
import { MachineIdentityManager } from './MachineIdentity.js';
import { HeartbeatManager } from './HeartbeatManager.js';
import { SecurityLog } from './SecurityLog.js';
import { NonceStore } from './NonceStore.js';
import type { StateManager } from './StateManager.js';
import type { LeaseCoordinator, LeaseHoldVerdict } from './LeaseCoordinator.js';
import { SEAMLESSNESS_PROTOCOL_VERSION } from './seamlessnessConfig.js';
import { FailureEpisodeLatch } from './FailureEpisodeLatch.js';
import { ChurnBreaker } from './churnBreaker.js';
import { writePollIntent, readPollActive, pidAlive } from './pollIntent.js';
import { resolveDevAgentGate } from './devAgentGate.js';
import { poolPollerVerdict } from './pollerCount.js';
import { decideNobodyPollingClaim, sharedG2NobodyPollingLedger } from './nobodyPollingRecovery.js';
import { applyNobodyPollingRecovery } from './nobodyPollingActuator.js';
import { serveProgressFresh } from './serveProgress.js';
import { decideZombieRelinquish, sharedG1ZombieRelinquishLedger } from './zombieRelinquish.js';
import { getCurrentBootId } from '../server/boot-id.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { MachineRole, MachineIdentity, MultiMachineConfig, CoordinationMode } from './types.js';
import { onRestartRequested, onRestartWithdrawn, setRestartSignalDeadlineMs } from './restartRequestSignal.js';
import { UNSIGNED_WINDOW_CEILING_MS } from './BootClaimHold.js';
import { REQUEST_POLL_MS as RESTART_REQUEST_POLL_MS, nextRequestPollMs } from './LeaseContinuity.js';

// planned-restart-keeps-lead §1 step 1 — the request-file poll's cadence decision (nextRequestPollMs) is modeled by
// the planned-restart-lease-continuity controller in src/testing/selfActionRegistry.ts (declared in LeaseCoordinator.ts).
/** planned-restart-keeps-lead §2 — initializeLease waits this long for the reclaim's verdict. */
const RECLAIM_WAIT_MS = 120_000;
/** Longest start-up wait for the boot hold's end on a machine that led last; silent peers settle it in about 60 s. */
const BOOT_HOLD_WAIT_MS = 90_000;

/** Observability shape for /health.multiMachine.syncStatus (spec §11). */
export interface MultiMachineSyncStatus {
  enabled: boolean;
  role: MachineRole;
  leaseHolder: string | null;
  leaseEpoch: number;
  holdsLease: boolean;
  /** 'clear' | 'contested' (more than one live-awake machine, or a latched pull-contest) | 'self-suspended'. */
  splitBrainState: 'clear' | 'contested' | 'self-suspended';
  protocolVersion: number;
  /**
   * machine-coherence-guard §5b — the number of machines currently awake. DERIVED
   * FROM LIVE STATE, not last-written registry symbols: on a lease+pull mesh it is
   * the lease-live count (self holds + distinct fresh/live/self-claiming peers);
   * on a git-only mesh it degrades to the registry-role count; on a read failure
   * it is `null` (honest, never a silent 0). `awakeMachineCountSource` names which
   * basis spoke — always read the two together.
   */
  awakeMachineCount: number | null;
  /** Which basis produced `awakeMachineCount` (machine-coherence-guard §5b, D5). */
  awakeMachineCountSource: 'lease-live' | 'registry-roles' | 'unavailable';
  /**
   * planned-restart-keeps-lead — the restart episode open on this holder, or null. Machine-local and
   * in-memory: only the holder has one, and it says what the holder is doing with its lease.
   */
  pendingRestart?: { requestedBy: string; since: string; windowMs: number } | null;
  /** lease-lapse-deferred-role-restart — an active role-restart deferral, or null. Machine-local, in-memory. */
  deferredRoleRestart?: { since: string; graceEndsAt: string; epochAtDefer: number } | null;
  /** Once-per-process lease backing-store decision made during server boot. */
  leaseMedium?: {
    medium: 'git' | 'local' | 'unchecked';
    reason: string;
    store: 'GitLeaseStore' | 'LocalLeaseStore';
  };
  /**
   * multi-machine-lease-self-heal observability (Agent Awareness). F1 tick-watchdog
   * health — answers "did the watchdog fire?" / "is it disarmed?". `lastTickAgeMs`
   * is the monotonic age of the last main-tick run (a large value = the tick has
   * stalled). `preferredAwakeMachineId` echoes the F4 config (null = off).
   */
  leaseTickWatchdog?: { lastTickAgeMs: number; reArmCount: number; disarmed: boolean };
  preferredAwakeMachineId?: string | null;
  /**
   * multi-transport-mesh-comms — the KINDS of mesh endpoint THIS machine currently
   * advertises (e.g. ['tailscale','lan','cloudflare']). Kind-only by design: the
   * raw private IPs appear ONLY on the Bearer-authed /health detail, never the
   * unauthenticated basic check (Decision 15). Empty/absent ⇒ mesh transport off
   * or no ropes advertised yet.
   */
  meshEndpoints?: string[];
  /**
   * U4.3 (u4-3-breaker-recovery-probe §3) — per-(peer, kind) rope health served
   * from the PeerEndpointResolver.snapshot() seam via the RopeRecoveryProber's
   * registration handle (`attachRopeHealthProvider`). Present ONLY when the
   * prober is wired (dev-gate live); `syncStatus` itself is only ever serialized
   * on the AUTHED /health branch, so mesh topology never leaks unauthenticated.
   * Kind + counters only — no URLs/IPs (Decision 15 content scrub).
   */
  ropeHealth?: Array<{
    peer: string;
    kind: string;
    state: 'healthy' | 'dead' | 'exhausted';
    consecutiveFailures: number;
    recoveryStreak: number;
    lastResultAt: number | null;
    lastProbeAt: number | null;
    nextProbeDueAt: number | null;
  }>;
}

// ── Constants ────────────────────────────────────────────────────────

const HEARTBEAT_WRITE_INTERVAL_MS = 2 * 60_000; // Write heartbeat every 2 min
const HEARTBEAT_CHECK_INTERVAL_MS = 2 * 60_000;  // Check heartbeat every 2 min
const TICK_WATCHDOG_INTERVAL_MS = 60_000;  // F1b — independent tick-stall watchdog cadence
const DEFAULT_FAILOVER_TIMEOUT_MS = 15 * 60_000;  // 15 min before failover
/** Cross-Machine Coherence — default active lease-PULL cadence over the tunnel. */
const DEFAULT_LEASE_PULL_INTERVAL_MS = 5_000;
/**
 * B3 (multimachine-lease-poll-robustness) — the dedicated renew timer fires at
 * `clamp(leaseTtlMs × RENEW_SAFETY_FACTOR, [MIN, MAX])` so a holder renews (same
 * epoch) BEFORE its lease lapses, instead of re-acquiring at epoch+1 on the slow
 * heartbeat tick. Default TTL 60s → 30s renew cadence (well under TTL).
 */
const RENEW_SAFETY_FACTOR = 0.5;
const MIN_RENEW_INTERVAL_MS = 5_000;
const MAX_RENEW_INTERVAL_MS = 60_000;
/**
 * ACT-1308 — after an UNCONFIRMED renewal, retry after this fraction of the renew
 * interval instead of waiting a full interval. renew() keeps the old expiry when a
 * broadcast goes unconfirmed, so with TTL = 2 × interval the next regular tick
 * lands exactly on that expiry (plus timer drift) and finds the lease already
 * lapsed. A retry at interval/4 (7.5s at the default 30s) lands well inside it.
 */
const RENEW_RETRY_FRACTION = 0.25;
const MIN_RENEW_RETRY_MS = 1_000;
/**
 * B1 — how often an UNCHANGED lease-derived poll intent is rewritten so its `ts`
 * stays inside the consumer's staleness bound (TelegramLifeline reads it with
 * `maxStaleMs: 90_000`; past that the record is treated as "no current opinion").
 * 30s leaves a 3× margin while keeping the write off every lease tick.
 */
const POLL_INTENT_REFRESH_MS = 30_000;
/** Evidence only: how long after a silent-standby relinquish to look for a new holder. */
const SILENT_STANDBY_EVIDENCE_CHECK_MS = 5 * 60_000;

// ── Types ────────────────────────────────────────────────────────────

export interface CoordinatorConfig {
  /** State directory (.instar) */
  stateDir: string;
  /** Multi-machine config from config.json */
  multiMachine?: MultiMachineConfig;
  /**
   * developmentAgent dark-feature gate (B3 — multimachine-lease-poll-robustness).
   * When a leaseSelfHeal sub-feature OMITS its `enabled` flag, the coordinator
   * resolves it `enabled ?? !!developmentAgent` (live on a dev agent, dark on the
   * fleet). Threaded from the server's top-level `config.developmentAgent`.
   */
  developmentAgent?: boolean;
  /**
   * U4.4 (lease hand-back) — invoked once per lease PULL tick (~5s), AFTER the
   * pull folded peer state in. The hand-back reconciler's observation rides
   * this existing tick (spec: "no new dial loop"); the callback is throw-
   * guarded so an observer fault can never wedge the pull loop.
   */
  onLeasePullTick?: () => void;
}

export interface CoordinatorEvents {
  /** Emitted when this machine should promote to awake */
  promote: () => void;
  /** Emitted when this machine should demote to standby */
  demote: () => void;
  /** Emitted when auto-failover triggers */
  failover: (reason: string) => void;
  /** Emitted on role change */
  /**
   * Emitted on role change. `reason` names the transition (lease-lapse-deferred-role-restart): only
   * `lease-tick` is this machine's own fence; listeners that ignore it are unaffected.
   */
  roleChange: (from: MachineRole, to: MachineRole, reason?: string) => void;
}

// ── Coordinator ──────────────────────────────────────────────────────

export class MultiMachineCoordinator extends EventEmitter {
  private identityManager: MachineIdentityManager;
  private heartbeatManager: HeartbeatManager;
  private securityLog: SecurityLog;
  private nonceStore: NonceStore;
  private state: StateManager;
  private config: CoordinatorConfig;
  private _role: MachineRole = 'standby';
  private _identity: MachineIdentity | null = null;
  private _enabled: boolean = false;
  private heartbeatWriteTimer: ReturnType<typeof setInterval> | null = null;
  /**
   * Heartbeat-write failure episode accounting ("No Unbounded Loops" / P19,
   * Eternal Sentinel condition 4). writeHeartbeat() throws raw fs errors
   * (ENOSPC, EACCES) — pre-fix, a throw inside the 2-min timer tick escaped as
   * an uncaughtException and CRASHED the awake holder (the worst possible cost
   * for one failed attempt), while a hypothetical swallowed failure would have
   * gone silent until a peer force-failed-over. Now: each tick's write is
   * guarded, the first failure of an episode logs once, a sustained episode
   * raises ONE degradation signal (before the peer failover horizon), recovery
   * logs once and re-arms. The write keeps being attempted every tick forever
   * — this writer is the awake machine's liveness voice; persistence is the
   * point.
   */
  private readonly hbWriteEpisode = new FailureEpisodeLatch({ signalAfterMs: 6 * 60_000 });
  private heartbeatCheckTimer: ReturnType<typeof setInterval> | null = null;
  /**
   * B3 (multimachine-lease-poll-robustness) — dedicated renew timer (TTL/2),
   * decoupled from the slow heartbeat-check timer so a held lease never lapses
   * between renewals. Null unless resilientRenew resolves on (dev-gate) AND a
   * leaseCoordinator is attached.
   */
  private leaseRenewTimer: ReturnType<typeof setInterval> | null = null;
  private leaseRenewing: boolean = false;
  /** planned-restart-keeps-lead — the 2 s request-file poll (backs off on a read error) and the signal subscriptions. */
  private restartPollTimer: ReturnType<typeof setTimeout> | null = null;
  private restartPollIntervalMs = RESTART_REQUEST_POLL_MS;
  private restartSignalDetach: Array<() => void> = [];
  private reclaimNudgeTimer: ReturnType<typeof setTimeout> | null = null;
  private probeListenerDetach: (() => void) | null = null;
  /** ACT-1308 — one-shot retry armed after an unconfirmed renewal. */
  private leaseRenewRetryTimer: ReturnType<typeof setTimeout> | null = null;
  /** ACT-1308 — logged once per episode when the renew tick skips while we are still the named holder. */
  private leaseRenewSkipLogged = false;
  private leaseRenewStartLogged: boolean = false;
  private readonly originLeaseRenewalOwners = new Set<symbol>();
  private leaseRenewStopped = false;
  /**
   * B2 (multimachine-lease-poll-robustness, Decision 8) — the lease flap
   * circuit-breaker. Lazily built when the churnDetector gate resolves on.
   */
  private churnBreaker: ChurnBreaker | null = null;
  /**
   * B1 (multimachine-lease-poll-robustness, Decision 5) — a per-PROCESS boot id
   * stamped into the poll-intent file so the lifeline can tell a current intent
   * from one left by a prior incarnation of this server.
   */
  private readonly bootId = `${process.pid}-${process.hrtime.bigint().toString(36)}`;
  /**
   * B1 — throttle state for the per-reconcile poll-intent republish. `key` is the
   * last SUCCESSFULLY written `shouldPoll|role|leaseEpoch`; the timestamp is when
   * that write landed. See `publishLeasePollIntent`.
   */
  private lastPollIntentKey: string | null = null;
  private lastPollIntentWriteMs = 0;
  /** Integrated-Being v1 — tracks whether we've already emitted the
   *  per-machine-ledger warning this boot. Spec §Multi-machine. */
  private integratedBeingWarningEmitted: boolean = false;
  /**
   * Cross-Machine Seamlessness §6 — the fenced lease is the authority for
   * "awake". When attached, holdsLease() gates the hot path (the structural
   * demotion the Phase-0 split-brain was missing). Null on single-machine /
   * non-git meshes, where the heartbeat path remains the authority.
   */
  private leaseCoordinator: LeaseCoordinator | null = null;
  private leaseTicking: boolean = false;
  /**
   * Cross-Machine Coherence — the active lease-PULL loop. A self-rearming
   * (jittered) timer that asks each peer for its current lease at a constant
   * cadence, independent of holder liveness. `leasePullContested` latches a
   * pull-discovered same-epoch split-brain for the Near-Silent surface
   * (getSyncStatus → dashboard) that the registry awakeMachineCount misses in a
   * git-less mesh where each machine only sees itself as awake.
   */
  private leasePullTimer: ReturnType<typeof setTimeout> | null = null;
  private leasePulling: boolean = false;
  private leasePullContested: boolean = false;
  private leasePullStopped: boolean = false;
  /**
   * Cross-Machine Coherence §Problem A — the active CONTESTED-RESOLUTION state.
   * When a same-epoch contested split-brain is detected (a git-less LocalLeaseStore
   * leapfrog), a deterministic tie-break (lower machineId wins) drives a ONE-SHOT
   * resolution per episode: the loser relinquishes, the winner advances once to
   * N+1. `key` is the unordered {machineIdA, machineIdB} pair (epoch-independent,
   * so it SURVIVES the leapfrog where the epoch changes each tick); `resolved`
   * latches the one-shot (no per-tick re-relinquish/re-advance churn); `cycles`
   * counts pull ticks the episode persisted; `escalated` dedupes the bounded
   * K-cycle escalation. Cleared on the falling edge (contested resolved).
   */
  private contestedEpisode: { key: string; cycles: number; resolved: boolean; escalated: boolean } | null = null;

  /**
   * multi-machine-lease-self-heal F1 — the tick self-heal watchdog state.
   * `lastTickRunMonoMs` is stamped on the OBSERVER's own monotonic clock at the
   * TOP of checkHeartbeatAndAct (before any early-return, so a solo agent stamps
   * a healthy advancing value and the watchdog stays a no-op). `*StartMonoMs`
   * stamp when a reentrancy guard is taken, so the watchdog can distinguish a
   * legitimately-slow in-flight tick (leave alone) from a stuck guard (reset).
   * `watchdogReArmTimes` is a rolling window of re-arm timestamps for self-disarm.
   */
  private tickWatchdogTimer: ReturnType<typeof setInterval> | null = null;
  /** Positive evidence that the main monitor interval was installed. Before
   * its first callback this is the cadence baseline; a missing first tick can
   * therefore become provably stale without treating bare zero as failure. */
  private heartbeatMonitorArmedMonoMs: number = 0;
  private lastTickRunMonoMs: number = 0;
  private leaseTickStartMonoMs: number = 0;
  private leasePullStartMonoMs: number = 0;
  private watchdogReArmTimes: number[] = [];
  private watchdogDisarmed: boolean = false;
  // F6 (Degradation Is an Event): per-stall-EPISODE dedup so the FIRST re-arm of a
  // genuine lease-tick stall surfaces to the user ONCE — not every re-arm (flood),
  // and not only on the runaway self-disarm. Reset when a real tick resumes.
  private leaseStallSurfaced: boolean = false;
  /** F3 — per-incarnation latch so a silent standby relinquishes its held lease once. */
  private silentStandbyRelinquished: boolean = false;
  /** Evidence only: when to check whether anyone took the lease a silent standby gave up. */
  private silentStandbyEvidenceCheckAtMs: number | null = null;
  /** Evidence only: the last G2 decision recorded, so a repeated decision is not a row per cadence. */
  private g2EvidenceKey: string | null = null;
  /** Evidence only: the last poll intent recorded, and an open write-failure episode. */
  private pollIntentEvidence: boolean | null = null;
  private pollIntentWriteFailEvidenced = false;
  /** Evidence only: the open churn-breaker latch episode. */
  private churnEvidenceLatched = false;
  private churnEvidenceExhausted = false;
  /**
   * U4.3 — the rope-health registration handle (the resolver instance is a
   * closure-local in server.ts; the prober registers its merged view here so
   * getSyncStatus can serve `ropeHealth` on the authed /health). Null = prober
   * not wired (dev-gate dark) → the field is simply absent.
   */
  private ropeHealthProvider: (() => NonNullable<MultiMachineSyncStatus['ropeHealth']>) | null = null;
  /** lease-lapse-deferred-role-restart — deferral status seam and the last role-transition reason. */
  private deferredRoleRestartProvider: (() => MultiMachineSyncStatus['deferredRoleRestart']) | null = null;
  private lastRoleTransitionReason: string | undefined;
  /** lease-lapse-deferred-role-restart §2.3 — renew-timer callback gaps (monotonic, bounded). */
  private lastRenewCallbackMono = 0;
  private renewCallbackGaps: Array<{ atMono: number; gapMs: number }> = [];
  private holdingEdgeObserver: ((holds: boolean) => void) | null = null;
  private acquireAttemptObserver: ((acquired: boolean) => void) | null = null;
  private lastObservedHolding: boolean | null = null;
  private leaseMediumProvider: (() => NonNullable<MultiMachineSyncStatus['leaseMedium']>) | null = null;
  /**
   * U4.3 — lease-pull tick listeners (the probe CARRIER: "no new scheduler, no
   * new loop" — the prober attaches here and rides the existing ~5s pull tick).
   * Each listener is error-isolated; a throwing listener never breaks the pull.
   */
  private leasePullTickListeners: Array<() => void> = [];

  constructor(state: StateManager, config: CoordinatorConfig) {
    super();
    this.state = state;
    this.config = config;
    this.identityManager = new MachineIdentityManager(config.stateDir);
    this.securityLog = new SecurityLog(config.stateDir);
    this.nonceStore = new NonceStore(path.join(config.stateDir, 'state'));

    // HeartbeatManager gets created once we know our machine ID
    this.heartbeatManager = null as any; // Initialized in start()
  }

  // ── Getters ──────────────────────────────────────────────────────

  /** Whether multi-machine is enabled (has identity). */
  get enabled(): boolean { return this._enabled; }

  /** This machine's current role. */
  get role(): MachineRole { return this._role; }

  /** This machine's identity (null if not initialized). */
  get identity(): MachineIdentity | null { return this._identity; }

  private leaseHold: (() => boolean) | null = null;

  /** A condition that keeps this machine from taking the lease. It never gives one up. */
  setLeaseHold(hold: () => boolean): void { this.leaseHold = hold; }

  /** When a peer's lease was last seen, on this machine's clock, or null. */
  leaseObservedAt(machineId: string): number | null {
    return this.leaseCoordinator?.peerLeaseObservations().get(machineId)?.observedAtMs ?? null;
  }

  /** Whether this machine is the awake (primary) machine. */
  get isAwake(): boolean { return this._role === 'awake'; }

  /**
   * A SILENT standby (telegramPolling:false — the operator explicitly muted this
   * machine so it never owns the Telegram poll) is LEASE-OBSERVE-ONLY: it never
   * acquires/renews its own lease, it only observes the primary's broadcast and
   * resolves leaseHolder to the primary. Rationale: the git-less LocalLeaseStore
   * has no shared compare-and-swap, so a standby that acquires its own lease at
   * boot (before it has observed the primary's broadcast) leapfrogs epochs with
   * the primary and never adopts it as holder — leaving the standby unable to
   * authenticate the primary's router-only MeshRpc commands (the 2026-05-31
   * cross-machine-transfer split-brain). A muted standby auto-grabbing the awake
   * role would also be incoherent (awake yet not serving Telegram). Failover for
   * such a machine is a deliberate un-mute (telegramPolling → true), not auto.
   */
  get isLeaseObserveOnly(): boolean {
    return this.resolvedLeaseRole() === 'observe-only';
  }

  /**
   * multi-machine-lease-self-heal M3 — the first-class lease-participation mode,
   * decoupled from the overloaded `telegramPolling` flag. Explicit
   * `leaseSelfHeal.leaseRole` wins; otherwise derive from `telegramPolling`
   * (===false ⇒ 'observe-only', else 'active') for back-compat. ('deferential'
   * is an F4 concept handled separately; only 'observe-only' gates acquisition
   * here so F4's down-preferred failover is never accidentally suppressed.)
   */
  private resolvedLeaseRole(): 'active' | 'observe-only' | 'deferential' {
    const explicit = this.config.multiMachine?.leaseSelfHeal?.leaseRole;
    if (explicit === 'active' || explicit === 'observe-only' || explicit === 'deferential') return explicit;
    return this.config.multiMachine?.telegramPolling === false ? 'observe-only' : 'active';
  }

  /**
   * F4 (preferred-awake, opt-in; null = off) — should THIS machine defer (not
   * contend for the lease) right now? True iff a `preferredAwakeMachineId` is
   * configured, it names a DIFFERENT machine (we are NOT the preferred), and that
   * preferred machine is currently a HEALTHY holder. A machine that IS the
   * preferred never defers; a non-preferred machine defers only while the preferred
   * is healthy, so the preferred going down never strands coverage. Safe under any
   * config (no tie-break override, so a divergent config degrades to the existing
   * lower-machineId baseline rather than flapping).
   */
  private shouldDeferToPreferred(): boolean {
    const pref = this.config.multiMachine?.leaseSelfHeal?.preferredAwakeMachineId;
    if (!pref || !this._identity || !this.leaseCoordinator) return false; // F4 off / no identity
    if (pref === this._identity.machineId) return false;                   // WE are preferred → never defer
    if (isBelowFence(pref)) return false;                                  // identity-security 2d: a below captain is no preference
    return this.preferredIsHealthy(pref);
  }

  /**
   * Read-only: is `machineId` the holder of an unexpired, unreleased lease? Null when there is no lease
   * coordinator, so a caller can tell "expired" from "cannot tell" (project-roster-shadow-inventory spec).
   */
  isLeaseHolderLive(machineId: string): boolean | null {
    if (!this.leaseCoordinator) return null;
    try { return this.leaseCoordinator.isHolderHealthy(machineId); } catch { return null; /* @silent-fallback-ok: null means cannot tell */ }
  }

  /** F4 — the single shared health predicate: is the preferred machine a live holder? */
  private preferredIsHealthy(machineId: string): boolean {
    return this.leaseCoordinator?.isHolderHealthy(machineId) ?? false;
  }

  /** The coordination mode (default: 'primary-standby'). */
  get coordinationMode(): CoordinationMode {
    return this.config.multiMachine?.coordinationMode ?? 'primary-standby';
  }

  /** The underlying managers (for route wiring). */
  get managers() {
    return {
      identityManager: this.identityManager,
      heartbeatManager: this.heartbeatManager,
      securityLog: this.securityLog,
      nonceStore: this.nonceStore,
    };
  }

  // ── Lifecycle ────────────────────────────────────────────────────

  /**
   * Initialize and start the coordinator.
   * Returns the determined role for this machine.
   */
  start(): MachineRole {
    this.leaseRenewStopped = false;
    // Check if multi-machine is set up
    if (!this.identityManager.hasIdentity()) {
      this._enabled = false;
      this._role = 'awake'; // Single machine = always awake
      return this._role;
    }

    this._enabled = true;
    this._identity = this.identityManager.loadIdentity();

    // Self-heal: if the registry is missing our own machine, re-register it
    // before any updateRole call. Without this, a registry wiped by a sync
    // corruption, disk glitch, or manual cleanup hard-crashes the server
    // on boot because updateRole throws on unknown machineIds.
    this.identityManager.ensureSelfRegistered(this._identity, 'standby');
    // Every machine carries a human name (operator report 2026-11-12: footers read
    // "Machine m_4851af"). Backfills this machine's own friendly name and names peers that have
    // none; never replaces a name a person chose. Best-effort: naming never blocks boot.
    try { this.identityManager.ensureNicknames(this._identity.machineId); }
    catch { /* @silent-fallback-ok — an unwritable registry keeps the current names; the next boot retries */ }

    // Integrated-Being v1 — per-machine ledger warning.
    // Emit exactly once per startup when the registry shows >1 machine.
    // The ledger itself is per-machine and does NOT sync cross-machine (see
    // .gitignore entry for shared-state.jsonl*).
    this.emitIntegratedBeingMultiMachineWarning();

    this.securityLog.initialize();

    // Create HeartbeatManager with our machine ID
    const timeoutMs = (this.config.multiMachine?.failoverTimeoutMinutes ?? 15) * 60_000;
    const autoFailover = this.config.multiMachine?.autoFailover ?? true;
    this.heartbeatManager = new HeartbeatManager(this.config.stateDir, this._identity.machineId, {
      enabled: autoFailover,
      timeoutMs,
    });

    const mode = this.coordinationMode;

    // ── Independent Mode (Gap 1) ─────────────────────────────────
    // Both machines are always awake. No failover, no demotion.
    // Each machine has its own Telegram group — no polling conflict.
    if (mode === 'independent') {
      this._role = 'awake';
      this.identityManager.updateRole(this._identity.machineId, 'awake');
      this.startHeartbeatWriter(); // For diagnostics, not failover
      // Do NOT start heartbeat monitor (no failover logic in independent mode)

      this.securityLog.append({
        event: 'coordinator_started',
        machineId: this._identity.machineId,
        role: this._role,
        coordinationMode: 'independent',
      });

      console.log(`[MultiMachine] Independent mode — machine ${this._identity.machineId} always awake`);
      return this._role;
    }

    // ── Primary-Standby Mode (default) ───────────────────────────
    // Determine initial role from registry
    const registry = this.identityManager.loadRegistry();
    const myEntry = registry.machines[this._identity.machineId];
    this._role = myEntry?.role ?? 'standby';

    // Check the heartbeat to validate our role
    const heartbeatCheck = this.heartbeatManager.checkHeartbeat();

    if (this._role === 'awake') {
      // We think we're awake — verify no one else took over
      if (heartbeatCheck.status === 'healthy' && heartbeatCheck.holder !== this._identity.machineId) {
        // Another machine has a valid heartbeat — demote
        console.log(`[MultiMachine] Another machine (${heartbeatCheck.holder}) has valid heartbeat — demoting to standby`);
        this._role = 'standby';
        this.identityManager.updateRole(this._identity.machineId, 'standby');
      } else {
        // We're the rightful awake machine — start heartbeat writes
        this.startHeartbeatWriter();
      }
    } else {
      // We're standby — check if we should failover
      if (heartbeatCheck.status === 'expired' || heartbeatCheck.status === 'missing') {
        const failoverResult = this.heartbeatManager.shouldFailover();
        if (failoverResult.should) {
          console.log(`[MultiMachine] Failover condition: ${failoverResult.reason}`);
          this.promoteToAwake(`Startup failover: ${failoverResult.reason}`);
        }
      }
    }

    // Set StateManager read-only for standby
    if (this._role === 'standby') {
      this.state.setReadOnly(true);
    }

    // Start the heartbeat monitor (checks periodically regardless of role)
    this.startHeartbeatMonitor();

    this.securityLog.append({
      event: 'coordinator_started',
      machineId: this._identity.machineId,
      role: this._role,
    });

    return this._role;
  }

  /**
   * Stop the coordinator. Call on server shutdown.
   */
  /**
   * Integrated-Being v1 — log a one-time warning when paired on >1 machine.
   * Spec §Multi-machine. The ledger is per-machine; cross-machine coherence
   * is out of scope for v1.
   */
  private emitIntegratedBeingMultiMachineWarning(): void {
    if (this.integratedBeingWarningEmitted) return;
    try {
      const registry = this.identityManager.loadRegistry();
      const count = Object.keys(registry.machines ?? {}).length;
      if (count > 1) {
        console.warn(
          `[integrated-being] This agent runs on ${count} machines. ` +
          `Each machine has its own ledger; cross-machine visibility is not yet implemented.`,
        );
        this.integratedBeingWarningEmitted = true;
      }
    } catch {
      // Don't fail startup on warning-emission failure.
    }
  }

  stop(): void {
    this.leaseRenewStopped = true;
    this.originLeaseRenewalOwners.clear();
    if (this.heartbeatWriteTimer) {
      clearInterval(this.heartbeatWriteTimer);
      this.heartbeatWriteTimer = null;
    }
    if (this.heartbeatCheckTimer) {
      clearInterval(this.heartbeatCheckTimer);
      this.heartbeatCheckTimer = null;
    }
    if (this.tickWatchdogTimer) {
      clearInterval(this.tickWatchdogTimer);
      this.tickWatchdogTimer = null;
    }
    this.leasePullStopped = true;
    if (this.leasePullTimer) {
      clearTimeout(this.leasePullTimer);
      this.leasePullTimer = null;
    }
    if (this.leaseRenewTimer) {
      clearInterval(this.leaseRenewTimer);
      this.leaseRenewTimer = null;
    }
    this.clearLeaseRenewRetry();
    if (this.restartPollTimer) { clearTimeout(this.restartPollTimer); this.restartPollTimer = null; }
    if (this.reclaimNudgeTimer) { clearTimeout(this.reclaimNudgeTimer); this.reclaimNudgeTimer = null; }
    for (const d of this.restartSignalDetach.splice(0)) { try { d(); } catch { /* @silent-fallback-ok */ } }
    if (this.probeListenerDetach) { try { this.probeListenerDetach(); } catch { /* @silent-fallback-ok */ } this.probeListenerDetach = null; }
    this.nonceStore.destroy();
  }

  // ── Role Transitions ─────────────────────────────────────────────

  /**
   * Promote this machine to awake.
   * Called on failover or explicit wakeup.
   */
  promoteToAwake(reason: string): void {
    if (!this._identity) return;
    const oldRole = this._role;
    this._role = 'awake';

    // Update registry
    this.identityManager.updateRole(this._identity.machineId, 'awake');

    // Write initial heartbeat. This is the ONE call site where a write failure
    // is NOT retryable-in-place (second-pass reviewer): a promotion that cannot
    // voice its liveness must ABORT CLEANLY — completing it silently would
    // leave this machine serving as awake with no heartbeat, and (pre-fix) a
    // raw throw left the role flipped + registry updated with no writer
    // running. Roll both back, then rethrow for the caller.
    try {
      this.heartbeatManager.writeHeartbeat();
    } catch (err) {
      this._role = oldRole;
      this.identityManager.updateRole(this._identity.machineId, oldRole);
      console.error(`[MultiMachine] promotion aborted — initial heartbeat write failed (${err instanceof Error ? err.message : String(err)}); role rolled back to '${oldRole}'`);
      throw err;
    }

    // Start heartbeat writer
    this.startHeartbeatWriter();

    // Enable writes on StateManager
    this.state.setReadOnly(false);

    this.securityLog.append({
      event: 'role_transition',
      machineId: this._identity.machineId,
      from: oldRole,
      to: 'awake',
      reason,
    });

    this.emit('promote');
    this.lastRoleTransitionReason = `promote:${reason}`;
    this.emit('roleChange', oldRole, 'awake', this.lastRoleTransitionReason);
    console.log(`[MultiMachine] Promoted to awake: ${reason}`);
  }

  /**
   * Demote this machine to standby.
   * Called when another machine takes over.
   */
  demoteToStandby(reason: string): void {
    if (!this._identity) return;
    const oldRole = this._role;
    this._role = 'standby';

    // Update registry
    this.identityManager.updateRole(this._identity.machineId, 'standby');

    // Stop heartbeat writer
    if (this.heartbeatWriteTimer) {
      clearInterval(this.heartbeatWriteTimer);
      this.heartbeatWriteTimer = null;
    }

    // Set StateManager read-only
    this.state.setReadOnly(true);

    this.securityLog.append({
      event: 'role_transition',
      machineId: this._identity.machineId,
      from: oldRole,
      to: 'standby',
      reason,
    });

    this.emit('demote');
    this.lastRoleTransitionReason = `demote:${reason}`;
    this.emit('roleChange', oldRole, 'standby', this.lastRoleTransitionReason);
    console.log(`[MultiMachine] Demoted to standby: ${reason}`);
  }

  // ── Heartbeat Hot-Path ───────────────────────────────────────────

  /**
   * The hot-path check that runs before every Telegram poll.
   * Returns true if this machine should NOT process messages.
   */
  shouldSkipProcessing(): boolean {
    if (!this._enabled) return false; // Single machine = always process
    // Independent mode: both machines always process
    if (this.coordinationMode === 'independent') return false;

    // Lease is authority when attached: a machine processes ONLY while it
    // structurally holds the lease at the current epoch. A wedged old-awake
    // whose lease moved on fails this even if its in-memory _role still says
    // 'awake' — the exact structural demotion Phase-0 was missing.
    if (this.leaseCoordinator) {
      return !this.leaseCoordinator.holdsLease();
    }

    if (this._role !== 'awake') return true; // Standby = skip
    // Even if we think we're awake, check the heartbeat file
    return this.heartbeatManager.shouldDemote();
  }

  // ── Fenced-Lease integration (spec §6) ───────────────────────────

  /**
   * Attach the LeaseCoordinator (built once gitSync exists in server boot).
   * From here the lease is the authority for awake/standby. Wires the lease's
   * epoch-advance to a coordinator `leaseEpochChange` event so the registry
   * sync debouncer pushes the new epoch durably.
   */
  attachLeaseCoordinator(lc: LeaseCoordinator): void {
    this.leaseCoordinator = lc;
    // planned-restart-keeps-lead §1 steps 1–2: every in-process restart writer announces before it
    // publishes; the holder answers with its window renewal. The subscription is process-wide (one
    // coordinator per server), error-isolated by the signal module, and detached in stop().
    lc.mayExtend = () => !this.leaseRenewStopped && !this.isLeaseObserveOnly;
    for (const d of this.restartSignalDetach.splice(0)) { try { d(); } catch { /* @silent-fallback-ok */ } }
    this.restartSignalDetach.push(onRestartRequested(
      (announce) => lc.mayExtend() ? lc.beginPendingRestart(announce) : null,
      { onError: (err) => console.warn(`[MultiMachine] lease-continuity: the restart announce could not be handled: ${err instanceof Error ? err.message : String(err)}`) },
    ));
    this.restartSignalDetach.push(onRestartWithdrawn(() => lc.noteRestartWithdrawn()));
    if (typeof lc.attachProbeListenerForReclaim === 'function') {
      this.probeListenerDetach = lc.attachProbeListenerForReclaim(() => this.nudgeReclaim());
    }
  }

  /** planned-restart-keeps-lead §2 step 2 — a probe landed while a window lease awaits its verdict: evaluate soon. */
  private nudgeReclaim(): void {
    const lc = this.leaseCoordinator;
    if (!lc || typeof lc.bootReclaimPending !== 'function' || !lc.bootReclaimPending() || this.reclaimNudgeTimer) return;
    this.reclaimNudgeTimer = setTimeout(() => {
      this.reclaimNudgeTimer = null;
      if (this.leaseTicking || !this.leaseCoordinator?.bootReclaimPending()) return;
      void this.tickLease();
    }, 50);
    if (this.reclaimNudgeTimer.unref) this.reclaimNudgeTimer.unref();
  }

  /**
   * planned-restart-keeps-lead — the lease coordinator says an episode opened or ended: the renew
   * tick moves to the pending cadence (10 s on a tunnel) or back, and the poll starts or stops.
   */
  noteLeaseEpisodeChange(_pending: boolean): void {
    if (this.leaseRenewTimer) this.startLeaseRenewTimer();
    this.startRestartRequestPoll();
  }

  /** §1 step 1 — the request-file poll runs while this machine holds the lease (2 s; backs off on read errors). */
  private startRestartRequestPoll(): void {
    if (this.restartPollTimer || this.leaseRenewStopped || !this.leaseCoordinator) return;
    if (typeof this.leaseCoordinator.pollRequestFile !== 'function') return;
    const arm = () => {
      if (this.leaseRenewStopped) return;
      this.restartPollTimer = setTimeout(() => {
        this.restartPollTimer = null;
        let ok = true;
        try {
          ok = this.leaseCoordinator?.pollRequestFile() ?? true;
        } catch (err) {
          ok = false;
          console.warn(`[MultiMachine] lease-continuity: request-file poll error: ${err instanceof Error ? err.message : String(err)}`);
        }
        this.restartPollIntervalMs = nextRequestPollMs(ok, this.restartPollIntervalMs);
        arm();
      }, this.restartPollIntervalMs);
      if (this.restartPollTimer.unref) this.restartPollTimer.unref();
    };
    arm();
  }

  /** Origin egress requires a current fenced lease throughout its lifetime.
   * Enroll before initializeLease: the existing holder-only timer supplies that
   * dependency when its flag is omitted. Explicit false remains authoritative;
   * this never grants a lease or enables the other B3 rollout mechanisms. */
  enrollOriginWriterLeaseRenewal(): () => void {
    return this.enrollLeaseRenewalDependency('telegram-origin-writer');
  }

  /** A peer's signed pull is about to read our lease. Same limits as the renew timer. */
  noteLeasePeerPull(): void {
    if (this.leaseRenewStopped || !this.leaseCoordinator || this.isLeaseObserveOnly || !this.resilientRenewEnabled()) return;
    try {
      this.leaseCoordinator.confirmHoldOnPeerPull();
    } catch (err) {
      // @silent-fallback-ok: a read-only pull must still be answered; the renew timer retries.
      console.warn(`[MultiMachine] could not extend the lease on a peer pull: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Any conversation surface that admits work only while this machine holds the
   * lease (the Telegram origin writer, native app conversations) enrolls the same
   * holder-only renewal carrier. Without it a non-development agent's lease lapses
   * at TTL and is re-acquired only at the next 2-minute heartbeat tick, so the
   * surface refuses work for the gap and the epoch climbs every tick. Same rules
   * as the origin writer: explicit false wins; renewal never acquires and stops
   * the moment a higher epoch is seen. Returns an idempotent release. */
  enrollLeaseRenewalDependency(name: string): () => void {
    if (this.leaseRenewStopped) throw new Error('lease-renewal-coordinator-stopped');
    const owner = Symbol(name);
    this.originLeaseRenewalOwners.add(owner);
    if (!this.leaseRenewTimer) this.startLeaseRenewTimer();
    return () => {
      if (!this.originLeaseRenewalOwners.delete(owner) || this.leaseRenewStopped) return;
      if (!this.resilientRenewEnabled()) this.startLeaseRenewTimer();
    };
  }

  /**
   * B2 — the churn breaker, gated by `leaseSelfHeal.churnDetector` (OMIT `enabled`
   * ⇒ developmentAgent gate). Returns null when off. Uses the monotonic clock so a
   * wall-clock step can't fake or mask a flap.
   */
  private getChurnBreaker(): ChurnBreaker | null {
    const c = this.config.multiMachine?.leaseSelfHeal?.churnDetector;
    const enabled = resolveDevAgentGate(c?.enabled, this.config);
    if (!enabled) { this.churnBreaker = null; return null; }
    if (!this.churnBreaker) {
      this.churnBreaker = new ChurnBreaker(
        { maxFlipsPerWindow: c?.maxFlipsPerWindow, windowMs: c?.windowMs, maxLatchesPerHour: c?.maxLatchesPerHour },
        () => this.monoNowMs(),
      );
    }
    return this.churnBreaker;
  }

  /**
   * B1 — resolve the pollFollowsLease gate. OMIT `enabled` ⇒ developmentAgent
   * gate. When on, the server writes its lease-derived poll intent to the
   * cross-process file so the lifeline can follow the lease at runtime.
   */
  private pollFollowsLeaseEnabled(): boolean {
    const m = this.config.multiMachine as { pollFollowsLease?: { enabled?: boolean } } | undefined;
    return resolveDevAgentGate(m?.pollFollowsLease?.enabled, this.config);
  }

  // ── G2 nobody-polling RECOVERY (enforce) — MESH-SELF-HEAL-SPEC §3.2 ──────────
  /** Consecutive confirmed-silence reads (debounce so a handoff gap never trips). */
  private _g2SilenceStreak = 0;
  private static readonly G2_CONFIRM_OBSERVATIONS = 3;
  /** Reentrancy guard: a slow eval must not overlap the next cadence tick (which
   *  would double-increment the silence streak pre-await and trip the debounce
   *  early). Mirrors `leaseTicking`. */
  private _g2Evaluating = false;

  /** Resolve the G2 enforce gate: dark+dryRun-first. OMIT `enabled` ⇒ dev-agent
   *  gate (live-on-dev / dark-on-fleet); dryRun defaults TRUE (observe-only) so
   *  enabling alone never actuates — flipping dryRun:false is the deliberate
   *  enforce promotion. Read live so a config flip applies on the next tick. */
  private nobodyPollingRecoveryCfg(): { enabled: boolean; dryRun: boolean } {
    const m = this.config.multiMachine as { nobodyPollingRecovery?: { enabled?: boolean; dryRun?: boolean } } | undefined;
    return {
      enabled: resolveDevAgentGate(m?.nobodyPollingRecovery?.enabled, this.config),
      dryRun: m?.nobodyPollingRecovery?.dryRun ?? true,
    };
  }

  // ── G1 zombie self-relinquish (lease↔job binding) — MESH-SELF-HEAL-SPEC §3.1 ──
  private _g1RelinquishStreak = 0;
  private _g1Evaluating = false;
  private static readonly G1_CONFIRM_OBSERVATIONS = 3;
  private static readonly G1_STALE_THRESHOLD_MS = 90_000;

  /** G1 gate: dark+dryRun-first (dev-gated). Flipping dryRun:false (the deliberate
   *  enforce promotion) is what lets a confirmed zombie actually relinquish. */
  private zombieRelinquishCfg(): { enabled: boolean; dryRun: boolean } {
    const m = this.config.multiMachine as { zombieRelinquish?: { enabled?: boolean; dryRun?: boolean } } | undefined;
    return {
      enabled: resolveDevAgentGate(m?.zombieRelinquish?.enabled, this.config),
      dryRun: m?.zombieRelinquish?.dryRun ?? true,
    };
  }

  /**
   * G1 evaluator — called from tickLease's HOLDER branch each tick. Reads the three
   * machine-local liveness watermarks (about THIS machine), debounces the relevant
   * staleness, runs the deterministic zombie-relinquish decision, records evidence,
   * and — only on a confirmed zombie AND `dryRun:false` — relinquishes the lease
   * (signed tombstone). DARK + dryRun-first: gate off ⇒ strict no-op; dryRun ⇒
   * records "would relinquish", touches NOTHING.
   *
   * Watermark sourcing (FD10 — lifeline-ACTUAL truth, not server intent):
   *  - serveProgressedMonoMs ← state/serve-progress.json, read with getCurrentBootId()
   *    (the SAME boot id the dispatch seam wrote with — NOT this.bootId, which is a
   *    distinct per-coordinator id) so the boot-epoch fence matches; `performance.now()`
   *    is the shared same-process clock domain for the freshness subtraction.
   *  - poll signals ← lifeline-poll-active.json (ts-fresh = attempted; +pollingActive
   *    = the poll loop is on). The lifeline rewrites this every 15s from its own
   *    reconcile loop, so it stays fresh through a Telegram-wide outage (the loop
   *    keeps retrying with polling=true). That is what keeps an outage from making
   *    every holder relinquish in turn, so `peerConfirmsGlobalOutage: false` is
   *    correct for these signals. Do NOT swap in a poll-SUCCESS watermark (e.g.
   *    telegram-poll-owner.json heartbeatTs) without first adding real peer
   *    evidence of a global outage: the success signal goes stale in an outage and
   *    the lease would churn machine to machine.
   *  - pending: the lifeline serves each fetched update inline before it advances
   *    its offset, so fetched-but-unserved cannot persist across ticks; false is
   *    the right value, not a placeholder.
   */
  async evaluateZombieRelinquish(
    nowMonoMs: number,
    nowIso: string,
  ): Promise<{ skipped?: string; decision?: string; relinquished?: boolean }> {
    const cfg = this.zombieRelinquishCfg();
    if (!cfg.enabled || !this.leaseCoordinator || !this._identity) {
      return { skipped: 'disabled-or-single-machine' };
    }
    if (!this.leaseCoordinator.holdsLease()) {
      this._g1RelinquishStreak = 0; // only a holder can be a zombie
      return { skipped: 'not-holder' };
    }
    // No poll truth to judge by: the lifeline only writes lifeline-poll-active.json
    // while pollFollowsLease is on (and never on an agent without a Telegram
    // lifeline). Judging an absent file as "wedged" would make every holder in
    // turn give the lease up, so the lease churns and nobody serves. Skip instead.
    if (!this.pollFollowsLeaseEnabled() || readPollActive(this.config.stateDir) === null) {
      this._g1RelinquishStreak = 0;
      return { skipped: 'no-poll-truth-source' };
    }
    if (this._g1Evaluating) return { skipped: 'already-evaluating' };
    this._g1Evaluating = true;
    try {
      const threshold = MultiMachineCoordinator.G1_STALE_THRESHOLD_MS;
      const bootId = getCurrentBootId();
      // serve-progress freshness needs the dispatch-seam's boot id; if the boot id
      // isn't initialized yet (server not fully up), don't evaluate (skip — never
      // relinquish on an un-evaluable serve signal).
      if (!bootId) return { skipped: 'boot-id-not-ready' };
      const serveProgressedFresh = serveProgressFresh(this.config.stateDir, bootId, nowMonoMs, threshold);
      const pa = readPollActive(this.config.stateDir);
      const pollFresh = !!pa && pidAlive(pa.pid) && (Date.now() - pa.ts) < threshold;
      const pollAttemptedFresh = pollFresh;
      const pollSucceededFresh = pollFresh && pa!.pollingActive === true;
      const pending = false; // fetch and serve are one inline loop in the lifeline (see above)
      // Debounce the relevant-stale signal (Adv-F8 — an evaluator-resume blip alone never trips).
      const relevantStale = pending ? !serveProgressedFresh : !pollSucceededFresh;
      if (relevantStale) this._g1RelinquishStreak += 1; else this._g1RelinquishStreak = 0;
      const staleConfirmed = this._g1RelinquishStreak >= MultiMachineCoordinator.G1_CONFIRM_OBSERVATIONS;
      const decision = decideZombieRelinquish({
        holdsLease: true,
        isActiveLeaseRole: this._role === 'awake',
        pending,
        pollAttemptedFresh,
        pollSucceededFresh,
        serveProgressedFresh,
        staleConfirmed,
        peerConfirmsGlobalOutage: false, // attempt-based signals stay fresh in an outage (see above)
      });
      sharedG1ZombieRelinquishLedger.record(decision, nowIso);
      const zombieEvidenceContext = {
        action: decision.action, dryRun: cfg.dryRun, staleStreak: this._g1RelinquishStreak,
        pollAttemptedFresh, pollSucceededFresh, serveProgressedFresh,
      };
      if (!decision.relinquish && decision.action !== 'healthy' && decision.action !== 'not-applicable') {
        // Runs on the evaluator's cadence, so a held state is one row per hour, not per tick.
        featureEvidence.recordAtMostEvery('multiMachine.zombieRelinquish', `held|${decision.reason}`, 60 * 60 * 1000, { kind: 'held', reason: decision.reason, context: zombieEvidenceContext });
      }
      if (decision.relinquish && !cfg.dryRun) {
        // Quiesce + relinquish (signed tombstone). Best-effort — a failure retries next tick.
        try {
          await this.leaseCoordinator.relinquishAndBroadcast();
          this._g1RelinquishStreak = 0;
          console.log(`[MultiMachine] [g1-relinquish] zombie holder relinquished (${decision.reason})`);
          featureEvidence.record('multiMachine.zombieRelinquish', { kind: 'fired', reason: decision.reason, context: zombieEvidenceContext });
        } catch (err) {
          console.error(`[MultiMachine] [g1-relinquish] relinquish failed: ${(err as Error).message}`);
          featureEvidence.record('multiMachine.zombieRelinquish', { kind: 'error', reason: 'relinquish-failed', context: zombieEvidenceContext });
        }
      } else if (decision.relinquish && cfg.dryRun) {
        console.log(`[MultiMachine] [g1-relinquish] DRY-RUN would relinquish (${decision.reason})`);
        featureEvidence.recordAtMostEvery('multiMachine.zombieRelinquish', `would|${decision.reason}`, 60 * 60 * 1000, { kind: 'fired', reason: `would-relinquish: ${decision.reason}`, context: zombieEvidenceContext });
      }
      return { decision: decision.action, relinquished: decision.relinquish && !cfg.dryRun };
    } finally {
      this._g1Evaluating = false;
    }
  }

  /**
   * G2 enforce evaluator — the SERVER calls this on its cadence with the live pool
   * capacities (which carry each machine's lifeline-actual `pollingActive`). It
   * computes the B5 verdict, debounces a silence, runs the deterministic
   * single-claimant decision, records the soak evidence, and — only on a genuine
   * self-claim AND `dryRun:false` — actuates via the injected lease ports
   * (acquire fenced CAS → re-verify own poll-freshness → start polling, else
   * relinquish + self-exclude). DARK + dryRun-first: with the gate off it is a
   * strict no-op; in dryRun it records "would claim" and touches NOTHING.
   *
   * Why the poll signals here are ATTEMPT-based, on purpose (do not "upgrade" them
   * to poll-success): each machine's `pollingActive` is its lifeline's poll-loop
   * flag, rewritten every 15s. A lifeline that is alive but stalled inside
   * getUpdates still reports true, so it counts as a poller and the verdict is
   * never `silence`; one whose loop is blocked goes stale and reads as unknown,
   * which fails closed (`indeterminate`). A success-based signal would read that
   * stalled lifeline as "not polling", elect a second poller, and two pollers lose
   * or double-answer the owner's messages. For the same reason a Telegram-wide
   * outage leaves the holder reporting true (verdict `ok`), so the
   * `globalOutageEvidence` branch is not reachable from an outage and `false` is
   * correct. `localPollSucceededFresh` is checked on the CLAIMANT, which is not
   * polling yet, so it can only ask "is my lifeline alive and reporting" — a
   * success watermark would always be stale there and block every claim.
   */
  async evaluateNobodyPolling(
    capacities: Array<{ machineId: string; online?: boolean; pollingActive?: boolean }>,
    localSaw409: boolean,
    nowIso: string,
  ): Promise<{ skipped?: string; verdict?: string; silenceConfirmed?: boolean; decision?: string; actuation?: string }> {
    const cfg = this.nobodyPollingRecoveryCfg();
    if (!cfg.enabled || !this.leaseCoordinator || !this._identity) {
      return { skipped: 'disabled-or-single-machine' };
    }
    // Reentrancy guard: never let a slow eval overlap the next cadence tick.
    if (this._g2Evaluating) return { skipped: 'already-evaluating' };
    this._g2Evaluating = true;
    try {
    const verdict = poolPollerVerdict(capacities, localSaw409);
    if (verdict.verdict === 'silence') this._g2SilenceStreak += 1; else this._g2SilenceStreak = 0;
    const silenceConfirmed = this._g2SilenceStreak >= MultiMachineCoordinator.G2_CONFIRM_OBSERVATIONS;
    const decision = decideNobodyPollingClaim({
      selfMachineId: this._identity.machineId,
      pollerVerdict: verdict.verdict,
      silenceConfirmed,
      preferredAwakeMachineId: this.config.multiMachine?.leaseSelfHeal?.preferredAwakeMachineId ?? null,
      // fit = heartbeat-fresh candidate (in a silence nobody is polling, so fitness
      // is NOT tied to pollingActive); the post-CAS self-reverify checks real poll
      // freshness before serving.
      machines: capacities.map((c) => ({ machineId: c.machineId, fit: !!c.online })),
      // Not reachable from a Telegram outage with attempt-based signals (the holder
      // keeps reporting pollingActive:true), so false is correct — see above.
      globalOutageEvidence: false,
    });
    sharedG2NobodyPollingLedger.recordClaim(decision, nowIso);
    const g2Key = `${decision.action}|${decision.reason}|${cfg.dryRun}`;
    if (g2Key !== this.g2EvidenceKey) {
      this.g2EvidenceKey = g2Key;
      if (decision.action !== 'claim' && decision.action !== 'no-op' && decision.action !== 'await-confirm') {
        featureEvidence.record('multiMachine.nobodyPollingRecovery', {
          kind: decision.action === 'fail-closed' ? 'error' : 'held',
          reason: `${decision.action}: ${decision.reason}`,
          context: { verdict: verdict.verdict, silenceConfirmed, silenceStreak: this._g2SilenceStreak, machines: capacities.length, online: capacities.filter((c) => c.online).length, claimant: decision.claimant, dryRun: cfg.dryRun },
        });
      }
    }
    const outcome = await applyNobodyPollingRecovery({
      decision,
      dryRun: cfg.dryRun,
      ledger: sharedG2NobodyPollingLedger,
      nowIso,
      log: (m) => console.log(`[MultiMachine] ${m}`),
      ports: {
        acquireFencedCas: () => this.leaseCoordinator!.acquireIfEligible(),
        currentEpoch: () => this.leaseCoordinator!.currentEpoch(),
        localPollSucceededFresh: () => {
          const rec = readPollActive(this.config.stateDir);
          if (!rec) return false;
          return pidAlive(rec.pid) && (Date.now() - rec.ts) < 90_000;
        },
        startPolling: () => this.writeLeasePollIntent(true, 'awake'),
        relinquishAndSelfExclude: () => { void this.leaseCoordinator!.relinquishAndBroadcast(); },
      },
    });
    return { verdict: verdict.verdict, silenceConfirmed, decision: decision.action, actuation: outcome.result };
    } finally {
      this._g2Evaluating = false;
    }
  }

  /**
   * B1 — write the lease-derived poll intent for the lifeline. No-op when the gate
   * is off. Guarded: a write failure is logged once, never thrown into the
   * caller's hot path (the intent file is advisory; a missed write degrades to the
   * lifeline's "no current opinion" → hold, the safe direction).
   *
   * Returns true only when a record was actually written, so the throttling
   * wrapper never records a skip-window off a failed write. EVERY successful
   * write updates the throttle state here (not in the wrapper) so a direct
   * caller — e.g. the boot default in `initializeLease` — can never leave the
   * cached key describing something other than what is actually on disk.
   */
  private writeLeasePollIntent(shouldPoll: boolean, role: MachineRole): boolean {
    if (!this.pollFollowsLeaseEnabled() || !this.leaseCoordinator) return false;
    const normalizedRole: MachineRole = role === 'awake' ? 'awake' : 'standby';
    const epoch = this.leaseCoordinator.currentEpoch();
    try {
      writePollIntent(this.config.stateDir, {
        shouldPoll,
        leaseEpoch: epoch,
        role: normalizedRole,
        serverPid: process.pid,
        bootId: this.bootId,
        ts: Date.now(),
      });
      this.lastPollIntentKey = `${shouldPoll}|${normalizedRole}|${epoch}`;
      this.lastPollIntentWriteMs = Date.now();
      this.pollIntentWriteFailEvidenced = false;
      return true;
    } catch (err) {
      console.log(`[MultiMachine] [poll-intent] write failed (non-fatal): ${(err as Error).message}`);
      if (!this.pollIntentWriteFailEvidenced) {
        this.pollIntentWriteFailEvidenced = true;
        featureEvidence.record('multiMachine.pollFollowsLease', {
          kind: 'error',
          reason: 'poll intent write failed',
          context: { shouldPoll, role: normalizedRole, epoch, code: (err as NodeJS.ErrnoException).code ?? null },
        });
      }
      return false;
    }
  }

  /**
   * B1 — republish the lease-derived poll intent from `reconcileRoleToLease`,
   * throttled. Writes when the intent CHANGES (shouldPoll / role / lease epoch) or
   * when the last successful write is older than `POLL_INTENT_REFRESH_MS`, so a
   * steady role stays comfortably inside the consumer's staleness bound without a
   * file write on every lease tick. The throttle state is recorded by
   * `writeLeasePollIntent` on a write that actually landed — a failed write
   * retries on the next reconcile rather than being treated as delivered.
   */
  private publishLeasePollIntent(shouldPoll: boolean, role: MachineRole): void {
    if (!this.pollFollowsLeaseEnabled() || !this.leaseCoordinator) return;
    const key = `${shouldPoll}|${role === 'awake' ? 'awake' : 'standby'}|${this.leaseCoordinator.currentEpoch()}`;
    const unchanged = key === this.lastPollIntentKey;
    if (unchanged && Date.now() - this.lastPollIntentWriteMs < POLL_INTENT_REFRESH_MS) return;
    const wrote = this.writeLeasePollIntent(shouldPoll, role);
    if (wrote && this.pollIntentEvidence !== shouldPoll) this.recordPollIntentEvidence(shouldPoll, role);
  }

  /** Evidence only: one row per change of the published poll intent, never one per reconcile. */
  private recordPollIntentEvidence(shouldPoll: boolean, role: MachineRole): void {
    const first = this.pollIntentEvidence === null;
    this.pollIntentEvidence = shouldPoll;
    try {
      const holder = this.leaseCoordinator?.currentHolder?.() ?? null;
      const nobody = !shouldPoll && !first && !holder;
      featureEvidence.record('multiMachine.pollFollowsLease', {
        kind: nobody ? 'error' : 'fired',
        reason: nobody ? 'poll intent stopped with no lease holder visible, so nobody may be polling' : (shouldPoll ? 'poll intent start' : 'poll intent stop'),
        context: { shouldPoll, role, holder, epoch: this.leaseCoordinator?.currentEpoch?.() ?? null, firstThisBoot: first },
      });
    } catch { /* @silent-fallback-ok — evidence only; a partial coordinator must not break the lease tick */ }
  }

  /**
   * B3 keeps its standalone dev gate. An enrolled lease-dependent surface (origin
   * writer, app conversations) requires this existing renewal carrier when the
   * flag is omitted; explicit booleans win.
   * Read live so disabling it takes effect on the next renew tick.
   */
  private resilientRenewEnabled(): boolean {
    const explicit = this.config.multiMachine?.leaseSelfHeal?.resilientRenew?.enabled;
    // A store holding only this machine's copy has no other way to keep a held lease alive between
    // heartbeats. Without the timer the peer's pull takes the lease in every gap, and each swap is a
    // role change that restarts a machine, whatever conversation surfaces the agent has.
    return explicit ?? (
      this.originLeaseRenewalOwners.size > 0
      || !!this.leaseCoordinator?.hasNoSharedMedium()
      || resolveDevAgentGate(undefined, this.config)
    );
  }

  /** B3 — the renew cadence, clamped so it is always comfortably under the TTL. */
  private renewIntervalMs(): number {
    const ttl = this.leaseCoordinator?.ttlMs ?? MAX_RENEW_INTERVAL_MS * 2;
    return Math.max(MIN_RENEW_INTERVAL_MS, Math.min(MAX_RENEW_INTERVAL_MS, Math.round(ttl * RENEW_SAFETY_FACTOR)));
  }

  /** The renew tick's normal cadence (planned-restart-keeps-lead derives the pending cadence and the window margin from it). */
  leaseRenewIntervalMs(): number {
    return this.renewIntervalMs();
  }

  /**
   * B3 — start the dedicated renew timer. No-op unless a leaseCoordinator is
   * attached AND resilientRenew resolves on. Keeps the held lease fresh (renew =
   * same epoch) so it never lapses between the slow heartbeat ticks → the
   * epoch-climb stops. Pure timing: it only renews a lease THIS machine already
   * holds; it never acquires, never relaxes the monotonic self-fence.
   */
  private startLeaseRenewTimer(): void {
    if (this.leaseRenewTimer) {
      clearInterval(this.leaseRenewTimer);
      this.leaseRenewTimer = null;
    }
    if (this.leaseRenewStopped || !this.leaseCoordinator || !this.resilientRenewEnabled()) return;
    // planned-restart-keeps-lead §1 step 4 — while a restart is pending the tick runs at the pending cadence.
    const pending = typeof this.leaseCoordinator.pendingRenewIntervalMs === 'function' ? this.leaseCoordinator.pendingRenewIntervalMs() : null;
    const interval = pending ?? this.renewIntervalMs();
    if (!this.leaseRenewStartLogged) {
      console.log(`[MultiMachine] lease renew timer armed (every ${interval}ms; TTL ${this.leaseCoordinator.ttlMs}ms) — B3 resilient renew`);
      this.leaseRenewStartLogged = true;
    }
    this.leaseRenewTimer = setInterval(() => { void this.leaseRenewTick(); }, interval);
    if (this.leaseRenewTimer.unref) this.leaseRenewTimer.unref();
  }

  /**
   * B3 — one renew tick. Renews ONLY when this machine currently holds the lease
   * (same-epoch refresh); a non-holder is left entirely to tickLease's acquire
   * path. Re-entrancy-guarded and bounded by withTickTimeout so a hung broadcast
   * can't wedge the timer.
   */
  private async leaseRenewTick(): Promise<void> {
    if (this.leaseRenewStopped || !this.resilientRenewEnabled() || this.leaseRenewing || !this.leaseCoordinator) return;
    {
      const nowMono = this.monoNowMs();
      if (this.lastRenewCallbackMono > 0) {
        this.renewCallbackGaps.push({ atMono: nowMono, gapMs: nowMono - this.lastRenewCallbackMono });
        if (this.renewCallbackGaps.length > 60) this.renewCallbackGaps.shift();
      }
      this.lastRenewCallbackMono = nowMono;
    }
    try {
      await this.leaseRenewTickBody();
    } finally {
      this.observeHoldingEdge();
    }
  }

  private async leaseRenewTickBody(): Promise<void> {
    if (!this.leaseCoordinator) return;
    // A muted/observe-only machine NEVER renews — same rule tickLease's
    // observe-only branch enforces. Without this, a machine that booted
    // observe-only while still NAMED in a persisted prior lease (the F3
    // silent-standby zombie) would have its lease renewed/re-broadcast here for
    // up to ~TTL, fighting the silent-standby-relinquish self-heal. (2nd-pass.)
    if (this.isLeaseObserveOnly) return;
    // planned-restart-keeps-lead — the tick reads the request file too, so a pending restart is seen
    // even where the poll is not running yet.
    if (typeof this.leaseCoordinator.pollRequestFile === 'function') {
      try { this.leaseCoordinator.pollRequestFile(); } catch { /* @silent-fallback-ok: the poll logs and backs off on its own */ }
    }
    // Only a current holder renews. A lapsed/non-holder is acquireIfEligible's job.
    if (!this.leaseCoordinator.holdsLease()) {
      // Rule 1b: a window lease awaiting its peer verdict is not a lapse; its renewal is the reclaim's.
      if (typeof this.leaseCoordinator.bootReclaimPending === 'function' && this.leaseCoordinator.bootReclaimPending()) return;
      // ACT-1308 — this skip used to be silent. When the lease still names us,
      // skipping means our own lease lapsed between renewals: say so once.
      const lease = this.leaseCoordinator.currentLease();
      if (!this.leaseRenewSkipLogged && lease && !lease.released && lease.holder === this._identity?.machineId) {
        this.leaseRenewSkipLogged = true;
        this.leaseCoordinator.notePostRestartRenewalSkipped?.(lease);
        console.log(`[MultiMachine] lease renew skipped: still the named holder at epoch ${lease.epoch}, but the lease lapsed (last confirmed renewal ${this.leaseCoordinator.msSinceConfirmedRenewal()}ms ago, TTL ${this.leaseCoordinator.ttlMs}ms)`);
      }
      return;
    }
    this.leaseRenewSkipLogged = false;
    this.clearLeaseRenewRetry();
    this.leaseRenewing = true;
    try {
      await this.withTickTimeout('lease-renew', () => this.leaseCoordinator!.renew());
    } catch (err) {
      console.log(`[MultiMachine] lease renew tick error (non-fatal): ${(err as Error).message}`);
    } finally {
      this.leaseRenewing = false;
    }
    this.armLeaseRenewRetryIfUnconfirmed();
  }

  /**
   * ACT-1308 — renew() returns true inside the grace window even when the
   * broadcast went unconfirmed, keeping the OLD expiry. If this attempt was not
   * confirmed and we still hold the lease, try again shortly rather than at the
   * next regular tick, which would land on that expiry and find it lapsed.
   */
  private armLeaseRenewRetryIfUnconfirmed(): void {
    if (this.leaseRenewStopped || !this.leaseCoordinator || this.leaseRenewRetryTimer) return;
    if (!this.leaseCoordinator.holdsLease()) return;
    const interval = this.renewIntervalMs();
    // A confirmation from this attempt is newer than any part of the interval.
    const sinceConfirmed = this.leaseCoordinator.msSinceConfirmedRenewal();
    if (sinceConfirmed === null || sinceConfirmed < interval / 2) return; // null: nothing confirmed yet in this process (rule 1b), the reclaim path retries
    const delay = Math.max(MIN_RENEW_RETRY_MS, Math.round(interval * RENEW_RETRY_FRACTION));
    console.log(`[MultiMachine] lease renewal unconfirmed; retrying in ${delay}ms (last confirmed ${this.leaseCoordinator.msSinceConfirmedRenewal()}ms ago, TTL ${this.leaseCoordinator.ttlMs}ms)`);
    this.leaseRenewRetryTimer = setTimeout(() => {
      this.leaseRenewRetryTimer = null;
      void this.leaseRenewTick();
    }, delay);
    if (this.leaseRenewRetryTimer.unref) this.leaseRenewRetryTimer.unref();
  }

  private clearLeaseRenewRetry(): void {
    if (this.leaseRenewRetryTimer) {
      clearTimeout(this.leaseRenewRetryTimer);
      this.leaseRenewRetryTimer = null;
    }
  }

  /**
   * The machine holding the writer lease, or null when unknown. Cheap: the same
   * value `getSyncStatus().leaseHolder` reports, without counting awake machines.
   */
  currentLeaseHolder(): string | null {
    return this.leaseCoordinator?.currentHolder() ?? (this.holdsLease() ? this._identity?.machineId ?? null : null);
  }

  /** Whether this machine structurally holds the lease (false if none attached). */
  holdsLease(): boolean {
    return this.leaseCoordinator?.holdsLease() ?? this._role === 'awake';
  }

  /** App reconciliation uses lease authority without collecting health diagnostics. */
  appBindingLeaseAuthority(): { holdsLease: boolean; heldElsewhere: boolean } {
    if (!this._enabled) return { holdsLease: true, heldElsewhere: false };
    return this.leaseCoordinator?.appBindingLeaseAuthority()
      ?? { holdsLease: this._role === 'awake', heldElsewhere: false };
  }

  /**
   * lease-freshness-lapse-retry — how long since this machine last CONFIRMED a lease
   * renewal, and the lease lifetime, so a send refused at the network boundary can say
   * whether the renewal lapsed or the lease was lost within its lifetime. Null when no
   * lease coordinator is attached (nothing to measure). Read-only.
   */
  leaseFreshness(): { msSinceConfirmedRenewal: number | null; ttlMs: number; verdict: LeaseHoldVerdict } | null {
    return this.leaseCoordinator?.renewalFreshness() ?? null;
  }

  /**
   * Whether this machine currently holds the ROUTER role (Multi-Machine Session
   * Pool, spec §L1). In v0.1 the router lease IS the fenced leader lease — the
   * single machine holding it owns channel ingress and runs the placement
   * engine. This is a semantic alias of `holdsLease()` so session-pool code can
   * ask the question in router terms ("am I the router?") without coupling to
   * the leader/awake vocabulary; it inherits the same monotonic self-fence (a
   * holder that cannot confirm a renewal within TTL on its monotonic clock stops
   * being the router — see LeaseCoordinator §L−1).
   */
  isRouter(): boolean {
    return this.holdsLease();
  }

  /**
   * The current lease fencing epoch (0 if no lease is attached). Used as the
   * fencing token for message-ledger transitions (spec §8 G3a) so a stale-epoch
   * holder's writes are distinguishable from the current holder's.
   */
  getLeaseEpoch(): number {
    return this.leaseCoordinator?.currentEpoch() ?? 0;
  }

  /** Who led directly before this machine took its current epoch, and since when; null when not known. */
  previousLead(): { holder: string; since: number } | null {
    return this.leaseCoordinator?.previousLead(this.getLeaseEpoch()) ?? null;
  }

  /** When the current lease was taken. A renewal and a planned restart keep it; null when nobody knows. */
  leaseAcquiredAtMs(): number | null {
    const at = Date.parse(this.leaseCoordinator?.currentLease()?.acquiredAt ?? '');
    return Number.isFinite(at) ? at : null;
  }

  /**
   * machine-coherence-guard §5b — the freshness bound for a peer lease observation
   * to count toward `awakeMachineCount`: 3× the lease-pull interval, floored at
   * 30s. A pull happens every `leasePullIntervalMs`, so 3 missed pulls (or a peer
   * that has gone genuinely quiet) ages its last observation out of the count —
   * the post-failover stale-claim overcount cannot linger past this window.
   */
  private leaseObservationStaleMs(): number {
    const pull = this.config.multiMachine?.leasePullIntervalMs ?? DEFAULT_LEASE_PULL_INTERVAL_MS;
    return Math.max(30_000, 3 * pull);
  }

  /**
   * Observability snapshot for /health.multiMachine.syncStatus (spec §11).
   * NEVER throws. Most fields are always valid; `awakeMachineCount` is `number |
   * null` (source-tagged via `awakeMachineCountSource`) per machine-coherence-guard
   * §5b — a read failure yields `null`+`'unavailable'`, never a silent 0. On a
   * single-machine install it reports the trivially-held lease.
   */
  getSyncStatus(): MultiMachineSyncStatus {
    // machine-coherence-guard §5b — awakeMachineCount derives from LIVE state.
    // Preferred basis (lease-live): the fenced lease is the authority for "awake",
    // so when the lease+pull mesh is active we count self's hold + each distinct
    // peer whose most-recent lease observation is fresh, live, and a self-claim.
    // This is the fix for "awakeMachineCount:0 while the Mini holds the lease and
    // both machines are reachable over Tailscale/LAN" — the old registry-role
    // count depended on a laggy git-synced symbol that a dead Cloudflare rope or a
    // slow registry push could leave stale, so it read 0 even though the lease
    // (leaseHolder) correctly named the holder. The count now tracks the same
    // authoritative signal leaseHolder does. Legacy git-only mesh (no lease
    // coordinator, or no pull capability) degrades to the registry-role count,
    // now HONESTLY tagged rather than silently conflated.
    let awakeMachineCount: number | null;
    let awakeMachineCountSource: MultiMachineSyncStatus['awakeMachineCountSource'];
    if (this.leaseCoordinator && this.leaseCoordinator.canPullPeers()) {
      try {
        awakeMachineCount = this.leaseCoordinator.deriveLiveAwakeCount(this.leaseObservationStaleMs());
        awakeMachineCountSource = 'lease-live';
      } catch {
        // @silent-fallback-ok — a read-only /health field: an unreadable lease
        // view yields null+unavailable (honest), never a fabricated count.
        awakeMachineCount = null;
        awakeMachineCountSource = 'unavailable';
      }
    } else {
      try {
        let n = 0;
        const reg = this.identityManager.loadRegistry();
        for (const e of Object.values(reg.machines ?? {})) {
          if (e.role === 'awake') n++;
        }
        awakeMachineCount = n;
        awakeMachineCountSource = 'registry-roles';
      } catch {
        // @silent-fallback-ok — registry unreadable → honest null, never a silent 0.
        awakeMachineCount = null;
        awakeMachineCountSource = 'unavailable';
      }
    }

    const holds = this.holdsLease();
    const selfSuspended = this.leaseCoordinator?.isSuspended ?? false;
    const splitBrainState: MultiMachineSyncStatus['splitBrainState'] = selfSuspended
      ? 'self-suspended'
      : ((awakeMachineCount != null && awakeMachineCount > 1) || this.leasePullContested)
        ? 'contested'
        : 'clear';

    return {
      enabled: this._enabled,
      role: this._role,
      leaseHolder: this.leaseCoordinator?.currentHolder() ?? (holds ? this._identity?.machineId ?? null : null),
      leaseEpoch: this.leaseCoordinator?.currentEpoch() ?? 0,
      holdsLease: holds,
      splitBrainState,
      protocolVersion: SEAMLESSNESS_PROTOCOL_VERSION,
      awakeMachineCount,
      awakeMachineCountSource,
      ...(this.leaseMediumProvider ? { leaseMedium: this.leaseMediumSafe() } : {}),
      pendingRestart: typeof this.leaseCoordinator?.pendingRestartStatus === 'function' ? this.leaseCoordinator.pendingRestartStatus() : null,
      ...(this.deferredRoleRestartProvider ? { deferredRoleRestart: this.deferredRoleRestartSafe() } : {}),
      leaseTickWatchdog: this.leaseCoordinator
        ? {
            lastTickAgeMs: this.lastTickRunMonoMs > 0 ? this.monoNowMs() - this.lastTickRunMonoMs : -1,
            reArmCount: this.watchdogReArmTimes.length,
            disarmed: this.watchdogDisarmed,
          }
        : undefined,
      preferredAwakeMachineId: this.config.multiMachine?.leaseSelfHeal?.preferredAwakeMachineId ?? null,
      meshEndpoints: this.selfMeshEndpointKinds(),
      ...(this.ropeHealthProvider ? { ropeHealth: this.ropeHealthSafe() } : {}),
    };
  }

  attachLeaseMediumProvider(provider: () => NonNullable<MultiMachineSyncStatus['leaseMedium']>): void {
    this.leaseMediumProvider = provider;
  }

  private leaseMediumSafe(): NonNullable<MultiMachineSyncStatus['leaseMedium']> {
    try {
      return this.leaseMediumProvider?.() ?? { medium: 'local', reason: 'no-git-sync-manager', store: 'LocalLeaseStore' };
    } catch {
      // @silent-fallback-ok — passive health metadata must never break /health.
      return { medium: 'local', reason: 'no-git-sync-manager', store: 'LocalLeaseStore' };
    }
  }

  /**
   * U4.3 — register the rope-health read seam (the prober's merged
   * resolver-snapshot + probe-scheduling view). getSyncStatus serves it as
   * `ropeHealth` on the authed /health branch. Idempotent (last writer wins).
   */
  attachRopeHealthProvider(provider: () => NonNullable<MultiMachineSyncStatus['ropeHealth']>): void {
    this.ropeHealthProvider = provider;
  }

  // ── lease-lapse-deferred-role-restart seams (read-only; no authority) ──────

  /** The deferral controller's status, served as `deferredRoleRestart` on the authed /health branch. */
  attachDeferredRoleRestartProvider(provider: () => MultiMachineSyncStatus['deferredRoleRestart']): void {
    this.deferredRoleRestartProvider = provider;
  }

  private deferredRoleRestartSafe(): MultiMachineSyncStatus['deferredRoleRestart'] {
    try {
      return this.deferredRoleRestartProvider?.() ?? null;
    } catch {
      return null; // @silent-fallback-ok: a status read never fails /health
    }
  }

  /** The reason the last role transition was emitted with (only `lease-tick` is a self-fence). */
  lastTransitionReason(): string | undefined {
    return this.lastRoleTransitionReason;
  }

  /** One read-only snapshot of the lease lapse facts, or null when no lease is attached. */
  leaseLapseState(): import('./LeaseCoordinator.js').LeaseLapseState | null {
    const lc = this.leaseCoordinator as { leaseLapseState?: () => import('./LeaseCoordinator.js').LeaseLapseState } | null;
    return typeof lc?.leaseLapseState === 'function' ? lc.leaseLapseState() : null;
  }

  /** Run the lease role reconcile once (the deferral's grace row, holding but still standby). */
  reconcileRoleNow(): void {
    this.reconcileRoleToLease('lease-tick');
  }

  /** Called with the new holding state on every holding/not-holding edge seen at a renew tick or lease tick. */
  attachHoldingEdgeObserver(observer: (holds: boolean) => void): void {
    this.holdingEdgeObserver = observer;
  }

  /** Called with each acquireIfEligible outcome from the lease tick while not holding (attribution only). */
  attachAcquireAttemptObserver(observer: (acquired: boolean) => void): void {
    this.acquireAttemptObserver = observer;
  }

  private observeHoldingEdge(): void {
    if (!this.leaseCoordinator || !this.holdingEdgeObserver) return;
    try {
      const holds = this.leaseCoordinator.holdsLease();
      if (this.lastObservedHolding !== null && holds !== this.lastObservedHolding) this.holdingEdgeObserver(holds);
      this.lastObservedHolding = holds;
    } catch { /* @silent-fallback-ok: attribution is evidence only and never affects the lease */ }
  }

  /** Largest gap between renew-timer callbacks recorded at or after `sinceMono` (null when none recorded). */
  renewTimerMaxGapSince(sinceMono: number): number | null {
    let max: number | null = null;
    for (const g of this.renewCallbackGaps) if (g.atMono >= sinceMono && (max === null || g.gapMs > max)) max = g.gapMs;
    return max;
  }

  /** Monotonic clock this coordinator uses for its tick bookkeeping. */
  monotonicNowMs(): number {
    return this.monoNowMs();
  }

  private ropeHealthSafe(): NonNullable<MultiMachineSyncStatus['ropeHealth']> {
    try {
      return this.ropeHealthProvider?.() ?? [];
    } catch {
      // @silent-fallback-ok: a read-only /health observability field — a throwing
      // provider yields an empty list, never an error on the health path.
      return [];
    }
  }

  /**
   * U4.3 — attach a listener to the ~5s lease-pull tick (the probe CARRIER; spec
   * §2 "no new scheduler, no new loop, near-zero marginal cost"). Listeners run
   * after each pull tick settles, each error-isolated.
   */
  attachLeasePullTickListener(listener: () => void): void {
    this.leasePullTickListeners.push(listener);
  }

  /**
   * multi-transport-mesh-comms — the KINDS of mesh endpoint this machine advertises
   * (kind-only; raw IPs stay off this surface — Decision 15). Best-effort read of
   * our own registry entry; [] on any error or when none are advertised.
   */
  private selfMeshEndpointKinds(): string[] {
    try {
      const id = this._identity?.machineId;
      if (!id) return [];
      const eps = this.identityManager.getMachineEndpoints?.(id);
      return Array.isArray(eps) ? eps.map((e) => e.kind) : [];
    } catch {
      // @silent-fallback-ok: a read-only /health observability field — an unreadable
      // registry yields an empty kinds list, never an error on the health path.
      return [];
    }
  }

  /**
   * Initialize the lease-based role at boot: attempt acquisition if eligible,
   * then reconcile _role + StateManager read-only to whether we hold the lease.
   */
  async initializeLease(): Promise<void> {
    if (!this.leaseCoordinator) return;
    this.leaseCoordinator.sampleLiveness?.();
      // Prime from the durable medium FIRST so this boot's failover-eligibility check sees the
      // holder's CURRENT heartbeat — not a stale seed `lastSeen` that a freshly-joined standby
      // would misread as "holder dead" and use to grab a live holder's lease (verified live on a
      // two-machine mesh, 2026-05-28). Read-only, so it runs before EVERY branch below: the
      // observe-only and defer-preferred decisions read the same lease view and benefit equally.
      this.leaseCoordinator.primeFromDurable();
    // B1 — publish the SAFE default (shouldPoll:false / mute) BEFORE any branch
    // below reconciles, so a stale prior-boot {shouldPoll:true} can't resurrect a
    // poller in the window before the real role is known. This MUST precede the
    // reconcile: written afterwards it overwrites the decision it was meant to
    // stand in for, which is exactly what it used to do — every branch here ends
    // in `reconcileRoleToLease`, so the tail write clobbered the truth and left a
    // lease HOLDER published as `standby / do-not-poll`.
    this.writeLeasePollIntent(false, 'standby');
    // takeover-ready-pool R1 (boot claim safety): the boot claim goes through the boot hold
    // AFTER the pull loop starts, so the hold's probes accrue while it waits instead of the
    // claim running once against the stale local view before anyone was asked.
    const bootClaimSafety = typeof this.leaseCoordinator.bootClaimSafetyEnabled === 'function'
      && this.leaseCoordinator.bootClaimSafetyEnabled();
    // planned-restart-keeps-lead §2 (rule 1b): a window lease on disk is confirmed with a peer before
    // it is held, whatever the switches say. The pull loop starts first so a round can be evaluated.
    const reclaim = typeof this.leaseCoordinator.bootReclaimPending === 'function' && this.leaseCoordinator.bootReclaimPending();
    if (bootClaimSafety || reclaim) {
      this.bootHoldNudgePending = true;
      this.startLeasePullLoop();
    }
    if (this.isLeaseObserveOnly) {
      // Silent standby: do NOT acquire — only observe the primary's lease. A window lease left by a
      // boot that is now muted is given up with a tombstone (it was never a muted machine's to hold).
      if (reclaim) await this.leaseCoordinator.relinquishAndBroadcast('observe-only boot: the window lease left by the last restart is not held by a muted machine');
      this.reconcileRoleToLease('lease-init-observe-only');
    } else if (reclaim) {
      // Hold the tick guard, evaluate once against the first round, then wait for the verdict:
      // confirmed, superseded or survivor hold, up to 120 s (longer after a late promotion, and while
      // a peer answers unsigned, capped at R1's ceiling). The role is reconciled only once a verdict
      // is in or the wait ends; the pull tick's nudge keeps evaluating after that.
      this.leaseTicking = true;
      try {
        await this.leaseCoordinator.acquireIfEligible();
      } finally {
        this.leaseTicking = false;
      }
      const lc = this.leaseCoordinator;
      const startedAt = Date.now();
      let maxWait = lc.reclaimAfterLatePromotion() ? Math.max(RECLAIM_WAIT_MS, lc.reclaimRemainingWindowMs()) : RECLAIM_WAIT_MS;
      let verdict = await lc.awaitReclaimVerdict(maxWait);
      while (verdict === 'timeout' && lc.bootReclaimPending() && lc.reclaimHasUnsignedPeer() && Date.now() - startedAt < UNSIGNED_WINDOW_CEILING_MS) {
        maxWait = Math.min(RECLAIM_WAIT_MS, UNSIGNED_WINDOW_CEILING_MS - (Date.now() - startedAt));
        if (maxWait <= 0) break;
        verdict = await lc.awaitReclaimVerdict(maxWait);
      }
      if (verdict === 'timeout') {
        console.log('[MultiMachine] lease-continuity: no peer confirmed this machine\'s renewal within the boot wait; it comes up standby and keeps asking.');
      }
      this.reconcileRoleToLease('lease-init-reclaim');
    } else if (this.shouldDeferToPreferred()) {
      // F4 — boot as a deferential standby to a healthy preferred peer (no contend).
      this.reconcileRoleToLease('lease-init-defer-preferred');
    } else if (bootClaimSafety) {
      // The pull loop is already running; hold the tick guard so its nudge cannot run a
      // second acquisition alongside this one.
      this.leaseTicking = true;
      try {
        await this.leaseCoordinator.acquireIfEligible();
      } finally {
        this.leaseTicking = false;
      }
      // A machine that led last usually takes its own lead back when the hold ends. Coming up as a
      // standby first means a second start of the whole server a minute later, so wait for it here.
      // The pull loop's nudge does the claiming, under the same rules; this only waits.
      const lc = this.leaseCoordinator;
      const wait = !lc.holdsLease() && !!lc.ledLastAtBoot?.() && !!this.leasePullTimer && lc.bootHoldActive();
      for (let left = wait ? BOOT_HOLD_WAIT_MS : 0; left > 0 && !lc.holdsLease() && (this.bootHoldNudgePending || this.leaseTicking); left -= 250) {
        await new Promise((r) => setTimeout(r, 250));
      }
      this.reconcileRoleToLease('lease-init');
    } else {
      await this.leaseCoordinator.acquireIfEligible();
      this.reconcileRoleToLease('lease-init');
    }
    // Cross-Machine Coherence — start the active pull loop on every machine once
    // the lease is attached. Pulling is read-only and benefits all roles (a
    // standby learns of a takeover it was never pushed; a holder learns of a
    // same-epoch contender). No-op when the transport can't pull (git-only mesh).
    this.startLeasePullLoop();
    // B3 — keep the held lease fresh (renew before it lapses) so the epoch stops
    // climbing. No-op unless resilientRenew resolves on (dev-gate).
    this.startLeaseRenewTimer();
    // planned-restart-keeps-lead §1 step 1 — watch for out-of-process restart requests while holding.
    this.startRestartRequestPoll();
  }

  /**
   * Acquire the lease on an explicit yield from the outgoing holder (planned
   * handoff, spec §8 G3e). Called by the /api/handoff/yield handler on the
   * INCOMING machine. Delegates to the guarded consent path (which refuses a
   * yield from any non-holder), then reconciles role → awake on success.
   * Returns true if this machine now holds the lease.
   */
  async acquireLeaseOnConsent(yieldFromMachineId: string): Promise<boolean> {
    if (!this.leaseCoordinator) return false;
    const acquired = await this.leaseCoordinator.acquireOnConsent(yieldFromMachineId);
    this.reconcileRoleToLease('handoff-yield');
    return acquired;
  }

  /**
   * U4.4 — acquire the lease by presenting the holder's signed hand-back
   * consent token (the `handbackOpts` branch of canAcquire; claim-before-
   * release). Called by the handback-offer handler on the PREFERRED CAPTAIN.
   * On success reconciles role → awake; on ANY failure nothing changes (the
   * holder keeps holding — zero-holder states impossible by construction).
   */
  async acquireLeaseOnHandbackConsent(
    token: import('./FencedLease.js').HandbackConsentToken,
  ): Promise<{ ok: boolean; reason: string }> {
    if (!this.leaseCoordinator) return { ok: false, reason: 'no-lease-coordinator' };
    const res = await this.leaseCoordinator.acquireOnHandbackConsent(token);
    if (res.ok) this.reconcileRoleToLease('handback-consent');
    return res;
  }

  /** U4.4 — is the churn breaker currently latched (breaker wins over hand-back)? */
  churnBreakerLatched(): boolean {
    try {
      return this.getChurnBreaker()?.tick().latched ?? false;
    } catch {
      return false; /* @silent-fallback-ok — a breaker read fault reads as not-latched; the hand-back reconciler's other bounds (episode cap, hysteresis) still apply */
    }
  }

  /**
   * Drive the lease on each monitor tick: renew if we hold it, else attempt
   * failover acquisition. Reconciles role afterward. Fire-and-forget safe.
   */
  private async tickLease(): Promise<void> {
    if (!this.leaseCoordinator || this.leaseTicking) return;
    this.leaseTicking = true;
    this.leaseTickStartMonoMs = this.monoNowMs(); // F1b — for the watchdog's ceiling-gated guard reset
    // B2 — advance the churn breaker so a settled system auto-resets the latch
    // after a calm window (no-op when the churnDetector gate is off).
    const churnTick = this.getChurnBreaker()?.tick();
    if (churnTick && this.churnEvidenceLatched && !churnTick.latched) {
      this.churnEvidenceLatched = false;
      featureEvidence.record('multiMachine.leaseSelfHeal.churnDetector', {
        kind: 'held',
        reason: 'breaker reset after a calm window',
        context: { flipsInWindow: churnTick.flipsInWindow, latchesInHour: churnTick.latchesInHour },
      });
    }
    try {
      this.leaseCoordinator.sampleLiveness?.();
      if (this.isLeaseObserveOnly) {
        // F3 (silentStandbyRelinquish, DARK) — LEVEL-TRIGGERED: a silent standby
        // that is STILL the named holder (the 2026-06-19 zombie: muted while
        // holding epoch N) relinquishes + broadcasts a signed tombstone ONCE per
        // incarnation, so peers stop deferring to it. Config flips need a restart,
        // and the zombie is a persisted prior-process record, so this fires on the
        // observe-only tick — not on an (absent) transition event.
        if (
          this.config.multiMachine?.leaseSelfHeal?.silentStandbyRelinquish?.enabled &&
          !this.silentStandbyRelinquished &&
          this._identity &&
          this.leaseCoordinator.currentHolder() === this._identity.machineId
        ) {
          this.silentStandbyRelinquished = true;
          const relinquishEpoch = this.leaseCoordinator.currentEpoch?.() ?? null;
          try {
            await this.withTickTimeout('relinquishAndBroadcast', () => this.leaseCoordinator!.relinquishAndBroadcast());
          } catch (err) {
            featureEvidence.record('multiMachine.leaseSelfHeal.silentStandbyRelinquish', {
              kind: 'error',
              reason: 'relinquish failed or timed out',
              context: { epoch: relinquishEpoch, error: err instanceof Error ? err.message.slice(0, 80) : 'unknown' },
            });
            throw err;
          }
          this.silentStandbyEvidenceCheckAtMs = Date.now() + SILENT_STANDBY_EVIDENCE_CHECK_MS;
          featureEvidence.record('multiMachine.leaseSelfHeal.silentStandbyRelinquish', {
            kind: 'fired',
            reason: 'silent standby gave up the lease it still held',
            context: { epoch: relinquishEpoch, holderAfter: this.leaseCoordinator.currentHolder() },
          });
        }
        if (this.silentStandbyEvidenceCheckAtMs !== null && Date.now() >= this.silentStandbyEvidenceCheckAtMs) {
          this.silentStandbyEvidenceCheckAtMs = null;
          if (!this.leaseCoordinator.currentHolder()) {
            featureEvidence.record('multiMachine.leaseSelfHeal.silentStandbyRelinquish', {
              kind: 'error',
              reason: 'nobody holds the lease after the silent standby gave it up',
              context: { epoch: this.leaseCoordinator.currentEpoch?.() ?? null, waitedMs: SILENT_STANDBY_EVIDENCE_CHECK_MS },
            });
          }
        }
        // Silent standby: never acquire/renew — just reconcile role to the
        // observed holder (effectiveView folds the primary's broadcast lease).
        this.reconcileRoleToLease('lease-tick-observe-only');
      } else if (this.leaseCoordinator.holdsLease()) {
        // F1a — bounded await: a hung renew can never wedge the tick.
        await this.withTickTimeout('renew', () => this.leaseCoordinator!.renew());
        this.reconcileRoleToLease('lease-tick');
        // G1 (MESH-SELF-HEAL-SPEC §3.1) — a holder that has stopped doing the JOB
        // (serve/poll watermarks stale) relinquishes the badge so a healthy machine
        // takes over. DARK + dryRun-gated INSIDE the evaluator (strict no-op when
        // off; records-only in dryRun). `performance.now()` matches the dispatch
        // seam's serve-progress clock domain (same process). Best-effort — a slow/
        // failed eval must never wedge the lease tick.
        await this.evaluateZombieRelinquish(performance.now(), new Date().toISOString())
          .catch(() => { /* @silent-fallback-ok — G1 eval is best-effort; retried next tick */ });
      } else if (this.shouldDeferToPreferred()) {
        // F4 (preferred-awake, opt-in) — we are NON-preferred and observe the
        // preferred machine holding a HEALTHY lease: defer, do not contend. If the
        // preferred goes down/unhealthy, shouldDeferToPreferred() flips false and we
        // acquire normally next tick (no coverage stranding, no flap — a deferential
        // machine creates no contention to leapfrog, so no agreement-gossip needed).
        this.reconcileRoleToLease('lease-tick-defer-preferred');
      } else {
        // A machine that cannot honour team access must not start serving (team-roles-and-access, "Step 2b").
        if (!this.leaseHold?.()) {
          const acquired = await this.withTickTimeout('acquireIfEligible', () => this.leaseCoordinator!.acquireIfEligible());
          try { this.acquireAttemptObserver?.(acquired === true); } catch { /* @silent-fallback-ok: attribution is evidence only */ }
        }
        this.reconcileRoleToLease('lease-tick');
      }
    } catch {
      // @silent-fallback-ok — a tick failure (incl. a bounded-await timeout) is retried next interval
    } finally {
      this.leaseTicking = false;
      this.leaseTickStartMonoMs = 0;
      this.observeHoldingEdge();
    }
  }

  /** Bring _role + read-only into line with whether we hold the lease. */
  private reconcileRoleToLease(reason: string): void {
    if (!this.leaseCoordinator || !this._identity) return;
    const holds = this.leaseCoordinator.holdsLease();
    const desired: MachineRole = holds ? 'awake' : 'standby';
    // B1 — publish the lease-derived poll intent on EVERY reconcile, ABOVE the
    // no-transition early-return. `_role` is restored from the machine registry at
    // startup, so a machine that was already awake before a restart re-enters
    // reconcile with `desired === this._role` and returns here. Publishing below
    // the early-return therefore left `initializeLease()`'s safe boot default
    // ({shouldPoll:false, role:'standby'}) standing as the PERMANENT published
    // intent for a machine that actually holds the lease — the lifeline then
    // either fought for the poll (dry-run: 409 conflict loop) or muted the
    // rightful holder (live). Publishing here also refreshes `ts` inside the
    // consumer's staleness bound (TelegramLifeline: maxStaleMs 90_000), so a
    // steady role reads as a live opinion instead of decaying to "no opinion".
    this.publishLeasePollIntent(holds, desired);
    if (desired === this._role) return;
    const oldRole = this._role;
    this._role = desired;
    this.identityManager.updateRole(this._identity.machineId, desired);
    this.state.setReadOnly(!holds);
    if (holds) this.startHeartbeatWriter();
    else if (this.heartbeatWriteTimer) {
      clearInterval(this.heartbeatWriteTimer);
      this.heartbeatWriteTimer = null;
    }
    this.securityLog.append({
      event: 'role_transition',
      machineId: this._identity.machineId,
      from: oldRole,
      to: desired,
      reason: `lease:${reason}`,
    });
    this.lastRoleTransitionReason = reason;
    this.emit('roleChange', oldRole, desired, reason);
    if (holds) this.emit('promote');
    else this.emit('demote');
    console.log(`[MultiMachine] Lease reconcile → ${desired} (${reason})`);
    // B2 — feed the flap circuit-breaker on every REAL role transition (this is
    // past the `desired === this._role` early-return, so it counts only true
    // flips). Observe/dry-run: log the would-latch; applying the deterministic
    // role is the live graduation (dryRun:false).
    const breaker = this.getChurnBreaker();
    if (breaker) {
      const v = breaker.recordFlip();
      if (v.latched) {
        const pref = this.config.multiMachine?.leaseSelfHeal?.preferredAwakeMachineId;
        const wouldRole = breaker.latchedRole(!!pref && pref === this._identity.machineId);
        const dryRun = this.config.multiMachine?.leaseSelfHeal?.churnDetector?.dryRun !== false;
        console.log(
          `[MultiMachine] [churn] breaker LATCHED — flips=${v.flipsInWindow}, latchesThisHour=${v.latchesInHour}` +
          `${v.exhausted ? ' (EXHAUSTED — operator attention)' : ''} — ` +
          `${dryRun ? `would hold role '${wouldRole}' (dry-run)` : `holding role '${wouldRole}'`}`,
        );
        if (!this.churnEvidenceLatched) {
          this.churnEvidenceLatched = true;
          featureEvidence.record('multiMachine.leaseSelfHeal.churnDetector', {
            kind: 'fired',
            reason: dryRun ? 'would latch the flap breaker' : 'latched the flap breaker',
            context: { flipsInWindow: v.flipsInWindow, latchesInHour: v.latchesInHour, wouldRole, dryRun, transitionReason: reason },
          });
        }
        if (v.exhausted && !this.churnEvidenceExhausted) {
          this.churnEvidenceExhausted = true;
          featureEvidence.record('multiMachine.leaseSelfHeal.churnDetector', {
            kind: 'error',
            reason: 'breaker exhausted its latch budget: stays latched until the operator clears it',
            context: { flipsInWindow: v.flipsInWindow, latchesInHour: v.latchesInHour, wouldRole, dryRun },
          });
        }
      }
    }
  }

  // ── Cross-Machine Coherence: active lease PULL ───────────────────

  /**
   * Start the constant-cadence active lease-PULL loop. Self-rearming setTimeout
   * (jittered ±20% so peers don't synchronize their pulls). Runs at
   * leasePullIntervalMs (default 5s) REGARDLESS of holder liveness — the
   * anti-blinding guarantee that a quiet or one-way (NAT) network can't hide a
   * takeover or a same-epoch split-brain. No-op when the transport can't pull
   * (git-only mesh). Tier-0: no LLM; a failed pull is data, retried next tick.
   */
  private startLeasePullLoop(): void {
    // Defensive: an injected coordinator may not implement the pull API (a
    // partial test double, or a build predating active-pull) — never assume it.
    if (!this.leaseCoordinator || typeof this.leaseCoordinator.canPullPeers !== 'function' || !this.leaseCoordinator.canPullPeers()) return;
    if (this.leasePullTimer) return; // already running
    this.leasePullStopped = false;
    const base = this.config.multiMachine?.leasePullIntervalMs ?? DEFAULT_LEASE_PULL_INTERVAL_MS;
    const arm = () => {
      // Respect a stop() that landed while a tick was in-flight (its finally
      // re-arms; this prevents the timer resurrecting after shutdown).
      if (this.leasePullStopped) return;
      // ±20% jitter to de-synchronize peer pulls (floor 1s so a tiny config
      // can't busy-loop).
      const jitter = base * 0.2 * (Math.random() * 2 - 1);
      const delay = Math.max(1_000, Math.round(base + jitter));
      this.leasePullTimer = setTimeout(() => { void this.tickLeasePull(arm); }, delay);
      if (this.leasePullTimer.unref) this.leasePullTimer.unref();
    };
    arm();
  }

  /**
   * One pull tick: fan-out pull every peer, fold the freshest lease into our
   * view, reconcile role (a pulled HIGHER-epoch peer fences us → auto-demote),
   * then surface a SAME-epoch contested split-brain Near-Silently. A successful
   * peer observation also nudges the normal fenced lease tick: this closes the
   * phase gap where stale-holder eligibility becomes true just after the slow
   * 2-minute heartbeat tick and takeover otherwise waits almost another full
   * heartbeat period. The nudge does not add authority — tickLease still owns
   * every acquire/renew decision and all its observe-only/preferred/fencing
   * gates. Re-arms via `arm` even on failure.
   */
  /** takeover-ready-pool R1 — one tickLease nudge owed for the moment the boot hold ends. */
  private bootHoldNudgePending = false;

  private async tickLeasePull(arm: () => void): Promise<void> {
    if (this.leasePulling) { arm(); return; }
    this.leasePulling = true;
    this.leasePullStartMonoMs = this.monoNowMs(); // F1b — watchdog ceiling-gated guard reset
    try {
      // F1a — bounded await: a hung peer pull can never wedge the pull loop.
      await this.withTickTimeout('pullFromPeers', () => this.leaseCoordinator!.pullFromPeers());
      // U4.4 — hand-back observation rides this existing pull tick (no new dial
      // loop). Throw-guarded: an observer fault never wedges the pull loop.
      try {
        this.config.onLeasePullTick?.();
      } catch { /* @silent-fallback-ok — observation is signal-only; the next tick retries */ }
      // takeover-ready-pool R1 — the moment the boot hold ends, run the one authoritative lease
      // actor once instead of waiting for the next heartbeat tick. The nudge adds no authority:
      // tickLease still applies every acquisition rule (a live holder is never taken over).
      if (this.bootHoldNudgePending) {
        const lc = this.leaseCoordinator!;
        const reclaimPending = typeof lc.bootReclaimPending === 'function' && lc.bootReclaimPending();
        if (reclaimPending) {
          // planned-restart-keeps-lead §2 — a window lease awaits its verdict: evaluate against this round.
          if (!this.leaseTicking) await this.tickLease();
        } else if (typeof lc.bootHoldActive !== 'function') {
          this.bootHoldNudgePending = false;
        } else if (!lc.bootHoldActive()) {
          if (lc.holdsLease()) {
            this.bootHoldNudgePending = false;
          } else if (!this.leaseTicking) {
            // Cleared only when the tick really runs: a heartbeat tick in flight would make
            // tickLease return at once, and the nudge would be lost until the next heartbeat.
            this.bootHoldNudgePending = false;
            await this.tickLease();
          }
        }
      }
      // Only reconcile role / surface split-brain when a peer lease was actually
      // OBSERVED. A solo machine (no peers, or no peer lease seen this boot) must
      // NEVER be demoted by the pull loop on a transient self-lease lapse — that
      // is the heartbeat tickLease's job, which RE-ACQUIRES rather than just
      // demoting. The pull's purpose is LEARNING from peers; with no peer signal
      // there is nothing to learn and nothing to reconcile. Acting on the local
      // lease state alone here turned the ~5s pull cadence into a demotion DoS:
      // whenever a solo holder's lease momentarily lapsed between renewals it
      // flipped to read-only standby, and a standby write crashed the server in a
      // restart loop (incident 2026-06-02). Gating on an observed peer lease keeps
      // the real feature intact (a standby pulling a higher-epoch holder still
      // demotes) while removing the spurious solo demotion.
      if (this.leaseCoordinator!.observedPeerLease()) {
        // DEMOTE via the pull loop ONLY when a peer genuinely supersedes us — a
        // LIVE, strictly-higher-epoch lease (peerLeaseSupersedes()). A stale/expired
        // or lower-or-equal-epoch observed peer must NOT flip a legitimate holder to
        // read-only when its own lease merely lapsed transiently between renewals —
        // that re-acquisition is tickLease's job. Without this guard, a 2-day-expired
        // epoch-150 peer lease flapped the real laptop holder to read-only ~50% of
        // the time (live incident 2026-06-02). Promotion stays tickLease's job; the
        // same-epoch contested tie is handled by the resolver below regardless.
        if (this.leaseCoordinator!.peerLeaseSupersedes()) {
          this.reconcileRoleToLease('lease-pull');
        }
        this.surfacePullDiscoveredSplitBrain();
        // §Problem A — ACT on a same-epoch contested tie (not just surface it):
        // deterministic tie-break → loser relinquishes / winner advances once.
        await this.resolveContestedSplitBrain();
        // CMT-984/CMT-992 — automatic serving takeover must follow the existing
        // 5s anti-blinding pull cadence, not the unrelated 2-minute heartbeat
        // phase. Once F2's monotonic non-renewal window opens (or the observed
        // lease expires), immediately re-run the ONE authoritative lease actor.
        // tickLease's reentrancy guard makes this safe against a concurrent
        // heartbeat tick; observe-only machines still refuse to acquire.
        if (
          !this.leaseCoordinator!.holdsLease() &&
          this.leaseCoordinator!.peerTakeoverEligible()
        ) {
          await this.tickLease();
        }
      }
    } catch {
      // @silent-fallback-ok — a pull failure (incl. a bounded-await timeout) is retried next tick
    } finally {
      this.leasePulling = false;
      this.leasePullStartMonoMs = 0;
      // U4.3 — the probe carrier: run attached tick listeners (error-isolated;
      // the prober's onTick is synchronous eligibility scanning + fire-and-forget
      // dials, so the pull cadence is never blocked).
      for (const listener of this.leasePullTickListeners) {
        try {
          listener();
        } catch {
          // @silent-fallback-ok — a throwing tick listener (probe scan fault) must
          // never break the lease pull loop; the next tick retries it.
        }
      }
      arm();
    }
  }

  /**
   * Near-Silent split-brain surface. After a pull, if we STILL hold the lease yet
   * a peer's RAW observed lease names a different holder at our epoch (a same-epoch
   * tie a git-less LocalLeaseStore can produce — effectiveView()'s tie-break masks
   * it because our self-issued lease wins), latch `leasePullContested` and log once
   * on the rising edge. This feeds getSyncStatus().splitBrainState='contested' for
   * the dashboard; it does NOT buzz the user (the unresolvable-partition Attention
   * item is a separate, deduped escalation path). Clears on the falling edge.
   */
  private surfacePullDiscoveredSplitBrain(): void {
    if (!this.leaseCoordinator || !this._identity) return;
    const self = this._identity.machineId;
    const weHold = this.leaseCoordinator.holdsLease();
    const peer = this.leaseCoordinator.observedPeerLease();
    const ourEpoch = this.leaseCoordinator.currentEpoch();
    const contested = !!(weHold && peer && peer.holder && peer.holder !== self && peer.epoch >= ourEpoch && this.leaseCoordinator.observedPeerLeaseLive());
    if (contested && !this.leasePullContested) {
      this.leasePullContested = true;
      console.warn(
        `[MultiMachine] lease-pull: same-epoch contested lease — peer ${peer!.holder} ` +
        `claims epoch ${peer!.epoch} while we hold epoch ${ourEpoch} (near-silent split-brain signal)`,
      );
      this.emit('splitBrainDetected', { peer: peer!.holder, peerEpoch: peer!.epoch, ourEpoch });
    } else if (!contested && this.leasePullContested) {
      this.leasePullContested = false;
      console.log('[MultiMachine] lease-pull: contested lease cleared');
    }
  }

  /**
   * §Problem A — RESOLVE a same-epoch contested split-brain (the git-less
   * LocalLeaseStore leapfrog) to a single holder. surfacePullDiscoveredSplitBrain
   * only DETECTS + latches the dashboard signal; this ACTS:
   *
   *   1. Deterministic tie-break — the lexicographically LOWER `machineId` WINS.
   *      Both machines compute the SAME winner, so exactly one relinquishes and
   *      exactly one advances (no coordination needed).
   *   2. LOSER relinquishes ONCE (clears selfIssued + forces local expiry →
   *      stops being a live holder@N, reconciles to standby).
   *   3. WINNER advances ONCE to N+1 (a strictly-higher signed lease the loser
   *      then adopts via effectiveView()'s strict-`>` tunnel fold → single holder).
   *
   * Both actions are LATCHED one-shot per contested episode (keyed on the
   * epoch-independent {self,peer} pair), so they fire ONCE, not every ~5s tick —
   * a per-tick relinquish/advance would re-introduce the very leapfrog this fixes.
   * If the episode persists past K cycles (the resolution genuinely failed — a
   * stuck/partitioned peer), emit ONE deduped escalation with a DETERMINISTIC
   * recommendation (demote the tie-break loser). Distinct from the
   * unresolvable-PARTITION path (checkForUnresolvableSplit); this is the
   * same-epoch-CONTESTED path. Cleared on the falling edge.
   */
  private async resolveContestedSplitBrain(): Promise<void> {
    if (!this.leaseCoordinator || !this._identity) return;
    const ESCALATE_AFTER_CYCLES = 5;
    const self = this._identity.machineId;
    const peer = this.leaseCoordinator.observedPeerLease();
    const weHold = this.leaseCoordinator.holdsLease();
    const ourEpoch = this.leaseCoordinator.currentEpoch();
    // A genuine same-epoch contested tie: we still hold AND a peer claims a
    // different-holder lease at our epoch (or higher-but-equal after a leapfrog).
    const contested = !!(weHold && peer && peer.holder && peer.holder !== self && peer.epoch >= ourEpoch && this.leaseCoordinator.observedPeerLeaseLive());
    if (!contested) {
      // Falling edge — the tie resolved (we adopted the winner, or it cleared).
      // Drop the episode so a future contested tie starts a fresh latch.
      this.contestedEpisode = null;
      return;
    }
    const peerHolder = peer!.holder;
    const episodeKey = [self, peerHolder].sort().join('~'); // epoch-INDEPENDENT
    if (!this.contestedEpisode || this.contestedEpisode.key !== episodeKey) {
      this.contestedEpisode = { key: episodeKey, cycles: 0, resolved: false, escalated: false };
    }
    const ep = this.contestedEpisode;
    ep.cycles++;
    const winner = self < peerHolder ? self : peerHolder; // lower machineId WINS
    const loser = self < peerHolder ? peerHolder : self;
    const iAmWinner = winner === self;
    if (!ep.resolved) {
      if (iAmWinner) {
        await this.leaseCoordinator.advanceEpochForContestedWin();
        console.log(
          `[MultiMachine] contested tie-break: WON vs ${peerHolder} at epoch ${ourEpoch} ` +
          `— advanced once to N+1 to break the same-epoch split`,
        );
      } else {
        this.leaseCoordinator.relinquish();
        this.reconcileRoleToLease('contested-relinquish');
        console.log(
          `[MultiMachine] contested tie-break: YIELDED to ${winner} at epoch ${ourEpoch} ` +
          `— relinquished self-lease (will adopt the winner's N+1)`,
        );
      }
      ep.resolved = true; // one-shot latch — no per-tick churn (no re-leapfrog)
    }
    // Bounded escalation: the resolution did NOT converge after K cycles → a
    // genuinely stuck/partitioned peer. Surface ONCE, deduped per episode, with a
    // DETERMINISTIC recommendation (never a raw Y/N the operator could mis-answer).
    if (ep.cycles >= ESCALATE_AFTER_CYCLES && !ep.escalated) {
      ep.escalated = true;
      this.emit('splitBrainEscalation', {
        episodeKey,
        winner,
        loser,
        recommendation: `demote ${loser}`,
        reason: `same-epoch contested split-brain persisted ${ep.cycles} pull cycles without converging`,
      });
      console.warn(
        `[MultiMachine] contested split-brain UNRESOLVED after ${ep.cycles} cycles — ` +
        `recommend demoting ${loser} (episode ${episodeKey})`,
      );
    }
  }

  // ── Private ──────────────────────────────────────────────────────

  /**
   * Start periodic heartbeat writes (awake machine only).
   */
  private startHeartbeatWriter(): void {
    if (this.heartbeatWriteTimer) {
      clearInterval(this.heartbeatWriteTimer);
    }

    // Write immediately
    this.writeHeartbeatGuarded();

    // Then every 2 minutes
    this.heartbeatWriteTimer = setInterval(() => {
      if (this._role === 'awake') {
        this.writeHeartbeatGuarded();
        // Touch lastSeen in registry
        if (this._identity) {
          try {
            this.identityManager.touchMachine(this._identity.machineId);
          } catch {
            // @silent-fallback-ok — lastSeen update non-critical
          }
        }
      }
    }, HEARTBEAT_WRITE_INTERVAL_MS);

    if (this.heartbeatWriteTimer.unref) {
      this.heartbeatWriteTimer.unref();
    }
  }

  /**
   * ETERNAL SENTINEL (declared per "No Unbounded Loops" / P19): the heartbeat
   * writer is the awake machine's liveness voice — it must keep attempting
   * every tick forever (rate floor = HEARTBEAT_WRITE_INTERVAL_MS, constant
   * cost). Its brakes live here: a write failure can no longer escape the
   * timer tick as an uncaughtException (pre-fix: ENOSPC at the wrong moment
   * CRASHED the awake holder), failure logging is state-change-bounded (first
   * + recovery, one line each), and a sustained episode raises ONE degradation
   * signal — sized at 6min (3 failed cycles) so the operator hears about it
   * BEFORE the peer's ~15min heartbeat-expiry failover horizon.
   */
  private writeHeartbeatGuarded(): void {
    try {
      this.heartbeatManager.writeHeartbeat();
      const s = this.hbWriteEpisode.recordSuccess();
      if (s.recovered) {
        console.log(`[MultiMachine] heartbeat write recovered after ${s.failures} consecutive failures`);
      }
    } catch (err) {
      const f = this.hbWriteEpisode.recordFailure();
      const msg = err instanceof Error ? err.message : String(err);
      if (f.firstOfEpisode) {
        console.error(`[MultiMachine] heartbeat write FAILED (${msg}) — retrying every ${HEARTBEAT_WRITE_INTERVAL_MS / 60_000}min; peers may failover if this persists`);
      }
      if (f.shouldSignal) {
        console.error(`[MultiMachine] heartbeat write failing for ${Math.round(f.failingForMs / 60_000)}min (${f.failures} consecutive) — signaling once; retries continue`);
        DegradationReporter.getInstance().report({
          feature: 'MultiMachine.heartbeatWrite',
          primary: "Awake machine persists its liveness heartbeat so peers don't failover",
          fallback: `Heartbeat writes failing for ~${Math.round(f.failingForMs / 60_000)}min (${f.failures} consecutive: ${msg}); retries continue every ${HEARTBEAT_WRITE_INTERVAL_MS / 60_000}min`,
          reason: 'Heartbeat file write throwing (disk full / permissions / path issue)',
          impact: 'If this persists past the heartbeat expiry window, a standby peer will treat this machine as dead and fail over while it is still serving.',
        });
      }
    }
  }

  // ── multi-machine-lease-self-heal F1 — tick self-heal ─────────────

  /** Monotonic milliseconds (NTP-step / sleep-resume immune), like LeaseCoordinator §L−1. */
  private monoNowMs(): number {
    return Number(process.hrtime.bigint() / 1_000_000n);
  }

  /** Resolved F1 watchdog config (defaults baked in; read live so disable needs no restart). */
  private get tickWatchdogCfg(): { enabled: boolean; staleMs: number; awaitTimeoutMs: number; maxReArmsPerHour: number } {
    const w = this.config.multiMachine?.leaseSelfHeal?.tickWatchdog;
    const staleFactor = Math.max(2, w?.staleFactorMissedTicks ?? 5);
    return {
      enabled: w?.enabled ?? true,
      staleMs: HEARTBEAT_CHECK_INTERVAL_MS * staleFactor,
      awaitTimeoutMs: Math.max(1000, w?.awaitTimeoutMs ?? 20_000),
      maxReArmsPerHour: Math.max(2, w?.maxReArmsPerHour ?? 6),
    };
  }

  /**
   * F1a — bound a tick-path network await so a never-settling call (the proven
   * 2026-06-19 freeze: a hung fetch left `leaseTicking` stuck true forever) can
   * NEVER hang the tick. ALL tick-path awaits route through this one helper, so
   * the "no unbounded tick await" invariant is structural + grep-auditable.
   */
  private withTickTimeout<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const ms = this.tickWatchdogCfg.awaitTimeoutMs;
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const t = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`tick-await timeout after ${ms}ms: ${label}`));
      }, ms);
      if (typeof t.unref === 'function') t.unref();
      fn().then(
        (v) => { if (!settled) { settled = true; clearTimeout(t); resolve(v); } },
        (e) => { if (!settled) { settled = true; clearTimeout(t); reject(e); } },
      );
    });
  }

  /**
   * F1b — the monotonic-clocked tick watchdog. Detects a stalled main tick loop
   * (lost timer / stuck reentrancy guard) and re-arms it. SAFE-BY-CONSTRUCTION:
   * never crashes (try/catch), never touches authority/epoch/suspend state, only
   * resets a reentrancy guard whose in-flight tick is ALSO older than the ceiling
   * (so a legitimately-slow live tick is never preempted), reads `enabled` live,
   * and self-disarms (one DegradationReporter signal) if it re-arms too often.
   * A true event-loop stall freezes this timer too — that case is layer-2 (the
   * out-of-process fleet/launchd watchdog), as documented in the spec.
   */
  private runTickWatchdog(): void {
    try {
      const cfg = this.tickWatchdogCfg;
      if (!cfg.enabled || this.watchdogDisarmed) return;
      // No lease coordinator (solo / non-git mesh) ⇒ nothing to self-heal.
      if (!this.leaseCoordinator) return;
      const now = this.monoNowMs();
      // Absence of a first tick sample is UNKNOWN by itself (P20), but the
      // successful timer-arm event is positive evidence and starts a bounded
      // first-fire deadline. This catches a main interval lost before callback
      // #1 without calling ordinary startup a recovered stall.
      const cadenceBaseline = this.lastTickRunMonoMs > 0
        ? this.lastTickRunMonoMs
        : this.heartbeatMonitorArmedMonoMs;
      const liveness = classifyCadenceLiveness(cadenceBaseline, now, cfg.staleMs);
      if (liveness.state !== 'stale') return;

      // Ceiling-gated guard reset: only clear a guard whose in-flight tick is
      // ALSO older than the ceiling (a stuck guard, not a slow-but-live tick).
      if (this.leaseTicking && this.leaseTickStartMonoMs > 0 && now - this.leaseTickStartMonoMs > cfg.staleMs) {
        this.leaseTicking = false;
      }
      if (this.leasePulling && this.leasePullStartMonoMs > 0 && now - this.leasePullStartMonoMs > cfg.staleMs) {
        this.leasePulling = false;
      }
      // Re-arm the main monitor (clears + recreates the interval).
      this.startHeartbeatMonitor();
      this.lastTickRunMonoMs = now; // reset so we don't re-fire next tick on the same stall

      // Self-disarm bookkeeping (rolling 1h window).
      this.watchdogReArmTimes.push(now);
      const hourAgo = now - 3_600_000;
      this.watchdogReArmTimes = this.watchdogReArmTimes.filter((t) => t >= hourAgo);
      console.log(`[MultiMachine] lease-tick watchdog: stalled >${cfg.staleMs}ms — re-armed (${this.watchdogReArmTimes.length}/${cfg.maxReArmsPerHour} this hour)`);
      this.emit('tickStallRecovered', { reArmCount: this.watchdogReArmTimes.length });

      // F6 (Degradation Is an Event): surface the FIRST re-arm of THIS stall
      // episode to the user — the exact 2026-06-25 postmortem gap, where a single
      // >staleMs lease-tick stall was silently re-armed (log-only / pull-only via
      // /health) and nobody knew the coordination layer was degraded until
      // messages disappeared. Deduped per episode (reset when a real tick resumes)
      // so a single stall surfaces ONCE, not on every re-arm; the runaway
      // self-disarm below is a separate, louder event.
      if (!this.leaseStallSurfaced) {
        this.leaseStallSurfaced = true;
        DegradationReporter.getInstance().report({
          feature: 'MultiMachine.leaseTick',
          primary: 'The mesh "who is in charge" lease tick is the agent\'s coordination heartbeat',
          fallback: `The lease tick stalled (no advance in >${cfg.staleMs}ms) and the watchdog re-armed it`,
          reason: 'The coordinator tick loop stalled (transport hang / event-loop pressure); the in-process watchdog recovered it',
          impact: 'Coordination ran degraded briefly (the awake-machine election may have used a fallback). Recovered; investigate if it recurs.',
        });
      }

      if (this.watchdogReArmTimes.length > cfg.maxReArmsPerHour) {
        this.watchdogDisarmed = true;
        console.error('[MultiMachine] lease-tick watchdog SELF-DISARMED — re-arming too often; the tick itself is the incident');
        DegradationReporter.getInstance().report({
          feature: 'MultiMachine.leaseTickWatchdog',
          primary: 'The lease-tick self-heal watchdog re-arms a stalled coordinator tick',
          fallback: `Watchdog re-armed >${cfg.maxReArmsPerHour}×/hour and has self-disarmed; the lease tick is repeatedly stalling`,
          reason: 'A persistently-stalling lease tick (transport hang / event-loop pressure) the in-process watchdog cannot durably fix',
          impact: 'The awake-machine election may be unstable; investigate the coordinator/transport. The out-of-process fleet watchdog remains the backstop.',
        });
      }
    } catch (err) {
      // @silent-fallback-ok — the watchdog must NEVER throw out of its interval
      // callback (an uncaughtException would turn a partial wedge into a crash).
      console.error(`[MultiMachine] tick watchdog error (ignored): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Start periodic heartbeat monitoring (all machines).
   */
  private startHeartbeatMonitor(): void {
    if (this.heartbeatCheckTimer) {
      clearInterval(this.heartbeatCheckTimer);
    }

    this.heartbeatCheckTimer = setInterval(() => {
      this.checkHeartbeatAndAct();
    }, HEARTBEAT_CHECK_INTERVAL_MS);
    // `0` is the explicit uninitialized sentinel for cadence watermarks. A
    // freshly-booted monotonic clock (and fake-timer E2E) may legitimately read
    // zero, so preserve the successful arm as a positive value.
    this.heartbeatMonitorArmedMonoMs = Math.max(1, this.monoNowMs());

    if (this.heartbeatCheckTimer.unref) {
      this.heartbeatCheckTimer.unref();
    }

    // F1b — arm the independent tick watchdog ONCE (shorter 60s cadence so
    // detection latency isn't gated by the 2-min main cadence). startHeartbeat-
    // Monitor is also called BY the watchdog to re-arm the main timer, so guard
    // against stacking a second watchdog on re-arm.
    if (!this.tickWatchdogTimer) {
      this.tickWatchdogTimer = setInterval(() => {
        this.runTickWatchdog();
      }, TICK_WATCHDOG_INTERVAL_MS);
      if (this.tickWatchdogTimer.unref) this.tickWatchdogTimer.unref();
    }
  }

  /**
   * Check the heartbeat and take action if needed.
   */
  private checkHeartbeatAndAct(): void {
    // F1b — stamp the monotonic liveness mark FIRST, before any early-return, so
    // a solo / no-leaseCoordinator agent still advances it and the watchdog never
    // re-arms there (genuine no-op on single-machine agents).
    this.lastTickRunMonoMs = this.monoNowMs();
    // F6: a real tick ran ⇒ this stall episode is over; re-arm the per-episode
    // surfacing so a LATER distinct stall surfaces again (not suppressed forever).
    this.leaseStallSurfaced = false;
    if (!this._identity) return;
    // Independent mode: no failover/demotion logic
    if (this.coordinationMode === 'independent') return;

    // Lease is authority when attached — renew/acquire + reconcile role. The
    // heartbeat below is retained only for liveness display in this mode.
    if (this.leaseCoordinator) {
      void this.tickLease();
      return;
    }

    if (this._role === 'awake') {
      // Awake machine: check if someone else took over
      if (this.heartbeatManager.shouldDemote()) {
        this.demoteToStandby('Another machine has a valid heartbeat');
      }
    } else {
      // Standby machine: check for failover condition
      const failoverResult = this.heartbeatManager.shouldFailover();
      if (failoverResult.should) {
        this.heartbeatManager.recordFailover();
        this.promoteToAwake(`Auto-failover: ${failoverResult.reason}`);
        this.emit('failover', failoverResult.reason);
      }
    }
  }
}
