import { publishRestartRequestFileAsync, publishRestartRequestUnderLock, readRestartRequestFile, withRestartRequestFile } from './restartRequestFile.js';
import { plannedRestartVerifyState } from './PlannedRestartVerifyGuard.js';
import { provenLifelineRecords } from '../lifeline/lifelineLock.js';
import { sendDeterministicTelegramNotice } from '../messaging/telegram-origin/OriginDeterministicSend.js';
/**
 * Auto Updater — built-in periodic update mechanism.
 *
 * Runs inside the server process (no Claude session needed).
 * Periodically checks for updates, auto-applies when available,
 * notifies via Telegram, and handles server restart.
 *
 * This replaces the heavyweight prompt-based update-check job.
 * Updates should never depend on the job scheduler — they're
 * core infrastructure that must run independently.
 *
 * Flow:
 *   check → apply → migrate → notify → restart
 *
 * Restart strategy:
 *   After npm update replaces the CLI on disk, spawn a replacement
 *   server process and exit. The new process binds to the port after
 *   the old one releases it during shutdown.
 */

import fs from 'node:fs';
import path from 'node:path';
import { runTimer } from './runTimer.js';
import type { UpdateChecker, InstallRefusal } from './UpdateChecker.js';
import type { UpdateInfo } from './types.js';
import { installRefusalOf, MACHINE_PAIRING_POLICY_REFUSAL } from './UpdateChecker.js';
import { isHostRestricted } from '../threadline/MachineLocalPairingPolicy.js';
import { policyRefusalSkip, policyRefusalAnnounceDue } from './policyRefusalBrake.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';
import type { StateManager } from './StateManager.js';
import type { LiveConfig } from '../config/LiveConfig.js';
import { UpdateGate } from './UpdateGate.js';
import { cleanupGlobalInstalls } from './GlobalInstallCleanup.js';
import type { SessionManagerLike, SessionMonitorLike, SessionInfo, RestartHold } from './UpdateGate.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { announceRestartRequested } from './restartRequestSignal.js';
import { ProcessIntegrity } from './ProcessIntegrity.js';
import { crossesBreaking, writeLifelineRestartSignal } from './version-skew.js';
import { RestartCascadeDampener, formatLocalTimeHHMM } from './RestartCascadeDampener.js';
import type { UpdateRestartHandshake } from './UpdateRestartHandshake.js';
import { effectiveAutoApply } from './effectiveAutoApply.js';
import { olderBuild } from './poolSignedReads.js';
import { fetchReleasedPackage, type ReleasedPackage } from './releasedPackage.js';
export { effectiveAutoApply };

const DEFAULT_RESTART_RETRY_MS = 5 * 60_000;
/** How long a requested restart may keep the activation fence against an overlapping call's early return; matches the same-version restart cooldown. */
const RESTART_REQUEST_FENCE_MS = 30 * 60_000;
/** Retry delay once the local-verify hold that deferred a restart has ended. */
const RESTART_HOLD_ENDED_RETRY_MS = 1_000;
/** With auto-updates off: the install question waits this long after the running version changed, and after it was last asked. */
const INSTALL_QUESTION_QUIET_MS = 7 * 24 * 60 * 60_000;

/**
 * Is semver `a` strictly newer than `b`? Pre-release suffixes are ignored; malformed input is never newer.
 * Same comparison as the private `UpdateChecker.isNewer`; keep the two in step.
 */
function isNewerVersion(a: string, b: string): boolean {
  const semverRe = /^(\d+)\.(\d+)\.(\d+)/;
  const matchA = semverRe.exec(a);
  const matchB = semverRe.exec(b);
  if (!matchA || !matchB) return false;
  for (let i = 1; i <= 3; i++) {
    const va = Number(matchA[i]);
    const vb = Number(matchB[i]);
    if (va !== vb) return va > vb;
  }
  return false;
}

