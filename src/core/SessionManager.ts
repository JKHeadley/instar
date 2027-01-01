import { paneFacts, paneFormat, WatchSample, type WatchRead } from './watchPanes.js';
import { TelegramInboundHandoff, type TelegramInboundIdentity } from './TelegramInboundHandoff.js';
import type { RoutineCodexPlacementContext } from './routineCodexPlacement.js';
import { studioTraceBegin, studioTraceEnd, traceStudioSync } from '../monitoring/StudioServingTrace.js';
import { accountFrameworkMismatch, type AccountFrameworkLookup } from './accountFrameworkMatch.js';
import type { RecordShadowOutcome, ResourceAdmissionShadowReport, SessionCountObservation } from '../monitoring/ResourceAdmissionShadow.js';
import { neutralizeTerminalControls, sanitizeTypedText } from './terminalControlBytes.js';
import { resolveFrameworkModelDefault } from './frameworkModelDefaults.js';
import { assertBrowserMcpProfilesSafe } from './BrowserMcpProfileGuard.js';
/**
 * Session Manager — spawn and monitor Claude Code sessions via tmux.
 *
 * This is the core capability that transforms Claude Code from a CLI tool
 * into a persistent agent. Sessions run in tmux, survive terminal disconnects,
 * and can be monitored/reaped by the server.
 */

import { jobModeRestriction, newJobModeSessionId } from '../scheduler/jobModeLaunch.js';
import type { SpawnPlacementContext } from './windowAwarePlacement.js';
import { alwaysAvailableTokenInUse } from './alwaysAvailableToken.js';
import { isSafeSessionRef } from './claudeResumeTranscript.js';
import { conversationRefOf, type TeamConfinement } from '../users/TeamConfinement.js';
import { memoryFixText, type MemoryPrivacyRecovery } from '../users/MemoryPrivacyRecovery.js';
import { isCredentialEnvName, CLAUDE_CONFINED_PERMISSION_ARGS, paidSessionKeyBlanks, paidSessionKeyTmuxArgs } from './credentialEnvNames.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { applyMemorySessionLaunch, buildMemorySessionSettings, memorySessionInboundRoots, moveInboundFilesIntoScope, prepareSessionCurlHome } from './memorySessionPolicy.js';
import { audienceKey, type MemoryPrivacy, type SessionPlaceInput } from '../users/MemoryPrivacy.js';
import { isScopedAudience, memoryScopeEnvValue, type MemoryAudience, type MemoryPlace } from '../users/MemoryAudience.js';
import { execFileSync, execFile } from 'node:child_process';
import { isInstarSourceTree } from './SourceTreeGuard.js';
import { AGY_WORK_HOME_NOT_SIGNED_IN, agyHomeForPurpose, agyHomeIsSignedIn, resolveAgyHome } from '../providers/adapters/antigravity-cli/config.js';
import { ensureAgyWorkHomeMcpCurrent } from '../providers/adapters/antigravity-cli/workHomeMcp.js';
import { createAgyRunLog, ensureAgyJobScratchRoot, isAgyRunLogPath, sweepAgyJobScratch, markAgyRunLogFinished, pruneAgyRunLogs, readAgyLogHead } from '../providers/adapters/antigravity-cli/slotFolder.js';
import { agyModelSnapshot } from '../providers/adapters/antigravity-cli/models.js';
import { agyBoxHoldsMessage } from '../providers/adapters/antigravity-cli/control/agyPatterns.js';
import { AGY_GATES_NOT_READY, AgyCapacityWaitError, AgyHeldMessageStore, AgyJobWalledError, AGY_REPLAY_STAGGER_MS, AGY_RESUME_LOST_NOTICE, agyCapacityWaitNotice, agyGroupSwitchNotice, agyHeldReplayDecision, agyHeldReplayPending, agyNoticeOnce, agyWithdrawnNoticeKey } from './agyCapacityWait.js';
import { AGY_DEFAULT_HOME_GATE_ID, type AgyPlacementDecision, finishAgyPlacement, wallAgyAccount } from '../providers/adapters/antigravity-cli/placement.js';
import { antigravityQuotaGate } from '../providers/adapters/antigravity-cli/quotaFailover.js';
import { checkAgyRunLog, quotaGroupForModel, type AgyWorkOrigin } from '../providers/adapters/antigravity-cli/admission.js';
import { agyLogLastWall, agyLogRanTurn, agyLogRunPid, captureAgyConversationId } from '../providers/adapters/antigravity-cli/observability/sessionId.js';
import { agyWallUntilMs, classifyAgyJobOutput, extractAgyResultJson } from '../providers/adapters/antigravity-cli/errors.js';
import { pruneAgyToolsHome } from '../providers/adapters/antigravity-cli/toolsHomeRetention.js';
import { agyJobOutputPath, isAgyJobWrapperScript } from '../providers/adapters/antigravity-cli/transport/agyHeadless.js';
import { type AgyInteractivePlan, agyModelWithdrawnNotice, agyOtherGroupDefaultModel, agyRenewalDue, noteAgySessionLog, checkAgyRunCreditOverflow, AGY_CREDIT_OVERFLOW_REASON, releaseAgySessionPlacement, renewAgySessionPlacement, resolveAgySpawnModel } from '../providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import { AgyTopicSessionStore, agyKeyOfProfileKey, type AgyTopicEntry, agyTopicKey, agyConversationTargetOf, type AgyConversationTarget, captureAgyTopicConversation, planAgyTopicResumeAsync, recordAgyTopicSpawn, settleAgyMove } from './AgyTopicSessions.js';
import { AdmissionRefusedError, type AdmissionDecision, type AdmissionKind } from './workAdmission.js';
import { agentSessionsStatus, decidePeerAdmission, type AgentSessionsStatus, type PeerAdmission } from '../users/peerPlaceAdmission.js';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import { createHash, randomUUID, type KeyObject } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SessionLivenessOracle, type SessionLivenessOracleConfig } from './SessionLivenessOracle.js';
import { JOB_FAILURE_FILE_ENV, JOB_SKIP_FILE_ENV, jobDeclaredFailureDir, jobDeclaredFailurePath, jobDeclaredSkipPath } from '../scheduler/jobDeclaredFailure.js';
import { resolveGhTokenFromVault } from './ghToken.js';
import type { ReapGuard, ReapKeepReason } from './ReapGuard.js';
import { DRAINED_CLOSE_BYPASSED_REASONS, drainProcessShape, analyseTranscriptSinceBoundary } from './standDownDrain.js';
import { clampWorkEvidence, isMidWork } from './WorkEvidence.js';
import { claudeSessionIdFromPidFiles, isNestedClaudeHook, confirmSessionUsageLimit, sessionUsageWallFromTranscript } from '../monitoring/sessionUsageLimitEvidence.js';
import { resolveFrameworkTranscriptPath } from './FrameworkSessionStore.js';
import type { OriginSessionLaunch, OriginSessionLifecycle } from '../messaging/telegram-origin/OriginSessionRegistry.js';
import { captureOriginHookSettings } from '../messaging/telegram-origin/OriginNativeHookProof.js';
import { codexComposerIdleReading } from './codexIdleReading.js';
import { paneShowsClaudeWorking } from './claudeActivityIndicators.js';
// ONE definition, imported by both this probe and the stand-down drain predicate
// (a leaf module, so no load-order cycle — see baselineProcessPatterns.ts).
import { BASELINE_PROCESS_PATTERNS, CLAUDE_FILE_WATCHER_PATTERN, CLAUDE_TOOL_SHELL_PATTERN, FRAMEWORK_RESIDENT_HELPER_PATTERNS, isMcpLauncherShell, isToolShellCommand } from './baselineProcessPatterns.js';
import { chunkLiteralForTmux, buildLiteralSendArgs, noteLiteralSend, withLiteralSendSource, currentLiteralSendSource } from './tmuxLiteralSend.js';
import { classifyTmuxFailure, describeTmuxFailure, formatExitValues, safeErrorDetail } from './safeErrorDetail.js';
import { tmuxSaysSessionGone } from './tmuxCleanServer.js';
import { isReadyPromptTail, classifyPaneReadiness, paneShowsDialogFooter, tailHasPromptEvidence, tailShowsComposerWithText, type PaneReadiness } from './claudeReadinessProbe.js';
import { isPassingKeyRefusal, keyRefusal, paneShowsOpenMenu } from './openMenu.js';
import { MenuHeldMessages, type HeldCallbacks, type HeldMessage, type HeldTicket } from './MenuHeldMessages.js';
import { answerAccountOwnerDialog, paneShowsAccountOwnerDialog, MAX_OWNER_DIALOG_ATTEMPTS } from './accountOwnerDialog.js';
import { markerCarry } from './MomentumWakeReceipt.js';
import { RerouteRefusedError } from './rerouteRefusedError.js';
import { SessionCapacityRefusedError } from './sessionCapacityRefusedError.js';
export { RerouteRefusedError } from './rerouteRefusedError.js';
import { initialConfinedStartupState, stepConfinedStartup, classifyConfinedStartupPane, confinedPromptLine, LOGIN_REQUIRED, showsOtherPermissionMode, CONFINED_STARTUP_BUDGET_MS, type ConfinedStartupState, type ConfinedStartupObservation } from './confinedStartupDialogs.js';

const squash = (text: string): string => text.replace(/\s+/g, '');
import { extractGeminiFinalAssistantBlock, meaningfulTail, meaningfulNonBlankTail } from './paneText.js';
import { ensureClaudeFirstRunAnswered } from './ensureInteractiveReady.js';
import { recordFolderTrust, recordOwnFolderTrust, ENGINE_PRETOOL_GUARDS } from '../providers/adapters/engineSessionHooks.js';
import { isEngineGuardHooksRefusedError, resolveGuardNodePath } from './engineGuardHooks.js';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import { endNotedCommands, noteCommands, type NotedCommands, type StoppedCommands } from './stoppedCommands.js';
import { runCleanTmuxServerCheck } from './tmuxCleanServer.js';
import { prepareTmuxPrivateLaunch } from './tmuxPrivateLaunch.js';
import type { DegradedTmuxGuard } from '../monitoring/DegradedTmuxGuard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Diagnostics for a single running session */
export interface SessionDiagnostic {
  name: string;
  id: string;
  jobSlug?: string;
  ageMinutes: number;
  maxDurationMinutes?: number;
  isStale: boolean;
  staleReason?: string;
}

/** System memory pressure levels */
export type MemoryPressure = 'low' | 'moderate' | 'high' | 'critical';

/** Full diagnostics snapshot for intelligent scheduling decisions */
export interface SessionDiagnostics {
  sessions: SessionDiagnostic[];
  maxSessions: number;
  staleSessions: SessionDiagnostic[];
  memoryPressure: MemoryPressure;
  memoryUsedPercent: number;
  freeMemoryMB: number;
  totalMemoryMB: number;
  suggestions: string[];
}
import { CodexRunningModel } from '../monitoring/CodexRunningModel.js';
import { findRolloutFile, findRolloutFileSync } from '../providers/adapters/openai-codex/observability/sessionPaths.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { SESSION_CAP_MAX, SESSION_CAP_MIN, isValidSessionCap } from './configuredMaxSessions.js';
import { pasteStuckAtLivePrompt } from './stuckPaste.js';
import { hostFreeMemPct, type MemReadDeps } from '../monitoring/hostMemoryPressure.js';
import { codexEndedAtLimit, detectRateLimited, nextIdleThrottleAction, RATE_LIMIT_SETTLED_CAPTURE_LINES, type ThrottleSettleState } from '../monitoring/rateLimitDetection.js';
import { classifyIdleError } from './IdleErrorClassifier.js';
import { classifyLoginExpired } from './LoginExpiredSignature.js';
import { liveTail } from './paneTail.js';
import { lastShortMessage, UNKNOWN_LOGIN_WORDING } from './LoginLineJudge.js';
import { claudeAuthExecPrefix, removeClaudeAuthEnvFile, writeClaudeAuthEnvFile } from './claudeChildAuth.js';
import type { InteractiveLoginExpiredSignal } from './InteractiveLoginExpiredRecovery.js';
import { InputGuard, type TopicBinding } from './InputGuard.js';
import { resolveIdleSinceSeed } from './idleSincePersistence.js';
import type { InputDetector } from '../monitoring/PromptGate.js';
import { StartupAudit, toPaneTailLines, type PermissionPromptAutoResolver, RESOLVER_PREGATE_RE } from '../monitoring/PermissionPromptAutoResolver.js';

const execFileAsync = promisify(execFile);

/**
 * How long a starting session's first message waits for one capture to read as the
 * ready prompt (after the settle wait, or after a readiness timeout) before it is held
 * instead of typed. Covers an ordinary repaint; an open dialog has its own, longer wait.
 */
const FIRST_MESSAGE_PROMPT_WAIT_MS = 3000;

/**
 * How long the first message waits for a menu or dialog to close before it is held. A login's
 * one-time startup question opened over a new session, was gone a second later, and the message
 * refused in between was never delivered (Mama PC, 2026-12-24). Nothing is typed while it shows.
 */
const FIRST_MESSAGE_MENU_WAIT_MS = 60_000;

/**
 * How long a delayed Enter goes on looking for the pasted first message while the screen proves
 * nothing. Two messages held after one look were submitted 3 s and more than 10 s later (2026-12-27).
 */
const FIRST_MESSAGE_ENTER_LOOK_MS = 10_000;

/**
 * Called with tmux's own id of the session that got the paste (null when unknown), right before a
 * delayed key. A throw or a rejection stops the remaining keys; a promise is awaited first.
 */
type DelayedKeyCheck = (pastedInto: string | null) => void | Promise<void>;

/** What one look at the screen shows before a first message's delayed Enter. */
type FirstMessageBoxLook = 'message' | 'dialog' | 'empty' | 'unreadable' | 'other';

/** Thrown before a delayed Enter when the first message was pasted and its Enter must not be pressed. */
class FirstMessageHeldError extends Error {
  constructor(tmuxSession: string, seen: string) {
    super(`the first message for "${tmuxSession}" was pasted, then the screen showed ${seen}; no key pressed`);
    this.name = 'FirstMessageHeldError';
  }
}
import type { Session, SessionManagerConfig, SessionStatus, ModelTier } from './types.js';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import { applyClaudeChildAuth } from './claudeChildAuth.js';
import type { ProjectRoundLaunch, ProjectRoundLaunchProfile } from './ProjectRoundExecution.js';
import {
  resolveBaselineServers,
  resolveSessionMcpServers,
  filterMcpConfig,
  type McpJson,
} from './dynamicMcpConfig.js';
import {
  buildInteractiveLaunch,
  buildHeadlessLaunch,
  withClaudeUltracodePrompt,
  claudeHeadlessExtraFlags,
  resolveInteractiveFramework,
  resolveFrameworkBinaryPath,
  frameworkBinaryExists,
  headlessLaneIsClosed,
  resolveHeadlessFallbackFramework,
  resolveInteractiveLaunchModel,
  resolveModelForFramework,
  computeGrokInteractiveOptIn,
  clampThinkingMode,
  clampAdvisorModel,
  clampCodeMode,
  interactiveLaunchRunsCodeMode,
  moveHeadlessPromptToStdin,
  type LaunchIntentOutcome,
} from './frameworkSessionLaunch.js';
import { createCliVersionReader, defaultCliVersionReaderDeps, CLI_VERSION_UNKNOWN, type CliVersionReader } from './cliVersionReader.js';
import { boundLaunchRecord, type JobRunLaunch } from '../scheduler/JobRunHistory.js';
import { frameworkFromEnv } from './intelligenceProviderFactory.js';
import { CODEX_OLDER_CLI_FALLBACKS, codexModelForCliAsync } from './codexCapabilities.js';
import { decideSdkVsSubscription, DEFAULT_SAFETY_MARGIN_FRACTION } from '../providers/costAwareRouting.js';
import {
  resolveCodexLaunchModelWithUsage,
  type CodexModelSwapConfig,
} from '../providers/adapters/openai-codex/observability/codexModelSwapPolicy.js';
import { StateManager } from './StateManager.js';
import { buildInjectionTag } from '../types/pipeline.js';
import { sanitizeSenderName, sanitizeTopicName } from '../utils/sanitize.js';
import { getTelegramInboundDir, writePrivateInboundFile, ensurePrivateDir } from '../messaging/shared/telegramInboundFiles.js';
import { SessionBuildContextStore } from './SessionBuildContextStore.js';
import { PendingInjectStore, sweepPendingInjects } from './PendingInjectStore.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { ClaudeBinaryRetainer, resolveRetainerEnabled, type RetainerStatus } from './ClaudeBinaryRetainer.js';
import { placeResumeTranscript } from './claudeResumeTranscript.js';
import { placeCodexMove, placeCodexResumeRollout, type CodexRolloutPlacement } from './codexResumeRollout.js';
import {
  ANTIGRAVITY_CLI_FRAMEWORK,
  CLAUDE_CODE_FRAMEWORK,
  CODEX_CLI_FRAMEWORK,
  resolveFrameworkAlias,
} from './frameworkFacts.js';
import {
  InboundDeliveryBackpressureError,
  InboundDeliveryStore,
  InboundDeliveryStoreUnavailableError,
  loadOrCreateDeliveryHmacKey,
  type DeliveryEvidence,
  type EncryptedDeliveryTransfer,
} from './InboundDeliveryStore.js';
import { SWITCHED_OFF_REASONS, type StageBActivationStatus } from './StageBActivationGate.js';
import { CodexDeliveryObserver, type ComposerObservation } from './CodexDeliveryObserver.js';
import { observeCodexComposerFrame, type CodexComposerFrame } from './CodexComposerAdapter.js';
import { createPhysicalEffectLock } from './PhysicalEffectLock.js';
import { TrackedPhysicalEffectDispatcher } from './TrackedPhysicalEffectDispatcher.js';
import { InjectionSequencer, injectionDelay } from './InjectionSequencer.js';
import { hasEarlierDrainablePrepared, codexInputLine, isPersonsMessage, ownTextInLine, PLACES_KEPT_FOR_PEOPLE, SETTLED_AFTER_MS, TIME_TO_BE_SEEN_MS, type PreparedRowShape } from './preparedDeliveryOrder.js';
import { agentMessageIdIn, closeQueuedAtSwitchOff, EARLIER_SESSION_ROW_GRACE_MS, typeQueuedAtSwitchOff, type WaitingAtSwitchOff } from '../messaging/earlierSessionCloseout.js';
import { CODEX_NEVER_STARTED_GRACE_MS, CODEX_NEVER_STARTED_REFLAG_MS, codexNeverStartedDecision } from './codexNeverStartedPolicy.js';
import { AgeKillBackoff } from './AgeKillBackoff.js';
import { governor, consumeAdmissionToken } from '../monitoring/selfaction/governor.js';
import type { DerivedTarget } from '../monitoring/selfaction/types.js';
import { VetoedKillBackoff, normalizeReasonKey, IDLE_ZOMBIE_ESCALATION_REASONS } from './VetoedKillBackoff.js';
import type { IncidentDedupe } from '../monitoring/IncidentDedupe.js';
import { ensureAgentOwnedMemory, defaultClaudeConfigHome } from './AgentOwnedMemory.js';
import { topicRef } from '../messaging/shared/topicRef.js';
import { redactSpawnError } from './redactSpawnError.js';
import {
  CLAUDE_MCP_TOOL_TIMEOUT_ENV_FLAGS,
  type ThreadlineMcpSpawnWiring,
  type ThreadlineSpawnPlan,
  type ThreadlineSpawnRequest,
} from './threadlineMcpSpawn.js';

/* @self-action-controller: age-kill-backoff */
// Unified self-action backpressure (Increment B, OBSERVE-ONLY): the age-limit
// kill request rides the SelfActionGovernor chokepoint. The handle is minted
// ONCE at module scope (companion §2); in observe mode admit records the
// would-verdict and always allows — behavior is unchanged until the operator
// flips this class to enforce (FD8).
const ageKillGov = governor.for('age-kill-backoff');

/**
 * Unforgeable, module-private authority for one machine-local cleanup path.
 *
 * The serving lease governs shared/cross-machine state; it cannot make a peer
 * clean up a tmux process that physically exists only on this machine. The
 * over-age monitor is the sole minter of this capability, and the termination
 * authority accepts it only with the literal `age-limit` reason. It is omitted
 * from the public terminateSession options so ordinary autonomous callers keep
 * the lease-holder boundary unchanged.
 */
const LOCAL_AGE_LIMIT_REAP_CAPABILITY = Symbol('local-age-limit-reap-capability');
const REROUTED_LIFETIME_REAP_CAPABILITY = Symbol('rerouted-lifetime-reap-capability');

/**
 * Closeout activeness bypass (docs/specs/closeout-activeness-bypass-confirmed-move.md).
 *
 * The SessionReaper's assertion that a liveness-CONFIRMED genuine move justified
 * lifting the two positive-evidence activeness keep-reasons. It carries the
 * evidence the decision rested on so the termination authority can validate the
 * claim instead of trusting a bare boolean.
 */
export interface ConfirmedMoveAssertion {
  /** The session this assertion authorizes — and ONLY this session. Without it
   *  an assertion is a bearer token for ANY local session for its whole TTL: a
   *  caller holding one built for topic A could pass it to terminate(sessionB),
   *  lifting the activeness guards on a correctly-owned busy session while the
   *  audit row named topic A's owner. Round-4 security finding. */
  sessionId: string;
  /** The bound topic, recorded so the audit row answers "which conversation
   *  moved?" without a second lookup. Advisory in the decision; the sessionId
   *  is what binds. */
  topicId: number | null;
  /** The remote owner the ownership record named. */
  ownerMachineId: string;
  /** This machine — the one holding the leftover session. */
  selfMachineId: string;
  /** Epoch ms of the liveness proof that backed the confirmed reading. */
  reachableAt: number;
  /** Epoch ms of the freshest local user message on the bound topic, or null. */
  lastUserMessageAt: number | null;
  /** Confirmations accumulated before the decision (the dwell). */
  dwellTicks: number;
  /** The dwell threshold in force when the decision was made. Carried so the
   *  authority can check `dwellTicks >= requiredConfirmTicks` rather than merely
   *  "some confirmation happened". The THRESHOLD ITSELF remains the reaper's
   *  policy — this is an internal-consistency check, not an independent one. */
  requiredConfirmTicks: number;
  /** Epoch ms after which this assertion is stale and must be refused. */
  expiresAt: number;
}

/**
 * How long a confirmed-move assertion stays valid. A CODE CONSTANT, never config:
 * a safety bound in config is a safety bound an emergency edit can silently remove
 * (the 2026-06-05 load-shed lesson). The reaper builds and consumes the assertion
 * in the same synchronous block, so this is generous by two orders of magnitude —
 * it exists to refuse a delayed or replayed call, not to time normal operation.
 */
export const CONFIRMED_MOVE_ASSERTION_TTL_MS = 30_000;

/**
 * Slack allowed when checking the assertion's expiry against the authority's OWN
 * ceiling. The reaper stamps `expiresAt` from its injected clock and the authority
 * validates against `Date.now()`; in production these are the same clock, but a
 * few milliseconds pass between the stamp and the check. Small by design: this is
 * an allowance for the check-to-kill gap, NOT a second TTL.
 */
export const CONFIRMED_MOVE_CLOCK_SKEW_ALLOWANCE_MS = 2_000;

/**
 * Maximum age of the LIVENESS PROOF the assertion rests on, checked against the
 * authority's own clock. The TTL above bounds only the reaper→authority hop; it
 * says nothing about how old the evidence ITSELF is, and `lastUserMessageAt <=
 * reachableAt` compares two caller-supplied values, so an arbitrarily old (or
 * future) `reachableAt` would satisfy every other check — the same
 * caller-vs-caller pattern already withdrawn for identity and for the expiry.
 *
 * Derived from the closeout liveness snapshot's own staleness bound (2x the
 * refresh cadence, ~4 min at the default 120s tick) plus margin, and kept a CODE
 * CONSTANT for the same reason as the TTL: loosening a safety bound must not be
 * config-reachable. The failure it closes: the owner machine dies inside the
 * staleness window, and the closeout kills the LAST live session for the topic
 * on evidence that was already stale.
 */
export const MAX_LIVENESS_EVIDENCE_AGE_MS = 300_000;

/** Machine ids are written verbatim into the world-readable reap-log and
 *  rendered by GET /sessions/reap-log; `ownerMachineId` originates from the
 *  peer-influenced mesh ownership registry. Clamp shape and length at the
 *  authority rather than trusting the registry. */
const MACHINE_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

/** Why a confirmed-move assertion was refused — named, never a bare false. */
export type ConfirmedMoveAssertionRefusal =
  | 'malformed'
  | 'local-identity-unknown'
  | 'self-identity-mismatch'
  | 'self-is-owner'
  | 'user-message-newer-than-liveness'
  | 'dwell-below-threshold'
  | 'expired'
  | 'ttl-exceeds-ceiling'
  | 'session-mismatch'
  | 'liveness-proof-in-future'
  | 'liveness-proof-stale';

/**
 * Validate a confirmed-move assertion at the termination authority.
 *
 * This authority cannot query the ownership registry or topic-message state —
 * importing those onto the kill path is coupling this deliberately avoids. What it
 * CAN do is check the assertion against TRUSTED LOCAL IDENTITY, check that it is
 * well-formed and internally consistent with the preconditions it claims, and check
 * that it is fresh. Every failure returns a NAMED reason and denies the bypass
 * (fail toward NOT killing).
 *
 * The identity checks are load-bearing, and they must compare against
 * `actualLocalMachineId` rather than against the assertion's own fields. An earlier
 * draft checked only `ownerMachineId !== selfMachineId` — both caller-supplied — and
 * claimed that made a self-owned bypass "structurally impossible". It did not: a
 * caller on the owner machine could pass `{ owner: 'other', self: 'not-this-machine' }`
 * and satisfy it. Comparing both fields against the machine's own identity is what
 * actually closes that hole; an unknown local identity fails CLOSED.
 */
export function validateConfirmedMoveAssertion(
  assertion: unknown,
  nowMs: number,
  actualLocalMachineId: string | null,
  /** The session this call is about to terminate. An assertion that does not
   *  name THIS session is refused — it authorizes one kill, not any kill. */
  targetSessionId?: string,
): { ok: true; assertion: ConfirmedMoveAssertion } | { ok: false; refusal: ConfirmedMoveAssertionRefusal } {
  if (typeof assertion !== 'object' || assertion === null) return { ok: false, refusal: 'malformed' };
  const a = assertion as Partial<ConfirmedMoveAssertion>;
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (typeof a.sessionId !== 'string' || a.sessionId.length === 0) return { ok: false, refusal: 'malformed' };
  if (!(a.topicId === null || finite(a.topicId))) return { ok: false, refusal: 'malformed' };
  // Shape-clamped, not merely non-empty: these strings land verbatim in a
  // world-readable log and come from a peer-influenced registry.
  if (typeof a.ownerMachineId !== 'string' || !MACHINE_ID_PATTERN.test(a.ownerMachineId)) return { ok: false, refusal: 'malformed' };
  if (typeof a.selfMachineId !== 'string' || !MACHINE_ID_PATTERN.test(a.selfMachineId)) return { ok: false, refusal: 'malformed' };
  if (!finite(a.reachableAt) || !finite(a.dwellTicks) || !finite(a.expiresAt)) return { ok: false, refusal: 'malformed' };
  if (!finite(a.requiredConfirmTicks) || a.requiredConfirmTicks < 1) return { ok: false, refusal: 'malformed' };
  if (!(a.lastUserMessageAt === null || finite(a.lastUserMessageAt))) return { ok: false, refusal: 'malformed' };
  // Trusted-identity checks. Without a known local identity there is nothing to
  // compare against, so the bypass is refused rather than granted on self-report.
  if (typeof actualLocalMachineId !== 'string' || actualLocalMachineId.length === 0) {
    return { ok: false, refusal: 'local-identity-unknown' };
  }
  if (a.selfMachineId !== actualLocalMachineId) return { ok: false, refusal: 'self-identity-mismatch' };
  // A machine may never bypass on evidence naming IT as the owner.
  if (a.ownerMachineId === actualLocalMachineId) return { ok: false, refusal: 'self-is-owner' };
  // The freshest-interaction invariant, re-checked here rather than trusted.
  if (a.lastUserMessageAt !== null && a.lastUserMessageAt > a.reachableAt) {
    return { ok: false, refusal: 'user-message-newer-than-liveness' };
  }
  if (a.dwellTicks < a.requiredConfirmTicks) return { ok: false, refusal: 'dwell-below-threshold' };
  if (nowMs > a.expiresAt) return { ok: false, refusal: 'expired' };
  // The window must be bounded in BOTH directions (round-4 cross-model finding).
  // Checking only `now <= expiresAt` enforces nothing: a caller that stamps an
  // expiry a year out passes forever, so the TTL was a documented intention
  // rather than an enforced bound. The authority owns the ceiling — the caller
  // supplies the expiry, so the caller cannot be the one who bounds it. A small
  // clock-skew allowance keeps an honest reaper from being refused when the two
  // clocks disagree by milliseconds.
  if (a.expiresAt > nowMs + CONFIRMED_MOVE_ASSERTION_TTL_MS + CONFIRMED_MOVE_CLOCK_SKEW_ALLOWANCE_MS) {
    return { ok: false, refusal: 'ttl-exceeds-ceiling' };
  }
  // The EVIDENCE's own age, anchored to the authority's clock. Without this the
  // freshest-interaction check is caller-field vs caller-field and an old or
  // future `reachableAt` makes it vacuous.
  if (a.reachableAt > nowMs + CONFIRMED_MOVE_CLOCK_SKEW_ALLOWANCE_MS) {
    return { ok: false, refusal: 'liveness-proof-in-future' };
  }
  if (nowMs - a.reachableAt > MAX_LIVENESS_EVIDENCE_AGE_MS) {
    return { ok: false, refusal: 'liveness-proof-stale' };
  }
  // The assertion authorizes ONE session. A caller that supplies no target gets
  // no bypass — the binding is not optional in effect, only in signature.
  if (typeof targetSessionId !== 'string' || a.sessionId !== targetSessionId) {
    return { ok: false, refusal: 'session-mismatch' };
  }
  return { ok: true, assertion: a as ConfirmedMoveAssertion };
}

/** The canonical target derivation for the age-kill controller (companion §1):
 *  instar session ids are stable per topic across respawns, so the session id
 *  IS the recurrence identity — a stable key, never a per-incarnation pid. */
export function deriveTargetKey(sessionId: string): DerivedTarget {
  return { key: `session:${sessionId}`, classId: 'session', keyIsVolatile: false };
}

/** Absolute maximum session duration (4 hours) — safety net for sessions without explicit timeout */
/** Sessions younger than this get their pane tail sampled each monitor tick
 *  so a self-exit during startup leaves evidence (see `startupTails`). */
const STARTUP_TAIL_WINDOW_MS = 120_000;
/** How long a rerouted session must keep showing the expired-login frame before
 *  the monitor ends it (one frame alone never ends a session). */
const LOGIN_EXPIRED_DWELL_MS = 60_000;
/** Leading whitespace and rule/box characters skipped before an injection marker is taken (CMT-2795). */
const INJECTION_MARKER_LEADING_NOISE = /^[\s━─═┃│▔▁-]+/u;
/** Finished delivery records are removed in small passes: this many at most before the first look, then one an hour. */
const DELIVERY_CLEANUP_START_PASSES = 200;
const DELIVERY_CLEANUP_EVERY_MS = 60 * 60 * 1000;
export { EARLIER_SESSION_ROW_GRACE_MS };
export { CODEX_NEVER_STARTED_GRACE_MS, CODEX_NEVER_STARTED_REFLAG_MS, CODEX_NEVER_STARTED_MAX_RESTARTS } from './codexNeverStartedPolicy.js';
/** The two questions about a still screen in an unknown wording (stale-process-login-expired D7). */
export interface LoginLineCheck {
  saysSignedOut: (line: string) => Promise<boolean>;
  /** Names the refused login (account and credential version) stored under this folder, or null when it is not refused or
   *  not known. `currentOnly` starts no new test: it answers only from a refusal that still holds for what is stored now. */
  storedLoginRefusal: (configHome: string, currentOnly?: boolean) => Promise<string | null>;
}
/** Interactive sessions: how often the live tail is checked for the expired-login frame
 *  (cheaper than every 5 s tick; well inside the ~1 minute recovery budget). */
const INTERACTIVE_LOGIN_CHECK_INTERVAL_MS = 20_000;
/** Interactive sessions: a session still at the screen after a recovery attempt is offered
 *  again only after this long (the recovery owns its own per-session cooldown too). */
const INTERACTIVE_LOGIN_REPORT_RETRY_MS = 10 * 60_000;
/** Codex sessions (codex-device-limit-tripwire §2 B): a sign-in-looking live tail held this long
 *  asks the quota poller for ONE fresh read of the session's account. A trigger, never a verdict. */
const CODEX_SIGNIN_TRIGGER_DWELL_MS = 60_000;
/** At most one read request per Codex session per this window. */
const CODEX_SIGNIN_TRIGGER_RETRY_MS = 10 * 60_000;
/** After a request found the account working, the same tail text asks again only after this. */
const CODEX_SIGNIN_TRIGGER_QUIET_MS = 60 * 60_000;
/** Broad, recall-oriented: it only decides WHEN to look, never what is true. */
const CODEX_SIGNIN_TRIGGER_RE = /device|limit|log ?in|sign ?in|signed out|logged out/i;
/** Prepended to a topic bootstrap when its earlier conversation could not be reopened (spec §3.1, P24 in-band disclosure). */
export const RESUME_REOPEN_FAILED_NOTE =
  'Note: your earlier conversation in this topic could not be reopened, so you only have the recent topic messages below.';
/** Lines captured per startup-tail sample — enough to show a menu/banner/error,
 *  small enough to be a negligible per-tick cost. */
const STARTUP_TAIL_LINES = 15;
/** Rows of history one shared pane read brings; every reader in the monitor beat wants this many or fewer. */
const PANE_READ_ROWS = 80;
/** Sessions per shared read. tmux takes 16 KB of
 *  command (a session needs about 200 characters), allow 8 MiB for the result including full multibyte rows. */
const PANES_PER_READ = 20;

const DEFAULT_MAX_DURATION_MINUTES = 240;

/** Age-gate transcript-activity window (ms). A session whose framework transcript
 *  (JSONL) was modified within this window is treated as actively producing work
 *  — the same "defer the kill" treatment a live child process gets — even when
 *  its tmux pane shows an idle-looking prompt and it has no non-baseline child
 *  process. This closes the age-kill blind spot to MCP/tool work (Playwright and
 *  other MCP servers run OUT of the pane's process tree; bash tool calls are
 *  short-lived), which terminal-killed an actively-working session on 2026-06-13.
 *  Claude Code appends to the JSONL on every turn/tool event, so a recent mtime
 *  is ground-truth liveness independent of the pane. 2 min comfortably covers the
 *  gap between tool calls; over-deferring a just-finished session for up to one
 *  window is harmless (the idle-detection block below still reaps it later). */
const AGE_GATE_TRANSCRIPT_ACTIVE_MS = 120_000;

/** How long after the age gate last SAW an over-age session working it still
 *  counts that session as working. Each age-gate verdict is one sample taken
 *  every few seconds, and every probe has a blind moment: a coordinator that
 *  waits on background watch loops is, for a few seconds after a watch ends,
 *  mid-turn with no child process — and on 2026-09-29 its transcript probe was
 *  keyed to a stale Claude session id and read nothing. One such sample
 *  terminal-killed the Instar 2.0 coordinating session (920m, topic 52075)
 *  two seconds after its last transcript write; its background watch (a live
 *  child process) had ended about ten seconds earlier. The memory only renews
 *  on a sample that reads working from the three existing probes, so a
 *  session with no real work is age-killed this long after its last one. */
const AGE_GATE_RECENT_WORK_MS = 10 * 60_000;

/**
 * Pure age-gate idle decision — extracted so the exact 2026-06-13 incident can be
 * reproduced at the decision boundary (Bug-Fix Evidence Bar). A session past its
 * age limit is "truly idle" — and thus age-kill-eligible — ONLY when ALL THREE
 * hold: its pane shows an idle prompt, it has no non-baseline child process, and
 * its framework transcript is not recently active. Any ONE positive activity
 * signal (a live child process OR a growing transcript) defers the kill. The
 * transcript term is the fix: it closes the blind spot to MCP/tool work that runs
 * OUT of the pane's process tree. The incident inputs
 * (idleAtPrompt=true, hasActiveProcs=false, transcriptActive=true) return
 * `false` ⇒ DEFERRED, not killed — which the pre-fix two-signal decision got wrong.
 * `recentlySeenWorking` (the gate saw the session working within
 * AGE_GATE_RECENT_WORK_MS) also defers, so one blind sample cannot kill it.
 */
export function isAgeGateTrulyIdle(
  idleAtPrompt: boolean,
  hasActiveProcs: boolean,
  transcriptActive: boolean,
  recentlySeenWorking = false,
): boolean {
  return idleAtPrompt && !hasActiveProcs && !transcriptActive && !recentlySeenWorking;
}

/** Minutes of idle-at-prompt before a non-protected session is killed */
const IDLE_PROMPT_KILL_MINUTES = 15;

/** Minutes of idle-at-prompt before a session bound to a live messaging topic is killed.
 *  Topic-bound sessions are *waiting* for the user — idle is healthy.
 *  Default 4h (240m): conservative balance between "conversational pauses through a
 *  workday don't trigger respawn" and "memory/connection pressure from sessions held
 *  indefinitely". Each held session retains a Claude TUI process (~200-500MB RSS)
 *  and an Anthropic connection — multi-topic agents on smaller hosts could feel a
 *  longer default. Operators with always-on conversations can override via
 *  `idlePromptKillMinutesBoundToTopic` in config. */
const IDLE_PROMPT_KILL_MINUTES_BOUND_TO_TOPIC = 240;

/** Fallback constants — used when config values are not set */
const FALLBACK_MAX_DURATION_MINUTES = DEFAULT_MAX_DURATION_MINUTES;
const FALLBACK_IDLE_PROMPT_KILL_MINUTES = IDLE_PROMPT_KILL_MINUTES;
const FALLBACK_IDLE_PROMPT_KILL_MINUTES_BOUND_TO_TOPIC = IDLE_PROMPT_KILL_MINUTES_BOUND_TO_TOPIC;

/** Patterns that indicate Claude is sitting at its idle prompt (not actively working).
 *  Exported for ModelSwapService (§5.3 of FABLE-MODEL-ESCALATION-SPEC) — the
 *  mid-session swap must verify prompt-ready idleness from the same source of
 *  truth the monitor loop uses, not a parallel copy that can drift. */
export const IDLE_PROMPT_PATTERNS = [
  'bypass permissions on',
  'shift+tab to cycle',
  'auto-accept edits',
  // The bare prompt character at end of output (after stripping ANSI)
];

/**
 * Patterns in terminal output that indicate an API or tool error caused the session to stop.
 * When detected at the idle prompt, we nudge the session to continue instead of killing it.
 */
export const TERMINAL_ERROR_PATTERNS = [
  'API Error:',
  'invalid_request_error',
  'Could not process',
  'overloaded_error',
  'rate_limit_error',
  'Request timed out',
  'Internal server error',
  'ServiceUnavailable',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'fetch failed',
];

/** Runaway cap: max error-nudges per session across its whole lifetime, regardless of
 *  per-episode re-arming. A session that flaps error→nudge→error this many times has a
 *  persistent problem (not a transient API blip) and should fall through to zombie-kill
 *  rather than be nudged forever. Generous enough that a long autonomous run with
 *  genuinely-transient errors never hits it. */
const MAX_ERROR_NUDGES_PER_SESSION = 50;

/** Full process-table reads (`ps -eo pid,ppid,command`) on a busy host can pass
 *  node's 1 MiB default buffer; the call then fails with ENOBUFS and every probe
 *  falls back to "assume active", so idle sessions are never reaped or drained. */
const PS_TABLE_MAX_BUFFER = 32 * 1024 * 1024;

/** What every whole-table `ps` reads. A probe that needs no processor time gets the same rows without it,
 *  so a pass over the sessions blocks for one `ps`, not one per question. */
const PS_TABLE_COLUMNS = 'pid,ppid,time,command';

/**
 * Pure gate for the post-API-error nudge (the 2026-05-29 re-arm fix). A session is
 * nudged only when it has NOT already been nudged in the CURRENT idle episode
 * (`armedThisEpisode` false) AND it is under the lifetime runaway cap. The episode
 * flag is cleared on recovery, so a long-running session that hits a SECOND transient
 * API error is nudged again — fixing the prior once-per-session-forever strand.
 * Exported so the decision boundary is unit-testable without driving the tmux loop.
 */
export function shouldErrorNudge(armedThisEpisode: boolean, totalNudges: number, max: number = MAX_ERROR_NUDGES_PER_SESSION): boolean {
  return !armedThisEpisode && totalNudges < max;
}

/**
 * Parse a `ps -o time` accumulated-CPU-time string to seconds. Handles the
 * formats ps emits across platforms: `MM:SS`, `MM:SS.ss`, `HH:MM:SS`, and the
 * day-prefixed `DD-HH:MM:SS` (Linux/BSD). Returns 0 on anything unparseable —
 * used as a CPU-progress delta signal, so a bad sample just reads as no growth.
 * Exported for unit tests.
 */
export function parseProcTimeToSeconds(raw: string): number {
  if (!raw) return 0;
  let rest = raw.trim();
  let days = 0;
  // Optional leading "DD-" day count (only when it looks like `<digits>-`).
  const dashMatch = /^(\d+)-(.+)$/.exec(rest);
  if (dashMatch) {
    days = parseInt(dashMatch[1], 10) || 0;
    rest = dashMatch[2];
  }
  const parts = rest.split(':');
  let seconds = 0;
  for (const part of parts) {
    const n = parseFloat(part);
    if (Number.isNaN(n)) return 0;
    seconds = seconds * 60 + n; // sexagesimal accumulate: [HH,MM,SS] → HH*3600+MM*60+SS
  }
  return days * 86400 + seconds;
}

/**
 * Process names that are always running in a Claude Code session (MCP servers, etc.)
 * These do NOT indicate activity — they're background infrastructure.
 */

/** Sanitize a string for use as part of a tmux session name. */
/**
 * messages-reach-renamed-sessions §E (pure): see SessionManager.tmuxNameFor.
 */
export function chooseTmuxName(
  sanitized: string,
  projectBase: string,
  records: ReadonlyArray<Pick<Session, 'tmuxSession' | 'status' | 'name' | 'telegramTopicId' | 'jobSlug'>>,
  role: { topicId?: number; jobSlug?: string },
): string {
  const p = `${projectBase}-`;
  const strip = (n: string) => (n.startsWith(p) ? n.slice(p.length) : n);
  const sameRole = (r: Pick<Session, 'name' | 'telegramTopicId' | 'jobSlug'>) => {
    // A record with no topic and no job is not a competing role. When its stored name is
    // this name, it is the same session line (e.g. started without a topic, respawned for one).
    // The record stores the raw name; compare it in the same sanitized form the spawn paths use.
    const norm = (n: string) => strip(String(n ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40));
    if (r.telegramTopicId === undefined && !r.jobSlug && norm(r.name) === norm(sanitized)) return true;
    if (role.topicId !== undefined) return r.telegramTopicId === role.topicId;
    if (role.jobSlug) return r.jobSlug === role.jobSlug;
    return r.telegramTopicId === undefined && !r.jobSlug && strip(r.name) === strip(sanitized);
  };
  const heldByOtherRole = (name: string) => records.some((r) => r.tmuxSession === name && !sameRole(r));
  const legacy = `${p}${sanitized}`;
  if (sanitized.startsWith(p)) {
    if (records.some((r) => r.tmuxSession === legacy && r.status === 'running')) return legacy;
    if (!heldByOtherRole(sanitized)) return sanitized;
    if (!heldByOtherRole(legacy)) return legacy;
  } else if (!heldByOtherRole(legacy)) {
    return legacy;
  }
  // Both natural names belong to other roles: take the first free numbered form, so
  // two roles never share one tmux name in either direction.
  for (let n = 2; n < 100; n++) {
    const candidate = `${legacy}-${n}`;
    if (!heldByOtherRole(candidate)) return candidate;
  }
  return `${legacy}-${Date.now()}`;
}

/** The form an interactive session's name takes from a conversation's name. */
function sanitizeTopicSessionName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

function sanitizeSessionName(name: string): string {
  const sanitized = name.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return sanitized || 'session';
}

export interface SessionManagerEvents {
  sessionComplete: [session: Session];
  /**
   * Emitted when a session goes idle after a server-side throttle ("Server is
   * temporarily limiting requests · not your usage limit") rather than a
   * generic API error. The RateLimitSentinel owns recovery from here — the
   * immediate single-nudge is deliberately skipped for this case.
   */
  rateLimitedAtIdle: [sessionName: string];
  telegramInboundConfirmed: [identity: TelegramInboundIdentity];
  inboundDeliveryNotice: [notice: import('./InboundDeliveryStore.js').InboundDeliveryNotice];
  codexObserverSustainedFailure: [episode: { episodeId: string; nextAttemptAt: number }];
}

class StageBInactiveError extends Error {}

/** One session as `readPanesTogether` saw it; `null` = too old by now, read it on its own. */
interface PaneRead { id?: string; cwd: string; panePid: () => string | null; rows: (lines: number) => string | null }

/**
 * Tri-state outcome of a hot-path tmux call (tmux-event-loop-resilience §A).
 * Modeled on SessionLivenessOracle.classify: `success` and `definitely-absent`
 * are the ONLY positive signals; everything else (timeout, server-unreachable,
 * unknown error) is `indeterminate` — and a destructive action keyed on a tmux
 * read must treat `indeterminate` as KEEP (never reap). A timeout becomes
 * `indeterminate`, NEVER `definitely-absent`.
 */
type TmuxOutcome =
  | { state: 'success'; stdout: string }
  | { state: 'definitely-absent'; reason: string }
  | { state: 'indeterminate'; reason: string };

/** Options threaded from server boot — the resolved (A)/(C) gate wiring.
 *  All optional so the (40+) existing 2-arg constructor callers (and every
 *  off-path/test caller) keep today's behavior byte-for-byte: tmuxAsyncEnabled
 *  defaults false ⇒ the legacy sync hot path runs unchanged. */
export interface SessionManagerOptions {
  frameworkDefaultModels?: () => SessionManagerConfig['frameworkDefaultModels'];
  /** Resolved once at boot. Absence/inactive preserves the legacy injection path byte-for-byte. */
  stageBActivation?: StageBActivationStatus;
  localMachineId?: () => string;
  /** Skill-learning sentinel slice 0 (decision 18): the machine id from the
   *  machine identity loader (`.instar/machine/identity.json`), exported to every
   *  spawned session as `INSTAR_MACHINE_ID` beside `INSTAR_SESSION_NAME` so the
   *  skill-usage telemetry hook attributes rows per machine. A GETTER because
   *  the identity resolves after SessionManager construction at server boot.
   *  Absent, null/undefined, throwing, or an id outside `^[\w-]{1,64}$` ⇒ the
   *  export is OMITTED (never a blank value). Distinct from `localMachineId`,
   *  whose production fallback is the hostname — a hostname is not an identity. */
  machineId?: () => string | null | undefined;
  ownerEpochForConversation?: (conversationId: string) => number;
  /** Exact rollout resolver. Production derives it from the incarnation-bound
   * session id; tests may supply an isolated captured rollout fixture. */
  codexRolloutPathForSession?: (session: Session) => string | null;
  /** Test seam proving the production writer's verified-open failure keeps
   * Stage B typed-dark. Production always uses InboundDeliveryStore.open. */
  openInboundDeliveryStoreForTesting?: (stateDir: string) => InboundDeliveryStore;
  inboundDeliveryStoreOptions?: import('./InboundDeliveryStore.js').InboundDeliveryStoreOptions;
  /** Independently dark recovery authority composition status. */
  stageCRecoveryEnabled?: boolean;
  /** (A) — when true, monitorTick drives the bounded async tmux hot-path twins
   *  and isSessionAliveAsync returns tri-state. Resolved server-side via
   *  monitoring.tmuxResilience.asyncHotPath.enabled: on unless it is false. */
  tmuxAsyncEnabled?: boolean;
  /** (C) latency feed — the async wrapper reports each call's duration+outcome.
   *  Optional-chained, so (A) can land before the (C) guard is wired. */
  degradedTmuxGuard?: DegradedTmuxGuard;
  /** Per-call SIGKILL-bounded timeout for the async wrapper (ms). Server boot
   *  threads monitoring.tmuxResilience.asyncHotPath.timeoutMs; absent ⇒ 9000. */
  tmuxCallTimeoutMs?: number;
  /** Max concurrent in-flight hot-path tmux calls before fail-closed-to-keep.
   *  Server boot threads monitoring.tmuxResilience.asyncHotPath.maxInFlight;
   *  absent ⇒ TMUX_MAX_INFLIGHT_DEFAULT (8). */
  tmuxMaxInFlight?: number;
  /** DARK-FLAGGED: when true, the idle-monitor gates the `rateLimitedAtIdle` emit
   *  behind the SAME settle discipline the SessionWatchdog already uses (a throttle
   *  must be present AND the pane byte-identical across polls before handing to
   *  recovery), instead of firing on a single glance. Strictly more conservative —
   *  can only emit LESS often. Resolved server-side via
   *  resolveDevAgentGate(monitoring.idleThrottleSettleGate.enabled). Absent ⇒ legacy
   *  immediate emit, unchanged. */
  idleThrottleSettleGate?: boolean;
  /** Idle-zombie veto-backoff ledger (session-respawn-thrash Fix A). Resolved
   *  at server boot, on unless monitoring.idleKillVetoBackoff.enabled is false.
   *  DISABLED CONTRACT (C1): when `enabled !== true` the `idleKillBackoff` ledger
   *  is never constructed and never consulted — the idle-zombie branch falls
   *  through to its exact prior per-tick behavior. `cooldownMs: 0` is
   *  enabled-but-no-cooldown (R4-5), NOT a disable. */
  idleKillVetoBackoff?: { enabled: boolean; cooldownMs: number; escalateAfterEpisodes: number };
  /** Coordinator/mesh identity machine id for the per-machine
   *  SessionBuildContextStore re-key (standby-write-reconciliation §3.3).
   *  A GETTER because the mesh identity resolves after SessionManager
   *  construction at server boot. Absent/null ⇒ the literal 'local'. */
  buildContextMachineId?: () => string | null;
  /** Birth-time capability handoff. The trusted terminate closure is delivered
   *  while this manager is constructed; no later public getter or binder exists. */
  bindTerminateAuthority?: (authority: SessionTerminateAuthority) => void;
  /** Test-only birth-time observation seam for the maintenance workflow. The
   *  authority-bearing tick itself remains a JS-private method and never appears
   *  on a live manager's runtime prototype. Production boot does not request it. */
  bindMaintenanceTickForTesting?: (tick: () => Promise<void>) => void;
}

export interface SessionTerminateAuthorityOptions {
  finalStatus?: 'completed' | 'killed';
  disposition?: 'terminal' | 'recovery-bounce';
  origin?: 'operator' | 'autonomous';
  via?: string;
  knownDead?: boolean;
  bypassRecoveryFlag?: boolean;
  bypassActiveProcessKeep?: boolean;
  /** Lifts ONLY `active-project`: the SessionReaper while memory is critically short. */
  bypassActiveProjectKeep?: boolean;
  bypassRecentUserMessageForConfirmedMove?: boolean;
  /**
   * The DRAINED close of a duplicate-session stand-down
   * (docs/specs/duplicate-session-standdown.md §Drained-close). A CLAIM, not an
   * authorization: this authority independently confirms the session really is a
   * DRAINED stand-down against its own registry probe, and then applies its OWN
   * frozen bypass list. The caller never supplies a reason set — a caller-supplied
   * bypass set would be exactly the blanket activeness bypass round-4 review
   * rejected, wearing a different name.
   */
  standDownDrainedClose?: boolean;
  /** Trusted SessionReaper assertion after ownership/liveness/dwell clears. */
  localPostTransferCloseout?: boolean;
  /**
   * Trusted assertion from the topic-transfer drain (SessionDrainRunner): this
   * close retires the local copy of a topic that is moving to another machine.
   * Lifts the `standing-session` keep (a standing coordinator must not stay
   * live on both machines), the `recent-user-message` keep (the conversation
   * continues on the target, so the user's latest message is no reason to keep
   * this copy), and the lease-holder gate (the owner closing its OWN copy on a
   * fenced drain order — the old owner is usually not the lease holder). Every
   * other keep-guard is still re-checked; a refusal aborts the transfer.
   */
  topicTransferClose?: boolean;
  workEvidence?: string[];
}

export type SessionTerminateAuthority = (
  sessionId: string,
  reason: string,
  opts?: SessionTerminateAuthorityOptions,
) => Promise<{ terminated: boolean; skipped?: string }>;

/** The late verdict of a `queued-busy` injection — see `watchQueuedInjection`. */
export type InjectionSettlement = 'submitted' | 'stuck' | 'ceiling' | 'session-gone';

/** The observed outcome of a confirmed paste — see `injectPasteNotificationObserved`. */
export type InjectionConfirmation =
  | { state: 'submitted' }
  | { state: 'stuck' }
  | { state: 'queued-busy'; settle: () => Promise<InjectionSettlement> };

/**
 * The claude-code confinement adapter's permission + environment half, shared by the headless and
 * the rerouted-interactive lanes so the two can never drift (spec "Shared adapter"): drop
 * `--dangerously-skip-permissions`, add the confined permission args (before `-p` when present),
 * assert both, and start the CLI from an empty environment plus an allowlist (`env -i`).
 * Returns the tmux `-e` flags for the attempt temp directory.
 */
/** Skill-learning slice 0 (decision 18): the shape a machine id must have before it is exported. */
const TELEMETRY_MACHINE_ID_RE = /^[\w-]{1,64}$/;

export function applyClaudeConfinement(argv: string[], confinement: { tmpDir: string }, ids: { sessionId: string; tmuxSession: string; machineId?: string | null }, configDir: string | undefined): string[] {
  const envFlags = ['-e', `CLAUDE_CODE_TMPDIR=${confinement.tmpDir}`, '-e', `TMPDIR=${confinement.tmpDir}`];
  const dangerous = argv.indexOf('--dangerously-skip-permissions');
  if (dangerous >= 0) argv.splice(dangerous, 1);
  const dashP = argv.indexOf('-p');
  argv.splice(dashP > 0 ? dashP : argv.length, 0, ...CLAUDE_CONFINED_PERMISSION_ARGS);
  if (argv.includes('--dangerously-skip-permissions') || !argv.includes('dontAsk')) {
    throw new Error('confinement-adapter-missing: the confined permission mode was not applied');
  }
  // Start the confined CLI from an EMPTY environment plus an allowlist (`env -i`): nothing the
  // tmux server or this process carries (credentials under any name) reaches the session.
  const allow: Record<string, string | undefined> = {
    PATH: process.env.PATH, HOME: process.env.HOME, USER: process.env.USER, LOGNAME: process.env.LOGNAME, SHELL: process.env.SHELL,
    LANG: process.env.LANG, LC_ALL: process.env.LC_ALL, TERM: process.env.TERM ?? 'xterm-256color',
    CLAUDE_CONFIG_DIR: configDir,
    CLAUDE_CODE_TMPDIR: confinement.tmpDir, TMPDIR: confinement.tmpDir,
    INSTAR_SESSION_ID: ids.sessionId, INSTAR_SESSION_NAME: ids.tmuxSession,
    // Telemetry attribution (skill-learning slice 0): the validated machine id, when known.
    // A confined spawn never carries a topic (cwd-confined spawns refuse `topicId`).
    INSTAR_MACHINE_ID: ids.machineId ?? undefined,
  };
  const pairs = Object.entries(allow).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '' && !isCredentialEnvName(e[0])).map(([k, v]) => `${k}=${v}`);
  argv.unshift('/usr/bin/env', '-i', ...pairs);
  return envFlags;
}

/**
 * Tool confinement without an OS sandbox (job-cost-reduction §5.6.2, triage sessions): drop
 * `--dangerously-skip-permissions`, add the confined permission form with `--tools <list>` (before
 * `-p` when present), and assert it. The caller also passes `--allowedTools <list>` (so `dontAsk`
 * permits exactly those tools) and `--strict-mcp-config --mcp-config {}` (no MCP servers load).
 * Throws when the mode was not applied, so a spawn can never silently run with full permissions.
 */
export function applyClaudeToolConfinement(argv: string[], tools: string[]): void {
  if (tools.length === 0 || tools.some((t) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(t))) {
    throw new Error('confined-tools-invalid: tool names must be plain identifiers');
  }
  const form: string[] = [...CLAUDE_CONFINED_PERMISSION_ARGS];
  const toolsAt = form.indexOf('--tools');
  form[toolsAt + 1] = tools.join(',');
  let dangerous = argv.indexOf('--dangerously-skip-permissions');
  while (dangerous >= 0) { argv.splice(dangerous, 1); dangerous = argv.indexOf('--dangerously-skip-permissions'); }
  const dashP = argv.indexOf('-p');
  argv.splice(dashP > 0 ? dashP : argv.length, 0, ...form);
  const at = argv.indexOf('--tools');
  if (argv.includes('--dangerously-skip-permissions') || !argv.includes('dontAsk') || at < 0 || argv[at + 1] !== tools.join(',')
    || !argv.includes('--strict-mcp-config')) {
    throw new Error('confined-tools-adapter-missing: the confined permission mode was not applied');
  }
}

/** EVO-008 §3b: the fixed first line of every confined prompt (never a control character). */
export const CONFINED_PROMPT_LEAD = 'Instructions follow.';

/**
 * EVO-008 §4: the whole confinement contract, checked on the FINAL argv just before launch:
 * no bypass flag; `--permission-mode dontAsk`; `--tools` and `--allowedTools` equal the list;
 * `--no-chrome`; `--strict-mcp-config`; exactly one `--mcp-config`, the empty server map.
 * Throws `confined-tools-adapter-missing` so a spawn never runs (or records) a confinement
 * that a later argv change undid.
 */
export function assertClaudeConfinementContract(argv: string[], tools: string[]): void {
  const list = tools.join(',');
  const valueAfter = (flag: string): string | undefined => {
    const at = argv.indexOf(flag);
    return at >= 0 ? argv[at + 1] : undefined;
  };
  const mcpConfigs = argv.reduce<string[]>((acc, a, i) => (a === '--mcp-config' ? [...acc, argv[i + 1] ?? ''] : acc), []);
  let emptyMcp = false;
  if (mcpConfigs.length === 1) {
    try {
      const parsed = JSON.parse(mcpConfigs[0]) as { mcpServers?: Record<string, unknown> };
      emptyMcp = !!parsed && typeof parsed.mcpServers === 'object' && parsed.mcpServers !== null
        && Object.keys(parsed.mcpServers).length === 0 && Object.keys(parsed).length === 1;
    } catch { emptyMcp = false; }
  }
  const ok = !argv.includes('--dangerously-skip-permissions')
    && valueAfter('--permission-mode') === 'dontAsk'
    && valueAfter('--tools') === list
    && valueAfter('--allowedTools') === list
    && argv.includes('--no-chrome')
    && argv.includes('--strict-mcp-config')
    && emptyMcp;
  if (!ok) throw new Error('confined-tools-adapter-missing: the confined launch form was not intact on the final argv');
}

interface MemorySessionPlan {
  audience: MemoryAudience;
  placeKey: string | null;
  dropResume: boolean;
  scopeDir: string | null;
  settingsPath: string | null;
}

/** A session that must run inside the boundary cannot, here. Never run it unprotected. */
export class MemoryPrivacyUnavailableError extends Error {
  constructor(framework: string) {
    super(`memory-privacy-unavailable: no working sandbox for ${framework}`);
    this.name = 'MemoryPrivacyUnavailableError';
  }
}

/**
 * A session another agent's message started without a place of its own (a cold or drained
 * A2A spawn, or a warm A2A worker). It has owner reach (memory-privacy-agent-places §3).
 */
/** The scoped-session predicate, from the wiring and the configured framework only. */
export function scopedSessionsReadyFor(wiring: { sandboxReady(): boolean } | null | undefined, configFramework: string | undefined): boolean {
  return scopedSessionBlocker(wiring, configFramework) === null;
}

function scopedSessionBlocker(wiring: { sandboxReady(): boolean } | null | undefined, configFramework: string | undefined): 'framework' | 'probe' | null {
  const framework = resolveInteractiveFramework({ perCall: undefined, configFramework: configFramework as never, envFramework: frameworkFromEnv() });
  if (framework !== 'claude-code') return 'framework';
  return wiring?.sandboxReady() ? null : 'probe';
}

export function isUnplacedPeerOriginSession(session: Pick<Session, 'triggeredBy' | 'tmuxSession' | 'name' | 'memoryScopeDir'>): boolean {
  if (session.memoryScopeDir) return false;
  if (session.triggeredBy === 'spawn-request' || session.triggeredBy === 'spawn-request-drain') return true;
  const name = session.tmuxSession || session.name || '';
  return name.includes('msg-warm-') || name.includes('msg-spawn-');
}

/** Control commands Instar itself may inject into a session's TUI (closed set). */
export type InternalControlCommand = '/compact' | '/clear';
export const INTERNAL_CONTROL_COMMANDS: readonly InternalControlCommand[] = ['/compact', '/clear'];

/**
 * Write a long session notification to `<tmpdir>/instar-<uid>-paste/`, a folder owned by this
 * user with mode 0700, checked before every write (not a symlink, our owner, our mode). The
 * file is created exclusively and never follows a link. Returns null (caller injects inline)
 * when any check fails.
 */
export function writePrivatePasteFile(content: string, baseDir: string = os.tmpdir()): string | null {
  try {
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    const dir = path.join(baseDir, `instar-${uid ?? 'user'}-paste`);
    try {
      fs.mkdirSync(dir, { mode: 0o700 });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
    const st = fs.lstatSync(dir);
    if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('paste folder is not a plain directory');
    if (uid !== null && st.uid !== uid) throw new Error('paste folder is owned by another user');
    if ((st.mode & 0o077) !== 0) throw new Error('paste folder is readable by others');
    const filepath = path.join(dir, `paste-notify-${Date.now()}-${randomUUID().slice(0, 8)}.txt`);
    const fd = fs.openSync(filepath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW ?? 0), 0o600);
    try { fs.writeSync(fd, content); } finally { fs.closeSync(fd); }
    return filepath;
  } catch (err) {
    // @silent-fallback-ok — not silent: logged here, and the caller injects the notification inline instead, so it is never lost
    console.error('[session] private paste file refused:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

/** SEC-107: a credential-stripped launch blanks its origin token and carries this marker, so a
 * server restart's re-enrollment (enrollExistingOriginSessions) never hands it one back. */
const ORIGIN_OMITTED_KEY = 'INSTAR_ORIGIN_OMITTED';
const ORIGIN_OMITTED_FLAGS: string[] = ['-e', 'INSTAR_ORIGIN_TOKEN=', '-e', `${ORIGIN_OMITTED_KEY}=1`];

/** True when a synchronous child_process call was ended by its own timeout (spec §2.3). */
export function isExecTimeout(err: unknown): boolean {
  const e = err as { code?: string; signal?: string | null; killed?: boolean } | null;
  if (!e) return false;
  return e.code === 'ETIMEDOUT' || (e.killed === true && (e.signal === 'SIGKILL' || e.signal === 'SIGTERM'));
}

/** True only when ps names the process a zombie (state Z). */
function processIsZombie(pid: number): boolean {
  try {
    const state = withSyncOp(() => execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf-8', timeout: 2000 }));
    return state.trim().startsWith('Z');
  } catch {
    // @silent-fallback-ok — no answer from ps: the job keeps its slot and the next pass asks again
    return false;
  }
}

/**
 * Whether the process behind a dead tmux pane has exited, for a pane tmux marked
 * dead before reporting an exit status. ESRCH (no such process) means it ended.
 * A zombie has ended too: signal 0 still reaches it until its parent collects it.
 * EPERM means it still exists under another user. Any other error is reported,
 * and the session is treated as still running so a later pass can check again.
 */
export function deadPaneProcessGone(
  processId: number,
  tmuxSession: string,
  probe: (pid: number, signal: 0) => unknown = (pid, signal) => process.kill(pid, signal),
  isZombie: (pid: number) => boolean = processIsZombie,
): boolean {
  try {
    probe(processId, 0);
    return isZombie(processId);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ESRCH') return true;
    if (code === 'EPERM') return false;
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.reconcileDeadJobSlots',
      primary: `Confirm whether the process behind dead pane ${processId} of "${tmuxSession}" has exited`,
      fallback: 'Treat the job session as still running and check again on the next pass',
      reason: `process.kill(${processId}, 0) failed with ${code ?? 'no error code'}: ${error instanceof Error ? error.message : String(error)}`,
      impact: `Job session "${tmuxSession}" may keep its slot until a later pass can confirm it ended`,
    });
    return false;
  }
}

/** Generic tier words agy resolves to its own default (never a model pin to check for withdrawal).
 *  A closed-set whole-value check on a configured model id, not a reading of anyone's text. */
const AGY_TIER_WORDS: ReadonlySet<string> = new Set(['fast', 'balanced', 'capable', 'haiku', 'sonnet', 'opus']);

/** A first message that was typed, or begun, without proof that it was taken: it may have arrived. */
export const INITIAL_MESSAGE_UNSETTLED = 'initial-message-unsettled';

/** Typed into a session that its usage limit stopped, once that limit is over. */
const AGY_LIMIT_OVER_LINE = 'The usage limit is over, please go on.';

export class SessionManager extends EventEmitter {
  private pendingHeadlessSpawns = 0;
  private pendingScheduledSpawns = 0;
  private config: SessionManagerConfig;
  private state: StateManager;
  private monitorInterval: ReturnType<typeof setInterval> | null = null;
  private monitoringInProgress = false;
  private inputGuard: InputGuard | null = null;
  private registryPath: string | null = null;

  /**
   * Duplicate-session stand-down drain probe (docs/specs/duplicate-session-standdown.md).
   * Wired at boot to the StandDownRegistry; ABSENT means the feature is dark, and
   * an absent probe grants nothing — a `standDownDrainedClose` claim without a
   * probe that answers `true` gets no bypass at all.
   */
  private standDownDrainProbe: ((tmuxSession: string) => boolean) | null = null;

  /** Wire the stand-down drain probe. Called once at boot by the composition
   *  root; there is deliberately no way to set it from a request path. */
  setStandDownDrainProbe(probe: ((tmuxSession: string) => boolean) | null): void {
    this.standDownDrainProbe = probe;
  }

  /** Track when each session was first seen idle at the Claude prompt. Key = session ID */
  private idlePromptSince = new Map<string, number>();

  /**
   * Per-session marker of the most-recently injected message that has NOT yet
   * been confirmed submitted. Keyed by tmuxSession. Used by StuckInputSentinel
   * to recover messages that stranded at the input prompt.
   *
   * Why this exists for codex specifically: Claude Code's readline QUEUES input
   * typed while a turn is in flight and auto-submits it when the turn ends, so a
   * busy-delivery is self-healing. Codex's TUI does NOT — a message typed while
   * codex is "Working" is held as an unsubmitted DRAFT and never auto-submits
   * when the turn ends (live repro 2026-05-31: a user message sat stranded for
   * 3h on a busy 37-min codex turn). The in-process verifyInjection timers only
   * poll for 6.5s — far short of a multi-minute codex turn — and the generic
   * StuckInputSentinel prompt-text reader can't tell a real codex draft from the
   * dim placeholder hint codex renders at an EMPTY `›` prompt. A marker (the
   * actual injected text) is the robust, placeholder-immune tell: the codex
   * placeholder never equals what we injected. The sentinel matches this marker
   * at the `›` prompt and fires Enter once codex goes idle. Cleared on confirmed
   * submit (verifyInjection / sentinel) and GC'd for dead sessions.
   *
   * Distinct from `pendingInjections` (response-verification: did the session die
   * before replying?) — that map is cleared the moment the session produces ANY
   * output, which for a busy codex session happens while the draft is still
   * stranded. This map clears only when the marker actually leaves the prompt,
   * so it survives a long busy turn. */
  private strandedDraftMarkers = new Map<string, {
    marker: string; framework: string; injectedAt: number; deliveryId?: string; conversationId?: string;
    /** The whole typed text of a tracked delivery, in memory only, and how often Return may be pressed on it again. */
    text?: string; presses?: number;
  }>();

  /** Throttle stale session cleanup to every 5 minutes */
  private lastCleanupAt = 0;

  /** Optional callback to check if a session has active subagents (prevents false zombie kills) */
  private subagentChecker?: (session: Session) => boolean;
  private originLifecycle?: OriginSessionLifecycle;

  /** Production wires the preparation-only token authority before any new launch. */
  setOriginLifecycle(lifecycle: OriginSessionLifecycle): void { this.originLifecycle = lifecycle; }

  /**
   * The persisted transport tag for a session (threadline-mcp-local-http D4). Only a
   * plan the wiring actually made is recorded; a stripped spawn records nothing.
   */
  private threadlineTransportTag(plan: ThreadlineSpawnPlan): { threadlineMcpTransport?: 'http' | 'stdio' } {
    if (plan.transport === 'http') return { threadlineMcpTransport: 'http' };
    if (['not-wired', 'not-applicable', 'stripped', 'plan-failed', 'framework-unsupported'].includes(plan.reason)) return {};
    return { threadlineMcpTransport: 'stdio' };
  }

  /**
   * Headless lane plan (threadline-mcp-local-http D2/D3): a stripped spawn (no agent
   * authority, confined, or an empty strict MCP config) is never offered the HTTP
   * entry. Codex is only re-wired where today's per-spawn stdio override applies.
   */
  private planHeadlessThreadlineMcp(
    framework: IntelligenceFramework,
    binaryPath: string,
    options: { omitAuthEnv?: boolean; confinement?: unknown; disableProjectMcp?: boolean; confinedTools?: string[]; accountPin?: { configHome: string } },
  ): ThreadlineSpawnPlan {
    if (!(framework === 'claude-code' || (framework === 'codex-cli' && !!this.config.codexThreadlineMcp))) {
      return { transport: 'stdio', reason: 'not-applicable', secretEnvFlags: [] };
    }
    return this.planThreadlineMcp({
      framework,
      binaryPath,
      knownVersion: this.claudeLaunchVersions.get(binaryPath) ?? null,
      stripped: Boolean(options.omitAuthEnv) || Boolean(options.confinement)
        || Boolean(options.disableProjectMcp) || Boolean(options.confinedTools),
      codexHome: options.accountPin && framework === 'codex-cli' ? options.accountPin.configHome : process.env.CODEX_HOME,
    });
  }

  /**
   * Interactive lane plan (threadline-mcp-local-http D3). This lane has no stripped
   * mode. Claude Code: dynamic MCP's per-topic strict config wins (its threadline
   * entry is replaced by the HTTP one); otherwise the stable per-agent file,
   * non-strict. Returns the plan, the claude MCP flags and the session tag.
   */
  private planInteractiveThreadlineMcp(
    framework: IntelligenceFramework,
    binaryPath: string,
    options: { telegramTopicId?: number; configHome?: string } | undefined,
  ): { plan: ThreadlineSpawnPlan; mcpFlags: string[]; tag: { threadlineMcpTransport?: 'http' | 'stdio' } } {
    const plan: ThreadlineSpawnPlan =
      framework === 'claude-code' || (framework === 'codex-cli' && !!this.config.codexThreadlineMcp)
        ? this.planThreadlineMcp({
            framework,
            binaryPath,
            knownVersion: this.claudeLaunchVersions.get(binaryPath) ?? null,
            stripped: false,
            codexHome: framework === 'codex-cli' ? (options?.configHome ?? process.env.CODEX_HOME) : undefined,
          })
        : { transport: 'stdio', reason: 'not-applicable', secretEnvFlags: [] };
    const out: { threadline?: 'http' | 'stdio' | 'absent' } = {};
    const dynamicFlags = this.buildSessionMcpFlags(options?.telegramTopicId, framework, {
      ...(plan.transport === 'http' && plan.claudeEntry ? { httpEntry: plan.claudeEntry } : {}),
      out,
    });
    let mcpFlags = dynamicFlags;
    let tag = this.threadlineTransportTag(plan);
    if (framework === 'claude-code') {
      if (dynamicFlags.length > 0) {
        // The resolved lean set decides: HTTP entry swapped in, stdio entry kept, or none.
        tag = out.threadline === 'http' ? { threadlineMcpTransport: 'http' }
          : out.threadline === 'stdio' ? this.threadlineTransportTag(plan)
            : {};
      } else if (plan.transport === 'http' && plan.claudeConfigPath) {
        mcpFlags = ['--mcp-config', plan.claudeConfigPath];
      }
    }
    return { plan, mcpFlags, tag };
  }

  /** Late-bind the Threadline MCP spawn wiring (server.ts, after Threadline boots). */
  setThreadlineMcpWiring(wiring: ThreadlineMcpSpawnWiring | null): void { this.threadlineMcpWiring = wiring; }

  /**
   * The Threadline MCP plan for one spawn. Never throws and never waits: any
   * failure (or no wiring) is today's stdio behaviour with no secret.
   */
  private planThreadlineMcp(req: ThreadlineSpawnRequest): ThreadlineSpawnPlan {
    if (!this.threadlineMcpWiring) return { transport: 'stdio', reason: 'not-wired', secretEnvFlags: [] };
    try {
      return this.threadlineMcpWiring.planSpawn(req);
    } catch (err) {
      console.warn(`[SessionManager] Threadline MCP spawn plan failed (stdio): ${err instanceof Error ? err.message : String(err)}`);
      return { transport: 'stdio', reason: 'plan-failed', secretEnvFlags: [] };
    }
  }

  /** Existing processes survive a server update. A session whose tmux environment still holds its
   * current preparation credential keeps it: a sandboxed session cannot read a new one from tmux.
   * Otherwise publish a new one into that environment, which the refreshed relay reads.
   * Do not infer a legacy record's harness from the current topic defaults.
   */
  async enrollExistingOriginSessions(): Promise<{ enrolled: number; unavailable: string[] }> {
    if (!this.originLifecycle) throw new Error('Origin lifecycle unavailable');
    let enrolled = 0;
    const unavailable: string[] = [];
    for (const session of this.state.listSessions().filter(s => s.status === 'running')) {
      if (!session.framework || !await this.isSessionAliveAsync(session.tmuxSession)) { unavailable.push(session.id); continue; }
      try {
        // SEC-107: a session launched without credentials (omitAuthEnv) stays without an origin
        // credential across a server restart. Never re-arm it.
        if (await this.originOmitted(session.tmuxSession)) { this.revokeOriginSession(session.id); continue; }
        const held = (await this.tmuxEnvLine(session.tmuxSession, 'INSTAR_ORIGIN_TOKEN'))?.replace(/^INSTAR_ORIGIN_TOKEN=/, '');
        const token = await this.originLifecycle.issue({ sessionId: session.id, harnessId: session.framework,
          projectDir: session.cwd ?? this.config.projectDir, configuredModel: session.model,
          nativeSessionId: session.claudeSessionId,
          configHome: await this.existingOriginConfigHome(session.tmuxSession, session.framework) }, held);
        if (token !== held) await promisify(execFile)(this.config.tmuxPath,
          ['set-environment', '-t', `=${session.tmuxSession}`, 'INSTAR_ORIGIN_TOKEN', token], { timeout: 5000 });
        enrolled++;
      } catch {
        // @silent-fallback-ok — revoke preparation authority and return this
        // session in unavailable; server startup logs the enrollment failures.
        this.revokeOriginSession(session.id);
        unavailable.push(session.id);
      }
    }
    return { enrolled, unavailable };
  }

  /** SEC-107: was this session launched credential-stripped? True when it carries the
   * ORIGIN_OMITTED_FLAGS marker in any form (set, blanked or removed), or, for sessions started
   * before the marker existed, when its agent token was blanked while this agent has one (both
   * stripped launch paths blank it; every normal path sets it). Absent keys mean a normal session;
   * any other tmux failure (no such session, timeout) fails enrollment closed. */
  private async originOmitted(tmuxSession: string): Promise<boolean> {
    if (await this.tmuxEnvLine(tmuxSession, ORIGIN_OMITTED_KEY) !== null) return true;
    if (!this.config.authToken) return false;
    return await this.tmuxEnvLine(tmuxSession, 'INSTAR_AUTH_TOKEN') === 'INSTAR_AUTH_TOKEN=';
  }

  /**
   * Is the tmux session of this name still the start that got this id? A stored row can briefly outlive its session, and
   * a name comes back with a new id after a restart, so a caller's id is checked against the live session itself. One
   * lookup, for the named session only. A missing session, another id or a failed lookup is false.
   */
  async liveSessionHasId(tmuxSession: string, sessionId: string): Promise<boolean> {
    try { return await this.tmuxEnvLine(tmuxSession, 'INSTAR_SESSION_ID') === `INSTAR_SESSION_ID=${sessionId}`; }
    catch { return false; } // @silent-fallback-ok: a session that cannot be confirmed binds no caller, so the route refuses
  }

  /** One key of a session's tmux environment: its line (`K=V`, or `-K` when removed), or null when
   * tmux reports the variable unknown. Every other failure throws. */
  private async tmuxEnvLine(tmuxSession: string, key: string): Promise<string | null> {
    try {
      const result = await promisify(execFile)(this.config.tmuxPath,
        ['show-environment', '-t', `=${tmuxSession}`, key], { timeout: 5000, encoding: 'utf8', maxBuffer: 16 * 1024 });
      const line = result.stdout.trim();
      return line === '' ? null : line;
    } catch (error) {
      const e = error as { code?: number; stderr?: unknown };
      if (e.code === 1 && /unknown variable/i.test(String(e.stderr ?? ''))) return null;
      throw error;
    }
  }

  /** Re-enrollment must retain the running process's account home, not the
   * restarted server's current launch defaults. Read only the relevant tmux
   * environment key; never expose the session's other environment values. */
  private async existingOriginConfigHome(tmuxSession: string, harness: string): Promise<string | undefined> {
    if (harness === 'pi-cli') return this.originConfigHome(harness, {});
    const key = ({ 'claude-code': 'CLAUDE_CONFIG_DIR', 'codex-cli': 'CODEX_HOME',
      'gemini-cli': 'GEMINI_CLI_HOME', 'grok-build': 'GROK_HOME', [ANTIGRAVITY_CLI_FRAMEWORK]: 'HOME' } as Record<string, string>)[harness];
    if (!key) return undefined;
    let output: string;
    try {
      const result = await promisify(execFile)(this.config.tmuxPath,
        ['show-environment', '-t', `=${tmuxSession}`, key], { timeout: 5000, encoding: 'utf8', maxBuffer: 16 * 1024 });
      output = result.stdout.trim();
    } catch (error) {
      // tmux uses exit 1 when an environment key is absent. Other errors are
      // enrollment failures, not permission to guess another account's home.
      if ((error as { code?: number }).code === 1) return undefined;
      throw error;
    }
    if (output === `-${key}` || output === '') return undefined;
    if (!output.startsWith(`${key}=`)) throw new Error('Unexpected runtime config home response');
    const configHome = output.slice(key.length + 1);
    if (!path.isAbsolute(configHome)) throw new Error('Invalid runtime config home');
    return configHome;
  }

  private async originTokenEnvFlags(launch: OriginSessionLaunch): Promise<string[]> {
    // Scrub a parent's session token even while this feature is not wired.
    // Only this pre-spawn seam can certify which hook settings a NEW native
    // incarnation starts with. Re-enrolling a surviving CLI must not mint it.
    const token = this.originLifecycle ? await this.originLifecycle.issue({ ...launch,
      launchHookSettingsDigest: await captureOriginHookSettings(launch.projectDir, launch.harnessId) }) : '';
    if (this.originLifecycle && !/^ior1_[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Invalid origin preparation credential');
    return ['-e', `INSTAR_ORIGIN_TOKEN=${token}`];
  }

  private revokeOriginSession(sessionId: string): void {
    const report = () => DegradationReporter.getInstance().report({
      feature: 'SessionManager.originRevocation', primary: 'Persist revoked origin preparation credentials',
      fallback: 'In-memory revocation remains enforced; persisted credentials still require live session validation',
      reason: 'Origin credential revocation persistence unavailable',
      impact: 'Disk repair is required before revocation survives restart; dead sessions remain unable to prepare messages',
    });
    try {
      const result = this.originLifecycle?.revoke(sessionId);
      if (result) void result.catch(() => report()); // DegradationReporter above receives the failure.
    } catch { report(); } // DegradationReporter above receives the failure.
  }

  /** job-mode-instructions: what the launch did, recorded without the text itself (marker + length). */
  private jobModeRecord(
    jm: { text: string; markerVersion: string },
    skip: string | null,
    launch: { sessionId: string; agentHome?: string } | undefined,
    spec: { argv?: string[]; envOverrides?: Record<string, string | undefined> } | undefined,
    lane: 'headless' | 'rerouted-interactive' = 'headless',
  ): NonNullable<Session['jobMode']> {
    if (launch && !(spec?.argv ?? []).includes(launch.sessionId)) {
      // The flag helper adds nothing for a non-Claude framework.
      return { applied: false, reason: 'not-claude-code', markerVersion: jm.markerVersion, textBytes: Buffer.byteLength(jm.text) };
    }
    if (!launch) return { applied: false, reason: skip ?? 'not-claude-code', markerVersion: jm.markerVersion, textBytes: Buffer.byteLength(jm.text) };
    return {
      applied: true,
      lane,
      claudeSessionId: launch.sessionId,
      ...(launch.agentHome ? { agentHome: launch.agentHome } : {}),
      configHome: spec?.envOverrides?.CLAUDE_CONFIG_DIR ?? defaultClaudeConfigHome(),
      markerVersion: jm.markerVersion,
      textBytes: Buffer.byteLength(jm.text),
    };
  }

  private originSpawnError(error: unknown): string {
    // #2184: the raw error carries the full tmux argv, including `-e GH_TOKEN=…`.
    return redactSpawnError(error);
  }

  private originConfirmsProcessGone(tmuxSession: string): boolean {
    try {
      withSyncOp(() => execFileSync(this.config.tmuxPath, ['has-session', '-t', `=${tmuxSession}`], { timeout: 5000 }));
      return false;
    } catch (error) {
      // @silent-fallback-ok — only tmux's explicit absent-session exit status
      // confirms termination. Other failures preserve the session credential.
      return (error as { status?: number }).status === 1;
    }
  }

  /**
   * Agent-owned memory (operator rule 2026-09-25: logins are for tokens and
   * quota only, never data). Before a claude-code session starts under a config
   * home, make that home's `projects/<key>/memory` a link to the agent's own
   * folder, merging any login-local memory first. Fail-open: a failure is
   * logged and the spawn proceeds exactly as before.
   */
  private linkAgentOwnedMemory(harness: string, env: Record<string, string>, cwd: string): void {
    if (harness !== 'claude-code') return;
    try {
      const configHome = this.originConfigHome(harness, env) || defaultClaudeConfigHome();
      const result = ensureAgentOwnedMemory({ agentHome: this.config.projectDir, configHome, cwd });
      if (result.action === 'linked' || result.action === 'migrated') {
        console.log(`[SessionManager] agent-owned memory: ${result.action} ${result.linkPath} -> ${result.ownedDir}${result.setAsidePath ? ` (old folder kept at ${result.setAsidePath})` : ''}`);
      }
    } catch (err) {
      // @silent-fallback-ok — logged; the spawn proceeds under the login exactly as before this feature.
      console.warn(`[SessionManager] agent-owned memory: could not link for ${cwd} — ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private originConfigHome(harness: string, env: Record<string, string>): string | undefined {
    if (harness === 'pi-cli') return path.join(this.config.projectDir, '.instar', 'state', 'pi-sessions');
    const key = ({ 'claude-code': 'CLAUDE_CONFIG_DIR', 'codex-cli': 'CODEX_HOME', 'gemini-cli': 'GEMINI_CLI_HOME', 'grok-build': 'GROK_HOME', [ANTIGRAVITY_CLI_FRAMEWORK]: 'HOME' } as Record<string, string>)[harness];
    return key ? env[key] || process.env[key] : undefined;
  }

  /** Optional callback: is this session currently in active compaction recovery? If so, skip zombie kill. */
  private activeRecoveryChecker?: (session: Session) => boolean;
  /** Shared stateless KEEP-guard consulted by terminateSession (§P2). */
  private reapGuard?: ReapGuard;

  /** Pressure-tier provider for the work-evidence fallback (reap-notify R2.1). */
  private pressureTier?: () => 'normal' | 'moderate' | 'critical';
  /** Build-Session Yield Safety (ACT-839) dirty-worktree probe, shared with the
   *  SessionReaper. Present only when the dev-gated feature is live. */
  private worktreeDirtyCheck?: (worktreePath: string) => boolean;
  /** Sessions the §P5 backstop has flagged long-`indeterminate` — excluded from
   *  the ABSOLUTE spawn cap so unverifiable panes can't lock out spawning. */
  private longIndeterminateSessions = new Set<string>();
  /** Multi-machine lease/awake predicate gating autonomous reaps (§Multi-machine). */
  private isAwakeMachine?: () => boolean;

  /** Optional callback: is this tmux session currently bound to a live messaging topic
   *  (Telegram/Slack/iMessage)? Returns a stable identifier (e.g. topic ID or channel ID)
   *  when bound, null otherwise. When bound, the zombie-kill threshold is extended via
   *  `effectiveBoundIdleKillMinutes` since "idle at prompt" is the healthy waiting state. */
  private topicBindingChecker?: (tmuxSession: string) => string | number | null;

  /**
   * Subscription-pool pinning resolver (Subscription & Auth Standard). When set,
   * a new claude-code spawn launches under the returned account's config home
   * (`CLAUDE_CONFIG_DIR`) and the session is tagged with `subscriptionAccountId`
   * — which is the linkage auto-swap needs to move a session when its account
   * hits a quota wall. Null/unset → spawns use the default config exactly as
   * before (the gate: this stays unset unless `subscriptionPool.pinSessionsToPool`
   * is enabled, so it is a strict no-op by default). Returns null per-call when
   * no eligible account exists. */
  private spawnAccountResolver?: (ctx?: SpawnPlacementContext) => { configHome: string; accountId: string } | null;
  private allAccountsFullResolver?: (framework: IntelligenceFramework) => { nextResetMs: number | null } | null;
  /**
   * Codex placement for a NEW headless `codex-cli` spawn (fb-39e55b95-f00): the
   * account with room to launch under, a refusal when every pool Codex account
   * is at its wall, or null for the default login as before. Unset → today.
   */
  private codexSpawnAccountResolver?: (context?: RoutineCodexPlacementContext) => { configHome: string; accountId: string; validUntil?: number } | { refused: string } | null;
  /** Every Codex account home the pool knows. A Codex conversation relaunched under one
   *  account's home is looked for in these (and the default home) first. Unset → default home only. */
  private codexAccountHomesResolver?: () => string[];
  /**
   * Quota-aware placement for an antigravity-cli headless JOB (antigravity parity,
   * Helper 4's placeAntigravityWork): an admitted pool account's home, or a
   * failover framework. Unset ⇒ the agent's default signed-in home.
   */
  private antigravityPlacementResolver?: (lane: 'job', run?: { model?: string | null; deadlineMs?: number; work?: AgyWorkOrigin }) => AgyPlacementDecision | Promise<AgyPlacementDecision>;
  /**
   * Quota-aware placement for an antigravity-cli interactive TOPIC session
   * (Helper 2's planAgyInteractiveSession, lane 'session'): an admitted pool
   * account's home, or a failover framework. Unset ⇒ the agent's default home.
   */
  private antigravitySessionPlanner?: (launch: { bin: string; cwd: string; model?: string | null; lane?: 'session' | 'job'; work?: AgyWorkOrigin; /** Round 2: an explicit account (the swap / SessionRefresh path): plan ONLY on it, through the gates and the quota gate. */ swapTarget?: { configHome: string; accountId?: string } }) => AgyInteractivePlan | Promise<AgyInteractivePlan>;
  /** Live agy topic sessions' quota reservations (by session id), finished when the session ends. */
  private readonly agySessionReservations = new Map<string, { accountId: string | null; reservationId: string | null; renewedAtMs: number }>();
  /**
   * The person-facing notice channel for agy sessions (D8 capacity wait, D13 lost
   * resume, D15 withdrawn model). Wired by the server to the conversation's own
   * surface (Telegram topic / Slack channel). Absent ⇒ the notice is only logged.
   */
  private agyUserNotifier?: (target: AgyConversationTarget, text: string, dedupeKey: string) => void;
  /** Notices already sent (dedupe key → sent at), bounded. */
  private readonly agyNoticesSent = new Map<string, number>();
  /** D13: a lost/ignored resume — the server injects the existing continuation summary into the live session. */
  private agyResumeLostHandler?: (info: { tmuxSession: string; telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string; conversationId: string }) => void;
  /** D1 self-heal: an account's agy WORK home has no login — the agent signs it in (never an owner ask). */
  private agyWorkHomeSignInHandler?: (accountId: string | null, workHome: string) => void;
  /** D13: the owner principal of an Antigravity pool account (default: every row is the agent owner's). */
  private agyAccountPrincipalResolver?: (accountId: string | null) => string | null;
  /** D15: has agy withdrawn this model id (latest model snapshot)? null = unknown. */
  private agyModelWithdrawnCheck?: (model: string) => boolean | null;
  /** Per-topic agy conversation continuity (lazily opened under stateDir). */
  private agyTopicStore?: AgyTopicSessionStore;
  /** D43: bytes of each live agy session's run log already scanned for a wall. */
  private readonly agyLogOffsets = new Map<string, number>();
  /** agy sessions whose quota wall was already logged (one line per wall, not per tick). */
  private readonly agyWallLogged = new Set<string>();
  /** D91: each live agy session's run pid (the first record of its run log), read once. */
  private readonly agyRunPids = new Map<string, number>();
  /** D91/D116: does a CLI /usage reading agree the account's group is exhausted? Wired by the server. */
  private agyCliCorroborator: ((accountId: string | null, group: 'gemini' | 'claude-gpt', nowMs: number) => boolean) | null = null;
  /** Live agy job runs: where the wrapper keeps agy's output, and the account it ran on. */
  private readonly agyJobRuns = new Map<string, { outputFile: string; accountId: string | null; reservationId: string | null; model: string | null; logFile?: string; home?: string }>();
  /** Memory privacy (docs/specs/memory-privacy.md). Unwired means today's behaviour. */
  private memoryPrivacyWiring?: {
    privacy: MemoryPrivacy;
    /** The confined list (team-roles-and-access §3.5). */
    confinement?: TeamConfinement;
    /** The whole Telegram group's place key, or null when there is no group. */
    telegramGroupKey: () => string | null;
    /** True when the boot probe proved the OS sandbox starts here. */
    sandboxReady: () => boolean;
    /** Why scoped sessions cannot run, and the plain fix. Null when they can. */
    blocker?: () => string | null;
    fix?: () => string | null;
    /** The owner's one-time repair link. */
    recovery?: () => MemoryPrivacyRecovery;
    /** Scripts a scoped session runs, as absolute paths. */
    replyScripts: () => string[];
    /** Finds the Slack channel of a session started before places were recorded. */
    slackChannelForSession?: (sessionName: string) => string | null;
  };
  private telegramPrivacyLaunch?: {
    placeKey: (topicId: number) => string | null;
    refresh: (topicId: number, placeKey: string) => Promise<void>;
    announceLimited: (topicId: number, sessionId: string) => Promise<void>;
  };

  setTelegramPrivacyLaunch(hooks: NonNullable<SessionManager['telegramPrivacyLaunch']>): void {
    this.telegramPrivacyLaunch = hooks;
  }

  async refreshTelegramPrivacyForLaunch(topicId: number): Promise<string | null> {
    const hooks = this.telegramPrivacyLaunch;
    if (!hooks || !this.memoryPrivacyWiring?.privacy.enabled) return null;
    const placeKey = hooks.placeKey(topicId);
    if (!placeKey) throw new MemoryPrivacyUnavailableError('unconfigured Telegram forum');
    await hooks.refresh(topicId, placeKey);
    return placeKey;
  }

  private readonly conversationLocks = new Map<string, Promise<void>>();
  /** Forgets a conversation's resume binding. Wired at boot, where the binding store lives. */
  conversationResumeDropper: ((ref: string) => void) | null = null;
  private memoryInboundClaims = new Map<string, { place: string; dev: number; ino: number; size: number; mtimeMs: number; claimedAt: number }>();

  /**
   * Census #5/#6: live credential re-pointing gate. When set AND enabled, a pinned account's
   * spawn home is resolved through the ledger (the account's CURRENT slot) instead of the
   * enrollment `configHome` the resolver returns — so after a swap a session lands on the slot
   * the credential ACTUALLY lives in now, not the stale enrollment home. Unset / flag-off /
   * ledger-unknown → the enrollment home is used exactly as today (strict no-op while dark).
   */
  private credentialLocationGate?: import('./CredentialLocationGate.js').CredentialLocationGate;

  /** Prompt Gate InputDetector — monitors terminal output for interactive prompts */
  private promptDetector?: InputDetector;
  private permissionPromptResolver?: PermissionPromptAutoResolver;

  /** Sessions with active relay leases (prompt relayed, waiting for response) — extends idle timeout */
  private relayLeases = new Map<string, number>(); // session ID → lease expiry timestamp

  /** Sessions the SessionReaper has leased for a two-phase reap (the transient
   *  'reaping' state of SESSION-REAPER-SPEC §3.6). While a session id is here,
   *  the idle-kill path skips it so only the reaper acts on it. */
  private reapingSessions = new Set<string>();

  /** Sessions whose termination is currently in flight — guards terminateSession()
   *  against re-entrant double-kill / double-event emission within a tick. */
  private terminating = new Set<string>();

  /** Track pending Telegram injections awaiting agent response.
   *  Key = tmuxSession name. Cleared when agent replies via /telegram/reply/:topicId. */
  private pendingInjections = new Map<string, { topicId: number; injectedAt: number; text: string }>();

  /** Dedup ledger for the Telegram→session delivery chokepoint.
   *  Key = `${tmuxSession}:${messageId}` → deliveredAt(ms). A single user message
   *  that is over-forwarded upstream (lifeline re-forward, PendingRelayStore
   *  re-drive, sentinel pause/resume) must still reach the session at most once.
   *  Bounded by pruning entries older than the dedup window on each delivery. */
  private recentTelegramDeliveries = new Map<string, number>();
  private static readonly TELEGRAM_DELIVERY_DEDUP_WINDOW_MS = 10 * 60 * 1000;

  /** Track sessions nudged after an API error in the CURRENT idle episode.
   *  Key = session ID. Set when we nudge; CLEARED when the session recovers (produces
   *  output / leaves idle), so the NEXT API-error episode in a long-running session
   *  gets its own nudge. (Before 2026-05-29 this was once-per-session-FOREVER — a long
   *  autonomous run that hit a SECOND transient API error was never re-nudged and
   *  silently stranded at the prompt. The runaway cap lives in errorNudgeTotal.) */
  private errorNudgedSessions = new Set<string>();
  /** Per-session once-per-idle-episode guard for the idle-error classify audit record
   *  (CMT-1785). Armed on the first classify of an episode; cleared in BOTH the
   *  active-session re-arm block AND sessionComplete (full errorNudgedSessions lifecycle
   *  parity — clearing only at re-arm would leak entries for sessions reaped while idle). */
  private idleErrorClassified = new Set<string>();

  /** Total error-nudges issued per session (never cleared until sessionComplete).
   *  Bounds runaway: even with per-episode re-arming, a session stuck in a tight
   *  error→nudge→error loop that never truly recovers stops being nudged after
   *  MAX_ERROR_NUDGES_PER_SESSION and falls through to the normal zombie-kill path. */
  private errorNudgeTotal = new Map<string, number>();

  /** Sessions where we've already retried Enter for stuck pasted text.
   *  Key = session ID. Prevents infinite retry loops — one retry per session. */
  private pasteRetried = new Set<string>();

  /**
   * Sessions that have been logged once for "over age limit but actively
   * working." Tracked to avoid log spam — the deferred-kill warning fires
   * once per session, not every tick.
   */
  private overAgeButActiveLogged = new Set<string>();
  /** When the age gate last saw each over-age session working (epoch ms) —
   *  see AGE_GATE_RECENT_WORK_MS. */
  private ageGateLastWorkingAt = new Map<string, number>();
  /** Over-age sessions whose transcript the age gate saw being written: work
   *  CONFIRMED past the age limit. Uncertain samples (empty pane capture, a
   *  failed process probe, an idle MCP child) defer the kill but never enter
   *  here. Feeds `seenWorkingPastAgeLimit` on the age kill. */
  private ageGateConfirmedWorkPastLimit = new Set<string>();
  /** Per-session back-off so the age-gate respects the KEEP-guard's verdict: after a kill
   *  is vetoed (session kept), suppress re-requests for a window instead of re-asking every
   *  5s tick (the 2026-06-05 17,503-line flood). Constructed in the constructor. */
  private ageKillBackoff!: AgeKillBackoff;

  /** Idle-zombie veto-backoff ledger (session-respawn-thrash Fix A). A SECOND,
   *  independently-configured VetoedKillBackoff instance for the bound-idle zombie
   *  killer (the age-gate keeps its own instance above). DISABLED CONTRACT (C1):
   *  left `undefined` and never consulted when the feature resolves disabled — the
   *  idle-zombie branch falls through to its exact prior per-tick behavior. */
  private idleKillBackoff?: VetoedKillBackoff;
  /** P19 breaker threshold (Fix A′): after this many consecutive veto episodes on
   *  the SAME session with the keep-reason still active, raise ONE attention item. */
  private idleKillEscalateAfter = 6;
  /** Best-effort "one per incident" dedupe seam for the P19 breaker (Fix A′).
   *  Injected at server boot; when unset the breaker escalation is a no-op. */
  private incidentDedupe?: IncidentDedupe;

  /** Cached count of running sessions, updated asynchronously by the monitor tick.
   *  Used by the health endpoint to avoid synchronous tmux polling. */
  private _cachedRunningCount = 0;
  private _cachedRunningSessions: Session[] = [];

  /** (A) tmux-event-loop-resilience — the bounded async hot path.
   *  When false (the default + every off-path/test caller) the legacy sync hot
   *  path runs byte-for-byte; monitorTick never touches the async wrapper. */
  private readonly tmuxAsyncEnabled: boolean;
  /** DARK-FLAGGED idle-monitor throttle settle-gate (see SessionManagerOptions). */
  private readonly idleThrottleSettleGate: boolean;
  /** Per-session settle tracking for the dark idle-throttle settle-gate (tmuxSession → state). */
  private readonly idleThrottleSettle = new Map<string, ThrottleSettleState>();
  /** (C) latency feed — optional-chained so (A) lands independently of the guard. */
  private readonly degradedTmuxGuard?: DegradedTmuxGuard;
  /** Per-call SIGKILL-bounded timeout for the async wrapper (ms). */
  private readonly tmuxCallTimeoutMs: number;
  /** Max concurrent in-flight hot-path tmux calls; (N+1)th fails CLOSED to KEEP. */
  private readonly tmuxMaxInFlight: number;
  /** Single-flight coalescing: in-flight async tmux calls keyed by `${op}:${session}`
   *  so a destructive op (kill) can NEVER coalesce with a concurrent read of the
   *  same session (a silent correctness hole). */
  private readonly tmuxInflight = new Map<string, Promise<TmuxOutcome>>();
  /** Live count of in-flight async tmux calls — the max-in-flight ceiling. */
  private tmuxInflightCount = 0;
  /** Fallback ceiling when no maxInFlight is threaded from server boot. */
  private static readonly TMUX_MAX_INFLIGHT_DEFAULT = 8;

  /** Worktree manager — when set, spawnSession resolves an isolated worktree per topic. */
  private worktreeManager: import('./WorktreeManager.js').WorktreeManager | null = null;
  private buildContextStore: SessionBuildContextStore | null = null;
  private pendingInjects!: PendingInjectStore;
  /** Sessions whose latest accepted message was queued in the delivery ledger, not typed (CMT-2795). */
  private readonly queuedNotTyped = new Map<string, { conversationId: string; deliveryId: string; held?: HeldTicket }>();
  /** Conversations of Codex sessions in which a message is not typed yet. */
  private readonly waitsIn = new Set<string>();
  /** Unfinished messages one conversation may hold (the store's own limit). */
  private placesPerConversation = 10;
  private menuHeldInstance?: MenuHeldMessages;
  /** Session id → until when its first message counts as on its way ('refused' = it was not submitted). */
  private readonly firstMessageStates = new Map<string, number | 'refused' | 'retried'>();
  /** True once the waiting first messages of the previous server process were gone through. */
  private pendingInjectsSwept = false;
  /** Sessions whose latest message was refused before anything was typed (CMT-2792). */
  private readonly refusedBeforeTyping = new Set<string>();
  /** tmux session name → when noteCodexNeverStarted asked for its restarts since it last started. */
  private readonly codexNeverStartedFlagged = new Map<string, number[]>();
  /** Session names whose never-started restarts ran out and were reported once. */
  private readonly codexNeverStartedExhausted = new Set<string>();
  /** Session ids with a pending never-started recheck (one per incarnation). */
  private readonly neverStartedRecheckArmed = new Set<string>();
  private inboundDeliveries: InboundDeliveryStore | null = null;
  private readonly telegramInboundHandoffs = new TelegramInboundHandoff();
  private inboundDeliveryHmacKey: string | null = null;
  private trackedPhysicalEffects: TrackedPhysicalEffectDispatcher | null = null;
  private codexDeliveryObserver: CodexDeliveryObserver | null = null;
  /** Queued messages that ended untyped, known while the reader is off and its ledger is closed. */
  private endedAtSwitchOff: ReadonlySet<string> = new Set();
  /** Messages the switched-off reader left waiting, still young enough to be typed. */
  private waitingAtSwitchOff: WaitingAtSwitchOff[] = [];
  private deliveryCleanupDueAt = 0;
  private stageBActivation: StageBActivationStatus;
  private readonly localMachineId: () => string;
  private readonly machineIdProvider: (() => string | null | undefined) | null;
  private readonly ownerEpochForConversation: (conversationId: string) => number;
  getCodexMoveRollout(session: Session): string | null {
    return this.codexRolloutPathForSession(session, true);
  }

  latestTopicSession(name: string): Session | undefined {
    return this.state.findSessionByTmux(name);
  }

  private readonly codexRolloutPathForSession: (session: Session, boundedLookup?: boolean) => string | null;
  private readonly codexRunningModel = new CodexRunningModel(
    session => this.codexRolloutPathForSession(session, true),
    event => DegradationReporter.getInstance().report(event),
  );
  private codexProfileModel?: (session: Session) => string | undefined;

  setCodexRunningModelProfile(resolve: (session: Session) => string | undefined): void {
    this.codexProfileModel = resolve;
  }

  getCodexRunningModel(session: Session): string | null {
    return this.codexRunningModel.get(session);
  }
  private readonly stageCRecoveryEnabled: boolean;
  /**
   * Last pane tail the monitor saw for a session still in its STARTUP window.
   *
   * A session whose process ends on its own takes its terminal with it — by the
   * time the monitor notices the pane is gone there is nothing left to capture.
   * 2026-08-22: interactive codex sessions died ~18s after spawn and every death
   * was a `completed`/reason-null record with no evidence; the cause had to be
   * re-derived by hand-spawning one and watching. So the monitor samples a small
   * tail for sessions younger than `STARTUP_TAIL_WINDOW_MS` (where silent deaths
   * cluster — a session that survives startup is not the silent-death class),
   * and the vanish path hands the last sample to the reap-log `exited` row.
   * Bounded: the window caps how many sessions are sampled per tick, entries are
   * evicted every tick for sessions no longer running, and the stored tail is a
   * dozen lines. Memory-only; never written anywhere except the redacted row.
   */
  private readonly startupTails = new Map<string, { tail: string; at: number }>();
  /** The `onSubmitted` its sender gave, by the one passed on for it. */
  private readonly senderCallbacks = new WeakMap<() => void, () => void>();
  /** The ticket of a message an open menu holds back, by the `onSubmitted` its sender gave (followAcceptedMessage). */
  private readonly heldTickets = new WeakMap<() => void, HeldTicket>();
  /**
   * First time each rerouted (completionMode 'pattern') session's live tail
   * showed Claude Code's "Login expired · Please run /login" frame. A session
   * still showing it LOGIN_EXPIRED_DWELL_MS later is ended (see the rerouted
   * branch of the monitor tick). Evicted with the startup tails for sessions no
   * longer running, and whenever the frame is no longer the live tail.
   */
  private readonly loginExpiredFirstSeen = new Map<string, number>();
  /** Interactive (non-job) sessions: last time the live tail was checked for the expired-login
   *  frame, and when the current episode was last handed to the recovery sink (CMT-1008). */
  private readonly interactiveLoginLastCheckAt = new Map<string, number>();
  private readonly interactiveLoginReportedAt = new Map<string, number>();
  /** Claude Code screens without a known login phrase (stale-process-login-expired D7): one still screen and what was said
   *  about it. Any change of screen, session or account, and any known phrase, starts anew. No refusal is kept here. */
  private readonly loginLineState = new Map<string, { screen: string; since: number; asked?: boolean; says?: boolean; checking?: boolean; checkedAt?: number }>();
  private loginLineCheck: LoginLineCheck | null = null;
  /** Codex sessions: sign-in-trigger state per tmux session (codex-device-limit-tripwire §2 B). */
  private readonly codexSigninTrigger = new Map<string, { firstSeen: number; requestedAt?: number; matched?: string; quietUntil?: number }>();
  /** Signal sink for "this Codex session's live tail looked like a sign-in problem past the dwell".
   *  Wired by server.ts to the quota poller's requestCodexCheck, which alone reads and decides;
   *  the returned promise resolves `true` when that read found the account working. */
  private codexSigninTriggerSink: ((input: { accountId: string; session: string }) => Promise<boolean | void> | void) | null = null;
  /** Terminal child status sampled from a tmux pane retained by
   * `remain-on-exit failed`; consumed by the self-exit transition. */
  private readonly terminalExitCodes = new Map<string, number>();
  /** The unknown pane command last logged for each session. */
  private readonly loggedPaneCommands = new Map<string, string>();
  /** Sessions whose `remain-on-exit failed` was set successfully. For these a FAILED exit keeps
   * its pane (and its status), so a pane that vanished instead exited 0. */
  private readonly failedExitRetained = new Set<string>();

  /** Per-session shim directory root (one subdir per session). Used for K9 mandatory shim. */
  private shimRoot: string | null = null;

  /**
   * SDK-credit reader for the june15-headless-spawn-reroute 'auto' decision
   * (PR2). Plumbed from server boot's anthropicRegistration.readSdkCredit (the
   * SAME TTL-cached reader PR1's routing policy uses, so the two routing layers
   * cannot drift). Returns null when credit state is unknown → the shared
   * decideSdkVsSubscription falls to the subscription floor. Unset (tests/
   * standalone) ⇒ 'auto' is treated as always-reroute-on-unknown (== subscription
   * floor), matching the pure function's null-snapshot contract. */
  private readSdkCredit?: () => Promise<import('../providers/primitives/observability/usageMeterProvider.js').AgentSdkCreditSnapshot | null>;

  /** Last reroute-decision per framework, so the transition-only log line fires
   *  on a CHANGE rather than every spawn (mirrors PR1's onRoute). Keyed by
   *  framework; value is the resolved path string. */
  private lastRerouteDecision = new Map<string, 'headless' | 'rerouted-interactive'>();

  /** State root for the per-agent encrypted vault (P3b gh-token resolution —
   *  same derivation as the pending-inject ledger: StateManager.baseDir when
   *  present, else `<projectDir>/.instar`). */
  private vaultStateDir: string;

  /**
   * Per-version retained copy of the Claude Code executable (CMT-798). Every
   * claude-code session launches from `<state>/claude-bin/<version>/claude`
   * instead of the mutable npm path, so a Claude Code update can no longer
   * unlink a live session's executable (the macOS data.kalloc.1024 kernel
   * leak — see ClaudeBinaryRetainer). Default ON; `sessions.retainedClaudeBinary`
   * is the off switch. Construction is side-effect free; the first copy
   * happens at the first claude-code spawn.
   */
  private readonly claudeBinaryRetainer: ClaudeBinaryRetainer;
  private lastClaudeBinaryPruneAt = 0;
  /** Version of the last claude-code binary resolveLaunchBinary chose, keyed by the path it returned. */
  private readonly claudeLaunchVersions = new Map<string, string | null>();
  /**
   * Launch record (docs/specs/job-launch-intent-record.md §4): the CLI version reader, and the
   * binary each recorded launch actually ran (the retained per-version copy, read from the final
   * tmux argv), keyed by session id so probeLaunchVersion probes exactly that binary. Bounded.
   */
  private readonly cliVersionReader: CliVersionReader = createCliVersionReader(defaultCliVersionReaderDeps({
    retainerVersion: (p) => this.claudeLaunchVersions.get(p) ?? null,
  }));
  private readonly launchBinaries = new Map<string, string>();
  private static readonly LAUNCH_BINARIES_MAX = 512;
  /**
   * Threadline MCP over local HTTP (docs/specs/threadline-mcp-local-http.md):
   * the in-server wiring that decides, per spawn, whether a session gets the
   * HTTP entry or today's stdio helper. Set late (Threadline boots after the
   * SessionManager); unset ⇒ every spawn plans stdio with no secret.
   */
  private threadlineMcpWiring: ThreadlineMcpSpawnWiring | null = null;
  private static readonly CLAUDE_BINARY_PRUNE_INTERVAL_MS = 60 * 60 * 1000;

  private readonly frameworkDefaultModels: NonNullable<SessionManagerOptions['frameworkDefaultModels']>;

  constructor(config: SessionManagerConfig, state: StateManager, opts: SessionManagerOptions = {}) {
    super();
    this.frameworkDefaultModels = opts.frameworkDefaultModels ?? (() => this.config.frameworkDefaultModels);
    this.config = config;
    this.state = state;
    this.claudeBinaryRetainer = new ClaudeBinaryRetainer({
      dir: config.retainedClaudeBinary?.dir || ClaudeBinaryRetainer.defaultDir(config.projectDir),
      enabled: resolveRetainerEnabled(config.retainedClaudeBinary?.enabled),
      ...(typeof config.retainedClaudeBinary?.pruneGraceMs === 'number'
        ? { pruneGraceMs: config.retainedClaudeBinary.pruneGraceMs }
        : {}),
    });
    this.stageBActivation = opts.stageBActivation ?? {
      configured: null, pendingActivation: false, active: false,
      reason: 'unconfigured-dark', artifactDigest: null,
    };
    this.localMachineId = opts.localMachineId ?? (() => 'local');
    this.machineIdProvider = opts.machineId ?? null;
    this.ownerEpochForConversation = opts.ownerEpochForConversation ?? (() => 0);
    this.codexRolloutPathForSession = opts.codexRolloutPathForSession ?? ((session, boundedLookup) => {
      if (!session.claudeSessionId) return null;
      // The live incarnation may use a pooled account home. Looking only in
      // ~/.codex makes a real rollout appear missing and refuses owner input
      // before the durable FIFO can accept it. Never search another account
      // after an explicit pin or an uncertain environment read.
      let codexHome = path.join(os.homedir(), '.codex');
      try {
        const output = withSyncOp(() => execFileSync(
          this.config.tmuxPath,
          ['show-environment', '-t', `=${session.tmuxSession}`, 'CODEX_HOME'],
          { encoding: 'utf-8', timeout: 2000, stdio: ['ignore', 'pipe', 'pipe'] },
        )).replace(/\n$/, '');
        if (output !== '-CODEX_HOME') {
          if (!output.startsWith('CODEX_HOME=')) return null;
          const value = output.slice('CODEX_HOME='.length);
          // An empty or explicitly removed variable uses Codex's normal home.
          if (value) {
            if (!path.isAbsolute(value) || /[\r\n\0]/.test(value)) return null;
            codexHome = value;
          }
        }
      } catch (error) {
        // @silent-fallback-ok: only tmux's named missing-key outcome permits
        // the documented default. A dead pane, timeout or other query error
        // supplies no authority to use a different account's transcript.
        const e = error as { status?: number; stderr?: unknown };
        if (e.status !== 1 || !/unknown variable: CODEX_HOME\s*$/.test(String(e.stderr ?? ''))) return null;
      }
      if (boundedLookup) return findRolloutFileSync(session.claudeSessionId, codexHome);
      return resolveFrameworkTranscriptPath({
        framework: 'codex-cli', sessionId: session.claudeSessionId,
        projectDir: session.cwd ?? this.config.projectDir,
        rootOverride: path.join(codexHome, 'sessions'),
      });
    });
    this.stageCRecoveryEnabled = opts.stageCRecoveryEnabled === true;
    // (A)/(C) tmux-event-loop-resilience wiring — resolved server-side and threaded
    // in. Absent (every 2-arg/test caller) ⇒ the legacy sync hot path runs unchanged.
    this.tmuxAsyncEnabled = opts.tmuxAsyncEnabled === true;
    this.idleThrottleSettleGate = opts.idleThrottleSettleGate === true;
    // UNCONDITIONAL cleanup of the dark idle-throttle settle map on completion — NOT gated
    // on setPromptDetector() (a bare/test wiring may never call it), so a session killed
    // while mid-'wait' can't leak its settle entry.
    this.on('sessionComplete', (session: Session) => { this.idleThrottleSettle.delete(session.tmuxSession); });
    // antigravity-cli job runs: classify the finished run (quota wall → wall the account).
    this.on('sessionComplete', (session: Session) => { this.onAgyJobComplete(session); });
    // A killed job (max duration, reaper) is finished and cleaned up the same way (idempotent: the run is taken once).
    this.on('sessionKilled', (session: Session) => { this.onAgyJobComplete(session); });
    // An agy topic session ended (completed, reaped or killed): finish its quota reservation.
    this.on('sessionComplete', (session: Session) => { this.finishAgySessionReservation(session); });
    this.on('sessionKilled', (session: Session) => { this.finishAgySessionReservation(session); });
    // An agy topic session ended: keep its conversation id on the topic record (the run-logs
    // prune may remove the log before the next respawn reads it).
    this.on('sessionComplete', (session: Session) => { this.captureAgyConversationAtEnd(session); });
    this.on('sessionKilled', (session: Session) => { this.captureAgyConversationAtEnd(session); });
    // requests-C §5: after capture, check the ended topic session's own run log (identity, credit overflow).
    this.on('sessionComplete', (session: Session) => { this.checkAgySessionRunLogAtEnd(session); });
    this.on('sessionKilled', (session: Session) => { this.checkAgySessionRunLogAtEnd(session); });
    this.degradedTmuxGuard = opts.degradedTmuxGuard;
    this.tmuxCallTimeoutMs =
      typeof opts.tmuxCallTimeoutMs === 'number' && Number.isFinite(opts.tmuxCallTimeoutMs) && opts.tmuxCallTimeoutMs > 0
        ? opts.tmuxCallTimeoutMs
        : 9000;
    this.tmuxMaxInFlight =
      typeof opts.tmuxMaxInFlight === 'number' && Number.isFinite(opts.tmuxMaxInFlight) && opts.tmuxMaxInFlight > 0
        ? opts.tmuxMaxInFlight
        : SessionManager.TMUX_MAX_INFLIGHT_DEFAULT;
    // Durable in-flight inject ledger (finding 8d300555) — records survive a
    // server restart in the spawn→ready→inject window; recoverPendingInjects()
    // sweeps them at boot. Mock StateManagers in tests may lack baseDir —
    // fall back to the projectDir-derived state root rather than crashing
    // construction (the ledger path just needs to be stable per install).
    const stateBase = typeof (state as { baseDir?: unknown } | undefined)?.baseDir === 'string'
      ? (state as { baseDir: string }).baseDir
      : path.join(config.projectDir, '.instar');
    this.vaultStateDir = stateBase;
    this.pendingInjects = new PendingInjectStore(path.join(stateBase, 'state'));
    // The projector is deliberately independent of Stage-B actuation. Turning
    // the feature dark must not make a legacy injector blind to live evidence.
    if (!this.stageBActivation.active && fs.existsSync(path.join(stateBase, 'state', 'inbound-delivery.sqlite'))) {
      try {
        const compatibilityLedger = InboundDeliveryStore.open(stateBase);
        try {
          this.pendingInjects.projectLifecycleCompatibility(compatibilityLedger.compatibilityTombstones(), { strictFloor: true });
          if (SWITCHED_OFF_REASONS.has(this.stageBActivation.reason)) {
            const left = closeQueuedAtSwitchOff(stateBase, compatibilityLedger, loadOrCreateDeliveryHmacKey(stateBase));
            this.endedAtSwitchOff = left.ended;
            this.waitingAtSwitchOff = left.waiting;
          }
        } finally {
          compatibilityLedger.close();
        }
      } catch (err) {
        console.error(`[SessionManager] Downgrade compatibility projection failed; rollback remains fenced: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    try {
      if (!this.stageBActivation.active) throw new StageBInactiveError();
      this.placesPerConversation = opts.inboundDeliveryStoreOptions?.maxLiveRowsPerConversation ?? this.placesPerConversation;
    this.inboundDeliveries = opts.openInboundDeliveryStoreForTesting
      ? opts.openInboundDeliveryStoreForTesting(stateBase)
      // A clean-up pass is bounded by its 500 rows; the default 25 ms can run out before it removes one.
      : InboundDeliveryStore.open(stateBase, { gcBudgetMs: 1_000, ...opts.inboundDeliveryStoreOptions });
    this.#cleanDeliveryRecords(DELIVERY_CLEANUP_START_PASSES);
    // Downgrade projector: old pending-inject readers see non-actionable empty
    // tombstones instead of losing delivery IDs or replaying an uncertain body.
    const recorded = this.inboundDeliveries.compatibilityTombstones();
    this.pendingInjects.projectLifecycleCompatibility(recorded, { strictFloor: true });
    // What waited before a restart need not wait for the end of the present answer either.
    for (const { conversationId, deliveryId } of recorded) {
      if (this.inboundDeliveries.get(conversationId, deliveryId)?.transportState === 'prepared') this.waitsIn.add(conversationId);
    }
      this.inboundDeliveryHmacKey = loadOrCreateDeliveryHmacKey(stateBase);
      this.trackedPhysicalEffects = new TrackedPhysicalEffectDispatcher(
        createPhysicalEffectLock(stateBase), this.inboundDeliveries,
      );
      this.codexDeliveryObserver = new CodexDeliveryObserver({
        store: this.inboundDeliveries,
        hmacKey: this.inboundDeliveryHmacKey,
        resolveRolloutPath: (delivery) => {
          const session = this.state.findSessionByTmux(delivery.incarnation);
          return session ? this.codexRolloutPathForSession(session) : null;
        },
        resolveRolloutId: (delivery) => this.state.findSessionByTmux(delivery.incarnation)?.claudeSessionId ?? null,
        bindImportedSuccessor: (delivery) => {
          if (delivery.ownerMachineId !== this.localMachineId()) return false;
          const topicId = Number(delivery.conversationId);
          const expectedIncarnation = Number.isFinite(topicId) ? this.getSessionNameForTopic(topicId) : null;
          if (!expectedIncarnation) return false;
          const successorCandidates = this.state.listSessions({ status: 'running' }).filter((candidate) =>
            candidate.tmuxSession === expectedIncarnation
              && candidate.claudeSessionId === delivery.rolloutId,
          );
          if (successorCandidates.length !== 1) return false;
          const successor = successorCandidates[0];
          if (!successor?.claudeSessionId) return false;
          const rolloutPath = this.codexRolloutPathForSession(successor);
          if (!rolloutPath) return false;
          let baselineOffset: number;
          try { baselineOffset = fs.statSync(rolloutPath).size; } catch { // @silent-fallback-ok: successor is not ready until its pinned rollout exists
            return false;
          }
          return this.inboundDeliveries!.bindImportedRolloutSuccessor({
            conversationId: delivery.conversationId, deliveryId: delivery.deliveryId,
            targetMachineId: delivery.ownerMachineId, ownerEpoch: delivery.ownerEpoch,
            incarnation: successor.tmuxSession, rolloutPath, rolloutId: successor.claudeSessionId, baselineOffset,
          });
        },
        bindLocalBootstrap: (delivery) => this.bindLocalBootstrap(delivery),
        onSustainedFailure: (episode) => this.emit('codexObserverSustainedFailure', episode),
        onRolloutProblem: (problem) => DegradationReporter.getInstance().report({
          feature: 'CodexDeliveryObserver',
          primary: 'Read each Codex transcript to its end to confirm that messages were taken in',
          fallback: problem.kind === 'stalled'
            ? 'Open messages of that conversation are marked unknown; reading starts again at its next message'
            : 'The unknown record is skipped and reading goes on',
          reason: `rollout-schema-unsupported: ${problem.kind}: ${problem.reason}`,
          impact: problem.kind === 'stalled'
            ? 'A message that was typed but not submitted there gets no second try'
            : 'None now; the reader should learn the new record kind',
        }),
        capturePane: (delivery) => {
          const session = this.state.listSessions({ status: 'running' })
            .find((candidate) => candidate.tmuxSession === delivery.incarnation);
          return session ? this.captureCodexComposerFrame(delivery.incarnation) : null;
        },
        capturePaneAsync: async (delivery) => {
          const session = this.state.listSessions({ status: 'running' })
            .find((candidate) => candidate.tmuxSession === delivery.incarnation);
          return session ? this.captureCodexComposerFrameAsync(delivery.incarnation) : null;
        },
      });
      const interrupted = this.inboundDeliveries.reconcileInterruptedEffects();
      if (interrupted.deliveries > 0 || interrupted.attempts > 0) {
        console.warn(
          `[SessionManager] Reconciled ambiguous tmux effects: ${interrupted.deliveries} deliveries, ${interrupted.attempts} key attempts; blind replay is disabled`,
        );
      }
    } catch (err) { // @silent-fallback-ok: inactive is expected control flow; initialization faults are logged and fail closed below
      if (err instanceof StageBInactiveError) {
        this.inboundDeliveries = null;
        this.inboundDeliveryHmacKey = null;
        this.trackedPhysicalEffects = null;
        this.codexDeliveryObserver = null;
      } else {
      // Keep the server reachable, but fail CLOSED before every pane mutation.
      // The caller's existing failed-message/PendingInject path retains input.
      console.error(`[SessionManager] Inbound delivery journal unavailable; tmux injection disabled: ${err instanceof Error ? err.message : String(err)}`);
      this.inboundDeliveries = null;
      this.inboundDeliveryHmacKey = null;
      this.trackedPhysicalEffects = null;
      this.codexDeliveryObserver = null;
      if (err instanceof InboundDeliveryStoreUnavailableError) {
        this.stageBActivation = { ...this.stageBActivation, active: false, reason: err.reason };
      } else {
        this.stageBActivation = { ...this.stageBActivation, active: false, reason: 'startup-schema-failed' };
      }
      }
    }
    // Age-gate kill back-off: default 10 min between re-requests for a kept session
    // (config.ageKillBackoffMinutes; 0 disables → legacy every-tick behavior).
    const backoffMin = typeof config.ageKillBackoffMinutes === 'number' ? config.ageKillBackoffMinutes : 10;
    this.ageKillBackoff = new AgeKillBackoff({ backoffMs: Math.max(0, backoffMin) * 60_000 });
    // Idle-zombie veto-backoff ledger (session-respawn-thrash Fix A). DISABLED
    // CONTRACT (C1): only construct when explicitly enabled — otherwise the field
    // stays undefined and the idle-zombie branch runs its exact prior per-tick
    // behavior. `cooldownMs: 0` is enabled-but-no-cooldown (R4-5), never a disable.
    if (opts.idleKillVetoBackoff?.enabled === true) {
      this.idleKillBackoff = new VetoedKillBackoff({ backoffMs: opts.idleKillVetoBackoff.cooldownMs });
      this.idleKillEscalateAfter = opts.idleKillVetoBackoff.escalateAfterEpisodes;
    }
    if (config.respawnBuildContext?.enabled) {
      this.buildContextStore = new SessionBuildContextStore(state, {
        maxAgeMs: config.respawnBuildContext.maxAgeMs,
        // Per-machine re-key (standby-write-reconciliation §3.3): the id comes
        // from the coordinator/mesh identity via a late-resolving getter.
        machineId: opts.buildContextMachineId ?? null,
      });
    }
    // Minted only during construction and handed into the boot composition root's
    // lexical scope. A caller holding this manager later cannot retrieve it.
    opts.bindTerminateAuthority?.((sessionId, reason, authorityOpts) =>
      this.#terminateSessionInternal(sessionId, reason, authorityOpts));
    opts.bindMaintenanceTickForTesting?.(() => this.#monitorTick());
  }

  /** Per-agent GitHub token env flags for spawned sessions (Phase-3 increment
   *  P3b, option C — per-agent credential isolation). Resolves the agent's OWN
   *  token from its encrypted vault at spawn time; when the vault holds none,
   *  returns [] and the spawn env is unchanged (machine-global gh behavior,
   *  exactly as before). Mirrors the existing credential-injection art
   *  (INSTAR_AUTH_TOKEN / ANTHROPIC_API_KEY via tmux -e). The hardened triage
   *  spawn deliberately does NOT call this — it scrubs credentials. */
  /** Spec feedback-inbox-vault-token §B: the per-run file a job writes to
   *  declare its run failed (`INSTAR_JOB_FAILURE_FILE`), read by
   *  JobScheduler.notifyJobComplete. Named by the unique tmux session. */
  private jobFailureFileEnvFlags(tmuxSession: string): string[] {
    try {
      fs.mkdirSync(jobDeclaredFailureDir(this.vaultStateDir), { recursive: true });
    } catch {
      // @silent-fallback-ok — the job's own write then fails visibly in its
      // transcript; spawning must never depend on this directory.
    }
    return [
      '-e', `${JOB_FAILURE_FILE_ENV}=${jobDeclaredFailurePath(this.vaultStateDir, tmuxSession)}`,
      '-e', `${JOB_SKIP_FILE_ENV}=${jobDeclaredSkipPath(this.vaultStateDir, tmuxSession)}`,
    ];
  }

  private ghTokenEnvFlags(): string[] {
    const token = resolveGhTokenFromVault(this.vaultStateDir);
    return token ? ['-e', `GH_TOKEN=${token}`] : [];
  }

  /** durable-conversation-identity §7 (R4-M3): the per-session bind-token env
   *  flags (`INSTAR_BIND_TOKEN`). The token scopes durable-state opens
   *  (`POST /commitments` on a minted id) to the session's OWN authenticated
   *  bootstrap conversation set. Empty when no minter is wired or the spawn
   *  carries no bootstrap conversation — a token-less spawn rides the gate's
   *  legacy lane; a failed mint NEVER blocks a spawn. */
  private bindTokenEnvFlags(tmuxSession: string, bootstrapConversationIds: number[]): string[] {
    if (!this.config.mintBindToken || bootstrapConversationIds.length === 0) return [];
    try {
      const token = this.config.mintBindToken(tmuxSession, bootstrapConversationIds);
      return token ? ['-e', `INSTAR_BIND_TOKEN=${token}`] : [];
    } catch {
      // @silent-fallback-ok — a failed token mint degrades to a token-less
      // spawn (the §7 legacy lane, loud at bind time); never a blocked spawn.
      return [];
    }
  }

  /** Lazily-constructed tri-state liveness oracle (UNIFIED-SESSION-LIFECYCLE §P1).
   *  Backs the boot purge and isSessionAliveAsync so a slow/unreachable tmux is
   *  treated as `indeterminate`, never `dead`. */
  private _livenessOracle: SessionLivenessOracle | null = null;
  private get livenessOracle(): SessionLivenessOracle {
    if (!this._livenessOracle) {
      this._livenessOracle = new SessionLivenessOracle(
        { tmuxPath: this.config.tmuxPath, exec: execFileAsync },
        this.config.liveness,
      );
    }
    return this._livenessOracle;
  }

  /** Test/DI seam: inject a liveness oracle (e.g. one with a scripted exec).
   *  Production builds the oracle lazily from config; this lets unit tests drive
   *  the alive/dead/indeterminate verdicts deterministically. */
  setLivenessOracle(oracle: SessionLivenessOracle): void {
    this._livenessOracle = oracle;
  }

  /**
   * The SOLE funnel for hot-path tmux calls (tmux-event-loop-resilience §A).
   * Tri-state, modeled on SessionLivenessOracle.classify: `success` and
   * `definitely-absent` are the only POSITIVE signals; everything else —
   * timeout, server-unreachable, unknown error — is `indeterminate`, and a
   * caller keying a destructive action on the result MUST treat `indeterminate`
   * as KEEP (never reap). A timeout becomes `indeterminate`, NEVER
   * `definitely-absent`.
   *
   * `killSignal: 'SIGKILL'` is essential — a plain `timeout` sends SIGTERM,
   * which a wedged tmux ignores, so the call would never actually return inside
   * the bound. SIGKILL guarantees the 9s ceiling. Reuses the module-level
   * `execFileAsync` (no second promisify). The `observeTmuxCall` calls feed the
   * (C) DegradedTmuxGuard latency signal; optional-chained so (A) is independent
   * of whether (C) is wired yet (until then the calls are a no-op).
   */
  private async tmuxExecAsync(args: string[], opts: { timeoutMs?: number; maxBuffer?: number } = {}): Promise<TmuxOutcome> {
    const timeout = opts.timeoutMs ?? this.tmuxCallTimeoutMs;
    const t0 = Date.now();
    try {
      const { stdout } = await execFileAsync(this.config.tmuxPath, args, { timeout, killSignal: 'SIGKILL', ...(opts.maxBuffer ? { maxBuffer: opts.maxBuffer } : {}) });
      this.degradedTmuxGuard?.observeTmuxCall(Date.now() - t0, 'success');
      return { state: 'success', stdout };
    } catch (err) {
      const e =
        err && typeof err === 'object'
          ? (err as { stderr?: string; message?: string; killed?: boolean; signal?: string })
          : {};
      const msg = (e.stderr || e.message || String(err)).toString();
      if (args[0] === 'show-environment' && args[1] === '-g' && args[2] === 'CLAUDE_CONFIG_DIR'
          && /^unknown variable: CLAUDE_CONFIG_DIR$/.test(msg.trim())) {
        this.degradedTmuxGuard?.observeTmuxCall(Date.now() - t0, 'success');
        return { state: 'success', stdout: '' };
      }
      // A definitive negative: the tmux server answered and named the session
      // absent. Treated as a SUCCESSFUL probe for latency (the call returned fast
      // with a real answer; it is not a slow/degraded call).
      if (tmuxSaysSessionGone(err)) {
        this.degradedTmuxGuard?.observeTmuxCall(Date.now() - t0, 'success');
        return { state: 'definitely-absent', reason: msg.slice(0, 120) };
      }
      // Everything else is indeterminate. A SIGKILL (our timeout) sets
      // killed===true / signal==='SIGKILL' — flag it as a killed-client so the
      // guard counts the degraded-call signal distinctly from a generic error.
      const killed = e.killed === true || e.signal === 'SIGKILL' || /SIGKILL/.test(msg);
      this.degradedTmuxGuard?.observeTmuxCall(Date.now() - t0, killed ? 'killed-client' : 'indeterminate');
      if (this.tmuxAsyncEnabled) {
        featureEvidence.recordAtMostEvery('monitoring.tmuxResilience.asyncHotPath', killed ? 'timeout' : 'indeterminate', 300_000, {
          kind: killed ? 'fired' : 'error',
          reason: killed ? 'bounded-call-timed-out-and-killed' : 'tmux-call-failed-indeterminate',
          context: { op: args[0] ?? 'unknown', elapsedMs: Date.now() - t0, timeoutMs: timeout, inFlight: this.tmuxInflightCount },
        });
      }
      return { state: 'indeterminate', reason: msg.slice(0, 120) };
    }
  }

  /**
   * Single-flight + max-in-flight wrapper around `tmuxExecAsync` (§A).
   * Coalesces concurrent calls per `(op, tmuxSession)` so a tick that probes the
   * same session twice issues ONE subprocess; the key MUST include the op so a
   * destructive op never shares an in-flight Promise with a read of the same
   * session. When the live in-flight count is at the ceiling, resolves
   * `{state:'indeterminate', reason:'max-inflight'}` WITHOUT spawning — fail
   * CLOSED toward KEEP, never toward reap, and a hard cap on how many
   * subprocesses the hot path can fan out (never MORE than today).
   */
  private async tmuxExecCoalesced(
    op: string,
    tmuxSession: string,
    args: string[],
    opts: { timeoutMs?: number; maxBuffer?: number } = {},
  ): Promise<TmuxOutcome> {
    const key = `${op}:${tmuxSession}`;
    const existing = this.tmuxInflight.get(key);
    if (existing) return existing;
    if (this.tmuxInflightCount >= this.tmuxMaxInFlight) {
      return { state: 'indeterminate', reason: 'max-inflight' };
    }
    this.tmuxInflightCount += 1;
    const p = this.tmuxExecAsync(args, opts).finally(() => {
      this.tmuxInflight.delete(key);
      this.tmuxInflightCount = Math.max(0, this.tmuxInflightCount - 1);
    });
    this.tmuxInflight.set(key, p);
    return p;
  }

  /** Effective idle-at-prompt kill threshold (config override or hardcoded default) */
  private get effectiveIdleKillMinutes(): number {
    return this.config.idlePromptKillMinutes ?? FALLBACK_IDLE_PROMPT_KILL_MINUTES;
  }

  /** Effective idle-at-prompt kill threshold for sessions bound to a live messaging topic.
   *  Much higher than the default — topic-bound sessions sit at the prompt waiting for the
   *  next user message; that's the healthy state, not a zombie. */
  private get effectiveBoundIdleKillMinutes(): number {
    return this.config.idlePromptKillMinutesBoundToTopic ?? FALLBACK_IDLE_PROMPT_KILL_MINUTES_BOUND_TO_TOPIC;
  }

  /** Effective absolute max session duration (config override or hardcoded default) */
  private get effectiveMaxDurationMinutes(): number {
    return this.config.defaultMaxDurationMinutes ?? FALLBACK_MAX_DURATION_MINUTES;
  }

  /**
   * Wire the WorktreeManager into spawnSession. When set, every spawned session
   * resolves to an isolated worktree (PARALLEL-DEV-ISOLATION-SPEC.md, AC-1).
   *
   * @param shimRoot Filesystem root for per-session shim directories
   *                 (e.g. `<stateDir>/session-shims/`). When unset, no PATH shim
   *                 is injected (degrades to non-isolated mode for back-compat).
   */
  setWorktreeManager(
    wm: import('./WorktreeManager.js').WorktreeManager,
    shimRoot: string | null = null,
  ): void {
    this.worktreeManager = wm;
    this.shimRoot = shimRoot;
  }

  /**
   * Per-session shim (PARALLEL-DEV-ISOLATION-SPEC.md "Phase D: Mandatory destructive
   * command interception"). Creates `<shimDir>/git`, `<shimDir>/rm`, and a `.shellrc`
   * that defines bash functions overriding any user-shell aliases. Sourcing happens
   * via `BASH_ENV` env var (set in tmux spawn).
   */
  private installSessionShim(shimDir: string, fencingToken: string): void {
    fs.mkdirSync(shimDir, { recursive: true });

    // Resolve the absolute path to the destructive-command shim runner.
    // Walk up from the SessionManager source location to find package root.
    const shimRunner = this.resolveShimRunner();

    // git wrapper
    const gitShim = `#!/bin/sh
exec "${shimRunner}" git "$@"
`;
    fs.writeFileSync(path.join(shimDir, 'git'), gitShim, { mode: 0o755 });

    // rm wrapper
    const rmShim = `#!/bin/sh
exec "${shimRunner}" rm "$@"
`;
    fs.writeFileSync(path.join(shimDir, 'rm'), rmShim, { mode: 0o755 });

    // BASH_ENV-sourced rcfile to override shell aliases (handles `alias git=…` cases)
    const shellrc = `# instar parallel-dev session shim
export INSTAR_FENCING_TOKEN="${fencingToken}"
git() { "${shimRunner}" git "$@"; }
rm()  { "${shimRunner}" rm  "$@"; }
`;
    fs.writeFileSync(path.join(shimDir, '.shellrc'), shellrc, { mode: 0o644 });
  }

  private resolveShimRunner(): string {
    // Walk from this file up to project root, then look for scripts/destructive-command-shim.js
    let dir = __dirname;
    for (let i = 0; i < 6; i++) {
      const candidate = path.join(dir, 'scripts', 'destructive-command-shim.js');
      if (fs.existsSync(candidate)) return candidate;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    // Fallback to a not-yet-installed sentinel; shim wrappers will fail loudly
    return '/usr/local/bin/instar-destructive-command-shim';
  }

  /**
   * Set the InputGuard for cross-topic injection defense.
   * Must be called after construction with state dir info.
   */
  setInputGuard(guard: InputGuard, registryPath: string): void {
    this.inputGuard = guard;
    this.registryPath = registryPath;
  }

  /**
   * Set the subagent checker callback for zombie cleanup awareness.
   * When set, the zombie cleanup will skip sessions that have active subagents.
   * Must be called after SubagentTracker is constructed.
   */
  setSubagentChecker(checker: (session: Session) => boolean): void {
    this.subagentChecker = checker;
  }

  /**
   * Set the topic-binding checker — used by the zombie-kill loop to distinguish
   * sessions that are waiting for the next message from a live conversation
   * (healthy "idle at prompt") from sessions that have nothing to do (zombies).
   *
   * When the checker returns a non-null identifier for a session, the kill
   * threshold is extended to {@link effectiveBoundIdleKillMinutes} (default 24h).
   * This is a structural exemption — the binding is an authoritative fact, not a
   * judgment call. If Claude truly dies inside the tmux pane, isSessionAlive in
   * the bridge's message-routing path will detect it and trigger a clean respawn.
   *
   * Must be called after the messaging adapter is constructed.
   */
  setTopicBindingChecker(checker: (tmuxSession: string) => string | number | null): void {
    this.topicBindingChecker = checker;
  }

  /**
   * Wire the subscription-pool pinning resolver (Subscription & Auth Standard).
   * Called from server startup ONLY when `subscriptionPool.pinSessionsToPool` is
   * enabled, so leaving it unwired keeps spawns on the default config (no-op).
   * The resolver picks the optimal pool account (the scheduler's reset-date /
   * headroom score) at spawn time and returns its configHome + id, or null.
   */
  setMemoryPrivacy(wiring: NonNullable<SessionManager['memoryPrivacyWiring']>): void {
    this.memoryPrivacyWiring = wiring;
  }

  /**
   * The audience for a session about to start, and everything that follows from
   * it. Computed here for every interactive spawn, so a caller that passes no
   * place lands on `none` rather than on full reach. Null when unwired.
   */
  private confinedSpawnsRefused = false;

  /** A machine that cannot serve a team starts nothing in a confined conversation (team-roles-and-access, "Step 2b"). */
  refuseConfinedSpawns(): void { this.confinedSpawnsRefused = true; }

  private planMemorySession(framework: string, tmuxSession: string, input: SessionPlaceInput): MemorySessionPlan | null {
    const wiring = this.memoryPrivacyWiring;
    // Before the off-switch check: with privacy off a confined conversation cannot be confined at all.
    if (wiring?.confinement?.refuseSpawn(input, wiring.privacy.enabled && !this.confinedSpawnsRefused)) throw new MemoryPrivacyUnavailableError(framework);
    if (!wiring || !wiring.privacy.enabled) return null;
    const place = wiring.privacy.placeFor(input, wiring.telegramGroupKey());
    const audience = wiring.privacy.audienceFor(place);
    const placeKey = 'placeKey' in place ? place.placeKey : null;
    console.log(`[memory-privacy] session=${tmuxSession} place=${place.kind} audience=${audience.kind}`);
    const dropResume = wiring.privacy.audienceChanged(placeKey, audience);
    if (!isScopedAudience(audience)) return { audience, placeKey, dropResume, scopeDir: null, settingsPath: null };
    if (framework !== 'claude-code' || !wiring.sandboxReady()) {
      throw new MemoryPrivacyUnavailableError(framework);
    }
    const scopeDir = wiring.privacy.ensureScopeDir(audience, tmuxSession);
    if (!scopeDir) throw new Error('memory-session-launch-missing: no scope folder for a scoped audience');
    const settingsDir = path.join(path.dirname(scopeDir), '.settings');
    fs.mkdirSync(settingsDir, { recursive: true, mode: 0o700 });
    const settingsPath = path.join(settingsDir, `${tmuxSession}.json`);
    const settings = buildMemorySessionSettings({
      agentHome: this.config.projectDir,
      scopeDir,
      homeDir: os.homedir(),
      agentHomeEntries: fs.readdirSync(this.config.projectDir),
      replyScripts: wiring.replyScripts(),
      tempRoots: ['/tmp', '/private/tmp', '/var/tmp', '/private/var/tmp', '/var/folders', '/private/var/folders'],
    });
    fs.writeFileSync(settingsPath, JSON.stringify(settings), { mode: 0o600 });
    return { audience, placeKey, dropResume, scopeDir, settingsPath };
  }

  /**
   * With memory privacy off, end any session still inside the boundary. It would keep
   * its sandbox and its limited token through a restart, so turning the setting off
   * would not reach it. Runs at boot. The next message starts an ordinary session.
   */
  async retireBoundedSessionsWhenPrivacyOff(): Promise<string[]> {
    const wiring = this.memoryPrivacyWiring;
    if (!wiring || wiring.privacy.enabled) return [];
    const retired: string[] = [];
    for (const session of this.listRunningSessions()) {
      if (!session.memoryScopeDir) continue;
      if (await this.retireMemorySession(session)) retired.push(session.name);
    }
    return retired;
  }

  /**
   * End every running session whose audience no longer matches, so a session that
   * loaded wider memory cannot answer a new reader. Runs on a flip and at boot,
   * before any waiting message is delivered.
   */
  async retireSessionsForAudienceChange(): Promise<string[]> {
    const wiring = this.memoryPrivacyWiring;
    if (!wiring?.privacy.enabled) return [];
    const retired: string[] = [];
    const multiPerson = wiring.privacy.isMultiPerson();
    for (const session of this.listRunningSessions()) {
      // Another agent's session without a place has owner reach and a way to reply to that
      // agent, so on a multi-person agent it ends too, headless or not (memory-privacy-agent-places §3).
      if (multiPerson && isUnplacedPeerOriginSession(session)) {
        if (await this.retireMemorySession(session)) retired.push(session.name);
        continue;
      }
      if (session.jobSlug || session.launchLane) continue;
      const input: SessionPlaceInput = session.memoryPlaceInput ?? {
        telegramTopicId: session.telegramTopicId,
        slackChannelId: session.slackChannelId ?? wiring.slackChannelForSession?.(session.tmuxSession) ?? undefined,
      };
      const expected = audienceKey(wiring.privacy.audienceFor(wiring.privacy.placeFor(input, wiring.telegramGroupKey())));
      if (expected === (session.memoryAudience ?? 'open')) continue;
      if (await this.retireMemorySession(session)) retired.push(session.name);
    }
    if (multiPerson) {
      for (const name of this.peerOriginRetirer?.() ?? []) retired.push(name);
    }
    return retired;
  }

  /**
   * Ends peer-origin work this manager does not track as sessions (pipe-mode sessions),
   * returning their names. Wired by the server; called on the multi-person flip.
   */
  private peerOriginRetirer: (() => string[]) | null = null;
  setPeerOriginRetirer(fn: (() => string[]) | null): void {
    this.peerOriginRetirer = fn;
  }

  /**
   * Headless lanes are reached only by jobs and agent-token callers, so they run as
   * `system`. Hooks read this: on a multi-person agent, no scope means no injection.
   */
  /** The validated machine id for the telemetry export, or null when unavailable
   *  (skill-learning slice 0, decision 18). Validation is `^[\w-]{1,64}$` — the same
   *  rule the telemetry hook applies on read — so a malformed identity never reaches
   *  a shell environment. */
  private telemetryMachineId(): string | null {
    if (!this.machineIdProvider) return null;
    let id: string | null | undefined;
    try { id = this.machineIdProvider(); }
    catch { return null; /* @silent-fallback-ok — an unreadable identity omits the export; the spawn itself is unaffected */ }
    return typeof id === 'string' && TELEMETRY_MACHINE_ID_RE.test(id) ? id : null;
  }

  /** tmux `-e` flags for `INSTAR_MACHINE_ID` (when the provider yields a valid id)
   *  and `INSTAR_TOPIC_ID` (when the spawn knows a numeric topic). Both are omitted
   *  rather than exported blank, so a consumer's "absent" branch is the only
   *  degraded path it needs. */
  /**
   * Run one `tmux new-session` with a bounded client wait (docs/specs/lease-git-off-event-loop.md §2.3).
   * The client gets NEW_SESSION_TIMEOUT_MS, enforced with SIGKILL so a client that ignores SIGTERM still
   * returns control to the server's only thread. Only a timeout takes the new path: the session's own
   * INSTAR_SESSION_ID (set by this spawn's `-e` flag) decides whether tmux created THIS attempt's session
   * slowly. Anything else is unconfirmed — never mistaken for this attempt — and throws a distinct error the
   * callers' existing failure handling catches. No recheck sleep and no late kill: names are stable per
   * topic/job, so killing later could hit a session someone has since adopted.
   */
  runBoundedNewSession(args: string[], tmuxSession: string, attemptId: string): void {
    // Every tmux session is created here, and a name can come back under another engine (the
    // Chief of Staff went from Claude to Codex under one name on 15 Dec 2026). Forget the engine
    // remembered for this name, so the first lookup reads the new session's own INSTAR_FRAMEWORK.
    // A stale entry made a Codex session get Claude's paste-and-submit steps and no stuck-draft
    // recovery, and made the never-silent watcher check the wrong engine's sign-in.
    this.sessionFrameworkCache?.delete(tmuxSession);
    // The `-e` credentials go through a private file, never this client's argv (src/core/tmuxPrivateLaunch.ts).
    // A file that cannot be prepared throws before tmux runs, and the caller refuses the spawn.
    const launch = prepareTmuxPrivateLaunch(args, { execInUse: execFileSync });
    try {
      withSyncOp(() => execFileSync(this.config.tmuxPath, launch.argv, { encoding: 'utf-8', timeout: SessionManager.NEW_SESSION_TIMEOUT_MS, killSignal: 'SIGKILL' }), 'tmux.new-session');
      return;
    } catch (err) {
      if (!isExecTimeout(err)) throw err; // any other tmux error keeps today's path
    } finally {
      launch.cleanup();
    }
    let observed: string | null = null;
    try {
      const out = withSyncOp(() => execFileSync(this.config.tmuxPath, ['show-environment', '-t', `=${tmuxSession}`, 'INSTAR_SESSION_ID'], { encoding: 'utf-8', timeout: SessionManager.NEW_SESSION_LOOKUP_TIMEOUT_MS, killSignal: 'SIGKILL' }), 'tmux.lookup');
      const m = /^INSTAR_SESSION_ID=(.*)$/m.exec(out);
      observed = m ? m[1].trim() : null;
    } catch {
      // @silent-fallback-ok — an absent session or a timed-out lookup is reported below as unconfirmed.
      observed = null;
    }
    if (observed === attemptId) {
      console.log(`[SessionManager] tmux new-session for ${tmuxSession} passed its ${SessionManager.NEW_SESSION_TIMEOUT_MS}ms client wait but the session carries this attempt's id — continuing (slow create).`);
      return;
    }
    console.warn(`[SessionManager] tmux new-session for ${tmuxSession} unconfirmed after ${SessionManager.NEW_SESSION_TIMEOUT_MS}ms (attempt ${attemptId}; lookup saw ${observed === null ? 'no session or no answer' : 'another attempt'}). A late session is left to duplicate-session handling.`);
    throw new Error(`tmux session creation unconfirmed after ${Math.round(SessionManager.NEW_SESSION_TIMEOUT_MS / 1000)} s`);
  }

  /**
   * CMT-169 (car 1 of CMT-136): a tmux server keeps the argv of the client that started it for its
   * whole life, and every spawn's `new-session` argv carries `-e` secrets (INSTAR_AUTH_TOKEN and
   * others). So before every `new-session`, prove that a persistent server (`exit-empty off`, read
   * back) is already up, starting one from a clean argv when none runs. The `-e` values themselves
   * stay: SEC-107 detection and the login refresh read them back from the session environment.
   * When the server cannot be proven, this THROWS TmuxCleanServerUnavailableError and each caller's
   * catch refuses the spawn before `new-session` runs (fail closed, Identity 6bafe147). Logic and
   * accepted residuals: src/core/tmuxCleanServer.ts.
   */
  private ensureCleanTmuxServer(): void {
    runCleanTmuxServerCheck(this.config.tmuxPath);
  }

  /** Client wait for `tmux new-session` (spec §2.3): worst case on the thread is this plus the lookup. */
  static NEW_SESSION_TIMEOUT_MS = 10_000;
  /** Identity lookup after a new-session timeout, same 5 s as other tmux calls. */
  static NEW_SESSION_LOOKUP_TIMEOUT_MS = 5_000;

  private telemetryIdentityEnvFlags(topicId?: number | 'platform' | null): string[] {
    const flags: string[] = [];
    const machineId = this.telemetryMachineId();
    if (machineId) flags.push('-e', `INSTAR_MACHINE_ID=${machineId}`);
    if (typeof topicId === 'number' && Number.isSafeInteger(topicId)) flags.push('-e', `INSTAR_TOPIC_ID=${topicId}`);
    return flags;
  }

  private memorySystemEnvFlags(): string[] {
    const privacy = this.memoryPrivacyWiring?.privacy;
    return privacy?.enabled && privacy.isMultiPerson() ? ['-e', 'INSTAR_MEMORY_SCOPE=system'] : [];
  }

  private async retireMemorySession(session: Session): Promise<boolean> {
    const result = await this.#terminateSessionInternal(session.id, 'memory-audience-changed', {
      finalStatus: 'killed', disposition: 'terminal', workEvidence: [], memoryAudienceClose: true,
    });
    return result.terminated;
  }

  /**
   * The per-message check: the live session for a place must match its audience.
   * False means it could not be ended, and the message must not be delivered to it.
   */
  async retireSessionUnlessAudience(tmuxSession: string, audience: string): Promise<boolean> {
    const session = this.listRunningSessions().find((s) => s.tmuxSession === tmuxSession || s.name === tmuxSession);
    if (!session) return true;
    if ((session.memoryAudience ?? 'open') === audience) return true;
    // Job and headless work is left running, but it has owner reach, so it must not
    // receive a message from a place that is scoped.
    if (session.jobSlug || session.launchLane) return !/^(person:|place:|none$)/.test(audience);
    return this.retireMemorySession(session);
  }

  /** Memory privacy: a scoped session reads its files from its own inbox. */
  registerMemoryInboundFile(place: string, filePath: string): void {
    if (!this.memoryPrivacyWiring?.privacy.enabled) return;
    try {
      const now = Date.now();
      for (const [key, claim] of this.memoryInboundClaims) {
        if (now - claim.claimedAt > 10 * 60_000) this.memoryInboundClaims.delete(key);
      }
      const real = fs.realpathSync(filePath);
      const info = fs.lstatSync(filePath);
      if (!info.isFile() || info.nlink !== 1) return;
      this.memoryInboundClaims.set(real, { place, dev: info.dev, ino: info.ino, size: info.size, mtimeMs: info.mtimeMs, claimedAt: now });
    } catch { /* A missing attachment cannot be claimed. */ }
  }

  private withInboundFilesInScope(tmuxSession: string, text: string): string {
    if (!this.memoryPrivacyWiring) return text;
    const session = this.listRunningSessions().find((s) => s.tmuxSession === tmuxSession);
    const scopeDir = session?.memoryScopeDir;
    if (!scopeDir) return text;
    const place = session.telegramTopicId !== undefined ? `telegram:${session.telegramTopicId}`
      : session.slackChannelId ? `slack:${session.slackChannelId}` : null;
    const projectState = path.join(this.config.projectDir, '.instar');
    const roots = memorySessionInboundRoots(this.config.stateDir ?? projectState);
    if (this.config.stateDir && this.config.stateDir !== projectState) roots.push(path.join(projectState, 'telegram-inbound'));
    const staged = moveInboundFilesIntoScope(text, scopeDir, roots, Date.now(), (real, info) => {
      const claim = this.memoryInboundClaims.get(real);
      return !!place && claim?.place === place && Date.now() - claim.claimedAt <= 10 * 60_000 && claim.dev === info.dev && claim.ino === info.ino
        && claim.size === info.size && claim.mtimeMs === info.mtimeMs;
    });
    if (staged === text && !/\b(?:file|document|photo|image|attachment)\b/i.test(text)) return staged;
    return `${staged}\n[File access: If one referenced file fails to open, retry that file once. Then say which file failed and ask the sender to resend it. Do not conclude that other files cannot open in this session.]`;
  }

  /**
   * The inbox of a confined conversation's scope folder, or null when it is not confined. `key` is an
   * app conversation key or `telegram:<topic>`, the forms the conversation store uses.
   */
  confinedInboxFor(key: string): string | null {
    const wiring = this.memoryPrivacyWiring;
    if (!wiring?.confinement || !wiring.privacy.enabled) return null;
    const input: SessionPlaceInput = key.startsWith('telegram:') ? { telegramTopicId: Number(key.slice(9)) } : { memoryPlaceKey: `app:${key}` };
    const place = wiring.confinement.place(input);
    if (!place) return null;
    const scopeDir = wiring.privacy.ensureScopeDir(wiring.privacy.audienceFor(place), 'inbox');
    return scopeDir ? path.join(scopeDir, 'inbox') : null;
  }

  /** The audience kind a place would get, for callers that shape what they send there. */
  memoryAudienceKind(input: SessionPlaceInput): MemoryAudience['kind'] {
    const wiring = this.memoryPrivacyWiring;
    if (!wiring?.privacy.enabled) return 'open';
    return wiring.privacy.audienceFor(wiring.privacy.placeFor(input, wiring.telegramGroupKey())).kind;
  }

  /** Sessions whose output may feed agent-wide digests: never one inside the boundary. */
  sessionsForAgentDigests(): Session[] {
    return this.listRunningSessions().filter((s) => this.feedsAgentDigests(s));
  }

  /** The same rule for one session, for callers holding a finished one. */
  feedsAgentDigests(session: Pick<Session, 'memoryScopeDir'>): boolean {
    return !session.memoryScopeDir;
  }

  /** See MemoryPrivacy.settingsNameSeveral. Without the wiring nobody knows, which counts as several. */
  settingsNameSeveralPeople(): boolean {
    return this.memoryPrivacyWiring?.privacy.settingsNameSeveral() ?? true;
  }

  /** What the status route reports. No people's names beyond the owner's id. */
  memoryPrivacyStatus(): { enabled: boolean; multiPerson: boolean; ownerUserId: string | null; sandboxReady: boolean; blocker: string | null; fix: string | null; agentSessions: AgentSessionsStatus } {
    const wiring = this.memoryPrivacyWiring;
    if (!wiring) return { enabled: false, multiPerson: false, ownerUserId: null, sandboxReady: false, blocker: null, fix: null, agentSessions: 'owner-reach' };
    const reason = scopedSessionBlocker(wiring, this.config.framework);
    const ready = reason === null;
    const unsupported = reason === 'framework';
    return {
      enabled: wiring.privacy.enabled,
      multiPerson: wiring.privacy.isMultiPerson(),
      ownerUserId: wiring.privacy.ownerUserId(),
      sandboxReady: ready,
      blocker: unsupported ? 'framework' : wiring.blocker?.() ?? null,
      fix: unsupported ? memoryFixText({ blocker: 'framework', platform: process.platform, floor: '' }) : wiring.fix?.() ?? null,
      // Self-contained on purpose: reads only the wiring and config (callers borrow this method).
      agentSessions: agentSessionsStatus({
        multiPerson: Boolean(wiring.privacy.enabled && wiring.privacy.isMultiPerson()),
        refuseAgentSessions: wiring.privacy.refuseAgentSessions?.() ?? false,
        scopedSessionsReady: ready,
      }),
    };
  }

  /**
   * Whether another agent's message may run in a place of its own, decided live
   * (memory-privacy-agent-places §1). `trust` is the peer's trust profile, or null.
   */
  peerPlaceAdmission(fingerprint: string | null, trust: { source: string | null; level: string | null } | null): PeerAdmission {
    return decidePeerAdmission({
      multiPerson: this.isMultiPersonAgent(),
      fingerprint,
      trust,
      refuseAgentSessions: this.memoryPrivacyWiring?.privacy.refuseAgentSessions() ?? false,
      scopedSessionsReady: this.scopedSessionsReady(),
    });
  }

  /** `memoryPrivacy.linkedPeerReplies`, read live. */
  linkedPeerReplies(): 'deliver' | 'post-only' {
    return this.memoryPrivacyWiring?.privacy.linkedPeerReplies() ?? 'deliver';
  }

  /**
   * A scoped session can start here: the interactive framework is claude-code and the
   * sandbox works. The same predicate gates another agent's place (memory-privacy-agent-places §1).
   */
  scopedSessionsReady(): boolean {
    return scopedSessionsReadyFor(this.memoryPrivacyWiring, this.config.framework);
  }

  memoryPrivacyRecovery(): MemoryPrivacyRecovery | null {
    return this.memoryPrivacyWiring?.recovery?.() ?? null;
  }

  /** New sessions launch from this binary. Live sessions keep the one they started with. */
  setClaudeBinary(binaryPath: string): void {
    this.config.claudePath = binaryPath;
    if (this.config.frameworkBinaryPaths?.['claude-code']) this.config.frameworkBinaryPaths['claude-code'] = binaryPath;
  }

  /** True when memory privacy is on and more than one person can reach this agent. */
  isMultiPersonAgent(): boolean {
    const privacy = this.memoryPrivacyWiring?.privacy;
    return Boolean(privacy?.enabled && privacy.isMultiPerson());
  }

  /** Clean up after a session that ran inside the boundary. */
  releaseMemorySession(session: Pick<Session, 'id' | 'memoryScopeDir' | 'memorySettingsPath' | 'memoryAudience'>): void {
    if (!session.memoryScopeDir) return;
    const privacy = this.memoryPrivacyWiring?.privacy;
    if (privacy && !privacy.sessionReplied(session.id)) {
      featureEvidence.record('memoryPrivacy', { kind: 'error', reason: 'session ended with no reply', context: { audience: session.memoryAudience ?? null } });
    }
    privacy?.revokeSessionTokens(session.id);
    const op = 'SessionManager.releaseMemorySession';
    if (session.memorySettingsPath) SafeFsExecutor.safeRmSync(session.memorySettingsPath, { force: true, operation: op });
    if (session.memoryAudience === 'none') SafeFsExecutor.safeRmSync(session.memoryScopeDir, { recursive: true, force: true, operation: op });
  }

  setSpawnAccountResolver(resolver: (ctx?: SpawnPlacementContext) => { configHome: string; accountId: string } | null): void {
    this.spawnAccountResolver = resolver;
  }

  /**
   * Framework of a pool account, by id or by config home (null = not a pool account / unknown).
   * Wired at boot from the subscription pool. Used to refuse a caller-supplied account whose
   * framework differs from the session being started (2026-11-28 Mama topic 144319: a Codex
   * topic respawned tagged with a Claude account and landed on the Codex sign-in menu).
   */
  private accountFrameworkLookup: AccountFrameworkLookup | null = null;

  setAccountFrameworkLookup(lookup: AccountFrameworkLookup | null): void {
    this.accountFrameworkLookup = lookup;
  }

  /** A one-line reason when a caller-supplied account or home is of another framework (see accountFrameworkMatch). */
  private explicitAccountFrameworkMismatch(framework: string, accountId: string | undefined, configHome: string | undefined): string | null {
    return accountFrameworkMismatch(this.accountFrameworkLookup, framework, accountId, configHome);
  }

  /** The previous record's account, only when that record is the conversation being resumed (same Claude session id). */
  private previousSessionAccount(tmuxSession: string, resumeSessionId?: string): string | null {
    if (!resumeSessionId) return null;
    try {
      const prev = this.state.findSessionByTmux(tmuxSession);
      return prev?.claudeSessionId === resumeSessionId ? (prev.subscriptionAccountId ?? null) : null;
    } catch { return null; } // @silent-fallback-ok: an unreadable record means no preference, the normal pick
  }

  /**
   * The pool account a new Claude session is pinned to, or null. While Always available's code is the
   * agent's Claude sign-in it overrides the pool (create-agent-accounts-and-always-on §B.4): the session
   * runs on that code, so it is not tagged with a pool account it doesn't use.
   */
  private poolAccountForSpawn(ctx?: SpawnPlacementContext): { configHome: string; accountId: string } | null {
    if (!this.spawnAccountResolver) return null;
    if (this.config.stateDir && alwaysAvailableTokenInUse(this.config.stateDir, this.config.anthropicApiKey)) return null;
    return this.spawnAccountResolver(ctx);
  }

  /** How sessions of a pool account start with its own token (accountSetupToken.ts forSession). */
  setAccountTokenSource(source: ((accountId: string) => { token: string | null } | null) | null): void {
    this.accountTokenSource = source;
  }

  private accountTokenSource: ((accountId: string) => { token: string | null } | null) | null = null;

  private ownTokenOf(accountId: string | null | undefined): { token: string | null } | null {
    if (!accountId || !this.accountTokenSource) return null;
    try { return this.accountTokenSource(accountId); }
    catch { return { token: null }; } // @silent-fallback-ok: not known whether a token is set, so no key of anybody else steps in
  }

  /** Started with the sign-in of its own account although a key may be configured: the token, or the stored sign-in in its place. */
  onAccountSignIn(tmuxSession: string): boolean {
    const rec = this.state.findSessionByTmux(tmuxSession);
    return rec?.credentialSource === 'account-token'
      || (rec?.credentialSource === 'store' && this.ownTokenOf(rec.subscriptionAccountId) !== null);
  }

  /**
   * What a Claude start signs in with, and the record of it, from ONE decision. An account that is set to
   * start with its own token: that token, or its own stored sign-in when the token cannot be used; never the
   * configured key and never a configured address. Every other start: the configured key, else the stored
   * sign-in. The flags reach tmux through the private launch file.
   */
  private claudeSignIn(accountId?: string | null): { env: string[]; source: 'store' | 'env' | 'account-token' } {
    const own = this.ownTokenOf(accountId);
    if (own) return { env: ['-e', `CLAUDE_CODE_OAUTH_TOKEN=${own.token ?? ''}`, '-e', 'ANTHROPIC_API_KEY=', '-e', 'ANTHROPIC_BASE_URL='], source: own.token ? 'account-token' : 'store' };
    const key = this.config.anthropicApiKey ?? '';
    return {
      env: [
        ...(key.startsWith('sk-ant-oat')
          ? ['-e', `CLAUDE_CODE_OAUTH_TOKEN=${key}`, '-e', 'ANTHROPIC_API_KEY=']
          : ['-e', `ANTHROPIC_API_KEY=${key}`, '-e', 'CLAUDE_CODE_OAUTH_TOKEN=']),
        '-e', `ANTHROPIC_BASE_URL=${this.config.anthropicBaseUrl ?? ''}`,
      ],
      source: key !== '' ? 'env' : 'store',
    };
  }

  setAllAccountsFullResolver(resolver: (framework: IntelligenceFramework) => { nextResetMs: number | null } | null): void {
    this.allAccountsFullResolver = resolver;
  }

  /**
   * Set when every connected account this framework could start on reads full. Null while Always
   * available's code is the Claude sign-in: those sessions do not run on a connected account.
   */
  allAccountsFull(framework: IntelligenceFramework): { nextResetMs: number | null } | null {
    if (framework === CLAUDE_CODE_FRAMEWORK && this.config.stateDir
      && alwaysAvailableTokenInUse(this.config.stateDir, this.config.anthropicApiKey)) return null;
    return this.allAccountsFullResolver?.(framework) ?? null;
  }

  /**
   * Would a start now land on another connected account than the one a session just ended on at its
   * limit? False when it would land on the same one, or on the machine's own login, of which nothing is known.
   */
  startsOnAnotherAccount(framework: IntelligenceFramework, endedOn?: string): boolean {
    if (framework !== CLAUDE_CODE_FRAMEWORK && framework !== CODEX_CLI_FRAMEWORK) return true;
    const avoid = endedOn ? { avoidAccountId: endedOn } : {};
    const pick = framework === CODEX_CLI_FRAMEWORK
      ? this.codexSpawnAccountResolver?.(avoid)
      : this.poolAccountForSpawn({ ...avoid, shadow: false });
    return !!pick && 'accountId' in pick && pick.accountId !== endedOn;
  }

  setCodexSpawnAccountResolver(resolver: (context?: RoutineCodexPlacementContext) => { configHome: string; accountId: string; validUntil?: number } | { refused: string } | null): void {
    this.codexSpawnAccountResolver = resolver;
  }

  setAntigravityPlacementResolver(resolver: (lane: 'job', run?: { model?: string | null; deadlineMs?: number; work?: AgyWorkOrigin }) => AgyPlacementDecision | Promise<AgyPlacementDecision>): void {
    this.antigravityPlacementResolver = resolver;
  }

  setAntigravitySessionPlanner(planner: (launch: { bin: string; cwd: string; model?: string | null; lane?: 'session' | 'job'; work?: AgyWorkOrigin; /** Round 2: an explicit account (the swap / SessionRefresh path): plan ONLY on it, through the gates and the quota gate. */ swapTarget?: { configHome: string; accountId?: string } }) => AgyInteractivePlan | Promise<AgyInteractivePlan>): void {
    const first = !this.antigravitySessionPlanner;
    this.antigravitySessionPlanner = planner;
    // B3: conversations held while the gates were not wired are replayed now (through the
    // planner, so a real wall holds them again with its own reset time).
    if (first) {
      let held = false;
      try { held = this.agyHeld().list().some((r) => r.messages.length > 0); } catch { held = false; } // @silent-fallback-ok — the monitor tick replays due rows
      if (held) void this.onAgyWallLifted().catch(() => undefined);
    }
  }

  /** Wire the person-facing notice channel for agy sessions (D8/D13/D15). */
  setAgyUserNotifier(fn: (target: AgyConversationTarget, text: string, dedupeKey: string) => void): void {
    this.agyUserNotifier = fn;
  }

  /** Wire the lost-resume continuation injection (D13). */
  setAgyResumeLostHandler(fn: (info: { tmuxSession: string; telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string; conversationId: string }) => void): void {
    this.agyResumeLostHandler = fn;
  }

  /** Wire the self-heal sign-in for an agy work home with no login (D1). */
  setAgyWorkHomeSignInHandler(fn: (accountId: string | null, workHome: string) => void): void {
    this.agyWorkHomeSignInHandler = fn;
  }

  /** Wire the owner-principal lookup for Antigravity pool accounts (D13). */
  setAgyAccountPrincipalResolver(fn: (accountId: string | null) => string | null): void {
    this.agyAccountPrincipalResolver = fn;
  }

  /** Wire the withdrawn-model check (D15, spawn-time half). */
  setAgyModelWithdrawnCheck(fn: (model: string) => boolean | null): void {
    this.agyModelWithdrawnCheck = fn;
  }

  /**
   * D73: a WORK home's own logs, implicit blobs, history and unreferenced conversations
   * are kept 7 days under a 200 MB ceiling; conversations any topic still references are
   * never removed. Called when an agy session or job ends. Never throws.
   */
  private pruneAgyWorkHome(home: string): void {
    try {
      pruneAgyToolsHome(home, { keepConversationIds: this.agyTopics().referencedConversationIds() });
    } catch {
      // @silent-fallback-ok — housekeeping; the next run end retries.
    }
  }

  /** Once per pin + model id, across restarts (agyCapacityWait.agyNoticeOnce). */
  private agyNoticeOnce(key: string): boolean {
    return agyNoticeOnce(path.join(this.agyStateDir(), 'state', 'agy-notices-once.json'), key);
  }

  /** Send one plain notice to a conversation, at most once per dedupe key. Never throws. */
  private sendAgyNotice(target: AgyConversationTarget, text: string, dedupeKey: string): boolean {
    const now = Date.now();
    for (const [k, at] of this.agyNoticesSent) if (now - at > 24 * 3_600_000) this.agyNoticesSent.delete(k);
    if (this.agyNoticesSent.has(dedupeKey)) return false;
    this.agyNoticesSent.set(dedupeKey, now);
    if (!this.agyUserNotifier) {
      console.warn(`[SessionManager] agy notice (no notifier wired) [${dedupeKey}]: ${text}`);
      return false;
    }
    try {
      this.agyUserNotifier(target, text, dedupeKey);
      return true;
    } catch (err) {
      // @silent-fallback-ok — a notice that cannot be sent is logged; the session path is unaffected.
      console.warn(`[SessionManager] agy notice failed [${dedupeKey}]: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /**
   * Make an agy WORK home carry exactly Instar's MCP servers (D1): threadline +
   * playwright from the agent's own .mcp.json (the same set Claude sessions get),
   * the per-agent threadline override winning. Idempotent. A write failure is
   * logged and reported (config drift is the admission gate's to refuse, D11).
   */
  private ensureAgyWorkHomeMcp(workHome: string): void {
    try {
      // P14: hash the source (.mcp.json + override) first; parse and write only when it
      // or the home's file changed since this process last wrote it.
      const r = ensureAgyWorkHomeMcpCurrent(workHome, {
        projectDir: this.config.projectDir,
        ...(this.config.codexThreadlineMcp ? { threadlineOverride: this.config.codexThreadlineMcp } : {}),
      });
      if (r.state === 'written') console.log(`[SessionManager] agy work home ${workHome}: Instar MCP servers written (${Object.keys(r.servers ?? {}).join(', ') || 'none found'})`);
    } catch (err) {
      // @silent-fallback-ok — reported to DegradationReporter; the session still runs (without Instar's tools until the next write).
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.agyWorkHomeMcp',
        primary: 'Write Instar\'s MCP servers into the Antigravity work home',
        fallback: 'The Antigravity session runs without Instar\'s tools',
        reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Threadline and browser tools are missing in that Antigravity session until the next spawn rewrites the file',
      });
    }
  }

  /** Engine versions already reported as not covered by the guards' live proof (once per server run). */
  private readonly unprovenGuardVersions = new Set<string>();

  /**
   * A spawn refused because the engine's pre-tool guard hook could not be made to run: reported as
   * a degradation to the agent (which records it as a blocker), never to the owner's attention path.
   */
  private reportEngineGuardRefusal(label: string, err: unknown): void {
    const detail = isEngineGuardHooksRefusedError(err) ? err.detail : (err instanceof Error ? err.message : String(err));
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.engineGuardHooks',
      primary: `Start ${label} sessions with Instar's two pre-tool guards installed`,
      fallback: `The ${label} spawn was refused (a session without the guards is not started)`,
      reason: `Why: ${detail}`,
      impact: `${label} sessions and jobs on this machine stay refused until this is fixed; other engines are unaffected`,
    });
  }

  /**
   * Write the pre-tool guard hook into an engine's account work home before a spawn
   * (engine-guard-hooks-agy-gemini §2.3), through the per-engine table. A refusal releases the
   * engine's quota reservation first (as the not-signed-in refusals do), is reported, and is
   * rethrown so the spawn fails with the named cause. An interactive spawn passes its conversation
   * target, which is told the refusal once in plain words.
   */
  private ensureEngineWorkHomeHooks(framework: string, workHome: string, releaseReservation: () => void, noticeTarget?: AgyConversationTarget): void {
    const guard = ENGINE_PRETOOL_GUARDS[framework as keyof typeof ENGINE_PRETOOL_GUARDS];
    if (!guard) return;
    try {
      const r = guard.prepareWorkHome(workHome, { agentHome: this.config.projectDir, nodePath: resolveGuardNodePath() });
      if (r.state === 'written') console.log(`[SessionManager] ${guard.label} work home ${workHome}: pre-tool guard hook written`);
    } catch (err) {
      try { releaseReservation(); } catch { /* @silent-fallback-ok — the refusal below stands either way */ }
      this.reportEngineGuardRefusal(guard.label, err);
      if (noticeTarget && isEngineGuardHooksRefusedError(err)) {
        this.sendAgyNotice(noticeTarget, err.plainReason, `engine-guard-refused:${framework}:${agyTopicKey(noticeTarget) ?? workHome}:${err.detail}`);
      }
      throw err;
    }
    const version = guard.engineVersion(this.config.projectName);
    if (guard.provenVersions.includes(version) || this.unprovenGuardVersions.has(version)) return;
    this.unprovenGuardVersions.add(version);
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.engineGuardVersion',
      primary: `${guard.label} runs a version on which Instar's pre-tool guards were tried live`,
      fallback: 'The session starts as usual',
      reason: `Why: version ${version} is not one of ${guard.provenVersions.join(', ')}`,
      impact: 'Nothing is blocked; repeat the live check of the guards on this version',
    });
  }

  /**
   * D34: logs of agy runs this manager knows are running (topic sessions in state as
   * running, live job runs) — protected from retention even after a server restart
   * emptied the in-process live registry.
   */
  private liveAgyRunLogs(): Set<string> {
    const out = new Set<string>();
    try {
      const running = new Set(this.state.listSessions({ status: 'running' }).map((r) => r.tmuxSession));
      if (this.agyTopicStore) {
        for (const name of running) {
          const key = this.agyTopicStore.keyForSession(name);
          const log = key ? this.agyTopicStore.get(key)?.logFile : undefined;
          if (log) out.add(log);
        }
      }
      for (const run of this.agyJobRuns.values()) if (run.logFile) out.add(run.logFile);
    } catch {
      // @silent-fallback-ok — the in-process live registry still protects this process's runs.
    }
    return out;
  }

  /** A job's run log in the slot's run-logs folder (D12); undefined ⇒ the builder's scratch-dir fallback. */
  private agyJobRunLog(workHome: string, jobName: string): string | undefined {
    try {
      return createAgyRunLog(workHome, 'job', jobName, Date.now());
    } catch (err) {
      // @silent-fallback-ok — the log then lives in the job's private scratch dir; logged.
      console.warn(`[SessionManager] agy job run-logs folder for ${workHome}: ${err instanceof Error ? err.message : String(err)}`);
      return undefined;
    }
  }

  /**
   * Who a conversation belongs to, for the T3 owner-work gate (requests-C §5). Wired by
   * the server from the team/binding records (admission.agyConversationPrincipal).
   * Unwired ⇒ 'unknown' (the gate refuses a conversation it cannot attribute).
   */
  private agyConversationPrincipalResolver?: (target: AgyConversationTarget) => 'owner' | 'member' | 'unknown';
  setAgyConversationPrincipalResolver(fn: (target: AgyConversationTarget) => 'owner' | 'member' | 'unknown'): void {
    this.agyConversationPrincipalResolver = fn;
  }

  /**
   * The work origin an interactive agy spawn hands the spawn gates (T3):
   *  - a server-confirmed owner topic session started by an inbound OWNER message (D47)
   *    is the owner's conversation, confirmed live by this server;
   *  - another conversation spawn asks the principal resolver, and counts as live-confirmed
   *    only when the server itself spawns it for that conversation (never a self-reported id);
   *  - a spawn with no conversation surface is agent work (`job`).
   */
  private agyHeldStore?: AgyHeldMessageStore;
  private agyHeldReplaying = false;
  private agyHeldLastTickMs = 0;
  /** P23: replays within this lease holder start a few seconds apart (not all at once). */
  private agyReplayStaggerMs = AGY_REPLAY_STAGGER_MS;
  /** P23: set the replay stagger (tests use a small value; 0 disables). */
  setAgyReplayStaggerMs(ms: number): void {
    this.agyReplayStaggerMs = Number.isFinite(ms) && ms >= 0 ? ms : AGY_REPLAY_STAGGER_MS;
  }
  private agyHeld(): AgyHeldMessageStore {
    if (!this.agyHeldStore) this.agyHeldStore = new AgyHeldMessageStore(path.join(this.agyStateDir(), 'state', 'agy-held-messages.json'));
    return this.agyHeldStore;
  }

  /** Conversations held through an Antigravity wall (D92), for diagnostics and tests. */
  agyHeldConversations(): ReturnType<AgyHeldMessageStore['list']> {
    return this.agyHeld().list();
  }

  /**
   * D92: an Antigravity wall lifted (its reset time passed, an early lift was read, or a
   * peer pushed a wall-lift). Replays every held conversation's kept messages through the
   * ordinary spawn path, oldest conversation first. A conversation still walled is held
   * again by that path (same notice key, so no repeat notice). Resolves to the number of
   * conversations that started. Never throws.
   */
  /* @self-action-controller: agy-held-conversation-replay */
  async onAgyWallLifted(opts: { fromTick?: boolean } = {}): Promise<number> {
    // Blocker 3: a real lift is recorded on every held row FIRST, so a row its backoff holds
    // back now stays due for the minute tick (the backoff delays a replay, never drops it).
    if (!opts.fromTick) {
      try { this.agyHeld().noteLift(); } catch (err) { this.reportAgyReplayUnrecorded('(the wall-lift record for every held conversation)', err); }
    }
    if (this.agyHeldReplaying) return 0;
    this.agyHeldReplaying = true;
    let started = 0;
    let attempted = 0;
    try {
      // D106: lifeline and owner conversations first, oldest first; one session per
      // conversation takes ALL its held messages, through the ordinary admission path.
      for (const row of this.agyHeld().replayOrder()) {
        if (row.messages.length === 0) continue;
        // Only the conversation's lease holder replays it (another machine may hold a copy).
        let leaseHere = true;
        try { leaseHere = this.agyConversationLeaseCheck?.(row.target) ?? true; } catch { /* @silent-fallback-ok — unknown lease: not here */ leaseHere = false; }
        if (!leaseHere) continue;
        // A replay already running for this conversation is not started twice.
        if (row.replaySession && this.isSessionAlive(row.replaySession)) continue;
        // Self-action brake: one conversation is replayed at most every 1, 2, 4 … 30 minutes.
        const why = agyHeldReplayDecision(row, Date.now(), this.agyFreshRoomAt(row.defaultModel ?? null));
        if (why === 'wait') continue;
        // P23: a few seconds between replays on this machine, so a lift does not start every
        // held conversation in one burst (each spawn re-checks admission with the last one counted).
        if (attempted > 0 && this.agyReplayStaggerMs > 0) await new Promise<void>((r) => setTimeout(r, this.agyReplayStaggerMs));
        // Persist-then-emit: the try is recorded durably BEFORE the spawn. A missing row or a
        // failed write means no spawn (the backoff can only hold if the try is on disk).
        let recorded = false;
        try { recorded = this.agyHeld().noteReplayAttempt(row.key, Date.now(), { freshSkip: why === 'fresh-room' }); } catch (err) { this.reportAgyReplayUnrecorded(row.key, err); continue; }
        if (!recorded) continue;
        attempted++;
        try {
          const { appConversationKey: replayApp, ...surface } = row.target;
          const tmux = await this.spawnInteractiveSession(row.messages.join('\n\n'), row.name || undefined, {
            ...surface,
            agyReplay: true,
            ...(row.ownerInbound ? { agyOwnerInbound: true } : {}),
            ...(row.defaultModel ? { defaultModel: row.defaultModel } : {}),
            ...(row.memoryPlaceKey ? { memoryPlaceKey: row.memoryPlaceKey } : replayApp ? { memoryPlaceKey: `app:${replayApp}` } : {}),
            ...(row.bootstrapConversationIds?.length ? { bootstrapConversationIds: row.bootstrapConversationIds } : {}),
          });
          // Kept until the conversation is ANSWERED (noteAgyConversationAnswered), never deleted on replay.
          this.agyHeld().markReplaying(row.key, tmux);
          // Wave 3: an app conversation's later messages go to this session (its channel binding).
          if (replayApp) {
            try { this.agyAppReplayBinder?.(replayApp, tmux); } catch { /* @silent-fallback-ok — the next app message rebinds by spawning or injecting */ }
          }
          started++;
        } catch (err) {
          if (err instanceof AgyCapacityWaitError) continue; // re-walled: the entry stays held as it was
          console.warn(`[SessionManager] replaying a conversation held through the Antigravity wall failed (kept for the next lift): ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } finally {
      this.agyHeldReplaying = false;
    }
    await this.wakeAgyStoppedByLimit();
    return started;
  }

  /** The wall each session was last woken for (one line per limit), and how many lines in a row met only a new refusal. */
  private readonly agyLimitWoken = new Map<string, { record: string; atMs: number; tries: number }>();
  private agyLimitWaking = false;

  /** Is this conversation (`telegram:<id>`) paused by its owner? Unwired: no. */
  private agyConversationPaused?: (key: string) => boolean;
  setAgyConversationPaused(fn: (key: string) => boolean): void { this.agyConversationPaused = fn; }

  /**
   * A running session that its usage limit stopped gets ONE typed line when the limit is over;
   * Enter alone does nothing at an empty prompt. Stopped = its own run log shows the wall after its last
   * turn, so this holds after a restart too, and the typed line is itself the newer turn.
   */
  private async wakeAgyStoppedByLimit(): Promise<void> {
    if (this.agyLimitWaking) return;
    this.agyLimitWaking = true;
    let woken = 0;
    try {
      for (const s of this.state.listSessions({ status: 'running' }, true)) {
        if (s.framework !== ANTIGRAVITY_CLI_FRAMEWORK) continue;
        try {
          // agyTopics(), not the field: after a restart nothing else may have opened the record yet.
          const key = this.agyTopics().keyForSession(s.tmuxSession);
          const logFile = key ? this.agyTopics().get(key)?.logFile : undefined;
          if (!key || !logFile) continue;
          const stopped = (): { record: string; atMs: number; tries: number } | null => {
            const nowMs = Date.now();
            if (antigravityQuotaGate().wallUntil(s.subscriptionAccountId ?? AGY_DEFAULT_HOME_GATE_ID, nowMs, quotaGroupForModel(s.model ?? null)) !== null) return null;
            const log = this.readAgyLogEnd(logFile);
            const wall = agyLogLastWall(log, nowMs);
            const last = this.agyLimitWoken.get(s.tmuxSession);
            if (!wall?.stoodStill || last?.record === wall.record) return null;
            // Brake: a reading can say "room" while the provider still refuses. 10 minutes between two
            // lines, doubled for each line that met only a new refusal, up to the 5-hour window.
            if (last && nowMs - last.atMs < Math.min(5 * 3_600_000, 600_000 * 2 ** (last.tries - 1))) return null;
            const refusedAgain = !!last && !agyLogRanTurn(log.slice(log.lastIndexOf(last.record) + last.record.length));
            if (this.agyConversationPaused?.(key) || !this.isSessionAlive(s.tmuxSession) || this.paneHasOpenMenu(s.tmuxSession)) return null;
            return { record: wall.record, atMs: nowMs, tries: refusedAgain ? last!.tries + 1 : 1 };
          };
          if (!stopped()) continue;
          if (woken > 0 && this.agyReplayStaggerMs > 0) await new Promise<void>((r) => setTimeout(r, this.agyReplayStaggerMs));
          const now = stopped(); // looked at again after the wait
          if (!now) continue;
          woken++;
          if (!this.injectInternalMessage(s.tmuxSession, AGY_LIMIT_OVER_LINE, 'usage-limit-over')) continue; // not taken: again in a minute
          this.agyLimitWoken.set(s.tmuxSession, now);
          console.log(`[SessionManager] ${s.tmuxSession}: its usage limit is over, told to go on`);
        } catch (err) { // wakes nobody now; looked at again in a minute
          console.warn(`[SessionManager] ${s.tmuxSession}: could not tell whether its usage limit is over: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } finally {
      this.agyLimitWaking = false;
    }
  }

  /** The last MiB of a session's run log. */
  private readAgyLogEnd(logFile: string): string {
    const fd = fs.openSync(logFile, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const buf = Buffer.alloc(Math.min(size, 1024 * 1024));
      const n = fs.readSync(fd, buf, 0, buf.length, size - buf.length);
      return buf.subarray(0, n).toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  }

  /**
   * D106: the conversation was answered (the server calls this when a reply to that topic
   * or Slack thread is delivered). Only now are its held messages deleted.
   */
  noteAgyConversationAnswered(target: AgyConversationTarget): boolean {
    const key = agyTopicKey(target);
    if (!key) return false;
    try { return this.agyHeld().answered(key); } catch { /* @silent-fallback-ok — kept; answered again later */ return false; }
  }

  /**
   * Wave 3: bind a replayed app conversation's session to its app channel (the app dispatch's
   * `channels.register`), so its next message is injected there rather than starting another.
   */
  private agyAppReplayBinder?: (appConversationKey: string, tmuxSession: string) => void;
  setAgyAppReplayBinder(fn: (appConversationKey: string, tmuxSession: string) => void): void {
    this.agyAppReplayBinder = fn;
  }

  /** Conversations whose replay-try write failure was already reported (one report each). */
  private readonly agyReplayUnrecordedReported = new Set<string>();
  private reportAgyReplayUnrecorded(key: string, err: unknown): void {
    if (this.agyReplayUnrecordedReported.has(key)) return;
    this.agyReplayUnrecordedReported.add(key);
    try {
      DegradationReporter.getInstance().report({
        feature: 'antigravity.held-replay-unrecorded',
        primary: 'A conversation held through an Antigravity wall is retried once the wall lifts',
        fallback: 'its held messages stay held and are not retried',
        reason: `could not save the retry record for held conversation ${key}: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Held replies for this conversation cannot be retried until the agent\'s state folder is writable again. The messages are kept, not lost.',
      });
    } catch { /* @silent-fallback-ok — reporting is best-effort; the row stays held */ }
  }

  /**
   * The newest fresh Antigravity reading that shows room for the conversation's model group
   * (its measuredAt), or null — a genuine lift lets a held conversation skip its replay
   * backoff (agyHeldReplayDecision). Server-wired.
   */
  private agyFreshRoomReading?: (model: string | null) => number | null;
  setAgyFreshRoomReading(fn: (model: string | null) => number | null): void { this.agyFreshRoomReading = fn; }
  private agyFreshRoomAt(model: string | null): number | null {
    try { return this.agyFreshRoomReading?.(model) ?? null; } catch { return null; /* @silent-fallback-ok — no proof of a lift: the backoff stands */ }
  }

  /** D106: is this machine the conversation's lease holder? Unwired (single machine) ⇒ yes. */
  private agyConversationLeaseCheck?: (target: AgyConversationTarget) => boolean;
  setAgyConversationLeaseCheck(fn: (target: AgyConversationTarget) => boolean): void {
    this.agyConversationLeaseCheck = fn;
  }

  /** Monitor tick (at most once a minute): a held conversation whose reset time passed is replayed. */
  private maybeReplayAgyHeld(nowMs: number): void {
    if (nowMs - this.agyHeldLastTickMs < 60_000) return;
    this.agyHeldLastTickMs = nowMs;
    let due = false;
    try {
      due = this.agyHeld().list(nowMs).some((r) => r.messages.length > 0
        && agyHeldReplayPending(r, nowMs, { replaySessionDead: !!r.replaySession && !this.isSessionAlive(r.replaySession) })
        && agyHeldReplayDecision(r, nowMs, this.agyFreshRoomAt(r.defaultModel ?? null)) !== 'wait');
    } catch { /* @silent-fallback-ok — retried next tick */ }
    if (due) void this.onAgyWallLifted({ fromTick: true });
    else void this.wakeAgyStoppedByLimit();
  }

  /** D93: the lifeline topic id (wired by the server); null/unwired ⇒ no topic is the lifeline. */
  private agyLifelineTopicResolver?: () => number | null;
  setAgyLifelineTopicResolver(fn: () => number | null): void {
    this.agyLifelineTopicResolver = fn;
  }

  /** D111: the one-tap engine-setup offer line for the capacity-wait notice (server-wired). */
  private agyEngineOffer: ((retryAtMs: number | null) => string | null) | null = null;
  setAgyEngineOffer(fn: ((retryAtMs: number | null) => string | null) | null): void { this.agyEngineOffer = fn; }

  /**
   * D108/D119 (requests-C §13–14): stop an Antigravity session for an AI-credit reason.
   * 'now' kills the pane at once; 'next-turn-boundary' lets the current turn finish (the
   * pane stops showing active work), then stops it, bounded by `maxWaitMs`. The
   * conversation's messages are not dropped or moved to another engine: the account's
   * slot is closed by the spawn gate, so the next message re-places on another usable
   * account or waits in the held-message store until the account is usable.
   */
  stopAgySessionForCredits(sessionId: string, when: 'now' | 'next-turn-boundary', detail: string, opts: { pollMs?: number; maxWaitMs?: number } = {}): Promise<boolean> {
    const session = this.state.getSession(sessionId);
    if (!session) return Promise.resolve(false);
    const stop = (): boolean => {
      console.warn(`[SessionManager] antigravity session "${session.tmuxSession}" stopped (${when}): ${detail}`);
      try { return this.killSession(sessionId); } catch (err) {
        console.warn(`[SessionManager] could not stop "${session.tmuxSession}": ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    };
    if (when === 'now') return Promise.resolve(stop());
    const pollMs = Math.max(1_000, opts.pollMs ?? 15_000);
    const deadline = Date.now() + (opts.maxWaitMs ?? 30 * 60_000);
    return new Promise<boolean>((resolve) => {
      const check = () => {
        const live = this.state.getSession(sessionId);
        if (!live) { resolve(false); return; }
        let working = false;
        try { working = this.isSessionActivelyWorking(live.tmuxSession); } catch { working = false; } // @silent-fallback-ok — an unreadable pane counts as at a boundary
        if (!working || Date.now() >= deadline) { resolve(stop()); return; }
        const t = setTimeout(check, pollMs);
        t.unref?.();
      };
      check();
    });
  }

  /**
   * P9 (round 9): an agent whose only engine was Antigravity and that turned it off with no
   * other engine on refuses new work with a plain message, never silently starting a default
   * engine. The server installs agyTurnOffGate (frameworkPinHold.ts); null = no refusal.
   */
  private agyTurnOffCheck: (() => { refuse: true; message: string } | { refuse: false }) | null = null;
  setAgyTurnOffCheck(fn: (() => { refuse: true; message: string } | { refuse: false }) | null): void {
    this.agyTurnOffCheck = fn;
  }
  private assertAgyNotTurnedOff(): void {
    let v: { refuse: true; message: string } | { refuse: false } = { refuse: false };
    try { v = this.agyTurnOffCheck?.() ?? { refuse: false }; } catch { v = { refuse: false }; } // @silent-fallback-ok — an unreadable marker never blocks work
    if (v.refuse) throw new Error(v.message);
  }
  private isAgyLifelineTopic(topicId: number | undefined): boolean {
    if (typeof topicId !== 'number') return false;
    try {
      const id = this.agyLifelineTopicResolver?.() ?? null;
      return id !== null && id === topicId;
    } catch {
      // @silent-fallback-ok — an unreadable lifeline id: the ordinary lane rules apply.
      return false;
    }
  }

  private agyWorkOriginForSpawn(options?: { telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string; memoryPlaceKey?: string; agyOwnerInbound?: boolean }): AgyWorkOrigin {
    const surface = agyConversationTargetOf(options);
    // Wave 3: an app conversation is an owner conversation only when the server confirmed the
    // owner's own device; any other app message stays job work, as before (never 'unknown').
    if (surface.appConversationKey && typeof surface.telegramTopicId !== 'number' && !surface.slackChannelId) {
      return options?.agyOwnerInbound === true ? { kind: 'conversation', principal: 'owner', sessionConfirmedLive: true } : { kind: 'job' };
    }
    const hasSurface = typeof surface.telegramTopicId === 'number' || !!surface.slackChannelId;
    if (!hasSurface) return { kind: 'job' };
    if (options?.agyOwnerInbound === true) return { kind: 'conversation', principal: 'owner', sessionConfirmedLive: true };
    let principal: 'owner' | 'member' | 'unknown' = 'unknown';
    try {
      principal = this.agyConversationPrincipalResolver?.(agyConversationTargetOf(options)) ?? 'unknown';
    } catch {
      // @silent-fallback-ok — an unattributable conversation is 'unknown'; the gate refuses it (safe side).
      principal = 'unknown';
    }
    return { kind: 'conversation', principal, sessionConfirmedLive: true };
  }

  /**
   * requests-C §5: check a finished agy run's OWN log (first 64 KB) — identity against
   * the account's recorded email, and AI-credit overflow. `discard: true` ⇒ the run's
   * result must not be used. Never throws; an unreadable log is not a discard.
   */
  private agyRunLogVerdict(home: string | undefined, logFile: string | undefined, accountId: string | null): { discard: boolean; identity: string; creditOverflow: boolean } | null {
    if (!home || !logFile) return null;
    try {
      let logWrittenMs: number | undefined;
      try { logWrittenMs = fs.statSync(logFile).mtimeMs; } catch { /* @silent-fallback-ok — no log yet: nothing to check */ return null; }
      const expectedEmail = accountId ? (this.agyAccountLookup?.(accountId)?.email ?? null) : null;
      const r = checkAgyRunLog({ home, logText: readAgyLogHead(logFile), expectedEmail, accountId, logWrittenMs });
      return { discard: r.discard, identity: r.identity, creditOverflow: r.creditOverflow };
    } catch {
      // @silent-fallback-ok — the check is a guard on top of placement; a failed read keeps the result.
      return null;
    }
  }

  /**
   * An ended agy TOPIC session: run the run-log check. A discarded run's conversation is
   * not resumed (its id is dropped from the topic record), so a run under the wrong
   * account never continues as the topic's history.
   */
  private checkAgySessionRunLogAtEnd(session: Session): void {
    if (session.framework !== ANTIGRAVITY_CLI_FRAMEWORK || !this.agyTopicStore) return;
    const key = this.agyTopicStore.keyForSession(session.tmuxSession);
    const entry = key ? this.agyTopicStore.get(key) : null;
    if (!key || !entry) return;
    const verdict = this.agyRunLogVerdict(entry.home, entry.logFile, entry.accountId);
    if (!verdict?.discard) return;
    this.agyTopicStore.patch(key, { conversationId: null, pendingMove: null });
    console.warn(`[SessionManager] antigravity session "${session.tmuxSession}" ran under the wrong account or with paid credits on (identity ${verdict.identity}${verdict.creditOverflow ? ', credit overflow' : ''}) — its conversation will not be resumed.`);
  }

  /**
   * D24: a run log showing agy inherited `useG1Credits=true` closes the account (all
   * quota groups) and files ONE repair-queue record — agent-fixable, never Needs-you.
   */
  private checkAgyCreditOverflowFromLog(logText: string, accountId: string | null, where: string): void {
    try {
      if (!checkAgyRunCreditOverflow({ logText, accountId, nowMs: Date.now() })) return;
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.agyCreditOverflow',
        primary: 'Run Antigravity with AI-credit overflow off (useG1Credits:false)',
        fallback: `Antigravity account ${accountId ?? 'default home'} is closed to new work until the setting is repaired`,
        reason: `Why: ${AGY_CREDIT_OVERFLOW_REASON} — the run log of ${where} shows agy inherited useG1Credits=true`,
        impact: 'New Antigravity work uses the other accounts or the capacity wait; no AI credits are spent',
      });
    } catch {
      // @silent-fallback-ok — the next tick / run re-checks; a failed check never blocks the session.
    }
  }

  /** D43: the new bytes of a live agy session's own run log since the last tick (bounded), or ''. */
  /** D91/D116: wire the CLI /usage corroboration (absent ⇒ a log wall stays local, never published). */
  setAgyCliCorroborator(fn: ((accountId: string | null, group: 'gemini' | 'claude-gpt', nowMs: number) => boolean) | null): void {
    this.agyCliCorroborator = fn;
  }

  /** D91: the run's pid from the head of its run log (cached once found), or null. */
  private agyRunPidFor(tmuxSession: string): number | null {
    const cached = this.agyRunPids.get(tmuxSession);
    if (cached !== undefined) return cached;
    if (!this.agyTopicStore) return null;
    const key = this.agyTopicStore.keyForSession(tmuxSession);
    const logFile = key ? this.agyTopicStore.get(key)?.logFile : undefined;
    if (!logFile) return null;
    let fd: number | null = null;
    try {
      fd = fs.openSync(logFile, 'r');
      const buf = Buffer.alloc(64 * 1024);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      const pid = agyLogRunPid(buf.subarray(0, n).toString('utf8'));
      if (pid !== null) this.agyRunPids.set(tmuxSession, pid);
      return pid;
    } catch {
      return null; // @silent-fallback-ok — no log yet; the wall then stays local (unpublished)
    } finally {
      if (fd !== null) try { fs.closeSync(fd); } catch { /* @silent-fallback-ok — read-only fd close */ }
    }
  }

  private readNewAgyLogText(tmuxSession: string): string {
    const key = this.agyTopics().keyForSession(tmuxSession);
    const logFile = key ? this.agyTopics().get(key)?.logFile : undefined;
    if (!logFile) return '';
    let fd: number | null = null;
    try {
      fd = fs.openSync(logFile, 'r');
      const size = fs.fstatSync(fd).size;
      let from = this.agyLogOffsets.get(tmuxSession) ?? 0;
      if (from > size) from = 0; // truncated / replaced
      const len = Math.min(size - from, 1024 * 1024);
      const start = size - len;
      this.agyLogOffsets.set(tmuxSession, size);
      if (len <= 0) return '';
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, start);
      return buf.toString('utf8');
    } catch {
      // @silent-fallback-ok — no log yet (no message sent) is normal; retried next tick.
      return '';
    } finally {
      if (fd !== null) try { fs.closeSync(fd); } catch { /* @silent-fallback-ok — read-only fd close */ }
    }
  }

  /** D10: renew each live agy session's reservation hourly. Called from the monitor tick. */
  private renewAgySessionReservations(liveSessionIds: ReadonlySet<string>, nowMs: number): void {
    for (const [sessionId, r] of this.agySessionReservations) {
      if (!liveSessionIds.has(sessionId)) continue;
      if (!agyRenewalDue(r.renewedAtMs, nowMs)) continue;
      const account = r.accountId ? this.agyAccountLookup?.(r.accountId) ?? undefined : undefined;
      if (renewAgySessionPlacement(r.accountId, r.reservationId, nowMs, account ? { account } : {})) r.renewedAtMs = nowMs;
    }
  }

  /** Look up a pool row by id (for re-admission on renewal, D47). Wired by the server. */
  private agyAccountLookup?: (accountId: string) => import('./SubscriptionPool.js').SubscriptionAccount | null;
  setAgyAccountLookup(fn: (accountId: string) => import('./SubscriptionPool.js').SubscriptionAccount | null): void {
    this.agyAccountLookup = fn;
  }

  /**
   * D47: the owner sent a new message to a LIVE agy topic session — re-admit it now
   * (a renewal with the account, which re-checks the gate). A refusal keeps the
   * session running and is booked over-reserve by the gate. Returns true when the
   * reservation renewed. Called by the inbound owner-message path.
   */
  readmitAgySessionForOwnerMessage(tmuxSession: string, nowMs: number = Date.now()): boolean {
    for (const [sessionId, r] of this.agySessionReservations) {
      const rec = this.state.getSession(sessionId);
      if (!rec || rec.tmuxSession !== tmuxSession) continue;
      const account = r.accountId ? this.agyAccountLookup?.(r.accountId) ?? undefined : undefined;
      const ok = renewAgySessionPlacement(r.accountId, r.reservationId, nowMs, account ? { account } : {});
      if (ok) r.renewedAtMs = nowMs;
      return ok;
    }
    return false;
  }

  private captureAgyConversationAtEnd(session: Session): void {
    if (session.framework !== ANTIGRAVITY_CLI_FRAMEWORK || !this.agyTopicStore) return;
    try {
      captureAgyTopicConversation(this.agyTopicStore, session.tmuxSession);
    } catch {
      // @silent-fallback-ok — continuity is best-effort; the next respawn still tries the log.
    }
  }

  /**
   * D13: settle a moved conversation for a live agy session — prune the source copy
   * once agy resumed it; on an ignored resume send the one notice and hand the
   * session the continuation summary. Called from the monitor tick.
   */
  private settleAgyMoves(running: ReadonlyArray<Session>): void {
    if (!this.agyTopicStore) return;
    for (const s of running) {
      if (s.framework !== ANTIGRAVITY_CLI_FRAMEWORK) continue;
      const key = this.agyTopicStore.keyForSession(s.tmuxSession);
      if (!key) continue;
      const move = this.agyTopicStore.get(key)?.pendingMove;
      if (!move) continue;
      let outcome: ReturnType<typeof settleAgyMove>;
      try { outcome = settleAgyMove(this.agyTopicStore, key); } catch { /* @silent-fallback-ok — retried next tick */ continue; }
      if (outcome === 'ignored') this.agyResumeLost(s, move.conversationId);
    }
  }

  /** One plain notice + the existing continuation injection for a lost/ignored resume (D13). */
  private agyResumeLost(s: { tmuxSession: string; telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string }, conversationId: string): void {
    const target = {
      ...(typeof s.telegramTopicId === 'number' ? { telegramTopicId: s.telegramTopicId } : {}),
      ...(s.slackChannelId ? { slackChannelId: s.slackChannelId } : {}),
      ...(s.slackThreadTs ? { slackThreadTs: s.slackThreadTs } : {}),
    };
    this.sendAgyNotice(target, AGY_RESUME_LOST_NOTICE, `agy-resume-lost:${s.tmuxSession}:${conversationId}`);
    try {
      this.agyResumeLostHandler?.({ tmuxSession: s.tmuxSession, ...target, conversationId });
    } catch (err) {
      // @silent-fallback-ok — logged; the session continues from what it has.
      console.warn(`[SessionManager] agy continuation injection failed for ${s.tmuxSession}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** The agent state dir (`.instar`) agy continuity files live under. */
  private agyStateDir(): string {
    return this.config.stateDir ?? path.join(this.config.projectDir, '.instar');
  }

  private agyTopics(): AgyTopicSessionStore {
    if (!this.agyTopicStore) this.agyTopicStore = new AgyTopicSessionStore(this.agyStateDir());
    return this.agyTopicStore;
  }

  /**
   * Forget a topic's agy conversation so its next spawn starts fresh (the
   * context-wall latch / an explicit new conversation). No-op for non-agy topics.
   */
  forgetAgyTopicConversation(input: AgyConversationTarget): void {
    const key = agyTopicKey(input);
    if (key) this.agyTopics().forget(key);
  }

  /**
   * The profile orchestrator's forced-fresh respawn: set the conversation's agy entry
   * aside (see AgyTopicSessionStore.take). `profileKey` is the orchestrator's key: a
   * bare Telegram topic id, or a `slack:` / `app:` key, which agy keys the same way.
   */
  hasAgyConversationForProfile(profileKey: string): boolean {
    return this.agyTopics().hasConversation(agyKeyOfProfileKey(profileKey));
  }

  takeAgyConversationForProfile(profileKey: string): AgyTopicEntry | null {
    return this.agyTopics().take(agyKeyOfProfileKey(profileKey));
  }

  /** Put back an entry set aside by takeAgyConversationForProfile, when nothing newer replaced it. */
  restoreAgyConversationForProfile(profileKey: string, entry: AgyTopicEntry): boolean {
    return this.agyTopics().restore(agyKeyOfProfileKey(profileKey), entry);
  }

  /** Forget the agy conversation of the topic `sessionName` serves (a fresh refresh). */
  forgetAgyConversationForSession(sessionName: string): boolean {
    return this.agyTopics().forgetBySession(sessionName);
  }

  private finishAgySessionReservation(session: Session): void {
    const r = this.agySessionReservations.get(session.id);
    // Run-logs folder hygiene (D12): the ended session's slot keeps its newest logs only.
    if (session.framework === ANTIGRAVITY_CLI_FRAMEWORK && this.agyTopicStore) {
      const key = this.agyTopicStore.keyForSession(session.tmuxSession);
      const logFile = key ? this.agyTopicStore.get(key)?.logFile : undefined;
      if (logFile) markAgyRunLogFinished(logFile);
      if (logFile && isAgyRunLogPath(logFile)) pruneAgyRunLogs(path.dirname(logFile), { protect: this.liveAgyRunLogs() });
      const home = key ? this.agyTopicStore.get(key)?.home : undefined;
      if (home) this.pruneAgyWorkHome(home);
    }
    if (!r) return;
    this.agySessionReservations.delete(session.id);
    finishAgyPlacement(antigravityQuotaGate(), r.accountId, r.reservationId, Date.now());
  }

  /** The stored agy topic record (log, home, account), for diagnostics and tests. */
  agyTopicRecord(input: AgyConversationTarget) {
    const key = agyTopicKey(input);
    return key ? this.agyTopics().get(key) : null;
  }

  /**
   * A finished agy job: classify agy's saved output. A quota wall walls the
   * account it ran on for every Antigravity lane (the process-wide gate), so the
   * next job, session or review fails over instead of hitting the same wall.
   * The scratch dir (the 0600 prompt file and the output copy) is then removed.
   */
  private onAgyJobComplete(session: Session): void {
    const run = this.agyJobRuns.get(session.tmuxSession);
    if (!run) return;
    this.agyJobRuns.delete(session.tmuxSession);
    finishAgyPlacement(antigravityQuotaGate(), run.accountId, run.reservationId, Date.now());
    // D24: confirm from the run's own log that AI-credit overflow stayed off.
    if (run.logFile) this.checkAgyCreditOverflowFromLog(readAgyLogHead(run.logFile, 4 * 1024 * 1024), run.accountId, session.tmuxSession);
    if (run.logFile) {
      markAgyRunLogFinished(run.logFile);
      if (isAgyRunLogPath(run.logFile)) pruneAgyRunLogs(path.dirname(run.logFile), { protect: this.liveAgyRunLogs() });
    }
    // requests-C §5: the run's own log decides whether its result may be used at all. A
    // discarded run is recorded as a declared failure (JobScheduler reads it synchronously
    // after this listener), and its output is not classified (it says nothing true about
    // the account placement chose).
    const verdict = this.agyRunLogVerdict(run.home, run.logFile, run.accountId);
    if (verdict?.discard) {
      try {
        fs.mkdirSync(jobDeclaredFailureDir(this.vaultStateDir), { recursive: true });
        fs.writeFileSync(jobDeclaredFailurePath(this.vaultStateDir, session.tmuxSession),
          `Antigravity run discarded: its own log showed ${verdict.identity === 'mismatch' ? 'a different signed-in account' : 'paid AI-credit use enabled'}`);
      } catch {
        // @silent-fallback-ok — the repair record from checkAgyRunLog still stands; logged below.
      }
      console.warn(`[SessionManager] antigravity job "${session.tmuxSession}" result discarded (identity ${verdict.identity}${verdict.creditOverflow ? ', credit overflow' : ''}).`);
    }
    if (run.home) this.pruneAgyWorkHome(run.home);
    try {
      if (verdict?.discard) return;
      const output = fs.existsSync(run.outputFile) ? fs.readFileSync(run.outputFile, 'utf8') : '';
      const rcRaw = fs.existsSync(run.outputFile.replace(/\.out$/, '.rc'))
        ? fs.readFileSync(run.outputFile.replace(/\.out$/, '.rc'), 'utf8').trim()
        : '';
      const rc = /^\d+$/.test(rcRaw) ? Number(rcRaw) : null;
      const kind = classifyAgyJobOutput(output, rc);
      if (kind === 'quota-exhausted') {
        const nowMs = Date.now();
        // Reset hint from agy's own diagnostics only (event lines carry the model's text).
        const diagnostics = output.split(/\r?\n/).filter((l) => !l.trimStart().startsWith('{"event"')).join('\n');
        wallAgyAccount(antigravityQuotaGate(), run.accountId, nowMs, agyWallUntilMs(diagnostics, extractAgyResultJson(output), nowMs), quotaGroupForModel(run.model));
        console.warn(`[SessionManager] antigravity job "${session.tmuxSession}" hit the quota wall — account ${run.accountId ?? 'default home'} walled; new Antigravity work fails over until it resets.`);
      } else if (kind) {
        console.warn(`[SessionManager] antigravity job "${session.tmuxSession}" finished without doing its work (${kind}).`);
      }
    } catch (err) {
      // @silent-fallback-ok — logged; the job's own exit status still records the run.
      console.warn(`[SessionManager] could not classify antigravity job "${session.tmuxSession}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      try {
        SafeFsExecutor.safeRmSync(path.dirname(run.outputFile), { recursive: true, force: true, operation: 'antigravity-cli:job-scratch-cleanup' });
      } catch {
        // @silent-fallback-ok — a leftover scratch dir is harmless and swept with the agy-scratch- prefix.
      }
    }
  }

  setCodexAccountHomesResolver(resolver: () => string[]): void {
    this.codexAccountHomesResolver = resolver;
  }

  /**
   * Pool placement for a new headless Codex session. Returns the account to
   * launch under (the session is tagged with it), or null for the default
   * login. Throws a `codex-accounts-walled` refusal — before any tmux session
   * exists — when every pool Codex account is at its wall.
   */
  private codexHeadlessPlacement(context?: RoutineCodexPlacementContext): { configHome: string; accountId: string; validUntil?: number } | null {
    const decision = this.codexSpawnAccountResolver?.(context) ?? null;
    if (decision && 'refused' in decision) {
      const err = new Error(decision.refused) as Error & { code?: string };
      err.code = 'codex-accounts-walled';
      throw err;
    }
    return decision;
  }

  private applyLeasedCodexLaunchSettings(argv: string[], env: NodeJS.ProcessEnv): void {
    argv.splice(2, 0, '-c', 'cli_auth_credentials_store="file"');
    for (const key of ['OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_ORG_ID', 'OPENAI_PROJECT_ID', 'INSTAR_DISABLE_RULE1_OPENAI']) {
      env[key] = '';
    }
  }

  private assertCodexLaunchLease(
    pinned: { accountId: string; validUntil?: unknown },
    pinnedHome: string | undefined,
    context: RoutineCodexPlacementContext,
  ): void {
    const current = this.codexHeadlessPlacement(context);
    const now = Date.now();
    if (!current || !current.validUntil || now >= current.validUntil
      || typeof pinned.validUntil !== 'number' || now >= pinned.validUntil
      || current.accountId !== pinned.accountId || this.resolvePinnedSpawnHome(current) !== pinnedHome) {
      const error = new Error('routine-codex-placement: account placement changed before launch') as Error & { code?: string };
      error.code = 'codex-accounts-walled';
      throw error;
    }
  }

  /**
   * Wire the credential re-pointing gate (census #5/#6). Called from server startup; absent /
   * flag-off keeps spawn placement on the enrollment home exactly as today.
   */
  setCredentialLocationGate(gate: import('./CredentialLocationGate.js').CredentialLocationGate): void {
    this.credentialLocationGate = gate;
  }

  /**
   * Census #5/#6: resolve a pinned account's LIVE spawn home through the ledger gate. Returns the
   * account's current slot when re-pointing is enabled AND the ledger knows it; otherwise the
   * enrollment `configHome` unchanged (today's behavior). Sync + fail-open (the gate never throws).
   */
  resolvePinnedSpawnHome(pinned: { configHome: string; accountId: string }): string {
    if (!this.credentialLocationGate) return pinned.configHome;
    return this.credentialLocationGate.slotForAccount(pinned.accountId, pinned.configHome);
  }

  /**
   * Defensive onboarding-readiness seed before any launch under a pool
   * account's CLAUDE_CONFIG_DIR (2026-06-09 incident): a headless-enrolled
   * home is missing the interactive first-launch flags, so an interactive
   * relaunch into it wedges on the onboarding screens. Cheap + idempotent —
   * safe to call on every pinned/swapped launch. Never throws (fail-safe by
   * the util's contract); failures are logged, not fatal, because the worst
   * case is the pre-fix behavior, not a dead spawn path.
   */
  /** The agent directory sessions launch in. Exposed because the folder-trust
   *  acknowledgement a config home needs is keyed on this exact path, and the
   *  callers that seed a swap target's home (SessionRefresh) only hold a
   *  SessionManager. */
  agentProjectDir(): string {
    return this.config.projectDir;
  }

  /** The default login's first-run answers are checked once per process. */
  private defaultHomeFirstRunChecked = false;

  private ensurePinnedHomeInteractiveReady(configHome: string | null, lane: string, codeModeConsent = false): void {
    // projectDir is what makes the folder-trust acknowledgement specific to the
    // directory this session will actually launch in — without it the home can
    // read as ready and still die at "Do you trust the files in this folder?".
    // codeModeConsent (job-code-mode) also pre-answers Code Mode's one-time consent screen.
    const ready = ensureClaudeFirstRunAnswered(configHome, this.config.projectDir, codeModeConsent ? { codeModeConsent: true } : undefined);
    if (ready.patched) {
      console.log(`[SessionManager] ${lane}: made ${configHome} interactive-ready (${ready.reason})`);
    } else if (ready.reason !== 'already interactive-ready') {
      console.warn(`[SessionManager] ${lane}: could not verify ${configHome} interactive-ready — ${ready.reason}`);
    }
  }

  /**
   * Register a predicate that vetoes zombie cleanup when a compaction recovery
   * is in flight. When it returns true, the idle-prompt killer skips the
   * session and resets its idle clock so cleanup won't race the recovery
   * window. Wired by CompactionSentinel at server startup.
   */
  setActiveRecoveryChecker(checker: (session: Session) => boolean): void {
    this.activeRecoveryChecker = checker;
  }

  /**
   * Register the shared ReapGuard (UNIFIED-SESSION-LIFECYCLE §P2). Once set,
   * every AUTONOMOUS terminate consults it: a non-null KEEP reason makes the
   * terminate a no-op `{ terminated:false, skipped:<reason> }`. Wired in server.ts
   * with the same signal closures that back SessionReaper, so a killer can only
   * *request* a kill — the authority refuses to end a guarded session. Operator
   * kills bypass the guard. Unset (tests/standalone) → no guard consult.
   */
  setReapGuard(guard: ReapGuard, finalProcessCheck?: (tmux: string) => boolean): void {
    this.finalProcessCheck = finalProcessCheck;
    this.reapGuard = guard;
  }

  /**
   * Wire the best-effort "one per incident" dedupe seam for the idle-zombie veto
   * P19 breaker (session-respawn-thrash Fix A′). Server boot injects the shared
   * IncidentDedupe so the breaker escalation coalesces across ticks. Unset ⇒ the
   * breaker never escalates (best-effort, signal-only).
   */
  setIncidentDedupe(seam: IncidentDedupe): void {
    this.incidentDedupe = seam;
  }

  /**
   * Evaluate the ReapGuard ONCE for the idle-zombie kill decision (C2/R4-2). Calls
   * blockedReason with NO bypass flags (the idle-zombie branch never bypasses), and
   * normalizes the vetoing reason to its STABLE ledger key. The verdict is threaded
   * through both the backoff gate (shouldRequest) and the terminate call so the
   * guard is never double-evaluated with a possibly-changed reason between them.
   */
  private computeIdleZombieReapVerdict(
    session: Session,
    _now: number,   // stays UNUSED — the reasonKey MUST be time-independent (same key every tick)
  ): { blocked: ReapKeepReason | null; reasonKey: string | null } {
    // KEY CONSISTENCY (idle-zombie-veto-key-consistency.md): the veto-backoff ledger keys
    // its cooldown on this reasonKey, but recordVeto stores the reason terminateSessionInternal
    // ACTUALLY returns. That method's skip precedence is `protected` → the lease gate
    // (`not-lease-holder`) → the reapGuard cascade. On a STANDBY machine it short-circuits at
    // the lease gate and stores `not-lease-holder` (NOT a reapGuard reason). If this pre-check
    // key differs from the stored key, the reason-key stale-reprieve deletes the ledger entry
    // every tick and the 30m cooldown never holds (the observed 5s spin). Mirror that precedence
    // here so the pre-check key == the key recordVeto will store. `blocked` stays the RAW reapGuard
    // verdict (only reasonKey is overridden) so the C2/R4-2 single-guard-eval threading to
    // terminateSessionInternal is preserved. Equivalence with terminateSessionInternal is enforced
    // by a CI property test, NOT by discipline (Structure > Willpower).
    const blocked = this.reapGuard?.blockedReason(session) ?? null;
    if (blocked?.reason === 'protected') return { blocked, reasonKey: 'protected' };
    if (this.isAwakeMachine && !this.isAwakeMachine()) return { blocked, reasonKey: 'not-lease-holder' };
    return { blocked, reasonKey: normalizeReasonKey(blocked) };
  }

  /**
   * P19 breaker (Fix A′): after `idleKillEscalateAfter` consecutive veto episodes
   * on a session whose keep-reason is still active, raise ONE attention item via
   * the injected dedupe seam so it emits at most once per incident within the
   * process window. Signal-only — best-effort; if no seam is injected nothing
   * emits. Never spawns a topic or touches a transport directly.
   */
  private maybeEscalateIdleZombieVeto(session: Session, topicId: number | null, reasonKey: string): void {
    const incidentKey = 'idle-zombie-veto:' + (topicId ?? 'none') + ':' + reasonKey;
    if (this.incidentDedupe?.shouldEmit(incidentKey, 24 * 60 * 60 * 1000)) {
      this.idleZombieVetoEscalated.set(session.id, topicId);
      this.emit('idleZombieVetoEscalation', {
        session,
        topicId,
        reasonKey,
        message: `Session "${session.name}" on ${topicId != null ? topicRef(topicId) : 'no topic'} is permanently vetoed from idle-zombie cleanup (reason: ${reasonKey}) — likely a stuck open-commitment or a resume-loop; investigate.`,
      });
    }
  }

  /**
   * Idle-zombie kill decision (session-respawn-thrash Fix A). Factored out of
   * monitorTick so the enabled/disabled split is unit-testable in isolation.
   *
   * ENABLED (idleKillBackoff constructed) — veto-backoff path: evaluate the guard
   * once, honor the reason-key-aware cooldown, attempt the kill through the SAME
   * verdict, then either drop state on a real kill or record the veto (logging ONCE
   * per episode + escalating after N episodes). DISABLED (field undefined) — the
   * exact prior per-tick behavior: attempt terminateSession every tick.
   *
   * @returns whether a kill was actually performed (for the caller's WARN wording).
   */
  /**
   * attention-lifecycle-close-on-cause §3.3 — sessions whose idle-zombie veto was
   * escalated to the attention queue, by topic. When the veto ends (the session
   * was finally killed, or its backoff state is dropped because it is gone) the
   * server closes that row via `idleZombieVetoCleared`.
   */
  private readonly idleZombieVetoEscalated = new Map<string, number | null>();

  private noteIdleZombieVetoEnded(sessionId: string): void {
    if (!this.idleZombieVetoEscalated.has(sessionId)) return;
    const topicId = this.idleZombieVetoEscalated.get(sessionId) ?? null;
    this.idleZombieVetoEscalated.delete(sessionId);
    this.emit('idleZombieVetoCleared', { sessionId, topicId });
  }

  private async handleIdleZombie(
    session: Session,
    idleMs: number,
    binding: string | number | null,
    now: number,
    bindingNote: string,
    killThresholdMinutes: number,
  ): Promise<void> {
    void killThresholdMinutes; // threshold already applied by the caller
    if (this.idleKillBackoff) {
      // ENABLED — veto-backoff path.
      // The production guard consults the process table even on a cooldown tick.
      // Without a sample, leave the cooldown and the session alone.
      const read = () => this.computeIdleZombieReapVerdict(session, now);
      if (this.finalProcessCheck) await this.warmProcessTable();
      const verdict = this.finalProcessCheck ? this.observeProcesses(read) : read();
      if (!verdict) return;
      // Unkeyable fail-open (R4-4): a truthy veto with no usable reason string →
      // re-evaluate this tick rather than gate on a fabricated key.
      const unkeyable = verdict.blocked != null && verdict.reasonKey == null;
      if (!unkeyable && !this.idleKillBackoff.shouldRequest(session.id, now, verdict.reasonKey)) {
        // Inside the cooldown, same reason → quiet skip: no terminate attempt,
        // no reap-log write.
        return;
      }
      const result = await this.#terminateSessionInternal(
        session.id,
        'idle-zombie',
        { disposition: 'terminal' },
        { blocked: verdict.blocked },
      );
      if (result.terminated) {
        console.warn(`[SessionManager] Session "${session.name}" idle at prompt for ${Math.round(idleMs / 60_000)}m with no active processes${bindingNote}. Killing zombie.`);
        this.idleKillBackoff.recordKilled(session.id);
        this.noteIdleZombieVetoEnded(session.id);
      } else {
        const vetoKey = normalizeReasonKey(result.skipped ? { reason: result.skipped } : null)
          ?? verdict.reasonKey ?? 'unknown';
        // Cooldown applies to EVERY skip reason (the flood-stop benefit is
        // universal — incl. a STANDBY machine's `not-lease-holder` every-tick skip,
        // itself a documented reap-log flood source).
        const firstOfEpisode = this.idleKillBackoff.recordVeto(session.id, now, vetoKey);
        if (firstOfEpisode) {
          console.warn(`[SessionManager] Session "${session.name}" idle-zombie cleanup vetoed (${vetoKey})${bindingNote} — backing off re-attempts.`);
        }
        // Breaker (Fix A′): escalate ONLY when the persisting reason is a genuine
        // STUCK-session keep-reason (second-pass review point 9). Authority/CAS
        // skips (`not-lease-holder` on a standby machine, `in-flight`, `protected`,
        // `already-*`, …) back off above but must NEVER raise the "permanently
        // vetoed from idle-zombie cleanup" attention item — that wording is false
        // for them, and a standby machine would otherwise emit misleading HIGH items.
        if (
          IDLE_ZOMBIE_ESCALATION_REASONS.has(vetoKey)
          && this.idleKillBackoff.episodeCount(session.id) >= this.idleKillEscalateAfter
        ) {
          const topicId = typeof binding === 'number'
            ? binding
            : (binding != null && /^-?\d+$/.test(String(binding)) ? Number(binding) : null);
          this.maybeEscalateIdleZombieVeto(session, topicId, vetoKey);
        }
      }
      return;
    }
    // DISABLED — prior per-tick behavior EXACTLY.
    console.warn(`[SessionManager] Session "${session.name}" idle at prompt for ${Math.round(idleMs / 60_000)}m with no active processes${bindingNote}. Killing zombie.`);
    await this.terminateSession(session.id, 'idle-zombie', { disposition: 'terminal' });
  }

  /**
   * Wire the SDK-credit reader used by the headless-spawn-reroute 'auto'
   * decision (june15-headless-spawn-reroute, PR2). Server boot passes
   * anthropicRegistration.readSdkCredit — the same TTL-cached reader PR1's
   * routing policy uses — so the reroute decision and the intelligence-funnel
   * routing share ONE credit source and can't drift. Unset ⇒ 'auto' resolves to
   * the subscription floor (null-snapshot contract of decideSdkVsSubscription).
   */
  setSdkCreditReader(
    reader: () => Promise<import('../providers/primitives/observability/usageMeterProvider.js').AgentSdkCreditSnapshot | null>,
  ): void {
    this.readSdkCredit = reader;
  }

  /**
   * Flag/unflag a session as long-`indeterminate` (UNIFIED-SESSION-LIFECYCLE §P5).
   * Driven by the StaleSessionBackstop. A flagged session still counts toward the
   * soft scheduler cap, but is excluded from the ABSOLUTE `maxSessions × 3` cap so
   * a fleet of unverifiable panes can never lock a human out of spawning.
   */
  markLongIndeterminate(sessionId: string, isLong: boolean): void {
    if (isLong) this.longIndeterminateSessions.add(sessionId);
    else this.longIndeterminateSessions.delete(sessionId);
  }

  /**
   * Update a session's display `name` only (UNIFIED-SESSION-LIFECYCLE bonus —
   * session label follows topic rename). NEVER touches `tmuxSession` (the
   * stable key tmux + every internal lookup uses) or `id` (the stable UUID
   * state lookups use). The rename surfaces in the dashboard + any place that
   * prints `session.name`; the operational identity stays intact.
   *
   * Idempotent + safe: if the session isn't found or the name is unchanged,
   * the call is a no-op. Returns true when a save occurred.
   */
  renameSessionByTmux(tmuxSession: string, newName: string): boolean {
    if (!newName || typeof newName !== 'string') return false;
    const trimmed = newName.trim();
    if (!trimmed) return false;
    const session = this.state.findSessionByTmux(tmuxSession);
    if (!session) return false;
    if (session.name === trimmed) return false;
    session.name = trimmed;
    this.state.saveSession(session);
    return true;
  }

  /**
   * Resolve tri-state liveness for many sessions from ONE tmux snapshot via the
   * P1 oracle (UNIFIED-SESSION-LIFECYCLE §P5 backstop). `reachable` is false when
   * the snapshot was non-authoritative (control plane unreachable) — in which
   * case every session resolves `indeterminate`. Shares the oracle's short-TTL
   * cache, so the backstop and boot-purge never double-probe within a tick.
   */
  async probeLivenessBatch(
    tmuxSessions: string[],
  ): Promise<{ reachable: boolean; liveness: Map<string, 'alive' | 'dead' | 'indeterminate'> }> {
    const results = await this.livenessOracle.probeAll(tmuxSessions);
    const liveness = new Map<string, 'alive' | 'dead' | 'indeterminate'>();
    for (const [name, r] of results) liveness.set(name, r.liveness);
    // With a single authoritative snapshot, a session is only `indeterminate`
    // when the whole snapshot was non-authoritative — i.e. the server is
    // unreachable. So "reachable" ⟺ at least one definitive (alive/dead) verdict.
    const reachable = tmuxSessions.length === 0 || [...liveness.values()].some((l) => l !== 'indeterminate');
    return { reachable, liveness };
  }

  /**
   * Register the multi-machine lease/awake predicate. When set and it returns
   * false, an AUTONOMOUS terminate is a no-op `skipped:'not-lease-holder'` — only
   * the awake/lease-holding machine may autonomously reap; a standby may detect
   * and signal but never kill another machine's sessions. Operator kills bypass,
   * and so does the runtime-private topic-moved closeout authority (F8: closing
   * THIS machine's own leftover session for a topic that moved away is not
   * "killing another machine's session", and the old owner is by definition
   * usually not the lease holder). Unset → treated as awake
   * (single-machine default).
   */
  setAwakeChecker(fn: () => boolean): void {
    this.isAwakeMachine = fn;
  }

  /**
   * Set the Prompt Gate InputDetector for prompt monitoring.
   * When set, monitorTick() will capture output and feed it to the detector.
   */
  setPromptDetector(detector: InputDetector): void {
    this.promptDetector = detector;
    // Clean up detector state when sessions end
    this.on('sessionComplete', (session: Session) => {
      detector.cleanup(session.tmuxSession);
      this.relayLeases.delete(session.id);
      this.errorNudgedSessions.delete(session.id);
      this.idleErrorClassified.delete(session.id);
      this.errorNudgeTotal.delete(session.id);
      this.pasteRetried.delete(session.id);
    });
  }

  /** Set the watcher for open menus. monitorTick() hands it one look at each running session. */
  setPermissionPromptResolver(resolver: PermissionPromptAutoResolver): void {
    this.permissionPromptResolver = resolver;
  }

  /**
   * Grant a relay lease to a session — extends idle timeout while waiting for
   * a Telegram relay response. Prevents the zombie killer from killing sessions
   * that are legitimately waiting for user input.
   */
  grantRelayLease(sessionId: string, durationMs: number): void {
    this.relayLeases.set(sessionId, Date.now() + durationMs);
  }

  /**
   * Clear a relay lease (prompt was answered or timed out).
   */
  clearRelayLease(sessionId: string): void {
    this.relayLeases.delete(sessionId);
  }

  /**
   * True if the session has an unexpired relay lease (a prompt was relayed and
   * we are waiting on the user). Gate H of the SessionReaper — keyed on the
   * instar session id, not the tmux name. (SESSION-REAPER-SPEC §3.1(4)H.)
   */
  isRelayLeaseActive(sessionId: string): boolean {
    const expiry = this.relayLeases.get(sessionId);
    return expiry != null && expiry > Date.now();
  }

  /** The resolved protected-session list (incl. the `<project>-server` default).
   *  Exposed so the SessionReaper's gate A uses the SAME list the idle-kill /
   *  terminateSession guards enforce, rather than re-reading raw file config. */
  getProtectedSessions(): string[] {
    return this.config.protectedSessions;
  }

  /** Resolves a tmux session to its bound Telegram topic, for `topic:<id>`
   *  entries in `standingSessions`. Wired by server.ts; null ⇒ name-only match. */
  private standingTopicResolver: ((tmuxSession: string) => number | null) | null = null;

  setStandingTopicResolver(fn: ((tmuxSession: string) => number | null) | null): void {
    this.standingTopicResolver = fn;
  }

  /** Whether a topic belongs to a project that is still going. Wired by server.ts; null ⇒ no project is known. */
  private activeProjectTopic: ((topicId: number) => boolean) | null = null;

  setActiveProjectTopics(fn: ((topicId: number) => boolean) | null): void {
    this.activeProjectTopic = fn;
  }

  /** Signal sink for "this session showed Claude Code's Login expired frame under this config
   *  home". Wired by server.ts to the QuotaPoller, which alone decides pool status. */
  private loginExpiredSink: ((input: { configHome: string; session: string; messageLed?: boolean; onlyIfRefused?: boolean }) => void) | null = null;

  /** `messageLed` (CMT-1008): the frame was the CLI's own `⏺` message line, not a tool result —
   *  only then may the sighting change pool state on its own. */
  setLoginExpiredSink(fn: ((input: { configHome: string; session: string; messageLed?: boolean; onlyIfRefused?: boolean }) => void) | null): void {
    this.loginExpiredSink = fn;
  }

  /** Signal sink for "this INTERACTIVE session has sat at Claude Code's expired-login screen past
   *  the dwell" (CMT-1008). Wired by server.ts to InteractiveLoginExpiredRecovery, which owns the
   *  pool marking and the swap; this class only detects. */
  private interactiveLoginExpiredSink: ((input: InteractiveLoginExpiredSignal) => void | Promise<unknown>) | null = null;

  setInteractiveLoginExpiredSink(fn: ((input: InteractiveLoginExpiredSignal) => void | Promise<unknown>) | null): void {
    this.interactiveLoginExpiredSink = fn;
  }

  setLoginLineCheck(check: LoginLineCheck | null): void {
    this.loginLineCheck = check;
  }

  /** Put a handler ahead of the sink. When it returns true the signal is handled and goes no further. */
  prependInteractiveLoginExpiredSink(first: (input: InteractiveLoginExpiredSignal) => Promise<boolean>): void {
    const rest = this.interactiveLoginExpiredSink;
    this.interactiveLoginExpiredSink = async (input) => {
      if (await first(input)) return;
      await rest?.(input);
    };
  }

  /** A restored sign-in key for every later launch. `config` here is a copy, so server code can't reach it. */
  setAnthropicKey(key: string | null): void {
    this.config.anthropicApiKey = key ?? undefined;
  }

  /** Forget which sessions were already reported, so a stuck one is offered again on the next check. */
  clearInteractiveLoginReports(): void {
    this.interactiveLoginReportedAt.clear();
  }

  /** Unprotected topic sessions showing Claude Code's own login frame right now. */
  async listSessionsAtLoginScreen(): Promise<string[]> {
    const stuck: string[] = [];
    for (const session of this.listRunningSessions()) {
      if ((session.framework ?? 'claude-code') !== 'claude-code' || session.jobSlug) continue;
      if (this.config.protectedSessions.includes(session.tmuxSession)) continue;
      const pane = (await this.captureOutputMaybeAsync(session.tmuxSession, 40)) || '';
      const verdict = classifyLoginExpired(pane);
      if (verdict.loginExpired && verdict.messageLed) stuck.push(session.tmuxSession);
    }
    return stuck;
  }

  /** The key a session was launched with, as tmux holds it. Read for comparison only: never log it. */
  sessionLaunchKey(tmuxSession: string): string | null {
    try {
      const line = withSyncOp(() => execFileSync(this.config.tmuxPath, ['show-environment', '-t', `=${tmuxSession}:`, 'CLAUDE_CODE_OAUTH_TOKEN'], {
        encoding: 'utf-8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
      })).trim();
      const value = line.startsWith('CLAUDE_CODE_OAUTH_TOKEN=') ? line.slice('CLAUDE_CODE_OAUTH_TOKEN='.length) : '';
      return value || null;
    } catch { return null; } // @silent-fallback-ok: unset or unreadable means no launch key, and no key means no refresh
  }

  setCodexSigninTriggerSink(fn: ((input: { accountId: string; session: string }) => Promise<boolean | void> | void) | null): void {
    this.codexSigninTriggerSink = fn;
  }

  /** The configured standing-session entries (tmux names and `topic:<id>`). */
  getStandingSessions(): string[] {
    return this.config.standingSessions ?? [];
  }

  /**
   * Standing session (`sessions.standingSessions`): a long-lived coordinator no
   * AUTONOMOUS lifecycle path may end (idle reap, age limit, completion
   * detection), while it stays killable for a kill-to-respawn — `killSession`
   * deliberately does NOT consult this (that is the difference from
   * `protectedSessions`, which made the 2.0 desk unrestartable on 2026-10-05).
   * Matches by tmux name or by bound topic (`topic:<id>`). Never throws: an
   * unresolvable topic falls back to the name match only.
   * The session of a project that is still going counts too, for as long as the
   * project registry says so.
   */
  isStandingSession(tmuxSession: string): boolean {
    return this.isListedStandingSession(tmuxSession) || this.isActiveProjectSession(tmuxSession);
  }

  /** Named by hand in `sessions.standingSessions`: kept without any exception. */
  isListedStandingSession(tmuxSession: string): boolean {
    const entries = this.config.standingSessions;
    if (!entries || entries.length === 0) return false;
    if (entries.includes(tmuxSession)) return true;
    if (!entries.some(e => e.startsWith('topic:'))) return false;
    const topicId = this.standingTopic(tmuxSession);
    return topicId != null && entries.includes(`topic:${topicId}`);
  }

  /** Bound to the topic of a project that is still going. */
  isActiveProjectSession(tmuxSession: string): boolean {
    if (!this.activeProjectTopic) return false;
    const topicId = this.standingTopic(tmuxSession);
    return topicId != null && this.activeProjectTopic(topicId);
  }

  private standingTopic(tmuxSession: string): number | null {
    try { return this.standingTopicResolver?.(tmuxSession) ?? null; }
    catch { return null; /* @silent-fallback-ok: a name match needs no binding, and an unresolvable one names no topic and no project */ }
  }

  /** Mark a session as being reaped (two-phase reap window). The idle-kill path
   *  skips reaping sessions so the reaper is the single actor on them. */
  markReaping(sessionId: string): void {
    this.reapingSessions.add(sessionId);
  }

  /** Clear the reaping lease (reap completed or aborted). */
  clearReaping(sessionId: string): void {
    this.reapingSessions.delete(sessionId);
  }

  /** True if a reap is in flight for this session. */
  isReaping(sessionId: string): boolean {
    return this.reapingSessions.has(sessionId);
  }

  /**
   * Single-writer session termination — the sole ReapAuthority
   * (UNIFIED-SESSION-LIFECYCLE §P0, building on SESSION-REAPER-SPEC §3.6). EVERY
   * autonomous killer funnels through this so a session is killed at most once,
   * with exactly-once `beforeSessionKill`/`sessionComplete`/`sessionReaped`
   * emission and a correct `endedReason`.
   *
   * The authority holds the safety checks so a killer can only *request* a kill:
   *  - CAS on live status + an in-flight guard (prevents the double-kill race).
   *  - `protectedSessions` (never kill).
   *  - Lease-holder gate: an ordinary AUTONOMOUS reap on a standby machine is a
   *    no-op `skipped:'not-lease-holder'`. Two machine-local exceptions lift
   *    ONLY this gate: the existing F8 topic-moved closeout, and the private
   *    over-age monitor capability for this machine's own idle process.
   *  - ReapGuard (§P2): an AUTONOMOUS reap of a session the guard says to KEEP is
   *    a no-op `skipped:<keep-reason>` — even a buggy killer cannot end a guarded
   *    session.
   * Operator authority exists only on runtime-private internal calls. The public
   * method is structurally autonomous; caller labels and casts cannot mint it.
   *
   * Re-entrancy: the guard is consulted BEFORE this call acquires its own
   * in-flight lock, so the authority's lock for the kill it is performing is
   * never misread by the guard.
   *
   * `disposition:'recovery-bounce'` marks a kill-to-respawn (SessionRecovery,
   * version-skew, context-exhaustion) so the §P3 notifier stays silent — that is
   * a bounce, not a disappearance. Default `'terminal'`.
   *
   * @returns `{ terminated: true }` on a kill performed by THIS call, or
   *          `{ terminated: false, skipped }` describing why it was a no-op.
   */
  /**
   * A dead login in a wording LoginExpiredSignature does not know (stale-process-login-expired D7).
   * A Claude Code screen unchanged for LOGIN_EXPIRED_DWELL_MS whose last message is short is asked about ONCE; on a
   * "yes" the stored login is tested. All of it runs beside the tick. `act` is called only when that login was
   * refused, the session, its account, folder and screen are still the same with nothing running, and the refusal
   * still holds for the credential stored at that moment. Otherwise nothing happens; the test is repeated
   * after INTERACTIVE_LOGIN_REPORT_RETRY_MS while the screen stands.
   */
  private checkUnknownLoginWording(session: Session, pane: string, act: () => void | Promise<unknown>): void {
    const check = this.loginLineCheck;
    const key = session.tmuxSession;
    if (!check || (session.framework ?? CLAUDE_CODE_FRAMEWORK) !== CLAUDE_CODE_FRAMEWORK) return;
    if (key.startsWith('relogin-') || session.name.startsWith('relogin-')) return;
    const line = lastShortMessage(pane);
    if (!line) { this.loginLineState.delete(key); return; }
    const screenOf = (s: Session, text: string) => createHash('sha256')
      .update(JSON.stringify([s.id, s.startedAt, s.subscriptionAccountId ?? null, liveTail(text, 12)])).digest('hex');
    const now = Date.now();
    const screen = screenOf(session, pane);
    const state = this.loginLineState.get(key);
    if (!state || state.screen !== screen) { this.loginLineState.set(key, { screen, since: now }); return; }
    if (now - state.since < LOGIN_EXPIRED_DWELL_MS || state.checking || state.says === false) return;
    if (state.checkedAt !== undefined && now - state.checkedAt < INTERACTIVE_LOGIN_REPORT_RETRY_MS) return;
    state.checking = true;
    void (async () => {
      if (await this.hasActiveProcessesMaybeAsync(key)) return;
      if (!state.asked) {
        state.asked = true;
        state.says = await check.saysSignedOut(line);
      }
      const home = state.says ? this.configHomeForSession(key, { defaultWhenUnset: true }) : undefined;
      const refusal = home ? await check.storedLoginRefusal(home) : null;
      if (!home || !refusal) return;
      if (await this.hasActiveProcessesMaybeAsync(key)) return;
      const paneNow = (await this.captureOutputMaybeAsync(key, 40)) || '';
      if (await check.storedLoginRefusal(home, true) !== refusal) return;
      // Nothing is awaited between here and the act.
      const current = this.state.getSession(session.id);
      if (current?.status !== 'running' || this.loginLineState.get(key) !== state || screenOf(current, paneNow) !== screen) return;
      if (this.configHomeForSession(key, { defaultWhenUnset: true }) !== home) return;
      await act();
    })().catch((err) => { /* @silent-fallback-ok: an unfinished check changes nothing and is tried again after the retry window */
      console.warn(`[SessionManager] login check for "${session.name}" failed: ${err instanceof Error ? err.message : String(err)}`);
    }).finally(() => { state.checking = false; state.checkedAt = Date.now(); });
  }

  /**
   * Rerouted-branch helper: if the session's live tail has shown Claude Code's
   * dead-login frame for at least LOGIN_EXPIRED_DWELL_MS, terminate it (recorded
   * as killed, so its job reruns on its next trigger, where placement can pick a
   * signed-in account) and report a degradation naming the login folder.
   * Returns true when the session was ended. Never throws into the tick.
   */
  private async endIfLoginExpired(session: Session): Promise<boolean> {
    let pane = '';
    try {
      pane = (await this.captureOutputMaybeAsync(session.tmuxSession, 40)) || '';
    } catch { /* @silent-fallback-ok — an unreadable pane is re-checked next tick */
      return false;
    }
    const verdict = classifyLoginExpired(pane);
    if (!verdict.loginExpired) {
      this.loginExpiredFirstSeen.delete(session.tmuxSession);
      this.checkUnknownLoginWording(session, pane, () => this.endAtDeadLogin(session, { messageLed: true, line: UNKNOWN_LOGIN_WORDING, onlyIfRefused: true }));
      return false;
    }
    this.loginLineState.delete(session.tmuxSession);
    const now = Date.now();
    const firstSeen = this.loginExpiredFirstSeen.get(session.tmuxSession);
    if (firstSeen === undefined) {
      this.loginExpiredFirstSeen.set(session.tmuxSession, now);
      return false;
    }
    if (now - firstSeen < LOGIN_EXPIRED_DWELL_MS) return false;
    return this.endAtDeadLogin(session, { messageLed: verdict.messageLed === true, line: verdict.matchedLine });
  }

  private async endAtDeadLogin(session: Session, found: { messageLed: boolean; line?: string; onlyIfRefused?: boolean }): Promise<boolean> {
    // `defaultWhenUnset`: a session on the default login carries NO CLAUDE_CONFIG_DIR (the spawn
    // falls back to the process env), so an explicitly-unset var resolves to the default home here;
    // a tmux read FAILURE still yields undefined (never a guessed slot).
    const liveConfigHome = this.configHomeForSession(session.tmuxSession, { defaultWhenUnset: true });
    const configHome = liveConfigHome ?? 'the default login';
    if (liveConfigHome && this.loginExpiredSink) {
      try { this.loginExpiredSink({ configHome: liveConfigHome, session: session.tmuxSession, messageLed: found.messageLed, ...(found.onlyIfRefused ? { onlyIfRefused: true } : {}) }); }
      catch { /* @silent-fallback-ok — a signal sink failure must never block ending the session */ }
    }
    console.warn(`[SessionManager] Rerouted session "${session.name}" is stuck at an expired login (${configHome}): "${found.line}". Ending it so its slot is freed.`);
    // workEvidence: [] — the killer proved the session idle (a REPL at the login screen can do
    // nothing), so a live MCP child must not stamp it mid-work and queue a revival back onto
    // the same dead login.
    const killed = await this.terminateSession(session.id, 'rerouted-login-expired', {
      finalStatus: 'killed',
      disposition: 'terminal',
      workEvidence: [],
    });
    this.loginExpiredFirstSeen.delete(session.tmuxSession);
    if (killed.terminated) {
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.monitorTick.reroutedLoginExpired',
        primary: 'rerouted-interactive session runs under a signed-in login and completes via its sentinel',
        fallback: 'ended as soon as its live tail showed an expired login, instead of holding its slot to the lifetime cap',
        reason: `Session "${session.name}" launched under ${configHome}, which reports "${found.line}"`,
        impact: 'That run did no work; its job reruns on its next trigger. The login itself needs a fresh sign-in.',
      });
    }
    return killed.terminated;
  }

  /**
   * Codex-device-limit trigger (spec codex-device-limit-tripwire §2 B). A Codex session's live tail
   * that keeps looking like a sign-in problem for CODEX_SIGNIN_TRIGGER_DWELL_MS asks the quota
   * poller for ONE fresh read of the session's account. The screen text is never judged and never
   * benches anything (a session can print anything, including a conversation about device limits);
   * the read's own provider answer is what the tripwire judges. Brakes: one request per session per
   * CODEX_SIGNIN_TRIGGER_RETRY_MS; after a read found the account working, the same tail asks again
   * only once it changes or CODEX_SIGNIN_TRIGGER_QUIET_MS passes. Relogin helper sessions and
   * sessions with no pool account are skipped. Never throws into the tick.
   */
  private async checkCodexSigninTrigger(session: Session): Promise<void> {
    if (!this.codexSigninTriggerSink || !session.subscriptionAccountId) return;
    const key = session.tmuxSession;
    if (key.startsWith('relogin-') || session.name.startsWith('relogin-')) return;
    const now = Date.now();
    const lastCheck = this.interactiveLoginLastCheckAt.get(key);
    if (lastCheck !== undefined && now - lastCheck < INTERACTIVE_LOGIN_CHECK_INTERVAL_MS) return;
    this.interactiveLoginLastCheckAt.set(key, now);
    let pane = '';
    try {
      pane = (await this.captureOutputMaybeAsync(key, 40)) || '';
    } catch { /* @silent-fallback-ok — an unreadable pane is re-checked next interval */
      return;
    }
    const tail = liveTail(pane, 12).join('\n');
    const match = tail.match(CODEX_SIGNIN_TRIGGER_RE);
    const state = this.codexSigninTrigger.get(key);
    if (!match) {
      if (state && !state.quietUntil) this.codexSigninTrigger.delete(key);
      return;
    }
    const matched = createHash('sha256').update(tail).digest('hex').slice(0, 16);
    if (!state) { this.codexSigninTrigger.set(key, { firstSeen: now, matched }); return; }
    if (state.quietUntil && state.matched === matched && now < state.quietUntil) return;
    if (now - state.firstSeen < CODEX_SIGNIN_TRIGGER_DWELL_MS) return;
    if (state.requestedAt !== undefined && now - state.requestedAt < CODEX_SIGNIN_TRIGGER_RETRY_MS) return;
    state.requestedAt = now;
    state.matched = matched;
    state.quietUntil = undefined;
    // Fire-and-forget (like the Claude login-expired sink): the read can take seconds or wait in the
    // read gate, and must never hold up the monitor tick.
    const warn = (err: unknown) => console.warn(`[SessionManager] codex sign-in check for "${session.name}" failed: ${err instanceof Error ? err.message : String(err)}`);
    try {
      const r = this.codexSigninTriggerSink({ accountId: session.subscriptionAccountId, session: key });
      if (r && typeof (r as Promise<unknown>).then === 'function') {
        (r as Promise<boolean | void>).then((working) => {
          if (working === true && this.codexSigninTrigger.get(key) === state) state.quietUntil = Date.now() + CODEX_SIGNIN_TRIGGER_QUIET_MS;
        }, warn);
      }
    } catch (err) { /* @silent-fallback-ok — a failed request is retried after the retry window */
      warn(err);
    }
  }

  /**
   * Interactive-branch helper (CMT-1008): a topic-bound Claude Code session placed on a login whose
   * CLI sign-in has expired shows "Login expired · Please run /login" (or "Not logged in · Run
   * /login") on every turn and never recovers on its own. When the live tail has shown that frame
   * for LOGIN_EXPIRED_DWELL_MS, hand it to the recovery sink once per episode (re-offered after
   * INTERACTIVE_LOGIN_REPORT_RETRY_MS if the screen persists). Detection only: it never kills,
   * swaps, or touches pool state itself. Never throws into the tick.
   */
  private async reportInteractiveLoginExpired(session: Session): Promise<void> {
    if (!this.interactiveLoginExpiredSink) return;
    const key = session.tmuxSession;
    const now = Date.now();
    const lastCheck = this.interactiveLoginLastCheckAt.get(key);
    if (lastCheck !== undefined && now - lastCheck < INTERACTIVE_LOGIN_CHECK_INTERVAL_MS) return;
    this.interactiveLoginLastCheckAt.set(key, now);
    let pane = '';
    try {
      pane = (await this.captureOutputMaybeAsync(key, 40)) || '';
    } catch { /* @silent-fallback-ok — an unreadable pane is re-checked next interval */
      return;
    }
    const verdict = classifyLoginExpired(pane);
    // Only the CLI's own message line counts here: a `⎿`-led tool result (e.g. the session ran
    // `claude auth status` against some login) must never mark this session's account.
    if (!verdict.loginExpired || !verdict.messageLed) {
      this.loginExpiredFirstSeen.delete(key);
      this.interactiveLoginReportedAt.delete(key);
      if (verdict.loginExpired) this.loginLineState.delete(key);
      else this.checkUnknownLoginWording(session, pane, () => this.offerLoginRecovery(session, UNKNOWN_LOGIN_WORDING, true));
      return;
    }
    this.loginLineState.delete(key);
    const firstSeen = this.loginExpiredFirstSeen.get(key);
    if (firstSeen === undefined) {
      this.loginExpiredFirstSeen.set(key, now);
      return;
    }
    if (now - firstSeen < LOGIN_EXPIRED_DWELL_MS) return;
    const reportedAt = this.interactiveLoginReportedAt.get(key);
    if (reportedAt !== undefined && now - reportedAt < INTERACTIVE_LOGIN_REPORT_RETRY_MS) return;
    this.interactiveLoginReportedAt.set(key, now);
    this.offerLoginRecovery(session, verdict.matchedLine ?? '', false);
  }

  private offerLoginRecovery(session: Session, line: string, onlyIfRefused: boolean): void {
    if (!this.interactiveLoginExpiredSink) return;
    const key = session.tmuxSession;
    const configHome = this.configHomeForSession(key, { defaultWhenUnset: true });
    console.warn(`[SessionManager] Interactive session "${session.name}" is stuck at an expired login (${configHome ?? 'unknown login'}): "${line}". Handing it to login-expired recovery.`);
    try {
      const r = this.interactiveLoginExpiredSink({
        session: key,
        sessionName: session.name,
        configHome: configHome ?? null,
        accountId: session.subscriptionAccountId ?? null,
        matchedLine: line,
        protected: this.config.protectedSessions.includes(key),
        ...(onlyIfRefused ? { onlyIfRefused: true } : {}),
      });
      if (r && typeof (r as Promise<unknown>).catch === 'function') {
        (r as Promise<unknown>).catch((err) => console.warn(`[SessionManager] login-expired recovery for "${session.name}" failed: ${err instanceof Error ? err.message : String(err)}`));
      }
    } catch (err) { /* @silent-fallback-ok — a sink failure is logged and re-offered after the retry interval */
      console.warn(`[SessionManager] login-expired recovery for "${session.name}" threw: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async terminateSession(
    sessionId: string,
    reason: string,
    opts?: {
      finalStatus?: 'completed' | 'killed';
      disposition?: 'terminal' | 'recovery-bounce';
      /** UNTRUSTED caller-supplied provenance claim (REMOTE-SESSION-CLOSE-SPEC
       *  §2.3) — recorded in the reap-log as `viaClaim`, NEVER consulted in any
       *  authority/bypass decision (signal-vs-authority). */
      via?: string;
      workEvidence?: string[];
    },
  ): Promise<{ terminated: boolean; skipped?: string }> {
    // Public enforcement boundary — re-evaluates the guard itself (no precomputed
    // verdict). The single-guard-eval precompute is a PRIVATE same-tick optimization
    // used only by the idle-zombie branch (R3-1/R4-2); it is NEVER a public option.
    // Copy only inert/public fields. Do not spread the caller object: JavaScript
    // callers can force undeclared keys through a cast, and every guard bypass is
    // authority. Trusted lifecycle components receive a birth-bound closure.
    return this.#terminateSessionInternal(
      sessionId,
      reason,
      {
        finalStatus: opts?.finalStatus,
        disposition: opts?.disposition,
        via: opts?.via,
        workEvidence: opts?.workEvidence,
        // Public callers are always autonomous. Explicit operator authority is
        // confined to runtime-private call sites inside this class; labels,
        // unknown values, and caller casts cannot bypass any guard.
        origin: 'autonomous',
      },
    );
  }

  /**
   * The single-writer termination implementation. `precomputedGuardVerdict`, when
   * provided (ONLY by the idle-zombie branch, which uses no bypass flags), threads
   * the already-computed ReapGuard verdict through so the guard is not
   * double-evaluated in the same tick (C2). Every OTHER caller passes it undefined
   * and the guard is evaluated here exactly as before.
   */
  async #terminateSessionInternal(
    sessionId: string,
    reason: string,
    opts?: {
      finalStatus?: 'completed' | 'killed';
      disposition?: 'terminal' | 'recovery-bounce';
      origin?: 'operator' | 'autonomous';
      /** UNTRUSTED caller-supplied provenance claim (REMOTE-SESSION-CLOSE-SPEC
       *  §2.3) — recorded in the reap-log as `viaClaim`, NEVER consulted in any
       *  authority/bypass decision (signal-vs-authority). */
      via?: string;
      knownDead?: boolean;
      bypassRecoveryFlag?: boolean;
      bypassActiveProcessKeep?: boolean;
      /** Lifts ONLY `active-project`. The SessionReaper sets it while memory is critically short;
       *  the age, completion and login rules never do. */
      bypassActiveProjectKeep?: boolean;
      /**
       * Post-transfer closeout correctness (F1, Part E): a NARROW keep-reason
       * bypass that lifts ONLY the `recent-user-message` keep-reason (mirroring
       * `bypassActiveProcessKeep`). The SessionReaper sets it ONLY on a
       * liveness-CONFIRMED genuine move (Part C `true`) whose freshest LOCAL user
       * message PREDATES the liveness snapshot — so a duplicate leftover with a
       * stale pre-move "recent" message can actually shed. Every OTHER KEEP-guard
       * (active-subagent, open-commitment, recovery-in-flight, …) is re-checked
       * fresh and still vetoes. Spec: docs/specs/post-transfer-closeout-correctness.md.
       */
      bypassRecentUserMessageForConfirmedMove?: boolean;
      /** See SessionTerminateAuthorityOptions.standDownDrainedClose — verified
       *  here against `standDownDrainProbe`, never trusted. */
      standDownDrainedClose?: boolean;
      /** Module-private capability minted only by #terminateLocalAgeExpiredSession.
       *  It proves the request originated in THIS SessionManager's monitor over
       *  THIS machine's state tree and local tmux namespace. Never public. */
      localAgeLimitReapCapability?: typeof LOCAL_AGE_LIMIT_REAP_CAPABILITY;
      /** Module-private proof from the rerouted-session monitor. The termination
       * guard rechecks the saved session's lane and elapsed hard lifetime. */
      reroutedLifetimeReapCapability?: typeof REROUTED_LIFETIME_REAP_CAPABILITY;
      /** Age-limit kill only: the age gate saw this session working after it
       *  passed its age limit. Passed through on `sessionReaped` so the resume
       *  queue does not count the revival as a kill-resume-kill loop. */
      seenWorkingPastAgeLimit?: boolean;
      /** Birth-bound SessionReaper assertion after ownership/liveness/dwell. */
      localPostTransferCloseout?: boolean;
      /** See SessionTerminateAuthorityOptions.topicTransferClose. */
      topicTransferClose?: boolean;
      /**
       * Runtime-private: this session holds memory its place's readers must not see,
       * and a message is about to reach it. The ordinary keeps protect a busy session,
       * and a busy session is exactly the one that would answer, so they do not apply.
       * Only `protected`, which is checked before this, still wins.
       */
      memoryAudienceClose?: boolean;
      /**
       * Killer-supplied work evidence (reap-notify spec R2.1): computed at the
       * KILLER's decision point — the only moment the work was observable (the
       * quota-shed migrator computes it BEFORE its Ctrl+C grace round tears the
       * work down; a chokepoint re-run is empty by construction for
       * guard-cleared kills). Clamped to the WorkEvidence enum here regardless
       * of which killer supplied it; unknown names are dropped, not stored.
       */
      workEvidence?: string[];
    },
    /** Idle-zombie-only same-tick optimization (C2/R4-2): the ReapGuard verdict
     *  already computed by computeIdleZombieReapVerdict, threaded here so the guard
     *  is evaluated ONCE. Only the idle-zombie branch (which uses no bypass flags)
     *  supplies it; every other caller leaves it undefined and the guard is
     *  re-evaluated below. NEVER exposed on the public terminateSession() signature. */
    precomputedGuardVerdict?: { blocked: ReapKeepReason | null },
  ): Promise<{ terminated: boolean; skipped?: string }> {
    const session = this.state.getSession(sessionId);
    if (!session) return { terminated: false, skipped: 'not-found' };
    // CAS: only live sessions are terminable. Idempotent for already-terminal ones.
    if (session.status !== 'running' && session.status !== 'starting') {
      return { terminated: false, skipped: `already-${session.status}` };
    }

    const codexTransfer = opts?.topicTransferClose === true && !opts.bypassActiveProcessKeep && session.framework === CODEX_CLI_FRAMEWORK;
    const origin = opts?.origin ?? 'autonomous';
    const disposition = opts?.disposition ?? 'terminal';
    const holdsServingLease = origin === 'operator'
      || !this.isAwakeMachine
      || this.isAwakeMachine();
    const requestedLocalAgeLimit = reason === 'age-limit'
      && opts?.localAgeLimitReapCapability === LOCAL_AGE_LIMIT_REAP_CAPABILITY;
    // The local-process capability is usable only after the full KEEP guard is
    // installed and the exact durable session transition is currently admitted.
    // This closes both startup windows: no guard means no local authority, and a
    // pure read-only standby never kills tmux before discovering saveSession will
    // be refused. The real write re-checks admission again before the process kill.
    let isAuthorizedLocalAgeLimit = false;
    if (requestedLocalAgeLimit && this.reapGuard) {
      try {
        this.state.assertSessionWriteAllowed(session);
        isAuthorizedLocalAgeLimit = true;
      } catch {
        // Not locally owned/writable in the current posture: the normal lease
        // boundary below remains authoritative.
      }
    }
    const isAuthorizedTopicMovedCloseout = reason.startsWith('topic moved')
      && opts?.localPostTransferCloseout === true;
    const isAuthorizedReroutedLifetime = reason === 'rerouted-lifetime'
      && opts?.reroutedLifetimeReapCapability === REROUTED_LIFETIME_REAP_CAPABILITY
      && session.launchLane === 'rerouted-interactive'
      && session.completionMode === 'pattern'
      && typeof session.maxLifetimeMinutes === 'number'
      && Number.isFinite(session.maxLifetimeMinutes)
      && session.maxLifetimeMinutes > 0
      && !!session.startedAt
      && Date.now() - Date.parse(session.startedAt) > session.maxLifetimeMinutes * 60_000;
    const authorityScope = origin === 'operator'
      ? 'operator' as const
      : holdsServingLease
        ? 'lease-holder' as const
        : isAuthorizedLocalAgeLimit
          ? 'local-age-limit' as const
          : 'local-post-transfer-closeout' as const;

    // ── Authority gates (autonomous only; operator bypasses) ──
    // Runtime-private `origin:'operator'` calls may bypass these gates. Every
    // call through public terminateSession is normalized to autonomous above.
    if (origin === 'autonomous') {
      // Protected set — never autonomously reap a protected session.
      if (this.config.protectedSessions.includes(session.tmuxSession)) {
        this.emit('reapBlocked', { session, reason, skipped: 'protected', origin });
        return { terminated: false, skipped: 'protected' };
      }
      // Lease-holder gate: a standby machine never reaps another machine's sessions.
      // F8 carve-out: the runtime-private topic-moved closeout is exempt — it closes THIS
      // machine's OWN leftover session for a topic that moved AWAY (the old
      // owner is by definition usually not the lease holder, so the gate
      // structurally vetoed the exact teardown the transfer requires). The
      // capability lifts ONLY this gate; protected (above) and the KEEP-guard
      // cascade (below) are unaffected. No public caller can supply it.
      // Local age-limit carve-out: the private monitor capability authorizes
      // cleanup of a process in THIS manager's machine-local state/tmux tree.
      // A peer cannot perform that cleanup remotely, and the capability is not
      // part of terminateSession's public options. The literal reason check is
      // defense in depth against capability reuse for another kill class.
      // Topic-transfer drain carve-out: the drain runner closes THIS machine's
      // own copy of a topic it was ordered (fenced by the transferring CAS) to
      // hand away. The old owner is usually not the lease holder, so without
      // this the gate refused every remote drain close — and ownership moved
      // while the session stayed alive (2026-10-23). Runtime-private flag.
      const isAuthorizedTopicTransferClose = opts?.topicTransferClose === true;
      if (!holdsServingLease
          && !isAuthorizedTopicMovedCloseout
          && !isAuthorizedTopicTransferClose
          && !isAuthorizedLocalAgeLimit
          && opts?.memoryAudienceClose !== true) {
        this.emit('reapBlocked', { session, reason, skipped: 'not-lease-holder', origin });
        return { terminated: false, skipped: 'not-lease-holder' };
      }
      // ReapGuard: refuse to end a session the guard says to KEEP. Consulted
      // before the in-flight lock is acquired (re-entrancy ordering).
      //
      // `knownDead` bypass (boot-purge, #1): the caller has already proven the
      // session is `dead` via the P1 oracle (tmux server reachable + exact id
      // absent). The guard exists to protect a LIVE-but-busy session from being
      // mistaken for dead — its topic-state KEEP reasons (recent-user-message,
      // open-commitment) are liveness-blind, so consulting it on a proven-dead
      // session would pin a tombstone in the running list and re-create the boot
      // death-spiral the purge guards against. A proven-dead session has no
      // liveness to protect, so skip the guard. Lease + protected + CAS still apply.
      if (!opts?.knownDead && opts?.memoryAudienceClose !== true) {
        // Build the set of keep-reasons the active bypass flags TREAT AS BYPASSED,
        // then ask the guard for the first keep-reason that is NOT bypassed. This
        // re-checks EVERY other guard (the contract the spec's Part E promises):
        // lifting one named reason no longer masks a lower-priority guard, because
        // `blockedReason` now skips the bypassed reason and keeps evaluating down
        // the cascade. `protected` (#1) is never added here and so always wins.
        const bypassedReasons: string[] = [];
        if (opts?.bypassRecoveryFlag) bypassedReasons.push('recovery-in-flight');
        if (opts?.bypassActiveProcessKeep || codexTransfer) bypassedReasons.push('active-process');
        if (opts?.bypassActiveProjectKeep) bypassedReasons.push('active-project');
        // A rerouted one-shot is an interactive REPL, so a live child process can
        // remain after its hard deadline. The monitor's private capability and
        // this second expiry check let the hard cap bypass only process-activity
        // evidence. Protected sessions, user activity, commitments and other
        // KEEP reasons still veto termination.
        if (isAuthorizedReroutedLifetime) {
          bypassedReasons.push('active-process', 'main-process-active', 'process-uninspectable');
        }
        if (opts?.bypassRecentUserMessageForConfirmedMove || opts?.topicTransferClose === true) {
          bypassedReasons.push('recent-user-message');
        }
        // `standDownDrainedClose` (duplicate-session stand-down §Drained-close).
        // P20 — VERIFY THE STATE, NOT ITS SYMBOL: the caller's claim buys nothing
        // on its own. This authority asks its OWN probe whether the session is
        // genuinely a stand-down entry in the `drained` state, and only then
        // applies the frozen three-reason list from standDownDrain.ts. A false
        // probe (feature dark, entry released, not yet drained) means NO bypass —
        // the ordinary cascade runs and the close is refused, which is the safe
        // direction.
        if (opts?.standDownDrainedClose && this.standDownDrainProbe?.(session.tmuxSession) === true) {
          bypassedReasons.push(...DRAINED_CLOSE_BYPASSED_REASONS);
        }
        // A standing session (`sessions.standingSessions`) is kept from every
        // autonomous END. Lifted only by trusted, runtime-private assertions:
        // the reaper's post-transfer closeout and the topic-transfer drain (a
        // topic that moved away — keeping it would leave the coordinator live on
        // two machines), a verified drained stand-down close (same), and the
        // recovery engine's kill-to-respawn (a restart, which standing sessions
        // must keep). Only `standing-session` and `active-project` (the same keep,
        // named by the project registry) are lifted; every other
        // KEEP-guard is still re-checked. Public callers cannot supply any of
        // these: `bypassRecoveryFlag` and the closeout flags are authority-only.
        if (opts?.localPostTransferCloseout === true
            || opts?.topicTransferClose === true
            || (opts?.disposition === 'recovery-bounce' && opts?.bypassRecoveryFlag === true)
            || (opts?.standDownDrainedClose && this.standDownDrainProbe?.(session.tmuxSession) === true)) {
          bypassedReasons.push('standing-session', 'active-project');
        }
        // C2/R4-2: the idle-zombie branch precomputes the guard verdict (no bypass
        // flags) and threads it here so the guard is evaluated ONCE this tick.
        // Every other caller leaves precomputedGuardVerdict undefined and the guard
        // is evaluated fresh (today's behavior, honoring any bypass flags).
        const blocked = precomputedGuardVerdict !== undefined
          ? precomputedGuardVerdict.blocked
          : this.reapGuard?.blockedReason(
              session,
              bypassedReasons.length > 0 ? bypassedReasons : undefined,
            );
        // `bypassRecoveryFlag` (UNIFIED-SESSION-LIFECYCLE §P0 #8): the recovery
        // engine itself sets the recovery-in-flight flag synchronously before
        // its kill-to-respawn, so the guard would otherwise refuse the
        // recovery's own kill. Bypass ONLY the recovery-in-flight check — all
        // other KEEP-guards (active subagent, recent-user-message, etc.) still
        // apply, so a session mid-conversation isn't killed-to-respawn under
        // the cover of "recovery."
        //
        // `bypassActiveProcessKeep` (active-process relaxation parity): the
        // SessionReaper's `evaluate()` ALREADY relaxes the `active-process`
        // existence-veto for a session it has proven idle (cpuFlat under
        // pressure, or 8h-stale-idle with only its own idle children e.g. the
        // standing MCP stack), then layers the stateful transcript-flat +
        // positive-idle + render-stasis-through-grace proofs on top. But this
        // shared ReapGuard re-runs the UN-relaxed `active-process` check, so
        // without this bypass the authority re-vetoes the very reap the reaper
        // authorized — the session is flagged reap-eligible, attempted, and
        // skipped:active-process every tick forever (observed live: 1,532×).
        // The reaper sets this flag ONLY on a reap whose active-process veto it
        // relaxed, so an arbitrary killer cannot use it; and like the recovery
        // bypass it lifts ONLY the `active-process` reason — every other
        // KEEP-guard (recent-user-message, open-commitment, active-subagent,
        // main-process-active, …) is re-checked fresh and still vetoes. Spec:
        // docs/specs/reaper-active-process-relaxation-parity.md.
        // `bypassRecentUserMessageForConfirmedMove` (post-transfer closeout
        // correctness, Part E): the SessionReaper has CONFIRMED (via the liveness
        // snapshot) that this topic genuinely moved to a live remote owner AND
        // that the bound topic's freshest LOCAL user message predates that
        // liveness evidence — so the `recent-user-message` veto is a stale-recent
        // false positive on a true duplicate leftover. Like the bypasses above it
        // lifts ONLY its one named reason; every other KEEP-guard still vetoes.
        //
        // The bypass is now applied INSIDE `blockedReason` (via `bypassedReasons`
        // above): a bypassed reason is skipped and the cascade continues, so
        // `blocked` is already the first NON-bypassed keep-reason (or null). No
        // post-hoc single-reason match is needed — that old match-one logic was
        // the masking bug (a higher-priority bypassed reason hid a lower-priority
        // live guard). If `blocked` is non-null here, it is a guard that genuinely
        // vetoes the kill, so withhold with that reason.
        if (blocked) {
          this.emit('reapBlocked', { session, reason, skipped: blocked.reason, origin });
          return { terminated: false, skipped: blocked.reason };
        }
        // A cooldown look is only advisory. Once the lease and other vetoes
        // have cleared, check again even for a precomputed idle verdict.
        if (codexTransfer ? this.codexTransferBusy(session.tmuxSession)
          : !bypassedReasons.includes('active-process') && this.finalProcessCheck?.(session.tmuxSession)) {
          this.emit('reapBlocked', { session, reason, skipped: 'active-process', origin });
          return { terminated: false, skipped: 'active-process' };
        }
      }
    }

    // In-flight guard: a concurrent terminate already owns this session.
    if (this.terminating.has(sessionId)) {
      return { terminated: false, skipped: 'in-flight' };
    }
    this.terminating.add(sessionId);
    try {
      // ── Work-evidence stamp (reap-notify spec R2.1) ──
      // Killer-supplied evidence wins (clamped to the enum); when the killer
      // supplied nothing, fall back to the guard's observe-only collection
      // (expected-empty for guard-cleared kills — documented). knownDead skips
      // stamping entirely: a proven-dead session has no work to evidence.
      let workEvidence: string[] = [];
      if (!opts?.knownDead) {
        if (opts?.workEvidence !== undefined) {
          // Killer-supplied is AUTHORITATIVE — including an explicit empty
          // array (e.g. the idle-reaper proved the session idle; re-collecting
          // here would re-stamp the very active-process signal it disproved).
          workEvidence = clampWorkEvidence(opts.workEvidence);
        } else if (this.reapGuard) {
          try {
            workEvidence = this.reapGuard.workEvidence(session, {
              skipForkChecks: this.pressureTier?.() === 'critical',
            });
            // A bypassActiveProcessKeep kill means the killer PROVED the
            // process tree idle — the fallback must not re-assert it (R2.1).
            if (opts?.bypassActiveProcessKeep || codexTransfer) {
              workEvidence = workEvidence.filter((e) => e !== 'active-process');
            }
          } catch {
            workEvidence = []; // never let evidence collection endanger the kill path
          }
        }
      }
      const midWork = isMidWork(workEvidence);

      const endedSession: Session = {
        ...session,
        status: opts?.finalStatus ?? 'completed',
        endedAt: new Date().toISOString(),
        endedReason: reason,
      };
      if (!opts?.knownDead) {
        endedSession.endedMidWork = midWork;
        if (workEvidence.length > 0) endedSession.endedWorkEvidence = workEvidence;
      }
      const usesLocalProcessAuthority = origin === 'operator'
        || isAuthorizedLocalAgeLimit
        || isAuthorizedTopicMovedCloseout;
      // Continuity observers inspect the still-live process before the terminal
      // commit, but are never cleanup authority. Invoke each independently so a
      // faulty observer cannot suppress the rest. If a listener changes write
      // admission, the immediately-following save fails closed before tmux.
      this.#emitListenersIsolated('beforeSessionKill', session);

      // Every live-process kill uses one write-first, bounded-synchronous protocol. This
      // removes the ordinary lease-holder branch's former await window (tmux gone
      // before a late ownership/write refusal) and gives local nonholder cleanup
      // the same state/process ordering. A `knownDead` oracle verdict needs only
      // the durable transition: by definition there is no tmux process to kill.
      // saveSession rechecks admission here.
      try {
        this.state.saveSession(endedSession);
      } catch {
        const skipped = usesLocalProcessAuthority ? 'local-write-refused' : 'state-write-refused';
        this.emit('reapBlocked', { session, reason, skipped, origin });
        return { terminated: false, skipped };
      }

      if (!opts?.knownDead) {
        try {
          // No event-loop turn exists between the terminal commit and the local
          // process action. The timeout bounds tmux transport failure.
          withSyncOp(() => execFileSync(
            this.config.tmuxPath,
            ['kill-session', '-t', `=${session.tmuxSession}`],
            // SIGTERM is not a real bound for a wedged tmux client: it can ignore
            // the default signal and keep execFileSync blocking the event loop.
            // Match the async hot-path invariant and enforce the timeout with KILL.
            { encoding: 'utf-8', timeout: this.tmuxCallTimeoutMs, killSignal: 'SIGKILL' },
          ));
        } catch (err) {
          if (!tmuxSaysSessionGone(err)) {
            // The process may still be alive. Compensate the write-first record
            // back to its exact live snapshot and never emit a false reap event.
            let compensationFailed = false;
            try {
              this.state.saveSession(session);
            } catch (rollbackErr) {
              compensationFailed = true;
              console.error('[SessionManager] cleanup kill failed and state compensation also failed:', rollbackErr);
            }
            const skipped = compensationFailed
              ? 'tmux-kill-failed-compensation-failed'
              : 'tmux-kill-failed';
            this.emit('reapBlocked', { session, reason, skipped, origin });
            return { terminated: false, skipped };
          }
        }
      }
      // The process is gone and the terminal state is durable. Lifecycle
      // observers run independently from here onward: a listener exception must
      // never turn a successful kill into a rejected promise or suppress the
      // durable reap audit emitted by a later listener.
      this.revokeOriginSession(session.id);
      this.#emitListenersIsolated('sessionComplete', endedSession);
      // The single reap-notification signal (§P3): terminal reaps may reach the
      // user; recovery-bounce reaps are silent. One emission, at the one chokepoint.
      this.#emitListenersIsolated('sessionReaped', {
        session: endedSession,
        reason,
        disposition,
        origin,
        authorityScope,
        midWork,
        workEvidence,
        ...(opts?.via ? { via: opts.via } : {}),
        ...(reason === 'age-limit' && opts?.seenWorkingPastAgeLimit ? { seenWorkingPastAgeLimit: true } : {}),
      });
      if (reason === 'boot-purge-dead' && !this.listenerCount('conversationEnded')) {
        this.bootEnds.push(endedSession);
      } else {
        this.#emitListenersIsolated('conversationEnded', endedSession, origin === 'operator' && reason === 'operator-kill');
      }
      this.idlePromptSince.delete(session.id);
      this.reapingSessions.delete(session.id);
      return { terminated: true };
    } finally {
      this.terminating.delete(sessionId);
    }
  }

  /**
   * The only non-lease-holder age-limit entrypoint. The caller is the local
   * maintenance loop after it has independently proven age and positive idle.
   * All remaining termination authority checks are re-evaluated downstream.
   */
  #terminateLocalAgeExpiredSession(sessionId: string): Promise<{ terminated: boolean; skipped?: string }> {
    return this.#terminateSessionInternal(sessionId, 'age-limit', {
      finalStatus: 'killed',
      disposition: 'terminal',
      localAgeLimitReapCapability: LOCAL_AGE_LIMIT_REAP_CAPABILITY,
      workEvidence: this.#ageKillWorkEvidence(sessionId),
      // The session's transcript was written after it passed its age limit, so it
      // lived and worked its full lifetime: its revival is not a kill-resume-kill
      // loop (2026-09-30 18:14Z, topic 52075: refused by the resurrection cap).
      seenWorkingPastAgeLimit: this.ageGateConfirmedWorkPastLimit.has(sessionId),
    });
  }

  /**
   * Pre-kill work evidence for an age-limit kill, collected the way the idle
   * reaper collects it: the guard's observe-only set plus a dirty worktree.
   * Without the dirty-worktree probe, an age-killed session with uncommitted
   * work was recorded `midWork:false` and never revived, while the idle reaper
   * revived the same session for the same worktree (2026-09-30 01:52Z, topic
   * 52075: resume queue `enqueue-skipped insufficient-evidence`). The probe is
   * bounded, cached and fail-open; it runs here in the monitor loop, never on
   * the terminate chokepoint.
   */
  #ageKillWorkEvidence(sessionId: string): string[] {
    const evidence = this.collectWorkEvidence(sessionId);
    const cwd = this.state.getSession(sessionId)?.cwd;
    if (this.worktreeDirtyCheck && cwd) {
      try { if (this.worktreeDirtyCheck(cwd)) evidence.push('uncommitted-worktree-work'); }
      catch { /* @silent-fallback-ok: evidence collection never endangers the kill path; a failed probe just omits the signal */ }
    }
    return evidence;
  }

  /**
   * Deliver an irreversible-transition lifecycle event to every listener even
   * when one observer throws. `rawListeners` preserves EventEmitter's `once`
   * wrapper semantics while direct invocation lets us isolate each callback.
   */
  // Startup purges dead panes before the tracker and its route listeners exist.
  private readonly bootEnds: Session[] = [];

  replayBootEnds(): void {
    for (const session of this.bootEnds.splice(0)) this.#emitListenersIsolated('conversationEnded', session, false);
  }

  #emitListenersIsolated(eventName: string, ...args: unknown[]): void {
    for (const listener of this.rawListeners(eventName)) {
      try {
        Reflect.apply(listener, this, args);
      } catch (err) { // @silent-fallback-ok — observer isolation is deliberate; the fault is surfaced and cannot roll back an authoritative lifecycle transition
        console.error(`[SessionManager] ${eventName} listener failed; lifecycle transition remains authoritative:`, err);
      }
    }
  }

  /**
   * Pressure-tier provider for the evidence fallback (reap-notify spec R2.1):
   * at tier 'critical' the fork-based closures are skipped and the
   * `unverified-under-pressure` marker is stamped instead. Wired at boot to
   * the shared PressureGauge; absent ⇒ forks run normally.
   */
  setPressureTierProvider(provider: () => 'normal' | 'moderate' | 'critical'): void {
    this.pressureTier = provider;
  }

  /** Wire the shared dirty-worktree probe (see `worktreeDirtyCheck`). */
  setWorktreeDirtyCheck(check: (worktreePath: string) => boolean): void {
    this.worktreeDirtyCheck = check;
  }

  /**
   * Observe-only work-evidence snapshot for a LIVE session (reap-notify spec
   * R2.1) — for killers that must capture evidence at their decision moment,
   * before their own teardown destroys it (the quota-shed migrator's Ctrl+C
   * grace round). Never throws; never blocks anything.
   */
  collectWorkEvidence(sessionId: string): string[] {
    try {
      const session = this.state.getSession(sessionId);
      if (!session || !this.reapGuard) return [];
      return this.reapGuard.workEvidence(session, {
        skipForkChecks: this.pressureTier?.() === 'critical',
      });
    } catch {
      // @silent-fallback-ok — evidence collection must never endanger the kill
      // path (reap-notify R2.1); an error means "no evidence collected", which
      // the chokepoint records honestly as the expected-empty fallback.
      return [];
    }
  }

  /** True while a starting session's own first message has not been typed and submitted yet. */
  isFirstMessagePending(tmuxSession: string): boolean {
    return this.pendingInjects.hasReplayablePendingInject(tmuxSession);
  }

  /** A dead pane can still have a first message whose startup handler owns the next start. */
  isStartupDeliveryPending(tmuxSession: string): boolean {
    return this.pendingInjects.hasReplayablePendingInject(tmuxSession, true);
  }

  /**
   * A Codex session with no rollout id (no hook ever reported one) and no
   * pending first message has never started a conversation: the first message
   * was typed but never submitted. Stage B refuses every later message to it
   * (no transcript to verify against), and only conversational ingress paths
   * respawn on that refusal, so agent messages stay refused forever (seen live
   * 5 Dec 2026: echo-solving-puzzles refused nine messages over eleven hours).
   * Emits `codexIncarnationNeverStarted` after a grace period that leaves a
   * slow first submit time to land, and at most once per session name every
   * six hours, so a session whose hooks never report an id cannot restart in
   * a loop. Signal only: the server decides whether and how to restart it.
   */
  noteCodexNeverStarted(session: Session, nowMs: number = Date.now()): boolean {
    if ((session.framework ?? CLAUDE_CODE_FRAMEWORK) !== CODEX_CLI_FRAMEWORK) return false;
    if (session.claudeSessionId) return false;
    const startedMs = Date.parse(session.startedAt ?? '');
    if (!Number.isFinite(startedMs) || nowMs - startedMs < CODEX_NEVER_STARTED_GRACE_MS) return false;
    if (this.firstMessageUnderway(session, nowMs)) return false;
    // A message that waits for an open menu is meant for this session alone: a restart would lose it.
    if (this.menuHeld()?.waitsFor(session.tmuxSession)) {
      const pane = this.captureOutput(session.tmuxSession, 40);
      if (!pane || paneShowsOpenMenu(pane)) return false;
    }
    // A first message that was refused keeps its record, but it no longer holds back one waiting behind it in the ledger.
    const behind = this.queuedNotTyped.get(session.tmuxSession);
    if (this.pendingInjects.hasReplayablePendingInject(session.tmuxSession)
      && !(this.firstMessageStates?.get(session.id) === 'refused' && behind && !behind.held)) return false;
    const decision = codexNeverStartedDecision(
      this.codexNeverStartedFlagged.get(session.tmuxSession) ?? [], nowMs,
      this.codexNeverStartedExhausted.has(session.tmuxSession),
    );
    if (decision.kind === 'wait') return false;
    if (decision.kind === 'exhausted') {
      if (decision.firstTime) {
        this.codexNeverStartedExhausted.add(session.tmuxSession);
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.codexNeverStarted',
          primary: `Restart the Codex session "${session.tmuxSession}" so it starts a conversation`,
          fallback: 'Stopped restarting it: it was restarted several times and never reported a conversation id; messages to it stay with their senders',
          reason: 'codex session never started after repeated restarts',
          impact: `Agent messages to "${session.tmuxSession}" are refused until the session is restarted by hand or its hooks report a conversation id.`,
        });
      }
      return false;
    }
    this.codexNeverStartedFlagged.set(session.tmuxSession, decision.history);
    console.warn(`[SessionManager] Codex session "${session.tmuxSession}" never started a conversation (no rollout id ${Math.round((nowMs - startedMs) / 1000)}s after start); asking for a restart`);
    this.emit('codexIncarnationNeverStarted', { session, tmuxSession: session.tmuxSession });
    return true;
  }

  /**
   * Associate a Claude Code session UUID with an instar session.
   * Called on hook events from a Claude Code session, allowing
   * SubagentTracker lookups to bridge the two ID spaces.
   *
   * Last-writer-wins, NOT write-once: a fresh respawn or `claude --resume`
   * rotates the conversation UUID, and every subsequent hook event carries
   * the NEW id. The old write-once guard froze the first-ever UUID, so after
   * any respawn the record pointed at a transcript that no longer grew (or
   * never existed) — which made both sentinels' jsonl-growth recovery
   * verification permanently fail and falsely escalate healthy sessions
   * ("no jsonl growth after 6 attempts" on a session that was actively
   * answering). 2026-06-06 echo-api-errors incident.
   *
   * Independent child CLIs inherit the Instar id. Exclude proven children
   * only: the owner's PID file can lag /clear or compaction.
   */
  setClaudeSessionId(instarSessionId: string, claudeSessionId: string, reporterParent?: number, codexThread?: boolean): void {
    if (!claudeSessionId) return;
    // A hook reports this, and a confined session can call that route itself.
    if (!isSafeSessionRef(claudeSessionId)) { console.warn(`[SessionManager] refused a session id for ${instarSessionId}`); return; }
    const sessions = this.state.listSessions({ status: 'running' });
    const session = sessions.find(s => s.id === instarSessionId);
    if (!session || session.claudeSessionId === claudeSessionId) return;
    if ((session.framework ?? CLAUDE_CODE_FRAMEWORK) === CLAUDE_CODE_FRAMEWORK) {
      if (codexThread) { this.logRefusedChildId(session.tmuxSession, claudeSessionId); return; }
      const home = this.configHomeForSession(session.tmuxSession, { defaultWhenUnset: true, defaultWhenAbsent: true });
      if (home && isNestedClaudeHook(home, session.tmuxSession, claudeSessionId, (fresh) => this.sessionProcessTree(fresh), reporterParent)) {
        this.logRefusedChildId(session.tmuxSession, claudeSessionId);
        return;
      }
    }
    // A conversation id means the session started: its never-started restart history ends (CMT-2795).
    this.codexNeverStartedFlagged.delete(session.tmuxSession);
    this.codexNeverStartedExhausted.delete(session.tmuxSession);
    if (session.claudeSessionId) {
      console.log(
        `[SessionManager] claudeSessionId rotated for "${session.tmuxSession}": ` +
        `${session.claudeSessionId} → ${claudeSessionId} (respawn/resume)`,
      );
    }
    session.claudeSessionId = claudeSessionId;
    this.state.saveSession(session);
    this.originLifecycle?.bindNative(instarSessionId, claudeSessionId);
    // Unified usage ledger: every new Claude session id opens a binding (spawn record +
    // attribution). Observational only; a sink failure never affects the session.
    try { this.claudeSessionBoundSink?.(session, claudeSessionId); } catch (err) { console.warn('[SessionManager] usage binding sink failed:', err); }
  }

  /**
   * Record a resumed Codex session's conversation id just before its first message. Codex reports it
   * only once a turn starts, but Stage B types nothing into a session without an id, its first
   * message included, so a restored session could never start. Called only once the pane reads as
   * ready: an id recorded at launch would let another message be typed into a loading pane.
   * Recorded only when the conversation's rollout is found in the home the session runs under.
   */
  private recordResumedCodexId(tmuxSession: string, resumeSessionId: string | undefined): void {
    if (!resumeSessionId || !isSafeSessionRef(resumeSessionId)) return;
    try {
      const session = this.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === tmuxSession);
      if (!session || session.framework !== CODEX_CLI_FRAMEWORK || session.claudeSessionId) return;
      if (this.codexRolloutPathForSession({ ...session, claudeSessionId: resumeSessionId })) this.setClaudeSessionId(session.id, resumeSessionId);
    } catch (err) {
      // @silent-fallback-ok — logged; without the id the first message is refused and reported, as before.
      console.warn(`[SessionManager] could not record the resumed Codex conversation of "${tmuxSession}": ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** One line per session and refused id. It never skips a later check: a person can
   *  open a child's conversation in the parent session, and that id must then count. */
  private readonly refusedChildIds = new Set<string>();
  private logRefusedChildId(tmuxSession: string, id: string): void {
    const key = `${tmuxSession} ${id}`;
    if (this.refusedChildIds.has(key)) return;
    if (this.refusedChildIds.size >= 500) this.refusedChildIds.clear();
    this.refusedChildIds.add(key);
    console.log(`[SessionManager] kept the conversation id of "${tmuxSession}": ${id} was reported by a child process`);
  }

  /** Names and parent links only. No command arguments or environments. */
  sessionProcessTree(fresh = false): string {
    try {
      return this.psTableSync('pid,ppid,comm', fresh);
    } catch {
      // @silent-fallback-ok — without ancestry keep the existing last-writer and newest-live rules.
      return '';
    }
  }

  /**
   * The Claude Code session id of a running instar session, for origin evidence at send time.
   * A session's first reply can arrive before any hook has reported the id (seen live: Luna's
   * first reply 13 s after spawn read "native-session-unbound"), so the model reader had no
   * transcript to read. Claude Code's own per-process record (`<config home>/sessions/<pid>.json`,
   * matched by tmux pane and a live pid) names it; binding it is what the next hook would do.
   * Also re-tells the origin observer when the id is already known. Null when it cannot be found.
   * An Antigravity session's id is in its own run log, from its first message on.
   */
  resolveOriginNativeSession(instarSessionId: string): string | null {
    const session = this.state.listSessions({ status: 'running' }).find(s => s.id === instarSessionId);
    if (session?.framework === ANTIGRAVITY_CLI_FRAMEWORK) {
      const topics = this.agyTopicStore ?? new AgyTopicSessionStore(this.agyStateDir());
      const key = topics.keyForSession(session.tmuxSession);
      // The log only: the recorded id is the one asked for at the start, and Antigravity may have ignored it.
      const id = captureAgyConversationId({ logFile: key ? topics.get(key)?.logFile : undefined }).conversationId;
      if (id) this.originLifecycle?.bindNative(instarSessionId, id);
      return id;
    }
    if (!session || (session.framework ?? 'claude-code') !== 'claude-code') return null;
    if (session.claudeSessionId) {
      this.originLifecycle?.bindNative(instarSessionId, session.claudeSessionId);
      return session.claudeSessionId;
    }
    const configHome = this.configHomeForSession(session.tmuxSession, { defaultWhenUnset: true });
    const found = configHome ? claudeSessionIdFromPidFiles(configHome, session.tmuxSession, undefined, (fresh) => this.sessionProcessTree(fresh)) : null;
    if (found) this.setClaudeSessionId(instarSessionId, found);
    return found;
  }

  private claudeSessionBoundSink: ((session: Session, claudeSessionId: string) => void) | null = null;

  /** Register the observer told about each new Claude session id (unified usage ledger). */
  setClaudeSessionBoundSink(sink: ((session: Session, claudeSessionId: string) => void) | null): void {
    this.claudeSessionBoundSink = sink;
  }

  /**
   * Find a running session by its instar session ID.
   */
  getSessionById(instarSessionId: string): Session | undefined {
    return this.state.listSessions({ status: 'running' }).find(s => s.id === instarSessionId);
  }

  /**
   * Look up the topic binding for a tmux session from the topic-session registry.
   * Returns null if the session is not bound to any topic.
   */
  private getTopicBinding(tmuxSession: string, preferTopicId?: number | null): TopicBinding | null {
    if (!this.registryPath) return null;
    try {
      if (!fs.existsSync(this.registryPath)) return null;
      const registry = JSON.parse(fs.readFileSync(this.registryPath, 'utf-8'));
      const topicToSession = registry.topicToSession || {};
      const topicToName = registry.topicToName || {};

      // Reverse lookup: collect ALL topics mapping to this session. Two topics
      // whose names slug to the same tmux session name COLLIDE here — e.g.
      // "Initiatives and maturation check-ins" (#21487) and the case-variant
      // "initiatives and maturation check-ins" (#21624) both produce
      // `echo-initiatives-and-maturation-check-ins`. With a single-match reverse
      // lookup that returned the FIRST entry, a legitimate message from the OTHER
      // colliding topic was blocked by the InputGuard as cross-topic (incident
      // 2026-06-09: topic 21624 silently unresponsive — every message dropped).
      const matches: number[] = [];
      for (const [topicIdStr, sessionName] of Object.entries(topicToSession)) {
        if (sessionName === tmuxSession) matches.push(parseInt(topicIdStr, 10));
      }
      if (matches.length === 0) return null;

      // Disambiguate on collision: if the incoming message names one of the
      // colliding topics (preferTopicId, parsed from its [telegram:N] tag),
      // bind to THAT topic so the provenance check passes. Otherwise fall back
      // to the first match (single-topic case is unchanged).
      const topicId = (preferTopicId != null && matches.includes(preferTopicId))
        ? preferTopicId
        : matches[0];
      return {
        topicId,
        topicName: (topicToName[String(topicId)] as string) || topicRef(topicId),
        channel: 'telegram', // Currently only Telegram uses the registry
        sessionName: tmuxSession,
      };
    } catch {
      // Registry read failure — fail open (no binding = no check)
      // @silent-fallback-ok: a missing binding only skips the topic-binding check; nothing is delivered on it
      return null;
    }
  }

  private topicRegistryCache: { mtimeMs: number; map: Record<string, unknown>; names: Record<string, unknown> } | null = null;

  /**
   * messages-reach-renamed-sessions §A: the tmux name the topic registry binds to a
   * topic. Caches the parsed registry and reloads it when the file's mtime changes.
   */
  sessionNameForTopic(topicId: number): string | null {
    if (!this.registryPath || !Number.isSafeInteger(topicId)) return null;
    try {
      const mtimeMs = fs.statSync(this.registryPath).mtimeMs;
      if (!this.topicRegistryCache || this.topicRegistryCache.mtimeMs !== mtimeMs) {
        const registry = JSON.parse(fs.readFileSync(this.registryPath, 'utf8')) as { topicToSession?: Record<string, unknown>; topicToName?: Record<string, unknown> };
        this.topicRegistryCache = { mtimeMs, map: registry.topicToSession ?? {}, names: registry.topicToName ?? {} };
      }
      const name = this.topicRegistryCache.map[String(topicId)];
      return typeof name === 'string' && name.length > 0 ? name : null;
    } catch { // @silent-fallback-ok: missing/malformed registry means no binding; the resolver falls back to session records
      return null;
    }
  }

  /**
   * messages-reach-renamed-sessions §E: a topic can get another name while its session lives. The session that comes back
   * keeps the name it had, because messages, orders and other sessions are addressed to it, and the session record that
   * leads from an old name to the topic is cleaned away after a day.
   * Only for a session started under the topic's own name. A placeholder (`topic-123`) and a doubled prefix still give way
   * to the proper name, and a name that another role holds is left to it.
   */
  private nameKeptForTopic(sanitized: string, planned: string, topicId: number | undefined): string {
    const had = topicId === undefined ? null : this.sessionNameForTopic(topicId);
    if (!had || had === planned || had.endsWith(planned) || /-topic-\d+$/.test(had)) return planned;
    if (sanitizeTopicSessionName(String(this.topicRegistryCache?.names[String(topicId)] ?? '')) !== sanitized) return planned;
    if (this.tmuxNameFor(had, { topicId }) !== had) {
      console.warn(`[SessionManager] the session of topic ${topicId} starts as "${planned}": its earlier name "${had}" belongs to another one now`);
      return planned;
    }
    return had;
  }

  private getSessionNameForTopic(topicId: number): string | null {
    if (!this.registryPath || !Number.isSafeInteger(topicId)) return null;
    try {
      const registry = JSON.parse(fs.readFileSync(this.registryPath, 'utf8')) as {
        topicToSession?: Record<string, unknown>;
      };
      const sessionName = registry.topicToSession?.[String(topicId)];
      return typeof sessionName === 'string' && sessionName.length > 0 ? sessionName : null;
    } catch { // @silent-fallback-ok: missing/malformed registry cannot authorize successor binding
      return null;
    }
  }

  /**
   * Start polling for completed sessions. Emits 'sessionComplete' when
   * a running session's tmux process disappears.
   *
   * Uses async tmux calls to avoid blocking the event loop when
   * many sessions are running.
   */
  startMonitoring(intervalMs: number = 5000): void {
    if (this.monitorInterval) return;

    this.monitorInterval = setInterval(() => {
      // Prevent overlapping monitor ticks
      if (this.monitoringInProgress) return;
      this.#monitorTick().catch(err => {
        console.error(`[SessionManager] Monitor tick error: ${err}`);
      });
    }, intervalMs);
  }

  async #monitorTick(): Promise<void> {
    this.monitoringInProgress = true;
    try {
      const running = this.state.listSessions({ status: 'running' }, true);
      const liveCodexIds = new Set<string>();
      // A session that ended has no open menu any more. It never throws into the monitor loop.
      this.permissionPromptResolver?.sweep(new Set(running.map(s => s.tmuxSession)));
      // antigravity-cli quota walls (D43): read from each live agy session's OWN run
      // log (new bytes since the last tick), never from pane text — a model can echo
      // the wall string into the pane. A wall walls the account for every
      // Antigravity lane, so the next spawn fails over instead of hitting it.
      for (const s of running) {
        if (s.framework !== ANTIGRAVITY_CLI_FRAMEWORK) continue;
        try {
          const logText = this.readNewAgyLogText(s.tmuxSession);
          if (logText) this.checkAgyCreditOverflowFromLog(logText, s.subscriptionAccountId ?? null, s.tmuxSession);
          // D91/D116: the wall is published to peers only when its record's pid is the run's pid
          // AND a CLI /usage reading agrees; otherwise it walls this machine only.
          const nowMs = Date.now();
          let cliAgrees = false;
          if (logText && this.agyCliCorroborator) {
            try { cliAgrees = this.agyCliCorroborator(s.subscriptionAccountId ?? null, quotaGroupForModel(s.model ?? null), nowMs) === true; } catch { cliAgrees = false; /* @silent-fallback-ok — uncorroborated = local */ }
          }
          const walled = !!logText && noteAgySessionLog({
            logText, accountId: s.subscriptionAccountId ?? null, nowMs, model: s.model ?? null,
            runPid: this.agyRunPidFor(s.tmuxSession), cliAgrees, wallAtMs: agyLogLastWall(logText, nowMs)?.atMs,
          });
          if (!walled) this.agyWallLogged.delete(s.tmuxSession);
          else if (!this.agyWallLogged.has(s.tmuxSession)) {
            this.agyWallLogged.add(s.tmuxSession);
            console.warn(`[SessionManager] ${s.tmuxSession}: agy quota wall on account ${s.subscriptionAccountId ?? 'default home'}; Antigravity lanes walled for it`);
          }
        } catch { /* @silent-fallback-ok — wall detection is a signal; a failed capture is retried next tick */ }
      }
      if (this.agyWallLogged.size > 0 || this.agyLogOffsets.size > 0) {
        const live = new Set(running.map(r => r.tmuxSession));
        for (const k of this.agyWallLogged) if (!live.has(k)) this.agyWallLogged.delete(k);
        for (const k of this.agyLogOffsets.keys()) if (!live.has(k)) this.agyLogOffsets.delete(k);
        for (const k of this.agyRunPids.keys()) if (!live.has(k)) this.agyRunPids.delete(k);
      }
      // D10: a live agy session's reservation is renewed hourly while its pane lives.
      if (this.agySessionReservations.size > 0) {
        try { this.renewAgySessionReservations(new Set(running.map(r => r.id)), Date.now()); } catch { /* @silent-fallback-ok — retried next tick */ }
      }
      // D13: settle conversations moved between account homes (prune source / lost-resume notice).
      try { this.settleAgyMoves(running); } catch { /* @silent-fallback-ok — retried next tick */ }
      // D92: replay conversations held through a wall once its reset time has passed.
      try { this.maybeReplayAgyHeld(Date.now()); } catch { /* @silent-fallback-ok — retried next tick */ }
      // Evict startup-tail samples for sessions that are no longer running
      // (bounded map — same hygiene as the resolver sweep above).
      if (this.startupTails.size > 0) {
        const live = new Set(running.map(s => s.tmuxSession));
        for (const key of this.startupTails.keys()) {
          if (!live.has(key)) this.startupTails.delete(key);
        }
      }
      if (this.loginExpiredFirstSeen.size > 0 || this.interactiveLoginLastCheckAt.size > 0 || this.interactiveLoginReportedAt.size > 0 || this.codexSigninTrigger.size > 0 || this.loginLineState.size > 0) {
        const live = new Set(running.map(s => s.tmuxSession));
        for (const m of [this.loginExpiredFirstSeen, this.interactiveLoginLastCheckAt, this.interactiveLoginReportedAt, this.codexSigninTrigger, this.loginLineState]) {
          for (const key of m.keys()) {
            if (!live.has(key)) m.delete(key);
          }
        }
      }
      // Drop age-gate work memory for sessions that are no longer running
      // (bounded map — any exit path, not only an age kill).
      if (this.ageGateLastWorkingAt.size > 0 || this.ageGateConfirmedWorkPastLimit.size > 0) {
        const liveIds = new Set(running.map(s => s.id));
        for (const id of this.ageGateLastWorkingAt.keys()) {
          if (!liveIds.has(id)) this.ageGateLastWorkingAt.delete(id);
        }
        for (const id of this.ageGateConfirmedWorkPastLimit) {
          if (!liveIds.has(id)) this.ageGateConfirmedWorkPastLimit.delete(id);
        }
      }
      const shownAlive = await this.sessionsShownAlive(running);
      const readTogether = await this.readPanesTogether([...shownAlive]);
      for (const session of running) {
        let ageMs: number | undefined;
        if (session.startedAt) ageMs = Date.now() - new Date(session.startedAt).getTime();

        // Startup-window evidence sample (see `startupTails`). Taken BEFORE the
        // liveness probe: if the pane is already gone the capture is empty and
        // the previous sample is kept — which is exactly the evidence we want.
        // Taken from the FIRST tick, before the grace period below: a session
        // that died between 15 and 20 s after starting used to leave no sample
        // at all (Studio, 11 Dec 2026: "No startup tail sample was available").
        // An empty capture of a pane not yet visible stores nothing.
        if (ageMs !== undefined && ageMs < STARTUP_TAIL_WINDOW_MS) {
          try {
            const tail = readTogether.get(session.tmuxSession)?.rows(STARTUP_TAIL_LINES)
              ?? await this.captureOutputMaybeAsync(session.tmuxSession, STARTUP_TAIL_LINES);
            if (tail && tail.trim().length > 0) {
              this.startupTails.set(session.tmuxSession, { tail, at: Date.now() });
            }
          } catch { /* @silent-fallback-ok — evidence sampling must never affect the tick */ }
        }

        // Grace period: don't check sessions that started less than 15 seconds ago.
        // Claude Code takes several seconds to start — the process might not be
        // visible in tmux yet when the monitor runs its first check.
        if (ageMs !== undefined && ageMs < 15_000) continue;

        const alive = shownAlive.has(session.tmuxSession) || await this.isSessionAliveAsync(session.tmuxSession);
        // (A) tri-state: ONLY a definitive `false` (dead) marks the session
        // completed. `'indeterminate'` (slow/timed-out tmux) does NOT — it falls
        // through to be re-checked next tick rather than reaping a live session.
        if (alive === 'indeterminate') {
          featureEvidence.recordAtMostEvery('monitoring.tmuxResilience.asyncHotPath', `kept:${session.tmuxSession}`, 300_000, { kind: 'held', reason: 'indeterminate-probe-kept-session', context: { session: session.tmuxSession } });
        }
        if (alive === false && this.tmuxAsyncEnabled) {
          // A definitive-dead verdict is the one a spurious reap would come from; the review grades these rows.
          featureEvidence.record('monitoring.tmuxResilience.asyncHotPath', { kind: 'fired', reason: 'probe-classified-session-dead', context: { session: session.tmuxSession } });
        }
        if (alive === false) {
          await this.completeExitedSession(session);
          continue;
        }

        if (alive === true && session.framework === CODEX_CLI_FRAMEWORK) liveCodexIds.add(session.id);

        const seen = readTogether.get(session.tmuxSession);
        await this.recordBuildContextMaybeAsync(session.tmuxSession, seen);

        // ── Rerouted-interactive completion branch (june15-headless-spawn-
        // reroute, PR2 O1) ──
        // A rerouted session (completionMode==='pattern') never exits on task
        // success, so completion is detected by (a) its OWN sentinel pattern and
        // (b) a hard lifetime cap as belt-and-suspenders. This branch handles
        // those sessions and `continue`s; the default lane (completionMode unset
        // or 'exit') falls through to today's global detectCompletion below,
        // byte-for-byte unchanged.
        if (session.completionMode === 'pattern') {
          // (a) Sentinel match → terminate via the SUCCESS path. We use
          // finalStatus:'completed' so sessionComplete carries status
          // 'completed' → JobScheduler records SUCCESS (JobScheduler.ts:1109
          // maps only 'killed' → 'timeout'). A sentinel completion is a clean
          // finish, NOT a timeout.
          if (!this.config.protectedSessions.includes(session.tmuxSession) &&
              !this.isStandingSession(session.tmuxSession) &&
              await this.detectSessionCompletionMaybeAsync(session)) {
            console.log(`[SessionManager] Rerouted session "${session.name}" completed (sentinel detected). Reaping as success.`);
            await this.terminateSession(session.id, 'sentinel-complete', {
              finalStatus: 'completed',
              disposition: 'terminal',
            });
            continue;
          }
          // (b) Hard lifetime cap → kill + report. This IS a timeout (the model
          // never printed the sentinel), so finalStatus:'killed' → JobScheduler
          // records 'timeout'. The cap bounds the leak when the model phrases
          // its finish differently than the sentinel.
          if (session.startedAt && session.maxLifetimeMinutes) {
            const lifeElapsedMin = (Date.now() - new Date(session.startedAt).getTime()) / 60000;
            if (lifeElapsedMin > session.maxLifetimeMinutes &&
                !this.config.protectedSessions.includes(session.tmuxSession) &&
                !this.isStandingSession(session.tmuxSession)) {
              const killed = await this.#terminateSessionInternal(session.id, 'rerouted-lifetime', {
                finalStatus: 'killed',
                disposition: 'terminal',
                origin: 'autonomous',
                reroutedLifetimeReapCapability: REROUTED_LIFETIME_REAP_CAPABILITY,
              });
              if (killed.terminated) {
                console.warn(`[SessionManager] Rerouted session "${session.name}" exceeded its hard lifetime (${Math.round(lifeElapsedMin)}m > ${session.maxLifetimeMinutes}m) without a completion sentinel. Killed (timeout).`);
                DegradationReporter.getInstance().report({
                  feature: 'SessionManager.monitorTick.reroutedLifetime',
                  primary: 'rerouted-interactive session completes via its sentinel within the lifetime cap',
                  fallback: 'killed on the hard lifetime cap (recorded as timeout)',
                  reason: `Session "${session.name}" ran ${Math.round(lifeElapsedMin)}m without printing its completion sentinel`,
                  impact: 'Rerouted job recorded a timeout; it reruns cleanly on its next trigger',
                });
              }
              continue;
            }
          }
          // (c) Dead login → end it now instead of at the lifetime cap. A
          // rerouted session launched under a login whose interactive sign-in
          // has expired prints "Login expired · Please run /login" and can never
          // make progress; left alone it holds its scheduler slot until (b)
          // fires 480 min later (2026-10-18: two such sessions stalled every job
          // on the machine for a day). Signal-only classifier + a dwell so a
          // single frame never ends a session; never touches pool status.
          if (!this.config.protectedSessions.includes(session.tmuxSession) &&
              !this.isStandingSession(session.tmuxSession)) {
            if (await this.endIfLoginExpired(session)) continue;
          }
          if (session.framework === 'codex-cli') await this.checkCodexSigninTrigger(session);
          // Still running, no sentinel, under lifetime — leave it; re-check next
          // tick. Skip the rest of the loop body (the default exit/idle paths
          // below are tuned for the headless lane, not a held REPL).
          continue;
        }

        // Interactive (non-job) Claude Code session stuck at an expired login
        // (CMT-1008): detection only — the recovery sink marks the pool and
        // swaps the session onto a signed-in account. Falls through so the
        // default lane below is unchanged.
        if ((session.framework ?? 'claude-code') === 'claude-code' && !session.jobSlug) {
          await this.reportInteractiveLoginExpired(session);
        }
        // Codex session whose screen looks like a sign-in problem (codex-device-limit-tripwire
        // §2 B): asks for one fresh read of its account; the read, not the screen, decides.
        if (session.framework === 'codex-cli') {
          await this.checkCodexSigninTrigger(session);
        }

        // Gemini CLI can complete a Telegram turn by rendering the final
        // assistant block in the TUI without executing the relay script. When a
        // topic-bound injection is still pending, surface that completed block
        // as the reply instead of leaving the user silent.
        if (session.framework === 'gemini-cli') {
          const pendingInjection = this.pendingInjections.get(session.tmuxSession);
          if (pendingInjection) {
            const pane = (await this.captureOutputMaybeAsync(session.tmuxSession, 400)) || '';
            const marker = `[telegram:${pendingInjection.topicId}`;
            const markerIdx = pane.lastIndexOf(marker);
            if (markerIdx >= 0) {
              const reply = extractGeminiFinalAssistantBlock(pane.slice(markerIdx));
              if (reply && reply.trim()) {
                this.pendingInjections.delete(session.tmuxSession);
                this.emit('injectionReplyDetected', {
                  topicId: pendingInjection.topicId,
                  sessionName: session.tmuxSession,
                  text: reply,
                  injectedAt: pendingInjection.injectedAt,
                });
              }
            }
          }
        }

        // Check for completion patterns even while session appears alive
        // (catches sessions where Claude finished but tmux is still open)
        if (!this.config.protectedSessions.includes(session.tmuxSession) &&
            !this.isStandingSession(session.tmuxSession) &&
            await this.detectCompletionMaybeAsync(session.tmuxSession, seen)) {
          console.log(`[SessionManager] Session "${session.name}" completed (pattern detected). Cleaning up.`);
          // Emit beforeSessionKill so listeners (TopicResumeMap, SlackAdapter) can save resume UUIDs
          this.emit('beforeSessionKill', session);
          try {
            await execFileAsync(this.config.tmuxPath, ['kill-session', '-t', `=${session.tmuxSession}`]);
          } catch {
            // Origin preparation authority must survive a failed kill of a live pane.
            if (this.originLifecycle && await this.isSessionAliveAsync(session.tmuxSession)) continue;
          }
          session.status = 'completed';
          session.endedAt = new Date().toISOString();
          this.state.saveSession(session);
          this.#emitListenersIsolated('conversationEnded', session, false);
          this.revokeOriginSession(session.id);
          this.emit('sessionComplete', session);
          continue;
        }

        // Enforce session timeout (prevents zombie/stuck sessions)
        // Uses explicit maxDurationMinutes if set, otherwise falls back to
        // DEFAULT_MAX_DURATION_MINUTES as an absolute safety net.
        //
        // Activity-aware kill gate: a session that is over the age limit but
        // demonstrably WORKING (terminal not at idle prompt, OR active
        // non-baseline child processes) is deferred for kill. Wall-clock age
        // alone is not sufficient — long-running autonomous flows (spec
        // convergence + multi-phase builds, /loop tasks, multi-hour driving
        // through several PRs to merge) routinely exceed 240m while producing
        // tool calls every few seconds. The previous unconditional age-based
        // kill reaped these sessions mid-build, taking their background agents
        // with them. The idle-detection block below (the existing infrastructure)
        // catches sessions that are genuinely stuck.
        if (session.startedAt) {
          const maxMinutes = session.maxDurationMinutes || this.effectiveMaxDurationMinutes;
          const elapsed = (Date.now() - new Date(session.startedAt).getTime()) / 60000;
          const buffer = Math.min(maxMinutes * 0.2, 60); // 20% buffer, max 60 min
          const limit = maxMinutes + buffer;
          if (elapsed > limit && !this.config.protectedSessions.includes(session.tmuxSession)
              && !this.isStandingSession(session.tmuxSession)) {
            // Activity check — defer kill if the session is doing real work.
            const ageGateOutput = await this.captureMeaningfulTailMaybeAsync(session.tmuxSession, 5);
            const ageGateIsIdle = ageGateOutput && IDLE_PROMPT_PATTERNS.some(p => ageGateOutput.includes(p));
            const ageGateHasProcs = await this.hasActiveProcessesMaybeAsync(session.tmuxSession);
            // Transcript-activity backstop (2026-06-13 incident): the pane+procs
            // check is BLIND to MCP/tool work. A session driving Playwright (or any
            // MCP server) runs that work OUT of the tmux process tree, and between
            // tool calls the pane shows an idle-looking prompt — so an actively
            // working session reads as "idle, no procs" and was terminal-killed at
            // the age limit. The framework transcript grows on every turn/tool
            // event, so a recently-modified JSONL is ground-truth that the session
            // is alive and producing. Treat it exactly like a live child process:
            // defer the kill.
            const ageGateTranscriptActive = this.isTranscriptRecentlyActive(session, AGE_GATE_TRANSCRIPT_ACTIVE_MS);
            const ageGateNow = Date.now();
            const ageGateLastWorking = this.ageGateLastWorkingAt.get(session.id);
            const ageGateRecentlyWorking = ageGateLastWorking !== undefined
              && ageGateNow - ageGateLastWorking < AGE_GATE_RECENT_WORK_MS;
            const ageGateSeenWorking = !isAgeGateTrulyIdle(!!ageGateIsIdle, ageGateHasProcs, ageGateTranscriptActive);
            if (ageGateSeenWorking) this.ageGateLastWorkingAt.set(session.id, ageGateNow);
            if (ageGateTranscriptActive) this.ageGateConfirmedWorkPastLimit.add(session.id);
            const ageGateTrulyIdle = isAgeGateTrulyIdle(!!ageGateIsIdle, ageGateHasProcs, ageGateTranscriptActive, ageGateRecentlyWorking);

            if (!ageGateTrulyIdle) {
              // Over age limit but actively working. Log once per session to
              // avoid log spam, defer the kill. The idle-detection block below
              // will catch the session once it genuinely stops working.
              if (!this.overAgeButActiveLogged.has(session.id)) {
                this.overAgeButActiveLogged.add(session.id);
                console.warn(
                  `[SessionManager] Session "${session.name}" is past the age limit (${Math.round(elapsed)}m > ${maxMinutes}m) ` +
                  `but is actively working (procs=${ageGateHasProcs}, idleAtPrompt=${!!ageGateIsIdle}, transcriptActive=${ageGateTranscriptActive}, recentlyWorking=${ageGateRecentlyWorking}). Deferring kill; ` +
                  `the idle-detection block will catch it once it stops producing work.`
                );
              }
              // Fall through to the rest of the loop — do NOT skip idle detection,
              // because if the session DOES go idle, we still want it killed.
            } else if (!this.ageKillBackoff.shouldRequest(session.id, Date.now())) {
              // Over age + idle, but a recent kill-request for this session was VETOED by
              // the KEEP-guard (recent user message / topic-bound / commitment). Respect
              // that verdict: stay silent and back off instead of re-asking every 5s tick
              // (the 2026-06-05 17,503-line flood). Fall through to idle detection — when
              // the keep-reason lapses, the back-off expires and we re-evaluate then.
            } else {
              // Check for unanswered injection before timeout kill
              const pendingInjection = this.pendingInjections.get(session.tmuxSession);
              if (pendingInjection) {
                console.warn(`[SessionManager] Timed-out session "${session.name}" had unanswered injection for ${topicRef(pendingInjection.topicId)}`);
                this.pendingInjections.delete(session.tmuxSession);
                this.emit('injectionDropped', {
                  topicId: pendingInjection.topicId,
                  sessionName: session.tmuxSession,
                  text: pendingInjection.text,
                  injectedAt: pendingInjection.injectedAt,
                });
              }
              console.warn(`[SessionManager] Session "${session.name}" exceeded timeout (${Math.round(elapsed)}m > ${maxMinutes}m) and is idle. Requesting kill via ReapAuthority.`);
              // Unified self-action backpressure: admit the age-kill through the
              // governor BEFORE the ReapAuthority funnel (observe-only: always
              // allows + records the would-verdict; an enforce-mode non-allow
              // stands down this tick — the level-triggered over-age condition
              // re-fires on the next monitor pass).
              const ageKillTarget = deriveTargetKey(session.id);
              const ageKillAdmission = ageKillGov.admitSync(ageKillTarget, { incarnation: session.id, lane: 'job' });
              if (ageKillAdmission.outcome !== 'allow') {
                continue;
              }
              const ageKillSink = consumeAdmissionToken(ageKillAdmission.token, 'age-kill-backoff', { targetKey: ageKillTarget.key });
              if (!ageKillSink.proceed) {
                continue;
              }
              // Route through the single ReapAuthority (§P0) instead of an inline
              // kill: this restores the beforeSessionKill/sessionComplete emission,
              // adds the sessionReaped signal + reap-log entry, applies the
              // authority boundary (lease-holder or this private local-process
              // capability), and — critically — gains the P2 KEEP-guard's
              // topic-bound grace, so a session that just received a user
              // message is not age-killed out from under the user.
              const ageKillResult = await this.#terminateLocalAgeExpiredSession(session.id);
              if (ageKillResult.terminated) {
                // Actually killed — drop any back-off state for the (now gone) session.
                this.ageKillBackoff.recordKilled(session.id);
                this.ageGateLastWorkingAt.delete(session.id);
                this.ageGateConfirmedWorkPastLimit.delete(session.id);
              } else {
                // The KEEP-guard kept it (skipped:<reason>). Respect that and back off:
                // suppress re-requests for the back-off window instead of nagging every
                // tick. ONE informative line — not 17,503.
                this.ageKillBackoff.recordVeto(session.id, Date.now());
                console.warn(
                  `[SessionManager] Session "${session.name}" is over age but KEPT (${ageKillResult.skipped ?? 'guard'}); ` +
                  `backing off age re-checks. It is NOT being killed.`
                );
              }
              continue;
            }
          }
        }

        // Idle detection — kill sessions that are truly stopped.
        // A session is idle when: (1) the terminal shows idle prompt patterns,
        // AND (2) no non-baseline child processes are running. This is the ground
        // truth — no exemptions needed for subagents, topic bindings, or relay leases.
        // If the process tree shows work, the session is active. Period.
        // Skip sessions the SessionReaper has leased for a two-phase reap — it
        // is the single actor on them while reaping (§3.6).
        if (!this.config.protectedSessions.includes(session.tmuxSession) && !this.isReaping(session.id)) {
          // One 80-row capture feeds the 5-row tail below AND the resolver's non-blank
          // reads (second-pass review 2026-10-19: no second capture per tick).
          const rawTail = seen?.rows(PANE_READ_ROWS) ?? await this.captureRawTailMaybeAsync(session.tmuxSession, PANE_READ_ROWS);
          const output = rawTail === null ? null : meaningfulTail(rawTail, 5);

          // ── Watcher for open menus (PermissionPromptAutoResolver) ──
          // Cheap pre-gate on the last 5 NON-BLANK rows, keyed on the MENU SHAPE
          // (a glyph/❯-led numbered option, or a generic blocking affordance —
          // all bottom-anchored). Without a hit the watcher only hears that no menu is seen,
          // so the common (no-menu) case adds ZERO extra captures.
          // Non-blank, not raw rows: live 2026-10-19 a blocking menu sat above 17
          // blank rows and one status line, so every raw-row tail was blanks plus
          // that line and the resolver never saw the menu (see meaningfulNonBlankTail).
          // A confined session's ONLY answerer is its own startup state machine, and only before
          // delivery (docs/specs/confined-spawn-subscription-reroute.md D3): no generic auto-answerer
          // may press a key in it — on the trust dialog Enter selects "No, exit", and after startup an
          // auto-approval would be policy outside the policy.
          const confinedSession = Boolean(session.confinedConfigHome);
          if (confinedSession && session.confinedDeliveredAt && output && !this.confinedDialogReported.has(session.id) &&
              (/Enter to confirm|Esc to cancel|Esc to keep/i.test(output) || LOGIN_REQUIRED.test(output))) {
            this.confinedDialogReported.add(session.id);
            this.reportConfinedDialog(session.tmuxSession, 'dialog-after-delivery', output);
          }
          const resolverPregate = this.permissionPromptResolver && rawTail && !confinedSession ? meaningfulNonBlankTail(rawTail, 5) : null;
          if (resolverPregate) {
            try {
              const full = RESOLVER_PREGATE_RE.test(resolverPregate) ? meaningfulNonBlankTail(rawTail!, 16) : null;
              const question = await this.permissionPromptResolver!.evaluate(session.tmuxSession, full ? toPaneTailLines(full) : null);
              if (question !== undefined) this.persistOpenQuestion(session, question ?? undefined);
            } catch { /* the watcher must never throw into the monitor loop */ }
          }

          const isIdleAtPrompt = output && IDLE_PROMPT_PATTERNS.some(p => output.includes(p));

          // ── Prompt Gate: feed captured output to InputDetector ──
          if (this.promptDetector && output && !confinedSession) {
            const fullOutput = seen?.rows(50) ?? await this.captureOutputMaybeAsync(session.tmuxSession, 50);
            if (fullOutput) {
              this.promptDetector.onCapture(session.tmuxSession, fullOutput);
            }
          }

          // Two conditions must BOTH be true for idle: prompt pattern + no active processes
          const isActuallyIdle = isIdleAtPrompt && !(await this.hasActiveProcessesMaybeAsync(session.tmuxSession, seen));

          if (isActuallyIdle) {
            const now = Date.now();
            // DARK-FLAGGED idle-throttle settle-gate (monitoring.idleThrottleSettleGate):
            // runs on EVERY idle tick (NOT just the first) so the pane can be re-sampled
            // across polls to reach 'settled' — mirroring the SessionWatchdog's per-tick
            // settle loop. When enabled this OWNS the rate-limit hand-off (the first-idle-
            // tick block below fires the legacy immediate emit only when the flag is OFF).
            // A throttle string alone can linger in a session's scrollback after the
            // throttle cleared; requiring the pane byte-identical across polls (a working
            // session animates its spinner) proves the turn genuinely ended on the throttle.
            // Strictly more conservative than the legacy single-glance emit.
            if (this.idleThrottleSettleGate) {
              // Reads the tick's own 80-row capture (rawTail) — no second tmux call.
              // A separate 45-row capture here failed whenever tmux was saturated
              // (every pane-read-failed row on the dev agent landed inside a burst of
              // indeterminate probes), and the decision only ever inspects the last
              // RATE_LIMIT_SETTLED_CAPTURE_LINES rows, which the 80-row capture holds.
              if (this.idleThrottleSettleTick(session.tmuxSession, rawTail, now) === 'handled') {
                continue; // emit (sentinel owns recovery) or wait (re-sample next tick;
                          // like the watchdog's 'waiting', no error nudge or idle-kill
                          // while a throttle is present-but-unsettled).
              }
            }
            if (!this.idlePromptSince.has(session.id)) {
              // Seed from the DURABLE idle-start instant when the record carries a
              // usable one, so a server restart does not reset the clock and leave a
              // topic-bound session un-closable forever (see idleSincePersistence.ts).
              this.seedIdleClock(session, now);

              // ── Pasted text stuck: detect unsubmitted paste and retry Enter ──
              // Claude Code shows "[Pasted text #N]" (or "[Pasted text #N +K lines]" for a
              // multi-line paste) when bracketed paste content sits in the input buffer
              // without being submitted. This happens when the Enter key sent after the
              // paste end sequence doesn't register. Re-send Enter to unstick it, once per
              // injection: every new injection re-arms the retry (rawInject), so a second
              // swallowed Enter later in the same session is recovered too. Before 14 Dec
              // 2026 the retry was spent once per session lifetime, and a later stuck paste
              // sat until another message happened to arrive (9 minutes, group 49).
              // Only a placeholder on the LIVE input line counts, never one in history.
              // A pane mid-submit shows "[Pasted text #N]" during its post-paste wait by design;
              // its own Enter is about to land, so this is not a stuck paste (CMT-2537).
              if (!this.pasteRetried.has(session.id) && !this.injectionSequencer().isBusy(session.tmuxSession)
                && !this.injectionSequencer().isClosed()) {
                const recentForPaste = await this.captureOutputMaybeAsync(session.tmuxSession, 15);
                if (recentForPaste && pasteStuckAtLivePrompt(recentForPaste)
                  && !this.injectionSequencer().isBusy(session.tmuxSession)
                  && !this.injectionSequencer().isClosed()) {
                  this.pasteRetried.add(session.id);
                  console.log(`[SessionManager] Session "${session.name}" has unsubmitted pasted text — resending Enter.`);
                  // Reserve the pane for the whole async send so no paste can start while the
                  // tmux child is still outstanding (CMT-2537).
                  const retryEnter = this.sendKeyMaybeAsync(session.tmuxSession, 'Enter');
                  this.injectionSequencer().run(session.tmuxSession, () => ({ value: undefined, tail: retryEnter }), (err) => {
                    console.error(`[SessionManager] Paste-retry Enter for "${session.name}" failed: ${err instanceof Error ? err.message : String(err)}`);
                  });
                  await retryEnter;
                  this.clearIdleClock(session); // Reset idle timer (durable too)
                  this.idleKillBackoff?.reset(session.id);
                  continue; // Skip to next session
                }
              }

              // ── Error nudge: on first idle detection, check terminal for API errors ──
              // If the session went idle because of an API error (not a natural stop),
              // inject a nudge to get it working again instead of waiting 15m to kill.
              const nudgeTotal = this.errorNudgeTotal.get(session.id) ?? 0;
              if (shouldErrorNudge(this.errorNudgedSessions.has(session.id), nudgeTotal)) {
                // 45 rows (RATE_LIMIT_SETTLED_CAPTURE_LINES), not 30: Claude Code's input
                // box + footer + tips render 15-25 rows BELOW the API-error line, so a
                // 30-row capture can miss the error entirely (the 2026-05-30 incident; the
                // same reason detectRateLimited/SessionWatchdog capture 45). The classifier
                // tail-gates within this; detectRateLimited only inspects its own last ~20
                // lines, so the wider capture is a no-op for it (CMT-1785).
                const recentOutput = await this.captureOutputMaybeAsync(session.tmuxSession, RATE_LIMIT_SETTLED_CAPTURE_LINES);
                if (recentOutput) {
                  // Server-side throttle ("Server is temporarily limiting
                  // requests · not your usage limit") gets a DIFFERENT path:
                  // the immediate nudge re-hits the live throttle and burns
                  // quota, so we skip it and hand ownership to the
                  // RateLimitSentinel (backoff-before-nudge). We do NOT consume
                  // the single-nudge token, so a later generic API error can
                  // still get its one nudge. The sentinel dedupes the re-emits
                  // that persist while the throttle string stays on the pane.
                  if (detectRateLimited(recentOutput) && !this.idleThrottleSettleGate) {
                    // Legacy (flag OFF): hand straight to the RateLimitSentinel on a single
                    // glance. When the settle-gate is ON, the per-idle-tick settle check
                    // above (which re-samples the pane every tick to reach 'settled') OWNS
                    // this hand-off — so we deliberately do NOT also fire the immediate emit
                    // here, which would defeat the gate.
                    this.emit('rateLimitedAtIdle', session.tmuxSession);
                    continue; // Skip to next session — sentinel owns recovery.
                  }
                  // CMT-1785: tail-gated + frame-discriminated classify replaces the bare
                  // buffer-wide `.includes()` (which fired on stale-scrollback + quoted
                  // content). A SIGNAL feeding the existing apiErrorAtIdle authority; the
                  // match set is a strict subset of the old bare match, so it can only
                  // SUPPRESS spurious fires, never add one.
                  const idleErr = classifyIdleError(recentOutput, TERMINAL_ERROR_PATTERNS);
                  const hasError = idleErr.isTerminalError;
                  // Structured observability (once per idle episode): record fired vs
                  // suppressed so a wave of suppressions on genuine errors (the under-fire
                  // risk) is observable. Armed here; cleared with errorNudgedSessions.
                  if (!this.idleErrorClassified.has(session.id)) {
                    const bareCandidate = TERMINAL_ERROR_PATTERNS.some(p => recentOutput.includes(p));
                    if (idleErr.isTerminalError || bareCandidate) {
                      this.idleErrorClassified.add(session.id);
                      console.log(`[SessionManager] ${JSON.stringify({
                        event: 'idle-error-classify',
                        session: session.name,
                        result: idleErr.isTerminalError ? 'fired' : 'suppressed',
                        matchedPattern: idleErr.matchedPattern,
                        tailDepthFromEnd: idleErr.tailDepthFromEnd,
                        reason: idleErr.isTerminalError ? undefined : 'no-frame-or-outside-tail',
                      })}`);
                    }
                  }
                  if (hasError) {
                    // Arm the per-episode guard (re-armed on recovery — see the
                    // "Session is active" branch). Prevents per-tick re-emit/re-nudge.
                    this.errorNudgedSessions.add(session.id);
                    // If a recovery sentinel owns the generic transient-API-error class
                    // (production wiring), hand off to its backoff→verify→escalate
                    // lifecycle rather than an immediate retry that could re-hit a
                    // still-down API. The sentinel owns the retry budget + is re-armable
                    // across episodes by design. (Mirrors the rate-limit handoff above;
                    // generalizes that proven recovery to the whole transient-API class.)
                    if (this.listenerCount('apiErrorAtIdle') > 0) {
                      this.emit('apiErrorAtIdle', session.tmuxSession);
                      this.clearIdleClock(session);
                      this.idleKillBackoff?.reset(session.id);
                      continue; // Skip to next session — sentinel owns recovery.
                    }
                    // Fallback (no sentinel wired, e.g. bare/test): the re-armable
                    // immediate nudge, bounded by the lifetime cap.
                    this.errorNudgeTotal.set(session.id, nudgeTotal + 1);
                    console.log(`[SessionManager] Session "${session.name}" idle after API error — nudging to continue (nudge #${nudgeTotal + 1} this session).`);
                    this.sendInput(session.tmuxSession, 'You hit an API error. Please continue your work — skip or work around the action that failed.');
                    this.clearIdleClock(session); // Reset idle timer (durable too)
                    this.idleKillBackoff?.reset(session.id);
                    continue; // Skip to next session
                  }
                }
              }
            } else {
              const idleMs = now - this.idlePromptSince.get(session.id)!;
              // Topic-bound exemption: if this session is bound to a live messaging
              // topic, "idle at prompt" is the *healthy* waiting state — the agent is
              // waiting for the user's next message. Use a much longer threshold so
              // we don't kill healthy idle sessions and force the user through a
              // respawn-with-resume on every message after a pause.
              const binding = this.topicBindingChecker?.(session.tmuxSession);
              const killThresholdMinutes = binding != null
                ? this.effectiveBoundIdleKillMinutes
                : this.effectiveIdleKillMinutes;
              if (idleMs > killThresholdMinutes * 60_000) {
                // Veto: active compaction recovery in flight — skip kill and
                // reset the idle clock so we don't race the recovery window.
                if (this.activeRecoveryChecker && this.activeRecoveryChecker(session)) {
                  console.log(`[SessionManager] Skipping zombie kill for "${session.name}" — compaction recovery in flight.`);
                  this.clearIdleClock(session);
                  this.idleKillBackoff?.reset(session.id); // recovery window → re-evaluate fresh next tick
                  continue;
                }
                // Check for unanswered injection before killing
                const pendingInjection = this.pendingInjections.get(session.tmuxSession);
                if (pendingInjection) {
                  console.warn(`[SessionManager] Zombie session "${session.name}" had unanswered injection for ${topicRef(pendingInjection.topicId)}`);
                  this.pendingInjections.delete(session.tmuxSession);
                  this.emit('injectionDropped', {
                    topicId: pendingInjection.topicId,
                    sessionName: session.tmuxSession,
                    text: pendingInjection.text,
                    injectedAt: pendingInjection.injectedAt,
                  });
                }
                const bindingNote = binding != null ? ` (topic-bound, threshold ${killThresholdMinutes}m)` : ` (threshold ${killThresholdMinutes}m)`;
                // Funnel through the single-writer path so the reaper and this
                // idle-kill can never double-kill or double-emit (§3.6). The
                // veto-backoff ledger (Fix A) suppresses the every-5s re-attempt on
                // a permanently-vetoed session; the WARN + terminate live in the
                // helper's enabled/disabled split.
                await this.handleIdleZombie(session, idleMs, binding ?? null, now, bindingNote, killThresholdMinutes);
                continue;
              }
            }
          } else {
            // Session is active — clear idle tracker AND re-arm the error nudge.
            // The session producing output means the prior idle episode is over (the
            // nudge worked, or the error cleared), so a FUTURE API-error episode in
            // this same long-running session deserves its own nudge. (errorNudgeTotal
            // is NOT cleared here — it's the lifetime runaway cap.)
            this.clearIdleClock(session);
            this.idleKillBackoff?.reset(session.id); // resumed work → re-evaluate next tick, don't stay suppressed
            this.errorNudgedSessions.delete(session.id);
            this.idleErrorClassified.delete(session.id); // CMT-1785: re-arm the once-per-episode classify audit
            this.idleThrottleSettle.delete(session.tmuxSession); // session moved on — reset the settle clock
          }
        }
      }

      // Periodically clean up stale killed/completed session state files (every 5 min)
      const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
      if (Date.now() - this.lastCleanupAt > CLEANUP_INTERVAL_MS) {
        this.lastCleanupAt = Date.now();
        this.cleanupStaleSessions();
        await this.sweepDeadJobPanes();
      }

      // Update cached session list (non-blocking) for health endpoint
      const stillRunning = this.state.listSessions({ status: 'running' });
      this._cachedRunningSessions = stillRunning;
      this._cachedRunningCount = stillRunning.length;
      this.codexRunningModel.prune(stillRunning);
      if (liveCodexIds.size > 0) {
        try {
          this.codexRunningModel.sampleNext(
            stillRunning.filter(session => liveCodexIds.has(session.id)),
            session => this.codexProfileModel?.(session),
          );
        } catch (err) {
          // A diagnostic failure cannot interrupt normal session monitoring.
          console.warn('[CodexRunningModel] Could not check the running model:', err instanceof Error ? err.name : 'unknown error');
        }
      }
      this.#observeDeliveries();
    } finally {
      this.monitoringInProgress = false;
    }
  }

  /**
   * Stage-B observation shares the monitor's single-flight cadence. The
   * observer has its own bounded row/byte budgets and never queues an
   * overlapping sweep.
   *
   * Apart from #monitorTick on purpose: the way back to an older build compares whole methods that name
   * the delivery records (deliveryReaderComparison), and the tick changes often for other reasons.
   * That comparison does not see where this is called; a test keeps it the tick's last step.
   */
  #observeDeliveries(): void {
    if (this.codexDeliveryObserver) {
      if (Date.now() >= this.deliveryCleanupDueAt) this.#cleanDeliveryRecords(1);
      void this.codexDeliveryObserver.sweep().then(() => {
        this.dispatchPreparedInboundDeliveries();
        for (const identity of this.telegramInboundHandoffs.takeConfirmed(
          (conversationId, deliveryId) => this.inboundDeliveries?.get(conversationId, deliveryId) ?? null,
        )) {
          this.emit('telegramInboundConfirmed', identity);
        }
        for (const notice of this.inboundDeliveries?.pendingNotices(20) ?? []) {
          this.emit('inboundDeliveryNotice', notice);
        }
      }).catch((err) => { // @silent-fallback-ok: logged async observer failure leaves all durable rows queued/fail-closed
        console.error(`[SessionManager] Codex delivery observation sweep failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  }

  /**
   * Remove finished delivery records. Every look at the deliveries reads the whole table twice: with
   * the finished records of three weeks most looks ran out of time before they had read anything (27 Dec 2026).
   * The store keeps the latest ones and everything still waiting. Each pass is one transaction, so a stop in
   * between leaves the rest for the next start.
   */
  #cleanDeliveryRecords(passes: number): void {
    this.deliveryCleanupDueAt = Date.now() + DELIVERY_CLEANUP_EVERY_MS;
    try {
      for (let pass = 0; pass < passes; pass++) if (!this.inboundDeliveries?.gc().deletedRows) return;
      this.deliveryCleanupDueAt = 0; // more may be left
    } catch (err) { // @silent-fallback-ok: logged; the records stay and the next hour tries again
      console.warn(`[SessionManager] Finished delivery records could not be removed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * The Codex delivery reader was switched off while messages waited: type the ones of the last minutes the
   * ordinary way, once, after the start. One that cannot be typed is closed and its sender told.
   */
  typeWaitingAtSwitchOff(): number {
    const waiting = this.waitingAtSwitchOff.splice(0);
    if (waiting.length === 0) return 0;
    const ledger = InboundDeliveryStore.open(this.vaultStateDir);
    try {
      return typeQueuedAtSwitchOff(this.vaultStateDir, ledger, loadOrCreateDeliveryHmacKey(this.vaultStateDir), waiting,
        ({ conversationId, incarnation }, text) => this.tmuxSessionExists(incarnation)
          && this.injectMessage(incarnation, text, { firstParty: { source: 'waiting-at-switch-off' }, conversationId }),
        (closed) => { this.emit('codexEarlierSessionRowClosed', closed); });
    } finally {
      ledger.close();
    }
  }

  /**
   * Stop the monitoring poll.
   */
  stopMonitoring(): void {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
  }

  /**
   * The numbers behind a memory-pressure refusal, so the message can be checked
   * against other readings (trustworthy-machine-load, 2026-10-27: a refusal at
   * ~80% used was misread as "41% free", a different macOS figure that counts
   * compressible memory as free). Never throws.
   */
  private memoryPressureEvidence(deps: MemReadDeps = {}): string {
    try {
      const usedPercent = Math.round(100 - hostFreeMemPct(deps));
      return `${usedPercent}% used, i.e. 100 minus free+inactive+purgeable, read just after the check; thresholds high 75%, critical 90%`;
    } catch {
      return 'reading unavailable'; // @silent-fallback-ok — evidence text for a message, never a decision input
    }
  }

  /**
   * Current host memory-pressure tier (june15-headless-spawn-reroute PR2, O2).
   * Extracted from getSessionDiagnostics' inline computation so the reroute
   * pre-spawn gate and the diagnostics surface read ONE definition of pressure.
   * The reroute gate refuses to hold a fresh ~200-500MB REPL when the host is
   * already 'high'/'critical' — the 2026-06-05 laptop-meltdown class.
   *
   * Reads the CORRECTED available-memory percentage (free + inactive + purgeable
   * on macOS via vm_stat; MemAvailable on Linux) via `hostFreeMemPct` — NOT
   * `os.freemem()`, which on macOS reports only raw free pages (~2.7% on a
   * healthy 17GB host) and therefore pinned this method at 'critical'
   * PERMANENTLY, so force-mode `evaluateRerouteGate` threw on every job spawn.
   * Spec: macos-memory-pressure-metric (the sibling the original fix missed —
   * SessionReaper/HostPressureSampler were corrected, this caller was not).
   * Thresholds are unchanged; only the measurement source moved.
   */
  private currentMemoryPressure(deps: MemReadDeps = {}): MemoryPressure {
    return this.memoryPressureTier(Math.round(100 - hostFreeMemPct(deps)));
  }

  private memoryPressureTier(usedPercent: number): MemoryPressure {
    if (usedPercent >= 90) return 'critical';
    if (usedPercent >= 75) return 'high';
    if (usedPercent >= 60) return 'moderate';
    return 'low';
  }

  /**
   * Count live sessions currently on the rerouted-interactive lane
   * (june15-headless-spawn-reroute PR2, findings S1/O2). The concurrency cap
   * (subscriptionPath.maxRerouted) bounds the held-REPL memory envelope ACROSS
   * all spawn classes — jobs, A2A, and mentor spawns alike — since A2A/mentor
   * spawns carry no jobSlug and would otherwise be bounded only by the global
   * maxSessions.
   */
  private countReroutedInteractiveSessions(): number {
    return this.listRunningSessions().filter((s) => s.launchLane === 'rerouted-interactive').length;
  }

  /**
   * Decide whether a claude-code headless spawn should be rerouted onto the
   * interactive (subscription) lane (june15-headless-spawn-reroute PR2, "The
   * core switch"). ONLY claude-code is eligible — the lever is Anthropic-billing-
   * specific; codex/gemini headless paths don't draw the Anthropic SDK pot.
   *
   * - mode 'off'/absent           → false (today's behavior, byte-for-byte)
   * - mode 'force'                → true  (zero `claude -p` traffic, the soak lever)
   * - mode 'auto'                 → consult the SAME shared decideSdkVsSubscription
   *                                 + TTL-cached credit reader PR1 uses, so the two
   *                                 routing layers can't drift. Subscription → reroute.
   *
   * Emits a transition-only log line when the resolved lane CHANGES for this
   * framework (mirrors PR1's onRoute — a line per change, not per spawn).
   */
  /**
   * Prepare a direct child for a project round. The round owns the process
   * group, so the regular tmux handoff cannot provide its actual exit and stderr.
   */
  async prepareProjectRoundLaunch(profile: ProjectRoundLaunchProfile, cwd: string): Promise<ProjectRoundLaunch> {
    const { framework, codexLocalProvider } = profile;
    if (await this.shouldRerouteToInteractive(framework)) {
      throw new Error('Claude requires the interactive subscription lane on this agent. '
        + 'This project round needs a direct child to record the exit and stderr.');
    }
    if (headlessLaneIsClosed(framework) ||
      (framework === resolveFrameworkAlias('grok') && isInstarSourceTree(cwd))) {
      throw new Error(`The ${framework} framework cannot run a headless round in this checkout`);
    }

    const binaryPath = profile.binaryPath ?? resolveFrameworkBinaryPath({
      framework,
      frameworkBinaryPaths: this.config.frameworkBinaryPaths,
      claudePath: this.config.claudePath,
      configuredFramework: this.config.framework,
    });
    if (!binaryPath) throw new Error(`No binary configured for ${framework}`);
    const selectedModel = await this.resolveCodexLaunchModel(framework, profile.model, codexLocalProvider, binaryPath);
    const model = codexLocalProvider ? selectedModel ?? 'llama3.2:latest'
      : resolveInteractiveLaunchModel(framework, selectedModel);
    const skillRoot = framework === CLAUDE_CODE_FRAMEWORK ? '.claude' : '.agents';
    const autonomousSkill = path.join(this.config.projectDir, skillRoot, 'skills', 'autonomous', 'SKILL.md');
    const { argv, envOverrides } = buildHeadlessLaunch(framework, {
      binaryPath, model, codexLocalProvider, effort: profile.effort, thinkingMode: profile.thinkingMode,
      prompt: `Read the installed autonomous skill at ${JSON.stringify(autonomousSkill)} and run the project round. `
        + 'The project and round are provided in the INSTAR_PROJECT_ID, '
        + 'INSTAR_ROUND_INDEX and INSTAR_ROUND_ITEM_IDS environment variables. Work only on those items. '
        + 'Use INSTAR_AGENT_HOME for agent files and INSTAR_SERVER_URL for project API calls. '
        + 'Do the project work in the assigned item worktree. '
        + 'The server has checked permission to start this round. Check recorded pull requests before requesting '
        + 'any decision about an item, and recheck a linked pull request immediately before acting on that item. '
        + 'Use INSTAR_STOP_CONDITION as the completion condition and exit when done.',
    });
    const codexPlacementContext = {
      model: resolveModelForFramework(framework, model ?? 'balanced'),
      routine: true,
    };
    const codexAccount = framework === CODEX_CLI_FRAMEWORK && !codexLocalProvider
      ? this.codexHeadlessPlacement(codexPlacementContext) : null;
    const claudeAccount = framework === CLAUDE_CODE_FRAMEWORK ? this.poolAccountForSpawn({
      model: model ?? null,
      modelSource: profile.model ? 'explicit' : 'unknown',
      sessionName: 'project-round',
    }) : null;
    if (codexAccount) envOverrides.CODEX_HOME = this.resolvePinnedSpawnHome(codexAccount);
    if (claudeAccount) envOverrides.CLAUDE_CONFIG_DIR = this.resolvePinnedSpawnHome(claudeAccount);
    const leased = codexAccount && 'validUntil' in codexAccount ? codexAccount : null;
    if (leased) this.applyLeasedCodexLaunchSettings(argv, envOverrides);
    assertBrowserMcpProfilesSafe(cwd, framework, this.originConfigHome(framework, envOverrides), this.config.projectDir);
    recordOwnFolderTrust(framework, envOverrides, cwd, this.config.projectDir);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...envOverrides,
      INSTAR_AGENT_HOME: this.config.projectDir,
      INSTAR_AGENT_ID: this.config.projectName ?? process.env.INSTAR_AGENT_ID,
      INSTAR_SERVER_URL: this.config.port ? `http://localhost:${this.config.port}` : process.env.INSTAR_SERVER_URL,
      INSTAR_AUTH_TOKEN: this.config.authToken ?? process.env.INSTAR_AUTH_TOKEN,
      DATABASE_URL: '', DIRECT_DATABASE_URL: '', DATABASE_URL_PROD: '',
      DATABASE_URL_DEV: '', DATABASE_URL_TEST: '', ...paidSessionKeyBlanks(),
    };
    if (claudeAccount) {
      // A pinned round uses the selected login store. Environment credentials can override it.
      for (const key of [
        'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_API_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN',
        'ANTHROPIC_BASE_URL', 'ANTHROPIC_CUSTOM_HEADERS', 'CLAUDE_CODE_USE_BEDROCK',
        'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'CLAUDE_CODE_USE_MANTLE',
        'CLAUDE_CODE_USE_ANTHROPIC_AWS', 'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD',
      ]) {
        delete env[key];
      }
      const own = this.ownTokenOf(claudeAccount.accountId)?.token;
      if (own) env.CLAUDE_CODE_OAUTH_TOKEN = own;
    } else if (framework === CLAUDE_CODE_FRAMEWORK) {
      applyClaudeChildAuth(env);
    }
    if (framework === CODEX_CLI_FRAMEWORK && !leased) delete env.OPENAI_API_KEY;
    const [command, ...args] = argv;
    return {
      command, args, env, model,
      assertReadyToSpawn: leased
        ? () => this.assertCodexLaunchLease(leased, envOverrides.CODEX_HOME, codexPlacementContext)
        : undefined,
    };
  }

  private async shouldRerouteToInteractive(
    framework: IntelligenceFramework,
  ): Promise<boolean> {
    if (framework !== 'claude-code') return false;
    const mode = this.config.subscriptionPathMode ?? 'off';
    if (mode === 'off') return false;

    let reroute: boolean;
    let reason: string;
    if (mode === 'force') {
      reroute = true;
      reason = 'mode=force';
    } else {
      // 'auto' — null snapshot (unknown / no reader) ⇒ subscription floor.
      let snapshot: import('../providers/primitives/observability/usageMeterProvider.js').AgentSdkCreditSnapshot | null = null;
      if (this.readSdkCredit) {
        try {
          snapshot = await this.readSdkCredit();
        } catch {
          // @silent-fallback-ok — a credit-read error is the unknown state; the
          // shared decision below maps null → subscription floor (conservative),
          // exactly as PR1's routing policy does. No degradation: this is the
          // designed fallback, not an unexpected failure.
          snapshot = null;
        }
      }
      const decision = decideSdkVsSubscription(snapshot, DEFAULT_SAFETY_MARGIN_FRACTION);
      reroute = decision.path === 'subscription';
      reason = `mode=auto ${decision.reason}`;
    }

    const lane: 'headless' | 'rerouted-interactive' = reroute ? 'rerouted-interactive' : 'headless';
    if (this.lastRerouteDecision.get(framework) !== lane) {
      this.lastRerouteDecision.set(framework, lane);
      console.log(`[SessionManager] reroute lane → ${lane} for ${framework} (${reason})`);
    }
    return reroute;
  }

  /** The tmux session name `spawnSession` gives a session named `name` (callers record it before spawning). */
  plannedTmuxSessionName(name: string, role: { topicId?: number; jobSlug?: string } = {}): string {
    return this.tmuxNameFor(sanitizeSessionName(name), role);
  }

  /**
   * messages-reach-renamed-sessions §E: the ONE place a tmux name gets the
   * `<projectDir basename>-` prefix. A name that already starts with it is not
   * prefixed again (`echo-x` stays `echo-x`, not `echo-echo-x`), except:
   *  - while the double-prefixed form of this name is running, it is kept, so one
   *    role never runs under two names during the change-over;
   *  - when a session record of a DIFFERENT role already holds the plain form
   *    (role = its topic, else its job, else its stored name), today's double-prefixed
   *    form is used, so two roles can never take turns under one tmux name.
   */
  tmuxNameFor(sanitized: string, role: { topicId?: number; jobSlug?: string }): string {
    let records: Session[] = [];
    try { records = this.state.listSessions(); } catch { // @silent-fallback-ok: unreadable records keep today's name, which is never wrong, only doubled
      return `${path.basename(this.config.projectDir)}-${sanitized}`;
    }
    return chooseTmuxName(sanitized, path.basename(this.config.projectDir), records, role);
  }


  /**
   * Spawn a new Claude Code session in tmux.
   *
   * When a WorktreeManager is wired in (see `setWorktreeManager`) and `topicId`
   * is supplied, the session is resolved into an isolated topic worktree
   * (PARALLEL-DEV-ISOLATION-SPEC.md). Without `topicId`, falls back to the
   * legacy main-checkout behavior for back-compat with non-topic-bound jobs.
   */
  /**
   * Overload admission (trustworthy-machine-load Part C). Set by the server when
   * WorkAdmission is constructed; null = no admission control (today's behavior).
   */
  private admissionGate: ((kind: AdmissionKind, sessionName: string) => AdmissionDecision) | null = null;
  private admissionCapacityCheck: (() => AdmissionDecision) | null = null;
  private shadowAdmissionObserver: ((observation: SessionCountObservation) => RecordShadowOutcome | void) | null = null;
  private shadowAdmissionReport: ResourceAdmissionShadowReport | null = null;
  private shadowAdmissionObserverFailures = 0;

  /** The observer receives count evidence only and cannot supply a verdict. */
  setShadowAdmissionObserver(observer: SessionManager['shadowAdmissionObserver']): void {
    this.shadowAdmissionObserver = observer;
  }

  setShadowAdmissionReport(report: ResourceAdmissionShadowReport): void {
    this.shadowAdmissionReport = report;
    this.setShadowAdmissionObserver(report.observe);
  }

  getShadowAdmissionReport() {
    return this.shadowAdmissionReport?.snapshot();
  }

  private recordShadowOutcome(record: RecordShadowOutcome | void, outcome: 'runner-created' | 'unresolved'): void {
    if (!record) return;
    try { record(outcome); } catch {
      // @silent-fallback-ok: this counter exposes observer failures without changing the launch outcome.
      this.shadowAdmissionObserverFailures++;
    }
  }

  getShadowAdmissionObserverFailures(): number {
    return this.shadowAdmissionObserverFailures;
  }

  private observeSessionCount(path: 'normal' | 'interactive', count: number, limit: number, countRefused: boolean): RecordShadowOutcome | void {
    if (!this.shadowAdmissionObserver) return;
    try {
      return this.shadowAdmissionObserver({ path, count, limit, countRefused });
    } catch {
      this.shadowAdmissionObserverFailures++;
    }
  }

  /** Releases a recovery slot taken at admission when the spawn fails before `running` (second-pass #1). */
  private admissionRelease: ((sessionName: string) => void) | null = null;

  setAdmissionGate(
    gate: ((kind: AdmissionKind, sessionName: string) => AdmissionDecision) | null,
    release: ((sessionName: string) => void) | null = null,
    capacityCheck: (() => AdmissionDecision) | null = null,
  ): void {
    this.admissionGate = gate;
    this.admissionRelease = release;
    this.admissionCapacityCheck = capacityCheck;
  }

  private releaseAdmissionFor(sessionName: string): void {
    try { this.admissionRelease?.(sessionName); } catch { /* @silent-fallback-ok — the slot is reclaimed by the startup grace / pid death */ }
  }

  /** Throws AdmissionRefusedError when an enforcing admission gate refuses the spawn. */
  private checkAdmission(kind: AdmissionKind, sessionName: string): void {
    if (!this.admissionGate) return;
    let decision: AdmissionDecision;
    try { decision = this.admissionGate(kind, sessionName); } catch (err) {
      // @silent-fallback-ok (logged): a broken admission gate fails toward starting
      // the session — reachability over protection (The Agent Is Always Reachable).
      console.warn(`[SessionManager] admission gate failed, admitting ${sessionName}: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    if (!decision.allowed) throw new AdmissionRefusedError(decision.reason ?? 'overloaded', decision.detail ?? 'machine overloaded');
  }

  /**
   * A PURE read of whether `spawnInteractiveSession` would start an AUTOMATIC session right now
   * (Work Board §6, the free pre-check): the absolute session cap it enforces, then the overload
   * admission's non-counting `check`. It writes no audit row, takes no slot and starts nothing.
   * `admissionCheck` is the work-admission read (`getActiveWorkAdmission()?.check()`), passed in so
   * this stays a read of what the spawn itself would decide.
   */
  interactiveSpawnCapacity(admissionCheck?: () => { allowed: boolean; detail?: string } | null | undefined): { ok: true } | { ok: false; reason: string } {
    const running = this.listRunningSessions();
    const absoluteLimit = this.config.maxSessions * 3;
    const countable = running.filter((s) => !this.longIndeterminateSessions.has(s.id));
    if (countable.length >= absoluteLimit) return { ok: false, reason: `every session slot is in use (${countable.length} of ${absoluteLimit})` };
    try {
      const d = admissionCheck?.();
      if (d && !d.allowed) return { ok: false, reason: d.detail ?? 'this machine is overloaded' };
    } catch { /* @silent-fallback-ok: an unreadable admission gate is treated as room, exactly as checkAdmission fails toward starting */ }
    return { ok: true };
  }

  /**
   * One session per topic: the LIVE session (live tmux, agent process running) already serving
   * this topic, under ANY name, or null. It matches the running-session records on the topic id,
   * never on the tmux name: two starts that raced gave one topic two sessions under two names,
   * and the name check passed both. `except` leaves one name out (the caller's own).
   * A record whose session is dead does not count.
   */
  liveSessionForTopic(topicId: number, except?: string | null): Session | null {
    if (typeof topicId !== 'number' || !Number.isInteger(topicId)) return null;
    const running = this.listRunningSessions();
    // A session POST /sessions/spawn started for a topic is bound in the topic registry, but its
    // headless record carries no telegramTopicId: read the registry binding too, or the guard
    // would never see the sessions that route itself started.
    const bound = this.sessionNameForTopic(topicId);
    if (bound && bound !== except) {
      const record = running.find((s) => s.tmuxSession === bound);
      if (record && this.isSessionAlive(bound)) return record;
    }
    for (const record of running) {
      if (record.telegramTopicId !== topicId || record.tmuxSession === except || record.tmuxSession === bound) continue;
      // Job and headless one-shot sessions never take a topic's messages (same rule as routeTargetForTopic).
      if (record.jobSlug || record.launchLane === 'headless') continue;
      if (this.isSessionAlive(record.tmuxSession)) return record;
    }
    return null;
  }

  /**
   * Where a message for this topic goes. The registered session when it is alive (the ordinary
   * case: one liveness check, no roster scan); otherwise a live interactive session that already
   * serves the topic under another name (returned with `rebound: true`, so the caller re-points the
   * registry at it instead of starting a second session); otherwise the registered name unchanged
   * (the caller respawns or starts as before). Job and headless one-shot sessions never take a
   * topic's messages, even when stamped with its topic id. A registered session whose tmux session
   * exists but whose agent is not running yet (a swap or restart starting it) keeps its messages,
   * and a session that started before the registered one is never chosen: in a swap the old
   * session is the one being ended.
   */
  routeTargetForTopic(topicId: number, registered: string | null | undefined): { session: string | null; rebound: boolean } {
    let mapped = registered || null;
    const validTopic = typeof topicId === 'number' && Number.isInteger(topicId);
    // The registered name is checked against its own record before anything is delivered to it:
    // a record stamped for ANOTHER topic, or a scheduled job run, never takes this topic's messages
    // (a stale or crossed registry row would otherwise hand them to the wrong session). A record
    // with no topic stamp is kept: a conversation session that is still starting, and a session
    // the spawn route started for this topic (its record carries no stamp), are both legitimate.
    const mismatch = mapped && validTopic ? this.registeredSessionMismatch(topicId, mapped) : null;
    if (mapped && mismatch) {
      console.warn(`[routeTargetForTopic] topic ${topicId} is registered to "${mapped}", which ${mismatch}: not delivering to it`);
      mapped = null;
    }
    if (mapped && this.isSessionAlive(mapped)) return { session: mapped, rebound: false };
    if (!validTopic) return { session: mapped, rebound: false };
    if (mapped && this.tmuxSessionExists(mapped)) return { session: mapped, rebound: false };
    const running = this.listRunningSessions();
    const mappedStarted = mapped ? Date.parse(running.find((s) => s.tmuxSession === mapped)?.startedAt ?? '') : Number.NaN;
    for (const record of running) {
      if (record.telegramTopicId !== topicId || record.tmuxSession === mapped || record.tmuxSession === registered) continue;
      if (record.jobSlug || record.launchLane === 'headless') continue;
      if (Number.isFinite(mappedStarted) && !(Date.parse(record.startedAt) > mappedStarted)) continue;
      if (this.isSessionAlive(record.tmuxSession)) return { session: record.tmuxSession, rebound: true };
    }
    return { session: mapped, rebound: false };
  }

  /**
   * Why the session registered for a topic must not take that topic's messages, or null when it
   * may. Read from the session's own running record: stamped for another topic, or a scheduled job
   * run (no route binds one to a topic). No running record, no stamp, or a stamp for this topic:
   * null. Read from the cached session records (no tmux probe), so the ordinary case still costs
   * one liveness check.
   */
  private registeredSessionMismatch(topicId: number, registered: string): string | null {
    const record = this.state.findSessionByTmux(registered);
    if (!record || record.status !== 'running') return null;
    if (typeof record.telegramTopicId === 'number' && record.telegramTopicId !== topicId) {
      return `serves ${topicRef(record.telegramTopicId)}`;
    }
    if (typeof record.triggeredBy === 'string' && record.triggeredBy.startsWith('scheduler:')) {
      return `is a scheduled job run (${record.jobSlug ?? 'no job name'})`;
    }
    return null;
  }

  /**
   * Apply a new session cap to this running manager. The manager holds its own copy of the session
   * settings, so a config write alone left the spawn cap and the absolute cap (three times the cap)
   * on the old number until a restart. Throws on a value that is not a whole number in range.
   */
  setMaxSessions(n: number): void {
    if (!isValidSessionCap(n)) throw new RangeError(`maxSessions must be a whole number from ${SESSION_CAP_MIN} to ${SESSION_CAP_MAX}`);
    this.config.maxSessions = n;
  }

  /** The session cap this manager enforces right now. */
  getMaxSessions(): number {
    return this.config.maxSessions;
  }

  async spawnSession(options: Parameters<SessionManager['spawnSessionInternal']>[0]): Promise<Session> {
    this.assertAgyNotTurnedOff();
    const running = this.listRunningSessions();
    const effectiveCount = running.length + this.pendingHeadlessSpawns;
    const scheduled = Boolean(options.jobSlug && options.triggeredBy?.startsWith('scheduler:'));
    const scheduledOverflow = scheduled && this.scheduledOverflowAvailable(running, this.currentMemoryPressure());
    const overflowAdmission = effectiveCount >= this.config.maxSessions && this.admissionCapacityCheck
      ? (() => { try { return this.admissionCapacityCheck!(); } catch (error) { void error; /* @silent-fallback-ok — a failing load check never lifts the count */ return null; } })()
      : null;
    const loadAllowsOverflow = overflowAdmission?.allowed === true
      && overflowAdmission.wouldRefuse !== true
      && this.currentMemoryPressure() !== 'high'
      && this.currentMemoryPressure() !== 'critical'
      && effectiveCount < this.config.maxSessions * 3;
    // Human conversations can exceed the soft autonomous cap. Permit exactly
    // one scheduled job alongside them while memory is healthy and the hard
    // absolute cap still has room. This remains a bounded loan, not an
    // increase in parallel job capacity or the rerouted memory cap.
    const countRefused = effectiveCount >= this.config.maxSessions
      && !scheduledOverflow
      && !loadAllowsOverflow;
    const shadowOutcome = this.observeSessionCount('normal', effectiveCount, this.config.maxSessions, countRefused);
    if (countRefused) {
      throw new SessionCapacityRefusedError(effectiveCount, this.config.maxSessions);
    }
    this.pendingHeadlessSpawns++;
    if (scheduled) this.pendingScheduledSpawns++;
    try {
      const session = await this.spawnSessionInternal(options);
      this.recordShadowOutcome(shadowOutcome, 'runner-created');
      return session;
    } catch (error) {
      this.recordShadowOutcome(shadowOutcome, 'unresolved');
      throw error;
    } finally {
      this.pendingHeadlessSpawns--;
      if (scheduled) this.pendingScheduledSpawns--;
    }
  }

  private scheduledOverflowAvailable(running: Session[], pressure: MemoryPressure): boolean {
    return pressure !== 'high' && pressure !== 'critical'
      && running.length + this.pendingHeadlessSpawns < this.config.maxSessions * 3
      && this.pendingScheduledSpawns === 0
      && !running.some(s => s.jobSlug);
  }

  /** Resolve the thread before building either launch. A refused placement
   * changes this one prompt and id. Never retry after a worker has started. */
  private async prepareThreadStart(options: Parameters<SessionManager['spawnSession']>[0], home: string) {
    if (options.sessionId || !options.freshThread) return options;
    const result = options.resumeSessionId
      ? await placeResumeTranscript(options.resumeSessionId, home, os.homedir(), 'thread')
      : 'not-found';
    if (result === 'present' || result === 'copied' || result === 'replaced' || result === 'forked') return options;
    const fresh = await options.freshThread();
    return { ...options, ...fresh, resumeSessionId: undefined };
  }

  private async spawnSessionInternal(options: {
    name: string;
    prompt: string;
    /** Either a Claude tier name, a generic tier ('fast'|'balanced'|'capable'),
     *  or a raw model id. Resolution happens inside the framework's headless
     *  builder via resolveModelForFramework, so generic tiers work uniformly
     *  across Claude and Codex. */
    model?: ModelTier | string;
    jobSlug?: string;
    triggeredBy?: string;
    maxDurationMinutes?: number;
    topicId?: number | 'platform';
    /** durable-conversation-identity §7: the authenticated bootstrap
     *  conversation ids this session may open durable state on. Falls back to
     *  [topicId] when topicId is numeric. */
    bootstrapConversationIds?: number[];
    worktreeMode?: 'dev' | 'read-only' | 'doc-fix' | 'platform';
    worktreeSlug?: string;
    /** Per-call framework override; falls back to INSTAR_FRAMEWORK env, then claude-code. */
    framework?: IntelligenceFramework;
    /** Phase 6 local-model adapter — when set on a codex-cli launch,
     *  the spawned session uses `codex exec --oss --local-provider <p>`
     *  instead of OpenAI. Ignored for non-codex frameworks. */
    codexLocalProvider?: 'ollama' | 'lmstudio';
    /** Optional Claude Code per-session tool allowlist
     *  (mapped to `--allowedTools <comma-separated>`).
     *  When omitted, the spawn runs with full tools (back-compat).
     *  When an empty array, no `--allowedTools` flag is emitted —
     *  callers must explicitly pass at least one tool name to scope. */
    allowedTools?: string[];
    /** When true, a codex-cli spawn launches with full bypass so it can make
     *  MCP tool calls (e.g. threadline_send). Set ONLY by Threadline
     *  inbound-reply spawns — codex cancels MCP calls under any sandbox.
     *  Jobs leave this false and keep the workspace-write sandbox. No effect
     *  on non-codex frameworks. */
    codexAllowMcpTools?: boolean;
    /** When true, a claude-code spawn launches with NO project MCP servers
     *  (`--strict-mcp-config` + an empty `--mcp-config`), ignoring the project's
     *  `.mcp.json`. This is required for headless one-shot spawns that don't need
     *  MCP: the project's MCP set includes interactively-authenticated remote
     *  servers (e.g. Fathom's `mcp-remote`, the claude.ai connectors) that can't
     *  complete their OAuth handshake in a headless `claude -p` run, so the
     *  session HANGS on boot and never processes its prompt. Verified live: the
     *  mentor autonomous-fix loop session stalled ~4.5 min at 0.1% CPU on MCP
     *  init; with this flag a headless spawn boots in ~9s. No effect on Codex
     *  spawns (Codex MCP wiring is separate). */
    disableProjectMcp?: boolean;
    /** Threadline A2A continuity (claude-code HEADLESS only): when set, the
     *  headless `claude -p` spawn is launched with `--session-id <uuid>` so the
     *  transcript is created at a deterministic, caller-chosen id. The caller
     *  (ThreadlineRouter.spawnNewThread) stores this uuid as the thread's
     *  resume-map entry, so the next inbound message on the same thread can
     *  resume the exact conversation via `resumeSessionId`. Mutually exclusive
     *  with `resumeSessionId` (sessionId wins). No effect on non-claude
     *  frameworks or interactive spawns. */
    sessionId?: string;
    /** Threadline A2A continuity (claude-code HEADLESS only): when set, the
     *  headless `claude -p` spawn is launched with `--resume <uuid>` so it
     *  reloads the full prior transcript captured by an earlier `sessionId`
     *  spawn. This is what makes A2A follow-ups land in a warm session with
     *  full context instead of cold-spawning memoryless. Mutually exclusive
     *  with `sessionId` (sessionId wins when both are present). */
    resumeSessionId?: string;
    /** Only for a thread with a verified sender, never for topic or job spawns. */
    freshThread?: () => Promise<{ sessionId: string; prompt: string }>;
    /** Claude Code only: opt this spawned turn into xhigh effort + dynamic
     * workflow orchestration via Claude's supported prompt keyword. */
    ultracode?: boolean;
    /**
     * Explicit subscription-account pin (spec skill-driven-signin-repair): launch this headless
     * session under THIS pool account's login, for Claude (`CLAUDE_CONFIG_DIR`) or Codex
     * (`CODEX_HOME`). The home is resolved through the credential-location gate, so a re-pointed
     * slot is followed. It always wins over the global headroom resolver, which pins Claude only
     * and cannot exclude an account. Refused when `framework` is not claude-code or codex-cli, or
     * when the resolved headless framework differs from the requested one (a pinned launch must
     * never silently land on another framework's login).
     */
    accountPin?: { accountId: string; configHome: string };
    /**
     * Design routing (frontier-design-review-standard §2): the work kind and the
     * routing outcome the spawn route resolved, recorded on the session as-is.
     */
    designRouting?: Pick<import('./types.js').Session, 'workKind' | 'workKindSource' | 'designRouting'>;
    /**
     * Feedback executor (docs/specs/feedback-triage-and-execution.md §4 step 4): run the session in
     * this directory instead of the project directory. Limited to paths under
     * `<projectDir>/.worktrees/`; mutually exclusive with `topicId` worktree resolution.
     */
    cwd?: string;
    /**
     * Drop the agent's own authority from the session environment: no INSTAR_AUTH_TOKEN, no origin
     * or bind token, no vault GitHub token, no fencing token, and every credential-shaped variable
     * the server process carries is blanked. Refused when the agent authenticates Claude through an
     * env token (that token would reach the session's child processes).
     */
    omitAuthEnv?: boolean;
    /**
     * The Instar session id (INSTAR_SESSION_ID) to launch under, chosen by the caller so it can
     * write state keyed by that id BEFORE the session's first tool call (context-budget §9.3: the
     * fold coordinator supplies the shadow answerer's id so its fold marker exists first). Must be
     * a safe id and must not belong to a running session. Absent → generated, as always.
     */
    instarSessionId?: string;
    /**
     * A memory-session bearer (`mps_…`, MemoryPrivacy) to hand the session as INSTAR_AUTH_TOKEN in
     * place of the agent's own token. Requires `omitAuthEnv` (the session carries this narrow token
     * and nothing else), and is set after the credential blanking so it is not blanked again. The
     * server's memory-session guard decides what the token reaches. Used by the context budget's
     * shadow answerer (§10), whose token reaches only its own topic's chunk lookups.
     */
    memorySessionToken?: string;
    /**
     * A framework confinement adapter. `claude-code` is the only framework with one: the policy is a
     * `--settings` file (OS sandbox for Bash and children + permission rules), loaded with
     * `--setting-sources local` so no user or project hooks run, and no MCP servers. Any other
     * framework, or a launch that would be rerouted to the interactive lane, is refused.
     */
    confinement?: { framework: 'claude-code'; settingsPath: string; tmpDir: string };
    /**
     * Narrow a claude-code session to exactly these tools (job-cost-reduction §5.6.2, triage
     * sessions), on both the headless and the rerouted interactive lane: no
     * `--dangerously-skip-permissions`; `--permission-mode dontAsk --tools <list> --no-chrome`,
     * `--allowedTools <list>` and `--strict-mcp-config --mcp-config {}`. Asserted; the spawn fails
     * if the form was not applied. Not an OS sandbox. No effect on other frameworks (they have no
     * tool flag). Mutually exclusive with `confinement`, which has its own tool set.
     */
    confinedTools?: string[];
    /**
     * EVO-008: with `confinedTools`, refuse BEFORE launching when the resolved headless
     * framework cannot apply the confined form (anything but claude-code), instead of
     * ignoring `confinedTools` and running with the framework's normal tools. The scheduler
     * sets it for a tamper-clamped instar job (fail closed).
     */
    requireToolConfinement?: boolean;
    /**
     * Launch on the agent's default model, ignoring `model` (the job's tier). Triage sessions use it:
     * the operator asked for "a real session with real intelligence", not the template's tier.
     */
    useAgentDefaultModel?: boolean;
    /**
     * Per-job thinking mode (docs/specs/job-launch-intent-record.md §3). Passed to whichever builder
     * launches (headless or rerouted interactive), which clamps it to the enum and translates or
     * drops it; the returned session's `launch` records the outcome. Absent → unchanged launch.
     */
    thinkingMode?: import('./topicProfileValidation.js').ThinkingMode;
    /**
     * Per-job advisor model (docs/specs/job-advisor-model.md). The headless Claude Code builder
     * sends `--advisor <model>`; any other launch records it as `not-supported`. Absent → unchanged.
     */
    advisorModel?: import('./types.js').LaunchAdvisorModel;
    /**
     * Per-job Code Mode (docs/specs/job-code-mode.md). `on` sends a Claude Code job to the
     * interactive job lane (Code Mode never starts under `claude -p`), pre-answers its login's
     * one-time Code Mode consent, and adds CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1. When the lane
     * refuses (cap or memory pressure) the job runs headless, recorded `headless-lane`.
     */
    codeMode?: import('./types.js').LaunchCodeMode;
    /**
     * Job-mode instructions (docs/specs/job-mode-instructions.md): set only by the scheduler for a
     * job resolved to job-mode. Skipped (and recorded) on any restricted spawn. Claude Code only.
     */
    jobMode?: { text: string; markerVersion: string };
  }): Promise<Session> {
    if (options.cwd !== undefined) {
      const worktreesRoot = path.resolve(this.config.projectDir, '.worktrees');
      const requested = path.resolve(options.cwd);
      if (!path.isAbsolute(options.cwd) || !requested.startsWith(`${worktreesRoot}${path.sep}`) || options.topicId !== undefined) {
        throw new Error('spawn-cwd-refused: cwd must be an absolute path under <projectDir>/.worktrees/ and cannot combine with topicId');
      }
      if (!fs.existsSync(requested)) throw new Error('spawn-cwd-refused: directory does not exist');
    }
    if (options.confinement && !options.omitAuthEnv) throw new Error('confinement-requires-omit-auth-env');
    if (options.confinement && options.confinedTools) throw new Error('confined-tools-conflicts-with-confinement');
    if (options.confinedTools && options.confinedTools.length === 0) throw new Error('confined-tools-invalid: empty tool list');
    if (options.useAgentDefaultModel) options = { ...options, model: undefined };
    // job-mode-instructions Change 5: any restricted spawn keeps today's launch.
    // A pinned or resumed session id is the caller's; job mode would add its own --session-id, so it is skipped on
    // every launch path (not only the rerouted lane).
    const jobModeSkip = options.jobMode
      ? ((options as { sessionId?: string; resumeSessionId?: string }).sessionId || (options as { sessionId?: string; resumeSessionId?: string }).resumeSessionId ? 'session-id-pinned' : jobModeRestriction(options))
      : null;
    const jobModeLaunch = options.jobMode && !jobModeSkip
      ? { agentHome: this.config.projectDir, text: options.jobMode.text, sessionId: newJobModeSessionId() }
      : undefined;
    if (options.confinedTools) {
      // dontAsk refuses any tool the settings do not allow: the allowlist IS the tool list.
      // EVO-008 §3b: a confined prompt never starts with a control character. Typed into the
      // interactive lane, a first `!` runs a shell command even with only Read allowed
      // (measured on Claude Code 2.1.322); a first `/` runs a slash command; on the headless
      // lane a first `-` could parse as an option. One fixed plain line goes first.
      options = {
        ...options,
        allowedTools: [...options.confinedTools],
        disableProjectMcp: true,
        prompt: `${CONFINED_PROMPT_LEAD}\n${options.prompt ?? ''}`,
      };
    }
    if (options.omitAuthEnv && (this.config.anthropicApiKey ?? '').length > 0) {
      throw new Error('omit-auth-env-unsupported: the agent authenticates Claude through an env token');
    }
    if (options.memorySessionToken !== undefined) {
      if (!options.omitAuthEnv) throw new Error('memory-session-token-requires-omit-auth-env');
      if (!/^mps_[A-Za-z0-9_-]{16,256}$/.test(options.memorySessionToken)) throw new Error('memory-session-token-invalid');
    }
    if (options.instarSessionId !== undefined) {
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(options.instarSessionId)) throw new Error('instar-session-id-invalid');
      if (this.listRunningSessions().some((s) => s.id === options.instarSessionId)) throw new Error('instar-session-id-in-use');
    }
    const sessionId = options.instarSessionId ?? this.generateId();
    // Name by the session's own role (its job or topic), so a relaunch of the same job or
    // topic keeps its tmux name instead of being read as a different role (messages-reach-renamed-sessions §E).
    const tmuxSession = this.plannedTmuxSessionName(options.name, {
      jobSlug: options.jobSlug,
      topicId: typeof options.topicId === 'number' ? options.topicId : undefined,
    });

    // Check if tmux session already exists
    if (this.tmuxSessionExists(tmuxSession)) {
      throw new Error(`tmux session "${tmuxSession}" already exists`);
    }
    // Overload admission (Part C1): automatic work is not started on an
    // overloaded machine; the caller retries (jobs) or keeps its message queued.
    this.checkAdmission('automatic', tmuxSession);

    // ── PARALLEL-DEV-ISOLATION (PARALLEL-DEV-ISOLATION-SPEC.md AC-1) ──
    // If WorktreeManager is wired AND topicId provided, resolve a topic worktree
    // and use its cwd. Otherwise fall back to projectDir (legacy behavior).
    let resolvedCwd = options.cwd !== undefined ? path.resolve(options.cwd) : this.config.projectDir;
    let workTreeFencingToken: string | null = null;
    let shimDir: string | null = null;
    if (this.worktreeManager && options.topicId !== undefined) {
      try {
        const resolved = await this.worktreeManager.resolve({
          topicId: options.topicId,
          mode: options.worktreeMode ?? 'dev',
          sessionId,
          pid: process.pid,
          processStartTime: Math.floor(Date.now() / 1000),
          slug: options.worktreeSlug ?? options.name,
        });
        resolvedCwd = resolved.cwd;
        workTreeFencingToken = resolved.fencingToken;

        // K9: install per-session shim dir and prepend to PATH so destructive-command
        // wrappers fire in the spawned shell (PARALLEL-DEV-ISOLATION-SPEC.md, "Phase D").
        if (this.shimRoot) {
          shimDir = path.join(this.shimRoot, sessionId);
          this.installSessionShim(shimDir, resolved.fencingToken);
        }
      } catch (err: any) {
        if (err && err.code === 'LOCK_HELD') {
          throw new Error(`Cannot spawn session for ${topicRef(options.topicId)}: lock held by ${JSON.stringify(err.holder)}`);
        }
        throw err;
      }
    }

    // Build the CLI argv via the framework-aware headless-launch helper
    // so Codex agents (and future frameworks) spawn correctly through
    // this same path. The helper returns argv (binary + flags + prompt)
    // and env overrides (CLAUDECODE clear, etc.) — caller merges the
    // env overrides into the tmux -e block alongside the universal
    // INSTAR_* / DATABASE_URL clears.
    //
    // Framework resolution: the per-call options.framework wins, falling
    // back to the agent's configured sessions.framework and then to the
    // INSTAR_FRAMEWORK env. Defaults to claude-code for back-compat.
    const requestedHeadlessFramework = resolveInteractiveFramework({
      perCall: options.framework,
      // config.framework is the agent's resolved runtime framework
      // (derived at load from sessions.framework | enabledFrameworks[0]
      // | INSTAR_FRAMEWORK). Per-call wins, then config, then env.
      configFramework: this.config.framework,
      envFramework: frameworkFromEnv(),
    });
    // CLOSED-LANE FALLBACK (round-12 adversarial, grok-build spec §4.3 lane 3).
    // Making `resolveConfiguredFramework` finally return 'grok-build' fixed a
    // real defect (a Grok-primary agent silently ran Claude) and created a new
    // one: grok's HEADLESS builder refuses unconditionally until scratch-cwd
    // wiring lands, so that same agent's scheduled jobs, upgrade-notify and
    // pipe spawns would ALL throw. Pre-fix they ran mislabelled-but-working.
    //
    // Neither extreme is right: running Claude under a grok LABEL is the §2.0
    // impersonation, and failing every job is a worse outcome than the bug we
    // fixed. So fall back to a framework whose headless lane is OPEN and label
    // the session HONESTLY as that framework — fallback WITH disclosure, the
    // same shape §5.2 uses for an unlaunchable pin. Once the headless lane
    // opens this branch stops being reachable. <!-- tracked: CMT-1317 -->
    // Round-13 (adversarial): the first version hardcoded `claude-code` with no
    // availability check — on a Grok-primary agent that never enabled Claude it
    // would spawn a binary that may not exist. The fallback now picks a
    // framework that is ENABLED and whose binary is genuinely present, and when
    // there is no such framework it returns null so the lane's OWN refusal
    // stands (a legible `grok-headless-cwd-ungated` beats a mystery ENOENT).
    const fallbackFramework = resolveHeadlessFallbackFramework({
      requested: requestedHeadlessFramework,
      enabledFrameworks: this.config.enabledFrameworks,
      frameworkBinaryPaths: this.config.frameworkBinaryPaths,
      claudePath: this.config.claudePath,
      binaryExists: (candidatePath) => {
        try {
          return candidatePath.includes('/')
            ? fs.existsSync(candidatePath)
            : true; // a bare command name resolves through PATH at spawn time
        } catch {
          // @silent-fallback-ok — an unprobeable candidate is treated as
          // present; the spawn itself is the authority, and a probe error must
          // not silently narrow the fallback set.
          return true;
        }
      },
    });
    const preAgyFramework = fallbackFramework ?? requestedHeadlessFramework;
    // antigravity-cli quota-aware placement (lane 'job'): run on an admitted pool
    // account, or FAIL OVER to Claude/Codex when every Antigravity account is walled
    // or below its Gemini reserve. No enabled fallback ⇒ refuse by name.
    let agyPlacement: AgyPlacementDecision | null = null;
    /** D109: the other group's default model a walled unpinned job was re-admitted on. */
    let agyJobGroupSwitchModel: string | null = null;
    // D48: a withdrawn pinned model is detected BEFORE placement, so the job is admitted
    // against the default model's quota group, not the withdrawn model's.
    const agyJobPinned = preAgyFramework === ANTIGRAVITY_CLI_FRAMEWORK
      ? (options.model ?? resolveFrameworkModelDefault(ANTIGRAVITY_CLI_FRAMEWORK, this.frameworkDefaultModels()?.[ANTIGRAVITY_CLI_FRAMEWORK]) ?? null)
      : null;
    const agyJobWithdrawn = agyJobPinned && !AGY_TIER_WORDS.has(String(agyJobPinned).trim().toLowerCase())
      ? resolveAgySpawnModel(String(agyJobPinned), this.agyModelWithdrawnCheck).withdrawn
      : null;
    const agyJobPinKey = options.model ? `job:${options.name ?? 'unnamed'}` : 'config-default';
    // B3: with the placement resolver not wired (the boot window, or a wiring throw) an agy job
    // never launches ungated on the default home: it is deferred like a walled job (booked
    // missed; its catch-up policy runs it once the wiring lands).
    if (preAgyFramework === ANTIGRAVITY_CLI_FRAMEWORK && !this.antigravityPlacementResolver) {
      console.warn(`[SessionManager] antigravity job "${options.name}" deferred: ${AGY_GATES_NOT_READY} (the placement and spawn gates are not wired yet).`);
      throw new AgyJobWalledError(AGY_GATES_NOT_READY, null);
    }
    if (preAgyFramework === ANTIGRAVITY_CLI_FRAMEWORK && this.antigravityPlacementResolver) {
      // §2: awaited — the resolver runs the chosen-candidate identity check before launch.
      agyPlacement = await this.antigravityPlacementResolver('job', {
        // T3 (requests-C §5): a scheduled job is agent work, never a conversation.
        work: { kind: 'job' },
        model: agyJobWithdrawn ? null : (options.model ?? null),
        ...(typeof options.maxDurationMinutes === 'number' && options.maxDurationMinutes > 0
          ? { deadlineMs: options.maxDurationMinutes * 60_000 }
          : {}),
      });
      // D109: an UNPINNED job whose model group is walled on every account tries the
      // same engine's other model group before any cross-engine fallback.
      if (agyPlacement.kind === 'fallback' && !options.model) {
        const jobDefault = resolveFrameworkModelDefault(ANTIGRAVITY_CLI_FRAMEWORK, this.frameworkDefaultModels()?.[ANTIGRAVITY_CLI_FRAMEWORK]) ?? null;
        const alt = agyOtherGroupDefaultModel(agyJobWithdrawn ? null : jobDefault, agyModelSnapshot()?.ids ?? []);
        if (alt) {
          const altPlacement = await this.antigravityPlacementResolver('job', {
            work: { kind: 'job' },
            model: alt,
            ...(typeof options.maxDurationMinutes === 'number' && options.maxDurationMinutes > 0
              ? { deadlineMs: options.maxDurationMinutes * 60_000 }
              : {}),
          });
          if (altPlacement.kind === 'antigravity') {
            agyPlacement = altPlacement;
            agyJobGroupSwitchModel = alt;
            console.warn(`[SessionManager] antigravity job "${options.name}": its model group is walled on every account — running on ${alt} (D109).`);
          }
        }
      }
      if (agyPlacement.kind === 'fallback') {
        if (!agyPlacement.framework) {
          // D8: no explicitly enabled fallback. Not a failure and not a capacity retry:
          // the scheduler books the run missed and the job's catchUpPolicy decides.
          const retryAtMs = (agyPlacement as { earliestResetMs?: number | null }).earliestResetMs ?? null;
          throw new AgyJobWalledError(agyPlacement.reasons, retryAtMs);
        }
        console.warn(
          `[SessionManager] antigravity job "${options.name}" failed over to ${agyPlacement.framework}: ${agyPlacement.reasons}`,
        );
      }
    }
    const headlessFramework = agyPlacement?.kind === 'fallback' && agyPlacement.framework
      ? agyPlacement.framework
      : preAgyFramework;
    if (preAgyFramework !== requestedHeadlessFramework) {
      if (!this.closedHeadlessLaneDisclosed.has(requestedHeadlessFramework)) {
        this.closedHeadlessLaneDisclosed.add(requestedHeadlessFramework);
        console.warn(
          `[SessionManager] headless lane for "${requestedHeadlessFramework}" is not open yet — ` +
          `running this and subsequent headless spawns on "${headlessFramework}" and labelling them ` +
          `as such (never as ${requestedHeadlessFramework}). Interactive sessions are unaffected.`,
        );
      }
    } else if (headlessLaneIsClosed(requestedHeadlessFramework)
        && !this.closedHeadlessLaneDisclosed.has(`${requestedHeadlessFramework}:no-fallback`)) {
      this.closedHeadlessLaneDisclosed.add(`${requestedHeadlessFramework}:no-fallback`);
      console.warn(
        `[SessionManager] headless lane for "${requestedHeadlessFramework}" is not open yet and NO ` +
        `enabled framework with a present binary can take it — letting the lane's own refusal stand ` +
        `so the failure names itself. Enable a second framework to give jobs a working lane.`,
      );
    }
    // Shared impersonation fence (spec §2.0) — see resolveFrameworkBinaryPath.
    // This site was the THIRD resolution point and the one the fence had
    // MISSED (round-9 adversarial): a grok-labelled headless spawn resolved to
    // `claudePath`, i.e. the CLAUDE binary, and only an unrelated cwd gate
    // masked it.
    const headlessConfiguredBinary = resolveFrameworkBinaryPath({
      framework: headlessFramework,
      frameworkBinaryPaths: this.config.frameworkBinaryPaths,
      claudePath: this.config.claudePath,
      configuredFramework: this.config.framework,
    });
    if (!headlessConfiguredBinary) {
      throw new Error(`No binary path available for framework "${headlessFramework}"`);
    }
    // CMT-798: launch claude-code from its retained per-version copy.
    const headlessBinaryPath = this.resolveLaunchBinary(headlessFramework, headlessConfiguredBinary);

    // Codex rate-limit model-swap (dark by default): when the agent's main
    // codex model has exhausted its weekly window, launch on a configured
    // fallback model (separate quota bucket) instead of stalling. No-op +
    // zero disk I/O unless codex.rateLimitModelSwap is enabled. Best-effort.


    // grok headless bound: the lane is open, but NOT into an instar source
    // checkout (grok self-updates). Rationale + why a scratch cwd was rejected:
    // upgrades/side-effects/grok-build-framework-integration.md. The detector
    // FAILS CLOSED, so an ambiguous path refuses rather than proceeds.
    if (headlessFramework === 'grok-build' && isInstarSourceTree(resolvedCwd)) {
      throw new Error(
        'grok-headless-source-tree: refusing a grok-build headless job whose working ' +
          'directory is an instar source checkout — grok self-updates, and this is the ' +
          'case the headless bound exists for. Run this job on an agent whose project ' +
          'directory is its agent home, or use the confined one-shot reviewer lane.',
      );
    }

    // antigravity-cli headless jobs (antigravity-ai-pro-lane, parity scope): agy runs
    // with HOME = this agent's signed-in home. A home with no login is refused HERE,
    // by name — measured: agy without a login prints an OAuth URL and waits 60 s for
    // a pasted code, which in a headless job is a silent hang, not a failure.
    // Existence check only; the token is never read (Google terms clause 6).
    // D1: jobs run in the slot's WORK home (`<slot>/tools`, Instar's MCP servers).
    const agyJobHome = headlessFramework === ANTIGRAVITY_CLI_FRAMEWORK
      ? (agyPlacement?.kind === 'antigravity' && agyPlacement.configHome
        ? agyHomeForPurpose(agyPlacement.configHome, 'work')
        : resolveAgyHome(this.config.projectName, 1, 'work'))
      : null;
    if (agyJobHome && !agyHomeIsSignedIn(agyJobHome)) {
      if (agyPlacement?.kind === 'antigravity' && agyPlacement.accountId && agyPlacement.reservationId) {
        antigravityQuotaGate().release(agyPlacement.accountId, agyPlacement.reservationId, Date.now());
      }
      // Self-heal: the agent signs this work home in (browser hand-off), never an owner ask.
      try { this.agyWorkHomeSignInHandler?.(agyPlacement?.kind === 'antigravity' ? agyPlacement.accountId : null, agyJobHome); } catch { /* @silent-fallback-ok — the hook is a signal; the refusal stands */ }
      const err = new Error(
        `agy-not-signed-in: ${AGY_WORK_HOME_NOT_SIGNED_IN} — refusing an antigravity-cli headless job: the ` +
          'Antigravity work home has no login yet. The agent is signing it in; the job can run once it has.',
      ) as Error & { code?: string };
      err.code = AGY_WORK_HOME_NOT_SIGNED_IN;
      throw err;
    }
    if (agyJobHome) this.ensureAgyWorkHomeMcp(agyJobHome);
    // engine-guard-hooks-agy-gemini §2.3: the work home's pre-tool guard hook, written (and verified)
    // before the job starts; a refusal releases the quota reservation and fails the job by name.
    if (agyJobHome) {
      this.ensureEngineWorkHomeHooks(headlessFramework, agyJobHome, () => {
        if (agyPlacement?.kind === 'antigravity' && agyPlacement.accountId && agyPlacement.reservationId) {
          antigravityQuotaGate().release(agyPlacement.accountId, agyPlacement.reservationId, Date.now());
        }
      });
    }
    const agyJobLogFile = agyJobHome ? this.agyJobRunLog(agyJobHome, options.name) : undefined;
    // Precision (round 10): the job's 0600 prompt file lives under the slot's 0700
    // job-scratch folder; dirs of runs that are no longer live (SIGKILL, crash, a spawn
    // that failed after writing the prompt) are swept here before the new one is made.
    let agyJobScratchRoot: string | undefined;
    if (agyJobHome) {
      try {
        agyJobScratchRoot = ensureAgyJobScratchRoot(agyJobHome);
        const live = new Set([...this.agyJobRuns.values()].map((r) => path.dirname(r.outputFile)));
        sweepAgyJobScratch(agyJobScratchRoot, live);
      } catch (err) {
        // @silent-fallback-ok — the scratch dir then lives in the system temp dir (still 0700/0600); logged.
        console.warn(`[SessionManager] agy job scratch folder for ${agyJobHome}: ${err instanceof Error ? err.message : String(err)}`);
        agyJobScratchRoot = undefined;
      }
    }

    if (options.accountPin) {
      if (headlessFramework !== options.framework
        || (headlessFramework !== 'claude-code' && headlessFramework !== 'codex-cli')) {
        throw new Error(`account-pin-framework-unsupported: ${headlessFramework}`);
      }
      if (!path.isAbsolute(options.accountPin.configHome)) throw new Error('account-pin-config-home-invalid');
    }
    // Match interactive spawns: an explicit model (including a tier used by
    // internal judges) wins; otherwise honor the saved default for the actual
    // launch framework, after any closed-lane fallback.
    // An antigravity job that failed over drops its Gemini model id: the fallback
    // framework runs its own default model instead.
    const jobModel = agyPlacement?.kind === 'fallback' ? undefined : options.model;
    let requestedModel = jobModel ?? (options.codexLocalProvider ? undefined : resolveFrameworkModelDefault(
      headlessFramework, this.frameworkDefaultModels()?.[headlessFramework],
    ));
    // D15 (spawn-time half): a withdrawn agy model pin (the job's or the configured
    // default) runs on agy's own default model instead; booked, never a dead run.
    if (agyJobHome && agyJobWithdrawn) {
      const m = { withdrawn: agyJobWithdrawn };
      requestedModel = undefined;
      // Booked once per pin + model id (round 7), not on every run.
      if (this.agyNoticeOnce(agyWithdrawnNoticeKey(agyJobPinKey, m.withdrawn))) {
        console.warn(`[SessionManager] antigravity job "${options.name}": ${agyModelWithdrawnNotice(m.withdrawn)}`);
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.agyModelWithdrawn',
          primary: `Run the Antigravity job on its pinned model ${m.withdrawn}`,
          fallback: 'The job runs on Antigravity\'s default model',
          reason: `Why: agy no longer offers ${m.withdrawn}`,
          impact: `Job "${options.name}" uses the default model until its pin is changed`,
        });
      }
    }
    // D109: the job runs on the model it was admitted on.
    if (agyJobHome && agyJobGroupSwitchModel) requestedModel = agyJobGroupSwitchModel;
    const launchModel = await this.resolveCodexLaunchModel(headlessFramework, requestedModel, options.codexLocalProvider);




    // ── Headless-spawn reroute (june15-headless-spawn-reroute, PR2) ──
    // For claude-code ONLY, when subscriptionPath.mode is 'force' (or 'auto'
    // under SDK-pot pressure), reroute this `claude -p` one-shot onto the
    // interactive (subscription) lane so it stops billing the Agent SDK pot
    // after 2026-06-15. A control-flow fork, NOT a launch-spec swap (spec F3):
    // it delegates to the interactive delivery chain (ready-wait + inject) and
    // supplies its own completion sentinel + lifetime cap (the REPL never exits
    // on task success). Non-claude frameworks and 'off' fall straight through to
    // today's headless path, byte-for-byte.
    //
    // The cap + memory-pressure gate (spec O2/S1) is evaluated here: under
    // 'auto', an exceeded cap / elevated pressure DEGRADES to the headless lane
    // below (degradation-reported); under 'force' it REFUSES loudly (no headless
    // fallback — force guarantees zero `claude -p`). So this branch only commits
    // to the reroute when the gate passes; otherwise control falls through.
    if (options.confinement && (headlessFramework !== options.confinement.framework || headlessFramework !== 'claude-code')) {
      throw new Error(`confinement-unsupported-framework: ${headlessFramework}`);
    }
    if (options.confinedTools && options.requireToolConfinement && headlessFramework !== 'claude-code') {
      throw new Error(`confined-tools-unavailable: this job's tool list cannot be applied on ${headlessFramework}, so it was not started`);
    }
    // job-code-mode: a Code Mode job asks for the interactive lane itself, whatever the
    // subscription-path mode; the same capacity/memory gate below still decides.
    // A confined spawn starts the CLI from an emptied environment (applyClaudeConfinement), so the
    // switch could not reach it: such a job is recorded not-supported and keeps its usual lane.
    const codeModeWantsInteractive = interactiveLaunchRunsCodeMode(headlessFramework) && !options.confinement
      && clampCodeMode(options.codeMode).mode === 'on';
    const subscriptionReroute = await this.shouldRerouteToInteractive(headlessFramework);
    if (codeModeWantsInteractive || subscriptionReroute) {
      const gate = this.evaluateRerouteGate(options.name,
        options.jobSlug && options.triggeredBy?.startsWith('scheduler:') ? 'scheduled-job' : options.confinement ? 'confined' : 'ordinary',
        // job-code-mode: a Code Mode job asking for the lane on its own (no subscription-path
        // reroute in force) is not the June-15 reroute, so its refusal is reported as such.
        codeModeWantsInteractive && !subscriptionReroute ? 'code-mode' : 'subscription-path');
      if (gate.allow) {
        return await this.spawnReroutedInteractive({
          sessionId,
          tmuxSession,
          options,
          binaryPath: headlessBinaryPath,
          launchModel,
          resolvedCwd,
          workTreeFencingToken,
          shimDir,
          jobModeSkip,
          jobModeLaunch,
        });
      }
      // gate refused — 'force' already threw inside evaluateRerouteGate; only
      // 'auto' reaches here, having degradation-reported. Fall through to the
      // headless build below.
    }

    const usesClaudePool = headlessFramework === 'claude-code';
    const codexPlacementContext = {
      model: resolveModelForFramework(headlessFramework, launchModel ?? 'balanced'),
      routine: !options.jobSlug && !options.sessionId && !options.resumeSessionId && !options.codexAllowMcpTools,
    };
    const pinnedAccount = options.accountPin
      ? options.accountPin
      : usesClaudePool
        ? (this.poolAccountForSpawn({
            model: launchModel ?? null,
            modelSource: options.model ? 'explicit' : requestedModel ? 'config-default' : 'unknown',
            sessionName: tmuxSession,
          }) ?? null)
        : headlessFramework === 'codex-cli' && !options.codexLocalProvider
          ? this.codexHeadlessPlacement(codexPlacementContext)
          : null;
    const pinnedHome = pinnedAccount ? this.resolvePinnedSpawnHome(pinnedAccount) : undefined;
    if (usesClaudePool && options.freshThread) {
      options = await this.prepareThreadStart(options, pinnedHome ?? defaultClaudeConfigHome());
    }
    let headlessThreadline = this.planHeadlessThreadlineMcp(headlessFramework, headlessBinaryPath, options); // threadline-mcp-local-http D2/D3
    const headlessSpec = buildHeadlessLaunch(headlessFramework, {
      binaryPath: headlessBinaryPath,
      prompt: options.prompt,
      model: launchModel,
      ...(options.codexLocalProvider ? { codexLocalProvider: options.codexLocalProvider } : {}),
      // Per-agent codex threadline MCP override (ignored by non-codex builders).
      // Ensures a headless codex worker — notably a Threadline inbound-reply
      // spawn — uses THIS agent's threadline MCP, not whichever agent last won
      // the shared ~/.codex/config.toml.
      ...(this.config.codexThreadlineMcp ? { codexThreadlineMcp: this.config.codexThreadlineMcp } : {}),
      ...(headlessThreadline.transport === 'http' && headlessThreadline.codexArgs
        ? { codexThreadlineHttpArgs: headlessThreadline.codexArgs } : {}),
      // Reply spawns set this so the codex worker can call threadline_send;
      // jobs leave it unset and keep the workspace-write sandbox.
      ...(options.codexAllowMcpTools ? { codexAllowMcpTools: true } : {}),
      ...(options.ultracode ? { ultracode: true } : {}),
      ...(options.thinkingMode !== undefined ? { thinkingMode: options.thinkingMode } : {}),
      // Per-job advisor model (job-advisor-model): Claude Code only; others record not-supported.
      ...(options.advisorModel !== undefined ? { advisorModel: options.advisorModel } : {}),
      // Per-job Code Mode (job-code-mode): never starts headless; the builder records why.
      ...(options.codeMode !== undefined ? { codeMode: options.codeMode } : {}),
      // antigravity-cli: the signed-in home becomes the child's HOME (checked above),
      // and the run log goes to the slot's 0700 run-logs folder (D12).
      ...(agyJobHome && agyJobLogFile ? { agyLogFile: agyJobLogFile } : {}),
      ...(agyJobHome && agyJobScratchRoot ? { agyScratchRoot: agyJobScratchRoot } : {}),
      ...(agyJobHome ? { configHome: agyJobHome } : {}),
    });
    if (agyJobHome && isAgyJobWrapperScript(headlessSpec.argv[2]) && headlessSpec.argv[3]) {
      this.agyJobRuns.set(tmuxSession, {
        outputFile: agyJobOutputPath(headlessSpec.argv[3]),
        accountId: agyPlacement?.kind === 'antigravity' ? agyPlacement.accountId : null,
        reservationId: agyPlacement?.kind === 'antigravity' ? agyPlacement.reservationId : null,
        model: agyJobGroupSwitchModel ?? options.model ?? null,
        ...(agyJobLogFile ? { logFile: agyJobLogFile } : {}),
        home: agyJobHome,
      });
    }
    if (agyJobHome) {
      // HOME is the agy home for the whole job, so anything the job runs that reads
      // `~` sees that home. Keep git's identity and give scripts the real home by name.
      const realHome = os.homedir();
      headlessSpec.envOverrides.INSTAR_USER_HOME = realHome;
      if (fs.existsSync(path.join(realHome, '.gitconfig'))) {
        headlessSpec.envOverrides.GIT_CONFIG_GLOBAL = path.join(realHome, '.gitconfig');
      }
    }
    const headlessLaunchCapture: { launch?: JobRunLaunch } = {};

    // Extra claude-code headless flags, spliced before the `-p` prompt positional
    // (argv structure: [binary, --dangerously-skip-permissions, (--model X)?, -p,
    // prompt]). Currently Claude-only — Codex has no `--allowedTools`/MCP-config
    // CLI equivalent (it uses sandbox modes via the headless builder), so the
    // helper returns [] for Codex and the splice is skipped:
    //  - `--allowedTools <list>` — per-job tool-scope allowlist (INSTAR-JOBS-AS-
    //    AGENTMD §5).
    //  - `--strict-mcp-config --mcp-config {}` — no-project-MCP spawn for headless
    //    one-shot sessions that would otherwise hang on auth-required remote MCP
    //    boot (the mentor autonomous-fix loop). See claudeHeadlessExtraFlags.
    const extraClaudeFlags = claudeHeadlessExtraFlags({
      framework: headlessFramework,
      allowedTools: options.allowedTools,
      disableProjectMcp: options.disableProjectMcp || Boolean(options.confinement),
      ...(options.confinement ? { confinementSettingsPath: options.confinement.settingsPath } : {}),
      ...(jobModeLaunch ? { jobMode: jobModeLaunch } : {}),
    });
    if (options.confinement && !extraClaudeFlags.includes('--settings')) {
      throw new Error('confinement-adapter-missing: the --settings flag was not applied');
    }
    if (extraClaudeFlags.length > 0) {
      const dashPIndex = headlessSpec.argv.indexOf('-p');
      if (dashPIndex > 0) {
        headlessSpec.argv.splice(dashPIndex, 0, ...extraClaudeFlags);
      }
    }
    if (options.confinedTools && headlessFramework === 'claude-code') {
      applyClaudeToolConfinement(headlessSpec.argv, options.confinedTools);
    }
    // Claude Code HTTP wiring: one per-spawn `--mcp-config` (non-strict) naming the
    // stable per-agent file; its same-named `threadline` entry replaces the global stdio one.
    if (headlessFramework === 'claude-code' && headlessThreadline.transport === 'http' && headlessThreadline.claudeConfigPath) {
      const dashPIndex = headlessSpec.argv.indexOf('-p');
      if (dashPIndex > 0) {
        headlessSpec.argv.splice(dashPIndex, 0, '--mcp-config', headlessThreadline.claudeConfigPath);
      } else {
        // No `-p` to anchor on: the HTTP entry was not inserted, so the session
        // runs the stdio helper — record it as that, never as 'http'.
        headlessThreadline = { transport: 'stdio', reason: 'mcp-config-not-inserted', secretEnvFlags: headlessThreadline.secretEnvFlags };
      }
    }

    // Threadline A2A continuity (claude-code HEADLESS only): set/resume the
    // conversation id so follow-up messages on the same thread land in a warm
    // session with the full prior transcript instead of cold-spawning.
    // Spliced before the `-p` positional, mirroring extraClaudeFlags exactly.
    // Mutually exclusive: `sessionId` (--session-id) wins over `resumeSessionId`
    // (--resume). Only emitted for claude-code and only when provided, so every
    // existing spawn (jobs, topic sessions, codex) is byte-for-byte unaffected.
    if (headlessFramework === 'claude-code') {
      const continuityFlags: string[] = options.sessionId
        ? ['--session-id', options.sessionId]
        : isSafeSessionRef(options.resumeSessionId)
          ? ['--resume', options.resumeSessionId]
          : [];
      if (continuityFlags.length > 0) {
        const dashPIndex = headlessSpec.argv.indexOf('-p');
        if (dashPIndex > 0) {
          headlessSpec.argv.splice(dashPIndex, 0, ...continuityFlags);
        }
      }
    }
    // EVO-008 §4: re-check the WHOLE confinement contract on the final argv; only then may
    // the session record carry `confinedTools` (the scheduler reads it as the proof).
    const headlessConfined = options.confinedTools && headlessFramework === 'claude-code'
      ? (assertClaudeConfinementContract(headlessSpec.argv, options.confinedTools), [...options.confinedTools])
      : undefined;

    // K9: build PATH env with shim prepended (when shim was installed)
    const inheritedPath = process.env.PATH ?? '';
    const shimmedPath = shimDir ? `${shimDir}:${inheritedPath}` : inheritedPath;

    // Merge the framework-specific env overrides into the tmux -e block.
    // Anthropic-only env vars (CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY,
    // ANTHROPIC_BASE_URL) only apply when the framework is claude-code;
    // for Codex, the env-allowlist enforcement happens inside Codex CLI's
    // process tree via Spec 12 Rule 1a, not via tmux -e flags (which
    // would be unscrubbed parent inheritance).
    // Subscription-pool pinning (Subscription & Auth Standard): launch this
    // claude-code session under a chosen pool account's config home and tag it,
    // so auto-swap can move it when that account walls. No-op unless the resolver
    // is wired (pinSessionsToPool enabled) and returns an account.
    if (pinnedAccount && pinnedHome !== undefined) {
      if (headlessFramework === 'codex-cli') {
        headlessSpec.envOverrides.CODEX_HOME = pinnedHome;
        if ('validUntil' in pinnedAccount) {
          this.applyLeasedCodexLaunchSettings(headlessSpec.argv, headlessSpec.envOverrides);
        }
      } else {
        headlessSpec.envOverrides.CLAUDE_CONFIG_DIR = pinnedHome;
        this.ensurePinnedHomeInteractiveReady(pinnedHome, 'headless pin');
      }
    }
    assertBrowserMcpProfilesSafe(resolvedCwd, headlessFramework, this.originConfigHome(headlessFramework, headlessSpec.envOverrides), this.config.projectDir);
    recordOwnFolderTrust(headlessFramework, headlessSpec.envOverrides, resolvedCwd, this.config.projectDir);
    const frameworkEnvFlags: string[] = [];
    for (const [k, v] of Object.entries(headlessSpec.envOverrides)) {
      frameworkEnvFlags.push('-e', `${k}=${v}`);
    }
    // §2.10 provenance: the env block and its record come from the same decision. A start without the
    // agent's authority (omitAuthEnv) keeps the stored sign-in: its credential variables are blanked below.
    const headlessSignIn = headlessFramework === 'claude-code'
      ? this.claudeSignIn(options.omitAuthEnv ? null : pinnedAccount?.accountId) : null;
    const anthropicEnvFlags: string[] = headlessSignIn?.env ?? [];

    if (!options.omitAuthEnv) this.linkAgentOwnedMemory(headlessFramework, headlessSpec.envOverrides, resolvedCwd);
    const originEnvFlags = options.omitAuthEnv ? ORIGIN_OMITTED_FLAGS : await this.originTokenEnvFlags({
      sessionId, harnessId: headlessFramework, projectDir: resolvedCwd,
      configuredModel: resolveModelForFramework(headlessFramework, launchModel) ?? launchModel,
      configHome: this.originConfigHome(headlessFramework, headlessSpec.envOverrides),
    });
    // omitAuthEnv: blank every credential-shaped variable the tmux server could hand down.
    const omitAuthEnvFlags: string[] = [];
    if (options.omitAuthEnv) {
      for (const key of Object.keys(process.env).sort()) {
        if (isCredentialEnvName(key) && key !== 'CLAUDE_CONFIG_DIR') omitAuthEnvFlags.push('-e', `${key}=`);
      }
      omitAuthEnvFlags.push('-e', 'GH_TOKEN=', '-e', 'GITHUB_TOKEN=', '-e', 'INSTAR_BIND_TOKEN=', '-e', 'INSTAR_FENCING_TOKEN=');
    }
    if (options.confinement) {
      // Claude Code's own shell bookkeeping and its default writable temp follow CLAUDE_CODE_TMPDIR:
      // the attempt's temp directory, never the shared system temp.
      omitAuthEnvFlags.push(...applyClaudeConfinement(headlessSpec.argv, options.confinement, { sessionId, tmuxSession, machineId: this.telemetryMachineId() },
        headlessSpec.envOverrides.CLAUDE_CONFIG_DIR ?? process.env.CLAUDE_CONFIG_DIR));
    }
    let headlessStdinPrompt: { argv: string[]; promptFile: string } | null = null;
    try {
      // Origin-token preparation above can await. Recheck the LIVE policy/account/home
      // after it, immediately before the synchronous launch; a queued choice is not authority.
      if (pinnedAccount && 'validUntil' in pinnedAccount) {
        this.assertCodexLaunchLease(pinnedAccount, headlessSpec.envOverrides.CODEX_HOME, codexPlacementContext);
      }
      // §B in-flight marker: this spawn is EXCLUDED from §A async conversion
      // (its synchronous timing is part of the spawn contract) but still funnels
      // through withSyncOp so a drift during the blocking spawn is classed as an
      // event-loop BLOCK, not sleep.
      // CMT-169: on the FINAL argv (after every flag insertion), move the prompt to stdin for the
      // frameworks that read it there, so it is not in the pane process's argv for the whole job.
      headlessStdinPrompt = moveHeadlessPromptToStdin(headlessFramework, headlessSpec.argv, options.prompt);
      this.ensureCleanTmuxServer(); // CMT-169: the server must not start from this secret-bearing argv
      this.runBoundedNewSession(this.captureLaunchRecord(headlessLaunchCapture, headlessBinaryPath, headlessSpec, options.thinkingMode, [
        'new-session', '-d',
        '-s', tmuxSession,
        '-c', resolvedCwd,
        ...frameworkEnvFlags,
        // Opt-in: raise Claude Code's own retry count so it rides out transient
        // throttle/overload longer before surfacing to the RateLimitSentinel.
        ...(this.config.claudeCodeMaxRetries != null
          ? ['-e', `CLAUDE_CODE_MAX_RETRIES=${this.config.claudeCodeMaxRetries}`]
          : []),
        '-e', `INSTAR_SESSION_ID=${sessionId}`,
        ...originEnvFlags, // Expose instar session ID to hook events
        '-e', `INSTAR_SESSION_NAME=${tmuxSession}`, // Threadline binding: attributes a relay-send to its origin session
        ...this.telemetryIdentityEnvFlags(options.topicId), // skill-learning slice 0: INSTAR_MACHINE_ID / INSTAR_TOPIC_ID
        '-e', `INSTAR_SERVER_URL=http://localhost:${this.config.port}`,
        '-e', `INSTAR_AUTH_TOKEN=${options.omitAuthEnv ? '' : this.config.authToken}`,
        ...this.memorySystemEnvFlags(),
        ...headlessThreadline.secretEnvFlags, // threadline-mcp-local-http D2 (flag on only; blank when stripped)
        // Long waits (threadline-mcp-local-http "Bounds", deadline 5): the client
        // outlasts the 300 s reply wait on every claude-code spawn, stdio and HTTP alike.
        ...(headlessFramework === 'claude-code' ? CLAUDE_MCP_TOOL_TIMEOUT_ENV_FLAGS : []),
        '-e', `INSTAR_AGENT_ID=${this.config.projectName}`,
        // The agent HOME (the `.instar` PARENT), distinct from CLAUDE_PROJECT_DIR.
        // A worktree session's project dir has no `.instar/config.json` and no
        // `.instar/state/`, so any hook that resolved those from the project dir
        // silently no-opped for exactly the sessions doing mutating work. Hooks
        // resolve agent-scoped files as `<INSTAR_AGENT_HOME>/.instar/...` — the
        // `.instar` segment is part of every such path, never implied.
        '-e', `INSTAR_AGENT_HOME=${this.config.projectDir}`,
        // durable-conversation-identity §7: per-session bind token scoping
        // durable-state opens to this spawn's bootstrap conversation set.
        ...(options.omitAuthEnv ? [] : this.bindTokenEnvFlags(
          tmuxSession,
          options.bootstrapConversationIds ??
            (typeof options.topicId === 'number' ? [options.topicId] : []),
        )),
        // Structural message-kind stamping (outbound-jargon-filepath-gap §2.1):
        // a job-spawned session is marked 'automated' in its ENVIRONMENT, so
        // telegram-reply.sh forwards the kind regardless of what the model
        // does. Interactive (jobSlug-less) spawns get NONE of these → 'reply'.
        ...(options.jobSlug
          ? [
              '-e', 'INSTAR_MESSAGE_KIND=automated',
              '-e', `INSTAR_JOB_SLUG=${options.jobSlug}`,
              ...this.jobFailureFileEnvFlags(tmuxSession),
              '-e', 'INSTAR_SENDER_CLASS=llm-session',
              // Test-runner bound (test-runner-concurrency-bound §2.6): a
              // server-launched job session is BACKGROUND class — test suites
              // it runs get the short fail-loud acquire budget, never the long
              // interactive one. Derived from the launch site, never from
              // user input. Interactive (jobSlug-less) spawns get NONE.
              '-e', 'INSTAR_HOST_TEST_RUN_CLASS=background',
            ]
          : []),
        ...(options.omitAuthEnv ? [] : this.ghTokenEnvFlags()), // P3b: per-agent vault GitHub token (empty when no vault token)
        ...(workTreeFencingToken ? ['-e', `INSTAR_FENCING_TOKEN=${workTreeFencingToken}`] : []),
        ...(workTreeFencingToken ? ['-e', `INSTAR_WORKTREE_PATH=${resolvedCwd}`] : []),
        ...(shimDir ? ['-e', `PATH=${shimmedPath}`, '-e', `BASH_ENV=${path.join(shimDir, '.shellrc')}`] : []),
        ...anthropicEnvFlags,
        // Isolate database credentials — spawned sessions must never inherit production
        // database URLs from the parent shell. This prevents accidental schema changes
        // or data operations against the wrong database. (Learned from Portal incident 2026-02-22)
        '-e', 'DATABASE_URL=',
        '-e', 'DIRECT_DATABASE_URL=',
        ...paidSessionKeyTmuxArgs(),
        '-e', 'DATABASE_URL_PROD=',
        '-e', 'DATABASE_URL_DEV=',
        '-e', 'DATABASE_URL_TEST=',
        ...omitAuthEnvFlags,
        // After the blanking: the narrow memory-session token is the session's only credential.
        ...(options.memorySessionToken ? ['-e', `INSTAR_AUTH_TOKEN=${options.memorySessionToken}`] : []),
        ...(headlessStdinPrompt?.argv ?? headlessSpec.argv),
      ], options.advisorModel, options.codeMode), tmuxSession, sessionId);

      // Increase tmux scrollback buffer for dashboard history support
      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, [
          'set-option', '-t', `=${tmuxSession}:`, 'history-limit', '50000',
        ], { encoding: 'utf-8', timeout: 5000 }));
      } catch {
        // @silent-fallback-ok — history-limit is a nice-to-have
      }
    } catch (err) {
      this.revokeOriginSession(sessionId);
      // The wrapper never ran, so the prompt file it would have deleted is still there.
      if (headlessStdinPrompt) {
        try { SafeFsExecutor.safeRmSync(path.dirname(headlessStdinPrompt.promptFile), { recursive: true, force: true, operation: 'src/core/SessionManager.ts:headless-stdin-prompt-cleanup' }); } catch { /* @silent-fallback-ok: a leftover 0600 file in a private temp dir */ }
      }
      if ((err as { code?: string } | null)?.code === 'codex-accounts-walled') throw err;
      throw new Error(`Failed to create tmux session: ${this.originSpawnError(err)}`);
    }

    const session: Session = {
      id: sessionId,
      name: options.name,
      status: 'running',
      jobSlug: options.jobSlug,
      tmuxSession,
      startedAt: new Date().toISOString(),
      triggeredBy: options.triggeredBy,
      // Record the framework-RESOLVED launch model, not the raw tier alias. A Codex
      // agent's session must show its real gpt-5.x model on the dashboard, not
      // the Claude tier nickname (haiku/sonnet) the caller passed. The launch
      // model may also reflect a rate-limit swap. + carry the framework so the
      // dashboard can render engine-aware.
      model: resolveModelForFramework(headlessFramework, launchModel) ?? launchModel,
      framework: headlessFramework,
      prompt: options.prompt,
      // The spawn tree (a topic worktree, when one was resolved). Server-restart re-enrollment reads
      // it as the origin binding's projectDir; without it the transcript folder was looked up under
      // the agent home and never found ("source-unreadable").
      cwd: resolvedCwd,
      maxDurationMinutes: options.maxDurationMinutes,
      // Subscription-pool pinning: tag the session with the account it launched
      // under, so auto-swap can move it when that account hits a quota wall.
      ...(pinnedAccount ? { subscriptionAccountId: pinnedAccount.accountId } : {}),
      // antigravity-cli: the pool account the job was placed on (Helper 4 placement).
      ...(!pinnedAccount && agyJobHome && agyPlacement?.kind === 'antigravity' && agyPlacement.accountId
        ? { subscriptionAccountId: agyPlacement.accountId }
        : {}),
      ...(options.designRouting ?? {}),
      // §2.10 credential provenance — derived from the SAME predicate as the env block.
      ...(headlessSignIn ? { credentialSource: headlessSignIn.source } : {}),
      // Positive-lane observability (june15-headless-spawn-reroute O4): always
      // populated now, so the soak's "zero headless under force" criterion is
      // machine-checkable from GET /sessions. completionMode stays 'exit' (the
      // headless one-shot signals completion by process exit — today's behavior).
      launchLane: 'headless',
      completionMode: 'exit',
      // job-launch-intent-record §3: captured from the final tmux argv/env just before the spawn.
      ...(headlessLaunchCapture.launch ? { launch: headlessLaunchCapture.launch } : {}),
      ...(options.jobMode ? { jobMode: this.jobModeRecord(options.jobMode, jobModeSkip, jobModeLaunch, headlessSpec) } : {}),
      // EVO-008: set ONLY after the final argv passed the confinement contract check.
      ...(headlessConfined ? { confinedTools: headlessConfined } : {}),
      ...(options.confinement ? { confinedConfigHome: headlessSpec.envOverrides.CLAUDE_CONFIG_DIR ?? defaultClaudeConfigHome() } : {}),
      ...this.threadlineTransportTag(headlessThreadline),
    };

    try {
      this.state.saveSession(session);
    } catch (err) {
      // The headless launch argv already carried the prompt into a successfully
      // created tmux session. A persistence failure here is therefore
      // post-delivery bookkeeping, not a spawn failure. Rejecting would invite
      // the caller to redrive the same payload into a second live session.
      const reason = err instanceof Error ? err.message : String(err);
      const identifiedReason =
        `Session "${tmuxSession}" (${sessionId}) state persistence failed: ${reason}`;
      console.error(
        `[SessionManager] Session "${tmuxSession}" is live and the prompt was delivered, ` +
        `but session bookkeeping failed: ${reason}`,
      );
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.spawnSession.persistDeliveredSession',
        primary: 'Persist the already-delivered headless session record',
        fallback: 'Return the live session without converting delivery into a false spawn failure',
        reason: identifiedReason,
        impact:
          `The caller will not duplicate the delivered prompt, but untracked tmux session ` +
          `"${tmuxSession}" (${sessionId}) is outside normal monitoring and automatic reaping ` +
          `and may survive restart until manually cleaned up`,
      });
    }
    this.retainFailedExitStatus(tmuxSession);
    return session;
  }

  /**
   * Pre-spawn cap + memory-pressure gate for the reroute (june15-headless-spawn-
   * reroute PR2, findings O2/S1). Decides whether a rerouted-interactive spawn
   * may proceed:
   *  - cap reached (>= subscriptionPath.maxRerouted) OR host memory pressure
   *    elevated ('high'/'critical') → REFUSE.
   *  - under 'force': a refusal THROWS loudly (force guarantees zero `claude -p`,
   *    so there is no headless fallback) — and degradation-reports first.
   *  - under 'auto': a refusal returns `{ allow: false }` after degradation-
   *    reporting, so spawnSession falls through to the headless lane (the SDK
   *    pot still works; the host stays healthy).
   * Returns `{ allow: true }` when the reroute may proceed.
   */
  /**
   * Would a confined claude-code spawn be REFUSED for reroute capacity right now? Only `force`
   * refuses (under `auto` a full lane degrades to headless; under `off` nothing reroutes). Same
   * counters as `evaluateRerouteGate`. Read by the feedback executor's admission so it claims
   * nothing while the lane is full (docs/specs/confined-spawn-subscription-reroute.md, Cap contention).
   */
  confinedRerouteCapacity(): 'available' | 'saturated' | 'not-rerouted' {
    const pressure = this.currentMemoryPressure();
    const running = this.listRunningSessions();
    // Feedback canaries/builds are not scheduler-proven spawns. The early check
    // must use their actual gate, not the scheduler's reserved global slot.
    if (running.length + this.pendingHeadlessSpawns >= this.config.maxSessions) return 'saturated';
    if ((this.config.subscriptionPathMode ?? 'off') !== 'force') return 'not-rerouted';
    return this.countReroutedInteractiveSessions() >= this.rerouteAdmissionCap('confined')
      || pressure === 'high' || pressure === 'critical' ? 'saturated' : 'available';
  }

  /**
   * How many rerouted sessions may be live when a spawn of this kind is admitted. Ordinary spawns
   * (conversations, builders, A2A) leave the last slot for a scheduler job and, from four slots
   * up, the one before it for a confined feedback-executor spawn while a live executor asks for it
   * (`setConfinedRerouteReserve`); so neither can be held at zero
   * by ordinary traffic (2026-11-12: builders held every ordinary slot for hours and the executor
   * started nothing). A confined spawn keeps the scheduler's slot. A small host reserves less: a
   * one-slot host reserves nothing, and below four slots only the scheduler's slot is kept.
   */
  private rerouteAdmissionCap(kind: 'scheduled-job' | 'confined' | 'ordinary'): number {
    const maxRerouted = this.config.subscriptionMaxRerouted ?? 3;
    if (kind === 'scheduled-job' || maxRerouted <= 1) return maxRerouted;
    if (kind === 'confined') return maxRerouted - 1;
    return maxRerouted >= 4 && this.confinedRerouteReserve() ? maxRerouted - 2 : maxRerouted - 1;
  }

  /**
   * Whether ordinary spawns keep a slot free for confined spawns. Off until a live feedback executor
   * turns it on (`setConfinedRerouteReserve`), so an agent that runs no executor keeps every
   * ordinary slot it had.
   */
  private confinedRerouteReserve: () => boolean = () => false;

  /** The feedback executor's wiring: reserve a slot only while it is enabled and live. */
  setConfinedRerouteReserve(active: () => boolean): void {
    this.confinedRerouteReserve = () => { try { return active() === true; } catch { return false; } }; // @silent-fallback-ok: an unreadable switch reserves nothing (the pre-reserve behaviour)
  }

  private evaluateRerouteGate(
    spawnName: string,
    kind: 'scheduled-job' | 'confined' | 'ordinary' = 'ordinary',
    requester: 'subscription-path' | 'code-mode' = 'subscription-path',
  ): { allow: boolean } {
    const mode = this.config.subscriptionPathMode ?? 'off';
    const reroutedCount = this.countReroutedInteractiveSessions();
    const pressure = this.currentMemoryPressure();
    const pressureElevated = pressure === 'high' || pressure === 'critical';
    // Keep one of the existing memory-bounded slots for scheduled jobs when
    // conversations would otherwise fill the entire lane. A one-slot host
    // cannot reserve without blocking all conversations, so retain its cap.
    const admissionCap = this.rerouteAdmissionCap(kind);
    if (reroutedCount < admissionCap && !pressureElevated) {
      return { allow: true };
    }
    const why = reroutedCount >= admissionCap
      ? `rerouted-session cap reached (${reroutedCount}/${admissionCap})`
      : `host memory pressure is ${pressure} (${this.memoryPressureEvidence()})`;
    if (requester === 'code-mode') {
      // job-code-mode: the job runs headless without Code Mode this time (its launch record says
      // `headless-lane`). Internal only, and NOT counted toward the F6 "reroute is dead" alarm:
      // no subscription-path reroute was in force, so there is nothing to be dead.
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.codeModeJobLane',
        primary: 'run a Code Mode job on the interactive job lane',
        fallback: 'ran headless without Code Mode',
        reason: `Interactive lane unavailable: ${why}`,
        impact: `Job "${spawnName}" ran without Code Mode this time`,
        internalOnly: true,
      });
      return { allow: false };
    }
    if (mode === 'force') {
      // Loud refusal — force-mode has no headless fallback. Report AND throw.
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.spawnReroutedInteractive',
        primary: 'reroute claude-code one-shot onto the interactive subscription lane',
        fallback: 'spawn REFUSED (force-mode has no headless fallback)',
        reason: `Cannot reroute: ${why}`,
        impact: `Spawn "${spawnName}" waited for capacity; the caller owns its retry`,
        internalOnly: true,
      });
      throw new RerouteRefusedError(why);
    }
    // 'auto' — degrade to the headless lane (host stays healthy). Caller falls
    // through to the headless build.
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.spawnReroutedInteractive',
      primary: 'reroute claude-code one-shot onto the interactive subscription lane',
      fallback: 'fell back to the headless (claude -p) lane',
      reason: `Cannot reroute: ${why}`,
      impact: `Job/A2A spawn "${spawnName}" ran headless this time to avoid host pressure`,
    });
    this.recordRerouteFallback(why);
    return { allow: false };
  }

  /**
   * F6 recurrence cap (spec "Structural guards" + Distrust Temporary
   * Success): the auto-mode headless fallback is self-healing — a reroute
   * that's BROKEN (cap stuck, pressure stuck high, continuity gap) would
   * silently fall back on EVERY spawn and look fine forever while the entire
   * June-15 reroute is dead. Count fallbacks in a rolling window; past the
   * cap, raise ONE escalated degradation event per window saying "dead, not
   * transiently degraded".
   */
  private rerouteFallbackTimes: number[] = [];
  private rerouteFallbackEscalatedAt = 0;
  private recordRerouteFallback(why: string): void {
    const WINDOW_MS = 30 * 60_000;
    const CAP = 5;
    const now = Date.now();
    this.rerouteFallbackTimes = this.rerouteFallbackTimes.filter((t) => now - t < WINDOW_MS);
    this.rerouteFallbackTimes.push(now);
    if (
      this.rerouteFallbackTimes.length > CAP &&
      now - this.rerouteFallbackEscalatedAt >= WINDOW_MS
    ) {
      this.rerouteFallbackEscalatedAt = now;
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.rerouteFallbackRecurrence',
        primary: 'subscription-path reroute serving job/A2A spawns (mode auto)',
        fallback: `headless fallback recurred ${this.rerouteFallbackTimes.length}× in 30min — the reroute is effectively DEAD, not transiently degraded`,
        reason: `latest: ${why}`,
        impact: 'Every job/A2A spawn is back on the SDK-pot claude -p lane; post-June-15 this drains the pot with no reroute. Investigate the cap/pressure/continuity cause.',
      });
    }
  }

  /**
   * Spawn a claude-code job/A2A one-shot rerouted onto the interactive
   * (subscription) lane (june15-headless-spawn-reroute, PR2 "The core switch").
   *
   * This is the control-flow fork from spawnSession's headless branch. It:
   *  - builds an INTERACTIVE claude launch (no `-p`; the REPL opens and waits)
   *    via buildInteractiveLaunch, carrying the resolved model + the A2A
   *    `--session-id`/`--resume` continuity flag through unchanged;
   *  - splices the SAME `claudeHeadlessExtraFlags` (--allowedTools,
   *    --strict-mcp-config --mcp-config {}) the headless path uses — both are
   *    valid INTERACTIVE flags and the gate is framework-only, so the load-
   *    bearing no-project-MCP boot (avoids the ~4.5-min OAuth-remote-MCP hang)
   *    is preserved (spec F4/S3);
   *  - creates the tmux session with the same env isolation as the headless
   *    block PLUS `-x 200 -y 50` (prompt detection is tuned for the wide pane,
   *    spec F6);
   *  - enforces the memory-pressure + concurrency cap gate BEFORE rerouting
   *    (spec O2/S1): under 'auto', exceeding either falls back to the headless
   *    lane (degradation-reported); under 'force' the spawn is refused loudly;
   *  - appends a deterministic completion sentinel to the prompt and stamps the
   *    session with completionMode='pattern' + the per-session pattern + a hard
   *    maxLifetimeMinutes, so the monitor loop can reap a never-exiting REPL on
   *    sentinel-match or lifetime-expiry (spec O1, "the crux");
   *  - fires the ready-wait + inject ASYNCHRONOUSLY (does NOT block the return —
   *    callers expect the Session back promptly), reusing the same
   *    waitForClaudeReadyWithRetry + injectMessage machinery handleReadyAndInject
   *    uses.
   */
  private async spawnReroutedInteractive(args: {
    sessionId: string;
    tmuxSession: string;
    options: Parameters<SessionManager['spawnSession']>[0];
    binaryPath: string;
    launchModel: string | undefined;
    resolvedCwd: string;
    workTreeFencingToken: string | null;
    shimDir: string | null;
    jobModeSkip: string | null;
    jobModeLaunch: { agentHome: string; text: string; sessionId: string } | undefined;
  }): Promise<Session> {
    const { sessionId, tmuxSession, binaryPath, launchModel, resolvedCwd, workTreeFencingToken, shimDir } = args;
    let options = args.options;
    // Subscription-pool pinning (Subscription & Auth Standard): this lane is
    // always claude-code, so launch under the chosen pool account's config home
    // and tag the session. No-op unless the resolver is wired + returns an account.
    // An explicit account pin (spec skill-driven-signin-repair) always wins over the resolver.
    const pinnedAccount = options.accountPin ?? this.poolAccountForSpawn({
      model: launchModel ?? null,
      modelSource: options.model ? 'explicit' : launchModel ? 'config-default' : 'unknown',
      sessionName: tmuxSession,
    }) ?? null;
    const pinnedHome = pinnedAccount ? this.resolvePinnedSpawnHome(pinnedAccount) : undefined;
    if (options.freshThread) {
      options = await this.prepareThreadStart(options, pinnedHome ?? defaultClaudeConfigHome());
    }
    // A caller-pinned or resumed Claude session id already owns --session-id; job-mode is skipped then.
    const jobModeSkip = args.jobModeLaunch && (options.sessionId || options.resumeSessionId) ? 'session-id-pinned' : args.jobModeSkip;
    const jobModeLaunch = jobModeSkip ? undefined : args.jobModeLaunch;
    const lifetimeMinutes = this.config.subscriptionReroutedLifetimeMinutes ?? 45;
    // job-code-mode: this launch switches Code Mode on, so its login's consent must be answered.
    const codeModeOn = clampCodeMode(options.codeMode).mode === 'on' && !options.confinement;

    // ── Completion sentinel (spec O1, "the crux") ──
    // An interactive REPL never exits on task success, and the default
    // completionPatterns are session-DEATH phrases. So we instruct the model to
    // print a deterministic, per-session sentinel as its FINAL line, and teach
    // the monitor loop to reap on that (completionMode='pattern'). The sentinel
    // is keyed on the session id suffix so two concurrent rerouted sessions
    // can't false-trigger each other.
    const sentinel = `INSTAR_JOB_COMPLETE_${sessionId.slice(-8)}`;
    // ── The sentinel must NOT appear literally in the prompt (2026-08-20) ──
    // The prompt is INJECTED into the REPL, so every character of it is echoed
    // onto the pane the monitor scans. Emitting the assembled sentinel inside
    // the instruction made the pane satisfy `detectSessionCompletion` from the
    // moment the prompt rendered: the monitor read its own instruction back and
    // reaped the session as SUCCESS on its first look after the 15s grace.
    // Measured on a live 3-machine fleet: 31/31 rerouted sessions killed at
    // 15-41s, ALL recorded `completed`, incl. 25 scheduled jobs reporting
    // "success, 0 failures" while doing ~16s of work each.
    // Fix: hand the model the two halves and have it join them. The assembled
    // literal then exists ONLY when the model actually prints it. If the model
    // mis-joins, the session is NOT detected and falls through to the hard
    // lifetime cap — recorded as a timeout, i.e. the SAFE direction (a loud
    // non-completion) rather than a silent false success.
    const sentinelPrefix = 'INSTAR_JOB_COMPLETE';
    const sentinelSuffix = sessionId.slice(-8);
    const promptWithSentinel = `${withClaudeUltracodePrompt(options.prompt, options.ultracode)}\n\nWhen you have fully completed this task, your FINAL line must be a completion marker assembled from these three pieces joined together with no spaces and nothing else on the line:\n  piece 1: ${sentinelPrefix}\n  piece 2: _\n  piece 3: ${sentinelSuffix}\nWrite the assembled marker ONLY on that final line — never earlier in your output, and never quote it back while describing what you are doing.`;

    // ── Build the INTERACTIVE launch (no `-p`) ──
    // Carry the resolved model + the A2A continuity flag through. sessionId
    // (--session-id) pins the transcript at the caller-chosen uuid so A2A
    // `--resume` keeps working (spec "A2A cold spawns"); resumeSessionId
    // (--resume) reloads a prior transcript. Mirrors the headless precedence
    // (sessionId wins).
    const launchSpec = buildInteractiveLaunch('claude-code', {
      binaryPath,
      ...(launchModel ? { defaultModel: launchModel } : {}),
      ...(options.sessionId ? { sessionId: options.sessionId } : {}),
      ...(!options.sessionId && options.resumeSessionId ? { resumeSessionId: options.resumeSessionId } : {}),
      // Per-job thinking mode (job-launch-intent-record §2): the interactive builder already maps
      // it; it clamps first and returns the applied/dropped record from the same branches.
      ...(options.thinkingMode !== undefined ? { thinkingMode: options.thinkingMode } : {}),
      // Per-job advisor model (job-advisor-model) on the rerouted job lane.
      ...(options.advisorModel !== undefined ? { advisorModel: options.advisorModel } : {}),
      // Per-job Code Mode (job-code-mode): the interactive builder adds the env switch. Not for a
      // confined spawn, whose emptied environment would drop it (the record backstop says so).
      ...(options.codeMode !== undefined && !options.confinement ? { codeMode: options.codeMode } : {}),
    });
    const reroutedLaunchCapture: { launch?: JobRunLaunch } = {};

    // Splice the load-bearing headless flags into the INTERACTIVE argv. Both
    // --allowedTools and --strict-mcp-config --mcp-config {} are valid
    // interactive flags; claudeHeadlessExtraFlags is gated only on
    // framework==='claude-code', so the reroute calls it and appends to the end
    // of the argv (the interactive argv has no `-p` positional to splice before).
    // Without --strict-mcp-config, an MCP-restricted rerouted job re-introduces
    // the documented ~4.5-min OAuth-remote-MCP boot hang (spec F4/S3).
    const extraClaudeFlags = claudeHeadlessExtraFlags({
      framework: 'claude-code',
      allowedTools: options.allowedTools,
      disableProjectMcp: options.disableProjectMcp || Boolean(options.confinement),
      ...(options.confinement ? { confinementSettingsPath: options.confinement.settingsPath } : {}),
      ...(jobModeLaunch ? { jobMode: jobModeLaunch } : {}),
    });
    if (options.confinement && !extraClaudeFlags.includes('--settings')) {
      throw new Error('confinement-adapter-missing: the --settings flag was not applied');
    }
    if (extraClaudeFlags.length > 0) {
      launchSpec.argv.push(...extraClaudeFlags);
    }
    if (options.confinedTools) applyClaudeToolConfinement(launchSpec.argv, options.confinedTools);
    // Threadline MCP over local HTTP (threadline-mcp-local-http D2/D3): never for a
    // stripped spawn (no agent authority, confined, or an empty strict MCP config).
    const reroutedThreadline = this.planThreadlineMcp({
      framework: 'claude-code',
      binaryPath,
      knownVersion: this.claudeLaunchVersions.get(binaryPath) ?? null,
      stripped: Boolean(options.omitAuthEnv) || Boolean(options.confinement)
        || Boolean(options.disableProjectMcp) || Boolean(options.confinedTools),
    });
    if (reroutedThreadline.transport === 'http' && reroutedThreadline.claudeConfigPath) {
      launchSpec.argv.push('--mcp-config', reroutedThreadline.claudeConfigPath);
    }
    // EVO-008 §4: the whole confinement contract on the final argv, before launch.
    const reroutedConfined = options.confinedTools
      ? (assertClaudeConfinementContract(launchSpec.argv, options.confinedTools), [...options.confinedTools])
      : undefined;

    // K9: build PATH env with shim prepended (when shim was installed) — same as
    // the headless block.
    const inheritedPath = process.env.PATH ?? '';
    const shimmedPath = shimDir ? `${shimDir}:${inheritedPath}` : inheritedPath;

    if (pinnedHome !== undefined) {
      launchSpec.envOverrides.CLAUDE_CONFIG_DIR = pinnedHome;
      this.ensurePinnedHomeInteractiveReady(pinnedHome, 'interactive-reroute pin', codeModeOn);
    } else if (codeModeOn && !process.env.VITEST) {
      // job-code-mode: the default login must carry the Code Mode consent before every such
      // launch (not just the first), or the session waits at the consent screen. This answers a
      // superset of the one-time first-run check below, so it also counts as that check. Skipped
      // under vitest for the same reason as below: the default login is the operator's real home.
      this.defaultHomeFirstRunChecked = true;
      this.ensurePinnedHomeInteractiveReady(process.env.CLAUDE_CONFIG_DIR || null, 'default login (Code Mode)', true);
    } else if (!this.defaultHomeFirstRunChecked && !options.confinement && !process.env.VITEST) {
      // (Skipped under vitest: the default login is the operator's real home, and a
      // test's temp project dir must never land in their ~/.claude.json.)
      // The default login has first-run screens too. A machine that never ran
      // Claude Code interactively (a fresh server, or a machine this agent was
      // moved to without `instar init`) otherwise kills every session at them.
      this.defaultHomeFirstRunChecked = true;
      this.ensurePinnedHomeInteractiveReady(process.env.CLAUDE_CONFIG_DIR || null, 'default login');
    }
    assertBrowserMcpProfilesSafe(resolvedCwd, 'claude-code', this.originConfigHome('claude-code', launchSpec.envOverrides), this.config.projectDir);
    const frameworkEnvFlags: string[] = [];
    for (const [k, v] of Object.entries(launchSpec.envOverrides)) {
      frameworkEnvFlags.push('-e', `${k}=${v}`);
    }
    // §2.10 provenance: the env block and its record come from the same decision (this lane is always
    // claude-code). A start without the agent's authority keeps the stored sign-in, as on the headless lane.
    const { env: anthropicEnvFlags, source: reroutedCredentialSource } =
      this.claudeSignIn(options.confinement || options.omitAuthEnv ? null : pinnedAccount?.accountId);

    // Confined (docs/specs/confined-spawn-subscription-reroute.md): the same guarantees as the
    // headless confined launch — no agent authority in the tmux env, the shared adapter (G2/G4/G6),
    // and the prompt delivered as a FILE behind one fixed typed line (D1), never typed itself.
    const confinement = options.confinement;
    // omitAuthEnv (job-cost-reduction §5.6.2): the token blanking and the credential-shaped-variable
    // blanking are keyed on omitAuthEnv here exactly as on the headless lane (confinement implies it).
    const omitAuth = Boolean(confinement) || Boolean(options.omitAuthEnv);
    let confinedEnvFlags: string[] = [];
    let confinedPromptPath: string | null = null;
    if (omitAuth) {
      for (const key of Object.keys(process.env).sort()) {
        if (isCredentialEnvName(key) && key !== 'CLAUDE_CONFIG_DIR') confinedEnvFlags.push('-e', `${key}=`);
      }
      confinedEnvFlags.push('-e', 'GH_TOKEN=', '-e', 'GITHUB_TOKEN=', '-e', 'INSTAR_BIND_TOKEN=', '-e', 'INSTAR_FENCING_TOKEN=');
    }
    if (confinement) {
      // The trust dialog is matched on the exact workspace path, which must be whitespace-free; refuse
      // by name here rather than failing every startup as `dialog-unknown` (spec D2 rule 3).
      if (/\s/.test(resolvedCwd)) throw new Error('confinement-adapter-missing: workspace-path-whitespace — the confined workspace path contains whitespace');
      confinedEnvFlags.push(...applyClaudeConfinement(launchSpec.argv, confinement, { sessionId, tmuxSession, machineId: this.telemetryMachineId() },
        launchSpec.envOverrides.CLAUDE_CONFIG_DIR ?? process.env.CLAUDE_CONFIG_DIR));
      confinedPromptPath = path.join(path.resolve(confinement.tmpDir), `confined-prompt-${sessionId}.md`);
      confinedPromptLine(confinedPromptPath); // validates the path shape before anything runs
      fs.writeFileSync(confinedPromptPath, promptWithSentinel, { mode: 0o600, flag: 'wx' });
    } else if (!omitAuth) {
      this.linkAgentOwnedMemory('claude-code', launchSpec.envOverrides, resolvedCwd);
    }
    const originEnvFlags = omitAuth ? ORIGIN_OMITTED_FLAGS : await this.originTokenEnvFlags({
      sessionId, harnessId: 'claude-code', projectDir: resolvedCwd, configuredModel: launchModel,
      configHome: this.originConfigHome('claude-code', launchSpec.envOverrides),
    });
    try {
      // §B: excluded from §A async conversion (spawn timing is contractual) but
      // funnels through withSyncOp so a drift during this blocking spawn reads as
      // an event-loop BLOCK, not sleep.
      this.ensureCleanTmuxServer(); // CMT-169: the server must not start from this secret-bearing argv
      this.runBoundedNewSession(this.captureLaunchRecord(reroutedLaunchCapture, binaryPath, launchSpec, options.thinkingMode, [
        'new-session', '-d',
        '-s', tmuxSession,
        '-c', resolvedCwd,
        // Wide pane — detectClaudePrompt reads the last lines for the ❯/status
        // markers and is tuned for the interactive default (spec F6). The 80×24
        // headless default makes ready/idle detection flaky.
        '-x', '200', '-y', '50',
        ...frameworkEnvFlags,
        ...(this.config.claudeCodeMaxRetries != null
          ? ['-e', `CLAUDE_CODE_MAX_RETRIES=${this.config.claudeCodeMaxRetries}`]
          : []),
        '-e', `INSTAR_SESSION_ID=${sessionId}`,
        ...originEnvFlags,
        '-e', `INSTAR_SESSION_NAME=${tmuxSession}`,
        ...this.telemetryIdentityEnvFlags(options.topicId), // skill-learning slice 0: INSTAR_MACHINE_ID / INSTAR_TOPIC_ID
        '-e', `INSTAR_SERVER_URL=http://localhost:${this.config.port}`,
        '-e', `INSTAR_AUTH_TOKEN=${omitAuth ? '' : this.config.authToken}`,
        ...this.memorySystemEnvFlags(),
        ...reroutedThreadline.secretEnvFlags, // threadline-mcp-local-http D2 (flag on only; blank when stripped)
        ...CLAUDE_MCP_TOOL_TIMEOUT_ENV_FLAGS, // long waits: the client outlasts the 300 s reply wait
        '-e', `INSTAR_AGENT_ID=${this.config.projectName}`,
        // The agent HOME (the `.instar` PARENT), distinct from CLAUDE_PROJECT_DIR.
        // A worktree session's project dir has no `.instar/config.json` and no
        // `.instar/state/`, so any hook that resolved those from the project dir
        // silently no-opped for exactly the sessions doing mutating work. Hooks
        // resolve agent-scoped files as `<INSTAR_AGENT_HOME>/.instar/...` — the
        // `.instar` segment is part of every such path, never implied.
        '-e', `INSTAR_AGENT_HOME=${this.config.projectDir}`,
        // Structural message-kind stamping (outbound-jargon-filepath-gap §2.1).
        // This rerouted-interactive lane is the path the June-15 subscription
        // lever routes JOB spawns through — omitting it here would leave a
        // structural hole for exactly those job sessions.
        ...(options.jobSlug
          ? [
              '-e', 'INSTAR_MESSAGE_KIND=automated',
              '-e', `INSTAR_JOB_SLUG=${options.jobSlug}`,
              ...this.jobFailureFileEnvFlags(tmuxSession),
              '-e', 'INSTAR_SENDER_CLASS=llm-session',
              // Test-runner bound (test-runner-concurrency-bound §2.6): a
              // server-launched job session is BACKGROUND class — test suites
              // it runs get the short fail-loud acquire budget, never the long
              // interactive one. Derived from the launch site, never from
              // user input. Interactive (jobSlug-less) spawns get NONE.
              '-e', 'INSTAR_HOST_TEST_RUN_CLASS=background',
            ]
          : []),
        ...(omitAuth ? [] : this.ghTokenEnvFlags()), // P3b: per-agent vault GitHub token (empty when no vault token)
        ...(workTreeFencingToken && !omitAuth ? ['-e', `INSTAR_FENCING_TOKEN=${workTreeFencingToken}`] : []),
        ...(workTreeFencingToken && !omitAuth ? ['-e', `INSTAR_WORKTREE_PATH=${resolvedCwd}`] : []),
        ...(shimDir ? ['-e', `PATH=${shimmedPath}`, '-e', `BASH_ENV=${path.join(shimDir, '.shellrc')}`] : []),
        ...anthropicEnvFlags,
        // Same DB-credential isolation as every other spawn (Portal 2026-02-22).
        '-e', 'DATABASE_URL=',
        '-e', 'DIRECT_DATABASE_URL=',
        ...paidSessionKeyTmuxArgs(),
        '-e', 'DATABASE_URL_PROD=',
        '-e', 'DATABASE_URL_DEV=',
        '-e', 'DATABASE_URL_TEST=',
        ...confinedEnvFlags,
        // After the blanking, as on the headless lane: the memory-session token is the only credential.
        ...(options.memorySessionToken ? ['-e', `INSTAR_AUTH_TOKEN=${options.memorySessionToken}`] : []),
        ...launchSpec.argv,
      ], options.advisorModel, options.codeMode), tmuxSession, sessionId);

      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, [
          'set-option', '-t', `=${tmuxSession}:`, 'history-limit', '50000',
        ], { encoding: 'utf-8', timeout: 5000 }));
      } catch {
        // @silent-fallback-ok — history-limit is a nice-to-have
      }
    } catch (err) {
      this.revokeOriginSession(sessionId);
      throw new Error(`Failed to create rerouted interactive tmux session: ${this.originSpawnError(err)}`);
    }

    const session: Session = {
      id: sessionId,
      name: options.name,
      status: 'running',
      jobSlug: options.jobSlug,
      tmuxSession,
      startedAt: new Date().toISOString(),
      triggeredBy: options.triggeredBy,
      model: resolveModelForFramework('claude-code', launchModel) ?? launchModel,
      framework: 'claude-code',
      prompt: options.prompt,
      cwd: resolvedCwd, // the spawn tree; see the headless record above
      maxDurationMinutes: options.maxDurationMinutes,
      ...(reroutedConfined ? { confinedTools: reroutedConfined } : {}),
      // job-launch-intent-record §3: captured from the final tmux argv/env just before the spawn.
      ...(reroutedLaunchCapture.launch ? { launch: reroutedLaunchCapture.launch } : {}),
      ...(options.jobMode ? { jobMode: this.jobModeRecord(options.jobMode, jobModeSkip, jobModeLaunch, launchSpec, 'rerouted-interactive') } : {}),
      // Subscription-pool pinning: tag with the account this launched under, so
      // auto-swap can move it when that account hits a quota wall.
      ...(pinnedAccount ? { subscriptionAccountId: pinnedAccount.accountId } : {}),
      ...(options.designRouting ?? {}),
      // §2.10 credential provenance — derived from the SAME predicate as the env block.
      credentialSource: reroutedCredentialSource,
      // The reroute's completion contract (spec O1 + O4):
      launchLane: 'rerouted-interactive',
      completionMode: 'pattern',
      completionPatterns: [sentinel],
      // A confined caller's own bound is its contract (the canary 10 min, a build its lease).
      // A triage session (omitAuthEnv) has its own bound too (job-cost-reduction §5.6.2: 2× expected, ≤30 min).
      // job-code-mode: a Code Mode job runs here by its own choice, so it keeps at least its
      // declared duration rather than being cut at the reroute lane's default cap.
      maxLifetimeMinutes: omitAuth ? (options.maxDurationMinutes ?? lifetimeMinutes)
        : codeModeOn ? Math.max(lifetimeMinutes, options.maxDurationMinutes ?? 0) : lifetimeMinutes,
      ...(confinement ? { confinedConfigHome: launchSpec.envOverrides.CLAUDE_CONFIG_DIR ?? defaultClaudeConfigHome() } : {}),
      ...this.threadlineTransportTag(reroutedThreadline),
    };
    // Saved BEFORE any startup step: the monitor and both auto-answerers see this session only
    // from this save on, and the save already carries the confinement marker (spec D3, Restart boundary).
    this.state.saveSession(session);

    if (confinement && confinedPromptPath) {
      this.runConfinedStartup(session, resolvedCwd, confinedPromptLine(confinedPromptPath)).catch((err) => {
        // @silent-fallback-ok — runConfinedStartup reports its own failures; this guards only an unexpected rejection.
        console.error(`[SessionManager] Confined startup for "${tmuxSession}" rejected unexpectedly: ${err}`);
      });
      this.retainFailedExitStatus(tmuxSession);
      return session;
    }

    // Deliver the prompt asynchronously — do NOT block spawnSession's return on
    // readiness (callers expect the Session back promptly; the ready-gate is
    // ~90s worst-case). Reuses the EXISTING ready-wait + inject machinery.
    const readyTimeout = options.resumeSessionId ? 120_000 : 90_000;
    this.injectAfterReady(tmuxSession, promptWithSentinel, readyTimeout, codeModeOn).catch((err) => {
      // @silent-fallback-ok — fire-and-forget error log for the background
      // ready-wait+inject (mirrors handleReadyAndInject's .catch). injectAfterReady
      // already DegradationReporter-reports a genuine delivery failure internally;
      // this guards only against an unexpected rejection escaping the detached promise.
      console.error(`[SessionManager] Error during rerouted ready-and-inject for "${tmuxSession}": ${err}`);
    });

    this.retainFailedExitStatus(tmuxSession);
    return session;
  }

  /**
   * Drive a confined interactive session from launch to its one typed line (spec D2): the pure
   * state machine decides; this only captures, sends the keys it names, and types the fixed line.
   * On failure: nothing is typed, the session is killed, and a degradation names what was seen.
   */
  private async runConfinedStartup(session: Session, workspace: string, line: string, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<boolean> {
    const tmuxSession = session.tmuxSession;
    let state: ConfinedStartupState = initialConfinedStartupState(Date.now());
    // The VISIBLE screen only (no scrollback): a dialog that scrolled away is not the current state.
    const capture = (): string => {
      try {
        return withSyncOp(() => execFileSync(this.config.tmuxPath, ['capture-pane', '-p', '-t', `=${tmuxSession}:`], { encoding: 'utf-8', timeout: 5000 }));
      } catch { return ''; } // @silent-fallback-ok — an unreadable pane classifies as `starting`; the budget bounds it
    };
    const failNow = (rule: string, observation: ConfinedStartupObservation): void => {
      state = { ...state, phase: 'failed', failure: { rule, observation } };
    };
    // Bounded twice: the state machine's wall-clock budget, and an iteration cap that holds even if
    // the clock or the sleep misbehaves (No Unbounded Loops).
    const maxIterations = Math.ceil(CONFINED_STARTUP_BUDGET_MS / 500) + 20;
    const audit = new StartupAudit(this.config.projectDir, tmuxSession, workspace);
    this.confinedStartupHolders.add(tmuxSession);
    try {
    for (let iteration = 0; ; iteration++) {
      if (iteration >= maxIterations) { failNow('startup-iteration-cap', 'starting'); break; }
      await sleep(500);
      if (!this.tmuxSessionExists(tmuxSession)) { failNow('session-exited-during-startup', 'starting'); break; }
      const pane = capture();
      const step = stepConfinedStartup(state, pane, workspace, Date.now());
      audit.observe(pane);
      const before = state.phase;
      state = step.state;
      if (step.action.kind === 'keys') {
        const dialog = state.phase === 'awaiting-browser-dismissal' ? 'browser' : 'folder';
        for (const key of step.action.keys) audit.send(dialog, pane, key, () => this.sendKey(tmuxSession, key));
      } else if (step.action.kind === 'type-line') {
        // Type the fixed line WITHOUT submitting, confirm it is echoed at a ready prompt with no
        // dialog on screen, and only then press Enter: a dialog that appeared in between must never
        // receive the Enter (spec D2, `ready` row).
        try {
          // confined-write-allowed: the D2 startup driver itself, which holds this session in confinedStartupHolders; the line is instar-built from a validated path
          withSyncOp(() => execFileSync(this.config.tmuxPath, buildLiteralSendArgs(`=${tmuxSession}:`, line), { encoding: 'utf-8', timeout: 5000 }));
        } catch { failNow('fixed-line-not-typed', 'ready'); break; }
        // A busy machine can draw the line later than one look: look every 300 ms, for about 5 s at
        // most. A dialog or another mode ends it at the first look; the line is never typed again.
        let shown = false;
        let seen: ConfinedStartupObservation = 'starting';
        for (let look = 0; look < 17 && !shown; look++) {
          await sleep(300);
          const echoed = capture();
          seen = classifyConfinedStartupPane(echoed, workspace);
          if (seen !== 'ready' && seen !== 'starting') break;
          shown = seen === 'ready' && squash(echoed).includes(squash(line.slice(0, 60)));
        }
        if (!shown) {
          failNow('fixed-line-not-confirmed-at-ready-prompt', seen);
          break;
        }
        this.sendKey(tmuxSession, 'Enter');
        // After the Enter: the session must still be in the confined permission mode with no dialog
        // up. A dialog that slipped in between the last capture and the Enter could only have taken
        // that Enter. Up to three samples over ~1 s: one clean frame passes; a positively bad frame
        // (another mode, a dialog) fails at once; only half-drawn frames all the way to the window
        // end fail (spec D2 residual; detection, not prevention).
        let postSubmit: 'clean' | 'bad' | 'unclear' = 'unclear';
        let after = '';
        for (let sample = 0; sample < 3 && postSubmit === 'unclear'; sample++) {
          await sleep(300);
          after = capture();
          if (showsOtherPermissionMode(after) || /Enter to confirm|Esc to cancel|Esc to keep/i.test(after)) postSubmit = 'bad';
          else if (after.includes("don't ask on")) postSubmit = 'clean';
        }
        if (postSubmit !== 'clean') {
          failNow(postSubmit === 'bad' ? 'post-submit-mode-or-dialog-check' : 'post-submit-frame-never-clean', classifyConfinedStartupPane(after, workspace));
          break;
        }
        try {
          const current = this.state.getSession(session.id) ?? session;
          this.state.saveSession({ ...current, confinedDeliveredAt: new Date().toISOString() });
        } catch (err) {
          // @silent-fallback-ok — reported: an unrecorded delivery is killed at the next boot (never re-typed).
          console.error(`[SessionManager] Confined startup: could not record delivery for "${tmuxSession}": ${err}`);
        }
      }
      if (before !== state.phase || step.action.kind !== 'wait') {
        console.log(`[SessionManager] confined-startup "${tmuxSession}": ${before} → ${state.phase} (action ${step.action.kind})`);
      }
      if (state.phase === 'delivered') return true;
      if (state.phase === 'failed') break;
    }
    } finally {
      this.confinedStartupHolders.delete(tmuxSession);
      audit.finish();
    }
    this.reportConfinedDialog(tmuxSession, `startup ${state.failure?.rule ?? 'unknown'} (observed ${state.failure?.observation ?? 'unknown'})`, capture());
    try { this.killSession(session.id); } catch { /* @silent-fallback-ok — the lifetime cap still ends it */ }
    return false;
  }

  /** Confined sessions whose post-delivery dialog was already reported (signal once per session). */
  private readonly confinedDialogReported = new Set<string>();

  /**
   * Name what a confined session is stuck on (spec D2/D3): a degradation with the rule and the
   * dialog's first line, bounded and printable-only. Signal only: nothing is pressed.
   */
  private reportConfinedDialog(tmuxSession: string, rule: string, pane: string): void {
    const loginRequired = LOGIN_REQUIRED.test(pane);
    const firstLine = (pane.split('\n').find((l) => /Enter to confirm|Esc to|\?|login/i.test(l)) ?? '').trim().replace(/[^\x20-\x7E]/g, '').slice(0, 120); // bounded-input-reviewed: a degradation-report label (the dialog's first line), never a model input or a decision input; 120 chars names it
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.confinedSession',
      primary: 'run a confined interactive session to its result',
      fallback: loginRequired ? 'the session cannot run: its Claude login is missing or expired' : 'nothing pressed; the confined session waits or was ended',
      reason: `${loginRequired ? 'login-required' : rule}${firstLine ? `: ${firstLine}` : ''}`,
      impact: `Confined session "${tmuxSession}" produced no result; its caller sees it end without one`,
    });
  }

  /**
   * Wait for Claude to be ready, then inject a prompt — the minimal ready-wait
   * + inject path shared by the rerouted-interactive spawn
   * (june15-headless-spawn-reroute). Factored from handleReadyAndInject's shape;
   * deliberately WITHOUT the resume-fresh-spawn fallback (a rerouted job's
   * delivery is best-effort — the monitor loop's lifetime cap bounds a dead
   * REPL, and the job reruns cleanly on its next trigger).
   */
  private async injectAfterReady(tmuxSession: string, prompt: string, readyTimeout: number, codeMode = false): Promise<void> {
    const ready = await this.waitForClaudeReadyWithRetry(tmuxSession, readyTimeout);
    if (ready) {
      await new Promise((r) => setTimeout(r, 1000));
      this.injectMessage(tmuxSession, prompt);
      return;
    }
    // job-code-mode: if a Code Mode launch is still at Code Mode's consent screen, the seeded
    // consent keys did not match this Claude Code version. Name that, so the cause is not lost.
    if (codeMode) {
      const pane = this.captureOutput(tmuxSession, 60) ?? '';
      if (/code mode/i.test(pane) && /(turn on|accept|caveat|enable)/i.test(pane)) {
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.codeModeJobLane',
          primary: 'start a Code Mode job with its login consent pre-answered',
          fallback: 'session is waiting at the Code Mode consent screen',
          reason: 'the seeded Code Mode consent keys did not satisfy this Claude Code version (CODE_MODE_CONSENT_FLAGS in core/jobCodeMode)',
          impact: `Code Mode job session ${tmuxSession} did not start; it ends at its lifetime cap and the job reruns on its next trigger`,
          internalOnly: true,
        });
        // Do not type the prompt into the consent screen: Enter there would answer it blindly.
        return;
      }
    }
    // Not ready in time. If tmux is still alive, best-effort inject anyway
    // (prompt-detection false negative). If it's gone, the spawn crashed during
    // startup — surface a degradation; the monitor loop will not see a sentinel
    // and the lifetime cap will reap the record.
    if (this.tmuxSessionExists(tmuxSession)) {
      this.injectMessage(tmuxSession, prompt);
      return;
    }
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.injectAfterReady',
      primary: 'wait for rerouted interactive Claude ready, inject prompt',
      fallback: 'tmux died during startup; prompt not delivered',
      reason: 'rerouted spawn crashed during startup; readiness probe could not verify prompt',
      impact: 'Rerouted job prompt dropped; the job reruns on its next trigger',
    });
  }

  /**
   * A Codex pane can remain alive even though its first prompt never established
   * a rollout generation. Once the startup grace has elapsed, conversational
   * ingress must replace that incarnation rather than retrying unverifiable
   * injections forever. This is deliberately separate from isSessionAlive():
   * process liveness remains truthful for watchdog/reaper callers.
   * A session started without a text takes its first message at the ready prompt. Before that prompt
   * it is started again with the message, so a person who writes at once reads no error.
   */
  requiresCodexGenerationRespawn(tmuxSession: string, now = Date.now(), graceMs = 120_000): boolean {
    if (!this.stageBActivation.active) return false;
    const session = this.state.listSessions({ status: 'running' })
      .find((candidate) => candidate.tmuxSession === tmuxSession);
    if (!session || session.framework !== 'codex-cli' || session.claudeSessionId) return false;
    if (session.startedWithoutText) return this.firstMessagePaneState(tmuxSession) !== 'ready';
    const startedAt = Date.parse(session.startedAt);
    if (!Number.isFinite(startedAt) || now - startedAt < graceMs) return false;
    // Its first message is being typed right now (after a server restart that can be long after the
    // start). Replacing the session here would lose that message; the new one waits behind it.
    return !this.firstMessageUnderway(session, now);
  }

  /** Note how far a session's first message is. 'refused' = not submitted, a waiting message need not wait on. */
  private noteFirstMessage(sessionId: string | undefined, state: number | 'refused' | 'retried'): void {
    if (!sessionId || !this.firstMessageStates) return; // narrow harnesses build this class without its fields
    for (const [id, until] of this.firstMessageStates) {
      if (typeof until === 'number' && until < Date.now()) this.firstMessageStates.delete(id);
    }
    if (typeof state === 'string') for (const [id, old] of this.firstMessageStates) {
      if (typeof old === 'string' && !this.state.getSession(id)) this.firstMessageStates.delete(id);
    }
    if (!this.startupRetryTaken(sessionId)) this.firstMessageStates.set(sessionId, state);
  }

  startupRetryTaken(sessionId: string): boolean {
    return this.firstMessageStates?.get(sessionId) === 'retried';
  }

  /** The session's first message is waiting to be typed again after a restart, being typed, or just submitted. */
  private firstMessageUnderway(session: Session, now: number): boolean {
    const state = this.firstMessageStates?.get(session.id);
    if (state !== undefined) return typeof state === 'number' && now < state;
    return !this.pendingInjectsSwept && this.pendingInjects.hasReplayablePendingInject(session.tmuxSession);
  }

  /**
   * Check if a session is still running by checking tmux AND verifying
   * that the Claude process is running inside (not a zombie tmux pane).
   */
  isSessionAlive(tmuxSession: string): boolean {
    // Verify Claude process is running inside the tmux session
    try {
      let paneInfo: string | null = null;
      try {
        paneInfo = withSyncOp(() => execFileSync(
          this.config.tmuxPath,
          ['display-message', '-t', `=${tmuxSession}:`, '-p', '#{pane_current_command}||#{pane_start_command}||#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}'],
          { encoding: 'utf-8', timeout: 5000 }
        )).trim();
      } catch { /* @silent-fallback-ok — no pane answer: the existence question below decides */ }
      // tmux fills pane_dead (0 or 1) only for a pane that exists; without it, ask whether the session does.
      if (!paneInfo?.split('||')[2] && !this.tmuxSessionExists(tmuxSession)) return false;
      if (paneInfo === null) return true; // it exists, its pane could not be read
      const fields = paneInfo.split('||');
      if (this.paneAnswerCutShort(fields)) return true;
      if (fields[2] === '1') {
        return this.terminalPaneLiveness(tmuxSession, fields[3], fields[4]) !== false;
      }
      const [paneCmd, startCmd] = fields;
      // Claude Code runs as 'claude' or 'node' process
      if (paneCmd && (paneCmd.includes('claude') || paneCmd.includes('node'))) {
        return true;
      }
      // If pane command is bash/zsh/sh, check whether the session was launched
      // with a direct command (e.g., a bash script as claudePath). In that case
      // bash IS the expected running process — not a leftover shell after Claude exits.
      // tmux kills sessions launched with direct commands when the command exits,
      // so if has-session succeeds and start_command is non-empty, it's still running.
      if (paneCmd === 'bash' || paneCmd === 'zsh' || paneCmd === 'sh') {
        if (startCmd && startCmd !== paneCmd) {
          // Session was launched with a specific command (not a bare shell) — still alive
          return true;
        }
        return false;
      }
      // For any other command, assume alive (could be a Claude subprocess)
      return true;
    } catch {
      // @silent-fallback-ok — pane inspection, assumes alive
      return true;
    }
  }

  /** tmux may close the pane fd before waitpid publishes an exit status.
   * An empty status is unknown, never exit zero. A signal is also terminal
   * evidence, though tmux exposes no numeric exit code for that case. */
  private terminalPaneLiveness(tmuxSession: string, status?: string, signal?: string): false | 'indeterminate' {
    if (status?.trim()) {
      const code = Number(status);
      if (Number.isFinite(code)) {
        this.terminalExitCodes.set(tmuxSession, Math.trunc(code));
        return false;
      }
    }
    return signal?.trim() ? false : 'indeterminate';
  }

  /**
   * Since 3.8 tmux stops filling in an answer after 100 ms and leaves the rest empty, with exit 0. On a busy
   * machine a live script session then shows no start command, like a bare shell. A whole answer always
   * fills in the later `pane_dead`; without both, nothing says the session ended.
   */
  private paneAnswerCutShort(fields: readonly string[]): boolean {
    return !fields[1] && !fields[2];
  }

  /**
   * Pure classification of a `pane_current_command||pane_start_command` reading
   * into alive/dead — shared by the SYNC `isSessionAlive`, the legacy async
   * body, and the tri-state async body so the bare-shell/claude/node logic can
   * NEVER drift across the three callers. Returns the same verdicts as the
   * original inline code, including the bare-shell log line.
   */
  private classifyPaneCommand(tmuxSession: string, paneInfo: string): boolean {
    const [paneCmd, startCmd] = paneInfo.split('||');
    if (paneCmd && (paneCmd.includes('claude') || paneCmd.includes('node'))) {
      return true;
    }
    if (paneCmd === 'bash' || paneCmd === 'zsh' || paneCmd === 'sh') {
      if (startCmd && startCmd !== paneCmd) {
        return true;
      }
      console.log(`[SessionManager] Session "${tmuxSession}" has bare shell (${paneCmd}) — marking dead. start_command: ${startCmd}`);
      return false;
    }
    // Unknown command — log it once per session and command (this runs at every check), and assume alive
    if (paneCmd && this.loggedPaneCommands.get(tmuxSession) !== paneCmd) {
      this.loggedPaneCommands.set(tmuxSession, paneCmd);
      console.log(`[SessionManager] Session "${tmuxSession}" has unknown pane command: "${paneCmd}" — assuming alive`);
    }
    return true;
  }

  /**
   * isSessionAlive() for a caller that runs on a timer and must not hold the
   * event loop: the same two tmux reads, awaited instead of blocking. The
   * answer is tri-state. `'indeterminate'` means tmux did not answer in time,
   * or the pane ended in a way that does not prove the session is finished;
   * the synchronous check reports the second case as alive and the first as
   * dead after its 5 s timeout. A caller that used the synchronous check
   * should treat `'indeterminate'` as alive: a slow tmux is not a dead session.
   */
  isSessionAliveNonBlocking(tmuxSession: string): Promise<boolean | 'indeterminate'> {
    return this.isSessionAliveAsync(tmuxSession);
  }

  /** One look of its own at a session another check called ended, in words for a log line. Decides nothing. */
  async describeSessionEnd(tmuxSession: string): Promise<string> {
    const look = await this.tmuxExecAsync(['display-message', '-t', `=${tmuxSession}:`, '-p', '#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}||#{pane_current_command}']);
    if (look.state === 'indeterminate') return 'tmux did not answer';
    const [dead, status, signal, command] = look.state === 'success' ? look.stdout.trim().split('||') : [];
    if (dead === '1') return signal ? `pane ended by signal ${signal}` : `pane ended with status ${status || 'unknown'}`;
    return dead === '0' ? `pane open, running ${command || 'an unnamed program'}` : 'session absent';
  }

  /** The tri-state check whatever `asyncHotPath` says, for a caller that ends sessions on `false`. */
  isSessionAliveTriState(tmuxSession: string): Promise<boolean | 'indeterminate'> {
    return this.isSessionAliveAsync(tmuxSession, true);
  }

  /**
   * Check if a session is still running by checking tmux AND verifying
   * that the Claude process is running inside (async version).
   * Used by the monitoring loop to avoid blocking the event loop.
   *
   * Previously only checked `tmux has-session` which missed zombie sessions
   * where tmux was alive but Claude had exited — causing stuck sessions
   * that blocked the scheduler for hours.
   *
   * (A) tmux-event-loop-resilience: when `tmuxAsyncEnabled`, this returns a
   * TRI-STATE — `boolean | 'indeterminate'` — through the bounded, SIGKILL-
   * capped wrapper. A slow/timed-out `has-session` resolves to `'indeterminate'`
   * (the caller must NOT reap), NEVER to `false` ("dead"). This closes the
   * latent spurious-reap bug where a busy tmux's timeout was mapped to `false`
   * → marked-completed → killed a live session. When OFF, the legacy body runs
   * byte-for-byte (including the false-on-timeout reap).
   */
  private async isSessionAliveAsync(tmuxSession: string, triState = this.tmuxAsyncEnabled): Promise<boolean | 'indeterminate'> {
    if (!triState) {
      // ── Legacy body, byte-for-byte (today's false-on-timeout behavior). ──
      try {
        await execFileAsync(this.config.tmuxPath, ['has-session', '-t', `=${tmuxSession}`], {
          timeout: 5000,
        });
      } catch {
        // tmux session doesn't exist — it's dead
        return false;
      }
      try {
        const { stdout } = await execFileAsync(
          this.config.tmuxPath,
          ['display-message', '-t', `=${tmuxSession}:`, '-p', '#{pane_current_command}||#{pane_start_command}||#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}'],
          { timeout: 5000 }
        );
        const fields = stdout.trim().split('||');
        if (fields[2] === '1') {
          return this.terminalPaneLiveness(tmuxSession, fields[3], fields[4]);
        }
        return this.paneAnswerCutShort(fields) || this.classifyPaneCommand(tmuxSession, fields.slice(0, 2).join('||'));
      } catch {
        // @silent-fallback-ok: legacy off-path body, byte-for-byte. An unprobeable
        // display-message (the session exists but the pane read failed/timed out) ⇒ assume
        // ALIVE — the safe direction (never spuriously reap a live session over a probe blip).
        return true;
      }
    }

    // ── (A) tri-state path. ──
    // Verify Claude process is alive inside (matches sync isSessionAlive logic).
    const disp = await this.tmuxExecCoalesced('display-message', tmuxSession, [
      'display-message',
      '-t',
      `=${tmuxSession}:`,
      '-p',
      '#{pane_current_command}||#{pane_start_command}||#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}',
    ]);
    const fields = disp.state === 'success' ? disp.stdout.trim().split('||') : [];
    if (!fields[2]) { // as in isSessionAlive: only an existing pane says 0 or 1 here
      const has = await this.tmuxExecCoalesced('has-session', tmuxSession, [
        'has-session',
        '-t',
        `=${tmuxSession}`,
      ]);
      if (has.state === 'definitely-absent') return false; // genuinely dead
      if (has.state === 'indeterminate') return 'indeterminate'; // slow tmux ⇒ NEVER 'dead'
    }
    if (disp.state !== 'success') return true; // unprobeable ⇒ assume alive (preserves the legacy catch)
    if (fields[2] === '1') {
      return this.terminalPaneLiveness(tmuxSession, fields[3], fields[4]);
    }
    return this.paneAnswerCutShort(fields) || this.classifyPaneCommand(tmuxSession, fields.slice(0, 2).join('||'));
  }

  /**
   * The running sessions ONE tmux call shows alive, so the monitor does not start a tmux
   * program per session every five seconds. It only ever
   * proves "alive": a session that is missing, dead or unreadable here gets its own check, and
   * every "dead" verdict still comes from that check.
   */
  private async sessionsShownAlive(running: ReadonlyArray<{ tmuxSession: string }>): Promise<Set<string>> {
    const shown = new Set<string>();
    if (!this.tmuxAsyncEnabled || running.length < 2) return shown;
    const wanted = new Set(running.map((s) => s.tmuxSession));
    // 64 characters of the start command decide the same as all of it: it is only compared with bash, zsh and sh.
    const panes = await this.tmuxExecCoalesced('list-panes-all', '*', ['list-panes', '-a', '-F', paneFormat]);
    if (panes?.state !== 'success') return shown;
    for (const line of panes.stdout.split('\n')) {
      const [name, flags, command, startCommand] = line.split('||');
      if (flags !== '110' || !command || !wanted.has(name)) continue;
      if (this.classifyPaneCommand(name, `${command}||${startCommand ?? ''}`)) shown.add(name);
    }
    return shown;
  }

  private readonly paneSample = new WatchSample<TmuxOutcome>();
  private readonly globalHome = new WatchSample<TmuxOutcome>();
  private observedFacts() {
    return this.paneSample.read(() =>
      this.tmuxExecCoalesced('list-panes-all', '*', ['list-panes', '-a', '-F', paneFormat]));
  }

  // Use only for preliminary observations. An absent name, dead pane, multiple panes,
  // changed process or expired sample sends the caller back to its direct read.
  readonly watchPanes: WatchRead = async (names, lines) => {
    const empty = () => undefined;
    if (!this.tmuxAsyncEnabled || !names.length || lines < 1 || lines > 200) return empty;
    const at = performance.now();
    // The format inherits a global folder when the session has no entry.
    // In that case only the direct session query can tell the two apart.
    const [list, folder] = await Promise.all([
      this.observedFacts(),
      this.globalHome.read(() => this.tmuxExecCoalesced('global-home', '*', ['show-environment', '-g', 'CLAUDE_CONFIG_DIR'])),
    ]);
    if (!list.fresh() || !folder.fresh() || folder.result.state !== 'success') return empty;
    const out = list.result;
    const value = folder.result.stdout.trim();
    if (value && !/^CLAUDE_CONFIG_DIR=.*$/.test(value)) return empty;
    const inherited = value.slice('CLAUDE_CONFIG_DIR='.length);
    if (out?.state !== 'success') return empty;
    const facts = paneFacts(out.stdout);
    const valid = names.filter(name => facts.has(name) && (!inherited || facts.get(name)?.home !== inherited));
    const screens = await this.sharedScreens(valid);
    return name => {
      const fact = facts.get(name);
      const pane = screens.get(name);
      if (!fact || !pane || !list.fresh() || !folder.fresh() || performance.now() - at >= 1000 || pane.panePid() !== fact.pid || pane.id !== fact.id) return undefined;
      const frame = pane.rows(lines);
      if (frame === null) return undefined;
      return { frame, pid: fact.pid, home: fact.home };
    };
  };

  /** Preliminary observations only. Confirm any action with a separate direct read. */
  readonly observeScreens = async (names: string[]): Promise<(name: string, lines: number) => string | undefined> => {
    const empty = () => undefined;
    if (!this.tmuxAsyncEnabled || !names.length) return empty;
    try {
      const list = await this.observedFacts();
      if (!list.fresh() || list.result.state !== 'success') return empty;
      const facts = paneFacts(list.result.stdout);
      const panes = await this.sharedScreens(names.filter(name => facts.has(name)));
      return (name, lines) => {
        const pane = panes.get(name);
        const fact = facts.get(name);
        if (!pane || !fact || !list.fresh() || !Number.isInteger(lines) || lines < 1 || lines > 200 ||
            pane.id !== fact.id || pane.panePid() !== fact.pid) return undefined;
        return pane.rows(lines) ?? undefined;
      };
    } catch {
      // @silent-fallback-ok: every missing observation is fetched directly by its caller.
      return empty;
    }
  };

  private readonly recentScreens = new Map<string, Promise<PaneRead | undefined>>();

  private async sharedScreens(names: string[]): Promise<Map<string, PaneRead>> {
    const fresh = [...new Set(names)].filter(name => !this.recentScreens.has(name));
    if (fresh.length) {
      const started = performance.now();
      const batch = this.readPanesTogether(fresh, 200);
      for (const name of fresh) {
        this.recentScreens.set(name, batch.then(panes =>
          performance.now() - started < 1000 ? panes.get(name) : undefined));
      }
      setTimeout(() => {
        for (const name of fresh) this.recentScreens.delete(name);
      }, 1000).unref?.();
    }
    const result = new Map<string, PaneRead>();
    await Promise.all(names.map(async name => {
      const pane = await this.recentScreens.get(name);
      if (pane) result.set(name, pane);
    }));
    return result;
  }

  /**
   * Folder, process number and last rows of many sessions from one tmux start, so a monitor beat does
   * not start tmux up to four times per session. The rows are the exact text of a single
   * `capture-pane -S -N`. A session that is not answered here, and any answer older than two seconds on the monitor or one second for observers,
   * is read on its own as before.
   */
  private async readPanesTogether(names: string[], depth = PANE_READ_ROWS): Promise<Map<string, PaneRead>> {
    const read = new Map<string, PaneRead>();
    if (!names.length) return read;
    const mark = randomUUID(); // private delimiter for this observation
    for (let i = 0; i < names.length; i += PANES_PER_READ) {
      const at = Date.now();
      const args = names.slice(i, i + PANES_PER_READ).flatMap((name) => [
        'display-message', '-p', '-t', `=${name}:`, `${mark} #{history_size} #{pane_height} #{window_panes} #{pane_pid} #{pane_id} #{session_name}||#{pane_current_path}`, ';',
        'capture-pane', '-p', '-t', `=${name}:`, '-S', `-${depth}`, ';',
      ]);
      const out = await this.tmuxExecCoalesced('read-together', mark + i, args.slice(0, -1), { maxBuffer: 8 * 1024 * 1024 });
      if (out.state !== 'success') continue;
      for (const part of out.stdout.split(`${mark} `).slice(1)) {
        const end = part.indexOf('\n');
        const head = /^(\d+) (\d+) (\d+) (\d+) (?:(%\d+) )?(.+?)\|\|(.*)$/.exec(part.slice(0, end));
        if (!head) continue;
        const [, history, height, panes, pid, id, name, cwd] = head;
        const rows = part.slice(end + 1).split('\n').slice(0, -1);
        const fresh = () => depth === PANE_READ_ROWS ? Date.now() - at <= 2000 : Date.now() - at < 1000;
        read.set(name, {
          id, cwd,
          panePid: () => (panes === '1' && fresh() ? pid : null),
          rows: (lines) => (fresh() ? rows.slice(-(Math.min(Number(history), lines) + Number(height))).join('\n') + '\n' : null),
        });
      }
    }
    return read;
  }

  /** Keep only failed panes long enough for the monitor to read
   * `pane_dead_status`. Clean exit (0) still follows tmux's normal teardown.
   * tmux can close a pane without reading what the program wrote last, and then the reason for the
   * ending (a limit, an error) is lost. It reads to the end when the pane has a pipe; this one goes nowhere. */
  private retainFailedExitStatus(tmuxSession: string): void {
    try {
      withSyncOp(() => execFileSync(this.config.tmuxPath, [
        'set-option', '-t', `=${tmuxSession}:`, 'remain-on-exit', 'failed', ';',
        'pipe-pane', '-t', `=${tmuxSession}:`, 'cat >/dev/null',
      ], { encoding: 'utf-8', timeout: 5000 }));
      this.failedExitRetained.add(tmuxSession);
    } catch (err) {
      // @silent-fallback-ok — logged; the only loss is the failed pane's exit code (tmux tears it down normally).
      console.warn(`[SessionManager] Could not retain failed exit status for "${tmuxSession}": ${err}`);
    }
  }

  /**
   * Remove a job's tmux session once its pane is dead. Job panes keep
   * `remain-on-exit failed` only so the monitor can read the exit status; a
   * non-zero exit otherwise leaves one dead session behind per run. Re-probes
   * `pane_dead` for EVERY pane in every window first: the whole session is
   * killed only when all of them are dead (an operator may have split a live
   * pane into a failed job's session), and an uncertain read keeps it.
   */
  private async removeDeadJobPane(tmuxSession: string): Promise<boolean> {
    if (this.config.protectedSessions.includes(tmuxSession)) return false;
    const probe = await this.tmuxExecAsync(['list-panes', '-s', '-t', `=${tmuxSession}:`, '-F', '#{pane_dead}']);
    if (probe.state !== 'success') return false;
    const panes = probe.stdout.split('\n').map(l => l.trim()).filter(Boolean);
    if (panes.length === 0 || panes.some(p => p !== '1')) return false;
    const kill = await this.tmuxExecAsync(['kill-session', '-t', `=${tmuxSession}`]);
    return kill.state === 'success';
  }

  /**
   * Bounded backstop for dead job panes a completion path missed (e.g. left
   * over from before a restart). Only sessions named like this agent's job
   * sessions, whose tmux environment names THIS agent home and a job slug,
   * and which no running record still owns. Interactive sessions carry no
   * INSTAR_JOB_SLUG, and other agents carry a different INSTAR_AGENT_HOME.
   * Every candidate that reaches tmux probing is charged against
   * `maxAttempts` whether or not it is removed, and an unanswered tmux read
   * ends the pass, so a backlog of rejected or unprobeable candidates cannot
   * stretch one monitor tick; the rest waits for the next pass.
   */
  async sweepDeadJobPanes(maxAttempts = 50): Promise<number> {
    // `#{pane_dead} #{session_name}`, never a tab: without a UTF-8 locale tmux
    // prints a control character in -F output as `_` (any version), so a
    // tab-separated line never split and the sweep never saw a dead pane on a
    // server started without a locale. pane_dead is one character; the rest of
    // the line is the name (which may hold spaces).
    const listed = await this.tmuxExecAsync(['list-sessions', '-F', '#{pane_dead} #{session_name}']);
    if (listed.state !== 'success') return 0;
    const prefix = `${path.basename(this.config.projectDir)}-job-`;
    const running = new Set(this.state.listSessions({ status: 'running' }).map(s => s.tmuxSession));
    let killed = 0;
    let attempts = 0;
    for (const line of listed.stdout.split('\n')) {
      if (attempts >= maxAttempts) break;
      const gap = line.indexOf(' ');
      const dead = gap > 0 ? line.slice(0, gap) : '';
      const name = gap > 0 ? line.slice(gap + 1) : '';
      if (!name?.startsWith(prefix) || dead !== '1' || running.has(name)) continue;
      attempts++;
      const env = await this.tmuxExecAsync(['show-environment', '-t', `=${name}`]);
      if (env.state === 'indeterminate') break; // tmux is not answering — defer the rest
      if (env.state !== 'success') continue;
      const vars = env.stdout.split('\n');
      if (!vars.includes(`INSTAR_AGENT_HOME=${this.config.projectDir}`)) continue;
      if (!vars.some(v => v.startsWith('INSTAR_JOB_SLUG='))) continue;
      if (await this.removeDeadJobPane(name)) killed++;
    }
    if (killed > 0) console.log(`[SessionManager] Removed ${killed} dead job session(s) left by finished jobs.`);
    return killed;
  }

  /**
   * Kill a session by terminating its tmux session.
   *
   * `endCommands` is for a person's stop only: the commands this session had started end with it
   * (core/stoppedCommands.ts). Every other end of a session leaves them alone, as before.
   */
  killSession(sessionId: string, opts: { endCommands?: boolean } = {}): boolean {
    const session = this.state.getSession(sessionId);
    if (!session) return false;

    // Don't kill protected sessions
    if (this.config.protectedSessions.includes(session.tmuxSession)) {
      throw new Error(`Cannot kill protected session: ${session.tmuxSession}`);
    }

    // Share the in-flight guard so an explicit kill can't double with an
    // in-flight terminateSession() from the idle-kill / reaper path (§3.6).
    // NB: unlike terminateSession we do NOT early-return on terminal status —
    // killSession's contract is to destroy the pane unconditionally (a caller
    // may kill a session whose status already drifted while its pane lives).
    if (this.terminating.has(sessionId)) return false;
    this.terminating.add(sessionId);
    try {
      // Emit beforeSessionKill BEFORE destroying the tmux session so
      // listeners (e.g. TopicResumeMap) can discover the Claude UUID
      // while the session is still alive.
      this.emit('beforeSessionKill', session);

      // Read before the kill: afterwards nothing links a command to the session that started it.
      const commands = opts.endCommands ? noteCommands(this.config.tmuxPath, session.tmuxSession, session.id) : undefined;

      try {
        // §B: kill is EXCLUDED from §A async conversion but funnels through
        // withSyncOp so a drift during the blocking kill reads as a block, not sleep.
        withSyncOp(() => execFileSync(this.config.tmuxPath, ['kill-session', '-t', `=${session.tmuxSession}`], {
          encoding: 'utf-8',
        }));
      } catch {
        // @silent-fallback-ok — an explicit absent-session probe is required;
        // uncertain kill outcomes preserve live-session preparation authority.
        if (this.originLifecycle && !this.originConfirmsProcessGone(session.tmuxSession)) return false;
      }

      session.status = 'killed';
      session.endedAt = new Date().toISOString();
      session.endedReason = 'manual-kill';
      this.state.saveSession(session);
      if (commands !== undefined) this.endCommandsOf(session, commands);
      this.revokeOriginSession(session.id);
      // NB: killSession historically does NOT emit 'sessionComplete' (only
      // beforeSessionKill). Preserved to avoid changing listener semantics —
      // the CAS guard + endedReason are the only additions here.
      this.idlePromptSince.delete(session.id);
      this.idleKillBackoff?.clear(session.id); // session gone → drop veto-backoff state (map-leak eviction)
      this.noteIdleZombieVetoEnded(session.id);
      this.reapingSessions.delete(session.id);
      // Emitted AFTER the pane is destroyed. The topic→session binding stays: a
      // stopped conversation is found again by it (SessionRefresh.deadBoundTopic).
      // Only the deliberate stop (including a project pause) carries this flag.
      this.#emitListenersIsolated('conversationEnded', session, !!opts.endCommands);
      this.emit('sessionKilled', session);
      return true;
    } finally {
      this.terminating.delete(sessionId);
    }
  }

  /**
   * Kill the running session whose TMUX NAME is `tmuxSession`, resolving that
   * name to the session id first.
   *
   * W26 lane 1 — the stop that does not stop. `killSession(sessionId)` resolves
   * its argument through the state store BY ID. The emergency-stop path was
   * handing it a tmux name, so the lookup missed and it returned `false`
   * silently while every caller reported "killed". This helper is the one place
   * that resolution lives, so the two emergency-stop call sites (the
   * `onSentinelKillSession` wiring and the route's direct fallback) cannot drift
   * apart, and the resolution is unit-testable in isolation.
   *
   * Returns the REAL outcome: `false` when no running session carries that tmux
   * name (a miss the caller must report as a failed kill, never as success), and
   * `false` when the underlying kill itself fails. Resolves against the state
   * record (status `running`) rather than a live tmux probe, so a wedged or
   * already-dead pane is still resolved and `killSession` — which is defensive
   * about a pane that is already gone — reconciles the record.
   */
  killSessionByTmuxName(tmuxSession: string, opts?: { endCommands?: boolean }): boolean {
    if (!tmuxSession) return false;
    const session = this.state
      .listSessions({ status: 'running' })
      .find((s) => s.tmuxSession === tmuxSession);
    if (!session) return false;
    return opts ? this.killSession(session.id, opts) : this.killSession(session.id);
  }

  /** The commands of sessions a person stopped in the last minute, by session id and by tmux name. */
  private readonly commandsEnding = new Map<string, Promise<StoppedCommands>>();

  private endCommandsOf(session: Session, noted: NotedCommands | null): void {
    const ending = endNotedCommands(noted).catch((err): StoppedCommands => {
      // @silent-fallback-ok — logged, and the person reads that it could not be checked
      console.error(`[SessionManager] the commands of a stopped session could not be ended: ${err instanceof Error ? err.message : String(err)}`);
      return { state: 'unknown' };
    });
    const keys = [session.id, session.tmuxSession];
    for (const key of keys) this.commandsEnding.set(key, ending);
    void ending.then((left) => {
      console.log(`[SessionManager] commands of a stopped session: ${left.state}${left.state === 'running' ? ` (${left.names.length})` : ''}`);
      setTimeout(() => { for (const key of keys) if (this.commandsEnding.get(key) === ending) this.commandsEnding.delete(key); }, 60_000).unref();
    });
  }

  /** After a person's stop: how the commands of that session ended (a few seconds at most). Null: no such stop. */
  async commandsAfterStop(sessionIdOrTmuxName: string): Promise<StoppedCommands | null> {
    return (await this.commandsEnding.get(sessionIdOrTmuxName)) ?? null;
  }

  /**
   * Check if a tmux session has active (non-baseline) child processes.
   * Returns true if the session is doing real work — running tools, bash commands,
   * subagents, etc. Returns false if only baseline processes (MCP servers, caffeinate)
   * are running, meaning the session is truly idle.
   *
   * This is the ground truth for whether a session is active — it doesn't care about
   * terminal output patterns, topic bindings, or subagent trackers. If the process
   * tree shows work happening, the session is active. Period.
   */
  /**
   * Pure descendant-tree analysis — shared by the sync `hasActiveProcesses` and
   * its async twin so the parsing/tree-walk/baseline-filter logic can NEVER
   * drift between paths (Map 2 risk #5). Given the pane shell PID and raw
   * `ps -eo pid,ppid,command` output, returns whether any non-baseline,
   * non-Claude descendant process is running.
   *
   * `extraBaseline` adds patterns counted as idle for ONE caller only. The swap
   * work gate passes FRAMEWORK_RESIDENT_HELPER_PATTERNS; every other caller
   * passes nothing, so the kill-side readers keep the shared list unchanged.
   */
  private computeHasActiveProcesses(
    panePid: string,
    psOutput: string,
    extraBaseline: readonly RegExp[] = [],
    /** A process matching one of these is skipped WITH everything it started. */
    idleSubtrees: readonly RegExp[] = [],
    codexTransfer = false,
  ): boolean {
    // Build a map of PID → { ppid, command }
    const processes = new Map<string, { ppid: string; command: string }>();
    for (const line of psOutput.split('\n').slice(1)) { // skip header
      const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
      if (match) {
        processes.set(match[1], { ppid: match[2], command: match[3] });
      }
    }

    if (codexTransfer && !processes.has(panePid)) return true;

    // Walk the tree: find all descendants of panePid
    const descendants: Array<{ pid: string; command: string }> = [];
    const queue = [panePid];
    while (queue.length > 0) {
      const parentPid = queue.shift()!;
      for (const [pid, info] of processes) {
        if (info.ppid === parentPid && pid !== panePid) {
          if (idleSubtrees.some(pattern => pattern.test(info.command))) continue;
          descendants.push({ pid, command: info.command });
          queue.push(pid);
        }
      }
    }

    // Filter out baseline processes. A tool shell (Claude's snapshot shell OR
    // Codex's `zsh -lc`) wins over the baseline match: its command text is the
    // agent's own command line, which may merely mention a baseline name
    // (`caffeinate`, `mcp-stdio-entry`, a bare `mcp`, …).
    const activeProcesses = descendants.filter(p => {
      if (isMcpLauncherShell(p.command, processes.get(processes.get(p.pid)?.ppid ?? '')?.command)) return false;
      // Claude Code's git file watcher lives for the whole session; it is never work, for any caller.
      // What it started is still judged.
      if (CLAUDE_FILE_WATCHER_PATTERN.test(p.command)) return false;
      if (isToolShellCommand(p.command)) return true;
      // Only the resident listener itself. A command mentioning the binary, or
      // work beneath it, must still protect the conversation.
      if (codexTransfer && processes.get(p.pid)?.ppid === panePid
          && /^(?:\S*\/)?codex-code-mode-host --listen \S+$/.test(p.command)) return false;
      if (extraBaseline.some(pattern => pattern.test(p.command))) return false;
      return !BASELINE_PROCESS_PATTERNS.some(pattern => pattern.test(p.command));
    });

    // The Claude Code node process itself is always running — that's the main process.
    // We care about processes BEYOND Claude itself and its baseline children.
    // Claude's main process is the direct child of the pane PID.
    // Filter it out: it's typically `node` or `claude` running the main Claude binary.
    const nonClaude = activeProcesses.filter(p => {
      const proc = processes.get(p.pid);
      // Direct child of pane PID running claude/node is the main process
      if (proc?.ppid === panePid) {
        // A Claude Code tool shell sources a snapshot under the config home
        // (`~/.claude…/shell-snapshots/…`), so its command line contains the word
        // "claude" — it is the agent's running command, never the main process.
        if (isToolShellCommand(p.command)) return true;
        return !/\bclaude\b/.test(p.command) && !/\bnode\b.*\bclaude\b/.test(p.command);
      }
      return true;
    });

    return nonClaude.length > 0;
  }

  hasActiveProcesses(tmuxSession: string, fresh = false, observedPid?: string, codexTransfer = false): boolean {
    try {
      // Get the tmux pane's shell PID
      const panePid = observedPid ?? withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['list-panes', '-t', `=${tmuxSession}:`, '-F', '#{pane_pid}'],
        { encoding: 'utf-8', timeout: 5000 }
      )).trim();

      if (!panePid || !/^\d+$/.test(panePid)) return codexTransfer;

      // Get all descendant processes of the pane PID
      // Use ps to find all processes whose parent is in our tree
      const psOutput = this.psTableSync('pid,ppid,command', fresh);

      return this.computeHasActiveProcesses(panePid, psOutput, [], [], codexTransfer);
    } catch {
      // If we can't check processes, assume active (fail-safe: don't kill)
      return true;
    }
  }

  /**
   * Does this session have a live Claude Code tool shell (a Bash tool call still
   * running — typically a `run_in_background` watch or build)? Such a session is
   * WAITING on its own work, not abandoned, however quiet its pane and topic are.
   *
   * Separate from `hasActiveProcesses` because that probe answers "is any child
   * alive" (an idle MCP server also qualifies), while this answers "is the
   * agent's own command still running". THROWS when the tree cannot be
   * inspected (tmux or ps failure) — an unreadable tree is UNKNOWN, not an
   * observed shell: the reaper's keep path treats a throw as "keep", and its
   * evidence collector omits the signal (never records `background-shell` on
   * a failed probe).
   */
  hasLiveToolShell(tmuxSession: string, fresh = false): boolean {
    const panePid = withSyncOp(() => execFileSync(
      this.config.tmuxPath,
      ['list-panes', '-t', `=${tmuxSession}:`, '-F', '#{pane_pid}'],
      { encoding: 'utf-8', timeout: 5000 }
    )).trim();
    if (!panePid || !/^\d+$/.test(panePid)) return false;
    const psOutput = this.psTableSync('pid,ppid,command', fresh);
    return SessionManager.computeHasLiveToolShell(panePid, psOutput);
  }

  /** Pure half of `hasLiveToolShell`: any descendant of `panePid` whose command
   *  is a Claude Code tool shell. */
  static computeHasLiveToolShell(panePid: string, psOutput: string): boolean {
    const children = new Map<string, Array<{ pid: string; command: string }>>();
    for (const line of psOutput.split('\n').slice(1)) {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
      if (!m) continue;
      const list = children.get(m[2]) ?? [];
      list.push({ pid: m[1], command: m[3] });
      children.set(m[2], list);
    }
    const seen = new Set<string>([panePid]);
    const queue = [panePid];
    while (queue.length > 0) {
      const parent = queue.shift()!;
      for (const c of children.get(parent) ?? []) {
        if (seen.has(c.pid)) continue;
        if (CLAUDE_TOOL_SHELL_PATTERN.test(c.command)) return true;
        seen.add(c.pid);
        queue.push(c.pid);
      }
    }
    return false;
  }

  /**
   * Async twin of hasActiveProcesses (§A) — the tmux list-panes goes through the
   * bounded wrapper and the process table is the shared async snapshot (so the
   * whole probe is off the event loop). The fail-safe is preserved EXACTLY: an
   * indeterminate list-panes, an unparseable pane PID, OR any failure resolves
   * to TRUE (assume active — never kill on an unprobeable process tree). The
   * pure tree-walk is the SAME `computeHasActiveProcesses` the sync path uses.
   */
  private async hasActiveProcessesAsync(tmuxSession: string, seen?: PaneRead): Promise<boolean> {
    try {
      const knownPid = seen?.panePid();
      const panes: TmuxOutcome = knownPid ? { state: 'success', stdout: knownPid } : await this.tmuxExecCoalesced('list-panes', tmuxSession, [
        'list-panes',
        '-t',
        `=${tmuxSession}:`,
        '-F',
        '#{pane_pid}',
      ]);
      // Indeterminate (slow/timed-out tmux) ⇒ fail-safe TRUE (don't kill). A
      // definitive-absent / parse failure of the pane PID is "no pane PID" ⇒
      // false, matching the sync version's `return false` on a bad PID.
      if (panes.state === 'indeterminate') return true;
      if (panes.state === 'definitely-absent') return false;
      const panePid = panes.stdout.trim();
      if (!panePid || !/^\d+$/.test(panePid)) return false;

      // One shared table (up to 2 s old, as in the sync path), not one `ps` per idle session per tick.
      const psOutput = await this.getPsSnapshotShared();
      return psOutput === null || this.computeHasActiveProcesses(panePid, psOutput);
    } catch {
      // If we can't check processes, assume active (fail-safe: don't kill)
      return true;
    }
  }

  /**
   * One idle tick of the settle-gate (monitoring.idleThrottleSettleGate), fed the
   * tick's existing pane capture — it never calls tmux itself. Returns 'handled'
   * when the caller must stop this session's idle handling for the tick (emitted
   * to the RateLimitSentinel, or a throttle is present-but-unsettled), and
   * 'continue' to proceed to the normal idle machinery. A null pane cannot come
   * from the monitor tick today (a null capture is never idle-at-prompt); if a
   * future caller passes one, the error row says so instead of a bare failure.
   */
  private idleThrottleSettleTick(tmuxSession: string, pane: string | null, now: number): 'handled' | 'continue' {
    const { action, nextState } = nextIdleThrottleAction(pane, this.idleThrottleSettle.get(tmuxSession), now);
    if (action === 'emit') {
      featureEvidence.record('monitoring.idleThrottleSettleGate', { kind: 'fired', reason: 'settled-handed-to-rate-limit-sentinel', context: { session: tmuxSession } });
      this.idleThrottleSettle.delete(tmuxSession);
      this.emit('rateLimitedAtIdle', tmuxSession);
      return 'handled';
    }
    if (action === 'wait') {
      if (!this.idleThrottleSettle.has(tmuxSession)) {
        featureEvidence.record('monitoring.idleThrottleSettleGate', { kind: 'held', reason: 'throttle-seen-waiting-to-settle', context: { session: tmuxSession } });
      }
      if (nextState) this.idleThrottleSettle.set(tmuxSession, nextState);
      return 'handled';
    }
    // 'fall-through': no current throttle in the settled window (a stale buffer
    // line) → clear tracking and proceed to the normal idle machinery.
    if (pane == null) {
      featureEvidence.recordAtMostEvery('monitoring.idleThrottleSettleGate', `read-failed:${tmuxSession}`, 3_600_000, {
        kind: 'error',
        reason: 'pane-read-failed',
        context: { session: tmuxSession, cause: 'no-tick-capture' },
      });
    } else if (this.idleThrottleSettle.has(tmuxSession)) {
      // The row the gate exists for: a throttle string that never settled gets no hand-off.
      featureEvidence.record('monitoring.idleThrottleSettleGate', { kind: 'held', reason: 'throttle-gone-before-settle-no-handoff', context: { session: tmuxSession } });
    }
    this.idleThrottleSettle.delete(tmuxSession);
    return 'continue';
  }

  // ── (§A) hot-path dispatchers: monitorTick awaits these. When
  // `tmuxAsyncEnabled` they run the bounded async twins (off the event loop);
  // when OFF they call the EXACT sync method, so the off-path is byte-for-byte
  // today's behavior (the await on an already-resolved value is a microtask, no
  // semantic change). Kept tiny so the conversion at each monitorTick callsite
  // is a one-line substitution. ────────────────────────────────────────────
  async captureOutputMaybeAsync(tmuxSession: string, lines?: number): Promise<string | null> {
    return this.tmuxAsyncEnabled
      ? this.captureOutputAsync(tmuxSession, lines)
      : this.captureOutput(tmuxSession, lines);
  }
  private async captureMeaningfulTailMaybeAsync(tmuxSession: string, lines: number): Promise<string | null> {
    return this.tmuxAsyncEnabled
      ? this.captureMeaningfulTailAsync(tmuxSession, lines)
      : this.captureMeaningfulTail(tmuxSession, lines);
  }
  private async hasActiveProcessesMaybeAsync(tmuxSession: string, seen?: PaneRead): Promise<boolean> {
    return this.tmuxAsyncEnabled
      ? this.hasActiveProcessesAsync(tmuxSession, seen)
      : this.hasActiveProcesses(tmuxSession);
  }
  private async detectCompletionMaybeAsync(tmuxSession: string, seen?: PaneRead): Promise<boolean> {
    return this.tmuxAsyncEnabled
      ? this.detectCompletionAsync(tmuxSession, seen)
      : this.detectCompletion(tmuxSession);
  }
  private async detectSessionCompletionMaybeAsync(session: Session): Promise<boolean> {
    return this.tmuxAsyncEnabled
      ? this.detectSessionCompletionAsync(session)
      : this.detectSessionCompletion(session);
  }
  private async recordBuildContextMaybeAsync(tmuxSession: string, seen?: PaneRead): Promise<void> {
    return this.tmuxAsyncEnabled
      ? this.recordBuildContextAsync(tmuxSession, seen)
      : void this.recordBuildContext(tmuxSession);
  }
  private async sendKeyMaybeAsync(tmuxSession: string, key: string): Promise<boolean> {
    return this.tmuxAsyncEnabled
      ? this.sendKeyAsync(tmuxSession, key)
      : this.sendKey(tmuxSession, key);
  }

  /**
   * Accumulated CPU-seconds of a session's non-baseline descendant processes.
   *
   * Unlike `hasActiveProcesses` (which checks process EXISTENCE only), this reads
   * each descendant's accumulated CPU time. Comparing two samples across a window
   * reveals whether the process actually USED CPU in the interval — the signal
   * StaleSessionBackstop needs to tell a wedged-but-ALIVE session (0% CPU, e.g. a
   * hung `codex exec --json` job) from one genuinely working. A wedged codex job
   * keeps a live process (so `hasActiveProcesses` reads true and the stale-session
   * escalation never fires), but its CPU-seconds stay flat — which this exposes.
   *
   * Returns NaN when the processes could not be read. That is "unknown", never "used
   * no CPU": the reaper then keeps the session, the backstop does not call it stale.
   */
  descendantCpuSeconds(tmuxSession: string, observedPid?: string): number {
    try {
      const panePid = observedPid ?? withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['list-panes', '-t', `=${tmuxSession}:`, '-F', '#{pane_pid}'],
        { encoding: 'utf-8', timeout: 5000 },
      )).trim();
      if (!panePid || !/^\d+$/.test(panePid)) return 0;

      const psOutput = this.psTableSync(PS_TABLE_COLUMNS);
      const procs = new Map<string, { ppid: string; time: string; command: string }>();
      for (const line of psOutput.split('\n').slice(1)) {
        const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
        if (m) procs.set(m[1], { ppid: m[2], time: m[3], command: m[4] });
      }

      // Same descendant tree-walk as hasActiveProcesses.
      const descendants: Array<{ time: string; command: string }> = [];
      const queue = [panePid];
      while (queue.length > 0) {
        const parent = queue.shift()!;
        for (const [pid, info] of procs) {
          if (info.ppid === parent && pid !== panePid) {
            descendants.push({ time: info.time, command: info.command });
            queue.push(pid);
          }
        }
      }

      let total = 0;
      for (const p of descendants) {
        if (BASELINE_PROCESS_PATTERNS.some(pattern => pattern.test(p.command))) continue;
        total += parseProcTimeToSeconds(p.time);
      }
      return total;
    } catch { /* @silent-fallback-ok: an unreadable process sample is unknown, and both callers treat it so */
      return Number.NaN;
    }
  }

  /**
   * Pane (shell) PID for each RUNNING session, keyed by instar session id.
   * Read-only: it issues ONE `tmux list-panes -a` for all running sessions (not
   * one blocking call per session) and returns whatever resolves — sessions
   * whose pane can't be read are simply omitted (never throws). Consumed by
   * ResourceSampler to attribute per-session
   * CPU/RSS. The pane shell PID is the root of the session's process tree, so a
   * caller measuring it (and its descendants, via `ps`) sees the session's load.
   */
  getRunningSessionPanePids(): Array<{ id: string; pid: number }> {
    const out: Array<{ id: string; pid: number }> = [];
    let running: Session[];
    try {
      running = this.state.listSessions({ status: 'running' });
    } catch {
      return out;
    }
    if (running.length === 0) return out; // no sessions: start no tmux, as before
    let table: string;
    try {
      table = withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['list-panes', '-a', '-F', '#{pane_pid} #{window_active} #{session_name}'],
        { encoding: 'utf-8', timeout: 5000 },
      ));
    } catch {
      /* @silent-fallback-ok: tmux busy / no server — omit the sessions, never throw */
      return out;
    }
    // Same answer the per-session `-t =name:` read gave: the pane of the
    // session's active window, and only when that window has exactly one pane.
    const pidsBySession = new Map<string, string[]>();
    for (const line of table.split('\n')) {
      // Space-separated: tmux prints a tab as `_` without a UTF-8 locale. The name is last, so a space in it is kept.
      const m = line.match(/^(\d+) 1 (.*)$/);
      if (!m) continue;
      const list = pidsBySession.get(m[2]) ?? [];
      list.push(m[1]);
      pidsBySession.set(m[2], list);
    }
    for (const s of running) {
      const pids = pidsBySession.get(s.tmuxSession);
      if (pids?.length === 1) out.push({ id: s.id, pid: Number(pids[0]) });
    }
    return out;
  }

  /**
   * Pure check: does this already-captured pane show Claude Code actively
   * working? Footer-hint based (see CLAUDE_WORKING_INDICATORS). Exposed so
   * callers that already hold a pane capture (e.g. verifyInjection) can reuse
   * the canonical signal without a second tmux capture. Public for unit tests.
   */
  paneShowsActiveWork(pane: string | null | undefined): boolean {
    return paneShowsClaudeWorking(pane);
  }

  /**
   * Is this session actively working right now? True when the captured pane
   * shows Claude Code's mid-turn footer ("esc to interrupt" / "tokens · esc" /
   * "ctrl+t to hide tasks") OR the session has a live, non-baseline child
   * process (a tool is running).
   *
   * The footer half is the discriminator that matters most for recovery: a
   * long extended-think on a large context shows the footer but spawns no
   * child process and writes nothing to the JSONL until the turn lands — which
   * is exactly the state the compaction-recovery loop used to misread as
   * "stuck" and re-inject into, burying the user's real message. A session
   * that is genuinely idle at its prompt, or one that has wedged and fast-fails
   * every turn, shows neither tell and returns false (recovery proceeds
   * unchanged). A Codex transfer needs positive evidence that it is idle.
   */
  isSessionActivelyWorking(tmuxSession: string, purpose?: 'topic-transfer'): boolean {
    try {
      if (purpose === 'topic-transfer') {
        const session = this.latestTopicSession(tmuxSession);
        if (session?.framework === CODEX_CLI_FRAMEWORK) return this.codexTransferBusy(tmuxSession);
      }
      if (!this.tmuxSessionExists(tmuxSession)) return false;
      const pane = this.captureOutput(tmuxSession, 30);
      if (this.paneShowsActiveWork(pane)) return true;
      return this.hasActiveProcesses(tmuxSession);
    } catch { /* @silent-fallback-ok: probe failure cannot positively claim active work */
      return false;
    }
  }

  /** A move needs an empty composer and a fresh process tree, both at poll and at close. */
  private codexTransferBusy(tmuxSession: string): boolean {
    return codexComposerIdleReading(this.captureCodexComposerFrame(tmuxSession)) !== 'confirmed-idle'
      || this.hasActiveProcesses(tmuxSession, true, undefined, true);
  }

  // ── swap-continuity-antithrash §4.1: the tri-state work-state probe ──────

  /** Shared short-TTL `ps -eo pid,ppid,command` snapshot. The work-gate probe
   *  frequency (deferred intents re-checked per tick + per-10 s reactive grace
   *  loops across a wave) must never fan out one `ps` fork per probe — every
   *  concurrent caller within the TTL reuses ONE process-table read (the §4.1
   *  one-ps-per-TTL mandate; the wiring test pins it). */
  private finalProcessCheck?: (tmux: string) => boolean;
  private psSnapshotShared: { pending: boolean; atMs: number; promise: Promise<string | null> } | null = null;
  private psSnapshotForkCount = 0;
  private readonly psSnapshotTtlMs = 2_000;

  /** Observability for the §12 wiring test: how many real `ps` forks the
   *  shared snapshot has issued. */
  get psSnapshotForks(): number {
    return this.psSnapshotForkCount;
  }

  private getPsSnapshotShared(maxAgeMs = this.psSnapshotTtlMs): Promise<string | null> {
    const now = Date.now();
    if (this.psSnapshotShared && (this.psSnapshotShared.pending || (now >= this.psSnapshotShared.atMs && now - this.psSnapshotShared.atMs < maxAgeMs))) {
      return this.psSnapshotShared.promise;
    }
    this.psSnapshotForkCount += 1;
    const prior = this.psTableSyncCache.get(PS_TABLE_COLUMNS);
    // Inside an async function: a start the system does not permit throws at once and would pass by the catch below.
    const promise = (async () => execFileAsync('ps', ['-eo', PS_TABLE_COLUMNS], {
      timeout: 5000,
      killSignal: 'SIGKILL' as const,
      maxBuffer: PS_TABLE_MAX_BUFFER,
    }))()
      .then(({ stdout }) => {
        // The sync probes ask for the same table; without this each starts its own `ps` and blocks for it.
        // Counted from its arrival: on a busy machine `ps` itself takes seconds, and a table already too old would be read again, blocking.
        if (!stdout.trim()) return null;
        // A direct check during the read takes precedence over this older sample.
        if (this.psTableSyncCache.get(PS_TABLE_COLUMNS) !== prior) return this.psTableSyncCache.get('pid,ppid,command')?.out ?? null;
        return this.rememberPsTable(Date.now(), stdout);
      })
      .catch(() => null);
    const shared = { atMs: now, pending: true, promise };
    this.psSnapshotShared = shared;
    void promise.then(() => { shared.pending = false; });
    return promise;
  }

  /**
   * Read the process table without blocking, so that the synchronous probes of the session a pass looks at next find
   * it (27 Dec 2026: they waited up to 4.4 s for `ps` with the whole server standing still). At half its lifetime it
   * is read anew, so it does not run out between those probes. A failed warm-up leaves the observer without a new sample.
   */
  async warmProcessTable(): Promise<void> {
    const half = this.psSnapshotTtlMs / 2;
    const known = this.psTableSyncCache.get(PS_TABLE_COLUMNS);
    if (!known || Date.now() - known.atMs >= half) await this.getPsSnapshotShared(half);
  }

  // Pin a single table for one synchronous evaluation. No await or action belongs inside.
  // Refuse the entire observation on a miss so no CPU or idle baseline advances.
  private observingProcesses = false;
  observeProcesses<T>(read: () => T): T | undefined {
    const at = this.psTableSyncCache.get(PS_TABLE_COLUMNS)?.atMs;
    const now = Date.now();
    if (at == null || now < at || now - at >= this.psSnapshotTtlMs) return undefined;
    const previous = this.observingProcesses;
    this.observingProcesses = true;
    try { return read(); } finally { this.observingProcesses = previous; }
  }

  /** Sync twin of the shared snapshot, for the synchronous per-session probes:
   *  one `ps` per TTL instead of one per session per probe (a
   *  40-session reaper pass read the whole process table 80 times on the main
   *  thread). A failed `ps` throws and is NOT remembered, so each probe keeps
   *  its own failure answer and the next call retries. */
  private readonly psTableSyncCache = new Map<string, { atMs: number; out: string }>();

  private psTableSync(columns: string, fresh = false): string {
    const now = Date.now();
    const hit = this.psTableSyncCache.get(columns);
    if (!fresh && this.observingProcesses) {
      if (!hit || (columns !== PS_TABLE_COLUMNS && columns !== 'pid,ppid,command')) throw new Error('No sampled process table');
      return hit.out;
    }
    if (!fresh && hit && now >= hit.atMs && now - hit.atMs < this.psSnapshotTtlMs) return hit.out;
    const readColumns = columns === 'pid,ppid,command' ? PS_TABLE_COLUMNS : columns;
    const out = withSyncOp(() => execFileSync(
      'ps', ['-eo', readColumns],
      { encoding: 'utf-8', timeout: 5000, maxBuffer: PS_TABLE_MAX_BUFFER },
    ), readColumns === PS_TABLE_COLUMNS ? 'ps' : 'ps.comm');
    if (readColumns !== PS_TABLE_COLUMNS) {
      this.psTableSyncCache.set(columns, { atMs: now, out });
      return out;
    }
    const withoutTime = this.rememberPsTable(now, out);
    return columns === PS_TABLE_COLUMNS ? out : withoutTime;
  }

  /** One read answers both questions: the rows with the processor time, and the same rows without it (returned). */
  private rememberPsTable(atMs: number, table: string): string {
    const withoutTime = table.replace(/^(\s*\d+\s+\d+)\s+(?:\d+-)?\d+:\d\d(?::\d\d)?(?:\.\d+)?(?=\s)/gm, '$1');
    this.psTableSyncCache.set(PS_TABLE_COLUMNS, { atMs, out: table });
    this.psTableSyncCache.set('pid,ppid,command', { atMs, out: withoutTime });
    return withoutTime;
  }

  /**
   * Tri-state in-flight work probe (swap-continuity-antithrash §4.1) — the
   * public async surface the SwapWorkGate composes. Unlike
   * `isSessionActivelyWorking` (which swallows its own failures to `false` —
   * the OPPOSITE resolution I7 requires for optimization callers), each leg
   * that cannot be read reports its own `indeterminate` instead of a silent
   * boolean, and the whole probe is event-loop-safe: coalesced tmux calls +
   * the shared ps snapshot, NEVER the synchronous execFileSync path.
   *
   *  - 'working'       — the pane shows Claude's mid-turn footer OR a live
   *                      non-baseline child process exists.
   *  - 'idle'          — every leg affirmatively reports no work (a
   *                      definitely-absent tmux session is affirmatively idle).
   *  - 'indeterminate' — a leg was attempted and could not be read.
   */
  async checkSessionWorkState(
    tmuxSession: string,
    opts?: {
      /** Count a framework's resident helper (Codex's code-mode host, Claude's git
       *  file watcher) as idle.
       *  Only the swap work gate sets it; see FRAMEWORK_RESIDENT_HELPER_PATTERNS
       *  for why the other readers of this probe do not. */
      residentHelpersIdle?: boolean;
      /** With Claude's footer affirmatively idle, count Claude's own tool
       *  shells (background Bash tasks, monitors) and what they started as
       *  idle. Only the swap work gate sets it; see CLAUDE_TOOL_SHELL_PATTERN. */
      ownBackgroundIdle?: boolean;
      /** Out-param: set true when ownBackgroundIdle turned a working read into
       *  idle, so the caller can tell the restarted session its background
       *  tasks and monitors ended. */
      report?: { ownBackgroundEnded?: boolean };
    },
  ): Promise<'working' | 'idle' | 'indeterminate'> {
    // Footer leg (the extended-think discriminator: a long think shows the
    // footer but spawns no child process and writes nothing to JSONL).
    let footer: 'working' | 'idle' | 'indeterminate';
    const cap = await this.tmuxExecCoalesced('capture-pane:30', tmuxSession, [
      'capture-pane',
      '-t',
      `=${tmuxSession}:`,
      '-p',
      '-S',
      '-30',
    ]);
    if (cap.state === 'success') {
      footer = paneShowsClaudeWorking(cap.stdout) ? 'working' : 'idle';
    } else if (cap.state === 'definitely-absent') {
      // The tmux session does not exist — affirmatively no in-flight work.
      return 'idle';
    } else {
      footer = 'indeterminate';
    }
    if (footer === 'working') return 'working';

    // Child-process leg — the batched path around the pure
    // computeHasActiveProcesses (deliberately NOT hasActiveProcessesAsync,
    // which folds failure to `true` — the wrong shape for this probe, §4.1).
    let proc: 'working' | 'idle' | 'indeterminate';
    const panes = await this.tmuxExecCoalesced('list-panes', tmuxSession, [
      'list-panes',
      '-t',
      `=${tmuxSession}:`,
      '-F',
      '#{pane_pid}',
    ]);
    if (panes.state === 'definitely-absent') {
      proc = 'idle';
    } else if (panes.state !== 'success') {
      proc = 'indeterminate';
    } else {
      const panePid = panes.stdout.trim();
      if (!panePid || !/^\d+$/.test(panePid)) {
        proc = 'idle';
      } else {
        const ps = await this.getPsSnapshotShared();
        const extraBaseline = opts?.residentHelpersIdle ? FRAMEWORK_RESIDENT_HELPER_PATTERNS : [];
        // A foreground Bash call always shows the working footer, so with the
        // footer read as idle a live Claude tool shell is a background task or
        // a monitor the session left running at its prompt, not a turn.
        const idleSubtrees = opts?.ownBackgroundIdle && footer === 'idle' ? [CLAUDE_TOOL_SHELL_PATTERN] : [];
        proc = ps === null ? 'indeterminate' : this.computeHasActiveProcesses(panePid, ps, extraBaseline, idleSubtrees) ? 'working' : 'idle';
        if (proc === 'idle' && ps !== null && idleSubtrees.length > 0 && opts?.report
          && this.computeHasActiveProcesses(panePid, ps, extraBaseline)) {
          opts.report.ownBackgroundEnded = true;
        }
      }
    }
    if (proc === 'working') return 'working';
    if (footer === 'indeterminate' || proc === 'indeterminate') return 'indeterminate';
    return 'idle';
  }

  /**
   * Capture the current output of a tmux session.
   */
  captureOutput(tmuxSession: string, lines: number = 100): string | null {
    try {
      // Note: use `=session:` (trailing colon) for pane-level tmux commands
      // RULE 3: EXEMPT — primitive output capture, not state detection. The
      // raw bytes returned here are consumed by callers (sentinels, watchdog)
      // that own the actual state-detection patterns and their canary/registry
      // coverage. This method is the transport layer.
      return withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['capture-pane', '-t', `=${tmuxSession}:`, '-p', '-S', `-${lines}`],
        { encoding: 'utf-8', timeout: 5000 }
      ));
    } catch {
      // @silent-fallback-ok — capture output, null handled by caller
      return null;
    }
  }

  /**
   * Capture the current output of a tmux session WITH ANSI escape sequences
   * (`capture-pane -e`) preserved.
   *
   * Exists for consumers that need the RENDERING of pane text, not just its
   * bytes — the F2 ghost-text exclusion in StuckInputSentinel reads the SGR
   * dim attribute to tell the harness's model-generated composer suggestion
   * (rendered dim, never typed) apart from genuinely stuck real input, which
   * are byte-identical once attributes are stripped. Returns null on any
   * capture failure, exactly like captureOutput.
   */
  // RULE 3: EXEMPT — primitive output capture (styled twin of captureOutput
  // above); the state-detection patterns live in the consumers.
  captureOutputAnsi(tmuxSession: string, lines: number = 100): string | null {
    try {
      return withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['capture-pane', '-t', `=${tmuxSession}:`, '-p', '-e', '-S', `-${lines}`],
        { encoding: 'utf-8', timeout: 5000 }
      ));
    } catch {
      // @silent-fallback-ok — capture output, null handled by caller
      return null;
    }
  }

  /** Complete visible Codex viewport plus race-checked tmux cursor geometry. */
  captureCodexComposerFrame(tmuxSession: string): CodexComposerFrame | null {
    const target = `=${tmuxSession}:`;
    const format = '#{cursor_x}|#{cursor_y}|#{pane_width}|#{pane_height}|#{alternate_on}|#{pane_in_mode}';
    try {
      const before = withSyncOp(() => execFileSync(this.config.tmuxPath,
        ['display-message', '-p', '-t', target, format], { encoding: 'utf8', timeout: 750 })).trim();
      const ansiViewport = withSyncOp(() => execFileSync(this.config.tmuxPath,
        ['capture-pane', '-p', '-e', '-t', target], { encoding: 'utf8', timeout: 750 }));
      const joinedViewport = withSyncOp(() => execFileSync(this.config.tmuxPath,
        ['capture-pane', '-p', '-J', '-t', target], { encoding: 'utf8', timeout: 750 }));
      const after = withSyncOp(() => execFileSync(this.config.tmuxPath,
        ['display-message', '-p', '-t', target, format], { encoding: 'utf8', timeout: 750 })).trim();
      const fields = before.split('|').map(Number);
      if (fields.length !== 6 || fields.some((field) => !Number.isSafeInteger(field))) return null;
      const [cursorX, cursorY, width, height, alternateOn, paneInMode] = fields;
      return {
        ansiViewport, joinedViewport, cursorX, cursorY, width, height,
        alternateOn: alternateOn === 1, paneInMode: paneInMode === 1,
        stableMetadata: before === after,
      };
    } catch { // @silent-fallback-ok: incomplete composer evidence fails closed
      return null;
    }
  }

  /** Async observer capture: concurrency is owned by CodexDeliveryObserver and
   * this entire four-sample frame has one 750ms wall-clock deadline. */
  async captureCodexComposerFrameAsync(tmuxSession: string): Promise<CodexComposerFrame | null> {
    const target = `=${tmuxSession}:`;
    const format = '#{cursor_x}|#{cursor_y}|#{pane_width}|#{pane_height}|#{alternate_on}|#{pane_in_mode}';
    const deadline = Date.now() + 750;
    const run = (args: string[]): Promise<string> => new Promise((resolve, reject) => {
      const timeout = Math.max(1, deadline - Date.now());
      execFile(this.config.tmuxPath, args, { encoding: 'utf8', timeout }, (err, stdout) => {
        if (err || Date.now() > deadline) reject(err ?? new Error('composer capture deadline exceeded'));
        else resolve(stdout);
      });
    });
    try {
      const before = (await run(['display-message', '-p', '-t', target, format])).trim();
      const [ansiViewport, joinedViewport] = await Promise.all([
        run(['capture-pane', '-p', '-e', '-t', target]),
        run(['capture-pane', '-p', '-J', '-t', target]),
      ]);
      const after = (await run(['display-message', '-p', '-t', target, format])).trim();
      const fields = before.split('|').map(Number);
      if (fields.length !== 6 || fields.some((field) => !Number.isSafeInteger(field))) return null;
      const [cursorX, cursorY, width, height, alternateOn, paneInMode] = fields;
      return {
        ansiViewport, joinedViewport, cursorX, cursorY, width, height,
        alternateOn: alternateOn === 1, paneInMode: paneInMode === 1,
        stableMetadata: before === after,
      };
    } catch { // @silent-fallback-ok: timeout/race is typed unknown evidence
      return null;
    }
  }

  /**
   * The last `lines` MEANINGFUL rows of a session's pane — blank-fill-immune.
   *
   * `capture-pane -S -N` returns the last N PHYSICAL rows, so in a tall pane
   * the meaningful text (idle prompt, modal, readiness marker) can sit above a
   * run of trailing blank rows and a small-N capture comes back entirely blank.
   * That made genuinely-idle sessions read as ACTIVE forever in the n=5 idle/
   * age checks (the #20/#47 inflated-blocker family; cycle-2 finding, task #77;
   * same class PR #818 fixed inside PromptGate). This captures a wider physical
   * window, trims trailing blanks (shared core/paneText semantics — interior
   * blanks preserved), and returns the last `lines` meaningful rows.
   */
  captureMeaningfulTail(tmuxSession: string, lines: number): string | null {
    const raw = this.captureOutput(tmuxSession, Math.max(lines * 4, 50));
    if (raw === null) return null;
    return meaningfulTail(raw, lines);
  }

  /**
   * Async twin of captureOutput (§A hot path) — bounded, SIGKILL-capped
   * capture-pane through the single-flight wrapper. Any non-success outcome
   * (indeterminate/absent/timeout) resolves to `null`, exactly like the sync
   * version's catch — the caller's null handling is byte-for-byte preserved.
   */
  async captureOutputAsync(tmuxSession: string, lines: number = 100): Promise<string | null> {
    // The line count is part of the single-flight key: two callers that want
    // different depths of the same pane must not be handed each other's capture
    // (a 12-line caller joining a 200-line read, or the reverse).
    const out = await this.tmuxExecCoalesced(`capture-pane:${lines}`, tmuxSession, [
      'capture-pane',
      '-t',
      `=${tmuxSession}:`,
      '-p',
      '-S',
      `-${lines}`,
    ]);
    return out.state === 'success' ? out.stdout : null;
  }

  /** Async twin of captureMeaningfulTail — async capture, SAME pure trim/tail. */
  private async captureMeaningfulTailAsync(tmuxSession: string, lines: number): Promise<string | null> {
    const raw = await this.captureOutputAsync(tmuxSession, Math.max(lines * 4, 50));
    if (raw === null) return null;
    return meaningfulTail(raw, lines);
  }

  /**
   * The raw last `rows` of a pane (no trim), for callers that derive more than one tail
   * from a single capture. 80 rows is enough to skip the blank padding a host draws
   * between a blocking menu and its bottom status line (17 rows, live 2026-10-19).
   */
  private async captureRawTailMaybeAsync(tmuxSession: string, rows: number): Promise<string | null> {
    return this.tmuxAsyncEnabled ? this.captureOutputAsync(tmuxSession, rows) : this.captureOutput(tmuxSession, rows);
  }

  /**
   * Transcript-activity probe — ground-truth liveness independent of the tmux
   * pane and process tree. A session doing MCP/tool work (e.g. driving Playwright)
   * runs that work OUT of the pane's process tree and, between tool calls, shows an
   * idle-looking prompt with no non-baseline child process — so the pane+procs
   * activity check reads it as idle and the age-kill terminal-reaped it mid-work
   * (2026-06-13 incident). The framework JSONL grows on every turn/tool event, so
   * a transcript modified within `withinMs` proves the session is alive and
   * producing. Returns true on a recent mtime; false on anything unprobeable
   * (no session id, '' path, missing file, stat error) — never block a kill on a
   * transcript we cannot read (the safe direction is to fall through to the
   * pane/procs verdict, not to keep a possibly-dead session alive forever).
   * A Codex session writes under its LIVE account home, never assumed to be ~/.codex
   * (25 Dec 2026: the running ones were elsewhere, so this always answered false).
   */
  /** Frameworks whose closed-headless-lane fallback has already been disclosed. */
  private readonly closedHeadlessLaneDisclosed = new Set<string>();

  /** A helper's limit is never evidence that the session serving the topic is
   * unable to reply. Corroborate the exact main transcript and account home. */
  confirmSessionUsageLimit(tmuxSession: string): string | false {
    const t = limitEvidenceTranscript(this, this.config.projectDir, tmuxSession);
    if (!t) return false;
    return confirmSessionUsageLimit(t.path, t.claudeSessionId) ? t.claudeSessionId : false;
  }

  /**
   * The account's usage-wall banner text when the exact session's own
   * transcript ends on the provider's usage-wall error (not a server
   * throttle), else null. The SessionWatchdog uses it as the primary wall
   * signal, with the pane banner as corroboration — pane rows alone broke
   * every time Claude Code changed its layout (fb-f8b946ae-597).
   */
  usageWallFromTranscript(tmuxSession: string): string | null {
    const t = limitEvidenceTranscript(this, this.config.projectDir, tmuxSession);
    if (!t) return null;
    return sessionUsageWallFromTranscript(t.path, t.claudeSessionId);
  }

  /**
   * Last-modified time of the session's framework transcript, in ms, or null when
   * it cannot be read (no session id, no resolvable path, missing file, stat
   * error). Used to corroborate a persisted idle-start instant: a transcript
   * modified AFTER it proves the session worked since then.
   */
  transcriptMtimeMs(session: Session): number | null {
    try {
      const sessionId = session.claudeSessionId;
      if (!sessionId) return null;
      const jsonlPath = session.framework === CODEX_CLI_FRAMEWORK ? this.codexRolloutPathForSession(session, true) : resolveFrameworkTranscriptPath({
        framework: session.framework ?? 'claude-code',
        sessionId,
        projectDir: session.cwd ?? this.config.projectDir,
      });
      if (!jsonlPath) return null;
      return fs.statSync(jsonlPath).mtimeMs;
    } catch {
      // @silent-fallback-ok — an unreadable transcript is NOT corroboration;
      // resolveIdleSinceSeed treats null as "cannot refute", and the seed is
      // still bounded by the persisted instant itself.
      return null;
    }
  }

  /**
   * Start a session's idle clock, preferring the DURABLE instant on the record so
   * the clock survives a server restart (the 2026-10-22 sagemind saturation: an
   * in-memory-only clock never reaches the 240-minute topic-bound threshold on an
   * agent that restarts every ~30 minutes, so idle conversations are never closed
   * and every slot fills). Every uncertainty falls back to `now`, which is the
   * pre-existing behaviour — a seeded clock only ever brings a kill FORWARD, so
   * the safe direction is to start fresh.
   */
  private seedIdleClock(session: Session, now: number): void {
    const verdict = resolveIdleSinceSeed({
      persistedIdleSince: session.idleSince,
      transcriptMtimeMs: this.transcriptMtimeMs(session),
      now,
    });
    const seedAt = verdict.seedAtMs ?? now;
    this.idlePromptSince.set(session.id, seedAt);
    if (verdict.seedAtMs != null) {
      console.log(
        `[SessionManager] Session "${session.name}" idle clock resumed from its recorded start ` +
        `(${Math.round((now - seedAt) / 60_000)}m idle across a restart).`
      );
      return;
    }
    // Fresh episode (or an unusable recorded value) — record this instant so the
    // NEXT restart can resume from it. The snapshot is kept in sync so the rest
    // of this tick sees the same value the disk holds.
    const iso = new Date(seedAt).toISOString();
    session.idleSince = iso;
    this.persistIdleSince(session, iso);
  }

  /**
   * End a session's idle episode: drop the in-memory clock AND the durable
   * instant, so a later restart cannot resurrect a stale clock for a session that
   * has since done work.
   */
  private clearIdleClock(session: Session): void {
    this.idlePromptSince.delete(session.id);
    delete session.idleSince;
    this.persistIdleSince(session, undefined);
  }

  /**
   * Write `idleSince` onto the FRESH on-disk record, never onto the monitor
   * loop's snapshot. The loop's `session` is a shallow copy taken at tick start
   * and can be seconds stale by the time a later session is reached; saving it
   * back whole (status 'running' included) could resurrect a record that a
   * mid-tick kill-to-respawn had already replaced under the SAME tmux name —
   * `saveSession`'s supersede pass would then close the NEW live record and
   * leave the pane tracked by the stale one (second-pass review finding). So:
   * read the record as it is now, refuse unless it is still the same running
   * session, change only this one field, and save that. `getSession` and
   * `saveSession` have no await between them, so a concurrent in-process
   * field write (claudeSessionId, confinedDeliveredAt) is not dropped either.
   * A no-op when the field already holds the value.
   */
  private persistIdleSince(snapshot: Session, idleSince: string | undefined): void {
    try {
      const fresh = this.state.getSession(snapshot.id);
      if (!fresh || fresh.status !== 'running' || fresh.tmuxSession !== snapshot.tmuxSession) return;
      if ((fresh.idleSince ?? undefined) === idleSince) return;
      if (idleSince == null) delete fresh.idleSince;
      else fresh.idleSince = idleSince;
      this.state.saveSession(fresh);
    } catch {
      // @silent-fallback-ok — a failed persist only costs the restart-resume of
      // this one clock (today's behaviour), never a wrong kill; on a standby the
      // save throws by design.
    }
  }

  /** Like persistIdleSince: only this field, on the record as it is now, and only while it is still this running session. */
  private persistOpenQuestion(snapshot: Session, question: Session['openQuestion']): void {
    if (!question && !snapshot.openQuestion) return; // the usual case costs no read
    snapshot.openQuestion = question;
    const fresh = this.state.getSession(snapshot.id);
    if (!fresh || fresh.status !== 'running' || fresh.tmuxSession !== snapshot.tmuxSession || fresh.openQuestion?.since === question?.since) return;
    fresh.openQuestion = question;
    this.state.saveSession(fresh);
  }

  isTranscriptRecentlyActive(session: Session, withinMs: number): boolean {
    try {
      const sessionId = session.claudeSessionId;
      if (!sessionId) return false;
      const jsonlPath = session.framework === CODEX_CLI_FRAMEWORK ? this.codexRolloutPathForSession(session, true) : resolveFrameworkTranscriptPath({
        framework: session.framework ?? 'claude-code',
        sessionId,
        projectDir: session.cwd ?? this.config.projectDir,
        ...this.claudeConfigHomeOption(session),
      });
      if (!jsonlPath) return false;
      const stat = fs.statSync(jsonlPath);
      return Date.now() - stat.mtimeMs < withinMs;
    } catch {
      // @silent-fallback-ok — an unprobeable transcript is NOT evidence of
      // activity; fall through to the pane/procs verdict rather than pinning a
      // possibly-dead session alive on a read error.
      return false;
    }
  }

  /**
   * The corroborated DRAIN observations for a duplicate-session stand-down
   * (docs/specs/duplicate-session-standdown.md §Drained-close). The I/O half of
   * `evaluateDrain`, which owns the actual verdict.
   *
   * Every leg is allowed to answer `null` = COULD NOT DETERMINE, and the verdict
   * function resolves any such answer to NOT drained. That is deliberate: this
   * feeds a decision to CLOSE a session, so an unprobeable pane or an unreadable
   * transcript must read as "wait", never as "quiet".
   */
  standDownDrainObservations(
    session: Session,
    drainBoundaryAt: number,
  ): import('./standDownDrain.js').DrainObservations {
    const output = (() => {
      try { return this.captureOutput(session.tmuxSession, 40); } catch { return null; /* @silent-fallback-ok — unreadable pane ⇒ NULL leg ⇒ evaluateDrain resolves to NOT drained (wait) */ }
    })();
    // IDLE_PROMPT_PATTERNS alone corroborates NOTHING here: those are status-bar
    // strings ("bypass permissions on", "shift+tab to cycle") that are present
    // whether or not a turn is in flight — which is why every other consumer in
    // this repo pairs them with a second signal and never trusts them alone. The
    // precise signal for "a turn is running right now" is the footer hint, and it
    // already exists as paneShowsClaudeWorking. Without this the pane leg was
    // effectively always true, and a session mid-turn could satisfy the whole
    // "corroborated" drain predicate.
    const idleAtPrompt = output == null || output === ''
      ? null
      : (IDLE_PROMPT_PATTERNS.some((p) => output.includes(p)) && !paneShowsClaudeWorking(output));

    // The process tree, with the resident MCP stack excluded — see
    // standDownDrain.drainProcessShape for why `hasActiveProcesses` is the wrong
    // probe here (a browser MCP would keep every session un-drained forever).
    const processWorking = (() => {
      try {
        const panePid = withSyncOp(() => execFileSync(
          this.config.tmuxPath,
          ['list-panes', '-t', `=${session.tmuxSession}:`, '-F', '#{pane_pid}'],
          { encoding: 'utf-8', timeout: 5000 },
        )).trim();
        const psOutput = this.psTableSync('pid,ppid,command');
        const shape = drainProcessShape(panePid, psOutput);
        return shape === null ? null : shape.working;
      } catch { return null; /* @silent-fallback-ok — unknown tree ⇒ NOT drained (wait) */ }
    })();

    const transcript = this.readTranscriptTailSinceBoundary(session, drainBoundaryAt);
    return {
      idleAtPrompt,
      processWorking,
      transcriptGrew: transcript === null ? null : transcript.grew,
      growthIsBlockEchoOnly: transcript?.growthIsBlockEchoOnly ?? false,
      nonAllowlistedCallsSinceBoundary: transcript?.nonAllowlistedCalls ?? 0,
    };
  }

  /** Bounded tail read of the framework transcript, parsed for the two
   *  transcript-derived drain legs. `null` = could not read ⇒ NOT drained. */
  private readTranscriptTailSinceBoundary(
    session: Session,
    drainBoundaryAt: number,
  ): { grew: boolean; growthIsBlockEchoOnly: boolean; nonAllowlistedCalls: number } | null {
    try {
      const sessionId = session.claudeSessionId;
      if (!sessionId) return null;
      const jsonlPath = resolveFrameworkTranscriptPath({
        framework: session.framework ?? 'claude-code',
        sessionId,
        projectDir: session.cwd ?? this.config.projectDir,
        ...this.claudeConfigHomeOption(session),
      });
      if (!jsonlPath) return null;
      const stat = fs.statSync(jsonlPath);
      // Bounded: a transcript can be hundreds of MB and this runs on a cadence.
      const TAIL_BYTES = 512 * 1024;
      const start = Math.max(0, stat.size - TAIL_BYTES);
      const fd = fs.openSync(jsonlPath, 'r');
      let raw: string;
      try {
        const buf = Buffer.alloc(Math.min(TAIL_BYTES, stat.size));
        fs.readSync(fd, buf, 0, buf.length, start);
        raw = buf.toString('utf-8');
      } finally { fs.closeSync(fd); }
      // A partial first line from the byte-offset read is dropped, not guessed.
      const lines = raw.split('\n').slice(start > 0 ? 1 : 0);
      const parsed: Array<Record<string, unknown>> = [];
      for (const l of lines) {
        if (!l.trim()) continue;
        try { parsed.push(JSON.parse(l) as Record<string, unknown>); } catch { /* @silent-fallback-ok — a torn JSONL line is not evidence of anything; the other legs still gate the verdict */ }
      }
      return analyseTranscriptSinceBoundary(parsed, drainBoundaryAt);
    } catch {
      return null; // @silent-fallback-ok — unreadable ⇒ NOT drained (wait)
    }
  }

  private currentPaneCwd(tmuxSession: string): string | null {
    try {
      const out = withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['display-message', '-p', '-t', `=${tmuxSession}:`, '#{pane_current_path}'],
        { encoding: 'utf-8', timeout: 2000 },
      )).trim();
      return out || null;
    } catch {
      // @silent-fallback-ok — cwd tracking is best-effort enrichment for respawn recovery
      return null;
    }
  }

  /**
   * Async twin of currentPaneCwd (§A) — preserves the LIGHTER 2000ms budget the
   * sync version uses (cwd tracking is best-effort enrichment, not a liveness
   * probe). A distinct op key (`display-message-cwd`) keeps single-flight from
   * coalescing this `pane_current_path` probe with the liveness
   * `pane_current_command` probe of the same session. Non-success ⇒ null.
   */
  private async currentPaneCwdAsync(tmuxSession: string): Promise<string | null> {
    const out = await this.tmuxExecCoalesced(
      'display-message-cwd',
      tmuxSession,
      ['display-message', '-p', '-t', `=${tmuxSession}:`, '#{pane_current_path}'],
      { timeoutMs: 2000 },
    );
    if (out.state !== 'success') return null;
    const trimmed = out.stdout.trim();
    return trimmed || null;
  }

  private recordBuildContext(tmuxSession: string): void {
    if (!this.buildContextStore) return;
    const currentCwd = this.currentPaneCwd(tmuxSession);
    if (!currentCwd) return;
    try {
      this.buildContextStore.record(tmuxSession, this.config.projectDir, currentCwd);
    } catch (err) {
      console.warn(`[SessionManager] Failed to record build context for "${tmuxSession}": ${err instanceof Error ? err.message : String(err)}`);
      featureEvidence.recordAtMostEvery('sessions.respawnBuildContext', `capture-failed|${tmuxSession}`, 60 * 60 * 1000, { kind: 'error', reason: 'capture-failed', context: { tmuxSession, errorName: err instanceof Error ? err.name : 'unknown' } });
    }
  }

  /** Async twin of recordBuildContext — async cwd probe, SAME persistence. */
  private async recordBuildContextAsync(tmuxSession: string, seen?: PaneRead): Promise<void> {
    if (!this.buildContextStore) return;
    const currentCwd = seen?.cwd || await this.currentPaneCwdAsync(tmuxSession);
    if (!currentCwd) return;
    try {
      this.buildContextStore.record(tmuxSession, this.config.projectDir, currentCwd);
    } catch (err) {
      console.warn(`[SessionManager] Failed to record build context for "${tmuxSession}": ${err instanceof Error ? err.message : String(err)}`);
      featureEvidence.recordAtMostEvery('sessions.respawnBuildContext', `capture-failed|${tmuxSession}`, 60 * 60 * 1000, { kind: 'error', reason: 'capture-failed', context: { tmuxSession, errorName: err instanceof Error ? err.name : 'unknown' } });
    }
  }

  private withBuildContextRestoreNote(
    tmuxSession: string,
    initialMessage: string | undefined,
    resumeSessionId: string | undefined,
  ): string | undefined {
    if (!resumeSessionId || !this.buildContextStore) return initialMessage;
    const restore = this.buildContextStore.getRestore(tmuxSession);
    if (!restore) {
      featureEvidence.record('sessions.respawnBuildContext', { kind: 'held', reason: 'no-usable-context-on-resume', context: { tmuxSession } });
      return initialMessage;
    }
    console.log(`[SessionManager] Restoring build context for "${tmuxSession}" from ${restore.entry.currentCwd}`);
    featureEvidence.record('sessions.respawnBuildContext', { kind: 'fired', reason: 'context-restored-on-resume', context: { tmuxSession, contextAgeMs: Date.now() - restore.entry.updatedAt } });
    return [restore.note, initialMessage].filter(Boolean).join('\n\n');
  }

  /**
   * Resolve the IntelligenceFramework a tmux session was spawned under
   * by reading the INSTAR_FRAMEWORK env we set in its tmux env block.
   * Cached so repeated injections don't re-shell out. Returns null when
   * the env isn't present (legacy sessions, non-instar tmux sessions).
   */
  private readonly sessionFrameworkCache = new Map<string, IntelligenceFramework | null>();
  /** Invalidate cached framework for a tmux name. runBoundedNewSession does this for every
   *  new tmux session; this stays for callers that kill a session by hand (the /route switch). */
  clearSessionFrameworkCache(tmuxSession: string): void {
    this.sessionFrameworkCache.delete(tmuxSession);
  }
  /** Public accessor for a session's resolved intelligence framework
   *  (claude-code | codex-cli), or undefined if it can't be determined.
   *  Cached per session. Used by sentinel wiring to pick the right
   *  activity-signal patterns when classifying a captured frame. */
  frameworkForSession(tmuxSession: string): IntelligenceFramework | undefined {
    return this.getSessionFramework(tmuxSession) ?? undefined;
  }
  private getSessionFramework(tmuxSession: string): IntelligenceFramework | null {
    if (this.sessionFrameworkCache.has(tmuxSession)) {
      return this.sessionFrameworkCache.get(tmuxSession) ?? null;
    }
    let resolved: IntelligenceFramework | null = null;
    try {
      const out = withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['show-environment', '-t', `=${tmuxSession}`, 'INSTAR_FRAMEWORK'],
        { encoding: 'utf-8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] },
      )).trim();
      const value = out.startsWith('INSTAR_FRAMEWORK=') ? out.slice('INSTAR_FRAMEWORK='.length) : '';
      if (value === 'claude-code' || value === 'codex-cli') {
        resolved = value;
      }
    } catch {
      // @silent-fallback-ok — framework lookup is advisory; injection
      // falls back to the Claude path which is correct for the default
      // and conservative for unknown frameworks.
    }
    this.sessionFrameworkCache.set(tmuxSession, resolved);
    return resolved;
  }

  /**
   * Resolve a running session's REAL login slot (its live `CLAUDE_CONFIG_DIR`)
   * by reading the tmux env we set in its session env block at spawn. This is
   * the authoritative config home the session is ACTUALLY running on — which is
   * exactly what the MissingLoginSessionDetector must correlate on. The recorded
   * `subscriptionAccountId` is NOT a reliable proxy: under identity drift the
   * recorded account diverges from the config home the session really runs on
   * (2026-07-22 justin-gmail incident — a session recorded `adriana` while its
   * `CLAUDE_CONFIG_DIR` was the login-missing justin-gmail slot), and resolving
   * via the account would land on the wrong slot and miss the gap entirely.
   *
   * Mirrors getSessionFramework's tmux-env read: bounded (2s timeout), funneled
   * through withSyncOp so the in-flight marker sees the block, and fail-toward-
   * silence — any error / missing var returns undefined (the caller then skips
   * the session; a guessed/empty config home would be a false correlation). NOT
   * cached: a quota-aware swap or a respawn can re-point a live name at a new
   * slot, so this reads fresh each tick (a handful of sessions, cheap + bounded).
   */
  /**
   * The `configHome` resolver option for a claude-code session, read from its
   * LIVE `CLAUDE_CONFIG_DIR` (see configHomeForSession). A pool-routed session
   * keeps its transcript under that home, so every transcript probe that
   * omits it reads "no transcript" for a session that is alive (the age-kill
   * liveness protection and drain probes were structural no-ops for pooled
   * claude sessions). Non-claude frameworks and an unreadable env yield no
   * option, which preserves the default-home path exactly.
   */
  private claudeConfigHomeOption(session: Session): { configHome?: string } {
    if ((session.framework ?? 'claude-code') !== 'claude-code' || !session.tmuxSession) return {};
    const configHome = this.configHomeForSession(session.tmuxSession);
    return configHome ? { configHome } : {};
  }

  configHomeForSession(tmuxSession: string, opts?: { defaultWhenUnset?: boolean; defaultWhenAbsent?: boolean }): string | undefined {
    try {
      const out = withSyncOp(() => execFileSync(
        this.config.tmuxPath,
        ['show-environment', '-t', `=${tmuxSession}`, 'CLAUDE_CONFIG_DIR'],
        { encoding: 'utf-8', timeout: 2000, stdio: ['ignore', 'pipe', 'pipe'] },
      )).trim();
      const prefix = 'CLAUDE_CONFIG_DIR=';
      if (out.startsWith('-CLAUDE_CONFIG_DIR') && opts?.defaultWhenUnset) {
        // Explicitly unset in the session → the spawn used the process-level default.
        return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
      }
      if (!out.startsWith(prefix)) return undefined; // unset (tmux prints `-CLAUDE_CONFIG_DIR`) or absent
      const value = out.slice(prefix.length).trim();
      return value.length > 0 ? value : undefined;
    } catch (err) {
      // `defaultWhenAbsent`: the variable was never set in this session at all (tmux exits 1 with
      // "unknown variable"), as on an agent with one login and no pool (nimbus, 2026-11-07). The
      // session then runs on the process default, exactly like the explicitly-unset case above.
      // Only readers that verify what they find there (a transcript row for the exact session id)
      // opt in; any other tmux failure still yields undefined.
      const stderr = String((err as { stderr?: unknown })?.stderr ?? '');
      if (opts?.defaultWhenAbsent && /unknown variable/i.test(stderr)) {
        return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
      }
      // @silent-fallback-ok — config-home lookup is fail-toward-silence: the
      // detector skips a session it can't place rather than guess a slot.
      return undefined;
    }
  }

  /**
   * Send input to a running tmux session.
   */
  /**
   * True when the last message this process accepted for `tmuxSession` was
   * queued in the delivery ledger rather than typed (the pane was busy, or an
   * older message of the conversation was still waiting). Read once: the flag
   * is cleared as it is returned. Read it straight after the accepting call;
   * the drain types the message later (CMT-2795).
   */
  consumeQueuedNotTyped(tmuxSession: string): boolean {
    return this.queuedNotTyped.delete(tmuxSession);
  }

  /**
   * True when the last message for `tmuxSession` was refused before anything was
   * typed into its pane (confined pane, shutting down, or a Codex delivery that
   * could not be journaled or verified). Such a false is a certain refusal, not a
   * send that may have half-landed. Read once, straight after the refusing call (CMT-2792).
   */
  consumeRefusedBeforeTyping(tmuxSession: string): boolean {
    return this.refusedBeforeTyping.delete(tmuxSession);
  }

  /** The transport state of one delivery-ledger row, or null when there is no ledger or no row (CMT-2795 close replay). */
  inboundDeliveryTransportState(conversationId: string, deliveryId: string): string | null {
    if (!this.inboundDeliveries) return this.endedAtSwitchOff.has(`${conversationId}\0${deliveryId}`) ? 'dispatch-failed' : null;
    try { return this.inboundDeliveries.get(conversationId, deliveryId)?.transportState ?? null; }
    catch { return null; /* @silent-fallback-ok: unreadable reads as unknown, and unknown replays nothing */ }
  }

  /**
   * A session's first message was left queued (CMT-2795): the ledger now holds it, but the drain
   * serves only sessions with a rollout id, which this session gets only from that first turn.
   * Check once, just after the never-started grace has passed: if the session still has no
   * rollout id, ask for its restart (bounded by codexNeverStartedPolicy), so the waiting message
   * reaches a typed or sender-visible outcome without needing another message to arrive.
   */
  private scheduleNeverStartedRecheck(session: Session, atMs?: number): void {
    // One pending recheck per session incarnation; the chain re-arms itself until the session
    // starts, ends, or the bounded policy reports it (codexNeverStartedPolicy), so a quiet session
    // is never left between a cooldown and its next allowed restart.
    if (this.neverStartedRecheckArmed.has(session.id)) return;
    const startedMs = Date.parse(session.startedAt ?? '');
    const target = atMs ?? (Number.isFinite(startedMs) ? startedMs + CODEX_NEVER_STARTED_GRACE_MS + 5_000 : Date.now() + CODEX_NEVER_STARTED_GRACE_MS);
    this.neverStartedRecheckArmed.add(session.id);
    const timer = setTimeout(() => {
      this.neverStartedRecheckArmed.delete(session.id);
      try {
        const now = this.state.listSessions({ status: 'running' }).find((s) => s.id === session.id);
        if (!now || now.claudeSessionId || (now.framework ?? CLAUDE_CODE_FRAMEWORK) !== CODEX_CLI_FRAMEWORK) return;
        this.noteCodexNeverStarted(now);
        const next = this.nextNeverStartedEligibleAt(now.tmuxSession);
        if (next !== null) this.scheduleNeverStartedRecheck(now, next + 5_000);
      } catch (err) {
        console.error(`[SessionManager] Never-started recheck for "${session.tmuxSession}" failed: ${err instanceof Error ? err.message : String(err)}`);
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.codexNeverStarted',
          primary: `Recheck whether the Codex session "${session.tmuxSession}" started, and restart it if not`,
          fallback: 'This recheck did not run; the next message to the session or the next drain pass re-arms it',
          reason: `never-started recheck failed: ${err instanceof Error ? err.message : String(err)}`,
          impact: `A queued first message for "${session.tmuxSession}" may wait until another message arrives.`,
        });
      }
    }, Math.max(1_000, target - Date.now()));
    timer.unref?.();
  }

  /** When the bounded policy next allows a restart for this name, or null once it has reported and stopped. */
  private nextNeverStartedEligibleAt(tmuxSession: string): number | null {
    if (this.codexNeverStartedExhausted.has(tmuxSession)) return null;
    const history = this.codexNeverStartedFlagged.get(tmuxSession) ?? [];
    if (history.length === 0) return Date.now() + CODEX_NEVER_STARTED_GRACE_MS;
    return history[history.length - 1] + CODEX_NEVER_STARTED_REFLAG_MS;
  }

  /**
   * `fromPerson`: a person typed this (dashboard, phone, a pasted sign-in code). It may answer a menu; every other
   * text waits until the menu is closed.
   */
  sendInput(tmuxSession: string, input: string, onSubmitted?: () => void, fromPerson = false): boolean {
    // One production injection funnel. Historically this method duplicated a
    // raw `tmux send-keys` implementation and silently bypassed the Stage-B
    // journal/lock used by injectMessage(). Every in-process caller now reaches
    // the same rawInject authority; InputGuard remains the responsibility of
    // the external injectMessage boundary.
    return this.rawInject(tmuxSession, input, undefined, undefined, onSubmitted, undefined, undefined, false, undefined, fromPerson, fromPerson);
  }

  /** Privacy-safe lifecycle counts for authenticated diagnostics. */
  /**
   * The ONE place a claude-code launch binary is chosen (CMT-798). Other
   * frameworks pass through untouched. On a retained hit the path returned is
   * the per-version copy; on any retainer fallback it is `binaryPath` itself
   * (the retainer already logged why, loudly). Also schedules a throttled,
   * non-blocking prune of unused old versions — prune never deletes a version
   * a live process maps.
   */
  /**
   * Build a session's launch record from the EXACT tmux argument list about to be spawned
   * (docs/specs/job-launch-intent-record.md §3, "Verify the state, not its symbol"), and return
   * that list unchanged so the call site passes it straight to `execFileSync`.
   *
   * Every `applied` entry the builder reported is corroborated against the final arguments: an
   * env entry (`NAME=value`) must be the last `-e NAME=...` value, an argv entry must appear among
   * the launch argv (from the launched binary on), as a token or a `key="value"` assignment. If any
   * cannot be found, no record is written (the scheduler then logs an `error`), never a fabricated
   * one. The record carries the validated requested value only, never raw input; `cliVersion` is
   * the cached value or 'unknown' (the async probe patches it later, never delaying the spawn).
   * Signal only: a failure here never blocks the spawn.
   */
  private captureLaunchRecord(
    sink: { launch?: JobRunLaunch },
    binaryPath: string,
    outcome: Partial<LaunchIntentOutcome>,
    requestedThinkingMode: unknown,
    tmuxArgs: string[],
    requestedAdvisorModel?: unknown,
    requestedCodeMode?: unknown,
  ): string[] {
    try {
      const applied = outcome.applied ?? [];
      const advisorClamp = clampAdvisorModel(requestedAdvisorModel);
      // job-advisor-model backstop: both job lanes' builders record the advisor themselves; a
      // future launch path that never handles it still says so, so a requested advisor is never
      // silently absent from the record.
      const advisorHandled = [...applied, ...(outcome.dropped ?? [])].some((e) => e.feature === 'advisorModel');
      const droppedAdv = advisorClamp.model && !advisorHandled
        ? [...(outcome.dropped ?? []), { feature: 'advisorModel' as const, requestedValue: advisorClamp.model, reason: 'not-supported' as const }]
        : outcome.dropped ?? [];
      // job-code-mode backstop: a launch that never handled a requested `on` (a confined spawn)
      // says so too.
      const codeModeHandled = [...applied, ...droppedAdv].some((e) => e.feature === 'codeMode');
      const dropped = clampCodeMode(requestedCodeMode).mode === 'on' && !codeModeHandled
        ? [...droppedAdv, { feature: 'codeMode' as const, requestedValue: 'on' as const, reason: 'not-supported' as const }]
        : droppedAdv;
      const binaryAt = tmuxArgs.indexOf(binaryPath);
      const launchArgv = binaryAt >= 0 ? tmuxArgs.slice(binaryAt) : [];
      const env = new Map<string, string>();
      const envEnd = binaryAt >= 0 ? binaryAt : tmuxArgs.length;
      for (let i = 0; i < envEnd - 1; i++) {
        if (tmuxArgs[i] !== '-e') continue;
        const pair = tmuxArgs[i + 1];
        const eq = pair.indexOf('=');
        if (eq > 0) env.set(pair.slice(0, eq), pair.slice(eq + 1));
      }
      // A confined spawn starts the CLI through `/usr/bin/env -i <pairs> <binary>`: the CLI sees
      // ONLY those pairs, so the tmux `-e` flags do not reach it. Corroborate against the pairs.
      const envI = tmuxArgs.indexOf('/usr/bin/env');
      if (envI >= 0 && envI < envEnd && tmuxArgs[envI + 1] === '-i') {
        env.clear();
        for (let i = envI + 2; i < envEnd; i++) {
          const eq = tmuxArgs[i].indexOf('=');
          if (eq > 0) env.set(tmuxArgs[i].slice(0, eq), tmuxArgs[i].slice(eq + 1));
        }
      }
      const corroborated = applied.every((a) => {
        if (a.channel === 'env') {
          const eq = a.value.indexOf('=');
          return eq > 0 && env.get(a.value.slice(0, eq)) === a.value.slice(eq + 1);
        }
        // job-advisor-model: an advisor value must follow its own flag, so `--model opus` can
        // never stand in for a missing `--advisor opus`.
        if (a.feature === 'advisorModel') return launchArgv.some((t, i) => i > 0 && t === a.value && launchArgv[i - 1] === '--advisor');
        return launchArgv.some((t, i) => i > 0 && (t === a.value || t.endsWith(`=${JSON.stringify(a.value)}`)));
      });
      if (binaryAt < 0 || !corroborated) {
        console.warn('[SessionManager] launch record not written: the final launch did not carry what the builder reported');
        return tmuxArgs;
      }
      const clamp = clampThinkingMode(requestedThinkingMode);
      sink.launch = boundLaunchRecord({
        cliVersion: this.cliVersionReader.cached(binaryPath),
        requested: {
          ...(clamp.mode ? { thinkingMode: clamp.mode } : {}),
          ...(advisorClamp.model ? { advisorModel: advisorClamp.model } : {}),
          ...(clampCodeMode(requestedCodeMode).mode ? { codeMode: clampCodeMode(requestedCodeMode).mode } : {}),
        },
        applied: applied.map((a) => ({ ...a })),
        dropped: dropped.map((d) => ({ ...d })),
      });
      if (this.launchBinaries.size >= SessionManager.LAUNCH_BINARIES_MAX) {
        const oldest = this.launchBinaries.keys().next().value;
        if (oldest !== undefined) this.launchBinaries.delete(oldest);
      }
      const sessionIdFlag = tmuxArgs.find((t) => t.startsWith('INSTAR_SESSION_ID='));
      if (sessionIdFlag) this.launchBinaries.set(sessionIdFlag.slice('INSTAR_SESSION_ID='.length), binaryPath);
    } catch (err) {
      // @silent-fallback-ok — the record is observability; the spawn proceeds without it and the
      // scheduler's evidence log records the missing launch as an error.
      console.warn(`[SessionManager] launch record capture failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return tmuxArgs;
  }

  /**
   * The CLI version of the binary this session actually launched (the retained copy recorded at
   * spawn, never the configured path), via the async `--version` probe (job-launch-intent-record
   * §4). Bounded at ~2 s; 'unknown' when it can't be read or the session has no launch record.
   * The scheduler calls this after the start row is written and patches only `launch.cliVersion`.
   */
  /** job-mode-instructions: the configured Claude Code binary and its version (cached by the reader). */
  claudeBinaryPath(): string {
    return this.config.claudePath;
  }
  async claudeCliVersion(): Promise<string> {
    try { return await this.cliVersionReader.probe(this.config.claudePath); } catch { return CLI_VERSION_UNKNOWN; /* @silent-fallback-ok — an unreadable version is recorded as unknown, which keeps job-mode checks from passing */ }
  }

  async probeLaunchVersion(session: Pick<Session, 'id'>): Promise<string> {
    const bin = this.launchBinaries.get(session.id);
    if (!bin) return CLI_VERSION_UNKNOWN;
    try {
      return await this.cliVersionReader.probe(bin);
    } finally {
      this.launchBinaries.delete(session.id);
    }
  }

  resolveLaunchBinary(framework: IntelligenceFramework, binaryPath: string): string {
    if (framework !== 'claude-code') return binaryPath;
    // Native hook events (D4 / Multi-machine posture): re-validate the
    // reporter entries in .claude/settings.json against this machine's
    // decision immediately before the spawn — a git sync can overwrite the
    // file between boot and launch. Idempotent; instar-owned entries only.
    if (this.nativeHookLaunchCheck) {
      try {
        this.nativeHookLaunchCheck();
      } catch (err) {
        // @silent-fallback-ok — logged; the reporter-settings re-validation must never block a claude-code spawn.
        console.warn(`[SessionManager] native hook launch check failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    const resolution = this.claudeBinaryRetainer.resolve(binaryPath);
    this.claudeLaunchVersions.set(resolution.path, resolution.version);
    if (resolution.source === 'retained') {
      const now = Date.now();
      if (now - this.lastClaudeBinaryPruneAt >= SessionManager.CLAUDE_BINARY_PRUNE_INTERVAL_MS) {
        this.lastClaudeBinaryPruneAt = now;
        void this.claudeBinaryRetainer.prune().catch((err) => {
          // @silent-fallback-ok — logged; a failed prune keeps old retained copies until the next interval (pre-existing fail-safe; the native-hook launch check above moved it out of its old exemption window).
          console.warn(`[SessionManager] retained Claude binary prune failed: ${err instanceof Error ? err.message : String(err)}`);
        });
      }
    }
    return resolution.path;
  }

  private nativeHookLaunchCheck: (() => unknown) | null = null;

  /** Wire the native-hook-events launch-time settings re-validation (server.ts). */
  setNativeHookLaunchCheck(fn: (() => unknown) | null): void {
    this.nativeHookLaunchCheck = fn;
  }

  /** Registry-First read for `GET /sessions/claude-binary`. */
  claudeBinaryStatus(): RetainerStatus {
    return this.claudeBinaryRetainer.status();
  }

  /** Run one prune pass now (the route's POST lever + tests). */
  pruneRetainedClaudeBinaries() {
    return this.claudeBinaryRetainer.prune();
  }

  inboundDeliveryStatus(): (ReturnType<InboundDeliveryStore['status']> & {
    observer: ReturnType<CodexDeliveryObserver['status']> | null;
    activation: StageBActivationStatus;
  })
    | { unavailable: true; activation: StageBActivationStatus } {
    return this.inboundDeliveries
      ? {
          ...this.inboundDeliveries.status(),
          observer: this.codexDeliveryObserver?.status() ?? null,
          activation: this.stageBActivation,
        }
      : { unavailable: true, activation: this.stageBActivation };
  }

  /** Test-only trigger for the exact production observer composition. */
  async sweepInboundDeliveryObserverForTesting(): Promise<void> {
    await this.codexDeliveryObserver?.sweep();
    this.dispatchPreparedInboundDeliveries();
  }

  scopedRecoveryStatus(): { enabled: boolean; mode: 'dark' | 'durable-authority' } {
    return this.stageCRecoveryEnabled
      ? { enabled: true, mode: 'durable-authority' }
      : { enabled: false, mode: 'dark' };
  }

  markInboundDeliveryNoticeDelivered(notice: import('./InboundDeliveryStore.js').InboundDeliveryNotice): boolean {
    return this.inboundDeliveries?.markNoticeDelivered(notice) ?? false;
  }

  markCodexObserverNoticeDelivered(episodeId: string): boolean {
    return this.inboundDeliveries?.markObserverNoticeDelivered(episodeId) ?? false;
  }

  /** Ownership-authority projection: source fences live delivery rows at transferring(e+1). */
  transferInboundDeliveryOwnership(conversationId: string, source: string, sourceEpoch: number,
    target: string, transferEpoch: number): number {
    if (!this.stageBActivation.active || !this.inboundDeliveries) return 0;
    return this.inboundDeliveries.transferLiveRows(conversationId, source, sourceEpoch, target, transferEpoch);
  }

  /** Ownership-authority projection: target claims verified imported rows at active(e+2). */
  claimTransferredInboundDeliveries(conversationId: string, target: string,
    transferEpoch: number, activeEpoch: number): number {
    if (!this.stageBActivation.active || !this.inboundDeliveries) return 0;
    return this.inboundDeliveries.claimTransferredRows(conversationId, target, transferEpoch, activeEpoch);
  }

  /** Build a recipient-encrypted transfer and atomically fence the source rows. */
  exportInboundDeliveryTransfer(input: {
    conversationId: string; sourceMachineId: string; sourceEpoch: number;
    targetMachineId: string; transferEpoch: number; activeEpoch: number;
    targetEncryptionPublicKey: string;
  }): EncryptedDeliveryTransfer | null {
    if (!this.stageBActivation.active || !this.inboundDeliveries || !this.inboundDeliveryHmacKey) return null;
    return this.inboundDeliveries.exportLiveRows({
      ...input,
      localHmacKey: this.inboundDeliveryHmacKey,
    });
  }

  /** Import a signed-peer carrier after mesh authentication and recipient decryption. */
  importInboundDeliveryTransfer(input: {
    transfer: EncryptedDeliveryTransfer; ownEncryptionPrivateKey: KeyObject;
    authenticatedSourceMachineId: string; expectedTargetMachineId: string;
    expectedConversationId: string; expectedTransferEpoch: number;
  }): { imported: number; duplicate: number; activeEpoch: number } | null {
    if (!this.stageBActivation.active || !this.inboundDeliveries || !this.inboundDeliveryHmacKey) return null;
    return this.inboundDeliveries.importLiveRows({
      ...input,
      localHmacKey: this.inboundDeliveryHmacKey,
    });
  }

  restoreInboundDeliveryAfterAbortedTransfer(
    conversationId: string, sourceMachineId: string, transferEpoch: number, activeEpoch: number,
  ): number {
    if (!this.stageBActivation.active || !this.inboundDeliveries) return 0;
    return this.inboundDeliveries.restoreAbortedTransfer(
      conversationId, sourceMachineId, transferEpoch, activeEpoch,
    );
  }

  /**
   * Send a tmux key sequence (without -l literal flag).
   * Use for special keys like 'C-c' (Ctrl+C), 'Enter', 'Escape'.
   * Unlike sendInput() which uses -l (literal), this sends key names directly.
   */
  /**
   * A confined session whose task has been delivered takes no further keys or text from ANY
   * Instar writer (sentinel nudges, prompt answers, recovery keys): its only answerer was the D2
   * startup driver, and only before delivery (docs/specs/confined-spawn-subscription-reroute.md
   * D3). Killing it stays allowed. Refusals are logged once per session.
   */
  private confinedWriteRefused(tmuxSession: string, what: string): boolean {
    const refused = this.confinedWriteRefusedVerdict(tmuxSession, what);
    // Every tmux write into a session passes this guard first, so an allowed
    // verdict is the one place that knows input is about to reach the pane.
    // Signal only (CMT-1677): the prompt-detect outcome observer must not read
    // a pane changed by our own keys as "progressed without input".
    if (!refused) {
      try { this.promptDetector?.noteSessionInput(tmuxSession); } catch { /* @silent-fallback-ok — observation only; never blocks a write */ }
    }
    return refused;
  }

  private confinedWriteRefusedVerdict(tmuxSession: string, what: string): boolean {
    // The D2 startup driver is the ONLY writer allowed into a confined session, and only while it
    // holds the session (from its first capture to `delivered` or `failed`).
    //
    // Both Sets below are class-field initialisers, so they exist only when the constructor ran.
    // Narrow harnesses build this recovery surface with `Object.create(SessionManager.prototype)`
    // (see the same note on fireStuckInputRecovery), where they are `undefined` — and an unguarded
    // `.has()` threw a TypeError that BOTH enclosing catches swallowed, silently sending ZERO
    // stuck-input recovery keys instead of the escalating four. Optional chaining keeps D3's teeth:
    // the refusal verdict comes from `session.confinedConfigHome`, not from these Sets, so a
    // genuinely confined session is still refused — only the holder allow-list and the
    // once-per-session warning degrade, and both are additive.
    if (this.confinedStartupHolders?.has(tmuxSession)) return false;
    const session = this.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === tmuxSession);
    if (!session?.confinedConfigHome) return false;
    if (!this.confinedWriteRefusals?.has(session.id)) {
      this.confinedWriteRefusals?.add(session.id);
      console.warn(`[SessionManager] refused ${what} into confined session "${tmuxSession}" (D3: only the startup driver may press a key in a confined session)`);
    }
    return true;
  }
  private readonly confinedWriteRefusals = new Set<string>();

  /**
   * EVO-008 §3b guard 2: text written into a `confinedTools` session never starts with a
   * control character. Claude's input box runs a first `!` as a shell command regardless of
   * `--tools` (measured on 2.1.322), a first `/` as a slash command, a first `#` as a memory
   * write. Such text goes in behind the plain lead line; every other write is unchanged.
   */
  private guardConfinedToolsText(tmuxSession: string, text: string): string {
    const first = text.trimStart().charAt(0);
    if (first !== '!' && first !== '/' && first !== '#') return text;
    let session: Session | undefined;
    try {
      session = this.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === tmuxSession);
    } catch {
      // @silent-fallback-ok — an unreadable session list must not let a control character
      // through to a session that MIGHT be confined: lead it anyway (harmless when unconfined).
      return `${CONFINED_PROMPT_LEAD}\n${text}`;
    }
    if (!session?.confinedTools || session.confinedTools.length === 0) return text;
    return `${CONFINED_PROMPT_LEAD}\n${text}`;
  }
  /** tmux sessions the D2 startup driver currently holds (the one writer a confined session admits). */
  private readonly confinedStartupHolders = new Set<string>();

  /** Public form of the D3 guard for writers outside SessionManager (the server's tmuxOps.sendKeys). */
  isConfinedWriteRefused(tmuxSession: string): boolean {
    if (this.confinedWriteRefused(tmuxSession, 'text')) return true;
    // EVO-008 §3b: an outside writer (the server's tmuxOps.sendKeys, which types text line by
    // line with no paste wrapping or lead line) never writes into a `confinedTools` session —
    // a later line starting with `!` would run a shell regardless of the session's tool list.
    try {
      const session = this.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === tmuxSession);
      return !!session?.confinedTools && session.confinedTools.length > 0;
    } catch {
      // @silent-fallback-ok — unreachable in practice (confinedWriteRefused above reads the same
      // list and would have thrown first); refusing here would block message delivery to EVERY
      // session, a larger harm than the narrow case it guards.
      return false;
    }
  }

  sendKey(tmuxSession: string, key: string): boolean {
    if (this.confinedWriteRefused(tmuxSession, `key ${key}`)) return false;
    // In turn with this pane's message submits (CMT-2537): a key pressed while a
    // message waits for its Enter would split or merge that message. Before the
    // waits became timers, such a key simply waited out the frozen thread; it now
    // waits in the pane's queue instead. Other panes are never delayed.
    return this.runPaneWrite(tmuxSession, `key ${key}`, () => {
      try {
        withSyncOp(() =>
          execFileSync(
            this.config.tmuxPath,
            ['send-keys', '-t', `=${tmuxSession}:`, key],
            { encoding: 'utf-8', timeout: 5000 }
          )
        );
        return true;
      } catch {
        // @silent-fallback-ok — send-key boolean return
        return false;
      }
    });
  }

  /**
   * Run a short synchronous pane write in turn with that pane's message submits (CMT-2537).
   * Idle pane: runs now and returns its result. Mid-submit: queued in order behind it and
   * returns true (accepted). Full queue: returns false. Used by sendKey and by the
   * MessageDelivery tmux operations so no writer can land between a paste and its Enter.
   */
  runPaneWrite(tmuxSession: string, label: string, write: () => boolean): boolean {
    const incarnationAtAccept = this.injectionIncarnationId(tmuxSession);
    const tmuxIdAtAccept = this.injectionSequencer().isBusy(tmuxSession) ? this.tmuxSessionIdOf(tmuxSession) : null;
    const run = this.injectionSequencer().run(tmuxSession, (ctx) => ({
      value: ctx.deferred && !this.paneStillCurrent(tmuxSession, incarnationAtAccept, tmuxIdAtAccept) ? false : write(),
    }), (err) => this.reportDeferredPaneWriteFailure(tmuxSession, label, err), (ok) => {
      if (!ok) this.reportDeferredPaneWriteFailure(tmuxSession, label, new Error('the write did not reach the pane (session ended, replaced, or send failed)'));
    });
    if (run.mode === 'refused') return false;
    return run.mode === 'queued' ? true : run.value;
  }

  /**
   * Async twin of sendKey (§A) — bounded, SIGKILL-capped send-keys. This is a
   * WRITE, so it is NOT single-flight-coalesced (two Enter presses must each
   * fire — coalescing would silently swallow one); it still respects the
   * max-in-flight ceiling (fail CLOSED ⇒ report not-sent) and feeds (C). Used by
   * the paste-retry path only, which skips a pane that is mid-submit (CMT-2537);
   * the injection sequence itself runs through the per-pane InjectionSequencer.
   */
  private async sendKeyAsync(tmuxSession: string, key: string): Promise<boolean> {
    if (this.confinedWriteRefused(tmuxSession, `key ${key}`)) return false;
    if (this.tmuxInflightCount >= this.tmuxMaxInFlight) return false;
    this.tmuxInflightCount += 1;
    try {
      const out = await this.tmuxExecAsync(['send-keys', '-t', `=${tmuxSession}:`, key]);
      return out.state === 'success';
    } finally {
      this.tmuxInflightCount = Math.max(0, this.tmuxInflightCount - 1);
    }
  }

  private async completeExitedSession(session: Session, backstop?: { exitCode?: number; retained: boolean }): Promise<boolean> {
    const lastSample = this.startupTails.get(session.tmuxSession);
    const knownExitCode = backstop?.exitCode ?? this.terminalExitCodes.get(session.tmuxSession);
    const unknownJobExit = backstop?.retained === true && knownExitCode === undefined;
    const exitCode = knownExitCode ?? 0;
    // Retained Codex panes preserve the terminal error after the process exits.
    // Read at the death boundary so a later 429 is not missed by startup sampling.
    const exitTail = session.framework === 'codex-cli'
      ? (await (backstop ? this.captureOutputAsync(session.tmuxSession, 60)
        : this.captureOutputMaybeAsync(session.tmuxSession, 60))) || lastSample?.tail || ''
      : lastSample?.tail || '';
    const codexRateLimited = session.framework === 'codex-cli'
      && knownExitCode !== undefined && knownExitCode !== 0
      && codexEndedAtLimit(exitTail);
    // CAS re-read after the Codex capture await: an operator kill (or another killer)
    // can land mid-probe, so re-read the live record before mutating it —
    // mirrors terminateSession's status CAS. If it already drifted off
    // 'running', another writer owns the transition; skip this inline
    // mark-completed (which lacks terminateSession's own CAS guard).
    const fresh = this.state.getSession(session.id);
    if ((backstop && (this.state.readOnly || this.isAwakeMachine?.() === false)) ||
        !fresh || fresh.status !== 'running' || fresh.tmuxSession !== session.tmuxSession ||
        fresh.startedAt !== session.startedAt) {
      return false;
    }
    // Check if this session had a pending Telegram injection that never got a response
    const pendingInjection = this.pendingInjections.get(session.tmuxSession);
    if (pendingInjection) {
      console.warn(`[SessionManager] Session "${session.name}" died with unanswered Telegram injection for ${topicRef(pendingInjection.topicId)} (injected ${Math.round((Date.now() - pendingInjection.injectedAt) / 1000)}s ago)`);
      this.pendingInjections.delete(session.tmuxSession);
      this.emit('injectionDropped', {
        topicId: pendingInjection.topicId,
        sessionName: session.tmuxSession,
        text: pendingInjection.text,
        injectedAt: pendingInjection.injectedAt,
      });
    }
    // The process ended ON ITS OWN — no reaper, no operator, no kill path
    // owns this transition. Stamp WHY so the record is not a reason-less
    // `completed` (2026-08-22: the codex interactive death class was
    // invisible in the records precisely because this branch wrote
    // nothing), and hand the last startup-window tail sample to the
    // reap-log `exited` row via `sessionExited`. `sessionComplete` still
    // fires for every existing listener — this ADDS a record, it changes
    // no existing semantics.
    const uptimeSeconds = fresh.startedAt
      ? Math.max(0, Math.round((Date.now() - new Date(fresh.startedAt).getTime()) / 1000))
      : undefined;
    this.terminalExitCodes.delete(session.tmuxSession);
    this.loggedPaneCommands.delete(session.tmuxSession);
    // A headless one-shot (`claude -p` / completionMode 'exit') finishes BY exiting, often well
    // inside the startup window. Under `remain-on-exit failed` a failed exit keeps its pane and
    // status, so one that vanished after the option was set exited 0: it finished its work, it
    // did not die starting up (instar-proof-1, 2026-11-03: every short job was counted as a
    // start failure and the machine dropped itself from placement). Interactive sessions keep
    // the old rule: a clean exit at an update or trust prompt is still a failed start.
    const finishedHeadless = knownExitCode === undefined
      && fresh.launchLane === 'headless'
      && fresh.completionMode !== 'pattern'
      && this.failedExitRetained.has(session.tmuxSession);
    this.failedExitRetained.delete(session.tmuxSession);
    const duringStartup = !finishedHeadless && uptimeSeconds !== undefined && uptimeSeconds * 1000 < STARTUP_TAIL_WINDOW_MS;
    const midWork = unknownJobExit || exitCode !== 0;
    this.startupTails.delete(session.tmuxSession);
    const failedJobExit = midWork && (backstop?.retained === true || !!fresh.jobSlug);
    // Any program that ended with an error failed, also one started outside a job.
    fresh.status = midWork ? 'failed' : 'completed';
    fresh.endedAt = new Date().toISOString();
    fresh.endedReason = unknownJobExit ? 'job-pane-exited-without-status' : codexRateLimited ? 'codex-rate-limited'
      : failedJobExit ? 'job-pane-exited-nonzero'
      : duringStartup ? 'process-exited-during-startup' : 'process-exited';
    this.state.saveSession(fresh);
    this.#emitListenersIsolated('conversationEnded', fresh, false);
    console.warn(
      `[SessionManager] Session "${fresh.name}" (${fresh.framework ?? 'unknown framework'}) exited on its own` +
      `${uptimeSeconds !== undefined ? ` after ${uptimeSeconds}s` : ''} — not killed by instar.` +
      `${duringStartup ? ' Died DURING STARTUP.' : ''}` +
      `${lastSample ? ` Last pane tail sampled ${Math.round((Date.now() - lastSample.at) / 1000)}s before detection (recorded in reap-log).` : ' No startup tail sample was available.'}`,
    );
    this.emit('sessionExited', {
      session: fresh,
      reason: fresh.endedReason,
      uptimeSeconds,
      lastTail: exitTail || undefined,
      exitCode,
      midWork,
      outcome: midWork ? 'stopped-mid-work' : 'completed',
    });
    if (codexRateLimited) this.#emitListenersIsolated('codexRateLimitExit', fresh);
    this.revokeOriginSession(fresh.id);
    this.emit('sessionComplete', fresh);
    // The result is recorded; a job's retained dead pane has no further
    // use. Job names are unique per run, so no later spawn reclaims it.
    if (fresh.jobSlug) await this.removeDeadJobPane(fresh.tmuxSession);
    return true;
  }

  /**
   * Capacity backstop for tracked jobs, independent of the general monitor.
   * A retained pane may be dead even if tmux still has its session name.
   */
  async reconcileDeadJobSlots(): Promise<void> {
    const jobs = this.state.listSessions({ status: 'running' }).filter(session =>
      session.jobSlug && !this.config.protectedSessions.includes(session.tmuxSession) &&
      Date.now() - Date.parse(session.startedAt) >= 15_000,
    );
    if (!jobs.length || this.state.readOnly || this.isAwakeMachine?.() === false) return;
    const verdicts = await this.livenessOracle.probeAll(jobs.map(session => session.tmuxSession));
    for (const session of jobs) {
      if (this.state.readOnly || this.isAwakeMachine?.() === false) return;
      const verdict = verdicts.get(session.tmuxSession)?.liveness;
      if (verdict === 'dead') {
        await this.completeExitedSession(session, { retained: false });
      } else if (verdict === 'alive') {
        const panes = await this.tmuxExecAsync([
          'list-panes', '-s', '-t', `=${session.tmuxSession}:`, '-F',
          '#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}||#{pane_pid}',
        ]);
        if (panes.state !== 'success') continue;
        const fields = panes.stdout.trim().split('\n').map(line => line.split('||'));
        const terminal = fields.every(([dead, status, signal, pid]) => {
          if (dead !== '1') return false;
          if (/^\d+$/.test(status?.trim() ?? '') || signal?.trim()) return true;
          // Some tmux versions report a dead PTY before the child exits.
          // Only a missing process can corroborate a pane without exit metadata.
          const processId = Number(pid);
          if (!Number.isSafeInteger(processId) || processId <= 0) return false;
          return deadPaneProcessGone(processId, session.tmuxSession);
        });
        if (!terminal) continue;
        const status = fields[0][1]?.trim();
        const exitCode = status && /^\d+$/.test(status) ? Number(status) : undefined;
        await this.completeExitedSession(session, { retained: true, exitCode });
      }
    }
  }

  /**
   * List all sessions that are currently running.
   * Pure filter — does not mutate state. The monitor tick handles lifecycle transitions.
   * WARNING: This calls synchronous tmux has-session for each session.
   * For health checks and non-critical callers, prefer getCachedRunningSessions().
   */
  listRunningSessions(): Session[] {
    const sessions = this.state.listSessions({ status: 'running' });
    // In async-hot-path mode the monitor is the sole tmux liveness authority.
    // Re-probing every row synchronously here defeats that architecture: every
    // sentinel/status caller fans out has-session + display-message, and a
    // shared tmux server with thousands of panes can keep Node's event loop
    // blocked almost continuously. State may briefly retain a dead row until
    // the next bounded monitor tick; that conservative lag is safer than
    // declaring a live session dead from a slow probe and keeps /health and
    // inbound custody responsive.
    if (this.tmuxAsyncEnabled) {
      this._cachedRunningCount = sessions.length;
      this._cachedRunningSessions = sessions;
      return sessions;
    }
    const alive = sessions.filter(s => this.isSessionAlive(s.tmuxSession));
    // Update cache as a side effect
    this._cachedRunningCount = alive.length;
    this._cachedRunningSessions = alive;
    return alive;
  }

  /** Current registry state without a subprocess. Unverified rows remain tracked. */
  listRecordedRunningSessions(): Session[] {
    return this.state.listSessions({ status: 'running' });
  }

  /**
   * Every tmuxSession name SessionManager has ever known (any status — running,
   * completed, failed, killed). Backs the OrphanProcessReaper's exact-id orphan
   * classification (UNIFIED-SESSION-LIFECYCLE §P0 #6): a process is an instar-
   * orphan ONLY when its tmuxSession exactly matches a name instar has tracked,
   * never via a project-prefix substring (which over-matches user-created
   * sessions that happen to share the prefix).
   */
  listKnownTmuxSessions(): Set<string> {
    const out = new Set<string>();
    for (const s of this.state.listSessions()) out.add(s.tmuxSession);
    return out;
  }

  /**
   * Get cached running session info (count + list) without blocking the event loop.
   * Updated asynchronously by the monitor tick every 5 seconds.
   * Safe to call from the health endpoint and other latency-sensitive paths.
   */
  getCachedRunningSessions(): { count: number; sessions: Session[] } {
    return { count: this._cachedRunningCount, sessions: this._cachedRunningSessions };
  }

  /**
   * Fast startup purge — remove session records for sessions that are *definitively*
   * dead. Called once at server boot BEFORE monitoring starts, to prevent the death
   * spiral where stale records overwhelm startup and block health checks.
   *
   * UNIFIED-SESSION-LIFECYCLE §P1 (the 2026-05-27 fix): liveness is resolved from a
   * single `tmux list-sessions` via the tri-state oracle, NOT a per-session
   * `has-session` with a 1s timeout. The old code treated a timeout (tmux busy at
   * boot) identically to "session gone" and mass-purged live sessions — "9 of 9".
   * Now ONLY a `dead` verdict (server reachable + exact id absent) purges; `alive`
   * and `indeterminate` are kept. An indeterminate session lingers one extra tick
   * (cheap, caught by monitoring) rather than being falsely reaped (expensive).
   */
  async purgeDeadSessions(onlyKnownDead = false): Promise<number> {
    const running = this.state.listSessions({ status: 'running' });
    if (running.length === 0) return 0;

    const verdicts = await this.livenessOracle.probeAll(running.map((s) => s.tmuxSession));

    let purged = 0;
    let kept = 0;
    let indeterminate = 0;
    let skipped = 0;
    for (const session of running) {
      const v = verdicts.get(session.tmuxSession);
      if (v?.liveness === 'dead') {
        // Route through the single ReapAuthority (§P0) so the reap is lease-gated,
        // recorded in the reap-log, and emits the standard lifecycle events. The
        // KEEP-guard is bypassed via `knownDead` — the oracle has already proven
        // this session dead, and the guard's liveness-blind topic-state KEEPs would
        // otherwise pin a tombstone and re-create the death-spiral.
        const r = await this.#terminateSessionInternal(session.id, 'boot-purge-dead', {
          knownDead: true,
          finalStatus: 'completed',
        });
        if (r.terminated) purged++;
        else skipped++; // not-lease-holder / protected — recorded, kept for next awake tick
      } else if (onlyKnownDead) {
        kept++;
      } else if (session.launchLane === 'rerouted-interactive' && session.confinedConfigHome && !session.confinedDeliveredAt) {
        // Confined startup never completed before the restart (spec Restart boundary): its in-memory
        // startup state is gone and is never resumed, so the session is killed — nothing is typed twice.
        const r = await this.#terminateSessionInternal(session.id, 'boot-reconcile-confined-undelivered', {
          finalStatus: 'killed',
          disposition: 'terminal',
          origin: 'operator',
        });
        if (r.terminated) {
          console.log(`[SessionManager] Startup reconcile: killed confined rerouted session "${session.name}" whose startup never completed.`);
        }
        kept++;
      } else if (session.launchLane === 'rerouted-interactive' && session.jobSlug) {
        // Boot reconciliation (june15-headless-spawn-reroute, PR2 finding O3):
        // a rerouted JOB session that survived a restart is still ALIVE in tmux,
        // but JobScheduler.activeRunIds (in-memory) is lost AND triggerJob has no
        // guard against re-triggering the slug on its next cron tick → double
        // execution + double billing. Adopt-or-kill: we KILL (the safe choice —
        // the job reruns cleanly with fresh run-tracking; adopting an orphan REPL
        // whose run-id we no longer hold would silently never finalize). Operator
        // kill so the lease/KEEP-guards don't pin the orphan.
        const r = await this.#terminateSessionInternal(session.id, 'boot-reconcile-rerouted-job', {
          finalStatus: 'killed',
          disposition: 'terminal',
          origin: 'operator',
        });
        if (r.terminated) {
          console.log(`[SessionManager] Startup reconcile: killed surviving rerouted job session "${session.name}" (slug ${session.jobSlug}) — the job reruns cleanly on its next trigger.`);
        }
        kept++; // counted as "not dead-purged"; the kill is the reconciliation
      } else {
        kept++;
        if (v?.liveness === 'indeterminate') indeterminate++;
      }
    }

    if (purged > 0 || indeterminate > 0 || skipped > 0) {
      console.log(
        `[SessionManager] Startup purge: removed ${purged} dead session(s) of ${running.length} tracked` +
          (indeterminate > 0
            ? ` (${indeterminate} indeterminate — KEPT, will re-verify on the next tick rather than risk a false purge)`
            : '') +
          (skipped > 0
            ? ` (${skipped} dead but not reaped here — standby/protected, deferred to the awake machine)`
            : ''),
      );
    }
    return purged;
  }

  /**
   * Get diagnostics for all running sessions, including staleness detection
   * and memory pressure. Used by the scheduler to build intelligent notifications
   * when jobs are blocked by session limits.
   */
  getSessionDiagnostics(): SessionDiagnostics {
    const running = this.listRunningSessions();
    const now = Date.now();

    const sessions: SessionDiagnostic[] = running.map(s => {
      const ageMinutes = s.startedAt
        ? Math.round((now - new Date(s.startedAt).getTime()) / 60000)
        : 0;
      const maxDuration = s.maxDurationMinutes || this.effectiveMaxDurationMinutes;

      // A session is stale if it's exceeded its expected duration
      let isStale = false;
      let staleReason: string | undefined;

      if (ageMinutes > maxDuration) {
        isStale = true;
        staleReason = `Running ${ageMinutes}m, expected max ${maxDuration}m`;
      } else if (s.maxDurationMinutes && ageMinutes > s.maxDurationMinutes * 0.9) {
        // Near its limit — flag as approaching stale
        isStale = true;
        staleReason = `Near timeout (${ageMinutes}m / ${s.maxDurationMinutes}m)`;
      }

      return {
        name: s.name,
        id: s.id,
        jobSlug: s.jobSlug,
        ageMinutes,
        maxDurationMinutes: s.maxDurationMinutes,
        isStale,
        staleReason,
      };
    });

    const staleSessions = sessions.filter(s => s.isStale);

    // Memory pressure assessment. Reads the CORRECTED available-memory figure
    // (free + inactive + purgeable on macOS via vm_stat; MemAvailable on Linux)
    // — NOT os.freemem(), which counts only raw free pages and would report a
    // healthy host at ~97% used. Kept in step with currentMemoryPressure() below
    // so the reported PERCENTAGE and the reported TIER cannot contradict each
    // other (pre-fix this surface could show "97% used" beside tier 'low').
    // Spec: macos-memory-pressure-metric.
    const totalMem = os.totalmem();
    const freePct = hostFreeMemPct();
    const usedPercent = Math.round(100 - freePct);
    const freeMemMB = Math.round((totalMem * (freePct / 100)) / 1048576);
    const totalMemMB = Math.round(totalMem / 1048576);

    // Use the same sampled percentage for the number and its tier. A second
    // host read can cross a threshold while diagnostics are being assembled.
    const memoryPressure: MemoryPressure = this.memoryPressureTier(usedPercent);

    // Build actionable suggestions
    const suggestions: string[] = [];

    if (staleSessions.length > 0) {
      for (const s of staleSessions) {
        suggestions.push(`Kill stale session "${s.name}" (${s.staleReason})`);
      }
    }

    if (memoryPressure === 'critical' || memoryPressure === 'high') {
      if (staleSessions.length > 0) {
        suggestions.push(`Memory pressure is ${memoryPressure} (${usedPercent}% used) — killing stale sessions would free resources`);
      } else {
        suggestions.push(`Memory pressure is ${memoryPressure} (${usedPercent}% used) — avoid increasing maxSessions`);
      }
    } else if (staleSessions.length === 0) {
      // No stale sessions and memory is fine — suggest increasing the limit
      suggestions.push(`All ${running.length} sessions are active and healthy. Consider increasing maxSessions from ${this.config.maxSessions} to ${this.config.maxSessions + 1}`);
    }

    return {
      sessions,
      maxSessions: this.config.maxSessions,
      staleSessions,
      memoryPressure,
      memoryUsedPercent: usedPercent,
      freeMemoryMB: freeMemMB,
      totalMemoryMB: totalMemMB,
      suggestions,
    };
  }

  /**
   * Pure completion-pattern scan — shared by the sync detect methods and their
   * async twins so the `.includes()` matching can NEVER drift between paths.
   * `output === null` (an unreadable capture) is NOT a completion.
   */
  private matchesAnyPattern(output: string | null, patterns: readonly string[]): boolean {
    if (!output) return false;
    return patterns.some((pattern) => output.includes(pattern));
  }

  /**
   * Detect if a session has completed by checking output patterns.
   */
  detectCompletion(tmuxSession: string): boolean {
    const output = this.captureOutput(tmuxSession, 30);
    return this.matchesAnyPattern(output, this.config.completionPatterns);
  }

  /** Async twin of detectCompletion — bounded capture, identical pattern scan. */
  private async detectCompletionAsync(tmuxSession: string, seen?: PaneRead): Promise<boolean> {
    const output = seen?.rows(30) ?? await this.captureOutputAsync(tmuxSession, 30);
    return this.matchesAnyPattern(output, this.config.completionPatterns);
  }

  /**
   * Per-session completion detection (june15-headless-spawn-reroute, PR2).
   * Scans the captured pane for THIS session's own `completionPatterns` (the
   * injected sentinel) rather than the global death-phrase config. A rerouted-
   * interactive REPL never exits and never prints the global death phrases on
   * success, so the global detectCompletion would never reap it. Used by the
   * monitor loop ONLY for completionMode==='pattern' sessions; the default lane
   * is byte-for-byte untouched. Returns false when the session has no
   * per-session patterns (defensive — should not happen for a 'pattern' session).
   */
  detectSessionCompletion(session: Session): boolean {
    const patterns = session.completionPatterns;
    if (!patterns || patterns.length === 0) return false;
    const output = this.captureOutput(session.tmuxSession, 30);
    return this.matchesAnyPattern(output, patterns);
  }

  /** Async twin of detectSessionCompletion — bounded capture, identical scan. */
  private async detectSessionCompletionAsync(session: Session): Promise<boolean> {
    const patterns = session.completionPatterns;
    if (!patterns || patterns.length === 0) return false;
    const output = await this.captureOutputAsync(session.tmuxSession, 30);
    return this.matchesAnyPattern(output, patterns);
  }

  /**
   * Reap completed/zombie sessions.
   */
  reapCompletedSessions(): string[] {
    const running = this.state.listSessions({ status: 'running' });
    const reaped: string[] = [];

    for (const session of running) {
      if (this.config.protectedSessions.includes(session.tmuxSession)) continue;

      // A live standing session is never closed on a completion pattern; a dead one is.
      if (!this.isSessionAlive(session.tmuxSession)
          || (!this.isStandingSession(session.tmuxSession) && this.detectCompletion(session.tmuxSession))) {
        session.status = 'completed';
        session.endedAt = new Date().toISOString();
        this.state.saveSession(session);
        this.#emitListenersIsolated('conversationEnded', session, false);
        reaped.push(session.id);

        // Kill the tmux session if it's still hanging around
        if (this.isSessionAlive(session.tmuxSession)) {
          try {
            withSyncOp(() => execFileSync(this.config.tmuxPath, ['kill-session', '-t', `=${session.tmuxSession}`], {
              encoding: 'utf-8',
            }));
          } catch { /* ignore */ }
        }
      }
    }

    return reaped;
  }

  /**
   * Remove stale session state files for sessions that reached a TERMINAL
   * status (completed / failed / killed) beyond the retention period.
   *
   * Defaults — config-tunable via `sessions.retention` (session-listing
   * hygiene, CMT-1936; the SessionManager snapshots config at boot, so a
   * retention change takes effect at the next server restart):
   *   - killed / failed records: 60 min (`killedTtlMinutes`)
   *   - completed BACKGROUND records — a scheduler job (`jobSlug`) or a
   *     headless one-shot (`launchLane === 'headless'`, e.g. the 15-min-cadence
   *     mentor Stage-A compose runs that walled the Mini's session list):
   *     60 min (`completedJobTtlMinutes`)
   *   - completed INTERACTIVE records: 24 h (`completedTtlHours`)
   *   - hard cap: at most `maxFinished` (default 50) terminal records retained
   *     regardless of age — oldest-ended pruned first. The cap now counts
   *     EVERY terminal record (completed AND failed AND killed), so no
   *     terminal class can accumulate without bound.
   *
   * Timestamp honesty: a terminal record whose `endedAt` is missing or
   * unparseable falls back to `startedAt`; a record with NEITHER parseable is
   * treated as expired. (Pre-fix, a missing `endedAt` skipped the record
   * forever — an unbounded hole — and `failed` records were never pruned.)
   */
  cleanupStaleSessions(): string[] {
    const allSessions = this.state.listSessions();
    const now = Date.now();
    const retention = this.config.retention;
    // Nullish-safe positive-number read (0 is a valid, immediate-prune TTL).
    const posNum = (v: unknown, dflt: number): number =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : dflt;
    const KILLED_TTL_MS = posNum(retention?.killedTtlMinutes, 60) * 60 * 1000;
    const COMPLETED_JOB_TTL_MS = posNum(retention?.completedJobTtlMinutes, 60) * 60 * 1000;
    const COMPLETED_TTL_MS = posNum(retention?.completedTtlHours, 24) * 60 * 60 * 1000;
    const MAX_FINISHED = Math.floor(posNum(retention?.maxFinished, 50));
    const cleaned: string[] = [];
    const retained: { id: string; endedAt: number }[] = [];

    const parseTs = (iso: string | undefined): number => {
      if (!iso) return Number.NaN;
      const t = new Date(iso).getTime();
      return Number.isFinite(t) ? t : Number.NaN;
    };

    for (const session of allSessions) {
      if (session.status !== 'killed' && session.status !== 'completed' && session.status !== 'failed') continue;
      const endedAtRaw = parseTs(session.endedAt);
      const endedAt = Number.isNaN(endedAtRaw) ? parseTs(session.startedAt) : endedAtRaw;
      // Neither timestamp parseable → malformed terminal record → expired now.
      const age = Number.isNaN(endedAt) ? Number.POSITIVE_INFINITY : now - endedAt;
      let ttl: number;
      if (session.status === 'killed' || session.status === 'failed') {
        ttl = KILLED_TTL_MS;
      } else if (session.jobSlug || session.launchLane === 'headless') {
        ttl = COMPLETED_JOB_TTL_MS;
      } else {
        ttl = COMPLETED_TTL_MS;
      }

      if (age > ttl) {
        if (this.state.removeSession(session.id)) {
          cleaned.push(session.id);
          this.idleKillBackoff?.clear(session.id); // map-leak eviction (Fix A finding 1)
          this.noteIdleZombieVetoEnded(session.id);
        }
      } else {
        retained.push({ id: session.id, endedAt: Number.isNaN(endedAt) ? 0 : endedAt });
      }
    }

    // Hard cap: prune the oldest-ended terminal records beyond maxFinished.
    if (retained.length > MAX_FINISHED) {
      retained.sort((a, b) => a.endedAt - b.endedAt);
      const excess = retained.slice(0, retained.length - MAX_FINISHED);
      for (const s of excess) {
        if (this.state.removeSession(s.id)) {
          cleaned.push(s.id);
          this.idleKillBackoff?.clear(s.id); // map-leak eviction (Fix A finding 1)
          this.noteIdleZombieVetoEnded(s.id);
        }
      }
    }

    if (cleaned.length > 0) {
      console.log(`[SessionManager] Cleaned up ${cleaned.length} stale session(s): ${cleaned.join(', ')}`);
    }
    return cleaned;
  }

  /**
   * Resolve the codex launch model, applying the rate-limit model-swap when
   * configured. For non-codex frameworks, or when codex.rateLimitModelSwap is
   * disabled / has no fallbackModel, returns the requested model unchanged with
   * ZERO disk I/O (the fast-path guard lives in resolveCodexLaunchModelWithUsage).
   * Best-effort: a usage-read failure resolves to the requested model — it never
   * blocks a spawn. Used by both the headless (spawnSession) and interactive
   * (spawnInteractiveSession) codex launch paths.
   */
  private async resolveCodexLaunchModel(
    framework: IntelligenceFramework,
    requestedModel: string | undefined,
    localProvider?: string,
    binaryPath?: string,
  ): Promise<string | undefined> {
    const swapCfg = (this.config as { codex?: { rateLimitModelSwap?: CodexModelSwapConfig } })
      .codex?.rateLimitModelSwap;
    const decision = await resolveCodexLaunchModelWithUsage({
      framework,
      requestedModel,
      config: swapCfg,
    });
    if (decision.swapped) {
      console.log(`[SessionManager] ${decision.reason}`);
    }
    const selected = decision.swapped ? decision.model : requestedModel;
    // Older-CLI safety: the newer GPT-6.x ids (gpt-6.1-sol, gpt-6.2-sol,
    // gpt-6.2-astra) need Codex CLI >= 0.166.0, and gpt-6.3-astra needs
    // 0.177.1 (it falls back to gpt-6.2-astra, then gpt-6-astra). This covers a
    // configured frameworkDefaultModels pin as well. A tier or an unset model is
    // resolved to the id the builder would launch, so the tier default
    // (balanced → gpt-6.2-sol) is covered too. A local-provider launch passes
    // its model verbatim and is never touched.
    if (framework === 'codex-cli' && !localProvider) {
      const concrete = resolveModelForFramework(framework, selected ?? 'balanced') ?? selected;
      if (concrete && CODEX_OLDER_CLI_FALLBACKS[concrete]) {
        const binary = binaryPath ?? resolveFrameworkBinaryPath({
          framework,
          frameworkBinaryPaths: this.config.frameworkBinaryPaths,
          claudePath: this.config.claudePath,
          configuredFramework: this.config.framework,
        });
        const launched = await codexModelForCliAsync(concrete, binary ?? '', 'fallback');
        if (launched !== concrete) {
          console.warn(`[SessionManager] This machine has an older Codex CLI that cannot run ${concrete}; using ${launched} for this session.`);
          return launched;
        }
      }
    }
    return selected;
  }

  /**
   * Dynamic MCP Lifecycle (DYNAMIC-MCP-LIFECYCLE-SPEC) — build the `--mcp-config`
   * launch flags for a claude-code interactive session, so it launches with a
   * lean/explicit MCP subset instead of the full `.mcp.json`.
   *
   * FAIL-SAFE by construction: the FIRST check is the (currently explicit)
   * enable flag, so a dark agent returns `[]` (full `.mcp.json`) immediately —
   * a strict no-op. The whole body is wrapped so ANY error (unreadable config,
   * write failure, anything) returns `[]` — a session is NEVER stranded without
   * its tools; the worst case is "the full tool set", never "missing tools".
   *
   * Resolution order is the spec's load-bearing gate (resolveSessionMcpServers):
   * enabled → framework → committed state file → state-unreadable⇒lean baseline
   * → baseline → full. When it resolves a trimmed set and no committed state file
   * exists yet, it SEEDS one (so the driver + a later --resume restart know what
   * is loaded). Until the on-demand load/offload driver lands, this gates behind
   * the EXPLICIT `dynamicMcp.enabled` flag (NOT the dev-agent gate) so trimming
   * cannot go live before there is a way to load a heavy server back.
   */
  private buildSessionMcpFlags(
    topicId: number | undefined,
    framework: string,
    /**
     * Threadline MCP over local HTTP (threadline-mcp-local-http D3): when the HTTP
     * entry was chosen, the per-topic strict config's `threadline` entry is
     * REPLACED by it (one writer, one `--mcp-config`); `out.threadline` reports
     * what the resolved set ended up carrying.
     */
    threadline?: { httpEntry?: Record<string, unknown>; out?: { threadline?: 'http' | 'stdio' | 'absent' } },
  ): string[] {
    try {
      const cfg = this.config.dynamicMcp;
      const enabled = cfg?.enabled === true; // explicit-dark until the full path lands
      if (!enabled) return [];
      if (framework !== 'claude-code') return [];
      if (topicId === undefined || topicId === null) return [];

      const mcpJsonPath = path.join(this.config.projectDir, '.mcp.json');
      let full: McpJson;
      try { full = JSON.parse(fs.readFileSync(mcpJsonPath, 'utf-8')) as McpJson; }
      catch { return []; } // no/unreadable .mcp.json ⇒ nothing to filter ⇒ full
      const allNames = Object.keys((full && typeof full === 'object' ? full.mcpServers : undefined) ?? {});

      const stateDir = path.join(this.config.projectDir, '.instar', 'state', 'mcp-loaded');
      const statePath = path.join(stateDir, `${topicId}.json`);
      let committedStateServers: string[] | null = null;
      let stateFileUnreadable = false;
      if (fs.existsSync(statePath)) {
        try {
          const st = JSON.parse(fs.readFileSync(statePath, 'utf-8'));
          // Two-phase commit: only a `committed:true` file is authoritative; an
          // un-committed (in-flight) file is ignored (treated as no state).
          if (st && st.committed === true && Array.isArray(st.servers)) {
            committedStateServers = st.servers.filter((s: unknown) => typeof s === 'string' && (s as string).length > 0);
          }
        } catch { stateFileUnreadable = true; }
      }

      const baselineServers = resolveBaselineServers(allNames, cfg);
      const allowed = resolveSessionMcpServers({
        enabled, framework, committedStateServers, stateFileUnreadable, baselineServers,
      });
      if (allowed === null) return []; // full .mcp.json

      // Seed the committed loaded-set state file from the resolved baseline when
      // none exists yet — best-effort (a seed failure never blocks the launch).
      // Skip when the existing file was merely unreadable (never clobber it).
      if (committedStateServers === null && !stateFileUnreadable) {
        try {
          fs.mkdirSync(stateDir, { recursive: true });
          const tmp = path.join(stateDir, `${topicId}.json.tmp`);
          fs.writeFileSync(tmp, JSON.stringify({ servers: allowed, committed: true, updatedAt: new Date().toISOString(), reason: 'baseline' }, null, 2));
          fs.renameSync(tmp, statePath);
        } catch { /* seeding is best-effort */ }
      }

      const filtered = filterMcpConfig(full, allowed);
      if (threadline?.out) {
        const servers = (filtered as { mcpServers?: Record<string, unknown> }).mcpServers;
        if (servers && Object.prototype.hasOwnProperty.call(servers, 'threadline')) {
          if (threadline.httpEntry) {
            servers.threadline = threadline.httpEntry;
            threadline.out.threadline = 'http';
          } else {
            threadline.out.threadline = 'stdio';
          }
        } else {
          threadline.out.threadline = 'absent';
        }
      }
      const outDir = path.join(this.config.projectDir, '.instar', 'state', 'session-mcp-config');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, `mcp-${topicId}-${Date.now()}.json`);
      fs.writeFileSync(outPath, JSON.stringify(filtered, null, 2));
      return ['--strict-mcp-config', '--mcp-config', outPath];
    } catch {
      return []; // @silent-fallback-ok — any failure ⇒ full .mcp.json (never strands a session)
    }
  }

  /**
   * Spawn an interactive Claude Code session (no -p prompt — opens at the REPL).
   * Used for Telegram-driven conversational sessions.
   * Optionally sends an initial message after Claude is ready.
   */
  /**
   * One change to who may read a conversation, against every spawn of it: a spawn holds this lock from
   * resolving its audience through launch, so a grant can never interleave (team-roles-and-access §4.1).
   */
  async withConversationLock<T>(ref: string, fn: () => Promise<T>): Promise<T> {
    const prior = this.conversationLocks.get(ref) ?? Promise.resolve();
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const tail = prior.then(() => held);
    this.conversationLocks.set(ref, tail);
    await prior;
    try {
      return await fn();
    } finally {
      release();
      if (this.conversationLocks.get(ref) === tail) this.conversationLocks.delete(ref);
    }
  }

  /**
   * A change to who may read a conversation, for team access: under the conversation's lock, end its
   * live session so a new one resolves the new place, then run the change.
   */
  async applyConversationChange<T>(ref: string, change: () => Promise<T> | T): Promise<T> {
    return this.withConversationLock(ref, async () => {
      const input: SessionPlaceInput = ref.startsWith('telegram:') ? { telegramTopicId: Number(ref.slice(9)) } : { memoryPlaceKey: `app:${ref}` };
      for (const session of this.listRunningSessions()) {
        const place = session.memoryPlaceInput;
        const same = input.telegramTopicId !== undefined
          ? (session.telegramTopicId === input.telegramTopicId || place?.telegramTopicId === input.telegramTopicId)
          : place?.memoryPlaceKey === input.memoryPlaceKey;
        // A session that will not end means the change must not go through under it.
        if (same && !(await this.retireMemorySession(session))) throw new Error('team-access-session-still-running');
      }
      // A failed spawn can record the new audience without launching, so the next one must not be
      // left to notice the change: the old transcript belongs to the old audience.
      this.conversationResumeDropper?.(ref);
      return change();
    });
  }

  /** Spawn under the conversation's lock when it names one. See `spawnInteractiveSessionUnlocked`. */
  async spawnInteractiveSession(...args: Parameters<SessionManager['spawnInteractiveSessionUnlocked']>): Promise<string> {
    this.assertAgyNotTurnedOff();
    const options = args[2];
    const ref = conversationRefOf({ telegramTopicId: options?.telegramTopicId, memoryPlaceKey: options?.memoryPlaceKey, memoryPlace: options?.memoryPlace });
    // `conversationLockHeld`: the caller already holds this conversation's lock (the lock is not re-entrant),
    // e.g. the Chief of Staff executor spawning inside withConversationLock — spawn directly.
    if (!ref || options?.conversationLockHeld) return this.spawnInteractiveSessionUnlocked(...args);
    return this.withConversationLock(ref, () => this.spawnInteractiveSessionUnlocked(...args));
  }

  async spawnInteractiveSessionUnlocked(initialMessage?: string, name?: string, options?: { conversationLockHeld?: boolean; telegramPrivacyChecked?: boolean; shapedForAudience?: string; reshapeForAudience?: (kind: string, message: string) => string; telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string; resumeSessionId?: string; framework?: IntelligenceFramework; codexLocalProvider?: 'ollama' | 'lmstudio'; defaultModel?: string; /** D47: the server confirmed this is the owner's bound topic session, started/resumed by an inbound OWNER message (only then lane 'session'). */ agyOwnerInbound?: boolean; /** D106: this spawn replays held messages (a re-wall keeps them held, never re-holds). */ agyReplay?: boolean;
    startupDelivery?: {
      recovery: () => boolean;
      available?: () => boolean;
      shuttingDown?: () => boolean;
      holdTopic?: (mode?: 'retry') => () => void;
      replay?: boolean;
      current: () => boolean;
      failed: (certain?: boolean) => void | Promise<void>;
      retryOf?: string;
    };
    /** The validated copy for a pending Codex move, including after a restart. */
    codexMoveHome?: string;
    /** durable-conversation-identity §7: the authenticated bootstrap
     *  conversation ids this session may open durable state on (a Slack spawn
     *  passes its minted conversation id). Falls back to [telegramTopicId]. */
    bootstrapConversationIds?: number[];
    /** Warm-session A2A (claude-code only): pin a deterministic --session-id so an
     *  eviction mid-thread can --resume losslessly (#746). Ignored when resuming. */
    sessionId?: string;
    /** Who started it (recorded on the session). The dashboard's New session box
     *  passes 'dashboard-operator' so the console never files it under internal. */
    triggeredBy?: string;
    /** Subscription & Auth Standard P1.3 (claude-code only): launch this session
     *  under the given account's config home (CLAUDE_CONFIG_DIR) — the account-swap
     *  mechanism. Additive; an explicit value always wins. When unset AND the
     *  spawn-account resolver is wired (pinSessionsToPool), B1 resolves the
     *  scheduler-picked pool home automatically so the interactive lane pins like
     *  the headless lane; unset + no resolver = inherit the parent's login. */
    configHome?: string;
    /** P1.3: record which subscription-pool account this session runs under. An
     *  explicit value wins; otherwise B1 fills it from the resolver-pinned account
     *  (kept in lockstep with configHome). */
    subscriptionAccountId?: string;
    /** The account the replaced session ended on at its usage limit: another account with room is chosen first. */
    avoidAccountId?: string;
    /** Topic Profile §6 — per-topic thinking mode, threaded to the launch
     *  builder (claude `--effort` / codex `model_reasoning_effort`; no-op on
     *  frameworks without a reasoning knob). */
    thinkingMode?: import('./topicProfileValidation.js').ThinkingMode;
    /** Topic Profile — per-topic Claude Code `--effort` level pin, threaded to
     *  the launch builder as `--effort <level>` (claude-code only; strict no-op
     *  on other frameworks). A DIRECT CLI-flag pin, distinct from thinkingMode. */
    effort?: import('./topicProfileValidation.js').EffortLevel;
    /** Explicit per-spawn working directory (reap-notify spec R2.8 / L13 —
     *  a NAMED extension: no spawn path accepted a per-spawn cwd before).
     *  The resume-queue drainer threads a queue entry's recorded cwd /
     *  worktreePath here so an interrupted worktree session resumes in ITS
     *  tree, not the module-level project dir. Unset = projectDir (today's
     *  behavior, byte-for-byte). */
    cwd?: string;
    /** Do not return control to the bridge until the initial bootstrap has
     * actually been injected. Used for framework handoffs so a newly mapped
     * session cannot receive a user turn before its continuation context. */
    awaitInitialInjection?: boolean; answerTap?: boolean;
    onBootstrapHandoff?: () => void;
    /** Follows the first message without holding the start back: settles when it was typed, or rejects. */
    onFirstMessage?: (settled: Promise<void>) => void;
    /** Memory privacy: a place with no topic or channel argument (WhatsApp, iMessage, app). */
    memoryPlaceKey?: string;
    /** Memory privacy: set by callers that are not a conversation (dashboard, agent-to-agent). */
    memoryPlace?: MemoryPlace;
    /**
     * Overload admission class. Defaults to 'operator' (a person's own session). Another
     * agent's place passes 'automatic', so it never takes the operator's recovery slot
     * (memory-privacy-agent-places §4).
     */
    admissionKind?: AdmissionKind;
  }): Promise<string> {
    const sanitized = name ? sanitizeTopicSessionName(name) : null;
    const projectBase = path.basename(this.config.projectDir);
    const tmuxSession = sanitized
      ? this.nameKeptForTopic(sanitized, this.tmuxNameFor(sanitized, { topicId: options?.telegramTopicId }), options?.telegramTopicId)
      : `${projectBase}-interactive-${Date.now()}`;

    // Recheck inside the conversation lock. A resend or a boot sweep may have
    // taken the record while this retry waited behind another launch.
    const delivery = options?.startupDelivery;
    if (delivery?.retryOf) {
      const pending = this.pendingInjects.list().records.find(r => r.tmuxSession === tmuxSession
        && r.telegramSessionId === delivery.retryOf && r.retryPending && !r.tombstone);
      if (!pending) return tmuxSession;
      if (delivery.shuttingDown?.() && delivery.current()) return tmuxSession;
      if (!delivery.current() || delivery.available?.() === false || this.tmuxSessionExists(tmuxSession)) {
        this.pendingInjects.record({ ...pending, retryPending: false });
        if (delivery.current()) await delivery.failed(false);
        return tmuxSession;
      }
      this.noteFirstMessage(delivery.retryOf, 'retried');
    }

    // Prevent injection into protected sessions (e.g., the server itself)
    if (this.config.protectedSessions.includes(tmuxSession)) {
      throw new Error(`Cannot interact with protected session: ${tmuxSession}`);
    }

    if (this.tmuxSessionExists(tmuxSession) && this.resumeFollowsAccountEnabled() && this.isPaneDead(tmuxSession)) {
      // A same-name session whose Claude process already exited: reusing it
      // would type the bootstrap into a dead pane. Record why it died, remove
      // it, and spawn fresh below (spec §3.2).
      this.logDeadPaneEvidence(tmuxSession, 'Spawn found a dead same-name session');
      this.terminalExitCodes.delete(tmuxSession);
      this.failedExitRetained.delete(tmuxSession);
      try {
        const stale = this.listRunningSessions().find((r) => r.tmuxSession === tmuxSession);
        if (stale) {
          stale.status = 'failed';
          stale.endedAt = new Date().toISOString();
          this.state.saveSession(stale);
          this.#emitListenersIsolated('conversationEnded', stale, false);
        }
      } catch { /* @silent-fallback-ok — state cleanup is best-effort; the monitor also ends the record */ }
      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, ['kill-session', '-t', `=${tmuxSession}`], { stdio: 'ignore', timeout: 5000 }));
      } catch { /* @silent-fallback-ok — already gone */ }
    }
    // Resolve and recheck before reusing a same-name session or planning a new one.
    const topicId = options?.telegramTopicId;
    if (topicId !== undefined && !options?.memoryPlace && !options?.telegramPrivacyChecked) {
      const forumKey = this.telegramPrivacyLaunch?.placeKey(topicId);
      if (!options?.memoryPlaceKey || options.memoryPlaceKey === forumKey) {
        const memoryPlaceKey = await this.refreshTelegramPrivacyForLaunch(topicId);
        if (memoryPlaceKey) options = { ...options, memoryPlaceKey };
      }
    }
    // Memory privacy: a same-name session is reused only if it serves this audience.
    if (this.memoryPrivacyWiring?.privacy.enabled && this.tmuxSessionExists(tmuxSession)) {
      const wiring = this.memoryPrivacyWiring;
      const audience = wiring.privacy.audienceFor(wiring.privacy.placeFor({
        telegramTopicId: options?.telegramTopicId, slackChannelId: options?.slackChannelId,
        memoryPlaceKey: options?.memoryPlaceKey, memoryPlace: options?.memoryPlace,
      }, wiring.telegramGroupKey()));
      const known = this.listRunningSessions().some((s) => s.tmuxSession === tmuxSession);
      if ((!known && isScopedAudience(audience)) || !(await this.retireSessionUnlessAudience(tmuxSession, audienceKey(audience)))) {
        throw new MemoryPrivacyUnavailableError('a session that could not be ended');
      }
    }
    if (this.tmuxSessionExists(tmuxSession)) {
      // Session already exists — just reuse it. The initial message is
      // instar-composed bootstrap content (F7) — mark it first-party so the
      // InputGuard doesn't flag instar's own boot template as an injection.
      if (initialMessage) {
        const reused = this.listRunningSessions().find(session => session.tmuxSession === tmuxSession);
        if (topicId !== undefined && this.memoryPrivacyWiring?.privacy.enabled) {
          this.assertTelegramBootstrapAudience(reused, tmuxSession, topicId, {
            telegramTopicId: topicId, memoryPlaceKey: options?.memoryPlaceKey, memoryPlace: options?.memoryPlace,
          });
        }
        const conversationId = options?.bootstrapConversationIds?.[0];
        if (options?.awaitInitialInjection) {
          await this.injectBootstrap(tmuxSession, initialMessage, conversationId, { wait: true, onHandedOff: options.onBootstrapHandoff });
        } else if (options?.onFirstMessage) {
          options.onFirstMessage(this.injectBootstrap(tmuxSession, initialMessage, conversationId, { wait: true, onHandedOff: options.onBootstrapHandoff }));
        } else {
          this.injectMessage(tmuxSession, initialMessage, {
            firstParty: { source: 'session-bootstrap' },
            conversationId: conversationId === undefined ? undefined : String(conversationId),
          });
        }
      }
      return tmuxSession;
    }

    let effectiveInitialMessage = this.withBuildContextRestoreNote(
      tmuxSession,
      initialMessage,
      options?.resumeSessionId,
    );

    // User-initiated sessions bypass the maxSessions limit entirely.
    // The user should NEVER be blocked from interacting with their agent
    // because scheduled jobs filled all slots. maxSessions only constrains
    // autonomous/scheduled sessions, not human-initiated ones.
    // Safety valve: still cap at maxSessions * 3 to prevent runaway sessions.
    const runningSessions = this.listRunningSessions();
    const absoluteLimit = this.config.maxSessions * 3;
    // §P5: exclude long-`indeterminate` sessions (unverifiable panes flagged by the
    // StaleSessionBackstop) from the ABSOLUTE cap, so a fleet of them can never lock
    // a human out of spawning — the death-spiral the boot purge guarded against
    // cannot relocate here.
    const countable = runningSessions.filter(s => !this.longIndeterminateSessions.has(s.id));
    const countRefused = countable.length >= absoluteLimit;
    const shadowOutcome = this.observeSessionCount('interactive', countable.length, absoluteLimit, countRefused);
    if (countRefused) {
      throw new Error(
        `Absolute session limit (${absoluteLimit}) reached. ` +
        `Running: ${runningSessions.map(s => s.name).join(', ')}`
      );
    }
    // Overload admission (Part C2): while overloaded, an operator session starts
    // only by taking the one host-wide recovery slot.
    try {
      this.checkAdmission(options?.admissionKind ?? 'operator', tmuxSession);
    } catch (error) {
      this.recordShadowOutcome(shadowOutcome, 'unresolved');
      throw error;
    }

    // Every refusal after acquiring admission, including account selection or
    // resume placement before tmux exists, must give the recovery slot back.
    let interactiveTmuxCreated = false;
    let tapBootstrapId: string | undefined;
    try {
    // Generate session ID before tmux spawn so we can pass it as env var
    const interactiveSessionId = this.generateId();

    // Resolve which framework this session runs under. Precedence:
    //   1. per-call override (options.framework)
    //   2. the agent's resolved runtime framework (config.framework,
    //      derived at load from sessions.framework | enabledFrameworks[0]
    //      | INSTAR_FRAMEWORK)
    //   3. INSTAR_FRAMEWORK env (defense-in-depth if config.framework
    //      wasn't populated by an older Config.load)
    //   4. 'claude-code' (historical default)
    // Before config.framework existed this hardcoded 'claude-code',
    // which made a codex-cli-only agent spawn a Claude session every
    // time the user messaged it (the interactive path is what handles
    // Telegram/Slack messages).
    const requestedFramework: IntelligenceFramework = resolveInteractiveFramework({
      perCall: options?.framework,
      configFramework: this.config.framework,
      envFramework: frameworkFromEnv(),
    });
    // antigravity-cli quota-aware placement (lane 'session'): an admitted pool
    // account's home, or FAIL OVER to Claude/Codex when every Antigravity account
    // is walled. An explicit caller home (an account swap / refresh) is a
    // deliberate pin and skips placement. No enabled fallback ⇒ refuse by name.
    let agySessionPlan: AgyInteractivePlan | null = null;
    // D15/D48: a withdrawn model pin is detected BEFORE placement, so the session is
    // admitted against the DEFAULT model's quota group, not the withdrawn one's.
    let agyWithdrawnModel: string | null = null;
    /** D90: the other group's default model this session was re-admitted on, if any. */
    let agyGroupSwitchModel: string | null = null;
    let agyPinKey = 'config-default';
    if (requestedFramework === ANTIGRAVITY_CLI_FRAMEWORK) {
      const pinned = options?.defaultModel ?? resolveFrameworkModelDefault(
        requestedFramework, this.frameworkDefaultModels()?.[requestedFramework],
      );
      agyPinKey = options?.defaultModel
        ? `topic:${agyTopicKey(agyConversationTargetOf(options)) ?? tmuxSession}`
        : 'config-default';
      if (pinned && !AGY_TIER_WORDS.has(pinned.trim().toLowerCase())) {
        agyWithdrawnModel = resolveAgySpawnModel(pinned, this.agyModelWithdrawnCheck).withdrawn;
      }
    }
    // B3: no planner wired yet (the boot window, or a wiring throw) ⇒ the session never launches
    // ungated: it takes the capacity wait below (message held, one notice) with reason
    // 'antigravity-gates-not-ready', and setAntigravitySessionPlanner replays it.
    const agyPlannerFor = this.antigravitySessionPlanner
      ?? ((): AgyInteractivePlan => ({ kind: 'fallback', framework: null, reasons: AGY_GATES_NOT_READY, earliestResetMs: null } as AgyInteractivePlan));
    // Round 2: an explicit home (the account-swap / SessionRefresh path) is planned too — on
    // THAT account only, through the spawn gates, the quota gate and a reservation — never
    // launched on the bare home. A target the gates refuse is re-placed normally (another
    // admitted account), else the capacity wait below holds the conversation.
    if (requestedFramework === 'antigravity-cli') {
      // The run's model picks the quota group the reservation draws on (the default
      // model's group when the pin was withdrawn — D48); the deadline is the gate's
      // session default (5 h). D47: lane 'session' (may use the reserve) only for a
      // server-confirmed owner topic session started by an inbound owner message;
      // every other agy spawn is lane 'job'.
      const agyPlanModel = agyWithdrawnModel ? null : (options?.defaultModel ?? resolveFrameworkModelDefault(
        requestedFramework, this.frameworkDefaultModels()?.[requestedFramework],
      ) ?? null);
      // D93: the lifeline topic is the owner session lane (may use the reserve to the wall).
      const agyIsLifeline = this.isAgyLifelineTopic(options?.telegramTopicId);
      // Wave 3: an app message the server confirmed came from the owner's own device is an
      // owner conversation too (its target is the app conversation).
      const agySurface = agyConversationTargetOf(options);
      const agyLane: 'session' | 'job' = (options?.agyOwnerInbound === true
        && (typeof agySurface.telegramTopicId === 'number' || !!agySurface.slackChannelId || !!agySurface.appConversationKey)) || agyIsLifeline ? 'session' : 'job';
      const agyWork = agyIsLifeline
        ? { kind: 'conversation' as const, principal: 'owner' as const, sessionConfirmedLive: true }
        : this.agyWorkOriginForSpawn(options);
      const agyNoticeTarget = agyConversationTargetOf(options);
      const agySwapTarget = options?.configHome
        ? { configHome: options.configHome, ...(options.subscriptionAccountId ? { accountId: options.subscriptionAccountId } : {}) }
        : null;
      if (agySwapTarget) {
        const swapPlan = await agyPlannerFor({
          bin: 'agy', cwd: options?.cwd ?? this.config.projectDir, model: agyPlanModel, lane: agyLane,
          work: agyWork, swapTarget: agySwapTarget,
        });
        // The plan (admitted or not) decides the home and account from here; the bare pin is dropped.
        options = { ...options, configHome: undefined, subscriptionAccountId: undefined };
        if (swapPlan.kind === 'antigravity') {
          agySessionPlan = swapPlan;
        } else {
          console.warn(`[SessionManager] antigravity session "${tmuxSession}": the requested account was not admitted (${swapPlan.reasons}); placing it on an admitted account instead.`);
        }
      }
      if (!agySessionPlan) {
        agySessionPlan = await agyPlannerFor({
          bin: 'agy', cwd: options?.cwd ?? this.config.projectDir, model: agyPlanModel, lane: agyLane,
          work: agyWork,
        });
      }
      // D90: an UNPINNED session whose model group is walled on every account is re-admitted
      // on the OTHER group's default model before the capacity wait — still Antigravity
      // accounts only (framework-safe), with one notice. A topic pin is never overridden.
      // D109: tried BEFORE any cross-engine fallback (Claude or Codex enabled or not).
      if (agySessionPlan.kind === 'fallback' && !options?.defaultModel && this.antigravitySessionPlanner) {
        const alt = agyOtherGroupDefaultModel(agyPlanModel, agyModelSnapshot()?.ids ?? []);
        if (alt) {
          const altPlan = await agyPlannerFor({
            bin: 'agy', cwd: options?.cwd ?? this.config.projectDir, model: alt, lane: agyLane, work: agyWork,
          });
          if (altPlan.kind === 'antigravity') {
            agySessionPlan = altPlan;
            agyGroupSwitchModel = alt;
            const label = agyModelSnapshot()?.labels?.[alt] ?? alt;
            const convKey = agyTopicKey(agyNoticeTarget) ?? tmuxSession;
            this.sendAgyNotice(agyNoticeTarget, agyGroupSwitchNotice(label), `agy-group-switch:${convKey}:${alt}`);
            console.warn(`[SessionManager] antigravity session "${tmuxSession}": its model group is walled on every account — re-admitted on ${alt} (D90).`);
          }
        }
      }
      if (agySessionPlan.kind === 'fallback') {
        if (!agySessionPlan.framework) {
          // D8: no explicitly enabled, usable fallback. The conversation goes to the
          // existing capacity wait (a SessionCapacityRefusedError — retried when room
          // opens, never shown to the owner as an error) with ONE plain notice naming
          // the earliest reset, deduped per conversation and wall episode.
          const nowMs = Date.now();
          const retryAtMs = agySessionPlan.earliestResetMs ?? null;
          // D83: no usable fallback engine here ⇒ the notice offers (one line) to set one up.
          let offerLine: string | null | undefined;
          try { offerLine = this.agyEngineOffer ? this.agyEngineOffer(retryAtMs) : undefined; } catch { offerLine = undefined; } // @silent-fallback-ok — the default one-line offer
          const notice = agyCapacityWaitNotice(retryAtMs, nowMs, undefined, { offerOtherEngine: true, ...(offerLine !== undefined ? { offerLine } : {}) });
          const convKey = agyTopicKey(agyConversationTargetOf(options)) ?? tmuxSession;
          this.sendAgyNotice(agyConversationTargetOf(options), notice, `agy-capacity-wait:${convKey}:${retryAtMs ?? 'unknown'}`);
          // D92: keep the conversation's inbound message; it is replayed when the wall lifts.
          const heldKey = agyTopicKey(agyNoticeTarget);
          // D106: a replay that re-walls keeps the existing entry as it is (no re-hold of the joined text).
          // A system brief (Work Board) is retried by its own controller: held, it would run twice.
          const agySystemBrief = typeof options?.triggeredBy === 'string' && options.triggeredBy.startsWith('system:');
          if (heldKey && !options?.agyReplay && !agySystemBrief) {
            try {
              this.agyHeld().hold({
                // An unnamed spawn (the app's) keeps no name: its replay gets a fresh name, never
                // this generated, already-prefixed one passed back through the prefixing again.
                key: heldKey, target: agyNoticeTarget, name: name ?? '', message: initialMessage ?? '', retryAtMs,
                ...(options?.agyOwnerInbound ? { ownerInbound: true } : {}), ...(options?.defaultModel ? { defaultModel: options.defaultModel } : {}), ...(agyIsLifeline ? { lifeline: true } : {}),
                // Wave 3: an app conversation's replay needs its place and bind-token conversation id.
                ...(options?.memoryPlaceKey ? { memoryPlaceKey: options.memoryPlaceKey } : {}),
                ...(options?.bootstrapConversationIds?.length ? { bootstrapConversationIds: [...options.bootstrapConversationIds] } : {}),
              }, nowMs);
            } catch {
              // @silent-fallback-ok — the caller's own capacity-wait retry still holds the message.
            }
          }
          throw new AgyCapacityWaitError(agySessionPlan.reasons, retryAtMs, notice);
        }
        console.warn(`[SessionManager] antigravity session "${tmuxSession}" failed over to ${agySessionPlan.framework}: ${agySessionPlan.reasons}`);
        // The topic's stored id names a conversation of another engine: never hand it to the fallback.
        if (options?.resumeSessionId) options = { ...options, resumeSessionId: undefined };
      }
    }
    const framework: IntelligenceFramework = agySessionPlan?.kind === 'fallback' && agySessionPlan.framework
      ? agySessionPlan.framework
      : requestedFramework;

    // Memory privacy: decide the audience before anything else, and drop a resume
    // whose transcript was read by a different audience.
    const memoryPlaceInput = {
      telegramTopicId: options?.telegramTopicId,
      slackChannelId: options?.slackChannelId,
      memoryPlaceKey: options?.memoryPlaceKey,
      memoryPlace: options?.memoryPlace,
    };
    const memoryPlan = this.planMemorySession(framework, tmuxSession, memoryPlaceInput);
    const telegramAudienceStillCurrent = (): boolean => {
      const wiring = this.memoryPrivacyWiring;
      if (!memoryPlan || !wiring || memoryPlaceInput.telegramTopicId === undefined) return true;
      const current = wiring.privacy.audienceFor(wiring.privacy.placeFor(memoryPlaceInput, wiring.telegramGroupKey()));
      return audienceKey(current) === audienceKey(memoryPlan.audience);
    };
    // A caller that shaped its message for one audience gets it reshaped if a grant changed that.
    const actualAudience = memoryPlan?.audience.kind ?? 'open';
    if (initialMessage && options?.reshapeForAudience && options.shapedForAudience !== undefined && options.shapedForAudience !== actualAudience) {
      effectiveInitialMessage = options.reshapeForAudience(actualAudience, effectiveInitialMessage ?? initialMessage);
    }
    // Without per-transcript proof, a limited Telegram launch starts a fresh
    // engine conversation. The topic bootstrap still carries its conversation.
    const scopedTelegram = memoryPlaceInput.telegramTopicId !== undefined && !!memoryPlan?.scopeDir;
    if ((memoryPlan?.dropResume || scopedTelegram) && options?.resumeSessionId) {
      options = { ...options, resumeSessionId: undefined };
    }

    // Shared impersonation fence (spec §2.0) — see resolveFrameworkBinaryPath.
    const configuredBinaryPath = resolveFrameworkBinaryPath({
      framework,
      frameworkBinaryPaths: this.config.frameworkBinaryPaths,
      claudePath: this.config.claudePath,
      configuredFramework: this.config.framework,
    });
    if (!configuredBinaryPath) {
      throw new Error(`No binary path available for framework "${framework}"`);
    }
    // CMT-798: launch claude-code from its retained per-version copy.
    const binaryPath = this.resolveLaunchBinary(framework, configuredBinaryPath);
    // Per-call defaultModel override (used by /local-model to set Codex's
    // local model id) wins over config defaults. Config defaults survive
    // for cloud-Codex topics that haven't been customized.
    let defaultModel = options?.defaultModel ?? (options?.codexLocalProvider ? undefined : resolveFrameworkModelDefault(
      framework, this.frameworkDefaultModels()?.[framework],
    ));
    // D15 (spawn-time half): an agy model pin withdrawn since it was set runs on agy's
    // default model, with one plain notice (once per pin + model id) and a booked reason.
    if (framework === 'antigravity-cli' && agyWithdrawnModel) {
      const m = { withdrawn: agyWithdrawnModel };
      defaultModel = undefined;
      if (this.agyNoticeOnce(agyWithdrawnNoticeKey(agyPinKey, m.withdrawn))) {
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.agyModelWithdrawn',
          primary: `Run the Antigravity conversation on its pinned model ${m.withdrawn}`,
          fallback: 'The conversation runs on Antigravity\'s default model',
          reason: `Why: agy no longer offers ${m.withdrawn}`,
          impact: 'Answers come from the default model until the pin is changed',
        });
        this.sendAgyNotice(agyConversationTargetOf(options), agyModelWithdrawnNotice(m.withdrawn), agyWithdrawnNoticeKey(agyPinKey, m.withdrawn));
      }
    }
    // D90: the session runs on the model it was admitted on.
    if (framework === 'antigravity-cli' && agyGroupSwitchModel) defaultModel = agyGroupSwitchModel;
    // Codex rate-limit model-swap (see resolveCodexLaunchModel) — applies to the
    // interactive (user-facing) codex session too, not just headless spawns.
    const launchDefaultModel = await this.resolveCodexLaunchModel(framework, defaultModel, options?.codexLocalProvider);
    // Subscription-pool pinning for the INTERACTIVE (user-facing) lane (B1).
    // Mirrors the headless lane (spawnSession): when pinSessionsToPool wired the
    // spawn-account resolver, launch this claude-code session under the
    // scheduler-picked optimal account's config home and TAG it. That makes the
    // user's own conversation first-class for auto-swap — it can be moved when
    // its account walls — instead of riding the default login untagged, where
    // only ProactiveSwapMonitor's default-login fallback could rescue it.
    //   • An explicit caller-supplied configHome ALWAYS wins (the account-swap
    //     path, SessionRefresh, passes one) — the resolver is only consulted when
    //     the caller didn't pin a home itself.
    //   • Codex cloud sessions use their own resolver, never a Claude home.
    //     Local models keep their local provider and do not select a paid login.
    //   • No-op unless the resolver is wired (pinSessionsToPool) and returns an
    //     account → default-login behavior is exactly unchanged when off.
    // Framework match: a caller-supplied account (SessionRefresh, an account swap or a stale-login
    // refresh) from ANOTHER framework is dropped, and placement re-selects for this session's own
    // framework, as if no account had been passed. The session still starts; it never launches a
    // Codex pane under a Claude account (or the reverse).
    const accountMismatch = this.explicitAccountFrameworkMismatch(framework, options?.subscriptionAccountId, options?.configHome);
    if (accountMismatch && options) {
      console.warn(`[SessionManager] ${tmuxSession}: dropped a caller-supplied account for a ${framework} session (${accountMismatch}); re-selecting placement for ${framework}`);
      options = { ...options, configHome: undefined, subscriptionAccountId: undefined };
    }
    const explicitConfigHome = options?.configHome;
    if (framework === CODEX_CLI_FRAMEWORK && options?.subscriptionAccountId && !explicitConfigHome) {
      throw new Error('A Codex account pin requires its config home; refusing a tag without a matching launch home.');
    }
    const pinnedAccount = explicitConfigHome
      ? null
      : framework === 'claude-code'
        ? (this.poolAccountForSpawn({
          model: launchDefaultModel ?? null,
          modelSource: options?.defaultModel ? 'explicit' : launchDefaultModel ? 'config-default' : 'unknown',
          sessionName: tmuxSession,
          // A resumed conversation's previous account (same tmux name; the new record is saved later):
          // the resolver keeps it only when its normal pick is at the running proactive swap's line.
          preferAccountId: this.previousSessionAccount(tmuxSession, options?.resumeSessionId),
          ...(options?.avoidAccountId ? { avoidAccountId: options.avoidAccountId } : {}),
        }) ?? null)
        : framework === CODEX_CLI_FRAMEWORK && !options?.codexLocalProvider
          ? this.codexHeadlessPlacement(options?.avoidAccountId ? { avoidAccountId: options.avoidAccountId } : undefined)
          : null;
    // Census #6: when the home comes from a pinned pool account, resolve its LIVE slot through the
    // ledger gate (an explicit caller-supplied home — the account-swap / SessionRefresh path — is a
    // deliberate pin and always wins, unchanged).
    const effectiveConfigHome =
      explicitConfigHome ?? (pinnedAccount ? this.resolvePinnedSpawnHome(pinnedAccount) : undefined);
    const effectiveAccountId = options?.subscriptionAccountId ?? pinnedAccount?.accountId;
    // §2.10 provenance: the env block below and its record come from the same decision. Only recorded for
    // the claude-code lane (the only one whose env block claude-code actually reads).
    const interactiveSignIn = this.claudeSignIn(framework === 'claude-code' ? effectiveAccountId : null);
    const interactiveCredentialSource = framework === 'claude-code' ? interactiveSignIn.source : undefined;
    // This interactive session is about to launch under a pool account's config
    // home — seed the onboarding flags first or a headless-enrolled home wedges
    // it on the first-launch onboarding wizard (2026-06-09 incident). Applies to
    // both the explicit account-swap target and a resolver-pinned home.
    if (effectiveConfigHome && framework === 'claude-code') {
      this.ensurePinnedHomeInteractiveReady(
        effectiveConfigHome,
        explicitConfigHome ? 'interactive account-swap' : 'interactive pin',
      );
    }
    // Resume Follows the Account (docs/specs/resume-follows-account.md §3.1).
    // Claude opens a resume transcript only from the login folder it runs
    // under. When a topic conversation is launched under a pool/swap login,
    // place the freshest copy there first; if none exists (or the id is an
    // internal one-shot call), launch fresh instead of letting Claude exit
    // with "No conversation found".
    let resumeReopenFailed = false;
    if (
      options?.resumeSessionId &&
      framework === 'claude-code' &&
      effectiveConfigHome &&
      (options.telegramTopicId !== undefined || options.slackChannelId) &&
      this.resumeFollowsAccountEnabled()
    ) {
      const outcome = await placeResumeTranscript(options.resumeSessionId, effectiveConfigHome);
      console.log(`[SessionManager] Resume placement for "${tmuxSession}": ${outcome} (uuid=${options.resumeSessionId}, home=${effectiveConfigHome})`);
      if (outcome === 'not-found' || outcome === 'one-shot') {
        resumeReopenFailed = true;
        options = { ...options, resumeSessionId: undefined };
      }
      if (outcome === 'not-found' || outcome === 'one-shot' || outcome === 'forked') {
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.resumePlacement',
          primary: 'Place the topic conversation in the login the session launches under',
          fallback: outcome === 'forked'
            ? 'A diverged copy in the target login was set aside and the freshest copy placed'
            : 'The session launched without its earlier conversation',
          reason: `Why: resume placement outcome ${outcome}`,
          impact: outcome === 'forked'
            ? 'No data lost; the diverged copy is kept beside the transcript'
            : 'The session starts from recent topic messages instead of the full conversation',
        });
      }
    }
    // The Codex half of Resume Follows the Account. `codex resume <thread>` reads the
    // conversation only from the CODEX_HOME it runs under, so before relaunching a
    // Codex conversation under an account's home, place the freshest copy there.
    // Without it the launch below (which now honours the home) would stop at
    // "no rollout found"; the earlier code avoided that only by ignoring the home
    // and running on the default login under another account's name (2026-11-18).
    // A relaunch WITHOUT an account home runs on the default login, and is placed
    // too: after a swap the conversation continued in the account's home, and the
    // default home holds only the older copy, so resuming there would silently drop
    // every turn taken on the account. There, a conversation found nowhere keeps
    // today's behaviour (the default home is where it was always looked for).
    const defaultCodexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
    const codexPlacementHome = effectiveConfigHome ?? defaultCodexHome;
    // The thread id names a file copied between homes, so it is checked here too. This is
    // a file-copy guard, not a launch flag: the --resume flag keeps its own guard in the builder.
    const codexThreadToPlace = options?.resumeSessionId;
    if (
      codexThreadToPlace &&
      framework === CODEX_CLI_FRAMEWORK &&
      (effectiveConfigHome || this.codexAccountHomesResolver || options?.codexMoveHome) &&
      isSafeSessionRef(codexThreadToPlace)
    ) {
      let outcome: CodexRolloutPlacement | 'error';
      try {
        // A move already synchronized the live rollout. Another login's clock
        // must not make an older copy win a second placement.
        if (options?.codexMoveHome) {
          const file = await findRolloutFile(codexThreadToPlace, options.codexMoveHome);
          outcome = file && await placeCodexMove(codexThreadToPlace, file, codexPlacementHome)
            ? (options.codexMoveHome === codexPlacementHome ? 'present' : 'copied') : 'not-found';
        } else {
          const sources = [defaultCodexHome, ...(this.codexAccountHomesResolver?.() ?? [])];
          outcome = (await placeCodexResumeRollout(codexThreadToPlace, codexPlacementHome, sources)).outcome;
        }
      } catch (err) {
        // @silent-fallback-ok — reported below; the session launches fresh instead of failing.
        console.warn(`[SessionManager] Codex resume placement failed for "${tmuxSession}": ${err instanceof Error ? err.message : String(err)}`);
        outcome = 'error';
      }
      console.log(`[SessionManager] Codex resume placement for "${tmuxSession}": ${outcome} (thread=${codexThreadToPlace}, home=${codexPlacementHome})`);
      if (pinnedAccount && (outcome === 'not-found' || outcome === 'error')) {
        throw new Error('codex-account-resume-unavailable: the saved conversation could not be placed in the selected account; no fresh conversation was started.');
      }
      if ((explicitConfigHome || options?.codexMoveHome) && (outcome === 'not-found' || outcome === 'error')) {
        resumeReopenFailed = true;
        options = { ...options, resumeSessionId: undefined };
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.codexResumePlacement',
          primary: 'Place the Codex conversation in the account home the session launches under',
          fallback: 'The session launched without its earlier conversation',
          reason: `Why: Codex resume placement outcome ${outcome}`,
          impact: 'The session starts from recent topic messages instead of the full conversation',
        });
      }
    }
    // antigravity-cli: HOME = the placed account's home (else the explicit swap
    // home, else the agent's default home), refused by name when it has no login
    // (agy would sit on an OAuth URL). Continuity per topic: the prior spawn's log
    // names the conversation; when the home changed (account move) its .db is
    // copied into the new home first, then `--conversation=<id>` resumes it. A
    // conversation that cannot be placed launches fresh and is disclosed.
    let agyHome: string | undefined;
    let agyAccountId: string | null = null;
    let agyLogFile: string | undefined;
    let agyTopicKeyForSpawn: string | null = null;
    if (framework === 'antigravity-cli') {
      // D1: sessions run in the slot's WORK home (`<slot>/tools`, Instar's MCP servers).
      // An explicit swap home is a pool row's configHome (the slot folder, or an older
      // row's toolless home) and maps to the same slot's work home.
      agyHome = (effectiveConfigHome ? agyHomeForPurpose(effectiveConfigHome, 'work') : undefined)
        ?? (agySessionPlan?.kind === 'antigravity' ? agySessionPlan.home : undefined)
        ?? resolveAgyHome(this.config.projectName, 1, 'work');
      agyAccountId = effectiveAccountId
        ?? (agySessionPlan?.kind === 'antigravity' ? agySessionPlan.accountId : null);
      if (!agyHomeIsSignedIn(agyHome)) {
        if (agySessionPlan?.kind === 'antigravity') {
          releaseAgySessionPlacement(antigravityQuotaGate(), agySessionPlan.accountId, agySessionPlan.reservationId, Date.now());
        }
        // Self-heal: the agent signs this work home in (browser hand-off), never an owner ask.
        try { this.agyWorkHomeSignInHandler?.(agyAccountId, agyHome); } catch { /* @silent-fallback-ok — the hook is a signal; the refusal stands */ }
        const err = new Error(
          `agy-not-signed-in: ${AGY_WORK_HOME_NOT_SIGNED_IN} — refusing an antigravity-cli conversation: the Antigravity ` +
            'work home it would run under has no login yet. The agent is signing it in; the conversation can start once it has.',
        ) as Error & { code?: string };
        err.code = AGY_WORK_HOME_NOT_SIGNED_IN;
        throw err;
      }
      this.ensureAgyWorkHomeMcp(agyHome);
      // engine-guard-hooks-agy-gemini §2.3: the work home's pre-tool guard hook, written and verified
      // before the session starts; a refusal releases the quota reservation and refuses the spawn.
      this.ensureEngineWorkHomeHooks(framework, agyHome, () => {
        if (agySessionPlan?.kind === 'antigravity') {
          releaseAgySessionPlacement(antigravityQuotaGate(), agySessionPlan.accountId, agySessionPlan.reservationId, Date.now());
        }
      }, agyConversationTargetOf(options));
      agyTopicKeyForSpawn = agyTopicKey(agyConversationTargetOf(options));
      // D13: a move between homes copies only after the prior pane's agy exited, and only
      // between accounts of the same owner principal.
      const resumePlan = await planAgyTopicResumeAsync({
        store: this.agyTopics(),
        key: agyTopicKeyForSpawn,
        home: agyHome,
        stateDir: this.agyStateDir(),
        tmuxSession,
        nowMs: Date.now(),
        toAccountId: agyAccountId,
        ...(this.agyAccountPrincipalResolver ? { principalOf: this.agyAccountPrincipalResolver } : {}),
        // The tmux session existing at all counts as alive (isSessionAlive looks for a Claude process).
        isSessionAlive: (name: string) => this.tmuxSessionExists(name),
      });
      agyLogFile = resumePlan.logFile;
      console.log(`[SessionManager] agy continuity for "${tmuxSession}": ${resumePlan.conversationId ? `resume ${resumePlan.conversationId} (${resumePlan.placement})` : resumePlan.lostConversationId ? `fresh — conversation ${resumePlan.lostConversationId} ${resumePlan.placement}` : 'fresh'} (home=${agyHome})`);
      options = { ...options, resumeSessionId: resumePlan.conversationId };
      if (resumePlan.lostConversationId) {
        resumeReopenFailed = true;
        // D13: one plain notice to the person; the in-band note + the respawn's
        // continuation summary (initial message) carry the context into the session.
        this.sendAgyNotice(agyConversationTargetOf(options), AGY_RESUME_LOST_NOTICE, `agy-resume-lost:${agyTopicKeyForSpawn ?? tmuxSession}:${resumePlan.lostConversationId}`);
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.agyResumePlacement',
          primary: 'Resume the topic\'s Antigravity conversation in the home the session launches under',
          fallback: 'The session launched without its earlier conversation',
          reason: `Why: agy conversation placement outcome ${resumePlan.placement}`,
          impact: 'The session starts from recent topic messages instead of the full conversation',
        });
      }
      recordAgyTopicSpawn(this.agyTopics(), agyTopicKeyForSpawn, {
        logFile: agyLogFile,
        home: agyHome,
        accountId: agyAccountId,
        sessionName: tmuxSession,
        conversationId: resumePlan.conversationId ?? null,
        panePid: null,
        pendingMove: resumePlan.movedFrom ?? null,
      }, Date.now());
    }
    if (resumeReopenFailed && effectiveInitialMessage) {
      effectiveInitialMessage = `${RESUME_REOPEN_FAILED_NOTE}\n\n${effectiveInitialMessage}`;
    }
    assertBrowserMcpProfilesSafe(options?.cwd ?? this.config.projectDir, framework, effectiveConfigHome, this.config.projectDir);
    const { plan: interactiveThreadline, mcpFlags: interactiveMcpFlags, tag: interactiveTransportTag } =
      this.planInteractiveThreadlineMcp(framework, binaryPath, { ...options, configHome: effectiveConfigHome }); // threadline-mcp-local-http D3
    const launchSpec = buildInteractiveLaunch(framework, {
      binaryPath,
      ...(options?.resumeSessionId ? { resumeSessionId: options.resumeSessionId } : {}),
      ...(launchDefaultModel ? { defaultModel: launchDefaultModel } : {}),
      // Warm-session A2A: pin a deterministic --session-id (claude-only, ignored
      // when resuming) so eviction mid-thread falls back to --resume losslessly.
      ...(options?.sessionId && !options?.resumeSessionId ? { sessionId: options.sessionId } : {}),
      ...(options?.codexLocalProvider ? { codexLocalProvider: options.codexLocalProvider } : {}),
      // Subscription & Auth Standard P1.3: per-account config home → CLAUDE_CONFIG_DIR
      // (claude-code) or CODEX_HOME (codex-cli) for the launched session.
      // effectiveConfigHome = explicit caller home, else the resolver-pinned one.
      // antigravity-cli: the placed agy home (HOME), its launch folder (trusted
      // via --settings) and the per-spawn run log the conversation id is read from.
      ...(agyHome ? { configHome: agyHome, cwd: options?.cwd ?? this.config.projectDir } : effectiveConfigHome ? { configHome: effectiveConfigHome } : {}),
      ...(agyLogFile ? { agyLogFile } : {}),
      // Per-agent codex threadline MCP override (ignored by non-codex builders).
      ...(this.config.codexThreadlineMcp ? { codexThreadlineMcp: this.config.codexThreadlineMcp } : {}),
      ...(interactiveThreadline.transport === 'http' && interactiveThreadline.codexArgs
        ? { codexThreadlineHttpArgs: interactiveThreadline.codexArgs } : {}),
      // Dynamic MCP Lifecycle (claude-code only): launch with a lean/explicit MCP
      // subset when resolved. Fail-safe to [] (full .mcp.json) — a no-op while the
      // feature is dark, and never strands a launch. Ignored by other frameworks.
      // Threadline HTTP (when chosen and dynamic MCP is off) rides the same flag slot.
      ...(interactiveMcpFlags.length > 0 ? { mcpFlags: interactiveMcpFlags } : {}),
      // pi-cli: pin session transcripts into the agent state dir so they are
      // durable + discoverable (PI-HARNESS-INTEGRATION-SPEC §2.2). Ignored by
      // every other framework's builder.
      ...(framework === 'pi-cli'
        ? { piSessionDir: path.join(this.config.projectDir, '.instar', 'state', 'pi-sessions') }
        : {}),
      // grok-build interactive step-3 gate (grok-build spec §7 round-8):
      // enabledFrameworks is the reviewer lever; interactive sessions need
      // the DISTINCT sessions.grokInteractiveSessions opt-in.
      ...(framework === 'grok-build'
        ? {
            grokInteractiveOptIn: computeGrokInteractiveOptIn({
              ...(this.config.enabledFrameworks
                ? { enabledFrameworks: this.config.enabledFrameworks }
                : {}),
              ...(this.config.grokInteractiveSessions !== undefined
                ? { grokInteractiveSessions: this.config.grokInteractiveSessions }
                : {}),
            }),
          }
        : {}),
      // Topic Profile §6: per-topic thinking mode (claude --effort / codex
      // model_reasoning_effort; strict no-op on gemini/pi).
      ...(options?.thinkingMode ? { thinkingMode: options.thinkingMode } : {}),
      // Topic Profile: direct per-topic Claude `--effort` pin (claude-code
      // only; the builder validates the enum + drops an unknown value).
      ...(options?.effort ? { effort: options.effort } : {}),
    });

    // Never-Silent Conversation §1.5: a session in a folder its engine home never trusted can stop
    // at a "trust this folder?" dialog and never answer. Record the agent's own launch folder first,
    // through the engine's own seeder (adapter table). Under vitest the default home is skipped: it is
    // the operator's real home.
    recordFolderTrust(framework, launchSpec.envOverrides, options?.cwd ?? this.config.projectDir);
    const memoryScoped = Boolean(memoryPlan?.scopeDir && memoryPlan.settingsPath);
    if (memoryScoped) {
      applyMemorySessionLaunch(launchSpec.argv, memoryPlan!.settingsPath!, memoryPlan!.scopeDir!);
    } else {
      this.linkAgentOwnedMemory(framework, launchSpec.envOverrides, options?.cwd ?? this.config.projectDir);
    }
    const memoryToken = memoryScoped
      ? this.memoryPrivacyWiring!.privacy.issueSessionToken(interactiveSessionId, memoryPlan!.audience, memoryPlan!.placeKey)
      : null;
    const memoryScopeEnv = memoryPlan ? memoryScopeEnvValue(memoryPlan.audience) : null;
    // Linux: the sandboxed shell reaches the agent server only through the sandbox proxy.
    const memoryCurlHome = memoryScoped ? prepareSessionCurlHome(memoryPlan!.scopeDir!) : null;

    const interactiveCapture: { launch?: JobRunLaunch } = {};
    // Spawn the framework CLI in tmux — no bash -c shell intermediary.
    // Uses tmux -e flags to set/unset env vars directly, matching spawnSession pattern.
    // This avoids shell injection risks and handles binary paths with spaces.
    try {
      const tmuxArgs = [
        'new-session', '-d',
        '-s', tmuxSession,
        '-c', options?.cwd ?? this.config.projectDir,
        '-x', '200', '-y', '50',
        // Opt-in: raise Claude Code's own retry count so it rides out transient
        // throttle/overload longer before surfacing to the RateLimitSentinel.
        ...(this.config.claudeCodeMaxRetries != null
          ? ['-e', `CLAUDE_CODE_MAX_RETRIES=${this.config.claudeCodeMaxRetries}`]
          : []),
        '-e', `INSTAR_SESSION_ID=${interactiveSessionId}`,
        ...await this.originTokenEnvFlags({
          sessionId: interactiveSessionId, harnessId: framework, projectDir: options?.cwd ?? this.config.projectDir,
          configuredModel: resolveInteractiveLaunchModel(framework, launchDefaultModel, options?.codexLocalProvider),
          nativeSessionId: options?.resumeSessionId ?? (framework === 'claude-code' ? options?.sessionId : undefined),
          configHome: this.originConfigHome(framework, launchSpec.envOverrides),
        }), // Expose instar session ID to hook events
        '-e', `INSTAR_SESSION_NAME=${tmuxSession}`, // Threadline binding: attributes a relay-send to its origin session
        ...this.telemetryIdentityEnvFlags(options?.telegramTopicId), // skill-learning slice 0: INSTAR_MACHINE_ID / INSTAR_TOPIC_ID
        '-e', `INSTAR_SERVER_URL=http://localhost:${this.config.port}`,
        '-e', `INSTAR_AUTH_TOKEN=${memoryToken ?? this.config.authToken}`,
        ...(memoryScopeEnv ? ['-e', `INSTAR_MEMORY_SCOPE=${memoryScopeEnv}`] : []),
        ...(memoryScoped ? [
          '-e', `INSTAR_PORT=${this.config.port}`,
          '-e', `CLAUDE_CODE_TMPDIR=${path.join(memoryPlan!.scopeDir!, 'tmp')}`,
          '-e', `TMPDIR=${path.join(memoryPlan!.scopeDir!, 'tmp')}`,
        ] : []),
        ...(memoryCurlHome ? ['-e', `CURL_HOME=${memoryCurlHome}`] : []),
        ...(memoryScoped ? [] : interactiveThreadline.secretEnvFlags), // threadline-mcp-local-http D2 (flag on only)
        ...(framework === 'claude-code' ? CLAUDE_MCP_TOOL_TIMEOUT_ENV_FLAGS : []), // long waits
        '-e', `INSTAR_AGENT_ID=${this.config.projectName}`,
        // The agent HOME (the `.instar` PARENT), distinct from CLAUDE_PROJECT_DIR.
        // A worktree session's project dir has no `.instar/config.json` and no
        // `.instar/state/`, so any hook that resolved those from the project dir
        // silently no-opped for exactly the sessions doing mutating work. Hooks
        // resolve agent-scoped files as `<INSTAR_AGENT_HOME>/.instar/...` — the
        // `.instar` segment is part of every such path, never implied.
        '-e', `INSTAR_AGENT_HOME=${this.config.projectDir}`,
        '-e', `INSTAR_FRAMEWORK=${framework}`,
        // durable-conversation-identity §7: per-session bind token scoping
        // durable-state opens to this spawn's bootstrap conversation set
        // (Telegram topic, or the Slack dispatch's minted conversation id).
        ...this.bindTokenEnvFlags(
          tmuxSession,
          options?.bootstrapConversationIds ??
            (typeof options?.telegramTopicId === 'number' ? [options.telegramTopicId] : []),
        ),
        ...(memoryScoped ? [] : this.ghTokenEnvFlags()), // P3b: per-agent vault GitHub token (empty when no vault token)
        // Framework-specific env additions/clears (e.g., CLAUDECODE=)
        ...Object.entries(launchSpec.envOverrides).flatMap(([k, v]) => ['-e', `${k}=${v}`]),
        // OAuth tokens (sk-ant-oat01-...) go in CLAUDE_CODE_OAUTH_TOKEN to enable
        // interactive mode auth via subscription. API keys (sk-ant-api03-...) go in
        // ANTHROPIC_API_KEY for direct API billing. Codex reads its own
        // OPENAI_API_KEY but harmless to pass these — Codex ignores them.
        ...interactiveSignIn.env,
        // Isolate database credentials — spawned sessions must never inherit production
        // database URLs from the parent shell. (Learned from Portal incident 2026-02-22)
        '-e', 'DATABASE_URL=',
        '-e', 'DIRECT_DATABASE_URL=',
        ...paidSessionKeyTmuxArgs(),
        '-e', 'DATABASE_URL_PROD=',
        '-e', 'DATABASE_URL_DEV=',
        '-e', 'DATABASE_URL_TEST=',
      ];

      if (options?.telegramTopicId) {
        tmuxArgs.push('-e', `INSTAR_TELEGRAM_TOPIC=${options.telegramTopicId}`);
      }

      if (options?.slackChannelId) {
        tmuxArgs.push('-e', `INSTAR_SLACK_CHANNEL=${options.slackChannelId}`);
      }

      // Thread→session (§5.3): when this session belongs to a Slack thread, carry the
      // thread_ts so the session's reply path can thread its replies. Absent for
      // channel-level sessions (today's behavior unchanged).
      if (options?.slackThreadTs) {
        tmuxArgs.push('-e', `INSTAR_SLACK_THREAD_TS=${options.slackThreadTs}`);
      }

      // ── slack-followthrough-generalization §4.4: channel-neutral conversation id
      // for the Action-Claim Stop hook. Resolved IDENTICALLY to the bind token's
      // bootstrap set above (bootstrapConversationIds[0] ?? telegramTopicId), so
      // the id the hook posts is ALWAYS in the token's set (§4.3 gate never 403s
      // its own session). 1:1 GUARD (R2-EXT-C1): injected ONLY for a session that
      // is 1:1 with the conversation — NEVER on the shared `lifeline` session, which
      // serves both the Telegram system topic AND Slack DMs. On the lifeline the
      // hook (which keys ONLY on INSTAR_CONVERSATION_ID, no fallback) registers
      // nothing — a genuine untracked miss, never a cross-channel mis-delivery.
      if (name !== 'lifeline') {
        const conversationEnvId =
          options?.bootstrapConversationIds?.[0] ??
          (typeof options?.telegramTopicId === 'number' ? options.telegramTopicId : undefined);
        if (typeof conversationEnvId === 'number') {
          tmuxArgs.push('-e', `INSTAR_CONVERSATION_ID=${conversationEnvId}`);
        }
      }

      tmuxArgs.push(...launchSpec.argv);

      if (options?.resumeSessionId) {
        console.log(`[SessionManager] Resuming session: ${options.resumeSessionId} (framework: ${framework})`);
      } else {
        console.log(`[SessionManager] Spawning interactive session "${tmuxSession}" (framework: ${framework})`);
      }

      if (delivery?.retryOf && (!delivery.current() || delivery.available?.() === false)) throw new Error('The topic stopped or the message was replaced before launch');
      if (!telegramAudienceStillCurrent()) throw new MemoryPrivacyUnavailableError('Telegram privacy changed during startup');
      this.ensureCleanTmuxServer(); // CMT-169: the server must not start from this secret-bearing argv
      if (options?.thinkingMode === 'persistent') {
        this.captureLaunchRecord(interactiveCapture, binaryPath, launchSpec, options.thinkingMode, tmuxArgs);
      }
      this.runBoundedNewSession(tmuxArgs, tmuxSession, interactiveSessionId);
      interactiveTmuxCreated = true;
      this.retainFailedExitStatus(tmuxSession);
      // The agy session is live: its reservation is finished when it ends.
      if (agySessionPlan?.kind === 'antigravity' && agySessionPlan.reservationId) {
        this.agySessionReservations.set(interactiveSessionId, { accountId: agySessionPlan.accountId, reservationId: agySessionPlan.reservationId, renewedAtMs: Date.now() });
      }
      // D13: remember the pane's process (agy itself, via `exec`) so a later move of this
      // conversation to another home waits for it to exit before copying.
      if (framework === 'antigravity-cli' && agyTopicKeyForSpawn) {
        try {
          const pid = withSyncOp(() => execFileSync(this.config.tmuxPath, ['list-panes', '-t', `=${tmuxSession}:`, '-F', '#{pane_pid}'], { encoding: 'utf-8', timeout: 5000 })).toString().trim().split(/\s+/)[0];
          if (pid && /^\d+$/.test(pid)) this.agyTopics().patch(agyTopicKeyForSpawn, { panePid: Number(pid) });
        } catch {
          // @silent-fallback-ok — without a pid the move waits on the tmux session alone.
        }
      }

      // Increase tmux scrollback buffer for dashboard history support
      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, [
          'set-option', '-t', `=${tmuxSession}:`, 'history-limit', '50000',
        ], { encoding: 'utf-8', timeout: 5000 }));
      } catch {
        // @silent-fallback-ok — history-limit is a nice-to-have
      }
    } catch (err) {
      // A placed agy session that never started gives its reservation back.
      if (!interactiveTmuxCreated && agySessionPlan?.kind === 'antigravity') {
        releaseAgySessionPlacement(antigravityQuotaGate(), agySessionPlan.accountId, agySessionPlan.reservationId, Date.now());
      }
      this.revokeOriginSession(interactiveSessionId);
      this.releaseAdmissionFor(tmuxSession); // a failed spawn must not hold the recovery slot
      throw new Error(`Failed to create interactive tmux session: ${this.originSpawnError(err)}`);
    }

    // Track it in state (with default timeout — interactive sessions shouldn't hang forever)
    const session: Session = {
      id: interactiveSessionId,
      ...(interactiveCapture.launch ? { launch: interactiveCapture.launch } : {}),
      name: name || tmuxSession,
      ...(options?.telegramTopicId !== undefined ? { telegramTopicId: options.telegramTopicId } : {}),
      status: 'running',
      tmuxSession,
      startedAt: new Date().toISOString(),
      // Carry the framework so the dashboard renders engine-aware (a Codex
      // interactive session must not display as a Claude one). Model is the
      // framework-resolved model THIS session was actually launched with —
      // we use launchDefaultModel (post Codex rate-limit swap), not the raw
      // config default, so GET /sessions records the model chosen at launch.
      // Left undefined only when no model was pinned (the CLI uses its own
      // account default).
      framework,
      ...(resolveInteractiveLaunchModel(framework, launchDefaultModel, options?.codexLocalProvider)
        ? { model: resolveInteractiveLaunchModel(framework, launchDefaultModel, options?.codexLocalProvider) }
        : {}),
      // P1.3: which subscription-pool account this session runs under (an explicit
      // quota-aware swap/placement, OR the resolver-pinned account for B1 — the
      // user-facing interactive lane is now tagged just like the headless lane).
      // Undefined for single-account agents (resolver unwired → no pin).
      ...(effectiveAccountId ?? agyAccountId ? { subscriptionAccountId: (effectiveAccountId ?? agyAccountId)! } : {}),
      // §2.10 credential provenance — derived from the SAME predicate as the env block.
      ...(interactiveCredentialSource ? { credentialSource: interactiveCredentialSource } : {}),
      ...(memoryPlan ? { memoryAudience: audienceKey(memoryPlan.audience) } : {}),
      ...(memoryPlan?.scopeDir ? { memoryScopeDir: memoryPlan.scopeDir, memorySettingsPath: memoryPlan.settingsPath ?? undefined } : {}),
      ...(memoryPlan ? { memoryPlaceInput: {
        telegramTopicId: options?.telegramTopicId, slackChannelId: options?.slackChannelId,
        memoryPlaceKey: options?.memoryPlaceKey, memoryPlace: options?.memoryPlace,
      } } : {}),
      ...(options?.slackChannelId ? { slackChannelId: options.slackChannelId } : {}),
      ...(options?.triggeredBy ? { triggeredBy: options.triggeredBy } : {}),
      prompt: effectiveInitialMessage,
      ...(framework === CODEX_CLI_FRAMEWORK && !effectiveInitialMessage && !options?.resumeSessionId ? { startedWithoutText: true } : {}),
      maxDurationMinutes: this.effectiveMaxDurationMinutes,
      // R2.8/L13: record the spawn cwd so a resume-queue entry can revive
      // this session in ITS tree (worktree round-trip).
      cwd: options?.cwd ?? this.config.projectDir,
      ...interactiveTransportTag,
    };
    this.state.saveSession(session);

    // Wait for Claude to be ready, then send the initial message.
    // Resume sessions load large JONSLs which trigger TUI redraws — use longer timeout
    // and a stabilization delay to avoid injecting text that gets wiped by the redraw.
    // Fresh sessions also get a generous timeout (90s) to handle slow API auth,
    // large CLAUDE.md loading, and session-start hook execution.
    const readyTimeout = options?.resumeSessionId ? 120_000 : 90_000;
    // Write the durable pending injection before trying to deliver a notice that
    // can wait on Telegram. A service restart must not lose the user's message.
    if (effectiveInitialMessage) {
      // DURABILITY (finding 8d300555): the inject below happens after an async
      // readiness wait — codex can take tens of seconds to boot, and a server
      // restart in that window used to silently drop the message (the pending
      // inject was process-local; tmux survived idle, the bootstrap file sat
      // unconsumed, the operator waited on nothing). Record the pending inject
      // BEFORE the wait; handleReadyAndInject clears it only after the inject
      // actually runs; recoverPendingInjects sweeps survivors at boot.
      if (options?.answerTap || delivery?.retryOf) tapBootstrapId = session.id;
      this.pendingInjects.record({
        tmuxSession,
        // SEC-137: record the text exactly as rawInject will type it, so the
        // Stage-B first-message match compares like with like.
        initialMessage: sanitizeTypedText(effectiveInitialMessage),
        ...(delivery && !delivery.recovery() && !delivery.replay ? { startupDelivery: true } : {}),
        telegramTopicId: options?.telegramTopicId,
        ...(session.telegramTopicId !== undefined ? { telegramSessionId: session.id } : {}),
        conversationId: options?.bootstrapConversationIds?.[0] ?? options?.telegramTopicId,
        // Only a genuinely fresh Codex spawn may use the narrow offset-zero
        // bootstrap lane. Resume/recovery records and records written by old
        // binaries remain fail-closed even if session state is incomplete.
        freshPreRolloutBootstrap: framework === 'codex-cli' && !options?.resumeSessionId,
      });
    }
    if (session.memoryScopeDir && session.telegramTopicId !== undefined) {
      try {
        await this.telegramPrivacyLaunch?.announceLimited(session.telegramTopicId, session.id);
      } catch (err) {
        // @silent-fallback-ok — a delivery failure cannot roll back the already running session.
        console.warn('[memory-privacy] limited-session notice failed', err instanceof Error ? err.name : 'unknown error');
      }
    }
    if (!telegramAudienceStillCurrent()) {
      await this.retireMemorySession(session);
      throw new MemoryPrivacyUnavailableError('Telegram privacy changed before the initial message');
    }
    if (effectiveInitialMessage) {
      const assertBootstrapAudience = memoryPlan && memoryPlaceInput.telegramTopicId !== undefined
        ? () => this.assertTelegramBootstrapAudience(session, tmuxSession, memoryPlaceInput.telegramTopicId!, memoryPlaceInput)
        : undefined;
      const onStartupDeath = delivery && !options?.resumeSessionId ? async () => {
        if (delivery.shuttingDown?.() && delivery.current()) return;
        const retryPending = delivery.current() && delivery.available?.() !== false
          && !delivery.replay && !delivery.retryOf && !delivery.recovery();
        const release = retryPending ? delivery.holdTopic?.('retry') : undefined;
        try {
          const owns = () => this.pendingInjects.list().records.find(r => r.tmuxSession === tmuxSession
            && r.telegramSessionId === session.id && !r.tombstone);
          const record = owns();
          if (!record) {
            if (delivery.current() && this.state.findSessionByTmux(tmuxSession)?.id === session.id) await delivery.failed(false);
            return;
          }
          if (record.doNotReplay) return;
          this.pendingInjects.record({ ...record, doNotReplay: true, retryPending });
          const saved = owns();
          if (!saved?.doNotReplay || (retryPending && !saved.retryPending)) {
            if (delivery.current()) await delivery.failed(false);
            return;
          }
          // Leave the original session visible to the exit monitor when ingress
          // owns delivery. Its normal restart supplies no second copy of the text.
          if (!retryPending && !delivery.retryOf && !delivery.replay) {
            if (delivery.current()) await delivery.failed();
            return;
          }
          if (delivery.retryOf || delivery.replay) this.noteFirstMessage(session.id, 'retried');
          const old = this.state.getSession(session.id);
          if (old?.status === 'running') {
            old.status = 'failed';
            old.endedAt = new Date().toISOString();
            this.state.saveSession(old);
          }
          this.releaseAdmissionFor(tmuxSession);
          if (!delivery.current()) return;
          if (!retryPending) { await delivery.failed(); return; }
          const retryOptions = {
            ...options, startupDelivery: { ...delivery, holdTopic: undefined, retryOf: session.id },
            awaitInitialInjection: true, telegramPrivacyChecked: false,
          };
          try {
            // A caller waiting for this injection still holds the conversation lock.
            if (options?.awaitInitialInjection) await this.spawnInteractiveSessionUnlocked(initialMessage, name, retryOptions);
            else await this.spawnInteractiveSession(initialMessage, name, retryOptions);
          } catch (err) {
            console.error('[SessionManager] First message retry failed', err instanceof Error ? err.name : 'unknown');
            // A thrown submit can be an uncertain write. Never type it again.
            const pending = owns();
            // Only the original retry record proves the replacement never took the message.
            if (pending?.retryPending && delivery.shuttingDown?.() && delivery.current()) return;
            if (pending?.retryPending) this.pendingInjects.record({ ...pending, retryPending: false });
            if (delivery.current()) await delivery.failed(false);
          }
        } finally {
          release?.();
        }
      } : undefined;
      const injectOptions = { ...options, ...(assertBootstrapAudience ? { assertBootstrapAudience } : {}),
        ...(onStartupDeath ? { onStartupDeath, deliverySession: session.id } : {}) };
      // Only the resume of an account move (its caller names the login): its text is our own. An ordinary start's
      // text is a person's message and must still reach the session, whichever start that is.
      const startedFor = options?.configHome && options.resumeSessionId ? { startedFor: session.id } : {};
      const injection = this.handleReadyAndInject(tmuxSession, name, effectiveInitialMessage, readyTimeout,
        framework === CODEX_CLI_FRAMEWORK && pinnedAccount && options?.resumeSessionId
          ? { ...injectOptions, strictCodexResume: true, ...startedFor }
          : { ...injectOptions, ...startedFor });
      if (options?.awaitInitialInjection) {
        await injection;
      } else if (options?.onFirstMessage) {
        const sessionId = session.id;
        options.onFirstMessage(injection.catch((err) => {
          console.error(`[SessionManager] Error during ready-and-inject for "${tmuxSession}": ${err}`);
          this.forgetRefusedFirstMessage(tmuxSession, sessionId);
          throw err;
        }));
      } else injection.catch((err) => {
        console.error(`[SessionManager] Error during ready-and-inject for "${tmuxSession}": ${err}`);
      });
    }

    this.recordShadowOutcome(shadowOutcome, 'runner-created');
    return tmuxSession;
    } catch (err) {
      this.recordShadowOutcome(shadowOutcome, 'unresolved');
      // A refused tap can be tried again. Boot recovery must not also send it.
      // The fresh retry or another launch may already own this session name.
      if (tapBootstrapId) this.forgetRefusedFirstMessage(tmuxSession, tapBootstrapId);
      if (!interactiveTmuxCreated) this.releaseAdmissionFor(tmuxSession);
      throw err;
    }
  }

  /** The sender was told that its first message did not arrive, so boot recovery must not send it as well. */
  private forgetRefusedFirstMessage(tmuxSession: string, sessionId: string): void {
    if (this.pendingInjects.list().records.some(record =>
      record.tmuxSession === tmuxSession && record.telegramSessionId === sessionId
      && !record.tombstone && !record.doNotReplay)) {
      this.pendingInjects.clear(tmuxSession);
    }
  }

  private async injectBootstrap(
    tmuxSession: string,
    initialMessage: string,
    conversationId: number | undefined,
    options: { wait: boolean; onHandedOff?: () => void; promptGate?: boolean },
  ): Promise<void> {
    let handedOff = false;
    const sessionId = this.state.findSessionByTmux(tmuxSession)?.id;
    const accepted = this.injectMessage(tmuxSession, initialMessage, {
      firstParty: { source: 'session-bootstrap' },
      // A starting session's first message: at the moment of the write, one fresh capture
      // must read as the ready prompt, or nothing is typed and the pending record stays.
      ...(options.promptGate ? {
        writeGate: () => this.firstMessageWriteGate(tmuxSession),
        beforeDelayedEnter: (pastedInto) => this.firstMessageDelayedEnterCheck(tmuxSession, initialMessage, sessionId, pastedInto),
      } : {}),
      conversationId: conversationId === undefined ? undefined : String(conversationId),
      onHandedOff: () => {
        handedOff = true;
        options.onHandedOff?.();
      },
    });
    if (!accepted) throw new Error(`Initial message injection refused for "${tmuxSession}"`);
    // Journal-held messages can hand off synchronously. Otherwise wait only for
    // the writes already in this pane's queue, including this bootstrap's submit.
    if (!options.wait) return;
    if (!handedOff) await this.injectionSequencer().waitForCurrentWrites(tmuxSession);
    if (!handedOff) throw Object.assign(new Error(`Initial message injection did not settle for "${tmuxSession}"`), { code: INITIAL_MESSAGE_UNSETTLED });
  }

  /**
   * Wait for Claude to be ready, inject the initial message, and — when the
   * resume path crashes during startup — fall back to a fresh spawn carrying
   * the same message instead of silently dropping it.
   *
   * Why this exists: a stale --resume UUID can crash Claude during startup
   * (`Session died during startup` in the logs). Without fallback, the user's
   * first message after an idle pause vanishes; the presence proxy fires its
   * "session appears stopped" 5 minutes later; the user must re-send to
   * recover. The fallback closes that gap by retrying once without --resume.
   *
   * Single retry only — if the fresh-spawn also fails, we surface the error
   * via the existing degradation reporter and the bridge's own respawn paths.
   */
  private async handleReadyAndInject(
    ...args: Parameters<SessionManager['typeFirstMessageWhenReady']>
  ): Promise<void> {
    const sessionId = this.state.findSessionByTmux(args[0])?.id;
    this.noteFirstMessage(sessionId, Number.POSITIVE_INFINITY);
    try {
      await this.typeFirstMessageWhenReady(...args);
    } catch (err) {
      this.noteFirstMessage(sessionId, 'refused');
      throw err;
    }
    // Pasted: its Enter and the transcript that proves it follow within moments. A held Enter has said so already.
    if (sessionId && this.firstMessageStates?.get(sessionId) !== 'refused') {
      this.noteFirstMessage(sessionId, Date.now() + CODEX_NEVER_STARTED_GRACE_MS);
    }
  }

  private async typeFirstMessageWhenReady(
    tmuxSession: string,
    originalName: string | undefined,
    initialMessage: string,
    readyTimeout: number,
    options?: {
      telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string; resumeSessionId?: string; bootstrapConversationIds?: number[]; awaitInitialInjection?: boolean; answerTap?: boolean; onFirstMessage?: (settled: Promise<void>) => void;
      onBootstrapHandoff?: () => void;
      // Carried into the single fresh-spawn retry so it relaunches the same session shape (spec §3.2).
      framework?: IntelligenceFramework; cwd?: string; defaultModel?: string; thinkingMode?: import('./topicProfileValidation.js').ThinkingMode; effort?: import('./topicProfileValidation.js').EffortLevel; configHome?: string; subscriptionAccountId?: string;
      /** The account the conversation just ended on; the retry avoids it too. */
      avoidAccountId?: string;
      /** An automatic account move must not discard its saved conversation. */
      strictCodexResume?: boolean;
      /** The record this resume of an account move belongs to: a later start under the same name has its own wait and text. */
      startedFor?: string;
      deliverySession?: string;
      onStartupDeath?: () => Promise<void>;
      startupDelivery?: { retryOf?: string; current: () => boolean };
      assertBootstrapAudience?: () => void;
    },
  ): Promise<void> {
    const replaced = (): boolean => {
      if (options?.deliverySession) {
        const record = this.pendingInjects.list().records.find(r => r.tmuxSession === tmuxSession);
        if (record?.telegramSessionId === options.deliverySession && options.startupDelivery?.retryOf
          && !options.startupDelivery.current()) {
          this.pendingInjects.record({ ...record, doNotReplay: true });
          return true;
        }
        if (record ? record.telegramSessionId !== options.deliverySession || record.tombstone || record.doNotReplay
          : this.state.findSessionByTmux(tmuxSession)?.id !== options.deliverySession) return true;
      }
      const holders = options?.startedFor ? this.state.listSessions({ status: 'running' }).filter(s => s.tmuxSession === tmuxSession) : [];
      if (holders.length === 0 || holders.some(s => s.id === options?.startedFor)) return false;
      console.log(`[SessionManager] "${tmuxSession}" was started again meanwhile; the wait of the earlier start ends without typing or stopping anything.`);
      return true;
    };
    const ready = await this.waitForClaudeReadyWithRetry(tmuxSession, readyTimeout);
    if (replaced()) return;
    options?.assertBootstrapAudience?.();
    if (ready) {
      const stabilizationMs = options?.resumeSessionId ? 5000 : 1000;
      await new Promise(r => setTimeout(r, stabilizationMs));
      if (replaced()) return;
      // The pane can change during the settle wait (a dialog can open after the prompt
      // first painted). Require the prompt again, read from one capture, before queueing;
      // the write itself checks once more (promptGate).
      await this.awaitFirstMessagePrompt(tmuxSession, 'after the settle wait');
      if (replaced()) return;
      // First-party provenance (F7): this initial message is instar's OWN
      // composed bootstrap (session context + the MANDATORY Telegram-relay
      // instructions). Marking it here covers every spawn lane that funnels
      // through ready-and-inject — cold spawns, moved-topic respawns, and the
      // pending-inject boot recovery — so the InputGuard never flags instar's
      // own boot template as a suspected prompt injection (audit F7).
      options?.assertBootstrapAudience?.();
      this.recordResumedCodexId(tmuxSession, options?.resumeSessionId);
      await this.injectBootstrap(tmuxSession, initialMessage,
        options?.bootstrapConversationIds?.[0] ?? options?.telegramTopicId,
        { wait: options?.awaitInitialInjection === true || !!options?.onFirstMessage, promptGate: true, onHandedOff: () => { this.pendingInjects.clear(tmuxSession); options?.onBootstrapHandoff?.(); } });
      console.log(`[SessionManager] Injected initial message into "${tmuxSession}" (${initialMessage.length} chars${stabilizationMs ? ', after stabilization delay' : ''})`);
      return;
    }

    // Not ready. Two flavors:
    //   (a) tmux is gone — startup crash. With --resume, the saved UUID is most
    //       likely stale or corrupt. Fall back to a fresh spawn (no --resume)
    //       carrying the same initial message.
    //   (b) tmux is alive but readiness probe couldn't see the prompt. Best
    //       effort: inject anyway, the original behavior.
    // A crashed Claude leaves a DEAD pane inside a tmux session that still
    // exists (remain-on-exit failed). Session existence is not "Claude is
    // running" — read the pane's exit fact (spec §3.2).
    const sessionExists = this.tmuxSessionExists(tmuxSession);
    const paneDead = sessionExists && this.resumeFollowsAccountEnabled() && this.isPaneDead(tmuxSession);
    if (paneDead) {
      this.logDeadPaneEvidence(tmuxSession, options?.resumeSessionId && options.framework !== CODEX_CLI_FRAMEWORK ? 'Resumed session exited during startup' : 'Session exited during startup');
      this.terminalExitCodes.delete(tmuxSession);
      this.failedExitRetained.delete(tmuxSession);
    }
    const stillAlive = sessionExists && !paneDead;
    if (!stillAlive && options?.resumeSessionId) {
      console.warn(options.strictCodexResume
        ? `[SessionManager] Codex resume failed for "${tmuxSession}" — saved conversation retained for recovery.`
        : `[SessionManager] Resume failed for "${tmuxSession}" (UUID ${options.resumeSessionId}) — tmux died during startup. Falling back to fresh spawn.`);

      // Mark the failed session BEFORE emitting the event. A concurrent
      // monitor tick that reads state in between would otherwise see a dead
      // pane still flagged `running`. Also matters because some
      // resumeFailed listeners may consult listRunningSessions to confirm
      // the failure shape.
      try {
        const failed = this.state.listSessions({ status: 'running' }).find(s => s.tmuxSession === tmuxSession);
        if (failed) {
          failed.status = 'failed';
          failed.endedAt = new Date().toISOString();
          this.state.saveSession(failed);
          this.#emitListenersIsolated('conversationEnded', failed, false);
        }
      } catch { /* state cleanup is best-effort */ }
      this.releaseAdmissionFor(tmuxSession); // the fresh respawn below re-admits on its own

      if (options.strictCodexResume) {
        // Do not emit resumeFailed: its consumer removes the saved resume id.
        // The pending bootstrap and rollout remain available for recovery.
        throw new Error('codex-account-resume-failed: the Codex launch exited before readiness. No fresh conversation was started.');
      }

      this.emit('resumeFailed', {
        tmuxSession,
        resumeSessionId: options.resumeSessionId,
        telegramTopicId: options.telegramTopicId,
        slackChannelId: options.slackChannelId,
        slackThreadTs: options.slackThreadTs,
      });

      // Best-effort tmux cleanup in case a zombie pane survived.
      try {
        await execFileAsync(this.config.tmuxPath, ['kill-session', '-t', `=${tmuxSession}`]);
      } catch { /* expected if tmux pane is already gone */ }

      // Single fresh-spawn retry. Keep the exact tmux name returned to the
      // conversation bridge. An unnamed spawn generated its name from Date.now();
      // passing undefined again generates a NEW name and strands the bridge's
      // registry on the failed resume while the fresh session answers.
      // resumeSessionId is intentionally omitted to break the bad-UUID cycle.
      try {
        const retryMessage = this.resumeFollowsAccountEnabled() && !initialMessage.startsWith(RESUME_REOPEN_FAILED_NOTE)
          ? `${RESUME_REOPEN_FAILED_NOTE}\n\n${initialMessage}`
          : initialMessage;
        const retryName = originalName ?? tmuxSession.slice(path.basename(this.config.projectDir).length + 1);
        await this.spawnInteractiveSessionUnlocked(retryMessage, retryName, {
          telegramTopicId: options.telegramTopicId,
          slackChannelId: options.slackChannelId,
          slackThreadTs: options.slackThreadTs,
          bootstrapConversationIds: options.bootstrapConversationIds,
          awaitInitialInjection: true,
          onBootstrapHandoff: options.onBootstrapHandoff,
          ...(options.answerTap ? { answerTap: true } : {}),
          // Relaunch the same session shape; a caller-pinned login is kept, a
          // pool-resolved one is chosen again by the resolver (spec §3.2).
          ...(options.framework ? { framework: options.framework } : {}),
          ...(options.cwd ? { cwd: options.cwd } : {}),
          ...(options.defaultModel ? { defaultModel: options.defaultModel } : {}),
          ...(options.thinkingMode ? { thinkingMode: options.thinkingMode } : {}),
          ...(options.effort ? { effort: options.effort } : {}),
          ...(options.configHome ? { configHome: options.configHome } : {}),
          ...(options.subscriptionAccountId ? { subscriptionAccountId: options.subscriptionAccountId } : {}),
          ...(options.avoidAccountId ? { avoidAccountId: options.avoidAccountId } : {}),
        });
        console.log(`[SessionManager] Fresh-spawn fallback injected for "${tmuxSession}" (durable custody cleared only after verified acceptance).`);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error(`[SessionManager] Fresh-spawn fallback FAILED for "${tmuxSession}": ${errMsg}`);
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.handleReadyAndInject',
          primary: 'Resume failed → fresh-spawn fallback',
          fallback: 'Both resume and fresh-spawn failed; message not delivered',
          reason: `Why: ${errMsg}`,
          impact: 'User message not delivered; bridge will respawn on next message',
        });
        throw err;
      }
      return;
    }

    // Tmux still alive but readiness probe couldn't confirm — best-effort inject.
    // (Preserves the original behavior for prompt-detection false negatives.)
    if (stillAlive) {
      // ...UNLESS the pane is sitting on a MENU. `classifyPaneState` exists for
      // exactly this: callers whose not-ready branch is DESTRUCTIVE ask it
      // instead of the boolean. Blind-injecting is destructive here — Enter
      // SELECTS the focused option, so the message does not merely get lost, it
      // ANSWERS a question on the operator's behalf.
      //
      // 2026-08-22: without this, the codex readiness fix was only half a fix.
      // Refusing to type into a menu at the READY check just moved the same
      // Enter to the timeout branch — codex's update menu (focused option:
      // `Update now`, which exits codex) would still have killed the session,
      // ~90s in rather than ~18s, and its trust-directory prompt would still
      // have been auto-answered `Yes, continue`. A delayed identical outcome is
      // not a fix.
      //
      // The message is NOT silently dropped: the durable pending-inject record
      // is left INTACT (not cleared) — clearing it here is what would drop it.
      // Be precise about what that buys, because it is easy to overstate:
      // `recoverPendingInjects` runs at SERVER BOOT, not on a menu-clear watch,
      // so the record is re-delivered on the next boot if the pane is still
      // alive and the record is under its 6h expiry, and REPORTED as a loss
      // otherwise. The immediate visibility comes from the DegradationReporter
      // entry below, and the practical recovery is the bridge's existing
      // respawn on the next inbound message. What this branch guarantees is
      // narrow and worth having on its own: the message is never typed into a
      // menu, and its non-delivery is never silent.
      // 2026-12-14: the readiness wait timed out, so the pane was never read as the
      // prompt. Typing anyway pressed Enter on whatever screen was there: a resumed
      // session's account-owner dialog (focused row "Exit Claude Code") quit on it,
      // over and over. The message is typed only if a fresh reading is now positively
      // the prompt; anything else (a menu, an unrecognised dialog, an unreadable pane)
      // is refused, reported, and the message kept as a pending inject.
      await this.awaitFirstMessagePrompt(tmuxSession, 'after the readiness timeout');
      if (replaced()) return;
      console.log(`[SessionManager] Session "${tmuxSession}" reads as ready on a fresh check after the readiness timeout — injecting`);
      // Same instar-composed bootstrap as the ready path above — first-party (F7).
      options?.assertBootstrapAudience?.();
      this.recordResumedCodexId(tmuxSession, options?.resumeSessionId);
      await this.injectBootstrap(tmuxSession, initialMessage,
        options?.bootstrapConversationIds?.[0] ?? options?.telegramTopicId,
        { wait: options?.awaitInitialInjection === true || !!options?.onFirstMessage, promptGate: true, onHandedOff: () => { this.pendingInjects.clear(tmuxSession); options?.onBootstrapHandoff?.(); } });
      return;
    }

    // tmux dead AND not a resume case — fresh spawn that crashed during startup.
    // Ordinary live messages have a single recovery owner. Other callers
    // keep their existing degradation report and tap outcome.
    if (paneDead) {
      // Remove the dead session so the next inbound message spawns cleanly
      // instead of reusing a pane with no process (spec §3.2).
      try {
        await execFileAsync(this.config.tmuxPath, ['kill-session', '-t', `=${tmuxSession}`]);
      } catch { /* @silent-fallback-ok — already gone */ }
    }
    if (options?.onStartupDeath) return options.onStartupDeath();
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.handleReadyAndInject',
      primary: 'Wait for session ready, inject initial message',
      fallback: 'tmux died during startup with no --resume to fall back from',
      reason: 'fresh-spawn crashed during startup; readiness probe could not verify prompt',
      impact: 'Initial message dropped; bridge will respawn on next inbound message',
    });
    if (options?.answerTap) throw new Error('Session exited before the tapped answer was delivered');
  }

  private assertTelegramBootstrapAudience(
    session: Session | null | undefined, tmuxSession: string, topicId: number, input: SessionPlaceInput,
  ): void {
    const wiring = this.memoryPrivacyWiring;
    if (!wiring?.privacy.enabled) return;
    const live = this.state.findSessionByTmux(tmuxSession);
    const forum = this.telegramPrivacyLaunch?.placeKey(topicId);
    const expected = audienceKey(wiring.privacy.audienceFor(wiring.privacy.placeFor(input, forum ?? wiring.telegramGroupKey())));
    if (!session || live?.id !== session.id || live.status !== 'running' || live.telegramTopicId !== topicId
      || (live.memoryAudience ?? 'open') !== expected) {
      throw new MemoryPrivacyUnavailableError('Telegram privacy changed before initial injection');
    }
  }

  /**
   * Boot-time recovery for injects orphaned by a server restart (finding
   * 8d300555). Sweeps the durable pending-inject records: a still-alive
   * session gets its message re-delivered through the normal readiness path
   * (the live incident — codex idle at a fresh prompt, bootstrap unread); a
   * dead or expired record is reported via DegradationReporter and expired —
   * the loss becomes VISIBLE instead of vanishing with the old process.
   * At-least-once by design: server death between inject and clear means one
   * duplicate on the next boot, which beats a silent drop.
   */
  async recoverPendingInjects(interruptedRetry?: (topic: number, since: string) => Promise<void>, topicHistory?: (topic: number) => ReadonlyArray<{ timestamp: string }>): Promise<{ redelivered: string[]; expired: string[]; deadSession: string[]; failed: string[] }> {
    this.menuHeld()?.start(); // what an open menu held back when the last server process ended
    const result = await sweepPendingInjects(this.pendingInjects, {
      interruptedRetry, topicHistory,
      sessionAlive: (tmux) => this.tmuxSessionExists(tmux),
      redeliver: async (record) => {
        console.log(`[SessionManager] Recovering orphaned pending inject for "${record.tmuxSession}" (queued ${record.createdAt})`);
        // Reuse the normal readiness machinery; no resume options — the target
        // session is already running, we only need ready + inject. The inject
        // path clears the record on success.
        const topicId = record.telegramTopicId;
        let assertBootstrapAudience: (() => void) | undefined;
        if (topicId !== undefined && this.memoryPrivacyWiring?.privacy.enabled) {
          const saved = record.telegramSessionId ? this.state.getSession(record.telegramSessionId) : null;
          const forum = await this.refreshTelegramPrivacyForLaunch(topicId);
          const input = saved?.memoryPlaceInput ?? { telegramTopicId: topicId };
          if (!forum || (input.memoryPlaceKey && input.memoryPlaceKey !== forum && !input.memoryPlace)) {
            throw new MemoryPrivacyUnavailableError('Telegram forum could not be verified for recovery');
          }
          const currentInput = { ...input, memoryPlaceKey: forum };
          assertBootstrapAudience = () => this.assertTelegramBootstrapAudience(saved, record.tmuxSession, topicId, currentInput);
          assertBootstrapAudience();
        }
        await this.handleReadyAndInject(record.tmuxSession, undefined, record.initialMessage, 90_000, {
          telegramTopicId: topicId,
          assertBootstrapAudience,
          bootstrapConversationIds: record.conversationId !== undefined ? [record.conversationId] : undefined,
        });
      },
      reportLoss: (record, reason) => {
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.recoverPendingInjects',
          primary: 'Re-deliver an inject orphaned by a server restart',
          fallback: `Pending inject for "${record.tmuxSession}" not re-delivered: ${reason}`,
          reason: `Why: queued ${record.createdAt}${record.telegramTopicId !== undefined ? ` for ${topicRef(record.telegramTopicId)}` : ''}`,
          impact: 'A queued initial message may not have reached its session; the bridge respawns on the next inbound message.',
        });
      },
    }).finally(() => { this.pendingInjectsSwept = true; });
    const total = result.redelivered.length + result.expired.length + result.deadSession.length + result.failed.length;
    if (total > 0) {
      console.log(`[SessionManager] Pending-inject recovery: ${result.redelivered.length} redelivered, ${result.deadSession.length} dead-session, ${result.expired.length} expired, ${result.failed.length} failed.`);
    }
    return result;
  }

  private dispatchPreparedInboundDeliveries(): void {
    if (!this.inboundDeliveries || !this.inboundDeliveryHmacKey || !this.trackedPhysicalEffects) return;
    // Selection is bounded by the store's live-row ceiling, while physical
    // effects remain capped at four per tick. Applying LIMIT 4 before the
    // runtime incarnation/ownership predicates lets durable rows for dead or
    // stale owners permanently starve a later eligible delivery.
    let eligibleEffects = 0;
    const runningByTmux = new Map(this.state.listSessions({ status: 'running' })
      .map((session) => [session.tmuxSession, session]));
    const admission = studioTraceBegin('delivery-admission');
    const prepared = this.personsFirst(this.tracePreparedDeliveryCandidates(admission), runningByTmux);
    const typedInto = new Set<string>();
    for (let delivery of prepared) {
      if (eligibleEffects >= 4) break;
      if (typedInto.has(delivery.incarnation) || this.givenUpTextStands(delivery.incarnation)) continue;
      const session = runningByTmux.get(delivery.incarnation);
      if (!session || delivery.framework !== 'codex-cli') continue;
      // A row queued for an EARLIER session under this name is never typed into
      // the current one (CMT-2795): it was meant for a conversation state that is
      // gone, and released hours later it lands out of context (69 such rows sat
      // on the Studio after Stage B was switched off on 5 Dec 2026).
      if (this.closeRowFromEarlierIncarnation(delivery, session) !== 'current') continue;
      if (!session.claudeSessionId) {
        // A session that has not started holds a queued row the drain cannot serve. Arm its
        // never-started recheck (idempotent), which also rebuilds the chain after a server restart.
        this.scheduleNeverStartedRecheck(session);
        continue;
      }
      // A submit is still in flight for this pane (CMT-2537): leave the row
      // prepared; the next monitor tick drains it once the pane is free.
      if (this.injectionSequencer().isBusy(delivery.incarnation) || this.paneHasOpenMenu(delivery.incarnation)) continue;
      // A message can come in before the record of a move does (seen 26 Dec 2026).
      const ownerEpoch = this.ownerEpochForConversation(delivery.conversationId);
      if (delivery.ownerEpoch === 0 && ownerEpoch > 0) {
        this.inboundDeliveries.adoptEarlyRows(delivery.conversationId, this.localMachineId(), ownerEpoch);
        delivery = this.inboundDeliveries.get(delivery.conversationId, delivery.deliveryId) ?? delivery;
      }
      if (!this.inboundDeliveries.ownsLiveDelivery(
        delivery.conversationId, delivery.deliveryId, delivery.ownerMachineId, delivery.ownerEpoch,
      ) || this.localMachineId() !== delivery.ownerMachineId
        || ownerEpoch !== delivery.ownerEpoch) continue;
      const envelope = this.inboundDeliveries.openReplayEnvelope(
        delivery.conversationId, delivery.deliveryId, this.inboundDeliveryHmacKey,
      );
      if (envelope === null) {
        this.inboundDeliveries.transition(delivery.conversationId, delivery.deliveryId, 'prepared', 'dispatch-failed');
        continue;
      }
      if (delivery.rolloutPath === null) {
        const rolloutPath = this.codexRolloutPathForSession(session);
        let baseline = -1;
        try { if (rolloutPath) baseline = fs.statSync(rolloutPath).size; } catch { baseline = -1; }
        if (!rolloutPath || baseline < 0 || !this.bindAfterFirstMessage(
          delivery.incarnation, delivery.conversationId, delivery.deliveryId, rolloutPath, session.claudeSessionId, baseline,
        )) continue;
        delivery = this.inboundDeliveries.get(delivery.conversationId, delivery.deliveryId) ?? delivery;
      }
      eligibleEffects += 1;
      typedInto.add(delivery.incarnation);
      const tracked = this.trackedPhysicalEffects;
      const drained = delivery;
      this.injectionSequencer().run(drained.incarnation, () => {
        const result = tracked.dispatchSync({
          scope: drained.incarnation,
          conversationId: drained.conversationId,
          deliveryId: drained.deliveryId,
          deadlineMs: Date.now() + 15_000,
          reconcile: () => {
            if (!this.reconcileInterruptedEffectsUnlessLive()) return false;
            return !this.inboundDeliveries!.hasUnreconciledEffects(drained.conversationId);
          },
          fence: () => this.inboundDeliveries!.ownsLiveDelivery(
            drained.conversationId, drained.deliveryId, drained.ownerMachineId, drained.ownerEpoch,
          ) && this.localMachineId() === drained.ownerMachineId
            && this.ownerEpochForConversation(drained.conversationId) === drained.ownerEpoch,
          effect: (lease) => this.performTmuxInjectionEffect(drained.incarnation, envelope, drained.framework, () => lease.assertHeld()),
        });
        if (!result.ok) {
          console.error(`[SessionManager] Prepared FIFO dispatch refused for ${drained.incarnation}: ${result.reason}`);
          return { value: undefined };
        }
        if (result.status === 'completed') {
          this.afterDrainedSubmit(drained.incarnation, envelope, drained.framework, drained.deliveryId, drained.conversationId);
        }
        return {
          value: undefined,
          tail: result.status === 'submitting'
            ? result.settled.then((settled) => {
              try { this.refreshLifecycleCompatibilityProjection(); } catch (err) {
                console.error(`[SessionManager] Lifecycle projection refresh failed after drained submit to ${drained.incarnation}: ${err instanceof Error ? err.message : String(err)}`);
              }
              if (!settled.ok) throw new Error(`prepared FIFO submit ended ${settled.status}: ${settled.reason}`);
              this.afterDrainedSubmit(drained.incarnation, envelope, drained.framework, drained.deliveryId, drained.conversationId);
            })
            : undefined,
        };
      }, (err) => this.reportDeferredPaneWriteFailure(drained.incarnation, 'prepared delivery', err));
    }
    this.refreshLifecycleCompatibilityProjection();
  }

  /**
   * The journal reconcile marks EVERY `*-started` row `effect-unknown`. While this process still
   * has a submit in flight, its own row is started and live, so reconciling now would mislabel a
   * delivery that is in fact landing (CMT-2537). In that case nothing is reconciled and the
   * acquire is refused; it is retried once the in-flight submit settles (well under 2 s). The
   * store is part of the Stage-B certified set, so this policy lives here, not in the store.
   */
  private reconcileInterruptedEffectsUnlessLive(): boolean {
    if ((this.trackedPhysicalEffects?.liveEffects().length ?? 0) > 0) return false;
    this.inboundDeliveries!.reconcileInterruptedEffects();
    return true;
  }

  /**
   * The first message of a Codex session that has not started a conversation
   * yet may go ahead of the conversation's older active rows (CMT-2795).
   *
   * Those rows wait for a reply in a transcript, and a blank pane has none:
   * nothing this process is typing into the pane is in flight, so every active
   * row was typed into an earlier incarnation and cannot be answered here.
   * Deferring the first message behind them left it `prepared`, and the drain
   * only dispatches rows for a session with a rollout id, which a session gets
   * only from its first turn: the session never started. Anything in flight
   * for this pane or conversation in this process keeps the FIFO wait.
   */
  private bootstrapMayPassStaleActiveRows(tmuxSession: string, conversationId: string, preRolloutBootstrap: boolean, session: Session | undefined): boolean {
    if (!preRolloutBootstrap || !session || !this.inboundDeliveries) return false;
    if (this.injectionSequencer().isBusy(tmuxSession)) return false;
    const effects = this.trackedPhysicalEffects;
    if (!effects || effects.hasTailInFlight(tmuxSession)) return false;
    if (effects.liveEffects().some((e) => e.conversationId === conversationId)) return false;
    // Identity, not only idleness: every unanswered row must have been created before this
    // session started (so it was typed into an earlier one). A row created since, for
    // example by a process that stopped right after typing this same first message, keeps
    // the wait. A full page or an unreadable start time also keeps it.
    const startedMs = Date.parse(session.startedAt ?? '');
    if (!Number.isFinite(startedMs)) return false;
    const page = this.inboundDeliveries.observableDeliveries(100);
    if (page.length >= 100) return false;
    if (page.some((row) => row.conversationId === conversationId && row.createdAt >= startedMs)) return false;
    console.warn(`[SessionManager] First message for "${tmuxSession}" goes ahead of conversation ${conversationId}'s older unanswered rows: the session has not started a conversation, so they cannot be answered in it`);
    return true;
  }

  /**
   * The first message of this Codex session is still to be typed, or typed here and its transcript
   * not known yet. A row from before this session started was typed into an earlier one of the same name.
   */
  private codexStartUnderway(tmuxSession: string, conversationId: string, session: Session | undefined): boolean {
    if (this.pendingInjects.hasReplayablePendingInject(tmuxSession)) return true;
    const startedMs = Date.parse(session?.startedAt ?? '');
    return Number.isFinite(startedMs) && (this.inboundDeliveries?.observableDeliveries(100) ?? []).some((row) => row.conversationId === conversationId
      && row.incarnation === tmuxSession && row.transferState === 'local' && row.rolloutPath === null && row.createdAt >= startedMs);
  }

  /**
   * A message already typed on the machine this conversation moved from can
   * only be answered there: this machine starts a new Codex conversation. Left
   * open it would hold every later message until its observation deadline. It
   * ends as unknown, is never typed again, and its answer stays on the record
   * of the machine that gave it; consumed_at tells whether Codex had it. Called
   * only once the first message of the new conversation may go ahead.
   */
  private closeMovedRowsBegunElsewhere(conversationId: string): void {
    const store = this.inboundDeliveries;
    if (!store) return;
    for (const row of store.observableDeliveries(100)) {
      if (row.conversationId !== conversationId || row.transferState !== 'imported' || row.rolloutPath !== null) continue;
      if (store.markObservationUnknown(conversationId, row.deliveryId)) {
        console.warn(`[SessionManager] Moved message ${row.deliveryId} of conversation ${conversationId} was typed on the machine it came from (${row.transcriptState}); it is closed here so later messages can go on`);
      }
    }
  }

  /**
   * Close a prepared row created before the running session under its name
   * started (CMT-2795). Uses the store's own terminal transition
   * (prepared -> dispatch-failed, the same one a gone pane gets), so the row is
   * never typed or replayed, and appends one audit line. Returns true when the
   * row was closed. An unreadable start time closes nothing. A row queued in the
   * last minutes before a restart is still typed: it is current, and a restart
   * often happens precisely to deliver it.
   */
  private closeRowFromEarlierIncarnation(
    delivery: { conversationId: string; deliveryId: string; incarnation: string; createdAt: number },
    session: Session,
  ): 'closed' | 'hold' | 'current' {
    const startedMs = Date.parse(session.startedAt ?? '');
    if (!Number.isFinite(startedMs) || !(delivery.createdAt < startedMs - EARLIER_SESSION_ROW_GRACE_MS)) return 'current';
    let text: string | null = null;
    try {
      text = this.inboundDeliveryHmacKey
        ? this.inboundDeliveries?.openReplayEnvelope(delivery.conversationId, delivery.deliveryId, this.inboundDeliveryHmacKey) ?? null
        : null;
    } catch { /* @silent-fallback-ok: only the sender notice needs the text; the close still happens */ }
    const messageId = agentMessageIdIn(text);
    // The close log is written BEFORE the row is closed, so a stop between the two leaves a log
    // line for a row that is still prepared (the next pass closes it, the boot replay marks the
    // sender's message failed; both idempotent), never a closed row the log does not name. If the
    // line cannot be written the row is neither closed nor typed this pass.
    try {
      const logDir = path.join(this.agyStateDir(), 'logs');
      fs.mkdirSync(logDir, { recursive: true });
      fs.appendFileSync(path.join(logDir, 'stale-prepared-closeout.jsonl'), JSON.stringify({
        ts: new Date().toISOString(), source: 'prepared-drain', conversationId: delivery.conversationId,
        deliveryId: delivery.deliveryId, incarnation: delivery.incarnation,
        createdAt: new Date(delivery.createdAt).toISOString(), sessionStartedAt: new Date(startedMs).toISOString(),
        from: 'prepared', to: 'dispatch-failed', reason: 'queued-for-earlier-session', messageId, phase: 'intent',
      }) + '\n');
    } catch (err) {
      console.error(`[SessionManager] Holding queued message ${delivery.deliveryId} for "${delivery.incarnation}": its close could not be logged (${err instanceof Error ? err.message : String(err)}), so it is neither closed nor typed this pass`);
      return 'hold';
    }
    if (!this.inboundDeliveries?.transition(delivery.conversationId, delivery.deliveryId, 'prepared', 'dispatch-failed')) return 'hold';
    // The confirmation line: only an intent with this line counts as a close for an earlier session
    // (a row that became dispatch-failed another way, such as a gone pane, never has it).
    try {
      fs.appendFileSync(path.join(this.agyStateDir(), 'logs', 'stale-prepared-closeout.jsonl'), JSON.stringify({
        ts: new Date().toISOString(), source: 'prepared-drain', conversationId: delivery.conversationId,
        deliveryId: delivery.deliveryId, phase: 'closed',
      }) + '\n');
    } catch (err) {
      console.error(`[SessionManager] Closed queued message ${delivery.deliveryId} but could not confirm it in the close log (${err instanceof Error ? err.message : String(err)}); it will be reported as unattributed at the next start`);
      DegradationReporter.getInstance().report({
        feature: 'codex-lifecycle.earlierSessionCloseout',
        primary: 'Confirm each closed queued message in the close log so its sender is told',
        fallback: 'The row is closed but unconfirmed; the next start reports it as unattributed instead of telling the sender',
        reason: `close confirmation write failed: ${err instanceof Error ? err.message : String(err)}`,
        impact: `The sender of queued message ${delivery.deliveryId} for "${delivery.incarnation}" is not told automatically.`,
      });
    }
    console.warn(`[SessionManager] Closed queued message ${delivery.deliveryId} for "${delivery.incarnation}": it was queued for an earlier session (queued ${new Date(delivery.createdAt).toISOString()}, session started ${new Date(startedMs).toISOString()}), so it is not typed`);
    // The sender learns it was closed (A Refusal Stays a Refusal): the server marks the agent
    // message failed with the reason (and replays the log at boot), and tells a Telegram
    // conversation in one grouped notice; an origin it cannot resolve is reported.
    this.emit('codexEarlierSessionRowClosed', {
      conversationId: delivery.conversationId, deliveryId: delivery.deliveryId,
      incarnation: delivery.incarnation, messageId,
    });
    return 'closed';
  }

  /** A newer tracked delivery waits behind an older one the drain will still dispatch (CMT-2537). */
  private hasEarlierDrainablePrepared(me: PreparedRowShape, fromPerson: boolean): boolean {
    if (!this.inboundDeliveries) return false;
    // Letters never hold up a person; an earlier message of a person does.
    if (fromPerson) return hasEarlierDrainablePrepared(me, this.waitingRows(me.conversationId).filter((row) => this.isPersonsRow(row)));
    return hasEarlierDrainablePrepared(me, this.waitingRows(me.conversationId));
  }

  /** The first message of a new Codex session made its transcript: it is read there from the beginning. */
  private bindLocalBootstrap(delivery: DeliveryEvidence): boolean {
    if (delivery.ownerMachineId !== this.localMachineId() || delivery.baselineOffset !== -1) return false;
    const session = this.state.listSessions({ status: 'running' })
      .find((candidate) => candidate.tmuxSession === delivery.incarnation);
    if (!session?.claudeSessionId) return false;
    const rolloutPath = this.codexRolloutPathForSession(session);
    if (!rolloutPath) return false;
    return this.inboundDeliveries!.bindBootstrapRollout(
      delivery.conversationId, delivery.deliveryId, rolloutPath, session.claudeSessionId,
    );
  }

  /**
   * A transcript is read once, from where its first bound message begins. A message that comes before
   * the observer's next look would begin at the end of the file, and the session's first message, which
   * stands before that, would stay unread and hold what follows. So that one is bound first.
   */
  private bindAfterFirstMessage(tmuxSession: string, ...bound: Parameters<InboundDeliveryStore['bindRolloutBaseline']>): boolean {
    const store = this.inboundDeliveries!;
    for (const row of store.observableDeliveries(100)) {
      if (row.incarnation === tmuxSession && row.rolloutPath === null && row.transferState === 'local') this.bindLocalBootstrap(row);
    }
    return store.bindRolloutBaseline(...bound);
  }

  /** The unfinished rows of one conversation, oldest first. */
  private unfinishedRows(conversationId: string): DeliveryEvidence[] {
    const store = this.inboundDeliveries!;
    return store.compatibilityTombstones().filter((row) => row.conversationId === conversationId)
      .map((row) => store.get(conversationId, row.deliveryId))
      .filter((row): row is DeliveryEvidence => row !== null
        && !['consumed', 'dispatch-failed', 'effect-unknown'].includes(row.transportState))
      .sort((a, b) => a.ordinal - b.ordinal);
  }

  private isPersonsRow(row: DeliveryEvidence): boolean {
    try {
      const envelope = this.inboundDeliveries!.openReplayEnvelope(row.conversationId, row.deliveryId, this.inboundDeliveryHmacKey!);
      return envelope !== null && isPersonsMessage(envelope);
    } catch { // @silent-fallback-ok: an unreadable row only loses its place in front; the loop below meets it as before
      return false;
    }
  }

  private waitingRows(conversationId: string): DeliveryEvidence[] {
    return this.unfinishedRows(conversationId).filter((row) => row.transportState === 'prepared' && row.eligibilityState === 'open');
  }

  /**
   * Who may be typed for into a Codex session that is still at work: it reads what is typed while it
   * works, so nobody need wait for the end of its answer. Only into an input line that is visibly
   * empty: not beside words somebody is writing, not into a question of Codex, not onto an unsent text.
   * While Codex keeps an earlier text of ours in its own queue, a person's message joins it, a letter waits.
   */
  private whoMayBeTypedFor(tmuxSession: string, conversationId: string): 'all' | 'persons' | 'nobody' {
    const store = this.inboundDeliveries!;
    if (store.hasUnreconciledEffects(conversationId)
      || codexInputLine(this.captureCodexComposerFrame(tmuxSession)?.ansiViewport ?? '')?.empty !== true) return 'nobody';
    const unread = store.observableDeliveries(100)
      .filter((row) => row.conversationId === conversationId && row.transcriptState === 'unseen');
    if (unread.length === 0) return 'all';
    // After a server restart only the rows know when the last text was typed.
    const typedAt = this.strandedDraftMarkers?.get(tmuxSession)?.injectedAt
      ?? Math.max(...unread.map((row) => row.observationDeadline)) - TIME_TO_BE_SEEN_MS;
    return Date.now() - typedAt >= SETTLED_AFTER_MS ? 'persons' : 'nobody';
  }

  /** A typed text that was given up on still stands in the input line; nothing is typed on top of it. */
  private givenUpTextStands(tmuxSession: string): boolean {
    const marker = this.strandedDraftMarkers?.get(tmuxSession);
    if (!marker?.text || !marker.deliveryId || !marker.conversationId) return false;
    const row = this.inboundDeliveries?.get(marker.conversationId, marker.deliveryId);
    if (!row || !['unseen', 'unknown'].includes(row.transcriptState)
      || (row.transportState === 'dispatched' && row.eligibilityState === 'open')) return false;
    return ownTextInLine(codexInputLine(this.captureCodexComposerFrame(tmuxSession)?.ansiViewport ?? ''), marker.text) !== null;
  }

  /**
   * The drain's order: every waiting message of a person before every letter, both oldest first. The
   * store names rows only where nothing is under way; for a session at work the waiting rows that may
   * be typed now come along, and the loop types one per pane.
   */
  private personsFirst(rows: DeliveryEvidence[], running: { has(tmuxSession: string): boolean }): DeliveryEvidence[] {
    const all = [...rows];
    for (const conversationId of this.waitsIn ?? []) { // `??`: narrow harnesses build this class without its fields
      const rowsThere = this.waitingRows(conversationId);
      if (rowsThere.length === 0) this.waitsIn.delete(conversationId);
      const waiting = rowsThere.filter((row) => running.has(row.incarnation)); // an earlier session's pane is gone
      if (waiting.length > 0 && !waiting.some((row) => all.some((known) => known.deliveryId === row.deliveryId))) {
        const who = this.whoMayBeTypedFor(waiting[0].incarnation, conversationId);
        if (who !== 'nobody') all.push(...waiting.filter((row) => who === 'all' || this.isPersonsRow(row)));
      }
    }
    const persons = all.filter((row) => this.isPersonsRow(row));
    return [...persons, ...all.filter((row) => !persons.includes(row))];
  }

  /** The same post-submit bookkeeping rawInject does, for a row the prepared-FIFO drain delivered:
   *  the stranded-draft marker StuckInputSentinel rescues, and the submit verifier (CMT-2537). */
  private afterDrainedSubmit(tmuxSession: string, text: string, framework: string, deliveryId: string, conversationId: string): void {
    this.recordStrandedDraftMarker(tmuxSession, text, framework, deliveryId, conversationId);
    this.verifyInjection(tmuxSession, text, framework);
  }

  private tracePreparedDeliveryCandidates(span: ReturnType<typeof studioTraceBegin>) {
    try {
      const prepared = this.inboundDeliveries!.dispatchablePrepared(Number.MAX_SAFE_INTEGER);
      studioTraceEnd(span, 'ok', prepared.length);
      return prepared;
    } catch (error) {
      studioTraceEnd(span, 'error');
      throw error;
    }
  }

  private refreshLifecycleCompatibilityProjection(): void {
    if (this.inboundDeliveries) this.pendingInjects.projectLifecycleCompatibility(this.inboundDeliveries.compatibilityTombstones());
  }

  /**
   * Spawn a scoped triage session with restricted tool access.
   * Unlike interactive sessions, triage sessions use --allowedTools + --permission-mode dontAsk
   * instead of --dangerously-skip-permissions. This gives them read-only access.
   *
   * Used by TriageOrchestrator for behind-the-scenes session investigation.
   */
  async spawnTriageSession(name: string, options: {
    allowedTools: string[];
    permissionMode: string;
    resumeSessionId?: string;
  }): Promise<string> {
    const sanitized = name.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const tmuxSession = this.tmuxNameFor(sanitized, {});

    if (this.config.protectedSessions.includes(tmuxSession)) {
      throw new Error(`Cannot create triage session with protected name: ${tmuxSession}`);
    }

    // Generate session ID before tmux spawn so we can pass it as env var
    const triageSessionId = this.generateId();

    // Kill existing triage session if present (triage sessions are ephemeral) —
    // but only one this agent started. The name is derived from the project
    // BASENAME, so another project dir with the same basename (or any other
    // tmux user) can hold it; a name alone is not ownership.
    if (this.tmuxSessionExists(tmuxSession)) {
      if (!this.ownsLiveTmuxSession(tmuxSession)) {
        throw new Error(`Cannot create triage session: tmux session ${tmuxSession} exists and was not started by this agent — not killing it`);
      }
      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, ['kill-session', '-t', `=${tmuxSession}`], { encoding: 'utf-8' }));
      } catch {
        // Best-effort
      }
    }

    this.linkAgentOwnedMemory('claude-code', {}, this.config.projectDir);
    // Planned once the triage binary is resolved (below); the env slot needs it first.
    let triageThreadline: ThreadlineSpawnPlan = { transport: 'stdio', reason: 'not-wired', secretEnvFlags: [] };
    let triageCredentialSource: 'env' | 'store' = 'store';
    let triageAuthFile: string | null = null;
    const triageBinaryForPlan = resolveFrameworkBinaryPath({
      framework: 'claude-code',
      frameworkBinaryPaths: this.config.frameworkBinaryPaths,
      claudePath: this.config.claudePath,
      configuredFramework: this.config.framework,
    });

    try {
      const triageLaunchBinary = triageBinaryForPlan ? this.resolveLaunchBinary('claude-code', triageBinaryForPlan) : null;
      if (triageLaunchBinary) {
        // Threadline MCP over local HTTP (threadline-mcp-local-http D2/D3): this lane
        // has no stripped mode and always carries the agent token, so it gets the
        // HTTP entry like any other non-stripped claude-code spawn.
        triageThreadline = this.planThreadlineMcp({
          framework: 'claude-code',
          binaryPath: triageLaunchBinary,
          knownVersion: this.claudeLaunchVersions.get(triageLaunchBinary) ?? null,
          stripped: false,
        });
      }
      const tmuxArgs = [
        'new-session', '-d',
        '-s', tmuxSession,
        '-c', this.config.projectDir,
        '-x', '200', '-y', '50',
        '-e', 'CLAUDECODE=',
        '-e', `INSTAR_SESSION_ID=${triageSessionId}`,
        ...await this.originTokenEnvFlags({
          sessionId: triageSessionId, harnessId: 'claude-code', projectDir: this.config.projectDir,
          nativeSessionId: options.resumeSessionId, configHome: process.env.CLAUDE_CONFIG_DIR,
        }),
        '-e', `INSTAR_SESSION_NAME=${tmuxSession}`, // Threadline binding: attributes a relay-send to its origin session
        ...this.telemetryIdentityEnvFlags(), // skill-learning slice 0: INSTAR_MACHINE_ID (a triage spawn has no topic)
        '-e', `INSTAR_SERVER_URL=http://localhost:${this.config.port}`,
        '-e', `INSTAR_AUTH_TOKEN=${this.config.authToken}`,
        ...triageThreadline.secretEnvFlags, // threadline-mcp-local-http D2 (flag on only)
        ...CLAUDE_MCP_TOOL_TIMEOUT_ENV_FLAGS, // long waits: the client outlasts the 300 s reply wait
        '-e', `INSTAR_AGENT_ID=${this.config.projectName}`,
        // The agent HOME (the `.instar` PARENT), distinct from CLAUDE_PROJECT_DIR.
        // A worktree session's project dir has no `.instar/config.json` and no
        // `.instar/state/`, so any hook that resolved those from the project dir
        // silently no-opped for exactly the sessions doing mutating work. Hooks
        // resolve agent-scoped files as `<INSTAR_AGENT_HOME>/.instar/...` — the
        // `.instar` segment is part of every such path, never implied.
        '-e', `INSTAR_AGENT_HOME=${this.config.projectDir}`,
        '-e', 'ANTHROPIC_API_KEY=',
        // Round-17 (lessons-aware): this pane runs Claude Code argv, so a
        // metered key for ANY provider resident here defeats the same
        // invariant ANTHROPIC_API_KEY= was added for.
        ...paidSessionKeyTmuxArgs(),
        '-e', 'DATABASE_URL=',
        '-e', 'DIRECT_DATABASE_URL=',
        '-e', 'DATABASE_URL_PROD=',
        '-e', 'DATABASE_URL_DEV=',
        '-e', 'DATABASE_URL_TEST=',
      ];

      // Round-17 (lessons-aware): the FIFTH binary-resolution site, and the
      // one the §2.0 symmetry claim missed. `config.claudePath` is selected by
      // the CONFIGURED framework, so on a grok-primary agent it IS the grok
      // binary — and this pane would have exec'd grok with Claude Code argv,
      // outside every grok control. The shared fence resolves a genuine
      // claude-code binary or nothing; nothing is a refusal, never a
      // substitution, because a triage pane that silently runs the wrong
      // framework is worse than a triage pane that does not start.
      const triageBinary = resolveFrameworkBinaryPath({
        framework: 'claude-code',
        frameworkBinaryPaths: this.config.frameworkBinaryPaths,
        claudePath: this.config.claudePath,
        configuredFramework: this.config.framework,
      });
      // Only an explicit `false` refuses: an 'unknown' probe result means the
      // prober failed, which is not evidence the binary is missing.
      if (!triageBinary || frameworkBinaryExists(triageBinary) === false) {
        throw new Error(
          'triage-session-no-claude-binary: triage runs Claude Code argv and no genuine ' +
            'claude-code binary resolved on this agent (configured framework: ' +
            `${this.config.framework ?? 'unset'}). Refusing rather than ` +
            'spawning another framework\'s binary with Claude flags.',
        );
      }
      // A key-only agent has no stored login, so triage answered "Not logged in". The key arrives
      // through a private file, not `-e`, so it stays out of argv (spec cloud-key-internal-calls).
      triageAuthFile = writeClaudeAuthEnvFile(path.join(this.config.projectDir, '.instar'));
      triageCredentialSource = triageAuthFile ? 'env' : 'store';
      if (triageAuthFile) tmuxArgs.push(...claudeAuthExecPrefix(triageAuthFile));
      // CMT-798: triage panes are claude-code sessions too — retained copy.
      tmuxArgs.push(this.resolveLaunchBinary('claude-code', triageBinary));

      // Scoped permissions: allowedTools + permissionMode (NOT --dangerously-skip-permissions)
      if (options.allowedTools.length > 0) {
        tmuxArgs.push('--allowedTools', options.allowedTools.join(','));
      }
      tmuxArgs.push('--permission-mode', options.permissionMode);

      if (isSafeSessionRef(options.resumeSessionId)) {
        tmuxArgs.push('--resume', options.resumeSessionId);
        console.log(`[SessionManager] Resuming triage session: ${options.resumeSessionId}`);
      }
      if (triageThreadline.transport === 'http' && triageThreadline.claudeConfigPath) {
        tmuxArgs.push('--mcp-config', triageThreadline.claudeConfigPath);
      }

      this.ensureCleanTmuxServer(); // CMT-169: the server must not start from this secret-bearing argv
      this.runBoundedNewSession(tmuxArgs, tmuxSession, triageSessionId);
      this.retainFailedExitStatus(tmuxSession);

      // Increase tmux scrollback buffer for dashboard history support
      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, [
          'set-option', '-t', `=${tmuxSession}:`, 'history-limit', '50000',
        ], { encoding: 'utf-8', timeout: 5000 }));
      } catch {
        // @silent-fallback-ok — history-limit is a nice-to-have
      }
    } catch (err) {
      removeClaudeAuthEnvFile(triageAuthFile);
      this.revokeOriginSession(triageSessionId);
      throw new Error(`Failed to create triage tmux session: ${this.originSpawnError(err)}`);
    }

    // Track it but with a shorter timeout (triage sessions should be brief)
    const session: Session = {
      memoryAudience: 'system',
      memoryPlaceInput: { memoryPlace: { kind: 'system' } },
      id: triageSessionId,
      name,
      status: 'running',
      tmuxSession,
      startedAt: new Date().toISOString(),
      maxDurationMinutes: 10,
      // §2.10 provenance — 'env' when the configured sign-in key was handed over above, 'store'
      // otherwise. Set explicitly so no claude-code spawn record is provenance-blind (an env-token
      // lane that forgot the flag would be a lint-caught bug).
      credentialSource: triageCredentialSource,
      ...this.threadlineTransportTag(triageThreadline),
    };
    this.state.saveSession(session);

    // Wait for Claude to be ready
    const readyTimeout = options.resumeSessionId ? 120_000 : 90_000;
    await this.waitForClaudeReadyWithRetry(tmuxSession, readyTimeout);

    return tmuxSession;
  }

  /**
   * Inject a Telegram message into a tmux session.
   * Short messages go via send-keys; long messages are written to a temp file.
   *
   * Image handling: [image:/path] tags from Telegram photo downloads are
   * transformed into explicit instructions so Claude Code knows to read the
   * image file (it can natively view images via the Read tool).
   */
  /**
   * Inject a paste notification into a tmux session.
   * Uses the same injection path as Telegram/WhatsApp messages
   * so InputGuard provenance checks apply.
   */
  injectPasteNotification(tmuxSession: string, notification: string): string {
    const FILE_THRESHOLD = 500;
    const inject = (text: string): void => {
      if (this.injectMessage(tmuxSession, text) === false) {
        // Marker absence is not submission evidence when nothing was pasted.
        // The observed wrapper already maps a thrown refusal to `stuck`.
        throw new Error('Notification input was refused');
      }
    };

    if (notification.length <= FILE_THRESHOLD) {
      inject(notification);
      return notification;
    }

    // Write large notifications to a file in a folder only this user can use. A shared
    // folder (the old /tmp/instar-paste) let any local user swap or pre-plant the file the
    // session is told to read. If the folder fails its checks, inject inline instead: a
    // notification must never be lost.
    const filepath = writePrivatePasteFile(notification);
    if (!filepath) {
      inject(notification);
      return notification;
    }
    const ref = `[paste] Content notification saved to ${filepath} — read it to see the details.`;
    inject(ref);
    return ref;
  }

  /**
   * Inject a paste notification and OBSERVE whether it actually submitted.
   *
   * Contract (ACT-091 — the delivery verdict is load-bearing: it decides the
   * promising auto-ack, the topic surface and the commitment):
   *
   *  - `submitted`   — within the confirmation window the injected marker left
   *                    the input prompt. The session consumed it.
   *  - `stuck`       — after the window the marker is still at an IDLE prompt
   *                    (no mid-turn footer): the paste-end Enter race left the
   *                    text unsubmitted. Also the verdict when the inject throws
   *                    or the session disappears.
   *  - `queued-busy` — after the window the marker is still at the prompt AND
   *                    the pane shows Claude Code's mid-turn footer
   *                    (`paneShowsActiveWork`). Claude Code holds text typed
   *                    during a turn as queued input and submits it at the next
   *                    tool round, so this looks identical to `stuck` to the
   *                    marker check alone — the false negative that logged
   *                    "no live session received it" for a reply the live
   *                    session did receive (2026-10-12 22:21Z). It is NOT
   *                    reported as submitted: the footer is screen text, and a
   *                    stale footer over an idle prompt would make stuck text
   *                    look queued. `settle()` starts a bounded, non-blocking
   *                    watch (`watchQueuedInjection`) and resolves to the
   *                    outcome once the text has actually left the prompt or
   *                    provably has not.
   *
   * Observes outcome across the same window verifyInjection (fired by
   * injectMessage) uses to resend Enter, so this does NOT duplicate recovery;
   * it only reports the result. A marker too short to verify counts as
   * submitted (there is nothing to observe).
   */
  async injectPasteNotificationObserved(tmuxSession: string, notification: string): Promise<InjectionConfirmation> {
    let injected: string;
    try {
      injected = this.injectPasteNotification(tmuxSession, notification);
    } catch {
      return { state: 'stuck' };
    }
    // Accepted into the delivery queue instead of typed: there is no text at the prompt to look for,
    // so its absence proves nothing. The queue's own row says when the text was typed.
    const queuedRow = this.queuedNotTyped?.get(tmuxSession); // `?.`: narrow harnesses build this class without its fields
    if (queuedRow) {
      this.queuedNotTyped.delete(tmuxSession);
      let rowWatch: Promise<InjectionSettlement> | null = null;
      return { state: 'queued-busy', settle: () => (rowWatch ??= this.watchQueuedRow(queuedRow)) };
    }
    const marker = SessionManager.extractInjectionMarker(injected);
    if (!marker) return { state: 'submitted' };

    // Absolute times-from-injection (ms) at which to check. Extends just past
    // verifyInjection's last recovery attempt (6500ms) so we observe the final state.
    const schedule = [1000, 3000, 5000, 7500];
    let prev = 0;
    let lastPane = '';
    for (const t of schedule) {
      await new Promise((r) => setTimeout(r, t - prev));
      prev = t;
      if (!this.tmuxSessionExists(tmuxSession)) return { state: 'stuck' };
      lastPane = this.captureOutput(tmuxSession, 30) || '';
      if (!this.isMarkerStuckAtPrompt(lastPane, marker, this.sessionFrameworkCache?.get(tmuxSession))) return { state: 'submitted' };
    }
    if (this.paneShowsActiveWork(lastPane)) {
      let watch: Promise<InjectionSettlement> | null = null;
      return {
        state: 'queued-busy',
        // Lazy: a caller that cannot act on a late verdict never starts the watch.
        settle: () => (watch ??= this.watchQueuedInjection(tmuxSession, marker)),
      };
    }
    return { state: 'stuck' }; // still at an idle prompt after the full recovery window
  }

  /**
   * Inject a paste notification and CONFIRM it submitted within the window.
   * `true` ONLY for `submitted`; a `queued-busy` observation is `false` here
   * (not yet proven), so a caller that CAN wait for the late verdict must use
   * `injectPasteNotificationObserved` instead. Used by the cross-machine
   * topic-reply inject, whose mesh RPC cannot hold for a turn to end.
   */
  async injectPasteNotificationConfirmed(tmuxSession: string, notification: string): Promise<boolean> {
    const r = await this.injectPasteNotificationObserved(tmuxSession, notification);
    return r.state === 'submitted';
  }

  /**
   * How long a `queued-busy` injection is watched before it is given up as
   * undelivered: 10 minutes — the Bash tool's maximum foreground timeout, i.e.
   * the longest a single tool call can hold a turn before Claude Code reads
   * its queued input at the next tool round. Reaching it resolves `ceiling`
   * (NOT delivered): a promising ack is never sent on a guess.
   */
  static readonly QUEUED_INJECTION_WATCH_CEILING_MS = 10 * 60_000;

  /**
   * The follow-up watch for a `queued-busy` injection. Non-blocking for the
   * caller (it runs on timers); polls the pane every 5 s for the first minute,
   * then every 15 s, until the ceiling. Resolves:
   *  - `submitted`    — the marker left the prompt (the queued text was taken
   *                     when the turn reached its next round);
   *  - `stuck`        — the prompt is idle again (no footer) and the marker is
   *                     still there, on TWO consecutive polls — the debounce
   *                     covers the frame between a turn ending and the queued
   *                     text submitting; also on a capture error;
   *  - `session-gone` — the tmux session disappeared;
   *  - `ceiling`      — still busy with the marker at the prompt at the ceiling.
   * Observe-only: it fires no recovery Enter. Only `submitted` is a delivery.
   */
  private async watchQueuedInjection(tmuxSession: string, marker: string): Promise<InjectionSettlement> {
    const ceiling = SessionManager.QUEUED_INJECTION_WATCH_CEILING_MS;
    let elapsed = 0;
    let idleStuckStreak = 0;
    while (elapsed < ceiling) {
      const step = elapsed < 60_000 ? 5_000 : 15_000;
      await new Promise((r) => setTimeout(r, step));
      elapsed += step;
      try {
        if (!this.tmuxSessionExists(tmuxSession)) return 'session-gone';
        const pane = this.captureOutput(tmuxSession, 30) || '';
        if (!this.isMarkerStuckAtPrompt(pane, marker, this.sessionFrameworkCache?.get(tmuxSession))) return 'submitted';
        if (this.paneShowsActiveWork(pane)) {
          idleStuckStreak = 0;
        } else if (++idleStuckStreak >= 2) {
          return 'stuck';
        }
      } catch {
        return 'stuck'; // an unreadable pane cannot prove a delivery
      }
    }
    return 'ceiling';
  }

  /** The late verdict for a message that waits in the delivery queue: typed, refused, or still waiting at the ceiling. */
  private async watchQueuedRow(row: { conversationId: string; deliveryId: string; held?: HeldTicket }): Promise<InjectionSettlement> {
    let elapsed = 0;
    while (elapsed < SessionManager.QUEUED_INJECTION_WATCH_CEILING_MS) {
      const step = elapsed < 60_000 ? 5_000 : 15_000;
      await new Promise((r) => setTimeout(r, step));
      elapsed += step;
      if (row.held?.state === 'waiting') continue;
      if (row.held) return row.held.state === 'typed' ? 'submitted' : 'stuck';
      const state = this.inboundDeliveryTransportState(row.conversationId, row.deliveryId);
      if (state === 'dispatched' || state === 'consumed') return 'submitted';
      if (state === null || state === 'dispatch-failed' || state === 'effect-unknown') return 'stuck';
    }
    return 'ceiling';
  }

  async submitMomentumWake(tmuxSession: string, topicId: number, text: string, recheck?: () => boolean): Promise<boolean> {
    // A reservation belongs to this attempt only. Never leave a wake waiting behind another pane write.
    const fifo = this.injectionSequencer();
    if (fifo.isBusy(tmuxSession)) return false;
    let submitted = false;
    const accepted = this.injectTelegramMessage(tmuxSession, topicId, text, undefined, undefined, undefined, undefined, {
      onSubmitted: () => { submitted = true; },
      momentumGate: () => {
        try { return !recheck || recheck(); }
        catch { return false; } // @silent-fallback-ok: changed or unreadable evidence withholds the wake.
      },
    });
    if (!accepted && this.consumeRefusedBeforeTyping(tmuxSession)) return false;
    if (accepted && !submitted) await fifo.waitForCurrentWrites(tmuxSession);
    if (!submitted) throw new Error('Momentum pane submission unconfirmed');
    return true;
  }

  /**
   * What became of a message `injectTelegramMessage` just accepted. "Accepted" can mean queued: behind another submit
   * to the pane, behind an open menu, or in the delivery ledger. Call it in the same tick as the accepting call, with
   * the `onSubmitted` given there. `unknown`: it was not seen to be submitted, so it may or may not have arrived.
   */
  async followAcceptedMessage(tmuxSession: string, onSubmitted: () => void, submitted: () => boolean): Promise<'submitted' | 'unknown'> {
    if (submitted()) return 'submitted';
    // Read now, in the accepting tick, this entry is this message's own. Later it can be that of a newer message.
    let row = this.queuedNotTyped.get(tmuxSession);
    if (!row) {
      await this.injectionSequencer().waitForCurrentWrites(tmuxSession);
      if (submitted()) return 'submitted';
      const held = this.heldTickets.get(onSubmitted); // a menu opened before its turn came
      if (!held) return 'unknown';
      row = { conversationId: '', deliveryId: '', held };
    }
    const settled = await this.watchQueuedRow(row);
    if (!row.held) return settled === 'submitted' ? 'submitted' : 'unknown'; // the drain types a ledger row, without the callback
    if (row.held.state === 'typed' && !submitted()) await this.injectionSequencer().waitForCurrentWrites(tmuxSession);
    return submitted() ? 'submitted' : 'unknown';
  }

  injectTelegramMessage(
    tmuxSession: string,
    topicId: number,
    text: string,
    topicName?: string,
    senderName?: string,
    telegramUserId?: number,
    messageId?: number,
    opts?: {
      /**
       * W21 re-delivery provenance. TRUE only when instar's own no-loss
       * recovery is RE-injecting a message it already delivered once
       * (`reinjectStuck` → `metadata.replay: true`). Purely additive: it adds
       * a visible marker to the tag and nothing else — it can never refuse,
       * delay, reorder or drop a message. Travels as THIS in-process
       * parameter, never as content, so a body that merely contains the
       * marker text cannot mint it.
       */
      reDelivered?: boolean;
      /**
       * Agent-signed provenance (ASP). Set ONLY from the inbound classifier's
       * own verdict for this message (see messaging/shared/signedInbound.ts),
       * never from content. Additive: it changes the tag's sender clause to
       * name the signing agent and the account that carried the message.
       */
      signedByAgent?: string;
      onSubmitted?: () => void;
      momentumGate?: () => boolean;
      answerTap?: boolean;
      /** Preserve the exact platform id on forwarding paths with their own dedupe. */
      receiptMessageId?: number | null;
    },
  ): boolean {
    // Structural dedup at the delivery chokepoint: a given Telegram messageId
    // must reach a session at most once. Upstream paths can over-forward the SAME
    // user message (lifeline re-forward, PendingRelayStore re-drive, sentinel
    // pause/resume) — observed 5x to one codex session, which wastes mentee LLM
    // quota and queues the task repeatedly. Suppress the duplicate but LOG it so
    // the upstream over-forward stays visible for root-cause. Skipped when no
    // positive messageId is available (in-process callers that don't carry one).
    let dedupKey: string | undefined;
    if (typeof messageId === 'number' && messageId > 0) {
      const now = Date.now();
      // Prune expired entries to keep the ledger bounded.
      for (const [k, ts] of this.recentTelegramDeliveries) {
        if (now - ts > SessionManager.TELEGRAM_DELIVERY_DEDUP_WINDOW_MS) {
          this.recentTelegramDeliveries.delete(k);
        }
      }
      dedupKey = `${tmuxSession}:${messageId}`;
      const priorAt = this.recentTelegramDeliveries.get(dedupKey);
      if (priorAt !== undefined) {
        console.warn(
          `[SessionManager] Suppressed duplicate Telegram delivery to "${tmuxSession}" ` +
          `(${topicRef(topicId)}, messageId ${messageId}, ${Math.round((now - priorAt) / 1000)}s after first) — ` +
          `a single user message was forwarded more than once; delivering only once.`,
        );
        return true; // already delivered on the first call — success without re-injecting
      }
      this.recentTelegramDeliveries.set(dedupKey, now);
    }

    // Track this injection for response verification.
    // If the session dies before the agent replies, the monitor loop will detect it.
    // A refused tap leaves the buttons open. Preserve any older unanswered
    // message until the synchronous paste accepts this tap.
    const pending = { topicId, injectedAt: Date.now(), text };
    if (!opts?.answerTap) this.pendingInjections.set(tmuxSession, pending);

    const FILE_THRESHOLD = 500;

    // Transform [image:path] tags into explicit read instructions.
    // Claude Code can natively view images via the Read tool, but only
    // if it knows there's an image file to read.
    let transformed = text.replace(
      /\[image:([^\]]+)\]/g,
      (_, imagePath: string) => {
        if (imagePath === 'download-failed') {
          return '[User sent a photo but the download failed]';
        }
        return `[User sent a photo — read the image file at ${imagePath} to view it. If the image cannot be processed, acknowledge you received it and let the user know the image format may not be supported.]`;
      }
    );

    // Transform [document:path] tags into explicit read instructions.
    transformed = transformed.replace(
      /\[document:([^\]]+)\]/g,
      (_, docPath: string) => {
        if (docPath === 'download-failed') {
          return '[User sent a file but the download failed]';
        }
        return `[User sent a file — it has been saved to ${docPath}. Read the file to view its contents]`;
      }
    );

    // Sanitize user-controlled content at the injection boundary
    // (User-Agent Topology Spec, Gap 12)
    const safeName = senderName ? sanitizeSenderName(senderName) : undefined;
    const safeTopic = topicName ? sanitizeTopicName(topicName) : undefined;

    // Build tag using the shared builder — includes UID when available
    // Format: [telegram:42 "Agent Updates" from Justin (uid:12345)]
    const topicTag = buildInjectionTag(topicId, safeTopic, safeName, telegramUserId, opts?.reDelivered, opts?.signedByAgent);
    const taggedText = `${topicTag} ${transformed}`;

    const receiptId = opts?.receiptMessageId;
    const telegramInbound = typeof receiptId === 'number' && receiptId > 0
      ? { topicId, messageId: receiptId } : undefined;
    const onSubmitted = () => {
      this.emitTelegramDelivered(tmuxSession, topicId, messageId, telegramUserId);
      opts?.onSubmitted?.();
    };
    if (opts?.onSubmitted) this.senderCallbacks?.set(onSubmitted, opts.onSubmitted);
    // Project Momentum S10 (§4.1): an inbound message carries its message id and sender into the send log (a caller's
    // own source scope, such as a reserved nudge, is kept).
    const inboundTag = typeof messageId === 'number' && messageId > 0 ? { source: 'unreserved' as const, kind: 'inbound', messageId: String(messageId), ...(typeof telegramUserId === 'number' ? { fromUserId: telegramUserId } : {}) } : null;
    const send = (t: string): boolean => {
      this.refusedBeforeTyping?.delete(tmuxSession); // an older refusal says nothing about this message
      const inject = () => this.injectMessage(tmuxSession, t, { onSubmitted, ...(telegramInbound ? { telegramInbound } : {}), ...(opts?.momentumGate ? { momentumGate: opts.momentumGate } : {}) });
      const accepted = (inboundTag && !currentLiteralSendSource() ? withLiteralSendSource(inboundTag, inject) : inject()) !== false;
      if (opts?.answerTap && accepted) this.pendingInjections.set(tmuxSession, pending);
      // Nothing was typed, so the same message may come again. After an unknown outcome it stays
      // counted: a repeat could reach the session twice.
      if (!accepted && dedupKey && this.refusedBeforeTyping?.has(tmuxSession)) this.recentTelegramDeliveries.delete(dedupKey);
      return accepted;
    };
    if (taggedText.length <= FILE_THRESHOLD) {
      return send(taggedText);
    }

    // Write full message to a project-local inbound file readable by sandboxed agents.
    // SEC-138: owner-only folder (tightened if an older build left it at the default mode).
    const tmpDir = ensurePrivateDir(getTelegramInboundDir(this.config.projectDir));
    const filename = `msg-${topicId}-${Date.now()}-${randomUUID().slice(0, 8)}.txt`;
    const filepath = path.join(tmpDir, filename);
    fs.writeFileSync(filepath, taggedText);
    this.registerMemoryInboundFile(`telegram:${topicId}`, filepath);

    // The session sees ONLY this line until it opens the file, so the marker has
    // to ride here too — the observed 2026-08-20 re-deliveries were all long
    // messages, i.e. exactly this branch. buildInjectionTag(topicId) with a
    // falsy flag returns `[telegram:N]`, byte-identical to the previous literal.
    const refTag = buildInjectionTag(topicId, safeTopic, undefined, undefined, opts?.reDelivered, opts?.signedByAgent);
    // Project Momentum S10 (reviewer blocker 1): the reference line carries the text's exact markers (wake id, Chief of
    // Staff key, episode key), so a long automated nudge still lands its markers in the turn that reads it.
    // Only a reserved Momentum send carries markers onto the reference line: an owner or peer message that merely quotes
    // marker text, and every send with the flag off, stays byte-identical to before.
    const carry = currentLiteralSendSource()?.source === 'reserved' ? markerCarry(text) : '';
    const ref = `${refTag} [Long message saved to ${filepath} — read it to see the full message]${carry ? ` ${carry}` : ''}`;
    return send(ref);
  }

  /**
   * Project Momentum S11 §5: a Telegram message with a real id reached a session. Listeners (the `purposeReplyOf`
   * reply-link tracker) add it to the session's current turn. Metadata only: a listener can never change the inject.
   */
  private emitTelegramDelivered(tmuxSession: string, topicId: number, messageId: number | undefined, telegramUserId: number | undefined): void {
    if (typeof messageId !== 'number' || messageId <= 0) return;
    try { this.emit('telegramMessageDelivered', { tmuxSession, topicId, messageId, telegramUserId: telegramUserId ?? null }); }
    catch { /* @silent-fallback-ok: a listener error must not change a delivered inject; the reply link is metadata */ }
  }

  /**
   * Clear the injection tracker for a topic when the agent sends a reply.
   * Called from the /telegram/reply/:topicId route.
   */
  clearInjectionTracker(topicId: number): void {
    for (const [session, info] of this.pendingInjections) {
      if (info.topicId === topicId) {
        this.pendingInjections.delete(session);
      }
    }
  }

  /**
   * Get all pending injections (for diagnostics / event emission on session death).
   */
  getPendingInjection(tmuxSession: string): { topicId: number; injectedAt: number; text: string } | undefined {
    return this.pendingInjections.get(tmuxSession);
  }

  /**
   * Inject a WhatsApp message into a tmux session.
   * Tags with [whatsapp:JID] and handles long messages via temp files.
   */
  injectWhatsAppMessage(tmuxSession: string, jid: string, text: string, senderName?: string): void {
    const FILE_THRESHOLD = 500;

    // Build tag: [whatsapp:12345678901@s.whatsapp.net from Justin]
    const nameTag = senderName ? ` from ${senderName.replace(/[\[\]]/g, '')}` : '';
    const tag = `[whatsapp:${jid}${nameTag}]`;
    const taggedText = `${tag} ${text}`;

    if (taggedText.length <= FILE_THRESHOLD) {
      this.injectMessage(tmuxSession, taggedText);
      return;
    }

    // SEC-138: the agent's own inbound folder, owner-only, never a fixed shared /tmp folder.
    const filepath = writePrivateInboundFile(this.config.projectDir, `wa-${jid.split('@')[0]}`, taggedText);

    const ref = `${tag} [Long message saved to ${filepath} — read it to see the full message]`;
    this.injectMessage(tmuxSession, ref);
  }

  /**
   * Inject an iMessage into a tmux session.
   * Tags with [imessage:SENDER] and handles long messages via temp files.
   * Tracks injection for stall detection (uses a synthetic numeric topicId
   * derived from hashing the sender identifier).
   */
  injectIMessageMessage(tmuxSession: string, sender: string, text: string, senderName?: string): void {
    const FILE_THRESHOLD = 500;

    // Generate a stable numeric ID from sender for pendingInjections tracking
    // (pendingInjections uses topicId: number, so we hash the sender string)
    let senderHash = 0;
    for (let i = 0; i < sender.length; i++) {
      senderHash = ((senderHash << 5) - senderHash + sender.charCodeAt(i)) | 0;
    }
    const syntheticTopicId = Math.abs(senderHash);

    this.pendingInjections.set(tmuxSession, { topicId: syntheticTopicId, injectedAt: Date.now(), text });

    // Build tag: [imessage:+14081234567 from Justin]
    const safeName = senderName ? senderName.replace(/[\[\]]/g, '') : undefined;
    const nameTag = safeName ? ` from ${safeName}` : '';
    const tag = `[imessage:${sender}${nameTag}]`;
    const taggedText = `${tag} ${text}`;

    if (taggedText.length <= FILE_THRESHOLD) {
      this.injectMessage(tmuxSession, taggedText);
      return;
    }

    // SEC-138: the agent's own inbound folder, owner-only, never a fixed shared /tmp folder (a
    // pre-created /tmp folder kept another account's ownership despite the mode).
    const senderSlug = sender.replace(/[^a-zA-Z0-9]/g, '').slice(-8);
    const filepath = writePrivateInboundFile(this.config.projectDir, `im-${senderSlug}`, taggedText);

    const ref = `${tag} [Long message saved to ${filepath} — read it to see the full message]`;
    this.injectMessage(tmuxSession, ref);
  }

  /**
   * Clear the injection tracker for an iMessage sender.
   * Called from the /imessage/reply/:recipient route.
   */
  clearIMessageInjectionTracker(sender: string): void {
    // Compute the same hash used in injectIMessageMessage
    let senderHash = 0;
    for (let i = 0; i < sender.length; i++) {
      senderHash = ((senderHash << 5) - senderHash + sender.charCodeAt(i)) | 0;
    }
    const syntheticTopicId = Math.abs(senderHash);

    for (const [session, info] of this.pendingInjections) {
      if (info.topicId === syntheticTopicId) {
        this.pendingInjections.delete(session);
      }
    }
  }

  /**
   * Send text to a tmux session via send-keys, with Input Guard protection.
   *
   * When an InputGuard is configured, messages are checked for provenance
   * before injection. Suspicious messages still reach the session but with
   * a system-reminder warning injected afterward (async, non-blocking).
   *
   * `opts.firstParty` — first-party provenance for instar's OWN injections
   * (F7, roadmap 0.6, test-as-self 2026-07-02): the session-boot bootstrap
   * (context + the MANDATORY Telegram-relay instructions) is composed by
   * instar itself, but it reached the guard as ordinary untagged text — so the
   * InputGuard flagged instar's own boot template as a suspected prompt
   * injection and the freshly-spawned session distrusted its own bootstrap.
   * The provenance travels as THIS in-process parameter — never as content.
   * That is deliberately stronger than any in-content marker: no HTTP surface
   * or message body can reach this parameter, so content that merely LOOKS
   * like a bootstrap (or like any marker) cannot mint the flag by
   * construction — there is nothing to string-match and therefore nothing to
   * forge. Only in-process injector code that AUTHORED the text sets it.
   * Every first-party injection is recorded in the security log
   * (`first-party-injection`) so the guard bypass stays auditable. Everything
   * without the flag keeps the exact pre-F7 guard behavior.
   *
   * For multi-line text, uses bracketed paste mode escape sequences so the
   * terminal treats newlines as literal text rather than Enter keypresses.
   * This avoids tmux load-buffer/paste-buffer which trigger macOS TCC
   * "access data from other apps" permission prompts.
   */
  injectMessage(
    tmuxSession: string,
    text: string,
    opts?: {
      /** In-process first-party provenance (F7). `source` is the audit label
       *  (e.g. 'session-bootstrap'). See the method doc — content can never
       *  mint this flag; only instar's own injector code can. */
      firstParty?: { source: string };
      /** Canonical durable delivery-ledger conversation key. */
      conversationId?: string;
      /** Runs once the message has left the caller's hands for good: it was SUBMITTED (Enter
       *  landed, not merely pasted), or it was durably handed to the delivery journal, which
       *  delivers it from there. The bootstrap clears its pending-inject record here (CMT-2537). */
      onHandedOff?: () => void;
      /** Observes a successful pane submit in this process. Durable custody alone does not fire it. */
      onSubmitted?: () => void;
      /** First-party only: checked at the moment of the pane write; false types nothing. */
      writeGate?: () => boolean;
      /** Reserved automated sends keep provenance checks and cannot enter the deferred drain. */
      momentumGate?: () => boolean;
      /** First-party only: runs before each delayed Enter after a paste; a throw stops the keys. */
      beforeDelayedEnter?: DelayedKeyCheck;
      telegramInbound?: TelegramInboundIdentity;
    },
  ): boolean {
    text = this.withInboundFilesInScope(tmuxSession, text);
    // ── First-party provenance (F7): instar-authored content, verified by
    // the in-process parameter (never by what the text says) — the guard
    // layers below exist to vet content of UNVERIFIED origin, and instar's
    // own bootstrap is not that. Logged, then injected directly.
    if (opts?.firstParty) {
      if (this.inputGuard) {
        try {
          this.inputGuard.logSecurityEvent({
            event: 'first-party-injection',
            session: tmuxSession,
            source: opts.firstParty.source,
            messagePreview: text.slice(0, 100),
          });
        } catch { /* logging must never block a bootstrap injection */ }
      }
      return this.rawInject(tmuxSession, text, opts.conversationId, opts.onHandedOff, opts.onSubmitted, opts.writeGate, opts.beforeDelayedEnter, false, opts.telegramInbound);
    }

    // ── Input Guard: Layer 1 + 1.5 (deterministic, synchronous) ──
    if (this.inputGuard) {
      // Parse the message's own [telegram:N] tag so getTopicBinding can
      // disambiguate when multiple topics collide onto one tmux session name
      // (case-variant topic names). Without this, a colliding session binds to
      // the first-registered topic and legitimate messages from the other topic
      // are dropped as cross-topic.
      const tagMatch = text.match(/^\[telegram:(\d+)/);
      const preferTopicId = tagMatch ? parseInt(tagMatch[1], 10) : null;
      const binding = this.getTopicBinding(tmuxSession, preferTopicId);
      if (binding) {
        const provenance = this.inputGuard.checkProvenance(text, binding);

        if (provenance === 'mismatched-tag') {
          // Wrong topic — log, alert, and drop
          console.error(
            `[InputGuard] BLOCKED cross-topic injection: message bound for different topic, ` +
            `session "${tmuxSession}" is bound to ${topicRef(binding.topicId)}`
          );
          this.inputGuard.logSecurityEvent({
            event: 'input-provenance-block',
            session: tmuxSession,
            boundTopic: binding.topicId,
            messagePreview: text.slice(0, 100),
            reason: 'mismatched tag',
          });
          return false;
        }

        if (provenance === 'untagged') {
          if (opts?.momentumGate) return false;
          // Layer 1.5: Check injection patterns
          const pattern = this.inputGuard.checkInjectionPatterns(text);
          if (pattern) {
            const action = this.inputGuard['config'].action ?? 'warn';
            this.inputGuard.logSecurityEvent({
              event: 'input-injection-pattern',
              session: tmuxSession,
              boundTopic: binding.topicId,
              pattern,
              action,
              messagePreview: text.slice(0, 100),
            });

            if (action === 'block') {
              console.error(`[InputGuard] BLOCKED injection pattern "${pattern}" in session "${tmuxSession}"`);
              return false;
            }
            if (action === 'warn') {
              // Inject the message, then inject warning afterward
              const result = this.rawInject(tmuxSession, text, opts?.conversationId, undefined, opts?.onSubmitted, undefined, undefined, false, opts?.telegramInbound);
              // Small delay so warning arrives after message
              setTimeout(() => {
                const warning = this.inputGuard!.buildWarning(binding, `Matched injection pattern: ${pattern}`);
                this.rawInject(tmuxSession, warning, opts?.conversationId);
              }, 500);
              return result;
            }
            // action === 'log': fall through to normal injection
          }

          // Layer 2: Async LLM topic coherence review (non-blocking)
          // Inject immediately, review in background
          const injected = this.rawInject(tmuxSession, text, opts?.conversationId, undefined, opts?.onSubmitted, undefined, undefined, false, opts?.telegramInbound);
          this.inputGuard.reviewTopicCoherence(text, binding).then(result => {
            if (result.verdict === 'suspicious') {
              const action = this.inputGuard!['config'].action ?? 'warn';
              this.inputGuard!.logSecurityEvent({
                event: 'input-coherence-suspicious',
                session: tmuxSession,
                boundTopic: binding.topicId,
                reason: result.reason,
                confidence: result.confidence,
                action,
                messagePreview: text.slice(0, 100),
              });

              if (action === 'warn') {
                const warning = this.inputGuard!.buildWarning(binding, result.reason);
                this.rawInject(tmuxSession, warning, opts?.conversationId);
              }
              // block mode doesn't apply after async review — message already injected
              // log mode: already logged above
            }
          }).catch(err => {
            // Fail open — message already injected, just log the error
            console.error(`[InputGuard] Coherence review error: ${err instanceof Error ? err.message : err}`);
          });
          return injected;
        }
        // provenance === 'verified' or 'unbound' — fall through to normal injection
      }
    }

    // ── Normal injection (verified provenance or no InputGuard) ──
    return this.rawInject(tmuxSession, text, opts?.conversationId, opts?.onHandedOff, opts?.onSubmitted, opts?.momentumGate, undefined, !!opts?.momentumGate, opts?.telegramInbound);
  }

  /**
   * Internal-only injection for trusted in-process recovery agents (the
   * sentinels). Bypasses InputGuard's topic-prefix provenance requirement so a
   * recovery nudge can reach a session that is NOT bound to any Telegram topic
   * (e.g. a developer's interactive Claude Code window). Without this path, the
   * rate-limit / socket-disconnect / silence sentinels silently no-op for
   * non-topic-bound sessions — the exact bug behind "the throttle never
   * recovered in my dev window."
   *
   * SECURITY BOUNDARY: this method is NOT exposed over HTTP. The only callers
   * are in-process sentinel recovery deps wired in server.ts. HTTP injection
   * continues to flow through injectMessage(), which enforces topic prefixing.
   * Every internal injection is recorded with source 'sentinel-recovery' so the
   * audit log can distinguish trusted recovery nudges from user/topic traffic.
   *
   * @param source - audit label for the trusted caller (e.g. 'sentinel-recovery')
   */
  injectInternalMessage(tmuxSession: string, text: string, source = 'sentinel-recovery'): boolean {
    if (!this.isSessionAlive(tmuxSession)) return false;
    if (this.inputGuard) {
      // Record the trusted bypass so it's distinguishable in the security log.
      try {
        this.inputGuard.logSecurityEvent({
          event: 'internal-recovery-injection',
          session: tmuxSession,
          source,
          messagePreview: text.slice(0, 100),
        });
      } catch { /* logging must never block a recovery nudge */ }
    }
    return this.rawInject(tmuxSession, text);
  }

  /**
   * Inject a trusted TUI control command without misclassifying it as an
   * inbound delivery. Control commands do not produce the normal user-message
   * transcript shape, so placing them in InboundDeliveryStore guarantees a
   * false `unknown`. They still serialize through the same physical-effect
   * lock as deliveries, preserving the one-writer pane invariant.
   *
   * This is intentionally closed to the two commands Instar authors: `/compact`
   * (context exhaustion recovery) and `/clear` (the fold ladder's clear-and-seed
   * rung, context-budget-layered-summaries §9.2). It is in-process only and
   * bypasses InputGuard because the command is authored by Instar, not by a
   * user/topic.
   */
  injectInternalControlCommand(tmuxSession: string, conversationId: string, command: InternalControlCommand): boolean {
    if (!INTERNAL_CONTROL_COMMANDS.includes(command) || !conversationId || !this.isSessionAlive(tmuxSession)) return false;
    const framework = this.getSessionFramework(tmuxSession);
    const tracked = this.stageBActivation.active && framework === 'codex-cli';
    if (tracked && (!this.trackedPhysicalEffects || !this.inboundDeliveries)) return false;
    if (this.paneHasOpenMenu(tmuxSession)) return false;
    const incarnationAtAccept = this.injectionIncarnationId(tmuxSession);
    const tmuxIdAtAccept = this.injectionSequencer().isBusy(tmuxSession) ? this.tmuxSessionIdOf(tmuxSession) : null;
    const step = (ctx: { deferred: boolean }): { value: boolean; tail?: Promise<unknown> } => {
      if (ctx.deferred && (!this.paneStillCurrent(tmuxSession, incarnationAtAccept, tmuxIdAtAccept) || this.paneHasOpenMenu(tmuxSession))) return { value: false };
      if (!tracked) {
        const submit = this.performTmuxInjectionEffect(tmuxSession, command, framework);
        return { value: true, tail: submit || undefined };
      }
      const ownerEpoch = this.ownerEpochForConversation(conversationId);
      const result = this.trackedPhysicalEffects!.controlSync({
        scope: tmuxSession,
        deadlineMs: Date.now() + 15_000,
        reconcile: () => {
          if (!this.reconcileInterruptedEffectsUnlessLive()) return false;
          return !this.inboundDeliveries!.hasUnreconciledEffects(conversationId);
        },
        fence: () => this.isSessionAlive(tmuxSession)
          && this.ownerEpochForConversation(conversationId) === ownerEpoch
          && !this.inboundDeliveries!.hasOtherActiveDispatch(conversationId, '')
          && (conversationId === tmuxSession
            || !this.inboundDeliveries!.hasOtherActiveDispatch(tmuxSession, '')),
        effect: (lease) => this.performTmuxInjectionEffect(tmuxSession, command, framework, () => lease.assertHeld()),
      });
      if (!result.ok) {
        console.error(`[SessionManager] Control injection refused for ${tmuxSession}: ${result.reason}`);
        return { value: false };
      }
      return {
        value: true,
        tail: result.status === 'submitting'
          ? result.settled.then((settled) => {
            if (!settled.ok) throw new Error(`control submit ended ${settled.status}: ${settled.reason}`);
          })
          : undefined,
      };
    };
    const reportControlFailure = (err: unknown): void => this.reportDeferredPaneWriteFailure(tmuxSession, command, err);
    // Same per-pane sequencing as message delivery, so a control command never
    // lands between another inject's paste and its Enter (CMT-2537).
    const run = this.injectionSequencer().run(tmuxSession, step, reportControlFailure, (accepted) => {
      if (!accepted) reportControlFailure(new Error(`queued ${command} was refused when its turn came`));
    });
    if (run.mode === 'refused') return false;
    return run.mode === 'queued' ? true : run.value;
  }

  private injectionSequencerInstance?: InjectionSequencer;

  /**
   * For a pane write that waited in the queue: is the pane still the session it was accepted
   * for? A killed session, or one respawned under the same name (its native id rotated),
   * must not receive a write meant for the old one (CMT-2537).
   */
  private paneStillCurrent(tmuxSession: string, incarnationAtAccept: string | null, tmuxIdAtAccept: string | null = null): boolean {
    if (tmuxIdAtAccept) {
      // The tmux session id ($N) is unique per created session: a same-name replacement differs.
      const idNow = this.tmuxSessionIdOf(tmuxSession);
      if (idNow !== tmuxIdAtAccept) return false;
    } else if (!this.tmuxSessionExists(tmuxSession)) {
      return false;
    }
    const now = this.injectionIncarnationId(tmuxSession);
    return !(incarnationAtAccept && now && now !== incarnationAtAccept);
  }

  /** tmux's own id for the session currently named `tmuxSession` (`$N`), or null if unknown. */
  private tmuxSessionIdOf(tmuxSession: string): string | null {
    try {
      const out = withSyncOp(() => execFileSync(this.config.tmuxPath,
        ['display-message', '-p', '-t', `=${tmuxSession}:`, '#{session_id}'],
        { encoding: 'utf-8', timeout: 5000 })).trim();
      return /^\$\d+$/.test(out) ? out : null;
    } catch {
      return null; // @silent-fallback-ok: unknown id → callers fall back to the name and the native-id check
    }
  }

  /**
   * Asked every two seconds, for hours: a tmux that does not answer in time must not cost a message. `replaced` needs
   * a different id that was READ, or tmux's own word that the session is gone.
   */
  private paneOfHeldMessage(m: HeldMessage): 'same' | 'replaced' | 'unknown' {
    const idNow = this.tmuxSessionIdOf(m.tmuxSession);
    if (!idNow) {
      try {
        withSyncOp(() => execFileSync(this.config.tmuxPath, ['has-session', '-t', `=${m.tmuxSession}`], { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 5000 }));
        return 'unknown';
      } catch (err) {
        // @silent-fallback-ok: `unknown` keeps the message, and the next look asks again
        return /can't find session|no server running/.test(String((err as { stderr?: unknown }).stderr ?? '')) ? 'replaced' : 'unknown';
      }
    }
    if (m.tmuxId && idNow !== m.tmuxId) return 'replaced';
    const incarnationNow = this.injectionIncarnationId(m.tmuxSession);
    return m.incarnation && incarnationNow && incarnationNow !== m.incarnation ? 'replaced' : 'same';
  }

  private paneHasOpenMenu(tmuxSession: string): boolean {
    return paneShowsOpenMenu(this.captureOutput(tmuxSession, 40) ?? '');
  }

  /** The messages an open menu holds back. Undefined only in narrow harnesses built without the constructor. */
  private menuHeld(): MenuHeldMessages | undefined {
    if (!this.vaultStateDir) return undefined;
    return (this.menuHeldInstance ??= new MenuHeldMessages({
      file: path.join(this.vaultStateDir, 'state', 'menu-held-messages.json'),
      menuOpen: (name) => this.paneHasOpenMenu(name),
      paneOf: (m) => this.paneOfHeldMessage(m),
      type: (m, callbacks) => {
        if (this.injectionSequencer().isClosed() || this.injectionSequencer().isBusy(m.tmuxSession)) return 'later';
        const send = (): boolean => this.rawInject(m.tmuxSession, m.text, m.conversationId, callbacks.onHandedOff, callbacks.onSubmitted, undefined, undefined, false, m.telegramInbound, true);
        if (m.source ? withLiteralSendSource(m.source, send) : send()) return 'typed';
        // Its sender was told "accepted" long ago: only this list still has it.
        return this.consumeRefusedBeforeTyping(m.tmuxSession) ? 'refused' : 'failed';
      },
      lost: (name, why) => this.reportDeferredPaneWriteFailure(name, 'message held back by an open menu', new Error(why)),
      menuStaysOpen: (name) => {
        console.warn(`[SessionManager] ${name}: an open menu waits for an answer; messages for this session wait with it`);
        DegradationReporter.getInstance().report({
          feature: 'SessionManager.openMenu',
          primary: 'Give a message to its session at once',
          fallback: 'The message waits until somebody answers the menu, then it goes in by itself',
          reason: 'An open menu has waited for an answer for more than three minutes',
          impact: `${name} takes no messages until its menu is answered`,
        });
      },
    }));
  }

  /**
   * Asked before any text that no person typed goes into a pane. `held`: accepted, and typed once the menu is gone.
   * While older messages wait, a newer one queues behind them. `refused`: nothing was typed and the sender keeps it.
   */
  holdForOpenMenu(tmuxSession: string, text: string, opts: HeldCallbacks & Pick<HeldMessage, 'conversationId' | 'telegramInbound'> & { immediateOnly?: boolean } = {}): 'free' | 'held' | 'refused' {
    this.queuedNotTyped?.delete(tmuxSession);
    const list = this.menuHeld();
    const menuOpen = this.paneHasOpenMenu(tmuxSession);
    if (!menuOpen && !list?.waitsFor(tmuxSession)) return 'free';
    if (!list || opts.immediateOnly || !text.trim()) return 'refused';
    // The pane itself refuses: a sender that hears it repairs the session, which "accepted" would prevent.
    if (!menuOpen && list.refusedLast(tmuxSession)) return 'refused';
    const ticket = list.hold({
      tmuxSession, text, incarnation: this.injectionIncarnationId(tmuxSession), tmuxId: this.tmuxSessionIdOf(tmuxSession),
      conversationId: opts.conversationId, telegramInbound: opts.telegramInbound, source: currentLiteralSendSource() ?? undefined, heldAt: Date.now(),
    }, { onHandedOff: opts.onHandedOff, onSubmitted: opts.onSubmitted });
    if (!ticket) return 'refused';
    const sender = opts.onSubmitted && this.senderCallbacks?.get(opts.onSubmitted);
    if (sender) this.heldTickets.set(sender, ticket);
    this.queuedNotTyped?.set(tmuxSession, { conversationId: '', deliveryId: '', held: ticket });
    return 'held';
  }

  /** Is a text that was accepted for this session still waiting: behind an open menu, in its queue, or as a stored Codex row? */
  holdsTextFor(tmuxSession: string): boolean {
    if (this.menuHeld()?.waitsFor(tmuxSession) || this.injectionSequencer().isBusy(tmuxSession)) return true;
    return !!this.inboundDeliveries
      && this.waitingRows(String(this.getTopicBinding(tmuxSession)?.topicId ?? tmuxSession)).length > 0;
  }

  /** A pane write the caller was already told succeeded did not land (CMT-2537): log it and put
   *  it on the degradation feed, the same place message-delivery failures go. */
  private reportDeferredPaneWriteFailure(tmuxSession: string, label: string, err: unknown): void {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[SessionManager] Deferred pane write (${label}) into ${tmuxSession} failed: ${errMsg}`);
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.paneWrite',
      primary: `Deliver ${label} to the session after its in-flight message submits`,
      fallback: 'The write was dropped after the caller had been told it was accepted',
      reason: `Deferred ${label} failed: ${errMsg}`,
      impact: `A ${label} accepted for ${tmuxSession} did not reach it`,
    });
  }

  /** Give accepted-but-queued pane writes a bounded chance to submit before shutdown. */
  async drainPaneWrites(timeoutMs: number): Promise<void> {
    // Close first: from here on every pane write is refused (its caller keeps the message), so
    // nothing can be pasted with an Enter that process exit would kill. Then let what was
    // already accepted finish.
    this.injectionSequencer().close();
    const left = await this.injectionSequencer().drainAll(timeoutMs);
    if (left.length > 0) {
      console.error(`[SessionManager] Shutdown: pane writes still pending after ${timeoutMs} ms for ${left.join(', ')}; they are not submitted.`);
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.drainPaneWrites',
        primary: 'Submit every accepted message before the server stops',
        fallback: 'Messages still queued at shutdown are dropped',
        reason: `Pane queues still busy at the shutdown deadline: ${left.length}`,
        impact: 'A message accepted in the last seconds before a restart may not have reached its session',
      });
    }
  }

  /** The per-pane FIFO every tmux effect goes through. Lazy so narrow test harnesses
   *  built without the constructor still get one. */
  private injectionSequencer(): InjectionSequencer {
    return (this.injectionSequencerInstance ??= new InjectionSequencer());
  }

  /** The running Codex session under this name that was started without a text, has none yet and shows its ready prompt. */
  private silentStartReadyForText(tmuxSession: string): Session | undefined {
    if (!this.stageBActivation.active) return undefined;
    const session = this.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === tmuxSession);
    return session?.startedWithoutText && !session.claudeSessionId && this.firstMessagePaneState(tmuxSession) === 'ready' ? session : undefined;
  }

  /**
   * The first text of a session started without one takes the way of a start text: recorded before it
   * is typed, typed only at the ready prompt, and the record goes once it is submitted. Codex writes its
   * transcript with the first turn only, so without that record this text was refused for good.
   */
  private injectFirstTextOfSilentStart(
    session: Session, text: string, conversationId?: string, onHandedOff?: () => void, onSubmitted?: () => void,
    writeGate?: () => boolean, beforeDelayedEnter?: DelayedKeyCheck, telegramInbound?: TelegramInboundIdentity,
  ): boolean {
    const { tmuxSession, telegramTopicId } = session;
    const given = conversationId ? Number(conversationId) : NaN;
    this.pendingInjects.record({
      tmuxSession, initialMessage: sanitizeTypedText(text), telegramTopicId,
      ...(telegramTopicId !== undefined ? { telegramSessionId: session.id } : {}),
      conversationId: Number.isSafeInteger(given) ? given : telegramTopicId, freshPreRolloutBootstrap: true,
    });
    this.state.saveSession({ ...session, startedWithoutText: undefined });
    let gateHeld = false;
    this.noteFirstMessage(session.id, Date.now() + CODEX_NEVER_STARTED_GRACE_MS);
    const accepted = this.rawInject(tmuxSession, text, conversationId,
      () => { this.pendingInjects.clear(tmuxSession); onHandedOff?.(); }, onSubmitted,
      () => !(gateHeld = !this.firstMessageWriteGate(tmuxSession) || writeGate?.() === false),
      (pastedInto) => {
        const looks = this.firstMessageDelayedEnterCheck(tmuxSession, text, session.id, pastedInto);
        return looks ? looks.then(() => beforeDelayedEnter?.(pastedInto)) : beforeDelayedEnter?.(pastedInto);
      }, false, telegramInbound);
    if (!accepted) {
      this.noteFirstMessage(session.id, 'refused');
      // The sender hears "no" and may send it again: a kept record would type it a second time.
      this.pendingInjects.clear(tmuxSession);
      if (gateHeld || this.refusedBeforeTyping.has(tmuxSession)) this.state.saveSession(session); // nothing was typed
    }
    return accepted;
  }

  /**
   * Raw tmux send-keys injection. No validation — just sends text to the session.
   * Used by injectMessage after provenance checks pass.
   */
  private rawInject(tmuxSession: string, text: string, authoritativeConversationId?: string, onHandedOff?: () => void, onSubmitted?: () => void, writeGate?: () => boolean, beforeDelayedEnter?: DelayedKeyCheck, immediateOnly = false, telegramInbound?: TelegramInboundIdentity, mayMeetMenu = false, typedByPerson = false): boolean {
    const silentStart = immediateOnly ? undefined : this.silentStartReadyForText(tmuxSession);
    if (silentStart) return this.injectFirstTextOfSilentStart(silentStart, text, authoritativeConversationId, onHandedOff, onSubmitted, writeGate, beforeDelayedEnter, telegramInbound);
    this.queuedNotTyped.delete(tmuxSession);
    this.refusedBeforeTyping.delete(tmuxSession);
    // Every refusal below returns before any pane effect: nothing was typed, so the
    // caller can report a certain refusal instead of an unknown outcome (CMT-2792).
    const refuseBeforeTyping = (): false => { this.refusedBeforeTyping.add(tmuxSession); return false; };
    if (this.confinedWriteRefused(tmuxSession, 'text')) return refuseBeforeTyping();
    // Shutting down (CMT-2537): refuse before anything is journaled, so the sender keeps sole
    // custody and a retry after restart can never race a journal row delivering the same text.
    if (immediateOnly && this.injectionSequencer().isBusy(tmuxSession)) return refuseBeforeTyping();
    if (this.injectionSequencer().isClosed()) {
      console.error(`[SessionManager] Injection into ${tmuxSession} refused: the server is shutting down; the message stays with its sender.`);
      return refuseBeforeTyping();
    }
    // Before the journal: a message that waits for a menu is no delivery row yet. A first message has its own gate.
    const waitsForMenu = !mayMeetMenu && (immediateOnly || !writeGate);
    const menuCheck = (): 'free' | 'held' | 'refused' => this.holdForOpenMenu(tmuxSession, text, {
      conversationId: authoritativeConversationId, telegramInbound, onHandedOff, onSubmitted, immediateOnly,
    });
    if (waitsForMenu) {
      const menu = menuCheck();
      if (menu !== 'free') return menu === 'held' ? true : refuseBeforeTyping();
    }
    // Strip any EMBEDDED bracketed-paste markers from the prompt content before
    // we wrap it in our own \x1b[200~…\x1b[201~ (june15-headless-spawn-reroute,
    // PR2 finding S2). A job/A2A prompt containing a literal \x1b[201~ would
    // otherwise forge a paste boundary and submit extra REPL turns — the
    // headless `-p` argv path was immune, and InputGuard only scans topic-bound
    // sessions, so rerouted job/A2A prompts need this sanitizer at the chokepoint.
    // BOTH encodings: CSI has a two-byte 7-bit form (ESC '[') and a single-byte
    // 8-bit form (0x9B). The original pattern required a literal ESC, so the
    // 8-bit spelling of the SAME control sequence passed through untouched —
    // verified by running both payloads against it. Widened rather than
    // replaced with a full C0/C1 strip so legitimate message bytes are still
    // delivered verbatim; this removes only the sequence that can forge a
    // paste boundary.
    text = text.replace(/(?:\x1b\[|\x9b)20[01]~/g, '');
    // SEC-137: no other byte in the text may act as a keystroke either. A single-line message is typed
    // with `send-keys -l`, so `\r` would submit early and Ctrl-U would erase the sender tag. CR becomes a
    // newline (taking the bracketed path), and remaining C0 (except tab/newline), DEL and C1 are dropped.
    text = neutralizeTerminalControls(text);
    // Reset idle-prompt timer — this session is about to receive new input,
    // so it's not a zombie. Without this, the zombie detector can kill a session
    // that just received a message but hasn't produced output yet.
    const running = this.state.listSessions({ status: 'running' });
    const match = running.find(s => s.tmuxSession === tmuxSession);
    if (match) {
      this.clearIdleClock(match);
      this.idleKillBackoff?.reset(match.id); // new input arriving → re-evaluate fresh, not a zombie
      this.pasteRetried.delete(match.id); // a new paste may be swallowed too: re-arm its one retry
    }

    // Framework-specific submit semantics. Claude Code's readline buffers
    // the bracketed paste and accepts a single Enter ~500ms later to
    // submit. Codex's TUI takes longer to commit a paste into its
    // input state and silently discards the first Enter that arrives
    // before the commit is done — observed live: messages stacked up
    // in the input box because the post-paste Enter landed too early.
    // For codex we wait longer and send Enter twice (the second one
    // submits if the first was eaten; if both land, the second is a
    // harmless no-op against an empty buffer).
    const framework = this.getSessionFramework(tmuxSession);
    const conversationId = authoritativeConversationId
      ?? String(this.getTopicBinding(tmuxSession)?.topicId ?? tmuxSession);
    let delivery: ReturnType<InboundDeliveryStore['prepare']> | null = null;
    let handedOffDone = false;
    const handedOff = (): void => {
      if (handedOffDone || !onHandedOff) return;
      handedOffDone = true;
      try { onHandedOff(); } catch (err) {
        console.error(`[SessionManager] onHandedOff callback failed for ${tmuxSession}: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    // Stage B's acceptance authority is the Codex rollout adapter. Other
    // frameworks have no matching transcript observer, so journaling them here
    // would create permanently-dispatched rows that can only age into false
    // unknowns and eventually block that conversation's FIFO. Keep their
    // established injection path byte-equivalent until they gain their own
    // generation-bound acceptance adapter.
    if (this.stageBActivation.active && framework === 'codex-cli') {
      if (!this.inboundDeliveries || !this.inboundDeliveryHmacKey) return refuseBeforeTyping();
      try {
        const transcriptPath = match ? this.codexRolloutPathForSession(match) : null;
        let baseline = -1;
        try { if (transcriptPath) baseline = fs.statSync(transcriptPath).size; } catch { // @silent-fallback-ok: missing baseline fails closed before pane mutation
          baseline = -1;
        }
        const rolloutId = match?.claudeSessionId ?? null;
        const preRolloutBootstrap = !transcriptPath && !rolloutId
          && this.pendingInjects.matches(tmuxSession, text);
        // A stale/generationless incarnation must not manufacture a terminal
        // dispatch-failed delivery merely because it cannot yet authorize a
        // physical effect. The owning ingress sees `false`, retains its source
        // custody, and (for conversational routes) respawns the stale session.
        // A session that is only just starting has no transcript yet, but it gets one with its first
        // message: what arrives meanwhile waits as a row and is typed after it, instead of being lost.
        const startUnderway = !preRolloutBootstrap && !immediateOnly && !rolloutId
          && this.codexStartUnderway(tmuxSession, conversationId, match);
        if (!preRolloutBootstrap && !startUnderway && (!transcriptPath || !rolloutId || baseline < 0)) {
          console.error(`[SessionManager] Refusing unverifiable Codex injection for ${tmuxSession}: rollout baseline unavailable`);
          // Not every ingress respawns on `false` (agent messages do not), so a
          // Codex incarnation that never started a conversation would refuse
          // every message forever. Flag it once so the server restarts it.
          if (match && !rolloutId) this.noteCodexNeverStarted(match);
          return refuseBeforeTyping();
        }
        const fromPerson = isPersonsMessage(text);
        const admission = studioTraceBegin('delivery-admission', { characters: text.length });
        let outcome: 'ok' | 'error' | 'deferred' = 'error';
        try {
          // The first text of a new session is never refused here: without it the session would not start.
          if (!fromPerson && !preRolloutBootstrap
            && this.unfinishedRows(conversationId).length >= Math.max(1, this.placesPerConversation - PLACES_KEPT_FOR_PEOPLE)) {
            throw new InboundDeliveryBackpressureError('conversation-busy');
          }
          delivery = this.inboundDeliveries.prepare({
            conversationId,
            incarnation: tmuxSession,
            framework: 'codex-cli',
            envelope: text,
            hmacKey: this.inboundDeliveryHmacKey,
            ownerMachineId: this.localMachineId(),
            ownerEpoch: this.ownerEpochForConversation(conversationId),
          });
          if (telegramInbound) {
            this.telegramInboundHandoffs.track(telegramInbound, conversationId, delivery.deliveryId);
          }
          if (this.inboundDeliveries.hasOtherActiveDispatch(conversationId, delivery.deliveryId)
            && !this.bootstrapMayPassStaleActiveRows(tmuxSession, conversationId, preRolloutBootstrap, match)
            && !(fromPerson ? ['all', 'persons'] : ['all']).includes(this.whoMayBeTypedFor(tmuxSession, conversationId))) {
            if (immediateOnly) {
              // The deferred drain cannot replay the reservation's evidence check.
              const closed = this.inboundDeliveries.transition(conversationId, delivery.deliveryId, 'prepared', 'dispatch-failed');
              this.refreshLifecycleCompatibilityProjection();
              return closed ? refuseBeforeTyping() : false;
            }
            // FIFO: custody is already durable, but only the oldest row may own
            // an unconsumed physical dispatch. The monitor drains this prepared
            // row after the predecessor reaches a terminal response.
            this.refreshLifecycleCompatibilityProjection();
            handedOff(); // custody is the durable journal row now
            this.queuedNotTyped.set(tmuxSession, { conversationId, deliveryId: delivery.deliveryId });
            this.waitsIn?.add(conversationId);
            if (preRolloutBootstrap && match) this.scheduleNeverStartedRecheck(match);
            outcome = 'deferred';
            return true;
          }
          if (preRolloutBootstrap) this.closeMovedRowsBegunElsewhere(conversationId);
          if (!preRolloutBootstrap && (startUnderway || this.injectionSequencer().isBusy(tmuxSession)
            || this.givenUpTextStands(tmuxSession) || this.hasEarlierDrainablePrepared(delivery, fromPerson))) {
            if (immediateOnly) {
              // The deferred drain cannot replay the reservation's evidence check.
              const closed = this.inboundDeliveries.transition(conversationId, delivery.deliveryId, 'prepared', 'dispatch-failed');
              this.refreshLifecycleCompatibilityProjection();
              return closed ? refuseBeforeTyping() : false;
            }
            // The pane is mid-submit, or an older message of this conversation is still waiting
            // for the drain (CMT-2537). Custody is durable as a `prepared` row; the prepared-FIFO
            // drain dispatches rows in order once the pane is free and binds the rollout baseline
            // at dispatch time. Dispatching this one now could overtake the older one.
            this.refreshLifecycleCompatibilityProjection();
            handedOff();
            this.queuedNotTyped.set(tmuxSession, { conversationId, deliveryId: delivery.deliveryId });
            this.waitsIn?.add(conversationId);
            if (startUnderway && match) this.scheduleNeverStartedRecheck(match);
            outcome = 'deferred';
            return true;
          }
          outcome = 'ok';
        } finally {
          studioTraceEnd(admission, outcome);
        }
        if (!preRolloutBootstrap && !this.bindAfterFirstMessage(
          tmuxSession, conversationId, delivery.deliveryId, transcriptPath!, rolloutId!, baseline,
        )) {
          // The row is durable: a certain refusal only when it is confirmed closed, so the drain
          // cannot still deliver it (CMT-2792).
          const closed = this.inboundDeliveries.transition(conversationId, delivery.deliveryId, 'prepared', 'dispatch-failed');
          this.refreshLifecycleCompatibilityProjection();
          console.error(`[SessionManager] Refusing unverifiable Codex injection for ${tmuxSession}: rollout baseline unavailable`);
          return closed ? refuseBeforeTyping() : false;
        }
        delivery = this.inboundDeliveries.get(conversationId, delivery.deliveryId);
        this.refreshLifecycleCompatibilityProjection();
      } catch (err) {
        console.error(`[SessionManager] Refusing unjournaled tmux injection: ${err instanceof Error ? err.message : String(err)}`);
        // Only the journal's typed backpressure refusal is certain: it is thrown after its
        // transaction wrote no row. Any other throw may follow a committed row (prepare commits,
        // then reads it back) that the drain can still deliver, so the outcome stays unknown.
        return !delivery && err instanceof InboundDeliveryBackpressureError ? refuseBeforeTyping() : false;
      }
    }
    // Every pane effect runs through the per-session sequencer: the paste is
    // synchronous, the submit is awaited, and a second inject into the same
    // pane waits until the first one's Enter has landed (CMT-2537).
    const trackedDelivery = delivery;
    const afterSubmit = (): void => {
      // The message is submitted: record the hand-off FIRST, so a failure in the bookkeeping
      // below can never leave the bootstrap's pending record behind to be replayed (CMT-2537).
      handedOff();
      try {
        // Track the just-injected message so the persistent StuckInputSentinel
        // can recover it if it strands at the prompt. This is the durable-across-
        // turn backstop for codex specifically: codex holds a busy-delivery as an
        // unsubmitted draft and does NOT auto-submit it when the turn ends, and a
        // long codex turn far outlasts verifyInjection's 6.5s in-process window.
        if (framework === 'codex-cli') {
          this.recordStrandedDraftMarker(tmuxSession, text, framework, trackedDelivery?.deliveryId, conversationId);
        }
        // Verify Enter actually submitted — on fresh Claude Code TUIs (v2.1.105+)
        // the Enter after bracketed-paste-end is occasionally eaten, leaving the
        // text sitting in the input box unsubmitted. verifyInjection captures the
        // pane after a short delay and sends one extra Enter if the marker text
        // is still visible at the ❯ (or codex `›`) prompt. It starts after the
        // submit, so its schedule is measured from the Enter, as it always was.
        this.verifyInjection(tmuxSession, text, framework);
      } catch (err) {
        console.error(`[SessionManager] Post-submit bookkeeping failed for ${tmuxSession}: ${err instanceof Error ? err.message : String(err)}`);
      }
      try { onSubmitted?.(); } catch { /* @silent-fallback-ok: submission observers cannot change delivery */ }
    };
    const paneReplaced = new Error('the session ended or was respawned while this message waited for the pane');
    let refusedByWriteGate = false;
    // Set when the first-message check stopped the delayed Enter: that path has reported once,
    // and a tracked dispatch rewraps the throw, so the flag (not the error type) marks it.
    let heldBeforeEnter = false;
    const heldOr = (err: unknown): never => {
      if (err instanceof FirstMessageHeldError) heldBeforeEnter = true;
      throw err;
    };
    const delayedEnterCheck: DelayedKeyCheck | undefined = beforeDelayedEnter ? (pastedInto) => {
      try {
        const looks = beforeDelayedEnter(pastedInto);
        return looks ? looks.catch(heldOr) : undefined;
      } catch (err) { return heldOr(err); }
    } : undefined;
    const incarnationAtAccept = this.injectionIncarnationId(tmuxSession);
    const tmuxIdAtAccept = this.injectionSequencer().isBusy(tmuxSession) ? this.tmuxSessionIdOf(tmuxSession) : null;
    const step = (ctx: { deferred: boolean }): { value: boolean; tail?: Promise<unknown> } => {
      if (ctx.deferred && !this.paneStillCurrent(tmuxSession, incarnationAtAccept, tmuxIdAtAccept)) {
        if (trackedDelivery) {
          // Never let the drain deliver it into whatever session now has this name; the
          // pending-inject record (not cleared) stays the single recovery path.
          this.inboundDeliveries?.transition(conversationId, trackedDelivery.deliveryId, 'prepared', 'dispatch-failed');
          this.refreshLifecycleCompatibilityProjection();
        }
        throw paneReplaced;
      }
      if (this.confinedWriteRefused(tmuxSession, 'text')) {
        if (trackedDelivery) {
          this.inboundDeliveries?.transition(conversationId, trackedDelivery.deliveryId, 'prepared', 'dispatch-failed');
          this.refreshLifecycleCompatibilityProjection();
        }
        return { value: false };
      }
      // It waited behind another submit: the menu may have opened since.
      if (ctx.deferred && waitsForMenu && !trackedDelivery) {
        const menu = menuCheck();
        if (menu !== 'free') return { value: menu === 'held' };
      }
      if (writeGate && !writeGate()) {
        refusedByWriteGate = true;
        const closed = !trackedDelivery || this.inboundDeliveries?.transition(conversationId, trackedDelivery.deliveryId, 'prepared', 'dispatch-failed');
        if (trackedDelivery) this.refreshLifecycleCompatibilityProjection();
        return { value: immediateOnly && closed ? refuseBeforeTyping() : false };
      }
      if (trackedDelivery) {
        const ownerMachineId = trackedDelivery.ownerMachineId;
        const ownerEpoch = trackedDelivery.ownerEpoch;
        const result = this.trackedPhysicalEffects!.dispatchSync({
          scope: tmuxSession, conversationId, deliveryId: trackedDelivery.deliveryId,
          deadlineMs: Date.now() + 15_000,
          reconcile: () => {
            if (!this.reconcileInterruptedEffectsUnlessLive()) return false;
            return !this.inboundDeliveries!.hasUnreconciledEffects(conversationId);
          },
          fence: () => this.inboundDeliveries!.ownsLiveDelivery(
            conversationId, trackedDelivery.deliveryId, ownerMachineId, ownerEpoch,
          ) && this.localMachineId() === ownerMachineId
            && this.ownerEpochForConversation(conversationId) === ownerEpoch,
          effect: (lease) => this.performTmuxInjectionEffect(tmuxSession, text, framework, (pastedInto) => {
            lease.assertHeld();
            const looks = delayedEnterCheck?.(pastedInto);
            return looks ? looks.then(() => lease.assertHeld()) : undefined;
          }, typedByPerson),
        });
        // Bookkeeping must never free the pane while a submit is still scheduled: a throwing
        // refresh is logged, and the tail below is still handed to the sequencer.
        try { this.refreshLifecycleCompatibilityProjection(); } catch (err) {
          console.error(`[SessionManager] Lifecycle projection refresh failed after dispatch to ${tmuxSession}: ${err instanceof Error ? err.message : String(err)}`);
        }
        if (!result.ok) {
          console.error(`[SessionManager] Tracked injection refused for ${tmuxSession}: ${result.reason}`);
          return { value: false };
        }
        if (result.status === 'submitting') {
          return {
            value: true,
            tail: result.settled.then((settled) => {
              try { this.refreshLifecycleCompatibilityProjection(); } catch (err) {
                console.error(`[SessionManager] Lifecycle projection refresh failed after submit to ${tmuxSession}: ${err instanceof Error ? err.message : String(err)}`);
              }
              if (!settled.ok) {
                throw new Error(`tracked submit ended ${settled.status}: ${settled.reason}`);
              }
              afterSubmit();
            }),
          };
        }
        afterSubmit();
        return { value: true };
      }
      const submit = this.performTmuxInjectionEffect(tmuxSession, text, framework, delayedEnterCheck, typedByPerson);
      if (submit) return { value: true, tail: submit.then(afterSubmit) };
      afterSubmit();
      return { value: true };
    };
    const reportInjectFailure = (err: unknown): void => {
      // A first message held before its Enter was already reported once, with its own words.
      if (err instanceof FirstMessageHeldError || heldBeforeEnter) return;
      // A failed tmux send-keys command can carry the user's full message in the error.
      // Keep only fixed failure kinds and exit values in logs and degradation reports.
      const errMsg = err === paneReplaced
        ? paneReplaced.message
        : `${describeTmuxFailure(classifyTmuxFailure(err))}${formatExitValues(safeErrorDetail(err))}`;
      console.error(`[SessionManager] Failed to inject message into ${tmuxSession}: ${errMsg}`);
      // Once dispatch-started is durable, any thrown tmux error may have
      // happened after a partial paste or submit. Preserve uncertainty and
      // never blindly repeat the body inside this call.
      DegradationReporter.getInstance().report({
        feature: 'SessionManager.injectMessage',
        primary: 'Inject Telegram message into tmux session',
        fallback: 'Message delivery failed — caller notified for user-facing error relay',
        reason: `Failed to inject message: ${errMsg}`,
        impact: 'User message not delivered to session',
      });
    };
    try {
      const run = this.injectionSequencer().run(tmuxSession, step, reportInjectFailure, (accepted) => {
        if (!accepted && !refusedByWriteGate) reportInjectFailure(new Error('queued injection was refused when its turn came (see the refusal logged above)'));
      });
      if (run.mode === 'refused') {
        console.error(`[SessionManager] Injection into ${tmuxSession} refused: ${run.reason === 'shutting-down'
          ? 'the server is shutting down; the message stays with its sender'
          : 'the pane already has a full queue of messages waiting to submit'}.`);
        return false;
      }
      // Queued behind an in-flight submit to the same pane: accepted (held in memory, in
      // arrival order, drained on shutdown); a later failure is reported, not returned.
      return run.mode === 'queued' ? true : run.value;
    } catch (err) {
      reportInjectFailure(err);
      return false;
    }
  }

  /**
   * The sole tmux mutation body; Stage B calls it only while holding the physical-effect lease.
   *
   * The typing/paste runs synchronously (a failure throws to the caller). When the submit needs
   * a wait (post-paste settle, or Codex's gap between its two Enters) the wait is an awaited
   * timer, never a synchronous sleep on the server thread (CMT-2537), and the method returns the
   * promise for that submit. Callers keep the pane exclusive until it settles: the injection
   * sequencer for every path, plus the physical-effect lease for tracked Codex deliveries.
   */
  private performTmuxInjectionEffect(
    tmuxSession: string, text: string, framework: string | null,
    /** Called immediately before every key pressed after an await; a throw stops the remaining keys.
     *  Tracked callers pass the lease's assertHeld so a lost lease never sends another key. */
    beforeDelayedKey?: DelayedKeyCheck,
    typedByPerson = false,
  ): void | Promise<void> {
    // D3 (docs/specs/confined-spawn-subscription-reroute.md): the real text chokepoint. A confined
    // session takes text from no Instar writer (prompt delivery, control commands, retries).
    if (this.confinedWriteRefused(tmuxSession, 'text')) return;
    text = this.guardConfinedToolsText(tmuxSession, text);
    // Record one send after the confinement checks, before splitting the text.
    noteLiteralSend(tmuxSession, text);
    // Codex completes words while they are typed: `$(` became the name of a skill, and texts got lost. So every
    // text for Codex is pasted. Still typed: its own commands (`/goal`), the empty text (only Return is meant), and
    // what a person types: it can answer a menu, and the Return after a paste would confirm the marked choice.
    const completed = framework === CODEX_CLI_FRAMEWORK && text !== '' && !text.startsWith('/') && !typedByPerson;
    const pasted = text.includes('\n') || text.includes('\t') || completed;
    const span = studioTraceBegin('delivery-effect', { characters: text.length, multiline: pasted });
    try {
      const exactTarget = `=${tmuxSession}:`;
      // On Claude the old 500 ms Enter can precede paste commit. Send the single
      // submit at the time its first recovery key used to land.
      const postPasteDelayMs = framework === CLAUDE_CODE_FRAMEWORK ? 1000 : framework === CODEX_CLI_FRAMEWORK ? 1500 : 500;
      const enterPresses = framework === 'codex-cli' ? 2 : 1;
      let enterTarget = exactTarget;
      const pressEnter = (): void => {
        traceStudioSync('tmux-enter', () => withSyncOp(() => execFileSync(this.config.tmuxPath, ['send-keys', '-t', enterTarget, 'Enter'], { encoding: 'utf-8', timeout: 5000 })));
      };
      // SEC-137: a tab typed key-by-key can trigger completion; send it inside a paste instead.
      if (pasted) {
        traceStudioSync('tmux-paste-open', () => withSyncOp(() => execFileSync(this.config.tmuxPath, ['send-keys', '-t', exactTarget, '\x1b[200~'], { encoding: 'utf-8', timeout: 5000 })));
        for (const chunk of chunkLiteralForTmux(text)) {
          traceStudioSync('tmux-literal', () => withSyncOp(() => execFileSync(this.config.tmuxPath, buildLiteralSendArgs(exactTarget, chunk), { encoding: 'utf-8', timeout: 10000 })));
        }
        traceStudioSync('tmux-paste-close', () => withSyncOp(() => execFileSync(this.config.tmuxPath, ['send-keys', '-t', exactTarget, '\x1b[201~'], { encoding: 'utf-8', timeout: 5000 })));
      } else {
        for (const chunk of chunkLiteralForTmux(text)) {
          traceStudioSync('tmux-literal', () => withSyncOp(() => execFileSync(this.config.tmuxPath, buildLiteralSendArgs(exactTarget, chunk), { encoding: 'utf-8', timeout: 10000 })));
        }
      }
      // A single-line Claude message needs no wait: submit now, exactly as before.
      if (!pasted && enterPresses === 1) {
        pressEnter();
        studioTraceEnd(span, 'ok');
        return;
      }
      // A delayed Enter must reach the session that got the paste, never a same-name replacement
      // created during the wait: target tmux's own session id ($N) when it can be read (CMT-2537).
      const sessionProbe = studioTraceBegin('tmux-session-id');
      const pastedSessionId = this.tmuxSessionIdOf(tmuxSession);
      studioTraceEnd(sessionProbe, pastedSessionId === null ? 'error' : 'ok');
      if (pastedSessionId) enterTarget = `${pastedSessionId}:`;
      // Typed (not pasted) text needs no settle wait, so its first Enter is pressed now, in the
      // synchronous part: a failure still reaches the caller as false, as before.
      let firstEnterDone = false;
      if (!pasted) { pressEnter(); firstEnterDone = true; }
      const submit = (async () => {
        if (pasted) await injectionDelay(postPasteDelayMs);
        for (let i = firstEnterDone ? 1 : 0; i < enterPresses; i++) {
          if (i > 0) await injectionDelay(300);
          const check = beforeDelayedKey?.(pastedSessionId);
          if (check) await check;
          // The text is in; a menu that opened meanwhile must not get its Enter. The stuck-input watch sends it later.
          if (this.paneHasOpenMenu(tmuxSession)) return;
          pressEnter();
        }
      })();
      if (span) void submit.then(() => studioTraceEnd(span, 'ok'), () => studioTraceEnd(span, 'error'));
      return submit;
    } catch (error) {
      studioTraceEnd(span, 'error');
      throw error;
    }
  }

  /**
   * The identity of the CURRENT incarnation behind a tmux session name, for
   * scoping an injection-verification ladder to the attempt that started it.
   * Returns the session's native (claude/codex) conversation id, or null when
   * no session record or no id is bound yet. A respawn rotates this id
   * (`setClaudeSessionId` logs exactly that), which is the signal that a pane
   * carrying the same marker belongs to a different attempt.
   */
  private injectionIncarnationId(tmuxSession: string): string | null {
    try {
      return this.state.findSessionByTmux(tmuxSession)?.claudeSessionId ?? null;
    } catch {
      return null; // a state read failure must never turn into a false verdict
    }
  }

  /**
   * Verify an injection actually submitted by polling for a marker snippet
   * still present at the ❯ prompt. On Claude Code v2.1.105+, the Enter after
   * bracketed-paste-end is occasionally eaten by a race with the paste-end
   * sequence — and the recovery Enter can be eaten by the same race. Single-
   * shot verification leaves the user stuck when recovery also misses.
   *
   * Polls at 500/1500/3500/6500ms from injection (markerCheckSchedule),
   * stops as soon as the marker is no longer at ❯, and escalates the
   * recovery action across attempts: Enter, Enter, C-m, Enter+sleep+Enter.
   * Bounded — never more than 4 recovery actions. No-op when text submits
   * normally. Reports a single Degradation entry on first recovery firing.
   *
   * Runs asynchronously via setTimeout. Does not block the caller.
   */
  private verifyInjection(tmuxSession: string, injectedText: string, framework?: string | null): void {
    // Extract a distinguishing first-40-chars marker from the injected text.
    // Strip leading whitespace/newlines so we match what's visible at the prompt.
    const marker = SessionManager.extractInjectionMarker(injectedText);
    if (!marker) return; // too short to be a reliable marker
    // The transcript of a tracked Codex session says whether it read the text. The persistent sentinel
    // waits for that and presses Return again once, only on our own whole text.
    if (this.strandedDraftMarkers?.get(tmuxSession)?.deliveryId && codexInputLine(this.captureCodexComposerFrame(tmuxSession)?.ansiViewport ?? '')) return;

    // Polling schedule in ms from injection. Each entry is the absolute
    // time-from-injection at which that attempt fires. Stops on success
    // (marker no longer at ❯) or after the last entry.
    // The last entry is a VERIFY-ONLY pass: it presses nothing and exists so a
    // run that fired its whole ladder still reads the pane one last time and
    // reports what actually happened. Without it the ladder's final keypress
    // outcome was never observed, so "recovered" was an assumption.
    const markerCheckSchedule = [500, 1500, 3500, 6500, 9000];
    const verifyOnlyIdx = markerCheckSchedule.length - 1;
    let recoveryFiredOnce = false;
    let recoveryRefusedOnce = false;
    // A rung refused only because a newer message is mid-submit on the pane is re-run, not
    // spent (CMT-2537). Bounded by the ladder length so a pane that stays busy still ends.
    let transientRechecks = 0;

    // ── The ladder is scoped to ONE incarnation (2026-10-21) ──
    // The marker is text and the target is a tmux NAME, and both survive a
    // respawn — so when a recovery rung (or the resume/respawn path) replaces
    // the session in place, the re-injected prompt renders the SAME marker at
    // the SAME prompt in a brand-new pane. The remaining rungs then measure a
    // one-second-old injection against a nine-second deadline and report the
    // message as never delivered.
    // Measured on the Studio, 2026-10-22 02:25/02:35/02:50/03:25 UTC: in each
    // case the `health-check` job logged `Injection stuck … Auto-recovering
    // (attempt 1/5)`, then `claudeSessionId rotated … (respawn/resume)`, then
    // this ladder's verify-only pass reported `The message is NOT delivered`
    // and filed a DegradationReporter entry — while the respawned session went
    // on to run the job, print its completion sentinel and be reaped as a
    // success. The work was never lost; the alarm was false, four times in one
    // hour, in the one place that is supposed to report a lost message.
    // Anchor on the incarnation, not on the state of the prompt: a rotated
    // claudeSessionId means this pane belongs to a different attempt, which
    // performed its own injection and therefore owns its own ladder.
    const incarnationAtInjection = this.injectionIncarnationId(tmuxSession);

    const runCheck = (attempt: number): void => {
      try {
        if (!this.tmuxSessionExists(tmuxSession)) return;
        // A null→value transition is the FIRST binding of a native session id,
        // not a respawn, so only a change between two known ids abandons the
        // ladder. Unknown-either-side keeps today's behaviour.
        const incarnationNow = this.injectionIncarnationId(tmuxSession);
        if (incarnationAtInjection && incarnationNow && incarnationNow !== incarnationAtInjection) {
          console.log(
            `[SessionManager] Injection verification for "${tmuxSession}" abandoned at attempt ${attempt + 1}: ` +
            'the session was respawned (native id rotated), so this pane is a different attempt that verifies itself.',
          );
          return;
        }
        const pane = this.captureOutput(tmuxSession, 30) || '';
        if (!this.isMarkerStuckAtPrompt(pane, marker, framework)) {
          // Submitted (or marker no longer at the input prompt) — stop polling
          // and release the stranded-draft marker so the sentinel doesn't keep
          // re-checking a message that already landed.
          this.clearStrandedDraftMarker(tmuxSession);
          return;
        }

        // The marker is at the prompt — but if the session is actively working,
        // that's NOT a stuck Enter: the injected text is correctly queued and is
        // submitted when the current turn ends. (Not universal — codex holds the
        // draft instead, which is exactly why the stranded-draft marker above
        // exists for it. Frameworks beyond claude/codex are unmeasured here.)
        // Firing Enter now is a
        // no-op at best and a premature/duplicate submit at worst — and it's
        // the noisy "Injection stuck — Auto-recovering" spam that fires on
        // every inbound to a busy session. Skip recovery this tick; keep
        // polling in case it's still stuck once the turn completes.
        if (this.paneShowsActiveWork(pane)) {
          const nextIdx = attempt + 1;
          if (nextIdx < markerCheckSchedule.length) {
            const delay = markerCheckSchedule[nextIdx] - markerCheckSchedule[attempt];
            setTimeout(() => runCheck(nextIdx), delay);
          }
          return;
        }

        // Final pass: the ladder is spent and the marker is STILL at an idle
        // prompt, so every rung we fired failed. Press nothing — say so. The
        // persistent StuckInputSentinel owns recovery from here (it survives a
        // server restart, which these in-process timers do not), and it is the
        // layer that escalates; this report exists so the failure is on the
        // record at the moment it is known rather than inferred later.
        if (attempt >= verifyOnlyIdx) {
          if (recoveryFiredOnce || recoveryRefusedOnce) {
            console.warn(`[SessionManager] Injection recovery FAILED in "${tmuxSession}" — marker "${marker.slice(0, 30)}…" is still at an idle prompt after the full ladder. The message is NOT delivered; handing off to StuckInputSentinel.`);
            DegradationReporter.getInstance().report({
              feature: 'SessionManager.verifyInjection.unsubmitted',
              primary: 'Bracketed paste + Enter submits injected message',
              fallback: 'Persistent StuckInputSentinel continues recovery across server restarts',
              reason: 'Marker still at an idle prompt after every in-process recovery rung',
              impact: 'Message still unsubmitted — NOT recovered by the in-process verifier',
            });
          }
          return;
        }

        // Still stuck. Fire escalating recovery action — and CONSUME its outcome.
        // Ignoring the return value is how this reported success it had not
        // earned: a `refused` verdict means no key was ever sent, yet the
        // degradation below still read "Recovered without user intervention"
        // while the operator's message sat at the prompt (indra, 2026-10-20).
        const fired = this.fireStuckInputRecovery(tmuxSession, attempt);
        if (fired.status === 'refused') {
          // A newer inject is mid-submit on this pane; its Enter is about to land.
          // Not a failure: keep polling without reporting one (CMT-2537).
          const transient = isPassingKeyRefusal(fired.reason);
          if (transient && transientRechecks < markerCheckSchedule.length) {
            transientRechecks += 1;
            setTimeout(() => runCheck(attempt), 500);
            return;
          }
          if (!recoveryRefusedOnce && !transient) {
            recoveryRefusedOnce = true;
            console.warn(`[SessionManager] Injection stuck in "${tmuxSession}" and recovery was REFUSED (${fired.reason ?? 'no reason given'}) — marker "${marker.slice(0, 30)}…" is still at the prompt and no key was sent. The message is NOT delivered.`);
            DegradationReporter.getInstance().report({
              feature: 'SessionManager.verifyInjection.unsubmitted',
              primary: 'Bracketed paste + Enter submits injected message',
              fallback: 'None — the recovery keypress was refused before it was sent',
              reason: `Recovery refused: ${fired.reason ?? 'unknown'}`,
              impact: 'Message left unsubmitted at the prompt; the persistent StuckInputSentinel is the remaining backstop',
            });
          }
          // Keep polling: a refusal can be transient (ownership moving), and
          // the next rung re-asks rather than assuming the answer is permanent.
          const nextRefusedIdx = attempt + 1;
          if (nextRefusedIdx < markerCheckSchedule.length) {
            const delay = markerCheckSchedule[nextRefusedIdx] - markerCheckSchedule[attempt];
            setTimeout(() => runCheck(nextRefusedIdx), delay);
          }
          return;
        }

        if (!recoveryFiredOnce) {
          recoveryFiredOnce = true;
          console.warn(`[SessionManager] Injection stuck in "${tmuxSession}" — marker "${marker.slice(0, 30)}…" still at prompt. Auto-recovering (attempt ${attempt + 1}/${markerCheckSchedule.length}).`);
          DegradationReporter.getInstance().report({
            feature: 'SessionManager.verifyInjection',
            primary: 'Bracketed paste + Enter submits injected message',
            fallback: 'Auto-resent Enter after detecting stuck input',
            // States the OBSERVED condition, not a presumed cause. This recovery
            // runs for every framework (the codex branch is separate, above), so
            // naming Claude Code here handed an operator on a grok/gemini/pi
            // session a diagnosis about a program that was not running. The
            // provenance is kept as provenance — where it was first seen — which
            // is what makes it useful without making it a claim about THIS pane.
            reason:
              'Enter after bracketed-paste-end did not submit; text left at the prompt ' +
              '(first observed on Claude Code TUI v2.1.105+, but the race is not framework-specific)',
            // Reports what was DONE, not what it achieved. The outcome is not
            // known at this point — the key has only just been sent — and the
            // verify-only pass above is what states whether it worked. Claiming
            // recovery here is what made a 28-minute undelivered message read
            // as self-healed in the degradation record.
            impact: 'Recovery keypress sent; outcome reported by the verification pass that follows',
          });
        }

        // Schedule next check if we have attempts remaining.
        const nextIdx = attempt + 1;
        if (nextIdx < markerCheckSchedule.length) {
          const delay = markerCheckSchedule[nextIdx] - markerCheckSchedule[attempt];
          setTimeout(() => runCheck(nextIdx), delay);
        }
      } catch (err) {
        // Best-effort — never throw from a background verification
        console.error(`[SessionManager] verifyInjection error for "${tmuxSession}" attempt ${attempt}: ${err instanceof Error ? err.message : err}`);
      }
    };

    setTimeout(() => runCheck(0), markerCheckSchedule[0]);
  }

  /**
   * Detect whether a marker snippet of injected text is still sitting at an
   * input prompt line in the captured pane. Matches the marker on the same
   * line as the prompt char or on the immediately-following line (TUIs wrap
   * long input across two visible rows).
   *
   * Recognises BOTH framework prompt chars: Claude Code's `❯` and codex's `›`
   * (U+203A). Marker-based detection is deliberate for codex — codex renders a
   * dim placeholder hint (e.g. "Explain this codebase") at an EMPTY `›` prompt
   * that is byte-identical to real input once color is stripped, so reading the
   * prompt text generically would false-fire on every idle codex session. The
   * injected marker never equals the placeholder, so matching it is robust.
   *
   * Exposed as a method so StuckInputSentinel and tests can reuse it.
   */
  isMarkerStuckAtPrompt(pane: string, marker: string, framework?: string | null): boolean {
    if (!marker || marker.length < 8) return false;
    const lines = pane.split('\n');
    if (framework === CLAUDE_CODE_FRAMEWORK) {
      // The marker had its leading banner/rule noise stripped (extractInjectionMarker), and
      // capture-pane drops trailing spaces on each row, so the marker and the composer text
      // are both compared after the same normalization. Normalize the marker once.
      const normalize = (text: string): string =>
        text.replace(INJECTION_MARKER_LEADING_NOISE, '').replace(/[ \t]+\n/g, '\n');
      const want = normalize(marker);
      // Claude echoes submitted turns with the same ❯ as its composer. Read up
      // from the footer and stop at either the current prompt or a later answer.
      for (let i = lines.length - 1; i >= 0; i--) {
        // The role glyph is at the left edge. An indented glyph is pasted
        // content and must never identify a different composer or answer.
        const line = lines[i];
        // A bordered composer (`│ ❯ draft`) is not this layout: the generic reader, which
        // strips box borders, decides, but only over this composer and the lines below it,
        // never over history above it.
        if (/^[│┃║|]\s*❯/.test(line)) return SessionManager.isMarkerAtLivePrompt(lines.slice(i), marker);
        if (line.startsWith('⏺')) return false;
        if (!line.startsWith('❯')) continue;
        let draft = line.slice(1).trimStart();
        for (let j = i + 1; j < lines.length && normalize(draft).length < want.length; j++) {
          const row = lines[j];
          // capture-pane drops the two padding spaces on an empty composer row. It is part of
          // the draft when the marker expects a newline there, or when the draft so far is only
          // banner characters (the strip removes that newline with the banner).
          const bannerOnly = draft.trim() !== '' && normalize(draft) === '';
          if (row === '' && (bannerOnly || (normalize(draft) !== '' && want.startsWith(normalize(draft) + '\n')))) {
            draft += '\n';
            continue;
          }
          if (!row.startsWith('  ')) break;
          const continuation = row.slice(2);
          if (continuation.startsWith('⏵⏵ ') || /^─+$/.test(continuation)) break;
          draft += (draft ? '\n' : '') + continuation;
        }
        // A visibly empty composer holds no draft: nothing is stranded.
        if (draft.trim() === '') return false;
        const visible = normalize(draft);
        if (visible !== '') return visible.startsWith(want);
        // Only banner/rule characters are visible: the generic reader decides, bounded to
        // the current composer and the lines below it.
        return SessionManager.isMarkerAtLivePrompt(lines.slice(i), marker);
      }
      // No left-edge Claude glyph is visible: no answer bounds the pane, so the generic
      // reader reads all of it, as on main.
    }
    return SessionManager.isMarkerAtLivePrompt(lines, marker);
  }

  /** Main's framework-generic live-prompt reading over the given pane lines (CMT-2795, Gemini, pi). */
  private static isMarkerAtLivePrompt(lines: string[], marker: string): boolean {
    const shortMarker = marker.slice(0, 30);
    // Only the LIVE input counts (CMT-2795). Codex draws every sent message in its history with
    // the same `›` it uses for the input line, so a marker matched on any `›` line read a submitted
    // message as still waiting. A prompt line is one that STARTS (after spaces and box borders)
    // with a prompt character; the live prompt is the last such line. A multi-line draft can carry
    // a later line that itself starts with `›` or `❯` (a quoted transcript), which then reads as
    // the last prompt line, so the marker also counts when it sits on an earlier prompt line whose
    // run of non-blank lines reaches the live prompt without a gap: that run is one input box.
    // History is separated from the input by blank lines, so it never joins the run.
    const isPromptLine = (line: string): boolean => {
      const t = line.replace(/^[\s│┃║|]+/, '');
      return t.startsWith('❯') || t.startsWith('›') || /^│\s+\*/.test(line.trimStart());
    };
    const hasMarker = (i: number): boolean =>
      lines[i].includes(marker) || Boolean(lines[i + 1] && lines[i + 1].includes(shortMarker));
    let livePromptIdx = -1;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (isPromptLine(lines[i])) { livePromptIdx = i; break; }
    }
    if (livePromptIdx >= 0) {
      let start = livePromptIdx;
      while (start > 0 && lines[start - 1].trim() !== '') start -= 1;
      for (let i = start; i <= livePromptIdx; i++) {
        if (isPromptLine(lines[i]) && hasMarker(i)) return true;
      }
    }
    // Prompt characters: Claude Code `❯`, Codex `›`, and Gemini CLI's input line inside a
    // rounded border, `│ * <text>`. The marker must still be on that line, so a bulleted output
    // line cannot false-fire.
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // pi has NO prompt char at all — its input box is a bare text line
      // SANDWICHED between two horizontal-rule lines (verified by live pane
      // capture, P0.1 eval pi 0.78.1):
      //   ────────────────────────────
      //   STUCK-MARKER-TEXT …
      //   ────────────────────────────
      // Submitted transcript text is never between two rules, so requiring a
      // rule within 2 lines BOTH above and below (the tolerance covers a long
      // input wrapping to a second row) plus the marker match cannot
      // false-fire on normal output. Without this branch, an injected message
      // stranded in pi's input box would never be detected as stuck and the
      // Enter-recovery would never fire (the Gemini lesson, same shape).
      if (line.includes(marker) || (lines[i + 1] && lines[i + 1].includes(shortMarker))) {
        const isRule = (l: string | undefined): boolean => !!l && /^\s*─{10,}\s*$/.test(l);
        const ruleAbove = isRule(lines[i - 1]) || isRule(lines[i - 2]);
        const ruleBelow = isRule(lines[i + 1]) || isRule(lines[i + 2]);
        // Antigravity draws a sent message like its input box: `>` in the first column, right under
        // a rule. With another such row further down, this one is history and that one is the box.
        const row = line.includes(marker) ? i : i + 1;
        const sentRow = lines[row].startsWith('> ')
          && lines.some((l, k) => k > row && /^>( |$)/.test(l) && isRule(lines[k - 1]));
        if (ruleAbove && ruleBelow && !sentRow) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Extract the distinguishing first-40-chars marker from injected text, the
   * same way verifyInjection and the pending-injection map do. Returns null if
   * the text is too short to be a reliable marker (<8 visible chars). Shared so
   * the recorded marker and the verification marker can never drift apart.
   */
  static extractInjectionMarker(injectedText: string): string | null {
    // Skip a leading banner of rule characters (agent messages open with a
    // `━━━` line). Every such message shares that banner, so a marker taken
    // from it matches any earlier message and reads a submitted message as
    // still waiting (CMT-2795).
    const marker = injectedText.replace(INJECTION_MARKER_LEADING_NOISE, '').slice(0, 40).trim();
    if (!marker || marker.length < 8) return null;
    return marker;
  }

  /**
   * Record that `text` was just injected into `tmuxSession` and has not yet been
   * confirmed submitted. Only the latest injection per session is tracked
   * (a newer message supersedes an older stuck one). No-op when the marker is
   * too short to track reliably. See the strandedDraftMarkers field for why this
   * primarily matters for codex sessions. */
  recordStrandedDraftMarker(tmuxSession: string, text: string, framework: string,
    deliveryId?: string, conversationId = tmuxSession): void {
    const marker = SessionManager.extractInjectionMarker(text);
    if (!marker) return;
    this.strandedDraftMarkers.set(tmuxSession, { marker, framework, injectedAt: Date.now(), deliveryId, conversationId, ...(deliveryId ? { text } : {}) });
  }

  /** Read the stranded-draft marker record for a session (or undefined). Used by
   *  StuckInputSentinel to do marker-based recovery for codex sessions. */
  getStrandedDraftMarker(tmuxSession: string): { marker: string; framework: string; injectedAt: number; deliveryId?: string; conversationId?: string; text?: string; presses?: number } | undefined {
    return this.strandedDraftMarkers.get(tmuxSession);
  }

  /** Durable facts used by the independently dark recovery actuation authority. */
  strandedDraftRecoverySnapshot(tmuxSession: string): import('./InboundDeliveryStore.js').DeliveryRecoverySnapshot | null {
    const marker = this.strandedDraftMarkers.get(tmuxSession);
    if (!marker?.deliveryId || !marker.conversationId || !this.inboundDeliveries) return null;
    return this.inboundDeliveries.recoverySnapshot(marker.conversationId, marker.deliveryId);
  }

  /** Full-envelope, HMAC-correlated composer evidence for Stage-B keypress
   * authorization. Prefix/absence checks are never sufficient. */
  trackedDraftComposerState(tmuxSession: string, _pane: string): ComposerObservation {
    const marker = this.strandedDraftMarkers.get(tmuxSession);
    if (!marker?.deliveryId || !marker.conversationId || !this.inboundDeliveries || !this.inboundDeliveryHmacKey) {
      return 'unknown';
    }
    const row = this.inboundDeliveries.get(marker.conversationId, marker.deliveryId);
    if (row && ['consumed', 'responded'].includes(row.transcriptState)) return 'cleared'; // the session has read it
    if (!row || row.transportState !== 'dispatched') return 'unknown';
    const frame = this.captureCodexComposerFrame(tmuxSession);
    let observed = observeCodexComposerFrame(frame, row.envelopeHmac, this.inboundDeliveryHmacKey);
    // The exact comparison gives up as soon as an earlier message is on the screen or the text has an
    // empty line. Return is pressed again at most once, and never when something else stands there too.
    const own = observed === 'present' ? 'whole' : ownTextInLine(codexInputLine(frame?.ansiViewport ?? ''), marker.text ?? '');
    if (own) { observed = 'present'; marker.presses = own === 'whole' ? 1 : 0; }
    if (observed !== 'unknown') this.inboundDeliveries.recordComposerState(marker.conversationId, marker.deliveryId, observed);
    return observed;
  }

  markStrandedDraftExhausted(tmuxSession: string): boolean {
    const marker = this.strandedDraftMarkers.get(tmuxSession);
    return !!marker?.deliveryId && !!marker.conversationId && !!this.inboundDeliveries
      && this.inboundDeliveries.markKeypressExhausted(marker.conversationId, marker.deliveryId);
  }

  /** Clear the stranded-draft marker for a session — called once the marker is
   *  no longer stuck at the prompt (confirmed submitted) or the session is
   *  gone. */
  clearStrandedDraftMarker(tmuxSession: string): void {
    this.strandedDraftMarkers?.delete(tmuxSession);
  }

  /** All tmux sessions with a stranded-draft marker. Used by the sentinel to GC
   *  records for sessions that are no longer running. */
  strandedDraftMarkerSessions(): string[] {
    return [...this.strandedDraftMarkers.keys()];
  }

  /**
   * Fire one recovery action for a stuck input. Escalates the action by
   * attempt index — early attempts use plain Enter, later attempts use
   * C-m (literal carriage return) or Enter+sleep+Enter to defeat tighter
   * race windows. Bounded; called from verifyInjection's polling loop and
   * from the persistent StuckInputSentinel after a server restart.
   */
  fireStuckInputRecovery(tmuxSession: string, attempt: number):
    { status: 'attempted' | 'effect-unknown' | 'refused'; reason?: string } {
    const target = `=${tmuxSession}:`;
    const tmuxPath = this.config.tmuxPath;
    // Legacy harnesses may instantiate this narrow recovery surface without
    // running the full SessionManager constructor. Journaling is additive for
    // those harnesses; production instances always own the map and store.
    const markerEvidence = this.strandedDraftMarkers?.get(tmuxSession);
    const deliveryId = markerEvidence?.deliveryId;
    const conversationId = markerEvidence?.conversationId ?? tmuxSession;
    // Stage B fences a recovery keypress behind the SAME durable delivery row
    // that authorized the original injection, so a key can never be replayed
    // against a conversation this machine no longer owns. That fence is only
    // satisfiable where such a row exists — and rows are prepared for
    // codex-cli ONLY (see the stageB branch in injectIntoSession). Requiring it
    // for every framework turned every claude-code recovery into a permanent
    // refusal: one agent logged 75,001 consecutive
    // `refused/missing-durable-delivery-evidence` rows, every one at attempt 0,
    // so the keypress ladder never advanced, never exhausted and never
    // escalated. An operator's message sat unsubmitted at the prompt for 28
    // minutes while the logs reported recovery (indra, 2026-10-20).
    // Keep the fence wherever the evidence exists; where it structurally cannot
    // exist, fall through to the pre-Stage-B best-effort keypress — the same
    // untracked path this session's own injection still takes.
    // A message submit is still in flight on this pane (CMT-2537): its own
    // Enter is about to land, and a recovery key now could split it. No key is
    // sent; both callers treat a refusal as transient and ask again.
    if (this.injectionSequencer().isBusy(tmuxSession)) {
      return { status: 'refused', reason: 'injection-in-flight' };
    }
    // Nothing waits between this look and the key below.
    const refusal = keyRefusal(this.captureOutput(tmuxSession, 40));
    if (refusal) return { status: 'refused', reason: refusal };
    const reportKeyTailFailure = (err: unknown): void => {
      console.error(`[SessionManager] fireStuckInputRecovery second Enter for "${tmuxSession}" attempt ${attempt} failed: ${err instanceof Error ? err.message : String(err)}`);
    };
    if (this.stageBActivation.active && deliveryId) {
      if (!this.inboundDeliveries || !this.trackedPhysicalEffects) {
        return { status: 'refused', reason: 'missing-durable-delivery-evidence' };
      }
      const delivery = this.inboundDeliveries.get(conversationId, deliveryId);
      if (!delivery) return { status: 'refused', reason: 'missing-durable-delivery-evidence' };
      const tracked = this.trackedPhysicalEffects;
      const run = this.injectionSequencer().run(tmuxSession, () => {
        const keyResult = tracked.keyAttemptSync({
          scope: tmuxSession, conversationId, deliveryId, attemptIndex: attempt,
          deadlineMs: Date.now() + 8_000,
          reconcile: () => {
            if (!this.reconcileInterruptedEffectsUnlessLive()) return false;
            return !this.inboundDeliveries!.hasUnreconciledEffects(conversationId);
          },
          fence: () => this.inboundDeliveries!.ownsLiveDelivery(
            conversationId, deliveryId, delivery.ownerMachineId, delivery.ownerEpoch,
          ) && this.localMachineId() === delivery.ownerMachineId
            && this.ownerEpochForConversation(conversationId) === delivery.ownerEpoch,
          effect: (lease) => this.performStuckInputKeyEffect(target, tmuxPath, attempt, () => lease.assertHeld()),
        });
        return {
          value: keyResult,
          tail: keyResult.ok && keyResult.status === 'submitting'
            ? keyResult.settled.then((settled) => {
              if (!settled.ok) throw new Error(`recovery key ended ${settled.status}: ${settled.reason}`);
            })
            : undefined,
        };
      }, reportKeyTailFailure);
      // isBusy was false above and nothing ran in between, so this ran now.
      if (run.mode !== 'now') return { status: 'refused', reason: 'injection-in-flight' };
      const result = run.value;
      if (result.ok) return { status: 'attempted' };
      return result.status === 'effect-unknown'
        ? { status: 'effect-unknown', reason: result.reason }
        : { status: 'refused', reason: result.reason };
    }
    try {
      const run = this.injectionSequencer().run(tmuxSession, () => {
        const submit = this.performStuckInputKeyEffect(target, tmuxPath, attempt);
        return { value: undefined, tail: submit || undefined };
      }, reportKeyTailFailure);
      if (run.mode === 'refused') return { status: 'refused', reason: run.reason };
      if (run.mode === 'queued') return { status: 'refused', reason: 'injection-in-flight' };
      return { status: 'attempted' };
    } catch (err) {
      console.error(`[SessionManager] fireStuckInputRecovery error for "${tmuxSession}" attempt ${attempt}: ${err instanceof Error ? err.message : err}`);
      return { status: 'effect-unknown', reason: err instanceof Error ? err.message : String(err) };
    }
  }

  private performStuckInputKeyEffect(target: string, tmuxPath: string, attempt: number, beforeDelayedKey?: () => void): void | Promise<void> {
    // D3: the stuck-input recovery keys are raw sends; a confined session takes none of them.
    if (this.confinedWriteRefused(target.replace(/^=/, '').replace(/:$/, ''), 'stuck-input recovery key')) return;
    if (attempt === 0 || attempt === 1) {
      withSyncOp(() => execFileSync(tmuxPath, ['send-keys', '-t', target, 'Enter'], { encoding: 'utf-8', timeout: 5000 }));
    } else if (attempt === 2) {
      withSyncOp(() => execFileSync(tmuxPath, ['send-keys', '-t', target, 'C-m'], { encoding: 'utf-8', timeout: 5000 }));
    } else {
      // Enter, a 150 ms awaited gap (never a synchronous sleep; CMT-2537), Enter. The second Enter
      // targets tmux's own session id so a same-name replacement never receives it.
      withSyncOp(() => execFileSync(tmuxPath, ['send-keys', '-t', target, 'Enter'], { encoding: 'utf-8', timeout: 5000 }));
      const sessionId = this.tmuxSessionIdOf(target.replace(/^=/, '').replace(/:$/, ''));
      const secondTarget = sessionId ? `${sessionId}:` : target;
      return (async () => {
        await injectionDelay(150);
        beforeDelayedKey?.();
        // The first Enter may have opened a question; the second must not answer it.
        if (keyRefusal(this.captureOutput(target.replace(/^=/, '').replace(/:$/, ''), 40))) return;
        withSyncOp(() => execFileSync(tmuxPath, ['send-keys', '-t', secondTarget, 'Enter'], { encoding: 'utf-8', timeout: 5000 }));
      })();
    }
  }

  /**
   * Wait for Claude to be ready in a tmux session by polling output.
   * Looks for Claude Code's prompt character (❯) which appears when ready for input.
   */
  async waitForClaudeReady(
    tmuxSession: string,
    timeoutMs: number = 30000,
    ownerDialog: { attempted: boolean } = { attempted: false },
  ): Promise<boolean> {
    const start = Date.now();
    // Wait a minimum startup delay before checking (Claude needs time to load)
    await new Promise(r => setTimeout(r, 3000));
    let polls = 0;
    while (Date.now() - start < timeoutMs) {
      if (!this.tmuxSessionExists(tmuxSession)) {
        console.error(`[SessionManager] Session "${tmuxSession}" died during startup`);
        return false;
      }
      // Every 2 s, also read the pane-exit fact: a crashed Claude keeps its
      // session (remain-on-exit failed), so existence alone would wait out the
      // whole timeout (spec §3.2).
      if (++polls % 4 === 0 && this.resumeFollowsAccountEnabled() && this.isPaneDead(tmuxSession)) {
        console.error(`[SessionManager] Session "${tmuxSession}" exited during startup (dead pane)`);
        return false;
      }
      // A resume under a different login opens the account-owner dialog; answer it (once)
      // before any readiness read, so the first message waits for the real prompt.
      await this.answerAccountOwnerDialogIfShown(tmuxSession, ownerDialog);
      if (this.detectClaudePrompt(tmuxSession)) {
        console.log(`[SessionManager] Session ready in "${tmuxSession}" after ${Date.now() - start}ms`);
        // The positive signal the start-failure tracker resets on: this machine
        // has just demonstrated it CAN start a session, so any standing
        // "cannot start" placement block is cleared without operator action.
        this.emit('sessionStartSucceeded', { tmuxSession });
        return true;
      }
      await new Promise(r => setTimeout(r, 500));
    }
    // Log what we see on timeout for debugging
    const finalOutput = this.captureOutput(tmuxSession, 30);
    console.error(`[SessionManager] Session not ready in "${tmuxSession}" after ${timeoutMs}ms. Output: ${(finalOutput || '').slice(-300)}`);
    return false;
  }

  /**
   * Classify what a live session's pane is showing: `ready`, `menu`, or
   * `not-ready`.
   *
   * Exists for callers whose not-ready branch is DESTRUCTIVE. `waitForClaudeReady`
   * collapses to a boolean, and the Slack stuck-session path in `server.ts` KILLS
   * a live session on `false` — so a pane merely sitting on a startup question
   * (`menu`) would be destroyed for politely waiting on an answer. Those callers
   * ask this instead and leave a `menu` alone.
   *
   * Returns `null` when the pane cannot be captured — an unreadable pane is not
   * evidence of anything, and must not be read as a reason to act.
   */
  /**
   * What a starting session's pane shows, read from ONE capture: the account-owner
   * dialog, a choice-screen footer and the prompt are all judged on the same frame, so an
   * earlier ready frame can never be combined with a later unknown one. A choice-screen
   * footer wins over a ready reading: an unrecognised dialog can carry the prompt glyph on
   * its focused row. Null when the pane cannot be captured.
   */
  private firstMessagePaneState(tmuxSession: string): PaneReadiness | null {
    const output = this.captureOutput(tmuxSession, 20);
    if (!output) return null;
    const lines = output.split('\n').filter(l => l.trim());
    if (lines.length === 0) return null;
    if (paneShowsAccountOwnerDialog(output) || paneShowsDialogFooter(output)) return 'menu';
    const tail = lines.slice(-6).join('\n');
    const classified = classifyPaneReadiness(tail);
    // A glyph alone is ambiguous (a footerless dialog's focused row carries it too): the
    // first message needs independent prompt evidence before it counts as ready.
    if (classified === 'ready' && !tailHasPromptEvidence(tail)) return 'not-ready';
    return classified;
  }

  /**
   * Wait, bounded, until one fresh capture reads as the ready prompt, then return. The pane
   * is read every half second: a menu or dialog may take up to FIRST_MESSAGE_MENU_WAIT_MS to
   * close, anything else (a repaint, an unreadable pane) FIRST_MESSAGE_PROMPT_WAIT_MS, and it
   * is refused if the prompt never shows. On a refusal nothing is typed, the durable
   * pending-inject record is left in place (only a hand-off clears it: re-delivered at the next server boot while
   * unexpired, reported as a loss otherwise, and the bridge respawns on the next inbound
   * message), one report is made, and this throws.
   */
  private async awaitFirstMessagePrompt(tmuxSession: string, when: string): Promise<void> {
    const sessionId = this.state.findSessionByTmux(tmuxSession)?.id;
    const menuDeadline = Date.now() + FIRST_MESSAGE_MENU_WAIT_MS;
    let deadline = Date.now() + FIRST_MESSAGE_PROMPT_WAIT_MS;
    for (;;) {
      const paneState = this.firstMessagePaneState(tmuxSession);
      // A respawn reuses the name: its own first message is on the way, this one is not typed too.
      if (sessionId && this.state.findSessionByTmux(tmuxSession)?.id !== sessionId) {
        throw new Error(`Initial message injection refused for "${tmuxSession}": the session was replaced during the wait`);
      }
      if (paneState === 'ready') return;
      // An open menu keeps the wait going; once it closes, the prompt gets its usual moment.
      if (paneState === 'menu' && Date.now() < menuDeadline) deadline = Date.now() + FIRST_MESSAGE_PROMPT_WAIT_MS;
      if (Date.now() >= deadline) {
        this.reportFirstMessageRefusal(tmuxSession, paneState, when);
        throw new Error(paneState === 'menu'
          ? `Initial message injection refused for menu-bound session "${tmuxSession}"`
          : `Initial message injection refused for "${tmuxSession}": the pane is not the ready prompt ${when}`);
      }
      await new Promise(r => setTimeout(r, 500));
    }
  }

  /** The write-time check for a starting session's first message (see injectBootstrap). */
  private firstMessageWriteGate(tmuxSession: string): boolean {
    const paneState = this.firstMessagePaneState(tmuxSession);
    if (paneState === 'ready') return true;
    this.reportFirstMessageRefusal(tmuxSession, paneState, 'at the moment of the write');
    return false;
  }

  /** One look, from one capture, at whether the input box holds the pasted first message. */
  private lookForFirstMessage(tmuxSession: string, message: string): FirstMessageBoxLook {
    const output = this.captureOutput(tmuxSession, 20);
    if (output === null) return 'unreadable';
    const lines = output.split('\n').filter(l => l.trim());
    if (lines.length === 0) return 'empty';
    if (paneShowsAccountOwnerDialog(output) || paneShowsDialogFooter(output)) return 'dialog';
    if (agyBoxHoldsMessage(output, message)) return 'message';
    // Codex shows a paste of up to about 1,000 characters in full, so the start of a long
    // message can sit above the last eight lines. Up there only that start counts, and only
    // directly after the last prompt glyph: an empty prompt, a numbered option or another
    // text is no evidence.
    const start = (message.split('\n').find(l => l.trim()) ?? '').trim().slice(0, 24);
    const box = lines.map(l => /[❯›]/.test(l)).lastIndexOf(true);
    const startsAbove = start.length >= 8 && box >= 0 && box < lines.length - 8
      && lines[box].split(/[❯›]/)[1].trimStart().startsWith(start);
    const tail = lines.slice(-8).join('\n');
    if (startsAbove || tailShowsComposerWithText(tail, message)) return 'message';
    return classifyPaneReadiness(tail) === 'menu' ? 'dialog' : 'other';
  }

  /**
   * Before each delayed Enter of a starting session's first message (the paste is already in): press
   * it only on POSITIVE evidence, from one capture, that the input box holds the message and no dialog
   * is showing. A dialog that is SEEN presses no key at once. A screen that proves nothing (empty,
   * unreadable, not drawn yet, other text) is looked at again every half second for at most
   * FIRST_MESSAGE_ENTER_LOOK_MS: one unfinished picture used to count as an open menu.
   *
   * The look belongs to the session that got the paste. When that one has ended or another one has
   * its name, no key is pressed and nothing is marked: the waiting record is the other one's.
   *
   * Without the evidence the text may be sitting unsubmitted, so the pending record is kept but
   * marked never to be replayed (a replay would type it a second time), and one report names what
   * was seen. The ordinary start is decided by the first look, without a wait.
   */
  private firstMessageDelayedEnterCheck(
    tmuxSession: string, message: string, sessionId: string | undefined, pastedInto: string | null,
  ): void | Promise<void> {
    const until = Date.now() + FIRST_MESSAGE_ENTER_LOOK_MS;
    const proven = (): boolean => {
      const seen = this.lookForFirstMessage(tmuxSession, message);
      if (this.pastedSessionIsGone(tmuxSession, sessionId, pastedInto, seen)) this.holdFirstMessageOfEndedSession(tmuxSession, sessionId);
      if (seen === 'message') return true;
      // While the server stops there is no time for another look: the outcome is written down now.
      if (seen === 'dialog' || Date.now() >= until || this.injectionSequencer().isClosed()) this.holdFirstMessage(tmuxSession, sessionId, seen);
      return false;
    };
    if (proven()) return;
    return (async () => {
      do await injectionDelay(500); while (!proven());
    })();
  }

  /** The session that got the paste has ended, or another one carries its name now. */
  private pastedSessionIsGone(tmuxSession: string, sessionId: string | undefined, pastedInto: string | null, seen: FirstMessageBoxLook): boolean {
    if (sessionId && this.state.findSessionByTmux(tmuxSession)?.id !== sessionId) return true;
    const idNow = pastedInto ? this.tmuxSessionIdOf(tmuxSession) : null;
    if (idNow) return idNow !== pastedInto;
    return seen === 'unreadable' && !this.tmuxSessionExists(tmuxSession);
  }

  private holdFirstMessageOfEndedSession(tmuxSession: string, sessionId: string | undefined): never {
    const seen = 'that its session had ended or been replaced';
    this.noteFirstMessage(sessionId, 'refused');
    console.error(`[SessionManager] The session "${tmuxSession}" ended or was replaced after its first message was pasted: no Enter pressed, and nothing changed for a session that has its name now.`);
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.handleReadyAndInject',
      primary: 'Submit the initial message once it is pasted',
      fallback: `The session "${tmuxSession}" ended or was replaced after the paste; no Enter was pressed`,
      reason: 'Why: the Enter belongs to the session that got the text. Another session with the same name has a first message of its own.',
      impact: 'The initial message of the ended session was not submitted there.',
    });
    throw new FirstMessageHeldError(tmuxSession, seen);
  }

  private holdFirstMessage(tmuxSession: string, sessionId: string | undefined, look: Exclude<FirstMessageBoxLook, 'message'>): never {
    const seen = { dialog: 'a menu or dialog', empty: 'an empty screen', unreadable: 'nothing, because it could not be read', other: 'a text that is not the message' }[look];
    this.noteFirstMessage(sessionId, 'refused');
    const pending = this.pendingInjects.list().records.find(r => r.tmuxSession === tmuxSession && !r.tombstone && !r.doNotReplay
      && (!sessionId || !r.telegramSessionId || r.telegramSessionId === sessionId));
    if (pending) this.pendingInjects.record({ ...pending, doNotReplay: true });
    console.error(`[SessionManager] After the first message was pasted into "${tmuxSession}" the screen showed ${seen}: no Enter pressed. Outcome uncertain; the message is not replayed.`);
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.handleReadyAndInject',
      primary: 'Submit the initial message once it is pasted',
      fallback: `After the paste the screen of "${tmuxSession}" showed ${seen}; no Enter was pressed`,
      reason: look === 'dialog'
        ? 'Why: Enter on a menu or dialog selects its focused option, which can quit the session.'
        : `Why: Enter is pressed only when the message is seen in the input box, and it was not seen within ${FIRST_MESSAGE_ENTER_LOOK_MS / 1000} seconds.`,
      impact: 'The initial message may be sitting unsubmitted; it is NOT replayed automatically (a replay could type it twice). Its pending record is kept, marked do-not-replay, and expires; the bridge respawns on the next inbound message.',
    });
    throw new FirstMessageHeldError(tmuxSession, seen);
  }

  private reportFirstMessageRefusal(tmuxSession: string, paneState: PaneReadiness | null, when: string): void {
    const seen = paneState === 'menu' ? 'a selection menu or dialog' : paneState === null ? 'an unreadable pane' : 'a screen that is not the prompt';
    console.error(`[SessionManager] Session "${tmuxSession}" shows ${seen} ${when}: refusing to type the first message (Enter would answer the screen). Pending inject retained for re-delivery.`);
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.handleReadyAndInject',
      primary: 'Inject the initial message once the session is ready',
      fallback: `Session "${tmuxSession}" showed ${seen} ${when}; the message was NOT typed into it`,
      reason: 'Why: the first message is typed only on a positive ready reading. Enter on any other screen answers that screen: on a menu or dialog it selects the focused option, which can quit the session or answer a question on the operator\'s behalf.',
      impact: 'The initial message is retained as a durable pending inject (re-delivered at the next server boot while unexpired, reported as a loss otherwise); the bridge also respawns on the next inbound message.',
    });
  }

  classifyPaneState(tmuxSession: string): PaneReadiness | null {
    const output = this.captureOutput(tmuxSession, 20);
    if (!output) return null;
    const lines = output.split('\n').filter(l => l.trim());
    if (lines.length === 0) return null;
    // The account-owner dialog is read on the wider capture too: a reworded version may push
    // its headline above the 6-line tail, and its `❯` row would otherwise read as ready.
    if (paneShowsAccountOwnerDialog(output)) return 'menu';
    return classifyPaneReadiness(lines.slice(-6).join('\n'));
  }

  /**
   * Answer Claude Code's "This session belongs to another account" dialog, shown when a
   * conversation is resumed under a different login than the one that started it (any
   * account swap). Without this the first message's Enter selected the default
   * "Exit Claude Code" and the resumed session quit with no model call.
   *
   * The only answer is "Copy to <login> and continue", then "Continue" on the "Copy this
   * session to <login>?" confirmation it opens; each row is chosen by its words and verified
   * by re-capture before Enter (accountOwnerDialog.ts). An unrecognised dialog is answered
   * once: it sends no key, is reported loudly, and the pane is left alone (it then reads as a
   * menu, so nothing is typed into it). An answer that ends unverified BEFORE any Enter is
   * looked at again on the next readiness polls, up to MAX_OWNER_DIALOG_ATTEMPTS answers per
   * wait, each bound to the login first read (13 Dec 2026: one failed read ended the answer, and
   * the swap had to restore the old account). Once Enter has been pressed on Copy, a failure is
   * never retried (a lingering first dialog could take a second Enter): it is reported once,
   * naming the step. Transcripts and their session-owner records are never touched.
   */
  private async answerAccountOwnerDialogIfShown(tmuxSession: string, state: { attempted: boolean; attempts?: number; login?: string | null }): Promise<void> {
    if (state.attempted) return;
    const pane = this.captureOutput(tmuxSession, 20);
    if (!paneShowsAccountOwnerDialog(pane)) return;
    // Never press keys into a pane mid-submit (CMT-2537); the next readiness poll retries.
    if (this.injectionSequencer().isBusy(tmuxSession)) return;
    // One answerer per tmux session. Two readiness waits can watch one session at once (a resumed
    // session's spawn wait and an inject wait); each holds its own state, so a flag per wait let
    // both answer the same dialog: the second read frames the first was moving through, ended
    // unverified, and raised a false "no Enter sent" alarm. The other wait looks again on its
    // next readiness check, when this answer has finished.
    if (this.ownerDialogAnswering.has(tmuxSession)) return;
    this.ownerDialogAnswering.add(tmuxSession);
    try {
      await this.answerAccountOwnerDialogOnce(tmuxSession, state);
    } finally {
      this.ownerDialogAnswering.delete(tmuxSession);
    }
  }

  /** Tmux sessions whose account-owner dialog an answer is working on right now. */
  private readonly ownerDialogAnswering = new Set<string>();

  private async answerAccountOwnerDialogOnce(tmuxSession: string, state: { attempted: boolean; attempts?: number; login?: string | null }): Promise<void> {
    state.attempts = (state.attempts ?? 0) + 1;
    const attempt = state.attempts;
    console.log(`[SessionManager] Account-owner dialog in "${tmuxSession}" (resumed under another login) — selecting "Copy to … and continue"`);
    const audit = new StartupAudit(this.config.projectDir, tmuxSession);
    let pane = '';
    let confirming = false;
    const outcome = await answerAccountOwnerDialog({
      capture: () => {
        const frame = this.captureOutput(tmuxSession, 20);
        audit.observe(frame);
        pane = frame ?? '';
        return frame;
      },
      sendKey: (key) => {
        const sent = audit.send(confirming ? 'confirm' : 'owner', pane, key, () => this.sendKey(tmuxSession, key));
        if (key === 'Enter') confirming = true;
        return sent;
      },
      sleep: (ms) => new Promise(r => setTimeout(r, ms)),
      expectedLogin: state.login ?? null,
    }).finally(() => audit.finish());
    // Bind the login the answer acted on, before any key it sent, and keep it: a retry must find the
    // same login or send nothing. Never bound from a frame that did not parse (that would store null
    // and let a later retry act on another login; Identity bad8d525).
    if ((outcome.kind === 'unverified' || outcome.kind === 'confirmed') && state.login == null) state.login = outcome.login;
    if (outcome.kind === 'confirmed') {
      state.attempted = true;
      console.log(`[SessionManager] Account-owner dialog in "${tmuxSession}": Copy and Continue confirmed (${outcome.moves} + ${outcome.confirmMoves} move(s)); waiting for the prompt`);
      return;
    }
    if (outcome.kind === 'not-shown') { state.attempts = attempt - 1; return; }
    const enters = outcome.kind === 'unverified' ? outcome.entersAttempted : 0;
    if (outcome.kind === 'unverified' && enters === 0 && attempt < MAX_OWNER_DIALOG_ATTEMPTS) {
      console.warn(`[SessionManager] Account-owner dialog in "${tmuxSession}" not answered on attempt ${attempt} of ${MAX_OWNER_DIALOG_ATTEMPTS} (${outcome.reason}); no Enter was sent; looking again on the next readiness check`);
      return;
    }
    state.attempted = true;
    // Report attempts, never delivery: an Enter sendKey reported as failed may still have arrived.
    const entersSaid = enters === 2
      ? 'Enter was attempted twice, once on the Copy row and once on Continue'
      : enters === 1 ? 'Enter was attempted once, on the Copy row' : 'No Enter was sent';
    const why = outcome.kind === 'unverified'
      ? (enters > 0
        ? `${outcome.reason} (attempt ${attempt}; not retried)`
        : `${outcome.reason} (after ${attempt} attempts)`)
      : outcome.reason;
    console.error(`[SessionManager] ACCOUNT-OWNER DIALOG NOT ANSWERED in "${tmuxSession}" (${outcome.kind}): ${why}. ${entersSaid}${enters > 0 ? '; no further key is sent' : ''}; the session is left at the dialog and no message will be typed into it.`);
    DegradationReporter.getInstance().report({
      feature: 'SessionManager.accountOwnerDialog',
      primary: 'Continue a resumed conversation under the current login by choosing "Copy to <login> and continue"',
      fallback: enters === 0
        ? `Session "${tmuxSession}" left at the account-owner dialog; no Enter sent`
        : `Session "${tmuxSession}" left at the account-owner dialog after ${enters === 2 ? 'Enter attempts on the Copy row and on Continue' : 'one Enter attempt on the Copy row'} (delivery not confirmed); no further key sent`,
      reason: `${outcome.kind}: ${why}${outcome.kind === 'unrecognised' && outcome.rows.length ? ` (rows: ${outcome.rows.map(r => r.replace(/\S+@\S+/g, '<login>')).join(' | ')})` : ''}`,
      impact: 'The resumed conversation does not start; its first message is not typed into the dialog (a menu) and is handled by the not-ready path. A Claude Code update may have changed the dialog wording.',
    });
  }

  /**
   * Detect whether Claude Code's prompt is visible in a tmux session.
   * Also auto-accepts consent dialogs that block startup.
   *
   * Checks multiple indicators across a wider capture window to handle
   * varying TUI layouts (different terminal sizes, large banners, etc.)
   */
  private detectClaudePrompt(tmuxSession: string): boolean {
    // Capture a generous window — Claude Code's TUI can have many blank lines
    // below the prompt in large panes. Using only 5 lines risks missing content.
    const output = this.captureOutput(tmuxSession, 20);
    if (!output) return false;

    const lines = output.split('\n').filter(l => l.trim());
    if (lines.length === 0) return false;

    // Auto-accept consent/ToS dialogs that block startup.
    // Claude Code shows "1. No, exit / 2. Yes, I accept" on first run or after updates.
    // If we don't accept, any injected text selects "No" and crashes the session.
    const fullText = lines.join('\n');
    // The account-owner dialog is never ready: its focused row carries the input box's `❯`.
    // waitForClaudeReady answers it separately (answerAccountOwnerDialogIfShown).
    if (paneShowsAccountOwnerDialog(fullText)) return false;

    if (fullText.includes('Yes, I accept') && fullText.includes('No, exit')) {
      // D3: a confined session's only answerer is its startup driver (exact-match frames); this
      // generic auto-accept never presses a key in one. Readiness stays false; the driver decides.
      if (this.confinedWriteRefused(tmuxSession, 'consent auto-accept keys')) return false;
      // Never press keys into a pane mid-submit (CMT-2537); the next readiness poll retries.
      if (this.injectionSequencer().isBusy(tmuxSession)) return false;
      console.log(`[SessionManager] Consent dialog detected in "${tmuxSession}" — auto-accepting`);
      const audit = new StartupAudit(this.config.projectDir, tmuxSession);
      try {
        // Press Down to select "Yes, I accept", then Enter to confirm
        audit.send('consent', output, 'Down', () => withSyncOp(() => execFileSync(this.config.tmuxPath, ['send-keys', '-t', `=${tmuxSession}:`, 'Down'], {
          encoding: 'utf-8', timeout: 5000,
        })));
        audit.send('consent', output, 'Enter', () => withSyncOp(() => execFileSync(this.config.tmuxPath, ['send-keys', '-t', `=${tmuxSession}:`, 'Enter'], {
          encoding: 'utf-8', timeout: 5000,
        })));
      } catch { // @silent-fallback-ok: legacy consent helper is best-effort and readiness remains false
        // Best-effort — if this fails, the session will be stuck but not crashed
      } finally {
        audit.finish();
      }
      return false; // Not ready yet — will be ready on next poll
    }

    // Check the last 6 non-blank lines for readiness indicators.
    // Claude Code's TUI shows: prompt (❯), status bar (bypass permissions / model info),
    // and separators. Using a wider tail catches all of these even when
    // blank lines or separators push them around.
    const tail = lines.slice(-6).join('\n');

    // Classification lives in claudeReadinessProbe.ts — pure, so the 2026-07-26
    // banner that fooled the old probe is a literal regression fixture there.
    return isReadyPromptTail(tail);
  }

  /**
   * Wait for Claude to be ready with a two-phase approach:
   * 1. Primary wait: poll for the prompt within the timeout
   * 2. Extended wait: if the session is alive but prompt wasn't detected,
   *    do a final longer check — Claude may have just finished loading
   *
   * This handles cases where Claude Code takes longer than expected due to
   * API auth refresh, large CLAUDE.md parsing, session-start hooks, or
   * network latency. The extended phase catches sessions that are "almost ready."
   */
  private async waitForClaudeReadyWithRetry(tmuxSession: string, timeoutMs: number): Promise<boolean> {
    // One account-owner dialog answer across both phases.
    const ownerDialog = { attempted: false };
    const ready = await this.waitForClaudeReady(tmuxSession, timeoutMs, ownerDialog);
    if (ready) return true;

    // Session not ready after primary timeout — check if it's still alive
    if (!this.tmuxSessionExists(tmuxSession)) {
      return false;
    }
    if (this.resumeFollowsAccountEnabled() && this.isPaneDead(tmuxSession)) {
      return false;
    }

    // Extended wait: the session is alive but prompt wasn't detected.
    // Give it one more chance with a 15-second grace period.
    // This catches the case where Claude Code was almost done loading
    // when the primary timeout hit.
    console.log(`[SessionManager] Session "${tmuxSession}" alive after primary timeout — starting 15s extended wait`);
    const extendedStart = Date.now();
    while (Date.now() - extendedStart < 15_000) {
      if (!this.tmuxSessionExists(tmuxSession)) {
        return false;
      }
      await this.answerAccountOwnerDialogIfShown(tmuxSession, ownerDialog);
      if (this.detectClaudePrompt(tmuxSession)) {
        console.log(`[SessionManager] Session ready in "${tmuxSession}" during extended wait (${Date.now() - extendedStart}ms after primary timeout)`);
        this.emit('sessionStartSucceeded', { tmuxSession });
        return true;
      }
      await new Promise(r => setTimeout(r, 1000));
    }

    return false;
  }

  /**
   * Proof that the LIVE tmux session `name` is an incarnation this agent spawned:
   * every spawn path sets `INSTAR_SESSION_ID=<fresh id>` in the session's tmux
   * environment and saves a record with that id for that tmux name. A session
   * that merely reuses a name this agent once used (another agent, another
   * project dir with the same basename, a user) carries no such id. Automatic
   * kills of a session found by NAME must pass this check first.
   */
  ownsLiveTmuxSession(name: string): boolean {
    let out: string;
    try {
      out = withSyncOp(() => execFileSync(this.config.tmuxPath, ['show-environment', '-t', `=${name}`, 'INSTAR_SESSION_ID'], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 5000,
      })).trim();
    } catch {
      // @silent-fallback-ok — no session / no id means ownership is unproven
      return false;
    }
    return this.matchesOwnedTmuxSession(name, out);
  }

  async ownsLiveTmuxSessionAsync(name: string): Promise<boolean> {
    const result = await this.tmuxExecCoalesced('verify-owned-session', name, [
      'show-environment', '-t', `=${name}`, 'INSTAR_SESSION_ID',
    ]);
    return result.state === 'success' && this.matchesOwnedTmuxSession(name, result.stdout.trim());
  }

  private matchesOwnedTmuxSession(name: string, out: string): boolean {
    if (!out.startsWith('INSTAR_SESSION_ID=')) return false;
    const id = out.slice('INSTAR_SESSION_ID='.length);
    return /^[a-zA-Z0-9_-]+$/.test(id) && this.state.getSession(id)?.tmuxSession === name;
  }

  tmuxSessionExists(name: string): boolean {
    try {
      // §B: request-route existence check stays sync (§A excludes it) but funnels
      // through withSyncOp for the in-flight marker.
      withSyncOp(() => execFileSync(this.config.tmuxPath, ['has-session', '-t', `=${name}`], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 5000,
      }));
      return true;
    } catch {
      // @silent-fallback-ok — session existence check
      return false;
    }
  }

  /** Resume Follows the Account kill switch (spec §3.4). Absent = on. */
  private resumeFollowsAccountEnabled(): boolean {
    return this.config.resumeFollowsAccount?.enabled !== false;
  }

  /**
   * True only when tmux positively reports the pane's process has exited
   * (`pane_dead` = 1). Topic panes keep `remain-on-exit failed`, so a crashed
   * Claude leaves a dead pane inside a session that `has-session` still reports
   * as existing. Any probe error or other output returns false, preserving the
   * previous behaviour. Standard: "Verify the State, Not Its Symbol".
   */
  isPaneDead(tmuxSession: string): boolean {
    try {
      const out = withSyncOp(() => execFileSync(this.config.tmuxPath, ['display-message', '-t', `=${tmuxSession}:`, '-p', '#{pane_dead}||#{pane_dead_status}'], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 5000,
      })).trim();
      const [dead, status] = out.split('||');
      if (dead !== '1') return false;
      const code = Number(status);
      if (status?.trim() && Number.isFinite(code)) this.terminalExitCodes.set(tmuxSession, Math.trunc(code));
      return true;
    } catch {
      // @silent-fallback-ok — an unprobeable pane is treated as alive (previous behaviour).
      return false;
    }
  }

  /** Log the tail of a dead pane before it is killed, so the crash reason survives. */
  private logDeadPaneEvidence(tmuxSession: string, context: string): void {
    let tail = '';
    try {
      tail = withSyncOp(() => execFileSync(this.config.tmuxPath, ['capture-pane', '-p', '-t', `=${tmuxSession}:`, '-S', '-20'], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 5000,
      })).split('\n').map((l) => l.trimEnd()).filter(Boolean).slice(-8).join(' | ');
    } catch {
      // @silent-fallback-ok — evidence capture is best-effort; the kill proceeds.
    }
    const code = this.terminalExitCodes.get(tmuxSession);
    console.warn(`[SessionManager] ${context}: pane in "${tmuxSession}" exited${code !== undefined ? ` with status ${code}` : ''}. Last output: ${tail.slice(0, 600) || '(none captured)'}`);
  }

  private generateId(): string {
    return randomUUID();
  }
}

/**
 * The exact claude-code session's transcript path + id, for limit evidence.
 * A module function over the few SessionManager members it needs, so the
 * evidence methods also work when called on a narrow stand-in.
 */
function limitEvidenceTranscript(
  sm: Pick<SessionManager, 'listRunningSessions' | 'configHomeForSession'> & Partial<Pick<SessionManager, 'setClaudeSessionId' | 'sessionProcessTree'>>,
  projectDir: string,
  tmuxSession: string,
): { path: string; claudeSessionId: string } | null {
  const session = sm.listRunningSessions().find(s => s.tmuxSession === tmuxSession);
  if (!session || (session.framework ?? 'claude-code') !== 'claude-code') return null;
  // defaultWhenAbsent: safe here because nothing is believed without the exact session's transcript row.
  const configHome = sm.configHomeForSession(tmuxSession, { defaultWhenUnset: true, defaultWhenAbsent: true });
  if (!configHome) return null;
  // No hook has reported the id yet when the very first turn was refused for usage (no tool, no
  // Stop). Claude Code's own per-process record names it; binding it is what the next hook would do.
  let claudeSessionId = session.claudeSessionId;
  if (!claudeSessionId) {
    claudeSessionId = claudeSessionIdFromPidFiles(configHome, tmuxSession, undefined, sm.sessionProcessTree?.bind(sm)) ?? undefined;
    if (claudeSessionId) sm.setClaudeSessionId?.(session.id, claudeSessionId);
  }
  if (!claudeSessionId) return null;
  const transcriptPath = resolveFrameworkTranscriptPath({
    framework: 'claude-code', sessionId: claudeSessionId,
    projectDir: session.cwd ?? projectDir, configHome,
  });
  return transcriptPath ? { path: transcriptPath, claudeSessionId } : null;
}
