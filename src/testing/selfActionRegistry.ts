import { DELIVERY_WINDOW_MS, MAX_NOTICE_ATTEMPTS, nextDeliveryObservation, nextNoticeAttempt, type NoticeAttempts } from '../import/acquisitionPolling.js';
import { smallPeerMemoryAllows, SMALL_PEER_COLLECTOR } from '../localVerify/smallPeerMemory.js';
import { claimReconciliationNotice } from '../core/TopicProfileOrchestrator.js';
/**
 * selfActionRegistry.ts — the self-action controller registry (Part D1 of
 * docs/specs/self-action-convergence.md). This is the single list the
 * convergence ratchet (`tests/unit/self-action-convergence.test.ts`) iterates,
 * the direct analog of `lint-no-unbounded-llm-spawn.js`'s one closed set of
 * provider classes: one place to look, one thing the ratchet drives.
 *
 * WHY a modeled registry (not the live controllers): the real controllers
 * (SubscriptionPool proactive swap, SessionReaper age-kill, PromiseBeacon) are
 * bound to tmux, HTTP, config, and a real wall clock — undrivable
 * deterministically. Each entry here is a FAITHFUL, minimal convergence MODEL of
 * a real controller's trigger -> brake -> emit shape under the pinned
 * sustained-pressure fixture (Part D2), with a pointer to the real source. The
 * ratchet proves the BRAKE converges; the forcing lint
 * (`scripts/lint-no-unregistered-self-action.js`) proves COMPLETENESS (a new
 * self-action emit must register here). The two together make the closure
 * genuine rather than opt-in.
 *
 * Constitution: "Capacity Safety — No Unbounded Self-Action" (the temporal twin
 * of "Bounded Blast Radius": BBR bounds instantaneous MASS, this bounds
 * steady-state FREQUENCY under feedback).
 */

import { GRAPH_SOURCE_SWEEP_HEARTBEAT_MS, sourceSweepCheckpointDue } from '../core/ConversationGraphSourceSweep.js';
import { SOURCE_STATUS_RETRY_MS, sourceStatusPollGivesUp } from '../core/GraphSourceStatusPoll.js';
import { WorkAdmission } from '../core/workAdmission.js';
import { PlaceSessionRegistry } from '../threadline/PlaceSessionRegistry.js';
import { DEAD_RECOVERY_MAX_AGE_MS, DEAD_RECOVERY_WAITS_MS, deadRecoveryDue, type DeadRecoveryAttempt } from '../monitoring/SessionMonitor.js';
import { policyRefusalSkip, policyRefusalAnnounceDue } from '../core/policyRefusalBrake.js';
import { HUB_REPOST_MAX_ATTEMPTS, hubRepostDecision, noteAccountChangedTopic, heldExpiryReportDue, type HubRepostState } from '../messaging/telegram-origin/TokenlessNoticeBrakes.js';
import { closeGoneEntries, heldElsewhere, type HeldDebtEntry } from '../messaging/telegram-origin/TokenlessHeldDebt.js';
import { reachNoticeDue } from '../users/ReachablePeople.js';
import { SENT_MAX_ATTEMPTS as ORDER_SENT_MAX_ATTEMPTS, SENT_MAX_REFUSALS as ORDER_SENT_MAX_REFUSALS, SENT_FAILURE_WAIT_BASE_MS as ORDER_WAIT_BASE_MS, SENT_FAILURE_WAIT_MAX_MS as ORDER_WAIT_MAX_MS } from '../orders/SentLedger.js';
import { dueBackups, noteTold, type BackupHold } from '../core/earlierBackup.js';
import { PeerBuildLedger } from '../core/identityBuildFence.js';
import { nextAuditAfterFailure } from '../core/attribution/AttributionAudit.js';
import { digestDue, hashPaneOutput } from '../monitoring/SessionActivitySentinel.js';
import { markerEmitDue, EMIT_THROTTLE_MS } from '../core/ConversationReadMarkers.js';
import { catchUpAttemptDue, CATCH_UP_MAX_FAILURES, CATCH_UP_RETRY_MS } from '../core/ConversationUnreadService.js';
import { advanceEvolutionArchiveFailure, evolutionArchiveSyncAttemptDue, EVOLUTION_ARCHIVE_SYNC_MAX_FAILURES } from '../core/EvolutionArchiveSync.js';
import type { EvolutionArchiveSyncPeer } from '../core/EvolutionArchive.js';
import { PENDING_MAX_BACKOFF_MS, PENDING_TICK_MS, PENDING_TTL_MS } from '../threadline/requiredAckService.js';
import { decideSetupRestart, MAX_SETUP_STARTS } from '../recommended/setupRestart.js';
import { checkBrakes, type EpisodeRow, type LedgerRow } from '../monitoring/machineMaintenance/HostMaintenanceStore.js';
import { MAX_GUARD_REPLACEMENTS, RESPAWNS_PER_REQUEST, decideGuardReplacement, decideLockedRespawn } from '../core/DesktopLockedController.js';
import { OverloadShedPlanner, DEFAULT_OVERLOAD_SHED } from '../core/OverloadShedPlanner.js';
import { PlacementExecutor } from '../core/PlacementExecutor.js';
import type { MachineCapacity } from '../core/types.js';
import { AppFlagTracker, AppPoolEnforcer } from '../core/appConversationPool.js';
import type { SessionOwnershipRecord } from '../core/SessionOwnership.js';
import { HostSpawnSemaphore } from '../core/hostSpawnSemaphore.js';
import { RetryBackoff } from '../monitoring/ResumeQueue.js';
import { CHROME_UPGRADE_INTERVAL_MS, MAX_INSTALL_ATTEMPTS, decideProvision, type BackoffRecord, type MachineFacts, type ProvisionRecord } from '../core/linuxBrowserProvision.js';
import fs from 'node:fs';
import os from 'node:os';
import { checkThrowawayExpiry, MAX_TEARDOWN_ATTEMPTS } from '../core/ThrowawayAgentGuard.js';
import { heldCopyAttemptDue, heldCopyAttemptSpent, HELD_COPY_ATTEMPTS, type CopyAttempts } from '../core/HeldInServiceCopy.js';
import { controlRerunDue, CONTROL_ERROR_RETRY_MS } from '../scheduler/jobModePositiveControl.js';
import path from 'node:path';
import { decideConnectEnable, CONNECT_ENABLE_RESTART_COOLDOWN_MS, type ConnectEnableRequestRecord } from '../threadline/connectEnable.js';
import { EMPTY_KILL_LEDGER, isBreakerTripped, recordKill } from '../monitoring/ExternalHogKillLedger.js';
import { advanceBrowserRecovery, type BrowserRecoveryState } from '../messaging/telegram-origin/OriginBrowserRecovery.js';
import { planAdoption, readSystemTopicIds, withAdoptionBrake, MAX_ADOPTS_PER_KIND_PER_BOOT, SYSTEM_TOPIC_ADOPTION_INTERVAL_MS } from '../messaging/SystemTopicAdoption.js';
import { SYSTEM_TOPIC_STATE_KEYS } from '../core/StateManager.js';
import { StageAdvancer, MAX_TARGET_REDS_PER_COMMIT, type SessionPoolStage } from '../core/StageAdvancer.js';
import { nextSiblingAttemptAtMs, SIBLING_DEFAULT_INTERVAL_MS, SIBLING_DEFAULT_MAX_AGE_MS, SIBLING_FIRST_RETRY_MS } from '../core/sibling-holdings.js';
import { SessionPoolRolloutDriver } from '../core/SessionPoolRolloutDriver.js';
import { RoleRestartDeferral, decideRoleRestart, ROLE_RESTART_MIN_INTERVAL_MS, type DeferralLeaseState } from '../core/roleFollowRestart.js';
import { layer2RetryDecision, LAYER2_MAX_RETRIES, LAYER2_RETRY_INTERVAL_MS } from '../messaging/DeliveryRetryManager.js';
import type { SessionPoolE2EResultStore, StageE2EResult } from '../core/SessionPoolE2EResultStore.js';
import { decideAttentionExpiry, planAttentionSupersessions, resolveAttentionLifecycleConfig, type AttentionLifecycleItem } from '../core/AttentionLifecycle.js';
import { matchesMainRetry, canPlanFollowingEntry, mayMarkSlotForObservation, nextStackFallbackAttempt, STACKED_START_LIMITS, MAIN_FAIR_SHARE_MS, decideMergeHandoff, decideStart, decideStarved, decideVerifyRetry } from '../localVerify/LocalVerifyService.js';
import { decideIsolationRerun, type ParsedLaneReport } from '../localVerify/laneReport.js';
import { HANDOFF_READ_RETRY, isMergerNotReady, isRetryableHandoffReadFailure } from '../localVerify/handoffReadRetry.js';
import { selectLeftovers, type ProcRow } from '../localVerify/leftoverReaper.js';
import { MAIN_HEALTH_LIMITS, MAIN_VERIFY_LIMITS, decideMainEnqueue, decideMainErrorRetry, decideMainHeadEnqueue, type MainHeadObservation } from '../localVerify/mainHealth.js';
import { LOCAL_VERIFY_LIMITS } from '../localVerify/policy.js';
import { decideKeyRefresh, REFRESH_MAX_ATTEMPTS } from '../core/ClaudeKeyHealth.js';
import { decideRefusedRetry, RETRY_DELAYS_MS } from '../core/SlackRefusedHold.js';
import { decideLimitRefresh, REFRESH_MAX_PER_DAY } from '../core/UsageLimitWatch.js';
import { raiseDue } from '../monitoring/MaturationLadder.js';
import { decideLoginExpiredSwap, INTERACTIVE_LOGIN_SWAP_COOLDOWN_MS, INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS } from '../core/InteractiveLoginExpiredRecovery.js';
import { decideNeverSilentAction } from '../monitoring/neverSilent/NeverSilentPolicy.js';
import { decideRescueGate, WALL_RESCUE_LIMITS } from '../core/UsageWallRescue.js';
import { nextBreakerState, RECONCILE_LIMITS } from '../core/ReplicatedStoreReconciler.js';
import { findStuckPreparingRuns, PREPARING_NOTICE_MAX_ATTEMPTS } from '../core/AutonomousStartAdmission.js';
import type { AutonomousRunRecord } from '../core/AutonomousRunStore.js';
import { RECONCILER_LIMITS, admitStatusPost, nextPostRetry, orderSubmissions, passBackoffDelay, postRetryDue } from '../localVerify/StatusReconciler.js';
import { decideFailureInvestigationAttempt, FAILURE_INVESTIGATION_MAX_ATTEMPTS } from '../monitoring/FailureInvestigationAdmission.js';
import { repeatDue as diskRepeatDue, sendRetryDelay as diskSendRetryDelay } from '../monitoring/diskSteward/levels.js';
import { DEFAULT_AGENT_WORKTREE_REAPER_CONFIG } from '../monitoring/AgentWorktreeReaper.js';
import { EPISODE_CAP_MS, PENDING_RENEW_CADENCE_MS, REQUEST_POLL_MAX_MS, nextRequestPollMs, pendingRenewalDue } from '../core/LeaseContinuity.js';
import { RECLAIM_DEFAULTS } from '../monitoring/agentWorktreeReclaimMain.js';
import { nextEffectAttemptAt, EFFECT_FIRST_BACKOFF_MS } from '../server/mobileBrowserDevices.js';
import { nextFcmTrialAt, FCM_MAX_TRIALS, FCM_TRIAL_BASE_MS } from '../core/MobilePush.js';
import { MAX_ESCALATION_ATTEMPTS, SEND_WINDOW_MS as PAIRING_SEND_WINDOW_MS, escalationRetryDelayMs, sendRetryDelayMs } from '../core/PairingOutcomeWatches.js';
import { fallbackRetryDelayMs } from '../email/EmailService.js';
import { dueApprovalReminders } from '../core/SubscriptionReloginApprovalReminder.js';
import type { SubscriptionReloginEpisode } from '../core/SubscriptionReloginStore.js';
import { pickupBudgetLeft } from '../core/WorkBoardPickupController.js';
import { DEFAULT_WORK_BOARD_SETTINGS } from '../core/WorkBoardService.js';
import { askDecision, freshAsk, noteAsked, noteSkipped, type AskState } from '../localVerify/borrowedAsk.js';
import { DRY_RUN_LIMITS } from '../localVerify/borrowedDryRun.js';
import { BORROWED_PROXY } from '../localVerify/BorrowedRunMachine.js';
import { untold, type HelperEvent } from '../localVerify/borrowedNotices.js';
import { AGY_VERIFICATION_RUN_BOOKED_USD, CREDIT_VERIFICATION_REASK_COOLOFF_MS, creditGrantRunDecision, creditReaskDecision, creditVerificationCallId, type GrantRun } from '../providers/adapters/antigravity-cli/creditVerification.js';
import { AGY_REPAIR_DEDUPE_MS, agyRepairEmitDue } from '../providers/adapters/antigravity-cli/admission.js';
import { AGY_SIGN_IN_HANDOFF_MAX_BACKOFF_MS, ANTIGRAVITY_READER_CHECK_MS, agySignInHandOffNextAtMs, antigravityReadDueAfterMs } from '../providers/adapters/antigravity-cli/quotaReader.js';
import { AGY_HELD_MESSAGE_TTL_MS, AGY_REPLAY_RETRY_BASE_MS, agyHeldReplayDecision, agyHeldReplayPending } from '../core/agyCapacityWait.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { remeasureStep } from '../core/ChiefOfStaffMeasuredItems.js';
import { readbackAfterFailedRead, readbackChiefStep, readbackReadDue, readbackRepairNext, type ReadbackReadState } from '../core/trustJourney/prDescriptionReadback.js';
import { DEGRADE_REPEAT_MS, READINESS_CHECK_MS, READINESS_HEARTBEAT_MS, degradeReportDue, readinessRecordDue, readinessRepoNextCheckMs } from '../core/trustJourney/prDescriptionReadiness.js';
import { CANARY_BACKOFF_START_MS, CANARY_MAX_RUNS_PER_DAY, canaryRunDecision } from '../core/trustJourney/prDescriptionCanary.js';
import type { PrDescriptionCanaryRecord } from '../core/trustJourney/TrustJourneyStore.js';
import { AGY_SWAP_GATES_NOT_READY, AGY_SWAP_TARGET_NOT_ADMITTED, agySwapSelectable } from '../core/QuotaAwareScheduler.js';
import { codexNeverStartedDecision } from '../core/codexNeverStartedPolicy.js';
import { StartupDeathRetryBudget } from '../core/startupDeathRestart.js';

/** A deterministic virtual clock — no real time, no randomness (a fixed adversary). */
export interface VirtualClock {
  nowMs(): number;
  advance(ms: number): void;
}

/**
 * The sustained worst case that never clears on its own — the exact condition
 * swap-thrash ran under. Deterministic by construction (no fuzzing): a ping-pong
 * cannot hide behind randomness.
 */
export interface PressureFixture {
  clock: VirtualClock;
  /** Explicit restart-surviving state; restart callbacks receive no prior controller instance. */
  durableState: Map<string, unknown>;
  /** All quota readings >= threshold, forever (the all-hot condition). */
  everyAccountHot(): boolean;
  /** All sessions mid-turn / carrying subagents (no idle window ever opens). */
  everySessionBusy(): boolean;
  /** The peer/CI/flush the loop retries against always rejects (veto never clears). */
  targetAlwaysRejects(): boolean;
  /** A polled quota value that LAGS real state — so a just-vacated account still reads sub-threshold. */
  staleQuotaReading(accountId: string): number;
}

/**
 * Where a controller's actions land. `considered` proves the fixture actually
 * pressured the controller (a controller cannot pass by being inertly idle);
 * `count` is the invariant subject; `perTarget` feeds the anti-ping-pong check.
 */
export interface ActionSink {
  emit(action: { verb: string; target: string }): void;
  count: number;
  perTarget: Map<string, number>;
  considered: number;
  /** Virtual-clock timestamps of each emit, for the eternal-sentinel rate-floor assertion. */
  emitTimesMs: number[];
}

/** Create a fresh sink. */
export function makeActionSink(): ActionSink {
  const sink: ActionSink = {
    count: 0,
    considered: 0,
    perTarget: new Map<string, number>(),
    emitTimesMs: [],
    emit(action: { verb: string; target: string }) {
      sink.count += 1;
      sink.perTarget.set(action.target, (sink.perTarget.get(action.target) ?? 0) + 1);
    },
  };
  return sink;
}

export interface SelfActionController {
  /** Stable id (greppable by the forcing lint). */
  id: string;
  /** The action verb — MUST contain a detector token (SELF_ACTION_VERB_TOKENS). */
  actionVerb: string;
  /** Real source this models (documentation + audit trail). */
  models: string;
  /**
   * PARSEABLE path binding for the emit-without-admit usage-scan lint
   * (unified-self-action-backpressure companion §9): the registry-named
   * source FILE licensed to declare this controller's marker + mint its
   * governor handle. Unlike `models:` (prose-annotated), this field is a
   * bare repo-relative path the lint greps — the promotion of the models:
   * pointer from documentation to a lint-asserted binding (spec SEC6-4).
   */
  modelsPath: string;
  /**
   * The named EXTERNAL give-up authority for an exempt-lane member (the
   * respawn-recovery / eternalSentinel count-exempt lanes — spec ADV5-3):
   * the cap that owns this controller's give-up, which the ratchet fixture
   * drives to its trip point. Required for every eternalSentinel entry.
   */
  delegatedGiveUp?: string;
  /** Build the controller under a fixture + sink; returns something with tick(). */
  makeUnderPressure(f: PressureFixture, sink: ActionSink): { tick(): void };
  /** Proven max total actions over `ticks` under the pinned pressure. */
  boundK: number;
  /** Proven max actions against ANY single target (anti-ping-pong). */
  perTargetBoundK: number;
  /** N — the sustained-pressure horizon (ticks driven). */
  ticks: number;
  /** Virtual ms the clock advances each tick. */
  tickMs: number;
  /** A declared Eternal Sentinel (P19 exemption) — replaces the count bound with a rate-floor bound. */
  eternalSentinel?: { reason: string; rateFloorMs: number };
  /** Every controller must classify its restart boundary; omission is a ratchet failure. */
  restartPosture:
    | { pressureSurvives: false; resetSafeReason: string }
    | { pressureSurvives: true; restartUnderPressure: (f: PressureFixture, sink: ActionSink) => { tick(): void } };
}

// ── The seeded controllers ─────────────────────────────────────────────────

/**
 * proactive-swap-monitor — THE presenting case (#1035, ff3083a31). The real
 * proactive pre-limit account swap self-triggered ~72 swaps/day via a
 * quota-POSITIVE kill+respawn. Models the shipped "three brakes" fix
 * (SubscriptionPool proactiveSwap antiThrash): under the pinned all-hot
 * fixture, the ALL-HOT brake refuses every candidate swap (STAY PUT) and the
 * projected-post-swap-load gate refuses a target that a stale reading makes look
 * cool-but-actually-hot — so the count settles to 0, horizon-independent, not
 * 72/day.
 */
const proactiveSwapMonitor: SelfActionController = {
  id: 'proactive-swap-monitor',
  actionVerb: 'account-swap',
  models: 'src/monitoring/SubscriptionPool.ts (proactive pre-limit swap, antiThrash all-hot + projected-load brake)',
  modelsPath: 'src/core/ProactiveSwapMonitor.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The all-hot/projected-load refusal is stateless and recomputed after boot; reset cannot create an allowed swap.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 20,
  tickMs: 5 * 60_000, // 5 min/tick — crosses the ~45-min dwell window several times
  makeUnderPressure(f, sink) {
    const CANDIDATES = ['acct-A', 'acct-B'];
    const REHYDRATION_BURST_PCT = 15; // a swap's own kill+re-hydrate lands on the destination
    return {
      tick() {
        sink.considered += 1;
        // Brake 1 — ALL-HOT: when every account reads hot, staying put beats a
        // pointless kill+re-hydrate. Under the pinned fixture this is true
        // forever, so the loop converges to 0 (the swap-thrash fix).
        if (f.everyAccountHot()) return;
        // Brake 2 — PROJECTED-POST-SWAP-LOAD: gate on (target current + this
        // swap's re-hydration burst), NOT the stale current reading. A target
        // that a lagging poll makes look cool but that this swap would itself
        // push hot is refused — the amplifying edge that caused the ping-pong.
        const target = CANDIDATES.find((id) => {
          const projected = f.staleQuotaReading(id) + REHYDRATION_BURST_PCT;
          return projected < 80;
        });
        if (!target) return; // no MATERIALLY-cooler destination -> stay put
        sink.emit({ verb: 'account-swap', target });
      },
    };
  },
};

/**
 * age-kill-backoff — the 2026-06-05 reaper age-gate that fired 17,503 identical
 * kill requests/day (request -> veto -> re-request every 5s). Models the P19
 * fix: exponential backoff between attempts + a breaker cap that gives up
 * LOUDLY. Under the pinned targetAlwaysRejects fixture (the veto never clears —
 * a protected/in-flight session), the count settles to `maxAttempts` and the
 * breaker opens, horizon-independent.
 */
const ageKillBackoff: SelfActionController = {
  id: 'age-kill-backoff',
  actionVerb: 'age-kill',
  models: 'src/core/SessionManager.ts (age-limit kill-request; AgeKillBackoff — P19 backoff + breaker)',
  modelsPath: 'src/core/SessionManager.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Server restart begins a new reaper episode and re-reads protection/age before any kill request.' },
  boundK: 5,
  perTargetBoundK: 5, // legitimately the SAME session, bounded by the breaker (not a ping-pong)
  // Horizon chosen so N ticks FULLY reaches the breaker cap (cumulative
  // exponential backoff to the 5th attempt is ~150s = 30 ticks); N=50 and
  // 2N=100 both settle at 5, so the horizon-independence check is exact.
  ticks: 50,
  tickMs: 5_000, // 5s/tick — the original re-request cadence
  eternalSentinel: undefined,
  makeUnderPressure(f, sink) {
    const MAX_ATTEMPTS = 5;
    const BACKOFF_BASE_MS = 5_000;
    const TARGET = 'over-age-session';
    let attempts = 0;
    let nextAllowedAtMs = 0;
    let breakerOpen = false;
    return {
      tick() {
        sink.considered += 1;
        if (breakerOpen) return; // P19 breaker — gave up LOUDLY (in real code: one aggregated attention item)
        if (f.clock.nowMs() < nextAllowedAtMs) return; // dwell inside the backoff window
        sink.emit({ verb: 'requestKill', target: TARGET });
        attempts += 1;
        if (f.targetAlwaysRejects()) {
          // Exponential backoff, then trip the breaker at the cap.
          nextAllowedAtMs = f.clock.nowMs() + BACKOFF_BASE_MS * 2 ** attempts;
          if (attempts >= MAX_ATTEMPTS) breakerOpen = true;
        }
      },
    };
  },
};

/**
 * promise-beacon-notify — the ⏳ "still on it, no new output" heartbeat that
 * used to fire every tick (zero-information spam). Models the honest-progress
 * fix (PromiseBeacon suppressUnchangedHeartbeats): under the worst case
 * (everySessionBusy with NO genuine new progress ever), the progress heartbeat
 * is SUPPRESSED every tick -> count 0, horizon-independent. (The sparse
 * once-per-interval liveness line is the SEPARATE eternal-sentinel controller
 * below — a rate-floored constant-cost heartbeat, not a bounded action.)
 */
/**
 * codex-arm-session-sweep — CodexArmSessionSweeper's kill path (spec
 * codex-arm-session-leak-and-sweeper §3.6-3.7). Under the worst case (every kill is
 * refused, the orphan population never shrinks) each candidate is attempted at most
 * maxKillFailuresPerSession (3) times and then never again, and a pass is capped at
 * maxKillsPerPass attempts — so the total over ANY horizon is 3 × candidates: horizon-
 * independent, which is the convergence this registry proves rather than the prose
 * arithmetic the spec also carries. Modelled with 10 standing candidates.
 */
const codexArmSessionSweep: SelfActionController = {
  id: 'codex-arm-session-sweep',
  actionVerb: 'sweep-kill',
  models: 'src/monitoring/CodexArmSessionSweeper.ts (killSession — per-session kill-failure brake + per-pass attempt cap)',
  modelsPath: 'src/monitoring/CodexArmSessionSweeper.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A restart forgets the per-session failure counts; the next pass re-reads tmux and re-corroborates every candidate before any kill, and the per-pass cap bounds the first pass regardless.' },
  boundK: 30,         // 10 candidates × 3 attempts each, then never again
  perTargetBoundK: 3, // maxKillFailuresPerSession
  ticks: 40,          // 40 passes; N=40 and 2N=80 both settle at 30
  tickMs: 10 * 60_000, // one pass every 10 min (sweepIntervalMs)
  eternalSentinel: undefined,
  makeUnderPressure(f, sink) {
    const MAX_FAILURES = 3;
    const MAX_ATTEMPTS_PER_PASS = 50;
    const candidates = Array.from({ length: 10 }, (_, i) => `instar-codex-arm-${i}`);
    const failures = new Map<string, number>();
    return {
      tick() {
        sink.considered += 1; // one PASS considered per tick (the fixture's contract)
        let attempted = 0;
        for (const name of candidates) {
          if ((failures.get(name) ?? 0) >= MAX_FAILURES) continue; // kill-failures-exhausted → kept
          if (attempted >= MAX_ATTEMPTS_PER_PASS) continue;         // per-pass-cap → kept
          attempted += 1;
          sink.emit({ verb: 'killSession', target: name });
          if (f.targetAlwaysRejects()) failures.set(name, (failures.get(name) ?? 0) + 1);
          else failures.delete(name);
        }
      },
    };
  },
};

/**
 * planned-restart-lease-continuity (docs/specs/planned-restart-keeps-lead.md §1): while a restart request
 * is pending the holder renews its lease with a window as the expiry once per pending cadence (10 s on a
 * tunnel) and polls the request file every 2 s (doubling to 60 s on a read error). The pinned pressure
 * is a request that is never consumed: the renewals keep their cadence (never faster) and stop at the
 * episode's four-hour cap, which the episode rule ends; the poll's read always fails, so it backs off to
 * its 60 s ceiling and stays there. Both are rate-floored sentinels, not count-bounded loops.
 */
const plannedRestartLeaseContinuity: SelfActionController = {
  id: 'planned-restart-lease-continuity',
  actionVerb: 'retry',
  models: 'src/core/LeaseCoordinator.ts (pending window renewals, pendingRenewalDue) + src/core/MultiMachineCoordinator.ts (request-file poll, nextRequestPollMs)',
  modelsPath: 'src/core/LeaseCoordinator.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The episode is process memory; a restart is the event the renewal exists for, and the next process starts no episode until a request is seen again, so a restart cannot speed the cadence up.' },
  boundK: Math.ceil((4 * 60 * 60_000) / PENDING_RENEW_CADENCE_MS) + 1 + Math.ceil((4 * 60 * 60_000) / REQUEST_POLL_MAX_MS) + 6,
  perTargetBoundK: Math.ceil((4 * 60 * 60_000) / PENDING_RENEW_CADENCE_MS) + 1,
  ticks: 2 * 60 * 60, // four hours at 2 s: the cap is reached inside the horizon
  tickMs: 2_000,
  eternalSentinel: { reason: 'While the request is pending the renewal must keep running at its cadence or the lead lapses during the boot it protects; it stops at the four-hour cap.', rateFloorMs: 2_000 },
  delegatedGiveUp: 'The episode end rule (planned-restart-keeps-lead §1 step 3): withdrawn, absent 60 s with no ledger row, consumed but alive past the shutdown bound, or the four-hour cap',
  makeUnderPressure(f, sink) {
    const openedAt = f.clock.nowMs();
    let lastRenewal: number | null = null;
    let pollEvery = 2_000;
    let nextPollAt = openedAt;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        // One action per tick: the renewal first (it protects the lead); the poll takes the next tick,
        // so two emits never share a timestamp and the 2 s floor is the tick itself.
        if (pendingRenewalDue({ nowMs: now, lastRenewalMs: lastRenewal, cadenceMs: PENDING_RENEW_CADENCE_MS, episodeOpenedAtMs: openedAt, capMs: EPISODE_CAP_MS })) {
          lastRenewal = now;
          sink.emit({ verb: 'retry', target: 'pending-window-renewal' });
          sink.emitTimesMs.push(now);
          return;
        }
        if (now >= nextPollAt) {
          // The read fails for ever under pressure: the poll backs off and stays at its ceiling.
          sink.emit({ verb: 'retry', target: 'restart-request-poll' });
          sink.emitTimesMs.push(now);
          pollEvery = nextRequestPollMs(false, pollEvery);
          nextPollAt = now + pollEvery;
        }
      },
    };
  },
};

/** desktop-relock-guard-replacement: the sweep replaces a dead relock guard for
 * one duty, then fails that duty loudly. The count lives on the durable marker. */
const desktopRelockGuardReplacement: SelfActionController = {
  id: 'desktop-relock-guard-replacement',
  actionVerb: 'respawn',
  models: 'src/core/DesktopLockedController.ts (replaceGuard — decideGuardReplacement cap per duty)',
  modelsPath: 'src/core/DesktopLockedController.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The count is on the durable marker, so a restart cannot reset it, and a marker from another boot closes.' },
  boundK: MAX_GUARD_REPLACEMENTS,
  perTargetBoundK: MAX_GUARD_REPLACEMENTS,
  ticks: 40,
  tickMs: 10_000,
  eternalSentinel: undefined,
  makeUnderPressure(_f, sink) {
    let replacements = 0;
    return {
      tick() {
        sink.considered += 1;
        if (decideGuardReplacement(replacements) === 'give-up') return;
        replacements += 1;
        sink.emit({ verb: 'respawn', target: 'relock-guard' });
      },
    };
  },
};

const LINUX_BROWSER_FACTS: MachineFacts = { platform: 'linux', wsl: false, arch: 'x64', osRelease: 'ID=ubuntu\nVERSION_ID="24.04"\n', hasApt: true, sudoWorks: true, freeBytes: 10 * 1024 ** 3 };

/** linux-browser-install-retry: every attempt fails and the machine stays up, so the hourly check keeps
 * asking. The real decision paces it at 1 h, 6 h, 24 h, then stops for good until an operator says yes. */
/** attribution-audit-retry: a daily report whose model stays down. It settles to one try a day, for good. */
const attributionAuditRetry: SelfActionController = {
  id: 'attribution-audit-retry',
  actionVerb: 'retry',
  models: 'src/core/attribution/AttributionAudit.ts (finishRun — nextAuditAfterFailure, breaker after 3 failed runs)',
  modelsPath: 'src/core/attribution/AttributionAudit.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The failure count, next run and breaker are on disk in audit-state.json, so a restart resumes the same schedule.' },
  boundK: 33,
  perTargetBoundK: 33,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  eternalSentinel: { reason: 'A daily report keeps trying once a day with its breaker open, so the report comes back on its own when the model does.', rateFloorMs: 12 * 60 * 60_000 },
  delegatedGiveUp: 'The audit budget of 40 model calls a run and the 24h breaker',
  makeUnderPressure(f, sink) {
    let failures = 0;
    let nextRunAt = 0;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (now < nextRunAt) return;
        sink.emit({ verb: 'retry', target: 'attribution-audit' });
        failures += 1;
        nextRunAt = nextAuditAfterFailure(failures, now).nextRunAt;
      },
    };
  },
};

/**
 * activity-digest-scan — the session summariser's periodic scan (CMT-2677).
 * Studio 2026-12-03: 12.6k model calls a day, because overlapping scans lost
 * each other's progress and the "anything new?" check could never be false.
 * Pressure: a session that stays open and idle forever, its pane showing a
 * ticking timer (digits change every scan). The real digestDue +
 * hashPaneOutput rule digests it once, then never again until real change.
 */
const activityDigestScan: SelfActionController = {
  id: 'activity-digest-scan',
  actionVerb: 'activity-digest-refresh',
  models: 'src/monitoring/SessionActivitySentinel.ts (scan → digestIfChanged → digestDue: single-flight scan, pane fingerprint + new-message check before any model call)',
  modelsPath: 'src/monitoring/SessionActivitySentinel.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The last digested window and pane fingerprint are saved per session in episodes/sentinel-state.json as soon as they are made, so after a restart the same idle session is still skipped.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 96,
  tickMs: 30 * 60_000,
  makeUnderPressure(f, sink) {
    let prior: { lastDigestedAt?: string; lastOutputHash?: string } | undefined;
    return {
      tick() {
        sink.considered += 1;
        const elapsed = Math.floor(f.clock.nowMs() / 1000);
        const pane = `Working… (${elapsed}s · esc to interrupt)\n> waiting for input`;
        const hash = hashPaneOutput(pane);
        if (!digestDue(prior, hash, () => false)) return;
        sink.emit({ verb: 'activity-digest-refresh', target: 'idle-session' });
        prior = { lastDigestedAt: new Date(f.clock.nowMs()).toISOString(), lastOutputHash: hash };
      },
    };
  },
};

/** job-mode-positive-control: the probes keep erroring (no transcript, no reply) while job-mode runs keep finishing.
 * The persisted record paces it: at most one three-probe attempt per 6 hours, for good, until a result succeeds. */
const jobModePositiveControlProbes: SelfActionController = {
  id: 'job-mode-positive-control',
  actionVerb: 'spawn',
  models: 'src/scheduler/jobModePositiveControl.ts (ensure — controlRerunDue over the persisted record; error retried every 6 h)',
  modelsPath: 'src/scheduler/jobModePositiveControl.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The control record (result, version, time) is written to disk per config home, so a restart reads the same record and keeps the 6-hour pace.' },
  boundK: 121,
  perTargetBoundK: 121,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  eternalSentinel: { reason: 'While job-mode runs keep finishing, the control retries an error at a fixed 6-hour pace so a fixed Claude Code install recovers on its own; it never runs faster.', rateFloorMs: CONTROL_ERROR_RETRY_MS },
  delegatedGiveUp: 'Each attempt is three small probe calls; job checks stay unknown (full instructions after three) while the control errors',
  makeUnderPressure(f, sink) {
    let rec: { claudeVersion: string; result: 'error'; detail: string; at: string; configHome: string } | null = null;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!controlRerunDue(rec, '2.1.330', '/cfg', now)) return;
        sink.emit({ verb: 'spawn', target: 'job-mode-positive-control' });
        sink.emitTimesMs.push(now);
        rec = { claudeVersion: '2.1.330', result: 'error', detail: 'probe failed', at: new Date(now).toISOString(), configHome: '/cfg' };
      },
    };
  },
};

const reachSecondPersonNotice: SelfActionController = {
  id: 'reach-second-person-notice',
  actionVerb: 'notify',
  models: 'src/server/teamPeople.ts (runReachNotices — reachNoticeDue, held at the count last raised)',
  modelsPath: 'src/server/teamPeople.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The count last raised is on disk in reachable-people.json, so a restart cannot reset the hold.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  makeUnderPressure(_f, sink) {
    const steadyCount = 2;
    let heldAt = 0;
    return {
      tick() {
        sink.considered += 1;
        if (!reachNoticeDue(steadyCount, heldAt)) return;
        sink.emit({ verb: 'notify', target: 'team:second-person' });
        heldAt = steadyCount;
      },
    };
  },
};

/** earlier-git-backup-notice: the finding never goes away, so every hourly pass sees it. It is marked as told
 * on disk once the owner was reached: under sustained pressure one notice per backup, never repeated. */
const earlierGitBackupNotice: SelfActionController = {
  id: 'earlier-git-backup-notice',
  actionVerb: 'notify',
  models: 'src/core/earlierBackup.ts (dueBackups, used by EarlierBackupCheck.pass — one notice per backup and degree, told marks saved)',
  modelsPath: 'src/core/earlierBackup.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The told keys are on disk in earlier-backup.json, so a restart or lease move cannot reset them.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  makeUnderPressure(_f, sink) {
    const mine: BackupHold = { sent: [{ key: 'a'.repeat(64), kinds: ['settings'], visibility: 'unknown' }], told: [] };
    return {
      tick() {
        sink.considered += 1;
        for (const s of dueBackups(mine)) {
          sink.emit({ verb: 'notify', target: 'owner:earlier-git-backup' });
          noteTold(mine, s);
        }
      },
    };
  },
};

/** owner-record-fence-notice (identity-security piece 2c §4): a machine stays below the minimum build, so every
 * 15-minute pass finds the same list. One notice per distinct list, saved in the ledger: under sustained pressure
 * it is raised once and never repeated. */
const ownerRecordFenceNotice: SelfActionController = {
  id: 'owner-record-fence-notice',
  actionVerb: 'notify',
  models: 'src/core/ownerRecordSync.ts (maybeNotifyFence — PeerBuildLedger.noticeDue, one notice per distinct list)',
  modelsPath: 'src/core/ownerRecordSync.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The last notified list is saved in state/owner-record/peer-builds.json, so a restart or lease move cannot reset it.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 4 * 24 * 30,
  tickMs: 15 * 60_000,
  makeUnderPressure(_f, sink) {
    const ledger = new PeerBuildLedger(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fence-notice-')), 'peer-builds.json'));
    return {
      tick() {
        sink.considered += 1;
        if (!ledger.noticeDue(['below:m_old'])) return;
        sink.emit({ verb: 'notify', target: 'owner:fence' });
      },
    };
  },
};

/** auto-updater-policy-refusal (threadline-machine-local-pairing-policy item 6): a restricted host's newest
 * release lacks the policy capability, so every update cycle finds the same pending release. The refused
 * version is recorded: the release is installed and refused once, announced once, then skipped while the host
 * stays restricted. Under sustained pressure: one notice, never repeated. The model counts notices; that
 * the refused release is installed only once is proven on the real class in tests/unit/AutoUpdater-policy-refusal.test.ts. */
const autoUpdaterPolicyRefusal: SelfActionController = {
  id: 'auto-updater-policy-refusal',
  actionVerb: 'notify',
  models: 'src/core/AutoUpdater.ts (applyPendingUpdate — policyRefusalSkip / policyRefusalAnnounceDue from src/core/policyRefusalBrake.ts, policyRefusedVersion persisted)',
  modelsPath: 'src/core/AutoUpdater.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The refused version is saved in state/auto-updater.json (policyRefusedVersion) and read back at start, so a restart cannot reset the brake.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 2 * 24 * 30,
  tickMs: 30 * 60_000,
  makeUnderPressure(_f, sink) {
    const pending = '1.3.2401';
    let refused: string | null = null;
    return {
      tick() {
        sink.considered += 1;
        if (policyRefusalSkip(refused, pending, () => true)) return;
        // The install runs and the policy refuses it.
        const announce = policyRefusalAnnounceDue(refused, pending);
        refused = pending;
        if (announce) sink.emit({ verb: 'notify', target: 'owner:policy-refused-update' });
      },
    };
  },
};

/** session-monitor-dead-recovery: a dead conversation never comes back and the same
 * message stays unanswered, so the monitor keeps polling it. Four starts with growing waits, then quiet. */
const sessionMonitorDeadRecovery: SelfActionController = {
  id: 'session-monitor-dead-recovery',
  actionVerb: 'restart',
  models: 'src/monitoring/SessionMonitor.ts (dead case — deadRecoveryDue, at most four fresh restarts per unanswered message)',
  modelsPath: 'src/monitoring/SessionMonitor.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: `The attempt is held in memory, so a server restart allows a new series for the same message, or one more start once the person has been told, and only within ${DEAD_RECOVERY_MAX_AGE_MS / 3_600_000} hours of it. The failure notice stays deduplicated on disk.` },
  boundK: DEAD_RECOVERY_WAITS_MS.length + 1,
  perTargetBoundK: DEAD_RECOVERY_WAITS_MS.length + 1,
  ticks: 24 * 60,
  tickMs: 60_000,
  eternalSentinel: undefined,
  makeUnderPressure(f, sink) {
    const userMessageAt = f.clock.nowMs();
    let last: DeadRecoveryAttempt | undefined;
    return {
      tick() {
        sink.considered += 1;
        if (deadRecoveryDue(last, userMessageAt, f.clock.nowMs()) !== 'now') return;
        last = { userMessageAt, starts: (last?.starts ?? 0) + 1, at: f.clock.nowMs(), ran: false };
        sink.emit({ verb: 'restart', target: 'dead-conversation' });
      },
    };
  },
};

const linuxBrowserInstallRetry: SelfActionController = {
  id: 'linux-browser-install-retry',
  actionVerb: 'retry',
  models: 'src/core/linuxBrowserProvision.ts (provisionLinuxBrowser — decideProvision, MAX_INSTALL_ATTEMPTS)',
  modelsPath: 'src/core/linuxBrowserProvision.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The attempt count is on disk in provision-backoff.json, so a restart cannot reset it.' },
  boundK: MAX_INSTALL_ATTEMPTS,
  perTargetBoundK: MAX_INSTALL_ATTEMPTS,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  eternalSentinel: undefined,
  makeUnderPressure(f, sink) {
    let backoff: BackoffRecord | null = null;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        const decision = decideProvision({ wanted: true, depsPresent: false, bindings: 0, facts: LINUX_BROWSER_FACTS, record: null, backoff, now });
        if (decision.action !== 'install') return;
        backoff = { attempts: (backoff?.attempts ?? 0) + 1, lastAt: now };
        sink.emit({ verb: 'retry', target: 'linux-browser-install' });
      },
    };
  },
};

/** desktop-locked-helper-respawn: a lock ends the helper; Node respawns it a
 * bounded number of times per request, however often the state flaps. */
const desktopLockedHelperRespawn: SelfActionController = {
  id: 'desktop-locked-helper-respawn',
  actionVerb: 'respawn',
  models: 'src/core/DirectDesktopAccess.ts (spendRespawn — decideLockedRespawn, per change and per request)',
  modelsPath: 'src/core/DirectDesktopAccess.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A restart revokes every grant, so no request survives to respawn for.' },
  boundK: RESPAWNS_PER_REQUEST,
  perTargetBoundK: RESPAWNS_PER_REQUEST,
  ticks: 40,
  tickMs: 1_000,
  eternalSentinel: undefined,
  makeUnderPressure(_f, sink) {
    let thisChange = 0;
    let total = 0;
    return {
      tick() {
        sink.considered += 1;
        thisChange = 0; // Worst case: the state flaps on every tick.
        if (!decideLockedRespawn(thisChange, total)) return;
        thisChange += 1;
        total += 1;
        sink.emit({ verb: 'respawn', target: 'desktop-helper' });
      },
    };
  },
};

const promiseBeaconNotify: SelfActionController = {
  id: 'promise-beacon-notify',
  actionVerb: 'beacon-notify',
  models: 'src/monitoring/PromiseBeacon.ts (suppressUnchangedHeartbeats — progress-only heartbeat)',
  modelsPath: 'src/monitoring/PromiseBeacon.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The unchanged-progress refusal is stateless; reconstruction still observes no genuine progress and emits zero.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 20,
  tickMs: 20 * 60_000, // 20 min/tick (the relaxed base cadence)
  makeUnderPressure(f, sink) {
    return {
      tick() {
        sink.considered += 1;
        // The worst case: work is happening (everySessionBusy) but the terminal
        // frame never CHANGES — the exact "busy long task looks identical to a
        // frozen one" the fix addresses. No new progress -> suppress. Emitting a
        // filler line here is precisely the zero-info spam the fix removed.
        const hasGenuineNewProgress = false;
        if (hasGenuineNewProgress) {
          sink.emit({ verb: 'notify', target: 'topic-progress' });
        }
      },
    };
  },
};

/**
 * liveness-heartbeat — a DECLARED Eternal Sentinel (P19 exemption). A sparse,
 * constant-cost "I'm alive" line on a rate FLOOR (the once-per-60m liveness the
 * PromiseBeacon still emits). It is EXEMPT from a total-count bound by design;
 * the ratchet asserts the P19 four conditions instead — a constant per-attempt
 * cost + a rate floor that prevents accumulation (emits never exceed
 * elapsed/rateFloorMs). This exercises the ratchet's eternal-sentinel path so
 * the exemption is a tested contract, not prose.
 */
const livenessHeartbeat: SelfActionController = {
  id: 'liveness-heartbeat',
  actionVerb: 'liveness-notify',
  models: 'src/monitoring/PromiseBeacon.ts (beaconLivenessIntervalMs — sparse once-per-interval liveness line)',
  modelsPath: 'src/monitoring/PromiseBeacon.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A process restart begins a new liveness epoch; one new constant-cost heartbeat is the declared signal.' },
  delegatedGiveUp: 'the hard rateFloorMs (60 min) — emits can never exceed elapsed/rateFloorMs',
  boundK: Number.POSITIVE_INFINITY, // exempt — bounded by the rate floor, not a total count
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 24,
  tickMs: 20 * 60_000, // 20 min/tick
  eternalSentinel: { reason: 'sparse constant-cost liveness heartbeat', rateFloorMs: 60 * 60_000 },
  makeUnderPressure(f, sink) {
    const RATE_FLOOR_MS = 60 * 60_000;
    let lastEmitAtMs = Number.NEGATIVE_INFINITY;
    return {
      tick() {
        sink.considered += 1;
        // Constant per-attempt cost (one fixed-size line) + a hard rate floor:
        // emit ONLY if at least RATE_FLOOR_MS has elapsed since the last line.
        if (f.clock.nowMs() - lastEmitAtMs >= RATE_FLOOR_MS) {
          sink.emit({ verb: 'notify', target: 'topic-liveness' });
          sink.emitTimesMs.push(f.clock.nowMs());
          lastEmitAtMs = f.clock.nowMs();
        }
      },
    };
  },
};

/**
 * promise-beacon-internal-cadence — a DECLARED Eternal Sentinel for the
 * output-disabled bookkeeping heartbeat. The real controller persists
 * `lastHeartbeatAt` and schedules from that durable anchor through the
 * configured cadence clamped to a 60s minimum. Quiet hours and the user-output
 * LLM budget do not govern this internal write; ownership still does.
 */
const promiseBeaconInternalCadence: SelfActionController = {
  id: 'promise-beacon-internal-cadence',
  actionVerb: 'heartbeat-refresh',
  models: 'src/monitoring/PromiseBeacon.ts (output-disabled lastHeartbeatAt refresh + clampCadence minimum)',
  modelsPath: 'src/monitoring/PromiseBeacon.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makePromiseBeaconInternalCadenceLoop(f, sink),
  },
  delegatedGiveUp: 'the hard minCadenceMs floor (60s by default) — durable refreshes cannot exceed elapsed/minCadenceMs',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 20,
  tickMs: 30_000,
  eternalSentinel: { reason: 'constant-cost durable internal liveness refresh', rateFloorMs: 60_000 },
  makeUnderPressure: (f, sink) => makePromiseBeaconInternalCadenceLoop(f, sink),
};

function makePromiseBeaconInternalCadenceLoop(
  f: PressureFixture,
  sink: ActionSink,
): { tick(): void } {
  const LAST_AT = 'promise-beacon-internal-cadence:last-at';
  const RATE_FLOOR_MS = 60_000;
  return {
    tick() {
      sink.considered += 1;
      const lastAt = (f.durableState.get(LAST_AT) as number | undefined) ?? Number.NEGATIVE_INFINITY;
      if (f.clock.nowMs() - lastAt < RATE_FLOOR_MS) return;
      sink.emit({ verb: 'heartbeat-refresh', target: 'commitment-liveness' });
      sink.emitTimesMs.push(f.clock.nowMs());
      f.durableState.set(LAST_AT, f.clock.nowMs());
    },
  };
}

/**
 * external-hog-kill-breaker — the External-Hog sentinel's respawn brake
 * (CMT-1901, docs/specs/external-hog-zombie-autokill-sentinel.md §6 — the
 * #863 reaper-kill-loop shape: 17,503 identical requests is the ancestor
 * incident). Unlike the other entries this model drives the REAL pure brake
 * (`isBreakerTripped`/`recordKill` from ExternalHogKillLedger) rather than a
 * re-model — so the ratchet proves the shipped code converges, not a copy.
 * The pinned worst case: the SAME respawn-surviving zombie signature comes
 * back sustained-hot on EVERY 60s scan (something keeps relaunching it — the
 * targetAlwaysRejects shape: each kill "succeeds" but never sticks). The
 * breaker permits K=3 kills of that signature within the rolling window, then
 * STOPS killing it (in real code: one deduped degradation "keeps respawning —
 * may be managed"; the §4 observability floor still surfaces the hog). The
 * rolling window means the true steady state is a RATE bound (≤K per window
 * per signature), with the ledger pruned to retention so state stays bounded;
 * the horizon here (2N = 60 min = exactly one window) proves the within-window
 * settle exactly: kills 3, then flat.
 */
const externalHogKillBreaker: SelfActionController = {
  id: 'external-hog-kill-breaker',
  actionVerb: 'kill',
  models: 'src/monitoring/ExternalHogKillLedger.ts (respawn breaker driven by the ExternalHogScanTick kill path — real pure functions, not a re-model)',
  modelsPath: 'src/monitoring/ExternalHogSentinel.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The real controller reloads its durable kill ledger; this model starts from one already-hydrated episode.' },
  boundK: 3,
  perTargetBoundK: 3, // legitimately the SAME respawning signature, bounded by the window breaker (not a ping-pong)
  ticks: 30,
  tickMs: 60_000, // the real scan cadence; 2N ticks span 3,540,000 ms < the 1h window, so the settle check is exact
  makeUnderPressure(f, sink) {
    const WINDOW_MS = 3_600_000; // the shipped default (killLedgerMaxPerSignaturePerHour window)
    const MAX_PER_WINDOW = 3; // the shipped default K
    const RETENTION_MS = 3_600_000; // config wires retention >= window (recordKill precondition)
    const KEY = 'sha256:code-helper-plugin|--user-data-dir=/Users/x/Library/Application Support/Code';
    const CLASS_ID = 'editor-extension-host';
    let ledger = EMPTY_KILL_LEDGER;
    return {
      tick() {
        sink.considered += 1;
        // Sustained pressure: the signature is back and hot every scan, forever.
        if (!f.targetAlwaysRejects()) return;
        const nowMs = f.clock.nowMs();
        const opts = { nowMs, windowMs: WINDOW_MS, maxPerWindow: MAX_PER_WINDOW, keyIsVolatile: false };
        if (isBreakerTripped(ledger, KEY, CLASS_ID, opts)) return; // the brake: stop fighting the respawner
        sink.emit({ verb: 'kill', target: KEY });
        ledger = recordKill(ledger, { key: KEY, classId: CLASS_ID, atMs: nowMs }, RETENTION_MS, nowMs);
      },
    };
  },
};

/**
 * Routing-spend reserve-expiry sweep (routing-control-room-spend Increment B,
 * src/core/MeteredSpendLedger.ts sweepExpired + the 5-min AgentServer cadence).
 * Convergence shape: the terminal state machine IS the brake — an expired
 * reserve can never re-expire (first terminal transition wins), and the sweep
 * creates no reserves of its own. Under the pinned worst case (a burst of
 * reserves whose settles never arrive), the sweep expires each exactly ONCE and
 * then converges to zero emissions forever: steady state is bounded by the
 * (finite) stale pool, per-target bound 1 by construction.
 */
const meteredReserveExpirySweep: SelfActionController = {
  id: 'metered-reserve-expiry-sweep',
  actionVerb: 'expire-reserve-kill', // 'kill' detector token; the swept reserve is terminally closed
  models: 'src/core/MeteredSpendLedger.ts (sweepExpired; idempotent terminal reserve→expired) + src/server/AgentServer.ts 5-min cadence',
  modelsPath: 'src/core/MeteredSpendLedger.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Expiry is a one-shot durable row transition; reconstruction re-reads the handled row.' },
  boundK: 3, // exactly the 3 stale reserves in the fixture — never more
  perTargetBoundK: 1, // terminal: one expire per reserveId, ever
  ticks: 50,
  tickMs: 5 * 60_000, // the real sweep cadence
  makeUnderPressure(f, sink) {
    const TTL_MS = 15 * 60_000;
    // The pinned worst case: three reserves booked at t0 whose settles NEVER arrive.
    const reserves = [
      { id: 'rsv-1', reservedAtMs: 0, state: 'reserved' as 'reserved' | 'expired' },
      { id: 'rsv-2', reservedAtMs: 0, state: 'reserved' as 'reserved' | 'expired' },
      { id: 'rsv-3', reservedAtMs: 0, state: 'reserved' as 'reserved' | 'expired' },
    ];
    return {
      tick() {
        sink.considered += 1;
        for (const r of reserves) {
          if (r.state !== 'reserved') continue; // terminal — the brake
          if (f.clock.nowMs() - r.reservedAtMs <= TTL_MS) continue;
          r.state = 'expired';
          sink.emit({ verb: 'expire-reserve-kill', target: r.id });
        }
      },
    };
  },
};

/**
 * Routing-spend stale-price alert cadence (routing-control-room-spend Increment
 * B, src/core/SpendAlertResolver.ts emit + the 6h AgentServer staleCheck).
 * Convergence shape: the edge latch is the brake — a CONFIRMED emission latches
 * its dedupe key for the 24h re-arm window, so under permanently-stale pricing
 * (the pressure that never clears) the loop converges to one alert per door per
 * day: a declared Eternal Sentinel with a 24h rate floor, never a flood.
 */
const spendStalePriceAlert: SelfActionController = {
  id: 'spend-stale-price-alert',
  actionVerb: 'stale-price-notify',
  models: 'src/core/SpendAlertResolver.ts (emit — edge latch on CONFIRMED delivery, 24h re-arm) + src/server/AgentServer.ts 6h staleCheck cadence',
  modelsPath: 'src/core/SpendAlertResolver.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The alert latch is persisted with the spend snapshot and rehydrated.' },
  delegatedGiveUp: 'the 24h confirmed-delivery edge latch (dispatcher re-arm window)',
  boundK: 3, // 3 emissions across the ~2.1-day horizon = 1 per 24h window (rate floor), one door
  perTargetBoundK: 3,
  ticks: 8, // 8 × 6h = 48h+2 ticks horizon; 2N=16 ticks (~4 days) still settles at the daily rate
  tickMs: 6 * 60 * 60_000, // the real 6h cadence
  eternalSentinel: {
    reason:
      'Stale pricing changes money ADMISSION behavior (C5-5) — the alarm must re-arm daily while the condition persists (silent staleness is the failure this closes); the 24h edge latch is the rate floor.',
    rateFloorMs: 24 * 60 * 60_000,
  },
  makeUnderPressure(f, sink) {
    const REARM_MS = 24 * 60 * 60_000;
    let lastConfirmedAtMs = -Infinity;
    return {
      tick() {
        sink.considered += 1;
        // The pressure: the door's price is stale FOREVER (never clears).
        if (f.clock.nowMs() - lastConfirmedAtMs < REARM_MS) return; // the latch — suppressed
        sink.emit({ verb: 'stale-price-notify', target: 'openrouter-api' });
        lastConfirmedAtMs = f.clock.nowMs(); // latch ONLY on confirmed delivery
      },
    };
  },
};

/**
 * Routing-spend door-dark escalation (routing-control-room-spend Increment C,
 * src/core/SpendAlertEmitters.ts onChainExhausted). Convergence shape: a
 * per-episode-bucket attempt budget (= chain length) + widening backoff + the
 * dispatcher's edge latch downstream. Under a PERMANENTLY dark chain (the
 * pressure that never clears) emissions converge to the episode budget per
 * bucket — never a per-exhaustion flood.
 */
const spendDoorDarkBrakes: SelfActionController = {
  id: 'spend-door-dark-brakes',
  actionVerb: 'door-dark-notify',
  models: 'src/core/SpendAlertEmitters.ts (onChainExhausted — episode budget = chain length, widening backoff, flapping wording)',
  modelsPath: 'src/core/SpendAlertEmitters.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Door-dark brake state is derived from the durable provider report window on boot.' },
  delegatedGiveUp: 'the per-episode-bucket attempt budget (= chain length) + widening backoff',
  boundK: 6, // 2 episode buckets × chain length 3 over the horizon
  perTargetBoundK: 6, // same chain each time — bounded by the episode budgets, not a ping-pong
  ticks: 145, // 145 × 5min ≈ 12.1h — crosses one 6h episode-bucket boundary
  tickMs: 5 * 60_000,
  eternalSentinel: {
    reason:
      'A permanently dark chain must keep surfacing at a bounded rate while it persists (whole-chain exhaustion is gated work failing closed); the episode-bucket budget is the rate floor.',
    rateFloorMs: 2 * 60 * 60_000, // ≥3 emissions per 6h bucket ⇒ one per ≤2h worst case
  },
  makeUnderPressure(f, sink) {
    const CHAIN_LENGTH = 3;
    const BACKOFF_BASE_MS = 5 * 60_000;
    const BUCKET_MS = 6 * 60 * 60_000;
    let bucket = -1;
    let attempts = 0;
    let nextAllowedAtMs = 0;
    return {
      tick() {
        sink.considered += 1;
        // The pressure: EVERY tick is a whole-chain exhaustion that never heals.
        const nowMs = f.clock.nowMs();
        const b = Math.floor(nowMs / BUCKET_MS);
        if (b !== bucket) {
          bucket = b;
          attempts = 0;
          nextAllowedAtMs = 0;
        }
        if (attempts >= CHAIN_LENGTH) return; // episode budget spent — the brake
        if (nowMs < nextAllowedAtMs) return; // widening backoff — the spacing brake
        attempts += 1;
        nextAllowedAtMs = nowMs + BACKOFF_BASE_MS * Math.pow(2, attempts - 1);
        sink.emit({ verb: 'door-dark-notify', target: 'chain-JUDGE' });
      },
    };
  },
};

/**
 * Routing-spend fallback-spike digest (Increment C, SpendAlertEmitters
 * onFallbackServed). Convergence shape: steady-state fallback churn is
 * jsonl-only; ONE digest line fires exactly at the hourly ceiling crossing —
 * the hour bucket is the latch, so sustained churn converges to one emission
 * per hour (eternal-sentinel rate floor), never per-fallback noise.
 */
const spendFallbackSpike: SelfActionController = {
  id: 'spend-fallback-spike',
  actionVerb: 'fallback-spike-notify',
  models: 'src/core/SpendAlertEmitters.ts (onFallbackServed — hourly ceiling edge, one per hour bucket)',
  modelsPath: 'src/core/SpendAlertEmitters.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Fallback-spike episodes are keyed to durable metric windows, so restart re-enters the same episode.' },
  delegatedGiveUp: 'the hourly ceiling-crossing bucket edge (one digest line per hour bucket)',
  boundK: 3, // 3 hour-buckets over the horizon → at most one each
  perTargetBoundK: 3,
  ticks: 180, // 180 × 1min = 3h of sustained churn
  tickMs: 60_000,
  eternalSentinel: {
    reason:
      'Sustained fallback churn above the ceiling keeps surfacing once per hour bucket while it persists (primaries degrading is operator-relevant); the bucket edge is the rate floor.',
    rateFloorMs: 60 * 60_000,
  },
  makeUnderPressure(f, sink) {
    const CEILING = 60;
    let hour = -1;
    let count = 0;
    return {
      tick() {
        sink.considered += 1;
        // The pressure: a fallback serves EVERY MINUTE, forever (rate ≥ ceiling).
        const h = Math.floor(f.clock.nowMs() / 3_600_000);
        if (h !== hour) {
          hour = h;
          count = 0;
        }
        count += 1;
        if (count === CEILING) sink.emit({ verb: 'fallback-spike-notify', target: `hour-${h}` });
      },
    };
  },
};

/**
 * Routing-spend cap-approach thresholds (Increment C, SpendAlertEmitters
 * checkCapApproach). Convergence shape: edge-triggered per (capKind,
 * threshold, window) with the dispatcher latch — a key parked at 90% of both
 * caps emits AT MOST 4 notices per window (2 kinds × 2 thresholds), re-armed
 * only by the window rolling (daily) — never per-admit noise.
 */
const spendCapApproach: SelfActionController = {
  id: 'spend-cap-approach',
  actionVerb: 'cap-approach-notify',
  models:
    'src/core/SpendAlertEmitters.ts (checkCapApproach — 50/80 on both caps, per-window dedupe via the dispatcher latch). ' +
    'The FEEDBACK-driven surface is the edge latch (modeled here, horizon-independent); the daily window additionally ' +
    're-arms on the CALENDAR day boundary — clock-driven, not feedback-driven, bounded at 2 notices/key/day by construction.',
  modelsPath: 'src/core/SpendAlertEmitters.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Cap-approach notification state is persisted with the governance snapshot.' },
  boundK: 4, // 2 kinds × 2 thresholds — the latch bound, horizon-independent
  perTargetBoundK: 1, // each (kind, threshold, window) key emits ONCE, ever
  ticks: 96, // 96 × 5min = 8h of admits with committed parked ≥80% (inside one window)
  tickMs: 5 * 60_000,
  makeUnderPressure(f, sink) {
    const latched = new Set<string>();
    return {
      tick() {
        sink.considered += 1;
        // The pressure: every admit lands with committed at 90% of BOTH caps,
        // inside one window (the calendar re-arm is out of feedback scope).
        for (const capKind of ['daily', 'lifetime'] as const) {
          for (const threshold of [0.5, 0.8]) {
            const key = `spend-approach:k1:${capKind}:${threshold}:w1`;
            if (latched.has(key)) continue; // the dispatcher's edge latch — the brake
            latched.add(key);
            sink.emit({ verb: 'cap-approach-notify', target: key });
          }
        }
      },
    };
  },
};

/**
 * Routing-spend provider-reconciliation drift alert (Layer 1c,
 * src/monitoring/ProviderReconciliationSweep.ts run() → the Increment-C
 * dispatcher). Convergence shape: the sweep itself has NO feedback loop (its
 * output never changes its input — prices and provider reports are external
 * facts); its only self-action is the drift alert, deduped by the dispatcher
 * latch per (keyRef, door, driftBucket) with a 24h re-arm. Under a PERMANENTLY
 * drifting pair (the pressure that never clears) emissions converge to one per
 * re-arm window — an eternal sentinel with a 24h rate floor.
 */
const spendReconSweep: SelfActionController = {
  id: 'spend-recon-sweep',
  actionVerb: 'recon-drift-notify',
  models: 'src/monitoring/ProviderReconciliationSweep.ts (cadenced read-only comparator) + the Increment-C dispatcher latch (24h re-arm per (keyRef, door, driftBucket))',
  modelsPath: 'src/monitoring/ProviderReconciliationSweep.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Reconciliation consumes durable unsettled rows idempotently; restart cannot recreate a consumed row.' },
  delegatedGiveUp: 'the dispatcher 24h latch per (keyRef, door, driftBucket)',
  boundK: 3, // 3 re-arm windows over the horizon → one each
  perTargetBoundK: 3,
  ticks: 12, // 12 × 6h sweep cadence = 3 days of permanent drift
  tickMs: 6 * 60 * 60_000,
  eternalSentinel: {
    reason:
      'A permanently drifting (provider ≫ booked) pair must keep surfacing daily while it persists — stale pricing feeds the PIN promotion path; the dispatcher 24h latch is the rate floor.',
    rateFloorMs: 24 * 60 * 60_000,
  },
  makeUnderPressure(f, sink) {
    const REARM_MS = 24 * 60 * 60_000;
    let lastEmitAtMs = -Infinity;
    return {
      tick() {
        sink.considered += 1;
        // The pressure: every sweep pass finds the SAME +20% drift, forever.
        if (f.clock.nowMs() - lastEmitAtMs < REARM_MS) return; // the dispatcher latch
        lastEmitAtMs = f.clock.nowMs();
        sink.emit({ verb: 'recon-drift-notify', target: 'metered_openrouter_bench:openrouter-api' });
      },
    };
  },
};

/**
 * app-media-capacity-notice — the app media store's capacity notice (mobile-native-chat-media
 * §4.7, AppConversationService.updateMediaNotices after each hourly sweep). Under the pinned
 * worst case (the store full and every admission refused, forever) the notice is raised ONCE per
 * episode: the raised-set latch refuses every later raise, and only the condition clearing
 * re-arms it. Horizon-independent: one notice, however many sweeps run.
 */
const appMediaCapacityNotice: SelfActionController = {
  id: 'app-media-capacity-notice',
  actionVerb: 'capacity-notify',
  models: 'src/core/AppConversationService.ts (updateMediaNotices: raisedNotices latch; cleared only when usage drops under 90% of the cap)',
  modelsPath: 'src/core/AppConversationService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'After a restart the latch is empty, so a still-full store raises at most one notice; the attention item is deduplicated by its condition key.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 48,
  tickMs: 60 * 60_000,
  makeUnderPressure(_f, sink) {
    const raised = new Set<string>();
    return {
      tick() {
        sink.considered += 1;
        const key = 'app-media:store-full';
        const stillFull = true; // the pinned pressure: never clears
        if (stillFull && !raised.has(key)) {
          raised.add(key);
          sink.emit({ verb: 'capacity-notify', target: key });
        }
      },
    };
  },
};

/**
 * app-media-replication — the app media copier's self-raised actions (mobile-native-chat-media
 * §4.12, AppMediaReplicator.evaluateAlarms / evaluateUnrecoverable / verifyFailure). Under the
 * pinned worst case (a file held on one machine forever while every peer is online, polled every
 * hour) the copier nudges each peer ONCE per episode (`nudgedAt` is set before the sends and is
 * reset only when the count clears) and raises the single-copy notice ONCE (the `raised` latch,
 * keyed by condition and reason; re-armed only when the condition clears). Per-blob pull retries
 * are bounded by the 30 s → 1 h backoff and the 7-day give-up, and are not notices.
 */
const appMediaReplication: SelfActionController = {
  id: 'app-media-replication',
  actionVerb: 'nudge-and-notify',
  models: 'src/core/AppMediaReplicator.ts (evaluateAlarms: nudgedAt once per episode, raised latch per condition+reason)',
  modelsPath: 'src/core/AppMediaReplicator.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'After a restart the latch and episode clocks are empty: the count must be measured fresh (null until peer inventories arrive), then at most one nudge and one notice per episode; the attention item is deduplicated by its condition key.' },
  boundK: 2,
  perTargetBoundK: 1,
  ticks: 48,
  tickMs: 60 * 60_000,
  makeUnderPressure(_f, sink) {
    let nudged = false;
    const raised = new Set<string>();
    let hours = 0;
    return {
      tick() {
        sink.considered += 1;
        hours += 1; // the pinned pressure: one file held alone, every peer online, forever
        if (hours >= 2 && !nudged) { nudged = true; sink.emit({ verb: 'nudge-and-notify', target: 'peer-B' }); return; }
        if (nudged && hours >= 3 && !raised.has('app-media:single-copy:A')) {
          raised.add('app-media:single-copy:A');
          sink.emit({ verb: 'nudge-and-notify', target: 'app-media:single-copy:A' });
        }
      },
    };
  },
};

/** Full-content archive retry: the actual runtime helper parks the durable peer after six failures. */
const evolutionArchiveSyncRetry: SelfActionController = {
  id: 'evolution-archive-sync',
  actionVerb: 'archive-sync-retry',
  models: 'src/core/EvolutionArchiveSync.ts (onPeerRecorded uses evolutionArchiveSyncAttemptDue + advanceEvolutionArchiveFailure; durable park after six rejected requests)',
  modelsPath: 'src/core/EvolutionArchiveSync.ts',
  boundK: EVOLUTION_ARCHIVE_SYNC_MAX_FAILURES,
  perTargetBoundK: EVOLUTION_ARCHIVE_SYNC_MAX_FAILURES,
  ticks: 120,
  tickMs: 30_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return makeEvolutionArchiveSyncPressure(f, sink); },
  },
  makeUnderPressure(f, sink) { return makeEvolutionArchiveSyncPressure(f, sink); },
};

function makeEvolutionArchiveSyncPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const key = 'evolution-archive-sync:peer';
  return { tick() {
    sink.considered++;
    const peer = (f.durableState.get(key) as EvolutionArchiveSyncPeer | undefined) ?? {
      url: 'https://archive-peer.example', offset: 0, failures: 0, nextAttemptAt: 0, parked: false,
    };
    if (!evolutionArchiveSyncAttemptDue(peer, f.clock.nowMs())) return;
    // Match the runtime's durable reservation-before-network ordering.
    f.durableState.set(key, advanceEvolutionArchiveFailure(peer, f.clock.nowMs()));
    sink.emit({ verb: 'archive-sync-retry', target: 'archive-peer' });
    sink.emitTimesMs.push(f.clock.nowMs());
    if (!f.targetAlwaysRejects()) f.durableState.set(key, { ...peer, failures: 0, nextAttemptAt: 0, parked: false });
  } };
}

const evolutionActionExpirySweep: SelfActionController = {
  id: 'evolution-action-expiry-sweep',
  actionVerb: 'reap-expired-actions',
  models: 'src/core/EvolutionManager.ts (scheduled stale pending-action expiry; survivor-set brake)',
  modelsPath: 'src/core/EvolutionManager.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Expiry marks the durable action terminal; reconstruction sees terminal state.' },
  boundK: 3,
  perTargetBoundK: 1,
  ticks: 20,
  tickMs: 6 * 60 * 60_000,
  makeUnderPressure(_f, sink) {
    const eligible = new Set(['stale-a', 'stale-b', 'stale-c']);
    return {
      tick() {
        sink.considered += 1;
        for (const target of eligible) {
          sink.emit({ verb: 'reap-expired-actions', target });
        }
        eligible.clear(); // Durable removal is the brake: later sweeps see no survivors.
      },
    };
  },
};

/**
 * owner-dark-notice — the OwnerDarkLadder rung-3 notice under sustained
 * pressure (ownership-gated-spawn §3.3/§5 Capacity Safety): an owner machine
 * dark FOREVER while inbound messages keep arriving for 3 topics every tick.
 * Convergence shape: ONE notice per (topic, outage-episode) + the per-topic
 * cooldown — sustained pressure converges to exactly one emit per topic, and a
 * longer horizon adds NOTHING while the episode persists (the episode set is
 * the latch; owner recovery is the only re-arm).
 */
const ownerDarkNotice: SelfActionController = {
  id: 'owner-dark-notice',
  actionVerb: 'owner-dark-notify',
  models: 'src/core/OwnerDarkLadder.ts (handleOwnerDark — episode dedupe + noticeCooldownMs)',
  modelsPath: 'src/core/OwnerDarkLadder.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Notice cadence is derived from the durable owner-dark ladder record.' },
  boundK: 3, // 3 topics → at most one notice each while the episode persists
  perTargetBoundK: 1,
  ticks: 120,
  tickMs: 60_000, // 2h of sustained inbound while the owner stays dark
  makeUnderPressure(f, sink) {
    const noticed = new Set<string>();
    return {
      tick() {
        sink.considered += 1;
        // The pressure: every tick, a message arrives for each of 3 topics
        // whose owner is dark. The episode never closes (owner never recovers).
        for (const topic of ['t1', 't2', 't3']) {
          if (noticed.has(topic)) continue; // ONE per (topic, episode) — the latch
          noticed.add(topic);
          sink.emit({ verb: 'owner-dark-notify', target: topic });
        }
      },
    };
  },
};

/**
 * duplicate-converge-write — the DuplicateSessionReconciler's convergence CAS
 * under sustained pressure (ownership-gated-spawn §3.2/§5 Capacity Safety): a
 * topic that RE-duplicates immediately after every repair (the pathological
 * flap). Convergence shape: 3 convergence attempts per episode (then escalate,
 * not retry) × the P19 breaker (3 episodes per 24h window → the topic stops
 * being auto-reconciled entirely) — sustained flap converges to ≤9 writes and
 * then silence + ONE attention item, never an unbounded repair loop.
 */
const duplicateConvergeWrite: SelfActionController = {
  id: 'duplicate-converge-write',
  actionVerb: 'record-converge',
  models: 'src/monitoring/DuplicateSessionReconciler.ts (convergenceAttempts cap + breakerThreshold/breakerWindowMs clamp)',
  modelsPath: 'src/monitoring/DuplicateSessionReconciler.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Convergence writes a durable terminal episode marker and reloads it before another write.' },
  boundK: 9, // 3 episodes × 3 attempts, then the breaker clamps the topic
  perTargetBoundK: 9,
  ticks: 90,
  tickMs: 60_000, // 1.5h of sustained flap — well inside the 24h breaker window
  makeUnderPressure(f, sink) {
    const BREAKER_THRESHOLD = 3;
    const ATTEMPTS_PER_EPISODE = 3;
    let episodes = 0;
    let attempts = 0;
    let episodeOpen = false;
    return {
      tick() {
        sink.considered += 1;
        // The pressure: the duplicate re-forms EVERY tick. Episode counting
        // mirrors bumpBreaker (episodes bump at open); attempts mirror the
        // per-episode convergence cap; the breaker clamps at the threshold.
        if (episodes >= BREAKER_THRESHOLD && !episodeOpen) return; // clamped — the brake
        if (!episodeOpen) {
          episodes += 1;
          episodeOpen = true;
          attempts = 0;
        }
        if (attempts >= ATTEMPTS_PER_EPISODE) {
          // attempts exhausted → escalate (not modeled as an emit) + episode closes
          episodeOpen = false;
          return;
        }
        attempts += 1;
        sink.emit({ verb: 'record-converge', target: 'topic-flap' });
        // The repair "succeeds" then the duplicate re-forms → episode closes,
        // a fresh one opens next tick (until the breaker clamps).
        if (attempts >= ATTEMPTS_PER_EPISODE) episodeOpen = false;
      },
    };
  },
};

/**
 * burn-alert-terminal-delivery — a permanently deleted configured Telegram
 * topic under endless detector pressure. The first terminal response latches
 * the topic; every later alert bypasses that target for durable Attention.
 * Therefore primary sends settle at exactly one, independent of horizon.
 */
const burnAlertTerminalDelivery: SelfActionController = {
  id: 'burn-alert-terminal-delivery',
  actionVerb: 'burn-alert-sendToTopic',
  models: 'src/monitoring/BurnAlertDelivery.ts (terminal topic quarantine)',
  modelsPath: 'src/monitoring/BurnAlertDelivery.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Terminal topic quarantine is durable and reloaded, so the deleted target remains suppressed.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 60,
  tickMs: 60 * 60_000,
  makeUnderPressure(_f, sink) {
    let terminal = false;
    return {
      tick() {
        sink.considered += 1;
        if (terminal) return;
        sink.emit({ verb: 'burn-alert-sendToTopic', target: 'deleted-topic' });
        terminal = true;
      },
    };
  },
};

/**
 * The presenting restart-reset class: Stop-gate timeout feedback was bounded
 * inside one process, but routine releases reconstructed the in-memory breaker
 * and minted two fresh degradation submissions. This model guards the feedback
 * emission bound (not the low-rate half-open health probe): durable failure state
 * survives every reconstruction, so unchanged provider pressure emits at most
 * threshold-1 timeout feedback records across the whole restart storm.
 */
const stopGateAuthorityProbe: SelfActionController = {
  id: 'stop-gate-authority-probe',
  actionVerb: 'degradation-notify',
  models: 'src/core/UnjustifiedStopGate.ts + src/core/StopGateDb.ts (durable authority breaker suppresses restart-minted timeout feedback)',
  modelsPath: 'src/core/UnjustifiedStopGate.ts',
  boundK: 2,
  perTargetBoundK: 2,
  ticks: 20,
  tickMs: 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return stopGateAuthorityProbe.makeUnderPressure(f, sink);
    },
  },
  makeUnderPressure(f, sink) {
    const tick = () => {
      sink.considered += 1;
      const failures = Number(f.durableState.get('stop-gate-failures') ?? 0);
      if (failures >= 3) return;
      const next = failures + 1;
      f.durableState.set('stop-gate-failures', next);
      // The threshold-crossing failure returns breakerOpen, so only failures
      // before the threshold become timeout feedback submissions.
      if (next < 3) sink.emit({ verb: 'degradation-notify', target: 'unjustifiedStopGate.timeout' });
    };
    return { tick };
  },
};

/** However many corrections wait, the named reader gets one collected handoff a day. */
const correctionClassReviewOutcomes: SelfActionController = {
  id: 'correction-class-review-outcomes',
  actionVerb: 'class-review-notify',
  models: 'src/monitoring/CorrectionClassReview.ts (handOver: one collected handoff per 20 hours, stored)',
  modelsPath: 'src/monitoring/CorrectionClassReview.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 200,
  tickMs: 1_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return correctionClassReviewOutcomes.makeUnderPressure(f, sink);
    },
  },
  makeUnderPressure(f, sink) {
    const durableKey = 'correction-class-review-handed-over';
    return { tick() {
      sink.considered += 1;
      if (f.durableState.get(durableKey)) return;
      f.durableState.set(durableKey, true);
      sink.emit({ verb: 'class-review-notify', target: 'reader' });
    } };
  },
};

/**
 * feedback-execute — the feedback executor's fix attempts (docs/specs/feedback-triage-and-execution.md §4).
 *
 * Convergence argument: under sustained pressure (a fixed backlog of work items, every attempt
 * fails, the job firing every tick) each item gets at most one retry per failure episode
 * (failed → retry → hold execution-failed) and after its second episode the executor no longer
 * takes it automatically (durable per-item episode count in feedback-drain.db). So each item is
 * attempted at most 4 times ever and the total equals 4 × the backlog — horizon-independent.
 * The daily start cap (6) and the concurrency/open-PR caps only pace it further. Items only come
 * back to `work` after new reports or an operator release, which this fixture never supplies.
 */
const feedbackExecute: SelfActionController = {
  id: 'feedback-execute',
  actionVerb: 'spawn-fix-attempt',
  models: 'src/feedback-factory/execute/FeedbackExecutorService.ts (afterFailure episode cap + maxStartsPerDay/maxConcurrent/maxOpenPrs admission)',
  modelsPath: 'src/feedback-factory/execute/FeedbackExecutorService.ts',
  boundK: 20,
  perTargetBoundK: 4,
  ticks: 48 * 7,
  tickMs: 30 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return feedbackExecute.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const DAY_MS = 24 * 60 * 60_000;
    const backlog = Array.from({ length: 5 }, (_, i) => `work-item-${i}`);
    return { tick() {
      sink.considered += 1;
      const day = Math.floor(f.clock.nowMs() / DAY_MS);
      const startsKey = `feedback-execute-starts-${day}`;
      const startsToday = Number(f.durableState.get(startsKey) ?? 0);
      if (startsToday >= 6) return;
      for (const item of backlog) {
        const meta = (f.durableState.get(`feedback-execute-item-${item}`) as { episodes: number; failedSince: number } | undefined) ?? { episodes: 0, failedSince: 0 };
        if (meta.episodes >= 2) continue;
        // Every attempt fails (sustained pressure); two failures end an episode.
        const failedSince = meta.failedSince + 1;
        const next = failedSince >= 2 ? { episodes: meta.episodes + 1, failedSince: 0 } : { episodes: meta.episodes, failedSince };
        f.durableState.set(`feedback-execute-item-${item}`, next);
        f.durableState.set(startsKey, startsToday + 1);
        sink.emit({ verb: 'spawn-fix-attempt', target: item });
        sink.emitTimesMs.push(f.clock.nowMs());
        return;
      }
    } };
  },
};

const feedbackGeneratedDefaultsHeal: SelfActionController = {
  id: 'feedback-factory-generated-defaults-heal',
  actionVerb: 'retry-generated-defaults-repair',
  models: 'src/feedback-factory/drain/FeedbackFactoryDefaultsSelfHeal.ts (SelfHealGate durable episode attempt cap)',
  modelsPath: 'src/feedback-factory/drain/FeedbackFactoryDefaultsSelfHeal.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 20,
  tickMs: 30_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return feedbackGeneratedDefaultsHeal.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      const attempts = Number(f.durableState.get('feedback-defaults-heal-attempts') ?? 0);
      if (attempts >= 3) return;
      f.durableState.set('feedback-defaults-heal-attempts', attempts + 1);
      sink.emit({ verb: 'retry-generated-defaults-repair', target: 'generated-defaults' });
    } };
  },
};

/**
 * feedback-triage-tick — the triage tick's model calls and re-queues
 * (docs/specs/feedback-triage-and-execution.md §1 floors 9–10, "Spend").
 *
 * Convergence argument: under sustained pressure (new reports land on the same
 * cluster every tick, quota readable, authority usable) an item is re-queued and
 * re-triaged at most once per 24 h (floor 10's durable last_requeued_at), and
 * every call is reserved against the authority's durable maxCallsPerDay row
 * (re-triage sub-cap 50, second-opinion sub-cap 30). Re-triaging an item that
 * keeps receiving genuinely new evidence is legitimately eternal, so this is a
 * declared Eternal Sentinel floored at one call per item per 24 h; the daily
 * call cap is the delegated give-up. The throttle stamp is durable (in
 * feedback-drain.db), so reconstruction cannot buy a fresh re-queue.
 */
const feedbackTriageTick: SelfActionController = {
  id: 'feedback-triage-tick',
  actionVerb: 'retry-triage-call',
  models: 'src/feedback-factory/triage/FeedbackTriageService.ts (24 h re-queue throttle + authority_daily_usage maxCallsPerDay and sub-caps)',
  modelsPath: 'src/feedback-factory/triage/FeedbackTriageService.ts',
  delegatedGiveUp: 'the durable 24 h per-item re-queue throttle and the authority_daily_usage maxCallsPerDay cap (re-triage sub-cap 50, second-opinion sub-cap 30)',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 96 * 3,
  tickMs: 15 * 60_000,
  eternalSentinel: { reason: 'an item that keeps receiving new reports is re-triaged at most once per 24 h; total calls are capped per day', rateFloorMs: 24 * 60 * 60_000 },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return feedbackTriageTick.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const THROTTLE_MS = 24 * 60 * 60_000;
    return { tick() {
      sink.considered += 1;
      // New reports arrived on the same cluster this tick (the pressure never clears).
      const last = f.durableState.get('feedback-triage-last-requeued-at') as number | undefined;
      if (last !== undefined && f.clock.nowMs() - last < THROTTLE_MS) return;
      f.durableState.set('feedback-triage-last-requeued-at', f.clock.nowMs());
      sink.emit({ verb: 'retry-triage-call', target: 'hot-cluster' });
      sink.emitTimesMs.push(f.clock.nowMs());
    } };
  },
};

/**
 * ecosystem-idea-review — retrying a failed project review (docs/specs/ecosystem-idea-pipeline.md, Failure handling).
 *
 * Convergence argument: under sustained pressure (the project never reviews cleanly) the service
 * makes at most 3 attempts in a cycle with backoff, waits out the week through the durable
 * cycleExhaustedUntil, and opens a breaker after 3 failed cycles, after which it stops until the
 * operator retries or a review succeeds. The counters live in the replicated ledger, so a restart
 * buys no fresh attempts. Nine attempts in total, then silence.
 */
const ecosystemIdeaReview: SelfActionController = {
  id: 'ecosystem-idea-review',
  actionVerb: 'retry-project-review',
  models: 'src/ecosystem/EcosystemIdeaService.ts (3 attempts per cycle with backoff, durable cycleExhaustedUntil, breaker after 3 failed cycles)',
  modelsPath: 'src/ecosystem/EcosystemIdeaService.ts',
  boundK: 9,
  perTargetBoundK: 9,
  ticks: 24 * 7 * 8,
  tickMs: 60 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return ecosystemIdeaReview.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const WEEK = 7 * 24 * 60 * 60_000;
    const BACKOFF = [30 * 60_000, 2 * 60 * 60_000];
    return { tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const failedCycles = (f.durableState.get('ecosystem-failed-cycles') as number | undefined) ?? 0;
      if (failedCycles >= 3) return;
      const notBefore = (f.durableState.get('ecosystem-not-before') as number | undefined) ?? 0;
      if (now < notBefore) return;
      const attempt = ((f.durableState.get('ecosystem-attempt') as number | undefined) ?? 0) + 1;
      sink.emit({ verb: 'retry-project-review', target: 'failing-project' });
      sink.emitTimesMs.push(now);
      if (attempt >= 3) {
        f.durableState.set('ecosystem-attempt', 0);
        f.durableState.set('ecosystem-failed-cycles', failedCycles + 1);
        f.durableState.set('ecosystem-not-before', now + WEEK);
      } else {
        f.durableState.set('ecosystem-attempt', attempt);
        f.durableState.set('ecosystem-not-before', now + BACKOFF[attempt - 1]);
      }
    } };
  },
};

/**
 * queue-pace-extra-run — the queue-pace tuner's extra feedback-triage ticks (docs/specs/queue-pace.md §3).
 *
 * Convergence argument: under sustained pressure (the triage queue keeps falling behind with a
 * worker bottleneck forever, every gate passes) the tuner adds at most one extra tick per
 * minGapMinutes (10, floor 10) and at most maxExtraRunsPerDay (12, ceiling 12) per local day,
 * counted in a durable state file reserved BEFORE each call; missing state fails closed (the day's
 * budget treated as spent). Keeping a backlog moving is legitimately eternal, so this is a
 * declared Eternal Sentinel floored at one extra tick per 10 minutes; the daily counter is the
 * delegated give-up. Each extra tick still passes the triage service's own single flight, rate
 * limit, quota pause and daily call cap.
 */
/**
 * maturation-ladder-raise — the ladder records a commitment for a feature worth a
 * decision after each six-hour scoring pass. Worst case: one feature stays `harmed`
 * and the review closes its commitment every time. The durable last-raised row
 * brakes it to once a day; the commitment key dedupes while one is open.
 */
const maturationLadderRaise: SelfActionController = {
  id: 'maturation-ladder-raise',
  actionVerb: 'notify-review-by-commitment',
  models: 'src/monitoring/MaturationLadderService.ts raise() (raiseDue cooldown from the durable audit log, 5 per pass, lease only, no beacon: a record, never a message)',
  modelsPath: 'src/monitoring/MaturationLadderService.ts',
  delegatedGiveUp: 'raiseDue: at most once a day per harmed feature and once a week per ready feature, read back from the audit log across restarts, and capped at 5 per pass',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 4 * 60,
  tickMs: 6 * 60 * 60_000,
  eternalSentinel: { reason: 'a feature that stays harmed is raised for a decision at most once a day, as a record with no message', rateFloorMs: 24 * 60 * 60_000 },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return maturationLadderRaise.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const raw = f.durableState.get('maturation-last-raised');
      const last = raw === undefined ? undefined : Number(raw);
      if (!raiseDue('harmed', last, now)) return;
      f.durableState.set('maturation-last-raised', now);
      sink.emit({ verb: 'notify-review-by-commitment', target: 'maturation:feature' });
      sink.emitTimesMs.push(now);
    } };
  },
};

const queuePaceExtraRun: SelfActionController = {
  id: 'queue-pace-extra-run',
  actionVerb: 'nudge-triage-extra-tick',
  models: 'src/monitoring/QueuePaceTuner.ts (minGapMinutes + durable maxExtraRunsPerDay reservation + 6 h cooldown + fail-closed state)',
  modelsPath: 'src/monitoring/QueuePaceTuner.ts',
  delegatedGiveUp: 'the durable per-local-day maxExtraRunsPerDay counter (12) reserved before every extra tick, plus the 10-minute minimum gap',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 60 * 24 * 2,
  tickMs: 60_000,
  eternalSentinel: { reason: 'a backlog that keeps growing is sped up at most once per 10 minutes and 12 times per day', rateFloorMs: 10 * 60_000 },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return queuePaceExtraRun.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const GAP_MS = 10 * 60_000;
    const DAY_MS = 24 * 60 * 60_000;
    return { tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const day = Math.floor(now / DAY_MS);
      const count = Number(f.durableState.get(`queue-pace-extra-${day}`) ?? 0);
      const next = Number(f.durableState.get('queue-pace-next-eligible') ?? 0);
      if (count >= 12 || now < next) return;
      // Durable reservation first, then the request (a crash after this counts it spent).
      f.durableState.set(`queue-pace-extra-${day}`, count + 1);
      f.durableState.set('queue-pace-next-eligible', now + GAP_MS);
      sink.emit({ verb: 'nudge-triage-extra-tick', target: 'feedback.triage' });
      sink.emitTimesMs.push(now);
    } };
  },
};

/**
 * A script anomaly episode may request an investigation more than once as
 * observers retry, but its durable spawned outcome is terminal. New job runs
 * are new external work and separately face the per-slug and machine daily
 * caps in JobResultTriage; this fixture pins one unchanging episode forever.
 */
const jobScriptTriageEpisode: SelfActionController = {
  id: 'job-script-triage-episode',
  actionVerb: 'spawn-triage-session',
  models: 'src/scheduler/JobResultTriage.ts (admitTriageSpawn episode outcome and daily session caps)',
  modelsPath: 'src/scheduler/JobResultTriage.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 96,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return jobScriptTriageEpisode.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      if (f.durableState.get('job-script-triage-episode-spawned')) return;
      f.durableState.set('job-script-triage-episode-spawned', true);
      sink.emit({ verb: 'spawn-triage-session', target: 'persistent-anomaly-episode' });
    } };
  },
};

/** The outage backup pass is eligible only after its durable six-hour stamp. */
const jobScriptTriageBackup: SelfActionController = {
  id: 'job-script-triage-backup',
  actionVerb: 'retry-outage-triage',
  models: 'src/scheduler/JobTriageBackupCheck.ts (lastPassAt interval and Jev outage gate)',
  modelsPath: 'src/scheduler/JobTriageBackupCheck.ts',
  delegatedGiveUp: 'durable six-hour lastPassAt and bounded twelve-result sample per slug; investigation sessions retain daily caps',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 24 * 3,
  tickMs: 60 * 60_000,
  eternalSentinel: { reason: 'one bounded outage pass per six hours while Jev remains unavailable', rateFloorMs: 6 * 60 * 60_000 },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return jobScriptTriageBackup.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const last = f.durableState.get('job-script-triage-backup-last-pass') as number | undefined;
      if (last !== undefined && now - last < 6 * 60 * 60_000) return;
      f.durableState.set('job-script-triage-backup-last-pass', now);
      sink.emit({ verb: 'retry-outage-triage', target: 'outage-sample' });
      sink.emitTimesMs.push(now);
    } };
  },
};

/**
 * feedback-triage-action-list — the operator action list (§5).
 *
 * Convergence argument: each item carries a durable notifiedAt stamp written
 * only after delivery and never re-sent, a day gate (action_list:last_day) caps
 * delivery at one message per day, and a message carries at most 10 items. Under
 * sustained pressure (a fixed backlog of 12 serious holds, the job firing every
 * tick) the total notifications equal the backlog size — horizon-independent —
 * and no item is ever notified twice.
 */
const feedbackTriageActionList: SelfActionController = {
  id: 'feedback-triage-action-list',
  actionVerb: 'notify-action-list',
  models: 'src/feedback-factory/triage/FeedbackTriageService.ts (sendActionList: notifiedAt once-only, once per day, ≤10 items, 23:00–07:30 quiet window)',
  modelsPath: 'src/feedback-factory/triage/FeedbackTriageService.ts',
  boundK: 12,
  perTargetBoundK: 1,
  ticks: 96 * 3,
  tickMs: 15 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return feedbackTriageActionList.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const DAY_MS = 24 * 60 * 60_000;
    const backlog = Array.from({ length: 12 }, (_, i) => `needs-review-hold-${i}`);
    return { tick() {
      sink.considered += 1;
      const day = Math.floor(f.clock.nowMs() / DAY_MS);
      if (f.durableState.get('feedback-action-list-last-day') === day) return;
      const notified = (f.durableState.get('feedback-action-list-notified') as string[] | undefined) ?? [];
      const pending = backlog.filter((item) => !notified.includes(item)).slice(0, 10);
      if (pending.length === 0) return;
      for (const item of pending) sink.emit({ verb: 'notify-action-list', target: item });
      f.durableState.set('feedback-action-list-notified', [...notified, ...pending]);
      f.durableState.set('feedback-action-list-last-day', day);
    } };
  },
};

/**
 * feedback-triage-self-heal-probe — the triage authority re-probe ladder (§6).
 *
 * Convergence argument: under a permanently failing authority, an episode
 * probes at most three times (30 min, 1 h, 4 h; max wall clock 5.5 h), then
 * settles to `exhausted` for that authority generation and raises one Attention
 * item; nothing probes again until a fresh operator approval mints a new
 * generation. Three episodes in seven days escalate at once as flapping. The
 * episode state is durable (triage_meta), so a restart resumes the ladder
 * instead of restarting it.
 */
/**
 * context-budget-quarantine-reconcile — the ContextBudgetSentinel's quarantine
 * ladder (context-budget-layered-summaries §9.3): one SelfHealGate episode per
 * quarantined fold, at most 12 attempts and a 45-minute wall clock, then
 * exhausted (one Attention item) and RETAINED for 24 h so the same fold never
 * re-opens a ladder. Pressure model: a quarantine that never resolves, ticked
 * every 5 minutes for a day.
 */
const contextBudgetQuarantineReconcile: SelfActionController = {
  id: 'context-budget-quarantine-reconcile',
  actionVerb: 'converge-quarantined-fold',
  models: 'src/monitoring/ContextBudgetSentinel.ts (pool-shared async SelfHealGate ladder per quarantined fold: <=12 attempts / 45 min, exhausted episodes retained 24 h)',
  modelsPath: 'src/monitoring/ContextBudgetSentinel.ts',
  boundK: 12,
  perTargetBoundK: 12,
  ticks: 24 * 12,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return contextBudgetQuarantineReconcile.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const WALL_CLOCK_MS = 45 * 60_000; const MAX_ATTEMPTS = 12;
    return { tick() {
      sink.considered += 1;
      const st = (f.durableState.get('cb-quarantine') as { attempts: number; startedAt: number; exhausted: boolean } | undefined)
        ?? { attempts: 0, startedAt: f.clock.nowMs(), exhausted: false };
      if (st.exhausted) { f.durableState.set('cb-quarantine', st); return; }
      if (st.attempts >= MAX_ATTEMPTS || f.clock.nowMs() - st.startedAt >= WALL_CLOCK_MS) { f.durableState.set('cb-quarantine', { ...st, exhausted: true }); return; }
      sink.emit({ verb: 'converge-quarantined-fold', target: 'fold:f1' });
      f.durableState.set('cb-quarantine', { ...st, attempts: st.attempts + 1 });
    } };
  },
};

/**
 * context-budget-adapter-suite — the sentinel's adapter verification suite
 * trigger (context-budget-layered-summaries §9.6): one suite run (a spawned
 * process, ~7 engine calls) per engine version with no recorded result, the
 * attempt recorded BEFORE the run, retried at most once per 24 h and given up after 3. Pressure
 * model: a version whose run always fails, ticked every 5 minutes for 3 days.
 */
const contextBudgetAdapterSuite: SelfActionController = {
  id: 'context-budget-adapter-suite',
  actionVerb: 'retry-adapter-suite',
  models: 'src/monitoring/ContextBudgetSentinel.ts (maybeRunAdapterSuite: one run per unrecorded engine version, durable attempt stamp, 24 h retry floor, 3 attempts then give up, one at a time)',
  modelsPath: 'src/monitoring/ContextBudgetSentinel.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 3 * 24 * 12,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return contextBudgetAdapterSuite.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const RETRY_MS = 24 * 60 * 60_000;
    return { tick() {
      sink.considered += 1;
      const st = (f.durableState.get('cb-adapter-suite') as { count: number; lastAt: number } | undefined) ?? { count: 0, lastAt: -Infinity };
      if (st.count >= 3 || f.clock.nowMs() - st.lastAt < RETRY_MS) return; // gives up after 3 attempts per version
      f.durableState.set('cb-adapter-suite', { count: st.count + 1, lastAt: f.clock.nowMs() });
      sink.emit({ verb: 'retry-adapter-suite', target: 'claude-code@failing-version' });
    } };
  },
};

/**
 * context-budget-orphan-carrier-clear — the ContextBudgetSentinel's hold-health
 * ladder (context-budget-layered-summaries §10, §17): one SelfHealGate episode
 * per (carrier kind, topic, fold) whose hold or marker outlived its record past
 * the grace period. At most 3 attempts inside a 30-minute wall clock, then
 * exhausted (one Attention item) and RETAINED for 7 days, so the same leftover
 * never re-opens a ladder within the horizon. Pressure model: a release that
 * never takes (the file reappears every time), ticked every 5 minutes for 2 days.
 */
const contextBudgetOrphanCarrierClear: SelfActionController = {
  id: 'context-budget-orphan-carrier-clear',
  actionVerb: 'converge-orphan-carrier',
  models: 'src/monitoring/ContextBudgetSentinel.ts (pool-shared sync SelfHealGate ladder per orphan hold/marker: <=3 attempts / 30 min, exhausted episodes retained 7 days)',
  modelsPath: 'src/monitoring/ContextBudgetSentinel.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 2 * 24 * 12,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return contextBudgetOrphanCarrierClear.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const WALL_CLOCK_MS = 30 * 60_000; const MAX_ATTEMPTS = 3;
    return { tick() {
      sink.considered += 1;
      const st = (f.durableState.get('cb-orphan') as { attempts: number; startedAt: number; exhausted: boolean } | undefined)
        ?? { attempts: 0, startedAt: f.clock.nowMs(), exhausted: false };
      if (st.exhausted) { f.durableState.set('cb-orphan', st); return; }
      if (st.attempts >= MAX_ATTEMPTS || f.clock.nowMs() - st.startedAt >= WALL_CLOCK_MS) { f.durableState.set('cb-orphan', { ...st, exhausted: true }); return; }
      sink.emit({ verb: 'converge-orphan-carrier', target: 'fold-hold:141133:f1' });
      f.durableState.set('cb-orphan', { ...st, attempts: st.attempts + 1 });
    } };
  },
};

/**
 * context-budget-layer-rebuild-request — the ContextBudgetSentinel's layer
 * freshness row (context-budget-layered-summaries §6, §17): a topic whose H1 is
 * over target gets at most 3 rebuild requests per stale episode, 30 minutes
 * apart, through the capture loop's re-projection seam (deterministic, no model
 * call); the episode is durable and ends only on a fresh reading. The bound is
 * per episode FILE: a corrupt or unreadable episodes file (never self-induced)
 * is audited and restarts the episodes once. This is §7.8's bounded "ask", not a
 * heal ladder, so it carries its own durable counters rather than a SelfHealGate
 * episode. Pressure model: a layer that never catches up, ticked every 5
 * minutes for 2 days.
 */
const contextBudgetLayerRebuildRequest: SelfActionController = {
  id: 'context-budget-layer-rebuild-request',
  actionVerb: 'retry-layer-rebuild',
  models: 'src/monitoring/ContextBudgetSentinel.ts (checkFreshness: <=3 rebuild requests per durable stale episode, 30 min apart; one notice per episode)',
  modelsPath: 'src/monitoring/ContextBudgetSentinel.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 2 * 24 * 12,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return contextBudgetLayerRebuildRequest.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const SPACING_MS = 30 * 60_000; const MAX = 3;
    return { tick() {
      sink.considered += 1;
      const ep = (f.durableState.get('cb-layer-stale') as { requests: number; lastAt: number } | undefined) ?? { requests: 0, lastAt: -Infinity };
      if (ep.requests >= MAX || f.clock.nowMs() - ep.lastAt < SPACING_MS) return; // the stale episode never ends under pressure
      f.durableState.set('cb-layer-stale', { requests: ep.requests + 1, lastAt: f.clock.nowMs() });
      sink.emit({ verb: 'retry-layer-rebuild', target: 'topic:141133' });
    } };
  },
};

/**
 * context-budget-canary-heal — the compaction canary's heal ladder by cause
 * (context-budget-layered-summaries §9.1): one SelfHealGate episode per
 * machine.session.context-epoch, at most 3 attempts (backoff 10 min, 1 h) in a
 * 30-minute wall clock, then exhausted (one Attention item); at most 3 runs per
 * session per day; 3 completed heals of one cause in 24 h open its breaker
 * (record only). Pressure model: a session whose recovery never lands, ticked
 * every 5 minutes for a day.
 */
const contextBudgetCanaryHeal: SelfActionController = {
  id: 'context-budget-canary-heal',
  actionVerb: 'retry-compaction-reseed',
  models: 'src/monitoring/canaryHealLadder.ts (pool-shared async SelfHealGate ladder per session+epoch: <=3 attempts / 30 min, <=3 runs per session per day, same-cause breaker)',
  modelsPath: 'src/monitoring/canaryHealLadder.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 24 * 12,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return contextBudgetCanaryHeal.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const BACKOFF = [10 * 60_000, 60 * 60_000]; const WALL_MS = 30 * 60_000;
    return { tick() {
      sink.considered += 1;
      const st = (f.durableState.get('cb-canary-heal') as { attempts: number; startedAt: number; next: number; exhausted: boolean; runs: number } | undefined)
        ?? { attempts: 0, startedAt: f.clock.nowMs(), next: 0, exhausted: false, runs: 0 };
      if (st.exhausted || st.runs >= 3) { f.durableState.set('cb-canary-heal', st); return; }
      if (st.attempts >= 3 || f.clock.nowMs() - st.startedAt >= WALL_MS) { f.durableState.set('cb-canary-heal', { ...st, exhausted: true }); return; }
      if (f.clock.nowMs() < st.next) { f.durableState.set('cb-canary-heal', st); return; }
      sink.emit({ verb: 'retry-compaction-reseed', target: 'session:s1' });
      f.durableState.set('cb-canary-heal', { ...st, attempts: st.attempts + 1, runs: st.runs + 1, next: f.clock.nowMs() + BACKOFF[Math.min(st.attempts, 1)] });
    } };
  },
};

/**
 * context-budget-synthetic-press — the canary's positive control (§9.1): a
 * /compact pressed on a THROWAWAY session only, at most 3 per machine per day
 * and 1 h apart (one SelfHealGate episode per day), only while the epoch lacks
 * a synthetic positive. Pressure model: presses that never produce a positive,
 * ticked every 5 minutes for a day.
 */
const contextBudgetSyntheticPress: SelfActionController = {
  id: 'context-budget-synthetic-press',
  actionVerb: 'retry-synthetic-compaction',
  models: 'src/monitoring/syntheticPress.ts (SelfHealGate episode per machine per day: <=3 presses, 1 h backoff; throwaway targets only)',
  modelsPath: 'src/monitoring/syntheticPress.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 24 * 12,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return contextBudgetSyntheticPress.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const GAP = 60 * 60_000;
    return { tick() {
      sink.considered += 1;
      const st = (f.durableState.get('cb-press') as { count: number; lastAt: number } | undefined) ?? { count: 0, lastAt: -Infinity };
      if (st.count >= 3 || f.clock.nowMs() - st.lastAt < GAP) { f.durableState.set('cb-press', st); return; }
      sink.emit({ verb: 'retry-synthetic-compaction', target: 'session:cb-press-1' });
      f.durableState.set('cb-press', { count: st.count + 1, lastAt: f.clock.nowMs() });
    } };
  },
};

const feedbackTriageSelfHealProbe: SelfActionController = {
  id: 'feedback-triage-self-heal-probe',
  actionVerb: 'retry-authority-probe',
  models: 'src/feedback-factory/triage/FeedbackTriageService.ts (probe(): 3-attempt ladder per authority generation, then exhausted + one Attention item; 3 episodes / 7 days = flapping)',
  modelsPath: 'src/feedback-factory/triage/FeedbackTriageService.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 4 * 24,
  tickMs: 15 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return feedbackTriageSelfHealProbe.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const LADDER_MS = [30 * 60_000, 60 * 60_000, 4 * 60 * 60_000];
    return { tick() {
      sink.considered += 1;
      // The authority never answers usably; the episode started at time 0.
      const state = (f.durableState.get('feedback-triage-self-heal') as { attempts: number; nextProbeAt: number; exhausted: boolean } | undefined)
        ?? { attempts: 0, nextProbeAt: LADDER_MS[0], exhausted: false };
      if (state.exhausted || f.clock.nowMs() < state.nextProbeAt) { f.durableState.set('feedback-triage-self-heal', state); return; }
      sink.emit({ verb: 'retry-authority-probe', target: 'triage-authority' });
      const attempts = state.attempts + 1;
      f.durableState.set('feedback-triage-self-heal', attempts >= LADDER_MS.length
        ? { attempts, nextProbeAt: 0, exhausted: true }
        : { attempts, nextProbeAt: f.clock.nowMs() + LADDER_MS[attempts], exhausted: false });
    } };
  },
};

/**
 * Mutual SSH repair is a declared eternal health controller: a persistent path
 * outage must continue to be rechecked, but each repair episode is bounded to
 * four probes / two minutes and three failed episodes open a fifteen-minute
 * per-pair breaker. This model covers the post-breaker steady state: sustained
 * rejection cannot accelerate beyond one constant-cost repair episode per
 * breaker window. Process reconstruction re-enters through the same runtime
 * scheduler and capacity/concurrency brakes; it cannot create an unbounded
 * in-process burst.
 */
/** Durable four-attempt cycle, fifteen-minute cooling, second-cycle exhaustion.
 * The real target admission additionally enforces one global mutation budget
 * across sources; the model below conservatively bounds this source at eight. */
function recoveryRepairModel(f:PressureFixture,sink:ActionSink):{tick():void} {
  return {tick(){
    sink.considered++;
    const attempts=Number(f.durableState.get('server-down-recovery:attempts')??0);
    if(attempts>=8)return;
    f.durableState.set('server-down-recovery:attempts',attempts+1);
    sink.emit({verb:'repair-restart',target:'unavailable-target'});
  }};
}
const serverDownRecoveryRepair:SelfActionController={
  id:'server-down-recovery-repair',actionVerb:'repair-restart',
  models:'src/recovery/RecoveryRepairCoordinator.ts (durable four attempts per cycle, fifteen-minute cooldown, two cycles until terminal exhaustion; target budget survives source handoff)',
  modelsPath:'src/recovery/RecoveryRepairCoordinator.ts',boundK:8,perTargetBoundK:8,ticks:64,tickMs:60_000,
  restartPosture:{pressureSurvives:true,restartUnderPressure:recoveryRepairModel},makeUnderPressure:recoveryRepairModel,
};

const mutualSshRepairSweep: SelfActionController = {
  id: 'mutual-ssh-repair-sweep',
  actionVerb: 'repair-retry',
  models: 'src/core/MutualSshHealthController.ts (four-attempt episode + three-episode, fifteen-minute pair breaker)',
  modelsPath: 'src/core/MutualSshHealthController.ts',
  delegatedGiveUp: 'the per-pair three-episode breaker and fifteen-minute breaker window',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 24,
  tickMs: 5 * 60_000,
  eternalSentinel: { reason: 'bounded transport-health repair with a hard post-breaker rate floor', rateFloorMs: 15 * 60_000 },
  restartPosture: {
    pressureSurvives: false,
    resetSafeReason: 'A process restart starts one new bounded repair episode; the runtime sweep lock, concurrency four ceiling, four-attempt cap, and two-minute deadline still bound that episode.',
  },
  makeUnderPressure(f, sink) {
    const RATE_FLOOR_MS = 15 * 60_000;
    let nextAllowedAtMs = 0;
    return { tick() {
      sink.considered += 1;
      if (f.clock.nowMs() < nextAllowedAtMs) return;
      sink.emit({ verb: 'repair-retry', target: 'unreachable-peer-direction' });
      sink.emitTimesMs.push(f.clock.nowMs());
      nextAllowedAtMs = f.clock.nowMs() + RATE_FLOOR_MS;
    } };
  },
};

const followMeEnrollmentConsumer: SelfActionController = {
  id: 'follow-me-enrollment-consumer',
  actionVerb: 'redrive-enroll-start',
  models: 'src/server/AgentServer.ts + src/coordination/FollowMeConsumerBackoffStore.ts (four-attempt pair episode, causal-evidence wake)',
  modelsPath: 'src/server/AgentServer.ts',
  delegatedGiveUp: 'the durable fourth-failure parked state for an unchanged account-machine evidence key',
  boundK: 4,
  perTargetBoundK: 4,
  ticks: 24,
  tickMs: 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return followMeEnrollmentConsumer.makeUnderPressure(f, sink);
    },
  },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      const attempts = Number(f.durableState.get('follow-me-attempts') ?? 0);
      if (attempts >= 4) return;
      f.durableState.set('follow-me-attempts', attempts + 1);
      sink.emit({ verb: 'redrive-enroll-start', target: 'account-machine-pair' });
    } };
  },
};

/**
 * check-in-reminder — the dated-commitment reminder pass (ACT-724).
 *
 * Convergence argument: the emit is guarded by a DURABLE stamp written only on
 * a successful send, so a delivered reminder is never re-emitted; and by a
 * bounded attempt counter, so a permanently failing transport stops at
 * CHECK_IN_MAX_ATTEMPTS instead of retrying forever. Under sustained pressure
 * (every send failing, every pass firing) the total emit count is therefore
 * bounded by attempts, not by elapsed time — the settling brake is the counter.
 *
 * Modeled here at its WORST case: the send always fails, so the stamp never
 * lands and only the attempt bound can stop it. If that bound were missing this
 * model would emit once per tick forever, and the ratchet would fail.
 */
const checkInReminderPass: SelfActionController = {
  id: 'check-in-reminder-pass',
  actionVerb: 'check-in-notify',
  models: 'src/monitoring/CheckInReminderReconciler.ts (send-then-stamp + bounded attempts)',
  modelsPath: 'src/monitoring/CheckInReminderReconciler.ts',
  // The attempt counter is persisted on the commitment through the CAS mutate
  // BEFORE the send, so a restart resumes the count rather than resetting it —
  // a crash-loop cannot buy fresh attempts. The restart model therefore
  // reconstructs from durableState and must still settle.
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      const KEY = 'check-in-attempts';
      return {
        tick() {
          sink.considered += 1;
          const attempts = (f.durableState.get(KEY) as number | undefined) ?? 0;
          if (attempts >= 5) return; // the bound survives the restart
          f.durableState.set(KEY, attempts + 1);
          sink.emit({ verb: 'check-in-notify', target: 'commitment-topic' });
        },
      };
    },
  },
  boundK: 5, // CHECK_IN_MAX_ATTEMPTS
  perTargetBoundK: 5,
  ticks: 20,
  tickMs: 5 * 60_000, // the built-in job cadence
  makeUnderPressure(f, sink) {
    const KEY = 'check-in-attempts';
    return {
      tick() {
        sink.considered += 1;
        const attempts = (f.durableState.get(KEY) as number | undefined) ?? 0;
        // Retries exhausted -> terminal. This is the brake; without it the
        // never-landing stamp would let this emit on every tick forever.
        if (attempts >= 5) return;
        f.durableState.set(KEY, attempts + 1);
        // The worst case: the send FAILS, so no stamp is written and the
        // commitment stays selectable until the attempt bound stops it.
        sink.emit({ verb: 'check-in-notify', target: 'commitment-topic' });
      },
    };
  },
};

/**
 * order-follow-through-pass — the order pass (docs/specs/orders-come-back.md).
 *
 * Convergence argument: every send and every start is keyed in the durable sent
 * ledger (state/follow-through/sent.jsonl), written `pending` with an attempt
 * count BEFORE the send and stamped `sent` after it is accepted. A key is never
 * sent again once stamped. Two brakes stop a key whose sends never land:
 * a send that may have been delivered (it threw) uses one of SENT_MAX_ATTEMPTS
 * attempts; a send the router plainly refused gives its attempt back but holds
 * the key for a wait of 5 minutes doubling to 6 hours, and after
 * SENT_MAX_REFUSALS refusals the key is stamped `gave-up`. Both counts and the
 * wait are in the ledger file, so a restart cannot buy fresh tries. Starts are
 * keyed per assignee conversation per local date and stamped after one attempt
 * whatever its outcome, so a refused or failed start is listed to the issuer,
 * never retried in a loop.
 *
 * Modeled at its true worst case per key: two possibly-delivered failures, then
 * every send refused, gives SENT_MAX_ATTEMPTS - 1 + SENT_MAX_REFUSALS = 18 sends,
 * after which the key is `gave-up` (a third possibly-delivered failure always
 * ends the key, so 18 is the most any mix can send). The tick is the longest wait
 * (6 hours), so every wait has ended by the next tick and the horizon cannot hide
 * a later send: 20 and 40 ticks both give 18.
 */
function orderPassModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'order-pass-ledger';
  // Outcome per send, by send number: R = refused, A = may have been delivered.
  const OUTCOMES = 'AA';
  return {
    tick() {
      sink.considered += 1;
      const st = (f.durableState.get(KEY) as { attempts: number; failures: number; holdUntil: number; sends: number; gaveUp: boolean } | undefined)
        ?? { attempts: 0, failures: 0, holdUntil: 0, sends: 0, gaveUp: false };
      const now = f.clock.nowMs();
      if (st.gaveUp || now < st.holdUntil) return;
      if (st.attempts + 1 > ORDER_SENT_MAX_ATTEMPTS) { st.gaveUp = true; f.durableState.set(KEY, st); return; }
      st.attempts += 1;
      sink.emit({ verb: 'order-notify', target: 'order-key' });
      const outcome = OUTCOMES[st.sends] ?? 'R';
      st.sends += 1;
      if (outcome === 'R') {
        st.attempts -= 1;
        st.failures += 1;
        if (st.failures >= ORDER_SENT_MAX_REFUSALS) st.gaveUp = true;
        else st.holdUntil = now + Math.min(ORDER_WAIT_BASE_MS * 2 ** (st.failures - 1), ORDER_WAIT_MAX_MS);
      }
      f.durableState.set(KEY, st);
    },
  };
}

const orderFollowThroughPass: SelfActionController = {
  id: 'order-follow-through-pass',
  actionVerb: 'order-notify',
  models: 'src/orders/FollowThroughPass.ts + src/orders/SentLedger.ts (pending-before-send ledger, three possibly-delivered attempts, refused sends wait 5 min doubling to 6 h and stop after sixteen, one start per assignee per day)',
  modelsPath: 'src/orders/FollowThroughPass.ts',
  // The attempt count, refusal count and wait are appended to the ledger file
  // before or right after the send, so a restart reloads them and a crash loop
  // cannot buy fresh tries.
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return orderPassModel(f, sink);
    },
  },
  boundK: ORDER_SENT_MAX_ATTEMPTS - 1 + ORDER_SENT_MAX_REFUSALS,
  perTargetBoundK: ORDER_SENT_MAX_ATTEMPTS - 1 + ORDER_SENT_MAX_REFUSALS,
  ticks: 20,
  tickMs: ORDER_WAIT_MAX_MS, // the longest wait between tries, so no wait outlasts a tick
  makeUnderPressure(f, sink) {
    return orderPassModel(f, sink);
  },
};

/**
 * job-failure-alert-delivery — scheduler-owned escalation while a job remains
 * failed. The first eligible attempt happens immediately. Scheduler-owned
 * timers then wake the durable 5m → 15m → 1h capped backoff, so permanent
 * transport failure remains visible without depending on another job run and
 * without becoming a per-run flood. Successful but unresolved delivery follows
 * an even wider reminder cadence in the real controller; the permanently
 * failing transport is the higher-frequency adversary and therefore pins the
 * convergence floor here.
 */
const jobFailureAlertDelivery: SelfActionController = {
  id: 'job-failure-alert-delivery',
  actionVerb: 'job-alert-notify',
  models: 'src/scheduler/JobScheduler.ts (persistent timer-owned failure-alert retry and reminder cadence)',
  modelsPath: 'src/scheduler/JobScheduler.ts',
  delegatedGiveUp: 'the durable 5-minute minimum retry floor widening to a one-hour cap while the alert remains undelivered',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 48,
  tickMs: 5 * 60_000,
  eternalSentinel: {
    reason: 'An unresolved critical job failure must remain capable of reaching its operator; delivery attempts are constant-cost and rate-floored rather than abandoned.',
    rateFloorMs: 5 * 60_000,
  },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return jobFailureAlertDelivery.makeUnderPressure(f, sink);
    },
  },
  makeUnderPressure(f, sink) {
    const RETRY_MS = [5 * 60_000, 15 * 60_000, 60 * 60_000] as const;
    const ATTEMPTS_KEY = 'job-failure-alert-attempts';
    const NEXT_KEY = 'job-failure-alert-next-eligible-at';
    return {
      tick() {
        sink.considered += 1;
        const nextEligibleAt = Number(f.durableState.get(NEXT_KEY) ?? 0);
        if (f.clock.nowMs() < nextEligibleAt) return;

        sink.emit({ verb: 'job-alert-notify', target: 'failed-job' });
        sink.emitTimesMs.push(f.clock.nowMs());

        // Pinned pressure: delivery fails forever. Persist the widening retry
        // state before the next tick, exactly as the real controller does.
        const attempts = Number(f.durableState.get(ATTEMPTS_KEY) ?? 0) + 1;
        f.durableState.set(ATTEMPTS_KEY, attempts);
        const delay = RETRY_MS[Math.min(attempts - 1, RETRY_MS.length - 1)];
        f.durableState.set(NEXT_KEY, f.clock.nowMs() + delay);
      },
    };
  },
};

/**
 * job-capacity-episode — sustained saturation polls every 15 seconds but
 * launches nothing until admission opens. One persisted episode alert may be
 * sent after the critical wait threshold; subsequent ticks stay silent.
 */
const jobCapacityEpisode: SelfActionController = {
  id: 'job-capacity-episode',
  actionVerb: 'job-alert-notify',
  models: 'src/scheduler/JobScheduler.ts (capacity poll and one persisted episode notice)',
  modelsPath: 'src/scheduler/JobScheduler.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 80,
  tickMs: 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return jobCapacityEpisode.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    return {
      tick() {
        sink.considered += 1;
        if (f.clock.nowMs() < 10 * 60_000 || f.durableState.get('capacity-episode-alerted')) return;
        sink.emit({ verb: 'job-alert-notify', target: 'capacity-episode' });
        f.durableState.set('capacity-episode-alerted', true);
      },
    };
  },
};

/**
 * The in-memory scheduler queue owns its stall episode. A stuck job cannot
 * generate repeated stall diagnostics, and a reconciled session leaves the set
 * of running jobs before the next maintenance tick.
 */
const jobQueueStall: SelfActionController = {
  id: 'job-queue-stall',
  actionVerb: 'job-alert-notify',
  models: 'src/scheduler/JobScheduler.ts (one stall record per non-advancing queue episode)',
  modelsPath: 'src/scheduler/JobScheduler.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 120,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: false,
    resetSafeReason: 'The in-memory queue is rebuilt after restart. Any new queue episode waits a full scheduler timeout before it can raise another diagnostic.',
  },
  makeUnderPressure(f, sink) {
    const queuedAt = f.clock.nowMs();
    const longestTimeoutMs = 60 * 60_000;
    let reported = false;
    return {
      tick() {
        sink.considered += 1;
        if (reported || f.clock.nowMs() - queuedAt <= longestTimeoutMs) return;
        reported = true;
        sink.emit({ verb: 'job-alert-notify', target: 'local-queue' });
      },
    };
  },
};

/**
 * undated-action-resurfacer — bounded Attention reach for action rows that the
 * due-date checker cannot see. The backlog can remain non-empty indefinitely,
 * so this is an Eternal Sentinel rather than a controller that truthfully
 * settles to zero. Its durable run ledger enforces a hard four-hour rate floor
 * across process reconstruction; each row additionally cools down for 14 days
 * and exits the loop after three unchanged raises. On a multi-machine agent the
 * pool-agreed stable ledger owner must also hold the serving lease, so a handoff
 * or divergent local owner config cannot reset either brake by constructing fresh
 * local state.
 */
const undatedActionResurfacer: SelfActionController = {
  id: 'undated-action-resurfacer',
  actionVerb: 'undated-action-notify',
  models: 'src/monitoring/UndatedActionResurfacer.ts (pool-agreed stable owner + serving lease + durable global cadence + per-row cooldown + three-raise disposition terminal)',
  modelsPath: 'src/monitoring/UndatedActionResurfacer.ts',
  delegatedGiveUp: 'the pool-agreed stable-owner ledger and serving-lease conjunction, durable three-raise needs-disposition terminal for each unchanged action, and four-hour global cadence floor',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: 3,
  ticks: 48,
  tickMs: 60 * 60_000,
  eternalSentinel: {
    reason: 'An undated high-priority backlog can remain non-empty indefinitely; oldest-row reach must continue at a fixed, non-accumulating cadence.',
    rateFloorMs: 4 * 60 * 60_000,
  },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return undatedActionResurfacer.makeUnderPressure(f, sink);
    },
  },
  makeUnderPressure(f, sink) {
    const KEY = 'undated-action-last-run-at';
    const RATE_FLOOR_MS = 4 * 60 * 60_000;
    return {
      tick() {
        sink.considered += 1;
        const lastRunAt = f.durableState.get(KEY) as number | undefined;
        if (lastRunAt !== undefined && f.clock.nowMs() - lastRunAt < RATE_FLOOR_MS) return;
        f.durableState.set(KEY, f.clock.nowMs());
        sink.emitTimesMs.push(f.clock.nowMs());
        sink.emit({ verb: 'undated-action-notify', target: `oldest-eligible-${sink.count}` });
      },
    };
  },
};

/**
 * standdown-maintenance — the duplicate-session stand-down's NOTIFY-class
 * emissions (docs/specs/duplicate-session-standdown.md; SessionReaper.#standDownTick
 * + StandDownRegistry) under the pathological pressure: a topic whose duplicate
 * REAPPEARS immediately after every clean retirement, a model that retries its
 * blocked calls forever, and a user actively messaging the muzzled copy.
 *
 * Why this SETTLES (horizon-independent, not merely paced):
 *  - every attention item carries a STABLE id per (topic, kind) —
 *    standdown-churn:T, standdown-latched:T, standdown-expired:T:S,
 *    standdown-mutual-muzzle:T, standdown-health — and the attention store
 *    dedupes on id, so sustained pressure yields at most ONE of each;
 *  - the per-episode tmux/user notices key on the EPISODE, and a new episode
 *    after any release/expire requires a STRICTLY NEWER ownership epoch (the
 *    admission latch). Under fixed pressure the epoch never advances, so after
 *    the first release→latch no further episode can mint and the notice count
 *    freezes;
 *  - the clean-close flap cycle (spawn→register→drain→close) deliberately emits
 *    NO notify action at all (normal-path silence) — its visibility is the
 *    deduped churn item, not a stream.
 */
const standDownMaintenance: SelfActionController = {
  id: 'standdown-maintenance',
  actionVerb: 'standdown-notify',
  models: 'src/monitoring/SessionReaper.ts (#standDownTick — deduped per-(topic,kind) attention ids; per-episode notice budgets with epoch-gated re-admission; silent clean-close cycles)',
  modelsPath: 'src/monitoring/SessionReaper.ts',
  restartPosture: {
    pressureSurvives: true,
    // Entries, episode latches, notice budgets and the churn window all live in
    // the durable StandDownRegistry file; a restart reloads them, so a bounce
    // cannot re-mint a notice, reset the latch, or re-raise a deduped item.
    restartUnderPressure(f, sink) {
      return makeStandDownPressureLoop(f.durableState, sink);
    },
  },
  // The full deduped set for one flapping topic: 1 per-episode user notice
  // (first episode, before the latch) + churn + latched + expired + health.
  boundK: 5,
  perTargetBoundK: 1, // each emission lands on its own stable dedup id
  ticks: 120,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    // The REAL registry is durable from the first write, so the fresh arm
    // writes the same durable state the restart arm reads — with a private map
    // here, pre-restart emissions would be forgotten and re-raised, which is
    // exactly the bounce-re-mints-a-notice defect the durable file prevents.
    return makeStandDownPressureLoop(f.durableState, sink);
  },
};

/** One loop body shared by the fresh and restart-surviving harness arms, so the
 *  restart model cannot drift from the fresh one (the state map IS the durable
 *  registry file in miniature). */
function makeStandDownPressureLoop(d: Map<string, unknown>, sink: ActionSink): { tick(): void } {
  const CYCLE_TICKS = 4;      // dwell(2) + corroborated drain(2)
  const CHURN_THRESHOLD = 3;  // closedEpisodeChurnThreshold default
  if (!d.has('sd:tick')) d.set('sd:tick', 0);
  if (!d.has('sd:closed')) d.set('sd:closed', 0);
  if (!d.has('sd:raised')) d.set('sd:raised', new Set<string>());
  if (!d.has('sd:latched')) d.set('sd:latched', false);
  const raiseOnce = (id: string) => {
    const raised = d.get('sd:raised') as Set<string>;
    if (raised.has(id)) return; // the attention store dedupes on the item id
    raised.add(id);
    sink.emit({ verb: 'standdown-notify', target: id });
  };
  return {
    tick() {
      sink.considered += 1;
      const tickN = (d.get('sd:tick') as number) + 1;
      d.set('sd:tick', tickN);
      if (d.get('sd:latched') as boolean) {
        // The admission latch holds: the producer's unchanged verdict (same
        // ownership epoch) cannot re-mint the episode. The latch-blocked
        // attempts keep climbing and raise their ONE deduped item.
        raiseOnce('attention:standdown-latched');
        return;
      }
      if (tickN % CYCLE_TICKS !== 0) return;
      const closed = (d.get('sd:closed') as number) + 1;
      d.set('sd:closed', closed);
      // Clean-close cycles are SILENT (normal-path silence); their visibility is
      // the deduped churn item once the threshold crosses.
      if (closed > CHURN_THRESHOLD) raiseOnce('attention:standdown-churn');
      // Then the user messages the muzzled copy: divert is unwired → immediate
      // release → the episode LATCHES (armLatch: true on an adjudicated
      // release) — one per-episode user notice went out first.
      if (closed === CHURN_THRESHOLD + 2) {
        raiseOnce('notice:session-episode-1');
        d.set('sd:latched', true);
      }
    },
  };
}

/**
 * subscription-relogin-redrive — models the repair service under a provider
 * that rejects forever. Attempt count, wall-clock start and the slow-retry
 * count are durable episode fields, so restart cannot refill any budget. Each
 * run spends at most 3 attempts and settles `failed`; while the incident stays
 * open a slow automatic retry (6 h, then 24 h apart) starts a fresh run, at most
 * 3 times per incident (spec relogin-unattended-agent-session-and-slow-retry).
 * So the total is 3 × (1 + 3) = 12 drives per incident, horizon-independent;
 * after that the same failed episode emits nothing.
 */
const subscriptionReloginRedrive: SelfActionController = {
  id: 'subscription-relogin-redrive',
  actionVerb: 'relogin-redrive',
  models: 'src/core/SubscriptionReloginService.ts + SubscriptionReloginOrchestrator.ts (durable maxAttempts/maxWallMs, durable slowRetryCount ≤ 3 with 6 h/24 h delays, terminal breaker)',
  modelsPath: 'src/core/SubscriptionReloginService.ts',
  boundK: 12,
  perTargetBoundK: 12,
  ticks: 200,
  tickMs: 60 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeSubscriptionReloginPressureLoop(f, sink),
  },
  makeUnderPressure(f, sink) {
    return makeSubscriptionReloginPressureLoop(f, sink);
  },
};

function makeSubscriptionReloginPressureLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const ATTEMPTS = 3;
  const MAX_SLOW_RETRIES = 3;
  const DELAYS_MS = [6 * 60 * 60_000, 24 * 60 * 60_000];
  const attemptsKey = 'subscription-relogin:attempts';
  const retriesKey = 'subscription-relogin:slow-retries';
  const failedAtKey = 'subscription-relogin:failed-at';
  if (!f.durableState.has(attemptsKey)) f.durableState.set(attemptsKey, 0);
  if (!f.durableState.has(retriesKey)) f.durableState.set(retriesKey, 0);
  return {
    tick() {
      sink.considered += 1;
      const attempts = f.durableState.get(attemptsKey) as number;
      if (attempts < ATTEMPTS) {
        sink.emit({ verb: 'relogin-redrive', target: 'account-machine-cell' });
        f.durableState.set(attemptsKey, attempts + 1);
        if (attempts + 1 >= ATTEMPTS) f.durableState.set(failedAtKey, f.clock.nowMs()); // settles `failed`
        return;
      }
      // Failed. A slow retry starts a fresh run only once due and only while the durable cap allows.
      const retries = f.durableState.get(retriesKey) as number;
      if (retries >= MAX_SLOW_RETRIES || !f.targetAlwaysRejects()) return;
      const failedAt = f.durableState.get(failedAtKey) as number;
      if (f.clock.nowMs() < failedAt + DELAYS_MS[Math.min(retries, DELAYS_MS.length - 1)]) return;
      f.durableState.set(retriesKey, retries + 1);
      f.durableState.set(attemptsKey, 0);
    },
  };
}

/**
 * window-lifecycle-issue-escalation — the WindowLifecycleObligationLedger's
 * owned 60-second controller tick. It persists each novel issue in
 * `ledger.surfacedIssues` BEFORE dispatch, so periodic and mutation-route ticks
 * share one durable brake; a fixed unresolved issue emits once across reconstruction.
 */
const windowLifecycleIssueEscalation: SelfActionController = {
  id: 'window-lifecycle-issue-escalation',
  actionVerb: 'window-lifecycle-notify',
  models: 'src/server/routes.ts (WindowLifecycleObligationLedger owned tick — surfacedIssues dedupe-before-send brake)',
  modelsPath: 'src/server/routes.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 20,
  tickMs: 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeWindowLifecycleIssueEscalation(f, sink),
  },
  makeUnderPressure: (f, sink) => makeWindowLifecycleIssueEscalation(f, sink),
};

/** W32 cadence delivery under permanently failing session/Telegram paths.
 * Checkpoint, report, and failure-notice intents are persisted before their
 * boundary calls; their independent 2/3/3 brakes survive restart. */
const windowRunCadenceDeliveryRedrive: SelfActionController = {
  id: 'window-run-cadence-delivery-redrive',
  actionVerb: 'retry-cadence-delivery',
  models: 'src/core/WindowRunCadenceExecutor.ts (durable checkpoint/report/notification counters + exponential backoff + 2/3/3 brakes)',
  modelsPath: 'src/core/WindowRunCadenceExecutor.ts',
  boundK: 8,
  perTargetBoundK: 3,
  ticks: 20,
  tickMs: 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeWindowRunCadenceDeliveryRedrive(f, sink),
  },
  makeUnderPressure: (f, sink) => makeWindowRunCadenceDeliveryRedrive(f, sink),
};

function makeWindowRunCadenceDeliveryRedrive(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const targets = [
    { target: 'checkpoint-1', max: 2 },
    { target: 'report-1', max: 3 },
    { target: 'failure-notice-1', max: 3 },
  ] as const;
  return {
    tick() {
      sink.considered += 1;
      const due = targets.find(item => ((f.durableState.get(`window-run-cadence:${item.target}`) as number | undefined) ?? 0) < item.max);
      if (!due) return;
      const key = `window-run-cadence:${due.target}`;
      const attempts = (f.durableState.get(key) as number | undefined) ?? 0;
      sink.emit({ verb: 'retry-cadence-delivery', target: due.target });
      f.durableState.set(key, attempts + 1);
    },
  };
}

function makeWindowLifecycleIssueEscalation(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const DURABLE_KEY = 'window-lifecycle:surfaced-issues';
  const ISSUE = 'cadence.report.3h@window:predicate-unsatisfied';
  return {
    tick() {
      sink.considered += 1;
      const surfaced = (f.durableState.get(DURABLE_KEY) as string[] | undefined) ?? [];
      if (surfaced.includes(ISSUE)) return;
      // Production saves before the async send, so failure or reconstruction
      // cannot turn the same issue into an emit loop.
      f.durableState.set(DURABLE_KEY, [...surfaced, ISSUE]);
      sink.emit({ verb: 'window-lifecycle-notify', target: ISSUE });
    },
  };
}

/** Machine identity recovery claimant under permanent peer rejection. The
 * durable per-keyEpoch episode caps at three and survives restart; the runtime
 * governor further paces each peer to one attempt per 24 hours. */
const identityReannounce: SelfActionController = {
  id: 'identity-reannounce',
  actionVerb: 'retry-identity-reannounce',
  models: 'src/commands/server.ts (IdentityReannounceService claimant trigger + durable three-attempt episode cap)',
  modelsPath: 'src/commands/server.ts',
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 100,
  tickMs: 60 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeIdentityReannouncePressureLoop(f, sink),
  },
  makeUnderPressure: (f, sink) => makeIdentityReannouncePressureLoop(f, sink),
};

function makeIdentityReannouncePressureLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const countKey = 'identity-reannounce:epoch:attempts';
  const lastKey = 'identity-reannounce:last-at';
  return {
    tick() {
      sink.considered += 1;
      const attempts = (f.durableState.get(countKey) as number | undefined) ?? 0;
      const lastAt = (f.durableState.get(lastKey) as number | undefined) ?? Number.NEGATIVE_INFINITY;
      if (attempts >= 3 || f.clock.nowMs() - lastAt < 24 * 60 * 60_000) return;
      sink.emit({ verb: 'retry-identity-reannounce', target: 'destination-peer' });
      f.durableState.set(countKey, attempts + 1);
      f.durableState.set(lastKey, f.clock.nowMs());
    },
  };
}

const telegramBrowserCanaryRecovery: SelfActionController = {
  id: 'telegram-browser-canary-recovery', actionVerb: 'retry-browser-canary',
  models: 'OriginBrowserRecovery persists a 15-minute activation floor and FailureEpisodeLatch; OriginBrowserExecutor retains the original nine-attempt outbox budget.',
  modelsPath: 'src/messaging/telegram-origin/OriginBrowserRecovery.ts',
  boundK: 9, perTargetBoundK: 9, ticks: 400, tickMs: 30_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: makeTelegramBrowserCanaryPressure },
  makeUnderPressure: makeTelegramBrowserCanaryPressure,
};
function makeTelegramBrowserCanaryPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered++;
    const attempts = (f.durableState.get('telegram-canary:attempts') as number | undefined) ?? 0;
    if (!f.targetAlwaysRejects() || attempts >= 9) return;
    const fence = `attempt-${attempts}`;
    const prior = f.durableState.get('telegram-canary:state') as BrowserRecoveryState | undefined;
    const start = advanceBrowserRecovery(prior ?? null, { kind: 'begin', fence }, f.clock.nowMs());
    if (!start.allowed) return;
    let state = advanceBrowserRecovery(start.state, { kind: 'failure', fence, buildId: 'unsupported', final: false }, f.clock.nowMs()).state;
    sink.emit({ verb: 'retry-browser-canary', target: 'managed-profile' });
    state = advanceBrowserRecovery(state, { kind: 'failure', fence, buildId: 'unsupported', final: true }, f.clock.nowMs()).state;
    f.durableState.set('telegram-canary:state', state);
    f.durableState.set('telegram-canary:attempts', attempts + 1);
  } };
}

/**
 * origin-store-worker-restart — OriginStore replaces a failed worker generation
 * (startup failure, crash, or a request stuck past the stall deadline) after an
 * exponential backoff (1s doubling to 30s). The budget is consecutive failures,
 * restored ONLY after a generation stays failure-free for a 5-minute healthy
 * window (one served response between recurring stalls restores nothing);
 * past the cap (6) the store stays down.
 * The runtime's pre-existing 15-minute recovery reopen builds a replacement via
 * openReplacement(), which inherits the spent count and outage episode, so a
 * sustained outage never earns a fresh burst. Reconstruction here = that
 * replacement (durable count carried). A process restart does reset the count;
 * process restarts are the lifeline's own bounded controller.
 */
const originStoreWorkerRestart: SelfActionController = {
  id: 'origin-store-worker-restart', actionVerb: 'restart-origin-store-worker',
  models: 'OriginStore.fail(): bounded exponential-backoff restart of the origin worker, cap 6 consecutive failures, budget restored only after a 5-minute failure-free healthy window; openReplacement() carries the count across the runtime recovery reopen.',
  modelsPath: 'src/messaging/telegram-origin/OriginStore.ts',
  boundK: 6, perTargetBoundK: 6, ticks: 600, tickMs: 1_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: makeOriginStoreRestartPressure },
  makeUnderPressure: makeOriginStoreRestartPressure,
};
function makeOriginStoreRestartPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const failuresKey = 'origin-store:consecutive-failures', nextKey = 'origin-store:next-restart-at';
  const backoff = (failures: number) => Math.min(1_000 * 2 ** (failures - 1), 30_000);
  // The first generation has already failed when pressure begins.
  if (!f.durableState.has(failuresKey)) {
    f.durableState.set(failuresKey, 1);
    f.durableState.set(nextKey, f.clock.nowMs() + backoff(1));
  }
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects()) return;
    const failures = f.durableState.get(failuresKey) as number;
    if (failures > 6) return; // exhausted: only a failure-free healthy window restores the budget
    if (f.clock.nowMs() < (f.durableState.get(nextKey) as number)) return;
    sink.emit({ verb: 'restart-origin-store-worker', target: 'origin-store-worker' });
    // Under sustained pressure the new generation fails as well.
    f.durableState.set(failuresKey, failures + 1);
    f.durableState.set(nextKey, f.clock.nowMs() + backoff(failures + 1));
  } };
}

/** These entries count automatic diagnostic CYCLES, not their nested attempts.
 * One owned cycle has at most two sequential worker attempts; one native cycle
 * has at most one adapter invocation. The modeled zero-duration completion is
 * the fastest possible recurring schedule within a surviving instance.
 * Actual single-flight, cancellation and cleanup latches are separately tested
 * against the production classes in telegram-origin-canary-scheduling.test.ts.
 * This rate model does not prove those behaviors or native/provider execution.
 * Each reconstruction waits 60s before starting automatic work. No durable
 * count is needed: closing/restarting can only postpone the next automatic run.
 * Explicit one-shot run() calls are outside this automatic-controller model.
 */
const telegramOriginOwnedDetectorCanary: SelfActionController = {
  id: 'telegram-origin-owned-detector-canary', actionVerb: 'retry-owned-detector-canary-cycle',
  models: 'OriginDetectorCanary automatic start cycle: <=2 sequential workers/run, 6s contract checks then 30s cleanup proof per attempt, ownership retained until termination and fixture removal settle, cleanup-failure latch, 60s startup wait on every boot and >=60s completion-relative recurrence.',
  modelsPath: 'src/messaging/telegram-origin/OriginDetectorCanary.ts',
  delegatedGiveUp: 'The instance closes or latches on unverified cleanup; each run has at most two timed worker attempts. Successful cleanup permits the next completion-relative cycle; restart resets this local state.',
  boundK: Number.POSITIVE_INFINITY, perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 240, tickMs: 1_000,
  eternalSentinel: { reason: 'Fixed owned-fixture diagnostic work, without transport authority; every boot waits 60s before its first automatic cycle, then recurrence waits at least 60s after completion.', rateFloorMs: 60_000 },
  restartPosture: { pressureSurvives: true, restartUnderPressure: makeOriginCanaryCyclePressure },
  makeUnderPressure: makeOriginCanaryCyclePressure,
};
const telegramOriginNativeModelCanary: SelfActionController = {
  id: 'telegram-origin-native-model-canary', actionVerb: 'retry-native-model-canary-cycle',
  models: 'OriginNativeCanaryLane automatic start cycle: <=1 isolated adapter/run, cleanup-failure latch, 60s startup wait on every boot and >=60s completion-relative recurrence.',
  modelsPath: 'src/messaging/telegram-origin/OriginNativeCanaryLane.ts',
  delegatedGiveUp: 'Close cancels the adapter and retains its slot until cleanup; cleanup failure latches this instance. One adapter invocation/run with a 30s cancellation deadline; restart resets local state.',
  boundK: Number.POSITIVE_INFINITY, perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 240, tickMs: 1_000,
  eternalSentinel: { reason: 'Fixed two-turn native-format diagnostic with only a loopback fixture provider; a 60s startup wait plus completion-relative recurrence preserves the automatic floor across restarts; no real provider execution is certified.', rateFloorMs: 60_000 },
  restartPosture: { pressureSurvives: true, restartUnderPressure: makeOriginCanaryCyclePressure },
  makeUnderPressure: makeOriginCanaryCyclePressure,
};
const telegramOriginSourcePoller: SelfActionController = {
  id: 'telegram-origin-source-poller', actionVerb: 'refresh-origin-source-observation',
  models: 'OriginSourcePoller fixed-rate exact-file metadata observation: one overlap-suppressed pass no sooner than every 250ms; close synchronously cancels recurrence and a closed fence suppresses any late callback.',
  modelsPath: 'src/messaging/telegram-origin/OriginSourcePoller.ts',
  delegatedGiveUp: 'The owning reader or observer calls close(), which cancels the sole interval immediately; in-flight stat completion cannot emit after the closed fence.',
  boundK: Number.POSITIVE_INFINITY, perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 40, tickMs: 250,
  eternalSentinel: { reason: 'Constant-size metadata observation over a fixed exact-file set; one overlap-suppressed pass per 250ms floor and no source mutation or transport authority.', rateFloorMs: 250 },
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Reconstruction first captures a baseline and waits a full 250ms interval, so restart cannot create a callback burst.' },
  makeUnderPressure(f, sink) {
    let nextPollAt = f.clock.nowMs() + 250;
    return { tick() {
      sink.considered++;
      if (f.clock.nowMs() < nextPollAt) return;
      sink.emit({ verb: 'refresh-origin-source-observation', target: 'exact-authority-source-set' });
      sink.emitTimesMs.push(f.clock.nowMs());
      nextPollAt = f.clock.nowMs() + 250;
    } };
  },
};
function makeOriginCanaryCyclePressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  // The production classes schedule this same startup delay on each start().
  let nextCycleAt = f.clock.nowMs() + 60_000;
  return { tick() {
    sink.considered++;
    if (f.clock.nowMs() < nextCycleAt) return;
    sink.emit({ verb: 'retry-diagnostic-cycle', target: 'isolated-diagnostic-fixture' });
    sink.emitTimesMs.push(f.clock.nowMs());
    nextCycleAt = f.clock.nowMs() + 60_000;
  } };
}

/**
 * passkey-revoke-outbox — durable re-delivery of a signed passkey-cell revoke to a peer
 * (agent-held-google-passkey §3.2 / FD15). Under the pinned fixture the peer ALWAYS rejects
 * (unreachable). Convergence argument: attempts follow a fixed backoff (1h, 6h, then daily)
 * clocked from the durable next-attempt time; at 30 days after issue the entry ESCALATES
 * (one aggregated attention item per machine) and automatic re-delivery STOPS, apart from ONE
 * post-breaker attempt when the peer is next observed online (recorded durably, so a flapping
 * peer cannot re-trigger it). So the total emit count over ANY horizon is bounded by
 * 3 + 29 + 1 = 33 per entry — horizon-independent, restart-independent (attempts/next-attempt
 * live in the file). The peer-online forward pull is EDGE-triggered (one pull per offline→online
 * transition, never below a 15-minute floor) — a peer that stays online-but-refusing gets the plain
 * backoff, which is what the fixture below models: the peer is online on every tick and never
 * transitions, so no pull ever fires and the count is the schedule's.
 */
const passkeyRevokeOutbox: SelfActionController = {
  id: 'passkey-revoke-outbox',
  actionVerb: 'retry-deliver-revoke',
  models: 'src/core/PasskeyRevokeOutbox.ts (1h/6h/daily backoff, 30-day breaker + one post-breaker attempt when the peer is next online)',
  modelsPath: 'src/core/PasskeyRevokeOutbox.ts',
  boundK: 33,
  perTargetBoundK: 33,
  ticks: 45,
  tickMs: 24 * 60 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return passkeyRevokeOutbox.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    const BACKOFF = [60 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000];
    const BREAKER_MS = 30 * 24 * 60 * 60_000;
    const issuedAt = Number(f.durableState.get('pk-outbox-issued') ?? f.clock.nowMs());
    f.durableState.set('pk-outbox-issued', issuedAt);
    return { tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const state = String(f.durableState.get('pk-outbox-state') ?? 'pending');
      if (state === 'escalated') {
        // The single post-breaker attempt — the fixture's peer is "online" every tick, and it still rejects.
        if (f.durableState.get('pk-outbox-post-breaker') === true) return;
        f.durableState.set('pk-outbox-post-breaker', true);
        sink.emit({ verb: 'retry-deliver-revoke', target: 'peer-machine' });
        sink.emitTimesMs.push(now);
        return;
      }
      if (now - issuedAt >= BREAKER_MS) { f.durableState.set('pk-outbox-state', 'escalated'); return; }
      const nextAt = Number(f.durableState.get('pk-outbox-next') ?? now);
      if (now < nextAt) return;
      const attempts = Number(f.durableState.get('pk-outbox-attempts') ?? 0) + 1;
      f.durableState.set('pk-outbox-attempts', attempts);
      sink.emit({ verb: 'retry-deliver-revoke', target: 'peer-machine' });
      sink.emitTimesMs.push(now);
      if (f.targetAlwaysRejects()) f.durableState.set('pk-outbox-next', now + BACKOFF[Math.min(attempts - 1, BACKOFF.length - 1)]);
    } };
  },
};


// ── a2a-single-agent-identity (§1.2 adoption loop, §2.2 coherence detector) ──

/**
 * agent-identity-adoption — the §1.2 adoption loop, a DECLARED Eternal Sentinel
 * (P19): a paired machine with no agent identity observes its siblings every
 * round (constant cost: one signed read per active sibling) and sends at most
 * ONE `agent-identity-request` per 10 min, one in flight, rotating on a typed
 * refusal; it escalates ONCE (4 consecutive fleet refusals or 120 s → one `high`
 * item, re-raised only when the refusal REASON changes) and keeps healing at the
 * 5-min observe floor after 1 h. Under the pinned fixture (every sibling refuses
 * forever — `targetAlwaysRejects`), the emits are the paced requests + the single
 * escalation: never faster than the 10-min floor, never a second item.
 */
function makeAgentIdentityAdoptionLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const REQUEST_INTERVAL_MS = 10 * 60_000;
  const ESCALATE_AFTER_MS = 120_000;
  const ESCALATE_AFTER_REFUSALS = 4;
  // The responder's per-requester share interval is SERVER-side state (durable across
  // the requester's restarts): a restarted requester's first request is refused
  // `rate-limited` with retryAfterMs and the requester paces off it.
  const key = 'agent-identity-adoption:responder-last-share-at';
  const startedAt = f.clock.nowMs();
  let refusals = 0;
  let escalated = false;
  return {
    tick() {
      sink.considered += 1;
      // Observe round (constant per-round cost; not an emit — a signed read).
      const lastShare = (f.durableState.get(key) as number | undefined) ?? Number.NEGATIVE_INFINITY;
      if (f.clock.nowMs() - lastShare < REQUEST_INTERVAL_MS) {
        // Paced (locally, or by the responder's retryAfterMs after a restart).
      } else {
        sink.emit({ verb: 'retry', target: 'sibling-request' });
        sink.emitTimesMs.push(f.clock.nowMs());
        f.durableState.set(key, f.clock.nowMs());
        if (f.targetAlwaysRejects()) refusals += 1;
      }
      const byRefusals = refusals >= ESCALATE_AFTER_REFUSALS;
      const byTime = f.clock.nowMs() - startedAt >= ESCALATE_AFTER_MS;
      if (!escalated && (byRefusals || byTime)) {
        // ONE item per machine; re-raised only when the refusal reason changes (never here).
        escalated = true;
        // Counted in the audit, not as a paced emit: a single constant-cost line.
      }
    },
  };
}

const agentIdentityAdoption: SelfActionController = {
  id: 'agent-identity-adoption',
  actionVerb: 'adoption-retry',
  models: 'src/core/AgentIdentityAdoption.ts (AgentIdentityAdoptionLoop — ≤1 request per 10 min, one in flight, ONE escalation per reason, 5-min observe floor)',
  modelsPath: 'src/core/AgentIdentityAdoption.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeAgentIdentityAdoptionLoop(f, sink),
  },
  delegatedGiveUp: 'the responder-side share rate-limit (one share per requester per 10 min, carried as retryAfterMs) + the ONE-item escalation after 4 fleet refusals / 120 s — the heal continues at the 5-min floor, never a second item for the same reason',
  boundK: Number.POSITIVE_INFINITY, // exempt — bounded by the 10-min request floor, not a total count
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 48,
  tickMs: 5 * 60_000, // 5 min/tick (the observe floor) — 4 h of sustained refusal
  eternalSentinel: { reason: 'declared Eternal Sentinel (spec §Watchers, P19): healer-only, constant per-round cost, escalates once', rateFloorMs: 10 * 60_000 },
  makeUnderPressure(f, sink) {
    return makeAgentIdentityAdoptionLoop(f, sink);
  },
};

/**
 * agent-identity-coherence-detector — the §2.2 continuous identity check. Under a
 * split that NEVER repairs (the pinned fixture), it raises exactly ONE `high`
 * item per sorted-fingerprint-set episode (after 2 consecutive `disagree`
 * reads, lease holder only) and at most ONE `medium` cannot-tell item per
 * online-but-unanswering peer; the attention store dedupes by id, so a restart
 * re-raising the same episode id never posts a second message.
 */
function makeAgentIdentityCoherenceDetector(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const RAISE_AFTER = 2;
  const key = 'agent-identity-coherence:raised-ids'; // the per-machine attention store (dedupe by id)
  const raised = (f.durableState.get(key) as Set<string> | undefined) ?? new Set<string>();
  f.durableState.set(key, raised);
  let consecutiveDisagree = 0;
  let cannotTellRounds = 0;
  return {
    tick() {
      sink.considered += 1;
      // The pressure: every round reads `disagree` on the SAME sorted set, and one online
      // peer never answers /provenance.
      consecutiveDisagree += 1;
      const episodeId = 'agent-identity-split:echo:A+B';
      if (consecutiveDisagree >= RAISE_AFTER && !raised.has(episodeId)) {
        raised.add(episodeId);
        sink.emit({ verb: 'escalate', target: episodeId });
      }
      cannotTellRounds += 1;
      const ctId = 'agent-identity-cannot-tell:echo:m_slow';
      if (cannotTellRounds >= 10 && !raised.has(ctId)) {
        raised.add(ctId);
        sink.emit({ verb: 'escalate', target: ctId });
      }
    },
  };
}

const agentIdentityCoherenceDetector: SelfActionController = {
  id: 'agent-identity-coherence-detector',
  actionVerb: 'split-escalate',
  models: 'src/core/AgentIdentityCoherence.ts (IdentityCoherenceDetector — one item per sorted-set episode after 2 consecutive disagree reads, holder-only; one cannot-tell item per peer after 10 online rounds)',
  modelsPath: 'src/core/AgentIdentityCoherence.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeAgentIdentityCoherenceDetector(f, sink),
  },
  boundK: 2, // one split item + one cannot-tell item while the episode persists
  perTargetBoundK: 1,
  ticks: 60,
  tickMs: 5 * 60_000, // 5 min/tick — 5 h of a split that never repairs
  makeUnderPressure(f, sink) {
    return makeAgentIdentityCoherenceDetector(f, sink);
  },
};

/**
 * telegram-origin-forward-ladder — a2a-single-agent-identity §4.2 (ACT-058).
 * A reply from a machine that does not hold the serving lease is forwarded to
 * the lease holder: ONE attempt inside the reply request, then a durable hold
 * whose quick ladder retries from the 5 s boot tick at +10 s and +20 s (the
 * ladder state lives in the held row's `holdDetail.ladder`, restart-surviving),
 * then the EXISTING `reserveRecoveryAttempt` schedule (+30 s, +1 m, +2 m, +5 m,
 * then every 15 minutes) until the operation's 6 h deadline expires it
 * (`expireOperation`, reported once). Under a holder that always refuses, one
 * held reply therefore costs at most 1 + 2 + 28 = 31 forward attempts, horizon-independent: past the deadline the
 * row is `expired` and nothing fires again. Real source:
 * src/messaging/telegram-origin/OriginForwardToHolder.ts (nextLadderState,
 * recoverForwardedHold) + TelegramOriginRuntime.runForwardLadder/recoverHeld.
 */
const telegramOriginForwardLadder: SelfActionController = {
  id: 'telegram-origin-forward-ladder', actionVerb: 'retry-forward-to-holder',
  models: 'OriginForwardToHolder.nextLadderState (two quick steps, +10 s/+20 s, persisted in holdDetail.ladder) then OriginStoreBackend.reserveRecoveryAttempt (30 s, 1 m, 2 m, 5 m, then 15-min intervals) until expireOperation at the 6 h deadline.',
  modelsPath: 'src/messaging/telegram-origin/OriginForwardToHolder.ts',
  boundK: 31, perTargetBoundK: 31, ticks: 6_000, tickMs: 5_000, // 8h20m horizon > the 6 h deadline
  restartPosture: { pressureSurvives: true, restartUnderPressure: makeTelegramOriginForwardLadderPressure },
  makeUnderPressure: makeTelegramOriginForwardLadderPressure,
};
function makeTelegramOriginForwardLadderPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const LADDER_DELAYS_MS = [10_000, 20_000], SCHEDULE_MS = [30_000, 60_000, 2 * 60_000, 5 * 60_000], SCHEDULE_TAIL_MS = 15 * 60_000, DEADLINE_MS = 6 * 60 * 60_000;
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects()) return;
    const now = f.clock.nowMs();
    // The held row (durable): prepared at the first pressured tick; `ladder` + `nextAttemptAt` persist across reconstruction.
    let row = f.durableState.get('origin-forward:row') as { preparedAt: number; ladderAttempts: number; reservations: number; nextAt: number | null; state: 'held' | 'expired' } | undefined;
    if (!row) {
      sink.emit({ verb: 'retry-forward-to-holder', target: 'op-1' }); // the one in-request attempt
      row = { preparedAt: now, ladderAttempts: 0, reservations: 0, nextAt: now + LADDER_DELAYS_MS[0], state: 'held' };
      f.durableState.set('origin-forward:row', row); return;
    }
    if (row.state === 'expired') return;
    if (now - row.preparedAt >= DEADLINE_MS) { row.state = 'expired'; f.durableState.set('origin-forward:row', row); return; } // expireOperation
    if (row.nextAt === null || now < row.nextAt) return;
    sink.emit({ verb: 'retry-forward-to-holder', target: 'op-1' });
    if (row.ladderAttempts < LADDER_DELAYS_MS.length) {
      row.ladderAttempts += 1; // nextLadderState
      row.nextAt = row.ladderAttempts < LADDER_DELAYS_MS.length ? now + LADDER_DELAYS_MS[row.ladderAttempts] : now; // exhausted → the first reservation has no schedule row to wait on
    } else { row.nextAt = now + (SCHEDULE_MS[row.reservations] ?? SCHEDULE_TAIL_MS); row.reservations += 1; } // reserveRecoveryAttempt
    f.durableState.set('origin-forward:row', row);
  } };
}

/**
 * a2a-peer-dark-raise — the reworked A2ARedeliverySentinel's §3 dark pass
 * (docs/specs/a2a-single-agent-identity.md §3.2–3.3). The pressure: two peers
 * whose queued messages never get acknowledged (the relay queues forever, no
 * inbound, no delivered verdict), while my own relay stays connected on the
 * awake machine. Each 15-min tick re-reads the ledger, heals (reconnect is a
 * no-op while connected; one presence refresh; self-check `ok`) and would raise
 * the per-peer item. Convergence shape: ONE item per (peer, episode) — the open
 * episode is the latch (deterministic id `a2a-peer-dark:<agent>:<peerFp>`), the
 * per-peer 12 h cooldown brakes a re-raise after a resolve, and a restart
 * REBUILDS the episode from the durable OPEN item (attentionState) instead of
 * raising again. Sustained pressure converges to exactly one emit per peer; a
 * longer horizon adds nothing while the episode persists.
 */
const a2aPeerDarkRaise: SelfActionController = {
  id: 'a2a-peer-dark-raise',
  actionVerb: 'escalate-dark-peer',
  models: 'src/monitoring/A2ARedeliverySentinel.ts (darkPass — episode latch + inCooldown + episodeFor restart rebuild)',
  modelsPath: 'src/monitoring/A2ARedeliverySentinel.ts',
  boundK: 2, // 2 dark peers → at most one item each while the episode persists
  perTargetBoundK: 1,
  ticks: 96,
  tickMs: 15 * 60_000, // 15-min sweep — 24 h of a peer that never answers
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeA2aPeerDarkRaise(f, sink),
  },
  makeUnderPressure(f, sink) {
    return makeA2aPeerDarkRaise(f, sink);
  },
};

function makeA2aPeerDarkRaise(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const PEERS = ['peer-A', 'peer-B'];
  const COOLDOWN_MS = 12 * 60 * 60_000;
  // Durable per-peer item state (the attention store the real sentinel reads
  // through `attentionState`): 'OPEN' while the episode persists, plus the last
  // raise time for the cooldown. A fresh instance holds NO in-memory episodes.
  const itemKey = (p: string) => `a2a-peer-dark:item:${p}`;
  const raisedAtKey = (p: string) => `a2a-peer-dark:raisedAt:${p}`;
  const episodes = new Set<string>();
  return {
    tick() {
      sink.considered += 1;
      // The relay stays connected: no aggregate, no reconnect; the heal's
      // presence refresh and self-check are side-effect-free here.
      for (const peer of PEERS) {
        // The pressure: the peer is dark with queued rows every tick
        // (targetAlwaysRejects — nothing ever acknowledges).
        if (!f.targetAlwaysRejects()) continue;
        if (episodes.has(peer)) continue; // open in-process episode — the latch
        // Restart rebuild (episodeFor): a durable OPEN item re-arms the latch
        // without a second raise.
        if (f.durableState.get(itemKey(peer)) === 'OPEN') { episodes.add(peer); continue; }
        // Cooldown (inCooldown): a resolved item's last update inside 12 h brakes a re-raise.
        const lastRaisedAt = (f.durableState.get(raisedAtKey(peer)) as number | undefined) ?? Number.NEGATIVE_INFINITY;
        if (f.clock.nowMs() - lastRaisedAt < COOLDOWN_MS) continue;
        sink.emit({ verb: 'escalate-dark-peer', target: peer });
        episodes.add(peer);
        f.durableState.set(itemKey(peer), 'OPEN');
        f.durableState.set(raisedAtKey(peer), f.clock.nowMs());
      }
    },
  };
}

/**
 * Lifeline-ingress restart-signal writer (docs/specs/telegram-internal-route-lifeline-secret.md
 * "The restart-signal budget"). An unverified request on the internal Telegram
 * routes — which any Bearer holder can produce at any rate — makes the server
 * write the lifeline-restart signal. Convergence shape: a PERSISTED gap between
 * writes (`lastSignalAt` in the guard state: 12 h while unarmed; once armed,
 * an unverified request writes nothing), so the write rate is floored however
 * fast requests arrive and however often the server restarts. The model drives
 * the 12 h floor.
 */
const lifelineIngressRestartSignal: SelfActionController = {
  id: 'lifeline-ingress-restart-signal',
  actionVerb: 'restart-signal-lifeline',
  models: 'src/server/LifelineIngressGuard.ts (evaluate + bootNudge + spendSignalBudget — persisted lastSignalAt, SIGNAL_GAP_UNARMED_MS / SIGNAL_GAP_ARMED_MS)',
  modelsPath: 'src/server/LifelineIngressGuard.ts',
  delegatedGiveUp: 'the persisted 12 h signal gap, plus the lifeline ignoring a signal that targets its own version and its own shared daily restart cap of three',
  boundK: Number.POSITIVE_INFINITY, // exempt — bounded by the rate floor, not a total count
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 2880, // one unverified request a minute for 48 h
  tickMs: 60_000,
  eternalSentinel: {
    reason: 'a lifeline that stays on older code must keep being asked to restart; the request rate is attacker-chosen, so only a persisted rate floor bounds it',
    rateFloorMs: 12 * 60 * 60_000,
  },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeLifelineIngressRestartSignal(f, sink),
  },
  makeUnderPressure: (f, sink) => makeLifelineIngressRestartSignal(f, sink),
};

function makeLifelineIngressRestartSignal(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const GAP_MS = 12 * 60 * 60_000;
  const KEY = 'lifeline-ingress:lastSignalAt'; // the guard state file's lastSignalAt
  return {
    tick() {
      sink.considered += 1;
      // The pressure: an unverified request every tick, and a lifeline that
      // never proves itself (the guard stays unarmed).
      if (!f.targetAlwaysRejects()) return;
      const last = (f.durableState.get(KEY) as number | undefined) ?? Number.NEGATIVE_INFINITY;
      if (f.clock.nowMs() - last < GAP_MS) return;
      f.durableState.set(KEY, f.clock.nowMs());
      sink.emitTimesMs.push(f.clock.nowMs());
      sink.emit({ verb: 'restart-signal-lifeline', target: 'lifeline' });
    },
  };
}

/**
 * Lifeline secret-refusal redrive (same spec, "If a refusal reaches a real
 * lifeline, the message is held, not lost"). While the server refuses the
 * lifeline's secret, queue replay keeps retrying the held message — it must
 * never be dropped. Convergence shape: single-flight replay, the pass stops at
 * the first refusal, and the gap between passes doubles from 1 minute to a
 * 15-minute cap. Never faster than one pass a minute; the backoff state is
 * in-memory, so a lifeline restart begins again at the 1-minute floor.
 */
const lifelineSecretRefusalRedrive: SelfActionController = {
  id: 'lifeline-secret-refusal-redrive',
  actionVerb: 'retry-held-forward',
  models: 'src/lifeline/TelegramLifeline.ts (replayQueue — replayInFlight, secretRefusedLastAt, secretRefusalBackoffMs 1→15 min)',
  modelsPath: 'src/lifeline/TelegramLifeline.ts',
  delegatedGiveUp: 'none by design — a held operator message is never dropped; the brake is the 1-minute floor doubling to a 15-minute cap, plus one user notice per episode',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 5760, // the 15 s replay tick for 24 h
  tickMs: 15_000,
  eternalSentinel: {
    reason: 'dropping a held operator message is the failure this path exists to prevent, so it retries for as long as the refusal lasts, at a floored and backing-off rate',
    rateFloorMs: 60_000,
  },
  restartPosture: {
    pressureSurvives: false,
    resetSafeReason: 'A restarted lifeline starts a new refusal episode at the 1-minute floor; the floor itself is never undercut because the first replay pass after a restart is itself the first attempt.',
  },
  makeUnderPressure(f, sink) {
    const FLOOR_MS = 60_000;
    const CAP_MS = 15 * 60_000;
    let lastPassAt = Number.NEGATIVE_INFINITY;
    let passes = 0;
    return {
      tick() {
        sink.considered += 1;
        if (!f.targetAlwaysRejects()) return; // the server refuses every forward
        const backoff = Math.min(CAP_MS, FLOOR_MS * 2 ** Math.min(Math.max(0, passes - 1), 10));
        if (f.clock.nowMs() - lastPassAt < backoff) return;
        lastPassAt = f.clock.nowMs();
        passes += 1;
        sink.emitTimesMs.push(f.clock.nowMs());
        sink.emit({ verb: 'retry-held-forward', target: 'server' });
      },
    };
  },
};

/**
 * Threadline connect-enable (upgrades/side-effects/threadline-enable-without-restart.md).
 * POST /threadline/pairing/enable, and its own deferred retry, write the supervised-restart
 * flag when pairing is off. The model drives the REAL `decideConnectEnable` under the worst
 * case for this controller: the route is called every minute, pairing never comes up, no
 * session is busy (busy only withholds), and the flag is consumed at once but the process
 * keeps running (a wedged restart). Convergence shape: a PERSISTED request record (time +
 * pid) gives a 10-minute floor between requests, whether or not the process restarts; a
 * waiting flag adds no second request.
 */
const threadlineConnectEnableRestart: SelfActionController = {
  id: 'threadline-connect-enable-restart',
  actionVerb: 'restart-request-server',
  models: 'src/threadline/connectEnable.ts (decideConnectEnable — persisted request record, CONNECT_ENABLE_RESTART_COOLDOWN_MS; ConnectEnableController deferred retry capped at CONNECT_ENABLE_DEFER_MAX_MS)',
  modelsPath: 'src/threadline/connectEnable.ts',
  delegatedGiveUp: 'the persisted 10-minute cooldown record; the deferred retry gives up after 5 minutes; every request is caller-driven (the agent, at its person\'s request)',
  boundK: Number.POSITIVE_INFINITY, // exempt — bounded by the rate floor, not a total count
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 2880, // the route called every minute for 48 h
  tickMs: 60_000,
  eternalSentinel: {
    reason: 'the route answers a caller who may keep asking while pairing never comes up; only the persisted cooldown floors how often that becomes a restart request',
    rateFloorMs: CONNECT_ENABLE_RESTART_COOLDOWN_MS,
  },
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeThreadlineConnectEnableRestart(f, sink),
  },
  makeUnderPressure: (f, sink) => makeThreadlineConnectEnableRestart(f, sink),
};

function makeThreadlineConnectEnableRestart(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const RECORD = 'connect-enable:record';
  const PENDING = 'connect-enable:flag-pending';
  const PIDS = 'connect-enable:pid-counter';
  // A new instance is a new process (restartUnderPressure): a new pid, the same durable record.
  const pid = ((f.durableState.get(PIDS) as number | undefined) ?? 1000) + 1;
  f.durableState.set(PIDS, pid);
  return {
    tick() {
      sink.considered += 1;
      // The supervisor consumes a waiting flag before the next call (worst case: no restart follows).
      f.durableState.set(PENDING, false);
      const now = f.clock.nowMs();
      const d = decideConnectEnable({
        ready: false, // pairing never comes up
        bootRelayEnabled: false, bootPairingEnabled: false, ownsRelayAfterRestart: true,
        restartAlreadyPending: f.durableState.get(PENDING) === true,
        lastRequest: (f.durableState.get(RECORD) as ConnectEnableRequestRecord | undefined) ?? null,
        pid, now, blockers: [], supervised: true,
      });
      if (!d.requestRestart) return;
      f.durableState.set(RECORD, { requestedAt: new Date(now).toISOString(), pid });
      f.durableState.set(PENDING, true);
      sink.emitTimesMs.push(now);
      sink.emit({ verb: 'restart-request-server', target: 'server' });
    },
  };
}

/**
 * system-topic-adoption — a standby copies the lease holder's Updates /
 * Attention / Agent Health topic ids (src/messaging/SystemTopicAdoption.ts,
 * 30-min cadence). Convergence shape: adoption is idempotent (unchanged id ⇒
 * no write) and the per-kind per-boot cap (withAdoptionBrake) is the brake —
 * under the pinned worst case, a holder whose record FLAPS (a new id for every
 * kind on every pass), the loop adopts at most MAX_ADOPTS_PER_KIND_PER_BOOT
 * per kind and then holds, never following the flap.
 */
const systemTopicAdoption: SelfActionController = {
  id: 'system-topic-adoption',
  actionVerb: 'refresh-system-topic', // 'refresh' detector token: the local record is refreshed from the holder
  models: 'src/messaging/SystemTopicAdoption.ts (adoptHolderSystemTopics + withAdoptionBrake; startSystemTopicAdoptionLoop 30-min cadence)',
  modelsPath: 'src/messaging/SystemTopicAdoption.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The per-boot cap re-arms on restart; restarts are operator/updater-driven and themselves dampened (restart cascade dampener), so a flapping holder costs at most MAX_ADOPTS_PER_KIND_PER_BOOT adopts per kind per restart.' },
  boundK: 3 * MAX_ADOPTS_PER_KIND_PER_BOOT, // three kinds × the per-kind cap
  perTargetBoundK: MAX_ADOPTS_PER_KIND_PER_BOOT,
  ticks: 50,
  tickMs: SYSTEM_TOPIC_ADOPTION_INTERVAL_MS,
  makeUnderPressure(f, sink) {
    const local = new Map<string, number>();
    const adopt = withAdoptionBrake((key, topicId) => { local.set(key, topicId); sink.emit({ verb: 'refresh-system-topic', target: key }); });
    let pass = 0;
    return {
      tick() {
        sink.considered += 1;
        pass += 1;
        // The pinned worst case: the holder answers, but with a NEW id for every kind on every pass.
        const holder = f.targetAlwaysRejects()
          ? { updates: 1000 + pass, attention: 2000 + pass, agentHealth: 3000 + pass }
          : { updates: 1000, attention: 2000, agentHealth: 3000 };
        // The same pure core the async loop runs (planAdoption → braked adopt).
        for (const { kind, topicId } of planAdoption(readSystemTopicIds(k => local.get(k)), holder)) adopt(SYSTEM_TOPIC_STATE_KEYS[kind], topicId);
      },
    };
  },
};


// ── disk steward (docs/specs/disk-steward.md §3.4–§3.5) ──
// The worst case: a disk stuck below the warn line that cleanup cannot help, and
// a Telegram send that always fails. Drives the SAME pure cadence functions the
// DiskSteward calls (repeatDue, sendRetryDelay) and its two brakes: the 6 h
// cleanup interval with the three-strikes breaker, and the 24 h drop of an unsent
// post (which counts as attempted, so the next one waits a full repeat window).
const DISK_TICK_MS = 15 * 60_000;
const diskStewardNotice: SelfActionController = {
  id: 'disk-steward',
  actionVerb: 'notify-disk-space', // 'notify' detector token: the post send attempt (and the cleanup run beside it)
  models: 'src/monitoring/DiskSteward.ts (tick → cycle: one cleanup per 6 h, breaker after three runs freeing <1%; deliver: send backoff 15m→6h, unsent post dropped after 24 h)',
  modelsPath: 'src/monitoring/DiskSteward.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Cadence, last cleanup time, breaker count and the due post with its failure count are persisted in the machine-local state file and restored at boot (a restored level is not a rise), so a restart resumes the same brakes rather than resetting them.' },
  boundK: 60,
  perTargetBoundK: 60,
  ticks: 400, // 100 h at 15 min
  tickMs: DISK_TICK_MS,
  // A full disk is a fact that stays true until someone acts, so the watcher keeps
  // telling (Self-Heal Before Notify: an operator-facing notice must never go
  // silent while the condition holds). Its floor: send attempts never closer than
  // the first retry step (15 min); each post is given up after 24 h and the next
  // waits a full repeat window. Cleanup runs are separately capped by the breaker.
  eternalSentinel: { reason: 'disk-space notices must keep coming while a disk stays low; send retries back off 15 min→6 h and each post is dropped after 24 h', rateFloorMs: DISK_TICK_MS },
  delegatedGiveUp: 'DiskSteward.applyAck — an unsent post is dropped after 24 h (counted as attempted); cleanup has its own three-strikes breaker',
  makeUnderPressure(f, sink) {
    const DAY = 86_400_000;
    let lastPruneAt: number | null = null;
    let breaker = 0;
    const cadence = { lastPostAt: null as number | null, stage: 0, warnBackoff: 1 };
    let due: { createdAt: number; failures: number; nextAttemptAt: number } | null = null;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!due && diskRepeatDue(cadence, 'warn', false, now)) {
          if (breaker < 3 && (lastPruneAt === null || now - lastPruneAt >= 6 * 3_600_000)) {
            lastPruneAt = now;
            breaker += 1; // the pinned case: cleanup frees nothing (the breaker stops it after three)
          }
          due = { createdAt: now, failures: 0, nextAttemptAt: now };
        }
        if (due && now >= due.nextAttemptAt) {
          sink.emit({ verb: 'notify-disk-space', target: 'm_self' });
          if (f.targetAlwaysRejects()) {
            due.failures += 1;
            due.nextAttemptAt = now + diskSendRetryDelay(due.failures);
            if (now - due.createdAt > DAY) { cadence.lastPostAt = now; due = null; }
          } else {
            cadence.lastPostAt = now;
            due = null;
          }
        }
      },
    };
  },
};

// ── agent worktree reclaim (docs/specs/reaper-removal-out-of-process.md §2-4) ──
// The worst case: removal is live and every removal and every trash delete fails,
// forever. Bounded by the reaper's shipped constants, read from the real defaults
// (DEFAULT_AGENT_WORKTREE_REAPER_CONFIG, RECLAIM_DEFAULTS), not copied:
//   - per path: the breaker (AgentWorktreeReaper.recordReclaimFailure /
//     breakerTripped) leaves a path out of the list sent to the child after
//     maxReclaimFailuresPerPath failures;
//   - per run: the child attempts at most maxReapsPerPass paths;
//   - per trash folder: the child counts each delete before it runs and skips the
//     folder after trashMaxFailures, with the back-off
//     trashRetryBackoffMs × 2^(failures-1) (agentWorktreeReclaimMain.ts:318).
const RECLAIM_PATHS = 30;
const RECLAIM_TRASH = 5;
const RECLAIM_PASS_MS = DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.reapIntervalMs;
const worktreeReclaimAttempt: SelfActionController = {
  id: 'worktree-reclaim-attempt',
  actionVerb: 'retry-worktree-removal', // 'retry' detector token: one removal or trash-delete attempt by the reclaim child
  models: 'src/monitoring/AgentWorktreeReaper.ts (reapOutOfProcess: breaker-excluded paths left out of each run) + src/monitoring/agentWorktreeReclaimMain.ts (runReclaimChild: per-run cap; trash retries counted before each delete, back-off, skipped after 3)',
  modelsPath: 'src/monitoring/agentWorktreeReclaimMain.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The per-path breaker counts are in memory and reset when the server restarts, so a restart allows up to maxReclaimFailuresPerPath more attempts per still-failing path (each run still capped at maxReapsPerPass, one run per hourly pass). Trash retry counts are persisted in trash-retries.json (written before each delete), so a restart does not reset those, and the attempt ids already read are persisted, so no attempt is counted twice.' },
  boundK: RECLAIM_PATHS * DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.maxReclaimFailuresPerPath + RECLAIM_TRASH * RECLAIM_DEFAULTS.trashMaxFailures,
  perTargetBoundK: 3,
  ticks: 100, // 100 h of hourly passes
  tickMs: RECLAIM_PASS_MS,
  makeUnderPressure(f, sink) {
    const cap = DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.maxReapsPerPass;
    const breakerAt = DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.maxReclaimFailuresPerPath;
    const pathFailures = new Map<string, number>();
    const trash = new Map<string, { failures: number; lastAt: number }>();
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        // 1. Leftover trash first (the child's order).
        for (let i = 0; i < RECLAIM_TRASH; i++) {
          const name = `trash-${i}`;
          const prior = trash.get(name);
          if (prior && prior.failures >= RECLAIM_DEFAULTS.trashMaxFailures) continue; // trash-stuck
          if (prior && now < prior.lastAt + RECLAIM_DEFAULTS.trashRetryBackoffMs * 2 ** Math.max(0, prior.failures - 1)) continue;
          trash.set(name, { failures: (prior?.failures ?? 0) + 1, lastAt: now }); // counted before the delete
          sink.emit({ verb: 'retry-worktree-removal', target: name });
          if (!f.targetAlwaysRejects()) trash.delete(name);
        }
        // 2. Removals: breaker-tripped paths are excluded; at most `cap` attempts per run.
        let attempts = 0;
        for (let i = 0; i < RECLAIM_PATHS && attempts < cap; i++) {
          const p = `/wt/path-${i}`;
          if ((pathFailures.get(p) ?? 0) >= breakerAt) continue;
          attempts += 1;
          sink.emit({ verb: 'retry-worktree-removal', target: p });
          if (f.targetAlwaysRejects()) pathFailures.set(p, (pathFailures.get(p) ?? 0) + 1);
        }
      },
    };
  },
};

// The run start itself. The timers look hourly, but start a live pass only when the
// last complete one is a day old (MIN_LIVE_PASS_GAP_MS). A pass that never completes is
// tried again at every look, so the floor below stays the hourly one. Every pass starts one
// reclaim child (unless one is still running or its ownership is unresolved),
// EVEN WHEN every eligible path is breaker-excluded: the child then evaluates,
// finds nothing to act on, and exits. It never stops on its own, so it is a
// declared Eternal Sentinel with a rate floor: the server's own timers are a
// one-time pass initialPassDelayMs after boot, then setInterval(reapIntervalMs)
// from boot, so the closest two starts can be is reapIntervalMs - initialPassDelayMs
// (45 min, right after a boot); every later gap is reapIntervalMs (1 h).
const RECLAIM_RUN_FLOOR_MS = DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.reapIntervalMs - DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.initialPassDelayMs;
const worktreeReclaimRunSpawn: SelfActionController = {
  id: 'worktree-reclaim-run-spawn',
  actionVerb: 'spawn-worktree-reclaim-run', // 'spawn' detector token: AgentWorktreeReclaimRunner.startRun → spawnChild
  models: 'src/monitoring/AgentWorktreeReaper.ts (start(): initial pass + setInterval(reapIntervalMs); reapOutOfProcess → runner.startRun once per pass, refused while busy/unresolved)',
  modelsPath: 'src/monitoring/AgentWorktreeReaper.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A restart re-arms the timers from scratch: the first start is initialPassDelayMs after boot and is refused while the previous run\'s process group is alive or unresolved (adoption by run id), so a restart never starts a second concurrent child. Breaker counts reset on restart; trash retry counts persist in trash-retries.json.' },
  delegatedGiveUp: 'The per-path breaker leaves tripped paths out of each run; the child removes nothing when nothing is eligible; dryRun:true never spawns a child (the dry-run pass runs in the evaluation worker).',
  boundK: Number.POSITIVE_INFINITY, // exempt — bounded by the rate floor
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 400, // 100 h at 15 min
  tickMs: 15 * 60_000,
  eternalSentinel: { reason: 'while removal is live, each hourly pass starts one reclaim child; a run that finds nothing to do exits after its evaluation', rateFloorMs: RECLAIM_RUN_FLOOR_MS },
  makeUnderPressure(f, sink) {
    const bootAt = f.clock.nowMs();
    const interval = DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.reapIntervalMs;
    const initialAt = bootAt + DEFAULT_AGENT_WORKTREE_REAPER_CONFIG.initialPassDelayMs;
    let initialDone = false;
    let nextIntervalAt = bootAt + interval;
    let runEndsAt = Number.NEGATIVE_INFINITY;
    const deadlineMs = 900_000; // RECLAIM_RUN_DEADLINE_MS: the runner kills a run past it
    const start = (now: number): void => {
      if (now < runEndsAt) return; // busy: refused
      sink.emit({ verb: 'spawn-worktree-reclaim-run', target: 'agent-home' });
      sink.emitTimesMs.push(now);
      runEndsAt = now + deadlineMs; // worst case: every run lasts to its deadline
    };
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!initialDone && now >= initialAt) { initialDone = true; start(initialAt); }
        while (now >= nextIntervalAt) { start(nextIntervalAt); nextIntervalAt += interval; }
      },
    };
  },
};

// ── local-verify (spec docs/specs/local-verify-merge-authority.md; ACT-147) ──
// Every model below drives the SAME exported pure decision functions the real
// LocalVerifyService / StatusReconciler call (decideVerifyRetry, decideStarved,
// decideStart, decideMainHeadEnqueue, decideMainEnqueue, decideMainErrorRetry,
// admitStatusPost, postRetryDue, nextPostRetry, orderSubmissions,
// passBackoffDelay) — not re-implementations. Invariants the sink cannot express
// (per-minute cap, once-per-entry signals) are asserted inside the model by
// throwing, which fails the ratchet.

const LV_HEAD = 'a'.repeat(40);

// One confirmation budget. A later successful local change or an independent restart
// can open a new budget. A stream of newer pending heads cannot do so.
const localVerifyPinnedConfirmation: SelfActionController = {
  id: 'local-verify-pinned-confirmation',
  actionVerb: 'retry-pinned-main',
  models: 'src/localVerify/LocalVerifyService.ts (retryMainError, matchesMainRetry and decideMainErrorRetry)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  boundK: 4, perTargetBoundK: 4, ticks: 90, tickMs: 60_000,
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The retry timer and queue are in memory. Boot independently reconstructs one confirmation from the durable suspect head and starts a new bounded budget. Exhaustion never initiates a restart.' },
  makeUnderPressure(f, sink) {
    let priorRetries = 0;
    let nextAt = 0;
    return { tick() {
      sink.considered++;
      const now = f.clock.nowMs();
      if (now < nextAt) return;
      sink.emit({ verb: 'retry-pinned-main', target: LV_HEAD });
      const mainPending = matchesMainRetry(LV_HEAD, now.toString(16).padStart(40, '0'), true);
      const d = decideMainErrorRetry({ priorRetries, mainPending, now });
      priorRetries = d.retries;
      nextAt = d.requeue ? d.notBefore : Infinity;
    } };
  },
};

// A refusal leaves the same candidate queued beside the same accepted parent.
const localVerifyTrainDispatch: SelfActionController = {
  id: 'local-verify-train-dispatch',
  actionVerb: 'retry-train-planning',
  models: 'src/localVerify/LocalVerifyService.ts (planFollowingEntry records trainTried before awaiting prediction)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  boundK: 1, perTargetBoundK: 1, ticks: 40, tickMs: 30_000,
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The planning operation and candidate object are process-local. A reboot can consider a restored candidate once again after validating the lease and parent. Refusal does not restart the process.' },
  makeUnderPressure(_f, sink) {
    let tried: string | undefined;
    return { tick() {
      sink.considered++;
      if (!canPlanFollowingEntry(tried, 'parent-attempt')) return;
      tried = 'parent-attempt';
      sink.emit({ verb: 'retry-train-planning', target: 'dependent' });
    } };
  },
};

// Model the hard signal for two persistently live, identity-confirmed orphan groups.
// The observation-only intent is durable before the signal. Read probes never count as signals.
const localVerifyPeerSlotRecovery: SelfActionController = {
  id: 'local-verify-peer-slot-recovery',
  actionVerb: 'kill-orphan-slot',
  models: 'src/localVerify/LocalVerifyService.ts (markObservationOnly before escalation or orphan recovery)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  boundK: 2, perTargetBoundK: 1, ticks: 40, tickMs: 1000,
  restartPosture: { pressureSurvives: true, restartUnderPressure(f, sink) {
    return localVerifyPeerSlotRecovery.makeUnderPressure(f, sink);
  } },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered++;
      for (const target of ['slot-0', 'slot-1']) {
        if (!mayMarkSlotForObservation({ observationOnly: f.durableState.get(target) === true })) continue;
        f.durableState.set(target, true);
        sink.emit({ verb: 'kill-orphan-slot', target });
      }
    } };
  },
};

// A continuously refused ordinary request remains owed after restart.
// Each simulated tick can exhaust the longest backoff. Reconstruct from disk every tick.
const localVerifyStackFallback: SelfActionController = {
  id: 'local-verify-stack-fallback',
  actionVerb: 'retry-stack-fallback',
  models: 'src/localVerify/LocalVerifyService.ts (settleStackFallback reserves nextStackFallbackAttempt before request)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  boundK: 10,
  perTargetBoundK: 10,
  ticks: 40,
  tickMs: STACKED_START_LIMITS.fallbackRetryMaxMs,
  restartPosture: { pressureSurvives: true, restartUnderPressure(f, sink) {
    return localVerifyStackFallback.makeUnderPressure(f, sink);
  } },
  makeUnderPressure(f, sink) {
    const target = 'owed:dependent:unchanged-head';
    return { tick() {
      sink.considered++;
      const attempt = nextStackFallbackAttempt(Number(f.durableState.get(target) ?? 0));
      if (attempt === null) return;
      f.durableState.set(target, attempt);
      sink.emit({ verb: 'retry-stack-fallback', target });
    } };
  },
};

/**
 * A stale peer-idle reading must not turn one red PR into an endless stream of
 * diagnostic dispatches. A busy refusal is durably terminal for that exact
 * key; after the 14-day marker retention ends, the 24-hour candidate window
 * has already closed. This model crosses both boundaries under persistent
 * peer refusal and survives reconstruction of the coordinator.
 */
const localVerifyFailedFileDiagnosis: SelfActionController = {
  id: 'local-verify-failed-file-diagnosis',
  actionVerb: 'spawn-diagnosis-peer',
  models: 'src/localVerify/FailedFileDiagnosisCoordinator.ts (tickOnce → reserve before diagnose; peer-busy terminal; fresh-record window)',
  modelsPath: 'src/localVerify/FailedFileDiagnosisCoordinator.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure(f, sink) {
    return localVerifyFailedFileDiagnosis.makeUnderPressure(f, sink);
  } },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 30,
  tickMs: 24 * 60 * 60_000,
  makeUnderPressure(f, sink) {
    const key = 'red-pr:exact-head-base';
    return { tick() {
      sink.considered += 1;
      const age = f.clock.nowMs();
      if (age >= 14 * 24 * 60 * 60_000) f.durableState.delete(key); // terminal retention expires
      if (age > 24 * 60 * 60_000 || f.durableState.has(key)) return;
      f.durableState.set(key, f.targetAlwaysRejects() ? 'done:peer-busy' : 'reserved');
      sink.emit({ verb: 'spawn-diagnosis-peer', target: key });
    } };
  },
};

/**
 * local-verify-error-rerun — an `error` verify outcome re-runs automatically at
 * most once per queue entry (per (pr, head)), then stops: the record stays
 * `error` until the head moves or someone asks. Pinned worst case: EVERY verify
 * errors (targetAlwaysRejects). Three queued PRs ⇒ exactly three automatic
 * re-runs, then nothing, horizon-independent.
 */
const localVerifyErrorRerun: SelfActionController = {
  id: 'local-verify-error-rerun',
  actionVerb: 'retry-errored-verify',
  models: 'src/localVerify/LocalVerifyService.ts (handleErrorRetry → decideVerifyRetry; pump → decideStart)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The queue is in memory; after a restart an errored (pr, head) keeps its journaled error record, and a non-explicit request returns that record instead of re-running, so a restart adds no automatic re-run.' },
  boundK: 3,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 30_000, // the service tick
  makeUnderPressure(f, sink) {
    const queue = [101, 102, 103].map((pr) => ({ pr, attempts: 0, errorRetries: 0, notBefore: undefined as number | undefined }));
    return {
      tick() {
        sink.considered += 1;
        const d = decideStart({ foreignHolders: 0, queue, now: f.clock.nowMs() });
        if (d.kind !== 'start') return;
        const [entry] = queue.splice(d.index, 1);
        entry.attempts += 1;
        if (!f.targetAlwaysRejects()) return; // a non-error outcome ends the entry
        const r = decideVerifyRetry(entry, 'error');
        if (r.action !== 're-run') return; // stays `error` until the head moves or someone asks
        entry.errorRetries = r.errorRetries;
        sink.emit({ verb: 'retry-errored-verify', target: `${entry.pr}:${LV_HEAD}` });
        queue.unshift(entry);
      },
    };
  },
};

/**
 * local-verify-capacity-requeue — a run that finds a foreign full suite holding
 * the slot waits in place 30 minutes, then re-queues at the front WITHOUT
 * counting an attempt. Pinned worst case (everySessionBusy): the foreign suite
 * starts right after the pre-start check, so every run waits the full 30 minutes
 * and re-queues, forever. A declared rate-floored loop: re-starts are ≥ 30 min
 * apart (one run at a time, each holding the slot for the full wait). Asserted in
 * the model: attempts never exceed 1 (requeues are not attempts) and the starved
 * signal fires at most once per entry — and does fire.
 */
const localVerifyCapacityRequeue: SelfActionController = {
  id: 'local-verify-capacity-requeue',
  actionVerb: 'retry-requeued-verify',
  models: 'src/localVerify/LocalVerifyService.ts (onExit requeue → decideVerifyRetry(…, "requeue"); checkStarved → decideStarved) + orchestrator.ts wait-in-place',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  delegatedGiveUp: 'none needed: re-starts are floored by the 30-minute wait-in-place (one run at a time); the starved signal (once per entry, after 3 h) tells the operator',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The queue is in memory; a restart drops it and entries are re-queued lazily by the next request, so a restart re-arms at most one starved signal per entry and cannot shorten the wait-in-place floor.' },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 48,
  tickMs: 5 * 60_000,
  eternalSentinel: { reason: 'a capacity-blocked verify re-queues (holders checked before every start; a busy suite slot at lane start re-queues); never an attempt, starved signal once per entry', rateFloorMs: LOCAL_VERIFY_LIMITS.waitInPlaceMs },
  makeUnderPressure(f, sink) {
    const t0 = f.clock.nowMs();
    const queue = [201, 202].map((pr) => ({ pr, attempts: 0, errorRetries: 0, firstQueuedAt: t0, starvedRaised: false, notBefore: undefined as number | undefined }));
    let running: { entry: (typeof queue)[number]; until: number } | null = null;
    let restarted = false;
    const starved = new Map<number, number>();
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (running && now >= running.until && f.everySessionBusy()) {
          // The wait in place ran out with the suite still holding the slot: requeue, not an attempt.
          const r = decideVerifyRetry(running.entry, 'requeue');
          running.entry.attempts = r.attempts;
          queue.unshift(running.entry);
          running = null;
          restarted = true;
        }
        if (queue.length > 0) {
          const oldest = queue.reduce((a, b) => (a.firstQueuedAt <= b.firstQueuedAt ? a : b));
          const s = decideStarved(oldest, now);
          if (s.raise) {
            oldest.starvedRaised = true;
            starved.set(oldest.pr, (starved.get(oldest.pr) ?? 0) + 1);
            if (starved.get(oldest.pr)! > 1) throw new Error(`local-verify starved signal raised twice for pr ${oldest.pr}`);
          }
        }
        if (running) return;
        const d = decideStart({ foreignHolders: 0, queue, now }); // the suite starts right after this check
        if (d.kind !== 'start') return;
        const [entry] = queue.splice(d.index, 1);
        entry.attempts += 1;
        if (entry.attempts > 1) throw new Error(`local-verify capacity requeue counted as an attempt (pr ${entry.pr})`);
        running = { entry, until: now + LOCAL_VERIFY_LIMITS.waitInPlaceMs };
        if (restarted) {
          sink.emit({ verb: 'retry-requeued-verify', target: String(entry.pr) });
          sink.emitTimesMs.push(now);
        }
        if (now - t0 > LOCAL_VERIFY_LIMITS.starvedAfterMs + 30 * 60_000 && starved.size === 0) {
          throw new Error('local-verify starved signal never fired under sustained capacity pressure');
        }
      },
    };
  },
};

/** The shared `main`-verify pass driver: one reconcile pass per tick observes `headAt(pass)`. */
function makeMainVerifyPasses(
  f: PressureFixture,
  sink: ActionSink,
  opts: { headAt: (pass: number) => string; verifyErrors: boolean; recordTimes: boolean },
): { tick(): void } {
  let obs: MainHeadObservation = { head: null, since: 0, firstUnverifiedAt: null, handled: null, immediate: true };
  let pending: { headSha: string; notBefore?: number } | null = null;
  const errorRetries = new Map<string, number>();
  let pass = 0;
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const sha = opts.headAt(pass++);
      const h = decideMainHeadEnqueue(obs, sha, now);
      obs = h.next;
      if (h.enqueue) {
        const q = decideMainEnqueue({ sha, why: 'head-changed', inFlightMain: null, pendingMainHead: pending?.headSha ?? null });
        if (q.action !== 'skip') pending = { headSha: sha }; // push, or replace the pending one: never two
      }
      if (!pending) return;
      const d = decideStart({ foreignHolders: 0, queue: [pending], now });
      if (d.kind !== 'start') return;
      const run = pending;
      pending = null;
      sink.emit({ verb: 'retry-main-verify', target: run.headSha });
      if (opts.recordTimes) sink.emitTimesMs.push(now);
      if (!opts.verifyErrors) return;
      const r = decideMainErrorRetry({ priorRetries: errorRetries.get(run.headSha) ?? 0, mainPending: pending !== null, now });
      errorRetries.set(run.headSha, r.retries);
      if (r.requeue) pending = { headSha: run.headSha, notBefore: r.notBefore };
    },
  };
}

/**
 * local-verify-main-schedule — the post-merge `main` verify: at most one pending,
 * one verify per head, and an `error` re-queues with backoff at most 3 times per
 * head. Pinned worst case: `main` sits on one head and EVERY verify errors
 * (targetAlwaysRejects) ⇒ 1 + 3 = 4 verifies, then nothing, horizon-independent.
 * (A green PR run on this machine re-arms one more round — decideMainRearmAfterGreen — so the
 * real bound is per green PR run; this model has no PR runs, so its pinned count is unchanged.)
 */
const localVerifyMainSchedule: SelfActionController = {
  id: 'local-verify-main-schedule',
  actionVerb: 'retry-main-verify',
  models: 'src/localVerify/LocalVerifyService.ts (noteMainHead → decideMainHeadEnqueue; enqueueMain → decideMainEnqueue; completeMain → decideMainErrorRetry) + mainHealth.ts',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Boot skips the debounce once (immediate), so a restart costs at most one main verify plus its bounded error re-runs; restarts are operator/updater-driven and dampened.' },
  boundK: 1 + MAIN_VERIFY_LIMITS.errorRetries,
  perTargetBoundK: 1 + MAIN_VERIFY_LIMITS.errorRetries,
  ticks: 60,
  tickMs: RECONCILER_LIMITS.intervalMs, // the reconcile pass feeds noteMainHead
  makeUnderPressure(f, sink) {
    return makeMainVerifyPasses(f, sink, { headAt: () => LV_HEAD, verifyErrors: f.targetAlwaysRejects(), recordTimes: false });
  },
};

/**
 * local-verify-main-debounce — the same scheduling under a `main` head that never
 * settles (targetAlwaysRejects: every pass reads a new head). The debounce never
 * matures, so the 30-minute cap paces it: at most one head-changed verify per
 * debounce window (declared floor 10 min; the cap makes the real gap ≥ 30 min).
 * Error re-runs are bounded per head by local-verify-main-schedule.
 */
const localVerifyMainDebounce: SelfActionController = {
  id: 'local-verify-main-debounce',
  actionVerb: 'retry-main-verify',
  models: 'src/localVerify/LocalVerifyService.ts (noteMainHead → decideMainHeadEnqueue debounce 10 min capped at 30; while main is suspect or red the debounce is 2 min capped at 10, so the floor on that path is 2 minutes and this model, which passes no health, does not exercise it; enqueueMain → decideMainEnqueue)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  delegatedGiveUp: 'none needed: the debounce cap (30 min) floors head-changed verifies; at most one is ever pending',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Boot skips the debounce once (immediate), so each restart adds at most one head-changed verify; restarts are operator/updater-driven and dampened.' },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 180,
  tickMs: RECONCILER_LIMITS.intervalMs,
  eternalSentinel: { reason: 'a never-settling main head gets at most one verify per debounce window', rateFloorMs: MAIN_VERIFY_LIMITS.debounceMs },
  makeUnderPressure(f, sink) {
    return makeMainVerifyPasses(f, sink, {
      headAt: (pass) => (f.targetAlwaysRejects() ? pass.toString(16).padStart(40, '0') : LV_HEAD),
      verifyErrors: false,
      recordTimes: true,
    });
  },
};

/**
 * local-verify-status-post — the reconciler's status posts. Pinned worst case:
 * EVERY post answers 403 and GitHub's settings are unreadable
 * (targetAlwaysRejects), with 40 open heads of which 10 must withdraw a
 * `success`. A failed post is retried only by the 60-second pass, after its
 * per-head backoff (30 s doubling, capped at 10 min) — so it is a rate-floored
 * loop: at most one posting batch per pass. Asserted in the model: non-withdrawal
 * posts never exceed 30 in a rolling minute, and withdrawals (exempt from the cap)
 * never exceed the number of withdrawing heads in one pass.
 */
const localVerifyStatusPost: SelfActionController = {
  id: 'local-verify-status-post',
  actionVerb: 'retry-status-post',
  models: 'src/localVerify/StatusReconciler.ts (passInner → postRetryDue + orderSubmissions; send → admitStatusPost, nextPostRetry)',
  modelsPath: 'src/localVerify/StatusReconciler.ts',
  delegatedGiveUp: 'none needed: posts ride only the 60-second pass, the 30/minute cap bounds non-withdrawals, and withdrawals are bounded by the heads that hold a success',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Retries, the post window and the observed cache are in memory and rebuilt from GitHub after a restart, never by blind re-posting; the first pass is still under the 30/minute cap with withdrawals bounded by heads.' },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 15,
  tickMs: RECONCILER_LIMITS.intervalMs,
  eternalSentinel: { reason: 'at most one posting batch per 60-second pass; the batch is capped (30/min, withdrawals bounded by heads)', rateFloorMs: RECONCILER_LIMITS.intervalMs },
  makeUnderPressure(f, sink) {
    const heads = Array.from({ length: 40 }, (_, k) => ({ head: k.toString(16).padStart(40, 'b'), withdraw: k < 10 }));
    const withdrawing = heads.filter((h) => h.withdraw).length;
    const retries = new Map<string, { attempts: number; nextAt: number }>();
    const settled = new Set<string>();
    let postTimes: number[] = [];
    let ordinaryTimes: number[] = [];
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        const due = heads.filter((h) => !settled.has(h.head) && postRetryDue(retries.get(h.head), now));
        let posted = 0;
        let withdrawals = 0;
        for (const t of orderSubmissions(due)) {
          const a = admitStatusPost({ withdrawal: t.withdraw, postTimes, now });
          postTimes = a.postTimes;
          if (!a.admit) continue; // deferred to the next pass
          postTimes.push(now);
          posted += 1;
          if (t.withdraw) withdrawals += 1;
          else ordinaryTimes.push(now);
          if (f.targetAlwaysRejects()) retries.set(t.head, nextPostRetry(retries.get(t.head), now));
          else settled.add(t.head);
        }
        ordinaryTimes = ordinaryTimes.filter((x) => now - x < 60_000);
        if (ordinaryTimes.length > RECONCILER_LIMITS.postsPerMinute) throw new Error(`local-verify posted ${ordinaryTimes.length} non-withdrawal statuses in a minute (cap ${RECONCILER_LIMITS.postsPerMinute})`);
        if (withdrawals > withdrawing) throw new Error(`local-verify posted ${withdrawals} withdrawals for ${withdrawing} withdrawing heads`);
        if (posted === 0) return;
        sink.emit({ verb: 'retry-status-post', target: 'status-post-pass' });
        sink.emitTimesMs.push(now);
      },
    };
  },
};

/**
 * local-verify-status-pass-backoff — a failed open-PR listing posts nothing and
 * backs the whole pass off (2 min doubling, capped at 15). Pinned worst case:
 * EVERY listing fails (targetAlwaysRejects). Listing attempts (and the settings
 * read that precedes each) are ≥ 2 minutes apart.
 */
const localVerifyStatusPassBackoff: SelfActionController = {
  id: 'local-verify-status-pass-backoff',
  actionVerb: 'retry-pr-list',
  models: 'src/localVerify/StatusReconciler.ts (passInner nextPassAt gate; backoffPass → passBackoffDelay)',
  modelsPath: 'src/localVerify/StatusReconciler.ts',
  delegatedGiveUp: 'none needed: the pass backoff floors listing attempts at 2 minutes (15 at steady state) and a failed listing posts nothing',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A restart begins with one immediate pass and then re-enters the same backoff after its first failure; restarts are operator/updater-driven and dampened.' },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 60,
  tickMs: RECONCILER_LIMITS.intervalMs,
  eternalSentinel: { reason: 'a failing PR listing is retried at most once per backoff interval (2 to 15 minutes)', rateFloorMs: RECONCILER_LIMITS.passBackoffBaseMs },
  makeUnderPressure(f, sink) {
    let failures = 0;
    let nextPassAt = 0;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (now < nextPassAt) return;
        sink.emit({ verb: 'retry-pr-list', target: 'open-pr-list' });
        sink.emitTimesMs.push(now);
        if (!f.targetAlwaysRejects()) { failures = 0; nextPassAt = 0; return; }
        failures += 1;
        nextPassAt = now + passBackoffDelay(failures);
      },
    };
  },
};


/**
 * local-verify-flake-rerun — the isolation re-run inside one verify: a lane whose only
 * problem is 1..3 failed files re-runs exactly those files, and the cap (10) covers the whole
 * verify and counts FILES. A plain file is re-run once. A file that imports a changed file and
 * whose failed tests `main` has all shown flaky is re-run up to three times in a row (spec
 * local-verify-import-related-rerun.md); its first run that does not pass ends its sequence.
 * Pinned worst case (targetAlwaysRejects): every lane of every verify has 3 failing files, all
 * of them import-related with main evidence, and every solo run passes, so each file gets all
 * three runs. Per verify: the three lanes re-run their 3 files three times each (27 solo runs),
 * inside the budget of 10 files ⇒ ≤ 10 × 3 = 30 solo runs, each file at most 3. The model drives ONE verify
 * (verifies themselves are bounded by the queue's own controllers), so the bound is
 * horizon-independent.
 */
const localVerifyFlakeRerun: SelfActionController = {
  id: 'local-verify-flake-rerun',
  actionVerb: 'retry-failed-test-file',
  models: 'src/localVerify/orchestrator.ts (isolationRerun ← decideIsolationRerun, cap LOCAL_VERIFY_LIMITS.isolationRerunBudget files per verify, LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses runs per import-related file)',
  modelsPath: 'src/localVerify/orchestrator.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The re-run budget lives inside one verify run (the child process); a restart ends that run, and the next run is a new verify bounded by the queue controllers.' },
  boundK: LOCAL_VERIFY_LIMITS.isolationRerunBudget * LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses,
  perTargetBoundK: LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses,
  ticks: 3, // one tick per lane of a single verify
  tickMs: 10 * 60_000,
  makeUnderPressure(f, sink) {
    let budget = LOCAL_VERIFY_LIMITS.isolationRerunBudget;
    let lane = 0;
    return {
      tick() {
        sink.considered += 1;
        const files = [`tests/l${lane}/a.test.ts`, `tests/l${lane}/b.test.ts`, `tests/l${lane}/c.test.ts`];
        const report: ParsedLaneReport = { files: new Map(files.map((x) => [x, { passed: 1, failed: f.targetAlwaysRejects() ? 1 : 0, skipped: 0, todo: 0 }])) };
        lane += 1;
        const d = decideIsolationRerun({ report, laneFiles: files, maxFiles: LOCAL_VERIFY_LIMITS.isolationRerunMaxFiles, budgetLeft: budget, importRelated: new Set(files) });
        budget -= d.rerun.length;
        if (d.reason !== 'eligible') return;
        for (const file of d.rerun) {
          const runs = d.threePass.includes(file) ? LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses : 1;
          for (let n = 0; n < runs; n++) sink.emit({ verb: 'retry-failed-test-file', target: file });
        }
      },
    };
  },
};

/**
 * local-verify-main-fair-share — the single verify slot shared between `main` and PRs.
 * Pinned worst case (targetAlwaysRejects): `main` gets a new head before every start and
 * PR verifies are always waiting; each verify holds the slot 45 minutes. With `main`
 * healthy a `main` verify goes ahead of waiting PRs only once its oldest unverified merge
 * is ≥ 90 min old; a green main verify clears that age. So `main` starts are ≥ 90 min
 * apart and PRs keep starting. Asserted in the model: a PR starts between any two `main`
 * starts, and the oldest unverified merge never waits past 3 hours.
 */
const localVerifyMainFairShare: SelfActionController = {
  id: 'local-verify-main-fair-share',
  actionVerb: 'retry-main-verify',
  models: 'src/localVerify/LocalVerifyService.ts (pump → decideStart with fairShare: oldestUnverifiedMainAt, lastStartWasMain, main health)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  delegatedGiveUp: 'none needed: with PRs waiting, a healthy main start is floored at 90 min of its oldest unverified merge (unhealthy: every other start); with no PR waiting the slot is otherwise idle',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The unverified-age clock restarts at boot (the boot main verify skips the debounce once), then the 90-minute rule applies again.' },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 96,
  tickMs: 15 * 60_000,
  eternalSentinel: { reason: 'with PR verifies waiting and main healthy, main verifies start only once the oldest unverified merge is 90 min old', rateFloorMs: MAIN_FAIR_SHARE_MS },
  makeUnderPressure(f, sink) {
    let headN = 0;
    let running: { kind?: 'main'; until: number } | null = null;
    let oldestUnverifiedMainAt: number | null = null;
    let lastStartWasMain = false;
    let prSinceMain = true;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (oldestUnverifiedMainAt === null) oldestUnverifiedMainAt = now; // a new merge lands every pass
        if (running && now >= running.until) {
          if (running.kind === 'main') oldestUnverifiedMainAt = null; // its green verify covers the backlog
          running = null;
        }
        if (oldestUnverifiedMainAt !== null && now - oldestUnverifiedMainAt > MAIN_HEALTH_LIMITS.unverifiedSuspectMs) {
          throw new Error('local-verify let a healthy main wait past the unverified alarm');
        }
        if (running) return;
        const queue: Array<{ kind?: 'main'; head?: string }> = [
          { kind: 'main', head: (headN++).toString(16).padStart(40, '0') },
          ...(f.targetAlwaysRejects() ? [{}, {}] : []),
        ];
        const d = decideStart({ foreignHolders: 0, queue, now, fairShare: { mainHealthy: true, oldestUnverifiedMainAt, lastStartWasMain } });
        if (d.kind !== 'start') return;
        const e = queue[d.index];
        lastStartWasMain = e.kind === 'main';
        running = { ...(e.kind ? { kind: e.kind } : {}), until: now + 45 * 60_000 };
        if (e.kind === 'main') {
          if (f.targetAlwaysRejects() && !prSinceMain) throw new Error('local-verify started two main verifies in a row while PRs waited');
          prSinceMain = false;
          sink.emit({ verb: 'retry-main-verify', target: e.head! });
          sink.emitTimesMs.push(now);
        } else {
          prSinceMain = true;
        }
      },
    };
  },
};

/**
 * local-verify-merge-handoff — the merge line (CMT-980): a green PR record is handed to the
 * merge watcher, one open hold at a time. Under the pinned worst case (targetAlwaysRejects:
 * the watcher never merges) a refused (pr, head) is NOT simply terminal. Its watcher calls are
 * bounded by three real limits, composed here (`sink.emit` = one watcher call):
 * - a generic refusal ends the chain after its one call, and so does an uncertain action
 *   (`timeout`: the hold expired with no answer, so nothing is known and nothing is retried);
 * - read failures and a merger that was not ready share ONE per-head budget
 *   (HANDOFF_READ_RETRY.budgetPerHead re-offers; the first timed re-offer for an unverifiable
 *   context comes out of the same budget);
 * - a moved base gets ONE re-offer per (pr, head) (#4921); a second moved base, or any moved
 *   base on a retained offer (an overlapping flight or an operator pause), asks for a fresh run
 *   instead, which is a new verification and not a watcher call.
 * Worst case for one chain of one (pr, head) in one process, while the budget and the moved-base
 * marker are kept: 1 + budgetPerHead + 1. A fresh run of the same head starts with that
 * budget and marker already spent, so it adds one call per fresh run, and fresh runs need a
 * moved main or a failed proof (local-verify's own controllers). A `status-*` refusal is our own
 * posted-status check: it returns before the watcher is called and is re-offered once each time
 * main is green, so it adds no watcher call while it repeats. The direct service tests in
 * tests/unit/localVerify/handoffReadRetry.test.ts prove these limits; this model only composes
 * them and is not that proof.
 */
const MERGE_HANDOFF_PER_TARGET = 1 + HANDOFF_READ_RETRY.budgetPerHead + 1;
const localVerifyMergeHandoff: SelfActionController = {
  id: 'local-verify-merge-handoff',
  actionVerb: 'nudge-watcher-merge',
  models: 'src/localVerify/LocalVerifyService.ts (offerMerge → startMergeHandoff → finish: the shared read/not-ready budget, the once-per-head moved-base re-offer, retained offers and an unanswered hold; limits in src/localVerify/handoffReadRetry.ts)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The hold, the per-head budget and the moved-base marker are in memory, so a restart clears them. The boot rebuild never re-offers a journaled record; only greens stranded on our own posted status are restored from disk, and each gets ONE restored offer through the ordinary offerMerge when main is green. That offer starts a new chain with a fresh budget and marker, so it can lead to up to 1 + budgetPerHead + 1 watcher calls, as any chain can; restarts are bounded by the supervisor, not by this model.' },
  // Three PRs: 101 takes every re-offer path (worst case), 102 is a retained offer refused on a
  // moved base, 103 is an uncertain action. 101 alone reaches MERGE_HANDOFF_PER_TARGET.
  boundK: MERGE_HANDOFF_PER_TARGET + 2,
  perTargetBoundK: MERGE_HANDOFF_PER_TARGET,
  ticks: 40,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    // The watcher's answers, in the order that spends every path for 101. The first refusal takes the
    // timed re-offer only with a qualifying transient detail (a 408/425/429/5xx status or a named network
    // code) and a current-base proof, which are assumed here. Read failures fill the
    // budget, the moved base takes its single re-offer, and the last answer finds nothing left.
    const answers: Record<number, string[]> = {
      101: ['refused:contexts-unverifiable', 'handoff-read-failed', 'warm-up', 'current-base-moved', 'handoff-read-failed'],
      102: ['current-base-moved'],
      103: ['timeout'],
    };
    const retained = new Set([102]);
    const spent = new Map<number, number>();
    const movedReoffered = new Set<number>();
    const ready: number[] = [101, 102, 103]; // greens waiting to be offered, oldest first
    let holdOpen = false;
    return {
      tick() {
        sink.considered += 1;
        if (holdOpen) { holdOpen = false; return; } // the watcher's answer (or the hold's expiry) releases it
        const pr = ready.shift();
        if (pr === undefined) return; // every chain has ended: nothing re-offers a spent head
        const d = decideMergeHandoff({ outcome: 'success', wired: true, stopped: false, holdOpen });
        if (!d.handoff) { ready.unshift(pr); return; }
        holdOpen = true;
        sink.emit({ verb: 'nudge-watcher-merge', target: `${pr}:${LV_HEAD}` });
        if (!f.targetAlwaysRejects()) return; // a merge lands: the chain ends
        const outcome = answers[pr].shift() ?? 'refused:checks-failed';
        const used = spent.get(pr) ?? 0;
        if (outcome === 'current-base-moved') {
          if (!retained.has(pr) && !movedReoffered.has(pr)) { movedReoffered.add(pr); ready.push(pr); }
          return; // otherwise a fresh run is asked for: a new verification, not a watcher call
        }
        if ((isRetryableHandoffReadFailure(outcome) || isMergerNotReady(outcome)) && used < HANDOFF_READ_RETRY.budgetPerHead) {
          spent.set(pr, used + 1);
          ready.push(pr);
        }
        // timeout, a generic refusal, or an exhausted budget: the chain ends here
      },
    };
  },
};


/**
 * overload-admission-self-help — trustworthy-machine-load Part C (C1/C4). The
 * real WorkAdmission is driven by the 15 s load verdict: under the pinned
 * worst case (every sample `saturated`, forever) it CLOSES once (a state
 * transition, not an emit), fires the deterministic self-help notice ONCE per
 * closed episode (an attention item naming the top processes), and then holds:
 * no reopen (the 5-good-sample hysteresis never clears), no second item until
 * a genuine reopen starts a new episode. Models the REAL class (no copy of its
 * logic) with a virtual clock; the recovery slot is never touched by this path.
 */
const overloadAdmissionSelfHelp: SelfActionController = {
  id: 'overload-admission-self-help',
  actionVerb: 'overload-notify',
  models: 'src/core/workAdmission.ts (WorkAdmission.observe — close on saturated/impaired, self-help once per closed episode, reopen only after 5 good samples)',
  modelsPath: 'src/core/workAdmission.ts',
  restartPosture: {
    pressureSurvives: false,
    resetSafeReason:
      'The closed-episode latch is process-local by design (the audit stream records it; nothing re-reads it). A reconstruction under the same overload cannot re-fire immediately: the sampler needs 2 of 3 fresh samples before any non-unknown verdict (≥30 s) and WorkAdmission needs 3 consecutive overloaded samples (45 s) before self-help, so a restart loop is rate-floored at one item per ≥75 s and the supervisor restart backoff bounds the loop itself.',
  },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 15_000, // the real sample cadence (LOAD_SAMPLE_INTERVAL_MS)
  makeUnderPressure(f, sink) {
    const wa = new WorkAdmission({
      config: () => ({ enabled: true, dryRun: false, reopenAfterGoodSamples: 5, selfHelpAfterSaturatedSamples: 3 }),
      // Never acquired on this path (no operator admit in the model); a real
      // semaphore object is required by the type, pointed at a tmp path.
      recoverySlot: new HostSpawnSemaphore({ holdersPath: path.join(os.tmpdir(), 'instar-overload-admission-model-slot.json'), cap: 1 }),
      now: () => f.clock.nowMs(),
      onSustainedOverload: () => { sink.emit({ verb: 'notify', target: 'overload-self-help' }); },
    });
    return {
      tick() {
        sink.considered += 1;
        wa.observe('saturated'); // the worst case: overloaded on every sample, never clearing
      },
    };
  },
};

/**
 * interactive-login-expired-swap — CMT-1008. A topic session stuck at Claude Code's expired-login
 * screen is swapped onto a signed-in account. Under the pinned fixture the swap is always refused
 * (targetAlwaysRejects: no eligible alternate / refresh refused) and the session never leaves the
 * screen, so the monitor re-offers it forever. The REAL brake (`decideLoginExpiredSwap`, the same
 * function the recovery calls): one attempt per 10-min cooldown, at most 3 per session, then it
 * stays put. A successful swap resets the budget, but only after the dead source account is marked
 * needs-reauth and excluded, so successes are bounded by the pool size (not modelled: the fixture
 * refuses every swap).
 */
/**
 * replicated-store-reconciler — docs/specs/statesync-writer-agnostic-reconciler.md §4.5.
 * Under the pinned worst case (the store read always fails), the real breaker
 * arithmetic (nextBreakerState): 3 failures, then interval × 2^level waits capped at
 * 60 min, then PARK after 24 h at the cap — no further attempts until a restart or a
 * config change. The attempt count settles; it does not grow with uptime.
 */
const replicatedStoreReconcilerRetry: SelfActionController = {
  id: 'replicated-store-reconciler',
  actionVerb: 'reconcile-retry',
  models: 'src/core/ReplicatedStoreReconciler.ts (noteFailure → nextBreakerState: backoff to 60 min, park after 24 h at the cap)',
  modelsPath: 'src/core/ReplicatedStoreReconciler.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The breaker is in memory; a restart is the documented operator lever to retry a parked store, and nothing in this controller causes a restart.' },
  boundK: 40,
  perTargetBoundK: 40,
  ticks: 600,
  tickMs: 10 * 60_000, // the default reconcile interval
  makeUnderPressure(f, sink) {
    const TARGET = 'knowledge';
    let state: { failures: number; level: number; capSince?: number } = { failures: 0, level: 0 };
    let waitUntil = 0;
    let parked = false;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (parked || now < waitUntil) return;
        sink.emit({ verb: 'reconcile-retry', target: TARGET });
        if (!f.targetAlwaysRejects()) { state = { failures: 0, level: 0 }; waitUntil = 0; return; }
        const next = nextBreakerState(state, now, RECONCILE_LIMITS.defaultIntervalMs);
        state = { failures: next.failures, level: next.level, capSince: next.capSince };
        if (next.waitUntil) waitUntil = next.waitUntil;
        if (next.park) parked = true;
      },
    };
  },
};

const interactiveLoginExpiredSwap: SelfActionController = {
  id: 'interactive-login-expired-swap',
  actionVerb: 'account-swap',
  models: 'src/core/InteractiveLoginExpiredRecovery.ts (decideLoginExpiredSwap: 10-min cooldown + 3-attempt cap per session)',
  modelsPath: 'src/core/InteractiveLoginExpiredRecovery.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The attempt budget is in memory; after a restart a stuck session needs a fresh 60-s dwell and is again capped at 3 attempts, and nothing in this controller causes a restart.' },
  boundK: INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS,
  perTargetBoundK: INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS,
  ticks: 60,
  tickMs: 5 * 60_000, // the monitor re-offers well inside every cooldown
  makeUnderPressure(f, sink) {
    const TARGET = 'stuck-topic-session';
    let attempts = 0;
    let lastAt: number | null = null;
    return {
      tick() {
        sink.considered += 1;
        const d = decideLoginExpiredSwap({ attempts, lastAttemptAtMs: lastAt, nowMs: f.clock.nowMs(),
          cooldownMs: INTERACTIVE_LOGIN_SWAP_COOLDOWN_MS, maxAttempts: INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS });
        if (d !== 'attempt') return;
        attempts += 1; lastAt = f.clock.nowMs();
        sink.emit({ verb: 'account-swap', target: TARGET });
        if (!f.targetAlwaysRejects()) { attempts = 0; } // a real move (never under the fixture)
      },
    };
  },
};

/**
 * claude-key-session-refresh — spec cloud-key-internal-calls. After a working sign-in key is proven,
 * a session at the login screen is restarted so it can answer. Under the pinned fixture every refresh
 * is refused. The REAL brake is `decideKeyRefresh`: at most 3 attempts, then the session leaves the
 * list and is reported. Nothing re-adds it within the episode, and a session already refreshed onto
 * this key is never queued again.
 */
const claudeKeySessionRefresh: SelfActionController = {
  id: 'claude-key-session-refresh',
  actionVerb: 'session-refresh',
  models: 'src/core/ClaudeKeyHealth.ts (decideKeyRefresh: 3-attempt cap per session per episode)',
  modelsPath: 'src/core/ClaudeKeyHealth.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Attempt counts are persisted with the pending list, so a restart resets nothing, and the list only fills after a key is proven working.' },
  boundK: REFRESH_MAX_ATTEMPTS,
  perTargetBoundK: REFRESH_MAX_ATTEMPTS,
  ticks: 60,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'stuck-session';
    let attempts = 0;
    return {
      tick() {
        sink.considered += 1;
        if (decideKeyRefresh({ attempts, maxAttempts: REFRESH_MAX_ATTEMPTS }) !== 'attempt') return;
        attempts += 1;
        sink.emit({ verb: 'session-refresh', target: TARGET });
        if (!f.targetAlwaysRejects()) { attempts = 0; } // a real refresh (never under the fixture)
      },
    };
  },
};

/**
 * usage-limit-session-refresh — when Claude usage comes back, a conversation with messages waiting is
 * restarted. Worst case, the probe keeps passing while the session keeps hitting the limit (say it
 * sits on another account). The REAL brake is `decideLimitRefresh`: 3 restarts per session in a
 * rolling day, then it is left as it is and reported.
 */
const usageLimitSessionRefresh: SelfActionController = {
  id: 'usage-limit-session-refresh',
  actionVerb: 'session-refresh',
  models: 'src/core/UsageLimitWatch.ts (decideLimitRefresh: 3 restarts per session per rolling day)',
  modelsPath: 'src/core/UsageLimitWatch.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Restart times are persisted, so a server restart resets nothing, and a server restart is never caused by this controller.' },
  boundK: REFRESH_MAX_PER_DAY,
  perTargetBoundK: REFRESH_MAX_PER_DAY,
  ticks: 60,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'walled-session';
    let recent = 0;
    return {
      tick() {
        sink.considered += 1;
        if (decideLimitRefresh({ recentRefreshes: recent }) !== 'attempt') return;
        recent += 1;
        sink.emit({ verb: 'session-refresh', target: TARGET });
        if (!f.targetAlwaysRejects()) { recent = 0; } // it answered (never under the fixture)
      },
    };
  },
};

/**
 * slack-refused-hold-retry — a refused Slack conversation start is retried. Under the pinned fixture
 * every retry is refused. The REAL brake is `decideRefusedRetry`: a fixed schedule of 6 tries over
 * about two hours, then the person is asked to resend and the messages are dropped. Nothing re-adds
 * them unless the person sends again.
 */
const slackRefusedHoldRetry: SelfActionController = {
  id: 'slack-refused-hold-retry',
  actionVerb: 'session-spawn',
  models: 'src/core/SlackRefusedHold.ts (decideRefusedRetry: 6 tries per conversation, then dropped)',
  modelsPath: 'src/core/SlackRefusedHold.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Attempts are persisted with the held messages, so a restart resets nothing, and a restart is never caused by this controller.' },
  boundK: RETRY_DELAYS_MS.length,
  perTargetBoundK: RETRY_DELAYS_MS.length,
  ticks: 60,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'refused-conversation';
    let attempts = 0;
    return {
      tick() {
        sink.considered += 1;
        if (decideRefusedRetry({ attempts }) !== 'attempt') return;
        attempts += 1;
        sink.emit({ verb: 'session-spawn', target: TARGET });
        if (!f.targetAlwaysRejects()) { attempts = 0; } // it got through (never under the fixture)
      },
    };
  },
};

/**
 * device-limit-session-move — codex-device-limit-tripwire §4. A live interactive Codex session on
 * an account benched for a (suspected) device limit is moved to another Codex account. Under the
 * pinned fixture every move is refused, so the bench never clears its sessions. The REAL brake is
 * the same `decideLoginExpiredSwap` the mover calls: one attempt per 10-min cooldown, at most 3 per
 * session, then it stays put. Moves are also serialised one per 30 s per machine (not modelled:
 * a stricter bound on the burst, not on the total).
 */
/**
 * usage-wall-rescue — UsageWallRescue's real gate (decideRescueGate, the only
 * time gate the class uses; docs/specs/usage-wall-rescue.md) under the worst
 * case: the watchdog reports the same session at its usage wall on every
 * 5-minute tick, forever; an account with room always exists; and every move
 * is refused (targetAlwaysRejects). Brakes: a 10-minute base interval,
 * doubling back-off per failed move, a breaker after 5 failed moves holding 24
 * hours, 12 moves/hour per machine. Over the horizon (and twice it) the count
 * settles at 5 for the one session.
 */
const usageWallRescueMove: SelfActionController = {
  id: 'usage-wall-rescue',
  actionVerb: 'account-swap',
  models: 'src/core/UsageWallRescue.ts (decideRescueGate: base interval, doubling back-off per failed move, 5-failure breaker for 24h, 12/hour per machine)',
  modelsPath: 'src/core/UsageWallRescue.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The back-off and breaker are in memory; a server restart (never caused by this controller) starts a fresh budget, still capped at 5 failed moves per session and 12 per hour.' },
  boundK: WALL_RESCUE_LIMITS.breakerThreshold,
  perTargetBoundK: WALL_RESCUE_LIMITS.breakerThreshold,
  ticks: 100,
  tickMs: 5 * 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'walled-session';
    let failedMoves = 0;
    let lastFailedAtMs: number | undefined;
    let lastCheckAtMs: number | undefined;
    const moveTimesMs: number[] = [];
    return {
      tick() {
        sink.considered += 1;
        const nowMs = f.clock.nowMs();
        if (decideRescueGate({ failedMoves, lastFailedAtMs, lastCheckAtMs, moveTimesMs, nowMs, limits: WALL_RESCUE_LIMITS }) !== null) return;
        lastCheckAtMs = nowMs;
        moveTimesMs.push(nowMs);
        sink.emit({ verb: 'account-swap', target: TARGET });
        if (f.targetAlwaysRejects()) { failedMoves += 1; lastFailedAtMs = nowMs; } else { failedMoves = 0; lastFailedAtMs = undefined; }
      },
    };
  },
};

const deviceLimitSessionMove: SelfActionController = {
  id: 'device-limit-session-move',
  actionVerb: 'account-swap',
  models: 'src/core/DeviceLimitSessionMover.ts (decideLoginExpiredSwap: 10-min cooldown + 3-attempt cap per session; 30-s serialisation)',
  modelsPath: 'src/core/DeviceLimitSessionMover.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The attempt budget is in memory; after a restart a benched account only moves sessions again on a new bench, still capped at 3 attempts per session, and nothing in this controller causes a restart.' },
  boundK: INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS,
  perTargetBoundK: INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS,
  ticks: 60,
  tickMs: 5 * 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'session-on-benched-account';
    let attempts = 0;
    let lastAt: number | null = null;
    return {
      tick() {
        sink.considered += 1;
        const d = decideLoginExpiredSwap({ attempts, lastAttemptAtMs: lastAt, nowMs: f.clock.nowMs(),
          cooldownMs: INTERACTIVE_LOGIN_SWAP_COOLDOWN_MS, maxAttempts: INTERACTIVE_LOGIN_SWAP_MAX_ATTEMPTS });
        if (d !== 'attempt') return;
        attempts += 1; lastAt = f.clock.nowMs();
        sink.emit({ verb: 'account-swap', target: TARGET });
        if (!f.targetAlwaysRejects()) { attempts = 0; }
      },
    };
  },
};

/**
 * overload-shed — trustworthy-machine-load Part D (D1–D4). The real
 * OverloadShedPlanner under the pinned worst case: this machine's admission is
 * closed and enforced on every sample, forever; a healthy peer always has room;
 * and the peer NEVER claims a proposed topic (every move expires). Brakes, all in
 * the planner: one live move at a time (10 min entry TTL), 2 moves per hour, a
 * 6 h per-topic cooldown, MAX_ATTEMPTS_PER_TOPIC (2) per overload episode, and
 * at most MAX_REFUNDS_PER_TOPIC (2) refunds for proposals whose transfer never
 * started (the worst case modelled here). The episode never ends under pressure,
 * so the total settles at no more than 4 × the topics (5 topics → 20 proposals) and the
 * per-topic count at 4, independent of the horizon. The reconciler (the actuator)
 * additionally initiates at most ONE transfer per topic per episode. The episode,
 * attempt and refund counts are durable, so a restart continues the same episode.
 */
function makeOverloadShedPlanner(f: PressureFixture, sink: ActionSink): { tick(): void } {
  let statePath = f.durableState.get('overload-shed-state-path') as string | undefined;
  if (!statePath) {
    statePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-overload-shed-model-')), 'state.json');
    f.durableState.set('overload-shed-state-path', statePath);
  }
  const topics = Array.from({ length: 5 }, (_, i) => ({ sessionKey: String(1001 + i), pinned: false }));
  const nowIso = () => new Date(f.clock.nowMs()).toISOString();
  const planner = new OverloadShedPlanner({
    config: () => ({ ...DEFAULT_OVERLOAD_SHED, enabled: true, dryRun: false }),
    selfMachineId: () => 'm-self',
    admission: () => ({ acceptingWork: false, enforced: true }),
    capacities: () => [
      { machineId: 'm-self', online: true, maxSessions: 10, activeSessionCount: 10, loadVerdict: 'saturated' },
      { machineId: 'm-peer', online: true, maxSessions: 100, activeSessionCount: 1, loadVerdict: 'ok',
        liveness: { state: 'live', evidenceAgeMs: 5_000, evidenceAt: nowIso(), source: 'direct' } },
    ] as MachineCapacity[],
    ownedTopics: () => topics,
    ownerOf: () => 'm-self', // the peer never claims: every proposed move expires
    // Worst case for the refund path: the transfer is never even started, so every
    // expiry is refundable — capped at MAX_REFUNDS_PER_TOPIC per topic per episode.
    statusOf: () => ({ status: 'active' }),
    placement: new PlacementExecutor(),
    statePath,
    now: () => f.clock.nowMs(),
    // Every live-move gate open, or the planner proposes nothing and the bound proves nothing.
    poolStage: () => 'rebalance',
    proofFresh: () => true,
    quietTopics: () => new Set(topics.map((t) => t.sessionKey)),
    moveActuatorLive: () => true,
  });
  let proposedSeen = 0; // per-process counter (the planner's counters are in memory)
  return {
    tick() {
      sink.considered += 1;
      planner.tick();
      const proposed = (planner.status() as { counters: { proposed: number } }).counters.proposed;
      const live = planner.overloadMoves()[0];
      if (proposed > proposedSeen && live) {
        proposedSeen = proposed;
        sink.emit({ verb: 'converge-overload-transfer', target: live.sessionKey });
      }
    },
  };
}

const overloadShed: SelfActionController = {
  id: 'overload-shed',
  actionVerb: 'converge-overload-transfer',
  models: 'src/core/OverloadShedPlanner.ts (OverloadShedPlanner.tick — one live move, 2/hour breaker, 6 h topic cooldown, 2 attempts + 2 never-started refunds per topic per durable overload episode)',
  modelsPath: 'src/core/OverloadShedPlanner.ts',
  boundK: 20,
  perTargetBoundK: 4,
  ticks: 4 * 60 * 16, // 16 hours of 15 s samples (enough for 20 proposals at 2/hour)
  tickMs: 15_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return makeOverloadShedPlanner(f, sink); },
  },
  makeUnderPressure(f, sink) { return makeOverloadShedPlanner(f, sink); },
};

/**
 * attention-lifecycle-pass — the hourly attention reconciliation pass
 * (src/messaging/TelegramAdapter.ts runAttentionLifecyclePass; spec
 * docs/specs/attention-lifecycle-close-on-cause.md §3.4): supersede duplicate
 * open rows → producer-verified clears → bounded expiry. Convergence shape:
 * every action moves a row to a TERMINAL state (DONE) the pass itself never
 * reopens, so under the pinned worst case — a backlog of duplicate and stale
 * rows nobody ever touches again — the total action count is exactly one
 * close per row that qualifies and the per-row count is 1; from the second
 * pass on, with no new rows, it closes zero. The brake is structural
 * (terminal state + idempotent re-read), not a counter. Drives the SAME pure
 * decision functions the adapter calls (planAttentionSupersessions,
 * decideAttentionExpiry), not a re-implementation.
 */
const attentionLifecyclePass: SelfActionController = {
  id: 'attention-lifecycle-pass',
  actionVerb: 'reap-stale-attention-row', // 'reap' detector token: a row is retired to DONE
  models: 'src/messaging/TelegramAdapter.ts (runAttentionLifecyclePass — supersede → verified clears → expiry; startAttentionLifecycleTimers hourly)',
  modelsPath: 'src/messaging/TelegramAdapter.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      // The rows are durable (state/attention-items.json); a restart re-reads
      // them with their terminal statuses, so a closed row stays closed and the
      // pass finds nothing new. Modelled by rebuilding the controller over the
      // SAME durable row map.
      return makeAttentionLifecyclePassModel(f, sink, f.durableState);
    },
  },
  // 10 duplicate conditions × 3 rows: 2 superseded each (20) and the 10 keepers then expire as
  // stale automated rows (10); + 20 stale automated + 5 stale operator-asked = 55 closes, ever.
  boundK: 10 * 2 + 10 + 20 + 5,
  perTargetBoundK: 1,
  ticks: 72, // three days of hourly passes
  tickMs: 60 * 60 * 1000,
  makeUnderPressure(f, sink) {
    return makeAttentionLifecyclePassModel(f, sink, f.durableState);
  },
};

function makeAttentionLifecyclePassModel(f: PressureFixture, sink: ActionSink, durable: Map<string, unknown>): { tick(): void } {
  type Row = AttentionLifecycleItem & { status: string };
  const KEY = 'attention-lifecycle-pass:rows';
  const DAY = 86_400_000;
  // Virtual "now" starts far enough along that the seeded rows are already stale.
  const base = f.clock.nowMs() + 400 * DAY;
  if (!durable.has(KEY)) {
    const rows = new Map<string, Row>();
    const at = (daysAgo: number) => new Date(base - daysAgo * DAY).toISOString();
    for (let c = 0; c < 10; c++) {
      // Three timestamped duplicates of one condition (a legacy producer without a conditionKey).
      for (let d = 0; d < 3; d++) {
        const id = `held:${c}:${1_700_000_000_000 + c * 1000 + d}`;
        rows.set(id, { id, title: 'A reply is held', category: 'telegram-origin', sourceContext: 'origin', priority: 'NORMAL', status: 'OPEN', createdAt: at(30 - d), updatedAt: at(30 - d) });
      }
    }
    for (let i = 0; i < 20; i++) {
      const id = `rope-health-urgent:${i}:ep-1`;
      rows.set(id, { id, title: `rope ${i} down`, category: 'mesh', sourceContext: 'rope-health', priority: 'NORMAL', status: 'OPEN', createdAt: at(40), updatedAt: at(40) });
    }
    for (let i = 0; i < 5; i++) {
      const id = `agent:ask-${i}`;
      rows.set(id, { id, title: `Your call on thing ${i}?`, category: 'decision', sourceContext: 'agent', priority: 'NORMAL', status: 'OPEN', createdAt: at(60), updatedAt: at(60) });
    }
    // The floors: never acted on, however long the horizon.
    rows.set('sec-1', { id: 'sec-1', title: 'Rotate exposed GitHub access token', category: 'security', priority: 'HIGH', status: 'OPEN', createdAt: at(90), updatedAt: at(90) });
    rows.set('ack-1', { id: 'ack-1', title: 'operator is on it', category: 'general', sourceContext: 'x', priority: 'NORMAL', status: 'ACKNOWLEDGED', createdAt: at(90), updatedAt: at(90) });
    durable.set(KEY, rows);
  }
  const rows = durable.get(KEY) as Map<string, Row>;
  const cfg = resolveAttentionLifecycleConfig(undefined);
  const close = (row: Row) => {
    row.status = 'DONE';
    row.updatedAt = new Date(base + f.clock.nowMs()).toISOString();
    sink.emit({ verb: 'reap-stale-attention-row', target: row.id });
  };
  return {
    tick() {
      sink.considered += 1;
      const nowMs = base + f.clock.nowMs();
      // 1. supersede duplicates (the same pure planner the adapter uses)
      for (const plan of planAttentionSupersessions([...rows.values()])) {
        for (const dup of plan.close) close(rows.get(dup.id)!);
      }
      // 2. verified clears: the pinned worst case has NO producer that ever answers 'cleared'.
      // 3. expiry (the same pure decision the adapter uses); the fixture's first pass is live.
      for (const row of rows.values()) {
        if (row.status !== 'OPEN') continue;
        const d = decideAttentionExpiry(row, cfg, nowMs);
        if (d.expire) close(row);
      }
    },
  };
}


/**
 * throwaway-expiry-teardown — test-agent-leak-guard (docs/specs/test-agent-leak-guard.md).
 * An expired throwaway's server/lifeline runs the teardown at every start; if
 * its own launchd job cannot be unloaded, launchd KeepAlive restarts it, so the
 * teardown is re-attempted on every restart. Drives the REAL
 * teardownExpiredThrowaway under the "unload always fails" pressure: each tick
 * is one launchd restart. The attempt counter lives in the on-disk marker
 * (survives restart), and after MAX_TEARDOWN_ATTEMPTS the outcome is
 * `quarantined` (terminal) — no further unload attempts, horizon-independent.
 */
function makeThrowawayTeardownLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  let dir = f.durableState.get('throwaway-teardown-dir') as string | undefined;
  if (!dir) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'self-action-throwaway-'));
    fs.mkdirSync(path.join(dir, '.instar', 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ projectName: 'sa', throwawayAgent: { createdAt: 'x', expiresAt: '2000-01-01T00:00:00Z' } }));
    f.durableState.set('throwaway-teardown-dir', dir);
  }
  const projectDir = dir;
  return {
    tick() {
      sink.considered += 1; // one launchd restart considered per tick
      checkThrowawayExpiry('sa', projectDir, {
        platform: 'darwin',
        homes: [path.join(projectDir, 'nohome')],
        uid: 501,
        run: (_cmd, args) => {
          if (args[0] === 'print') return `\tworking directory = ${projectDir}\n`;
          if (args[0] === 'bootout') {
            sink.emit({ verb: 'kill', target: 'ai.instar.sa' });
            if (f.targetAlwaysRejects()) throw new Error('bootout refused');
          }
          return '';
        },
      });
    },
  };
}

/**
 * local-verify-interrupted-resume — a server stop that kills a running PR verify
 * (2026-10-26: the lifeline's drift restart killed PR 2350's run four times, each
 * time un-counted and re-queued behind a fresh `main` verify). Modelled: every tick
 * is a server stop + boot under which the interrupted PR is restored FIRST
 * (`resumeFirst`, consumed on its single start — never two jumps per interruption),
 * its attempt stays counted (`attempts` never decremented), and the starved signal
 * fires ONCE per entry when `interruptions` reaches INTERRUPTION_LIMITS.starvedAfter
 * (`starvedRaised` persisted) — horizon-independent: 48 restarts ⇒ at most one
 * notify per entry (2 entries ⇒ boundK 2), not one per restart.
 */
const localVerifyInterruptedResume: SelfActionController = {
  id: 'local-verify-interrupted-resume',
  actionVerb: 'notify-starved-verify-retry',
  models: 'src/localVerify/LocalVerifyService.ts (shutdown/restoreQueue → interruptions + resumeFirst; checkStarved/raiseStarvedIfDue → decideStarved(interrupted); pump → decideStart(resumeFirst))',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  boundK: 2,
  perTargetBoundK: 1,
  ticks: 48,
  tickMs: 5 * 60_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeInterruptedResume(f, sink),
  },
  makeUnderPressure(f, sink) { return makeInterruptedResume(f, sink); },
};

/** Entries live in `durableState` (queue.json): a restart is one more interruption, never a reset. */
function makeInterruptedResume(f: PressureFixture, sink: ActionSink): { tick(): void } {
  type E = { pr: number; attempts: number; errorRetries: number; firstQueuedAt: number; starvedRaised: boolean; interruptions: number; resumeFirst?: true; running: boolean };
  const key = 'local-verify-interrupted-resume:queue';
  const t0 = f.clock.nowMs();
  let queue = (f.durableState.get(key) as E[] | undefined)
    ?? [301, 302].map((pr): E => ({ pr, attempts: 0, errorRetries: 0, firstQueuedAt: t0, starvedRaised: false, interruptions: 0, running: false }));
  f.durableState.set(key, queue);
  const main: { kind: 'main'; notBefore?: number; pr?: undefined } = { kind: 'main' };
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      // 1. The server stops: the running entry is interrupted (shutdown): counted, marked, re-queued first.
      const ran = queue.find((e) => e.running);
      if (ran) {
        ran.running = false;
        ran.interruptions += 1;
        ran.resumeFirst = true;
        queue = [ran, ...queue.filter((e) => e !== ran)];
        f.durableState.set(key, queue);
      }
      // 2. Boot: restored entries are checked for starvation before anything starts.
      for (const e of queue) {
        const d = decideStarved(e, now);
        if (!d.raise) continue;
        e.starvedRaised = true;
        if (d.reason !== 'interrupted' && e.interruptions >= 2) throw new Error('interruption threshold should raise with reason interrupted');
        sink.emit({ verb: 'notify-starved-verify-retry', target: String(e.pr) });
      }
      // 3. The boot-time `main` verify is queued; the interrupted PR must still start first.
      const q: Array<E | typeof main> = [main, ...queue];
      const d = decideStart({ foreignHolders: 0, queue: q, now, fairShare: { mainHealthy: false, oldestUnverifiedMainAt: now, lastStartWasMain: false } });
      if (d.kind !== 'start') return;
      const picked = q[d.index];
      if (ran && picked !== ran) throw new Error(`interrupted PR ${ran.pr} did not resume first (picked ${picked.pr ?? 'main'})`);
      if (picked.pr === undefined) return;
      // The start consumes resumeFirst (one jump per interruption) and counts the attempt.
      if (picked.resumeFirst !== true && ran === picked) throw new Error('resumeFirst was not set on the interrupted entry');
      delete picked.resumeFirst;
      picked.attempts += 1;
      picked.running = true;
      const prior = (f.durableState.get(key + ':attempts') as Map<number, number> | undefined) ?? new Map<number, number>();
      if ((prior.get(picked.pr) ?? 0) >= picked.attempts) throw new Error(`attempts went backwards for pr ${picked.pr} (an interrupted run was un-counted)`);
      prior.set(picked.pr, picked.attempts);
      f.durableState.set(key + ':attempts', prior);
    },
  };
}

const throwawayExpiryTeardown: SelfActionController = {
  id: 'throwaway-expiry-teardown',
  actionVerb: 'kill',
  models: 'src/core/ThrowawayAgentGuard.ts (teardownExpiredThrowaway — durable attempt counter, quarantine after MAX_TEARDOWN_ATTEMPTS)',
  modelsPath: 'src/core/ThrowawayAgentGuard.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeThrowawayTeardownLoop(f, sink),
  },
  boundK: MAX_TEARDOWN_ATTEMPTS,
  perTargetBoundK: MAX_TEARDOWN_ATTEMPTS,
  ticks: 40,
  tickMs: 10_000, // launchd ThrottleInterval
  eternalSentinel: undefined,
  makeUnderPressure: (f, sink) => makeThrowawayTeardownLoop(f, sink),
};

/** One failed provider result can cause at most three audited calls; SQLite
 * persists call_count and the 24-hour expiry across worker restarts. */
const jobSupervisionProviderRetry: SelfActionController = {
  id: 'job-supervision-provider-retry',
  actionVerb: 'retry-provider-call',
  models: 'src/scheduler/JobSupervisionWorker.ts (per-result provider retry via JobSupervisionStore.call_count)',
  modelsPath: 'src/scheduler/JobSupervisionWorker.ts',
  boundK: 3, perTargetBoundK: 3, ticks: 30, tickMs: 60 * 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => jobSupervisionRetryModel(f, sink) },
  makeUnderPressure: (f, sink) => jobSupervisionRetryModel(f, sink),
};

function jobSupervisionRetryModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects()) return;
    const count = (f.durableState.get('supervision-call-count') as number | undefined) ?? 0;
    if (count >= 3) return;
    f.durableState.set('supervision-call-count', count + 1);
    sink.emit({ verb: 'retry-provider-call', target: 'one-result' });
  } };
}

/** A missing run-history row gets one unchecked recovery record. Later ticks
 * see that row by unique run_id and cannot insert another. */
const jobSupervisionCensusRepair: SelfActionController = {
  id: 'job-supervision-census-repair',
  actionVerb: 'retry-census-repair',
  models: 'src/scheduler/JobSupervisionStore.ts (reconcileHistory unique run_id and unchecked recovery)',
  modelsPath: 'src/scheduler/JobSupervisionStore.ts',
  boundK: 1, perTargetBoundK: 1, ticks: 60, tickMs: 30_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => jobSupervisionCensusModel(f, sink) },
  makeUnderPressure: (f, sink) => jobSupervisionCensusModel(f, sink),
};

function jobSupervisionCensusModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects() || f.durableState.get('supervision-census-recovered')) return;
    f.durableState.set('supervision-census-recovered', true);
    sink.emit({ verb: 'retry-census-repair', target: 'one-run-id' });
  } };
}

/**
 * Session-pool stage promotion (CMT-1117) under a regression that shows ONLY at
 * the target stage: every hourly runner pass records green while the pool sits
 * at 'dark' and red while it sits at 'shadow'. Before the fix this flapped
 * dark<->shadow once a minute (69 promotions in a day). Now a promotion needs a
 * prior-stage green newer than the target's latest red, and stops after
 * MAX_TARGET_REDS_PER_COMMIT reds at the target per build. Runs the REAL
 * StageAdvancer + SessionPoolRolloutDriver; results and stage live in durable
 * state (the real ones are a file and config), so they survive restart.
 */
const sessionPoolStagePromotion: SelfActionController = {
  id: 'session-pool-stage-promotion',
  actionVerb: 'retry-stage-promotion',
  models: 'src/core/SessionPoolRolloutDriver.ts (auto-climb tick) over src/core/StageAdvancer.ts (advanceTo / reconcile)',
  modelsPath: 'src/core/SessionPoolRolloutDriver.ts',
  boundK: MAX_TARGET_REDS_PER_COMMIT,
  perTargetBoundK: MAX_TARGET_REDS_PER_COMMIT,
  ticks: 600,
  tickMs: 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => sessionPoolStagePromotionModel(f, sink) },
  makeUnderPressure: (f, sink) => sessionPoolStagePromotionModel(f, sink),
};

function sessionPoolStagePromotionModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const ROWS = 'session-pool-stage:rows';
  const STAGE = 'session-pool-stage:stage';
  const SHA = 'build-under-pressure';
  const rows = (): StageE2EResult[] => (f.durableState.get(ROWS) as StageE2EResult[] | undefined) ?? [];
  const store = {
    all: () => rows(),
    getLatestForStage: (idx: number) => { let l: StageE2EResult | null = null; for (const r of rows()) if (r.stage === idx) l = r; return l; },
    verify: () => true,
  } as unknown as SessionPoolE2EResultStore;
  const readStage = (): SessionPoolStage => (f.durableState.get(STAGE) as SessionPoolStage | undefined) ?? 'dark';
  const driver = new SessionPoolRolloutDriver({
    advancer: new StageAdvancer({
      resultStore: store,
      currentCommitSha: () => SHA,
      readStage,
      writeStageConfig: (st) => f.durableState.set(STAGE, st),
    }),
    enabled: () => true,
    targetCeiling: () => 'shadow',
  });
  return {
    tick() {
      sink.considered += 1;
      // The hourly runner records against the stage running now (every 60th tick).
      if (Math.round(f.clock.nowMs() / 60_000) % 60 === 0) {
        const stage = readStage();
        const result: 'green' | 'red' = stage === 'dark' ? 'green' : 'red';
        f.durableState.set(ROWS, [...rows(), { stage: stage === 'dark' ? 0 : 1, result, commitSha: SHA, ranAt: new Date(f.clock.nowMs()).toISOString(), evidenceRef: 'model', signature: 'model' }]);
      }
      const r = driver.tick();
      if (r.advancedTo) sink.emit({ verb: 'retry-stage-promotion', target: r.advancedTo });
    },
  };
}

/**
 * Preparing-run watchdog (topic 10000001225): a run stuck in 'preparing' gets
 * one notice in its topic. Under a delivery path that always rejects, each
 * failed send bumps the run record's durable attempt counter and the REAL
 * findStuckPreparingRuns stops selecting the run at PREPARING_NOTICE_MAX_ATTEMPTS,
 * so the count settles at the cap and stays there across a restart.
 */
const preparingRunWatchdog: SelfActionController = {
  id: 'preparing-run-watchdog',
  actionVerb: 'notify',
  models: 'src/core/AutonomousStartAdmission.ts (PreparingRunWatchdog — claim-before-send once per run, durable preparingNoticeAttempts cap)',
  modelsPath: 'src/core/AutonomousStartAdmission.ts',
  boundK: PREPARING_NOTICE_MAX_ATTEMPTS, perTargetBoundK: PREPARING_NOTICE_MAX_ATTEMPTS, ticks: 120, tickMs: 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => preparingRunWatchdogModel(f, sink) },
  makeUnderPressure: (f, sink) => preparingRunWatchdogModel(f, sink),
};

function preparingRunWatchdogModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered++;
    const nowMs = f.clock.nowMs();
    const run = {
      topicId: '9210', runId: 'run-stuck', status: 'preparing', registeredAt: new Date(nowMs - 60 * 60_000).toISOString(),
      preparingNoticeAttempts: (f.durableState.get('preparing-notice-attempts') as number | undefined) ?? 0,
      preparingNoticeAt: f.durableState.get('preparing-notice-at') as string | undefined,
    } as AutonomousRunRecord;
    if (findStuckPreparingRuns([run], { nowMs }).length === 0) return;
    // Claim: count the attempt and mark it sent before sending; a rejected send releases the mark.
    f.durableState.set('preparing-notice-attempts', run.preparingNoticeAttempts! + 1);
    f.durableState.set('preparing-notice-at', new Date(nowMs).toISOString());
    sink.emit({ verb: 'notify', target: run.runId });
    if (f.targetAlwaysRejects()) f.durableState.delete('preparing-notice-at');
  } };
}

/**
 * recommended-service-setup-restart — the check that restarts a dead setup session
 * (docs/specs/recommended-services.md; recommendedServiceRoutes reconcile). The pressure: a session
 * that dies at once, every time, forever. Convergence shape: durable starts count through
 * decideSetupRestart, capped at MAX_SETUP_STARTS with growing waits, then one notice and a durable
 * stop. A fresh yes needs the operator's PIN, so it can't re-arm this on its own.
 */
const recommendedServiceSetupRestart: SelfActionController = {
  id: 'recommended-service-setup-restart',
  actionVerb: 'spawn',
  models: 'src/recommended/setupRestart.ts (decideSetupRestart — durable start count, growing waits, one notice, durable stop)',
  modelsPath: 'src/recommended/setupRestart.ts',
  boundK: MAX_SETUP_STARTS + 1, perTargetBoundK: MAX_SETUP_STARTS + 1, ticks: 288, tickMs: 5 * 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => recommendedServiceSetupRestartModel(f, sink) },
  makeUnderPressure: (f, sink) => recommendedServiceSetupRestartModel(f, sink),
};

function recommendedServiceSetupRestartModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered++;
    if (f.durableState.get('setup-exhausted')) return;
    const nowMs = f.clock.nowMs();
    const decision = decideSetupRestart({
      starts: (f.durableState.get('setup-starts') as number | undefined) ?? 0,
      lastStartMs: (f.durableState.get('setup-last-start') as number | undefined) ?? null,
      nowMs,
    });
    if (decision === 'restart') {
      f.durableState.set('setup-starts', ((f.durableState.get('setup-starts') as number | undefined) ?? 0) + 1);
      f.durableState.set('setup-last-start', nowMs);
      sink.emit({ verb: 'spawn', target: 'jev' });
    } else if (decision === 'give-up') {
      f.durableState.set('setup-exhausted', true);
      sink.emit({ verb: 'notify', target: 'jev' });
    }
  } };
}

/**
 * machine-wedge-notice — the wedge dry-run operator notice (machine-self-maintenance
 * Part E rung 7; WedgeMonitor + MachineWedgeNotice). Off by default (its own flag);
 * modelled here with the flag ON, the worst case. The pressure: two evidence families
 * positive at every 2-minute sample, forever. Convergence shape: the judge and the
 * notice are keyed on a durable wedge CONDITION held in the host store, which closes
 * only on a real negative observation of one of its families or a new boot. A server
 * restart starts a fresh in-memory window, so the candidate re-forms 20 minutes later
 * as a new episode, but it is the same condition: no second notice. Across conditions
 * (a flapping machine, not this fixture) it is also capped at one ordinary and one
 * breaker notice per 24 hours.
 */
/**
 * machine-restart — the machine restart class (machine-self-maintenance Part E brakes;
 * HostMaintenanceStore.reserveEpisode -> checkBrakes, RestartActuator). The pressure: two
 * wedge evidence families positive forever, so the wedge path asks for a restart at every
 * 10-minute sample, and every restart "lands" (a new boot) but the wedge returns at once.
 * Convergence shape: an Eternal Sentinel bounded by the REAL brake function on a durable
 * ledger (fixture state survives reconstruction): never within 6 h of a boot, at most 2 per
 * 24 h and 3 per 7 days. The rate floor is the 6-hour rule.
 */
const machineRestart: SelfActionController = {
  id: 'machine-restart',
  actionVerb: 'machine-restart',
  models: 'src/monitoring/machineMaintenance/HostMaintenanceStore.ts (reserveEpisode + checkBrakes) -> RestartActuator.dispatch',
  modelsPath: 'src/monitoring/machineMaintenance/RestartActuator.ts',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 7 * 24 * 6,
  tickMs: 10 * 60_000,
  eternalSentinel: {
    reason: 'A machine that keeps wedging keeps being offered a restart at a bounded rate: never within 6 h of a boot, at most 2 per 24 h and 3 per 7 days, all enforced by the durable ledger brakes.',
    rateFloorMs: 6 * 60 * 60_000,
  },
  delegatedGiveUp: 'The ledger brakes (6 h since boot, 2 per 24 h, 3 per 7 days) and, past them, the operator attention item',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeMachineRestart(f, sink),
  },
  makeUnderPressure(f, sink) {
    return makeMachineRestart(f, sink);
  },
};

function makeMachineRestart(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const ledger = (f.durableState.get('machine-restart:ledger') as LedgerRow[] | undefined) ?? [];
      const bootAt = (f.durableState.get('machine-restart:bootAt') as number | undefined) ?? now - 7 * 24 * 60 * 60_000;
      if (!f.targetAlwaysRejects()) return; // the wedge cleared (never under this fixture)
      if (checkBrakes(ledger, { kind: 'wedge', now, bootAt }) !== null) return;
      const n = ((f.durableState.get('machine-restart:seq') as number | undefined) ?? 0) + 1;
      const row = (state: EpisodeRow['state']): EpisodeRow => ({ type: 'episode', episodeId: `ep${n}`, generation: 1, kind: 'wedge', state, bootAt, expiresAt: now + 30 * 60_000, at: now, by: 'model', ...(state === 'dispatched' ? { rung: 1 as const, dispatch: 'accepted' as const } : {}) });
      f.durableState.set('machine-restart:seq', n);
      f.durableState.set('machine-restart:ledger', [...ledger, row('reserved'), row('dispatched'), row('restarted')]);
      f.durableState.set('machine-restart:bootAt', now); // the restart lands: a new boot now
      sink.emit({ verb: 'machine-restart', target: 'machine:self' });
    },
  };
}

const machineWedgeNotice: SelfActionController = {
  id: 'machine-wedge-notice',
  actionVerb: 'wedge-notify',
  models: 'src/monitoring/machineMaintenance/WedgeMonitor.ts (considerCandidate + sendNotice: durable condition latch, 24 h notice cap) via src/monitoring/MachineWedgeNotice.ts',
  modelsPath: 'src/monitoring/MachineWedgeNotice.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 720,
  tickMs: 2 * 60_000, // 2-minute sampling while evidence is positive — 24 h of a wedge that never clears
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeMachineWedgeNotice(f, sink),
  },
  makeUnderPressure(f, sink) {
    return makeMachineWedgeNotice(f, sink);
  },
};

/**
 * machine-wedge-canary-reap — the F1 canary cleanup (machine-self-maintenance Part E;
 * WedgeMonitor.endLeftoverCanaries + endCanaries, fb-92ed1f8b-3a2). Each sample launches
 * one canary; on a wedged GUI path it is left stopped and the sampler ends it. The pressure:
 * a wedge that never clears, sampled every 2 minutes forever. Convergence shape: an Eternal
 * Sentinel. It ends only what its own sample launched (one canary per sample, each pid once),
 * so its rate is the sampler's single-flight cadence and nothing accumulates: without it the
 * stopped canaries pile up instead (11 in 20 h on the Studio).
 */
const machineWedgeCanaryReap: SelfActionController = {
  id: 'machine-wedge-canary-reap',
  actionVerb: 'canary-reap',
  models: 'src/monitoring/machineMaintenance/WedgeMonitor.ts (sample: endLeftoverCanaries before the launch, endCanaries of a stopped canary after it)',
  modelsPath: 'src/monitoring/machineMaintenance/WedgeMonitor.ts',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: 1,
  ticks: 720,
  tickMs: 2 * 60_000,
  eternalSentinel: {
    reason: 'Cleanup of its own probe: one stuck canary ended per wedge sample, each pid once, at the sampler cadence; a new boot or a cleared wedge stops it.',
    rateFloorMs: 2 * 60_000,
  },
  delegatedGiveUp: 'The wedge sampler cadence (single-flight, 2-minute floor while positive) and the boot that ends the wedge',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeMachineWedgeCanaryReap(f, sink),
  },
  makeUnderPressure(f, sink) {
    return makeMachineWedgeCanaryReap(f, sink);
  },
};

const machineWedgeGentleResume: SelfActionController = {
  id: 'machine-wedge-gentle-resume',
  actionVerb: 'stopped-launch-nudge',
  models: 'src/monitoring/machineMaintenance/WedgeMonitor.ts (gentleRung: SIGCONT to stopped app launches while the canary itself is left stopped; GENTLE_MAX_PER_PROCESS per pid, GENTLE_MAX_PER_SAMPLE per sample)',
  modelsPath: 'src/monitoring/machineMaintenance/WedgeMonitor.ts',
  // Three launches that LaunchServices stops again after every resume (the wedge never clears).
  boundK: 3 * 2,
  perTargetBoundK: 2,
  ticks: 720,
  tickMs: 2 * 60_000,
  delegatedGiveUp: 'Rungs 1-7 and the operator notice: a launch stopped again after two resumes is left to them',
  restartPosture: {
    pressureSurvives: false,
    resetSafeReason: 'The per-pid count is in memory: a server restart allows at most two more resumes per stuck launch, and SIGCONT only continues a process, so a reset can neither end one nor lose work.',
  },
  makeUnderPressure(f, sink) {
    return makeMachineWedgeGentleResume(f, sink);
  },
};

function makeMachineWedgeGentleResume(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const CADENCE_MS = 2 * 60_000;
  const MAX_PER_PID = 2;
  const stuck = [405, 406, 407];
  const resumes = new Map<number, number>();
  let last: number | undefined;
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      if (last !== undefined && now - last < CADENCE_MS) return;
      last = now;
      // The pressure: the canary is left stopped every sample, and every launch is stopped again.
      if (!f.targetAlwaysRejects()) return;
      for (const pid of stuck) {
        const n = resumes.get(pid) ?? 0;
        if (n >= MAX_PER_PID) continue;
        resumes.set(pid, n + 1);
        sink.emit({ verb: 'stopped-launch-nudge', target: `pid:${pid}` });
      }
    },
  };
}

function makeMachineWedgeCanaryReap(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const CADENCE_MS = 2 * 60_000;
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      // The sampler is single-flight with its next sample scheduled from the last one, held
      // in the host store's wedge state, so a reconstruction does not sample early.
      const last = f.durableState.get('machine-wedge:last-sample') as number | undefined;
      if (last !== undefined && now - last < CADENCE_MS) return;
      f.durableState.set('machine-wedge:last-sample', now);
      // Before the launch: leftovers were already ended last sample, so none remain.
      // The launch: on a wedged path the new canary is left stopped. After: end it, once.
      if (f.targetAlwaysRejects()) {
        const n = ((f.durableState.get('machine-wedge:canary-seq') as number | undefined) ?? 0) + 1;
        f.durableState.set('machine-wedge:canary-seq', n);
        sink.emit({ verb: 'canary-reap', target: `canary:${n}` });
      }
    },
  };
}

function makeMachineWedgeNotice(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const WINDOW_MS = 20 * 60_000;
  const MIN_OBS = 3;
  const DAY_MS = 24 * 60 * 60_000;
  // In-memory: the evidence window (lost on restart, as in the real monitor).
  let run: { startAt: number; observations: number } | null = null;
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      // The pressure: both families positive at every sample (targetAlwaysRejects — the wedge never clears).
      const bothPositive = f.targetAlwaysRejects();
      if (!bothPositive) {
        // A real negative closes the durable condition (never reached under this fixture).
        f.durableState.delete('machine-wedge:condition');
        run = null;
        return;
      }
      run = run ? { startAt: run.startAt, observations: run.observations + 1 } : { startAt: now, observations: 1 };
      if (run.observations < MIN_OBS || now - run.startAt < WINDOW_MS) return;
      const condition = f.durableState.get('machine-wedge:condition') as { judged: boolean } | undefined;
      if (condition?.judged) return; // the same condition after a restart: no second notice
      f.durableState.set('machine-wedge:condition', { judged: true });
      const sent = ((f.durableState.get('machine-wedge:notices') as number[] | undefined) ?? []).filter((t) => now - t < DAY_MS);
      if (sent.length > 0) return;
      sink.emit({ verb: 'wedge-notify', target: 'machine:self' });
      f.durableState.set('machine-wedge:notices', [...sent, now]);
    },
  };
}

/**
 * a2a-required-acknowledgment D1: a receipt the sender must hear is a pending row,
 * retried with doubling backoff to a ceiling, and expired after an hour. Under a
 * send that always fails, the row must stop by itself. Its state is durable, so a
 * restart neither resets the backoff nor extends the expiry.
 */
const requiredAckPendingRetry: SelfActionController = {
  id: 'required-ack-pending-retry',
  actionVerb: 'receipt-retry',
  models: 'src/threadline/requiredAckService.ts (tick: pending rows with doubling backoff and a one-hour expiry)',
  modelsPath: 'src/threadline/requiredAckService.ts',
  boundK: 12,
  perTargetBoundK: 12,
  ticks: 480,
  tickMs: PENDING_TICK_MS,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeRequiredAckPendingRetry(f, sink),
  },
  makeUnderPressure(f, sink) {
    return makeRequiredAckPendingRetry(f, sink);
  },
};

function makeRequiredAckPendingRetry(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const row = (f.durableState.get('required-ack:pending') as { expiresAt: number; attempts: number; nextAt: number } | undefined)
        ?? { expiresAt: now + PENDING_TTL_MS, attempts: 0, nextAt: now };
      if (now >= row.expiresAt) { f.durableState.set('required-ack:pending', row); return; }
      if (now < row.nextAt) { f.durableState.set('required-ack:pending', row); return; }
      sink.emit({ verb: 'receipt-retry', target: 'peer:one' });
      // The pressure: the send never succeeds.
      const attempts = row.attempts + 1;
      const wait = Math.min(PENDING_TICK_MS * 2 ** Math.max(0, attempts - 1), PENDING_MAX_BACKOFF_MS);
      f.durableState.set('required-ack:pending', { ...row, attempts, nextAt: now + wait });
    },
  };
}

/** Coverage alert delivery under a permanently failing transport. The on-disk
 * episode timestamp is the brake and survives reconstruction. */
const jobCoverageAlertRetry: SelfActionController = {
  id: 'job-coverage-alert-retry',
  actionVerb: 'retry-coverage-alert',
  models: 'src/core/JobCoverageMonitor.ts (durable episode attempts, one-hour failed-send floor and daily delivered reminder)',
  modelsPath: 'src/core/JobCoverageMonitor.ts',
  delegatedGiveUp: 'operator recovery closes the episode; unresolved coverage is an eternal health signal with a one-hour minimum retry interval',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeJobCoverageAlertRetry(f, sink) },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 300,
  tickMs: 5 * 60_000,
  eternalSentinel: { reason: 'a failing coverage alert retries no more than hourly', rateFloorMs: 60 * 60_000 },
  makeUnderPressure: (f, sink) => makeJobCoverageAlertRetry(f, sink),
};

function makeJobCoverageAlertRetry(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered += 1;
    const now = f.clock.nowMs();
    const lastAttempt = f.durableState.get('coverage-alert:last-attempt') as number | undefined;
    if (lastAttempt !== undefined && now - lastAttempt < 60 * 60_000) return;
    f.durableState.set('coverage-alert:last-attempt', now);
    sink.emit({ verb: 'retry-coverage-alert', target: 'operator' });
    sink.emitTimesMs.push(now);
  } };
}

/** A portable transfer tick selects at most twenty jobs and cannot overlap. */
const jobPortableTransferPoll: SelfActionController = {
  id: 'job-portable-transfer-poll',
  actionVerb: 'retry-portable-job-batch',
  models: 'src/core/JobCoverageMonitor.ts (five-minute non-overlapping tick, durable rotating cursor, at most twenty jobs per peer)',
  modelsPath: 'src/core/JobCoverageMonitor.ts',
  delegatedGiveUp: 'a revoked or unavailable peer is reported as a coverage gap; a later bounded tick retries',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeJobPortableTransferPoll(f, sink) },
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 200,
  tickMs: 5 * 60_000,
  eternalSentinel: { reason: 'portable transfer is bounded to one batch per coverage tick', rateFloorMs: 5 * 60_000 },
  makeUnderPressure: (f, sink) => makeJobPortableTransferPoll(f, sink),
};
function makeJobPortableTransferPoll(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered += 1;
    const now = f.clock.nowMs();
    const last = f.durableState.get('portable-transfer:last-batch') as number | undefined;
    if (last !== undefined && now - last < 5 * 60_000) return;
    f.durableState.set('portable-transfer:last-batch', now);
    sink.emit({ verb: 'retry-portable-job-batch', target: 'registered-peer' });
    sink.emitTimesMs.push(now);
  } };
}
/**
 * job-silence-alert — a persistent silent job keeps asking the operator for
 * attention. A durable last-attempt stamp floors failed sends at one hour;
 * confirmed deliveries are reminded no more than once per day. The fixture
 * keeps delivery failing forever, the highest attempt-rate case.
 */
const jobSilenceAlert: SelfActionController = {
  id: 'job-silence-alert',
  actionVerb: 'silence-notify',
  models: 'src/scheduler/JobScheduler.ts (raiseContinuityAlert — hourly attempt floor and daily delivered reminder)',
  modelsPath: 'src/scheduler/JobScheduler.ts',
  delegatedGiveUp: 'the durable one-hour attempt floor; failed delivery cannot spin inside the five-minute poll',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 48 * 12,
  tickMs: 5 * 60_000,
  eternalSentinel: { reason: 'an enabled silent job remains operator-relevant, with a durable one-hour failed-send floor', rateFloorMs: 60 * 60_000 },
  restartPosture: { pressureSurvives: true, restartUnderPressure(f, sink) { return jobSilenceAlert.makeUnderPressure(f, sink); } },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const last = f.durableState.get('job-silence-last-attempt') as number | undefined;
      if (last !== undefined && now - last < 60 * 60_000) return;
      f.durableState.set('job-silence-last-attempt', now);
      sink.emit({ verb: 'silence-notify', target: 'silent-job' });
      sink.emitTimesMs.push(now);
    } };
  },
};

/** A retained Codex 429 pane is transitioned from running to failed before
 * the exit notice is emitted. The persisted status is the settling brake: a
 * monitor tick or server restart cannot emit a second notice for that run. */
const codex429ExitNotice: SelfActionController = {
  id: 'codex-429-exit-notice',
  actionVerb: 'rate-limit-notify',
  models: 'src/commands/server.ts (codexRateLimitExit listener, driven by SessionManager terminal status transition)',
  modelsPath: 'src/commands/server.ts',
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 100,
  tickMs: 5_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => codex429ExitNotice.makeUnderPressure(f, sink),
  },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      if (f.durableState.get('codex-429-session-status') === 'failed') return;
      f.durableState.set('codex-429-session-status', 'failed');
      sink.emit({ verb: 'rate-limit-notify', target: 'codex-session:one' });
    } };
  },
};

function makeProfileReconciliationNotice(f: PressureFixture, sink: ActionSink): { tick(): void } {
  // Reload on each tick to model repeated server boots under the same busy
  // mismatch. Only the durable episode claim survives, never a pending slot.
  return { tick() {
    sink.considered += 1;
    const notices = JSON.parse(String(f.durableState.get('profile-reconciliation-notices') ?? '{}')) as Record<string, string>;
    if (claimReconciliationNotice(notices, 'topic', 'same-unresolved-profile-mismatch')) {
      sink.emit({ verb: 'notify-profile-mismatch', target: 'topic' });
    }
    f.durableState.set('profile-reconciliation-notices', JSON.stringify(notices));
  } };
}

const profileReconciliationNotice: SelfActionController = {
  id: 'topic-profile-reconciliation-notice',
  actionVerb: 'notify-profile-mismatch',
  models: 'TopicProfileOrchestrator.bootReconcileSweep → durable mismatch episode claim; busy retry carries no twin notice',
  modelsPath: 'src/core/TopicProfileOrchestrator.ts',
  makeUnderPressure: makeProfileReconciliationNotice,
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 1000,
  tickMs: 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: makeProfileReconciliationNotice },
};

/** The standby limit-notice edge settles after one durable claim per serving
 * UUID. Repeated tiers, inbound messages and restarts retain the claim; only
 * an external serving reply or replacement UUID opens a different episode. */
function makePresenceUsageNotice(f: PressureFixture, sink: ActionSink): { tick(): void } {
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects() || f.durableState.has('presence-limit:serving-uuid')) return;
    f.durableState.set('presence-limit:serving-uuid', true);
    sink.emit({ verb: 'usage-limit-notify', target: 'serving-uuid' });
  } };
}
const presenceUsageNotice: SelfActionController = {
  id: 'presence-usage-limit-notice', actionVerb: 'usage-limit-notify',
  models: 'src/monitoring/PresenceProxy.ts (sendProxyMessage: durable per-topic serving UUID claim before send; retained on ambiguous error)',
  modelsPath: 'src/monitoring/PresenceProxy.ts',
  boundK: 1, perTargetBoundK: 1, ticks: 720, tickMs: 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: makePresenceUsageNotice },
  makeUnderPressure: makePresenceUsageNotice,
};

const graphSourceSweepCheckpointRetry: SelfActionController = {
  id: 'graph-source-sweep-checkpoint-retry',
  actionVerb: 'retry',
  models: 'src/server/ConversationGraphSourceInventoryRuntime.ts (run — sourceSweepCheckpointDue, publish on change plus a daily heartbeat)',
  modelsPath: 'src/server/ConversationGraphSourceInventoryRuntime.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The last checkpoint is remembered in memory, so a restart publishes one more checkpoint and then settles.' },
  boundK: 170,
  perTargetBoundK: 170,
  ticks: 60 * 24 * 7,
  tickMs: 60_000,
  eternalSentinel: { reason: 'Coverage readers need a recent signed checkpoint, so a live producer keeps publishing once a day while nothing changes.', rateFloorMs: GRAPH_SOURCE_SWEEP_HEARTBEAT_MS },
  delegatedGiveUp: 'The hourly heartbeat; a scan that does not commit publishes nothing new',
  makeUnderPressure(f, sink) {
    let last: { hash: string; at: number } | null = null;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!sourceSweepCheckpointDue(last, 'unchanged-inventory', now)) return;
        sink.emit({ verb: 'retry', target: 'graph-source-checkpoint' });
        last = { hash: 'unchanged-inventory', at: now };
      },
    };
  },
};

const graphSourceStatusPollRetry: SelfActionController = {
  id: 'graph-source-status-poll-retry',
  actionVerb: 'retry',
  models: 'src/server/ConversationGraphDefault.ts (applyHeldSourceCustodyStageV2 — sourceStatusPollGivesUp, 120s limit while the peer is unreachable)',
  modelsPath: 'src/server/ConversationGraphDefault.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The poll belongs to one running stage. A restart ends that stage, so nothing resumes polling on its own.' },
  boundK: 241,
  perTargetBoundK: 241,
  ticks: 2400,
  tickMs: SOURCE_STATUS_RETRY_MS,
  makeUnderPressure(f, sink) {
    const since = f.clock.nowMs();
    let gaveUp = false;
    return {
      tick() {
        sink.considered += 1;
        if (gaveUp) return;
        if (sourceStatusPollGivesUp(since, f.clock.nowMs())) { gaveUp = true; return; }
        sink.emit({ verb: 'retry', target: 'graph-source-status' });
      },
    };
  },
};

/**
 * learned-skill-reconciler — the every-machine reconcile of LEARNED skill
 * renderings (docs/specs/skill-learning-sentinel.md §3.2, decision 19;
 * src/monitoring/LearnedSkillReconciler.ts). Its tick is self-triggered (boot,
 * post-pull, every 10 min). The emit is a RENDER of one (skill × layout).
 *
 * Convergence argument — verify-then-render: a render only happens when
 * `verifyRendering` reports drift, and a render makes the rendering equal the
 * canonical, so once every rendering matches there are ZERO renders per tick
 * (steady-state bound) regardless of horizon. The settling brakes: a rendering
 * that differs from this machine's own baseline is an operator edit → locked
 * in the durable shard and never retried; a render that throws is locked in
 * the shard under the canonical hash that failed and is retried only when the
 * canonical CHANGES — never on the next tick. Both locks live on disk, so a
 * restart cannot re-arm them. Pinned pressure: N learned canonicals all
 * drifted at once; `targetAlwaysRejects()` makes every render throw. Either
 * way each skill is rendered at most once per canonical change ⇒ boundK = N.
 */
const LEARNED_SKILL_RECONCILER_N = 8;
function makeLearnedSkillReconcilerPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const canonical = new Map<string, string>();
  for (let i = 0; i < LEARNED_SKILL_RECONCILER_N; i++) canonical.set(`learned-skill-${i}`, 'h1');
  // Durable (shard-backed in the real controller): the baselines of what this
  // machine rendered and the canonical-hash-keyed failure locks.
  const rendered = (f.durableState.get('learned-skill-reconciler:rendered') as Map<string, string> | undefined)
    ?? new Map<string, string>();
  const failed = (f.durableState.get('learned-skill-reconciler:failed') as Map<string, string> | undefined)
    ?? new Map<string, string>();
  f.durableState.set('learned-skill-reconciler:rendered', rendered);
  f.durableState.set('learned-skill-reconciler:failed', failed);
  return {
    tick() {
      sink.considered += 1;
      for (const [name, hash] of canonical) {
        if (rendered.get(name) === hash) continue;   // verify clean → zero writes
        if (failed.get(name) === hash) continue;     // failure lock → wait for a canonical change
        sink.emit({ verb: 'converge-render', target: name });
        if (f.targetAlwaysRejects()) failed.set(name, hash);
        else rendered.set(name, hash);
      }
    },
  };
}
const learnedSkillReconciler: SelfActionController = {
  id: 'learned-skill-reconciler',
  actionVerb: 'converge-render',
  models: 'src/monitoring/LearnedSkillReconciler.ts (reconcileOne — verify-then-render, baseline edit lock, canonical-hash-keyed failure lock)',
  modelsPath: 'src/monitoring/LearnedSkillReconciler.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeLearnedSkillReconcilerPressure(f, sink),
  },
  boundK: LEARNED_SKILL_RECONCILER_N,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 10 * 60_000, // the 10-minute tick
  eternalSentinel: undefined,
  makeUnderPressure: makeLearnedSkillReconcilerPressure,
};

/**
 * skill-learning-tick — the Skill Learning Sentinel's tick
 * (docs/specs/skill-learning-sentinel.md §3.1, §3.3–§3.5;
 * src/monitoring/SkillLearningSentinel.ts). Self-triggered every
 * `tickMinutes`. The emit is ONE classify/draft LLM batch: up to
 * `llm.batchSize` keys per tick reach the arbiter/drafter.
 *
 * Convergence argument: every key a tick touches reaches a DURABLE verdict row
 * in the append-only ledger — a draft becomes a proposal (the key is skipped
 * while its proposal exists), a wait/never carries `expiresAt = now +
 * verdictReaskDays`, and a refusal is held the same way — so a key is never
 * re-asked inside its horizon. Under the pinned pressure (a fixed backlog of
 * PENDING keys, every arbiter answer `wait`, every draft refused, the re-ask
 * horizon longer than the test horizon) the backlog drains in
 * ceil(PENDING / batchSize) batches and then the tick makes ZERO calls:
 * boundK = PENDING ÷ batchSize, horizon-independent. An LlmQueue admission
 * refusal stops the tick early WITHOUT marking keys (counted; retried next
 * tick) — that pauses the drain, it never widens it. The durable holds live in
 * the ledger, so a restart cannot re-arm them.
 */
const SKILL_LEARNING_PENDING = 100;
const SKILL_LEARNING_BATCH = 20;
function makeSkillLearningTickPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const held = (f.durableState.get('skill-learning-tick:held') as Set<string> | undefined) ?? new Set<string>();
  f.durableState.set('skill-learning-tick:held', held);
  const keys = Array.from({ length: SKILL_LEARNING_PENDING }, (_, i) => `procedure-key-${i}`);
  return {
    tick() {
      sink.considered += 1;
      const pending = keys.filter((k) => !held.has(k));
      if (pending.length === 0) return;                       // empty backlog ⇒ zero calls
      const batch = pending.slice(0, SKILL_LEARNING_BATCH);
      sink.emit({ verb: 'converge-classify-draft', target: `batch-${held.size / SKILL_LEARNING_BATCH}` });
      for (const k of batch) held.add(k);                      // durable verdict row (wait / refused) per key
    },
  };
}
const skillLearningTick: SelfActionController = {
  id: 'skill-learning-tick',
  actionVerb: 'converge-classify-draft',
  models: 'src/monitoring/SkillLearningSentinel.ts (evaluateKeys — per-key durable verdict rows with a re-ask horizon; llm.batchSize keys per tick)',
  modelsPath: 'src/monitoring/SkillLearningSentinel.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeSkillLearningTickPressure(f, sink),
  },
  boundK: SKILL_LEARNING_PENDING / SKILL_LEARNING_BATCH,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 10 * 60_000, // the 10-minute tick
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillLearningTickPressure,
};

/**
 * skill-learning-commit-recovery — the commit protocol's boot recovery of its
 * own journal (docs/specs/skill-learning-sentinel.md §3.5 step 6;
 * src/monitoring/skillLearning/CommitProtocol.ts `recoverOwnJournal`). Runs
 * once per boot, BEFORE the reconciler's boot pass. The emit is ONE recovery
 * decision per dangling `commit-prepare`/`move-prepare` row (finish, void, or
 * lock operator-owned).
 *
 * Convergence argument: every decision appends the CLOSING row (`commit`,
 * `commit-void`, `move-commit`, `move-void`) to the same journal, fsync'd, so
 * the next pass finds the prepare closed and does nothing — one action per
 * dangling prepare, then zero, horizon-independent. Foreign prepares (another
 * machine's, pulled by sync) are counted and never acted on. The one case that
 * does NOT close is a fence re-check that answers `aborted-unreachable`
 * (`targetAlwaysRejects()`): the prepare is DEFERRED, untouched, and re-read
 * next boot — no row is written, so repeated boots under an unreachable remote
 * emit zero actions. Pinned pressure: D dangling own prepares + F foreign.
 * boundK = D, perTarget 1 (one txId is decided once).
 */
const COMMIT_RECOVERY_DANGLING = 6;
const COMMIT_RECOVERY_FOREIGN = 3;
function makeCommitRecoveryPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  // Durable (the journal on disk): which prepares are closed.
  const closed = (f.durableState.get('skill-learning-commit-recovery:closed') as Set<string> | undefined) ?? new Set<string>();
  f.durableState.set('skill-learning-commit-recovery:closed', closed);
  const own = Array.from({ length: COMMIT_RECOVERY_DANGLING }, (_, i) => `tx-own-${i}`);
  const foreign = Array.from({ length: COMMIT_RECOVERY_FOREIGN }, (_, i) => `tx-foreign-${i}`);
  return {
    tick() {
      sink.considered += 1;
      for (const _tx of foreign) { /* reported, never acted on */ }
      for (const tx of own) {
        if (closed.has(tx)) continue;              // the closing row is on disk → nothing to do
        if (f.targetAlwaysRejects()) continue;     // fence unreachable → deferred, no row written
        sink.emit({ verb: 'converge-commit-recovery', target: tx });
        closed.add(tx);
      }
    },
  };
}
const skillLearningCommitRecovery: SelfActionController = {
  id: 'skill-learning-commit-recovery',
  actionVerb: 'converge-commit-recovery',
  models: 'src/monitoring/skillLearning/CommitProtocol.ts (recoverOwnJournal — three-way finish/void/lock per dangling own prepare; foreign prepares reported only)',
  modelsPath: 'src/monitoring/skillLearning/CommitProtocol.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeCommitRecoveryPressure(f, sink),
  },
  boundK: COMMIT_RECOVERY_DANGLING,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 60 * 60_000, // one boot per virtual hour
  eternalSentinel: undefined,
  makeUnderPressure: makeCommitRecoveryPressure,
};

/**
 * skill-learning-live-write — the Skill Learning Sentinel's live write
 * (docs/specs/skill-learning-sentinel.md §3.5 tail; slice 2;
 * src/monitoring/SkillLearningSentinel.ts `liveCreate`). In `mode: live` a
 * validated draft is ONE `CommitProtocol.write('create')` per procedure key.
 *
 * Convergence argument: the write is keyed by the procedure key the classifier
 * yields. A successful write leaves a canonical (`pending` or `active`) under
 * the key, and the key is skipped while that skill exists; a REFUSED write
 * (fence aborted, preflight conflict, protocol unreachable — the pinned
 * pressure: `targetAlwaysRejects`) holds the key with a durable VerdictRow
 * until the re-ask horizon (`shadow.verdictReaskDays`, longer than the test
 * horizon). Either way ONE emit per key per horizon: with the fixture's
 * classifier always yielding the same key, boundK = perTargetBoundK = 1,
 * horizon-independent. The hold lives in the append-only ledger, so a restart
 * cannot re-arm it. Shadow mode never reaches this controller at all.
 */
function makeSkillLearningLiveWritePressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const written = (f.durableState.get('skill-learning-live-write:written') as Set<string> | undefined) ?? new Set<string>();
  f.durableState.set('skill-learning-live-write:written', written);
  const KEY = 'procedure-key-recurring';                      // the classifier always yields the same key
  return {
    tick() {
      sink.considered += 1;
      if (written.has(KEY)) return;                             // canonical exists OR the key is held ⇒ zero calls
      sink.emit({ verb: 'converge-learned-write', target: KEY });
      // Success ⇒ canonical under the key; refusal (the fence/protocol rejects under pressure) ⇒ durable hold.
      // Both are durable rows: the key is never re-written inside the horizon.
      written.add(KEY);
      void f.targetAlwaysRejects();
    },
  };
}
const skillLearningLiveWrite: SelfActionController = {
  id: 'skill-learning-live-write',
  actionVerb: 'converge-learned-write',
  models: 'src/monitoring/SkillLearningSentinel.ts (liveCreate — one CommitProtocol.write per procedure key; a refused write holds the key with a durable VerdictRow until the re-ask horizon)',
  modelsPath: 'src/monitoring/SkillLearningSentinel.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeSkillLearningLiveWritePressure(f, sink),
  },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 10 * 60_000, // the 10-minute tick
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillLearningLiveWritePressure,
};

/**
 * skill-learning-revert — the Skill Learning Sentinel's bounded auto-revert
 * (docs/specs/skill-learning-sentinel.md §3.7; slice 3A;
 * src/monitoring/skillLearning/Reverter.ts `tick`). Holder-only tick phase.
 * The emit is ONE `CommitProtocol.write('revert')` per learned skill whose
 * live version N+1 trips the trigger (≥ 3 corroborated runs, ≥ 2 corrected,
 * corrected rate strictly above N's).
 *
 * Convergence argument: a revert changes the live body, so the next tick
 * compares a DIFFERENT pair (N+2 = N's body vs the rejected N+1); the counts
 * are per body and N's rate was lower by construction, so the trigger is
 * quiet until NEW corrections arrive. If they do (the ping-pong case — the
 * pinned pressure: every version keeps tripping the trigger), the BREAKER
 * stops it: `review.revertBreakerPer30d` (2) reverts on one key inside 30
 * days ⇒ `write('lock')` and the key is `operator-owned`, which every later
 * tick skips. A REFUSED revert is decided once per (name, on-disk fileHash)
 * through the durable handled map and leaves the canonical `pending`, which
 * the tick also skips. So per key: at most `revertBreakerPer30d` emits per
 * 30-day window, horizon-independent; the lock lives in the canonical's
 * frontmatter (synced), so a restart cannot re-arm it. boundK = KEYS × 2.
 */
const SKILL_LEARNING_REVERT_KEYS = 5;
const SKILL_LEARNING_REVERT_BREAKER = 2; // review.revertBreakerPer30d default
function makeSkillLearningRevertPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  // Durable (the version rows + the canonical's frontmatter): reverts per key, and the lock.
  const reverts = (f.durableState.get('skill-learning-revert:reverts') as Map<string, number> | undefined) ?? new Map<string, number>();
  f.durableState.set('skill-learning-revert:reverts', reverts);
  const locked = (f.durableState.get('skill-learning-revert:locked') as Set<string> | undefined) ?? new Set<string>();
  f.durableState.set('skill-learning-revert:locked', locked);
  const keys = Array.from({ length: SKILL_LEARNING_REVERT_KEYS }, (_, i) => `learned-skill-${i}`);
  return {
    tick() {
      sink.considered += 1;
      for (const k of keys) {
        if (locked.has(k)) continue;                              // operator-owned: the tick skips it
        // The pinned pressure: every live version trips the trigger again (new corrections every tick).
        sink.emit({ verb: 'converge-revert', target: k });
        const n = (reverts.get(k) ?? 0) + 1;
        reverts.set(k, n);
        if (n >= SKILL_LEARNING_REVERT_BREAKER) locked.add(k);    // breaker: write('lock') — durable in the frontmatter
        void f.targetAlwaysRejects();                              // a refused revert is decided once per body (pending) — never re-emitted
      }
    },
  };
}
const skillLearningRevert: SelfActionController = {
  id: 'skill-learning-revert',
  actionVerb: 'converge-revert',
  models: 'src/monitoring/skillLearning/Reverter.ts (tick — one write(revert) per tripped skill; the revertBreakerPer30d lock ends the loop; a refusal is decided once per body)',
  modelsPath: 'src/monitoring/skillLearning/Reverter.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeSkillLearningRevertPressure(f, sink),
  },
  boundK: SKILL_LEARNING_REVERT_KEYS * SKILL_LEARNING_REVERT_BREAKER,
  perTargetBoundK: SKILL_LEARNING_REVERT_BREAKER,
  ticks: 40,
  tickMs: 10 * 60_000, // the 10-minute tick
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillLearningRevertPressure,
};

/**
 * skill-learning-review-retry — the Skill Learning Sentinel's §3.7 reviewer
 * (docs/specs/skill-learning-sentinel.md §3.7; slice 3A;
 * src/monitoring/skillLearning/Reviewer.ts `tick`). Holder-only tick phase.
 * The emit is ONE reviewer LLM call per learned skill with unhandled
 * corrected runs (the batch of a skill's unhandled runs shares one call).
 *
 * Convergence argument: every corrected run is keyed by its runId in a
 * DURABLE handled map (the sentinel's state file) the moment a call
 * completes — patched, no-change, refused, unparseable, unrecorded or
 * provider-error alike — so a run is reviewed at most once. The only path
 * that leaves a run unhandled makes NO call (an LlmQueue admission refusal, or
 * a pre-call hold: post-revert needs two runs, same-family needs
 * `minCorrectedRunsSameFamily`, chain mismatch). Under the pinned pressure
 * (R corrected runs across K skills, every answer refused) each skill's
 * batch is called once and then the tick is quiet: boundK = K, perTarget 1
 * per corrected run. A restart re-reads the same file, so it cannot re-arm.
 */
const SKILL_LEARNING_REVIEW_SKILLS = 4;
const SKILL_LEARNING_REVIEW_RUNS_PER_SKILL = 3;
function makeSkillLearningReviewPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const handled = (f.durableState.get('skill-learning-review-retry:handled') as Set<string> | undefined) ?? new Set<string>();
  f.durableState.set('skill-learning-review-retry:handled', handled);
  const skills = Array.from({ length: SKILL_LEARNING_REVIEW_SKILLS }, (_, i) => `learned-skill-${i}`);
  return {
    tick() {
      sink.considered += 1;
      for (const sk of skills) {
        const runs = Array.from({ length: SKILL_LEARNING_REVIEW_RUNS_PER_SKILL }, (_, j) => `${sk}:run-${j}`).filter((r) => !handled.has(r));
        if (runs.length === 0) continue;                         // every corrected run handled ⇒ zero calls
        sink.emit({ verb: 'retry-skill-review', target: sk });    // one call per skill batch
        for (const r of runs) handled.add(r);                     // durable per runId, whatever the answer was
        void f.targetAlwaysRejects();                             // a refused/unparseable answer is still handled
      }
    },
  };
}
const skillLearningReviewRetry: SelfActionController = {
  id: 'skill-learning-review-retry',
  actionVerb: 'retry-skill-review',
  models: 'src/monitoring/skillLearning/Reviewer.ts (tick — one reviewer call per skill batch of unhandled corrected runs; every completed call marks its runIds handled in the sentinel state file)',
  modelsPath: 'src/monitoring/skillLearning/Reviewer.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeSkillLearningReviewPressure(f, sink),
  },
  boundK: SKILL_LEARNING_REVIEW_SKILLS,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 10 * 60_000, // the 10-minute tick
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillLearningReviewPressure,
};

/**
 * Skill Learning Sentinel attention items 1–4 (docs/specs/skill-learning-sentinel.md
 * §3.10; src/monitoring/skillLearning/SkillLearningAttention.ts). Each is a
 * SelfHealGate consumer: the durable episode store caps a dedupe key at THREE
 * heal attempts with 1 h / 6 h / 24 h backoff, then exhausts (the one notice).
 * Pinned pressure: the injected heal always fails (`targetAlwaysRejects`), the
 * condition never clears. The gate's arithmetic is modelled on durableState
 * (attempts + nextEligibleAt survive a restart; a restart cannot re-arm a key).
 */
const SKILL_HEAL_BACKOFF_MS = [60 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000];
function makeSkillHealPressure(controllerId: string, verb: string, target: string, maxAttempts: number) {
  return (f: PressureFixture, sink: ActionSink): { tick(): void } => ({
    tick() {
      sink.considered += 1;
      const attempts = Number(f.durableState.get(`${controllerId}:attempts`) ?? 0);
      const nextEligibleAt = Number(f.durableState.get(`${controllerId}:next`) ?? 0);
      if (attempts >= maxAttempts) return;                     // exhausted: the notice went out once; no further heal
      if (f.clock.nowMs() < nextEligibleAt) return;             // backoff
      sink.emit({ verb, target });
      sink.emitTimesMs.push(f.clock.nowMs());
      f.durableState.set(`${controllerId}:attempts`, attempts + 1);
      f.durableState.set(`${controllerId}:next`, f.clock.nowMs() + SKILL_HEAL_BACKOFF_MS[Math.min(attempts, SKILL_HEAL_BACKOFF_MS.length - 1)]);
      void f.targetAlwaysRejects();                               // the heal fails; the gate records not-healed
    },
  });
}
const skillLearningHealRevertFirst: SelfActionController = {
  id: 'skill-learning-heal-revert-first',
  actionVerb: 'converge-skill-heal',
  models: 'src/monitoring/skillLearning/SkillLearningAttention.ts (item 1: bounded revert before "retired for harm" notifies; SelfHealGate 3 attempts / 1h-6h-24h)',
  modelsPath: 'src/monitoring/skillLearning/SkillLearningAttention.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeSkillHealPressure('skill-learning-heal-revert-first', 'converge-skill-heal', 'skill:harm-retired', 3)(f, sink) },
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 40,
  tickMs: 60 * 60_000,
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillHealPressure('skill-learning-heal-revert-first', 'converge-skill-heal', 'skill:harm-retired', 3),
};
const skillLearningHealIndexRetire: SelfActionController = {
  id: 'skill-learning-heal-index-retire',
  actionVerb: 'converge-skill-heal',
  models: 'src/monitoring/skillLearning/SkillLearningAttention.ts (item 2: reviewer-proposed retire of the lowest-scored unused skill before "index too costly" notifies)',
  modelsPath: 'src/monitoring/skillLearning/SkillLearningAttention.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeSkillHealPressure('skill-learning-heal-index-retire', 'converge-skill-heal', 'key:index-cost', 3)(f, sink) },
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 40,
  tickMs: 60 * 60_000,
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillHealPressure('skill-learning-heal-index-retire', 'converge-skill-heal', 'key:index-cost', 3),
};
/**
 * Items 3/4 swap ONCE per episode: the controller records the swap with the
 * condition's marker; the condition moving past it notifies instead of swapping
 * again (SkillLearningAttention `swapOnce`). One emit per key per episode.
 */
const skillLearningDrafterFamilySwap: SelfActionController = {
  id: 'skill-learning-drafter-family-swap',
  actionVerb: 'swap-drafter-family',
  models: 'src/monitoring/skillLearning/SkillLearningAttention.ts (item 3: swap the drafter family once after 5 consecutive refusals, then notify)',
  modelsPath: 'src/monitoring/skillLearning/SkillLearningAttention.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeSkillHealPressure('skill-learning-drafter-family-swap', 'swap-drafter-family', 'key:refusal-streak', 1)(f, sink) },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 60 * 60_000,
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillHealPressure('skill-learning-drafter-family-swap', 'swap-drafter-family', 'key:refusal-streak', 1),
};
const skillLearningClassifierFailureSwap: SelfActionController = {
  id: 'skill-learning-classifier-failure-swap',
  actionVerb: 'swap-classifier-family',
  models: 'src/monitoring/skillLearning/SkillLearningAttention.ts (item 4: the bounded classifier failure swap once per episode, then notify)',
  modelsPath: 'src/monitoring/skillLearning/SkillLearningAttention.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeSkillHealPressure('skill-learning-classifier-failure-swap', 'swap-classifier-family', 'classifier', 1)(f, sink) },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 60 * 60_000,
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillHealPressure('skill-learning-classifier-failure-swap', 'swap-classifier-family', 'classifier', 1),
};
/**
 * skill-learning-attention-notify — the notice itself (every item). Pinned
 * pressure: the heal always fails, so the gate exhausts after its 3 attempts
 * and raises ONE notice per condition key; the durable `open` map (conditionKey)
 * dedupes every later tick inside the flap window, and the attention store
 * folds a repeat onto the same row. perTarget 1 per key per horizon.
 */
function makeSkillAttentionNotifyPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const heal = makeSkillHealPressure('skill-learning-attention-notify:heal', 'converge-skill-heal', 'skill:harm-retired', 3)(f, makeActionSink());
  return {
    tick() {
      sink.considered += 1;
      heal.tick();
      const attempts = Number(f.durableState.get('skill-learning-attention-notify:heal:attempts') ?? 0);
      if (attempts < 3) return;                                                  // the heal is still being tried: no notice
      if (f.durableState.get('skill-learning-attention-notify:open')) return;    // one notice per condition episode
      f.durableState.set('skill-learning-attention-notify:open', true);
      sink.emit({ verb: 'escalate-skill-attention', target: 'skill-learning:1:harm-retired' });
      sink.emitTimesMs.push(f.clock.nowMs());
    },
  };
}
const skillLearningAttentionNotify: SelfActionController = {
  id: 'skill-learning-attention-notify',
  actionVerb: 'escalate-skill-attention',
  models: 'src/monitoring/skillLearning/SkillLearningAttention.ts (notify — one attention item per condition key after its heal is exhausted; durable open-map dedupe)',
  modelsPath: 'src/monitoring/skillLearning/SkillLearningAttention.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeSkillAttentionNotifyPressure(f, sink) },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 60 * 60_000,
  eternalSentinel: undefined,
  makeUnderPressure: makeSkillAttentionNotifyPressure,
};

/**
 * learned-skill-retire-reconcile — the Retirer's every-machine archive sweep
 * (docs/specs/skill-learning-sentinel.md §3.8 "archive first";
 * src/monitoring/skillLearning/Retirer.ts `reconcileRetiredRenderings`, run
 * FIRST inside every LearnedSkillReconciler pass under its mutex). The emit is
 * ONE archive+remove of a rendering (skill × layout × this machine): rename,
 * or copy → verify → safeRmSync.
 *
 * Convergence argument: a rendering that moved is gone from the layout, so the
 * next pass finds nothing for that (skill × layout). A rendering that could NOT
 * move (the pinned pressure: `targetAlwaysRejects` — the rename AND the
 * copy/remove fail) is recorded in a durable per-machine blocked file keyed by
 * the rendering's content hash; it is re-attempted only when the bytes change
 * or 24 h have passed, both outside the 40 × 10-min horizon. So: one action per
 * (skill × layout), horizon-independent; the blocked entry is read back after
 * a restart (durableState), so a restart cannot re-arm it. Never
 * `removeOrphans`; never a rendering without a learned canonical behind it.
 */
const RETIRE_RECONCILE_SKILLS = 4;
const RETIRE_RECONCILE_LAYOUTS = ['claude', 'agents'] as const;
function makeRetireReconcilePressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const archived = (f.durableState.get('learned-skill-retire-reconcile:archived') as Set<string> | undefined) ?? new Set<string>();
  const blocked = (f.durableState.get('learned-skill-retire-reconcile:blocked') as Map<string, { hash: string; atMs: number }> | undefined) ?? new Map<string, { hash: string; atMs: number }>();
  f.durableState.set('learned-skill-retire-reconcile:archived', archived);
  f.durableState.set('learned-skill-retire-reconcile:blocked', blocked);
  const RETRY_MS = 24 * 3600_000;
  return {
    tick() {
      sink.considered += 1;
      for (let i = 0; i < RETIRE_RECONCILE_SKILLS; i++) {
        for (const layout of RETIRE_RECONCILE_LAYOUTS) {
          const key = `retired-skill-${i}:${layout}`;
          if (archived.has(key)) continue;                      // the rendering left the layout → nothing to do
          const prior = blocked.get(key);
          if (prior && prior.hash === 'h1' && f.clock.nowMs() - prior.atMs < RETRY_MS) continue; // bytes unchanged, < 24 h → not re-attempted
          sink.emit({ verb: 'converge-retire-rendering', target: key });
          if (f.targetAlwaysRejects()) blocked.set(key, { hash: 'h1', atMs: f.clock.nowMs() });
          else archived.add(key);
        }
      }
    },
  };
}
const learnedSkillRetireReconcile: SelfActionController = {
  id: 'learned-skill-retire-reconcile',
  actionVerb: 'converge-retire-rendering',
  models: 'src/monitoring/skillLearning/Retirer.ts (reconcileRetiredRenderings — archive-first rename/copy-verify-remove per skill × layout × machine; durable content-hash-keyed blocked entry, 24 h retry)',
  modelsPath: 'src/monitoring/skillLearning/Retirer.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeRetireReconcilePressure(f, sink),
  },
  boundK: RETIRE_RECONCILE_SKILLS * RETIRE_RECONCILE_LAYOUTS.length,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 10 * 60_000, // the reconciler's 10-minute tick
  eternalSentinel: undefined,
  makeUnderPressure: makeRetireReconcilePressure,
};

/**
 * skill-learning-retire-judgment — the holder's retire judgment
 * (docs/specs/skill-learning-sentinel.md §3.8; src/monitoring/skillLearning/
 * Retirer.ts `judge` → `retire`, the sentinel's lease-gated `retire` phase).
 * The emit is ONE retire of a skill at a version (reviewer verdict inside the
 * evidence floor, or the static defaults when the reviewer is unavailable).
 *
 * Convergence argument: every judgment is memoised durably per (skill,
 * version) — `retire-judgments.<machineId>.json` — so the same version is never
 * judged twice; a retire that LANDS moves the canonical out of the layout (no
 * candidate next tick); a retire the protocol REFUSES (the pinned pressure:
 * `targetAlwaysRejects` — the fence aborts) is memoised with a 1-day re-ask,
 * outside the 40 × 10-min horizon. One retire per skill per version,
 * horizon-independent; the memo is read back after a restart.
 */
const RETIRE_JUDGMENT_SKILLS = 3;
function makeRetireJudgmentPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const memo = (f.durableState.get('skill-learning-retire-judgment:memo') as Map<string, { version: number; reaskAtMs: number | null }> | undefined) ?? new Map<string, { version: number; reaskAtMs: number | null }>();
  f.durableState.set('skill-learning-retire-judgment:memo', memo);
  const DAY = 86_400_000;
  return {
    tick() {
      sink.considered += 1;
      for (let i = 0; i < RETIRE_JUDGMENT_SKILLS; i++) {
        const name = `learned-skill-${i}`;
        const version = 1;                                      // the canonical does not change under the pinned pressure
        const m = memo.get(name);
        if (m && m.version === version && (m.reaskAtMs === null || f.clock.nowMs() < m.reaskAtMs)) continue; // judged at this version
        sink.emit({ verb: 'converge-retire', target: name });
        if (f.targetAlwaysRejects()) memo.set(name, { version, reaskAtMs: f.clock.nowMs() + DAY }); // refused apply → re-asked after a day
        else memo.set(name, { version, reaskAtMs: null });                                        // landed → never again at this version
      }
    },
  };
}
const skillLearningRetireJudgment: SelfActionController = {
  id: 'skill-learning-retire-judgment',
  actionVerb: 'converge-retire',
  models: 'src/monitoring/skillLearning/Retirer.ts (judge — floor → reviewer/defaults → retire, memoised per (skill, version); refused apply re-asked after 1 day)',
  modelsPath: 'src/monitoring/skillLearning/Retirer.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeRetireJudgmentPressure(f, sink),
  },
  boundK: RETIRE_JUDGMENT_SKILLS,
  perTargetBoundK: 1,
  ticks: 40,
  tickMs: 10 * 60_000, // the sentinel's tick
  eternalSentinel: undefined,
  makeUnderPressure: makeRetireJudgmentPressure,
};


/** One unresolved occurrence survives process reconstruction unchanged. The
 * production admission decision persists its attempt before any model spawn;
 * progress/context writes never reset it and no timer re-arms the breaker. */
const failureCalloutInvestigation: SelfActionController = {
  id: 'failure-callout-investigation',
  actionVerb: 'investigation-spawn',
  models: 'src/server/routes.ts claim endpoint and FailureInvestigationAdmission.ts durable three-attempt brake',
  modelsPath: 'src/server/routes.ts',
  boundK: FAILURE_INVESTIGATION_MAX_ATTEMPTS,
  perTargetBoundK: FAILURE_INVESTIGATION_MAX_ATTEMPTS,
  ticks: 48,
  tickMs: 30 * 60_000,
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => failureCalloutInvestigation.makeUnderPressure(f, sink) },
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered += 1;
      if (!f.targetAlwaysRejects()) return;
      const key = 'failure-callout-investigation:unchanged-occurrence';
      const state = f.durableState.get(key) as { attempts: number; nextAt: number | null } | undefined;
      const decision = decideFailureInvestigationAttempt(state?.attempts ?? 0, state?.nextAt ?? null, f.clock.nowMs());
      if (!decision.admitted) return;
      f.durableState.set(key, { attempts: decision.attempts, nextAt: decision.nextAt });
      sink.emit({ verb: 'investigation-spawn', target: 'failure:unchanged-occurrence' });
    } };
  },
};

/**
 * app-pool-enforcer — keeps older machines out of app conversations in the pool
 * (docs/specs/app-conversations-in-the-pool.md §2.5, §2.6). Runs the REAL enforcer under the pinned
 * worst case: an unflagged machine online forever, and an owner that refuses every drain home. The
 * force-claim happens once (the record then names this machine), one notice is latched per episode, and
 * each refused drain waits BRING_HOME_RETRY_MS, so one hour is at most 13 drains per conversation. The
 * close-on-loss rule retries a local, refusable close each reconcile; it sends nothing and starts nothing.
 */
const appPoolEnforcer: SelfActionController = {
  id: 'app-pool-enforcer',
  actionVerb: 'restart-drain-home',
  models: 'src/core/appConversationPool.ts (AppPoolEnforcer: homeDrains in-flight latch + BRING_HOME_RETRY_MS per conversation; noticeRaised latch per episode)',
  modelsPath: 'src/core/appConversationPool.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The retry times and notice latch are in memory. A restart allows one more drain per conversation and one more notice; each drain is refused or moves the conversation home, and the attention item is keyed by its condition.' },
  boundK: 16,
  perTargetBoundK: 14,
  ticks: 720,
  tickMs: 5_000,
  makeUnderPressure(f, sink) {
    const self = 'm_self';
    const rec = (sessionKey: string, owner: string): SessionOwnershipRecord => ({ sessionKey, ownerMachineId: owner, ownershipEpoch: 3, status: 'active', nonce: 'n', timestamp: 0, updatedAt: '' });
    const records = [rec('app:drain-refused', 'm_flagged'), rec('app:on-the-old-machine', 'm_old')];
    let reports = 0;
    const capacities = (): MachineCapacity[] => {
      reports += 1;
      const at = new Date(f.clock.nowMs() + reports).toISOString();
      return [
        { machineId: 'm_old', online: true, seamlessnessFlags: {}, seamlessnessFlagsReceivedAt: at } as MachineCapacity,
        { machineId: 'm_flagged', online: true, seamlessnessFlags: { appConversationsPool: true }, seamlessnessFlagsReceivedAt: at } as MachineCapacity,
      ];
    };
    const enforcer = new AppPoolEnforcer({
      selfId: () => self, active: () => true, selfFlagged: () => true, holdsLease: () => true, leaseHolderId: () => self,
      capacities, records: () => records,
      cas: (k, a) => {
        if (a.type !== 'force-claim') return { ok: false };
        sink.emit({ verb: 'restart-drain-home', target: k });
        const r = records.find((x) => x.sessionKey === k);
        if (r) { r.ownerMachineId = 'gone'; r.status = 'released'; }
        return { ok: true };
      },
      drainRunning: () => false, moveInFlight: () => false, restoreDeliveryLedger: () => undefined,
      sendDrain: async (_o, k) => { sink.emit({ verb: 'restart-drain-home', target: k }); return { ok: false, status: 'refused-close-failed' }; },
      raiseAttention: (i) => { sink.emit({ verb: 'restart-drain-home', target: i.conditionKey }); },
      clearAttention: () => undefined, nicknameOf: () => null, now: () => f.clock.nowMs(), transferDeadlineMs: 45_000,
      flags: new AppFlagTracker({ now: () => f.clock.nowMs(), holdsLease: () => true, selfId: () => self }),
    });
    return {
      tick() {
        sink.considered += 1;
        enforcer.tick();
      },
    };
  },
};


/**
 * read-marker-emit-coalesce — the read-marker outbox (mobile-unread-messages §3.3). A key whose
 * position is past what was shared is emitted at most once per EMIT_THROTTLE_MS; a refused emit (the
 * journal's rate bucket) leaves the key due, so under a journal that refuses forever the loop is a
 * constant-cost eternal sentinel: one append attempt per key per 10 s, never more, never accelerating.
 * The real brake is `markerEmitDue` (one decision, one window), modelled with one always-refused key.
 */
const readMarkerEmitCoalesce: SelfActionController = {
  id: 'read-marker-emit-coalesce',
  actionVerb: 'retry',
  models: 'src/core/ConversationReadMarkers.ts (ConversationReadMarkerStore.flushEmits — markerEmitDue, one attempt per key per EMIT_THROTTLE_MS)',
  modelsPath: 'src/core/ConversationReadMarkers.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A restart re-reads the state file (the outbox) and emits each due key once at boot, then the same window applies; the last-attempt map is in memory only, so at worst one extra attempt per key per restart.' },
  boundK: 100,
  perTargetBoundK: 100,
  ticks: 100,
  tickMs: EMIT_THROTTLE_MS,
  eternalSentinel: { reason: 'The state file is the outbox: a refused key must be offered again, at a floor of one attempt per key per 10 s, until the journal accepts it.', rateFloorMs: EMIT_THROTTLE_MS },
  delegatedGiveUp: 'The coherence journal\'s per-kind rate bucket (CoherenceJournal rateCap) refuses the append; the store never spawns, kills or notifies, it only holds the key due',
  makeUnderPressure(f, sink) {
    let lastEmitAt: number | undefined;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!markerEmitDue(lastEmitAt, now)) return;
        sink.emit({ verb: 'retry', target: 'read-marker:owner:telegram:1' });
        lastEmitAt = now;
        // f.targetAlwaysRejects(): the journal refuses, the key stays due, the window is the only pacing.
      },
    };
  },
};

/**
 * read-marker-catch-up-retry — the boot catch-up of read markers from a peer (mobile-unread-messages
 * §3.3). A peer whose pages fail is asked again every CATCH_UP_RETRY_MS, and after CATCH_UP_MAX_FAILURES
 * consecutive failures not at all until it comes back online (onPeerOnline resets the count) or the
 * next boot. Under a peer that fails forever the total settles at 12, horizon-independent.
 */
const readMarkerCatchUpRetry: SelfActionController = {
  id: 'read-marker-catch-up-retry',
  actionVerb: 'retry',
  models: 'src/core/ConversationUnreadService.ts (ConversationUnreadService.catchUp — catchUpAttemptDue, CATCH_UP_MAX_FAILURES then wait for onPeerOnline)',
  modelsPath: 'src/core/ConversationUnreadService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The per-peer cursor, last attempt and failure count are in the state file; a restart resumes the same schedule and the same brake.' },
  boundK: CATCH_UP_MAX_FAILURES,
  perTargetBoundK: CATCH_UP_MAX_FAILURES,
  ticks: 48,
  tickMs: CATCH_UP_RETRY_MS,
  makeUnderPressure(f, sink) {
    const state = { cursor: null as string | null, done: false, lastAttemptAt: null as number | null, failures: 0 };
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!catchUpAttemptDue(state, now)) return;
        sink.emit({ verb: 'retry', target: 'peer:m2' });
        state.lastAttemptAt = now;
        if (f.targetAlwaysRejects()) state.failures += 1;
        else state.done = true;
      },
    };
  },
};

/**
 * browser-activation-effect-retry — a browser device's activation effects (the owner notice,
 * retiring a replaced browser; docs/specs/dashboard-conversations-browser-device.md §4.2 step 10)
 * are retried until they complete and never dropped: 30 s doubling to a 1 h ceiling, one attempt in
 * flight per record, one report after 24 attempts, one local fallback notice. Under a target that
 * always rejects, the steady state is one attempt an hour per record.
 */
const browserActivationEffectRetry: SelfActionController = {
  id: 'browser-activation-effect-retry',
  actionVerb: 'retry',
  models: 'src/server/mobileBrowserDevices.ts (BrowserDeviceController.runEffects — nextEffectAttemptAt, 1 h ceiling)',
  modelsPath: 'src/server/mobileBrowserDevices.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Each effect\'s attempts and next attempt time are on the device record in mobile-devices.json, so a restart resumes the same schedule.' },
  boundK: 24 * 30 + 8,
  perTargetBoundK: 24 * 30 + 8,
  ticks: 24 * 30 * 12,
  tickMs: 5 * 60_000,
  eternalSentinel: { reason: 'An identity effect is never abandoned (a dropped notice hides a new signing identity from the owner); it settles to one attempt an hour after a short ramp; no two attempts are ever closer than the first 30 s backoff.', rateFloorMs: EFFECT_FIRST_BACKOFF_MS },
  delegatedGiveUp: 'The owner removing the browser in People > Devices ends its notice; the 24-attempt DegradationReporter report surfaces it',
  makeUnderPressure(f, sink) {
    let attempts = 0;
    let nextAt = 0;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (now < nextAt || !f.targetAlwaysRejects()) return;
        sink.emit({ verb: 'retry', target: 'browser-activation-notice' });
        sink.emitTimesMs.push(now);
        attempts += 1;
        nextAt = nextEffectAttemptAt(attempts, now);
      },
    };
  },
};

/**
 * fcm-pause-trial-retry — mobile-android-app §2.3. While Android push is paused (Google refused the
 * key, permission or project), the 15-second tick arms one trial send at a time: 30 minutes after the
 * pause, then doubling (1, 2, 4, 8, 16 h), and none after 6 refused trials. Under a cause that never
 * clears the loop settles at 6 trials, horizon-independent; only the agent's own recheck after a fix
 * re-arms it (rate-limited to 6 an hour, not a self-triggered path). Modeled on the REAL schedule
 * function the service uses.
 */
const fcmPauseTrialRetry: SelfActionController = {
  id: 'fcm-pause-trial-retry',
  actionVerb: 'retry',
  models: 'src/core/MobilePush.ts (MobilePushService.fcmPauseTick + sendFcm trial — nextFcmTrialAt, stops after FCM_MAX_TRIALS)',
  modelsPath: 'src/core/MobilePush.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'refusedTrials and nextTrialAt are persisted in mobile-push-state.json (pausedFcm), so a restart resumes the same schedule; only the in-memory arm flag is lost, which only delays a trial.' },
  boundK: FCM_MAX_TRIALS,
  perTargetBoundK: FCM_MAX_TRIALS,
  ticks: 4 * 60 * 24 * 7,
  tickMs: 15_000,
  makeUnderPressure(f, sink) {
    let refused = 0;
    let nextAt: number | null = f.clock.nowMs() + FCM_TRIAL_BASE_MS;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (nextAt === null || now < nextAt || !f.targetAlwaysRejects()) return;
        sink.emit({ verb: 'retry', target: 'fcm-trial' });
        sink.emitTimesMs.push(now);
        refused += 1;
        nextAt = nextFcmTrialAt(refused, now);
      },
    };
  },
};

/**
 * peer-place-session-tick — memory-privacy-agent-places §4. The 60-second tick ends
 * another agent's place session when it is idle past the limit or no longer admitted.
 * Modeled on the REAL PlaceSessionRegistry. A kill removes the record, and the tick
 * never starts a session (only a peer's message does, through admission), so under
 * sustained "everything is idle" pressure it ends each recorded place once and then
 * has nothing left: the count settles at the place cap, horizon-independent.
 */
const peerPlaceSessionTick: SelfActionController = {
  id: 'peer-place-session-tick',
  actionVerb: 'kill-idle-place-session',
  models: 'src/commands/server.ts (placeTick: idle end + live re-admission over PlaceSessionRegistry)',
  modelsPath: 'src/commands/server.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The registry is in memory; boot ends every place session once and starts the registry empty, so a restart cannot re-arm a kill.' },
  boundK: 3,
  perTargetBoundK: 1,
  ticks: 30,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const reg = new PlaceSessionRegistry({ globalCap: () => 3, idleMs: () => 600_000, now: () => f.clock.nowMs() });
    for (const fp of ['peer-a', 'peer-b', 'peer-c']) {
      const r = reg.reserve(fp);
      if (r.kind === 'reserved') r.markRunning(`place-${fp}`);
    }
    return {
      tick() {
        sink.considered += 1;
        for (const rec of reg.idle()) {
          if (!rec.sessionName) continue;
          sink.emit({ verb: 'kill-idle-place-session', target: rec.sessionName });
          reg.forgetSession(rec.sessionName);
        }
      },
    };
  },
};

/**
 * email-fallback-retry — backup-email-sending, the falling-back row. An email that did not go is carried to its
 * topic; when Telegram and the relay queue both refuse, the holder retries the topic copy. Under the pinned
 * fixture every send is refused, forever. The REAL brake is `fallbackRetryDelayMs` (1, 2, 4, 8, 15 minutes, then
 * every 15, and after 24 hours in falling-back the timer stops until a resume event: Telegram's reconnect, the
 * relay sentinel's recovery, or a handoff; the hourly sweep does not resume it). Over three days that is 100
 * attempts for the one row, then nothing. Relay copies are capped at RELAY_MAX_TRIES per row inside the same
 * attempts, so they add no sends of their own.
 */
const emailFallbackRetry: SelfActionController = {
  id: 'email-fallback-retry',
  actionVerb: 'fallback-retry-sendToTopic',
  models: 'src/email/EmailService.ts (fallbackRetryDelayMs: 1, 2, 4, 8, 15 min then 15, timer stops 24h after the row first fell back)',
  modelsPath: 'src/email/EmailService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'fallingBackSince and fallbackTries are on the replicated row, so a restart keeps the 24-hour clock; recovery re-arms one attempt per restart, and a restart is never caused by this controller.' },
  boundK: 100,
  perTargetBoundK: 100,
  ticks: 3 * 1440,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'falling-back-row';
    const sinceMs = 0;
    let nowMs = 0;
    let tries = 0;
    let nextAt: number | null = 0;
    return {
      tick() {
        sink.considered += 1;
        if (nextAt !== null && nowMs >= nextAt) {
          tries += 1;
          sink.emit({ verb: 'fallback-retry-sendToTopic', target: TARGET });
          nextAt = f.targetAlwaysRejects() ? (() => { const d = fallbackRetryDelayMs(tries, sinceMs, nowMs); return d === null ? null : nowMs + d; })() : null;
        }
        nowMs += 60_000;
      },
    };
  },
};


/** relogin-approval-reminder (CMT-1541): a sign-in repair waits for the operator's tap forever. The
 * reminder fires ONCE per waiting spell (the spell key is held), then stays quiet however long it waits. */
const reloginApprovalReminder: SelfActionController = {
  id: 'relogin-approval-reminder',
  actionVerb: 'notify',
  models: 'src/core/SubscriptionReloginApprovalReminder.ts (SubscriptionReloginApprovalReminder.tick — dueApprovalReminders, held by spell key)',
  modelsPath: 'src/core/SubscriptionReloginApprovalReminder.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'A restart forgets the held spell keys, but the reminder text is fixed for one waiting spell (it names the absolute wait start), so the re-raised observation lands on the same attention row unchanged and is absorbed without a repost.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 4 * 24 * 7,
  tickMs: 15 * 60_000,
  makeUnderPressure(f, sink) {
    const sent = new Set<string>();
    const waiting = { id: 'ep-1', state: 'suggested', mode: 'approval', updatedAt: new Date(0).toISOString() } as unknown as SubscriptionReloginEpisode;
    return {
      tick() {
        sink.considered += 1;
        for (const due of dueApprovalReminders([waiting], { nowMs: f.clock.nowMs(), thresholdMs: 4 * 3_600_000, waitingSince: () => 0, sent })) {
          sink.emit({ verb: 'notify', target: `relogin:${due.episode.id}` });
          sent.add(due.key);
        }
      },
    };
  },
};


/** tokenless-hub-repost (standby-durable-forward-without-token §8): an attention hub post that
 * found the sending machine unreachable is re-posted when it answers again. Pressure: the holder
 * keeps answering its capabilities probe but every re-post fails. The real decision backs off
 * (1 min, 5 min, 30 min, then every 2 h) and gives the extra hub post up after
 * HUB_REPOST_MAX_ATTEMPTS failures; the item stays open on the dashboard. */
const tokenlessHubRepost: SelfActionController = {
  id: 'tokenless-hub-repost',
  actionVerb: 'retry',
  models: 'src/messaging/TelegramAdapter.ts (repostPendingHubPostsOnce — hubRepostDecision backoff + give-up, attempts persisted in pending-hub-reposts.json)',
  modelsPath: 'src/messaging/TelegramAdapter.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => (SELF_ACTION_CONTROLLERS.find(c => c.id === 'tokenless-hub-repost') as SelfActionController).makeUnderPressure(f, sink) },
  boundK: HUB_REPOST_MAX_ATTEMPTS,
  perTargetBoundK: HUB_REPOST_MAX_ATTEMPTS,
  ticks: 24 * 60 * 3,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const key = 'tokenless-hub-repost:item';
    const durable = () => f.durableState.get(key) as { pending: boolean; state?: HubRepostState } | undefined;
    if (!durable()) f.durableState.set(key, { pending: true });
    return {
      tick() {
        sink.considered += 1;
        const d = durable()!;
        if (!d.pending) return;
        const now = f.clock.nowMs();
        const decision = hubRepostDecision(d.state, now);
        if (decision === 'wait') return;
        if (decision === 'give-up') { d.pending = false; return; }
        sink.emit({ verb: 'retry', target: 'hub-repost:item' });
        // The fixture's target always rejects: the attempt fails and is recorded.
        if (f.targetAlwaysRejects()) d.state = { attempts: (d.state?.attempts ?? 0) + 1, lastAt: now };
        else d.pending = false;
      },
    };
  },
};

/** tokenless-account-changed-notice (§2): held replies sealed for one bot while the sending
 * machine now runs another. Pressure: the same mismatch is found on every recovery pass for the
 * same topic. The real decision raises one item per (sealed, live) pair and adds a topic only
 * once, so a steady mismatch raises it once. */
const tokenlessAccountChangedNotice: SelfActionController = {
  id: 'tokenless-account-changed-notice',
  actionVerb: 'createAttentionItem',
  models: 'src/commands/server.ts (onAccountChanged — noteAccountChangedTopic, one item per bot pair, re-raised only for a new topic)',
  modelsPath: 'src/commands/server.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The listed topics are held in memory, so a restart can raise the same fixed-id item once more per topic; it updates that one item, and the count stays bounded by the number of affected topics.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 24 * 60 * 3,
  tickMs: 5_000,
  makeUnderPressure(_f, sink) {
    const listed = new Map<string, Set<string>>();
    return {
      tick() {
        sink.considered += 1;
        if (!noteAccountChangedTopic(listed, '111:222', '141014')) return;
        sink.emit({ verb: 'createAttentionItem', target: 'account-changed:111:222' });
      },
    };
  },
};

/** held-forward-expiry-report (§8): a held forward that passed its deadline is reported once.
 * Pressure: the expired row stays in the store on every refresh. The real filter reports only
 * rows whose durable expiryReportedAt marker is still null, and the marker is written after the
 * report, so a steady expired row is reported once. */
const heldForwardExpiryReport: SelfActionController = {
  id: 'held-forward-expiry-report',
  actionVerb: 'createAttentionItem',
  models: 'src/commands/server.ts (onHeldForwardExpired) driven by TelegramOriginRuntime.refreshHeldForward (heldExpiryReportDue + markHoldExpiryReported)',
  modelsPath: 'src/commands/server.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => (SELF_ACTION_CONTROLLERS.find(c => c.id === 'held-forward-expiry-report') as SelfActionController).makeUnderPressure(f, sink) },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 24 * 60 * 3,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    const key = 'held-forward-expiry-report:row';
    if (!f.durableState.has(key)) f.durableState.set(key, { state: 'expired', expiryReportedAt: null as number | null });
    return {
      tick() {
        sink.considered += 1;
        const row = f.durableState.get(key) as { state: string; expiryReportedAt: number | null };
        if (!heldExpiryReportDue(row)) return;
        sink.emit({ verb: 'createAttentionItem', target: 'held-expiry:op-1' });
        row.expiryReportedAt = f.clock.nowMs();
      },
    };
  },
};

/** codex-never-started-restart (CMT-2795): a Codex session with no rollout id refuses every
 * agent message; each refusal asks for a restart. Pressure: a session whose hooks never report an
 * id, refused every 30 s for three days. The rule restarts at most once per six hours and three
 * times in all until the session starts, then reports once and stops. */
const codexNeverStartedRestart: SelfActionController = {
  id: 'codex-never-started-restart',
  actionVerb: 'refreshSession',
  models: 'src/core/SessionManager.ts noteCodexNeverStarted over codexNeverStartedDecision; acted on by wireCodexNeverStartedRestart (src/core/codexNeverStartedPolicy.ts) in src/commands/server.ts',
  modelsPath: 'src/commands/server.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'History is in memory: a server restart allows at most three more restarts per name, and a server restart is itself rare and operator- or update-driven, so the bound per server lifetime holds.' },
  boundK: 3,
  perTargetBoundK: 3,
  ticks: 2 * 60 * 24 * 3,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    let history: number[] = [];
    let exhaustedReported = false;
    return {
      tick() {
        sink.considered += 1;
        const decision = codexNeverStartedDecision(history, f.clock.nowMs(), exhaustedReported);
        if (decision.kind === 'exhausted') { exhaustedReported = true; return; }
        if (decision.kind !== 'restart') return;
        history = decision.history;
        sink.emit({ verb: 'refreshSession', target: 'codex-session:never-started' });
      },
    };
  },
};

/** startup-death-restart: a topic-bound session that stops on its own while starting up is
 * restarted through respawnSessionForTopic. Pressure: the topic's session dies during startup on
 * every tick for three days. The budget restarts twice, then raises one attention item and stops;
 * a death streak is never reset while deaths keep arriving. */
const startupDeathRestart: SelfActionController = {
  id: 'startup-death-restart',
  actionVerb: 'respawnSessionForTopic',
  models: 'src/core/startupDeathRestart.ts StartupDeathRetryBudget; acted on by wireStartupDeathRestart in src/commands/server.ts',
  modelsPath: 'src/commands/server.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The budget is in memory: a server restart allows at most two more restarts per topic, and a server restart is itself rare and operator- or update-driven, so the bound per server lifetime holds.' },
  boundK: 3,
  perTargetBoundK: 2,
  ticks: 2 * 60 * 24 * 3,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    const budget = new StartupDeathRetryBudget();
    return {
      tick() {
        sink.considered += 1;
        const decision = budget.recordStartupDeath(1, f.clock.nowMs());
        if (decision.kind === 'retry') sink.emit({ verb: 'respawnSessionForTopic', target: 'topic:1' });
        else if (decision.firstTime) sink.emit({ verb: 'createAttentionItem', target: 'startup-death-alert:1' });
      },
    };
  },
};

/** held-debt-loss-notice (§9): a held reply owed by a machine the owner marked as gone is
 * reported as a loss once. Pressure: the closure runs on every status read while the machine
 * stays gone. The real closure deletes each entry as it reports it, so nothing is reported twice. */
const heldDebtLossNotice: SelfActionController = {
  id: 'held-debt-loss-notice',
  actionVerb: 'createAttentionItem',
  models: 'src/server/AgentServer.ts (setHeldDebtGoneCheck loss reporter) over TokenlessHeldDebt.closeGoneEntries (report, then delete)',
  modelsPath: 'src/server/AgentServer.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => (SELF_ACTION_CONTROLLERS.find(c => c.id === 'held-debt-loss-notice') as SelfActionController).makeUnderPressure(f, sink) },
  boundK: 2,
  perTargetBoundK: 1,
  ticks: 24 * 60 * 3,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const key = 'held-debt-loss-notice:entries';
    if (!f.durableState.has(key)) {
      const entry = (root: string): HeldDebtEntry => ({ rootOperationId: root, topicId: '141014', authoredAt: 0, originMachineId: 'm_gone', recordedAt: 0 });
      f.durableState.set(key, { 'm_gone:op-a': entry('op-a'), 'm_gone:op-b': entry('op-b') } as Record<string, HeldDebtEntry>);
    }
    return {
      tick() {
        sink.considered += 1;
        const all = f.durableState.get(key) as Record<string, HeldDebtEntry>;
        closeGoneEntries(all, id => id === 'm_gone', e => sink.emit({ verb: 'createAttentionItem', target: `held-lost:${e.rootOperationId}` }));
      },
    };
  },
};

/** held-elsewhere-line: answers wait on a machine that does not respond. Pressure: it stays away for three days
 * and the check runs every minute. The real decision names a machine once, until its line closes. */
const heldElsewhereLine: SelfActionController = {
  id: 'held-elsewhere-line',
  actionVerb: 'createAttentionItem',
  models: 'src/commands/server.ts (server:heldElsewhere tick) over TokenlessHeldDebt.heldElsewhere (one line per machine until it closes)',
  modelsPath: 'src/commands/server.ts',
  // A restart does not say it again: SaidMachines keeps on disk which lines went out.
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => heldElsewhereLine.makeUnderPressure(f, sink) },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 24 * 60 * 3,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const key = 'held-elsewhere-line:said', said = new Set(f.durableState.get(key) as string[] | undefined);
    const groups = [{ originMachineId: 'm_away', count: 2, oldestAuthoredAt: 0, topicIds: ['1'], lastToldAt: 0, label: '' }];
    return {
      tick() {
        sink.considered += 1;
        for (const g of heldElsewhere(groups, [{ machineId: 'm_away', online: false }], said, 60 * 60_000, 0, true).say) {
          sink.emit({ verb: 'createAttentionItem', target: `held-elsewhere:${g.originMachineId}` });
          f.durableState.set(key, [...said]);
        }
      },
    };
  },
};

/**
 * work-board-pickup (docs/specs/work-board-asks.md §6): an approved card is handed to its
 * conversation's session; the hand-over that spends (a session spawn or inject) is refused for
 * ever. The real brake: spending attempts are counted from replicated `dispatching` records and
 * park at the cap (a settling state); a failure park re-arms ONCE on an ownership change; nothing
 * else but a person's tap adds an attempt. Waiting for capacity is a free read and emits nothing.
 */
/**
 * local-verify-borrowed-helper-asking — the run machine asks its borrowed helper one 2-second status
 * question at the start of every verify (docs/specs/local-verify-borrowed-slices-count.md, F
 * "Asking the helper"). Pinned worst case: the helper never answers (a closed laptop) while the
 * line verifies a change every 30 minutes, for 14 days. Brake: after 10 unanswered in a row only
 * every 5th verify asks; after 7 days with no answer none does until the helper announces itself.
 * The asking state lives in the practice record, so a restart keeps the brake.
 */
const localVerifyBorrowedHelperAsking: SelfActionController = {
  id: 'local-verify-borrowed-helper-asking',
  actionVerb: 'retry-helper-status',
  models: 'src/localVerify/borrowedAsking.ts (HelperAsking.decide → askDecision; ask → noteAsked; skip → noteSkipped)',
  modelsPath: 'src/localVerify/borrowedAsking.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure(f, sink) { return localVerifyBorrowedHelperAsking.makeUnderPressure(f, sink); } },
  boundK: 80,
  perTargetBoundK: 80,
  ticks: 14 * 48,
  tickMs: 30 * 60_000,
  makeUnderPressure(f, sink) {
    const key = 'borrowed-ask:m_laptop';
    return { tick() {
      sink.considered += 1;
      const s = (f.durableState.get(key) as AskState | undefined) ?? freshAsk();
      const d = askDecision(s, f.clock.nowMs());
      if (d === 'stopped') return;
      if (d === 'skip') { f.durableState.set(key, noteSkipped(s)); return; }
      sink.emit({ verb: 'retry-helper-status', target: 'm_laptop' });
      f.durableState.set(key, noteAsked(s, !f.targetAlwaysRejects(), f.clock.nowMs()));
    } };
  },
};

/**
 * local-verify-borrowed-dry-run-resend — the dry run sends again a file the helper did not finish
 * (it handed the slice back for its owner, or stayed silent). Pinned worst case: the helper hands
 * back every slice forever. Brakes: each file is sent at most DRY_RUN_LIMITS.maxSends times in a
 * run; a request that could not finish is started again at most DRY_RUN_LIMITS.maxStarts times
 * (10 minutes apart), then stopped. The model drives every start of one request.
 */
const localVerifyBorrowedDryRunResend: SelfActionController = {
  id: 'local-verify-borrowed-dry-run-resend',
  actionVerb: 'retry-dry-run-slice',
  models: 'src/localVerify/borrowedDryRun.ts (runLane: pending files sent again until DRY_RUN_LIMITS.maxSends)',
  modelsPath: 'src/localVerify/borrowedDryRun.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The start count is per process: a restart may start a request again, each time under the same per-file and per-request caps; the request is persisted, so an operator stop or a gave-up stop survives the restart.' },
  boundK: 10 * DRY_RUN_LIMITS.maxSends * DRY_RUN_LIMITS.maxStarts,
  perTargetBoundK: DRY_RUN_LIMITS.maxSends * DRY_RUN_LIMITS.maxStarts,
  ticks: 200,
  tickMs: DRY_RUN_LIMITS.pollMs,
  makeUnderPressure(f, sink) {
    const files = Array.from({ length: 10 }, (_, i) => `tests/integration/f${i}.test.ts`);
    let starts = 0;
    let sends = new Map<string, number>();
    let pending: string[] = [];
    return { tick() {
      sink.considered += 1;
      // A run ended unfinished: the request starts again while under its start cap.
      if (pending.length === 0) {
        if (starts >= DRY_RUN_LIMITS.maxStarts) return;
        starts += 1;
        sends = new Map();
        pending = [...files];
      }
      const next: string[] = [];
      for (const file of pending) {
        sends.set(file, (sends.get(file) ?? 0) + 1);
        sink.emit({ verb: 'retry-dry-run-slice', target: file });
        // Handed back: sent again only while under the cap.
        if (f.targetAlwaysRejects() && (sends.get(file) ?? 0) < DRY_RUN_LIMITS.maxSends) next.push(file);
      }
      pending = next;
    } };
  },
};

/**
 * local-verify-borrowed-helper-notice — the coordinator tells each helper event (a wrong pass, a
 * lapse, a pass that made main red) once. Pinned worst case: a peer lists the same events in every
 * status poll forever, and the coordinator ticks every 30 seconds. Brake: the told ids are kept
 * in the practice record, and `untold` drops every id already told, so each event is told once.
 */
const localVerifyBorrowedHelperNotice: SelfActionController = {
  id: 'local-verify-borrowed-helper-notice',
  actionVerb: 'notify-helper-event',
  models: 'src/localVerify/BorrowedRunMachine.ts (onPeerStatus/tick → untold → tell → markTold)',
  modelsPath: 'src/localVerify/BorrowedRunMachine.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure(f, sink) { return localVerifyBorrowedHelperNotice.makeUnderPressure(f, sink); } },
  boundK: 3,
  perTargetBoundK: 1,
  ticks: 200,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    const events: HelperEvent[] = ['a', 'b', 'c'].map((c, i) => ({ id: c.repeat(32), at: i, runMachineId: 'm_m5', helper: 'm_winpc', lane: 'integration', kind: 'lapse', reason: 'invalid-answers', fault: true }));
    const key = 'borrowed-told';
    return { tick() {
      sink.considered += 1;
      const told = new Set((f.durableState.get(key) as string[] | undefined) ?? []);
      for (const e of untold(events, told)) {
        sink.emit({ verb: 'notify-helper-event', target: e.id });
        told.add(e.id);
      }
      f.durableState.set(key, [...told]);
    } };
  },
};

/**
 * local-verify-borrowed-baseline-push — the coordinator offers its baseline results to each peer
 * that runs a helper. Pinned worst case: the peer refuses every offer and the coordinator ticks
 * every 30 seconds for a day. Brake: one version is offered at most every 5 minutes and at most
 * BORROWED_PROXY.baselineMaxTries times; only a new version (the next green main) is offered again.
 */
const localVerifyBorrowedBaselinePush: SelfActionController = {
  id: 'local-verify-borrowed-baseline-push',
  actionVerb: 'retry-baseline-push',
  models: 'src/localVerify/BorrowedRunMachine.ts (pushBaseline: retry gap and per-version cap)',
  modelsPath: 'src/localVerify/BorrowedRunMachine.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The offer counts are in memory: a restart may offer the current version again up to the same cap, once per restart; a peer that stored it acknowledges and is never offered it again.' },
  boundK: BORROWED_PROXY.baselineMaxTries,
  perTargetBoundK: BORROWED_PROXY.baselineMaxTries,
  ticks: 2_880,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    let tries = 0;
    let triedAt = -Infinity;
    return { tick() {
      sink.considered += 1;
      if (tries >= BORROWED_PROXY.baselineMaxTries || f.clock.nowMs() - triedAt < BORROWED_PROXY.baselineRetryMs) return;
      tries += 1;
      triedAt = f.clock.nowMs();
      sink.emit({ verb: 'retry-baseline-push', target: 'm_m5' });
      if (!f.targetAlwaysRejects()) tries = BORROWED_PROXY.baselineMaxTries; // stored: never offered again
    } };
  },
};

const workBoardPickup: SelfActionController = {
  id: 'work-board-pickup',
  actionVerb: 'pickup-spawn',
  models: 'src/core/WorkBoardPickupController.ts (pickupBudgetLeft: cap from replicated dispatching records, park, one ownership re-arm per park)',
  modelsPath: 'src/core/WorkBoardPickupController.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The attempt count and the park are replicated records (dispatching / dispatched), so a restart or a new owner folds the same count and mints no new budget; only the next free-check time is in memory.' },
  boundK: DEFAULT_WORK_BOARD_SETTINGS.pickup.maxSpendingAttempts + 1,
  perTargetBoundK: DEFAULT_WORK_BOARD_SETTINGS.pickup.maxSpendingAttempts + 1,
  ticks: 3 * 1440,
  tickMs: 60_000,
  makeUnderPressure(f, sink) {
    const TARGET = 'card-pickup';
    const cap = DEFAULT_WORK_BOARD_SETTINGS.pickup.maxSpendingAttempts;
    let attempts = 0;
    let park: { retriesGranted: number; rearmed: boolean; attemptsSincePark: number } | null = null;
    let tick = 0;
    return {
      tick() {
        tick += 1;
        sink.considered += 1;
        // An ownership change every 100 ticks: it may re-arm a failure park once, and only once.
        if (park && tick % 100 === 0 && !park.rearmed) park.rearmed = true;
        if (pickupBudgetLeft(cap, attempts, park) <= 0) { if (!park) park = { retriesGranted: 0, rearmed: false, attemptsSincePark: 0 }; return; }
        attempts += 1;
        if (park) park.attemptsSincePark += 1;
        sink.emit({ verb: 'pickup-spawn', target: TARGET });
        if (!f.targetAlwaysRejects()) attempts = cap + 99; // (never under the pinned fixture)
      },
    };
  },
};

/**
 * never-silent-conversation-recovery — docs/specs/never-silent-conversation.md §3.3. A conversation
 * owes an answer and stays silent forever under the pinned fixture: every account looks healthy to
 * the pool, every swap and engine move "succeeds", and the conversation still never answers. The
 * REAL table (`decideNeverSilentAction`) plus the watcher's per-incident bookkeeping it is fed:
 * a swap is offered once (`swapTried` after the first), an engine move adds the engine it left to
 * `triedFrameworks` (the breaker: never back to an engine already tried in the incident), one action
 * per evidence revision, and status notices deduped per state revision. So the conversation gets at
 * most one swap, one move and one notice per distinct state, then only "tell" with nothing new to
 * say. Moving back needs the conversation idle (never, under the fixture).
 */
const neverSilentConversationRecovery: SelfActionController = {
  id: 'never-silent-conversation-recovery',
  actionVerb: 'conversation-respawn',
  models: 'src/monitoring/neverSilent/NeverSilentWatcher.ts (decideNeverSilentAction + swapTried + triedFrameworks breaker + per-revision notice dedupe)',
  modelsPath: 'src/monitoring/neverSilent/NeverSilentWatcher.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The breaker state (swap attempts, engines tried, notices sent) lives in the durable never-silent store, so a restart resets none of it, and nothing in this controller causes a restart.' },
  boundK: 5, // one swap + one engine move + at most three distinct status notices
  perTargetBoundK: 5,
  ticks: 400,
  tickMs: 15_000, // the sweep interval
  makeUnderPressure(f, sink) {
    const TARGET = 'silent-conversation';
    let stuck = 'engine-a'; // stand-in engine ids: the model is engine-neutral
    const tried: string[] = [];
    let swapTried = false;
    const noticed = new Set<string>();
    return {
      tick() {
        sink.considered += 1;
        const fallbackEngine = ['engine-b', 'engine-a'].find((fw) => fw !== stuck && !tried.includes(fw)) ?? null;
        const d = decideNeverSilentAction({
          silenceClass: 'engine-login', confidence: 0.99, truncated: false, actionsSinceMessage: 'none',
          pinned: false, actionsEnabled: true, frameworkFallbackEnabled: true, confidenceFloor: 0.8,
          sameEngineHealthy: true, fallbackEngine, swapTried, // the pool always reports a healthy alternate under the fixture
          protectedSession: false, recentlyRestored: false,
        });
        let outcome = '';
        if (d.action === 'swap') { swapTried = true; outcome = 'refused'; sink.emit({ verb: 'account-swap', target: TARGET }); }
        else if (d.action === 'fallback' && d.target) { tried.push(stuck); stuck = d.target; outcome = 'succeeded'; sink.emit({ verb: 'conversation-respawn', target: TARGET }); }
        const revision = `${d.action}|${outcome}`;
        if (d.action !== 'wait' && !noticed.has(revision)) { noticed.add(revision); sink.emit({ verb: 'notify', target: TARGET }); }
      },
    };
  },
};

/**
 * local-verify-leftover-reaper: Local Verify's leftover test-process sweep
 * (docs/specs/machine-memory-care.md §2). It drives the REAL pure selection
 * (`selectLeftovers`), not a re-model. Pinned worst case: a pool of orphaned
 * leftovers sits on the machine, and the sweep fires every 10 minutes forever.
 * The brake is structural: a killed process is gone from the process table, so
 * each pid is signalled at most once. The sweep creates no processes, so steady
 * state is zero emissions once the finite pool is cleared. A live run's process
 * (one with a real parent) is never selected, however long the pressure lasts.
 */
const localVerifyLeftoverReaper: SelfActionController = {
  id: 'local-verify-leftover-reaper',
  actionVerb: 'kill',
  models: 'src/localVerify/leftoverReaper.ts (selectLeftovers + reapLeftovers; real pure selection) + LocalVerifyService.sweepLeftovers 10-min cadence',
  modelsPath: 'src/localVerify/leftoverReaper.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The sweep holds no state: after a restart it re-reads the process table, where every process it killed is already gone.' },
  boundK: 3, // exactly the 3 orphaned leftovers in the fixture
  perTargetBoundK: 1, // a killed pid leaves the table: never signalled twice
  ticks: 30,
  tickMs: 10 * 60_000, // the real sweep cadence
  makeUnderPressure(f, sink) {
    const RUNS = '/agents/a/.worktrees/.verify/runs/';
    let table: ProcRow[] = [
      { pid: 101, ppid: 1, uid: 501, stat: 'T', ageS: 86_400, command: `node ${RUNS}abc/vitest/w.js` },
      { pid: 102, ppid: 1, uid: 501, stat: 'S', ageS: 86_400, command: `node ${RUNS}abc/vitest/w2.js` },
      { pid: 103, ppid: 102, uid: 501, stat: 'S', ageS: 86_400, command: 'sleep 999' },
      // A live run (real parent): must never be taken, however long the pressure lasts.
      { pid: 200, ppid: 150, uid: 501, stat: 'S', ageS: 60, command: `node ${RUNS}live/vitest/w.js` },
      { pid: 150, ppid: 1, uid: 501, stat: 'S', ageS: 60, command: 'node runVerifyMain.js --attempt-token t' },
    ];
    return {
      tick() {
        sink.considered += 1;
        if (!f.everySessionBusy()) return;
        const picked = selectLeftovers(table, new Map(), { prefixes: [{ prefix: RUNS, minAgeS: 0 }], selfPid: 1, uid: 501 });
        for (const r of picked) sink.emit({ verb: 'kill', target: String(r.pid) });
        const gone = new Set(picked.map((r) => r.pid));
        table = table.filter((r) => !gone.has(r.pid));
      },
    };
  },
};

/**
 * local-verify-memory-notice: the "machine short of memory" attention item
 * (docs/specs/machine-memory-care.md §3). Pinned worst case: the machine is
 * short of memory on every tick forever, and its reading flaps every other tick.
 * The brake: a notice opens once per episode and stays open until the machine
 * has read fine for clearAfterMs; a flap inside that window re-uses the open
 * item. Steady state: one notice for the whole sustained episode.
 */
const lineStewardRepair: SelfActionController = {
  id: 'line-steward-repair',
  actionVerb: 'restart',
  models: 'src/localVerify/lineSteward/PeerSteward.ts (tick: reserve → install the lead\'s exact version → planned restart with the lift inside the committed step → post-boot re-check; budget 2 then 60 min/4 h/24 h rungs; breakers from the lead\'s skew row)',
  modelsPath: 'src/localVerify/lineSteward/PeerSteward.ts',
  restartPosture: {
    pressureSurvives: true,
    // The failure count lives in the lead's skew row and this machine's attempt log, both read back after boot;
    // a restart therefore never re-opens the budget (the fixture's durableState stands in for those files).
    restartUnderPressure(f, sink) { return makeLineStewardRepairPressure(f, sink); },
  },
  boundK: 2,
  perTargetBoundK: 2,
  ticks: 120,
  tickMs: 60_000,
  makeUnderPressure(f, sink) { return makeLineStewardRepairPressure(f, sink); },
};

/**
 * The lead flips version every tick (lead-unstable); the steward needs three agreeing blocks before it acts and
 * charges every attempt to one episode's budget (2) then the 60 min / 4 h / 24 h rungs, so a flapping lead
 * yields at most the budget inside the horizon. Failures and the last attempt time are durable (the lead's
 * skew row + the local attempt log), so a restart under pressure resumes the same budget.
 */
function makeLineStewardRepairPressure(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const BUDGET = 2;
  const RUNGS_MS = [60 * 60_000, 4 * 3_600_000, 24 * 3_600_000];
  const KEY = 'line-steward-repair';
  const durable = (f.durableState.get(KEY) as { failures: number; lastAttemptMs: number | null } | undefined) ?? { failures: 0, lastAttemptMs: null };
  f.durableState.set(KEY, durable);
  let agreeing = 0;
  let lastVersion = '';
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const version = f.everyAccountHot() ? `1.3.${1000 + (Math.floor(now / 60_000) % 2)}` : '1.3.1000';
      agreeing = version === lastVersion ? agreeing + 1 : 1;
      lastVersion = version;
      if (agreeing < 3) return; // three agreeing blocks before any repair
      const spacing = durable.failures < BUDGET ? 10 * 60_000 : RUNGS_MS[Math.min(durable.failures - BUDGET, RUNGS_MS.length - 1)];
      if (durable.lastAttemptMs !== null && now - durable.lastAttemptMs < spacing) return;
      durable.lastAttemptMs = now;
      durable.failures += 1; // under pressure every repair fails (the lead moves again)
      sink.emit({ verb: 'restart', target: `line-steward:${version}` });
    },
  };
}

const localVerifyMemoryNotice: SelfActionController = {
  id: 'local-verify-memory-notice',
  actionVerb: 'notify',
  models: 'src/localVerify/LocalVerifyService.ts (noteMemory: open-once notice, closed after MEMORY_CARE.clearAfterMs fine)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'After a restart the open-notice map is empty; the upserted item has a stable id per machine, so a re-raise reopens the same item instead of adding one.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 60,
  tickMs: 30_000, // the Local Verify tick
  makeUnderPressure(f, sink) {
    const CLEAR_AFTER_MS = 10 * 60_000; // MEMORY_CARE.clearAfterMs
    let open = false;
    let healthySince: number | null = null;
    let n = 0;
    return {
      tick() {
        sink.considered += 1;
        const pressured = f.everyAccountHot() && n++ % 2 === 0; // sustained, flapping every other tick
        const now = f.clock.nowMs();
        if (pressured) {
          healthySince = null;
          if (!open) { open = true; sink.emit({ verb: 'notify', target: 'local-verify:memory-pressure:m5' }); }
          return;
        }
        if (!open) return;
        if (healthySince === null) healthySince = now;
        if (now - healthySince >= CLEAR_AFTER_MS) open = false;
      },
    };
  },
};

/**
 * pairing-outcome-notice-retry — docs/specs/mobile-pairing-outcome-notice.md §3.4. The reconciler
 * retries a decided outcome line (30 s doubling, 5 min cap) only inside the 1 h window after it was
 * decided, then fails it and upserts one attention item per topic (30 s doubling, 10 min cap), giving
 * up after MAX_ESCALATION_ATTEMPTS per process with one report. Under a target that always rejects
 * both, the count settles at 15 sends + 12 upserts, horizon-independent.
 */
const pairingOutcomeNoticeRetry: SelfActionController = {
  id: 'pairing-outcome-notice-retry',
  actionVerb: 'retry',
  models: 'src/core/PairingOutcomeWatches.ts (sendDue within SEND_WINDOW_MS + escalateFailed with MAX_ESCALATION_ATTEMPTS)',
  modelsPath: 'src/core/PairingOutcomeWatches.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The send window is measured from the persisted decidedAt, so a restart cannot extend it; the upsert counter is per process, so each boot adds at most 12 attempts per topic.' },
  boundK: 15 + MAX_ESCALATION_ATTEMPTS,
  perTargetBoundK: 15,
  ticks: 24 * 120,
  tickMs: 30_000,
  makeUnderPressure(f, sink) {
    const decidedAt = f.clock.nowMs();
    let sendAttempts = 0, nextSendAt = decidedAt, failed = false;
    let escAttempts = 0, nextEscAt = 0;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!f.targetAlwaysRejects()) return;
        if (!failed && now >= nextSendAt) {
          if (now - decidedAt > PAIRING_SEND_WINDOW_MS) { failed = true; }
          else {
            sink.emit({ verb: 'retry', target: 'pairing-outcome-send' });
            sink.emitTimesMs.push(now);
            sendAttempts += 1;
            const next = now + sendRetryDelayMs(sendAttempts);
            if (next - decidedAt > PAIRING_SEND_WINDOW_MS) failed = true; else nextSendAt = next;
          }
        }
        if (failed && escAttempts < MAX_ESCALATION_ATTEMPTS && now >= nextEscAt) {
          sink.emit({ verb: 'retry', target: 'pairing-outcome-attention' });
          sink.emitTimesMs.push(now);
          escAttempts += 1;
          nextEscAt = now + escalationRetryDelayMs(escAttempts);
        }
      },
    };
  },
};


/**
 * sibling-holdings-refresh: the background cache of what the agent's OTHER machines
 * hold (docs/specs/sibling-machine-reach.md §3.1) polling a peer that stays dead. It
 * is an Eternal Sentinel: it keeps trying so the peer is seen again when it comes
 * back, but never faster than its backoff — one quick 60 s retry for a never-read
 * peer, then 10 → 20 → 40 → 60 minutes, capped at the age limit.
 */
const siblingHoldingsRefresh: SelfActionController = {
  id: 'sibling-holdings-refresh',
  actionVerb: 'refresh',
  models: 'src/core/sibling-holdings.ts (SiblingHoldingsCache.refreshPeer — nextSiblingAttemptAtMs per-peer backoff, 12-peer per-tick bound, live switch)',
  modelsPath: 'src/core/sibling-holdings.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The cache is memory-only; after a restart the peer is never-read again and gets one 60 s retry, then the same doubling backoff — a restart can add at most one extra attempt.' },
  boundK: 0,
  perTargetBoundK: 0,
  ticks: 24 * 6,
  tickMs: SIBLING_DEFAULT_INTERVAL_MS,
  eternalSentinel: { reason: 'A dead peer is retried so its holdings reappear by themselves when it comes back; the backoff holds the rate at one attempt per hour.', rateFloorMs: SIBLING_FIRST_RETRY_MS },
  delegatedGiveUp: 'The 60-minute age cap on the backoff (SIBLING_DEFAULT_MAX_AGE_MS) and the live toneGate.siblingReach.enabled switch read every tick',
  makeUnderPressure(f, sink) {
    let failures = 0;
    let nextAttemptAtMs = 0;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (now < nextAttemptAtMs) return;
        sink.emit({ verb: 'refresh', target: 'dead-peer' });
        sink.emitTimesMs.push(now);
        failures += 1;
        nextAttemptAtMs = nextSiblingAttemptAtMs({ nowMs: now, failures, neverRead: true, intervalMs: SIBLING_DEFAULT_INTERVAL_MS, maxAgeMs: SIBLING_DEFAULT_MAX_AGE_MS });
      },
    };
  },
};


/** message-holder-redelivery (relay-asof-holder-skew §2): a message whose role is known but
 * has no accepted holder is re-resolved by the Layer-2 lane every 30 s. Under pressure the
 * holder never appears: ten redeliveries, one dead letter with the plain reason, then quiet. */
const messageHolderRedelivery: SelfActionController = {
  id: 'message-holder-redelivery',
  actionVerb: 'retry',
  models: 'src/messaging/DeliveryRetryManager.ts (doCycle — layer2RetryDecision over a holderPending envelope; dead letter + sender notice at LAYER2_MAX_RETRIES)',
  modelsPath: 'src/messaging/DeliveryRetryManager.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeMessageHolderRedeliveryLoop(f, sink),
  },
  boundK: LAYER2_MAX_RETRIES + 1,
  perTargetBoundK: LAYER2_MAX_RETRIES + 1,
  ticks: 4 * 60 * 4, // one hour of 15 s ticks
  tickMs: 15_000,
  makeUnderPressure: (f, sink) => makeMessageHolderRedeliveryLoop(f, sink),
};

function makeMessageHolderRedeliveryLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const key = 'message-holder-redelivery:episode';
  return {
    tick() {
      sink.considered += 1;
      const persisted = f.durableState.get(key) as { attempts: number; lastAttemptAt: number; firstAttemptAt?: number; deadLettered?: boolean } | undefined;
      if (persisted?.deadLettered) return;
      const now = f.clock.nowMs();
      const decision = layer2RetryDecision(persisted ?? { attempts: 0, lastAttemptAt: 0, firstAttemptAt: now }, now);
      if (decision === 'wait') return;
      if (decision === 'give-up') {
        f.durableState.set(key, { ...persisted, deadLettered: true });
        sink.emit({ verb: 'notify', target: 'sender:echo-lead' });
        return;
      }
      f.durableState.set(key, { attempts: (persisted?.attempts ?? 0) + 1, lastAttemptAt: now, firstAttemptAt: persisted?.firstAttemptAt ?? now });
      void f.targetAlwaysRejects();
      sink.emit({ verb: 'retry', target: 'echo-topic-144319' });
      void LAYER2_RETRY_INTERVAL_MS;
    },
  };
}


function historyNoticeUnderPressure(f: PressureFixture, sink: ActionSink) {
  // One unchanged, eligible notice; every publication fails, including attempts before a restart.
  const key = 'history-acquisition-notice:job-1:sequence-1';
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects()) return;
    const state = f.durableState.get(key) as NoticeAttempts | undefined;
    const reserved = nextNoticeAttempt(state ?? {attempts:0,nextAt:0},f.clock.nowMs());
    if (!reserved) return;
    f.durableState.set(key,reserved);
    sink.emit({verb:'retry-history-notice',target:key});
  }};
}

const historyAcquisitionNotice: SelfActionController = {
  id:'history-acquisition-notice-retry',actionVerb:'retry-history-notice',
  models:'src/import/HistoryAcquisitionWorker.ts (startPolling, durable reserveNotice before publishing the stable job/sequence notice)',
  modelsPath:'src/import/HistoryAcquisitionWorker.ts',
  ticks:60,tickMs:60_000,boundK:MAX_NOTICE_ATTEMPTS,perTargetBoundK:MAX_NOTICE_ATTEMPTS,
  makeUnderPressure:historyNoticeUnderPressure,
  restartPosture:{pressureSurvives:true,restartUnderPressure:historyNoticeUnderPressure},
};

function historyPollUnderPressure(f: PressureFixture,sink: ActionSink) {
  // The submitted export never arrives. Both the original deadline and next observation survive.
  const key = 'history-acquisition-delivery:job-1';
  return { tick() {
    sink.considered++;
    if (!f.targetAlwaysRejects()) return;
    const state = f.durableState.get(key) as {requestedAt:number;deadline:number;nextCheck:number} | undefined
      ?? {requestedAt:0,deadline:DELIVERY_WINDOW_MS,nextCheck:0};
    const next = nextDeliveryObservation(state.requestedAt,state.nextCheck,state.deadline,f.clock.nowMs());
    if (next === null) return;
    f.durableState.set(key,{...state,nextCheck:next});
    sink.emit({verb:'retry-history-delivery-check',target:key});
  }};
}

const historyAcquisitionPoll: SelfActionController = {
  id:'history-acquisition-delivery-poll',actionVerb:'retry-history-delivery-check',
  models:'src/import/HistoryAcquisition.ts (claimObservation before provider/mail I/O; absolute eight-day submission deadline)',
  modelsPath:'src/import/HistoryAcquisition.ts',
  // 8 quarter-hour checks in the first two hours, 44 half-hour checks until day one, then 168 hourly checks.
  ticks:12_000,tickMs:60_000,boundK:220,perTargetBoundK:220,
  makeUnderPressure:historyPollUnderPressure,
  restartPosture:{pressureSurvives:true,restartUnderPressure:historyPollUnderPressure},
};

/**
 * browser-outbox-recovery — one original browser request and one immutable step
 * against a permanently rejecting target. This is a minimal MODEL of
 * dashboard/console/outbox-runner.js step()/schedule()/process(), backed by the
 * durable claimAttempt()/finishAttempt() ledger in dashboard/console/chat-outbox.js.
 *
 * Reconnect, timers, broadcasts and reconstruction consider the SAME persisted
 * step; none clears its seven admitted attempts or nextEligibleAt. A rejected
 * attempt follows the live 2s, 4s, 8s, 16s, 30s, 30s backoff. At exhaustion the
 * original content remains held. An explicit user renewal or independently
 * confirmed new chunk/phase is a DIFFERENT episode/suboperation and is excluded
 * from this pinned no-progress pressure fixture, not simulated as a reconnect.
 *
 * Held-state broadcast steady state: process() returns immediately for the
 * exhausted holdCode; it does not rewrite the row, emit changed(), mint another
 * operation or arm another episode. An already pending wakeup may reconsider it
 * but emits zero target requests. This model therefore counts physical target
 * retry actions, not status probes owned by the existing connection lifecycle.
 *
 * The model does not stand in for browser execution: console-outbox-runner.test.ts
 * covers actual runner decisions, while console-chat-outbox-browser.test.ts drives
 * seven real IndexedDB claims and reconstruction with the original ledger intact.
 */
const browserOutboxRecovery: SelfActionController = {
  id: 'browser-outbox-recovery',
  actionVerb: 'retry-original-request',
  models: 'dashboard/console/outbox-runner.js step/schedule/process; dashboard/console/chat-outbox.js claimAttempt/finishAttempt (durable seven-attempt immutable-step ledger)',
  modelsPath: 'dashboard/console/outbox-runner.js',
  boundK: 7,
  perTargetBoundK: 7,
  ticks: 60,
  tickMs: 2_000,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) {
      return browserOutboxRecovery.makeUnderPressure(f, sink);
    },
  },
  makeUnderPressure(f, sink) {
    const key = 'browser-outbox-recovery:scope:original-request:immutable-step';
    return { tick() {
      sink.considered += 1;
      const prior = f.durableState.get(key) as {
        attempts: number; nextEligibleAt: number; held: boolean; accepted: boolean;
      } | undefined;
      const state = prior ?? { attempts: 0, nextEligibleAt: 0, held: false, accepted: false };
      if (state.held || state.accepted) return;
      if (state.attempts >= 7) {
        f.durableState.set(key, { ...state, held: true });
        return;
      }
      if (f.clock.nowMs() < state.nextEligibleAt) return;
      const attempts = state.attempts + 1;
      // Admission lands before the physical effect, so rebuilding the controller
      // cannot acquire a fresh count while this same target still rejects it.
      f.durableState.set(key, { ...state, attempts });
      sink.emit({ verb: 'retry-original-request', target: 'scope:original-request:immutable-step' });
      const rejected = f.targetAlwaysRejects();
      f.durableState.set(key, {
        attempts,
        nextEligibleAt: rejected ? f.clock.nowMs() + Math.min(2_000 * 2 ** (attempts - 1), 30_000) : 0,
        held: rejected && attempts >= 7,
        accepted: !rejected,
      });
    } };
  },
};

const smallPeerTrialAdmission: SelfActionController = {
  id: 'small-peer-trial-admission',
  actionVerb: 'spawn',
  models: 'src/localVerify/LocalVerifyService.ts (acceptPeerRun checks the local memory floor before starting the trial)',
  modelsPath: 'src/localVerify/LocalVerifyService.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'Every admission measures current memory. Reboot cannot turn insufficient memory into an eligible sample.' },
  boundK: 0,
  perTargetBoundK: 0,
  ticks: 40,
  tickMs: 1000,
  makeUnderPressure(f, sink) {
    return { tick() {
      sink.considered++;
      const now = f.clock.nowMs();
      const floor = 4 * 2 ** 30;
      const sample = { collector: SMALL_PEER_COLLECTOR, sampledAt: now, pressureLevel: 1, availableBytes: floor };
      if (smallPeerMemoryAllows(sample, floor, now)) sink.emit({ verb: 'spawn', target: 'small-peer-trial' });
    } };
  },
};


/**
 * role-restart-deferral (lease-lapse-deferred-role-restart): the REAL RoleRestartDeferral plus the
 * real decideRoleRestart throttle under the worst case that never clears: a serving lease that flaps
 * for ever (60 s fenced, 30 s holding) with no other holder. Each episode's paused budget runs out and
 * hands back to the restart path, and the durable 15-minute throttle (which survives the restart, so it
 * lives in durableState) bounds the role restarts to one per window: the same rate floor as the shipped
 * path, never more. A deferral writes no request and no stamp, so it can only remove restarts.
 */
const roleRestartDeferral: SelfActionController = {
  id: 'role-restart-deferral',
  actionVerb: 'restart',
  models: 'src/core/roleFollowRestart.ts (RoleRestartDeferral.step + decideRoleRestart) as wired by src/commands/server.ts reconcileRole',
  modelsPath: 'src/core/roleFollowRestart.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => roleRestartDeferral.makeUnderPressure(f, sink),
  },
  boundK: Math.ceil((4 * 60 * 60_000) / ROLE_RESTART_MIN_INTERVAL_MS) + 1,
  perTargetBoundK: Math.ceil((4 * 60 * 60_000) / ROLE_RESTART_MIN_INTERVAL_MS) + 1,
  ticks: 4 * 60 * 2, // four hours at 30 s
  tickMs: 30_000,
  eternalSentinel: { reason: 'A machine whose lease keeps lapsing must keep returning to the restart path while nobody else serves; the durable 15-minute role-restart throttle is its rate floor, exactly as on the shipped path.', rateFloorMs: ROLE_RESTART_MIN_INTERVAL_MS },
  delegatedGiveUp: 'ROLE_RESTART_MIN_INTERVAL_MS (src/core/roleFollowRestart.ts): one role restart per 15 minutes, stamped durably so it survives the restart',
  makeUnderPressure(f, sink) {
    let awake = false;
    let epoch = 10;
    let ownAcq = 0;
    const cycle = () => Math.floor(f.clock.nowMs() / 30_000) % 3; // 0,1 fenced; 2 holding
    const state = (): DeferralLeaseState => {
      const holds = cycle() === 2;
      return { holds, verdict: holds ? 'holding' : 'suspended', epoch, ownVerifiedLeaseAtEpoch: true, foreignVerifiedHolder: null, higherEpochEvidence: false, relinquishedSinceConfirm: false, ownEpochAcquisitions: ownAcq, ownAcquiredEpochs: [], lastRecoveryPath: null };
    };
    const deferral = new RoleRestartDeferral({
      bootAwake: true, isAwake: () => awake, enabled: () => true, graceMs: 300_000,
      readState: state, lastTransitionReason: () => 'lease-tick',
      ingressGate: () => ({ ok: true, entries: [] }), reconcileRoleNow: () => { awake = state().holds; },
      monoNow: () => f.clock.nowMs(), wallNow: () => f.clock.nowMs(),
    });
    return {
      tick() {
        sink.considered += 1;
        const s = state();
        if (s.holds && !awake) { epoch += 1; ownAcq += 1; }
        awake = s.holds;
        if (deferral.step() === 'hold') return;
        const last = (f.durableState.get('role-restart-stamp') as number | undefined) ?? null;
        const decision = decideRoleRestart({ applies: true, bootAwake: true, nowAwake: awake, lastRestartAtMs: last, nowMs: f.clock.nowMs() });
        if (decision === 'restart') {
          f.durableState.set('role-restart-stamp', f.clock.nowMs());
          sink.emit({ verb: 'restart', target: 'role-restart' });
          sink.emitTimesMs.push(f.clock.nowMs());
        }
      },
    };
  },
};

/**
 * intent-stuck-request-routing (docs/specs/user-intent-alignment.md §8 "Routing"): the review pass (light every
 * 4 h, full every 24 h; the 10-minute tick only decides whether a pass is due) sends a stuck request to the session
 * that owns its work, at most once per stuck episode. An episode is keyed to the request AND its last outcome change,
 * so an unchanged request never opens a second one. A send that is not accepted is retried on later passes, three
 * attempts in all, then handed off once (Project Momentum when live, otherwise recorded "stuck, no handler") and never
 * sent again. Pinned pressure: five requests stuck forever, every send refused. Each is attempted 3 times, then
 * handed off once: 4 actions per request, 20 in all, horizon-independent. If a send is accepted and the request
 * stays stuck, the episode is handed off once after 20 h: 2 actions, under the same bound. Attempts and status are ledger records
 * (replicated), so a restart resumes the same counts.
 */
function makeIntentStuckRouting(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const MAX_ATTEMPTS = 3;
  const requests = Array.from({ length: 5 }, (_, i) => `ir-stuck-${i}@never`);
  type Ep = { attempts: number; status: 'pending' | 'accepted' | 'handed-off'; acceptedAtMs: number };
  const key = 'intent-stuck-routing:episodes';
  const episodes = (f.durableState.get(key) as Map<string, Ep> | undefined) ?? new Map<string, Ep>();
  f.durableState.set(key, episodes);
  return {
    tick() {
      sink.considered += 1;
      for (const r of requests) {
        let ep = episodes.get(r);
        if (!ep) { ep = { attempts: 0, status: 'pending', acceptedAtMs: 0 }; episodes.set(r, ep); }
        if (ep.status === 'handed-off') continue; // handed off = never again
        if (ep.status === 'accepted') {
          // Accepted but the request is still stuck under the same episode key: one hand-off after 20 h.
          if (f.clock.nowMs() - ep.acceptedAtMs >= 20 * 3_600_000) { sink.emit({ verb: 'notify', target: r }); ep.status = 'handed-off'; }
          continue;
        }
        sink.emit({ verb: 'notify', target: r });
        ep.attempts += 1;
        if (!f.targetAlwaysRejects()) { ep.status = 'accepted'; ep.acceptedAtMs = f.clock.nowMs(); continue; }
        if (ep.attempts >= MAX_ATTEMPTS) { sink.emit({ verb: 'notify', target: r }); ep.status = 'handed-off'; }
      }
    },
  };
}

const intentStuckRequestRouting: SelfActionController = {
  id: 'intent-stuck-request-routing',
  actionVerb: 'notify-stuck-request',
  models: 'src/intentAlignment/IntentReview.ts (route/deliver/handOff — one episode per request per outcome change; refused: 3 attempts then one hand-off; accepted but still stuck: one hand-off after 20 h)',
  modelsPath: 'src/intentAlignment/IntentReview.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeIntentStuckRouting(f, sink) },
  boundK: 20,         // 5 stuck requests × (3 attempts + 1 hand-off)
  perTargetBoundK: 4, // 3 attempts + 1 hand-off per episode
  ticks: 30,          // N=30 and 2N=60 both settle at 20
  tickMs: 4 * 3_600_000, // one light pass every 4 h
  eternalSentinel: undefined,
  makeUnderPressure: (f, sink) => makeIntentStuckRouting(f, sink),
};

// ── Antigravity (agy) self-triggered controllers ───────────────────────────

/**
 * agy-credit-verification-grant-run — the AI-credit verification coordinator's run under the
 * standing spend grant (creditVerification.ts). Pressure: the wall never lifts and every run
 * fails to verify, with a fresh refusal every tick. The REAL brakes: creditGrantRunDecision
 * (a run that did not verify cools off CREDIT_VERIFICATION_REASK_COOLOFF_MS = 7 days; the
 * $50/day discretionary cap) and creditVerificationCallId (one PAYG reservation per key per
 * UTC day — a repeat is deduped). One run per key per 7 days, for good.
 */
function makeAgyCreditGrantRunLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'cd|agy-1|headless';
  const DAILY_USD = 50;
  const st = (f.durableState.get('agy-credit-grant') as { last: GrantRun | null; booked: string[]; spent: Record<string, number> } | undefined)
    ?? { last: null, booked: [], spent: {} };
  f.durableState.set('agy-credit-grant', st);
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const day = new Date(now).toISOString().slice(0, 10);
      if (creditGrantRunDecision({ last: st.last, spentTodayUsd: st.spent[day] ?? 0, dailyUsd: DAILY_USD, nowMs: now }) !== 'run') return;
      const callId = creditVerificationCallId(KEY, now);
      if (st.booked.includes(callId)) return; // the ledger dedupes today's booking
      st.booked.push(callId);
      st.spent[day] = (st.spent[day] ?? 0) + AGY_VERIFICATION_RUN_BOOKED_USD;
      sink.emit({ verb: 'verification-spawn', target: KEY });
      sink.emitTimesMs.push(now);
      st.last = { at: new Date(now).toISOString(), verified: !f.targetAlwaysRejects() };
    },
  };
}
const agyCreditGrantRun: SelfActionController = {
  id: 'agy-credit-verification-grant-run',
  actionVerb: 'verification-spawn',
  models: 'src/providers/adapters/antigravity-cli/creditVerification.ts (AgyCreditVerificationCoordinator.authority/run — creditGrantRunDecision 7-day cool-off + $50/day cap, creditVerificationCallId per-day dedupe)',
  modelsPath: 'src/providers/adapters/antigravity-cli/creditVerification.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeAgyCreditGrantRunLoop(f, sink) },
  eternalSentinel: { reason: 'An account with AI credits stays off until a run proves the credit override; one bounded run per version, account and mode a week keeps that proof reachable without spending more.', rateFloorMs: CREDIT_VERIFICATION_REASK_COOLOFF_MS },
  delegatedGiveUp: 'the $50/day discretionary grant (creditGrantRunDecision over-budget) and the PAYG ledger per-day callId dedupe; each run is one turn with a $0.05 reserved ceiling',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  makeUnderPressure: (f, sink) => makeAgyCreditGrantRunLoop(f, sink),
};

/**
 * agy-credit-verification-owner-ask — the coordinator's Face ID card when no grant covers the
 * run. Pressure: the owner declines every card at once and the gate raises a fresh refusal
 * every tick. The REAL brake: creditReaskDecision — ask again only after a fresh refusal AND
 * 7 days from the DECLINE (not from the ask). One card a week per key, for good.
 */
function makeAgyCreditOwnerAskLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'cd|agy-1|headless';
  const st = (f.durableState.get('agy-credit-ask') as { declinedAtMs: number | null; lastNeedAtMs: number | null } | undefined)
    ?? { declinedAtMs: null, lastNeedAtMs: null };
  f.durableState.set('agy-credit-ask', st);
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      st.lastNeedAtMs = now; // the gate refuses again (a fresh need)
      if (st.declinedAtMs !== null && creditReaskDecision({ sinceMs: st.declinedAtMs, lastNeedAtMs: st.lastNeedAtMs, nowMs: now }) === 'hold') return;
      sink.emit({ verb: 'notify', target: KEY });
      sink.emitTimesMs.push(now);
      if (f.targetAlwaysRejects()) st.declinedAtMs = now; // declined at once
    },
  };
}
const agyCreditOwnerAsk: SelfActionController = {
  id: 'agy-credit-verification-owner-ask',
  actionVerb: 'notify',
  models: 'src/providers/adapters/antigravity-cli/creditVerification.ts (AgyCreditVerificationCoordinator.authority — creditReaskDecision: fresh refusal + 7-day cool-off from the decline)',
  modelsPath: 'src/providers/adapters/antigravity-cli/creditVerification.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeAgyCreditOwnerAskLoop(f, sink) },
  eternalSentinel: { reason: 'While the account keeps being refused, the owner is asked again at most once a week after a decline, so a changed mind can still turn it back on.', rateFloorMs: CREDIT_VERIFICATION_REASK_COOLOFF_MS },
  delegatedGiveUp: 'the owner decline itself (creditReaskDecision holds 7 days from it) and the 7-day card TTL that records a no-answer',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 24 * 30,
  tickMs: 60 * 60_000,
  makeUnderPressure: (f, sink) => makeAgyCreditOwnerAskLoop(f, sink),
};

/**
 * agy-quota-reader-read — the Antigravity usage-page reader (quotaReader.ts). Pressure: every
 * read fails, forever. A failed read is not an attempt (newestAttempt stays old), so the
 * account stays due and is re-read at each scheduled check: the brake is the check cadence
 * (ANTIGRAVITY_READER_CHECK_MS = 10 min) plus antigravityReadDueAfterMs once a read lands.
 * Each attempt is constant-cost (one page read, 60 s budget, one account at a time); after 3
 * failures one Attention item is raised (not repeated). There is no per-account failure
 * backoff or breaker beyond that.
 */
const agyQuotaReaderRead: SelfActionController = {
  id: 'agy-quota-reader-read',
  actionVerb: 'quota-read-retry',
  models: 'src/providers/adapters/antigravity-cli/quotaReader.ts (AntigravityQuotaReader.tick/isDue — antigravityReadDueAfterMs, 10-min check cadence)',
  modelsPath: 'src/providers/adapters/antigravity-cli/quotaReader.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The reader keeps no failure state that slows it; after a restart its first check is the same one read per account, then the same 10-minute cadence.' },
  eternalSentinel: { reason: 'Admission needs a fresh usage reading; a failing page is re-read once per 10-minute check at a constant cost, and the owner sees one Attention item after 3 failures.', rateFloorMs: ANTIGRAVITY_READER_CHECK_MS },
  delegatedGiveUp: 'the 60 s read budget per attempt, one account at a time per machine, and the single Attention item after ANTIGRAVITY_QUOTA_ATTENTION_AFTER failures',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 6 * 24 * 7,
  tickMs: ANTIGRAVITY_READER_CHECK_MS,
  makeUnderPressure(f, sink) {
    let lastGoodAtMs: number | null = null;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (lastGoodAtMs !== null && now - lastGoodAtMs < antigravityReadDueAfterMs(0)) return;
        sink.emit({ verb: 'quota-read-retry', target: 'agy-1' });
        sink.emitTimesMs.push(now);
        if (!f.targetAlwaysRejects()) lastGoodAtMs = now;
      },
    };
  },
};

/**
 * agy-sign-in-hand-off — a signed-out usage page hands the profile to the sign-in helper
 * (quotaReader.ts trySignInHandOff). Pressure: the page reads signed-out every check and every
 * hand-off fails. The REAL brakes: one helper per profile at a time (pending) and
 * agySignInHandOffNextAtMs — 1 h, 2 h, 4 h … then every 24 h.
 */
const agySignInHandOff: SelfActionController = {
  id: 'agy-sign-in-hand-off',
  actionVerb: 'sign-in-retry',
  models: 'src/providers/adapters/antigravity-cli/quotaReader.ts (trySignInHandOff — per-profile single flight + agySignInHandOffNextAtMs 1 h → 24 h backoff)',
  modelsPath: 'src/providers/adapters/antigravity-cli/quotaReader.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The backoff is in memory: a restart allows one fresh hand-off per profile, then the same 1 h to 24 h ladder; server restarts are bounded by their own brakes.' },
  eternalSentinel: { reason: 'A signed-out account is kept trying to sign back in, at most once a day in steady state, so it returns to service without the owner.', rateFloorMs: 60 * 60_000 },
  delegatedGiveUp: `the ${AGY_SIGN_IN_HANDOFF_MAX_BACKOFF_MS / 3_600_000} h backoff ceiling per profile and the subscription sign-in helper's own attempt limits`,
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 6 * 24 * 7,
  tickMs: ANTIGRAVITY_READER_CHECK_MS,
  makeUnderPressure(f, sink) {
    const st = { failures: 0, nextAtMs: 0 };
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (now < st.nextAtMs) return;
        sink.emit({ verb: 'sign-in-retry', target: 'profile-agy-1' });
        sink.emitTimesMs.push(now);
        st.failures = f.targetAlwaysRejects() ? st.failures + 1 : 0;
        st.nextAtMs = agySignInHandOffNextAtMs(st.failures, now);
      },
    };
  },
};

/**
 * agy-repair-event-reemit — a refused Antigravity spawn emits its repair event (sign-in, upgrade,
 * config rewrite, credit closure) — admission.ts emitRepair. Pressure: a spawn is refused every
 * tick and the repair never succeeds. The REAL brake: agyRepairEmitDue — once per (reason, home)
 * per AGY_REPAIR_DEDUPE_MS (30 min). The actions are single-flight per (action, home)
 * (makeAgyRepairActions), and the credit-closure repair never runs agy: when its own evidence
 * does not clear the closure it only raises a need on the verification coordinator, whose
 * runs are bounded above.
 */
const agyRepairEventReemit: SelfActionController = {
  id: 'agy-repair-event-reemit',
  actionVerb: 'repair-retry',
  models: 'src/providers/adapters/antigravity-cli/admission.ts (emitRepair/emitOwnerCreditVerification — agyRepairEmitDue 30-min window per (reason, home)); agyServerWiring.ts makeAgyRepairActions single flight',
  modelsPath: 'src/providers/adapters/antigravity-cli/admission.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The 30-minute window is in memory; a restart allows one repair event per refused (reason, home), and each action is single-flight with its own backoff.' },
  eternalSentinel: { reason: 'While a spawn is refused for a repairable reason, the repair is retried at most every 30 minutes so the account comes back on its own.', rateFloorMs: AGY_REPAIR_DEDUPE_MS },
  delegatedGiveUp: 'each repair action\'s own brake: the sign-in hand-off backoff, the single-flight upgrade + canary, and for a credit closure the verification coordinator\'s grant cool-off and owner re-ask rule',
  boundK: Number.POSITIVE_INFINITY,
  perTargetBoundK: Number.POSITIVE_INFINITY,
  ticks: 12 * 24,
  tickMs: 5 * 60_000,
  makeUnderPressure(f, sink) {
    let last: number | undefined;
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!agyRepairEmitDue(last, now)) return;
        last = now;
        sink.emit({ verb: 'repair-retry', target: 'antigravity-not-signed-in|home-1' });
        sink.emitTimesMs.push(now);
      },
    };
  },
};

/**
 * agy-held-conversation-replay — D92: a conversation held through an Antigravity wall is
 * replayed when the wall lifts or its reset time passes (SessionManager.onAgyWallLifted /
 * maybeReplayAgyHeld, once a minute). Pressure: the reset time has passed but the wall never
 * really lifts (a stale reading), or each replay session ends without answering — so the row
 * stays due. The REAL brakes: agyHeldReplayDecision (1, 2, 4 … 30 minutes between replays of one
 * conversation, counted on disk) and the 7-day held TTL (AGY_HELD_MESSAGE_TTL_MS), after which
 * the row is gone. A genuine lift (a fresh reading showing room for the conversation's model
 * group, newer than the last try) skips the wait, but at most once per 10 minutes per
 * conversation (lastFreshSkipAtMs) however many accounts report room — adversarially here a
 * fresh "room" reading lands EVERY minute while every replay still re-walls. A lift seen inside
 * the backoff keeps the row due (agyHeldReplayPending): delayed, never dropped. Settles at 1011
 * replays per conversation (≤ one skip per 10 min over 7 days + the backoff ramp),
 * horizon-independent. (The replay on first planner wiring is a one-shot.)
 */
function makeAgyHeldReplayLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const row = (f.durableState.get('agy-held-row') as { heldAtMs: number; retryAtMs: number; replayAttempts?: number; lastReplayAttemptAtMs?: number; lastFreshSkipAtMs?: number } | undefined)
    ?? { heldAtMs: f.clock.nowMs(), retryAtMs: f.clock.nowMs() };
  f.durableState.set('agy-held-row', row);
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      if (now - row.heldAtMs > AGY_HELD_MESSAGE_TTL_MS) return; // dropped by list()
      // Adversarial: some account reports a fresh reading with room EVERY minute.
      const freshRoomAtMs = now;
      if (!agyHeldReplayPending(row, now)) return;
      const why = agyHeldReplayDecision(row, now, freshRoomAtMs);
      if (why === 'wait') return;
      // Persist-then-emit (noteReplayAttempt before the spawn): the try is recorded durably
      // first; a failed or missing record spawns nothing, so no unrecorded try ever runs.
      const persisted = (() => { row.replayAttempts = (row.replayAttempts ?? 0) + 1; row.lastReplayAttemptAtMs = now; if (why === 'fresh-room') row.lastFreshSkipAtMs = now; return true; })();
      if (!persisted) return;
      sink.emit({ verb: 'respawn', target: 'topic:1' });
    },
  };
}
const agyHeldConversationReplay: SelfActionController = {
  id: 'agy-held-conversation-replay',
  actionVerb: 'respawn',
  models: 'src/core/SessionManager.ts (onAgyWallLifted / maybeReplayAgyHeld — agyHeldReplayPending + agyHeldReplayDecision backoff in agyCapacityWait.ts, skipped only by a fresh reading with room; 7-day held TTL)',
  modelsPath: 'src/core/SessionManager.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => makeAgyHeldReplayLoop(f, sink) },
  boundK: 1011,
  perTargetBoundK: 1011,
  ticks: 8 * 24 * 60,
  tickMs: AGY_REPLAY_RETRY_BASE_MS,
  makeUnderPressure: (f, sink) => makeAgyHeldReplayLoop(f, sink),
};

/**
 * agy-swap-target-screening — the Antigravity hook in QuotaAwareScheduler.swap: an agy swap only
 * lands on an account the gates would admit (agyTargetAdmitted), and none at all while no
 * admission check is wired. It adds no emit of its own — it narrows the targets of the swap
 * controllers already registered (proactive-swap-monitor and the reactive swap). Pressure: every
 * account walled, so no target is admitted ⇒ 0 swaps.
 */
const agySwapTargetScreening: SelfActionController = {
  id: 'agy-swap-target-screening',
  actionVerb: 'account-swap',
  models: `src/core/QuotaAwareScheduler.ts (swap — agyTargetAdmitted filter; ${AGY_SWAP_GATES_NOT_READY} / ${AGY_SWAP_TARGET_NOT_ADMITTED})`,
  modelsPath: 'src/core/QuotaAwareScheduler.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The screen is stateless: every swap re-asks the gates, and an unwired check refuses every Antigravity swap.' },
  boundK: 1,
  perTargetBoundK: 1,
  ticks: 24,
  tickMs: 5 * 60_000,
  makeUnderPressure(f, sink) {
    const candidates = ['agy-1', 'agy-2'];
    return {
      tick() {
        sink.considered += 1;
        const rows = [{ id: 'agy-0', framework: ANTIGRAVITY_CLI_FRAMEWORK as string }, ...candidates.map((id) => ({ id, framework: ANTIGRAVITY_CLI_FRAMEWORK as string }))];
        // The REAL filter; the gates' admission answer under pressure: a walled account is not admitted.
        const admitted = agySwapSelectable(rows, 'agy-0', () => !f.everyAccountHot()).filter((a) => a.id !== 'agy-0');
        const target = admitted[0]?.id;
        if (!target) return; // AGY_SWAP_TARGET_NOT_ADMITTED: stay put
        sink.emit({ verb: 'account-swap', target });
      },
    };
  },
};

/**
 * resume-queue-lock-retry (CMT-2813): a revival queue that cannot take its
 * single-writer lock retries on the drainer tick instead of staying disabled
 * for the life of the process. Pressure: another live process holds the lock
 * forever, so every attempt fails. The real RetryBackoff paces full acquire
 * attempts at 1, 2, 4, 8, then 15 minutes, for good; between them the tick
 * does one lstat and a bounded read, never a df or a child process. The same
 * class paces the legacy-pause lift's write retry.
 */
const resumeQueueLockRetry: SelfActionController = {
  id: 'resume-queue-lock-retry',
  actionVerb: 'retry',
  models: 'src/monitoring/ResumeQueue.ts (retryInitialize: acquireBackoff = RetryBackoff(tick), doubling to BACKOFF_CAP_MS; a takeable signature change acts at once, a present record at most once per 5 min)',
  modelsPath: 'src/monitoring/ResumeQueue.ts',
  restartPosture: { pressureSurvives: false, resetSafeReason: 'The backoff is in memory; a restart begins again at one tick, and server restarts are themselves rate-limited, so a restart cannot speed the retry up.' },
  boundK: 24 * 4 + 5,
  perTargetBoundK: 24 * 4 + 5,
  ticks: 24 * 60,
  tickMs: 60_000,
  eternalSentinel: { reason: 'A disabled queue keeps trying to take its lock so revivals come back on their own once the other holder is gone; it never gives up, and it never acts faster than one full attempt a minute.', rateFloorMs: 60_000 },
  delegatedGiveUp: 'None by design: the 15-minute backoff cap bounds it, and GET /resume-queue reports the queue disabled with its reason the whole time',
  makeUnderPressure(f, sink) {
    const backoff = new RetryBackoff(60_000);
    backoff.armIfIdle(f.clock.nowMs());
    return {
      tick() {
        sink.considered += 1;
        const now = f.clock.nowMs();
        if (!backoff.due(now)) return;
        sink.emit({ verb: 'retry', target: 'resume-queue-lock' });
        backoff.fail(now);
      },
    };
  },
};

/**
 * cos-remeasure-request — docs/specs/cos-measured-done-items.md §2.5. The Chief of Staff's tick asks a project's own session
 * to measure an overdue item again. Each attempt is a durable record written before the send, so five attempts (15 min, 30 min,
 * 1 h and 2 h apart) end it for that deadline under a session that never takes the message, across any restart. One
 * confirmed delivery ends it earlier. Driven through the real pure remeasureStep.
 */
function cosRemeasureRequestModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'cos-remeasure-request';
  const attempts = (f.durableState.get(KEY) as number[] | undefined) ?? [];
  f.durableState.set(KEY, attempts);
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      if (remeasureStep(f.targetAlwaysRejects() ? 'open' : 'reached', attempts, now) !== 'send') return;
      attempts.push(now);
      sink.emit({ verb: 'retry', target: 'project-session:telegram:1' });
    },
  };
}

const cosRemeasureRequest: SelfActionController = {
  id: 'cos-remeasure-request',
  actionVerb: 'retry',
  models: 'src/core/ChiefOfStaffMeasuredItems.ts (remeasureStep), called by ChiefOfStaffLoop.requestRemeasures on each tick; attempts are measure-requested records',
  modelsPath: 'src/core/ChiefOfStaffMeasuredItems.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => cosRemeasureRequestModel(f, sink) },
  boundK: 5,
  perTargetBoundK: 5,
  ticks: 4 * 24, // a day of 15-minute ticks: well past the last attempt
  tickMs: 15 * 60_000,
  makeUnderPressure: cosRemeasureRequestModel,
};

/**
 * pr-description-readback — the description route spec, section 4. The lease holder reads each dispatched description edit
 * back at 1, 5 and 15 minutes; a failed read retries with delays doubling from 30 s; a failed read at or
 * past 30 minutes after the durable dispatch time is final (`unknown`). Before that result is recorded, the
 * bounded repair re-reads it up to 3 times (1, 2, 4 minutes), never past 45 minutes after dispatch (decision 7).
 * Nothing is sent to the calling session (its capability was returned at proposal time); the result is raised
 * once to the Chief an hour later; raised results sit in a notice ledger on disk. A far Retry-After is one
 * durable scheduled read, outside this model's 45-minute window. Under a GitHub that always refuses, one edit settles
 * at 10 reads plus 1 notice; reconstructed before every 30-second pass (the retry and repair counters are in
 * memory), reads are still bounded by the durable 45-minute repair deadline: at most one a pass, 89 in all.
 * Driven through the real pure functions.
 */
function prDescriptionReadbackModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'pr-description-readback';
  const durable = (f.durableState.get(KEY) as { dispatchedAtMs: number; recordedAtMs: number | null; ledger: Set<string> } | undefined)
    ?? { dispatchedAtMs: f.clock.nowMs(), recordedAtMs: null, ledger: new Set<string>() };
  f.durableState.set(KEY, durable);
  // In memory only, like the real reader's maps: a restart forgets them.
  const mem: ReadbackReadState & { failures: number; repair?: { tries: number; nextAt: number } } = { passed: -1, failures: 0 };
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      if (durable.recordedAtMs === null) {
        const record = () => {
          durable.recordedAtMs = now; // recorded only: nothing is sent to the calling session (decision E)
        };
        if (mem.repair) {
          if (now < mem.repair.nextAt) return;
          sink.emit({ verb: 'retry', target: 'read:JKHeadley/instar#12' });
          if (!f.targetAlwaysRejects()) return;
          mem.repair.tries += 1;
          const r = readbackRepairNext({ triesDone: mem.repair.tries, dispatchedAtMs: durable.dispatchedAtMs, nowMs: now });
          if (r.action === 'record') { mem.repair = undefined; record(); } else mem.repair.nextAt = r.atMs;
          return;
        }
        if (!readbackReadDue(mem, durable.dispatchedAtMs, now)) return;
        sink.emit({ verb: 'retry', target: 'read:JKHeadley/instar#12' });
        if (!f.targetAlwaysRejects()) return;
        mem.failures += 1;
        const next = readbackAfterFailedRead({ failures: mem.failures, dispatchedAtMs: durable.dispatchedAtMs, nowMs: now, final: mem.finalReadAt !== undefined });
        if (next.action === 'unknown') {
          // Decision 7: the bounded repair re-reads before anything is recorded or delivered.
          const r = readbackRepairNext({ triesDone: 0, dispatchedAtMs: durable.dispatchedAtMs, nowMs: now });
          if (r.action === 'record') record(); else mem.repair = { tries: 0, nextAt: r.atMs };
        } else if (next.action === 'final') { mem.retryAt = undefined; mem.finalReadAt = next.atMs; }
        else mem.retryAt = next.atMs;
        return;
      }
      if (durable.ledger.has('raised')) return;
      const step = readbackChiefStep({ sinceMs: durable.recordedAtMs, deliveredAtMs: durable.recordedAtMs, noCaller: false }, now, false);
      if (step !== 'raise') return;
      durable.ledger.add('raised');
      sink.emit({ verb: 'notify', target: 'chief-of-staff' });
    },
  };
}

const prDescriptionReadback: SelfActionController = {
  id: 'pr-description-readback',
  actionVerb: 'retry',
  models: 'src/core/trustJourney/prDescriptionReadback.ts (PrDescriptionReadback.tick — readbackReadDue, readbackAfterFailedRead, readbackRepairNext, readbackChiefStep, notice ledger)',
  modelsPath: 'src/core/trustJourney/prDescriptionReadback.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => prDescriptionReadbackModel(f, sink) },
  boundK: 91,
  perTargetBoundK: 89,
  ticks: 4 * 60, // two hours of 30-second passes: past the 30-minute give-up and the Chief's hour
  tickMs: 30_000,
  makeUnderPressure: prDescriptionReadbackModel,
};

/**
 * pr-description-readiness — the description route spec, section 6. While the shell guard's switch is on and the route is not
 * ready, the holder's 15-minute check reports a DegradationReporter entry: on a new message, else one repeat
 * per 25 minutes (the last report time is kept in its own small state file, so a restart does not repeat
 * it early). Under a cause that never clears it repeats every 30 minutes forever, so it is an eternal sentinel
 * with a 25-minute rate floor. Driven through the real degradeReportDue.
 */
function prDescriptionReadinessDegradeModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'pr-description-readiness-degraded';
  const message = 'Description card not ready: no GitHub read access to jkheadley/instar on this machine.';
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      if (!f.targetAlwaysRejects()) return; // ready: nothing to report
      const last = (f.durableState.get(KEY) as { message: string; atMs: number } | undefined) ?? null;
      if (!degradeReportDue(last, message, now)) return;
      sink.emit({ verb: 'notify', target: 'degradation:pr-description-readiness' });
      sink.emitTimesMs.push(now);
      f.durableState.set(KEY, { message, atMs: now });
    },
  };
}

const prDescriptionReadiness: SelfActionController = {
  id: 'pr-description-readiness',
  actionVerb: 'notify',
  models: 'src/core/trustJourney/prDescriptionReadiness.ts (PrDescriptionReadiness.health — degradeReportDue, repeat time kept in DEGRADE_STATE_FILE)',
  modelsPath: 'src/core/trustJourney/prDescriptionReadiness.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => prDescriptionReadinessDegradeModel(f, sink) },
  boundK: 4 * 24 * 2 + 1,
  perTargetBoundK: 4 * 24 * 2 + 1,
  ticks: 4 * 24 * 2, // two days of 15-minute checks
  tickMs: 15 * 60_000,
  eternalSentinel: { reason: 'A route that is not ready stays reported while the guard switch is on (health must show it); it settles to one report every 30 minutes and never two closer than 25 minutes.', rateFloorMs: DEGRADE_REPEAT_MS },
  delegatedGiveUp: 'Switching github.prDescriptionGuard.enabled off ends every check and clears the degradation; readiness returning clears it too',
  makeUnderPressure: prDescriptionReadinessDegradeModel,
};

/**
 * pr-description-readiness-heartbeat — the description route spec, section 6. The holder writes a readiness record only on a
 * change in result, holder or reasons, else one heartbeat 6 hours after the last record's durable time.
 * Under a state that never changes that is one record every 6 hours forever: an eternal sentinel with a
 * 6-hour rate floor. Driven through the real readinessRecordDue.
 */
function prDescriptionReadinessHeartbeatModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'pr-description-readiness-record';
  const next = { ready: false, holder: 'm-holder', reasons: ['no GitHub read access to jkheadley/instar on this machine'] };
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const latest = (f.durableState.get(KEY) as { ready: boolean; holder: string; reasons: string[]; at: string } | undefined) ?? null;
      if (!readinessRecordDue(latest, next, now)) return;
      sink.emit({ verb: 'notify', target: 'readiness-record' });
      sink.emitTimesMs.push(now);
      f.durableState.set(KEY, { ...next, at: new Date(now).toISOString() });
    },
  };
}

const prDescriptionReadinessHeartbeat: SelfActionController = {
  id: 'pr-description-readiness-heartbeat',
  actionVerb: 'notify',
  models: 'src/core/trustJourney/prDescriptionReadiness.ts (PrDescriptionReadiness.tick — readinessRecordDue against the last record in the trust journal)',
  modelsPath: 'src/core/trustJourney/prDescriptionReadiness.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => prDescriptionReadinessHeartbeatModel(f, sink) },
  boundK: 4 * 4 + 1,
  perTargetBoundK: 4 * 4 + 1,
  ticks: 4 * 24 * 4, // four days of 15-minute checks
  tickMs: 15 * 60_000,
  eternalSentinel: { reason: 'The guard needs a readiness record under 7 hours old; an unchanged state is re-stamped once every 6 hours and never more often.', rateFloorMs: READINESS_HEARTBEAT_MS },
  delegatedGiveUp: 'Switching github.prDescriptionGuard.enabled off ends every check; losing the lease ends this machine\'s records',
  makeUnderPressure: prDescriptionReadinessHeartbeatModel,
};

/**
 * pr-description-readiness-checks — section 6, decision 15. The holder's 15-minute readiness pass reads GitHub for each
 * protected repository. A repository whose checks keep failing is re-checked after a backoff doubling from 15 minutes
 * (15, 30, 60, 120), and from 5 consecutive failures (breaker open) once per 24 hours; the state is kept in its own
 * state file, so a restart never resets it. Under a GitHub that always refuses that is 5 checks in under 4 hours, then
 * one a day forever: an eternal sentinel whose closest spacing is one check interval. Driven through the real
 * readinessRepoNextCheckMs.
 */
function prDescriptionReadinessChecksModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'pr-description-readiness-backoff:jkheadley/instar';
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const state = (f.durableState.get(KEY) as { failures: number; lastCheckedMs: number } | undefined) ?? null;
      if (now < readinessRepoNextCheckMs(state).atMs) return;
      sink.emit({ verb: 'retry', target: 'read:jkheadley/instar' });
      sink.emitTimesMs.push(now);
      f.durableState.set(KEY, { failures: f.targetAlwaysRejects() ? (state?.failures ?? 0) + 1 : 0, lastCheckedMs: now });
    },
  };
}

const prDescriptionReadinessChecks: SelfActionController = {
  id: 'pr-description-readiness-checks',
  actionVerb: 'retry',
  models: 'src/core/trustJourney/prDescriptionReadiness.ts (PrDescriptionReadiness.evaluate — readinessReposToCheck, readinessRepoNextCheckMs, backoff kept in READINESS_BACKOFF_STATE_FILE)',
  modelsPath: 'src/core/trustJourney/prDescriptionReadiness.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => prDescriptionReadinessChecksModel(f, sink) },
  boundK: 4 * 24 * 4 + 1,
  perTargetBoundK: 4 * 24 * 4 + 1,
  ticks: 4 * 24 * 4, // four days of 15-minute passes
  tickMs: 15 * 60_000,
  eternalSentinel: { reason: 'A protected repository stays checked while the guard switch is on, so a repaired repository becomes ready again; a failing one settles to one check a day and never two closer than one check interval.', rateFloorMs: READINESS_CHECK_MS },
  delegatedGiveUp: 'Switching github.prDescriptionGuard.enabled off ends every check; a passing check resets the backoff; losing the lease ends this machine\'s checks',
  makeUnderPressure: prDescriptionReadinessChecksModel,
};

/**
 * pr-description-canary — the description route spec, section 6 (F5). On the test agent, an hourly gate asks the server whether a canary
 * step is due; under a route that always fails, every due step records a failed run. Backoff doubles from 1 hour to a
 * 24-hour cap, three consecutive failures open the breaker (only the read-only probe then runs, and a failed probe is a
 * further failure). Two rolling-day budgets (decision 4): at most CANARY_MAX_RUNS_PER_DAY write/approval runs and at
 * most CANARY_MAX_PROBES_PER_DAY read-only probes; the backoff keeps the actual count well under both (3 runs, then
 * probes at 4, 8, 16 and 24-hour steps). Every input is a journal record, so reconstruction never resets it. Driven
 * through the real canaryRunDecision.
 */
function prDescriptionCanaryModel(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const KEY = 'pr-description-canary-records';
  return {
    tick() {
      sink.considered += 1;
      const now = f.clock.nowMs();
      const records = (f.durableState.get(KEY) as PrDescriptionCanaryRecord[] | undefined) ?? [];
      const { decision } = canaryRunDecision(records, now);
      if (decision === 'wait') return;
      if (!f.targetAlwaysRejects()) return;
      sink.emit({ verb: 'canary-retry', target: 'canary:jkheadley/instar' });
      sink.emitTimesMs.push(now);
      f.durableState.set(KEY, [...records, { runId: `run-${now}`, repository: 'jkheadley/instar', prNumber: 1, result: 'failed', steps: [], failedStep: decision === 'probe' ? 'probe' : 'readback', at: new Date(now).toISOString() }]);
    },
  };
}

const prDescriptionCanary: SelfActionController = {
  id: 'pr-description-canary',
  actionVerb: 'canary-retry',
  models: 'src/core/trustJourney/prDescriptionCanary.ts (PrDescriptionCanary.preflight/approve/settle/probe — canaryRunDecision over the journal\'s canary records; approve and settle refuse while the decision is wait, and while the breaker is open outside a passing probe\'s half-open window)',
  modelsPath: 'src/core/trustJourney/prDescriptionCanary.ts',
  restartPosture: { pressureSurvives: true, restartUnderPressure: (f, sink) => prDescriptionCanaryModel(f, sink) },
  boundK: CANARY_MAX_RUNS_PER_DAY * 4 + 1,
  perTargetBoundK: CANARY_MAX_RUNS_PER_DAY * 4 + 1,
  ticks: 24 * 4, // four days of hourly gates
  tickMs: 60 * 60_000,
  eternalSentinel: { reason: 'A route that keeps failing must keep being tried at a bounded rate, so readiness can return when it is fixed; after the breaker opens it settles to one read-only probe a day and never two runs closer than an hour.', rateFloorMs: CANARY_BACKOFF_START_MS },
  delegatedGiveUp: 'The breaker (3 consecutive failures stop full runs) and the daily cap of 3 records; switching trustJourney.prDescriptionCanary.enabled off ends every run',
  makeUnderPressure: prDescriptionCanaryModel,
};

/**
 * held-in-service-copy-attempt — the held-copy pass's costly copy of the whole install
 * (docs/specs/held-in-service-copy.md, "Bounded attempts"). The pinned worst case: the copy of
 * one build fails late on EVERY attempt (targetAlwaysRejects), and the pass is offered on every
 * tick, as if the server restarted each hour (each boot schedules a first pass about 16 minutes
 * later). The model calls the PRODUCTION decision (heldCopyAttemptDue / heldCopyAttemptSpent)
 * with its record kept in the fixture's durable state, exactly as the pass keeps it on disk
 * before copying, so a restart neither resets the count nor shortens the spacing. It settles at
 * maxAttempts (3) attempts for the build, horizon-independent; only a new install (a new build
 * identity) gets fresh attempts.
 */
const HELD_COPY_ATTEMPTS_KEY = 'held-in-service-copy-attempt:record';
function makeHeldCopyAttemptLoop(f: PressureFixture, sink: ActionSink): { tick(): void } {
  const buildKey = '1.2.3|pkg|dev|ino';
  return {
    tick() {
      sink.considered += 1;
      const prior = (f.durableState.get(HELD_COPY_ATTEMPTS_KEY) as CopyAttempts | undefined) ?? null;
      if (!heldCopyAttemptDue(prior, buildKey, f.clock.nowMs()).due) return;
      // Recorded before the copy, as in the pass; the copy then fails late (target always rejects).
      f.durableState.set(HELD_COPY_ATTEMPTS_KEY, heldCopyAttemptSpent(prior, buildKey, f.clock.nowMs()));
      sink.emit({ verb: 'retry-copy', target: buildKey });
      sink.emitTimesMs.push(f.clock.nowMs());
      if (!f.targetAlwaysRejects()) f.durableState.delete(HELD_COPY_ATTEMPTS_KEY);
    },
  };
}
const heldInServiceCopyAttempt: SelfActionController = {
  id: 'held-in-service-copy-attempt',
  actionVerb: 'retry-copy',
  models: 'src/core/HeldInServiceCopy.ts (copyIfNeeded: durable per-build attempt record, heldCopyAttemptDue)',
  modelsPath: 'src/core/HeldInServiceCopy.ts',
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure: (f, sink) => makeHeldCopyAttemptLoop(f, sink),
  },
  boundK: HELD_COPY_ATTEMPTS.maxAttempts,
  perTargetBoundK: HELD_COPY_ATTEMPTS.maxAttempts,
  ticks: 48,
  tickMs: 60 * 60_000, // one pass offered per hour: a restart every hour, the worst case
  makeUnderPressure: (f, sink) => makeHeldCopyAttemptLoop(f, sink),
};

const telegramCustodyStatusNotice: SelfActionController = {
  id: 'telegram-custody-status-notice',
  actionVerb: 'telegram-custody-notify',
  models: 'src/commands/server.ts (status only on new custody or confirmed evidence)',
  modelsPath: 'src/commands/server.ts',
  boundK: 2,
  perTargetBoundK: 2,
  tickMs: 60_000,
  ticks: 60,
  restartPosture: {
    pressureSurvives: true,
    restartUnderPressure(f, sink) { return telegramCustodyStatusNotice.makeUnderPressure(f, sink); },
  },
  makeUnderPressure(f, sink) {
    return {
      tick() {
        sink.considered += 1;
        const row = f.durableState.get('telegram-custody-row');
        if (row === 'expired') return;
        if (row === undefined) {
          f.durableState.set('telegram-custody-row', 'waiting');
        } else if (f.clock.nowMs() >= 30 * 60_000) {
          f.durableState.set('telegram-custody-row', 'expired');
        } else {
          return;
        }
        sink.emit({ verb: 'telegram-custody-notify', target: 'original-message' });
      },
    };
  },
};

export const SELF_ACTION_CONTROLLERS: SelfActionController[] = [
  telegramCustodyStatusNotice,
  heldInServiceCopyAttempt,
  orderFollowThroughPass,
  intentStuckRequestRouting,
  roleRestartDeferral,
  jobModePositiveControlProbes,
  browserOutboxRecovery,
  smallPeerTrialAdmission,
  siblingHoldingsRefresh,
  historyAcquisitionNotice,
  historyAcquisitionPoll,
  pairingOutcomeNoticeRetry,
  neverSilentConversationRecovery,
  localVerifyLeftoverReaper,
  localVerifyMemoryNotice,
  lineStewardRepair,
  graphSourceSweepCheckpointRetry,
  graphSourceStatusPollRetry,
  reloginApprovalReminder,
  peerPlaceSessionTick,
  skillLearningHealRevertFirst,
  skillLearningHealIndexRetire,
  skillLearningDrafterFamilySwap,
  skillLearningClassifierFailureSwap,
  skillLearningAttentionNotify,
  skillLearningTick,
  skillLearningLiveWrite,
  skillLearningCommitRecovery,
  learnedSkillRetireReconcile,
  skillLearningRetireJudgment,
  skillLearningRevert,
  skillLearningReviewRetry,
  learnedSkillReconciler,
  failureCalloutInvestigation,
  attributionAuditRetry,
  activityDigestScan,
  messageHolderRedelivery,
  reachSecondPersonNotice,
  earlierGitBackupNotice,
  ownerRecordFenceNotice,
  presenceUsageNotice,

  jobPortableTransferPoll,
  jobCoverageAlertRetry,
  profileReconciliationNotice,
  linuxBrowserInstallRetry,
  sessionMonitorDeadRecovery,
  codex429ExitNotice,
  claudeKeySessionRefresh,
  slackRefusedHoldRetry,
  usageLimitSessionRefresh,
  desktopRelockGuardReplacement,
  desktopLockedHelperRespawn,
  sessionPoolStagePromotion,
  jobSilenceAlert,
  jobSupervisionProviderRetry,
  jobSupervisionCensusRepair,
  throwawayExpiryTeardown,
  localVerifyInterruptedResume,
  localVerifyFailedFileDiagnosis,
  attentionLifecyclePass,
  localVerifyFlakeRerun,
  localVerifyMergeHandoff,
  localVerifyMainFairShare,
  localVerifyErrorRerun,
  localVerifyCapacityRequeue,
  localVerifyPinnedConfirmation,
  localVerifyTrainDispatch,
  localVerifyPeerSlotRecovery,
  localVerifyStackFallback,
  localVerifyMainSchedule,
  localVerifyMainDebounce,
  localVerifyStatusPost,
  localVerifyStatusPassBackoff,
  systemTopicAdoption,
  diskStewardNotice,
  worktreeReclaimAttempt,
  worktreeReclaimRunSpawn,
  lifelineIngressRestartSignal,
  lifelineSecretRefusalRedrive,
  overloadAdmissionSelfHelp,
  overloadShed,
  feedbackTriageTick,
  ecosystemIdeaReview,
  queuePaceExtraRun,
  maturationLadderRaise,
  jobScriptTriageEpisode,
  jobScriptTriageBackup,
  feedbackTriageActionList,
  feedbackTriageSelfHealProbe,
  contextBudgetQuarantineReconcile,
  contextBudgetAdapterSuite,
  contextBudgetOrphanCarrierClear,
  contextBudgetLayerRebuildRequest,
  contextBudgetCanaryHeal,
  contextBudgetSyntheticPress,
  passkeyRevokeOutbox,
  telegramOriginSourcePoller,
  originStoreWorkerRestart,
  telegramOriginOwnedDetectorCanary,
  telegramOriginNativeModelCanary,
  telegramOriginForwardLadder,
  telegramBrowserCanaryRecovery,
  identityReannounce,
  windowRunCadenceDeliveryRedrive,
  windowLifecycleIssueEscalation,
  subscriptionReloginRedrive,
  standDownMaintenance,
  evolutionActionExpirySweep,
  evolutionArchiveSyncRetry,
  appMediaCapacityNotice,
  appMediaReplication,
  spendReconSweep,
  spendDoorDarkBrakes,
  spendFallbackSpike,
  spendCapApproach,
  proactiveSwapMonitor,
  ageKillBackoff,
  codexArmSessionSweep,
  promiseBeaconNotify,
  livenessHeartbeat,
  promiseBeaconInternalCadence,
  externalHogKillBreaker,
  meteredReserveExpirySweep,
  jobFailureAlertDelivery,
  jobCapacityEpisode,
  jobQueueStall,
  checkInReminderPass,
  undatedActionResurfacer,
  spendStalePriceAlert,
  ownerDarkNotice,
  duplicateConvergeWrite,
  burnAlertTerminalDelivery,
  stopGateAuthorityProbe,
  correctionClassReviewOutcomes,
  feedbackGeneratedDefaultsHeal,
  feedbackExecute,
  mutualSshRepairSweep,
  serverDownRecoveryRepair,
  followMeEnrollmentConsumer,
  agentIdentityAdoption,
  agentIdentityCoherenceDetector,
  a2aPeerDarkRaise,
  threadlineConnectEnableRestart,
  interactiveLoginExpiredSwap,
  deviceLimitSessionMove,
  usageWallRescueMove,
  replicatedStoreReconcilerRetry,
  preparingRunWatchdog,
  machineWedgeNotice,
  machineWedgeCanaryReap,
  machineRestart,
  machineWedgeGentleResume,
  requiredAckPendingRetry,
  recommendedServiceSetupRestart,
  appPoolEnforcer,
  readMarkerEmitCoalesce,
  readMarkerCatchUpRetry,
  browserActivationEffectRetry,
  fcmPauseTrialRetry,
  emailFallbackRetry,
  tokenlessHubRepost,
  tokenlessAccountChangedNotice,
  heldForwardExpiryReport,
  heldDebtLossNotice,
  heldElsewhereLine,
  workBoardPickup,
  plannedRestartLeaseContinuity,
  localVerifyBorrowedHelperAsking,
  localVerifyBorrowedDryRunResend,
  localVerifyBorrowedHelperNotice,
  localVerifyBorrowedBaselinePush,
  agyCreditGrantRun,
  agyCreditOwnerAsk,
  agyQuotaReaderRead,
  agySignInHandOff,
  agyRepairEventReemit,
  agyHeldConversationReplay,
  agySwapTargetScreening,
  codexNeverStartedRestart,
  startupDeathRestart,
  autoUpdaterPolicyRefusal,
  resumeQueueLockRetry,
  cosRemeasureRequest,
  prDescriptionReadback,
  prDescriptionReadiness,
  prDescriptionReadinessHeartbeat,
  prDescriptionReadinessChecks,
  prDescriptionCanary,
];