/** A stored time, or null when it is missing or unreadable. */
function validTime(value: unknown): string | null {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

export interface AutoUpdaterConfig {
  /** How often to check for updates, in minutes. Default: 30 */
  checkIntervalMinutes?: number;
  /** Whether to auto-apply updates. Default: true */
  autoApply?: boolean;
  /** Telegram topic ID for update notifications (uses Agent Attention if not set) */
  notificationTopicId?: number;
  /**
   * Optional restart handshake. When wired, AutoUpdater defers the
   * "Just updated, restarting" notification until the NEW process verifies
   * its runningVersion matches the expectedVersion the OLD process wrote.
   * Resolves the bug where users were told the update was live before the
   * restart had actually taken effect (codex-instar audit Item 4).
   */
  restartHandshake?: UpdateRestartHandshake;
  /** Whether to auto-restart after applying an update. Default: true */
  autoRestart?: boolean;
  /** Delay before applying an update, in minutes. Allows coalescing rapid-fire publishes. Default: 5 */
  applyDelayMinutes?: number;
  /** Seconds to wait after sending pre-restart notification before actually restarting. Default: 60 */
  preRestartDelaySecs?: number;
  /**
   * Preferred restart window (24h format, local time). When set, restarts only
   * happen during this window unless triggered manually via POST /updates/apply.
   * Updates are still downloaded immediately — only the restart is deferred.
   * Example: { start: "02:00", end: "05:00" }
   */
  restartWindow?: { start: string; end: string } | null;
  /**
   * Minimum milliseconds between two update-driven restart requests. When the
   * AutoUpdater wants to fire a restart for a NEW version within this window
   * of the previous restart, it batches: a single deferred restart fires at
   * `lastRestart + restartCascadeDampenerWindowMs`, with the latest queued
   * version as the target. Crash, health-fail, and version-skew restarts
   * are NOT dampened. Default: 900_000 (15 minutes). Set to 0 to disable.
   */
  restartCascadeDampenerWindowMs?: number;
  /**
   * Primary-developer mode (per-agent opt-in via `updates.restartImmediately`).
   * When true, update restarts are NEVER deferred for active sessions OR the
   * restart window — the agent always rolls onto the latest version as soon as
   * it is downloaded. A server restart does not kill the agent's tmux sessions
   * (they resume via CONTINUATION), so the only cost is a brief restart blip.
   * Default false: the fleet keeps its session-aware + window-aware deferral.
   * Spec: docs/specs/restart-immediately-spec.md.
   */
  restartImmediately?: boolean;
  /**
   * Whether this machine leads. Only the leading machine asks whether to install an update.
   * Default: yes, as on an agent with one machine.
   */
  holdsLease?: () => boolean;
}

export interface AutoUpdaterStatus {
  /** Whether the auto-updater is running */
  running: boolean;
  /** Last time we checked for updates */
  lastCheck: string | null;
  /** Last time we applied an update */
  lastApply: string | null;
  /** The version that was last successfully applied */
  lastAppliedVersion: string | null;
  /** This process is installing an update or has installed one and still needs its restart. */
  updateActivationPendingSince: string | null;
  /** Current configuration */
  config: Required<AutoUpdaterConfig>;
  /** Any pending update that hasn't been applied yet */
  pendingUpdate: string | null;
  /** Last error if any */
  lastError: string | null;
  /** Failed installs in a row; the third raises one attention item (#4163 part B). */
  consecutiveFailedApplies: number;
  /** ISO timestamp: coalescing timer expires at this time (null = not coalescing) */
  coalescingUntil: string | null;
  /** ISO timestamp: when the pending update was first detected */
  pendingUpdateDetectedAt: string | null;
  /** Whether restart is being deferred for active sessions */
  deferralReason: string | null;
  /** How long we've been deferring, in minutes */
  deferralElapsedMinutes: number;
  /** Max deferral before forced restart */
  maxDeferralHours: number;
  /** Persisted restart deferral details, surfaced for "installed but not active" diagnosis */
  restartDeferral: RestartDeferralState | null;
  /** Primary-developer mode: restarts roll onto latest immediately, never deferred for sessions/window */
  restartImmediately: boolean;
  /**
   * Observability-only split of the current restart blockers: the restart-safe
   * subset (topics that resume cleanly across a restart — resumable autonomous
   * topics with a per-topic state file). Empty when not deferring or when no
   * blocker is resumable. Does NOT yet change the restart decision.
   */
  restartSafeSessions: string[];
  /** Observability-only split of the current restart blockers: those with no
   * known clean-resume path (the complement of {@link restartSafeSessions}). */
  hardBlockingSessions: string[];
  /**
   * What the last POST /updates/apply call did (null until one runs). `applied: false` says plainly why nothing was
   * installed, so a no-op never reads as success (a bare 200 after a publish).
   */
  lastApplyOutcome: ApplyOutcome | null;
}

/** The result of one manual or timer-driven apply call. */
export interface ApplyOutcome {
  at: string;
  applied: boolean;
  /** started: an install began. up-to-date: the running build is the latest. already-installed-awaiting-restart:
   *  the latest is installed and waits for a restart. check-failed: the fresh check could not read the registry. */
  reason: 'started' | 'up-to-date' | 'already-installed-awaiting-restart' | 'check-failed' | 'low-disk-space';
  version: string | null;
  detail: string | null;
}

export interface RestartDeferralState {
  active: boolean;
  targetVersion: string;
  /** A manual apply keeps its window bypass through hold retries and process restarts. */
  bypassWindow?: boolean;
  /**
   * test-machine-version-self-heal B2: a Line Steward restart keeps holds and the cascade dampener but
   * bypasses the restart window and the same-version cooldown; the flag survives hold retries and a
   * process restart like `bypassWindow` does.
   */
  stewardRestart?: boolean;
  firstDeferredAt: string;
  reason: string;
  currentBlockers: string[];
  nextRetryAt: string | null;
  updatedAt: string;
}

export class AutoUpdater {
  private updateChecker: UpdateChecker;
  /** Test seam: where the released package with its proof comes from. */
  fetchReleased: typeof fetchReleasedPackage = fetchReleasedPackage;
  private telegram: TelegramAdapter | null;
  private state: StateManager;
  private config: Required<AutoUpdaterConfig>;
  private interval: ReturnType<typeof setInterval> | null = null;
  private lastCheck: string | null = null;
  private lastApply: string | null = null;
  private lastAppliedVersion: string | null = null;
  private lastError: string | null = null;
  /** Failed installs in a row (#4163 part B); a success resets it. Persisted. */
  private consecutiveFailedApplies = 0;
  /** The custody hold already announced to the user (its refusal message); one message per hold, not per cycle. */
  private announcedCustodyHold: string | null = null;
  /**
   * The typed refusal of the last explicit apply, if any (threadline-machine-local-pairing-policy
   * item 6), so POST /updates/apply can answer 403 `machine-pairing-policy-refuses`. In memory only.
   */
  private lastInstallRefusal: InstallRefusal | null = null;
  private lastApplyOutcome: ApplyOutcome | null = null;
  /**
   * The release this machine's pairing policy last refused (it lacks the policy capability).
   * Persisted, so the refusal is announced once and that release is not downloaded and rebuilt
   * again every cycle while the host stays restricted; a newer release, or an unrestricted host,
   * tries again.
   */
  private policyRefusedVersion: string | null = null;
  private pendingUpdate: string | null = null;
  private isApplying = false;
  private stateDir: string;
  private stateFile: string;
  private liveConfig: LiveConfig | null = null;

  // Update coalescing — batch rapid-fire publishes into a single restart
  private applyTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingUpdateDetectedAt: string | null = null;
  private coalescingUntil: string | null = null;

  // The install question (auto-updates off). Persisted: a restart must neither ask again nor start the wait again.
  private runningVersion: string | null = null;
  private runningVersionChangedAt: string | null = null;
  private installQuestionAskedAt: string | null = null;

  // Session-aware restart gating
  private gate: UpdateGate;
  private sessionManager: SessionManagerLike | null = null;
  private sessionMonitor: SessionMonitorLike | null = null;
  private deferralTimer: ReturnType<typeof setTimeout> | null = null;
  private deferralRetryInFlight = false;
  private deferralLifecycleGeneration = 0;
  private restartDeferral: RestartDeferralState | null = null;
  // Process-local admission brake. Cleared by a failed install or by the new
  // process on restart; a successful install must never open a verify-start gap
  // while its restart is requested or waiting for a hold.
  private updateActivationPendingSince: string | null = null;
  /** Until when a requested restart keeps the activation fence (0 = none in flight). */
  private restartRequestInFlightUntil = 0;

  // Loop prevention — track version mismatch notifications to avoid spam
  private notifiedVersionMismatch: string | null = null;
  // Restart notification dedup — only notify once per version
  private lastNotifiedRestartVersion: string | null = null;
  // Restart cooldown — prevent rapid restart cycling (e.g., binary path mismatch)
  private memoryRestartAt: number | null = null;
  private lastRestartRequestedAt: string | null = null;
  private lastRestartRequestedVersion: string | null = null;
  // npx cache detection — legacy field, no longer used. Updates now install to
  // a local shadow directory, so npx cache location is irrelevant.
  private isNpxCached = false;

  // Restart-cascade dampener — minimum interval between two update-driven
  // restart requests. See RestartCascadeDampener.ts for rationale.
  private dampener: RestartCascadeDampener;
  // Active batch: when the dampener says "batch", we set this timer and store
  // the latest queued version. Subsequent calls within the window update the
  // version but never spawn a second timer.
  private batchedRestartTimer: ReturnType<typeof setTimeout> | null = null;
  private batchedRestartTargetVersion: string | null = null;
  private batchedRestartEligibleAt: number | null = null;
  private batchedRestartOriginalVersion: string | null = null;

  constructor(
    updateChecker: UpdateChecker,
    state: StateManager,
    stateDir: string,
    config?: AutoUpdaterConfig,
    telegram?: TelegramAdapter | null,
    liveConfig?: LiveConfig | null,
  ) {
    this.updateChecker = updateChecker;
    this.state = state;
    this.telegram = telegram ?? null;
    this.stateDir = stateDir;
    this.stateFile = path.join(stateDir, 'state', 'auto-updater.json');
    this.liveConfig = liveConfig ?? null;

    this.config = {
      checkIntervalMinutes: config?.checkIntervalMinutes ?? 30,
      autoApply: config?.autoApply ?? true,
      autoRestart: config?.autoRestart ?? true,
      notificationTopicId: config?.notificationTopicId ?? 0,
      applyDelayMinutes: config?.applyDelayMinutes ?? 5,
      preRestartDelaySecs: config?.preRestartDelaySecs ?? 60,
      restartWindow: config?.restartWindow ?? null,
      restartCascadeDampenerWindowMs: config?.restartCascadeDampenerWindowMs ?? 15 * 60_000,
      restartImmediately: config?.restartImmediately ?? false,
      holdsLease: config?.holdsLease ?? (() => true),
      // codex-instar audit Item 4 — Required<T> demands every field, so we
      // coerce undefined to undefined explicitly; consumers branch on
      // truthiness in gatedRestart.
      restartHandshake: config?.restartHandshake as UpdateRestartHandshake | undefined as never,
    };

    // Primary-developer mode: the gate inherits restartImmediately so it never
    // defers behind active sessions (default false → fleet behavior unchanged).
    this.gate = new UpdateGate({
      alwaysRestartImmediately: this.config.restartImmediately,
      restartSafetyResolver: (session) => this.isSessionRestartSafe(session),
    });
    this.dampener = new RestartCascadeDampener(this.config.restartCascadeDampenerWindowMs);

    // npx cache detection is no longer needed — updates install to a local
    // shadow directory ({stateDir}/shadow-install/) instead of globally.
    // The supervisor resolves the shadow install on restart, so npx cache
    // vs global vs asdf no longer matters. Each agent owns its version.

    // Load persisted state (survives restarts)
    this.loadState();

    // Turning auto-updates off must cancel an apply that is already queued,
    // not only stop the NEXT check from queueing one. LiveConfig polls the
    // config file every few seconds and emits 'change'; the coalescing timer
    // can only exist after a tick has read updates.autoApply, so the path is
    // always being watched by the time there is anything to cancel. The apply
    // step re-reads the setting too (applyQueuedUpdate), so this listener is
    // the fast path, not the only guard.
    if (this.liveConfig && typeof (this.liveConfig as { on?: unknown }).on === 'function') {
      // LiveConfig emits BEFORE it swaps its cache, so read the new value from
      // the event, not through liveConfig.get(). Absent means the default (on).
      this.liveConfig.on('change', (change: { path?: string; newValue?: unknown }) => {
        if (change?.path !== 'updates.autoApply' && change?.path !== 'updates.enabled') return;
        // When one write changes both keys, the first event pairs a new value with the other
        // key's old cached value. reloadDynamicConfig() re-reads both after the cache swap
        // (and runs before any queued install), so the final value settles correctly.
        const cur = { enabled: this.liveConfig?.get<unknown>('updates.enabled', undefined), autoApply: this.liveConfig?.get<unknown>('updates.autoApply', undefined) };
        if (change.path === 'updates.enabled') cur.enabled = change.newValue; else cur.autoApply = change.newValue;
        const next = effectiveAutoApply(cur);
        if (next !== this.config.autoApply) this.setAutoApply(next, 'config file');
      });
    }
  }

  /**
   * Start the periodic update checker.
   * Idempotent — calling start() when already running is a no-op.
   */
  start(): void {
    if (this.interval) return;

    const intervalMs = this.config.checkIntervalMinutes * 60 * 1000;

    console.log(
      `[AutoUpdater] Started (every ${this.config.checkIntervalMinutes}m, ` +
      `autoApply: ${this.config.autoApply})`
    );

    // Run first check after a short delay (don't block startup)
    setTimeout(() => runTimer('AutoUpdater.tick', () => this.tick(), () => this.retryLostRestart()), 10_000);

    // Restart deferrals are durable, but timers are not. A server/subsystem
    // restart, or any path that clears an in-memory timer, must not strand an
    // already-installed update forever. Re-arm from the persisted deadline;
    // an overdue retry runs immediately.
    this.dropSatisfiedRestartDeferral();
    this.ensureDeferredRestartRetry();

    // Then run periodically
    this.interval = setInterval(() => runTimer('AutoUpdater.tick', () => this.tick(), () => this.retryLostRestart()), intervalMs);
    this.interval.unref(); // Don't prevent process exit
  }

  /**
   * Stop the periodic checker.
   */
  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    if (this.applyTimer) {
      clearTimeout(this.applyTimer);
      this.applyTimer = null;
      this.coalescingUntil = null;
    }
    if (this.deferralTimer) {
      clearTimeout(this.deferralTimer);
      this.deferralTimer = null;
    }
    this.deferralLifecycleGeneration++;
    this.gate.reset();
  }

  /**
   * What would hold a restart someone asked for right now, by the same rules an update
   * restart follows: active sessions (UpdateGate classification; none under
   * `updates.restartImmediately`) and active restart holds (in-flight work a restart would
   * LOSE, e.g. a pairing invite awaiting approval; holds apply even under restartImmediately,
   * as for updates). Pure: it never starts or advances the update deferral clock. `exclude`
   * drops the asking session, which is the one waiting. Used by Threadline connect-enable,
   * whose own 5-minute give-up bounds how long any of these can hold it.
   */
  getRestartBlockers(exclude: (sessionName: string) => boolean = () => false): string[] {
    const holds = this.gate.getActiveHolds().map((h) => `hold:${h.name}`);
    if (this.config.restartImmediately || !this.sessionManager) return holds;
    return [
      ...this.gate.getBlockingSessions(this.sessionManager, this.sessionMonitor).filter((n) => !exclude(n)),
      ...holds,
    ];
  }


  /** The single "restricted" reading, fail-closed (an unreadable policy state restricts). */
  private hostRestrictedNow(): boolean {
    try {
      return isHostRestricted(this.stateDir);
    } catch {
      // @silent-fallback-ok (fail-closed): unreadable policy state counts as restricted, so the refused release is not retried.
      return true;
    }
  }

  /**
   * Get current auto-updater status.
   */
  getStatus(): AutoUpdaterStatus {
    const gateStatus = this.gate.getStatus();
    return {
      running: this.interval !== null,
      lastCheck: this.lastCheck,
      lastApply: this.lastApply,
      lastAppliedVersion: this.lastAppliedVersion,
      updateActivationPendingSince: this.updateActivationPendingSince,
      config: { ...this.config },
      pendingUpdate: this.pendingUpdate,
      lastError: this.lastError,
      consecutiveFailedApplies: this.consecutiveFailedApplies,
      coalescingUntil: this.coalescingUntil,
      pendingUpdateDetectedAt: this.pendingUpdateDetectedAt,
      deferralReason: gateStatus.deferralReason,
      deferralElapsedMinutes: gateStatus.deferralElapsedMinutes,
      maxDeferralHours: gateStatus.maxDeferralHours,
      restartDeferral: this.restartDeferral ? { ...this.restartDeferral } : null,
      restartImmediately: gateStatus.alwaysRestartImmediately,
      restartSafeSessions: gateStatus.restartSafeSessions,
      hardBlockingSessions: gateStatus.hardBlockingSessions,
      lastApplyOutcome: this.lastApplyOutcome ? { ...this.lastApplyOutcome } : null,
    };
  }

  /**
   * Restart-safety resolver for the UpdateGate (observability-only — Step 1 of
   * the restart-safe session work). A blocking session is "restart-safe" when
   * its topic resumes cleanly across a server restart. The concrete signal we
   * trust today: the topic has a per-topic autonomous state file
   * (`.instar/autonomous/<topicId>.local.md`) — those sessions are driven by
   * the autonomous loop, which re-injects context via CONTINUATION on the next
   * turn, so a restart costs only a brief re-read rather than lost work.
   *
   * This does NOT change the restart decision — a restart-safe session still
   * blocks exactly as before. It only classifies the blockers so a later step
   * can choose to restart through the safe ones. Fails safe to `false` (treat
   * as a hard blocker) on any error or missing topic id, so a bad check can
   * never make the gate restart through a session it shouldn't.
   * Spec: docs/specs/restart-safe-blocker-classification-spec.md.
   */
  private isSessionRestartSafe(session: SessionInfo): boolean {
    if (session.topicId == null) return false;
    try {
      const stateFile = path.join(
        process.cwd(),
        '.instar',
        'autonomous',
        `${session.topicId}.local.md`,
      );
      return fs.existsSync(stateFile);
    } catch {
      // @silent-fallback-ok — restart-safety classification fails closed to a hard blocker.
      return false;
    }
  }

  /**
   * Set the Telegram adapter (may be wired after construction).
   */
  setTelegram(telegram: TelegramAdapter): void {
    this.telegram = telegram;
  }

  /**
   * Set session dependencies for session-aware restart gating.
   * May be wired after construction (like Telegram).
   */
  setSessionDeps(sessionManager: SessionManagerLike, sessionMonitor?: SessionMonitorLike | null): void {
    this.sessionManager = sessionManager;
    this.sessionMonitor = sessionMonitor ?? null;
  }

  /**
   * Hold update restarts while in-flight work a restart would LOSE exists (see
   * UpdateGate "Restart holds"). Each hold ends at its own `until`, so the hold is bounded.
   * A manual apply skips the preferred time window but keeps these holds unless
   * its caller explicitly forces the restart.
   */
  setRestartHold(key: string, provider: () => RestartHold[]): void {
    this.gate.setRestartHoldProvider(key, provider);
  }

  /**
   * Turn automatic applying on or off at runtime (config file change, or
   * PATCH /updates/config). Turning it OFF also cancels an update that a
   * check already queued behind the coalescing delay: "off" means no
   * automatic install from now on, including one that was waiting.
   * A manual apply (POST /updates/apply) is unaffected.
   *
   * Returns true when a queued apply was cancelled.
   */
  setAutoApply(autoApply: boolean, source = 'runtime'): boolean {
    if (this.config.autoApply !== autoApply) {
      console.log(`[AutoUpdater] autoApply ${this.config.autoApply} → ${autoApply} (${source})`);
    }
    this.config.autoApply = autoApply;
    return autoApply ? false : this.cancelQueuedAutoApply(source);
  }

  /** Clear an armed coalescing timer. Returns true when one was armed. */
  private cancelQueuedAutoApply(source: string): boolean {
    if (!this.applyTimer) return false;
    clearTimeout(this.applyTimer);
    this.applyTimer = null;
    this.coalescingUntil = null;
    console.log(
      `[AutoUpdater] Auto-updates turned off (${source}) — cancelled the queued apply` +
      `${this.pendingUpdate ? ` of v${this.pendingUpdate}` : ''}. It can still be applied by hand.`
    );
    this.saveState();
    return true;
  }

  /**
   * The automatic apply step (coalescing timer, or no-delay path). Re-reads
   * updates.autoApply immediately before installing, and refuses when it is
   * off, so a setting changed after the check queued the update still wins.
   */
  private async applyQueuedUpdate(): Promise<void> {
    this.reloadDynamicConfig();
    if (!this.config.autoApply) {
      console.log(
        `[AutoUpdater] Auto-updates are off — not applying the queued` +
        `${this.pendingUpdate ? ` v${this.pendingUpdate}` : ' update'}.`
      );
      this.saveState();
      return;
    }
    await this.applyPendingUpdate();
  }

  /**
   * Re-read dynamic config values from disk via LiveConfig.
   * Sessions or external edits may have changed them since startup.
   *
   * Uses LiveConfig if available (the preferred path), falls back to
   * direct file read for backward compatibility.
   */
  private reloadDynamicConfig(): void {
    try {
      if (this.liveConfig) {
        // LiveConfig handles mtime checking and caching — just read
        const diskValue = effectiveAutoApply({
          enabled: this.liveConfig.get<unknown>('updates.enabled', undefined),
          autoApply: this.liveConfig.get<unknown>('updates.autoApply', undefined),
        });
        if (diskValue !== this.config.autoApply) {
          console.log(`[AutoUpdater] Config changed: autoApply ${this.config.autoApply} → ${diskValue}`);
          this.setAutoApply(diskValue, 'config file');
        }
        const diskRestartImmediately = this.liveConfig.get<boolean>('updates.restartImmediately', false);
        if (diskRestartImmediately !== this.config.restartImmediately) {
          console.log(`[AutoUpdater] Config changed: restartImmediately ${this.config.restartImmediately} → ${diskRestartImmediately}`);
          this.config.restartImmediately = diskRestartImmediately;
          this.gate.setAlwaysRestartImmediately(diskRestartImmediately);
        }
        return;
      }

      // Fallback: direct file read (for callers that haven't adopted LiveConfig yet)
      const configPath = path.join(this.stateDir, 'config.json');
      if (!fs.existsSync(configPath)) return;

      const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      // Absent autoApply (and enabled not false) leaves the current value alone, as before.
      const u = raw?.updates;
      if (u?.enabled !== false && typeof u?.autoApply !== 'boolean') return;
      const diskValue = effectiveAutoApply(u);
      if (diskValue !== this.config.autoApply) {
        console.log(`[AutoUpdater] Config changed on disk: autoApply ${this.config.autoApply} → ${diskValue}`);
        this.setAutoApply(diskValue, 'config file');
      }
      const diskRestartImmediately = raw?.updates?.restartImmediately;
      if (typeof diskRestartImmediately === 'boolean' && diskRestartImmediately !== this.config.restartImmediately) {
        console.log(`[AutoUpdater] Config changed on disk: restartImmediately ${this.config.restartImmediately} → ${diskRestartImmediately}`);
        this.config.restartImmediately = diskRestartImmediately;
        this.gate.setAlwaysRestartImmediately(diskRestartImmediately);
      }
    } catch {
      // @silent-fallback-ok — config read failure shouldn't break update cycle
    }
  }

  /**
   * One tick of the update loop.
   * Check → detect update → start coalescing timer → apply after delay.
   *
   * The coalescing timer handles rapid-fire publishes: if 0.9.74, 0.9.75,
   * and 0.9.76 are published within 10 minutes, we apply only 0.9.76.
   * Each new version resets the timer.
   */
  private async tick(): Promise<void> {
    if (this.isApplying) {
      console.log('[AutoUpdater] Skipping tick — update already in progress');
      return;
    }

    // Re-read dynamic config — sessions may have toggled autoApply
    this.reloadDynamicConfig();

    try {
      // Step 1: Check for updates
      const info = await this.updateChecker.check();
      this.lastCheck = new Date().toISOString();
      // Keep the reason visible while the next automatic apply waits for its normal delay.
      if (!info.updateAvailable || this.lastInstallRefusal?.code !== 'low-disk-space') this.lastError = null;
      this.noteRunningVersion(info.currentVersion);

      if (!info.updateAvailable) {
        // RECONCILE (#2282): the running build is current, so whatever pending
        // update existed has landed. If it landed without passing through
        // applyPendingUpdate's success branch (process killed mid-apply after
        // the shadow install was written, a restart onto an externally
        // installed build, ...) lastAppliedVersion was never advanced and
        // would stay stale forever once pendingUpdate is cleared below.
        // Advance it to the running version — forward only, and only when a
        // version has been applied before (null means "never applied").
        const runningVersion = this.updateChecker.getInstalledVersion();
        if (this.lastAppliedVersion && isNewerVersion(runningVersion, this.lastAppliedVersion)) {
          console.log(
            `[AutoUpdater] Reconciling lastAppliedVersion v${this.lastAppliedVersion} → v${runningVersion} ` +
            `(running build is newer than the recorded apply)`
          );
          this.lastAppliedVersion = runningVersion;
        }
        this.pendingUpdate = null;
        this.pendingUpdateDetectedAt = null;
        this.coalescingUntil = null;
        this.clearRestartDeferral();
        if (this.applyTimer) {
          clearTimeout(this.applyTimer);
          this.applyTimer = null;
        }
        this.saveState();
        return;
      }

      console.log(`[AutoUpdater] Update available: ${info.currentVersion} → ${info.latestVersion}`);

      // LOOP BREAKER: If we already applied this version, the binary resolution
      // is broken (e.g., npx cache vs global install). Don't keep re-applying.
      // This prevents the update→restart→detect→update→restart loop.
      if (this.lastAppliedVersion === info.latestVersion) {
        const deferral = this.getActiveRestartDeferral(info.latestVersion);
        // STRAND DETECTION: lastAppliedVersion records this version as applied, but
        // confirm against the LIVE shadow-disk version. If the shadow reverted
        // (crash-loop collateral / partial re-install) the record is stale and the
        // agent is permanently stuck — the loop-breaker will never re-apply. Surface
        // it LOUDLY instead of the benign "awaiting restart" message, which would
        // otherwise mask the strand forever. (Observe-only — auto-re-apply self-heal
        // is a bounded follow-up; here we just diagnose + alert.)
        const shadowVersion = this.updateChecker.getShadowInstalledVersion();
        const isStrand = shadowVersion !== null && shadowVersion !== this.lastAppliedVersion;
        if (isStrand) {
          console.warn(
            `[AutoUpdater] STRAND — lastAppliedVersion records v${this.lastAppliedVersion} applied, ` +
            `but the shadow install on disk only has v${shadowVersion} (the apply was lost/reverted). ` +
            `The agent is stuck on v${info.currentVersion} and will NOT auto-recover until re-applied ` +
            `(POST /updates/apply, or reinstall the shadow).`
          );
        } else if (deferral) {
          // The loop-breaker intentionally skips re-applying an installed
          // version. It must still self-heal a missing deferral timer, otherwise
          // a single lost callback leaves the update installed-but-inactive
          // indefinitely.
          this.ensureDeferredRestartRetry();
          console.log(
            `[AutoUpdater] Skipping — v${info.latestVersion} is installed in the shadow install ` +
            `(at ${this.lastApply}) but the running process is still v${info.currentVersion}. ` +
            `Restart activation is intentionally deferred: ${deferral.reason}.`
          );
        } else {
          console.log(
            `[AutoUpdater] Skipping — v${info.latestVersion} was already applied ` +
            `(at ${this.lastApply}) but getInstalledVersion() still reports v${info.currentVersion}. ` +
            `A restart has not activated the new version yet.`
          );
        }
        // Only notify once about the mismatch
        if (!this.notifiedVersionMismatch) {
          this.notifiedVersionMismatch = info.latestVersion;
          if (isStrand) {
            await this.notify(
              `Heads up — an update to v${this.lastAppliedVersion} was recorded as installed, but it's ` +
              `not actually on disk (it reverted), so I'm stuck on v${info.currentVersion} and won't ` +
              `auto-update until it's re-applied. Nothing is broken, but I won't pick up new versions until this is fixed.`
            );
          } else if (deferral) {
            // Check if restart is actively deferred — if so, clarify that's the reason
            await this.notify(
              `v${info.latestVersion} is downloaded and waiting for a restart — still running v${info.currentVersion}. ` +
              `Restart is being held back by ${deferral.reason}. ` +
              `I'll switch over automatically once they finish.`
            );
          } else {
            await this.notify(
              `v${info.latestVersion} is downloaded but the process hasn't restarted yet — still running v${info.currentVersion}. ` +
              `A server restart will activate the new version.`
            );
          }
        }
        this.saveState();
        return;
      }

      // Track first detection time (don't reset on subsequent detections of newer versions)
      if (!this.pendingUpdateDetectedAt) {
        this.pendingUpdateDetectedAt = new Date().toISOString();
      }
      this.pendingUpdate = info.latestVersion;

      // Step 2: Auto-apply if configured
      if (!this.config.autoApply) {
        // An apply queued while autoApply was still on must not survive here.
        this.cancelQueuedAutoApply('check');
        const ask = this.installQuestionDue();
        if (ask) this.installQuestionAskedAt = new Date().toISOString();
        this.saveState();
        if (ask) {
          await this.notify(
            `I'm running v${info.currentVersion}. Auto-updates are off. ` +
            `Would you like me to install v${info.latestVersion} now? This would leave auto-updates off.`
          );
        }
        return;
      }

      // Step 3: Start or reset coalescing timer
      const delayMs = this.config.applyDelayMinutes * 60_000;

      if (delayMs <= 0) {
        // No coalescing — apply immediately (legacy behavior)
        this.saveState();
        await this.applyQueuedUpdate();
        return;
      }

      // Reset the coalescing timer (new version detected, wait for more)
      if (this.applyTimer) {
        clearTimeout(this.applyTimer);
        console.log(`[AutoUpdater] Coalescing: timer reset — newer version v${info.latestVersion} detected`);
      } else {
        console.log(`[AutoUpdater] Coalescing: waiting ${this.config.applyDelayMinutes}m before applying v${info.latestVersion}`);
      }

      this.coalescingUntil = new Date(Date.now() + delayMs).toISOString();
      this.saveState();

      this.applyTimer = setTimeout(() => {
        this.applyTimer = null;
        this.coalescingUntil = null;
        runTimer('AutoUpdater.applyQueuedUpdate', () => this.applyQueuedUpdate(), () => this.retryLostRestart());
      }, delayMs);
      this.applyTimer.unref(); // Don't prevent process exit
    } catch (err) {
      this.isApplying = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      this.saveState();
      console.error(`[AutoUpdater] Tick error: ${this.lastError}`);
    }
  }

  /** Remember since when this version runs, however it was installed. The first reading counts as a change. */
  private noteRunningVersion(version: string): void {
    if (version === this.runningVersion && this.runningVersionChangedAt) return;
    this.runningVersion = version;
    this.runningVersionChangedAt = new Date().toISOString();
  }

  /**
   * Whether to ask the owner about installing: only on the leading machine, only when nobody has
   * installed anything for a week, and at most once a week.
   */
  private installQuestionDue(): boolean {
    const quiet = (since: string | null) => !since || Date.now() - Date.parse(since) > INSTALL_QUESTION_QUIET_MS;
    return this.config.holdsLease() && quiet(this.runningVersionChangedAt) && quiet(this.installQuestionAskedAt);
  }

  /**
   * Apply the pending update after coalescing delay.
   * Extracted from tick() so it can be called by the coalescing timer
   * and by manual trigger (POST /updates/apply).
   */
  async applyPendingUpdate(options?: { bypassWindow?: boolean; bypassHolds?: boolean }): Promise<InstallRefusal | null | undefined> {
    if (this.isApplying) {
      console.log('[AutoUpdater] Skipping apply — already in progress');
      return;
    }
    // Cleared only by an apply that actually runs: an overlapping call must not wipe the result
    // of the one in progress.
    this.lastInstallRefusal = null;

    if (!this.pendingUpdate) {
      // A manual apply may have installed the update but left its restart waiting
      // for a running verify. An explicit override must still work after that apply.
      if (options?.bypassHolds && this.restartDeferral?.active) {
        await this.gatedRestart(this.restartDeferral.targetVersion, true, true);
        return;
      }
      // Nothing pending can just mean no tick has run since a publish: GET /updates already shows the new version
      // while this answered a bare 200 and did nothing. Check once now, with tick's loop-breaker rule.
      const outcome = (reason: ApplyOutcome['reason'], version: string | null, detail: string | null): void => {
        this.lastApplyOutcome = { at: new Date().toISOString(), applied: false, reason, version, detail };
        console.log(`[AutoUpdater] Nothing applied: ${reason}${version ? ` (v${version})` : ''}${detail ? `: ${detail}` : ''}`);
      };
      let info: UpdateInfo;
      try {
        info = await this.updateChecker.check();
        this.lastCheck = new Date().toISOString();
      } catch (err) {
        outcome('check-failed', null, err instanceof Error ? err.message : String(err));
        return;
      }
      // The check awaited the network: a timed apply may have started meanwhile. Two installs into the same shadow
      // install at once is the harm, so the guard above is read again (its own outcome, 'started', stands).
      if (this.isApplying) {
        console.log('[AutoUpdater] Skipping apply — another install started during the check');
        return;
      }
      if (!info.updateAvailable) {
        outcome('up-to-date', info.currentVersion, null);
        return;
      }
      if (this.lastAppliedVersion === info.latestVersion) {
        // tick()'s STRAND: recorded as applied, but the shadow install on disk holds another version. Its notice
        // names this call as the recovery, so a strand is re-applied here, never reported as awaiting a restart.
        const shadowVersion = this.updateChecker.getShadowInstalledVersion();
        const stranded = shadowVersion !== null && shadowVersion !== this.lastAppliedVersion;
        if (!stranded) {
          const deferral = this.getActiveRestartDeferral(info.latestVersion);
          outcome('already-installed-awaiting-restart', info.latestVersion, deferral ? deferral.reason : null);
          return;
        }
        console.warn(`[AutoUpdater] STRAND recovery: v${info.latestVersion} is recorded as applied but the shadow install holds v${shadowVersion}; re-applying`);
      }
      this.pendingUpdate = info.latestVersion;
      if (!this.pendingUpdateDetectedAt) this.pendingUpdateDetectedAt = new Date().toISOString();
    }

    const targetVersion = this.pendingUpdate;

    if (policyRefusalSkip(this.policyRefusedVersion, targetVersion, () => this.hostRestrictedNow())) {
      // Refused already, and nothing that decided it has changed: no second download, no second notice.
      // The reason stays in the status: a later check clears lastError, and this cycle sets it again.
      this.lastInstallRefusal = { code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 };
      this.lastError = `v${targetVersion} is refused by this machine's pairing policy: it does not carry the policy`;
      console.warn(`[AutoUpdater] v${targetVersion} stays refused by this machine's pairing policy (it does not carry the policy); waiting for a release that does`);
      return this.lastInstallRefusal;
    }

    try {
      this.isApplying = true;
      this.updateActivationPendingSince = new Date().toISOString();
      this.lastApplyOutcome = { at: this.updateActivationPendingSince, applied: true, reason: 'started', version: targetVersion, detail: null };
      console.log(`[AutoUpdater] Applying update to v${targetVersion}...`);

      const result = await this.updateChecker.applyUpdate();
      this.isApplying = false;
      this.lastInstallRefusal = installRefusalOf(result);

      if (!result.success && this.lastInstallRefusal?.code === 'low-disk-space') {
        // Disk Steward handles notices. Leave the release pending for the next ordinary check.
        this.updateActivationPendingSince = null;
        this.lastError = result.message;
        this.lastApplyOutcome = {
          at: new Date().toISOString(), applied: false, reason: 'low-disk-space', version: targetVersion, detail: null,
        };
        this.saveState();
        return this.lastInstallRefusal;
      }

      if (!result.success && result.refused === 'custody') {
        // A deliberate hold, not a failure: the custody owner lifts it. Say so once per hold, not every cycle.
        this.updateActivationPendingSince = null;
        const announce = this.announcedCustodyHold !== result.message;
        this.announcedCustodyHold = result.message;
        this.lastError = result.message;
        this.saveState();
        console.warn(`[AutoUpdater] Update held: ${result.message}`);
        if (announce) {
          await this.notify(
            `Heads up — v${targetVersion} is available, but I'm holding updates on this machine for now: ` +
            `a backup copy of my previous version is being kept on purpose. I'm still running fine on v${result.previousVersion}.`
          );
        }
        return;
      }

      this.announcedCustodyHold = null;
      if (!result.success && this.lastInstallRefusal?.code === MACHINE_PAIRING_POLICY_REFUSAL) {
        // Deliberate and final for this release: say so once, and do not reinstall it next cycle.
        this.updateActivationPendingSince = null;
        // Record the release the install refused: the registry may have moved past the pending one.
        const reported = (result as { refusedVersion?: unknown }).refusedVersion;
        const refusedVersion = typeof reported === 'string' && reported ? reported : targetVersion;
        const announce = policyRefusalAnnounceDue(this.policyRefusedVersion, refusedVersion);
        this.policyRefusedVersion = refusedVersion;
        this.lastError = result.message;
        this.saveState();
        console.warn(`[AutoUpdater] Update refused: ${result.message}`);
        if (announce) {
          await this.notify(
            `Heads up — v${refusedVersion} is available, but this machine's agent-network policy only accepts versions that carry that policy, ` +
            `and this one doesn't. I'm staying on v${result.previousVersion}, which is running fine, and I'll update when a release that carries it comes out.`
          );
        }
        return this.lastInstallRefusal;
      }
      if (!result.success) {
        this.updateActivationPendingSince = null;
        this.lastError = result.message;
        this.noteApplyFailure(targetVersion);
        this.saveState();
        console.error(`[AutoUpdater] Update failed: ${result.message}`);
        await this.notify(
          `Heads up — I tried to update to v${targetVersion} but it didn't work out. ` +
          `I'm still running fine on v${result.previousVersion}, so nothing's broken. ` +
          `I'll try again next cycle.`
        );
        return;
      }

      // Update succeeded
      this.lastError = null;
      this.consecutiveFailedApplies = 0;
      this.lastApply = new Date().toISOString();
      // CRITICAL: Use targetVersion for the loop breaker, not result.newVersion.
      // applyUpdate() may return newVersion=previousVersion when npm install -g
      // updates files in-place (making getInstalledVersion() return the new version
      // before the verification step). Using targetVersion ensures the loop breaker
      // always matches and prevents the update→apply→notify→restart spam loop.
      // Exception (#2282): applyUpdate() re-checks the registry and installs
      // whatever is latest, which can be NEWER than the pending target if a
      // release landed during coalescing. Record that version, or the record
      // lags the install and the loop breaker re-applies the newer build.
      const appliedVersion = isNewerVersion(result.newVersion, targetVersion)
        ? result.newVersion
        : targetVersion;
      this.lastAppliedVersion = appliedVersion;
      this.policyRefusedVersion = null;
      this.pendingUpdate = null;
      this.pendingUpdateDetectedAt = null;
      this.coalescingUntil = null;
      this.saveState();

      console.log(`[AutoUpdater] Updated: v${result.previousVersion} → v${result.newVersion} (target: v${targetVersion})`);

      // Clean up stale global installs after successful shadow install update.
      // Prevents version confusion where CLI commands resolve to an old global.
      try {
        const cleanup = cleanupGlobalInstalls();
        if (cleanup.removed.length > 0) {
          console.log(`[AutoUpdater] Cleaned up ${cleanup.removed.length} stale global install(s)`);
        }
      } catch (err) {
        // @silent-fallback-ok — the cleanup failure is logged; update activation still proceeds.
        console.warn(`[AutoUpdater] Global cleanup error (non-fatal): ${err instanceof Error ? err.message : String(err)}`);
      }

      // Always restart after a successful apply. The running process has OLD
      // code in memory regardless of what getInstalledVersion() reads from disk.
      // Even when applyUpdate() returns restartNeeded:false (because npm install -g
      // updated files in-place making getInstalledVersion() return the new version),
      // the in-memory code is stale and needs a restart.
      //
      // The loop breaker in tick() (checking lastAppliedVersion === latestVersion)
      // prevents this from becoming an infinite loop. After restart, the loop
      // breaker catches the next cycle and returns early.
      await this.gatedRestart(appliedVersion, options?.bypassWindow ?? false, options?.bypassHolds ?? false);
    } catch (err) {
      this.isApplying = false;
      // @silent-fallback-ok — lastError is persisted and logged below; release the temporary pause.
      // A failed install or a rejected restart decision cannot keep peers paused.
      this.updateActivationPendingSince = null;
      this.lastError = err instanceof Error ? err.message : String(err);
      this.noteApplyFailure(null);
      this.saveState();
      console.error(`[AutoUpdater] Apply error: ${this.lastError}`);
    }
  }

  /**
   * Check if the current local time is within the configured restart window.
   * Returns true if no window is configured (restart anytime).
   */
  private isInRestartWindow(): boolean {
    const window = this.config.restartWindow;
    if (!window) return true; // No window configured → always allowed

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startH, startM] = window.start.split(':').map(Number);
    const [endH, endM] = window.end.split(':').map(Number);
    const startMinutes = startH * 60 + (startM || 0);
    const endMinutes = endH * 60 + (endM || 0);

    if (startMinutes <= endMinutes) {
      // Simple range: e.g., 02:00 - 05:00
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    } else {
      // Wraps midnight: e.g., 23:00 - 05:00
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    }
  }

  /**
   * Calculate milliseconds until the start of the next restart window.
   */
  private msUntilRestartWindow(): number {
    const window = this.config.restartWindow;
    if (!window) return 0;

    const now = new Date();
    const [startH, startM] = window.start.split(':').map(Number);

    const target = new Date(now);
    target.setHours(startH, startM || 0, 0, 0);

    // If the window start is already past today, aim for tomorrow
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }

    return target.getTime() - now.getTime();
  }

  /**
   * Install exactly `version` and request the planned restart (spec
   * docs/specs/test-machine-version-self-heal.md B3 / A5, `POST /updates/apply-exact`).
   * Owns `isApplying` (try-acquire: a contender gets `applier-busy`, never queues behind
   * another install), the loop-breaker record and the restart handshake. Any pending restart
   * deferral and its retry timer for a previous target are cancelled first, so no spurious boot
   * onto the old target follows. The window is bypassed (a steward/job apply is deliberate);
   * holds and the dampener are kept.
   */
  async applyExactVersion(version: string, opts: { reason: string; episodeId?: string; stewardRestart?: boolean; artifact?: { path: string; sha512: string }; sourceSha?: string }): Promise<
    | { ok: true; previousVersion: string; newVersion: string; restartRequested: boolean }
    | { ok: false; reason: 'applier-busy' | 'install-failed' | 'bad-version' | 'custody-hold' | 'low-disk-space' | 'released-package-invalid'; detail: string; previousVersion?: string }
  > {
    // A development artifact (pool roll) takes the same installer lock and the same gated restart as a release.
    if (!(opts.artifact ? /^\d+\.\d+\.\d+-dev\.\d+\.[a-f0-9]{12}$/ : /^\d+\.\d+\.\d+$/).test(version)) return { ok: false, reason: 'bad-version', detail: `not a ${opts.artifact ? 'development build' : 'release'} version: ${version.slice(0, 40)}` };
    if (this.isApplying) return { ok: false, reason: 'applier-busy', detail: 'another install is in progress' };
    this.isApplying = true;
    this.updateActivationPendingSince = new Date().toISOString();
    let released: ReleasedPackage | null = null;
    try {
      // With the release's source commit the package comes with its own proof, before npm lists the version. Only
      // upwards: a downgrade or the same version again takes the registry, as before. "Not there yet" does too.
      if (opts.sourceSha && !opts.artifact && olderBuild(this.updateChecker.getInstalledVersion(), version)) {
        released = await this.fetchReleased(version, opts.sourceSha);
        if (released && 'invalid' in released) {
          console.error(`[AutoUpdater] v${version}: the released package is not valid (${released.invalid}); nothing was installed`);
          this.isApplying = false;
          this.updateActivationPendingSince = null;
          return { ok: false, reason: 'released-package-invalid', detail: released.invalid };
        }
      }
      // Cancel a deferral for a previous target and its in-memory retry timer.
      if (this.restartDeferral?.active && this.restartDeferral.targetVersion !== version) {
        console.log(`[AutoUpdater] apply-exact (${opts.reason}): cancelling the deferred restart to v${this.restartDeferral.targetVersion} in favour of v${version}`);
        this.clearRestartDeferral();
        this.deferralLifecycleGeneration += 1;
      }
      console.log(`[AutoUpdater] Applying exact version v${version} (${opts.reason}${opts.episodeId ? `, episode ${opts.episodeId}` : ''})...`);
      const result = opts.artifact
        ? await this.updateChecker.applyDevelopmentArtifact({ path: opts.artifact.path, version, sha512: opts.artifact.sha512 })
        : released && 'path' in released
          ? await this.updateChecker.installExactVersion(version, { file: released })
          : await this.updateChecker.installExactVersion(version);
      if (!result.success) {
        this.isApplying = false;
        this.updateActivationPendingSince = null;
        this.lastError = result.message;
        const reason = result.refused === 'custody' ? 'custody-hold'
          : result.refusal?.code === 'low-disk-space' ? 'low-disk-space' : 'install-failed';
        if (reason === 'install-failed') this.noteApplyFailure(version);
        this.saveState();
        return { ok: false, reason, detail: result.message, previousVersion: result.previousVersion };
      }
      this.lastError = null;
      this.consecutiveFailedApplies = 0;
      this.lastApply = new Date().toISOString();
      this.lastAppliedVersion = version;
      this.pendingUpdate = null;
      this.pendingUpdateDetectedAt = null;
      this.coalescingUntil = null;
      this.saveState();
      this.isApplying = false;
      const requestedBefore = this.lastRestartRequestedAt;
      // A steward apply keeps holds + dampener and bypasses window + same-version cooldown; a job/manual apply bypasses the window as before.
      await this.gatedRestart(version, opts.stewardRestart !== true, false, opts.stewardRestart === true);
      // True only when THIS call requested the restart (not when the same-version cooldown or a hold declined it).
      return { ok: true, previousVersion: result.previousVersion, newVersion: version, restartRequested: this.lastRestartRequestedVersion === version && this.lastRestartRequestedAt !== requestedBefore };
    } catch (err) { // @silent-fallback-ok: not a silent fallback: the failure goes back to the caller as {ok:false, reason, detail} (the line steward records it as a failed repair rung) and into lastError/state
      this.isApplying = false;
      this.updateActivationPendingSince = null;
      this.lastError = err instanceof Error ? err.message : String(err);
      this.noteApplyFailure(version);
      this.saveState();
      return { ok: false, reason: 'install-failed', detail: this.lastError };
    } finally {
      if (released && 'dispose' in released) released.dispose();
    }
  }

  /**
   * Attempt restart with session-aware gating.
   * If sessions are active, defers and retries on a timer.
   * After max deferral, restarts regardless with warnings.
   */
  /**
   * Release the short activation fence on an early return, unless a restart
   * request is in flight or committed. Two gatedRestart calls can overlap
   * (the 1 s 'restart hold ended' retry and an explicit call); the one that
   * lost must not clear the fence the winner relies on, or a new verify run
   * starts while the restart is pending. Bounded: past the same 30-minute
   * window as the same-version cooldown, any early return releases it again.
   */
  private releaseActivationFence(): void {
    if (Date.now() < this.restartRequestInFlightUntil) return;
    this.updateActivationPendingSince = null;
  }

  private async gatedRestart(newVersion: string, bypassWindow = false, bypassHolds = false, stewardRestart = false): Promise<void> {
    // Fence new verifier starts while this attempt decides whether to restart.
    // A durable deferral releases this short fence; its own pause rule then
    // governs the wait until the next retry begins.
    this.updateActivationPendingSince ??= new Date().toISOString();
    try {
    // RESTART COOLDOWN: If we already requested a restart for this exact version
    // within the last 30 minutes, don't restart again. This is the safety net
    // for binary path mismatches (npx cache, etc.) where the loop breaker in
    // tick() should catch the loop but the process keeps cycling.
    // A Line Steward restart (test-machine-version-self-heal B2) re-requests the same version on purpose
    // (install, lift, re-check), so the same-version cooldown does not apply to it; holds and the dampener do.
    if (!stewardRestart && this.lastRestartRequestedVersion === newVersion && this.lastRestartRequestedAt) {
      const elapsed = Date.now() - new Date(this.lastRestartRequestedAt).getTime();
      const cooldownMs = 30 * 60_000; // 30 minutes
      if (elapsed < cooldownMs) {
        console.log(
          `[AutoUpdater] Restart cooldown: already requested restart for v${newVersion} ` +
          `${Math.round(elapsed / 60_000)}m ago (cooldown: 30m). Skipping.`
        );
        this.releaseActivationFence();
        return;
      }
    }

    // Restart-cascade dampener — minimum interval between two distinct
    // update-driven restart requests. Protects users from back-to-back
    // user-visible restart cycles when two updates arrive within minutes
    // of each other (e.g., v1.2.34 then v1.2.36 a few minutes later).
    //
    // Only consult the dampener when there IS a recorded previous restart
    // for a DIFFERENT version — the same-version cooldown above already
    // covers the loop case, and the dampener is allowed to fire fresh
    // on first-ever restart.
    if (!bypassWindow && this.lastRestartRequestedAt && this.lastRestartRequestedVersion !== newVersion) {
      const decision = this.dampener.decide({
        requestedVersion: newVersion,
        lastRequestedAt: this.lastRestartRequestedAt,
      });
      if (decision.kind === 'batch') {
        await this.handleDampenerBatch(newVersion, decision.eligibleAt);
        this.releaseActivationFence();
        return;
      }
      console.log(`[AutoUpdater] Cascade dampener: ${decision.reason}`);
    }

    // Restart holds — in-flight work that a restart would lose rather than resume (a pairing
    // invite waiting for the operator; its secret lives only in memory). Uses the same durable
    // deferral record and retry timer as session deferral. The retry runs at the next 5-minute
    // check or when the soonest hold ends, whichever is first, so the restart proceeds once the
    // work finishes or expires. A manual apply skips the time window, but still
    // protects in-flight work unless the caller explicitly bypasses holds.
    //
    // Holds also respect the gate's maxDeferralHours, counted from this version's first durable
    // deferral (whatever its cause): past it, holds are logged and no longer hold. A hold whose
    // end comes from untrusted input (an inviter-written expiry) can therefore never hold an
    // update longer than the session gate's own ceiling.
    if (!bypassHolds) {
      const maxDeferralMs = this.gate.getStatus().maxDeferralHours * 3_600_000;
      const firstDeferredAt = this.getActiveRestartDeferral(newVersion)?.firstDeferredAt;
      const deferredSince = firstDeferredAt ? Date.parse(firstDeferredAt) : Number.NaN;
      const holdCeiling = Number.isFinite(deferredSince) ? deferredSince + maxDeferralMs : Date.now() + maxDeferralMs;
      let holds = this.gate.getActiveHolds();
      if (holds.length > 0 && Date.now() >= holdCeiling) {
        console.log(`[AutoUpdater] Restart holds for v${newVersion} ignored: max deferral (${this.gate.getStatus().maxDeferralHours}h) reached (${holds.map((h) => h.name).join(', ')})`);
        holds = [];
        // The supervisor's independent Local Verify guard must honor this
        // same ceiling rather than adding another three-hour wait.
        bypassHolds = true;
      }
      if (holds.length > 0) {
        const soonest = holds[0];
        const retryMs = Math.max(1_000, Math.min(DEFAULT_RESTART_RETRY_MS, soonest.until - Date.now() + 1_000, holdCeiling - Date.now() + 1_000));
        const reason = `held for in-flight work: ${holds.map((h) => `${h.reason} (until ${new Date(h.until).toISOString()})`).join('; ')}`;
        console.log(`[AutoUpdater] Restart deferred for v${newVersion}: ${reason}. Will retry in ${Math.ceil(retryMs / 1000)}s`);
        this.recordRestartDeferral({
          targetVersion: newVersion,
          bypassWindow,
          stewardRestart,
          reason,
          currentBlockers: holds.map((h) => h.name),
          nextRetryAt: new Date(Date.now() + retryMs).toISOString(),
        });
        this.scheduleDeferredRestartRetry(newVersion, retryMs, 'restart hold re-check');
        this.releaseActivationFence();
        return;
      }
    }

    // Restart window gate — defer restart until the configured window unless bypassed.
    // Updates are already downloaded; only the restart is held.
    //
    // Restart-when-idle (#41): the window exists to avoid disrupting ACTIVE
    // work. If the box is idle (no active sessions to protect), deferring just
    // strands the agent on a stale version for hours for no benefit — an idle
    // restart is invisible (it is exactly what the in-window silent-restart
    // path already does). So only defer to the window when active sessions are
    // present; when idle, fall through and restart now. The probe is pure
    // (getBlockingSessions) — it does NOT start the deferral clock.
    // Primary-developer mode also skips the restart-window wait — always-latest
    // means no "wait until 02:00". The session gate is short-circuited inside
    // UpdateGate.canRestart (alwaysRestartImmediately), so the restart proceeds.
    if (!bypassWindow && !stewardRestart && !this.config.restartImmediately && !this.isInRestartWindow()) {
      const blockers = this.sessionManager
        ? this.gate.getBlockingSessions(this.sessionManager, this.sessionMonitor)
        : [];
      if (blockers.length > 0) {
        const waitMs = this.msUntilRestartWindow();
        const waitH = Math.round(waitMs / 3600_000 * 10) / 10;
        console.log(`[AutoUpdater] Outside restart window (${this.config.restartWindow!.start}-${this.config.restartWindow!.end}) with ${blockers.length} active session(s). Deferring restart for v${newVersion} (~${waitH}h)`);
        this.recordRestartDeferral({
          targetVersion: newVersion,
          bypassWindow,
          stewardRestart,
          reason: `outside restart window (${this.config.restartWindow!.start}-${this.config.restartWindow!.end}); ${blockers.length} active session(s)`,
          currentBlockers: blockers,
          nextRetryAt: new Date(Date.now() + waitMs).toISOString(),
        });

        // Schedule a retry at the window start
        this.scheduleDeferredRestartRetry(newVersion, waitMs, 'restart window reached');
        this.releaseActivationFence();
        return;
      }
      // Idle (no active sessions) — the window has nothing to protect; fall
      // through to the session gate / silent-restart path and restart now.
      console.log(`[AutoUpdater] Outside restart window but idle (no active sessions) — restarting now for v${newVersion}`);
    }

    // If no session manager is wired, skip gating — silent restart
    if (!this.sessionManager) {
      console.log(`[AutoUpdater] Silent restart — no session manager wired (updating to v${newVersion})`);
      this.saveRestartIntent(newVersion, false);
      await new Promise(r => setTimeout(r, 2000));
      if (!(await this.commitRestart(newVersion, bypassHolds))) { this.restartRequestInFlightUntil = 0; this.updateActivationPendingSince = null; }
      return;
    }

    await this.sessionManager.warmProcessTable?.();
    const result = this.gate.canRestart(this.sessionManager, this.sessionMonitor);

    if (result.unresponsiveSessions?.length) {
      console.log(`[AutoUpdater] Unresponsive sessions (not blocking): ${result.unresponsiveSessions.join(', ')}`);
    }
    if (result.nonBlockingJobSessions?.length) {
      console.log(`[AutoUpdater] Idle background job sessions (not blocking): ${result.nonBlockingJobSessions.join(', ')}`);
    }

    if (result.allowed) {
      // Clear any deferral timer
      if (this.deferralTimer) {
        clearTimeout(this.deferralTimer);
        this.deferralTimer = null;
      }

      // Check if there are still running sessions (idle/unresponsive — not blocking)
      const runningSessions = this.sessionManager!.listRunningSessions();
      const hasRunningSessions = runningSessions.length > 0;

      if (result.reason?.includes('Max deferral')) {
        // Forced restart after max deferral — user needs to know
        await this.notify(
          `Update to v${newVersion} was deferred for active sessions, but the maximum wait has been reached. Restarting now.`
        );
      } else if (hasRunningSessions) {
        // Sessions exist but aren't blocking — user needs a heads-up.
        // But only notify ONCE per version to prevent spam in restart loops.
        if (this.lastNotifiedRestartVersion !== newVersion) {
          this.lastNotifiedRestartVersion = newVersion;
          // codex-instar audit Item 4 — restart-handshake deferral.
          //
          // If a UpdateRestartHandshake is wired, DON'T send the "Just
          // updated, restarting" notification yet. The current process has
          // the new bytes on disk but still runs the OLD code in memory;
          // notifying here would tell the user the update is live before
          // the restart has actually taken effect. Instead, stash the
          // notification in the handshake file. Server startup re-reads it
          // after the NEW process boots, verifies runningVersion ===
          // expectedVersion, and only THEN emits the notification.
          //
          // When no handshake is wired (older agents, tests), fall back to
          // the previous immediate-notify behavior so nothing regresses.
          const previousVersion = this.updateChecker.getInstalledVersion();
          // Fork 3 (mature-update-announcements spec): the bare "Just updated…
          // restarting" line is pure noise for a patch-only bump. Suppress the
          // user-facing narration when major.minor is unchanged — but STILL
          // write the handshake (with an empty notification) so the NEW
          // process's restart-verification + failed-restart escalation is
          // preserved for patch updates too. The deferral warnings (max-deferral
          // above, threshold warnings below) are untouched, because "your work
          // is holding a restart" stays genuinely useful. crossesBreaking()
          // === false ⇒ same major.minor ⇒ patch-only; malformed ⇒ true (narrate).
          const patchOnly = !crossesBreaking(previousVersion, newVersion);
          const restartNote = patchOnly
            ? ''
            : `Just updated to v${newVersion}. Restarting to pick up the changes.`;
          if (this.config.restartHandshake) {
            try {
              this.config.restartHandshake.writePendingHandshake({
                expectedVersion: newVersion,
                previousVersion,
                deferredNotification: restartNote,
              });
            } catch (err) {
              // Handshake write failed — fall back to immediate notify so
              // the user isn't left without any signal (unless suppressed).
              console.warn(
                `[AutoUpdater] Handshake write failed; falling back to immediate notify: ${err instanceof Error ? err.message : String(err)}`,
              );
              if (restartNote) await this.notify(restartNote);
            }
          } else if (restartNote) {
            await this.notify(restartNote);
          }
          if (patchOnly) {
            console.log(
              `[AutoUpdater] Patch-only restart (v${previousVersion} → v${newVersion}) with ${runningSessions.length} active session(s) — suppressing restart narration (Fork 3); handshake verification preserved.`,
            );
          }
        }
        // Give sessions a moment to checkpoint
        const delaySecs = this.config.preRestartDelaySecs;
        if (delaySecs > 0) {
          console.log(`[AutoUpdater] Pre-restart delay: ${delaySecs}s for ${runningSessions.length} session(s)`);
          await new Promise(r => setTimeout(r, delaySecs * 1000));
        }
      } else {
        // No active sessions — silent restart. Don't notify the user.
        // Updates should be invisible when nobody's working.
        console.log(`[AutoUpdater] Silent restart — no active sessions (updating to v${newVersion})`);
      }
      // CRITICAL: Save state BEFORE requesting restart. The process may exit
      // immediately after requestRestart (ForegroundRestartWatcher picks up the
      // signal and calls process.exit). If we don't save here, the dedup state
      // (lastNotifiedRestartVersion, lastRestartRequestedVersion) is lost, and
      // the notification loop repeats on next restart. This was the root cause
      // of the v0.12.10 notification spam bug.
      this.saveRestartIntent(newVersion, true);

      await new Promise(r => setTimeout(r, 2000));
      if (!(await this.commitRestart(newVersion, bypassHolds))) { this.restartRequestInFlightUntil = 0; this.updateActivationPendingSince = null; }
      return;
    }

    // Sessions are blocking — defer
    console.log(`[AutoUpdater] Restart deferred: ${result.reason}. Will retry in ${Math.round((result.retryInMs ?? 300_000) / 60_000)}m`);
    this.recordRestartDeferral({
      targetVersion: newVersion,
      bypassWindow,
      stewardRestart,
      reason: result.reason ?? 'active sessions',
      currentBlockers: result.blockingSessions ?? [],
      nextRetryAt: new Date(Date.now() + (result.retryInMs ?? 300_000)).toISOString(),
    });

    // Send warnings at thresholds
    if (this.gate.shouldSendFinalWarning()) {
      await this.notify(
        `Update to v${newVersion} installed. Server will restart in ~5 minutes regardless of active sessions.`
      );
    } else if (this.gate.shouldSendFirstWarning()) {
      await this.notify(
        `Update to v${newVersion} installed but restart is being deferred for ${result.blockingSessions?.length} active session(s). ` +
        `Will force restart in ~30 minutes if sessions don't finish.`
      );
    }

    this.scheduleDeferredRestartRetry(
      newVersion,
      result.retryInMs ?? DEFAULT_RESTART_RETRY_MS,
      'session deferral elapsed',
    );
    this.releaseActivationFence();
    } catch (err) {
      // Gate dependencies can throw before a restart request exists. The durable
      // deferral, if any, remains responsible for pausing peer admission.
      this.releaseActivationFence();
      throw err;
    }
  }

  // A failed save precedes publication. It must not leave a phantom
  // cooldown or fence, or lose the deferral that authorized this attempt.
  private saveRestartIntent(version: string, clearDeferral: boolean): void {
    const at = this.lastRestartRequestedAt;
    const previous = this.lastRestartRequestedVersion;
    const fence = this.restartRequestInFlightUntil;
    const deferral = this.restartDeferral;
    this.lastRestartRequestedAt = new Date().toISOString();
    this.lastRestartRequestedVersion = version;
    this.restartRequestInFlightUntil = Date.now() + RESTART_REQUEST_FENCE_MS;
    if (clearDeferral) this.clearRestartDeferral();
    try {
      this.saveState();
    } catch (error) {
      this.lastRestartRequestedAt = at;
      this.lastRestartRequestedVersion = previous;
      this.restartRequestInFlightUntil = fence;
      this.restartDeferral = deferral;
      throw error;
    }
  }

  /**
   * A local-verify restart hold just ended (its verify finished). When the restart is deferred
   * on that hold and no hold is active now, retry it at once instead of at the next re-check
   * (up to 5 minutes later): while an update waits, no new verify starts, so that gap was dead
   * time for both the update and the verify line (35 pauses, 3.3 h, 2026-10-20..26). The retry
   * runs the whole restart gate again, so anything else still blocking (sessions, the window)
   * defers it exactly as before.
   */
  recheckRestartHolds(): void {
    const deferral = this.restartDeferral;
    // Only ever brings forward a retry that is already scheduled: after stop() (no timer) or
    // while a retry runs, this does nothing, so it can never arm a restart on its own.
    if (!deferral?.active || this.deferralRetryInFlight || !this.deferralTimer) return;
    if (!(deferral.currentBlockers ?? []).some((b) => b.startsWith('local-verify'))) return;
    if (this.gate.getActiveHolds().length > 0) return;
    this.scheduleDeferredRestartRetry(deferral.targetVersion, RESTART_HOLD_ENDED_RETRY_MS, 'restart hold ended');
  }

  /**
   * A restart deferral asks for a restart ONTO `targetVersion`. When this process already runs
   * that version (or a newer one), the restart it was waiting for has happened: something other
   * than this updater restarted the server while the deferral waited (a planned restart request,
   * the supervisor, a crash). Nothing cleared the durable record then, so the next boot resumed
   * it and restarted the server a second time, pausing Local Verify dispatch until it could
   * (Studio 2026-11-13: booted onto 1.3.1758 at 19:20:45Z, "durable deferral resumed —
   * attempting restart for v1.3.1758" at 19:21:31Z).
   *
   * Only the version frozen at process boot (ProcessIntegrity) can answer "what is running":
   * the on-disk version moves the moment an update is installed. Without that record, or with a
   * version that does not parse, the deferral is kept.
   */
  private dropSatisfiedRestartDeferral(): void {
    const deferral = this.restartDeferral;
    if (!deferral?.active) return;
    const running = ProcessIntegrity.getInstance()?.runningVersion;
    const semver = /^\d+\.\d+\.\d+/;
    if (!running || !semver.test(running) || !semver.test(deferral.targetVersion)) return;
    if (isNewerVersion(deferral.targetVersion, running)) return;
    console.log(
      `[AutoUpdater] Restart deferral for v${deferral.targetVersion} dropped: this process already runs v${running}`,
    );
    this.clearRestartDeferral();
    this.saveState();
  }

  /**
   * Re-create an in-memory retry from durable deferral state.
   *
   * This is called both at startup and from the installed-version loop breaker,
   * making the periodic update tick a watchdog for a missing timer.
   */
  private ensureDeferredRestartRetry(): void {
    const deferral = this.restartDeferral;
    if (!deferral?.active || this.deferralTimer || this.deferralRetryInFlight) return;

    const retryAt = deferral.nextRetryAt ? Date.parse(deferral.nextRetryAt) : Number.NaN;
    const delayMs = Number.isFinite(retryAt)
      ? Math.max(0, retryAt - Date.now())
      : DEFAULT_RESTART_RETRY_MS;
    this.scheduleDeferredRestartRetry(deferral.targetVersion, delayMs, 'durable deferral resumed');
  }

  private scheduleDeferredRestartRetry(
    targetVersion: string,
    delayMs: number,
    reason: string,
  ): void {
    if (this.deferralTimer) clearTimeout(this.deferralTimer);
    const boundedDelayMs = Math.max(0, delayMs);
    const generation = this.deferralLifecycleGeneration;
    this.deferralTimer = setTimeout(() => {
      this.deferralTimer = null;
      if (this.deferralRetryInFlight || generation !== this.deferralLifecycleGeneration) return;
      this.deferralRetryInFlight = true;
      console.log(`[AutoUpdater] ${reason} — attempting restart for v${targetVersion}`);
      runTimer('AutoUpdater.retryDeferredRestart', () => this.retryDeferredRestart(targetVersion, generation).finally(() => {
        this.deferralRetryInFlight = false;
        // gatedRestart normally either clears the durable deferral or installs
        // its next timer. If it did neither, repair the loop only while this
        // lifecycle generation is still current; stop() invalidates callbacks
        // scheduled before it, including manually driven updater cycles.
        if (
          generation === this.deferralLifecycleGeneration &&
          !this.deferralTimer
        ) {
          this.ensureDeferredRestartRetry();
        }
      }));
    }, boundedDelayMs);
    this.deferralTimer.unref();
  }

  /**
   * A failed attempt can leave an update installed with nobody left to start it: no deferral, no
   * timer. Then one more attempt comes after the usual pause, and it keeps itself going.
   */
  private retryLostRestart(): void {
    const version = this.lastAppliedVersion;
    if (!version || !this.interval || this.deferralTimer || this.deferralRetryInFlight || this.batchedRestartTimer || this.isApplying) return;
    if (!isNewerVersion(version, this.updateChecker.getInstalledVersion())) return;
    const shadow = this.updateChecker.getShadowInstalledVersion?.();
    if (shadow && shadow !== version) return;
    this.scheduleDeferredRestartRetry(version, DEFAULT_RESTART_RETRY_MS, 'retry after a failed restart attempt');
  }

  /**
   * A rejected retry must not terminate the loop. Preserve the durable
   * deferral and schedule another bounded attempt; successful/blocked attempts
   * manage their own state and timer through gatedRestart().
   */
  private async retryDeferredRestart(targetVersion: string, generation: number): Promise<void> {
    try {
      const active = this.getActiveRestartDeferral(targetVersion);
      await this.gatedRestart(targetVersion, active?.bypassWindow === true, false, active?.stewardRestart === true);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      console.error(`[AutoUpdater] Deferred restart retry failed: ${this.lastError}`);
      const deferral = this.getActiveRestartDeferral(targetVersion);
      if (generation !== this.deferralLifecycleGeneration) return;
      if (!deferral) {
        // A first attempt may have failed before creating a durable record.
        // Do not replace a newer target or a retry already in progress.
        if (!this.deferralTimer && !this.batchedRestartTimer && !this.restartDeferral?.active) {
          this.scheduleDeferredRestartRetry(targetVersion, DEFAULT_RESTART_RETRY_MS, 'retry after a failed restart attempt');
        }
        return;
      }
      const nextRetryAt = new Date(Date.now() + DEFAULT_RESTART_RETRY_MS).toISOString();
      this.recordRestartDeferral({
        targetVersion,
        bypassWindow: deferral.bypassWindow,
        stewardRestart: deferral.stewardRestart,
        reason: deferral.reason,
        currentBlockers: deferral.currentBlockers,
        nextRetryAt,
      });
      this.scheduleDeferredRestartRetry(
        targetVersion,
        DEFAULT_RESTART_RETRY_MS,
        'retry after deferred restart error',
      );
    }
  }

  /**
   * Handle a "batch" decision from the cascade dampener.
   *
   * If no batch is already pending: schedule a deferred restart at
   * `eligibleAt`, notify the user that the next restart was queued, and
   * remember the target version. If a batch IS already pending: update
   * the target to the newer version (compared as semver) and re-notify
   * with the rolled-up batch line. Never spawn a second timer.
   *
   * On batch fire: re-enter gatedRestart with bypassWindow=false so the
   * normal session-aware gating still applies. The dampener does not
   * re-engage because the elapsed-time check will succeed by then.
   */
  private async handleDampenerBatch(newVersion: string, eligibleAt: number): Promise<void> {
    const now = Date.now();
    const waitMs = Math.max(0, eligibleAt - now);
    const fireAt = new Date(eligibleAt);

    // First time entering batch state for this window.
    if (!this.batchedRestartTimer) {
      this.batchedRestartOriginalVersion = this.lastRestartRequestedVersion;
      this.batchedRestartTargetVersion = newVersion;
      this.batchedRestartEligibleAt = eligibleAt;

      console.log(
        `[AutoUpdater] Restart batched: v${newVersion} queued (firing at ` +
        `${formatLocalTimeHHMM(eligibleAt, fireAt)}, ~${Math.max(1, Math.round(waitMs / 60_000))}m). ` +
        `Previous restart was v${this.lastRestartRequestedVersion ?? '?'} at ${this.lastRestartRequestedAt ?? '?'}.`
      );

      // Only notify the user when a session is active — silent batches
      // during idle periods (matching the existing silent-restart pattern
      // at gatedRestart line ~612). Reuses lastNotifiedRestartVersion as
      // a guard against re-notifying for the same batched version.
      const hasActive = this.sessionManager
        ? this.sessionManager.listRunningSessions().length > 0
        : false;
      if (hasActive && this.lastNotifiedRestartVersion !== newVersion) {
        this.lastNotifiedRestartVersion = newVersion;
        await this.notify(
          `Update v${newVersion} queued — rolling into the pending restart at ` +
          `${formatLocalTimeHHMM(eligibleAt, fireAt)} (about ${Math.max(1, Math.round(waitMs / 60_000))}m) so you don't get hit by two back-to-back restarts.`
        );
      }

      this.batchedRestartTimer = setTimeout(() => {
        const target = this.batchedRestartTargetVersion ?? newVersion;
        this.batchedRestartTimer = null;
        this.batchedRestartTargetVersion = null;
        this.batchedRestartEligibleAt = null;
        this.batchedRestartOriginalVersion = null;
        console.log(`[AutoUpdater] Cascade-dampener batch window elapsed — restarting for v${target}`);
        runTimer('AutoUpdater.gatedRestart', () => this.gatedRestart(target, false), () => this.retryLostRestart());
      }, waitMs);
      this.batchedRestartTimer.unref();
      return;
    }

    // Already batching — roll the new version in. Pick the higher semver as
    // the target so we don't roll BACK to an older version.
    const currentTarget = this.batchedRestartTargetVersion ?? newVersion;
    const nextTarget = this.pickHigherVersion(currentTarget, newVersion);
    if (nextTarget !== currentTarget) {
      console.log(
        `[AutoUpdater] Cascade-dampener batch updated: target v${currentTarget} → v${nextTarget} ` +
        `(firing at ${formatLocalTimeHHMM(this.batchedRestartEligibleAt ?? eligibleAt, new Date(this.batchedRestartEligibleAt ?? eligibleAt))})`
      );
      this.batchedRestartTargetVersion = nextTarget;
    } else {
      console.log(`[AutoUpdater] Cascade-dampener batch ignored v${newVersion} (current target v${currentTarget} is higher or equal)`);
    }
  }

  /**
   * Return whichever of two semver strings is higher. Falls back to the
   * second when comparison is ambiguous so the newest-detected version wins.
   */
  private pickHigherVersion(a: string, b: string): string {
    const pa = a.split('.').map(n => parseInt(n, 10));
    const pb = b.split('.').map(n => parseInt(n, 10));
    for (let i = 0; i < 3; i++) {
      const av = Number.isFinite(pa[i]) ? pa[i] : 0;
      const bv = Number.isFinite(pb[i]) ? pb[i] : 0;
      if (av > bv) return a;
      if (av < bv) return b;
    }
    return b;
  }

  /** Test helper — exposes batch state without forcing the timer to fire. */
  public _getBatchedRestartState(): {
    targetVersion: string | null;
    eligibleAt: number | null;
    originalVersion: string | null;
    timerActive: boolean;
  } {
    return {
      targetVersion: this.batchedRestartTargetVersion,
      eligibleAt: this.batchedRestartEligibleAt,
      originalVersion: this.batchedRestartOriginalVersion,
      timerActive: this.batchedRestartTimer !== null,
    };
  }

  /**
   * Request a restart from the supervisor by writing a signal file.
   *
   * The AutoUpdater's job ends here — the supervisor handles the actual restart.
   * This eliminates the entire category of self-restart bugs (PATH mismatch,
   * launchd confusion, binary resolution failures, restart loops).
   *
   * Signal file: state/restart-requested.json
   * The supervisor polls this file during health checks and performs the restart.
   *
   * If no supervisor is running (standalone foreground mode), the server logs
   * a notice that a restart is needed. This is strictly better than attempting
   * self-restart, which can loop or leave the port bound.
   */
  private restartCommittedListener: ((version: string) => void) | null = null;

  /**
   * test-machine-version-self-heal B4: a listener run immediately before the restart request is
   * published (after holds, dampener and window have all passed), so a fence lift can happen
   * inside the committed restart step. Synchronous and never allowed to throw into the restart.
   */
  setRestartCommittedListener(fn: ((version: string) => void) | null): void { this.restartCommittedListener = fn; }

  private async commitRestart(newVersion: string, bypassHolds: boolean): Promise<boolean> {
    try { this.restartCommittedListener?.(newVersion); } catch (err) {
      console.warn(`[AutoUpdater] restart-committed listener failed (restart proceeds): ${err instanceof Error ? err.message : String(err)}`);
    }
    return this.requestRestart(newVersion, bypassHolds);
  }

  /**
   * A planned server-only restart with the Line Steward's reason and no install (test-machine-version-self-heal
   * B4, the fence-only repair and the re-request after a lift). Holds and the dampener apply; the window and the
   * same-version cooldown do not. Reports whether the request was published now or durably deferred.
   */
  async requestStewardRestart(version: string, opts: { reason: string; episodeId: string }): Promise<{ requested: boolean; deferred: boolean }> {
    const before = this.lastRestartRequestedAt;
    console.log(`[AutoUpdater] Steward restart requested (${opts.reason}, episode ${opts.episodeId}) for v${version}`);
    await this.gatedRestart(version, false, false, true);
    const requested = this.lastRestartRequestedAt !== before && this.lastRestartRequestedVersion === version;
    return { requested, deferred: !requested && this.restartDeferral?.active === true && this.restartDeferral.targetVersion === version };
  }

  private memoryRestartHold(): string | null {
    const now = Date.now();
    if (this.memoryRestartAt !== null && now - this.memoryRestartAt < 24 * 60 * 60_000) return 'the 24-hour limit';
    if (this.isApplying || this.applyTimer || (this.config.autoApply && this.pendingUpdate) ||
        this.updateActivationPendingSince) return 'an update';
    if (this.restartDeferral?.active || this.batchedRestartTimer ||
        now < this.restartRequestInFlightUntil) return 'another planned restart';
    // Sessions survive server restarts. Only work lost on exit needs a hold.
    const hold = this.gate.getActiveHolds()[0];
    if (hold) return hold.name;
    const request = { plannedRestart: true, requestedAt: new Date(now).toISOString() };
    if (plannedRestartVerifyState(this.stateDir, request, now).hold) return 'verification or merge';
    if (!provenLifelineRecords(path.join(this.stateDir, 'lifeline.lock'), null).length) return 'missing supervisor';
    return null;
  }

  /** True means published. Otherwise return the hold for the internal finding. */
  async requestMemoryRestart(): Promise<true | string> {
    const hold = this.memoryRestartHold();
    if (hold !== null) return hold;
    if (fs.existsSync(path.join(this.stateDir, 'state', 'restart-requested.json'))) return 'another planned restart';
    return this.requestRestart(this.updateChecker.getInstalledVersion(), false, true);
  }

  private requestRestart(newVersion: string, bypassHolds?: boolean): Promise<boolean>;
  private requestRestart(newVersion: string, bypassHolds: false, memory: true): Promise<true | string>;
  private async requestRestart(newVersion: string, bypassHolds = false, memory = false): Promise<boolean | string> {
    const previousVersion = this.updateChecker.getInstalledVersion();
    const flagPath = path.join(this.stateDir, 'state', 'restart-requested.json');
    const requestedAt = new Date().toISOString();
    // planned-restart-keeps-lead §1 step 1: a lease holder extends its lease over the coming boot
    // before the request becomes visible. Never throws; resolves at once when there is nothing to extend.
    const requestedBy = memory ? 'server-memory' : 'auto-updater';
    const reason = memory ? 'Server memory exceeded the restart limit for ten consecutive readings.' : `update to v${newVersion}`;
    await announceRestartRequested({ requestedBy, reason, requestedAt });
    const data = {
      requestedAt,
      requestedBy,
      ...(memory ? { reason } : { targetVersion: newVersion }),
      previousVersion,
      plannedRestart: true, // Signals lifeline/supervisor: this is maintenance, not a crash
      bypassHolds, // Preserve the explicit forceRestart contract across processes.
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour TTL (was 10 min — too short for foreground mode)
      pid: process.pid,
    };
    let written = false;
    try {
      const dir = path.dirname(flagPath);
      fs.mkdirSync(dir, { recursive: true });
      if (memory) {
        // The lease announcement awaited network work. Recheck under the normal
        // publication lock and never replace a request that arrived meanwhile.
        return withRestartRequestFile(flagPath, () => {
          if (readRestartRequestFile(flagPath) !== null) return 'another planned restart';
          const hold = this.memoryRestartHold();
          if (hold !== null) return hold;
          const previous = this.memoryRestartAt;
          this.memoryRestartAt = Date.now();
          try {
            this.saveState(true);
          } catch (error) {
            this.memoryRestartAt = previous;
            throw error;
          }
          // Reserve before publication. A crash here may cost one attempt, never a restart loop.
          return publishRestartRequestUnderLock(flagPath, JSON.stringify(data, null, 2), null).published || 'another planned restart';
        });
      }
      const result = await publishRestartRequestFileAsync(flagPath, JSON.stringify(data, null, 2));
      if (!result.published && result.targetVersion !== newVersion) {
        console.log('[AutoUpdater] A different update restart is already pending.');
        return result.targetVersion !== null;
      }
      written = true;
      console.log(`[AutoUpdater] Restart queued — supervisor or ForegroundRestartWatcher will handle (target: v${newVersion})`);
    } catch (err) {
      console.error(`[AutoUpdater] Failed to write restart request: ${err}`);
      if (memory) return 'a restart file error';
      console.error('[AutoUpdater] Update was applied but a manual restart is needed.');
    }

    // Version-skew coordination: when this update crosses a major.minor
    // boundary, the running lifeline process is on the OLD major.minor and
    // will be rejected by the new server's /internal/telegram-forward with
    // HTTP 426. Write a sibling signal so the lifeline restarts onto the
    // matching version in the same maintenance window. Spec:
    // docs/specs/auto-updater-lifeline-coordination.md.
    if (crossesBreaking(previousVersion, newVersion)) {
      try {
        const outcome = writeLifelineRestartSignal({
          stateDir: this.stateDir,
          requestedBy: 'auto-updater',
          reason: 'version-bump-crossing-major-minor',
          previousVersion,
          targetVersion: newVersion,
        });
        console.log(
          `[AutoUpdater] Lifeline restart signaled (${outcome}) — ` +
          `crossed major.minor from v${previousVersion} to v${newVersion}`,
        );
      } catch (err) {
        console.error(`[AutoUpdater] Failed to write lifeline restart signal: ${err}`);
      }
    }
    return written;
  }

  /**
   * Send a notification via Telegram (if configured).
   * Falls back to console logging if Telegram is not available.
   */
  private async notify(message: string): Promise<void> {
    const formatted = message;

    if (this.telegram) {
      try {
        const topicId = this.config.notificationTopicId || this.getNotificationTopicId();
        if (topicId) {
          await sendDeterministicTelegramNotice(this.telegram, 'auto-updater', topicId, formatted);
          return;
        }
      } catch (err) {
        // @silent-fallback-ok — notification fallback to console
        console.error(`[AutoUpdater] Telegram notification failed: ${err}`);
      }
    }

    // Fallback: just log
    console.log(`[AutoUpdater] Notification: ${message}`);
  }

  /**
   * Count a failed install (#4163 part B). Each failure alone only goes to the Updates topic;
   * the third in a row also raises one attention item, so a machine that keeps failing to
   * update is seen instead of retrying quietly. One item per run of failures: the id carries
   * the count at which it was raised, and a success resets the count.
   */
  private noteApplyFailure(version: string | null): void {
    this.consecutiveFailedApplies += 1;
    if (this.consecutiveFailedApplies !== AutoUpdater.REPEATED_FAILURE_ALERT_AT) return;
    const tg = this.telegram;
    if (!tg) return;
    const target = version ? `v${version}` : 'the new version';
    void tg.createAttentionItem({
      id: `auto-updater-repeated-apply-failure-${(this.lastApply ?? 'never').replace(/[^0-9A-Za-z]/g, '')}`,
      title: 'Updates keep failing on this machine',
      summary: `The last ${AutoUpdater.REPEATED_FAILURE_ALERT_AT} update attempts failed. This machine is still running its current version, so nothing is broken, but it is not getting updates.`,
      // Raw installer output never goes in front of the operator (like every other update notice);
      // the technical reason stays in lastError, the update status and the log.
      description: `Trying to update to ${target}. The technical reason is in this machine's update status and log.`,
      category: 'monitoring',
      priority: 'HIGH',
      sourceContext: 'auto-updater',
    }).catch((err: unknown) => {
      // @silent-fallback-ok — the count and lastError are persisted and logged; only the alert is lost
      console.error(`[AutoUpdater] Could not raise the repeated-failure alert: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  static readonly REPEATED_FAILURE_ALERT_AT = 3;

  /**
   * Get the topic ID for update notifications.
   *
   * Update announcements are routed exclusively to the dedicated Agent Updates
   * topic. If it is not configured, notify() drops to console — we never fall
   * back to Attention or any other topic. This matches the /telegram/post-update
   * endpoint contract and closes the leak where update spam landed in whichever
   * topic happened to be provisioned.
   */
  private getNotificationTopicId(): number {
    return this.state.get<number>('agent-updates-topic') || 0;
  }

  // ── State persistence ──────────────────────────────────────────────

  private loadState(): void {
    try {
      if (fs.existsSync(this.stateFile)) {
        const data = JSON.parse(fs.readFileSync(this.stateFile, 'utf-8'));
        this.lastCheck = data.lastCheck ?? null;
        this.lastApply = data.lastApply ?? null;
        this.lastAppliedVersion = data.lastAppliedVersion ?? null;
        this.lastError = data.lastError ?? null;
        this.consecutiveFailedApplies = Number.isSafeInteger(data.consecutiveFailedApplies) && data.consecutiveFailedApplies > 0 ? data.consecutiveFailedApplies : 0;
        this.pendingUpdate = data.pendingUpdate ?? null;
        this.pendingUpdateDetectedAt = data.pendingUpdateDetectedAt ?? null;
        // Restore dedup state — these MUST survive restarts to prevent notification loops.
        // Before v0.12.10, these were in-memory only, causing the notification spam
        // that repeated on every server restart.
        this.notifiedVersionMismatch = data.notifiedVersionMismatch ?? null;
        this.lastNotifiedRestartVersion = data.lastNotifiedRestartVersion ?? null;
        this.runningVersion = data.runningVersion ?? null;
        this.runningVersionChangedAt = validTime(data.runningVersionChangedAt);
        this.installQuestionAskedAt = validTime(data.installQuestionAskedAt);
        this.announcedCustodyHold = typeof data.announcedCustodyHold === 'string' ? data.announcedCustodyHold : null;
        this.policyRefusedVersion = typeof data.policyRefusedVersion === 'string' ? data.policyRefusedVersion : null;
        // Restart cooldown — prevents rapid restart cycling
        this.memoryRestartAt = Number.isSafeInteger(data.memoryRestartAt) ? data.memoryRestartAt : null;
        this.lastRestartRequestedAt = data.lastRestartRequestedAt ?? null;
        this.lastRestartRequestedVersion = data.lastRestartRequestedVersion ?? null;
        this.restartDeferral = this.parseRestartDeferral(data.restartDeferral);
        // Don't restore coalescingUntil — the timer is in-memory only.
        // On restart, if there's still a pendingUpdate, the next tick()
        // will re-detect it and start a fresh coalescing timer.
      }
    } catch {
      // Start fresh if state is corrupted
    }
  }

  private saveState(requireWrite = false): void {
    const dir = path.dirname(this.stateFile);
    fs.mkdirSync(dir, { recursive: true });

    const data = {
      lastCheck: this.lastCheck,
      lastApply: this.lastApply,
      lastAppliedVersion: this.lastAppliedVersion,
      lastError: this.lastError,
      consecutiveFailedApplies: this.consecutiveFailedApplies,
      pendingUpdate: this.pendingUpdate,
      pendingUpdateDetectedAt: this.pendingUpdateDetectedAt,
      coalescingUntil: this.coalescingUntil,
      // Persist dedup state — prevents notification loops across restarts
      notifiedVersionMismatch: this.notifiedVersionMismatch,
      lastNotifiedRestartVersion: this.lastNotifiedRestartVersion,
      runningVersion: this.runningVersion,
      runningVersionChangedAt: this.runningVersionChangedAt,
      installQuestionAskedAt: this.installQuestionAskedAt,
      announcedCustodyHold: this.announcedCustodyHold,
      policyRefusedVersion: this.policyRefusedVersion,
      // Restart cooldown — prevents rapid restart cycling
      ...(this.memoryRestartAt === null ? {} : { memoryRestartAt: this.memoryRestartAt }),
      lastRestartRequestedAt: this.lastRestartRequestedAt,
      lastRestartRequestedVersion: this.lastRestartRequestedVersion,
      restartDeferral: this.restartDeferral,
      savedAt: new Date().toISOString(),
    };

    // Atomic write
    const tmpPath = this.stateFile + `.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
      fs.renameSync(tmpPath, this.stateFile);
    } catch (error) {
      try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/core/AutoUpdater.ts:786' }); } catch { /* ignore */ }
      if (requireWrite) throw error;
    }
  }

  private getActiveRestartDeferral(targetVersion?: string): RestartDeferralState | null {
    if (!this.restartDeferral?.active) return null;
    if (targetVersion && this.restartDeferral.targetVersion !== targetVersion) return null;
    return this.restartDeferral;
  }

  private recordRestartDeferral(input: {
    targetVersion: string;
    bypassWindow?: boolean;
    stewardRestart?: boolean;
    reason: string;
    currentBlockers: string[];
    nextRetryAt: string | null;
  }): void {
    const existing = this.restartDeferral?.targetVersion === input.targetVersion
      ? this.restartDeferral
      : null;
    this.restartDeferral = {
      active: true,
      targetVersion: input.targetVersion,
      ...(input.bypassWindow === true || existing?.bypassWindow === true ? { bypassWindow: true } : {}),
      ...(input.stewardRestart === true || existing?.stewardRestart === true ? { stewardRestart: true } : {}),
      firstDeferredAt: existing?.firstDeferredAt ?? new Date().toISOString(),
      reason: input.reason,
      currentBlockers: input.currentBlockers,
      nextRetryAt: input.nextRetryAt,
      updatedAt: new Date().toISOString(),
    };
    this.saveState();
  }

  private clearRestartDeferral(): void {
    this.restartDeferral = null;
  }

  private parseRestartDeferral(value: unknown): RestartDeferralState | null {
    if (!value || typeof value !== 'object') return null;
    const data = value as Partial<RestartDeferralState>;
    if (!data.active || typeof data.targetVersion !== 'string' || typeof data.reason !== 'string') {
      return null;
    }
    return {
      active: true,
      targetVersion: data.targetVersion,
      ...(data.bypassWindow === true ? { bypassWindow: true } : {}),
      ...(data.stewardRestart === true ? { stewardRestart: true } : {}),
      firstDeferredAt: typeof data.firstDeferredAt === 'string' ? data.firstDeferredAt : new Date().toISOString(),
      reason: data.reason,
      currentBlockers: Array.isArray(data.currentBlockers)
        ? data.currentBlockers.filter((b): b is string => typeof b === 'string')
        : [],
      nextRetryAt: typeof data.nextRetryAt === 'string' ? data.nextRetryAt : null,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    };
  }
}
