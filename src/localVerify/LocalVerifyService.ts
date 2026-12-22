/**
 * A preflight red creates a durable full-suite replay obligation; only full green is merge authority.
 * LocalVerifyService — the server-side queue, in-flight protocol, completion
 * path and record index for local-verify (spec local-verify-merge-authority.md
 * §2: "Who starts a verify" (POST path), Keys, Retry transitions, Single flight,
 * Slots and timing, step 6 and the in-flight protocol).
 *
 * - Queue: FIFO, one pending entry per PR, cap 10 (full → `queue-full`, the
 *   route maps it to 429), one run at a time.
 * - Keys: records by (repo, pr, headSha, baseRefName); executions deduplicated
 *   by (headSha, baseSha) — a second PR with the same merge inputs gets a
 *   record derived from the finished execution instead of a re-run.
 * - Retry table: `error` re-runs once automatically, then stays until the head
 *   moves or someone asks; `failure` re-runs on a head move or an explicit
 *   request, at most once per new base; a capacity wait is never an attempt.
 * - In-flight: MergeRunner's two-phase durable intent (record with an attempt
 *   token BEFORE spawn, pid/pgid patched after). At boot the recorded group is
 *   killed only after its identity is corroborated (the token on its argv); an
 *   uncorroborated record is KEPT, audited `orphan-reap-incomplete`, and blocks
 *   new runs until the group is shown to be gone.
 * - Completion path: the ONLY writer of `state/local-verify/journal.jsonl` and
 *   the in-memory index. At boot the index is rebuilt from the journal, keeping
 *   only entries whose verifierVersion and policyHash match the running code and
 *   whose PR is still open.
 *
 * Main health (piece 3a): a `main` verify entry (priority, outside the cap of 10,
 * at most one pending, a newer head replaces a pending one, a running one is
 * never cancelled), debounced 10 minutes of an unchanged head and capped at 30
 * minutes from the first unverified head (boot and lease acquisition skip the
 * debounce). Its record feeds `MainHealth` only (never the PR index). A red→green
 * transition re-runs failed PR verifies oldest first up to the queue cap. While
 * `main` is unhealthy the watcher's (non-explicit) requests are refused.
 *
 * Merge line (amendment 2026-10-23, CMT-980): a queued PR keeps its place and its
 * `firstQueuedAt` when its head or base moves (the base is refreshed in place, a
 * new head takes the old entry's slot — CMT-973); every PR verify starts against
 * the base branch's CURRENT head (re-read right before the start when `main` has
 * moved since the entry's base was resolved, or the entry has waited a while); and
 * a green PR record is handed to the merge watcher at once (`setMergeHandoff`),
 * with the queue HELD until that attempt settles (bounded), so the next PR is
 * verified on top of the merge instead of racing it.
 *
 * Seams: `onRecord` (status projection / posting), `onStarved` (attention item),
 * `onMainHealthChange` (event-driven withdrawal), `signal` (main-red, main-unverified).
 */

import { parseShortRunSetting } from './shortRun.js';
import { localMainDue, parseRoutineMainDispatchPolicy, routineMainGroupLatestStart, ROUTINE_MAIN_GRACE_MS, PREFERRED_PEER_OFFER_MS } from './routineMainDispatch.js';
import { studioTraceBegin, studioTraceEnd } from '../monitoring/StudioServingTrace.js';
import { rollingProof, rollingWindow, rollingDecision } from './orderedRolling.js';
import { distinctWorkers, orderedWorkerReady } from './orderedDispatch.js';
import { PairCredit, type OrderedTrial, type PairPermission, type PairReservation } from './pairCredit.js';
import { availablePeerSlot, pairMemoryFloor, peerAttemptExited, pairTerminalExited } from './peerSlots.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { exitSeenPath, MERGE_HANDOFF_RESTART_HOLD_MS, mergeHoldPath, peerEntryHoldBound, peerHoldPath, plannedRestartBypassesHolds, readPlannedRestartVerifyState, VERIFY_RESTART_HOLD_MS } from '../core/PlannedRestartVerifyGuard.js';
import { carrierScale, isValidDeadlineScale, PEER_IMPORT_GRACE_MS, peerAttemptHoldUntil, sameEffectiveLimits, scaledPeerLimits } from './peerDeadlineScale.js';
import { LANES } from './inventory.js';
import { FirstHeadObservations } from './firstHeadObservation.js';
import { StackDependencies, legacyStackParents, stackSnapshotChildren, stackQueueAge, type StackQueueAge } from './stackDependency.js';
import { executionKey, recordKey, validateRecord, isValidPr, isValidSha, MAIN_VERIFY_PR, type FlakyRetry, type LocalVerifyRecord } from './record.js';
import { PreflightReplayStore, replayKey, type PreflightReplay } from './preflightReplay.js';
import { FailedFileDiagnosisCoordinator } from './FailedFileDiagnosisCoordinator.js';
import { FailedFileDiagnosisPeerService } from './FailedFileDiagnosisPeerService.js';
import type { DiagnosisMode } from './failedFileDiagnosis.js';
import type { DiagnosisPeerClient, DiagnosisPeerRequest } from './failedFileDiagnosisPeer.js';
import { MainHealth, MAIN_HEALTH_LIMITS, MAIN_VERIFY_LIMITS, releaseCollapsesInto, hasReleaseSubject, type CommitInfo, decideMainEnqueue, decideMainErrorRetry, decideMainHeadEnqueue, decideMainRearmAfterGreen, noteHeadSuperseded, oldestUnverifiedAfterGreen, supersededAtFor, type MainHealthSnapshot } from './mainHealth.js';
import { isMergeEligible } from '../../scripts/local-verify-floor.mjs';
import { IMPORT_RELATED_RERUN, LOCAL_VERIFY_DEADLINES, LOCAL_VERIFY_LIMITS, computePolicyHash, type LocalVerifyDeadlines } from './policy.js';
import { readPeerDrain, type PeerDrainView } from './peerDrain.js';
import { boundedHead } from '../core/boundedInput.js';
import { WaitingList, type Waiter } from './waitingList.js';
import { OPERATOR_QUEUE_LIMITS, OperatorQueueStore, bootReason, holdReminderDue, isMergeMarker, isValidTime, safeIso, type OperatorRecord, type SavedQueueEntry } from './operatorQueue.js';
import { readLastRestartRequest } from '../core/restartRequestAttribution.js';
import { decideMainRedHold, holdReasonText, mainFailureFromRunDetail, prMatchText, repairVerdict, type MainFailureDetail, type MainRedHoldDecision, type RepairCandidate } from './mainRedHold.js';
import type { RestartHold } from '../core/UpdateGate.js';
import { MAX_LANE_SHARDS, MAX_UNIT_PARTS, MAX_UNIT_WORKERS, PROGRESS_MAX_BYTES, verifyPaths, type FailureDetail, type FlakyOnMainFile, type FlakyOnMainTest, type IsolationInput, type IsolationRefusals, type VerifyRunInput, type VerifyRunResult, type RunDegradation } from './orchestrator.js';
import { PREFLIGHT_LIMITS } from './preflight.js';
import { STALE_PREVIEW_LIMITS, decideIndependentMerge, decideStalePreview, type IndependentMergeResult, type PreviewView, type StalePreviewStack } from './stalePreviewProof.js';
import { decideReleaseChainProof, decideReleaseProof, type ReleaseProofResult } from './releaseLocalProof.js';
import { RELEASE_CHAIN_LIMITS, walkReleaseChain, type ChainCommit } from './releaseChain.js';
import { RULE_TESTS_LIMITS } from './ruleTestsFirst.js';
import { readProgress } from './unhandledErrorsReporter.js';
import { DURATIONS_MAX_BYTES } from './shardPlan.js';
import { PracticeJournal, comparePractice, practiceHost, requirePractice, SPLIT_REVIEW_PAIRS,
  type PracticeBoundary, type HostRunner, type ComparisonInputs } from './splitPractice.js';
import { requestDigest, signPeerResult, verifyPeerResult, type PeerResultRefusal } from './peerResultSignature.js';
import { SIGNED_IMPORT_PROOF_COMPACT_AT_BYTES, SignedImportProofStore, buildSignedImportProof, qualifySignedImport, type SignedImportVerdict } from './signedImportProof.js';
import { PEER_TRUST_LIMITS, holdingDecision, matchingLocalMainReceipt, keptHolding, noteDuration, refreshAgeMs, noteLocallyVerified, olderClock, peerMainRoutingAllowed, peersGreenOn, readPeerTrust, rememberPeerGreen, resetHoldingState, validMainCreditReceipt, writePeerTrust, type MainCreditReceipt, type PeerTrustState } from './peerTrust.js';
import type { MachineKeyLookup, MachineSignature, MachineSigner } from '../core/AppRecordSignatures.js';
import type { MainRunEnd, MainRunObserver, MainRunStart } from './mainRunObserver.js';
import { MergeStartObserver, type ObserveWrite } from './mergeStartObserver.js';
import { attemptRef, ATTEMPT_REF_RE, retireExclusion, treeVerdict } from './staleRunRetire.js';
import { FailureRerunStore, failureRefOf, type FailureRerunRecord, type FailureRerunRefusal, type FailureRerunRequest } from './recordedFailureRerun.js';
import type { BorrowedHttpAnswer, BorrowedRunSeam } from './mainRunObserver.js';
import {
  PEER_LIMITS, cleanMarkerExtras, dispatchedAtEpoch, importRefusal, judgePeerAttempt, laneOfKey, markerCurrent, markerEpochDecision, noteFailure, noteSuccess, parsePeerMainRun, parsePeers, peerBreakerNote, peerHealthy,
  type PeerAttemptVerdict, type PeerClient, type PeerProgress, type PeerMainRun, type PeerHealth, type PeerResult, type PeerRunAnswer, type PeerRunRequest, type PeerStatus, type PeerTarget, type RemoteMarker,
} from './peer.js';
import { localVerifyRunPrefixes, type LeftoverPrefix, type ReapOptions, type ReapResult } from './leftoverReaper.js';
import { spawnSmallPeerSupervisor } from './smallPeerSupervisor.js';
import { acknowledgeTrial, bindTrial, finalizeInterruptedTrials, finishDelivery, importTrialPacket, localTrialReceipt, pendingTrialBindings, pendingTrialPackets, receivedTrial, type TrialAck, type TrialPacket, validTrialReceipt } from './smallPeerReceipts.js';
import { trialDirectory, type TrialReceipt } from './smallPeerWatchdog.js';
import { reconcileTrialScopes } from './trialExecutionScope.js';
import { LaunchdNoFallbackError } from './launchdSpawn.js';
import { SAMPLE_DEADLINE_MS, readSmallPeerMemory, smallPeerMemoryAllows, smallPeerStartHasHeadroom, parseSmallPeerTrialPolicy, type SmallPeerTrialPolicy } from './smallPeerMemory.js';
import { FIRST_PART_LIMITS, boundLikelyFailingWire, parseFirstPartSetting, type FirstPartGroup, type FirstPartInput, type FirstPartSetting, type FirstPartSummary, type LikelyFailingWire } from './firstPart.js';
import { LikelyFailingStore, type LikelyFailingInfo } from './likelyFailingList.js';
import { SharedFailureWatch, type SharedFailure } from './sharedFailureWatch.js';
import { MainRedNotice, type LineNotice } from './mainRedNotice.js';
import { FirstPartGroups } from './firstPartTrial.js';
import { FirstPartReport, observation, redMainEpisode, type FirstPartEvidence, type ObservationDetail } from './firstPartReport.js';
import { PLANNED_GAP_DEFERRED_EVENT, type AdmissionDecision, type AdmissionQuery } from './PlannedGapStore.js';
import { maskedFailureText, maskedLabel } from './failureEvidence.js';
import { HANDOFF_READ_RETRY, HandoffReadRetryStore, LEFT_FOR_WATCHER, isMergerNotReady, mergerNotReadyReofferDelay, isRetryableHandoffReadFailure, type PendingHandoffReadRetry } from './handoffReadRetry.js';

/** A verify peer's fit for a full verify (resource-aware placement §4). */
export interface PeerFit {
  smallPeerHeadroom?: boolean;
  /** CMT-2085 D2b: the reading behind the decision, for the audit row (absent from older seams). */
  reading?: { cpuIdlePctWindow: number | null; loadPerCore: number | null; chargePts: number; loadThreshold: number;
    /** The row's load verdict, and the saturated signals on its latest sample (null: no report). Audit only. */
    verdict?: string | null; signals?: string[] | null };
  eligible: boolean;
  reason: string;
  score: number | null;
  /** Plain words when the peer is out of the line because it is short of memory (raises the notice). */
  memoryReason?: string | null;
}

/**
 * Machine memory care (docs/specs/machine-memory-care.md): a machine short of memory is out of
 * the test line, with one notice per episode; and leftover test processes are ended.
 */
export const MEMORY_CARE = Object.freeze({
  /**
   * The notice closes only after the machine has been fine this long (the hold itself lifts at
   * once). A machine that flaps keeps ONE open item instead of a new notice per flap.
   */
  clearAfterMs: 10 * 60_000,
  /**
   * A coordinator held this long starts ONE entry anyway, then holds again for another window:
   * `main` verifies and replays can run only here, so an endless hold would stop merging.
   */
  selfHoldMaxMs: 45 * 60_000,
  /** The backstop leftover sweep runs at most this often (also once at boot). */
  sweepEveryMs: 10 * 60_000,
  /**
   * A matching process at least this old is a leftover whatever is running: no run lasts this
   * long (120 min active ceiling plus preflight), so it cannot belong to a live run, on this
   * agent or any other agent sharing the temp folder.
   */
  leftoverMinAgeS: 6 * 60 * 60,
});
/** A peer skipped for the same reason is audited at most this often. */
export const PEER_SKIP_AUDIT_MS = 10 * 60_000;
/**
 * The only resource-check refusals a peer's `takesWorkWhenBusy` opt-in overrides: a busy reading
 * (load average, or the processor-idle reading at the peer seam, CMT-2085 D2), or no fresh reading.
 * `machine-saturated`, `machine-offline`, `memory-pressure`, `machine-too-small` and `not-in-pool` are never overridden.
 */
export const PEER_BUSY_OVERRIDABLE: ReadonlySet<string> = new Set(['machine-busy', 'machine-busy-cpu', 'load-unknown']);

/** Repeat-flake escalation (one tracked item per file, re-raised when the flake keeps recurring). */
export const FLAKY_REPEAT = Object.freeze({ count: 3, windowMs: 7 * 24 * 60 * 60_000, keep: 20 });
const NAMED_FLAKE_OWNER = 'Scaling the Test Line';
const NAMED_FLAKE_HISTORY_LIMIT = 500;
/** A test file retried in a local main or an accepted PR credit blocks a repeat retry for one day. */
export const EQUAL_TREE_REPEAT_RETRY_WINDOW_MS = 24 * 60 * 60_000;
/**
 * A queued main check retargeted at start to a fresh landing tries the existing exact-tree proof
 * for at most this long before the full run starts anyway (Throughput, #4603). The proof is a few
 * GitHub reads; a slow or hung read must not hold the main run.
 */
export const RETARGET_CREDIT_LIMITS = Object.freeze({ proofMs: 30_000 });

interface NamedFlakeHistory {
  file: string;
  test: string;
  seen: string[];
  quarantinedAt: string | null;
  owner: string;
}

interface RetriedMainCandidate {
  head: string;
  tree: string;
  coverage: string;
  headRevision: number;
  attempt: string;
  finishedAt: number;
  generation: number;
  epoch: number;
  holder: string;
}

interface EqualTreeRetryHistory {
  v: 1;
  known: boolean;
  files: Array<{ file: string; seenAt: number }>;
  cleanMain: { headSha: string; finishedAt: string } | null;
  anchor: PeerTrustState['anchor'];
  holding: PeerTrustState['holding'];
  /**
   * Who wrote the retry evidence: the process identity at write time. Restore makes the retry
   * history known from this proof, the clean origin and the holding, never from the anchor, so a
   * later late or retried green (which replaces the anchor without full evidence) no longer erases
   * the history at restart. Absent on files written before it existed; restore then reads the
   * identity from a full-evidence `anchor` as before.
   */
  proof?: EqualTreeRetryProof | null;
  writtenAt: string;
}

interface EqualTreeRetryProof { machineId: string; verifierVersion: string; policyHash: string; nodeVersion: string }

/**
 * The flaky history. Per file: `seen`, the times an isolation re-run passed it (PR and `main`
 * runs mixed), and `mainSeen`, the named tests a green `main` verify THIS machine ran saw fail
 * in a lane and pass alone by name (spec local-verify-import-related-rerun.md): one entry per
 * test with its newest time, kept 7 days, at most 40 per file. `mainSeenCut` is when a name was
 * last dropped by that cap or the length bound. `mainSeen` is the ONLY evidence the
 * import-related re-run uses; `seen` and `greenMain.notClean` never are.
 */
interface FlakyHistory {
  v: 1;
  files: Record<string, { seen: string[]; escalatedAt: string | null; mainSeen?: FlakyOnMainTest[]; mainSeenCut?: string }>;
  greenMain: { headSha: string; finishedAt: string; notClean: string[]; origin?: 'local' } | null;
  named?: NamedFlakeHistory[];
  equalTreeRetryHistory?: EqualTreeRetryHistory;
  unreadable?: true;
}

/** The identity the retry evidence was written under; older files carry it on a full-evidence anchor. */
function retryHistoryProof(h: EqualTreeRetryHistory): EqualTreeRetryProof | null {
  if (h.proof) return h.proof;
  const a = h.anchor;
  return a?.fullEvidence === true && typeof a.machineId === 'string' && typeof a.verifierVersion === 'string'
    && typeof a.policyHash === 'string' && typeof a.nodeVersion === 'string'
    ? { machineId: a.machineId, verifierVersion: a.verifierVersion, policyHash: a.policyHash, nodeVersion: a.nodeVersion } : null;
}

function validEqualTreeRetryHistory(value: unknown): value is EqualTreeRetryHistory {
  if (!value || typeof value !== 'object') return false;
  const h = value as Partial<EqualTreeRetryHistory>;
  const a = h.anchor as Partial<NonNullable<PeerTrustState['anchor']>> | null | undefined;
  const holding = h.holding as Partial<NonNullable<PeerTrustState['holding']>> | null | undefined;
  const clean = h.cleanMain as { headSha?: unknown; finishedAt?: unknown } | null | undefined;
  const validAnchor = a === null || (!!a && a.fullEvidence === true && typeof a.head === 'string' && isValidSha(a.head)
    && typeof a.finishedAt === 'string' && Number.isFinite(Date.parse(a.finishedAt))
    && typeof a.machineId === 'string' && typeof a.verifierVersion === 'string'
    && typeof a.policyHash === 'string' && typeof a.nodeVersion === 'string');
  const validHolding = holding === null || (!!holding && (holding.holder === null || typeof holding.holder === 'string')
    && (holding.epoch === null || (typeof holding.epoch === 'number' && Number.isSafeInteger(holding.epoch)))
    && (holding.since === undefined || holding.since === null || (typeof holding.since === 'number' && Number.isSafeInteger(holding.since))));
  return h.v === 1 && typeof h.known === 'boolean' && Array.isArray(h.files) && h.files.length <= 5000
    && h.files.every((row) => !!row && typeof row.file === 'string' && row.file.length > 0
      && typeof row.seenAt === 'number' && Number.isFinite(row.seenAt))
    && (clean === null || (!!clean && typeof clean.headSha === 'string' && isValidSha(clean.headSha)
      && typeof clean.finishedAt === 'string' && Number.isFinite(Date.parse(clean.finishedAt))))
    && validAnchor && validHolding
    && (h.proof === undefined || h.proof === null || (!!h.proof && typeof h.proof.machineId === 'string'
      && typeof h.proof.verifierVersion === 'string' && typeof h.proof.policyHash === 'string'
      && typeof h.proof.nodeVersion === 'string'))
    && typeof h.writtenAt === 'string' && Number.isFinite(Date.parse(h.writtenAt));
}

/**
 * A file re-run-passed ≥ 3 times within 7 days opens a NEW episode of its flaky item (with the
 * count); at most one escalation per 7-day window per file. Pure (convergence model input).
 */
export function decideFlakyEscalation(
  h: { seen: readonly string[]; escalatedAt: string | null },
  now: number,
  limits: { count: number; windowMs: number } = FLAKY_REPEAT,
): { escalate: boolean; count: number } {
  const count = h.seen.filter((iso) => now - Date.parse(iso) <= limits.windowMs).length;
  const recent = h.escalatedAt !== null && now - Date.parse(h.escalatedAt) < limits.windowMs;
  return { escalate: count >= limits.count && !recent, count };
}

/**
 * A red PR run's reasons and failed files for the signed peer answer. Every text field is masked
 * (credentials, key blocks) before it is cut and before it leaves this machine: reasons and the lane
 * are masked then cut; messages go through maskedFailureText; a file name the masking would change is
 * dropped whole (as failureEvidence drops such labels), since a changed path names no file. At most
 * the main-run limits of entries are kept and masked; invalid entries are still scanned and skipped,
 * so the work on a malformed list is not constant. parsePeerMainRun then shape-checks and bounds the
 * result exactly as for a `main` run. Pure.
 */
export function maskedPeerPrRun(r: { reasons?: unknown; failures?: unknown }): PeerMainRun | undefined {
  const reasons = (Array.isArray(r.reasons) ? r.reasons : [])
    .filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, PEER_PR_RUN_LIMITS.reasons)
    .map((x) => maskedLabel(x, PEER_PR_RUN_LIMITS.reasonChars));
  const failures: FailureDetail[] = [];
  for (const x of Array.isArray(r.failures) ? r.failures : []) {
    if (failures.length >= PEER_PR_RUN_LIMITS.failures) break;
    const f = x as Partial<FailureDetail> | null;
    if (!f || typeof f !== 'object' || typeof f.file !== 'string' || f.file.length === 0 || f.file.length > PEER_PR_RUN_LIMITS.fileChars) continue;
    if (maskedLabel(f.file, PEER_PR_RUN_LIMITS.fileChars) !== f.file) continue;
    failures.push({
      file: f.file,
      lane: typeof f.lane === 'string' ? maskedLabel(f.lane, 100) : '',
      failed: typeof f.failed === 'number' && Number.isSafeInteger(f.failed) && f.failed >= 0 ? f.failed : 0,
      message: typeof f.message === 'string' ? maskedFailureText(f.message, 'head') : '',
      ...(typeof f.rerunMessage === 'string' ? { rerunMessage: maskedFailureText(f.rerunMessage, 'tail') } : {}),
    });
  }
  return parsePeerMainRun({ reasons, failures });
}

/** The same bounds as parsePeerMainRun (peer.ts PEER_MAIN_RUN_LIMITS), applied before masking. */
const PEER_PR_RUN_LIMITS = Object.freeze({ reasons: 50, reasonChars: 500, failures: 30, fileChars: 300 });

/** The bounded `run-detail` audit/signal payload for a finished verify (PR or `main`). */
/**
 * `finishedAt` (with the head: the identity of one verify, so a replica of the same verify is
 * counted once) and `runLog` (the run's log file on the machine that ran it: the pointer to the
 * full failure output) ride on every line. A PR run under the import-related rule also carries
 * the import-related files that got no re-run, each list at most 10 entries with its true count.
 */
export function runDetail(record: LocalVerifyRecord, run?: { reasons?: string[]; failures?: FailureDetail[]; runLog?: string; isolationRefusals?: IsolationRefusals }): Record<string, unknown> {
  return {
    ...(record.kind === 'main' ? { kind: 'main' } : { pr: record.pr }),
    headSha: record.headSha,
    outcome: record.outcome,
    finishedAt: record.finishedAt,
    ...(typeof run?.runLog === 'string' && run.runLog ? { runLog: run.runLog } : {}),
    ...(record.errorStep ? { errorStep: record.errorStep } : {}),
    reasons: (run?.reasons ?? []).slice(0, 40),
    failures: (run?.failures ?? []).slice(0, 30),
    ...(record.flakyRetried ? { flakyRetried: record.flakyRetried } : {}),
    // A flat marker of a PR line that carries an import-related clear (the ladder's evidence reader matches flat fields only).
    ...(record.kind !== 'main' && record.flakyRetried?.some((f) => f.importRelated === true) ? { importRelatedClear: true } : {}),
    ...(record.kind === 'main' ? {} : refusalFields(run?.isolationRefusals)),
  };
}

/** The refusal lists of a run result, re-bounded here (the result is a file a run child wrote). Pure. */
function refusalFields(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const x = v as Record<string, unknown>;
  const cap = IMPORT_RELATED_RERUN.auditRefusals;
  const out: Record<string, unknown> = {};
  for (const key of ['noMainEvidence', 'noMainEvidenceForTest', 'importRelatedRefused'] as const) {
    const list = (Array.isArray(x[key]) ? x[key] as unknown[] : []).filter((e): e is Record<string, unknown> => !!e && typeof e === 'object' && typeof (e as { file?: unknown }).file === 'string');
    const count = x[`${key}Count`];
    out[key] = list.slice(0, cap).map((e) => ({
      file: (e.file as string).slice(0, 300),
      ...(typeof e.reason === 'string' ? { reason: e.reason.slice(0, 40) } : {}),
      ...(typeof e.test === 'string' ? { test: e.test.slice(0, IMPORT_RELATED_RERUN.nameChars) } : {}),
      ...(e.namesCut === true ? { namesCut: true } : {}),
    }));
    out[`${key}Count`] = typeof count === 'number' && Number.isSafeInteger(count) && count >= list.length ? count : list.length;
  }
  return out;
}

/** A stored main-evidence entry that can be offered: every field present and inside its bound. Pure. */
function usableMainSeen(e: unknown): e is FlakyOnMainTest {
  const x = e as Partial<FlakyOnMainTest> | null;
  return !!x && typeof x === 'object' && typeof x.test === 'string' && x.test.length >= 1 && x.test.length <= IMPORT_RELATED_RERUN.nameChars
    && typeof x.at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(x.at) && !Number.isNaN(Date.parse(x.at))
    && typeof x.line === 'string' && x.line.length <= IMPORT_RELATED_RERUN.lineChars
    && typeof x.setHash === 'string' && /^[0-9a-f]{64}$/.test(x.setHash) && typeof x.runLog === 'string' && /^[0-9a-f]{0,64}(\.log)?$/.test(x.runLog);
}

// ── Eligibility ────────────────────────────────────────────────────────

export interface PrView {
  isDraft?: boolean;
  author: { login: string } | null;
  isCrossRepository: boolean;
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  baseRefOid: string;
  /** GitHub's mergeability for this exact base; absent/UNKNOWN is not a conflict. */
  mergeable?: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN' | null;
  /** Title + body + changed files (gh `--json title,body,files`; files = the first 100). Absent on older seams ⇒ unknown. */
  title?: string | null;
  body?: string | null;
  files?: ReadonlyArray<{ path: string }> | null;
  /** The PR's labels (gh `--json labels`). Absent ⇒ none: ordinary priority. */
  labels?: ReadonlyArray<{ name: string }> | null;
}

/**
 * Queue priority levels (higher starts first; FIFO within a level). The `main` health
 * verify stays on top; a PR labelled `merge-throughput` (work that safely raises merge
 * throughput) runs ahead of ordinary PRs. While the main-red hold is active only repair
 * candidates may start at all, so a labelled PR never runs ahead of the PR fixing a red
 * `main` unless it is itself such a repair.
 */
export const MERGE_THROUGHPUT_LABEL = 'merge-throughput';
/** The ONE attention item for the "main is red" condition (stable id: a newer red head refreshes the same row; green closes it). */
export const MAIN_RED_HOLD_SIGNAL_KEY = 'local-verify:main-red-hold';
export const QUEUE_PRIORITY = Object.freeze({ main: MAIN_VERIFY_LIMITS.priority, mergeThroughput: 10, ordinary: 0 });
/**
 * The bound on the label: an ordinary PR that has waited this long (update pauses excluded)
 * is ranked at the throughput level too, so no labelled PR queued after it can pass it. Half
 * of `starvedAfterMs` (3 h), and the starved alarm is unchanged.
 */
export const THROUGHPUT_AGING_MS = 90 * 60_000;
/**
 * Change-caused marks: a key read this recently is not read again by the takeover pass (the boot
 * restore has just read it), and the pass reads a few keys at a time.
 */
export const CHANGE_CAUSED_MARKS = { readsAtOnce: 4 } as const;

const MAX_QUEUE_CAP = 30;

/** The queue cap an entry of this priority is admitted under: labelled throughput work gets a bounded overflow. */
export function capFor(priority: number, queueCap: number = LOCAL_VERIFY_LIMITS.queueCap): number {
  return priority === QUEUE_PRIORITY.mergeThroughput
    ? queueCap + LOCAL_VERIFY_LIMITS.throughputOverflow
    : queueCap;
}

/** The stored priority for a PR entry, from its labels. */
export function prPriority(view: Pick<PrView, 'labels'> | null | undefined): number {
  const labels = view?.labels;
  return Array.isArray(labels) && labels.some((l) => !!l && l.name === MERGE_THROUGHPUT_LABEL) ? QUEUE_PRIORITY.mergeThroughput : QUEUE_PRIORITY.ordinary;
}

/**
 * The priority the queue is sorted by: stored priority, raised to the throughput level once an
 * ordinary PR has aged. The wait counts from its first queue-full refusal when it had one, so a
 * PR that already waited outside the queue is not made to wait the window again inside it. Pure.
 */
export function effectivePriority(e: { priority: number; kind?: 'main'; firstQueuedAt: number; firstRefusedAt?: number; pausedMs?: number }, now: number, agingMs: number = THROUGHPUT_AGING_MS): number {
  if (e.kind === 'main') return e.priority;
  const since = e.firstRefusedAt !== undefined ? Math.min(e.firstRefusedAt, e.firstQueuedAt) : e.firstQueuedAt;
  const waited = now - since - (e.pausedMs ?? 0);
  return waited >= agingMs ? Math.max(e.priority, QUEUE_PRIORITY.mergeThroughput) : e.priority;
}

export function checkEligibility(
  v: PrView,
  logins: { expectedGhLogin: string; operatorGhLogin?: string | null },
): { eligible: true } | { eligible: false; reason: 'untrusted-head' } {
  // One implementation: safe-merge, the watcher and the verifier share isMergeEligible.
  return isMergeEligible(v, logins) ? { eligible: true } : { eligible: false, reason: 'untrusted-head' };
}

// ── Seams / config ─────────────────────────────────────────────────────

export interface ChildHandle {
  pid: number;
  renewTrial?: (hostMonotonicExpiryMs: number) => void;
  cancelTrial?: (reason: string) => void;
  exited: Promise<{ status: number | null; signal: string | null }>;
}

import { localDigest, signLocalExit, verifyLocalExit, signLocalReceipt, verifyLocalReceipt } from './orderedLocal.js';
import { trainPeerReady, ordinaryTrainEntry, trainPolicy, validPair, validOrdered } from './trainDispatch.js';
import { sendToDegradationReporter, sameTrainPlan, type TrainPlan, type TrainSnapshot } from './trainPrefix.js';
import { ChangeCausedMarkCache, evidenceHash, markBody, markKey, readMark, type FailureMarkSeams, type MarkKey } from './changeCausedMarks.js';

export interface LocalVerifyServiceSeams {
  /** Private validation harness only. There is no settings or route binding. */
  orderedTrial?: OrderedTrial;
  proveIndependent?(parent: string, child: string): Promise<boolean>;
  predictTrain?(snapshot: TrainSnapshot, isCurrent: () => boolean): Promise<TrainPlan | null>;
  /** Coordinator only. A declined local start leaves peer dispatch independent. */
  localStartDisk?: { minimumKiB: number; availableKiB: () => number };
  /**
   * The CURRENT head of a base branch (`gh api repos/{repo}/branches/{b}`), or null on
   * read failure. A PR's `baseRefOid` is the base as of the PR's last update, which
   * can be days stale; a verify must test the merge with today's base. Absent ⇒ the
   * PR view's `baseRefOid` is used (test seams only).
   */
  baseHead?(baseRefName: string): Promise<string | null>;
  /** GitHub's computed potential merge commit, with its exact base/head parents and prospective tree. */
  prospectiveMergeTree?(pr: number): Promise<{ state: string; baseRefName: string; baseSha: string; headSha: string; mergeable: string; commitSha: string; parents: string[]; tree: string } | null>;
  /** `gh pr view <pr> --json author,isCrossRepository,headRefName,headRefOid,baseRefName,baseRefOid`; null on read failure. */
  prView(pr: number): Promise<PrView | null>;
  /** true/false, or null when it cannot be read (the entry is then kept out of the index but not deleted). */
  isPrOpen(pr: number): Promise<boolean | null>;
  /** Change-caused failure marks on GitHub (docs/specs/local-verify-change-caused-failure-mark.md). Absent ⇒ the feature is off. */
  failureMarks?: FailureMarkSeams;
  /**
   * Every open PR in one read, or null when a complete list cannot be read (including a list
   * that may be cut short). Lets boot avoid one network call per journal PR. Absent or null ⇒
   * the per-PR `isPrOpen` path is used.
   */
  listOpenPrs?(): Promise<ReadonlySet<number> | null>;
  /** Spawn the run child DETACHED (its own process group); stdio to `logFile`. */
  spawnRun(a: { command: string; args: string[]; env: NodeJS.ProcessEnv; logFile: string }): ChildHandle;
  isGroupAlive(pgid: number): boolean;
  /** Unlike the observational holder list, an unreadable semaphore refuses release. */
  orderedSlotVacant?():boolean;
  /**
   * Is this one process alive? `false` only on a definite "no such process"; a process that
   * exists but cannot be signalled is alive. Optional: without it, an adopted run whose leader
   * died is noticed by its other signs only (see checkAdoptedRun()).
   */
  isPidAlive?(pid: number): boolean;
  killGroup(pgid: number, signal: 'SIGTERM' | 'SIGKILL'): void;
  /** The live process's argv, or null if it cannot be read. */
  readProcessArgs(pid: number, expectedPgid?: number): Promise<string | null>;
  /** Live full-suite holders of the host test-runner bound. */
  foreignSuiteHolders(): Array<{ pid: number }>;
  /** Host suite cap; unknown capacity leaves spare-slot policy unchanged. */
  suiteCapacity?(): number;
  /** Publish/clear the merge-gate's short host-wide claim for the next suite slot. */
  setSuitePriority?(active: boolean): void;
  onStarved?(info: { pr: number; headSha: string; waitedMs: number; interruptions?: number; reason?: 'waited' | 'interrupted' }): void;
  /** Called by the completion path after a record is journaled (status projection plugs in here later). */
  onRecord?(record: LocalVerifyRecord): void;
  /**
   * A degradation the run child carried in its result (disk-steward §5: an unreadable
   * kept-failed.json). The real seam hands it to this server's DegradationReporter, the
   * one that reaches /health; the child never writes the server's file itself.
   */
  onDegradation?(event: RunDegradation): void;
  /** `git merge-base --is-ancestor` through the verifier's git funnel; null = undecidable (main health stays unhealthy). */
  isAncestor?(ancestor: string, descendant: string): Promise<boolean | null>;
  /** Exact remote commit comparison for a green received without local history. */
  compareMainHeads?(previous: string, head: string): Promise<boolean | null>;
  /** Synchronous hook after every main-health state change (event-driven withdrawal). */
  onMainHealthChange?(snap: MainHealthSnapshot, prev: MainHealthSnapshot): void;
  /** The AutoUpdater state rule (b) needs (narrow seam; absent or null ⇒ never pauses). */
  updatePending?(): UpdatePendingState | null;
  /**
   * The verifier version as the files ON DISK compute it right now (what a run child spawned
   * now would see). Absent or null ⇒ unknown: the pre-start check never holds, the child's own
   * check still refuses a changed verifier.
   */
  installedVerifierVersion?(): string | null;
  /**
   * Plain words when THIS machine is short of memory over its last samples (the load
   * sampler's memory row), else null. Absent or null ⇒ never held for memory.
   */
  selfMemoryPressure?(): string | null;
  peerSlotCapacity?(occupied: 0 | 1): boolean;
  peerSlotMemory?(): Promise<number | null>;
  /** End leftover test processes under the given prefixes (leftoverReaper.ts). Absent ⇒ no sweep. */
  reapLeftovers?(prefixes: LeftoverPrefix[], opts?: ReapOptions): Promise<ReapResult>;
  /** The run temp root (`/tmp` real path on POSIX). Absent ⇒ only the agent's run worktrees are swept. */
  tempRoot?(): string;
  /** Deduped attention signal (`local-verify:main-red`, `local-verify:main-unverified`, `local-verify:flaky:<file>`). */
  signal?(key: string, detail: Record<string, unknown>): void;
  /** Close a deduped attention item whose condition ended (the main-red hold item, on green). */
  clearSignal?(key: string, resolution: string): void;
  /** A `main` head's subject and parents (release collapse); null when unreadable (verify as usual). */
  commitInfo?(sha: string, observation?: import('./mainCommitRead.js').MainCommitObservation): Promise<CommitInfo | null>;
  releasePreviewDelta?(before: string, after: string): Promise<string | null>;
  /**
   * The local release proof (releaseLocalProof.computeReleaseProof): the tested merge and the
   * prospective merge on live main, recomputed from exact commits in an isolated scratch repository,
   * and the release delta between them. Absent ⇒ only GitHub's own preview can credit a release.
   */
  /** `releases` (oldest first) asks for the chain proof across several certified releases (releaseChain.ts). */
  releaseProof?(input: { testedBase: string; mainSha: string; headSha: string; releases?: ReadonlyArray<{ sha: string; parent: string }> }): Promise<ReleaseProofResult>;
  mergedPr?(pr: number, sha: string, headSha: string): Promise<boolean>;
  /** Dependency clearance only. The pinned PR landed at main or a proven ancestor of main. */
  mergedPrOnMain?(pr: number, main: string, headSha: string): Promise<boolean>;
  /**
   * The independent, read-only prospective merge of exact `mainSha` (first) and `headSha`
   * (second) in an isolated scratch repository (stalePreviewProof.computeIndependentMerge).
   * Absent ⇒ a stale preview is never proved (the ordinary bounded wait applies).
   */
  independentMergeTree?(input: { mainSha: string; headSha: string; ancestorSha: string }): Promise<IndependentMergeResult>;
  squashLanding?(sha: string): Promise<{ pr: number; headSha: string } | null>;
  squashAuditInputsUnchanged?(baseSha: string, landedSha: string): Promise<boolean>;
  readMainForDispatch?(): Promise<string | null>;
  firstPartHistory?(green: string, red: string): Promise<Array<{ head: string; message: string }> | null>;
  /**
   * Planned gaps (PlannedGapStore.isAdmissionBlocked, binding gaps read fresh from disk): asked
   * before a queued run starts on this machine and before one is reserved for a peer. Absent ⇒
   * no gap holds anything.
   */
  plannedGapAdmission?(q: AdmissionQuery): AdmissionDecision;
  /**
   * The id planned gaps name this machine by, read live (localVerifyMachineId: the identity's id,
   * else `m_host_<hostname>`), the same accessor the planned-gaps route and booking script use.
   * Absent or throwing ⇒ `cfg.machineId`.
   */
  plannedGapSelfMachineId?(): string;
  now?(): number;
  setTimer?(fn: () => void, ms: number): void;
  /** The draw that assigns a pull request to the first-part trial's `with` or `without` (0..1). Absent ⇒ Math.random. */
  random?(): number;
}

export interface LocalVerifyServiceConfig {
  repo: string;
  /** The agent's `.instar` directory; state/ and logs/ live under it. */
  stateDir: string;
  agentHome: string;
  expectedGhLogin: string;
  operatorGhLogin?: string | null;
  /**
   * `monitoring.localVerify.operatorGhLogin`, read live. When set it wins over the boot-time
   * `operatorGhLogin`, so changing the trusted operator login needs no server restart (a
   * hand-written restart on 2026-11-16 took the M5 offline for 2m43s to apply it).
   */
  liveOperatorGhLogin?: () => string | null;
  verifierVersion: string;
  /** Defaults to computePolicyHash(). */
  policyHash?: string;
  nodePath: string;
  /** Absolute path of the installed runVerifyMain.js. */
  mainEntry: string;
  /** Prefix the child with `nice -n 10` (default true). */
  nice?: boolean;
  remoteUrl: string;
  machineId: string;
  nodeVersion: string;
  protectedList: readonly string[];
  extraHarnessGlobs?: readonly string[];
  baseEnv: Record<string, string>;
  /**
   * A peer-only service (spec local-verify-capacity.md Part D): built on a machine with no
   * instar source checkout so it can run verifies a coordinator hands it. It refuses every
   * coordinator role: no requests, no queue, no merge line, no `main` verifies.
   */
  peerOnly?: boolean;
  peerSlots?: 2;
}

export interface QueueEntry {
  id: string;
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  /** Set only by the automatic merge watcher, whose candidates can be rediscovered after lease movement. */
  preflightRediscoverable?: boolean;
  /** This attempt consumes the durable full-suite replay, never a new preflight. */
  preflightReplay?: boolean;
  /** A contained preflight infrastructure error retries in a fresh tree without another preflight. */
  preflightBypassRetry?: true;
  /** A contained rule-tests infrastructure error retries without the rule-tests step. Kept apart from
   * preflightBypassRetry so one step's error never turns the other step off. */
  ruleTestsBypassRetry?: true;
  /** First time this (pr, head) was queued; capacity waits never reset it. */
  firstQueuedAt: number;
  /** First coordinator observation of this exact PR head on GitHub (Unix milliseconds). */
  firstObservedAt?: number;
  /** When the PR was first refused for a full queue before this entry was admitted (fb-7fde7f49-8ee). Absent = never refused. */
  firstRefusedAt?: number;
  attempts: number;
  errorRetries: number;
  starvedRaised: boolean;
  /** Higher runs first; the `main` verify uses MAIN_VERIFY_LIMITS.priority. */
  priority: number;
  /** 'main' for a post-merge verify of `main` (pr 0, head == base). */
  kind?: 'main';
  /** Not started before this time (backoff of a `main` error re-run). */
  notBefore?: number;
  /**
   * A `main` entry that must run in full: an explicit rerun (`enqueueMain(…, 'rerun')`: a red-main
   * second strike, a re-arm, a failed retry-history write) or a deliberate full check queued as
   * `head-changed` (a shared failure, a local corroboration). `enqueueMain` carries the mark across
   * coalescing and replacement. It never takes equal-tree credit when it is retargeted at start.
   * In memory only: a persisted `main` entry is peer-reserved and never retargeted.
   */
  explicitRerun?: true;
  /** A local diagnostic pending before a possible full main rerun. Never sent to peers. */
  mainFailureFiles?: string[];
  /** Time spent paused for a pending update; subtracted from the starved clock. */
  pausedMs?: number;
  /** When `baseSha` was last read from the base branch (request, in-place update or pre-start refresh). */
  baseResolvedAt?: number;
  /**
   * Runs of this (pr, head) a server stop killed before they finished. Each one is also an
   * attempt (`attempts` is not rolled back), and INTERRUPTION_LIMITS.starvedAfter of them
   * raise the starved signal without waiting for the clock.
   */
  interruptions?: number;
  /** Set when a server stop killed this entry's run: it starts ahead of a `main` verify next (cleared at start). */
  resumeFirst?: true;
  /** Repo-relative files the PR changes (from the PR view; null = unreadable). In memory only: a restore re-reads the view. */
  files?: string[] | null;
  /** The PR's title + body, lowercased and bounded, for the main-red repair match. In memory only. */
  text?: string;
  /** Coordinator: reserved for one peer attempt (spec local-verify-capacity.md Part D). Persisted. */
  remote?: RemoteMarker;
  /** Coordinator: remote attempts spent on this entry (bounded by PEER_LIMITS.maxAttemptsPerEntry). Persisted. */
  remoteAttempts?: number;
  /** Coordinator: this entry already had its one `lease-changed:verifier` refund (local-verify-peer-works-through-restart C.4). Persisted. */
  peerRefunded?: true;
  /** Peer: the coordinator's attempt this run answers. Never persisted in the queue (the peer keeps its own attempt file). */
  peerSlotId?: 0 | 1;
  peerAttempt?: { id: string; coordinatorMachineId: string; leaseEpoch: number | null };
  /** Peer: the coordinator's isolation input for this run (its last green `main`, and its switch and list of main-flaky tests). */
  smallPeerTrial?: SmallPeerTrialPolicy;
  peerIsolation?: IsolationInput;
  /** Peer side, a `main` verify: the coordinator asked for the per-file counts with the record. */
  peerFileCounts?: true;
  peerConfirmationFull?: true;
  /** Peer: the coordinator's likely-failing list in use and the change's previous failures (spec local-verify-likely-failing-first.md B). */
  peerLikelyFailing?: LikelyFailingWire;
  /** Peer: the coordinator's assignment of this pull request for the first-part trial. */
  peerFirstPartGroup?: FirstPartGroup;
  /** Peer: the deadline scale the coordinator sent (CMT-2085 D1), in (1, 2]; absent = 1. In memory only (the attempt file keeps it). */
  peerDeadlineScale?: number;
  /**
   * Coordinator, stacked start: this entry verifies the dependent on top of ONE base PR. `baseSha`
   * is then the pinned base PR head (never refreshed to main), and the pins are re-read at start.
   * Persisted, so a restart keeps the binding of the exact attempt. Its result never enters
   * complete() directly: it goes to the provisional store until the base merge is proven.
   */
  stack?: QueueStack;
}

/** The pins of a stacked entry (see QueueEntry.stack). */
export interface QueueStack { parentAttemptId?: string; train?: TrainPlan; basePr: number; baseHeadSha: string; observedMainSha: string }

function validParentAttempt(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[a-f0-9]{16}|[a-f0-9]{32})$/.test(value);
}

function isQueueStack(v: unknown, headSha: string, baseSha: string, pr: number): v is QueueStack {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const s = v as Record<string, unknown>;
  return Object.keys(s).every(k => ['basePr','baseHeadSha','observedMainSha','train','parentAttemptId'].includes(k))
    && (s.parentAttemptId === undefined || validParentAttempt(s.parentAttemptId))
    && (s.train === undefined || (s.parentAttemptId !== undefined && validOrdered(s.train, s.basePr as number, baseSha, pr, headSha, s.observedMainSha as string))) && isValidPr(s.basePr as number) && s.basePr !== pr
    && isValidSha(s.baseHeadSha) && s.baseHeadSha === baseSha && isValidSha(s.observedMainSha) && headSha !== baseSha;
}

export { MAIN_VERIFY_LIMITS };

// ---- the merge line (CMT-980) ----

/** Bounds of the merge line: the hand-off hold and the pre-start base refresh. */
export const MERGE_LINE = Object.freeze({
  /** The queue is held for a merge hand-off at most this long (the watcher's 25-min sync merge + margin). */
  handoffMaxMs: 30 * 60_000,
  /** An entry whose base was resolved this long ago re-reads the base head before it starts. */
  baseRefreshAfterMs: 5 * 60_000,
});

/**
 * A release commit reaches main inside most full runs, sometimes seconds before the pass. GitHub may not yet
 * serve its trees, or not yet say whether the PR still merges, and the pass was then dropped for a whole new
 * run (#4853, 20 Dec). Such a refusal is checked again after these waits, from a fresh read of main, while the
 * hand-off keeps its hold. No wait starts once the hand-off is older than `maxMs`.
 */
export const RELEASE_RECHECK = Object.freeze({ waitsMs: Object.freeze([3_000, 7_000, 15_000, 25_000]) as readonly number[], maxMs: 60_000 });

/** What the service hands the watcher for a green PR record. */
export interface MergeHandoffContext {
  /** Whether the record's base is the `main` head the reconcile loop last observed; null when unknown or not a `main` PR. */
  baseIsCurrentMain: boolean | null;
  currentMainHead: string | null;
  /** Freshly read main base pinned for an ordinary current-base hand-off. */
  expectedBaseSha?: string;
  /** Present only when a fresh potential merge commit proved a stacked run yields this exact tree. */
  stackedTreeProof?: { expectedBaseSha: string; testedBaseSha: string; testedTree: string; prospectiveTree: string; potentialMergeCommitSha: string };
}

export type MergeHandoffResult = { acted: boolean; reason: string; detail?: string };

/** The late-bound merge watcher: one attempt for exactly this (pr, head), through every existing gate. */
export type MergeHandoff = (record: LocalVerifyRecord, ctx: MergeHandoffContext) => Promise<MergeHandoffResult>;

interface StackedMergeCandidate {
  pairChildAttempt?: string;
  pr: number;
  headSha: string;
  recordBaseSha: string;
  testedTree: string;
  testedBaseTree: string;
  expectedBaseSha: string;
  expectedBaseTree?: string;
  potentialMergeCommitSha: string;
  preparedAt: number;
  generation: number;
  leaseEpoch: number | null;
  leaseHolder: string | null;
  /** Present only when GitHub's preview was stale and the independent merge proved the tree (stalePreviewProof.ts). */
  stalePreview?: StalePreviewEvidence;
  /**
   * Present only when certified releases followed the base's landing (the release bridge, Chief 884b32ec): the
   * merge on live main is then this tree, which differs from `testedTree` by exactly the releases' change.
   */
  releaseBridge?: { landing: string; prospectiveTree: string; releases: Array<{ sha: string; delta: string }> };
}

/**
 * The evidence behind ONE stale-preview decision: what GitHub showed (stale) and what the
 * independent calculation found (fresh), kept apart so the old preview is never described as current.
 */
interface StalePreviewEvidence {
  basePr: number;
  baseHeadSha: string;
  observedMainSha: string;
  baseVerifiedTree: string;
  stale: { previewCommitSha: string; previewFirstParent: string; previewTree: string; prBaseRefOid: string };
  fresh: { liveMain: string; mainParents: string[]; mainTree: string; computedTree: string; mergeBase: string; gitMs: number; usedAlternates: boolean };
  path: 'stack' | 'reoffer';
  provenAt: string;
}

type StalePreviewOutcome =
  | { kind: 'not-applicable' }
  | { kind: 'proven'; evidence: StalePreviewEvidence }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'differs'; reason: string };

/**
 * Stacked start (POST /local-verify `stackOnPr`): a dependent PR verified while its ONE base PR
 * is still being verified on another lane. Both heads are pinned here and never follow a push.
 * Durable (stacked-intents.json) so a restart can neither lose nor promote a provisional green.
 */
interface StackIntent { retirementReason?: 'parent-failed' | 'parent-attempt-mismatch' | 'train-lease-changed'; parentAttemptId?: string; train?: TrainPlan; pr: number; headSha: string; basePr: number; baseHeadSha: string; observedMainSha: string; at: number; baseGreen?: StackBaseGreen }
/** Stacked start: an ordinary verify still owed to a dependent whose stack ended. Durable (stacked-intents.json `owed`) and retried until it is accepted or the PR can no longer be verified. */
interface StackFallbackOwed { queueAge?: StackQueueAge; pr: number; headSha: string; reason: string; since: number; tries: number; nextAt: number; busy?: boolean; settlementPending?: boolean }
/** Answers that end an owed fallback without a queue entry: nothing a retry could change (a hold notes the request for its release; a new push is requested by the watcher). */
const STACK_FALLBACK_FINAL: ReadonlySet<string> = new Set(['pr-closed', 'untrusted-head', 'held', 'merge-conflict', 'invalid-pr', 'peer-only']);

/**
 * The base PR's exact green at its pinned head, copied onto the durable intent the moment it is
 * recorded (or seen in the index). rebuildIndex leaves out merged PRs, so after a restart between
 * the base's merge and the dependent's promotion the index no longer has it; this retained copy
 * does. It is used only while its verifier version and policy are still the current ones.
 */
interface StackBaseGreen { attemptId: string | null; testedBaseSha: string; mergeTree: string; verifierVersion: string; policyHash: string; finishedAt: string }

function isStackBaseGreen(v: unknown): v is StackBaseGreen {
  const g = v as Partial<StackBaseGreen> | null;
  return !!g && typeof g === 'object' && (g.attemptId === null || (typeof g.attemptId === 'string' && /^[0-9a-f]{32}$/.test(g.attemptId)))
    && isValidSha(g.testedBaseSha) && isValidSha(g.mergeTree) && typeof g.verifierVersion === 'string' && typeof g.policyHash === 'string'
    && typeof g.finishedAt === 'string';
}

/**
 * A stacked entry's pins (re-checked by checkStackPinsAtStart, which stamps baseResolvedAt) are good
 * for this long before a local start or a peer send; older, they are re-read first.
 */
const STACK_PIN_CHECK_FRESH_MS = 60_000;

/**
 * Coordinator import of a stacked peer answer: the signed request (its digest covers `stackPin`)
 * and the record must be exactly this entry's pinned inputs. null = the answer is for this attempt.
 */
export function stackImportProblem(entry: Pick<QueueEntry, 'headSha' | 'stack'>, m: Pick<RemoteMarker, 'dispatched'>, record: Pick<LocalVerifyRecord, 'baseSha' | 'headSha'>): string | null {
  const s = entry.stack;
  const p = m.dispatched.stackPin;
  if (!s || !p) return 'stack-pin-missing';
  if ((p.train || s.train) && (!p.train || !s.train || !sameTrainPlan(s.train,p.train))) return 'stack-pin-mismatch';
  if (p.basePr !== s.basePr || p.baseHeadSha !== s.baseHeadSha || p.observedMainSha !== s.observedMainSha || p.headSha !== entry.headSha
    || m.dispatched.baseSha !== s.baseHeadSha || m.dispatched.headSha !== entry.headSha) return 'stack-pin-mismatch';
  if (record.headSha !== entry.headSha || record.baseSha !== s.baseHeadSha) return 'stacked-base-not-pinned';
  return null;
}

/**
 * A green dependent record held OUT of complete(): no journal line, no index entry, no execution
 * cache, no onRecord (status) and no merge offer until the exact proof succeeds. DURABLE in its own
 * file (stacked-provisional.json, atomic write), never in journal.jsonl: a restart re-proves it
 * from that file and never indexes it first. A signed peer import keeps the exact `res`/`m` it was
 * verified with, and `record` IS `signedImport.res.record`, so promotion records provenance on the
 * identical bytes.
 */
interface StackProvisional {
  record: LocalVerifyRecord;
  source: 'run' | 'peer';
  signedImport?: { res: Extract<PeerResult, { state: 'done' }>; m: RemoteMarker };
  at: number;
  prospectivePending: number;
  /** In memory only. */
  proving: boolean;
  /** In memory only. */
  lastPending?: string;
  /** In memory only: why the last stale preview could not be proved (the tenth-read fallback names it). */
  lastStaleRefusal?: string;
}

type StackProof =
  | { kind: 'ok'; candidate: StackedMergeCandidate }
  | { kind: 'pending'; reason: string }
  | { kind: 'fail'; reason: string };

/** Bounds of the stacked start. */
export const STACKED_START_LIMITS = Object.freeze({
  /** At most this many open stacks (one per dependent PR; the PR queue cap bounds them too). */
  maxIntents: 10,
  /** A provisional green waiting longer than this for its base to merge falls back to a full run. */
  provisionalMaxMs: 6 * 60 * 60_000,
  /** Ticks a not-yet-computed GitHub prospective merge is waited for before falling back. */
  prospectivePendingMax: 10,
  /** An owed fallback (the ordinary verify after a stack ended) that was refused is asked again after this long, doubling up to fallbackRetryMaxMs. */
  fallbackRetryMs: 30_000,
  fallbackRetryMaxMs: 10 * 60_000,
  /** Stop automatic requests at this bound and leave the row visible for manual recovery. */
  fallbackStuckTries: 10,
  /** At most this many owed fallbacks are kept (one per PR; the oldest is dropped with an audit line). */
  maxFallbackOwed: 50,
});

export function canPlanFollowingEntry(previous: string | undefined, attempt: string): boolean {
  return previous !== attempt;
}

export function matchesMainRetry(headSha: string, pendingHead: string, confirming: boolean): boolean {
  return !confirming || pendingHead === headSha;
}

export function mayMarkSlotForObservation(live: { observationOnly?: boolean } | null | undefined): boolean {
  return !!live && !live.observationOnly;
}

export function nextStackFallbackAttempt(tries: number): number | null {
  return Number.isSafeInteger(tries) && tries >= 0 && tries < STACKED_START_LIMITS.fallbackStuckTries ? tries + 1 : null;
}

interface CurrentMainBaseProof {
  expectedBaseSha: string;
  generation: number;
  leaseEpoch: number | null;
  leaseHolder: string | null;
}

/**
 * Should a PR entry re-read its base head before it starts? Yes when `main` moved
 * after the entry's base was resolved (a merge landed, or the reconcile loop saw a
 * new head), or when the entry has waited `baseRefreshAfterMs` since then, or when the
 * entry was restored after a restart (`baseResolvedAt: 0`): what merged while the server was
 * down is unknown. Pure.
 */
export function decideBaseRefresh(
  entry: { baseRefName: string; firstQueuedAt: number; baseResolvedAt?: number },
  i: { now: number; mainMovedAt: number | null },
  limits: { baseRefreshAfterMs: number } = MERGE_LINE,
): boolean {
  // 0 = restored from the durable queue and not resolved by this process yet: always re-read.
  if (entry.baseResolvedAt === 0) return true;
  const resolvedAt = entry.baseResolvedAt ?? entry.firstQueuedAt;
  if (i.mainMovedAt !== null && entry.baseRefName === 'main' && i.mainMovedAt > resolvedAt) return true;
  return i.now - resolvedAt >= limits.baseRefreshAfterMs;
}

/**
 * Should a finished record be handed to the merge watcher now? Only a green PR
 * record, only with a watcher attached, only while the service runs, and only one
 * hand-off at a time (a second green record while a hold is open is left to the
 * watcher's next tick, never queued behind the hold). Pure.
 */
export function decideMergeHandoff(
  i: { outcome: LocalVerifyRecord['outcome']; kind?: 'main'; wired: boolean; enabled?: boolean; stopped: boolean; holdOpen: boolean },
): { handoff: boolean; skip?: 'not-success' | 'main-record' | 'no-watcher' | 'disabled' | 'stopping' | 'hold-active' } {
  if (!i.wired) return { handoff: false, skip: 'no-watcher' };
  if (i.enabled === false) return { handoff: false, skip: 'disabled' };
  if (i.stopped) return { handoff: false, skip: 'stopping' };
  if (i.kind === 'main') return { handoff: false, skip: 'main-record' };
  if (i.outcome !== 'success') return { handoff: false, skip: 'not-success' };
  if (i.holdOpen) return { handoff: false, skip: 'hold-active' };
  return { handoff: true };
}

// ---- the queue's self-action decisions (pure; the service calls these, and the
//      self-action registry drives the SAME functions under sustained pressure —
//      tests/unit/self-action-convergence.test.ts) ----

export type VerifyRetryAction = 're-run' | 'requeue' | 'stop';

/**
 * What happens to a queue entry after a run ends:
 *   'error'   — re-run at once, at most `errorAutoRetries` times per entry (per (pr, head)),
 *               then stop: the record stays `error` until the head moves or someone asks.
 *   'requeue' — a capacity wait: back to the front of the queue and the attempt is NOT counted.
 */
export function decideVerifyRetry(
  entry: { attempts: number; errorRetries: number },
  outcome: 'error' | 'requeue',
  limits: { errorAutoRetries: number } = LOCAL_VERIFY_LIMITS,
): { action: VerifyRetryAction; attempts: number; errorRetries: number } {
  if (outcome === 'requeue') return { action: 'requeue', attempts: Math.max(0, entry.attempts - 1), errorRetries: entry.errorRetries };
  if (entry.errorRetries < limits.errorAutoRetries) return { action: 're-run', attempts: entry.attempts, errorRetries: entry.errorRetries + 1 };
  return { action: 'stop', attempts: entry.attempts, errorRetries: entry.errorRetries };
}

/** A run a server stop kills: how many of them make an entry starved without waiting for the clock. */
export const INTERRUPTION_LIMITS = Object.freeze({ starvedAfter: 2 });
/**
 * The `restart-interrupted-runs` row. A consumed restart request explains a stop only when it was
 * consumed within two minutes before it: both consumers record the request and then stop the
 * server within seconds, and an older request belongs to an earlier restart.
 */
const RESTART_REQUEST_EXPLAINS_STOP_MS = 2 * 60_000;
const RESTART_INTERRUPTED_MAX_PEER_ATTEMPTS = 20;

/**
 * The starved signal: once per entry, when it has waited (capacity waits included) longer
 * than `starvedAfterMs`, or when server stops have killed its run `starvedAfter` times
 * (each restart puts it back to zero, so waiting alone hides a run that can never finish).
 */
export function decideStarved(
  entry: { firstQueuedAt: number; starvedRaised: boolean; interruptions?: number },
  now: number,
  limits: { starvedAfterMs: number; interruptedStarvedAfter?: number } = { ...LOCAL_VERIFY_LIMITS, interruptedStarvedAfter: INTERRUPTION_LIMITS.starvedAfter },
): { raise: boolean; waitedMs: number; reason: 'waited' | 'interrupted' | null } {
  const waitedMs = now - entry.firstQueuedAt;
  if (entry.starvedRaised) return { raise: false, waitedMs, reason: null };
  if (waitedMs > limits.starvedAfterMs) return { raise: true, waitedMs, reason: 'waited' };
  const after = limits.interruptedStarvedAfter ?? INTERRUPTION_LIMITS.starvedAfter;
  if ((entry.interruptions ?? 0) >= after) return { raise: true, waitedMs, reason: 'interrupted' };
  return { raise: false, waitedMs, reason: null };
}

/**
 * Start admission for the (priority-sorted) queue: a foreign full suite holding the
 * slot is a capacity wait (not an attempt, the entry keeps its place); otherwise the
 * first entry whose backoff has elapsed starts.
 */
export function decideStart(
  i: {
    foreignHolders: number;
    queue: ReadonlyArray<{ notBefore?: number; kind?: 'main'; resumeFirst?: true }>;
    now: number;
    /** The fair-share inputs (absent ⇒ the first ready entry, the pre-fair-share order). */
    fairShare?: FairShareState;
  },
  limits: { mainFairShareMs: number } = { mainFairShareMs: MAIN_FAIR_SHARE_MS },
): { kind: 'capacity-wait' } | { kind: 'idle' } | { kind: 'start'; index: number } {
  if (i.foreignHolders > 0) return { kind: 'capacity-wait' };
  const ready = (e: { notBefore?: number }) => e.notBefore === undefined || e.notBefore <= i.now;
  const first = i.queue.findIndex(ready);
  if (first < 0) return { kind: 'idle' };
  if (!i.fairShare) return { kind: 'start', index: first };
  const fs = i.fairShare;
  // A PR run a server stop killed goes back first (wherever it sits among the ready PRs, with
  // or without a `main` verify waiting): the restart, not the PR, lost its place. Not while
  // `main` is known red (the repair path).
  const resumeIdx = i.queue.findIndex((e) => ready(e) && e.kind !== 'main' && e.resumeFirst);
  if (resumeIdx >= 0 && !fs.mainRed) return { kind: 'start', index: resumeIdx };
  const mainIdx = i.queue.findIndex((e) => ready(e) && e.kind === 'main');
  const prIdx = i.queue.findIndex((e) => ready(e) && e.kind !== 'main');
  if (mainIdx < 0 || prIdx < 0) return { kind: 'start', index: mainIdx < 0 ? prIdx : mainIdx };
  if (fs.localBaselineOverdue) return { kind: 'start', index: mainIdx };
  if (fs.mainHealthy) {
    // Healthy: `main` goes first once its oldest unverified merge is old enough that waiting
    // longer would approach the unverified alarm; until then waiting PRs go first.
    // An UNKNOWN age (a restart or a lease change lost it) is due: the merge may be older than the limit.
    const due = fs.oldestUnverifiedMainUnknown === true
      || (fs.oldestUnverifiedMainAt !== null && i.now - fs.oldestUnverifiedMainAt >= limits.mainFairShareMs);
    return { kind: 'start', index: due ? mainIdx : prIdx };
  }
  // Suspect or red: `main` keeps priority (the repair path), but at most every other start.
  return { kind: 'start', index: fs.lastStartWasMain ? prIdx : mainIdx };
}

/**
 * A record that ran every gating lane in full and passed. A short run (record.shortRun, tests and
 * documents only) is never complete: it ran a selection, so it never stands in for a full run
 * (equal-tree main credit, the red-hold lift, release-preview credit, stacked merges).
 */
function hasCompleteGreenGatingLanes(record: LocalVerifyRecord): boolean {
  if (record.shortRun !== undefined) return false;
  const gates = record.lanes.filter((lane) => lane.gating);
  const required = LANES.filter((lane) => lane.gating);
  return gates.length === required.length
    && required.every(({ name }) => gates.some((lane) => lane.name === name))
    && gates.every((lane) =>
      [lane.files, lane.tests, lane.passed, lane.skipped, lane.todo].every((count) => Number.isSafeInteger(count) && count >= 0)
      && lane.files > 0 && lane.passed > 0 && lane.failed === 0
      && lane.tests === lane.passed + lane.skipped + lane.todo);
}

/** Fair share between `main` and PR verifies (Throughput budget). */
export interface FairShareState {
  mainHealthy: boolean;
  /** `main` is known red (not just unverified or suspect). Absent ⇒ not red. */
  mainRed?: boolean;
  /** When the oldest `main` merge not yet covered by a green verify was first seen; null if none. */
  oldestUnverifiedMainAt: number | null;
  /**
   * That time is unknown (no usable stored value after a restart, or another machine held the
   * lease): treated as due. Absent ⇒ known.
   */
  oldestUnverifiedMainUnknown?: boolean;
  /** The local baseline is due even though the already-green head did not move. */
  localBaselineOverdue?: boolean;
  /** Whether the last verify started was a `main` verify. */
  lastStartWasMain: boolean;
}

/**
 * With `main` healthy, a `main` verify goes ahead of waiting PRs once its oldest unverified
 * merge is this old (so a healthy main never nears the 3 h unverified alarm just by waiting:
 * 90 min + one PR verify + its own verify stays under it); before that, PRs go first.
 */
export const MAIN_FAIR_SHARE_MS = 90 * 60_000;
const MANUAL_MERGE_MAIN_GRACE_MS = 60_000;

export interface InFlightIntent {
  /** A leader exit or escalation consumes the right to signal this slotted group. */
  observationOnly?: true;
  slotId?: 0 | 1;
  attemptId?: string;
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  attemptToken: string;
  startedAt: number;
  pid: number | null;
  pgid: number | null;
}

/** The bounded extra time a run's own input allows it, on top of the ordinary run ceiling. */
function runInputAllowanceMs(input: { preflightMode?: unknown; ruleTestsFirst?: unknown }): number {
  return (input.preflightMode && input.preflightMode !== 'off' ? PREFLIGHT_LIMITS.totalMs : 0)
    + (input.ruleTestsFirst && input.ruleTestsFirst !== 'off' ? RULE_TESTS_LIMITS.totalMs : 0);
}

/** How long past its run ceiling an adopted run is waited on before it is stopped and handled as crashed. */
const ADOPTED_RUN_GRACE_MS = 5 * 60_000;

/** Why a queued PR is not starting yet (GET /local-verify `mainRedHold`, the POST answer's `hold`). */
export interface MainRedHoldInfo {
  reason: 'main-red';
  state: 'main-suspect' | 'main-red';
  redHead: string;
  failingFiles: string[];
  /** PRs admitted as repair candidates (they run first). */
  repairPrs: number[];
  /** PRs waiting for `main` to be green. */
  heldPrs: number[];
  detail: string;
}

export type RequestResult =
  | { ok: true; status: 'queued' | 'already-queued' | 'in-flight'; position?: number; hold?: MainRedHoldInfo; /** Admitted over the cap by an operator front or release. */ operatorOverCap?: true }
  /** A recorded failure also carries its `failureRef` and whether its one explicit rerun is spent (docs/specs/local-verify-recorded-failure-rerun.md). */
  | { ok: true; status: 'recorded'; record: LocalVerifyRecord; failureRef?: string; failureRerun?: 'not-spent' | 'spent' }
  /** Stacked start: a green for this exact head is held provisionally until its base PR's merge is proven. */
  | { ok: true; status: 'stacked-pending' }
  /** `held`: the operator holds this change (queue controls). `overflow-full`: an operator admission found the queue and its overflow full. */
  | { ok: false; waitingRecorded?: false; code: 'invalid-pr' | 'pr-unreadable' | 'pr-closed' | 'untrusted-head' | 'queue-full' | 'pr-invalid-shas' | 'main-unhealthy' | 'stopping' | 'peer-only' | 'held' | 'overflow-full' | 'merge-conflict'
    /** This exact head failed its full run on its own change: never run again; new code is a new key. */
    | 'change-caused-failure'
    /** Stacked start refusals (POST `stackOnPr`): bad pair or second base; a chain; base not running on a lane; base head moved; intent not durable;
     * the dependent is already queued or running as an ordinary verify; the base head does not contain live main. */
    | 'stack-invalid' | 'stack-nested' | 'stack-base-not-active' | 'stack-base-moved' | 'stack-state-unwritable' | 'stack-dependent-active' | 'stack-base-behind-main'
    /** The dependent head does not contain the base head, so its stacked run could never be credited. */
    | 'stack-dependent-not-on-base' | 'stack-dependency-held'
    /** Recorded-failure rerun only (never on an ordinary request): see FailureRerunRefusal. */
    | 'head-moved' | 'failure-not-current' | 'rerun-spent' | 'state-unwritable' | 'lease-lost' };

// ---- change-caused failure marks (docs/specs/local-verify-change-caused-failure-mark.md) ----

export type FailureMarkRefusal = 'disabled' | 'peer-only' | 'stopping' | 'not-lease-holder' | 'lease-lost' | 'wrong-classification'
  | 'pr-unreadable' | 'pr-closed' | 'head-moved' | 'not-own-change' | 'opener-unreadable' | 'no-retained-failure'
  | 'marks-unreadable' | 'mark-unconfirmed' | 'mark-unwritable' | 'identity-unverified' | 'pending-unreadable';

/** `manualHold`: no mark exists for the head; the caller holds it by hand (Turns' hold and the held-on-arrival check). */
export type FailureMarkResult =
  | { ok: true; status: 'marked' | 'already-marked'; pr: number; headSha: string }
  | { ok: false; code: FailureMarkRefusal; manualHold?: true };

// ---- operator queue controls (spec local-verify-queue-controls.md) ----

export type OperatorRefusal = 'disabled' | 'peer-only' | 'stopping' | 'invalid-pr' | 'invalid-time' | 'operator-file-full' | 'state-unwritable';
type RequestRefusal = Extract<RequestResult, { ok: false }>['code'];

export type OperatorHoldResult =
  | { ok: true; pr: number; held: true; alreadyHeld: boolean; /** A verify of this change is running (here or on a peer); it is left alone. */ running: boolean; where?: 'here' | 'peer'; removed: 'queue' | 'waiting-list' | null }
  | { ok: false; code: OperatorRefusal };

export type OperatorReleaseResult =
  | { ok: true; pr: number; released: boolean; placed: 'queue' | 'waiting-list' | 'already-placed' | 'none' | 'pending'; overCap?: true; detail?: string }
  | { ok: false; code: OperatorRefusal | 'not-held' | 'change-caused-failure' };

export type OperatorFrontResult =
  | { ok: true; pr: number; status: 'fronted' | 'admitted' | 'running' | 'held' | 'recorded'; order?: number; overCap?: true; /** Its place among the fronted changes: 1 = the next change to start. */ rank?: number; where?: 'here' | 'peer' }
  | { ok: false; code: OperatorRefusal | RequestRefusal | 'front-limit'; fronted?: Array<{ pr: number; reason: string; by: string; at: string | null }> };

/** POST /local-verify/queue/rerun-failure (docs/specs/local-verify-recorded-failure-rerun.md). */
export type FailureRerunResult =
  | { ok: true; status: 'admitted' | 'already-admitted'; pr: number; headSha: string; failureRef: string; position?: number; admission: FailureRerunRecord }
  /** Identical merge inputs were already verified green: that record answers, and nothing is spent. */
  | { ok: true; status: 'recorded'; pr: number; headSha: string; record: LocalVerifyRecord }
  | { ok: false; code: FailureRerunRefusal | 'already-running'; admission?: FailureRerunRecord };

export type OperatorCancelRunResult =
  | { ok: true; pr: number; headSha: string; attemptRef: string; cancelled: true }
  | { ok: false; code: 'peer-only' | 'stopping' | 'lease-lost' | 'stale-attempt' | 'main-check' | 'remote-run' | 'pinned-run' };

export type OperatorUnfrontResult =
  | { ok: true; pr: number; unfronted: true }
  | { ok: false; code: OperatorRefusal | 'not-fronted' };

/** The operator's holds and front marks as `GET /local-verify` shows them. */
export interface OperatorQueueView {
  enabled: true;
  held: Array<{ pr: number; reason: string; by: string; at: string | null; until: string | null; heldMs: number; wanted: boolean; reminded: boolean; running: boolean; releasing: boolean; savedEntry: boolean }>;
  fronted: Array<{ pr: number; reason: string; by: string; at: string | null; order: number; held: boolean; queued: boolean; running: boolean; admitting: boolean }>;
  overflow: { used: number; max: number };
  limits: { fronted: number; records: number };
}

interface RetainedOffer {
  flight: InFlight | null;
  idleOnly?: true;
  leaseEpoch: number | null;
  leaseHolder: string | null;
}

interface InFlight {
  /** Latch before any observation. Delayed timers may run while descendants remain. */
  exitObserved?: boolean;
  trialHandle?: ChildHandle;
  trialLease?: {nonce: string; issuedAt: number};
  trialExpiresAt?: number;
  trialCleanupDone?: boolean;
  entry: QueueEntry;
  token: string;
  pgid: number;
  inputPath: string;
  resultPath: string;
  cancelled: boolean;
  /** Latched once the child itself holds a suite slot; frees spare slots when cap > 1. */
  suiteSlotAcquired?: boolean;
  /** When the run child started (restart-hold bound). */
  startedAt: number;
  /** Latched at spawn: a live setting change cannot shorten this child's restart hold. */
  preflightAllowanceMs: number;
  /** Latched once this run's exit has been handled, so it is handled exactly once (see shutdown()). */
  settled?: boolean;
  /** The immutable setting and assignment used by this run. */
  runInput?: VerifyRunInput;
  /** The borrowed helper named when this run started (a setting switched off mid-run cannot lose its record). */
  borrowedHelper?: string | null;
  /**
   * Set when protected main moved under this PR run (base tree differs): the entry that takes
   * its place. Persisted with the queue BEFORE the child is signalled, and queued only once this
   * child's exit is handled, so the old and new run never overlap.
   */
  replacement?: QueueEntry;
  /**
   * This process did not start the run: it found it alive after a restart and kept it (see
   * whyNotAdoptable() and adopt()). There is no child handle, so its end is noticed by tick().
   */
  adopted?: boolean;
  /** An adopted run's leader pid was seen running another program: its group is never signalled again. */
  adoptedIdentityLost?: boolean;
  /** Why the last signal to an adopted run was withheld (one audit row per reason; shown in the snapshot). */
  adoptedWithheld?: string;
  /** When an adopted run was cancelled: past the cancel grace, tick() repeats the stop until the group is gone. */
  cancelledAt?: number;
}

/** Peer side: what this machine knows about the attempts coordinators handed it. */
interface PeerAttemptState {
  /** `requestDigest`: the digest of the request body exactly as received (SEC-113 D1), signed with the answer. */
  second?: PeerAttemptState['current'];
  current: { slotId?: 0 | 1; attemptId: string; pr: number; headSha: string; state: 'running' | 'done'; acceptedAt: number; record?: LocalVerifyRecord; run?: PeerMainRun; requestDigest?: string; deadlineScale?: number } | null;
  /** The last few finished attempts (so a late poll still finds its result). */
  results: Array<{ slotId?: 0 | 1; attemptId: string; record: LocalVerifyRecord; run?: PeerMainRun; requestDigest?: string }>;
  /** Plain IDs retire accepted attempts globally and preserve old records.
   * Before acceptance, only an exact pending cancellation binds the incoming offer. */
  tombstones: Record<string, number>;
}

const PEER_RESULTS_KEPT = 20;

/** docs/specs/local-verify-peer-works-through-restart.md B: one restart episode of the coordinator (memory only). */
interface RestartEpisode {
  id: string;
  startedAt: number;
  /** Bookkeeping for the `restart-episode-ended` row. */
  lastNotedAt: number;
  peerIdleMs: number;
  pauseDispatches: number;
  qualifyingSeen: boolean;
  verifierChanged: boolean;
  /** Last time the on-disk verifier was hashed for this episode (at most once a minute). */
  verifierCheckedAt?: number;
}

/** Same spec, E (peer side): progress seen across reads of the current attempt's progress files. */
interface PeerProgressTrack {
  attemptId: string;
  finishedFiles: number;
  lastFinishedAt: number | null;
  /** Running files seen so far: when first seen (from the snapshot's own start time) and lane. */
  seen: Map<string, { startedAt: number; lane: string }>;
  /** actual / recorded duration of files seen to finish that have a recorded duration. */
  ratios: number[];
  /** This machine's recorded per-file durations, read once per attempt. */
  durations: Record<string, number>;
}

/**
 * Same spec, A: may the coordinator hand a peer this entry now? Outside a restart pause, yes (the other
 * gates decide). During one, only with the setting on, the verifier unchanged on disk, no forced
 * (`bypassHolds`) restart, and a PR verify (never `main`). Pure.
 */
export function pauseDispatchAllowed(i: { enabled: boolean; paused: boolean; verifierChanged: boolean; bypassHolds: boolean; kind?: 'main' }): boolean {
  if (i.verifierChanged) return false;
  if (!i.paused) return true;
  return i.enabled && !i.bypassHolds && i.kind !== 'main';
}

/** Same spec, E: the median of positive ratios, never below 1 (1 when there are none). Pure. */
export function runSlowdown(ratios: readonly number[]): number {
  const r = ratios.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (r.length === 0) return 1;
  const mid = Math.floor(r.length / 2);
  const median = r.length % 2 ? r[mid] : (r[mid - 1] + r[mid]) / 2;
  return Math.max(1, median);
}

/** CMT-2085 D1: a reserved attempt's run bound, from the scale it was sent with (absent = 1). */
export function remoteRunBoundMs(m: { deadlineScale?: unknown }): number {
  return scaledPeerLimits(carrierScale(m)).maxRunMs;
}

/** CMT-2085 receipt grace: a signed done result's receipt is missing only after max(sentAt + bound, doneObservedAt + 5 min). */
export function receiptDeadlineMs(m: { sentAt: number; deadlineScale?: unknown; doneObservedAt?: number }): number {
  const bound = m.sentAt + remoteRunBoundMs(m);
  return typeof m.doneObservedAt === 'number' && Number.isFinite(m.doneObservedAt) ? Math.max(bound, m.doneObservedAt + PEER_IMPORT_GRACE_MS) : bound;
}

/**
 * CMT-2085 D1 import check: null when the record's effective limits match `scaledPeerLimits(marker scale)`
 * (absent on both sides = scale 1), else a short reason. Pure.
 */
export function peerRecordScaleRefusal(record: unknown, m: { deadlineScale?: unknown }): string | null {
  const want = carrierScale(m);
  const eff = (record as { effectiveLimits?: { scale?: unknown; deadlines?: unknown } } | null)?.effectiveLimits;
  if (eff === undefined) return want === 1 ? null : 'limits-missing';
  if (!isValidDeadlineScale(eff.scale)) return 'scale-out-of-range';
  if (eff.scale !== want) return 'scale-differs';
  if (!eff.deadlines || typeof eff.deadlines !== 'object' || !sameEffectiveLimits(eff.deadlines as LocalVerifyDeadlines, scaledPeerLimits(want).deadlines)) return 'limits-differ';
  return null;
}

/** The reading carried into a peer-fit audit row: the seam's reading when present, else the score as load per core. */
function fitReading(fit: PeerFit): Record<string, unknown> {
  return fit.reading ? { ...fit.reading } : { loadPerCore: typeof fit.score === 'number' ? fit.score : null };
}

function isRemoteMarker(v: unknown): v is RemoteMarker {
  if (!v || typeof v !== 'object') return false;
  const m = v as RemoteMarker;
  const d = m.dispatched as unknown as Record<string, unknown> | undefined;
  return typeof m.machineId === 'string' && typeof m.attemptId === 'string' && /^[0-9a-f]{32}$/.test(m.attemptId)
    && (m.leaseEpoch === null || Number.isSafeInteger(m.leaseEpoch)) && Number.isFinite(m.sentAt)
    && (m.slotId === undefined || m.slotId === 0 || m.slotId === 1)
    && (m.state === 'sending' || m.state === 'accepted') && !!d
    && (d.kind === 'main' ? d.pr === MAIN_VERIFY_PR : d.kind === undefined && isValidPr(d.pr)) && isValidSha(d.headSha) && isValidSha(d.baseSha)
    && (d.confirmationFull === undefined || (d.confirmationFull === true && d.kind === undefined
      && d.baseRefName === 'main' && d.stackPin === undefined && m.slotId === undefined))
    && typeof d.baseRefName === 'string' && typeof d.verifierVersion === 'string' && typeof d.policyHash === 'string'
    && (m.requestDigest === undefined || (typeof m.requestDigest === 'string' && /^[0-9a-f]{64}$/.test(m.requestDigest)));
}

/**
 * A queue entry as persisted in `state/local-verify/queue.json`: PR verifies, and a `main` verify
 * only while it is reserved for a peer attempt (an unreserved `main` entry is re-derived).
 */
export interface PersistedQueueEntry {
  /** Present only on a `main` verify reserved for a peer. */
  kind?: 'main';
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  firstQueuedAt: number;
  /** First coordinator observation of this exact PR head on GitHub (Unix milliseconds). */
  firstObservedAt?: number;
  /** When the PR was first refused for a full queue before admission (fb-7fde7f49-8ee). */
  firstRefusedAt?: number;
  attempts: number;
  errorRetries: number;
  starvedRaised: boolean;
  /** Time spent paused for a pending update (never counts toward starved). */
  pausedMs?: number;
  /** When the base was last resolved; absent on a file written before the merge line (the base is then refreshed at start). */
  baseResolvedAt?: number;
  /** Present on the entry that was RUNNING when the file was written: found at boot ⇒ an unclean exit. */
  inFlight?: true;
  /** Runs a server stop killed (see QueueEntry.interruptions). */
  interruptions?: number;
  /** The entry's run was killed by a server stop: it starts first after the restart. */
  resumeFirst?: true;
  /** The merge-throughput priority, kept so a restore whose PR view is unreadable does not drop the label. Absent ⇒ ordinary. */
  priority?: number;
  /** A peer reservation (Part D), kept as written so a restart resumes polling the same attempt. */
  remote?: RemoteMarker;
  remoteAttempts?: number;
  peerRefunded?: true;
  preflightBypassRetry?: true;
  ruleTestsBypassRetry?: true;
  /** Stacked start pins (QueueEntry.stack); a malformed one turns the entry back into an ordinary verify at boot. */
  stack?: QueueStack;
}

/** What the AutoUpdater tells the verifier (spec §2 Restarts rule (b)); null = unknown (never pauses). */
export interface UpdatePendingState {
  /** autoApply is on and an update is pending (pendingUpdate set, or coalescingUntil holds a time). */
  pending: boolean;
  /** When the pending update was first detected (pendingUpdateDetectedAt), ms; null if unknown. */
  pendingSinceMs: number | null;
  /** Something other than this verifier's own hold is delaying the restart (sessions, other holds). */
  otherBlockers: boolean;
  /** The update is installed and its restart is durably deferred because of a peer attempt. */
  restartHeldForPeer?: boolean;
}

export const UPDATE_PAUSE_MAX_MS = 120 * 60_000;

/**
 * A verifier-changed hold normally ends with the update's restart (~1 min after the files
 * land). One that outlives this is a restart that is not coming: it is signalled once.
 */
export const VERIFIER_HOLD_SIGNAL_MS = 15 * 60_000;

/** A run child's `verifier-mismatch` refusal (runVerifyMain.checkVerifierVersion), as distinct from any other crash. */
export function isVerifierMismatch(result: VerifyRunResult | { kind: 'crash'; detail: string } | null): boolean {
  return !!result && result.kind === 'crash' && String((result as { detail?: unknown }).detail ?? '').startsWith('verifier-mismatch');
}

/** The verifier-changed hold: the installed verifier differs from the one this server labels records with. */
export interface VerifierHold {
  since: number;
  detail: string;
  /** How it was found: the run child refused, or the pre-start check saw the files differ. */
  where: 'run' | 'before-start';
  signalled: boolean;
}

/**
 * Spec §2 Restarts rule (b): while an update is pending and this verifier's own hold is the
 * only thing delaying the restart, NO NEW verify starts (the running one finishes and the
 * restart goes ahead). Starts resume once the update has been pending > 120 min, or when
 * something else is delaying the restart anyway. Unknown state never pauses.
 */
export function decideUpdatePause(u: UpdatePendingState | null, now: number, maxMs: number = UPDATE_PAUSE_MAX_MS): boolean {
  if (!u || !u.pending || u.otherBlockers) return false;
  if (u.pendingSinceMs !== null && now - u.pendingSinceMs > maxMs) return false;
  return true;
}

/**
 * The longest a verify that started at `startedAt` can still be running: its whole
 * active-work budget plus the in-place waits it may make before lanes 2 and 3 (the
 * child's own hard bounds — the server cannot see how much of either it has used, so
 * this is the run's own ceiling, never longer). A child that can enter focused
 * preflight has one additional bounded allowance. Capped at `now + maxDeferralMs`.
 */
export function restartHoldUntil(
  startedAt: number,
  now: number,
  maxDeferralMs: number,
  preflightAllowanceMs: number = 0,
  limits: { totalActiveMs: number; waitInPlaceMs: number; inPlaceWaits: number } = {
    totalActiveMs: LOCAL_VERIFY_DEADLINES.totalActiveMs,
    waitInPlaceMs: LOCAL_VERIFY_LIMITS.waitInPlaceMs,
    inPlaceWaits: 2,
  },
): number {
  const runCeiling = startedAt + limits.totalActiveMs + limits.inPlaceWaits * limits.waitInPlaceMs + preflightAllowanceMs;
  return Math.min(runCeiling, now + maxDeferralMs);
}

interface JournalLine {
  v: 1;
  writtenAt: string;
  /** Where this coordinator obtained the record. Older lines have no source and never qualify as local proof. */
  source?: 'run' | 'derived' | 'peer';
  record: LocalVerifyRecord;
}

// ── The service ────────────────────────────────────────────────────────

export class LocalVerifyService {
  private readonly cfg: LocalVerifyServiceConfig;
  private readonly seams: LocalVerifyServiceSeams;
  /** Late-bound rule (b) source (the AutoUpdater is wired after the service is built). */
  setUpdatePendingProvider(fn: (() => UpdatePendingState | null) | null): void { this.updateProvider = fn; }
  /** test-machine-version-self-heal B2: the Line Steward closes admission through the same pause the updater uses. */
  setStewardPause(fn: (() => boolean) | null): void { this.stewardPause = fn; }
  /**
   * B2 drain: no run in flight or starting, no peer run, no foreign suite holder. Read by the steward AFTER its
   * pause is set, so nothing can be admitted between the two (the pause is not folded in here, unlike slotBusy).
   */
  drained(): boolean {
    return !this.flights().length && !this.starting && !this.peerRecoveryBlocked && !this.blockedBy && !this.peerRuns().length && this.seams.foreignSuiteHolders().length === 0;
  }
  private stewardPause: (() => boolean) | null = null;
  private readonly now: () => number;
  private readonly policyHash: string;
  private readonly pairs: PairCredit;
  private readonly pairLeaders = new WeakMap<RemoteMarker,PairPermission>();
  private readonly queue: QueueEntry[] = [];
  private inFlight: InFlight | null = null;
  private secondFlight: InFlight | null = null;
  private peerRecoveryBlocked = false;
  private reapingSlots = false;

  private flights(): InFlight[] {
    return [this.inFlight, this.secondFlight].filter((f): f is InFlight => !!f);
  }

  private peerRuns() {
    return [this.peerState.current, this.peerState.second].filter(
      (r): r is NonNullable<PeerAttemptState['current']> => r?.state === 'running');
  }

  private readonly slotSamples = new WeakMap<QueueEntry, { start: number; bytes: number; first: boolean }>();

  private peerSlotBusy(slotId?: 0 | 1, launching?: string): boolean {
    if (this.peerRecoveryBlocked || this.reapingSlots || this.blockedBy || this.starting) return true;
    const flights = this.flights();
    if (slotId === undefined) return !!flights.length || !!this.peerRuns().length || !!this.seams.foreignSuiteHolders().length;
    if (this.cfg.peerSlots !== 2 || flights.some(f => f.entry.peerSlotId === undefined || f.entry.peerSlotId === slotId)
      || this.peerRuns().some(r => r.attemptId !== launching && (r.slotId === undefined || r.slotId === slotId))) return true;
    try {
      // Both preparations count, even before their host semaphore rows appear.
      if (this.seams.suiteCapacity?.() !== 2 || this.seams.peerSlotCapacity?.(flights.length ? 1 : 0) !== true) return true;
      return this.seams.foreignSuiteHolders().some(h => !flights.some(f => f.pgid === h.pid));
    } catch (e) {
      sendToDegradationReporter(this.seams.onDegradation, 'peer capacity', 'refuse the slot');
      this.audit({ event: 'peer-capacity-unreadable', detail: String(e) });
      return true;
    }
  }
  /** The head of the `main` run in flight, when that head was main's observed head at the run's start; else null. */
  private mainRunOnCurrentHead: string | null = null;
  /**
   * The head of this machine's own full `main` run, from its start until its result has been
   * decided (health write, retry judgement, late-parent credit) or the run ends without a record.
   * Parent continuity (Scaling rule A, 18 Dec): a landing whose parent this names is not credited
   * past that parent, so the parent's own result, a repeat-retry refusal included, decides.
   * Not `mainRunOnCurrentHead`, which also names peer attempts and can outlive the run.
   */
  private localFullMainParent: string | null = null;
  private localMainBaselineAt: number | null = null;
  private lastMainBaselineRequestAt: number | null = null;
  private retriedMainHeadRevision = 0;
  private retriedMainCompletionRevision = 0;
  private retriedMainCandidate: RetriedMainCandidate | null = null;
  private retriedMainConfirmationHead: string | null = null;
  private retriedMainBaseline = false;
  private localMainRunLease: { generation: number; epoch: number | null; holder: string | null } | null = null;
  private equalTreeMainCredits = 0;
  /** Files retried since the last clean local main, held only in this process for a rolling 24 hours. */
  private readonly equalTreeRepeatRetryFiles = new Map<string, number>();
  /** Retry history is unknown until a clean full local main or an exact durable receipt restores it. */
  private equalTreeRetryHistoryKnown = false;
  private equalTreeCleanMain: { headSha: string; finishedAt: string } | null = null;
  /**
   * True only when `equalTreeCleanMain` was established by a clean main in this process (a current
   * run or a clean late parent), never when it was read back by a restore. Only such fresh evidence,
   * once durably saved, may clear the trust record's retry-history invalidation.
   */
  private equalTreeCleanMainFresh = false;
  /**
   * Diagnostic only, never a gate: what last cleared the independent baseline, the last startup
   * receipt that was refused, and the last green local main that could not become the baseline.
   * Read by the `independent-baseline-missing` decline so a missing baseline names its cause.
   */
  private mainBaselineClearedBy: { cause: string; at: string; detail?: string } | null = null;
  private mainStartupReceiptRefused: { headSha: string; at: string; reason: string } | null = null;
  private mainBaselineRefusedMain: { headSha: string; at: string; failedChecks: string[]; retriedFiles: number; retryHistoryKnown: boolean } | null = null;
  /** Gives pending markers a process identity so a later boot can replace only stale attempts. */
  private readonly equalTreeRetryHistoryProcessToken = crypto.randomBytes(16).toString('hex');
  /** A repeat-retry decline invalidates proofs but still needs its full-run fallback dispatched. */
  private equalTreeRepeatRetryFallback: { headSha: string; generation: number } | null = null;
  /** Heads already credited in this process, so a late noteMainHead lookup cannot re-queue them. */
  private equalTreeMainCreditedHeads = new Set<string>();
  /** The retarget credit bound (#4603); an instance field so a test can shorten it. */
  private retargetProofMs = RETARGET_CREDIT_LIMITS.proofMs;
  private readonly equalTreeMainCreditPending = new Map<string, Promise<boolean>>();
  /** The head whose saved credit receipt is being re-proved after a start (see restoreCreditedMainAtStartup). */
  private startupCreditProofHead: string | null = null;
  /** Hold only this queued main head while its completed local parent is checked for equal-tree credit. */
  private mainParentCreditPendingHead: string | null = null;
  /**
   * The full local evidence of a parent main check that finished after main moved, held only until
   * the exact child's fresh-parent credit is decided. A granted credit writes it down durably
   * (adoptLateCleanParent); a refused one leaves disk as it was.
   */
  private lateParentEvidence: {
    head: string; finishedAt: string; clean: boolean; generation: number; epoch: number | null; holder: string | null;
    machineId: string; verifierVersion: string; policyHash: string; nodeVersion: string;
  } | null = null;
  private mainCreditGeneration = 0;
  private baselinePriorityUsed = false;
  /** When this process restored its queue: a restored `main` reservation's silence is counted from here. */
  private queueRestoredAt = 0;
  /** head → when a different `main` head was first observed after it (see `noteHeadSuperseded`). In memory; rebuilt after a restart. */
  private readonly mainSupersededAt = new Map<string, number>();
  /** Consecutive main-read deferrals per queued main entry (B40); cleared on a confirmed read. */
  private readonly mainReadDeferrals = new WeakMap<QueueEntry, number>();
  private blockedBy: InFlightIntent | null = null;
  private readonly index = new Map<string, LocalVerifyRecord>();
  private readonly execIndex = new Map<string, LocalVerifyRecord>();
  /** Bases a failed (pr, head, baseRef) record was already re-run against. */
  private readonly failureReruns = new Map<string, Set<string>>();
  /** The one explicit same-head rerun of a recorded failure, spent durably per (repo, pr, head). */
  private readonly failureRerunStore: FailureRerunStore;
  private idleWaiters: Array<() => void> = [];
  private readonly health: MainHealth;
  /** Main-head debounce state. */
  private readonly mainObs: { head: string | null; since: number; firstUnverifiedAt: number | null; handled: string | null; immediate: boolean; oldestUnverifiedAt: number | null } =
    { head: null, since: 0, firstUnverifiedAt: null, handled: null, immediate: true, oldestUnverifiedAt: null };
  private stalledConfirmation: string | null = null;
  private readonly mainErrorRetries = new Map<string, number>();
  private readonly pendingMainWork: Array<Promise<unknown>> = [];
  /** A confirmed conflict is kept out of the line until a later main observation proves it mergeable. */
  private readonly mergeConflicts = new Map<number, { headSha: string; baseSha: string }>();
  private readonly mergeConflictNotices = new Set<string>();
  private mergeConflictCheckHead: string | null = null;
  /** Set by shutdown(): nothing new starts, no timers are armed. */
  private stopped = false;
  /** Fair-share bookkeeping (decideStart). */
  private lastStartWasMain = false;
  /** `main` heads this machine has a (non-error) main record for, newest last; bounded. */
  private readonly verifiedMainHeads: string[] = [];
  /** A collapsed release head → the covered parent it stands for. */
  private readonly releaseAlias = new Map<string, string>();
  /** Flaky files seen in records: file → { count, lastSeen }. */
  private readonly flaky = new Map<string, { count: number; lastSeen: string; lane: string }>();
  private readonly flakySignalled = new Set<string>();
  /** Set while restoreQueue() runs: request() waits behind it, pump() starts nothing, nothing is persisted. */
  private restoring: Promise<unknown> | null = null;
  /** The last queue.json content written (write only on change). */
  private lastQueueJson: string | null = null;
  /** Rule (b) pause bookkeeping. */
  private pausedSince: number | null = null;
  private updateProvider: (() => UpdatePendingState | null) | null = null;
  /**
   * The installed verifier changed under this server (an update replaced the files on disk;
   * the restart follows). Nothing starts while set; the hold is in-memory only, so the next
   * boot — whose verifierVersion is computed from the new files — resumes the queue in order.
   */
  private verifierHold: VerifierHold | null = null;
  /** Merge line (CMT-980): the late-bound watcher, the open hold, and when `main` last moved. */
  private mergeHandoff: MergeHandoff | null = null;
  /** Ephemeral extra proof for a verified stacked PR. Restart loses it and falls back to a full run. */
  private readonly stackedCandidatesByLandingKey = new Map<string, StackedMergeCandidate>();
  /** Stacked start: open stacks by `${dependentPr}:${dependentHead}` (durable). */
  private readonly stackDependencies = new StackDependencies();
  private readonly stackIntents = new Map<string, StackIntent>();
  /** Stacked start: green dependent records held out of complete() until proven (durable: stacked-provisional.json). */
  private readonly stackProvisional = new Map<string, StackProvisional>();
  /** Stacked start: ordinary verifies owed to dependents whose stack ended, by PR (durable; retried by the tick). */
  private readonly stackStopSignals = new Map<string, StackFallbackOwed>();
  private readonly stackFallbackOwed = new Map<number, StackFallbackOwed>();
  /** The live kill switch (`monitoring.localVerify.mergeLine`); absent ⇒ on. */
  private mergeLineEnabled: (() => boolean) | null = null;
  private mergeHold: { pr: number; headSha: string; since: number } | null = null;
  /**
   * Green records whose hand-off was refused because the head's posted status was not yet
   * `success` (`status-*`, e.g. pending while main was suspect). The watcher's routine tick
   * reads only the oldest open PRs, so without this a refused green waited forever
   * (#4526, 10 Dec 2026). Re-offered once each time main is green, one at a time.
   */
  private readonly strandedGreens = new Map<number, LocalVerifyRecord>();
  private strandedRetry: LocalVerifyRecord[] = [];
  private readonly healthDeclinedGreens = new Map<number, {
    idleOnly?: true;
    record: LocalVerifyRecord; leaseEpoch: number | null; leaseHolder: string | null;
  }>();
  /**
   * Automatic re-offers spent per exact PR/head across every transient read cause (both retry
   * paths), bounded by HANDOFF_READ_RETRY.budgetPerHead. Spent when armed.
   */
  private readonly transientHandoffRetried = new Map<string, number>();
  private readonly transientHandoffReady = new Set<string>();
  /**
   * Heads whose hand-off was declined on a moved main and already had their one re-offer (#4821, #4914):
   * a release commit landing in the seconds between the pass and the hand-off's last read of main moved
   * the base after the release-aware proof ran. The single re-offer goes through offerMerge, so the full
   * release proof and every live check run again on the fresh main; anything else asks for one fresh run.
   */
  private readonly movedBaseReoffered = new Set<string>();
  private readonly strandedStatusKeys = new Set<string>();
  /**
   * Current-main greens whose hand-off failed on a read before any merge attempt, waiting for
   * the next successful status reconciliation of their head (handoffReadRetry.ts). They share
   * `transientHandoffRetried`: at most HANDOFF_READ_RETRY.budgetPerHead extra attempts per PR/head
   * across every transient cause.
   */
  private readonly handoffReadRetry = new HandoffReadRetryStore<LocalVerifyRecord>({
    now: () => this.now(),
    setTimer: (f, ms) => { if (this.seams.setTimer) this.seams.setTimer(f, ms); else setTimeout(f, ms).unref?.(); },
    audit: (e) => this.audit(e),
  });
  /** A PR entry re-reading its base head right before it starts (pump starts nothing meanwhile). */
  private starting: QueueEntry | null = null;
  private mainMovedAt: number | null = null;
  private readonly mergeLineStats = { handoffs: 0, merged: 0, lastOutcome: null as string | null, lastPr: null as number | null };
  /** Main-red hold (CMT-1033): the last failed `main` verify's failing files, the live switch, and the once-per-episode bookkeeping. */
  private mainFailure: MainFailureDetail | null = null;
  // A disk record is evidence only. Neither boot nor a lease transfer grants a start.
  private spare: { failure: MainFailureDetail; epoch: number; admitted: Map<QueueEntry, string> } | null = null;
  private spareSpent: number | null = null;

  private spareConfirmation(e: QueueEntry, peer: string, hold: MainRedHoldDecision): InFlight | null {
    const grant = this.spare;
    const f = this.inFlight;
    if (!grant || grant.failure !== this.mainFailure || grant.admitted.get(e) !== e.headSha
      || !hold.active || hold.repairPrs.length || !e.files?.length || e.files.length >= 100
      || !hold.heldPrs.some(x => x.pr === e.pr && x.reason === 'no-overlap')
      || this.mainConfirmationHead() !== grant.failure.headSha || this.lineHealthy()
      || !f || f.entry.kind !== 'main' || f.entry.headSha !== grant.failure.headSha
      || this.localMainRunLease?.epoch !== grant.epoch || this.localMainRunLease.holder !== this.cfg.machineId
      || this.localMainRunLease.generation !== this.mainCreditGeneration
      || !f.entry.explicitRerun || f.entry.peerAttempt || f.entry.mainFailureFiles
      || f.cancelled || f.settled || f.exitObserved || f.replacement || this.flights().length !== 1
      || this.starting || this.queue.some(q => q.remote) || e.baseRefName !== 'main'
      || this.reservedPeer(e, hold) !== peer) return null;
    const lease = this.leaseState();
    return lease.holds && lease.holder === this.cfg.machineId && lease.epoch === grant.epoch ? f : null;
  }
  private mainRedHoldEnabled: (() => boolean) | null = null;
  // ---- peer verifiers (spec local-verify-capacity.md Part D) ----
  /** Peer role switch (`monitoring.localVerify.peer.enabled`; absent ⇒ off). */
  private peerRoleEnabled: (() => boolean) | null = null;
  /** Coordinator: the live switch for handing `main` verifies to peers (absent or false ⇒ `main` stays here). */
  private mainOnPeersEnabled: (() => boolean) | null = null;
  private peerSigner: MachineSigner | null = null;
  /** Signed-import provenance: one proof line per verified peer import that reached the journal unchanged. */
  private readonly signedImportProofs: SignedImportProofStore;
  private peerKeyLookupFactory: (() => MachineKeyLookup) | null = null;
  /** Peers whose last answer failed its signature or request check (an open item to close on the next verified one). */
  private readonly peerResultTampered = new Set<string>();
  /** Peers whose unverified item this process already closed (one clear per peer until it is raised again). */
  private readonly peerResultTamperedCleared = new Set<string>();
  /** Peers already audited as unpinned this boot (one line per peer per boot). */
  private readonly peerUnpinnedAudited = new Set<string>();
  /** SEC-113: main verifies kept on this machine by the D2.3 routing rule (this process). */
  private mainKeptLocalCount = 0;
  /** SEC-113: each peer's last refused answer reason (status display). */
  private readonly peerLastRefusal = new Map<string, string>();
  /** Coordinator, per peer: consecutive `main` requests it could not confirm, and until when it is offered none. */
  private readonly mainUnconfirmed = new Map<string, { count: number; pausedUntil: number; raised?: true }>();
  /** Coordinator: the configured peers (`monitoring.localVerify.peers`; absent ⇒ none). */
  private peersSetting: (() => unknown) | null = null;
  private peerClient: PeerClient | null = null;
  private trialHealthySince: number | null = null;
  private trialRecoveryPending = false;
  private trialAdmissionPending = false;
  private smallPeerTrialSetting: (() => unknown) | null = null;
  /** Borrowed-machine shadow observer (never awaited; type-only dependency). */
  private mainRunObserver: MainRunObserver | null = null;
  /** The run machine's borrowed-helper side (practice record, loopback proxy, baseline results); type-only dependency. */
  private borrowedSeam: BorrowedRunSeam | null = null;
  /** Peers kept by their `takesWorkWhenBusy` opt-in at the last fit; such a peer is offered pull requests only, never `main`. */
  private peerBusyAllowedNow = new Set<string>();
  /** CMT-2085 D2: the second argument is the parsed peer entry (its `busyLoadPerCore`); fakes may ignore it. */
  private peerFitFn: ((machineId: string, peer?: PeerTarget) => PeerFit) | null = null;
  private readonly peerSkipAudited = new Map<string, number>();
  /** Machines out of the line for memory now (machineId → since). */
  private memoryHeld = new Map<string, { since: number; reason: string }>();
  /** Open memory notices (machineId → when the machine was first seen fine again, or null). */
  private memoryNoticeOpen = new Map<string, { healthySince: number | null }>();
  /** Machines evaluated since boot: the first fine reading closes a notice an earlier process left open. */
  private memoryEvaluated = new Set<string>();
  private lastLeftoverSweepAt = 0;
  private leftoverSweeping = false;
  private tmuxSocketsUnreadableAudited = false;
  private leaseView: { holdsLease(): boolean; leaseEpoch(): number | null; holderMachineId(): string | null } | null = null;
  private readonly peerHealth = new Map<string, PeerHealth>();
  private readonly remotePolledAt = new Map<string, number>();
  /** Coordinator: last SUCCESSFUL peer contact per attempt, seeded at accept. `remotePolledAt` records tries, not successes. */
  private readonly remoteLastOkAt = new Map<string, number>();
  /** attemptId → consecutive polls the peer did not answer (a `main` reservation is given back on silence). */
  private readonly remoteMisses = new Map<string, number>();
  /** Coordinator: an unbroken run of failed result polls per attempt (in memory, so a restart starts it again). */
  private readonly remoteSilence = new Map<string, { since: number; lastAt: number; unsavedNoted?: boolean }>();
  /** attemptId → the peer's last answer to a result poll, for `GET /local-verify` only (display; nothing reads it to decide). */
  private readonly remoteLastAnswer = new Map<string, { at: number; state: string; finishedFiles: number | null; lastFinishedAt: number | null; runningLanes: string[] }>();
  /** Starts true so a heartbeat left by an earlier process is removed once, then idle ticks do no file I/O. */
  private peerHoldCount = 0;
  private peerHoldFilePresent = true;
  private peerHoldWriteFailed = false;
  /** CMT-2085: out-of-range peer config already audited (peer:field:value), bounded. */
  private readonly peerConfigIgnoredAudited = new Set<string>();
  /** Attempts already reported as holding the current planned restart. */
  private readonly peerHoldsAudited = new Map<string, { pr: number; sentAt: number; holdUntil?: number; requestedAt: number | null }>();
  private dispatching: QueueEntry | null = null;
  private dispatchScheduled = false;
  private dispatchRunning = false;
  private pollRunning = false;
  /** Peer side: the current attempt, recent results and cancelled ids (persisted to peer-attempts.json). */
  private peerState: PeerAttemptState = { current: null, results: [], tombstones: {} };
  /** Fail-fast for PR verifies (`monitoring.localVerify.failFast`; absent ⇒ on). */
  private failFastEnabled: (() => boolean) | null = null;
  /** `monitoring.localVerify.importRelatedRerun`, read live when a run starts or is dispatched. Absent ⇒ off. */
  private importRelatedRerunEnabled: (() => boolean) | null = null;
  private queueCapSetting: (() => unknown) | null = null;
  private warnedInvalidQueueCap = false;
  private namedFlakeRetryEnabled: (() => boolean) | null = null;
  /** `monitoring.localVerify.stalePreviewProof`, read live at every decision and again before promotion. Absent ⇒ off. */
  private stalePreviewProofEnabled: (() => boolean) | null = null;
  /** Stale-preview decisions that proved a stacked green, kept for a later re-offer of that exact head (memory only; a restart stays strict). */
  private stalePreviewProofs = new Map<string, { stack: StalePreviewStack; expectedBaseSha: string }>();
  /** Counters for GET /local-verify `stacked.stalePreview` (memory only; the audit log is the durable measure). */
  private stalePreviewStats = { proven: 0, unavailable: 0, differs: 0, refused: 0, fallbacksAfterStale: 0,
    reasons: {} as Record<string, number>, last: null as null | { at: string; pr: number; headSha: string; outcome: string; reason: string | null } };
  private runLogsSweptAt = 0;
  /** `monitoring.localVerify.likelyFailingFirst`, read live at the start of each verify this machine runs. Absent ⇒ off. */
  private likelyFailingFirstSetting: (() => unknown) | null = null;
  /** Writes `off` to that setting on this machine (the verdict check's brake). Absent ⇒ the trial state file alone holds it off. */
  private likelyFailingFirstOff: (() => void) | null = null;
  /** The likely-failing list: ONE store, shared by the recorder (complete()) and the run input (start() and a hand-off to a peer). */
  readonly likelyFailing: LikelyFailingStore;
  /** Two changes on the current `main` head failing the same file: `main` itself is probably red (sharedFailureWatch.ts). */
  private readonly sharedFailures = new SharedFailureWatch();
  /** The coordinator's assignment of pull requests to the trial's two groups. */
  private readonly firstPartGroups: FirstPartGroups;
  readonly firstPartReport: FirstPartReport;
  /** Focused preflight is dark unless a host explicitly selects observe or enforce. */
  private preflightModeSetting: (() => unknown) | null = null;
  private shortRunSetting: (() => unknown) | null = null;
  /** Rule tests first (`monitoring.localVerify.ruleTestsFirst`) is dark unless a host selects observe or enforce. */
  private ruleTestsFirstSetting: (() => unknown) | null = null;
  /** Null means the durable replay store could not be read; fail to observe mode. */
  private readonly preflightReplays: PreflightReplayStore | null;
  private failedFileDiagnosis: FailedFileDiagnosisCoordinator | null = null;
  private failedFileDiagnosisPeer: FailedFileDiagnosisPeerService | null = null;
  private replayAdmissionRunning = false;
  private replayWakeAt = 0;
  /** Planned gaps: (gap, PR, head) already audited as held back (one row each), the pending wake at a gap's end, the last error audited. */
  private readonly plannedGapDeferred = new Set<string>();
  private plannedGapWakeAt = 0;
  private plannedGapErrorAudited: string | null = null;
  private replayCapacitySweepAt = 0;
  private replayCapacitySweepCursor = 0;
  /** Processes per slow lane (`monitoring.localVerify.laneShards`; absent ⇒ the policy defaults). */
  private laneShardsSetting: (() => unknown) | null = null;
  /** `monitoring.localVerify.peerWorksThroughRestart.enabled`, read live (docs/specs/local-verify-peer-works-through-restart.md). */
  private peerWorksThroughRestartSetting: (() => unknown) | null = null;
  /**
   * Same spec, B: the restart episode this coordinator is in (in memory only: a restart ends it). Minted
   * on the first tick an update or a planned restart is pending, cleared on a tick where neither is.
   */
  private restartEpisode: RestartEpisode | null = null;
  /** Last audited E verdict per attempt, so `peer-attempt-judged` is written only when it changes. */
  private readonly judgedVerdicts = new Map<string, string>();
  /** Same spec, C.3: `peer-attempt-adoption-waiting` audited once per attempt and epoch. */
  private readonly adoptionWaitAudited = new Set<string>();
  /** Same spec, E (peer side): what this machine has seen of its current peer attempt's progress. */
  private readonly peerProgressTracks = new Map<string, PeerProgressTrack>();
  /** pr → the red head it was audited as held for (one `main-red-held` line per PR per episode). */
  private readonly heldAudited = new Map<number, string>();
  /** What the ONE hold item last said: the red head and the sorted repair-PR list (re-raised only when either changes). */
  private holdSignalled: string | null = null;
  /** Repair candidates seen this episode (kept after they leave the queue, until green). */
  private readonly repairSeen = new Map<number, RepairCandidate>();
  /**
   * Red-main recovery (2026-12-09: main stayed held ~50 minutes after its repair merged, waiting
   * for a full main verify). Set when main's head has exactly the tree a passing PR verify built
   * on the red head: `redHead` is the red head it lifts, `head` the merged main head.
   */
  private recoveryLift: { redHead: string; head: string; pr: number } | null = null;
  /** The red head whose overlapping failures were already re-run (once per red episode). */
  private rerunDoneFor: string | null = null;
  private holdIdleAudited: string | null = null;
  private suitePriorityClaimed = false;
  /** PRs refused for a full queue, oldest first refusal first (fb-7fde7f49-8ee). Lease holder only. */
  private readonly waiting: WaitingList;
  private readonly headObservations: FirstHeadObservations;
  // ---- operator queue controls (spec local-verify-queue-controls.md) ----
  /** `monitoring.localVerify.queueControls`, read live at each decision. Absent ⇒ off. */
  private queueControlsEnabled: (() => boolean) | null = null;
  /** The operator's holds and front marks, per PR number. ONE object: admission, the start check and the dispatch check all read it. */
  private readonly operator: OperatorQueueStore;
  private operatorLoadReported = false;
  private operatorCheckAt = 0;
  private operatorTicking = false;
  private operatorLeaseMisses = 0;
  private operatorClosedCursor = 0;
  /** The head and target branch last read for a fronted change (used when its view cannot be read at a result). */
  private readonly operatorSeen = new Map<number, { headSha: string; baseRefName: string }>();
  /** Switch off: how often a held change's re-admission could not read the change (bounded, then given up). */
  private readonly operatorReadmitTries = new Map<number, number>();

  constructor(cfg: LocalVerifyServiceConfig, seams: LocalVerifyServiceSeams) {
    this.cfg = cfg;
    this.seams = seams;
    this.headObservations = new FirstHeadObservations(path.join(this.lvStateDir, 'head-observations', encodeURIComponent(cfg.repo)), e => this.audit(e));
    this.now = seams.now ?? (() => Date.now());
    this.policyHash = cfg.policyHash ?? computePolicyHash();
    this.pairs = new PairCredit(this.lvStateDir, event => {
      this.audit(event);
      if (event.reason === 'journal-unavailable') this.signal('local-verify:pair-journal-unavailable', {
        note: 'Change starts are held because the coordinator cannot identify every reserved attempt.',
        lift: 'Preserve the damaged journal. Restore a verified matching queue, reservation and outcome snapshot with Operations and restart. Never reset the budget.',
      });
      if (event.event === 'pair-credit-reconciliation-needed') this.signal('local-verify:pair-reconciliation', {
        ...event, lift: 'Keep the attempt reserved until signed terminal evidence and a fresh exit observation agree. Escalate missing evidence to Operations.',
      });
    }, this.now, seams.orderedTrial);
    try { this.preflightReplays = new PreflightReplayStore(path.join(cfg.stateDir, 'state')); }
    catch (e) {
      this.preflightReplays = null;
      this.audit({ event: 'preflight-replay-store-unreadable', detail: e instanceof Error ? e.message : String(e) });
    }
    this.health = new MainHealth(cfg.stateDir, cfg.machineId, {
      now: this.now,
      isAncestor: (a, d) => (seams.isAncestor ? seams.isAncestor(a, d) : Promise.resolve(null)),
      signal: (k, d) => seams.signal?.(k, d),
      onChange: (snap, prev) => {
        if (snap.state === 'healthy' && snap.redHead === null && this.healthDeclinedGreens.size && !this.recoveryWake) {
          // Let the watermark write and the synchronous status hook finish. The ordinary
          // pump still covers a refusal inserted after this edge or a missed wake.
          this.recoveryWake = true;
          setImmediate(() => {
            this.recoveryWake = false;
            try { this.reofferHealthDeclinedGreen(); }
            catch { this.audit({ event: 'merge-handoff-recovery-wake-error' }); }
          });
        }
        seams.onMainHealthChange?.(snap, prev);
      },
      audit: (e) => this.audit(e),
    });
    this.health.load(); // the watermark decides from the start (boot() re-reads it)
    // The age of the oldest unverified merge is restored once, here (it used to start again at every boot).
    this.mainObs.oldestUnverifiedAt = this.health.unverifiedAge().oldestUnverifiedAt;
    this.waiting = new WaitingList(path.join(this.lvStateDir, 'waiting.json'), this.now, (e) => this.audit(e));
    this.likelyFailing = new LikelyFailingStore(path.join(this.lvStateDir, 'likely-failing.json'), this.now, (e) => this.audit(e));
    this.signedImportProofs = new SignedImportProofStore(path.join(this.lvStateDir, 'signed-import-proofs.jsonl'));
    this.firstPartGroups = new FirstPartGroups(path.join(this.lvStateDir, 'first-part-groups.json'), this.now, (e) => this.audit(e), () => (seams.random ? seams.random() : Math.random()));
    this.firstPartReport = new FirstPartReport(this.cfg.stateDir, this.now, (e) => this.audit(e));
    this.operator = new OperatorQueueStore(path.join(this.lvStateDir, 'operator-queue.json'), this.now, (e) => this.audit(e));
    this.failureRerunStore = new FailureRerunStore(this.lvStateDir, this.now);
  }

  async wireFailedFileDiagnosis(modeSetting: () => unknown, client: DiagnosisPeerClient): Promise<void> {
    const mode = (): DiagnosisMode => {
      let value: unknown;
      try { value = modeSetting(); } catch { return 'off'; }
      return value === 'observe' || value === 'auto' ? value : 'off';
    };
    try {
      const peer = new FailedFileDiagnosisPeerService({
        stateDir: this.cfg.stateDir, agentHome: this.cfg.agentHome, repo: this.cfg.repo,
        remoteUrl: this.cfg.remoteUrl, machineId: this.cfg.machineId,
        verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
        nodePath: this.cfg.nodePath, childEntry: path.join(path.dirname(this.cfg.mainEntry), 'runFailedFileDiagnosisMain.js'),
        protectedList: this.cfg.protectedList, baseEnv: this.cfg.baseEnv,
      }, {
        now: this.now, mode: () => this.peerRoleOn() ? mode() : 'off',
        fullVerifyBusy: () => this.isDiagnosisCapacityBusy(), updatePending: () => this.notePause(),
        draining: () => { const d = this.peerDraining(); if (d) this.noteDrainRefusal('peer-diagnose', null); return d; },
        prView: (pr) => this.seams.prView(pr), baseHead: (ref) => this.seams.baseHead?.(ref) ?? Promise.resolve(null),
        isPrOpen: (pr) => this.seams.isPrOpen(pr), spawnRun: (arg) => this.seams.spawnRun(arg),
        currentLease: () => { const live = this.leaseState(); return { holdsLease: live.holds, holderMachineId: live.holder, leaseEpoch: live.epoch }; },
        isGroupAlive: (pid) => this.seams.isGroupAlive(pid), killGroup: (pid, signal) => this.seams.killGroup(pid, signal),
        readProcessArgs: (pid) => this.seams.readProcessArgs(pid), audit: (event) => this.audit(event),
      });
      await peer.boot();
      this.failedFileDiagnosisPeer = peer;
    } catch (error) {
      this.audit({ event: 'failed-file-diagnosis-peer-unavailable', detail: String(error).slice(0, 160) });
      this.failedFileDiagnosisPeer = null;
    }
    if (this.cfg.peerOnly) return;
    this.failedFileDiagnosis = new FailedFileDiagnosisCoordinator({
      stateDir: this.cfg.stateDir, repo: this.cfg.repo, machineId: this.cfg.machineId,
      verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
    }, {
      now: this.now, mode, holdsLease: () => this.leaseState().holds,
      leaseEpoch: () => this.leaseState().epoch,
      peers: () => this.peersSetting?.() ?? [], fullVerifyWaiting: () => this.isDiagnosisCapacityBusy(),
      prView: (pr) => this.readCoordinatorPr(pr), baseHead: (ref) => this.seams.baseHead?.(ref) ?? Promise.resolve(null),
      isPrOpen: (pr) => this.seams.isPrOpen(pr), client, audit: (event) => this.audit(event),
    });
  }

  diagnosisSummary() { return this.failedFileDiagnosis?.summary() ?? { mode: 'off' as const, storeReady: false, pending: 0, completed: 0, machineMinutes: 0 }; }
  diagnosisForRecord(record: LocalVerifyRecord) { return this.failedFileDiagnosis?.forRecord(record) ?? null; }
  diagnosisPeerStatus() { return this.failedFileDiagnosisPeer?.status() ?? { enabled: false, busy: false, verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash }; }
  diagnosisPeerResult(attemptId: string) { return this.failedFileDiagnosisPeer?.result(attemptId) ?? { state: 'unknown' as const }; }
  async diagnosisPeerAccept(request: DiagnosisPeerRequest, ctx: { holdsLease: boolean; holderMachineId: string | null; leaseEpoch: number | null }) {
    return this.failedFileDiagnosisPeer?.accept(request, ctx) ?? { accepted: false, reason: 'disabled' };
  }

  /**
   * True while the verifier changed on disk and work is waiting on it: no verify can start until
   * this server restarts. Other restart holds (the feedback executor's) read this so they do not
   * defer the very restart the queue is waiting for. A pure read of the open hold — it never
   * enters one (that stays with the pre-start check and the run child's refusal).
   */
  restartNeededForQueuedWork(): boolean {
    return !this.stopped && !!this.verifierHold && this.queue.length > 0;
  }

  isDiagnosisCapacityBusy(): boolean {
    return this.trialAdmissionPending || this.peerRecoveryBlocked || !!this.flights().length || !!this.starting || this.queue.length > 0 || !!this.blockedBy || !!this.verifierHold || this.notePause();
  }

  // ---- paths ----

  private get lvStateDir(): string { return path.join(this.cfg.stateDir, 'state', 'local-verify'); }
  get journalPath(): string { return path.join(this.lvStateDir, 'journal.jsonl'); }
  get stackIntentsPath(): string { return path.join(this.lvStateDir, 'stacked-intents.json'); }
  /** Stacked start: the durable provisional greens (never the journal). */
  get stackProvisionalPath(): string { return path.join(this.lvStateDir, 'stacked-provisional.json'); }
  get inFlightPath(): string { return path.join(this.lvStateDir, 'inflight.json'); }
  get queuePath(): string { return path.join(this.lvStateDir, 'queue.json'); }
  private get closedSeenPath(): string { return path.join(this.lvStateDir, 'closed-seen.json'); }
  private get mainFailurePath(): string { return path.join(this.lvStateDir, 'main-failure.json'); }
  private get runsDir(): string { return path.join(this.lvStateDir, 'runs'); }
  get auditPath(): string { return path.join(this.cfg.stateDir, 'logs', 'local-verify.jsonl'); }

  private mergeStarts?: MergeStartObserver;
  readonly observeMergeWrite: ObserveWrite = write => {
    if (this.stopped || this.cfg.peerOnly || write.repo !== this.cfg.repo || !this.health.isHealthy()
      || !/^[a-f0-9]{40}$/i.test(write.mergeHead) || (write.expectedMain !== null && !/^[a-f0-9]{40}$/i.test(write.expectedMain))) return;
    this.mergeStarts ??= new MergeStartObserver(this.cfg.machineId, () => this.now(), () => this.leaseState(),
      () => crypto.randomUUID(), event => this.audit(event));
    return this.mergeStarts.open(write);
  };

  private observeStart(e: QueueEntry, lane: 'local' | 'peer', id: string, admission: number): void {
    try {
      if (!this.mergeStarts || this.stopped || e.kind === 'main' || e.peerAttempt || e.stack || e.explicitRerun
        || e.baseRefName !== 'main' || !this.health.isHealthy()) return;
      this.mergeStarts.start({ lane, pr: e.pr, headSha: e.headSha, baseSha: e.baseSha, firstQueuedAt: e.firstQueuedAt,
        attemptId: lane === 'local' ? attemptRef(id) : id }, admission);
    } catch { /* @silent-fallback-ok: measurement cannot alter a reservation or spawn */ }
  }


  /** Late-bind the merge watcher (built before this service). null detaches it: records are left to the watcher's ticks. */
  /** `opts.enabled` is the live switch; ABSENT means on (the line is on by default, off only by `monitoring.localVerify.mergeLine: false`). */
  setMergeHandoff(fn: MergeHandoff | null, opts: { enabled?: () => boolean } = {}): void {
    this.mergeHandoff = fn;
    this.mergeLineEnabled = fn ? (opts.enabled ?? null) : null;
  }

  private mergeLineOn(): boolean {
    try { return this.mergeLineEnabled ? this.mergeLineEnabled() !== false : true; } catch { return true; } // @silent-fallback-ok: an unreadable switch reads as on (today's default)
  }

  /** Called once each time a verify run ends (its restart hold is gone). */
  private runEnded: (() => void) | null = null;
  setRunEndedListener(fn: (() => void) | null): void { this.runEnded = fn; }

  /** The live setting for processes per slow lane (read at each start; invalid values are ignored). */
  setLaneShards(fn: (() => unknown) | null): void { this.laneShardsSetting = fn; }

  /** The live switch for docs/specs/local-verify-peer-works-through-restart.md (absent or not exactly `true` ⇒ off, today's behaviour). */
  setPeerWorksThroughRestart(fn: (() => unknown) | null): void { this.peerWorksThroughRestartSetting = fn; }

  private peerWorksThroughRestartOn(): boolean {
    try { return this.peerWorksThroughRestartSetting ? this.peerWorksThroughRestartSetting() === true : false; } catch { return false; } // @silent-fallback-ok: an unreadable setting reads as off (today's behaviour)
  }

  private laneShards(): { integration?: number; e2e?: number; unitWorkers?: number; unitParts?: number } | null {
    let v: unknown;
    try { v = this.laneShardsSetting ? this.laneShardsSetting() : null; } catch { return null; } // @silent-fallback-ok: an unreadable setting means the policy defaults
    if (!v || typeof v !== 'object') return null;
    const out: { integration?: number; e2e?: number; unitWorkers?: number; unitParts?: number } = {};
    for (const k of ['integration', 'e2e'] as const) {
      const n = (v as Record<string, unknown>)[k];
      if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_LANE_SHARDS[k]) out[k] = n;
    }
    // Per-machine unit-lane worker count (hardware differs; 2026-11-12 the M5 sat 45-90 % idle
    // while its 4-worker unit lane hit the 20-min deadline). Which files run never changes.
    const u = (v as Record<string, unknown>).unitWorkers;
    if (typeof u === 'number' && Number.isInteger(u) && u >= 1 && u <= MAX_UNIT_WORKERS) out.unitWorkers = u;
    // Parallel unit rest processes remain at one unless this machine explicitly opts into more parts.
    const p = (v as Record<string, unknown>).unitParts;
    if (typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= MAX_UNIT_PARTS) out.unitParts = p;
    return Object.keys(out).length ? out : null;
  }

  /** The live switch for PR-verify fail-fast (`monitoring.localVerify.failFast`; absent ⇒ on). Read at each start. */
  setFailFastEnabled(fn: (() => boolean) | null): void { this.failFastEnabled = fn; }

  /** Late-bind the live `monitoring.localVerify.importRelatedRerun` switch (spec local-verify-import-related-rerun.md). */
  setImportRelatedRerunEnabled(fn: (() => boolean) | null): void { this.importRelatedRerunEnabled = fn; }

  setQueueCap(fn: () => unknown): void { this.queueCapSetting = fn; }

  private splitMode?: () => unknown;
  setSplitPractice(fn: () => unknown): void { this.splitMode = fn; }

  splitPracticeStatus() {
    const mode = this.splitMode?.() === 'practice' ? 'practice' : 'off';
    return { mode, crediting: false, reviewAfterDistinctTrees: SPLIT_REVIEW_PAIRS };
  }

  // No HTTP start, sign or import route. Only the trusted booking owner supplies
  // local observations and the restricted runner. The two servers never lend
  // their signing capability to test processes.
  private practiceBoundary(booking: Pick<PracticeBoundary, 'current' | 'treePaths' | 'assignments'>, coordinator: boolean): PracticeBoundary {
    const signer = this.peerSigner;
    const current = () => {
      if (this.stopped || this.splitPracticeStatus().mode !== 'practice' || !this.peerKeyLookupFactory) return null;
      const pins = booking.current();
      if (!pins || pins.repo !== this.cfg.repo || pins.verifier !== this.cfg.verifierVersion
        || pins.policy !== this.policyHash || pins.node !== this.cfg.nodeVersion
        || !pins.hosts.some(h => h.host === this.cfg.machineId)) return null;
      const lease = this.leaseState();
      if (lease.unreadable || lease.epoch !== pins.epoch || lease.holder !== pins.hosts[0].host
        || (coordinator && (!lease.holds || pins.hosts[0].host !== this.cfg.machineId))) return null;
      return pins;
    };
    requirePractice(current() && signer && signer.machineId() === this.cfg.machineId, 'unavailable');
    return {
      now: () => this.now(), current, treePaths: () => booking.treePaths(), assignments: () => booking.assignments(),
      signer, lookup: (id, hash, at) => this.peerKeyLookupFactory!()(id, hash, at),
      journal: new PracticeJournal(this.lvStateDir),
    };
  }

  bookedSplitHost(booking: Pick<PracticeBoundary, 'current' | 'treePaths' | 'assignments'>, runner: HostRunner) {
    return practiceHost(this.practiceBoundary(booking, false), runner);
  }

  compareBookedSplit(booking: Pick<PracticeBoundary, 'current' | 'treePaths' | 'assignments'>, input: ComparisonInputs) {
    return comparePractice(this.practiceBoundary(booking, true), input);
  }

  setRoutineMainDispatch(fn: () => unknown): void { this.routineMainDispatchSetting = fn; }

  private queueCap(): number {
    const value = this.queueCapSetting?.();
    const valid = typeof value === 'number' && Number.isInteger(value)
      && value >= LOCAL_VERIFY_LIMITS.queueCap && value <= MAX_QUEUE_CAP;
    if (value === undefined || valid) {
      this.warnedInvalidQueueCap = false;
    } else if (!this.warnedInvalidQueueCap) {
      this.warnedInvalidQueueCap = true;
      this.audit({
        event: 'invalid-queue-cap',
        setting: 'monitoring.localVerify.queueCap',
        fallback: LOCAL_VERIFY_LIMITS.queueCap,
        maximum: MAX_QUEUE_CAP,
      });
    }
    return valid ? value : LOCAL_VERIFY_LIMITS.queueCap;
  }

  setNamedFlakeRetryEnabled(fn: () => boolean): void { this.namedFlakeRetryEnabled = fn; }

  /** `monitoring.localVerify.stalePreviewProof` (docs/specs/local-verify-stale-preview-proof.md): on only by a real `true`. */
  setStalePreviewProofEnabled(fn: (() => boolean) | null): void { this.stalePreviewProofEnabled = fn; }

  private stalePreviewOn(): boolean {
    try { return this.stalePreviewProofEnabled?.() === true; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (the strict wait)
  }

  /** GET /local-verify `stacked.stalePreview`: the switch and what the exception decided since this process started. */
  stalePreviewInfo(): { enabled: boolean; proven: number; unavailable: number; differs: number; refused: number; fallbacksAfterStale: number;
    reasons: Record<string, number>; last: { at: string; pr: number; headSha: string; outcome: string; reason: string | null } | null } {
    const s = this.stalePreviewStats;
    return { enabled: this.stalePreviewOn(), proven: s.proven, unavailable: s.unavailable, differs: s.differs, refused: s.refused,
      fallbacksAfterStale: s.fallbacksAfterStale, reasons: { ...s.reasons }, last: s.last ? { ...s.last } : null };
  }

  private noteStalePreview(pr: number, headSha: string, outcome: 'proven' | 'unavailable' | 'differs' | 'refused', reason: string | null): void {
    const s = this.stalePreviewStats;
    s[outcome]++;
    if (reason) s.reasons[reason] = (s.reasons[reason] ?? 0) + 1;
    s.last = { at: new Date(this.now()).toISOString(), pr, headSha, outcome, reason };
  }

  /**
   * One stale-preview decision (docs/specs/local-verify-stale-preview-proof.md). Shared by the
   * stacked proof and a later re-offer of the same promoted head; both pass the SAME stack
   * evidence. Only the preview's first parent may be stale; everything else is exact, and the
   * independent merge must equal both the tested tree and the preview tree.
   */
  private async proveStalePreview(stack: StalePreviewStack, liveMain: string, mainInfo: CommitInfo | null, p: PreviewView | null,
    baseMergedAtMain: boolean, via: 'stack' | 'reoffer'): Promise<StalePreviewOutcome> {
    const d = decideStalePreview({ enabled: this.stalePreviewOn(), stack, liveMain, preview: p, mainInfo, baseMergedAtMain });
    if (d.kind === 'not-applicable') return { kind: 'not-applicable' };
    const base = { pr: stack.pr, headSha: stack.headSha, basePr: stack.basePr, baseHeadSha: stack.baseHeadSha, via,
      observedMainSha: stack.observedMainSha, liveMain, previewFirstParent: p?.parents[0] ?? null, prBaseRefOid: p?.baseSha ?? null,
      previewCommitSha: p?.commitSha ?? null, previewTree: p?.tree ?? null, testedTree: stack.testedTree,
      mainParents: mainInfo?.parents ?? null, mainTree: mainInfo?.tree ?? null };
    if (d.kind === 'refused') {
      this.noteStalePreview(stack.pr, stack.headSha, 'refused', d.reason);
      this.audit({ event: 'stacked-start-stale-preview-refused', ...base, reason: d.reason });
      return { kind: 'unavailable', reason: d.reason };
    }
    if (!this.seams.independentMergeTree) {
      this.noteStalePreview(stack.pr, stack.headSha, 'unavailable', 'git-seam-missing');
      this.audit({ event: 'stacked-start-stale-preview-refused', ...base, reason: 'git-seam-missing' });
      return { kind: 'unavailable', reason: 'git-seam-missing' };
    }
    const r: IndependentMergeResult = await this.seams.independentMergeTree({ mainSha: liveMain, headSha: stack.headSha, ancestorSha: stack.baseHeadSha })
      .catch((e): IndependentMergeResult => ({ ok: false, reason: 'merge-failed', detail: String(e).slice(0, 160), ms: 0 })); // @silent-fallback-ok: a thrown calculation gives no proof (the bounded wait continues)
    const v = decideIndependentMerge(r, { liveMainParents: mainInfo!.parents, testedTree: stack.testedTree, previewTree: p!.tree });
    const fresh = r.ok ? { computedTree: r.tree, mergeBase: r.mergeBase, gitMainParents: r.mainParents, childHasBaseHead: r.childHasBaseHead, usedAlternates: r.usedAlternates }
      : { gitRefusal: r.reason, gitDetail: r.detail ?? null };
    if (v.kind !== 'proven') {
      this.noteStalePreview(stack.pr, stack.headSha, v.kind, v.reason);
      this.audit({ event: v.kind === 'differs' ? 'stacked-start-stale-preview-differs' : 'stacked-start-stale-preview-refused', ...base, ...fresh, gitMs: r.ms, reason: v.reason });
      return v;
    }
    const okr = r as Extract<IndependentMergeResult, { ok: true }>;
    const evidence: StalePreviewEvidence = {
      basePr: stack.basePr, baseHeadSha: stack.baseHeadSha, observedMainSha: stack.observedMainSha, baseVerifiedTree: stack.baseVerifiedTree,
      stale: { previewCommitSha: p!.commitSha, previewFirstParent: p!.parents[0], previewTree: p!.tree, prBaseRefOid: p!.baseSha },
      fresh: { liveMain, mainParents: [...mainInfo!.parents], mainTree: mainInfo!.tree!, computedTree: okr.tree, mergeBase: okr.mergeBase, gitMs: okr.ms, usedAlternates: okr.usedAlternates },
      path: via, provenAt: new Date(this.now()).toISOString(),
    };
    this.noteStalePreview(stack.pr, stack.headSha, 'proven', null);
    this.audit({ event: 'stacked-start-stale-preview-checked', ...base, ...fresh, gitMs: okr.ms });
    return { kind: 'proven', evidence };
  }

  private rememberStalePreviewProof(key: string, stack: StalePreviewStack, expectedBaseSha: string): void {
    this.stalePreviewProofs.delete(key);
    this.stalePreviewProofs.set(key, { stack, expectedBaseSha });
    while (this.stalePreviewProofs.size > STALE_PREVIEW_LIMITS.maxRememberedProofs) {
      this.stalePreviewProofs.delete(this.stalePreviewProofs.keys().next().value as string);
    }
  }

  private namedFlakeRetryInput(): VerifyRunInput['namedFlakeRetry'] {
    try {
      if (this.namedFlakeRetryEnabled?.() !== true) return undefined;
    } catch {
      return undefined; // @silent-fallback-ok: an unreadable opt-in reads as off
    }
    const now = this.now();
    const history = this.readFlakyHistory();
    if (history.unreadable) {
      this.audit({ event: 'named-flake-retry-history-unreadable' });
      return { quarantined: [], unavailable: true };
    }
    const quarantined = (history.named ?? [])
      .filter((row) => row.quarantinedAt !== null && now - Date.parse(row.quarantinedAt) < FLAKY_REPEAT.windowMs)
      .map(({ file, test }) => ({ file, test }));
    return { quarantined };
  }

  private importRelatedRerunOn(): boolean {
    try { return this.importRelatedRerunEnabled ? this.importRelatedRerunEnabled() === true : false; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (the rule before this one)
  }

  private failFastOn(): boolean {
    try { return this.failFastEnabled ? this.failFastEnabled() !== false : true; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (every lane runs, today's behaviour)
  }

  /**
   * The live switch for keeping a run that survived a server restart
   * (`monitoring.localVerify.adoptRunningRun`; absent ⇒ on). Read at boot.
   */
  setAdoptRunningRunEnabled(fn: (() => boolean) | null): void { this.adoptRunningRunEnabled = fn; }
  private adoptRunningRunEnabled: (() => boolean) | null = null;
  private adoptOn(): boolean {
    try { return this.adoptRunningRunEnabled ? this.adoptRunningRunEnabled() !== false : true; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (the run is stopped and re-run, the behaviour before this feature)
  }

  // ── Change-caused failure marks (docs/specs/local-verify-change-caused-failure-mark.md) ──
  /** `monitoring.localVerify.changeCausedMarks`; absent ⇒ off: nothing is checked and the write route refuses. */
  setChangeCausedMarksEnabled(fn: (() => boolean) | null): void { this.changeCausedMarksEnabled = fn; }
  private changeCausedMarksEnabled: (() => boolean) | null = null;
  private marksOn(): boolean {
    if (!this.seams.failureMarks) return false;
    try { return this.changeCausedMarksEnabled ? this.changeCausedMarksEnabled() === true : false; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (today's behaviour)
  }
  private readonly markCache = new ChangeCausedMarkCache();
  private markOutageSince: number | null = null;
  /** Keys with a read queued or running (one at a time per key), and the reads waiting for a slot. */
  private readonly markReadsPending = new Set<string>();
  private readonly markReadQueue: Array<{ pr: number; headSha: string }> = [];
  private markReadsRunning = 0;
  private readonly markWrites = new Map<string, Promise<FailureMarkResult>>();
  private markKeyOf(pr: number, headSha: string): MarkKey { return { repo: this.cfg.repo, pr, head: headSha }; }

  /** Read one key from GitHub into the cache. A failed read changes nothing known and reports the outage once. */
  private async refreshMark(pr: number, headSha: string): Promise<void> {
    const fm = this.seams.failureMarks;
    if (!fm || !this.marksOn()) return;
    const key = this.markKeyOf(pr, headSha);
    const token = this.markCache.beginRead(key, this.now(), this.leaseState().epoch);
    try { await this.readMarkInto(fm, key, token, pr, headSha); } finally { this.markCache.noteFinished(token); }
  }

  private async readMarkInto(fm: FailureMarkSeams, key: MarkKey, token: { key: string; seq: number; at: number; epoch: number | null }, pr: number, headSha: string): Promise<void> {
    const [listing, trusted] = await Promise.all([
      fm.listComments(pr).catch(() => null), // @silent-fallback-ok: a failed listing is a failed read (unknown), reported once below
      fm.trustedUserId().catch(() => null), // @silent-fallback-ok: an unreadable identity is a failed read (unknown), reported once below
    ]);
    const result = readMark(listing, key, trusted);
    if (result.state === 'failed') {
      if (this.markOutageSince === null) {
        this.markOutageSince = this.now();
        this.audit({ event: 'change-caused-marks-unreadable', pr, headSha, reason: result.reason });
        sendToDegradationReporter(this.seams.onDegradation, 'change-caused marks', 'admit unknown heads as before; the held-on-arrival check covers them');
      }
      return;
    }
    if (this.markOutageSince !== null) {
      this.audit({ event: 'change-caused-marks-readable', outageMs: this.now() - this.markOutageSince });
      this.markOutageSince = null;
    }
    this.markCache.applyRead(token, result, this.leaseState().epoch);
  }

  /** The one exact-key guard. Reads only the cache, never GitHub. */
  private changeCausedBlock(pr: number, headSha: string): boolean {
    return this.marksOn() && this.markCache.state(this.markKeyOf(pr, headSha)) === 'marked';
  }

  /**
   * A queued PR entry this machine must not select now (local start or peer hand-off): it is marked, or
   * no read begun under the CURRENT lease epoch has finished for it. A stale entry is held and its read
   * is started; when the read finishes (marked, not marked, or failed and so unknown) the pump runs again.
   * Main is never held.
   */
  private markHolds(e: QueueEntry): boolean {
    if (e.kind === 'main' || e.peerAttempt || !this.marksOn()) return false;
    if (this.changeCausedBlock(e.pr, e.headSha)) return true;
    if (this.markCache.readIn(this.markKeyOf(e.pr, e.headSha), this.leaseState().epoch)) return false;
    this.queueMarkRead(e.pr, e.headSha);
    return true;
  }

  /** Start a read for the key unless one is already queued or running; at most `readsAtOnce` run together. */
  private queueMarkRead(pr: number, headSha: string): void {
    const k = markKey(this.markKeyOf(pr, headSha));
    if (this.markReadsPending.has(k)) return;
    this.markReadsPending.add(k);
    this.markReadQueue.push({ pr, headSha });
    this.drainMarkReads();
  }

  private drainMarkReads(): void {
    while (this.markReadsRunning < CHANGE_CAUSED_MARKS.readsAtOnce && this.markReadQueue.length > 0) {
      const { pr, headSha } = this.markReadQueue.shift()!;
      this.markReadsRunning++;
      void this.refreshMark(pr, headSha).catch(() => undefined).finally(() => { // @silent-fallback-ok: refreshMark reports its own failures; a throw leaves the key unread in this epoch, so it is read again
        this.markReadsRunning--;
        this.markReadsPending.delete(markKey(this.markKeyOf(pr, headSha)));
        if (!this.stopped) {
          // The lease moved while this read was out: it cannot count, so a queued entry is read again now
          // (once per lease change; a read that finishes in the current epoch, even a failed one, ends it).
          if (this.marksOn() && !this.markCache.readIn(this.markKeyOf(pr, headSha), this.leaseState().epoch)
            && this.queue.some((e) => e.kind !== 'main' && !e.remote && !e.peerAttempt && e.pr === pr && e.headSha === headSha)) {
            this.queueMarkRead(pr, headSha);
          }
          this.sweepMarkedQueued();
          this.pump();
        }
        this.drainMarkReads();
      });
    }
  }

  /** Remove every marked PR entry from the queue (and so from capacity). Running, reserved and peer work is left alone. */
  private sweepMarkedQueued(): void {
    if (!this.marksOn()) return;
    let removed = false;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const e = this.queue[i];
      if (e.kind === 'main' || e.remote || e.peerAttempt || !this.changeCausedBlock(e.pr, e.headSha)) continue;
      this.queue.splice(i, 1);
      this.audit({ event: 'dequeued', pr: e.pr, reason: 'change-caused-failure', headSha: e.headSha });
      removed = true;
    }
    if (removed) this.persistQueue();
  }

  /**
   * On becoming lease holder: start a read of every queued PR key, whatever its age. Selection holds each
   * entry until a read begun in this epoch has finished (markHolds), so a pass that overlaps an earlier
   * one, or a lease change during a pass, can never let a read from an older epoch count.
   */
  private async refreshQueuedMarks(): Promise<void> {
    if (!this.marksOn()) return;
    for (const e of this.queue) {
      if (e.kind === 'main' || e.remote || e.peerAttempt) continue;
      this.queueMarkRead(e.pr, e.headSha);
    }
  }

  /**
   * Keys whose post may have landed without a confirming read (written BEFORE each post, kept across
   * restarts). Such a key is never posted again by this machine: a later call reads, and only a read
   * that finds the mark clears it; otherwise it answers mark-unconfirmed with a manual hold.
   */
  private markPostsPendingCache: Set<string> | null = null;
  private get markPostsPendingPath(): string { return path.join(this.lvStateDir, 'mark-posts-pending.json'); }
  /**
   * The pending set, or null when the record exists but cannot be read or is not the exact shape. Only a
   * missing file (first use) starts empty. A null answer refuses every write and leaves the file alone;
   * it is read again on the next write, so a repaired file is picked up. Admissions never read it.
   */
  private markPostsPending(): Set<string> | null {
    if (this.markPostsPendingCache) return this.markPostsPendingCache;
    let text: string;
    try { text = fs.readFileSync(this.markPostsPendingPath, 'utf-8'); } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') return null;
      this.markPostsPendingCache = new Set();
      return this.markPostsPendingCache;
    }
    try {
      const v = JSON.parse(text) as { v?: unknown; keys?: unknown };
      if (!v || v.v !== 1 || !Array.isArray(v.keys) || !v.keys.every((x) => typeof x === 'string')) return null;
      this.markPostsPendingCache = new Set(v.keys as string[]);
      return this.markPostsPendingCache;
    } catch { return null; } // @silent-fallback-ok: a damaged record refuses every write (pending-unreadable)
  }
  /** Persist the pending set; false when it could not be written (the caller then does not post). */
  private saveMarkPostsPending(): boolean {
    const pend = this.markPostsPending();
    if (!pend) return false;
    try {
      SafeFsExecutor.atomicWriteJsonSync(this.markPostsPendingPath, { v: 1, keys: [...pend] },
        { operation: 'local-verify:mark-posts-pending', mode: 0o600 });
      return true;
    } catch { return false; } // @silent-fallback-ok: an unwritable record refuses the post (mark-unwritable)
  }

  /** Only a failed full run of exactly this key, on this machine, of any verifier version, can back a mark. */
  private retainedFailedFullRun(pr: number, headSha: string, failureRef: string): boolean {
    return this.readJournal().some((l) => {
      const r = l.record;
      return r.repo === this.cfg.repo && r.pr === pr && r.headSha === headSha && r.outcome === 'failure' && r.kind !== 'main'
        && l.source !== 'derived' && !r.shortRun && !(r.preflight?.mode === 'enforce' && r.preflight.reason === 'preflight-red')
        && failureRefOf(r) === failureRef;
    });
  }

  /**
   * Write the mark for one exact head (POST /local-verify/failure-marks). Only the lease holder, only a
   * CHANGE-TRIGGERED failure backed by a retained failed full run, only on a change our own publisher
   * opened. One write per key at a time; a lost answer is reconciled by a read, never reposted blindly.
   */
  async writeFailureMark(req: { pr: number; headSha: string; classification: string; failureRef: string }): Promise<FailureMarkResult> {
    if (!this.marksOn()) return { ok: false, code: 'disabled' };
    if (this.cfg.peerOnly) return { ok: false, code: 'peer-only' };
    if (this.stopped) return { ok: false, code: 'stopping' };
    if (req.classification !== 'CHANGE-TRIGGERED') return { ok: false, code: 'wrong-classification' };
    const k = markKey(this.markKeyOf(req.pr, req.headSha));
    const running = this.markWrites.get(k);
    if (running) return running;
    const p = this.doWriteFailureMark(req).finally(() => { this.markWrites.delete(k); });
    this.markWrites.set(k, p);
    return p;
  }

  private async doWriteFailureMark(req: { pr: number; headSha: string; failureRef: string }): Promise<FailureMarkResult> {
    const fm = this.seams.failureMarks!;
    const hold = { manualHold: true as const };
    const key = this.markKeyOf(req.pr, req.headSha);
    const lease = this.leaseState();
    if (!lease.holds) return { ok: false, code: 'not-lease-holder' };
    if (!this.retainedFailedFullRun(req.pr, req.headSha, req.failureRef)) return { ok: false, code: 'no-retained-failure', ...hold };
    // The acting account must be the configured login, read fresh (a rotated credential is seen).
    const trusted = await fm.trustedUserId().catch(() => null); // @silent-fallback-ok: an unverified identity refuses the write with a manual hold
    if (trusted === null) return { ok: false, code: 'identity-unverified', ...hold };
    const target = async (): Promise<FailureMarkResult | null> => {
      const v = await fm.readPr(req.pr).catch(() => null); // @silent-fallback-ok: an unreadable PR refuses the write with a manual hold
      if (!v) return { ok: false, code: 'pr-unreadable', ...hold };
      if (v.state !== 'open') return { ok: false, code: 'pr-closed' };
      if (v.headSha !== req.headSha) return { ok: false, code: 'head-moved' };
      if (v.openerId === null) return { ok: false, code: 'opener-unreadable', ...hold };
      // A comment on anyone else's change is a message to a person, which is the owner's to approve.
      if (v.openerId !== trusted) return { ok: false, code: 'not-own-change', ...hold };
      return null;
    };
    const leaseMoved = (): boolean => { const l = this.leaseState(); return !l.holds || l.epoch !== lease.epoch; };
    const marked = (status: 'marked' | 'already-marked'): FailureMarkResult => {
      this.markCache.noteMarked(key, this.now(), this.leaseState().epoch);
      this.audit({ event: 'change-caused-mark', status, pr: req.pr, headSha: req.headSha, failureRef: req.failureRef });
      this.waiting.remove(req.pr, 'change-caused-failure');
      this.sweepMarkedQueued();
      return { ok: true, status, pr: req.pr, headSha: req.headSha };
    };
    const alert = (code: 'mark-unconfirmed' | 'mark-unwritable' | 'pending-unreadable', detail: string): FailureMarkResult => {
      this.audit({ event: 'change-caused-mark-failed', code, pr: req.pr, headSha: req.headSha, detail: detail.slice(0, 200) });
      sendToDegradationReporter(this.seams.onDegradation, 'change-caused mark write', 'hold the head by hand');
      return { ok: false, code, ...hold };
    };
    const read = async () => readMark(await fm.listComments(req.pr).catch(() => null), key, trusted); // @silent-fallback-ok: a failed listing is a failed read, handled by each caller
    const pendingKey = markKey(key);
    const settle = (): void => {
      if (this.markPostsPending()?.delete(pendingKey)) this.saveMarkPostsPending();
    };
    if (!this.markPostsPending()) return alert('pending-unreadable', 'the pending-post record exists but cannot be read; it is left as it is');
    const before = await target();
    if (before) return before;
    const existing = await read();
    if (existing.state === 'marked') { settle(); return marked('already-marked'); }
    if (existing.state === 'failed') return { ok: false, code: 'marks-unreadable', ...hold };
    // An earlier post of this key may still land: never post it again; a read that finds it clears this.
    const pendNow = this.markPostsPending();
    if (!pendNow) return alert('pending-unreadable', 'the pending-post record exists but cannot be read; it is left as it is');
    if (pendNow.has(pendingKey)) return alert('mark-unconfirmed', 'an earlier post of this version was never confirmed');
    // The lease and the live head again, immediately before the post.
    if (leaseMoved()) return { ok: false, code: 'lease-lost' };
    const again = await target();
    if (again) return again;
    if (leaseMoved()) return { ok: false, code: 'lease-lost' };
    const body = markBody(key, evidenceHash(req.failureRef));
    // Run by the seam after its last await (the identity read through the pinned GitHub environment)
    // and immediately before the POST: the lease, the switch and stopping, then the pending record, so
    // a crash, restart or retry can never post this key a second time.
    let sent = false;
    const beforePost = (): string | null => {
      if (leaseMoved()) return 'lease-lost';
      if (!this.marksOn()) return 'disabled';
      if (this.stopped) return 'stopping';
      const pend = this.markPostsPending();
      if (!pend) return 'pending-unreadable';
      if (pend.has(pendingKey)) return 'mark-unconfirmed';
      pend.add(pendingKey);
      if (!this.saveMarkPostsPending()) { pend.delete(pendingKey); return 'mark-unwritable'; }
      sent = true;
      return null;
    };
    const post = await fm.postComment(req.pr, body, { expectedUserId: trusted, beforePost })
      .catch((e) => ({ ok: false as const, ambiguous: sent, detail: String(e), ...(sent ? {} : { notSent: true as const }) }));
    if (!post.ok && post.notSent) {
      switch (post.detail) {
        case 'lease-lost': return { ok: false, code: 'lease-lost' };
        case 'disabled': return { ok: false, code: 'disabled' };
        case 'stopping': return { ok: false, code: 'stopping' };
        case 'identity-unverified': return { ok: false, code: 'identity-unverified', ...hold };
        case 'pending-unreadable': return alert('pending-unreadable', 'the pending-post record exists but cannot be read; it is left as it is');
        case 'mark-unconfirmed': return alert('mark-unconfirmed', 'an earlier post of this version was never confirmed');
        default: return alert('mark-unwritable', post.detail);
      }
    }
    if (post.ok) {
      settle();
      // GitHub names the account that wrote it: a comment by any other account is not a mark.
      if (post.authorId !== trusted) return alert('mark-unwritable', 'the comment was written by another account');
      return marked('marked');
    }
    if (!post.ambiguous) { settle(); return alert('mark-unwritable', post.detail); }
    // It may have landed, now or later: only a read decides, and this key is never posted again here.
    const after = await read();
    if (after.state === 'marked') { settle(); return marked('marked'); }
    return alert('mark-unconfirmed', post.detail);
  }

  setPreflightMode(fn: (() => unknown) | null): void { this.preflightModeSetting = fn; }

  setRuleTestsFirst(fn: (() => unknown) | null): void { this.ruleTestsFirstSetting = fn; }
  /** `monitoring.localVerify.shortRunTestsDocs` (src/localVerify/shortRun.ts): absent or `on` ⇒ on. */
  setShortRunTestsDocs(fn: (() => unknown) | null): void { this.shortRunSetting = fn; }

  /** Whether PR verifies here may take the short run. No setter wired ⇒ off; an unreadable setting ⇒ off. */
  private shortRunOn(): boolean {
    if (!this.shortRunSetting) return false;
    try { return parseShortRunSetting(this.shortRunSetting()) === 'on'; } catch { return false; } // @silent-fallback-ok: an unreadable switch keeps the full run
  }

  /** 'observe' or 'enforce' only when set exactly; anything else (or an unreadable setting) is 'off'. */
  private ruleTestsFirstMode(): 'off' | 'observe' | 'enforce' {
    try {
      const mode = this.ruleTestsFirstSetting?.();
      return mode === 'observe' || mode === 'enforce' ? mode : 'off';
    } catch { return 'off'; } // @silent-fallback-ok: unreadable tuning keeps the optional check dark
  }

  private preflightMode(): 'off' | 'observe' | 'enforce' {
    try {
      const mode = this.preflightModeSetting?.();
      return mode === 'enforce' && (!this.preflightReplays || !this.preflightReplays.hasCapacityForNew()
        || this.preflightReplays.list().some((r) => r.state === 'blocked'))
        ? 'observe' : mode === 'observe' || mode === 'enforce' ? mode : 'off';
    } catch { return 'off'; } // @silent-fallback-ok: unreadable tuning keeps the optional check dark
  }

  /** The live kill switch for the main-red hold (`monitoring.localVerify.mainRedHold`; absent ⇒ on). */
  setMainRedHoldEnabled(fn: (() => boolean) | null): void { this.mainRedHoldEnabled = fn; }

  private mainRedHoldOn(): boolean {
    try { return this.mainRedHoldEnabled ? this.mainRedHoldEnabled() !== false : true; } catch { return true; } // @silent-fallback-ok: an unreadable switch reads as on (the hold is the safe default: it only delays doomed runs)
  }

  /** The line may admit PR verifies: main is healthy, or its repair landed on the exact verified tree (main health itself is unchanged). */
  private lineHealthy(): boolean {
    if (this.health.isHealthy()) return true;
    return this.liftApplies();
  }

  /** The lift holds only while main is still exactly the head whose tree was verified (Scaling: a later head was never shown to match). */
  private liftApplies(): boolean {
    const lift = this.recoveryLift;
    return lift !== null && lift.redHead === this.health.snapshot().redHead && lift.head === this.mainObs.head;
  }

  /** The main-red hold over the current queue (pure decision over health, the kept failure detail and the queue). */
  private holdDecision(): MainRedHoldDecision {
    const h = this.health.snapshot();
    const asInput = (e: QueueEntry) => ({ pr: e.pr, kind: e.kind, files: e.files ?? null, text: e.text ?? '' });
    const f = this.inFlight;
    return decideMainRedHold({
      enabled: this.mainRedHoldOn(),
      health: { state: h.state, redHead: h.redHead },
      failure: this.mainFailure,
      queue: this.queue.map(asInput),
      inFlight: f && !f.cancelled ? asInput(f.entry) : null,
      remembered: [...this.repairSeen.values()],
      liftedRedHead: this.liftApplies() ? this.recoveryLift!.redHead : null,
    });
  }

  /** The hold as the read surface shows it (null when inactive). */
  mainRedHold(): (MainRedHoldInfo & { since: string | null }) | null {
    const d = this.holdDecision();
    if (!d.active) return null;
    return { ...this.holdInfo(d), since: this.mainFailure ? this.mainFailure.recordedAt : null };
  }

  private holdInfo(d: Extract<MainRedHoldDecision, { active: true }>): MainRedHoldInfo {
    const active = this.queue.find(e => e.remote?.dispatched.confirmationFull);
    const pending = active?.remote?.state === 'sending';
    const detail = active
      ? `The full check of #${active.pr} ${pending ? 'has been offered but is unconfirmed' : 'was accepted by the peer'}. A repair has priority at the next free start.`
      : this.spareSpent !== null ? `The one confirmation offer was spent on #${this.spareSpent}.`
      : this.spare && !d.repairPrs.length ? 'One full peer offer remains subject to the live confirmation and repair checks.' : '';
    return {
      reason: 'main-red', state: d.state as 'main-suspect' | 'main-red', redHead: d.redHead, failingFiles: d.failingFiles,
      repairPrs: d.repairPrs.map((r) => r.pr),
      heldPrs: d.heldPrs.filter(h => h.pr !== active?.pr).map(h => h.pr),
      detail: detail ? `Main is ${d.state === 'main-red' ? 'red' : 'being checked again'} after a failure in ${d.failingFiles.join(', ')}. ${detail}` : holdReasonText(d),
    };
  }

  /** The repair/held split for a failure over the queue as it is now (for the main-red signal's detail). */
  private holdLists(f: MainFailureDetail): { failingFiles: string[]; repairPrs: number[]; heldPrs: number[] } {
    const repairPrs: number[] = [];
    const heldPrs: number[] = [];
    for (const e of this.queue) {
      if (e.kind === 'main') continue;
      (repairVerdict({ files: e.files ?? null, text: e.text ?? '' }, f.files).candidate ? repairPrs : heldPrs).push(e.pr);
    }
    return { failingFiles: [...f.files], repairPrs, heldPrs };
  }

  /** The merge line's state: wired or not, the live switch, the open hold, and the hand-off counters (`merged` counts acted hand-offs). */
  mergeLine(): { wired: boolean; enabled: boolean; hold: { pr: number; headSha: string; since: string } | null; handoffs: number; merged: number; lastOutcome: string | null; lastPr: number | null;
    readRetries: ReturnType<HandoffReadRetryStore<LocalVerifyRecord>['list']>;
    readRetryEnded: ReturnType<HandoffReadRetryStore<LocalVerifyRecord>['ended']> } {
    const h = this.mergeHold;
    return {
      wired: this.mergeHandoff !== null,
      enabled: this.mergeHandoff !== null && this.mergeLineOn(),
      hold: h ? { pr: h.pr, headSha: h.headSha, since: new Date(h.since).toISOString() } : null,
      ...this.mergeLineStats,
      // Greens kept for one retry after a transient read failure, with why and until when.
      readRetries: this.handoffReadRetry.list(),
      // How kept greens ended without a retry (expired, evicted, invalidated, exhausted): each one is
      // left to the ordinary watcher, which can only see it once watcher paging is complete.
      readRetryEnded: this.handoffReadRetry.ended(),
    };
  }

  // ---- read surface ----

  getRecord(pr: number, headSha: string, baseRefName: string): LocalVerifyRecord | null {
    try {
      if (this.stackDependencyBlocks(pr, headSha)) return null;
      const record = this.index.get(recordKey(this.cfg.repo, pr, headSha, baseRefName)) ?? null;
      if (record?.outcome === 'success') {
        const differentBase = (e: Pick<QueueEntry, 'headSha' | 'baseRefName' | 'baseSha'>) =>
          e.headSha === headSha && e.baseRefName === baseRefName && e.baseSha !== record.baseSha;
        const replaces = (e: QueueEntry) => e.pr === pr && differentBase(e);
        const held = this.operator.get(pr)?.hold?.entry;
        if ((held && differentBase(held)) || (this.inFlight && replaces(this.inFlight.entry)) || this.queue.some(replaces)) return null;
      }
      return record;
    } catch { return null; }
  }

  snapshot(): { queue: Array<QueueEntry & { held?: { reason: 'main-red'; why: 'no-overlap' | 'files-unknown' } }>; inFlight: { pr: number; headSha: string; kind?: 'main'; attemptRef: string; cancelling?: true; replacementQueued?: true; stopWithheld?: string } | null; blocked: boolean; verifierHold: { since: string; detail: string; where: VerifierHold['where'] } | null; records: number; flakyFiles: Record<string, { count: number; lastSeen: string; lane: string }>; mergeLine: ReturnType<LocalVerifyService['mergeLine']>; mainRedHold: ReturnType<LocalVerifyService['mainRedHold']>; peers: ReturnType<LocalVerifyService['peersInfo']>; waiting: Array<Waiter & { live: boolean }>; operator?: OperatorQueueView; preflight: { mode: 'off' | 'observe' | 'enforce'; replayStoreReady: boolean; replays: Array<{ pr: number; headSha: string; baseRefName: string; state: PreflightReplay['state']; admissionAttempts: number; executionAttempts: number; blockedReason?: string }> }; likelyFailingFirst: ReturnType<LocalVerifyService['likelyFailingFirstStatus']> } {
    const h = this.verifierHold;
    const hold = this.holdDecision();
    const heldWhy = new Map<number, 'no-overlap' | 'files-unknown'>(hold.active ? hold.heldPrs.map((x) => [x.pr, x.reason] as const) : []);
    const operator = this.operatorQueue();
    return {
      // Present only while the queue controls are on: the changes the operator holds and fronts.
      ...(operator ? { operator } : {}),
      // `text` (the PR body) stays out of the read surface; `files` is bounded and useful.
      queue: this.queue.map((e) => { const { text: _t, ...rest } = e; void _t; const why = e.remote?.dispatched.confirmationFull ? undefined : heldWhy.get(e.pr); return why && e.kind !== 'main' ? { ...rest, held: { reason: 'main-red' as const, why } } : { ...rest }; }),
      mainRedHold: hold.active ? { ...this.holdInfo(hold), since: this.mainFailure ? this.mainFailure.recordedAt : null } : null,
      preflight: { mode: this.preflightMode(), replayStoreReady: this.preflightReplays !== null,
        replays: this.preflightReplays?.list().filter((r) => r.state !== 'completed').map((r) => ({ pr: r.pr, headSha: r.headSha, baseRefName: r.baseRefName,
          state: r.state, admissionAttempts: r.admissionAttempts, executionAttempts: r.executionAttempts,
          ...(r.blockedReason ? { blockedReason: r.blockedReason } : {}) })) ?? [] },
      inFlight: this.inFlight
        ? { pr: this.inFlight.entry.pr, headSha: this.inFlight.entry.headSha, ...(this.inFlight.entry.kind ? { kind: this.inFlight.entry.kind } : {}),
          attemptRef: attemptRef(this.inFlight.token), ...(this.inFlight.cancelled ? { cancelling: true as const } : {}), ...(this.inFlight.replacement ? { replacementQueued: true as const } : {}),
          ...(this.inFlight.adoptedWithheld ? { stopWithheld: this.inFlight.adoptedWithheld } : {}) }
        : null,
      blocked: this.blockedBy !== null || this.peerRecoveryBlocked || this.reapingSlots,
      verifierHold: h ? { since: new Date(h.since).toISOString(), detail: h.detail, where: h.where } : null,
      records: this.index.size,
      flakyFiles: this.flakyFiles(),
      mergeLine: this.mergeLine(),
      peers: this.peersInfo(),
      waiting: this.waiting.list(),
      likelyFailingFirst: this.likelyFailingFirstStatus(),
    };
  }

  /**
   * The age of the oldest `main` merge with no green verify after it. `atLeast`: the age is
   * unknown and `since` is only a lower bound, so it reads "at least", never an exact age or zero.
   */
  mainUnverifiedAge(): { since: number | null; atLeast: boolean } {
    const a = this.health.unverifiedAge();
    return a.unknownSince !== null ? { since: a.unknownSince, atLeast: true } : { since: this.mainObs.oldestUnverifiedAt, atLeast: false };
  }

  /** Main health (the machine state, not whether an attention item is open). */
  mainHealth(): MainHealthSnapshot & { currentMainHead: string | null; pendingMainHead: string | null; mainInFlight: string | null; localBaseline: { completedAt: number | null; due: boolean; credits: number } | null } {
    const pending = this.queue.find((e) => e.kind === 'main' && !e.remote);
    return {
      ...this.health.snapshot(),
      currentMainHead: this.mainObs.head,
      pendingMainHead: pending?.headSha ?? null,
      mainInFlight: this.inFlight?.entry.kind === 'main' ? this.inFlight.entry.headSha : (this.remoteMain()?.headSha ?? null),
      localBaseline: this.cfg.peerOnly ? null : {
        completedAt: this.localMainBaselineAt, due: this.mainBaselineRequired(), credits: this.equalTreeMainCredits,
      },
    };
  }

  /** True while a verify of exactly (pr, head) is queued or running. */
  isVerifying(pr: number, headSha: string): boolean {
    const f = this.inFlight;
    if (f && !f.cancelled && f.entry.kind !== 'main' && f.entry.pr === pr && f.entry.headSha === headSha) return true;
    return this.queue.some((e) => e.kind !== 'main' && e.pr === pr && e.headSha === headSha);
  }

  /** Resolves when pending main-health work (ancestry checks, re-runs) has settled (tests). */
  async settle(): Promise<void> {
    while (this.pendingMainWork.length) await Promise.allSettled(this.pendingMainWork.splice(0));
  }

  /** Resolves when nothing is running (tests and shutdown). */
  whenIdle(): Promise<void> {
    if (!this.inFlight) return Promise.resolve();
    return new Promise((r) => { this.idleWaiters.push(r); });
  }

  // ---- boot ----

  async boot(): Promise<void> {
    if (!this.cfg.peerOnly) this.loadStackIntents(); // before replay, index, or any other ordinary admission
    this.auditBoot();
    this.spare = null;
    this.resetMainCreditBudget('service-boot');
    this.health.load();
    this.restoreEqualTreeRetryHistory();
    this.mainFailure = this.readMainFailure();
    this.mainObs.immediate = true; // the boot-time `main` verify skips the debounce
    // Order matters: the orphan reap runs first, and a still-blocked reap keeps every
    // restored entry waiting (pump refuses while blockedBy is set).
    try {
      if (await this.reapOrphan({ allowAdopt: true }) !== 'incomplete') {
        await reconcileTrialScopes(this.cfg.stateDir);
        finalizeInterruptedTrials(this.cfg.stateDir, this.cfg.machineId);
      }
      this.loadPeerState(); // after the reap: an interrupted peer attempt is tombstoned, never resumed
      await this.sweepLeftovers('boot');
      this.reconcileLocalPublication();
      await this.rebuildIndex();
      if (!this.cfg.peerOnly) this.restoreStranded();
      if (!this.cfg.peerOnly) await this.reconcilePreflightReplays();
      if (!this.cfg.peerOnly) this.waiting.load();
      if (!this.cfg.peerOnly) this.loadStackProvisional(); // the durable provisional greens: re-proved by the tick, never indexed
      if (!this.cfg.peerOnly) {
        await this.restoreQueue();
        // Unreserved main work is reconstructed, never restored from the PR queue.
        const pin = this.mainConfirmationHead();
        if (pin) {
          this.stalledConfirmation = pin; // a previous process may have raised the attention item
          this.enqueueMain(pin, 'rerun', true, undefined, 'restore-confirmation', false);
        }
      }
      if (!this.cfg.peerOnly) this.reconcileStackIntentsAtBoot();
      if (!this.cfg.peerOnly) await this.bootOperator();
    } finally {
      // The restore normally settles a live run the reap decided to keep (kept, or stopped when
      // nothing in the saved queue claims it). If the boot did not get that far, the run is
      // stopped as before this feature: nothing may stay waiting on it.
      if (this.adoptable) await this.stopUnadopted(this.adoptable, 'boot-did-not-finish');
    }
    this.scheduleReplayAdmission();
  }

  /**
   * The restart hold for the AutoUpdater: while a verify runs, an update restart
   * waits until the run's own ceiling (capped by `maxDeferralMs`). Manual applies
   * keep the hold unless their caller explicitly requests a forced restart.
   */
  restartHolds(maxDeferralMs: number): RestartHold[] {
    if (this.stopped) return [];
    const now = this.now();
    const holds: RestartHold[] = [];
    const f = this.inFlight;
    if (f && !f.cancelled) {
      const what = f.entry.kind === 'main' ? `main ${f.entry.headSha.slice(0, 12)}` : `PR #${f.entry.pr} at ${f.entry.headSha.slice(0, 12)}`;
      holds.push({
        name: f.entry.kind === 'main' ? 'local-verify:main' : `local-verify:pr-${f.entry.pr}`,
        until: restartHoldUntil(f.startedAt, now, maxDeferralMs, f.preflightAllowanceMs),
        reason: `a local verify of ${what} is running`,
      });
    }
    // The updater runs in this process, so this hold takes effect on the first restart after
    // install. The peer-hold file alone is not enough: its other reader, the lifeline's
    // supervisor, stays on the code it started with and restarted past the file on 2026-11-06.
    for (const a of this.qualifyingPeerAttempts(now)) {
      holds.push({
        name: `local-verify:peer-pr-${a.pr}`,
        until: Math.min(peerEntryHoldBound(a.sentAt, a.holdUntil), now + maxDeferralMs),
        reason: `a peer verify of PR #${a.pr} is running`,
      });
    }
    // A green run's merge in progress: a restart now loses the merge (the hand-off fails while the
    // server stops, and a changed verifier no longer counts the record). Short and bounded.
    const m = this.mergeHold;
    if (m && m.since + MERGE_HANDOFF_RESTART_HOLD_MS > now) {
      holds.push({
        name: `local-verify:merge-pr-${m.pr}`,
        until: Math.min(m.since + MERGE_HANDOFF_RESTART_HOLD_MS, now + maxDeferralMs),
        reason: `PR #${m.pr} passed its verify and its merge is in progress`,
      });
    }
    return holds;
  }

  /**
   * Restore the durable queue written before the last stop. An entry is dropped when its
   * PR is closed or its head (or base branch) moved since; one already recorded is not
   * re-queued. An unreadable PR is kept (it refuses at request time if it stays so).
   */
  async restoreQueue(): Promise<{ restored: number; dropped: number }> {
    const run = this.doRestoreQueue();
    this.restoring = run;
    try {
      return await run;
    } finally {
      this.restoring = null;
      this.sweepOperatorHeld(); // a restored entry of a held change goes to held, never back to the queue
      this.persistQueue(); // the next tick (or request) starts work: never before the boot finishes
    }
  }

  private async doRestoreQueue(): Promise<{ restored: number; dropped: number }> {
    const saved = this.readQueueFile();
    this.queueRestoredAt = this.now();
    let restored = 0;
    const drops = { closed: 0, 'head-or-base-moved': 0, 'already-recorded': 0, duplicate: 0, 'queue-full': 0, 'server-restarted': 0, 'replay-managed': 0, 'stack-dependency-held': 0, 'change-caused-failure': 0 };
    for (const e of saved) {
      if (e.kind === 'main') {
        // A `main` verify reserved for a peer comes back reserved, so polling resumes on the same
        // attempt (the peer is still running it). Never two; an unreserved one is re-derived.
        // A `main` entry the reconcile loop queued meanwhile stays pending behind it.
        if (e.remote && !this.remoteMain() && this.inFlight?.entry.kind !== 'main') {
          this.queue.push({
            id: crypto.randomBytes(6).toString('hex'), pr: MAIN_VERIFY_PR, headSha: e.headSha, baseSha: e.baseSha, baseRefName: 'main',
            firstQueuedAt: e.firstQueuedAt, attempts: e.attempts, errorRetries: e.errorRetries, starvedRaised: false,
            priority: MAIN_VERIFY_LIMITS.priority, kind: 'main', remote: e.remote,
            ...(e.remoteAttempts ? { remoteAttempts: e.remoteAttempts } : {}),
            ...(e.peerRefunded ? { peerRefunded: true as const } : {}),
          });
          restored++;
        } else {
          // Never two reservations (the service never writes two). The peer client is not wired
          // yet at boot, so a dropped one is not cancelled: it ends at the peer's own run bound.
          this.audit({ event: 'queue-restore-dropped', kind: 'main', headSha: e.headSha, reason: !e.remote ? 'unreserved' : this.inFlight?.entry.kind === 'main' ? 'main-running-here' : 'duplicate' });
        }
        continue;
      }
      if (this.queue.some((q) => q.pr === e.pr) || (this.inFlight && this.inFlight.entry.pr === e.pr)) { drops.duplicate++; continue; }
      const replay = this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, pr: e.pr, headSha: e.headSha,
        baseRefName: e.baseRefName, policyHash: this.policyHash }));
      // The replay marker is the durable admission authority. A queued copy from
      // before a restart must not bypass its backoff or execution breaker. The
      // replay admission loop will re-read the PR and requeue when due.
      if (replay && (replay.state === 'pending' || replay.state === 'retryable-error' || e.inFlight)) {
        drops['replay-managed']++;
        this.audit({ event: 'queue-restore-dropped', pr: e.pr, headSha: e.headSha, reason: 'replay-managed', replayState: replay.state });
        continue;
      }
      const open = await this.seams.isPrOpen(e.pr).catch(() => null);
      const view = open === false ? null : await this.readCoordinatorPr(e.pr).catch(() => null);
      // Never convert an interrupted stack to an unguarded ordinary entry, even if its intent was lost.
      if (e.stack && !this.stackDependencies.pins.has(e.pr)) {
        this.stackDependencies.bind({ ...e.stack, pr: e.pr, headSha: e.headSha }, e);
        this.persistStackIntents();
      }
      if (!e.stack && this.stackDependencyBlocks(e.pr, e.headSha)) {
        drops['stack-dependency-held']++;
        this.audit({ event: 'queue-restore-dropped', pr: e.pr, headSha: e.headSha, reason: 'stack-dependency-held' });
        this.oweStackFallback(e.pr, e.headSha, 'stack-dependency-held');
        continue;
      }
      const recorded = this.getRecord(e.pr, e.headSha, e.baseRefName);
      // A closed peer run can still be occupying its slot. Restore its reservation for reconciliation.
      const why = e.remote && ((e.stack && this.retiringStack(e)) || this.pairs.forAttempt(e.remote.attemptId)) ? null
        : open === false && e.remote && !e.kind && !e.stack && !e.remote.trialReceiptExpected
        && e.baseRefName === 'main' && !e.remote.dispatched.stackPin ? null
        : open === false ? 'closed'
        : view && (view.headRefOid !== e.headSha || view.baseRefName !== e.baseRefName) ? 'head-or-base-moved'
          : recorded?.outcome === 'success' && recorded.baseSha === e.baseSha ? 'already-recorded' : null;
      if (why) {
        drops[why]++;
        this.audit({ event: 'queue-restore-dropped', pr: e.pr, headSha: e.headSha, reason: why });
        if (why === 'closed') this.operatorOnClosed(e.pr);
        continue;
      }
      const restoredPriority = view ? prPriority(view) : (e.priority === QUEUE_PRIORITY.mergeThroughput ? QUEUE_PRIORITY.mergeThroughput : QUEUE_PRIORITY.ordinary);
      // What was durably queued comes back, bounded by the largest cap any entry could have been
      // admitted under (labelled overflow included): restoring the labelled entries first must not
      // push ordinary entries that were legitimately queued below the cap out of the queue.
      // +1: the run interrupted by the restart comes back at the head on top of a full overflow.
      // Entries an operator front or release admitted over the cap are restored too (their own bounded overflow).
      if (this.prQueueLength() >= capFor(QUEUE_PRIORITY.mergeThroughput, MAX_QUEUE_CAP) + 1 + this.operatorRestoreAllowance()) { drops['queue-full']++; continue; }
      const entry: QueueEntry = {
        id: crypto.randomBytes(6).toString('hex'), pr: e.pr, headSha: e.headSha,
        // The saved base, never the PR view's `baseRefOid`: that is the base as of the PR's last
        // update and can be hours or days stale (see LocalVerifyServiceSeams.baseHead). Restoring it
        // put two runs on a main from seven hours earlier (2026-11-13 18:50Z, PRs 3137 and 3096:
        // both failed, one on a flake fixed on main that morning). The saved base is the newest this
        // service resolved, and the pre-start refresh below re-reads today's head before any run.
        // A reserved entry keeps the base it was dispatched with (the marker's snapshot decides import).
        baseSha: e.baseSha,
        baseRefName: e.baseRefName, firstQueuedAt: e.firstQueuedAt, firstObservedAt: e.firstObservedAt, attempts: e.attempts,
        errorRetries: e.errorRetries, starvedRaised: e.starvedRaised,
        ...(e.firstRefusedAt !== undefined ? { firstRefusedAt: e.firstRefusedAt } : {}),
        // An unreadable view keeps the saved label level (never more than the throughput level).
        priority: restoredPriority,
        files: view ? viewFiles(view) : null, text: view ? prMatchText(view.title, view.body) : '',
        ...(e.pausedMs ? { pausedMs: e.pausedMs } : {}),
        // A reserved entry keeps when its base was resolved (it is not re-read: see above). Any other
        // entry comes back as "never resolved" (0), so decideBaseRefresh re-reads its base before it
        // starts, whatever its branch: this process cannot know what merged while it was down. The
        // next resolution (a pre-start refresh or a new request) writes a real time.
        ...(e.remote ? (e.baseResolvedAt ? { baseResolvedAt: e.baseResolvedAt } : {}) : { baseResolvedAt: 0 }),
        ...(e.remote ? { remote: e.remote } : {}),
        ...(e.remoteAttempts ? { remoteAttempts: e.remoteAttempts } : {}),
        ...(e.peerRefunded ? { peerRefunded: true as const } : {}),
        ...(e.preflightBypassRetry ? { preflightBypassRetry: true as const } : {}),
        ...(e.ruleTestsBypassRetry ? { ruleTestsBypassRetry: true as const } : {}),
        ...(e.interruptions ? { interruptions: e.interruptions } : {}),
        ...(e.resumeFirst ? { resumeFirst: true as const } : {}),
        // Stacked start: the binding of this exact attempt survives the restart; its pins are
        // re-read at start (baseResolvedAt 0 above). A restored entry whose stack is no longer
        // open (no intent) is turned into an ordinary verify by reconcileStackIntentsAtBoot.
        ...(e.stack ? { stack: e.stack } : {}),
      };
      const live = this.adoptable;
      if (e.inFlight && live && live.pr === e.pr && live.headSha === e.headSha && live.baseRefName === e.baseRefName) {
        // Its run is still going: the entry is in flight again, not interrupted and not re-queued.
        // The run keeps the base it was started against.
        entry.baseSha = live.baseSha;
        this.adopt(entry, live);
        continue;
      }
      if (e.inFlight) {
        // The server stopped without a clean shutdown while this ran: also an interruption.
        entry.interruptions = (entry.interruptions ?? 0) + 1;
        entry.resumeFirst = true;
        // It was running when the server died without a clean shutdown: that is one error
        // retry; past the limit it stops with an `error` record instead of re-running forever.
        const d = decideVerifyRetry(entry, 'error');
        if (d.action !== 're-run') {
          // Dropped with an error record past the retry limit — but a PR the server keeps
          // dying under still raises its alarm (otherwise the drop hides the second kill).
          this.raiseStarvedIfDue(entry);
          drops['server-restarted']++;
          // Stacked: never an ordinary error record for the dependent at the base head; the
          // stack ends and the dependent gets an ordinary verify (after the boot, see reconcile).
          if (entry.stack) this.stackNonGreen(entry, 'restart-retries-exhausted');
          else this.complete(this.syntheticError(entry, 'server-restarted'), 'run', null, undefined, undefined, entry.firstObservedAt);
          this.audit({ event: 'queue-restore-stopped', pr: e.pr, headSha: e.headSha, reason: 'server-restarted' });
          continue;
        }
        entry.errorRetries = d.errorRetries;
        this.audit({ event: 'queue-restore-unclean', pr: e.pr, headSha: e.headSha, errorRetries: entry.errorRetries });
      }
      // A head marked as failing on its own change is not restored (a reserved or adopted run is never dropped).
      if (!entry.remote && this.marksOn()) {
        await this.refreshMark(entry.pr, entry.headSha);
        if (this.changeCausedBlock(entry.pr, entry.headSha)) {
          drops['change-caused-failure']++;
          this.audit({ event: 'queue-restore-dropped', pr: e.pr, headSha: e.headSha, reason: 'change-caused-failure' });
          continue;
        }
      }
      this.queue.push(entry);
      restored++;
    }
    // A restored entry the restarts have already killed twice alarms NOW, before anything
    // can start it (a `main` observation pumps the queue before the first tick).
    for (const e of this.queue) if (e.kind !== 'main') this.raiseStarvedIfDue(e);
    // A live run nothing in the saved queue claimed (its PR closed, its head moved, it was already
    // recorded, or the queue file was lost) is of no use: stop it, as before.
    if (this.adoptable) await this.stopUnadopted(this.adoptable, 'no-matching-queue-entry');
    const dropped = Object.values(drops).reduce((a, b) => a + b, 0);
    this.audit({ event: 'queue-restored', restored, dropped, drops });
    return { restored, dropped };
  }

  /**
   * Lease acquisition. `foreignHolder`: a different machine held the lease since
   * this machine last did (it enters main-suspect). The journal is machine-local,
   * so the index it keeps holds only this machine's own records.
   */
  private startupReceiptAllowed = true;

  onLeaseAcquired(opts: { foreignHolder: boolean; epoch?: number | null }): void {
    this.spare = null;
    this.resetMainCreditBudget('lease-acquired');
    this.startupReceiptAllowed = !opts.foreignHolder;
    this.health.load({ foreignHolder: opts.foreignHolder, epoch: opts.epoch });
    this.restoreEqualTreeRetryHistory();
    // Own machine: unchanged. A different holder in between: the age is now unknown (null here, due in decideStart).
    this.mainObs.oldestUnverifiedAt = this.health.unverifiedAge().oldestUnverifiedAt;
    this.mainObs.immediate = true;
    this.mainObs.handled = null;
    // Queue controls: holds in this machine's own file from an earlier period are kept, and that is written down once.
    if (opts.foreignHolder) this.noteOperatorRecordsKept();
    // Change-caused marks: an earlier holder may have written marks this machine has not read.
    if (this.marksOn()) void this.refreshQueuedMarks();
  }

  /**
   * The remote `main` head as observed by the reconcile loop. Enqueues a `main`
   * verify whenever it differs from the last enqueued or verified head, debounced.
   */
  noteMainHead(sha: string | null, schedule = true): void {
    if (sha === null || sha !== this.mainObs.head) this.retriedMainHeadRevision++;
    if (sha !== this.retriedMainCandidate?.head) this.retriedMainCandidate = null;
    if (sha !== this.retriedMainConfirmationHead) this.retriedMainConfirmationHead = null;
    if (sha === null || !isValidSha(sha)) {
      // One failed read ⇒ the current head is unknown ⇒ no repair admission
      // (the repair exception compares against the CURRENT main head).
      this.mainObs.head = null;
      this.mainObs.since = this.now();
      this.mergeConflictCheckHead = null;
      this.pump();
      return;
    }
    const now = this.now();
    const o = this.mainObs;
    this.sharedFailures.noteHead(sha, now);
    // A head different from the last one observed: queued PR entries resolved before now re-read their base at start.
    const headChanged = o.head !== sha;
    if (o.head !== null && headChanged) this.mainMovedAt = now;
    if (headChanged) { this.considerStaleRetire(sha); this.checkPeerBases(); }
    if (headChanged) {
      this.mergeConflictCheckHead = sha;
      const work = this.recheckMergeConflicts(sha);
      this.pendingMainWork.push(work);
      void work.finally(() => {
        const i = this.pendingMainWork.indexOf(work);
        if (i >= 0) this.pendingMainWork.splice(i, 1);
        if (this.mergeConflictCheckHead === sha) {
          this.mergeConflictCheckHead = null;
          this.pump();
        }
      });
      // Waiters do not occupy a runner yet. Check and notify them without holding
      // dispatch; request() checks mergeability again when any waiter is admitted.
      void Promise.resolve().then(() => this.recheckWaitingMergeConflicts(sha))
        .catch((e) => this.audit({ event: 'merge-conflict-waiter-check-error', mainHead: sha, detail: String(e).slice(0, 160) }));
    }
    noteHeadSuperseded(this.mainSupersededAt, o.head, sha, now);
    // The age of the oldest unverified merge lives in the main-health watermark (it survives a restart).
    // The first unverified head after a boot with no usable stored value makes it unknown, never `now`.
    this.health.noteHeadObserved(sha);
    o.oldestUnverifiedAt = this.health.unverifiedAge().oldestUnverifiedAt;
    // SEC-113 D2.2: the second clock starts at the first head this machine has not verified itself.
    if (!this.cfg.peerOnly) {
      const t = this.trust();
      if (sha !== t.anchor?.head && t.notLocallyVerifiedAt === null) { t.notLocallyVerifiedAt = now; this.saveTrust(); }
    }
    if (!schedule) {
      if (o.head !== sha) { o.head = sha; o.since = now; }
      return;
    }
    if (schedule && !this.cfg.peerOnly && this.leaseState().holds && o.handled === sha && !o.immediate
      && this.startupCreditProofHead !== sha
      && (this.localMainBaselineAt === null || now - this.localMainBaselineAt >= MAIN_VERIFY_LIMITS.independentBaselineMs)
      && (this.lastMainBaselineRequestAt === null || now - this.lastMainBaselineRequestAt >= MAIN_VERIFY_LIMITS.independentBaselineMs)) {
      this.enqueueMain(sha, 'head-changed');
    }
    if (!this.health.isHealthy() && !this.cfg.peerOnly) this.onRedMainHead(sha);
    const generation = this.mainCreditGeneration;
    const observedLease = this.leaseState();
    const currentObservation = () => {
      const live = this.leaseState();
      return this.mainObs.head === sha && !this.stopped && generation === this.mainCreditGeneration
        && live.holds && live.epoch === observedLease.epoch && live.holder === observedLease.holder;
    };
    const currentHeadAndLease = () => {
      const live = this.leaseState();
      return this.mainObs.head === sha && !this.stopped
        && live.holds && live.epoch === observedLease.epoch && live.holder === observedLease.holder;
    };
    const repeatRetryFallbackStillCurrent = () => this.equalTreeRepeatRetryFallback?.headSha === sha
      && this.equalTreeRepeatRetryFallback.generation === this.mainCreditGeneration && currentHeadAndLease();
    // During helper occupancy the main obligation must survive coalescing.
    // Keep the ordinary health, lease and must-run machinery in charge.
    if (schedule && headChanged && this.localHelperOwesMain() && this.leaseState().holds
        && this.health.isHealthy() && this.health.snapshot().lastGreenHead !== sha) o.immediate = true;
    const startupObservation = o.immediate;
    const d = decideMainHeadEnqueue(o, sha, now, MAIN_VERIFY_LIMITS, { healthy: this.health.isHealthy() });
    o.head = d.next.head; o.since = d.next.since; o.firstUnverifiedAt = d.next.firstUnverifiedAt;
    o.handled = d.next.handled; o.immediate = d.next.immediate;
    if (d.enqueue && schedule) {
      if (startupObservation && !this.cfg.peerOnly && this.health.snapshot().lastGreenHead === sha) {
        const lease = this.leaseState();
        const epochKnown = !this.leaseView || (typeof lease.epoch === 'number' && Number.isSafeInteger(lease.epoch) && lease.epoch >= 0);
        const receiptHistoryValid = this.startupAnchorHistoryValid(sha);
        const receipt = this.startupReceiptAllowed && this.health.isHealthy() && this.installedVerifierMatches()
          && epochKnown && receiptHistoryValid
          ? matchingLocalMainReceipt(this.trust(), {
            head: sha, machineId: this.cfg.machineId, verifierVersion: this.cfg.verifierVersion,
            policyHash: this.policyHash, nodeVersion: this.cfg.nodeVersion, now,
          }, lease)
          : null;
        if (receipt) {
          this.localMainBaselineAt = Date.parse(receipt.finishedAt);
          this.audit({ event: 'main-startup-receipt-reused', headSha: sha, finishedAt: receipt.finishedAt,
            retryHistoryKnown: this.equalTreeRetryHistoryKnown,
            ...(this.equalTreeRetryHistoryKnown ? { retryHistoryFiles: this.equalTreeRepeatRetryFiles.size } : { retryHistoryReason: 'retry-history-unknown' }) });
          return;
        }
        // The head was credited rather than run: its own receipt is re-proved against live
        // evidence, and a full check is queued the moment any part of that proof fails.
        if (this.startupReceiptAllowed && this.health.isHealthy() && this.installedVerifierMatches() && epochKnown
          && this.trust().mainCredit?.head === sha) {
          // Until this proof settles the baseline reads as missing; a repeated observation of the
          // same head must not queue the very run the proof may make unnecessary.
          this.startupCreditProofHead = sha;
          const work = this.restoreCreditedMainAtStartup(sha, lease, currentObservation)
            .finally(() => { if (this.startupCreditProofHead === sha) this.startupCreditProofHead = null; });
          this.pendingMainWork.push(work);
          void work.finally(() => { const i = this.pendingMainWork.indexOf(work); if (i >= 0) this.pendingMainWork.splice(i, 1); });
          return;
        }
        // The watermark says this exact head was green, but the receipt cannot prove
        // that the current process, lease, verifier, policy, and machine still match.
        // Do not let later release-collapse logic turn that unknown into a fresh baseline.
        const receiptRefusal = !this.startupReceiptAllowed ? 'foreign-holder' : !this.health.isHealthy() ? 'unhealthy-watermark'
          : !this.installedVerifierMatches() ? 'verifier-mismatch' : !epochKnown ? 'lease-epoch-unknown'
            : !receiptHistoryValid ? 'prior-main-not-clean-or-unknown' : 'receipt-mismatch';
        this.mainStartupReceiptRefused = { headSha: sha, at: new Date(now).toISOString(), reason: receiptRefusal };
        this.audit({ event: 'main-startup-receipt-rejected', headSha: sha, reason: receiptRefusal });
        // A stale or unusable receipt requires a local baseline, even when a peer
        // already has this same head reserved. `rerun` bypasses remote-main dedupe;
        // a peer's green cannot establish this machine's independent baseline.
        this.enqueueMain(sha, 'rerun');
        return;
      }
      if (!this.seams.commitInfo) this.enqueueMain(sha, 'head-changed');
      else {
        // A release commit of a head already queued or verified never starts a verify of its own.
        // Covered = a head this machine holds a main record for, or one queued/running now. A
        // force-pushed main (parent from an old history with no record here) is verified.
        // SEC-113 D2.3: covered by THIS machine's own verdicts (a peer's green is not enough to skip a release commit).
        // With `mainOnPeers` off no peer ever served main, so every verified head is this machine's own (unchanged behaviour).
        // A diagnostic never completes a full main record or supplies a late parent verdict.
        const fullMain = (entry: QueueEntry) => entry.kind === 'main' && !entry.mainFailureFiles;
        const coveredHeads = () => {
          const trusted = this.cfg.peerOnly || !this.mainOnPeersOn() ? this.verifiedMainHeads : [...this.trust().locallyVerified, ...(this.trust().anchor ? [this.trust().anchor!.head] : [])];
          const covered = new Set<string>(trusted);
          const green = this.health.snapshot().lastGreenHead;
          if (green && this.health.isHealthy() && this.equalTreeMainCreditedHeads.has(green) && !this.mainBaselineRequired()) covered.add(green);
          for (const pend of this.queue) if (fullMain(pend)) covered.add(pend.headSha);
          if (this.inFlight && fullMain(this.inFlight.entry) && !this.inFlight.cancelled) covered.add(this.inFlight.entry.headSha);
          return covered;
        };
        const covered = coveredHeads();
        const work = this.seams.commitInfo(sha, {
          current: currentObservation,
          report: (category, attempt, elapsedMs) => this.audit({
            event: 'main-commit-read', headSha: sha, category, attempt, elapsedMs,
          }),
        }).catch(() => null).then(async (info) => {
          if (!currentObservation()) return;
          // Never gain coverage while waiting or rely on a departed parent.
          const liveCoverage = coveredHeads();
          for (const head of covered) if (!liveCoverage.has(head)) covered.delete(head);
          const parent = releaseCollapsesInto(info, covered);
          // A release can share an already scheduled local full even while a
          // baseline is due. Only a previously completed or peer run is insufficient.
          const parentHasLocalRun = parent !== null && (
            this.inFlight && fullMain(this.inFlight.entry) && !this.inFlight.entry.peerAttempt
              && !this.inFlight.cancelled && this.inFlight.entry.headSha === parent
            || this.queue.some((entry) => fullMain(entry) && !entry.remote && entry.headSha === parent)
          );
          if (parent === null || this.mainBaselineRequired() && !parentHasLocalRun) {
            if (this.equalTreeMainCreditedHeads.has(sha)) return;
            if (await this.maybeCreditEqualTreeMain(sha, info)) return;
            // A repeated retry intentionally advances the credit generation to invalidate
            // competing proofs. Preserve only that exact fallback under the same head and lease.
            if (currentObservation() || repeatRetryFallbackStillCurrent()) {
              this.equalTreeRepeatRetryFallback = null;
              this.enqueueMain(sha, 'head-changed');
            }
            return;
          }
          if (!parentHasLocalRun && !await this.creditRelease(sha, parent, info!, currentObservation)) {
            if (currentObservation() && this.health.snapshot().lastGreenHead !== sha) this.enqueueMain(sha, 'head-changed');
            return;
          }
          if (!currentObservation()) return;
          this.releaseAlias.set(sha, parent);
          if (this.releaseAlias.size > 50) this.releaseAlias.delete(this.releaseAlias.keys().next().value as string);
          if (parent === this.health.snapshot().lastGreenHead && this.mainObs.head === sha) { this.health.clearUnverifiedAge(); this.mainObs.oldestUnverifiedAt = null; }
          if (!this.cfg.peerOnly && parent === this.trust().anchor?.head && this.mainObs.head === sha) { this.trust().notLocallyVerifiedAt = null; this.saveTrust(); }
          this.audit({ event: 'main-release-collapsed', headSha: sha, into: parent });
        });
        this.pendingMainWork.push(work);
      }
    }
  }

  private async recheckMergeConflicts(mainHead: string): Promise<void> {
    // Only PRs already occupying the bounded runnable queue need to hold starts
    // while their conflict state is checked. The waiting list can hold 200 PRs.
    const prs = new Set(this.queue.filter((e) => e.kind !== 'main' && e.baseRefName === 'main').map((e) => e.pr));
    await this.checkMergeConflictPrs(mainHead, prs, true);
  }

  private async recheckWaitingMergeConflicts(mainHead: string): Promise<void> {
    // This scan only updates notices and waiter membership; it never gates starts.
    // Any waiter that leaves this scan and is later admitted is checked again by request().
    const queued = new Set(this.queue.filter((e) => e.kind !== 'main' && e.baseRefName === 'main').map((e) => e.pr));
    const prs = new Set([...this.waiting.list().map((w) => w.pr), ...this.mergeConflicts.keys()]);
    for (const pr of queued) prs.delete(pr);
    await this.checkMergeConflictPrs(mainHead, prs, false);
  }

  private async checkMergeConflictPrs(mainHead: string, prs: ReadonlySet<number>, holdsStarts: boolean): Promise<void> {
    const current = () => !this.stopped && (holdsStarts
      ? this.mergeConflictCheckHead === mainHead
      : this.mainObs.head === mainHead);
    for (const pr of prs) {
      if (!current()) return;
      const [view, open] = await Promise.all([
        this.readCoordinatorPr(pr).catch(() => null),
        this.seams.isPrOpen(pr).catch(() => null),
      ]);
      if (!current()) return;
      if (open === false) {
        const prior = this.mergeConflicts.get(pr);
        if (prior) this.clearMergeConflict(pr, prior.headSha);
        continue;
      }
      if (!view || view.baseRefName !== 'main' || view.baseRefOid !== mainHead || !isValidSha(view.headRefOid)) continue;
      if (view.mergeable === 'CONFLICTING') {
        this.noteMergeConflict(pr, view.headRefOid, mainHead);
      } else if (this.mergeConflicts.has(pr) && view.mergeable === 'MERGEABLE') {
        const prior = this.mergeConflicts.get(pr)!;
        this.clearMergeConflict(pr, prior.headSha);
        await this.request(pr, { explicit: false });
      }
    }
  }

  private noteMergeConflict(pr: number, headSha: string, baseSha: string): void {
    const previous = this.mergeConflicts.get(pr);
    if (previous && previous.headSha !== headSha) this.clearMergeConflict(pr, previous.headSha);
    this.mergeConflicts.set(pr, { headSha, baseSha });
    const queued = this.queue.find((e) => e.kind !== 'main' && e.pr === pr);
    if (queued) {
      if (queued.remote) this.abandonRemote(queued, 'merge-conflict', { failure: false, cancel: true });
      this.queue.splice(this.queue.indexOf(queued), 1);
      this.persistQueue();
      this.audit({ event: 'dequeued', pr, headSha: queued.headSha, reason: 'merge-conflict', baseSha });
    }
    this.waiting.remove(pr, 'merge-conflict');
    const noticeKey = `${pr}:${headSha}`;
    if (this.mergeConflictNotices.has(noticeKey)) return;
    this.mergeConflictNotices.add(noticeKey);
    const key = `local-verify:merge-conflict:${pr}:${headSha.slice(0, 12)}`;
    const note = `PR #${pr}, head ${headSha.slice(0, 12)}, conflicts with main ${baseSha.slice(0, 12)}. It is out of the Local Verify line until its conflict is resolved.`;
    this.audit({ event: 'merge-conflict-detected', pr, headSha, baseSha, ...(previous ? { repeatedForHead: true } : {}) });
    this.signal(key, { note, pr, headSha, baseSha });
    const send = this.operatorNotifier;
    if (send) {
      void send({ subject: `Local Verify: PR #${pr} conflicts with main`, body: note })
        .then((r) => this.audit({ event: 'merge-conflict-notice', pr, headSha, sent: r.sent, phase: r.phase ?? null }))
        .catch((e) => this.audit({ event: 'merge-conflict-notice', pr, headSha, sent: false, why: (e instanceof Error ? e.message : String(e)).slice(0, 120) }));
    }
  }

  private clearMergeConflict(pr: number, headSha: string): void {
    this.mergeConflicts.delete(pr);
    try { this.seams.clearSignal?.(`local-verify:merge-conflict:${pr}:${headSha.slice(0, 12)}`, 'the pull request is mergeable again'); }
    catch { /* @silent-fallback-ok: the attention lifecycle still expires the row */ }
  }

  /**
   * Is the saved local main for `head` the full-evidence anchor, and was it clean (or were its
   * retried files all in a known retry history)? Missing, unreadable or mismatched history is no.
   */
  private startupAnchorHistoryValid(head: string): boolean {
    const flakyHistory = this.readFlakyHistory();
    const priorGreenMain = flakyHistory.greenMain as FlakyHistory['greenMain'] | null;
    const savedAnchor = this.trust().anchor;
    const priorMainWasClean = !flakyHistory.unreadable && !!priorGreenMain && priorGreenMain.headSha === head
      && priorGreenMain.origin === 'local' && Array.isArray(priorGreenMain.notClean) && priorGreenMain.notClean.length === 0
      && savedAnchor?.fullEvidence === true && priorGreenMain.finishedAt === savedAnchor.finishedAt;
    const retryingReceipt = (priorGreenMain?.notClean?.length ?? 0) > 0;
    const retryFilesCovered = (priorGreenMain?.notClean ?? []).every((file) =>
      this.equalTreeRepeatRetryFiles.has(file));
    // Restore no longer proves the anchor and green pair (retry history is restored from its own
    // evidence), so the retry arm proves it here: retry file membership alone never gives credit.
    const retryReceiptKnown = retryingReceipt && this.equalTreeRetryHistoryKnown && retryFilesCovered
      && this.fullRetryReceiptPaired(head, flakyHistory);
    return priorMainWasClean || retryReceiptKnown;
  }

  /**
   * The full receipt check a retrying startup receipt needs (the restore condition before the retry
   * evidence had its own proof): the saved history, the full-evidence anchor and the local green all
   * name the same run of `head` on this machine, verifier, policy and Node, both holdings are present
   * and kept by the live held lease, the receipt is inside its age cap, the clean origin is no later
   * than the anchor, and every not-clean file is in the saved retry rows. Harm prevented: a different
   * head or time with identical retry files getting direct or stacked credit.
   */
  private fullRetryReceiptPaired(head: string, history: FlakyHistory = this.readFlakyHistory()): boolean {
    const state = history.equalTreeRetryHistory;
    const trust = this.trust();
    const anchor = trust.anchor;
    const lease = this.leaseState();
    const me = this.cfg.machineId;
    return !history.unreadable && !!state?.known && !!state.cleanMain && state.anchor?.fullEvidence === true
      && anchor?.fullEvidence === true && anchor.head === head && !!state.holding && !!trust.holding
      && lease.holds && holdingDecision(state.holding, lease, me) === 'keep' && holdingDecision(trust.holding, lease, me) === 'keep'
      && !!matchingLocalMainReceipt(trust, { head, machineId: me, verifierVersion: this.cfg.verifierVersion,
        policyHash: this.policyHash, nodeVersion: this.cfg.nodeVersion, now: this.now() }, lease)
      && state.anchor.head === anchor.head && state.anchor.finishedAt === anchor.finishedAt
      && state.anchor.machineId === me && state.anchor.verifierVersion === this.cfg.verifierVersion
      && state.anchor.policyHash === this.policyHash && state.anchor.nodeVersion === this.cfg.nodeVersion
      && history.greenMain?.origin === 'local' && history.greenMain.headSha === anchor.head
      && history.greenMain.finishedAt === anchor.finishedAt
      && Number.isFinite(Date.parse(state.cleanMain.finishedAt)) && Date.parse(state.cleanMain.finishedAt) <= Date.parse(anchor.finishedAt)
      && isValidSha(state.cleanMain.headSha)
      && history.greenMain.notClean.every((file) => state.files.some((row) => row.file === file));
  }

  /**
   * Write (or drop) the durable receipt of the newest equal-tree credit. Only a clean credit whose
   * baseline can be read again from evidence is kept; anything else leaves no receipt, so the next
   * restart pays for a full check of that head.
   */
  private saveMainCreditReceipt(receipt: MainCreditReceipt | null): boolean {
    const trust = this.trust();
    if (receipt === null && !trust.mainCredit) return true;
    if (receipt) trust.mainCredit = receipt; else delete trust.mainCredit;
    return this.saveTrust();
  }

  /**
   * A deliberate full check now covers `head`: void that head's restart receipt. A local queued
   * main entry is not saved across a restart, so until the check has run a restart must pay for a
   * full check of the head. The receipt is gone from memory at once, which an in-flight startup
   * proof reads after its awaits. A deletion that cannot be written leaves the old receipt on disk;
   * the persistence guard then clears the baseline and the receipt authority for this process.
   * Harm prevented: a restart restoring a credit over a suspicion-driven check that never ran.
   */
  private voidMainCreditReceiptForMustRun(head: string): void {
    if (this.trust().mainCredit?.head !== head) return;
    this.audit({ event: 'main-credit-receipt-voided', headSha: head, reason: 'must-run-check-owed' });
    if (!this.saveMainCreditReceipt(null)) this.failEqualTreeRetryHistoryPersistence('main-credit-receipt-delete-failed');
  }

  /**
   * After a restart (or a same-holder lease acquisition) the current main head was credited, not
   * run. Keep that credit only when the saved receipt is proved again: same head and tree, same
   * machine, verifier, policy and Node, an unbroken lease holding, and the exact evidence record
   * still retained and complete. The baseline time is read from that evidence, never from the
   * receipt and never from the clock, and the credit count is restored as recorded, so a restart
   * neither refreshes the baseline nor returns spent budget nor counts this head again.
   */
  private async restoreCreditedMainAtStartup(
    sha: string,
    lease: { holds: boolean; epoch: number | null; holder: string | null; unreadable?: true },
    stillCurrent: () => boolean,
  ): Promise<void> {
    const reject = (reason: string, detail: Record<string, unknown> = {}): void => {
      this.audit({ event: 'main-startup-credit-rejected', headSha: sha, reason, ...detail });
      // `rerun`: a peer's green cannot stand in for this machine's own check of the head.
      if (stillCurrent()) this.enqueueMain(sha, 'rerun');
    };
    const trust = this.trust();
    const credit = trust.mainCredit;
    if (!validMainCreditReceipt(credit, MAIN_VERIFY_LIMITS.maxEqualTreeCredits)) return reject('receipt-malformed');
    if (credit.head !== sha) return reject('receipt-head-mismatch');
    const identity: Array<[string, string, string]> = [
      ['machineId', credit.machineId, this.cfg.machineId], ['verifierVersion', credit.verifierVersion, this.cfg.verifierVersion],
      ['policyHash', credit.policyHash, this.policyHash], ['nodeVersion', credit.nodeVersion, this.cfg.nodeVersion],
    ];
    const changed = identity.find(([, actual, expected]) => actual !== expected);
    if (changed) return reject('receipt-identity-mismatch', { field: changed[0] });
    // An outstanding retry-history attempt means the repeat ledger may not hold what the last process
    // saw (its restore refuses for the same reason), so the credit budget cannot be restored either.
    if (fs.existsSync(this.equalTreeRetryPendingPath)) return reject('retry-history-pending-attempt');
    if (!trust.holding || !lease.holds || holdingDecision(trust.holding, lease, this.cfg.machineId) !== 'keep') {
      return reject('lease-not-continuous');
    }
    const creditedAt = Date.parse(credit.creditedAt);
    if (creditedAt > this.now()) return reject('receipt-in-future');

    const q = { repo: this.cfg.repo, pr: credit.pr, headSha: credit.prHead, baseSha: credit.proofBaseSha, baseRefName: 'main' };
    let record: LocalVerifyRecord | null;
    if (credit.evidenceSource === 'signed-import') {
      const signed = this.retainedSignedImport(q);
      record = signed?.verdict.qualifies && signed.verdict.proof.attemptId === credit.attemptId ? signed.record : null;
    } else {
      record = this.retainedLocalRun(q);
    }
    if (!record) return reject('evidence-missing', { evidenceSource: credit.evidenceSource });
    const carriedReceipt = credit.releaseCarried ?? null;
    const evidenceField = record.outcome !== 'success' ? 'outcome' : record.mergeTree !== (carriedReceipt ? carriedReceipt.testedTree : credit.tree) ? 'mergeTree'
      : record.verifierVersion !== this.cfg.verifierVersion ? 'verifierVersion' : record.policyHash !== this.policyHash ? 'policyHash'
        : record.nodeVersion !== this.cfg.nodeVersion ? 'nodeVersion' : record.borrowed ? 'borrowed' : record.shortRun ? 'shortRun'
          : !hasCompleteGreenGatingLanes(record) ? 'gatingLanes' : record.flakyRetried?.length ? 'flakyRetried' : null;
    if (evidenceField) return reject('evidence-mismatch', { field: evidenceField });

    // The baseline is whatever the evidence says it was. For a signed import that is the full local
    // main this machine ran (the anchor), which is never newer than the baseline the credit used.
    let baselineAt: number;
    if (credit.evidenceSource === 'signed-import' || carriedReceipt) {
      const anchor = trust.anchor;
      if (!credit.anchor || anchor?.fullEvidence !== true || anchor.head !== credit.anchor.head
        || anchor.finishedAt !== credit.anchor.finishedAt || !this.startupAnchorHistoryValid(anchor.head)
        || !matchingLocalMainReceipt(trust, {
          head: anchor.head, machineId: this.cfg.machineId, verifierVersion: this.cfg.verifierVersion,
          policyHash: this.policyHash, nodeVersion: this.cfg.nodeVersion, now: this.now(),
        }, lease)) return reject('baseline-anchor-mismatch');
      baselineAt = Date.parse(anchor.finishedAt);
    } else {
      baselineAt = Date.parse(record.finishedAt);
    }
    if (!Number.isFinite(baselineAt) || baselineAt > creditedAt || baselineAt > this.now()
      || this.now() - baselineAt >= MAIN_VERIFY_LIMITS.independentBaselineMs) {
      return reject('baseline-expired-or-invalid', { baselineAt: Number.isFinite(baselineAt) ? baselineAt : null });
    }
    // A carried local run is evidence, not the baseline: its own age is checked as the live credit checks it.
    const carriedEvidenceAt = carriedReceipt && credit.evidenceSource === 'local-run' ? Date.parse(record.finishedAt) : null;
    const carriedEvidenceFresh = (): boolean => carriedEvidenceAt === null
      || (Number.isFinite(carriedEvidenceAt) && carriedEvidenceAt <= creditedAt && carriedEvidenceAt <= this.now()
        && this.now() - carriedEvidenceAt < MAIN_VERIFY_LIMITS.independentBaselineMs);
    if (!carriedEvidenceFresh()) {
      return reject('evidence-expired-or-invalid', { evidenceFinishedAt: record.finishedAt });
    }

    const info = this.seams.commitInfo ? await this.seams.commitInfo(sha).catch(() => null) : null; // @silent-fallback-ok: missing commit info rejects startup credit with an audit row and a full check.
    if (!info || info.tree !== credit.tree) return reject('landing-tree-mismatch', { landingTree: info?.tree ?? null });
    if (carriedReceipt) {
      // Re-prove the release link from the exact commits: the landing's sole parent is the certified release,
      // the release collapses into the tested base with the same digest, and the local proof reproduces the
      // tested tree, the digest and this landing's tree. Anything else is a full check.
      if (info.parents.length !== 1 || info.parents[0] !== carriedReceipt.release) return reject('release-carried-parent-mismatch');
      // The release back to the tested base through certified releases only (one, or a chain): re-walked from
      // the exact commits, never taken from the receipt. The receipt's digest is the newest release's.
      const walk = await walkReleaseChain({ testedBase: carriedReceipt.testedBase, mainSha: carriedReceipt.release, commit: (c) => this.chainCommit(c) });
      if (!walk.ok || walk.releases[walk.releases.length - 1].delta !== carriedReceipt.releaseDelta) return reject('release-carried-release-unproved');
      const single = walk.releases.length === 1;
      if (!this.seams.releaseProof) return reject('release-carried-proof-unavailable');
      const r = await this.seams.releaseProof({ testedBase: carriedReceipt.testedBase, mainSha: carriedReceipt.release, headSha: credit.prHead,
        ...(single ? {} : { releases: walk.releases.map((x) => ({ sha: x.sha, parent: x.parent })) }) })
        .catch((e): ReleaseProofResult => ({ ok: false, reason: 'merge-failed', detail: String(e).slice(0, 160), ms: 0 })); // @silent-fallback-ok: a thrown calculation rejects with a full check
      const v = single
        ? decideReleaseProof(r, { recordMergeTree: record.mergeTree, certifiedDelta: carriedReceipt.releaseDelta })
        : decideReleaseChainProof(r, { recordMergeTree: record.mergeTree, certified: walk.releases.map((x) => ({ sha: x.sha, delta: x.delta })) });
      if (!v.credit || !r.ok || r.prospectiveTree !== credit.tree) {
        return reject('release-carried-proof-refused', { proofReason: v.credit ? 'landing-tree-not-predicted' : v.reason });
      }
    }
    const protectedHead = this.seams.baseHead ? await this.seams.baseHead('main').catch(() => null) : null; // @silent-fallback-ok: an unreadable protected head rejects startup credit with an audit row and a full check.
    if (!stillCurrent()) {
      // A newer head, a stop or a lease change owns scheduling now.
      this.audit({ event: 'main-startup-credit-rejected', headSha: sha, reason: 'observation-superseded' });
      return;
    }
    if (protectedHead === null) return reject('protected-main-unreadable');
    if (protectedHead !== sha) {
      this.audit({ event: 'main-startup-credit-rejected', headSha: sha, reason: 'protected-main-head-moved' });
      // As in the credit itself: the protected read owns the next dispatch.
      this.mainObs.handled = null;
      this.noteMainHead(protectedHead);
      return;
    }
    const liveTrust = this.trust();
    // A deliberate full check asked for while this proof awaited has voided the receipt and already
    // covers the head: the credit is given up, and no second run is queued beside that check.
    const mustRunCovers = (entry: QueueEntry | undefined): boolean =>
      !!entry && entry.kind === 'main' && !entry.remote && entry.headSha === sha && entry.explicitRerun === true;
    if (liveTrust.mainCredit?.head !== sha
      && (this.queue.some(mustRunCovers) || mustRunCovers(this.starting ?? undefined)
        || (!!this.inFlight && !this.inFlight.cancelled && mustRunCovers(this.inFlight.entry)))) {
      this.audit({ event: 'main-startup-credit-rejected', headSha: sha, reason: 'must-run-check-owed' });
      return;
    }
    if (!this.health.isHealthy() || this.health.snapshot().lastGreenHead !== sha || !this.installedVerifierMatches()
      || fs.existsSync(this.equalTreeRetryPendingPath)
      || liveTrust.mainCredit?.head !== sha || liveTrust.mainCredit.creditedAt !== credit.creditedAt
      || (credit.anchor !== null && (liveTrust.anchor?.fullEvidence !== true || liveTrust.anchor.head !== credit.anchor.head
        || liveTrust.anchor.finishedAt !== credit.anchor.finishedAt))) {
      return reject('state-changed-during-proof');
    }
    // Both ages again after the awaits (the proof can take two minutes): an expiry during it is a full check.
    if (this.now() - baselineAt >= MAIN_VERIFY_LIMITS.independentBaselineMs) return reject('baseline-expired-during-proof');
    if (!carriedEvidenceFresh()) return reject('evidence-expired-during-proof', { evidenceFinishedAt: record.finishedAt });
    this.localMainBaselineAt = baselineAt;
    this.equalTreeMainCredits = credit.credits;
    this.equalTreeMainCreditedHeads.add(sha);
    this.audit({ event: 'main-startup-credit-restored', headSha: sha, pr: credit.pr, tree: credit.tree,
      evidenceSource: credit.evidenceSource, creditedAt: credit.creditedAt,
      ...(carriedReceipt ? { releaseCarried: { release: carriedReceipt.release, testedBase: carriedReceipt.testedBase } } : {}),
      baselineAt: new Date(baselineAt).toISOString(), creditsSinceLocalBaseline: credit.credits });
  }

  private resetMainCreditBudget(cause: 'service-boot' | 'lease-acquired'): void {
    this.retriedMainCandidate = null;
    this.retriedMainConfirmationHead = null;
    this.retriedMainBaseline = false;
    this.mainBaselineClearedBy = { cause, at: new Date(this.now()).toISOString() };
    this.mainCreditGeneration++;
    this.baselinePriorityUsed = false;
    this.localMainBaselineAt = null;
    this.lastMainBaselineRequestAt = null;
    this.equalTreeMainCredits = 0;
    this.equalTreeMainCreditedHeads.clear();
    this.equalTreeRepeatRetryFiles.clear();
    this.equalTreeRetryHistoryKnown = false;
    this.equalTreeCleanMain = null;
    this.equalTreeCleanMainFresh = false;
    this.equalTreeRepeatRetryFallback = null;
  }

  private pruneEqualTreeRepeatRetryFiles(now = this.now()): void {
    for (const [file, seenAt] of this.equalTreeRepeatRetryFiles) {
      if (!Number.isFinite(seenAt) || now - seenAt >= EQUAL_TREE_REPEAT_RETRY_WINDOW_MS) this.equalTreeRepeatRetryFiles.delete(file);
    }
  }

  private inspectEqualTreeRetryFiles(record: LocalVerifyRecord, now = this.now()): { files: string[]; repeats: string[] } {
    this.pruneEqualTreeRepeatRetryFiles(now);
    const files = [...new Set((record.flakyRetried ?? []).map((retry) => retry.file))];
    const repeats = files.filter((file) => this.equalTreeRepeatRetryFiles.has(file));
    return { files, repeats };
  }

  private rememberEqualTreeRetryFiles(files: string[], now = this.now()): void {
    for (const file of files) this.equalTreeRepeatRetryFiles.set(file, now);
  }

  private invalidateMainBaselineForRepeatRetry(): void {
    this.mainBaselineClearedBy = { cause: 'repeat-retry', at: new Date(this.now()).toISOString() };
    this.mainCreditGeneration++;
    this.localMainBaselineAt = null;
    this.baselinePriorityUsed = false;
    this.lastMainBaselineRequestAt = null;
    this.equalTreeMainCredits = 0;
    this.equalTreeMainCreditedHeads.clear();
    const trust = this.trust();
    if (trust.anchor) delete trust.anchor.fullEvidence;
    delete trust.mainCredit;
    this.saveTrust();
  }

  private reportEqualTreeRepeatRetry(files: string[], detail: Record<string, unknown>): void {
    for (const file of files) this.signal(`local-verify:flaky:${file}`, {
      owner: 'Small Failures', category: 'repeated-retry', file, ...detail,
    });
  }

  private mainBaselineRequired(): boolean {
    return this.mainBaselineRequiredReason() !== null;
  }

  private mainBaselineRequiredReason(): string | null {
    if (this.localMainBaselineAt === null) return 'independent-baseline-missing';
    if (this.now() < this.localMainBaselineAt) return 'independent-baseline-in-future';
    if (this.now() - this.localMainBaselineAt >= MAIN_VERIFY_LIMITS.independentBaselineMs) return 'independent-baseline-expired';
    if (this.equalTreeMainCredits >= MAIN_VERIFY_LIMITS.maxEqualTreeCredits) return 'equal-tree-credit-cap-reached';
    return null;
  }

  /**
   * Why `independent-baseline-missing` was returned, from state this process already holds:
   * no network read, and only heads, times, counts and check names (no secrets).
   */
  private independentBaselineMissingDiagnostic(): Record<string, unknown> {
    const lease = this.leaseState();
    const anchor = this.trust().anchor;
    return {
      clearedBy: this.mainBaselineClearedBy,
      startupReceiptRefused: this.mainStartupReceiptRefused,
      lastGreenLocalMainRefusedAsBaseline: this.mainBaselineRefusedMain,
      retryHistoryKnown: this.equalTreeRetryHistoryKnown,
      retryHistoryFiles: this.equalTreeRepeatRetryFiles.size,
      cleanMainHead: this.equalTreeCleanMain?.headSha ?? null,
      anchorHead: anchor?.head ?? null,
      anchorFullEvidence: anchor?.fullEvidence === true,
      generation: this.mainCreditGeneration,
      leaseHeld: lease.holds, leaseEpoch: lease.epoch,
      mainRunInFlightOnHead: this.mainRunOnCurrentHead,
      lastBaselineRequestAt: this.lastMainBaselineRequestAt,
    };
  }

  /**
   * `owner` (a retargeted queued main, #4603): whether the caller still owns this proof. It is read at
   * the last async boundary and again in the synchronous health-commit guard, so a proof whose caller
   * timed out or whose queue entry was replaced during an inner read never commits health.
   */
  private async maybeCreditEqualTreeMain(sha: string, info: CommitInfo | null, freshParentGreen = false, owner?: () => boolean): Promise<boolean> {
    if (this.equalTreeMainCreditedHeads.has(sha)) return true;
    const pendingCredit = this.equalTreeMainCreditPending.get(sha);
    if (pendingCredit) return pendingCredit;
    let comparedRecord: LocalVerifyRecord | null = null;
    let comparedSource = 'unknown';
    const decline = (reason: string, pr?: number, comparison?: Record<string, unknown>): false => {
      const lease = this.leaseState();
      const health = this.health.snapshot();
      this.audit({ event: 'main-equal-tree-credit-declined', headSha: sha, reason, ...(pr ? { pr } : {}), comparison: comparison ?? {
        condition: reason, currentHead: this.mainObs.head, lastGreenHead: health.lastGreenHead,
        mainHealthy: this.health.isHealthy(), leaseHeld: lease.holds, leaseEpoch: lease.epoch,
        leaseHolder: lease.holder, baselineAt: this.localMainBaselineAt,
        creditsSinceBaseline: this.equalTreeMainCredits, generation: this.mainCreditGeneration,
        landingTree: info?.tree ?? null, landingParents: info?.parents.slice(0, 2) ?? null,
        record: comparedRecord ? {
          source: comparedSource,
          outcome: comparedRecord.outcome, mergeTree: comparedRecord.mergeTree,
          verifierVersion: comparedRecord.verifierVersion, policyHash: comparedRecord.policyHash,
          nodeVersion: comparedRecord.nodeVersion, borrowed: comparedRecord.borrowed,
          gatingLanes: comparedRecord.lanes.filter((lane) => lane.gating).map((lane) => ({
            name: lane.name, files: lane.files, tests: lane.tests, passed: lane.passed,
            failed: lane.failed, skipped: lane.skipped, todo: lane.todo,
          })),
          retriedFiles: (comparedRecord.flakyRetried ?? []).slice(0, 10).map((retry) => retry.file),
        } : null,
      } });
      return false;
    };
    if (this.cfg.peerOnly) return decline('peer-only-service');
    if (!this.health.isHealthy()) return decline('main-not-healthy');
    if (this.mainSupersededAt.has(sha)) return decline('head-superseded');
    if (!info) return decline('commit-info-unavailable');
    if (!this.seams.baseHead) return decline('main-head-reader-unavailable');
    const landingTree = info.tree;
    if (!isValidSha(landingTree)) return decline('invalid-landing-tree');
    const lease = this.leaseState();
    if (!lease.holds) return decline('lease-not-held');
    const generation = this.mainCreditGeneration;
    const [baseSha, mergeParentHead] = info.parents;
    if (!isValidSha(baseSha)) return decline('invalid-landing-parent');
    // Rule A, checked here BEFORE the async landing lookup and again at the commit guard: a parent that is not
    // green yet but whose own local result is still to come decides first. Harm prevented: a child credited
    // past a parent whose run then fails or is refused as a repeat retry.
    // The decline is today's, word for word: with the parent's result pending nothing about this landing has changed.
    if (this.health.snapshot().lastGreenHead !== baseSha && this.parentResultPending(baseSha)) {
      return decline('landing-parent-not-last-green', undefined, { field: 'landingParent', actual: baseSha, expected: this.health.snapshot().lastGreenHead });
    }

    let landing: { pr: number; headSha: string } | null;
    if (info.parents.length === 1 && this.seams.squashLanding) {
      landing = await this.seams.squashLanding(sha).catch(() => null);
    } else if (info.parents.length === 2 && this.seams.mergedPr && isValidSha(mergeParentHead)) {
      const pr = Number(/^Merge pull request #(\d+) from /.exec(info.subject)?.[1]);
      landing = isValidPr(pr) && await this.seams.mergedPr(pr, sha, mergeParentHead).catch(() => false) // @silent-fallback-ok: an unreadable landing association denies credit rather than guessing which PR landed.
        ? { pr, headSha: mergeParentHead } : null;
    } else {
      return decline('landing-not-squash-or-merge');
    }
    if (!landing) return decline('landing-association-unavailable');
    if (!isValidPr(landing.pr) || !isValidSha(landing.headSha)) return decline('landing-association-invalid');
    // A lease can change during the landing lookup; stop this proof attempt before
    // baseline checks so the next observation owns scheduling.
    if (generation !== this.mainCreditGeneration) return decline('credit-generation-changed-during-proof', landing.pr);
    const { pr, headSha } = landing;
    const stackedKey = `${pr}:${headSha}`;
    const stackedCandidate = this.stackedCandidatesByLandingKey.get(stackedKey) ?? null;
    // Parent continuity is relaxed for an exact tested landing (Chief 034f5d29 / c8a0751d, Scaling 034f5d29, 18 Dec):
    // one uncredited landing (a release, a peer landing past the cap) used to refuse every later landing, the Studio's
    // own passes included, until a full main check. The evidence binding is kept: the record must be stored under the
    // actual landing parent (or, for a release-carried landing, its tested base through exactly one certified release),
    // and its tested tree must equal the landed tree. What replaces the parent-is-last-green check is a continuity
    // snapshot: the last green head seen now must be unchanged after the proof and at the health write.
    const greenAtStart = this.health.snapshot().lastGreenHead;
    const parentRelaxed = !stackedCandidate && greenAtStart !== baseSha;
    let proofBaseSha = baseSha;
    const refuseStackedProof = (reason: 'stacked-landing-tree-differs' | 'stacked-landing-base-differs' | 'stacked-landing-release-bridged', comparison: Record<string, unknown>): false => {
      this.stackedCandidatesByLandingKey.delete(stackedKey);
      this.audit({ event: 'main-equal-tree-credit-declined', headSha: sha, pr, reason, comparison });
      this.enqueueMain(sha, 'head-changed');
      return false;
    };
    if (stackedCandidate) {
      const parent = await this.seams.commitInfo?.(baseSha).catch(() => null) ?? null;
      if (this.now() - stackedCandidate.preparedAt >= MERGE_LINE.handoffMaxMs
        || stackedCandidate.generation !== this.mainCreditGeneration
        || stackedCandidate.pr !== pr || stackedCandidate.headSha !== headSha) {
        return refuseStackedProof('stacked-landing-base-differs', {
          actualParent: baseSha, actualParentTree: parent?.tree ?? null,
          expectedParentTree: stackedCandidate.expectedBaseTree, testedBaseSha: stackedCandidate.recordBaseSha,
          expectedBaseSha: stackedCandidate.expectedBaseSha,
        });
      }
      if (stackedCandidate.releaseBridge) {
        // Proven equal to the tested tree plus certified releases, never itself tested: the full main check decides.
        return refuseStackedProof('stacked-landing-release-bridged', { actualLandingTree: info.tree, testedTree: stackedCandidate.testedTree,
          prospectiveTree: stackedCandidate.releaseBridge.prospectiveTree, releases: stackedCandidate.releaseBridge.releases });
      }
      if (info.tree !== stackedCandidate.testedTree) {
        return refuseStackedProof('stacked-landing-tree-differs', {
          actualLandingTree: info.tree, testedTree: stackedCandidate.testedTree,
          prospectiveTree: stackedCandidate.testedTree, potentialMergeCommitSha: stackedCandidate.potentialMergeCommitSha,
        });
      }
      const parentMismatch = stackedCandidate.expectedBaseTree
        ? !parent?.tree || parent.tree !== stackedCandidate.expectedBaseTree
        : baseSha !== stackedCandidate.expectedBaseSha;
      if (parentMismatch) {
        return refuseStackedProof('stacked-landing-base-differs', {
          actualParent: baseSha, actualParentTree: parent?.tree ?? null,
          expectedParent: stackedCandidate.expectedBaseSha, expectedParentTree: stackedCandidate.expectedBaseTree,
          testedBaseSha: stackedCandidate.recordBaseSha,
        });
      }
      proofBaseSha = stackedCandidate.recordBaseSha;
    }
    let signed = this.retainedSignedImport({ repo: this.cfg.repo, pr, headSha, baseSha: proofBaseSha, baseRefName: 'main' });
    let localRun = this.retainedLocalRun({ repo: this.cfg.repo, pr, headSha, baseSha: proofBaseSha, baseRefName: 'main' });
    // Release-carried landing (Operations release-proof-20261218.md, "Carry the proof into main credit"):
    // the change was tested on T, a certified release R (sole parent T) landed, then the change landed on R.
    // Its evidence is stored under T, not R. Direct evidence always comes first; this path runs only
    // when there is none, links the T evidence through exactly one certified release, and recomputes
    // the binding from the exact commits every time (no stored binding, so a restart re-proves it).
    let carried: { release: string; testedBase: string; certified: string; testedTree: string; predictedTree: string;
      chain?: Array<{ sha: string; parent: string; delta: string }> } | null = null;
    // Rule A through a certified release (Scaling c6e92413 (1)): observation may jump from T straight to a landing over
    // the release R, so no R -> T alias exists yet. Once the carried proof has bound R to T, T's own pending local result
    // (a running full run or a queued must-run recheck) decides first too, after the lookup and through the write.
    // Gated on relaxation against the ACTUAL parent R only (Scaling 90cdc829 (2)): a T that was green before but has a
    // mandatory recheck running or queued still decides first. A decided T was already released before the late credit.
    const parentPending = (): boolean => this.health.snapshot().lastGreenHead !== baseSha
      && (this.parentResultPending(baseSha) || (carried !== null && this.parentResultPending(carried.testedBase)));
    if (!stackedCandidate && !signed && !localRun && info.parents.length === 1
      && this.seams.releaseProof && this.seams.commitInfo) {
      // Back from the landing's parent through certified releases only (Chief 884b32ec: any number), until a
      // base holds this PR's retained evidence. One release is the proof as before; several are the chain proof.
      const chain: Array<{ sha: string; parent: string; delta: string }> = [];
      let found: { testedBase: string } | null = null;
      for (let at = baseSha, step = 0; step < RELEASE_CHAIN_LIMITS.maxSteps; step++) {
        const c = await this.chainCommit(at); // @silent-fallback-ok inside: no release information gives no carried proof (ordinary decline below)
        if (!c?.certifiedRelease || c.parents.length !== 1 || !isValidSha(c.parents[0])) break;
        chain.unshift({ sha: at, parent: c.parents[0], delta: c.certifiedRelease.delta });
        const s2 = this.retainedSignedImport({ repo: this.cfg.repo, pr, headSha, baseSha: c.parents[0], baseRefName: 'main' });
        const l2 = this.retainedLocalRun({ repo: this.cfg.repo, pr, headSha, baseSha: c.parents[0], baseRefName: 'main' });
        if (s2?.verdict.qualifies || l2) { found = { testedBase: c.parents[0] }; break; }
        at = c.parents[0];
      }
      const rel = found ? { releaseDelta: chain[chain.length - 1].delta } : null;
      const testedBase = found?.testedBase ?? null;
      if (found && rel && testedBase) {
        const single = chain.length === 1;
        const s2 = this.retainedSignedImport({ repo: this.cfg.repo, pr, headSha, baseSha: testedBase, baseRefName: 'main' });
        const l2 = this.retainedLocalRun({ repo: this.cfg.repo, pr, headSha, baseSha: testedBase, baseRefName: 'main' });
        const rec2 = s2?.verdict.qualifies ? s2.record : l2;
        if (rec2) {
          const r = await this.seams.releaseProof({ testedBase, mainSha: baseSha, headSha, ...(single ? {} : { releases: chain.map((x) => ({ sha: x.sha, parent: x.parent })) }) })
            .catch((e): ReleaseProofResult => ({ ok: false, reason: 'merge-failed', detail: String(e).slice(0, 160), ms: 0 })); // @silent-fallback-ok: a thrown calculation gives no proof
          const v = single
            ? decideReleaseProof(r, { recordMergeTree: rec2.mergeTree, certifiedDelta: rel.releaseDelta })
            : decideReleaseChainProof(r, { recordMergeTree: rec2.mergeTree, certified: chain.map((x) => ({ sha: x.sha, delta: x.delta })) });
          const landsAsPredicted = r.ok && r.prospectiveTree === info.tree;
          this.audit({ event: 'main-release-carried-proof', headSha: sha, pr, prHead: headSha, release: baseSha, testedBase,
            evidence: s2?.verdict.qualifies ? 'signed-import' : 'local-run', evidenceAttemptId: s2?.verdict.qualifies ? s2.verdict.proof.attemptId : null,
            certified: rel.releaseDelta, testedTree: rec2.mergeTree, landingTree: info.tree, ms: r.ms, ...(single ? {} : { releases: chain }),
            ...(r.ok ? { predictedTree: r.prospectiveTree, delta: r.delta } : { gitDetail: r.detail ?? null }),
            credit: v.credit && landsAsPredicted, ...(v.credit ? (landsAsPredicted ? {} : { reason: 'landing-tree-not-predicted' }) : { reason: v.reason }) });
          if (!v.credit || !r.ok) return decline('release-carried-proof-refused', pr, { field: 'releaseProof', actual: v.credit ? 'no tree' : v.reason, expected: 'exact tested tree and certified release delta' });
          if (!landsAsPredicted) return decline('release-carried-landing-tree-differs', pr, { field: 'landingTree', actual: info.tree, expected: r.prospectiveTree });
          if (generation !== this.mainCreditGeneration) return decline('credit-generation-changed-during-proof', pr);
          carried = { release: baseSha, testedBase, certified: rel.releaseDelta, testedTree: rec2.mergeTree, predictedTree: r.prospectiveTree,
            ...(single ? {} : { chain }) };
          signed = s2; localRun = s2?.verdict.qualifies ? null : l2;
          if (parentPending()) return decline('landing-parent-result-pending', pr, {
            field: 'releaseTestedBase', actual: testedBase, release: baseSha, localFullMainParent: this.localFullMainParent, at: 'after-release-lookup',
          });
        }
      }
    }
    const useSigned = !!signed?.verdict.qualifies;
    comparedSource = useSigned ? 'signed-import' : localRun ? 'local-run' : 'unknown';
    if (!useSigned && !localRun) {
      return decline(signed ? 'signed-import-proof-unqualified' : 'signed-import-proof-missing', pr, {
        field: 'evidence', expected: 'qualified signed import or exact local run',
        actual: signed ? (signed.verdict.qualifies ? 'qualified signed import' : signed.verdict.reason) : 'missing',
      });
    }
    const record = useSigned ? signed!.record : localRun!;
    comparedRecord = record;
    const proofAttemptId = signed?.verdict.qualifies ? signed.verdict.proof.attemptId : undefined;
    const sourceLabel = useSigned ? 'signed-record' : 'local-run-record';
    const declineRecordCheck = (field: string, reason: string, actual: unknown, expected: unknown): false =>
      decline(reason, pr, { source: sourceLabel, field, actual, expected });
    if (record.outcome !== 'success') return declineRecordCheck('outcome', 'record-outcome-mismatch', record.outcome, 'success');
    // A carried proof compares the record with its own tested tree; the landing tree was matched to the prediction above.
    const expectedRecordTree = carried ? carried.testedTree : info.tree;
    if (record.mergeTree !== expectedRecordTree) return declineRecordCheck('mergeTree', 'record-tree-mismatch', record.mergeTree, expectedRecordTree);
    if (record.verifierVersion !== this.cfg.verifierVersion) return declineRecordCheck('verifierVersion', 'record-verifier-mismatch', record.verifierVersion, this.cfg.verifierVersion);
    if (record.policyHash !== this.policyHash) return declineRecordCheck('policyHash', 'record-policy-mismatch', record.policyHash, this.policyHash);
    if (record.nodeVersion !== this.cfg.nodeVersion) return declineRecordCheck('nodeVersion', 'record-node-version-mismatch', record.nodeVersion, this.cfg.nodeVersion);
    if (record.borrowed) return declineRecordCheck('borrowed', 'record-borrowed', record.borrowed, false);
    // A short run (tests and documents only) ran a selection, never the full lanes: it never stands in for main's own run.
    if (record.shortRun) return declineRecordCheck('shortRun', 'record-short-run', record.shortRun, false);
    if (!hasCompleteGreenGatingLanes(record)) {
      const required = LANES.filter((lane) => lane.gating).map((lane) => lane.name);
      const actual = record.lanes.map((lane) => ({ name: lane.name, gating: lane.gating, files: lane.files,
        tests: lane.tests, passed: lane.passed, failed: lane.failed, skipped: lane.skipped, todo: lane.todo }));
      return declineRecordCheck('gatingLanes', 'record-gating-lanes-incomplete', actual,
        { required, rule: 'each required gating lane has counted files and tests, at least one pass, and no failures' });
    }

    const retryState = this.inspectEqualTreeRetryFiles(record);
    if (retryState.files.length > 0 && !this.equalTreeRetryHistoryKnown) {
      return decline('retry-history-unknown', pr, {
        field: 'retryHistory', actual: 'unknown after service start or lease change',
        expected: 'a clean, complete, current local main run in this process',
        retriedFiles: retryState.files,
      });
    }
    if (retryState.repeats.length > 0) {
      const repeated = retryState.repeats.map((file) => ({ file, firstSeenAt: this.equalTreeRepeatRetryFiles.get(file) ?? null }));
      this.rememberEqualTreeRetryFiles(retryState.files);
      this.invalidateMainBaselineForRepeatRetry();
      this.equalTreeRepeatRetryFallback = { headSha: sha, generation: this.mainCreditGeneration };
      this.reportEqualTreeRepeatRetry(retryState.repeats, { pr, headSha: sha, phase: 'credit' });
      return decline('repeat-retry', pr, {
        field: 'flakyRetried.files', actual: repeated,
        expected: { noRepeatWithinMs: EQUAL_TREE_REPEAT_RETRY_WINDOW_MS },
      });
    }
    // Evidence age and baseline eligibility are separate: a release-carried local run tested the pre-release
    // tree, so its age is checked but it never stands in for the independent baseline (no reset, one credit charged).
    const localEvidenceAt = localRun && !useSigned && !record.flakyRetried?.length ? Date.parse(record.finishedAt) : null;
    const localRunFinishedAt = carried ? null : localEvidenceAt;
    const localRunStillFresh = (): boolean => localEvidenceAt === null
      || (Number.isFinite(localEvidenceAt) && localEvidenceAt <= this.now()
        && this.now() - localEvidenceAt < MAIN_VERIFY_LIMITS.independentBaselineMs);
    if (!localRunStillFresh()) {
      return decline('local-run-baseline-expired', pr, {
        field: 'finishedAt', actual: record.finishedAt,
        expected: { notFuture: true, maxAgeMs: MAIN_VERIFY_LIMITS.independentBaselineMs, now: this.now() },
      });
    }
    const baselineReason = (freshParentGreen && !carried) || localRunFinishedAt !== null ? null : this.mainBaselineRequiredReason();
    if (baselineReason) return decline(baselineReason, pr, {
      field: 'independentBaseline', actual: { completedAt: this.localMainBaselineAt, credits: this.equalTreeMainCredits, now: this.now() },
      expected: { maxAgeMs: MAIN_VERIFY_LIMITS.independentBaselineMs, maxCredits: MAIN_VERIFY_LIMITS.maxEqualTreeCredits },
      ...(baselineReason === 'independent-baseline-missing' ? { diagnostic: this.independentBaselineMissingDiagnostic() } : {}),
    });

    // The audit ratchet reads each report from the tested PR head, so either proof binds the landed
    // audit inputs to a green check: unchanged from the tested base (its green parent read them), or
    // equal to the tested head (the tested run read exactly them). A landing that adds an audit
    // report passes only the second (#4674, #4675).
    const auditInputsMatch = async (from: string): Promise<boolean> =>
      await this.seams.squashAuditInputsUnchanged?.(from, sha).catch(() => false) === true;
    if (info.parents.length === 1 && !await auditInputsMatch(proofBaseSha) && !await auditInputsMatch(headSha)) {
      this.audit({ event: 'main-equal-tree-audit-inputs-unproved', headSha: sha, pr });
      return decline('squash-audit-inputs-unproved', pr);
    }
    const current = await this.seams.baseHead('main').catch(() => null);
    const live = this.leaseState();
    if (this.stopped) return decline('service-stopped', pr);
    if (owner && !owner()) return decline('retarget-proof-not-owned', pr);
    if (this.mainObs.head !== sha) return decline('main-head-changed-during-proof', pr);
    if (this.mainSupersededAt.has(sha)) return decline('head-superseded-during-proof', pr);
    if (generation !== this.mainCreditGeneration) return decline('credit-generation-changed', pr);
    if (!live.holds) return decline('lease-not-held-after-proof', pr);
    if (live.epoch !== lease.epoch) return decline('lease-epoch-changed', pr);
    if (live.holder !== lease.holder) return decline('lease-holder-changed', pr);
    if (!this.health.isHealthy()) return decline('main-not-healthy-after-proof', pr);
    if (!stackedCandidate && this.health.snapshot().lastGreenHead !== greenAtStart) return decline('last-green-changed-during-proof', pr, {
      field: 'lastGreenHead', actual: this.health.snapshot().lastGreenHead, expected: greenAtStart,
    });
    if (parentPending()) return decline('landing-parent-result-pending', pr, {
      field: 'landingParent', actual: baseSha, ...(carried ? { releaseTestedBase: carried.testedBase } : {}),
      localFullMainParent: this.localFullMainParent, at: 'after-proof',
    });
    const finalBaselineReason = (freshParentGreen && !carried) || localRunFinishedAt !== null ? null : this.mainBaselineRequiredReason();
    if (finalBaselineReason) return decline(finalBaselineReason, pr, {
      field: 'independentBaseline', actual: { completedAt: this.localMainBaselineAt, credits: this.equalTreeMainCredits, now: this.now() },
      expected: { maxAgeMs: MAIN_VERIFY_LIMITS.independentBaselineMs, maxCredits: MAIN_VERIFY_LIMITS.maxEqualTreeCredits },
      ...(finalBaselineReason === 'independent-baseline-missing' ? { diagnostic: this.independentBaselineMissingDiagnostic() } : {}),
    });
    // A competing observation may have completed the same proof while this one awaited GitHub.
    // The pending-write map below shares its health write so one head consumes only one credit.
    if (this.equalTreeMainCreditedHeads.has(sha)) return true;
    if (current !== sha) {
      // Invalidate the pending observation. The next protected read owns dispatch.
      this.mainObs.handled = null;
      this.noteMainHead(current);
      return decline('protected-main-head-moved-during-proof', pr);
    }
    // Share an in-progress health write with competing observations, but reserve no
    // credited head or budget until that durable write succeeds.
    let localRunExpiredAtCommit = false;
    let retryHistoryCreditPending = false;
    let retryHistoryAttemptToken: string | null = null;
    if (retryState.files.length > 0) {
      retryHistoryAttemptToken = crypto.randomBytes(16).toString('hex');
      retryHistoryCreditPending = this.beginEqualTreeRetryHistoryAttempt(retryHistoryAttemptToken);
      if (!retryHistoryCreditPending) return decline('retry-history-persistence-failed', pr, {
        field: 'retryHistory', actual: 'could not durably create pending marker', expected: 'durable retry-state write before credit',
      });
    }
    const creditWrite = (async (): Promise<boolean> => {
      const healthAction = await this.health.onVerify(sha, 'success', undefined, { oldestUnverifiedAt: null }, () => {
        const beforeWriteLease = this.leaseState();
        if (!localRunStillFresh()) {
          localRunExpiredAtCommit = true;
          return false;
        }
        return !this.stopped && (!owner || owner()) && this.mainObs.head === sha && generation === this.mainCreditGeneration
          && beforeWriteLease.holds && beforeWriteLease.epoch === lease.epoch && beforeWriteLease.holder === lease.holder
          && this.health.isHealthy() && this.health.snapshot().lastGreenHead === (stackedCandidate ? baseSha : greenAtStart)
          && !parentPending();
      });
      if (healthAction === 'stale') {
        return decline(localRunExpiredAtCommit ? 'local-run-baseline-expired-before-health-commit' : 'health-write-guard-rejected', pr, {
          field: localRunExpiredAtCommit ? 'finishedAt' : 'healthWriteGuard',
          actual: localRunExpiredAtCommit ? record.finishedAt : { head: this.mainObs.head, lease: this.leaseState() },
          expected: localRunExpiredAtCommit ? { maxAgeMs: MAIN_VERIFY_LIMITS.independentBaselineMs, now: this.now() } : { currentHead: sha, leaseEpoch: lease.epoch, leaseHolder: lease.holder },
        });
      }
      if (generation !== this.mainCreditGeneration) return decline('credit-generation-changed-during-health-write', pr);
      if (this.mainObs.head !== sha) return decline('main-head-changed-during-health-write', pr);
      const writtenLease = this.leaseState();
      if (!writtenLease.holds) return decline('lease-not-held-after-health-write', pr);
      if (writtenLease.epoch !== lease.epoch) return decline('lease-epoch-changed-during-health-write', pr);
      if (writtenLease.holder !== lease.holder) return decline('lease-holder-changed-during-health-write', pr);
      if (this.equalTreeMainCreditedHeads.has(sha)) return true;
      // A retry enters the repeat set only after its durable health credit succeeded.
      if (retryState.files.length > 0) {
        this.rememberEqualTreeRetryFiles(retryState.files);
        if (!this.persistEqualTreeRetryHistory(false)) {
          retryHistoryCreditPending = false; // the pending marker deliberately remains: restart must fail closed
          return decline('retry-history-persistence-failed', pr);
        }
        if (!this.clearEqualTreeRetryHistoryAttempt(retryHistoryAttemptToken)) {
          retryHistoryCreditPending = false;
          this.failEqualTreeRetryHistoryPersistence('retry-credit-pending-marker-clear-failed');
          return decline('retry-history-persistence-failed', pr);
        }
        retryHistoryCreditPending = false;
      }
      // A direct local run tests this exact landed tree, so the run itself is an independent
      // baseline. Its finish time bounds freshness; a partial or old run never gets here.
      if (localRunFinishedAt !== null) {
        this.localMainBaselineAt = localRunFinishedAt;
        this.baselinePriorityUsed = false;
        this.lastMainBaselineRequestAt = null;
        this.equalTreeMainCredits = 0;
        this.equalTreeMainCreditedHeads.clear();
      } else if (freshParentGreen && !carried) {
        // A just-completed full parent green establishes the baseline for this exact child
        // only after the signed proof and credited health record both succeed. The parent's own
        // evidence is written down here too, so a restart finds the baseline it rests on.
        if (!this.adoptLateCleanParent(baseSha, lease)) return decline('late-parent-adoption-persistence-failed', pr);
        this.localMainBaselineAt = this.now();
        this.baselinePriorityUsed = false;
        this.lastMainBaselineRequestAt = null;
        this.equalTreeMainCredits = 0;
        this.equalTreeMainCreditedHeads.clear();
      }
      if (localRunFinishedAt === null) this.equalTreeMainCredits++;
      this.equalTreeMainCreditedHeads.add(sha);
      if (stackedCandidate) this.stackedCandidatesByLandingKey.delete(stackedKey);
      // Equal-tree credit does not advance the existing trust clock.
      if (this.mainObs.head === sha) this.mainObs.oldestUnverifiedAt = null;
      // Durable receipt for a compatible restart. A retried run, a missing holding, or a baseline
      // that cannot be read back from the full-evidence anchor leaves none (a restart then re-checks).
      const creditTrust = this.trust();
      const creditAnchor = creditTrust.anchor?.fullEvidence === true ? creditTrust.anchor : null;
      const anchorIsBaseline = !!creditAnchor && this.localMainBaselineAt !== null
        && Date.parse(creditAnchor.finishedAt) <= this.localMainBaselineAt;
      // A local queued main check is not saved across a restart, so a must-run check of this head
      // must not be outlived by a receipt that would restore the credit without it.
      const mustRunOwed = (entry: QueueEntry | undefined): boolean =>
        !!entry && entry.kind === 'main' && !entry.remote && entry.headSha === sha && entry.explicitRerun === true;
      // A release-carried credit keeps a receipt bound to its own evidence key (the tested base) and tested
      // tree, separate from the release parent and the landing tree; a restart re-proves it before restoring.
      const receiptKept = !this.retriedMainBaseline && !record.flakyRetried?.length && !!creditTrust.holding
        && !this.queue.some(mustRunOwed) && !mustRunOwed(this.starting ?? undefined) && !mustRunOwed(this.inFlight?.entry)
        && (localRunFinishedAt !== null || ((!!proofAttemptId || !!carried) && anchorIsBaseline));
      this.saveMainCreditReceipt(receiptKept ? {
        head: sha, tree: landingTree, pr, prHead: headSha, proofBaseSha: carried ? carried.testedBase : proofBaseSha,
        evidenceSource: proofAttemptId ? 'signed-import' : 'local-run',
        attemptId: proofAttemptId ?? null,
        creditedAt: new Date(this.now()).toISOString(), credits: this.equalTreeMainCredits,
        machineId: this.cfg.machineId, verifierVersion: this.cfg.verifierVersion,
        policyHash: this.policyHash, nodeVersion: this.cfg.nodeVersion,
        anchor: localRunFinishedAt !== null || !creditAnchor ? null : { head: creditAnchor.head, finishedAt: creditAnchor.finishedAt },
        ...(carried ? { releaseCarried: { release: carried.release, testedBase: carried.testedBase, testedTree: carried.testedTree,
          releaseDelta: carried.certified, predictedTree: carried.predictedTree } } : {}),
      } : null);
      this.audit({ event: 'main-equal-tree-credit', headSha: sha, pr, tree: info.tree,
        ...(parentRelaxed ? { parentContinuity: { relaxed: true, landingParent: baseSha, lastGreenAtStart: greenAtStart } } : {}),
        ...(proofAttemptId ? { attemptId: proofAttemptId, evidenceSource: 'signed-import' } : { evidenceSource: 'local-run' }),
        ...(carried ? { releaseCarried: { release: carried.release, testedBase: carried.testedBase, releaseDelta: carried.certified,
          testedTree: carried.testedTree, predictedTree: carried.predictedTree } } : {}),
        ...(record.flakyRetried?.length ? { flakyRetried: record.flakyRetried.slice(0, 10).map((retry) => ({
          file: retry.file, lane: retry.lane,
          failedTests: retry.failedTests?.slice(0, 20) ?? [],
          failedTestsTotal: retry.failedTestsTotal ?? retry.failedTests?.length ?? 0,
        })) } : {}),
        creditsSinceLocalBaseline: this.equalTreeMainCredits });
      return true;
    })().finally(() => {
      if (retryHistoryCreditPending) this.failEqualTreeRetryHistoryPersistence('retry-credit-not-committed');
    });
    this.equalTreeMainCreditPending.set(sha, creditWrite);
    try { return await creditWrite; }
    finally { if (this.equalTreeMainCreditPending.get(sha) === creditWrite) this.equalTreeMainCreditPending.delete(sha); }
  }

  /**
   * Durable side of the fresh-parent credit (blocker one, 12 Dec): the exact parent whose late
   * clean check the credit just adopted becomes the full-evidence anchor, and a clean parent makes
   * the retry history known (the repeat set is kept, not cleared). Only for the parent the child
   * credit names, under the same credit generation and lease, and only when the plain anchor and
   * the saved local green already name that same run, so the pair a restart reads stays one pair.
   * Anything else adopts nothing and the credit proceeds as before. Returns false only when the
   * durable write failed; the persistence failure path has then already dropped the baseline.
   */
  private adoptLateCleanParent(parentHead: string, lease: { epoch?: number | null; holder?: string | null }): boolean {
    const p = this.lateParentEvidence;
    if (!p || p.head !== parentHead || p.generation !== this.mainCreditGeneration
      || p.epoch !== (lease.epoch ?? null) || p.holder !== (lease.holder ?? null)) return true;
    const t = this.trust();
    const history = this.readFlakyHistory();
    if (!t.holding || t.anchor?.head !== p.head || t.anchor.finishedAt !== p.finishedAt || history.unreadable
      || history.greenMain?.origin !== 'local' || history.greenMain.headSha !== p.head || history.greenMain.finishedAt !== p.finishedAt) {
      this.audit({ event: 'main-late-parent-adoption-skipped', parentHead, reason: 'saved-pair-does-not-name-this-run' });
      return true;
    }
    t.anchor = {
      head: p.head, finishedAt: p.finishedAt, fullEvidence: true,
      machineId: p.machineId, verifierVersion: p.verifierVersion, policyHash: p.policyHash, nodeVersion: p.nodeVersion,
    };
    if (p.clean) {
      this.equalTreeRetryHistoryKnown = true;
      this.equalTreeCleanMain = { headSha: p.head, finishedAt: p.finishedAt };
      this.equalTreeCleanMainFresh = true;
    }
    // The anchor must be on disk before anything rests on it: a history or receipt written over an
    // anchor that exists only in memory would let a restart trust what was never saved.
    if (!this.saveTrust()) {
      this.failEqualTreeRetryHistoryPersistence('late-parent-anchor-write-failed');
      return false;
    }
    if (!this.persistEqualTreeRetryHistory(false)) return false;
    this.lateParentEvidence = null;
    this.audit({ event: 'main-late-parent-adopted', parentHead, finishedAt: p.finishedAt, retryHistoryKnown: this.equalTreeRetryHistoryKnown });
    return true;
  }

  /** Share only the health verdict. The parent owns the baseline, credit count and retry history. */
  private async creditRelease(sha: string, parent: string, info: CommitInfo, current: () => boolean): Promise<boolean> {
    const eligible = () => current() && !this.mainBaselineRequired()
      && this.health.isHealthy() && this.health.snapshot().lastGreenHead === parent;
    if (!eligible()) return false;
    const live = await this.seams.baseHead?.('main').catch(() => null); // @silent-fallback-ok: no credit without an authoritative read
    if (live !== sha || !eligible() || await this.health.onVerify(sha, 'success', undefined,
      { oldestUnverifiedAt: null }, eligible) === 'stale' || !current()) return false;
    this.mainObs.oldestUnverifiedAt = null;
    this.audit({ event: 'main-release-credit', headSha: sha, parent, delta: info.releaseDelta });
    return true;
  }

  /**
   * A merge can land while its parent main verify is running. The first observation
   * correctly refuses credit until that parent turns green; retry once the full local
   * result is recorded, and remove only the matching queued full verify if the proof fits.
   * A must-run entry (`explicitRerun`) is never removed: the credit stands and the full check runs.
   */
  private async creditCurrentLandingAfterParentGreen(parentHead: string): Promise<void> {
    const decline = (reason: string, headSha?: string): void => {
      this.audit({ event: 'main-equal-tree-credit-declined', parentHead, ...(headSha ? { headSha } : {}), reason,
        comparison: { condition: reason, expectedParent: parentHead, actualLastGreen: this.health.snapshot().lastGreenHead,
          currentHead: this.mainObs.head, healthy: this.health.isHealthy(), lease: this.leaseState() } });
    };
    if (this.cfg.peerOnly) { decline('peer-only-service'); return; }
    if (!this.health.isHealthy()) { decline('main-not-healthy-after-parent'); return; }
    if (this.health.snapshot().lastGreenHead !== parentHead) { decline('parent-not-last-green'); return; }
    const head = this.mainObs.head;
    if (!head || head === parentHead) return;
    if (!isValidSha(head)) { decline('invalid-current-main-head', head); return; }
    if (this.mainSupersededAt.has(head)) { decline('child-head-superseded', head); return; }
    const lease = this.leaseState();
    const generation = this.mainCreditGeneration;
    const info = this.seams.commitInfo ? await this.seams.commitInfo(head).catch(() => null) : null;
    if (!info) { decline('child-commit-info-unavailable', head); return; }
    if (info.parents.length !== 1 && info.parents.length !== 2) { decline('child-not-squash-or-merge', head); return; }
    // Late green across a moved head (Scaling 108e869e part 2, review 101): the head's first parent is not the
    // just-green parent (a release and another landing came between, 22:20:33 on 18 Dec). Only a verified PR
    // landing is tried, through the ordinary exact-evidence proof (parent continuity, freshParentGreen=false, so
    // the baseline and credit cap apply in full and no late-parent evidence is adopted). A release head declines as before.
    const parentMatches = info.parents[0] === parentHead;
    if (!parentMatches && (info.releaseDelta || info.parents.length !== 1 && info.parents.length !== 2)) {
      decline('child-parent-does-not-match-verified-parent', head); return;
    }
    if (this.mainObs.head !== head) { decline('main-head-changed-during-child-read', head); return; }
    const sameOwner = () => {
      const live = this.leaseState();
      return !this.stopped && this.mainObs.head === head && generation === this.mainCreditGeneration
        && lease.holds && live.holds && lease.epoch === live.epoch && lease.holder === live.holder && this.health.isHealthy();
    };
    if (!parentMatches) {
      if (!sameOwner()) { decline('moved-head-owner-changed-during-child-read', head); return; }
      if (!await this.maybeCreditEqualTreeMain(head, info, false, sameOwner)) return;
      // Scaling c6e92413 (3): the credit may have been a joined proof started under another owner; nothing below
      // (success audit, queue removal) runs unless this owner still holds after the awaited write.
      if (!sameOwner()) { decline('moved-head-owner-changed-after-credit', head); return; }
      this.audit({ event: 'main-late-green-moved-head-credit', parentHead, headSha: head, landingParent: info.parents[0] });
    } else if (releaseCollapsesInto(info, new Set([parentHead])) === parentHead) {
      const current = () => {
        const live = this.leaseState();
        return this.mainObs.head === head && !this.stopped && generation === this.mainCreditGeneration
          && lease.holds && live.holds && lease.epoch === live.epoch && lease.holder === live.holder;
      };
      if (!await this.creditRelease(head, parentHead, info, current)) {
        if (current() && this.health.snapshot().lastGreenHead !== head) this.enqueueMain(head, 'head-changed');
        return;
      }
      this.releaseAlias.set(head, parentHead);
      if (this.releaseAlias.size > 50) this.releaseAlias.delete(this.releaseAlias.keys().next().value as string);
    } else if (!await this.maybeCreditEqualTreeMain(head, info, true)) return;

    const index = this.queue.findIndex((entry) => entry.kind === 'main' && !entry.remote && entry.headSha === head);
    if (index >= 0) {
      // Read here, after every await above: a must-run entry (an explicit rerun, a shared-failure
      // check, a local corroboration) can be queued for this head, or the queued entry marked, while
      // the proof awaits. The credit stands (the landing is green on its exact proof); the deliberate
      // full check is kept and runs. Harm prevented: a suspicion-driven main check cancelled by a credit.
      if (this.queue[index].explicitRerun === true) {
        this.audit({ event: 'main-equal-tree-queued-verify-kept', headSha: head, parentHead, reason: 'must-run' });
        return;
      }
      this.queue.splice(index, 1);
      this.persistQueue();
      this.audit({ event: 'main-equal-tree-queued-verify-dropped', headSha: head, parentHead });
    }
  }

  /* @self-action-controller: local-verify-red-main-recovery */
  /**
   * A new main head while main is red (red-main recovery, Chief 2026-12-09):
   * (a) the hold lifts when this head has exactly the tree a passing PR verify built on the red
   *     head, so every gating lane, the failing files included, passed on it; the full main
   *     verify still runs and re-arms the hold if it fails;
   * (c) a repair candidate verified against an older base is verified again against this head,
   *     instead of waiting at `repair-only` (#4505 sat there an hour after main moved).
   */
  private onRedMainHead(sha: string): void {
    const red = this.health.snapshot().redHead;
    if (!red || !this.leaseState().holds) return;
    const work = Promise.resolve().then(async () => {
      if (this.seams.commitInfo && this.recoveryLift?.redHead !== red) {
        const info = await this.seams.commitInfo(sha).catch(() => null);
        const landing = info && info.parents[0] === red ? await this.landingOf(sha, info) : null;
        const record = landing ? this.getRecord(landing.pr, landing.headSha, 'main') : null;
        if (landing && info && record && record.outcome === 'success' && record.baseSha === red && record.mergeTree === info.tree
          && !record.flakyRetried?.length && hasCompleteGreenGatingLanes(record)
          && this.mainObs.head === sha && this.health.snapshot().redHead === red) {
          this.recoveryLift = { redHead: red, head: sha, pr: landing.pr };
          this.audit({ event: 'main-red-hold-lifted', redHead: red, headSha: sha, pr: landing.pr, tree: info.tree });
          await this.rerunFailures(red);
        }
      }
      for (const c of [...this.repairSeen.values()]) {
        if (this.queue.some((e) => e.pr === c.pr) || (this.inFlight && this.inFlight.entry.pr === c.pr)) continue;
        const res = await this.request(c.pr, { explicit: true, staleRepair: true });
        this.audit({ event: 'repair-reverify-on-new-main', pr: c.pr, headSha: sha, result: res.ok ? res.status : res.code });
      }
      this.pump();
    }).catch((e) => this.audit({ event: 'red-main-recovery-error', detail: e instanceof Error ? e.message : String(e) }));
    this.pendingMainWork.push(work);
    void work.finally(() => { const i = this.pendingMainWork.indexOf(work); if (i >= 0) this.pendingMainWork.splice(i, 1); });
  }

  /** The PR whose merge made `sha` (squash or merge commit), or null when it cannot be told. */
  private async landingOf(sha: string, info: CommitInfo): Promise<{ pr: number; headSha: string } | null> {
    if (info.parents.length === 1 && this.seams.squashLanding) return this.seams.squashLanding(sha).catch(() => null);
    const mergeParentHead = info.parents[1];
    if (info.parents.length === 2 && this.seams.mergedPr && isValidSha(mergeParentHead)) {
      const pr = Number(/^Merge pull request #(\d+) from /.exec(info.subject)?.[1]);
      return isValidPr(pr) && await this.seams.mergedPr(pr, sha, mergeParentHead).catch(() => false) ? { pr, headSha: mergeParentHead } : null;
    }
    return null;
  }

  private noteMainHeadVerified(sha: string): void {
    const i = this.verifiedMainHeads.indexOf(sha);
    if (i >= 0) this.verifiedMainHeads.splice(i, 1);
    this.verifiedMainHeads.push(sha);
    if (this.verifiedMainHeads.length > 20) this.verifiedMainHeads.shift();
  }

  /* @self-action-controller: local-verify-main-schedule */
  /**
   * `main` is probably red with no merge to trigger a verify (sharedFailureWatch.ts): two different
   * changes on the current head failed the same file (alert + verify), or one change failed on a head
   * unchanged for hours (verify only). The verify's own result moves main health through its usual
   * two-strike path; neither changes merge admission.
   */
  private onSharedFailure(shared: SharedFailure, files: string[] = [shared.file]): void {
    const head = this.mainObs.head;
    if (head === null) return;
    this.audit({ event: 'main-shared-failure', kind: shared.kind, headSha: head, file: shared.file, prs: shared.prs });
    if (shared.kind === 'shared') try {
      this.seams.signal?.(`local-verify:main-shared-failure:${head.slice(0, 12)}`, {
        headSha: head, file: shared.file, prs: shared.prs,
        note: `Two different changes (#${shared.prs.join(', #')}) failed ${shared.file} on the current main head ${head.slice(0, 12)}. Main itself is probably red; the verifier will check the failing files on main.`,
      });
    } catch { /* @silent-fallback-ok: a signal sink failure never changes the line */ }
    const snap = this.health.snapshot();
    if (snap.state === 'healthy' && snap.lastGreenHead === head && !this.mainBaselineRequired()) {
      this.enqueueMain(head, 'head-changed', true, [...new Set(files)], shared.kind);
    } else if (snap.state === 'healthy' || (snap.state === 'main-suspect' && snap.redHead === null)) {
      this.enqueueMain(head, 'head-changed', true, undefined, shared.kind);
    }
  }

  private finishMainFocus(entry: QueueEntry, outcome: 'passed' | 'failed' | 'inconclusive'): void {
    const headSha = entry.headSha;
    this.audit({ event: 'main-focus-result', headSha, files: entry.mainFailureFiles, outcome });
    if (outcome === 'passed') return;
    if (outcome === 'inconclusive') {
      try {
        this.seams.signal?.('local-verify:main-focus-inconclusive:' + headSha.slice(0, 12), {
          headSha, note: 'Failed-file check on main was inconclusive. A full main check is required.',
        });
      } catch (error) { this.audit({ event: 'main-focus-signal-error', detail: String(error) }); }
    }
    this.enqueueMain(this.mainObs.head ?? headSha, 'rerun', true, undefined, 'main-focus-' + outcome);
  }

  /**
   * `mustRun`: the request is a deliberate full check (every rerun; a shared failure or a local
   * corroboration queued as `head-changed`). The entry that ends up covering it is marked
   * `explicitRerun`, so a later retarget to an already-proven landing cannot credit it away.
   * Harm prevented: a suspicion-driven main check cancelled by evidence older than the suspicion.
   */
  private enqueueMain(sha: string, why: 'head-changed' | 'rerun', mustRun = why === 'rerun', focus?: string[], auditWhy: string = why, pump = true): void {
    // A deliberate full check of the credited head voids its restart receipt, also when a run of
    // that head already in flight covers the request (that run is lost with the process).
    if (mustRun) this.voidMainCreditReceiptForMustRun(sha);
    const f = this.inFlight;
    // A `main` verify running on a peer counts as in flight: it is never replaced (that would
    // cancel it), and a newer head queues behind it exactly as behind a local run.
    const remote = this.remoteMain();
    if (why !== 'rerun' && remote && remote.headSha === sha) return;
    // Coalesce only within one obligation. A newer landing cannot confirm an older failure.
    const pin = this.mainConfirmationHead();
    const confirming = sha === pin;
    if (confirming) {
      if (f?.entry.kind === 'main' && f.entry.headSha === pin && !f.cancelled && !f.entry.mainFailureFiles) return;
      mustRun = true;
      focus = undefined;
    }
    const i = this.queue.findIndex((e) => e.kind === 'main' && !e.remote
      && (confirming ? e.headSha === pin : e.headSha !== pin));
    const d = decideMainEnqueue({
      sha, why,
      inFlightMain: f?.entry.kind === 'main' && !f.entry.mainFailureFiles ? { headSha: f.entry.headSha, cancelled: f.cancelled } : remote ? { headSha: remote.headSha, cancelled: false } : null,
      pendingMainHead: i >= 0 ? this.queue[i].headSha : null,
    });
    if (d.action === 'skip') {
      // A pending full check covers any subset. A subset cannot absorb an independent check.
      if (i >= 0 && this.queue[i].mainFailureFiles) {
        const pending = this.queue[i];
        if (focus) {
          pending.mainFailureFiles = [...new Set([...pending.mainFailureFiles!, ...focus])];
          return;
        }
        delete pending.mainFailureFiles;
      }
      if (focus) return;
      // The pending entry covers this request, so it inherits "run in full": a rerun (also one for
      // another head, which the newer pending head covers) or a deliberate check of the pending head.
      if (mustRun && i >= 0 && (why === 'rerun' || this.queue[i].headSha === sha)) {
        this.queue[i].explicitRerun = true;
        // A rerun for an older head is covered by the pending head: that head's receipt goes too.
        this.voidMainCreditReceiptForMustRun(this.queue[i].headSha);
      }
      return;
    }
    let carried = false;
    if (d.action === 'replace') {
      const old = this.queue[i];
      carried = old.explicitRerun === true; // the replaced entry's must-run intent moves to its replacement
      this.queue.splice(i, 1); // a newer head replaces a pending one; a running one is never cancelled
      this.audit({ event: 'main-replaced', oldHead: old.headSha, newHead: sha });
    }
    this.queue.splice(confirming ? 0 : this.queue.length, 0, {
      id: crypto.randomBytes(6).toString('hex'), pr: MAIN_VERIFY_PR, headSha: sha, baseSha: sha, baseRefName: 'main',
      firstQueuedAt: this.now(), attempts: 0, errorRetries: 0, starvedRaised: false, priority: MAIN_VERIFY_LIMITS.priority, kind: 'main',
      ...(focus && d.action === 'push' ? { mainFailureFiles: focus } : {}),
      ...(mustRun || carried ? { explicitRerun: true as const } : {}),
    });
    // A must-run mark carried over from a replaced entry binds this head as well.
    if (carried) this.voidMainCreditReceiptForMustRun(sha);
    if (this.mainBaselineRequired()) this.lastMainBaselineRequestAt = this.now();
    this.audit({ event: focus && d.action === 'push' ? 'main-focus-queued' : 'main-queued', headSha: sha, why: auditWhy });
    if (pump) this.pump();
  }

  /** A live run of this service found at boot, waiting for the queue restore to match it to its entry. */
  private adoptable: InFlightIntent | null = null;

  /**
   * Why a live, identity-confirmed run from before the restart must NOT be kept, or null when
   * it may be. A run is kept only when all of this holds:
   *   - the switch is on, and this service is a coordinator (a peer attempt belongs to a
   *     hand-off whose coordinator has its own timeout and re-dispatch; it is not adopted);
   *   - it is a PR run (a `main` run has no durable queue entry to match);
   *   - its input was written for exactly this verifier and policy, and the verifier on disk
   *     has not changed since (a record from another verifier is ignored by this one);
   *   - it uses no borrowed helper (that side knows a run only from the server that started it);
   *   - it started less than one full run ceiling ago (an older process is not a run in progress).
   * The identity check itself (the process's own arguments carry this run's token) is the
   * caller's, and is the same check that authorizes killing it. It is made again at every later
   * signal (signalAdoptedGroup(), stopUnadopted()): a pid can change hands in between.
   */
  private whyNotAdoptable(rec: InFlightIntent): string | null {
    if (!this.adoptOn()) return 'switched-off';
    if (this.cfg.peerOnly) return 'peer-role';
    if (!(rec.pr > 0)) return 'not-a-pr-run';
    if (this.verifierChangedOnDisk()) return 'verifier-changed-on-disk';
    let input: { verifierVersion?: unknown; policyHash?: unknown; repo?: unknown; pr?: unknown; headSha?: unknown; baseSha?: unknown; baseRefName?: unknown; attempt?: unknown; borrowed?: unknown; preflightMode?: unknown; ruleTestsFirst?: unknown } | null = null;
    try { input = JSON.parse(fs.readFileSync(path.join(this.runsDir, `${rec.attemptToken}.input.json`), 'utf-8')); } catch { input = null; } // @silent-fallback-ok: an unreadable input means the run cannot be vouched for; it is stopped as before
    if (!input || typeof input !== 'object') return 'input-unreadable';
    if (input.verifierVersion !== this.cfg.verifierVersion || input.policyHash !== this.policyHash) return 'verifier-or-policy-differs';
    if (input.attempt !== undefined && input.attempt !== null) return 'peer-attempt'; // a hand-off from another machine: its coordinator re-dispatches
    if (input.borrowed) return 'borrowed-helper'; // the helper's side knows a run only from the server that started it
    if (input.repo !== this.cfg.repo || input.pr !== rec.pr || input.headSha !== rec.headSha
        || input.baseSha !== rec.baseSha || input.baseRefName !== rec.baseRefName) return 'input-does-not-match-marker';
    const age = this.now() - rec.startedAt;
    if (!(age >= 0) || this.now() >= restartHoldUntil(rec.startedAt, this.now(), Number.MAX_SAFE_INTEGER, runInputAllowanceMs(input))) return 'past-run-ceiling';
    return null;
  }

  /** Stop a live run found at boot that could not be matched to a queue entry (the pre-adoption behaviour). */
  private async stopUnadopted(rec: InFlightIntent, reason: string): Promise<void> {
    this.adoptable = null;
    this.audit({ event: 'orphan-not-adopted', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid, reason });
    // The reap confirmed whose process this is, but the queue restore since then can take minutes:
    // asked again here. Not confirmed means not signalled, and the record stays (as in reapSlot()).
    const args = rec.pid !== null ? await this.seams.readProcessArgs(rec.pid).catch(() => null) : null; // @silent-fallback-ok: unreadable means not confirmed, so nothing is signalled and the record stays, still blocked
    if (rec.pgid !== null && args?.includes(`--attempt-token ${rec.attemptToken}`)) this.seams.killGroup(rec.pgid, 'SIGKILL');
    if (rec.pgid === null || !this.seams.isGroupAlive(rec.pgid)) {
      this.audit({ event: 'orphan-reaped', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid });
      this.clearInFlight();
      this.blockedBy = null;
      return;
    }
    // The kill did not take yet: keep the record and stay blocked; tick() re-checks.
    this.audit({ event: 'orphan-reap-incomplete', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid });
    this.blockedBy = rec;
  }

  /**
   * An adopted run has no child handle, so its end is noticed here, from tick(). It has ended when
   *   - its result file holds a result object (the child's last act; anything still alive in the
   *     group is a leftover, swept by the exit handling as after any run), or
   *   - its process group is gone, or
   *   - its leader is definitely gone (no such process), or its pid now belongs to another
   *     program: the leader died without a result, a crashed run. An unreadable `ps` decides nothing.
   * And it is not waited on for ever: past the run ceiling plus a grace period the group is
   * stopped and the run handled as crashed.
   * A cancelled run is settled when its group is gone, also past that ceiling: after the cancel
   * grace each tick stops it again, so one unanswered identity read never leaves it standing.
   * One case holds the slot without a limit: a leader that is alive and can never be identified.
   * It may be the run, so it is not signalled and nothing is started beside it; the snapshot
   * names the reason (`stopWithheld`) and the waiting entries raise their usual alarm.
   */
  private async checkAdoptedRun(): Promise<void> {
    const f = this.inFlight;
    if (!f?.adopted || f.settled) return;
    const current = () => this.inFlight === f && !f.settled;
    const groupAlive = this.seams.isGroupAlive(f.pgid);
    let why: string | null = null;
    if (!groupAlive) why = 'group-gone';
    // No exit event comes for a cancelled run either. It was sent SIGTERM and, after the grace, SIGKILL.
    else if (f.cancelled) {
      if (!f.adoptedIdentityLost) {
        if (this.now() < (f.cancelledAt ?? 0) + LOCAL_VERIFY_LIMITS.cancelGraceMs) return;
        // Stopped again here. Its group is seen gone at a later tick.
        if (await this.signalAdoptedGroup(f, 'SIGKILL', current) !== 'not-ours' || !current()) return;
      }
      why = 'leader-pid-reused';
    }
    else if (this.now() >= restartHoldUntil(f.startedAt, this.now(), Number.MAX_SAFE_INTEGER, f.preflightAllowanceMs) + ADOPTED_RUN_GRACE_MS) why = 'past-run-ceiling';
    else if (this.isResultObject(this.readResult(f.resultPath))) why = 'result-written';
    // The leader is definitely gone (no such process) and left no result: a crashed run whose
    // stragglers keep the group alive. A run this process started ends on the leader's exit too.
    else if (this.seams.isPidAlive && !this.seams.isPidAlive(f.pgid)) why = 'leader-gone';
    else {
      const args = await this.seams.readProcessArgs(f.pgid).catch(() => null);
      if (this.inFlight !== f || f.settled || f.cancelled) return; // settled or cancelled while ps ran
      // Only a readable answer that names another program decides anything (the pid was reused,
      // so the leader is gone). No answer is also what a `ps` that timed out on a loaded machine
      // gives, and a live run must never be ended on that: it waits for one of the other signs.
      if (typeof args === 'string' && !args.includes(`--attempt-token ${f.token}`)) { why = 'leader-pid-reused'; f.adoptedIdentityLost = true; }
    }
    if (why === null) return;
    // What is left of the group is stopped before the run is settled, so nothing new starts beside
    // it. While its leader is alive but cannot be identified, neither happens: the next tick asks again.
    if (await this.signalAdoptedGroup(f, 'SIGKILL', current) === 'unreadable' || !current()) return;
    this.audit({ event: 'adopted-run-ended', pr: f.entry.pr, headSha: f.entry.headSha, why, ranMs: this.now() - f.startedAt });
    this.onExit(f, { status: null, signal: null });
  }

  /**
   * The only way an adopted run's group is signalled. This process has no child handle for it, so
   * the leader's pid (and with it the group id) may have passed to another program since the boot.
   * The arguments are read at the moment of the signal: another program there means no signal, now
   * or later. An absent leader is the ordinary crashed run, whose own stragglers still hold the
   * group (a pid is not reused while its group lives), so they are swept. An unreadable answer for
   * a leader that is alive proves nothing, and nothing is signalled on it.
   */
  private async signalAdoptedGroup(f: InFlight, signal: 'SIGTERM' | 'SIGKILL', stillWanted: () => boolean = () => true): Promise<'done' | 'not-ours' | 'unreadable'> {
    if (f.adoptedIdentityLost) return 'not-ours';
    if (!this.seams.isGroupAlive(f.pgid)) return 'done';
    const args = await this.seams.readProcessArgs(f.pgid).catch(() => null);
    if (f.adoptedIdentityLost) return 'not-ours';
    if (!stillWanted()) return 'done';
    const own = typeof args === 'string' && args.includes(`--attempt-token ${f.token}`);
    const leaderGone = args === null && this.seams.isPidAlive?.(f.pgid) === false;
    if (!own && !leaderGone) {
      const reason = typeof args === 'string' ? 'leader-pid-reused' : 'identity-unreadable';
      if (f.adoptedWithheld !== reason) this.audit({ event: 'adopted-signal-withheld', pr: f.entry.pr, headSha: f.entry.headSha, pgid: f.pgid, signal, reason });
      f.adoptedWithheld = reason;
      if (reason === 'identity-unreadable') return 'unreadable';
      f.adoptedIdentityLost = true;
      return 'not-ours';
    }
    f.adoptedWithheld = undefined;
    try { this.seams.killGroup(f.pgid, signal); } catch { /* @silent-fallback-ok: group may already be gone */ }
    return 'done';
  }

  private isResultObject(result: unknown): boolean {
    return !!result && typeof result === 'object' && typeof (result as { kind?: unknown }).kind === 'string';
  }

  /** Make a run found alive at boot the in-flight run of this process. */
  private adopt(entry: QueueEntry, rec: InFlightIntent): void {
    const token = rec.attemptToken;
    let allowance = 0;
    try { allowance = runInputAllowanceMs(JSON.parse(fs.readFileSync(path.join(this.runsDir, `${token}.input.json`), 'utf-8')) as { preflightMode?: unknown; ruleTestsFirst?: unknown }); } catch { /* @silent-fallback-ok: no allowance; whyNotAdoptable already read this file */ }
    this.inFlight = {
      entry, token, pgid: rec.pgid!, cancelled: false, startedAt: rec.startedAt, adopted: true,
      inputPath: path.join(this.runsDir, `${token}.input.json`),
      resultPath: path.join(this.runsDir, `${token}.result.json`),
      preflightAllowanceMs: allowance,
    };
    this.adoptable = null;
    this.blockedBy = null;
    this.audit({ event: 'adopted', pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha, pgid: rec.pgid, attempt: entry.attempts, ranMs: this.now() - rec.startedAt });
  }

  /** The two-phase in-flight protocol's boot half. */
  async reapOrphan(opts: { allowAdopt?: boolean } = {}): Promise<'none' | 'cleared-pidless' | 'gone' | 'reaped' | 'incomplete' | 'adoptable'> {
    if (this.reapingSlots || this.flights().length) return 'incomplete';
    this.reapingSlots = true;
    try {
      const primary = await this.reapSlot(0, opts);
      const blocked = this.blockedBy;
      // Adoption is for the first slot only (#3141 was built before the second slot existed, and
      // `adoptable` holds one record): the second slot keeps main's behaviour and is always reaped.
      const second = await this.reapSlot(1);
      const secondBlocked = this.blockedBy;
      this.blockedBy = blocked ?? secondBlocked;
      // Keeping the first slot's run clears the block, and nothing re-checks a slot while a run is
      // going. So with a second slot still unresolved the run is stopped, as before adoption.
      if (this.adoptable && (second === 'incomplete' || this.peerRecoveryBlocked)) {
        await this.stopUnadopted(this.adoptable, 'second-slot-unresolved');
        this.blockedBy = this.blockedBy ?? secondBlocked;
      }
      if (this.peerRecoveryBlocked || primary === 'incomplete' || second === 'incomplete') return 'incomplete';
      return primary === 'none' ? second : primary;
    } finally { this.reapingSlots = false; }
  }

  private groupGone(pgid: number): boolean {
    try { return this.seams.isGroupAlive(pgid) === false; }
    catch (e) {
      sendToDegradationReporter(this.seams.onDegradation, 'worker process status', 'keep the slot occupied');
      this.audit({ event: 'peer-group-unreadable', pgid, detail: String(e) });
      return false;
    }
  }

  private sameSlotIntent(rec: InFlightIntent): InFlightIntent | null {
    const live = this.readInFlight(rec.slotId ?? 0);
    if (live && live.slotId === rec.slotId && live.attemptToken === rec.attemptToken
      && live.attemptId === rec.attemptId && live.pid === rec.pid && live.pgid === rec.pgid) return live;
    this.peerRecoveryBlocked = true;
    this.audit({ event: 'orphan-intent-mismatch', slotId: rec.slotId, attemptId: rec.attemptId });
    return null;
  }

  /** Persist before a hard signal so a crash cannot authorize a second one. */
  /* @self-action-controller: local-verify-peer-slot-recovery */
  private markObservationOnly(rec: InFlightIntent): boolean {
    const live = this.sameSlotIntent(rec);
    if (!live || !mayMarkSlotForObservation(live)) return false;
    try {
      this.writeInFlight({ ...live, observationOnly: true });
      return true;
    } catch (e) {
      this.peerRecoveryBlocked = true;
      sendToDegradationReporter(this.seams.onDegradation, 'recovery intent storage', 'block recovery');
      this.audit({ event: 'orphan-intent-update-failed', slotId: rec.slotId, attemptId: rec.attemptId, detail: String(e) });
      return false;
    }
  }

  private async slotLeaderMatches(rec: InFlightIntent): Promise<boolean> {
    if (rec.pid === null || rec.pid !== rec.pgid) return false;
    const args = await this.seams.readProcessArgs(rec.pid, rec.pgid).catch(() => {
      sendToDegradationReporter(this.seams.onDegradation, 'worker identity', 'leave the process alone');
      return null;
    });
    // The token is the final argument. Reject substrings, prefixes and other commands.
    const suffix = [this.cfg.mainEntry, '--input', path.join(this.runsDir, rec.attemptToken + '.input.json'),
      '--result', path.join(this.runsDir, rec.attemptToken + '.result.json'), '--attempt-token', rec.attemptToken].join(' ');
    const command = this.cfg.nodePath + ' ' + suffix;
    return args === command || args === 'nice -n 10 ' + command || args === '/usr/bin/nice -n 10 ' + command;
  }

  private async reapSlot(slotId: 0 | 1, opts: { allowAdopt?: boolean } = {}): Promise<'none' | 'cleared-pidless' | 'gone' | 'reaped' | 'incomplete' | 'adoptable'> {
    const rec = this.readInFlight(slotId);
    const local=this.pairs.latest;
    if (slotId===0 && this.pairs.localHelper && (this.pairs.unreadable ||
        (local && this.pairs.outcome(local).sendArmed && !this.localEvidence(local)))) {
      // No exit callback survives a restart. Vacant PID alone cannot
      // establish that the supervisor reaped the original worker.
      this.peerRecoveryBlocked=true;
      if (rec) this.blockedBy=rec;
      if (local) this.pairs.event(local,'reconciliation-needed',local.child,'local-exit-unproven');
      return 'incomplete';
    }
    if (!rec) { this.blockedBy = null; return 'none'; }
    if (rec.pid === null || rec.pgid === null) {
      if (rec.slotId !== undefined) {
        // The worker may have spawned but crashed before recording its PID.
        // Leave the intent for operator reconciliation without guessing a process identity.
        this.blockedBy = rec;
        this.audit({ event: 'orphan-reap-incomplete', slotId, attemptId: rec.attemptId, reason: 'pid-unconfirmed' });
        return 'incomplete';
      }
      // Crash between intent and pid patch (same synchronous turn as the spawn): the
      // spawn result is unknown but no group was recorded to corroborate or kill.
      this.audit({ event: 'orphan-pidless-cleared', pr: rec.pr, headSha: rec.headSha });
      this.clearInFlight(slotId);
      this.blockedBy = null;
      return 'cleared-pidless';
    }
    if (this.groupGone(rec.pgid)) {
      this.audit({ event: 'orphan-gone', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid });
      this.clearInFlight(slotId);
      this.blockedBy = null;
      return 'gone';
    }
    if (rec.slotId !== undefined) {
      // An unreadable or reused leader cannot establish ownership. Keep the intent
      // even across another restart. Future ticks may only observe disappearance.
      if (!rec.observationOnly) {
        const matches = await this.slotLeaderMatches(rec);
        if (this.markObservationOnly(rec) && matches) {
          try { this.seams.killGroup(rec.pgid, 'SIGKILL'); }
          catch (e) {
            sendToDegradationReporter(this.seams.onDegradation, 'stopping an orphan worker', 'retain the recovery check');
            this.audit({ event: 'orphan-signal-failed', slotId, detail: String(e) });
          }
          if (this.groupGone(rec.pgid)) {
            this.audit({ event: 'orphan-reaped', slotId, attemptId: rec.attemptId, pgid: rec.pgid });
            this.clearInFlight(slotId);
            this.blockedBy = null;
            return 'reaped';
          }
        }
        this.audit({ event: 'orphan-reap-incomplete', slotId, attemptId: rec.attemptId, pgid: rec.pgid, matches });
      }
      this.blockedBy = rec;
      return 'incomplete';
    }
    const args = await this.seams.readProcessArgs(rec.pid).catch(() => null);
    if (args && args.includes(`--attempt-token ${rec.attemptToken}`)) {
      // Only the boot may keep a run: the queue restore that follows it is what matches the run to
      // its entry (or stops it). A later reap from tick() has no such step, so it always stops.
      const why = opts.allowAdopt ? this.whyNotAdoptable(rec) : 'not-at-boot';
      if (why === null) {
        // The run is this service's own (same token), alive, and built for this verifier:
        // killing it only to run the same thing again throws away up to a whole run. Keep it.
        // Nothing may start until the queue restore has matched it to its entry (or failed to).
        this.audit({ event: 'orphan-adoptable', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid, ranMs: this.now() - rec.startedAt });
        this.adoptable = rec;
        this.blockedBy = rec;
        return 'adoptable';
      }
      if (opts.allowAdopt) this.audit({ event: 'orphan-not-adopted', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid, reason: why });
      this.seams.killGroup(rec.pgid, 'SIGKILL');
      if (!this.seams.isGroupAlive(rec.pgid)) {
        this.audit({ event: 'orphan-reaped', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid });
        this.clearInFlight(slotId);
        this.blockedBy = null;
        return 'reaped';
      }
    }
    // Identity unconfirmed (leader dead with a live group, pid reused, argv unreadable),
    // or the kill did not take: keep the record and block new runs.
    if (!this.blockedBy) this.audit({ event: 'orphan-reap-incomplete', pr: rec.pr, headSha: rec.headSha, pgid: rec.pgid });
    this.blockedBy = rec;
    return 'incomplete';
  }

  /** Rebuild the in-memory index from the journal; compact the journal (retention + cap). */
  async rebuildIndex(): Promise<{ loaded: number; skippedVersion: number; skippedClosed: number; kept: number }> {
    this.index.clear();
    this.execIndex.clear();
    const lines = this.readJournal();
    const latest = new Map<string, JournalLine>();
    const replayReds = new Map<string, JournalLine>();
    for (const l of lines) {
      const k = recordKey(l.record.repo, l.record.pr, l.record.headSha, l.record.baseRefName);
      latest.set(k, l); // later lines win
      if (l.record.preflight?.mode === 'enforce' && l.record.preflight.reason === 'preflight-red') {
        const marker = this.preflightReplays?.get(replayKey(l.record));
        if (marker && marker.state !== 'completed') replayReds.set(marker.key, l);
      }
    }
    const closedSeen = this.readClosedSeen();
    const nowMs = this.now();
    const openByPr = new Map<number, boolean | null>();
    // One list call instead of one call per PR: this runs before the server listens, and 275
    // journal PRs held boot for about 105s. A PR absent from a complete open list is not open.
    const openPrs = latest.size > 0 ? await (this.seams.listOpenPrs?.() ?? Promise.resolve(null)).catch(() => null) : null;
    let skippedVersion = 0;
    let skippedClosed = 0;
    const keep: JournalLine[] = [];
    for (const [k, l] of latest) {
      const r = l.record;
      if (!openByPr.has(r.pr)) openByPr.set(r.pr, openPrs ? openPrs.has(r.pr) : await this.seams.isPrOpen(r.pr).catch(() => null));
      const open = openByPr.get(r.pr)!;
      if (open === false && closedSeen[r.pr] === undefined) closedSeen[r.pr] = nowMs;
      if (open === true) delete closedSeen[r.pr];
      const withinRetention = open !== false || nowMs - (closedSeen[r.pr] ?? nowMs) < LOCAL_VERIFY_LIMITS.retentionAfterCloseMs;
      if (withinRetention) keep.push(l);
      if (r.repo !== this.cfg.repo || r.verifierVersion !== this.cfg.verifierVersion || r.policyHash !== this.policyHash) {
        skippedVersion++;
        continue;
      }
      if (open !== true) { skippedClosed++; continue; }
      this.index.set(k, r);
      if (!this.pairs.forAttempt(r.attempt?.id) && r.outcome !== 'error' && r.preflight?.reason !== 'preflight-red') this.execIndex.set(executionKey(r.headSha, r.baseSha), r);
      this.noteFlaky(r, { signal: false });
    }
    keep.sort((a, b) => (a.writtenAt < b.writtenAt ? -1 : a.writtenAt > b.writtenAt ? 1 : 0));
    // A pending replay's red proof must survive journal compaction even when a later
    // infrastructure-error record superseded it in the latest-value index.
    // A recorded failure whose one rerun was spent keeps its line: the rerun is linked to it.
    const rerunRefs = this.failureRerunStore.failureRefs();
    const rerunFailures = rerunRefs.size === 0 ? [] : lines.filter((l) => l.record.outcome === 'failure' && l.record.kind !== 'main' && rerunRefs.has(failureRefOf(l.record)));
    const essential = [...new Set([...replayReds.values(), ...rerunFailures])];
    const ordinary = keep.filter((l) => !essential.includes(l));
    const ordinaryRoom = Math.max(0, LOCAL_VERIFY_LIMITS.journalCap - essential.length);
    const capped = [...(ordinaryRoom > 0 ? ordinary.slice(-ordinaryRoom) : []), ...essential]
      .sort((a, b) => (a.writtenAt < b.writtenAt ? -1 : a.writtenAt > b.writtenAt ? 1 : 0));
    this.rewriteJournal(capped);
    this.compactSignedImportProofs(capped);
    for (const pr of Object.keys(closedSeen)) {
      if (nowMs - closedSeen[Number(pr)] >= LOCAL_VERIFY_LIMITS.retentionAfterCloseMs) delete closedSeen[Number(pr)];
    }
    this.writeClosedSeen(closedSeen);
    this.audit({ event: 'index-rebuilt', loaded: this.index.size, skippedVersion, skippedClosed, kept: capped.length });
    // A merge-hold marker left by the previous process describes a hand-off that died with it.
    try { SafeFsExecutor.safeRmSync(mergeHoldPath(this.cfg.stateDir), { force: true, operation: 'local-verify:merge-hold-clear' }); }
    catch { /* @silent-fallback-ok: the marker's own short bound releases the restart */ }
    return { loaded: this.index.size, skippedVersion, skippedClosed, kept: capped.length };
  }

  // ---- signed-import provenance ----

  /**
   * Write the durable proof for one signed peer import. Called only after every import check, the
   * signature check and the journal write passed. A failure is audited; the import stands and the
   * record simply does not qualify (the safe direction).
   */
  private recordSignedImportProof(record: LocalVerifyRecord, res: Extract<PeerResult, { state: 'done' }>, m: RemoteMarker): void {
    try {
      const sig = (res.raw?.sig ?? res.sig) as MachineSignature | undefined;
      const proof = sig && m.requestDigest
        ? buildSignedImportProof(record, { requestDigest: m.requestDigest, sig, signedRecord: res.raw ? res.raw.record : res.record, coordinatorMachineId: this.cfg.machineId, writtenAt: new Date(this.now()).toISOString() })
        : null;
      if (!proof) {
        this.audit({ event: 'signed-import-proof-unbindable', pr: record.pr, headSha: record.headSha, attemptId: record.attempt?.id ?? null });
        return;
      }
      this.signedImportProofs.append(proof);
      this.audit({ event: 'signed-import-proof', pr: record.pr, headSha: record.headSha, baseSha: record.baseSha, attemptId: proof.attemptId, peer: proof.peerMachineId });
      if (this.signedImportProofs.sizeBytes() > SIGNED_IMPORT_PROOF_COMPACT_AT_BYTES) this.compactSignedImportProofs(this.readJournal());
    } catch (e) {
      this.audit({ event: 'signed-import-proof-persist-failed', pr: record.pr, headSha: record.headSha, detail: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Keep proofs only for the attempts in the given (retained) journal lines. */
  private compactSignedImportProofs(lines: JournalLine[]): void {
    try {
      const keep = new Set<string>();
      for (const l of lines) if (l.record.attempt) keep.add(l.record.attempt.id);
      const r = this.signedImportProofs.compact(keep);
      if (r.dropped !== 0) this.audit({ event: 'signed-import-proofs-compacted', kept: r.kept, dropped: r.dropped });
    } catch (e) {
      this.audit({ event: 'signed-import-proofs-compact-failed', detail: e instanceof Error ? e.message : String(e) });
    }
  }

  /**
   * Reader: whether a journal record is a signed peer import this coordinator verified. Reads the
   * proof file every call (bounded), so the answer after a restart is the answer before it.
   */
  signedImportProvenance(record: LocalVerifyRecord): SignedImportVerdict {
    return qualifySignedImport(record, this.signedImportProofs.load(), { selfMachineId: this.cfg.machineId, repo: this.cfg.repo });
  }

  /**
   * The latest RETAINED journal record for an exact repo, PR, head, base and target branch, whether
   * or not the active index holds it (a just-merged PR is left out of the index after a restart but
   * kept in the journal for the retention window). Null when none. Bounded by the journal's own cap.
   */
  retainedRecord(q: { repo: string; pr: number; headSha: string; baseSha: string; baseRefName: string }): LocalVerifyRecord | null {
    let found: LocalVerifyRecord | null = null;
    for (const l of this.readJournal()) {
      const r = l.record;
      if (r.repo === q.repo && r.pr === q.pr && r.headSha === q.headSha && r.baseSha === q.baseSha && r.baseRefName === q.baseRefName) found = r;
    }
    return found;
  }

  /** `retainedRecord` plus its provenance verdict, in one call. */
  retainedSignedImport(q: { repo: string; pr: number; headSha: string; baseSha: string; baseRefName: string }): { record: LocalVerifyRecord; verdict: SignedImportVerdict } | null {
    const record = this.retainedRecord(q);
    return record ? { record, verdict: this.signedImportProvenance(record) } : null;
  }

  /** Exact record from this machine's own completed run; imports and derived aliases are not local evidence. */
  retainedLocalRun(q: { repo: string; pr: number; headSha: string; baseSha: string; baseRefName: string }): LocalVerifyRecord | null {
    let found: JournalLine | null = null;
    for (const line of this.readJournal()) {
      const r = line.record;
      if (r.repo === q.repo && r.pr === q.pr && r.headSha === q.headSha && r.baseSha === q.baseSha
        && r.baseRefName === q.baseRefName) found = line;
    }
    return found?.source === 'run' && found.record.machineId === this.cfg.machineId ? found.record : null;
  }

  get signedImportProofsPath(): string { return this.signedImportProofs.path; }

  /** Repair both crash windows around red-record publication and replay-marker persistence. */
  private async reconcilePreflightReplays(): Promise<void> {
    const store = this.preflightReplays;
    if (!store) return;
    const reds = new Map<string, LocalVerifyRecord>();
    for (const line of this.readJournal()) {
      const r = line.record;
      if (r.repo === this.cfg.repo && r.policyHash === this.policyHash && r.preflight?.mode === 'enforce'
        && r.preflight.outcome === 'red' && r.preflight.reason === 'preflight-red') reds.set(replayKey(r), r);
    }
    for (const marker of store.list()) {
      if (marker.policyHash !== this.policyHash) { store.cancel(marker.key); continue; }
      const [view, open] = await Promise.all([this.readCoordinatorPr(marker.pr).catch(() => null), this.seams.isPrOpen(marker.pr).catch(() => null)]);
      if (open === false || view && (view.headRefOid !== marker.headSha || view.baseRefName !== marker.baseRefName)) {
        store.cancel(marker.key);
        continue;
      }
      // The terminal marker is the durable evidence that this exact head already
      // received its one full-suite replay. Its red journal line may have been
      // compacted, and an upgrade may exclude the old full record from the index.
      if (marker.state === 'completed') continue;
      const latest = this.index.get(recordKey(marker.repo, marker.pr, marker.headSha, marker.baseRefName));
      if (latest && latest.outcome !== 'error' && latest.preflight?.reason !== 'preflight-red') {
        store.completeFromJournal(marker.key, this.now());
        continue;
      }
      if (!reds.has(marker.key)) {
        store.cancel(marker.key); // phantom marker: no validated red record authorizes admission
        this.audit({ event: 'preflight-replay-phantom-cancelled', pr: marker.pr });
        continue;
      }
      if (marker.state === 'running') store.recoverInterrupted(marker.key, this.now());
      if (marker.state === 'blocked' && marker.verifierVersion !== this.cfg.verifierVersion && open === true && view) {
        if (store.rearmOnce(marker.key, this.now())) this.audit({ event: 'preflight-replay-rearmed', pr: marker.pr, trigger: 'verifier-upgrade' });
      }
    }
    for (const [key, red] of reds) {
      if (store.get(key)) continue;
      const latest = this.index.get(recordKey(red.repo, red.pr, red.headSha, red.baseRefName));
      if (latest && latest.preflight?.reason !== 'preflight-red') continue;
      const [view, open] = await Promise.all([this.readCoordinatorPr(red.pr).catch(() => null), this.seams.isPrOpen(red.pr).catch(() => null)]);
      if (open !== true || !view || view.headRefOid !== red.headSha || view.baseRefName !== red.baseRefName) continue;
      store.ensureRed(red, this.now());
      this.audit({ event: 'preflight-replay-repaired-from-red', pr: red.pr, headSha: red.headSha });
    }
  }

  /**
   * Accepted only from the in-process GitHub reader, before it filters or requests admission.
   * Every coordinator read of a PR goes through readCoordinatorPr (or records here, as request() does), so a
   * conflict sweep, stacked admission, pin check or stack proof that sees a head first is its first sighting.
   * Excluded: peer-only reads (the peer run check and the failed-file diagnosis peer), which observe for no coordinator.
   */
  observeGithubHead(pr: number, head: string): number | undefined {
    return this.headObservations.observe(pr, head, this.now());
  }

  private async readCoordinatorPr(pr: number): Promise<PrView | null> {
    const view = await this.seams.prView(pr);
    if (view) this.observeGithubHead(pr, view.headRefOid);
    return view;
  }

  // ---- the POST path ----

  async request(pr: number, opts: {
    explicit?: boolean; force?: boolean; replay?: boolean; rerunAfterGreen?: boolean;
    /** Direct admission only. Internal retries can be explicit too, but cannot authorize a rebuild. */
    admission?: true | string;
    /** Red-main recovery: a repair whose green record was built on an older base is verified again on the current one. */
    staleRepair?: boolean;
    /** Automatic re-offer of a durable waiter (tickWaitingList): bound to the waiter's saved revision. */
    waitingRetry?: Waiter;
    /** Queue controls: an admission made by an operator front or release (its own bounded overflow; ignored while the switch is off). */
    operator?: 'front' | 'release';
    /** Queue controls: what a released change carries back (its first refusal, and the time it was held). */
    carry?: { firstRefusedAt?: number; pausedMs?: number };
    /**
     * The one explicit rerun of a recorded failure (operatorRerunRecordedFailure only). Checked after
     * every asynchronous read: the head, the exact failure, the lease and the durable spend.
     */
    failureRerun?: { headSha: string; failureRef: string; lease: { epoch: number | null; holder: string | null }; spend: (failure: LocalVerifyRecord) => FailureRerunRecord | null };
  } = {}): Promise<RequestResult> {
    const owed = opts.admission === true ? this.stackFallbackOwed.get(pr) : undefined;
    const result = await this.requestOnce(pr, opts);
    if (owed && !owed.busy && owed.tries >= STACKED_START_LIMITS.fallbackStuckTries
      && this.stackFallbackOwed.get(pr) === owed && (result.ok || STACK_FALLBACK_FINAL.has(result.code))) {
      this.finishStackFallback(owed);
    }
    return result;
  }

  private async requestOnce(pr: number, opts: NonNullable<Parameters<LocalVerifyService['request']>[1]>): Promise<RequestResult> {
    const explicit = opts.explicit ?? true;
    if (!isValidPr(pr)) return { ok: false, code: 'invalid-pr' };
    if (this.cfg.peerOnly) return { ok: false, code: 'peer-only' };
    if (this.stopped) return { ok: false, code: 'stopping' };
    if (this.restoring) await this.restoring.catch(() => undefined);
    // Queue controls: a held change answers `held` and admits nothing; the hold notes that it was
    // asked for, so a release admits it. A held change that has closed is dropped instead.
    if (this.operatorHeld(pr)) {
      const stillOpen = await this.seams.isPrOpen(pr).catch(() => null);
      if (stillOpen !== null) this.notePeerPrState(pr);
      if (stillOpen === false && this.queue.some(e => e.pr === pr && e.remote)) {
        this.checkPeerBases();
        return { ok: false, code: 'pr-closed' };
      }
      if (stillOpen === false) this.operatorOnClosed(pr);
      else if (this.operatorHeld(pr)) {
        this.noteOperatorWanted(pr, explicit ? 'explicit' : 'watcher');
        return { ok: false, code: 'held' };
      }
    }
    // While `main` is unhealthy the watcher requests no PR verifies (they fail by
    // construction); POSTed ones still run, which is how a repair gets its record.
    if ((!explicit || opts.waitingRetry) && !this.lineHealthy()) return { ok: false, code: 'main-unhealthy' };
    const view = await this.seams.prView(pr).catch(() => null);
    if (!view) return { ok: false, code: 'pr-unreadable' };
    const firstObservedAt = this.observeGithubHead(pr, view.headRefOid);
    // A merged or closed PR has nothing to verify (an unknown answer queues it: the pre-start check asks again).
    const open = await this.seams.isPrOpen(pr).catch(() => null);
    if (open !== null) this.notePeerPrState(pr);
    // Closing or replacing a PR cannot erase the only poll handle for a
    // sent child or parent. A later read will admit its replacement.
    const pinnedPair=this.queue.find(e=>e.pr===pr && e.remote && this.pairs.forAttempt(e.remote.attemptId));
    if (pinnedPair && (open===false || pinnedPair.headSha!==view.headRefOid || pinnedPair.baseRefName!==view.baseRefName))
      return {ok:false,code:open===false?'pr-closed':'stack-dependency-held'};
    const retiring = this.queue.find(e => e.pr === pr && e.remote && this.retiringStack(e));
    if (retiring) {
      this.checkPeerBases(retiring.remote);
      return { ok: false, code: open === false ? 'pr-closed' : 'stack-dependency-held' };
    }
    if (open === false) {
      for (const marker of this.preflightReplays?.list().filter((r) => r.pr === pr) ?? []) this.preflightReplays?.cancel(marker.key);
      this.audit({ event: 'refused', pr, reason: 'pr-closed' });
      const reserved = this.queue.find(e => e.pr === pr && e.remote && e.baseRefName === 'main'
        && !e.kind && !e.stack && !e.remote.trialReceiptExpected && !e.remote.dispatched.stackPin);
      if (reserved) {
        this.checkPeerBases();
        return { ok: false, code: 'pr-closed' };
      }
      this.waiting.remove(pr, 'closed');
      this.operatorOnClosed(pr);
      // A queued entry for it is no better: drop it now (a run in flight carries on to its own record).
      const queued = this.queue.findIndex((e) => e.pr === pr && e.kind !== 'main');
      if (queued >= 0) {
        const [e] = this.queue.splice(queued, 1);
        if (e.remote) this.abandonRemote(e, 'pr-closed', { failure: false, cancel: true });
        this.audit({ event: 'dequeued', pr, reason: 'closed', headSha: e.headSha });
        this.persistQueue();
        this.pump();
      }
      return { ok: false, code: 'pr-closed' };
    }
    const waitingRetry = opts.waitingRetry;
    if (waitingRetry) {
      if (open !== true || typeof view.isDraft !== 'boolean' || this.waiting.get(pr) !== waitingRetry) {
        return { ok: false, code: 'pr-unreadable' };
      }
      if (view.isDraft || (waitingRetry.head && (
        waitingRetry.head.headSha !== view.headRefOid || waitingRetry.head.baseRefName !== view.baseRefName
      ))) {
        this.waiting.remove(pr, 'revision-changed');
        return { ok: false, code: 'pr-unreadable' };
      }
    }
    if (!checkEligibility(view, this.logins()).eligible) {
      this.audit({ event: 'refused', pr, reason: 'untrusted-head' });
      this.waiting.remove(pr, 'untrusted-head');
      return { ok: false, code: 'untrusted-head' };
    }
    // Verify against the base branch's current head, never the PR's stale baseRefOid.
    const baseRead = this.beginBaseRead(view.baseRefName);
    let currentBase: string | null = view.baseRefOid;
    if (this.seams.baseHead) {
      currentBase = await this.seams.baseHead(view.baseRefName).catch(() => null);
      if (!currentBase || baseRead.problem()) return { ok: false, code: 'pr-unreadable' };
    }
    if (!isValidSha(view.headRefOid) || !isValidSha(currentBase)) return { ok: false, code: 'pr-invalid-shas' };
    if (waitingRetry && this.waiting.get(pr) !== waitingRetry) return { ok: false, code: 'pr-unreadable' };
    const headSha = view.headRefOid;
    const baseSha = currentBase;
    const baseRefName = view.baseRefName;
    // Change-caused mark: this exact head failed its full run on its own change. Checked before any
    // queue change, on every request path (force, a new base, a waiting retry and the recorded-failure rerun).
    if (this.marksOn()) {
      await this.refreshMark(pr, headSha);
      if (this.stopped) return { ok: false, code: 'stopping' };
      if (this.changeCausedBlock(pr, headSha)) {
        this.waiting.remove(pr, 'change-caused-failure');
        this.sweepMarkedQueued();
        this.audit({ event: 'refused', pr, headSha, reason: 'change-caused-failure' });
        return { ok: false, code: 'change-caused-failure' };
      }
      if (waitingRetry && this.waiting.get(pr) !== waitingRetry) return { ok: false, code: 'pr-unreadable' };
    }
    // A recorded-failure rerun names its head: a new head goes through ordinary admission (and this
    // check comes before anything below could cancel or replace a run for the old head).
    if (opts.failureRerun && headSha !== opts.failureRerun.headSha) return { ok: false, code: 'head-moved' };
    // Stacked start: a provisional green for this exact head is not reused and not re-run;
    // it is promoted by proof or falls back to an ordinary verify on its own.
    if (this.stackProvisional.has(`${pr}:${headSha}`)) return { ok: true, status: 'stacked-pending' };
    const pendingFallback = this.stackFallbackOwed.get(pr);
    const savedPin = this.stackDependencies.pins.get(pr);
    const age = (savedPin?.headSha === headSha ? savedPin.queueAge : undefined)
      ?? (pendingFallback?.headSha === headSha ? pendingFallback.queueAge : undefined);
    if (this.stackDependencyBlocks(pr, headSha)) {
      const active = this.stackIntents.has(`${pr}:${headSha}`);
      if (active && this.inFlight?.entry.stack && this.inFlight.entry.pr === pr && this.inFlight.entry.headSha === headSha)
        return { ok: true, status: 'in-flight' };
      const position = this.queue.findIndex(e => e.pr === pr && e.headSha === headSha && !!e.stack);
      if (active && position >= 0) return { ok: true, status: 'already-queued', position };
      const pin = this.stackDependencies.pins.get(pr);
      // The independent child may return only after the reservation ends. Check before
      // and after I/O so a concurrent new attempt cannot lose its dependency.
      const trainBusy = () => pin?.independent && ([...this.stackIntents.values()].some(i => i.pr === pr)
        || this.inFlight?.entry.pr === pr || this.queue.some(e => e.pr === pr && !!e.stack));
      const proof = baseRefName === 'main' && this.seams.baseHead && !trainBusy()
        ? await this.stackDependencies.resolve(pr, headSha, baseSha,
          (opts.admission === true || opts.admission === headSha) && opts.explicit === true,
          this.seams, (parent, child) => this.proveIndependent(parent, child)) : 'blocked';
      if (this.stopped) return { ok: false, code: 'stopping' };
      if (this.operatorHeld(pr)) return { ok: false, code: 'held' };
      if (waitingRetry && this.waiting.get(pr) !== waitingRetry) return { ok: false, code: 'pr-unreadable' };
      if (baseRead.problem()) return { ok: false, code: 'pr-unreadable' };
      if (trainBusy()) return { ok: false, code: 'stack-dependency-held' };
      if (pin && proof === 'rebuilt') this.stackDependencies.allowRebuilt(pin, headSha, () => this.persistStackIntents());
      if (pin && (proof === 'merged' || proof === 'independent') && pin === this.stackDependencies.pins.get(pr)
        && ![...this.stackIntents.values()].some(i => i.pr === pr)) {
        this.stackDependencies.pins.delete(pr);
        if (!this.persistStackIntents()) this.stackDependencies.bind(pin);
      }
      if (this.stackDependencyBlocks(pr, headSha)) {
        this.audit({ event: 'stack-dependency-held', pr, headSha, basePr: pin?.basePr, baseHeadSha: pin?.baseHeadSha });
        return { ok: false, code: 'stack-dependency-held' };
      }
      this.audit({ event: 'stack-dependency-cleared', pr, headSha, proof });
    }
    const priorConflict = this.mergeConflicts.get(pr);
    if (baseRefName === 'main' && view.baseRefOid === baseSha && view.mergeable === 'CONFLICTING') {
      this.noteMergeConflict(pr, headSha, baseSha);
      this.pump();
      return { ok: false, code: 'merge-conflict' };
    }
    if (priorConflict) {
      if (priorConflict.headSha !== headSha || baseRefName !== 'main') {
        this.clearMergeConflict(pr, priorConflict.headSha);
      } else if (baseRefName === 'main' && view.baseRefOid === baseSha && view.mergeable === 'MERGEABLE') {
        this.clearMergeConflict(pr, priorConflict.headSha);
      } else {
        return { ok: false, code: 'merge-conflict' };
      }
    }
    if (waitingRetry && !waitingRetry.head && !this.waiting.bindHead(waitingRetry, { headSha, baseRefName })) {
      return { ok: false, code: 'pr-unreadable' };
    }
    const previousWaitingHead = this.waiting.get(pr)?.head;
    if (previousWaitingHead && (previousWaitingHead.headSha !== headSha || previousWaitingHead.baseRefName !== baseRefName)) {
      this.waiting.remove(pr, 'revision-changed');
    }
    for (const marker of this.preflightReplays?.list().filter((r) => r.pr === pr
      && (r.headSha !== headSha || r.baseRefName !== baseRefName || r.policyHash !== this.policyHash)) ?? []) this.preflightReplays?.cancel(marker.key);
    const key = recordKey(this.cfg.repo, pr, headSha, baseRefName);
    const pendingReplay = this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, pr, headSha, baseRefName, policyHash: this.policyHash }));
    const replayPriority = opts.replay || pendingReplay?.state === 'pending' || pendingReplay?.state === 'retryable-error';
    const requestedPriority = replayPriority ? QUEUE_PRIORITY.ordinary : prPriority(view);
    const prFiles = viewFiles(view);
    const prText = prMatchText(view.title, view.body);
    if (this.queueControlsOn() && this.operator.frontOrder(pr) > 0) this.operatorSeen.set(pr, { headSha, baseRefName });

    // CMT-973: a PR keeps its place and its firstQueuedAt. A base that moved is refreshed in
    // place; a moved head (or a retarget) takes the old entry's slot — the FRONT when the old
    // head was the run in flight (a push during a PR's own run never sends it to the back).
    // A new head is new work: `interruptions` start over, but a turn lost to a restart (`resumeFirst`) is kept.
    let keptPlace: { index: number; firstQueuedAt: number; pausedMs?: number; starvedRaised: boolean; resumeFirst?: true; firstRefusedAt?: number } | null = null;
    // A moved head (or retarget) cancels the in-flight run for the old one.
    const f = this.inFlight;
    if (f && f.entry.pr === pr && f.cancelled && f.replacement) {
      const r = f.replacement;
      // A run retired because main moved: its replacement is waiting for the old child to exit.
      if (r.headSha === headSha && r.baseRefName === baseRefName) {
        if (!explicit) r.preflightRediscoverable = true;
        return { ok: true, status: 'already-queued', position: 0, ...this.holdFor(pr) };
      }
      // A newer head (or retarget) wins: it takes the replacement's place, and the replacement goes.
      delete f.replacement;
      keptPlace = { index: 0, firstQueuedAt: r.firstQueuedAt, pausedMs: r.pausedMs, starvedRaised: r.starvedRaised, resumeFirst: r.resumeFirst, firstRefusedAt: r.firstRefusedAt };
      this.audit({ event: 'stale-base-replacement-superseded', pr, headSha: r.headSha, newHeadSha: headSha });
      this.persistQueue();
    } else if (f && f.entry.pr === pr) {
      if (f.entry.headSha !== headSha || f.entry.baseRefName !== baseRefName) {
        this.cancelInFlight('head-moved');
        keptPlace = { index: 0, firstQueuedAt: f.entry.firstQueuedAt, pausedMs: f.entry.pausedMs, starvedRaised: f.entry.starvedRaised, resumeFirst: f.entry.resumeFirst, firstRefusedAt: f.entry.firstRefusedAt };
      } else if (!f.cancelled) return { ok: true, status: 'in-flight' };
    }
    const pendingIdx = this.queue.findIndex((e) => e.pr === pr);
    if (pendingIdx >= 0) {
      const e = this.queue[pendingIdx];
      if (e.headSha === headSha && e.baseRefName === baseRefName) {
        if (!explicit) e.preflightRediscoverable = true;
        // A reserved entry keeps the base it was handed to its peer with (the marker decides import).
        // A stacked entry keeps its pinned base PR head: refreshing it to main would turn the
        // union run into an ordinary one still bound to the stack.
        if (e.baseSha !== baseSha && !e.remote && !e.stack) {
          const oldBase = e.baseSha;
          e.baseSha = baseSha;
          this.audit({ event: 'base-updated', pr, headSha, oldBase, newBase: baseSha, position: pendingIdx, firstQueuedAt: e.firstQueuedAt });
        }
        if (!e.stack) e.baseResolvedAt = baseRead.at; // the base was just read: no pre-start re-read needed for a while
        e.priority = requestedPriority; // replay never inherits a throughput label
        e.files = prFiles; // the title/body may have been edited to name the failing check: re-read it
        e.text = prText;
        this.persistQueue();
        this.pump(); // a renamed PR may now be a repair candidate
        return { ok: true, status: 'already-queued', position: pendingIdx, ...this.holdFor(pr) };
      }
      if (e.remote && this.pairs.forAttempt(e.remote.attemptId)) return {ok:false,code:'stack-dependency-held'};
      // A new head abandons any peer attempt for the old one (its result can no longer be imported).
      if (e.remote) this.abandonRemote(e, 'head-moved', { failure: false, cancel: true });
      this.queue.splice(pendingIdx, 1);
      if (e.stack) this.dropStackIntent(`${e.pr}:${e.headSha}`, 'dependent-head-moved');
      keptPlace = { index: pendingIdx, firstQueuedAt: e.firstQueuedAt, pausedMs: e.pausedMs, starvedRaised: e.starvedRaised, resumeFirst: e.resumeFirst, firstRefusedAt: e.firstRefusedAt };
      this.persistQueue();
      this.audit({ event: 'dequeued', pr, reason: 'head-moved', headSha: e.headSha });
    }

    const pairRow=this.pairs.forHead(pr,headSha);
    const owesSingle=!!pairRow && this.pairs.outcome(pairRow).disposition==='fallback';
    const existing = this.index.get(key);
    // The new base a failure re-run spends; marked only once the entry is admitted (fb-7fde7f49-8ee:
    // a capacity refusal — full queue or an older waiter's place — must not spend the PR's one re-run).
    let spendRerun: (() => boolean) | null = null;
    if (opts.failureRerun) {
      // Everything here is synchronous up to the admission below, so these checks hold when it spends.
      const fr = opts.failureRerun;
      const lease = this.leaseState();
      if (!lease.holds || lease.epoch !== fr.lease.epoch || lease.holder !== fr.lease.holder) return { ok: false, code: 'lease-lost' };
      if (!existing || existing.outcome !== 'failure' || failureRefOf(existing) !== fr.failureRef) return { ok: false, code: 'failure-not-current' };
      const prior = this.failureRerunStore.get(this.cfg.repo, pr, headSha);
      if (prior && prior.result) return { ok: false, code: 'rerun-spent' };
      if (prior) {
        // Spent, never run: the server stopped between the spend and the queue write. The same spend is placed again.
        this.audit({ event: 'recorded-failure-rerun-resumed', pr, headSha, failureRef: fr.failureRef });
        spendRerun = () => true;
      } else {
        const failure = existing;
        spendRerun = () => fr.spend(failure) !== null;
      }
    } else if (existing) {
      if (existing.outcome === 'success' && !owesSingle) {
        // The mark is read after the asynchronous PR/base lookup: an intervening unfront
        // withdraws the request, and a front placed during a hold survives until release.
        const frontOnNewBase = opts.operator && this.queueControlsOn() && this.operator.get(pr)?.front && existing.baseSha !== baseSha;
        if (!frontOnNewBase && !(opts.staleRepair && existing.baseSha !== baseSha)) return this.recordedAnswer(pr, existing);
      }
      if (existing.outcome === 'failure') {
        const tried = this.failureReruns.get(key) ?? new Set<string>();
        const newBase = existing.baseSha !== baseSha && !tried.has(baseSha);
        if (!opts.force && (!explicit || !newBase)) return this.recordedAnswer(pr, existing);
        spendRerun = () => { tried.add(baseSha); this.failureReruns.set(key, tried); return true; };
      } else if (!explicit) {
        return this.recordedAnswer(pr, existing);
      }
    }

    // Execution dedupe: identical merge inputs already verified under this policy.
    const exec = owesSingle ? undefined : this.execIndex.get(executionKey(headSha, baseSha));
    if (exec && exec.preflight?.reason !== 'preflight-red' && !(opts.force && exec.outcome === 'failure') && !(opts.failureRerun && exec.outcome !== 'success') && !(existing && existing.outcome === 'failure' && exec === existing)) {
      const derived = this.complete({ ...exec, pr, baseRefName }, 'derived', null, undefined, undefined, firstObservedAt);
      if (derived) return this.recordedAnswer(pr, derived);
    }

    // Queue controls: an operator front or release admits into a full queue within its own
    // bounded overflow, and below the cap it does not wait behind the waiting list.
    const operatorAdmit = opts.operator && this.queueControlsOn() ? opts.operator : null;
    const queueCap = this.queueCap();
    let operatorOverCap = false;
    // A pushed head re-queued in its kept place replaces an entry that was already admitted:
    // it is never refused for capacity (it would otherwise lose its place while the overflow is in use).
    if (operatorAdmit) {
      if (!keptPlace && this.prQueueLength() >= queueCap) {
        if (this.operatorOverflowUsed() >= OPERATOR_QUEUE_LIMITS.overflow) {
          this.audit({ event: 'operator-overflow-full', pr, by: operatorAdmit, used: this.operatorOverflowUsed(), max: OPERATOR_QUEUE_LIMITS.overflow });
          return { ok: false, code: 'overflow-full' };
        }
        operatorOverCap = true;
      }
    } else if (!keptPlace && this.prQueueLength() >= queueCap) {
      // A queue full of HELD entries must not refuse the repair that would release them: a
      // repair candidate is admitted past the cap while the hold is active. There is no
      // second cap: candidates past it are bounded only by the open PRs that touch, name
      // or revert the failing check, and each one is audited below.
      const hold = this.holdDecision();
      const repair = hold.active && repairVerdict({ files: prFiles, text: prText }, hold.failingFiles).candidate;
      // A merge-throughput PR gets a bounded overflow (LOCAL_VERIFY_LIMITS.throughputOverflow).
      // An ordinary PR that has waited THROUGHPUT_AGING_MS since its first refusal shares that
      // overflow, the rule effectivePriority already applies inside the queue: without it a steady
      // stream of labelled PRs keeps every ordinary waiter out for good (2026-11-13: PR 3108 waited
      // 18 h while ten labelled PRs opened after it were admitted).
      const agedWaiter = !replayPriority && !repair && requestedPriority !== QUEUE_PRIORITY.mergeThroughput
        && this.waiterAged(pr);
      const throughput = !replayPriority && !repair && (requestedPriority === QUEUE_PRIORITY.mergeThroughput || agedWaiter)
        && this.prQueueLength() < capFor(QUEUE_PRIORITY.mergeThroughput, queueCap);
      if (!repair && !throughput) {
        // fb-7fde7f49-8ee: the refusal keeps a place in line (replays keep their own durable admission).
        const w = replayPriority ? null : this.waiting.refused(pr, { headSha, baseRefName }, explicit);
        this.audit({ event: 'queue-full', pr, ...(hold.active ? { mainRedHold: true } : {}),
          ...(w ? { firstRefusedAt: w.firstRefusedAt, refusals: w.refusals, waitPosition: this.waiting.liveAhead(pr).length + 1 } : { waitingRecorded: false }) });
        return { ok: false, code: 'queue-full', ...(w ? {} : { waitingRecorded: false }) };
      }
      if (repair) this.audit({ event: 'queue-full-repair-admitted', pr, headSha, redHead: hold.active ? hold.redHead : null });
      else this.audit({ event: 'queue-full-throughput-admitted', pr, headSha, ...(agedWaiter ? { agedWaiter: true } : {}) });
    } else if (!keptPlace && !replayPriority && !opts.rerunAfterGreen && requestedPriority !== QUEUE_PRIORITY.mergeThroughput) {
      // fb-7fde7f49-8ee: below the cap, the PRs refused earlier go first. Only LIVE waiters
      // (offered within WAITING_LIST_LIMITS.staleAfterMs) reserve a slot, only while `main` is
      // healthy, and never when nothing is queued — so a waiter that stops being offered or
      // eligible cannot hold a slot empty. A labelled throughput PR, a replay and the one-shot
      // red→green failure re-run are admitted exactly as before (nothing would offer the re-run
      // again); a repair needs a red `main`, when the list reserves nothing.
      const ahead = this.waitingAhead(pr, queueCap);
      if (ahead.length > 0) {
        const w = this.waiting.refused(pr, { headSha, baseRefName }, explicit);
        this.audit({ event: 'queue-full-waiting', pr, ...(w ? { firstRefusedAt: w.firstRefusedAt, refusals: w.refusals } : { waitingRecorded: false }),
          waitPosition: ahead.length + 1, ahead: ahead.slice(0, 5).map((x) => x.pr), freeSlots: queueCap - this.prQueueLength() });
        return { ok: false, code: 'queue-full', ...(w ? {} : { waitingRecorded: false }) };
      }
    }
    // The durable spend comes before the entry exists; an unwritable spend admits nothing.
    if (spendRerun && !spendRerun()) {
      this.audit({ event: 'recorded-failure-rerun-unwritable', pr, headSha });
      return { ok: false, code: 'state-unwritable' };
    }
    // Admitted: a waiter leaves the list and carries its first refusal onto the entry (a kept place carries its own).
    const waited = this.waiting.get(pr);
    const firstRefusedAt = keptPlace ? keptPlace.firstRefusedAt : age ? age.firstRefusedAt : (waited?.firstRefusedAt ?? opts.carry?.firstRefusedAt);
    // Time a change spent held is not waiting time (queue controls: a release carries it here).
    const carriedPausedMs = keptPlace ? keptPlace.pausedMs : (opts.carry?.pausedMs ?? age?.pausedMs);
    const entry: QueueEntry = {
      id: crypto.randomBytes(6).toString('hex'), pr, headSha, baseSha, baseRefName,
      firstObservedAt,
      ...(!explicit ? { preflightRediscoverable: true } : {}),
      firstQueuedAt: keptPlace?.firstQueuedAt ?? age?.firstQueuedAt ?? this.now(), attempts: 0, errorRetries: 0,
      starvedRaised: keptPlace?.starvedRaised ?? false, priority: requestedPriority, baseResolvedAt: baseRead.at,
      files: prFiles, text: prText,
      ...(carriedPausedMs ? { pausedMs: carriedPausedMs } : {}),
      ...(keptPlace?.resumeFirst ? { resumeFirst: true as const } : {}),
      ...(firstRefusedAt !== undefined ? { firstRefusedAt } : {}),
    };
    // A discarded prediction must not immediately reserve the same two heads again.
    if (age?.parentAttemptId) this.trainTried.set(entry, age.parentAttemptId);
    if (keptPlace && keptPlace.index < this.queue.length) this.queue.splice(keptPlace.index, 0, entry);
    else this.queue.push(entry);
    if (waited && !keptPlace) {
      if (!this.persistQueue()) {
        this.queue.splice(this.queue.indexOf(entry), 1);
        return { ok: false, code: 'queue-full' };
      }
      this.waiting.remove(pr, 'admitted');
    }
    // The first-part trial's assignment is drawn once, here, when the pull request is first queued.
    this.firstPartGroups.assign(pr);
    if (operatorOverCap && operatorAdmit) {
      this.operator.markOverCap(pr);
      this.operator.persist();
      this.audit({ event: `${operatorAdmit}-admitted-over-cap`, pr, headSha, used: this.operatorOverflowUsed(), max: OPERATOR_QUEUE_LIMITS.overflow });
    }
    this.audit({ event: 'queued', pr, headSha, baseSha, explicit, firstObservedAt, ...(keptPlace ? { keptPlace: true, firstQueuedAt: entry.firstQueuedAt } : {}),
      ...(firstRefusedAt !== undefined ? { firstRefusedAt, refusedWaitMs: entry.firstQueuedAt - firstRefusedAt } : {}) });
    const position = this.queue.indexOf(entry);
    this.pump();
    return { ok: true, status: 'queued', position, ...this.holdFor(pr), ...(operatorOverCap ? { operatorOverCap: true as const } : {}) };
  }

  /**
   * A live waiting PR first refused at least THROUGHPUT_AGING_MS ago, with no older live aged
   * waiter ahead of it: it then shares the throughput overflow. Oldest first among aged waiters,
   * and a stale waiter (no longer offered) never counts. The wait outside the queue is not
   * reduced for update pauses, so it can only overcount: the PR reaches the overflow sooner.
   */
  private waiterAged(pr: number): boolean {
    const w = this.waiting.get(pr);
    const aged = (x: Waiter) => this.now() - x.firstRefusedAt >= THROUGHPUT_AGING_MS;
    return !!w && this.waiting.isLive(w) && aged(w) && !this.waiting.liveAhead(pr).some(aged);
  }

  /** A `recorded` answer: the PR has nothing left to queue for this head, so it leaves the waiting list. */
  private recordedAnswer(pr: number, record: LocalVerifyRecord): RequestResult {
    this.waiting.remove(pr, 'recorded');
    // A recorded failure is answered, never re-run by itself; its reference lets the admission
    // session ask for the one explicit rerun (POST /local-verify/queue/rerun-failure).
    if (record.outcome === 'failure' && record.kind !== 'main') {
      const spent = this.failureRerunStore.get(record.repo, record.pr, record.headSha);
      return { ok: true, status: 'recorded', record, failureRef: failureRefOf(record), failureRerun: spent ? 'spent' : 'not-spent' };
    }
    return { ok: true, status: 'recorded', record };
  }

  /**
   * The live waiters that must go before `pr` takes a free slot (fb-7fde7f49-8ee): empty when
   * `main` is not healthy (nothing is offered then) or nothing is queued (the verifier must
   * never sit idle for a reservation), or when there are more free slots than waiters ahead.
   */
  private waitingAhead(pr: number, queueCap: number): Waiter[] {
    if (!this.lineHealthy() || this.prQueueLength() === 0) return [];
    const ahead = this.waiting.liveAhead(pr);
    return ahead.length >= queueCap - this.prQueueLength() ? ahead : [];
  }

  /** Revalidate durable waiters in bounded batches and retry normal admission when there is room. */
  private async tickWaitingList(): Promise<void> {
    this.waiting.setHealthy(this.lineHealthy());
    this.waiting.tick();
    for (const pr of this.waiting.sweepBatch()) {
      if (this.stopped) return;
      const open = await this.seams.isPrOpen(pr).catch(() => null);
      if (open === false) { this.waiting.remove(pr, 'closed'); this.operatorOnClosed(pr); }
    }
    const queueCap = this.queueCap();
    if (!this.lineHealthy() || this.prQueueLength() >= queueCap) {
      this.waiting.noteRetry(null);
      return;
    }
    for (const waiter of this.waiting.retryBatch()) {
      if (this.stopped || this.prQueueLength() >= queueCap) return;
      const result = await this.request(waiter.pr, { explicit: waiter.explicit === true, waitingRetry: waiter });
      if (result.ok && result.status !== 'recorded') {
        if (this.waiting.get(waiter.pr) === waiter) this.waiting.remove(waiter.pr, 'admitted');
        this.waiting.noteRetry(null);
      } else {
        this.waiting.noteRetry(waiter);
      }
    }
  }

  /** The waiting list for the read surface (oldest first). */
  waitingList(): Array<Waiter & { live: boolean }> {
    return this.waiting.list();
  }

  /** `{ hold }` for a POST answer when the main-red hold is holding THIS pr; `{}` otherwise. */
  private holdFor(pr: number): { hold?: MainRedHoldInfo } {
    const d = this.holdDecision();
    if (!d.active || !d.heldPrs.some((h) => h.pr === pr)) return {};
    return { hold: this.holdInfo(d) };
  }

  // ---- peer verifiers (spec local-verify-capacity.md Part D) ----

  /** Wire the peer settings (read at each use) and the coordinator's client and lease view. */
  setPeerWiring(o: {
    smallPeerTrial?: (() => unknown) | null;
    peerRoleEnabled?: (() => boolean) | null;
    peers?: (() => unknown) | null;
    client?: PeerClient | null;
    lease?: { holdsLease(): boolean; leaseEpoch(): number | null; holderMachineId(): string | null } | null;
    /** Resource-aware placement §4: a peer's fit for a full verify (heavy work). Absent ⇒ today's order, no filter. */
    peerFit?: ((machineId: string, peer?: PeerTarget) => PeerFit) | null;
    /** `monitoring.localVerify.mainOnPeers`, read at each dispatch. */
    mainOnPeers?: (() => boolean) | null;
    /** SEC-113 D1, peer side: this machine's signer for peer answers. Absent ⇒ answers go out unsigned (and are refused). */
    signer?: MachineSigner | null;
    /** SEC-113 D1, coordinator side: builds an uncached pinned-key lookup per import. Absent ⇒ no peer is dispatchable. */
    keyLookupFactory?: (() => MachineKeyLookup) | null;
  }): void {
    if (o.smallPeerTrial !== undefined) this.smallPeerTrialSetting = o.smallPeerTrial;
    if (o.signer !== undefined) this.peerSigner = o.signer;
    if (o.keyLookupFactory !== undefined) this.peerKeyLookupFactory = o.keyLookupFactory;
    if (o.mainOnPeers !== undefined) this.mainOnPeersEnabled = o.mainOnPeers;
    if (o.peerFit !== undefined) this.peerFitFn = o.peerFit;
    if (o.peerRoleEnabled !== undefined) this.peerRoleEnabled = o.peerRoleEnabled;
    if (o.peers !== undefined) this.peersSetting = o.peers;
    if (o.client !== undefined) this.peerClient = o.client;
    if (o.lease !== undefined) this.leaseView = o.lease;
  }

  isPeerOnly(): boolean { return this.cfg.peerOnly === true; }

  /**
   * Borrowed-machine shadow (docs/specs/local-verify-borrowed-unit-slices.md, F): a passive observer
   * of this machine's own `main` runs. Type-only import, never awaited, every call caught: nothing
   * it does can change a run, its record or its timing, and nothing it computes reaches a verdict.
   */
  setMainRunObserver(o: MainRunObserver | null): void { this.mainRunObserver = o; }

  /** The observer's read-only summary for `GET /local-verify` (null when none is wired). */
  mainRunObserverInfo(): unknown {
    try { return this.mainRunObserver?.info?.() ?? null; } catch { return null; } // @silent-fallback-ok: observability only
  }

  private notifyMainRunObserver(kind: 'start', e: MainRunStart): void;
  private notifyMainRunObserver(kind: 'end', e: MainRunEnd): void;
  private notifyMainRunObserver(kind: 'start' | 'end', e: MainRunStart | MainRunEnd): void {
    const o = this.mainRunObserver;
    if (!o) return;
    try {
      if (kind === 'start') o.onMainRunStart(e as MainRunStart);
      else o.onMainRunEnd(e as MainRunEnd);
    } catch (err) {
      this.audit({ event: 'borrowed-shadow-error', step: `observer-${kind}`, detail: String(err instanceof Error ? err.message : err).slice(0, 300) });
    }
  }

  /**
   * The run machine's borrowed-helper side (docs/specs/local-verify-borrowed-slices-count.md, F):
   * the practice record, the asking rate, the loopback proxy, the baseline results and the helper
   * events. Type-only import; every call below is caught, and nothing it starts is awaited by a
   * verify. Null (the setting absent, or not wired) leaves every path exactly as it was.
   */
  setBorrowedRunSeam(o: BorrowedRunSeam | null): void { this.borrowedSeam = o; }

  /** Whether `ancestor` is `descendant` or an ancestor of it, by this machine's own clone (null: could not tell). The borrowed side's "pass made main red" rule reads it. */
  ancestry(ancestor: string, descendant: string): Promise<boolean | null> {
    return this.seams.isAncestor ? this.seams.isAncestor(ancestor, descendant).catch(() => null) : Promise.resolve(null);
  }

  /** The seam for the routes (null when none is wired). */
  borrowedRunSeam(): BorrowedRunSeam | null { return this.borrowedSeam; }

  private borrowedCall<T>(step: string, fn: (s: BorrowedRunSeam) => T, fallback: T): T {
    const s = this.borrowedSeam;
    if (!s) return fallback;
    try { return fn(s); } catch (err) {
      this.audit({ event: 'borrowed-seam-error', step, detail: String(err instanceof Error ? err.message : err).slice(0, 300) });
      return fallback;
    }
  }

  /** The borrowed-helper summary for `GET /local-verify`: the practice record's view when wired, else the observer's. */
  borrowedInfo(): unknown {
    if (!this.borrowedSeam) return this.mainRunObserverInfo();
    const info = this.borrowedCall<unknown>('info', (s) => s.info(), null);
    // The main-verify observer's own summary (its last comparison, the helper's learned list) rides beside it.
    return info && typeof info === 'object' && !Array.isArray(info) ? { ...(info as Record<string, unknown>), mainObserver: this.mainRunObserverInfo() } : info;
  }

  /** Peer side: `POST /local-verify/peer-main-red` (a red `main` the coordinator recorded, checked against this machine's counted helper passes). */
  peerMainRed(body: unknown, ctx: { holdsLease: boolean; holderMachineId: string | null }): BorrowedHttpAnswer {
    return this.borrowedCall<BorrowedHttpAnswer>('peer-main-red', (s) => s.acceptPeerMainRed(body, ctx), { status: 404, body: { error: 'not found' } });
  }

  /** Peer side: `POST /local-verify/peer-baseline` (the coordinator's copy of the baseline results). */
  peerBaseline(body: unknown, ctx: { holdsLease: boolean; holderMachineId: string | null }): BorrowedHttpAnswer {
    return this.borrowedCall<BorrowedHttpAnswer>('peer-baseline', (s) => s.acceptPeerBaseline(body, ctx), { status: 404, body: { error: 'not found' } });
  }

  private mainOnPeersOn(): boolean {
    try { return this.mainOnPeersEnabled ? this.mainOnPeersEnabled() === true : false; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (main stays on the coordinator)
  }

  private peerRoleOn(): boolean {
    try { return this.peerRoleEnabled ? this.peerRoleEnabled() === true : false; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (no peer runs)
  }

  /**
   * Resource-aware placement §4: drop peers too small, too busy or unmeasurable for a
   * full verify, and try the rest least-loaded first. A skip is audited at most once
   * per peer per reason per PEER_SKIP_AUDIT_MS. Seam absent ⇒ the configured order.
   */
  private fitPeers(peers: PeerTarget[]): PeerTarget[] {
    const fitFn = this.peerFitFn;
    this.peerBusyAllowedNow.clear();
    if (!fitFn || peers.length === 0) return peers;
    const now = this.now();
    const kept: Array<{ peer: PeerTarget; score: number; i: number }> = [];
    peers.forEach((peer, i) => {
      let fit: PeerFit;
      try { fit = fitFn(peer.machineId, peer); } catch { if (peer.takesWorkWhenBusy === true) this.peerBusyAllowedNow.add(peer.machineId); /* it may be busy: pull requests only */ fit = { eligible: true, reason: 'fit-unreadable', score: null }; } // @silent-fallback-ok: an unreadable fit keeps today's behaviour for that peer (no filter), never a silent drop
      this.noteMemory(peer.machineId, fit.eligible ? null : (fit.memoryReason ?? null), 'peer');
      if (fit.eligible || (fit.smallPeerHeadroom && this.smallPeerPolicy(peer.machineId))) {
        kept.push({ peer, score: typeof fit.score === 'number' && Number.isFinite(fit.score) ? fit.score : Number.POSITIVE_INFINITY, i });
        return;
      }
      // Operator opt-in on this one peer (`takesWorkWhenBusy: true`): a busy or unmeasured reading
      // does not keep it out. Saturated, short memory, below the floor and outside the pool still do.
      // It sorts after every peer with measured headroom, each use is audited with the reading, and
      // it is offered pull requests only: a load-induced red on `main` would hold the whole line.
      if (peer.takesWorkWhenBusy === true && PEER_BUSY_OVERRIDABLE.has(fit.reason)) {
        kept.push({ peer, score: Number.POSITIVE_INFINITY, i });
        this.peerBusyAllowedNow.add(peer.machineId);
        this.auditPeerFitDecision(peer.machineId, 'admitted-busy-optin', fit, now);
        return;
      }
      const key = `${peer.machineId}:${fit.reason}`;
      const last = this.peerSkipAudited.get(key) ?? 0;
      if (now - last >= PEER_SKIP_AUDIT_MS) {
        this.peerSkipAudited.set(key, now);
        this.audit({ event: 'peer-skipped-resource', machineId: peer.machineId, reason: fit.reason, decision: 'skipped', ...fitReading(fit) });
      }
    });
    kept.sort((a, b) => (a.score - b.score) || (a.i - b.i));
    return kept.map((k) => k.peer);
  }

  /**
   * CMT-2085 D2b: an opted-in peer arbitrates only when its fit admits it outright. The opt-in's reach is pull
   * requests, so neither a reason it can override nor a worse one (saturated, short memory, outside the pool,
   * below the floor) leaves the peer an arbiter. A peer without the opt-in is never excluded here (unchanged).
   */
  private optedInWithoutRoom(peer: PeerTarget): boolean {
    if (peer.takesWorkWhenBusy !== true || !this.peerFitFn) return false;
    try {
      const fit = this.peerFitFn(peer.machineId, peer);
      return !fit.eligible;
    } catch { return true; } // @silent-fallback-ok: an unreadable fit on an opted-in peer is the safe side for an arbitration (the owner is told when no arbiter is left)
  }

  /** CMT-2085 D2b: one audit row for an opt-in admission or a refusal at reserve, with the reading; bounded per (peer, decision, reason). */
  private auditPeerFitDecision(machineId: string, decision: 'admitted-busy-optin' | 'skipped-at-reserve', fit: PeerFit, now: number): void {
    const key = `${machineId}:${decision}:${fit.reason}`;
    if (now - (this.peerSkipAudited.get(key) ?? 0) < PEER_SKIP_AUDIT_MS) return;
    this.peerSkipAudited.set(key, now);
    this.audit({ event: 'peer-fit-decision', machineId, decision, reason: fit.reason, ...fitReading(fit) });
  }

  /**
   * Per-peer offer ceiling (`maxLoadPerCore`, docs/specs/verify-peer-load-ceiling.eli16.md): checked only at the
   * moment a NEW offer is reserved, so a run the peer already accepted still delivers its result. Strict: a fresh
   * per-core reading at or above the ceiling holds the offer, and so does no reading or an invalid setting. It only
   * narrows: eligibility, the busy opt-in and every other check stay with the fit re-check above it.
   */
  private meetsPeerLoadCeiling(peer: PeerTarget): boolean {
    const ceiling = peer.maxLoadPerCore;
    if (ceiling === undefined) return true;
    if (ceiling === null) { this.auditPeerCeilingSkip(peer, 'ceiling-invalid', null); return false; }
    let score: number | null = null;
    try {
      const reading = this.peerFitFn?.(peer.machineId, peer)?.score;
      if (typeof reading === 'number' && Number.isFinite(reading) && reading >= 0) score = reading;
    } catch { // @silent-fallback-ok: fail closed on purpose; an unreadable load holds new offers to this one peer, audited as load-unreadable (no raw error text)
      this.auditPeerCeilingSkip(peer, 'load-unreadable', null);
      return false;
    }
    if (score === null) { this.auditPeerCeilingSkip(peer, 'load-unknown', null); return false; }
    if (score >= ceiling) { this.auditPeerCeilingSkip(peer, 'over-ceiling', score); return false; }
    return true;
  }

  /** One `peer-skipped-ceiling` row per (peer, reason) per PEER_SKIP_AUDIT_MS; an invalid setting also reaches the degradation reporter once. */
  private auditPeerCeilingSkip(peer: PeerTarget, reason: string, score: number | null): void {
    const key = `ceiling:${peer.machineId}:${reason}`;
    const last = this.peerSkipAudited.get(key);
    const now = this.now();
    if (last !== undefined && now - last < PEER_SKIP_AUDIT_MS) return;
    this.peerSkipAudited.set(key, now);
    this.audit({ event: 'peer-skipped-ceiling', machineId: peer.machineId, reason, score, ceiling: peer.maxLoadPerCore ?? null });
    if (reason !== 'ceiling-invalid' || last !== undefined) return;
    try {
      this.seams.onDegradation?.({
        feature: 'local-verify-peer-load-ceiling',
        primary: 'configured peer load ceiling',
        fallback: 'hold new offers to the peer',
        reason: `Invalid maxLoadPerCore for ${peer.machineId}`,
        impact: 'Set maxLoadPerCore to a number above zero and at most one, or remove the optional setting.',
      });
    } catch (error) {
      this.audit({ event: 'peer-ceiling-degradation-report-failed', machineId: peer.machineId, detail: String(error) });
    }
  }

  private smallPeerPolicy(machineId: string): SmallPeerTrialPolicy | null {
    let p: SmallPeerTrialPolicy | null;
    try { p = parseSmallPeerTrialPolicy(this.smallPeerTrialSetting?.()); }
    catch { return null; } // @silent-fallback-ok — unreadable settings never authorize a trial
    return p?.machineId === machineId ? p : null;
  }

  private managesSmallPeer(policy: SmallPeerTrialPolicy | null): boolean {
    const marker = path.join(this.lvStateDir, 'small-peer-managed');
    if (!policy) return fs.existsSync(marker);
    if (!fs.existsSync(marker)) {
      fs.mkdirSync(this.lvStateDir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(marker, this.cfg.machineId, { mode: 0o600 });
    }
    return true;
  }

  private trialPolicyCurrent(policy: SmallPeerTrialPolicy): boolean {
    const shards = this.laneShards();
    return process.platform === 'darwin' && shards?.unitWorkers === policy.unitWorkers && shards.integration === policy.integration && shards.e2e === policy.e2e
      && JSON.stringify(this.smallPeerPolicy(this.cfg.machineId)) === JSON.stringify(policy)
      && !fs.existsSync(path.join(this.lvStateDir, 'small-peer-quarantined'));
  }

  private beginTrialRecovery(policy: SmallPeerTrialPolicy, quarantine: boolean): void {
    if (quarantine) fs.writeFileSync(path.join(this.lvStateDir, 'small-peer-quarantined'), 'recalibration required', { mode: 0o600 });
    const marker = path.join(this.lvStateDir, 'small-peer-recovering');
    fs.writeFileSync(marker, 'waiting for sustained healthy samples', { mode: 0o600 });
    if (this.trialRecoveryPending) return;
    this.trialRecoveryPending = true;
    this.trialHealthySince = null;
    let previousSample = -Infinity;
    const sample = async () => {
      if (this.stopped) return;
      const value = await readSmallPeerMemory();
      const now = performance.now();
      if (now - previousSample >= SAMPLE_DEADLINE_MS) this.trialHealthySince = null;
      previousSample = now;
      if (smallPeerMemoryAllows(value, policy.floorBytes, now)) this.trialHealthySince ??= now;
      else this.trialHealthySince = null;
      if (this.trialHealthySince !== null && now - this.trialHealthySince >= policy.recoveryMs) {
        SafeFsExecutor.safeRmSync(marker, { force: true, operation: 'local-verify:small-peer-recovered' });
        this.trialRecoveryPending = false;
      } else setTimeout(() => void sample(), 1000).unref();
    };
    void sample();
  }

  private configuredPeers(): PeerTarget[] {
    if (this.cfg.peerOnly) return [];
    let v: unknown = null;
    try { v = this.peersSetting ? this.peersSetting() : null; } catch { v = null; } // @silent-fallback-ok: an unreadable setting means no peers (local only)
    const peers = parsePeers(v, this.cfg.machineId);
    // CMT-2085: an out-of-range deadlineScale / busyLoadPerCore keeps the peer at the default; audited once per (peer, field, value) per process.
    for (const p of peers) {
      if (!p.ignoredFields) continue;
      const raw = Array.isArray(v) ? (v.find((x) => (x as { machineId?: unknown } | null)?.machineId === p.machineId) as Record<string, unknown> | undefined) : undefined;
      for (const field of p.ignoredFields) {
        const value = String(raw?.[field]).slice(0, 40);
        const key = `${p.machineId}:${field}:${value}`;
        if (this.peerConfigIgnoredAudited.has(key)) continue;
        if (this.peerConfigIgnoredAudited.size >= 64) this.peerConfigIgnoredAudited.clear(); // bounded dedupe (a repeat audit is harmless)
        this.peerConfigIgnoredAudited.add(key);
        this.audit({ event: 'peer-config-ignored', machineId: p.machineId, field, value });
      }
    }
    return peers;
  }

  private leaseState(): { holds: boolean; epoch: number | null; holder: string | null; unreadable?: true } {
    if (!this.leaseView) return { holds: true, epoch: null, holder: this.cfg.machineId };
    try {
      return { holds: this.leaseView.holdsLease(), epoch: this.leaseView.leaseEpoch(), holder: this.leaseView.holderMachineId() };
    } catch {
      // `unreadable` lets the peer-trust holding check skip this read (SEC-113 D2.5); every other caller still sees "not held".
      return { holds: false, epoch: null, holder: null, unreadable: true }; // @silent-fallback-ok: an unreadable lease reads as not held (no dispatch, no import)
    }
  }

  // ── SEC-113 D2: how far a peer's main green is trusted (docs/specs/local-verify-peer-result-trust.md) ──

  private get peerTrustPath(): string { return path.join(this.lvStateDir, 'peer-trust.json'); }
  private trustState: PeerTrustState | null = null;
  /** Another holder seen on the previous readable read (two in a row count as lease loss). */
  private otherHolderSeen = false;

  private trust(): PeerTrustState {
    if (!this.trustState) this.trustState = readPeerTrust(this.peerTrustPath);
    return this.trustState;
  }

  private saveTrust(): boolean {
    try { writePeerTrust(this.peerTrustPath, this.trust()); return true; } catch (e) {
      this.audit({ event: 'peer-trust-write-failed', detail: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  /**
   * Every tick, holding or not: is the trust state still this machine's unbroken holding? A restart
   * (epoch + 1) keeps it; another holder on two readable reads in a row, or an epoch gap of 2 or more,
   * is lease loss: the state is reset and open disagreement items resolve. An unreadable read decides nothing.
   */
  private checkTrustHolding(): void {
    const t = this.trust();
    const read = this.leaseState();
    const d = holdingDecision(t.holding, read, this.cfg.machineId);
    if (d === 'skip') return;
    if (d === 'not-held') { this.otherHolderSeen = false; return; }
    if (d === 'other-holder') {
      if (!this.otherHolderSeen) { this.otherHolderSeen = true; return; }
      this.otherHolderSeen = false;
      this.loseTrustHolding(read, 'another machine holds the lease');
      return;
    }
    this.otherHolderSeen = false;
    if (d === 'reset') { this.loseTrustHolding(read, 'restarted'); return; }
    // An anchor without a prior holding cannot establish receipt continuity. Keep the older
    // peer-trust clocks when creating an initial holding, but strip receipt authority.
    if (!t.holding && t.anchor) delete t.anchor.fullEvidence;
    if (!t.holding) delete t.mainCredit;
    // docs/specs/local-verify-peer-works-through-restart.md C.1: `since` is kept on an ordinary keep and
    // set to this epoch on first creation or when missing/invalid (resetHoldingState sets it on a reset).
    const next = keptHolding(t.holding, this.cfg.machineId, read.epoch);
    if (!t.holding || t.holding.epoch !== next.epoch || t.holding.holder !== next.holder || t.holding.since !== next.since) {
      t.holding = next;
      this.saveTrust();
    }
  }

  /** The `main` episode the corroboration trigger last fired for (one per head and clock episode). */
  private corroborationFiredFor: string | null = null;

  /**
   * SEC-113 D2.3 trigger: when the main commits only peers have checked reach the refresh age and no
   * main verify is queued or running, run the current head here. Once per (head, clock episode), only
   * while main is healthy or suspect for `unverified-too-long`, never past the error-retry cap. A red
   * head is left to the main-red flow.
   */
  private maybeEnqueueLocalCorroboration(): void {
    const t = this.trust();
    const head = this.mainObs.head;
    if (t.notLocallyVerifiedAt === null || head === null) return;
    const age = refreshAgeMs(t.durations, MAIN_HEALTH_LIMITS.unverifiedSuspectMs) ?? 2 * 60 * 60 * 1000;
    if (this.now() - t.notLocallyVerifiedAt <= Math.max(0, age)) return;
    const snap = this.health.snapshot();
    if (!(snap.state === 'healthy' || (snap.state === 'main-suspect' && snap.reason === 'unverified-too-long'))) return;
    const key = `${head}:${t.notLocallyVerifiedAt}`;
    if (this.corroborationFiredFor === key) return;
    if ((this.mainErrorRetries.get(head) ?? 0) > MAIN_VERIFY_LIMITS.errorRetries) return;
    if (this.queue.some((e) => e.kind === 'main') || this.inFlight?.entry.kind === 'main' || this.starting?.kind === 'main') return;
    this.corroborationFiredFor = key;
    this.audit({ event: 'main-local-corroboration', headSha: head, notLocallyVerifiedSinceMs: this.now() - t.notLocallyVerifiedAt });
    this.enqueueMain(head, 'head-changed', true, undefined, 'local-corroboration');
  }

  /**
   * SEC-113 D2.4: peers that reported this exact head green (same verifier, same policy) are stopped
   * from serving `main` at once, then one arbitration attempt on another pinned peer settles it before
   * anyone is told. A red on any other head never counts against a peer.
   */
  private judgePeerDisagreement(head: string): void {
    const t = this.trust();
    const liars = peersGreenOn(t, head, this.cfg.verifierVersion, this.policyHash).filter((p) => !t.quarantine[p]);
    if (!liars.length) return;
    for (const p of liars) {
      t.quarantine[p] = { head, at: this.now(), arbitrated: false };
      this.audit({ event: 'peer-main-disagreement', peer: p, headSha: head });
    }
    this.saveTrust();
    // One arbitration at a time: the first disagreeing peer is arbitrated; every other one is told to the owner now.
    void this.startArbitration(liars[0]!, head).catch((e) => this.audit({ event: 'peer-arbitration-error', detail: e instanceof Error ? e.message : String(e) }));
    for (const p of liars.slice(1)) { t.quarantine[p]!.arbitrated = true; this.settleDisagreement(p, 'no-arbiter'); }
    if (liars.length > 1) this.saveTrust();
  }

  /** One arbitration per quarantine episode, on an idle, pinned, unquarantined peer; none available → the owner is told. */
  private async startArbitration(forPeer: string, head: string): Promise<void> {
    const t = this.trust();
    const q = t.quarantine[forPeer];
    if (!q || q.arbitrated || t.arbitration) return;
    q.arbitrated = true;
    this.saveTrust();
    const client = this.peerClient;
    const lease = this.leaseState();
    // CMT-2085 D2b: an arbiter always runs at scale 1, so a peer held to scaled limits is never one.
    // Nor is an opted-in peer that does not fit outright (read fresh: this path never goes through fitPeers).
    const candidates = this.configuredPeers().filter((p) => p.machineId !== forPeer && !this.smallPeerPolicy(p.machineId) && !t.quarantine[p.machineId] && carrierScale(p) === 1 && !this.optedInWithoutRoom(p));
    for (const peer of client && lease.holds ? candidates : []) {
      const st = await client!.status(peer).catch(() => null);
      if (!st || st.inFlight || st.slotBusy || st.verifierVersion !== this.cfg.verifierVersion || st.policyHash !== this.policyHash
        || this.queue.some(entry => entry.remote?.machineId === peer.machineId)) continue;
      if (!this.peerPinned(peer.machineId, st.signerKeyHash)) continue;
      // Again at the moment of sending: the reading may have moved while an earlier candidate or this status was awaited.
      if (this.optedInWithoutRoom(peer)) continue;
      // Planned gaps: an arbitration is a full `main` run, so a gap on this peer that holds main
      // keeps it from arbitrating (the next candidate is tried; none ⇒ the owner is told, as before).
      if (this.plannedGapHolds({ pr: MAIN_VERIFY_PR, headSha: head, kind: 'main', priority: QUEUE_PRIORITY.main }, peer.machineId)) continue;
      const req: PeerRunRequest = {
        attemptId: crypto.randomBytes(16).toString('hex'), pr: MAIN_VERIFY_PR, headSha: head, baseSha: head, baseRefName: 'main',
        verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash, coordinatorMachineId: this.cfg.machineId, leaseEpoch: lease.epoch, kind: 'main-arbitration',
      };
      t.arbitration = { attemptId: req.attemptId, peer: peer.machineId, head, forPeer, requestDigest: requestDigest(req), sentAt: this.now() };
      this.saveTrust();
      const ans = await client!.run(peer, req).catch(() => null);
      if (ans && ans.ok) { this.audit({ event: 'peer-arbitration-sent', peer: peer.machineId, forPeer, headSha: head, attemptId: req.attemptId }); return; }
      t.arbitration = null;
      this.saveTrust();
    }
    this.settleDisagreement(forPeer, 'no-arbiter');
  }

  /** Coordinator, every poll: the one arbitration attempt (never a queue entry, never main health). */
  private async pollArbitration(): Promise<void> {
    const t = this.trust();
    const a = t.arbitration;
    if (!a || !this.peerClient) return;
    const peer = this.configuredPeers().find((p) => p.machineId === a.peer);
    const expired = this.now() - a.sentAt > PEER_LIMITS.maxRunMs;
    if (!peer || expired) {
      // CMT-2085 D2b: an expired arbitration is cancelled on the arbiter, so it cannot run on past its constant bound.
      if (peer && expired) void this.peerClient.cancel(peer, a.attemptId).catch(() => { /* @silent-fallback-ok: the peer's own run bound ends it */ });
      t.arbitration = null; this.saveTrust(); this.settleDisagreement(a.forPeer, 'no-arbiter'); return;
    }
    const res = await this.peerClient.result(peer, a.attemptId).catch(() => null);
    if (!res || res.state !== 'done') return;
    t.arbitration = null;
    this.saveTrust();
    const r = res.record;
    const shapeOk = r.kind === 'main' && r.headSha === a.head && r.attempt?.id === a.attemptId && r.machineId === a.peer
      && r.verifierVersion === this.cfg.verifierVersion && r.policyHash === this.policyHash
      // CMT-2085 D2b: an arbitration always runs at scale 1 with the constant limits.
      && peerRecordScaleRefusal(r, {}) === null;
    const unverified = shapeOk ? this.peerResultUnverified(res, { requestDigest: a.requestDigest } as RemoteMarker, a.peer) : 'request-mismatch';
    if (unverified || r.outcome === 'error') {
      this.audit({ event: 'peer-arbitration-unusable', peer: a.peer, attemptId: a.attemptId, reason: unverified ?? 'error' });
      this.settleDisagreement(a.forPeer, 'no-arbiter');
      return;
    }
    this.audit({ event: 'peer-arbitration-result', peer: a.peer, forPeer: a.forPeer, attemptId: a.attemptId, outcome: r.outcome });
    if (r.outcome === 'success') this.settleDisagreement(a.forPeer, 'third-machine-green', a.peer, a.attemptId);
    else this.settleDisagreement(a.forPeer, 'third-machine-red');
  }

  private settleDisagreement(peer: string, how: 'no-arbiter' | 'third-machine-red' | 'third-machine-green', arbiter?: string, attemptId?: string): void {
    const t = this.trust();
    const q = t.quarantine[peer];
    if (!q) return;
    if (how === 'third-machine-green') {
      // A peer vouching for a peer: lifts the quarantine (restoring P's bounded authority), never main health.
      delete t.quarantine[peer];
      this.saveTrust();
      this.audit({ event: 'peer-main-disagreement-cleared', peer, reason: how, arbiter, attemptId });
      return;
    }
    const holder = this.cfg.machineId;
    this.seams.signal?.(`local-verify:peer-main-disagreement:${peer}`, {
      peer, headSha: q.head, how,
      note: `${peer} said the main code passed its tests, but the same code fails on ${holder}. ${peer} no longer tests main until you clear it; other helper machines still can. To change that, open ${holder}'s console, go to Work, then Development, and on the card "A helper machine no longer tests main" tap "Let it test main again".`,
    });
  }

  /** SEC-113 D2.5: the owner clears a quarantine (the route checks the operator session). */
  clearMainQuarantine(machineId: string, by: 'owner'): { cleared: boolean } {
    const t = this.trust();
    if (!t.quarantine[machineId]) return { cleared: false };
    delete t.quarantine[machineId];
    if (t.arbitration?.forPeer === machineId) t.arbitration = null;
    this.saveTrust();
    this.audit({ event: 'peer-main-quarantine-cleared', peer: machineId, by });
    try { this.seams.clearSignal?.(`local-verify:peer-main-disagreement:${machineId}`, 'cleared by the owner'); } catch { /* @silent-fallback-ok: the attention item's own lifecycle still closes it */ }
    return { cleared: true };
  }

  private loseTrustHolding(read: { epoch: number | null; holder: string | null }, why: 'another machine holds the lease' | 'restarted'): void {
    const t = this.trust();
    const quarantined = Object.keys(t.quarantine);
    this.audit({ event: 'peer-trust-holding-lost', why, epoch: read.epoch, holder: read.holder, quarantined });
    for (const peer of quarantined) {
      try {
        this.seams.clearSignal?.(`local-verify:peer-main-disagreement:${peer}`, why === 'restarted'
          ? `Main checks restarted on ${this.cfg.machineId}.`
          : 'This machine no longer runs the tests; the machine that took over checks main itself first.');
      } catch { /* @silent-fallback-ok: the attention item's own lifecycle still closes it */ }
    }
    this.trustState = resetHoldingState(t, read.holder === this.cfg.machineId ? { holder: this.cfg.machineId, epoch: read.epoch } : null);
    this.saveTrust();
  }

  private get peerStatePath(): string { return path.join(this.lvStateDir, 'peer-attempts.json'); }

  private loadPeerState(): void {
    try {
      const o = JSON.parse(fs.readFileSync(this.peerStatePath, 'utf-8')) as PeerAttemptState;
      if ((o.current && (typeof o.current.attemptId !== 'string' || !['running', 'done'].includes(o.current.state)))
        || (o.second && (o.second.slotId !== 1 || typeof o.second.attemptId !== 'string' || !['running', 'done'].includes(o.second.state)))
        || (o.current && o.current.slotId !== undefined && o.current.slotId !== 0)
        || (o.second && o.current?.attemptId === o.second.attemptId)) throw new Error('invalid peer slot ownership');
      this.peerState = {
        ...(o.second ? { second: o.second } : {}),
        current: o.current && typeof o.current.attemptId === 'string' ? o.current : null,
        results: Array.isArray(o.results) ? o.results.slice(-PEER_RESULTS_KEPT) : [],
        tombstones: o.tombstones && typeof o.tombstones === 'object' ? o.tombstones : {},
      };
      // CMT-2085 D1: a restored scale outside [1, 2] is dropped (reads as 1), never trusted.
      for (const cur of [this.peerState.current, this.peerState.second]) {
        if (cur && cur.deadlineScale !== undefined && !isValidDeadlineScale(cur.deadlineScale)) delete cur.deadlineScale;
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.peerRecoveryBlocked = true;
        this.audit({ event: 'peer-state-unreadable', detail: String(e) });
        return;
      }
      this.peerState = { current: null, results: [], tombstones: {} }; // @silent-fallback-ok: no peer state yet (first boot)
    }
    // A run interrupted by the restart is gone (its child was reaped): its id is tombstoned so
    // the coordinator's `unknown` reclaim is final and a delayed peer-run for it is refused.
    for (const cur of this.peerRuns()) {
      this.peerState.tombstones[cur.attemptId] = this.now();
      this.audit({ event: 'peer-attempt-interrupted', slotId: cur.slotId, attemptId: cur.attemptId, pr: cur.pr });
      this.peerState[cur.slotId === 1 ? 'second' : 'current'] = null;
    }
    if (!this.persistPeerState()) this.peerRecoveryBlocked = true;
  }

  private persistPeerState(): boolean {
    if (this.peerRecoveryBlocked) return false;
    const now = this.now();
    for (const [id, at] of Object.entries(this.peerState.tombstones)) {
      if (now - at > PEER_LIMITS.tombstoneMs) delete this.peerState.tombstones[id];
    }
    try {
      fs.mkdirSync(this.lvStateDir, { recursive: true });
      const tmp = this.peerStatePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.peerState), { mode: 0o600 }); /* state-registry: local-verify-peer-attempts */
      fs.renameSync(tmp, this.peerStatePath);
      return true;
    } catch (e) {
      this.audit({ event: 'peer-state-write-failed', detail: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  private pendingCancelKey(attemptId: string, slotId?: 0 | 1): string {
    // Wire IDs are lowercase hex. These keys cannot collide with retired IDs.
    return `pending:${slotId ?? 'legacy'}:${attemptId}`;
  }

  /** Peer side: `POST /local-verify/peer-run`. Idempotent per attemptId. */
  async peerRun(req: PeerRunRequest, ctx: { holdsLease: boolean; holderMachineId: string | null }): Promise<PeerRunAnswer> {
    const refuse = (reason: Extract<PeerRunAnswer, { ok: false }>['reason']): PeerRunAnswer => {
      this.audit({ event: 'peer-run-refused', attemptId: req.attemptId, pr: req.pr, reason });
      return { ok: false, reason };
    };
    const pending = this.pendingCancelKey(req.attemptId, req.slotId);
    const cancelled = () => this.peerState.tombstones[req.attemptId] !== undefined
      || this.peerState.tombstones[pending] !== undefined;
    const slot = req.slotId === 1 ? 'second' : 'current';
    const binding = req.slotId === undefined ? {} : { slotId: req.slotId };
    const accepted = { ok: true as const, attemptId: req.attemptId, ...binding };
    const replay = (): PeerRunAnswer | null => {
      const prev = [this.peerState.current, this.peerState.second, ...this.peerState.results].find(r => r?.attemptId === req.attemptId);
      if (!prev) return null;
      return prev.slotId === req.slotId && (req.slotId === undefined || prev.requestDigest === requestDigest(req))
        ? accepted : refuse('invalid-request');
    };
    const trial = this.smallPeerPolicy(this.cfg.machineId);
    const managedSmallPeer = this.managesSmallPeer(trial);
    if (req.slotId !== undefined && ((req.slotId !== 0 && req.slotId !== 1) || this.cfg.peerSlots !== 2 || managedSmallPeer || req.smallPeerTrial)) return refuse('invalid-request');
    if (managedSmallPeer || req.smallPeerTrial) {
      if (!trial || !req.smallPeerTrial || req.kind || !this.trialPolicyCurrent(trial)
        || JSON.stringify(parseSmallPeerTrialPolicy(req.smallPeerTrial)) !== JSON.stringify(trial)) return refuse('peer-disabled');
    }
    if (!this.peerRoleOn() || this.stopped) return refuse('peer-disabled');
    if (ctx.holdsLease) return refuse('is-lease-holder');
    if (!ctx.holderMachineId || req.coordinatorMachineId !== ctx.holderMachineId) return refuse('not-coordinator');
    if (cancelled()) return refuse('attempt-cancelled');
    const prior = replay();
    if (prior) return prior;
    // docs/specs/local-verify-peer-drain.md D2: a drained machine refuses before anything else can
    // happen, in particular before the diagnosis preempt (a refused offer never kills a running diagnosis).
    if (this.peerDraining()) { this.noteDrainRefusal('peer-run', req.attemptId); return refuse('peer-busy'); }
    if (this.failedFileDiagnosisPeer?.busy() && !await this.failedFileDiagnosisPeer.preempt('peer-full-verify')) return refuse('peer-busy');
    // The drain is part of busy(), so every later re-check (after the PR read, the preempt and the
    // small-peer headroom wait) refuses a drain written while this offer was awaiting.
    const busy = () => this.peerSlotBusy(req.slotId) || this.peerDraining();
    if (busy()) return refuse('peer-busy');
    // Short of memory: back-pressure (the coordinator offers the PR again later or elsewhere).
    // Its own heartbeat already says so; this catches a coordinator reading an older report.
    const mem = this.selfMemory();
    if (mem) { this.audit({ event: 'peer-run-memory', attemptId: req.attemptId, pr: req.pr, reason: mem }); return refuse('peer-busy'); }
    // A pending update waiting on this verifier must not gain a new restart hold.
    // Treat it as backpressure so the coordinator can offer the PR again later.
    if (this.notePause()) return refuse('peer-busy');
    if (req.verifierVersion !== this.cfg.verifierVersion || req.policyHash !== this.policyHash || this.verifierChangedOnDisk()) return refuse('verifier-mismatch');
    if ((req.kind === 'main' || req.kind === 'main-arbitration')) {
      // A `main` verify has no PR to read. The head must be code `main` already contains:
      // its head as read now, or a recent ancestor (the commit under a release commit).
      const contained = await this.mainContains(req.headSha);
      if (contained === null) return refuse('pr-unreadable');
      if (!contained) return refuse('head-moved');
    } else {
      const view = await this.seams.prView(req.pr).catch(() => null);
      if (!view) return refuse('pr-unreadable');
      if (!checkEligibility(view, this.logins()).eligible) return refuse('untrusted-head');
      if (req.confirmationFull) {
        // The PR view may name an older base. Read the actual branch before reserving.
        const base = await this.seams.baseHead?.('main').catch(() => null); // @silent-fallback-ok: refuse on an unknown base
        if (base !== req.baseSha) return refuse('head-moved');
      }
      if (view.headRefOid !== req.headSha || view.baseRefName !== req.baseRefName) return refuse('head-moved');
      if (req.stackPin) {
        const plan = req.stackPin.train;
        if (plan && (plan.leaseEpoch !== req.leaseEpoch || plan.leaseHolder !== req.coordinatorMachineId
          || plan.verifierVersion !== req.verifierVersion || plan.policyHash !== req.policyHash)) return refuse('invalid-request');
        if (plan && plan.cars.length>2) {
          if (!this.pairs.ordered || this.pairs.unreadable || req.slotId===undefined
              || !validOrdered(plan,req.stackPin.basePr,req.stackPin.baseHeadSha,req.pr,req.headSha,req.stackPin.observedMainSha))
            return refuse('invalid-request');
          for (const car of plan.cars.slice(0,-1)) {
            const input=await this.seams.prView(car.pr).catch(()=>null); // @silent-fallback-ok: no run without every pinned predecessor
            if (!input || await this.seams.isPrOpen(car.pr).catch(()=>null)!==true) return refuse('pr-unreadable');
            if (input.headRefOid!==car.headSha || input.baseRefName!=='main') return refuse('head-moved');
            if (!checkEligibility(input,this.logins()).eligible) return refuse('untrusted-head');
          }
        }
        // Stacked start, the peer lane: the base PR head and live main must still be the pinned
        // ones before this machine starts (the coordinator checked them at its send too).
        const [baseView, main] = await Promise.all([
          this.seams.prView(req.stackPin.basePr).catch(() => null), // @silent-fallback-ok: unreadable refuses the attempt.
          this.seams.baseHead ? this.seams.baseHead('main').catch(() => null) : Promise.resolve(null), // @silent-fallback-ok: unreadable refuses the attempt.
        ]);
        if (!baseView || !isValidSha(main)) return refuse('pr-unreadable');
        if (baseView.headRefOid !== req.stackPin.baseHeadSha || baseView.baseRefName !== 'main' || main !== req.stackPin.observedMainSha) return refuse('head-moved');
      }
    }
    // The read awaited: re-check everything that could have changed meanwhile, the role and the
    // lease included (live, not the request-time snapshot).
    if (!this.peerRoleOn() || this.stopped) return refuse('peer-disabled');
    const live = this.leaseState();
    if (this.leaseView && live.holds) return refuse('is-lease-holder');
    if (this.leaseView && (live.holder !== req.coordinatorMachineId || live.epoch !== req.leaseEpoch)) return refuse('not-coordinator');
    if (cancelled()) return refuse('attempt-cancelled');
    const duplicate = replay();
    if (duplicate) return duplicate;
    // A diagnostic may have been admitted while the PR read was in flight.
    // Reclaim it before this full verify records intent or starts its child (never for a drained machine).
    if (this.peerDraining()) { this.noteDrainRefusal('peer-run', req.attemptId); return refuse('peer-busy'); }
    if (this.failedFileDiagnosisPeer?.busy() && !await this.failedFileDiagnosisPeer.preempt('peer-full-verify')) return refuse('peer-busy');
    // Sample before the final synchronous lease, replay, drain and capacity checks.
    // Never discount an unobserved or replaced sibling, even if its slot is the same.
    const sibling = req.slotId === undefined ? undefined : this.flights()[0];
    const baseline = sibling && this.slotSamples.get(sibling.entry);
    const hasLease = !!sibling && baseline?.first && !sibling.cancelled
      && this.seams.foreignSuiteHolders().some(h => h.pid === sibling.pgid);
    const sampleStart = performance.now();
    const available = req.slotId === undefined ? null : await this.seams.peerSlotMemory?.().catch(() => {
      sendToDegradationReporter(this.seams.onDegradation, 'peer memory', 'treat available memory as unknown');
      return null;
    });
    if (!this.peerRoleOn() || this.stopped) return refuse('peer-disabled');
    const leaseAfterPreempt = this.leaseState();
    if (this.leaseView && leaseAfterPreempt.holds) return refuse('is-lease-holder');
    if (this.leaseView && (leaseAfterPreempt.holder !== req.coordinatorMachineId || leaseAfterPreempt.epoch !== req.leaseEpoch)) return refuse('not-coordinator');
    if (cancelled()) return refuse('attempt-cancelled');
    const concurrent = replay();
    if (concurrent) return concurrent;
    if (this.failedFileDiagnosisPeer?.busy()) return refuse('peer-busy');
    if (busy()) return refuse('peer-busy');
    if (this.notePause()) return refuse('peer-busy');
    if (this.verifierChangedOnDisk()) return refuse('verifier-mismatch');
    if (trial) {
      if (!this.trialRecoveryPending && fs.existsSync(path.join(this.lvStateDir, 'small-peer-recovering'))) this.beginTrialRecovery(trial, false);
      if (this.trialAdmissionPending || this.trialRecoveryPending) return refuse('peer-busy');
      this.trialAdmissionPending = true;
      try {
        if (!await smallPeerStartHasHeadroom(trial)) {
          this.trialHealthySince = null;
          return refuse('peer-busy');
        }
        const lease = this.leaseState();
        if (busy() || this.notePause() || this.stopped || !this.peerRoleOn() || !this.trialPolicyCurrent(trial)
          || lease.holds || lease.holder !== req.coordinatorMachineId || lease.epoch !== req.leaseEpoch
          || cancelled() || this.verifierChangedOnDisk()) return refuse('peer-busy');
        if (this.trialRecoveryPending || this.failedFileDiagnosisPeer?.busy()) return refuse('peer-busy');
      } finally { this.trialAdmissionPending = false; }
    }
    const entry: QueueEntry = {
      id: crypto.randomBytes(6).toString('hex'), pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, baseRefName: req.baseRefName,
      firstQueuedAt: this.now(), attempts: 0, errorRetries: 0, starvedRaised: false, priority: QUEUE_PRIORITY.ordinary,
      ...((req.kind === 'main' || req.kind === 'main-arbitration') ? { kind: 'main' as const } : {}),
      ...(req.confirmationFull ? { peerConfirmationFull: true as const } : {}),
      ...(req.slotId === undefined ? {} : { peerSlotId: req.slotId }),
      peerAttempt: { id: req.attemptId, coordinatorMachineId: req.coordinatorMachineId, leaseEpoch: req.leaseEpoch },
      ...(req.stackPin ? { stack: { basePr: req.stackPin.basePr, baseHeadSha: req.stackPin.baseHeadSha, observedMainSha: req.stackPin.observedMainSha, ...(req.stackPin.train ? { train: req.stackPin.train } : {}) } } : {}),
      ...(req.preflightRediscoverable === true ? { preflightRediscoverable: true } : {}),
      ...(trial ? { smallPeerTrial: trial } : {}),
      ...(req.isolation ? { peerIsolation: req.isolation } : {}),
      ...(req.kind === 'main' && req.fileCounts === true ? { peerFileCounts: true as const } : {}),
      ...(req.likelyFailing ? { peerLikelyFailing: req.likelyFailing } : {}),
      ...(req.firstPartGroup ? { peerFirstPartGroup: req.firstPartGroup } : {}),
      // CMT-2085 D1: the parser already refused a scale outside [1, 2] and any scale other than 1 for main kinds.
      ...(isValidDeadlineScale(req.deadlineScale) && req.deadlineScale > 1 ? { peerDeadlineScale: req.deadlineScale } : {}),
    };
    if (req.slotId !== undefined) {
      if (available == null || !Number.isSafeInteger(available) || available < 0
        || performance.now() - sampleStart > 2000) {
        this.audit({ event: 'peer-slot-memory-unreadable', slotId: req.slotId, attemptId: req.attemptId });
        return refuse('peer-busy');
      }
      const reflected = hasLease && sibling && this.flights().includes(sibling) && !sibling.cancelled
        && this.seams.foreignSuiteHolders().some(h => h.pid === sibling.pgid);
      const required = pairMemoryFloor(reflected ? baseline?.bytes : undefined, available);
      this.audit({ event: 'peer-slot-memory', slotId: req.slotId, attemptId: req.attemptId,
        available, required, reflected: !!reflected, enough: available >= required });
      if (available < required) return refuse('peer-busy');
      this.slotSamples.set(entry, { start: sampleStart, bytes: available, first: !sibling && !this.flights().length });
    }
    if (trial) {
      try { bindTrial(this.cfg.stateDir, req, this.cfg.machineId); }
      catch (err) { this.audit({event:'small-peer-binding-failed', detail:String(err)}); return refuse('state-unwritable'); }
    }
    this.peerState[slot] = { ...binding, attemptId: req.attemptId, pr: req.pr, headSha: req.headSha, state: 'running', acceptedAt: this.now(), requestDigest: requestDigest(req),
      ...(entry.peerDeadlineScale !== undefined ? { deadlineScale: entry.peerDeadlineScale } : {}) };
    if (!this.persistPeerState()) {
      // Without the durable record a restart could not tombstone this attempt: never start it.
      this.peerState[slot] = null;
      return refuse('state-unwritable');
    }
    this.audit({ event: 'peer-run-accepted', ...binding, attemptId: req.attemptId, pr: req.pr, headSha: req.headSha, baseSha: req.baseSha, coordinator: req.coordinatorMachineId });
    try {
      this.start(entry);
    } catch (e) {
      const active = this.flights().find(f => f.entry === entry);
      if (active) {
        // The child exists: keep its durable intent and exit handler until it dies.
        // Clearing either here would leave an untracked verifier running.
        this.audit({ event: 'peer-run-setup-failed-after-spawn', attemptId: req.attemptId, pr: req.pr, detail: e instanceof Error ? e.message : String(e) });
        this.cancelInFlight('peer-run-setup-failed', {}, active);
        return accepted;
      }
      // A setup failure before the child exists (runs dir, input file, in-flight intent): the
      // attempt ends now with an error record instead of looking busy until the run bound.
      this.clearInFlight(req.slotId);
      this.audit({ event: 'peer-run-setup-failed', attemptId: req.attemptId, pr: req.pr, detail: e instanceof Error ? e.message : String(e) });
      this.finishPeerAttempt({ entry, cancelled: false }, { kind: 'crash' });
    }
    return accepted;
  }

  /**
   * Peer side: does `main` contain `sha`? True when it is main's head as read now, one of the
   * few commits directly under it (a release commit sits on top of the verified head), or an
   * ancestor in this machine's clone. Null when main cannot be read.
   */
  private async mainContains(sha: string): Promise<boolean | null> {
    const head = this.seams.baseHead ? await this.seams.baseHead('main').catch(() => null) : null;
    if (!head || !isValidSha(head)) return null;
    if (head === sha) return true;
    let cur = head;
    for (let n = 0; n < 2 && this.seams.commitInfo; n++) { // bounded: the coordinator's request waits seconds, not minutes
      const info = await this.seams.commitInfo(cur).catch(() => null);
      const parent = info?.parents[0];
      if (!parent) break;
      if (parent === sha) return true;
      cur = parent;
    }
    const anc = this.seams.isAncestor ? await this.seams.isAncestor(sha, head).catch(() => null) : null;
    return anc === true;
  }

  // ── Peer drain (docs/specs/local-verify-peer-drain.md) ──
  /** The current drain episode, kept in memory only (never written back into the drain record). */
  private drainEpisode: { setAt: string | null; refused: number; heldAttempts: string[]; auditedKinds: Set<string> } | null = null;
  /** The lapse already audited for this record (one `peer-drain-lapsed` line per record). */
  private drainLapseAudited: string | null = null;

  /** The drain record as of now, read from disk (no cache: a write is seen by the very next decision). */
  peerDrainView(): PeerDrainView | null {
    const read = readPeerDrain(this.cfg.stateDir, this.now());
    if (!read.view && read.lapsedAt && this.drainLapseAudited !== read.lapsedAt) {
      this.drainLapseAudited = read.lapsedAt;
      this.endDrainEpisode('lapsed');
      this.audit({ event: 'peer-drain-lapsed', lapsedAt: read.lapsedAt });
    }
    if (read.view && (!this.drainEpisode || this.drainEpisode.setAt !== read.view.setAt)) {
      // A drain set again over an existing one (to extend it) closes the old episode with its counters first.
      if (this.drainEpisode) this.endDrainEpisode('replaced');
      this.drainEpisode = { setAt: read.view.setAt, refused: 0, heldAttempts: this.peerRuns().map(r => r.attemptId), auditedKinds: new Set() };
    }
    return read.view;
  }

  peerDraining(): boolean { return this.peerDrainView() !== null; }

  private noteDrainRefusal(kind: 'peer-run' | 'peer-diagnose' | 'helper-slice', attemptId: string | null): void {
    // Every refusal is counted; only the first of each kind per episode is written to the log (a coordinator
    // working from a stale status can retry every tick). The total goes out in peer-drain-ended.
    if (this.drainEpisode) {
      this.drainEpisode.refused++;
      if (this.drainEpisode.auditedKinds.has(kind)) return;
      this.drainEpisode.auditedKinds.add(kind);
    }
    this.audit({ event: 'peer-drain-refused', kind, ...(attemptId ? { attemptId } : {}) });
  }

  /** How the run held when the drain began ended up: finished, cancelled, still running, or none. */
  private heldRunOutcome(attemptId: string | null): 'none' | 'finished' | 'cancelled' | 'running' {
    if (!attemptId) return 'none';
    if (this.peerRuns().some(r => r.attemptId === attemptId)) return 'running';
    if (this.peerState.tombstones[attemptId] !== undefined) return 'cancelled';
    if (this.peerState.results.some((r) => r.attemptId === attemptId)) return 'finished';
    return 'none';
  }

  private endDrainEpisode(how: 'lifted' | 'lapsed' | 'replaced'): void {
    const ep = this.drainEpisode;
    if (!ep) return;
    this.drainEpisode = null;
    const durationMs = ep.setAt ? Math.max(0, this.now() - Date.parse(ep.setAt)) : null;
    this.audit({ event: 'peer-drain-ended', how, durationMs, refusedWhileDraining: ep.refused, heldRunOutcome: this.heldRunOutcome(ep.heldAttempts[0] ?? null),
      heldRuns: ep.heldAttempts.map(attemptId => ({ attemptId, outcome: this.heldRunOutcome(attemptId) })) });
  }

  /** The state directory the drain record lives under (the route writes it; the service reads it). */
  stateDirForDrain(): string { return this.cfg.stateDir; }
  /** The drain route's audit lines go to the same Local Verify log. */
  auditDrain(event: Record<string, unknown>): void { this.audit(event); }

  /** Called by the drain route after a lift, so the episode's counters are written once. */
  notePeerDrainLifted(): void { this.endDrainEpisode('lifted'); }

  /**
   * What the drain route and the owner need: the drain, the run this machine holds, and everything
   * else that is using the machine. The window is open when `draining` is set, `holdsRun` is null and
   * `localBusy` is false (docs/specs/local-verify-peer-drain.md D3).
   */
  peerDrainStatus(): { slots?: PeerStatus['slots']; draining: PeerDrainView | null; holdsRun: { attemptId: string; pr: number } | null; localBusy: boolean; busyReasons: string[]; isLeaseHolder: boolean; episode: { refusedWhileDraining: number } | null } {
    const cur = this.peerRuns()[0];
    const reasons: string[] = [];
    if (this.peerRecoveryBlocked || this.blockedBy) reasons.push('recovery');
    if (this.flights().length) reasons.push('local-suite-run');
    if (this.starting) reasons.push('starting-run');
    if (this.seams.foreignSuiteHolders().length > 0) reasons.push('foreign-suite-holder');
    if (this.notePause()) reasons.push('restart-pause');
    if (this.failedFileDiagnosisPeer?.busy()) reasons.push('diagnosis-run');
    const draining = this.peerDrainView();
    const lease = this.leaseState();
    return {
      draining,
      ...this.slotSnapshot(draining !== null),
      holdsRun: cur && cur.state === 'running' ? { attemptId: cur.attemptId, pr: cur.pr } : null,
      localBusy: reasons.length > 0,
      busyReasons: reasons,
      isLeaseHolder: !!this.leaseView && lease.holds,
      episode: this.drainEpisode ? { refusedWhileDraining: this.drainEpisode.refused } : null,
    };
  }

  private slotSnapshot(draining: boolean): Pick<PeerStatus, 'slots'> {
    if (this.cfg.peerSlots !== 2 || this.managesSmallPeer(this.smallPeerPolicy(this.cfg.machineId))) return {};
    const paused = draining || this.stopped || this.notePause() || !this.peerRoleOn() || (!!this.leaseView && this.leaseState().holds);
    return { slots: ([0, 1] as const).map(slotId => {
      const r = this.peerState[slotId === 1 ? 'second' : 'current'];
      const f = slotId === 1 ? this.secondFlight : this.inFlight;
      return {
        slotId, busy: paused || this.peerSlotBusy(slotId),
        // A sibling can consume spare capacity after this attempt has exited.
        ...(!f && r?.state !== 'running' && !this.peerRecoveryBlocked && !this.blockedBy
          && !this.reapingSlots && !this.restoring && !this.starting ? { vacant: true as const } : {}),
        inFlight: r?.state === 'running' ? { attemptId: r.attemptId, pr: r.pr } : null,
        ...(draining || f?.cancelled ? { draining: true as const } : {}),
      };
    }) };
  }

  /** Peer side: `GET /local-verify/peer-status`. */
  peerStatus(): PeerStatus & { enabled: boolean } {
    const cur = this.peerRuns()[0];
    // One read of the drain record per status, so slotBusy and the draining field always agree.
    const drain = this.peerDrainView();
    const trial = this.smallPeerPolicy(this.cfg.machineId);
    const slotBusy = this.peerSlotBusy() || this.notePause() || drain !== null;
    // An empty best-effort holder list does not establish exclusive access.
    // Older workers omit this evidence and remain ordinary dispatch targets.
    const vacant = !slotBusy && this.cfg.peerSlots !== 2 && !trial && !this.restoring
      && this.seams.orderedSlotVacant?.() === true;
    return {
      ...(vacant ? {suiteVacant:true as const} : {}),
      ...(this.managesSmallPeer(trial) && trial && this.trialPolicyCurrent(trial) ? { smallPeerTrial: trial } : {}),
      enabled: this.peerRoleOn(),
      inFlight: cur && cur.state === 'running' ? { attemptId: cur.attemptId, pr: cur.pr } : null,
      verifierVersion: this.cfg.verifierVersion,
      policyHash: this.policyHash,
      slotBusy,
      ...this.slotSnapshot(drain !== null),
      ...(drain ? { draining: drain } : {}),
      ...(this.peerSignerKeyHash() ? { signerKeyHash: this.peerSignerKeyHash()! } : {}),
      // Borrowed helpers: this machine's helper events, its helpers and whether it wants the baseline results (absent with no helper).
      ...(this.borrowedCall('peer-status', (s) => s.peerStatusExtras(), {}) as Pick<PeerStatus, 'helperEvents' | 'wantsBaseline' | 'helpers'>),
    };
  }

  trialLease(attemptId: string, coordinator: string, epoch: number, nonce?: string): string | null {
    const f = this.inFlight;
    const policy = f?.entry.smallPeerTrial;
    const lease = this.leaseState();
    const now = performance.now();
    if (!f?.trialHandle || !policy || f.entry.peerAttempt?.id !== attemptId || f.cancelled || this.stopped
      || lease.holds || lease.epoch !== epoch || lease.holder !== coordinator || !this.trialPolicyCurrent(policy)
      || now >= (f.trialExpiresAt ?? 0)) return null;
    if (nonce !== undefined) {
      const challenge = f.trialLease;
      if (!challenge || challenge.nonce !== nonce || now >= challenge.issuedAt + 10_000) return null;
      delete f.trialLease;
      f.trialExpiresAt = challenge.issuedAt + 10_000;
      // Host-monotonic uptime remains comparable across the local IPC boundary, even when delivery is delayed.
      f.trialHandle.renewTrial?.(Number(process.hrtime.bigint() / 1000000n) + f.trialExpiresAt - now);
      return nonce;
    }
    f.trialLease = { nonce: crypto.randomBytes(16).toString('hex'), issuedAt: now };
    return f.trialLease.nonce;
  }

  private startTrialRenewal(peer: PeerTarget, entry: QueueEntry, m: RemoteMarker, trial: SmallPeerTrialPolicy, epoch: number | null): void {
    const client = this.peerClient;
    if (!client?.trialLease || epoch === null) return;
    const valid = () => {
      const l = this.leaseState();
      return !this.stopped && this.queue.includes(entry) && entry.remote === m && l.holds && l.epoch === epoch
        && JSON.stringify(this.smallPeerPolicy(peer.machineId)) === JSON.stringify(trial);
    };
    const tick = async () => {
      if (!valid()) return;
      const req = { attemptId: m.attemptId, coordinatorMachineId: this.cfg.machineId, leaseEpoch: epoch };
      try {
        const nonce = await client.trialLease!(peer, req);
        if (nonce && valid()) await client.trialLease!(peer, { ...req, nonce });
      } catch (e) { this.audit({ event: 'small-peer-renewal-unavailable', pr: entry.pr, detail: String(e) }); }
      if (valid()) setTimeout(() => void tick(), 3000).unref();
    };
    void tick();
  }

  private peerSignerKeyHash(): string | null {
    try { return this.peerSigner ? this.peerSigner.signerKeyHash() : null; } catch { return null; } // @silent-fallback-ok — the hint is optional; a missing one only skips the coordinator's pre-check
  }

  trialReceiptsFor(coordinator: string, attemptIds: string[]): TrialPacket[] {
    return this.peerSigner ? pendingTrialPackets(this.cfg.stateDir, coordinator, this.peerSigner, attemptIds) : [];
  }

  acknowledgeTrialReceipt(ack: TrialAck): boolean {
    return !!this.peerKeyLookupFactory && acknowledgeTrial(this.cfg.stateDir, ack, this.now(), this.peerKeyLookupFactory());
  }

  private trialReceiptPollAt = 0;
  private async recoverTrialReceipts(): Promise<void> {
    const client = this.peerClient;
    if (!client?.trialReceipts || !client.acknowledgeTrial || !this.peerSigner || !this.peerKeyLookupFactory || !this.leaseState().holds) return;
    if (this.now() - this.trialReceiptPollAt < PEER_LIMITS.pollMs) return;
    this.trialReceiptPollAt = this.now();
    const pending = pendingTrialBindings(this.cfg.stateDir);
    if (pending.length === 0) return;
    for (const peer of this.configuredPeers()) {
      const outstanding = pending.filter(b => b.peer === peer.machineId && b.coordinator === this.cfg.machineId);
      if (outstanding.length === 0) continue;
      // Retry a committed receipt's acknowledgement even if the previous POST reached
      // the peer and its response was lost. Its outbox may already be clear.
      const saved = outstanding.flatMap(b => receivedTrial(this.cfg.stateDir, b.attemptId) ?? []);
      const packets: TrialPacket[] = [];
      const outstandingIds = outstanding.map(b => b.attemptId);
      for (let i = 0; i < outstandingIds.length; i += 8) {
        if (!this.leaseState().holds) return;
        packets.push(...await client.trialReceipts(peer, this.cfg.machineId, outstandingIds.slice(i, i + 8)));
      }
      const byAttempt = new Map([...saved, ...packets].map(p => [p?.binding?.attemptId, p]));
      for (const packet of byAttempt.values()) {
        if (!this.leaseState().holds) return;
        try {
          const {ack, fresh} = importTrialPacket(this.cfg.stateDir, packet, peer.machineId, this.now(), this.peerKeyLookupFactory(), this.peerSigner);
          if (fresh) this.audit({event:'small-peer-receipt-imported', ...packet.binding, receipt:packet.receipt});
          if (await client.acknowledgeTrial(peer, ack)) finishDelivery(this.cfg.stateDir, ack.attemptId);
        } catch (err) {
          this.audit({event:'small-peer-receipt-refused', peer:peer.machineId, detail:String(err)});
        }
      }
    }
  }

  /** Peer side: `GET /local-verify/peer-result`. */
  peerResult(attemptId: string, slotId?: 0 | 1): PeerResult {
    const cur = this.peerState[slotId === 1 ? 'second' : 'current'];
    if (cur && cur.attemptId === attemptId && cur.slotId === slotId && this.peerState.tombstones[attemptId] === undefined) {
      if (cur.state === 'done' && cur.record) return this.signedPeerAnswer(cur.record, cur.run, cur.requestDigest, slotId);
      // docs/specs/local-verify-peer-works-through-restart.md E: with the setting on, a running answer
      // carries the run's progress (null when unreadable) so the coordinator can tell hung from slow.
      return { state: 'running', ...(slotId === undefined ? {} : { slotId }),
        ...(this.peerWorksThroughRestartOn() ? { progress: this.peerProgress(cur.attemptId) } : {}) };
    }
    const done = this.peerState.results.find((r) => r.attemptId === attemptId);
    return done && done.slotId === slotId ? this.signedPeerAnswer(done.record, done.run, done.requestDigest, slotId) : { state: 'unknown' };
  }

  /**
   * A finished peer answer, signed with this machine's key over the request it ran and the result
   * (SEC-113 D1). With no signer or no stored request digest the answer goes out unsigned, and the
   * coordinator refuses it (`unsigned`) and runs the verify itself.
   */
  private signedPeerAnswer(record: LocalVerifyRecord, run: PeerMainRun | undefined, digest: string | undefined, slotId?: 0 | 1): PeerResult {
    const body = { record, ...(slotId === undefined ? {} : { slotId }), ...(run ? { run } : {}) };
    if (!this.peerSigner || !digest) return { state: 'done', ...body };
    try {
      return { state: 'done', ...body, requestDigest: digest, sig: signPeerResult(this.peerSigner, { ...body, requestDigest: digest }) };
    } catch (e) {
      this.audit({ event: 'peer-result-sign-failed', detail: e instanceof Error ? e.message : String(e) });
      return { state: 'done', ...body }; // @silent-fallback-ok — audited above; an unsigned answer is refused by the coordinator, which then runs the verify itself
    }
  }

  /** Peer side: `POST /local-verify/peer-cancel`. Tombstones the id; cancels it if it is running. */
  peerCancel(attemptId: string, slotId?: 0 | 1): { cancelled: boolean } {
    const owner = [this.peerState.current, this.peerState.second, ...this.peerState.results].find(r => r?.attemptId === attemptId);
    if (owner && owner.slotId !== slotId) return { cancelled: false };
    const f = this.flights().find(x => x.entry.peerAttempt?.id === attemptId);
    if (f && f.entry.peerSlotId !== slotId) return { cancelled: false };
    // A cancellation can overtake dispatch or arrive during the PR read. Without
    // a known owner it cannot retire that ID for any other slot or legacy work.
    const key = owner || f ? attemptId : this.pendingCancelKey(attemptId, slotId);
    this.peerState.tombstones[key] = this.now();
    const running = !!f;
    if (slotId === undefined && this.peerState.current?.attemptId === attemptId && this.peerState.current.state === 'running') {
      this.peerState.current = null;
    }
    if (!this.persistPeerState()) this.peerRecoveryBlocked = true;
    if (f) this.cancelInFlight('peer-cancel', {}, f);
    this.audit({ event: 'peer-attempt-cancelled', attemptId, slotId, pending: !owner && !f, wasRunning: running });
    return { cancelled: !!running };
  }

  /**
   * Peer side, every tick: a running peer attempt is cancelled (tombstoned) when it outlives
   * PEER_LIMITS.maxRunMs, when the peer role is switched off, or when this machine has become the
   * lease holder (peer attempts are never promoted into a coordinator's own authority).
   */
  private checkPeerAttempt(): void {
    for (const cur of this.peerRuns()) {
      if (this.peerState.tombstones[cur.attemptId] === undefined) this.checkRunningPeer(cur);
    }
  }

  private checkRunningPeer(cur: NonNullable<PeerAttemptState['current']>): void {
    const lease = this.leaseState();
    const age = this.now() - cur.acceptedAt;
    // docs/specs/local-verify-peer-works-through-restart.md E: with the setting on, progress is read every
    // tick (so a finished file is dated within a tick) and the run bound is a review point, not a kill.
    const on = this.peerWorksThroughRestartOn();
    const progress = on ? this.peerProgress(cur.attemptId) : null;
    const ends = () => {
      if (!on) return true;
      const childGone = !this.flights().some(f => f.entry.peerAttempt?.id === cur.attemptId) && this.starting?.peerAttempt?.id !== cur.attemptId;
      const j = judgePeerAttempt({ ageMs: age, progress, startedAt: cur.acceptedAt, now: this.now(), childGone, laneDeadlines: LOCAL_VERIFY_DEADLINES.lanes });
      if (this.judgedVerdicts.get(cur.attemptId) !== j.verdict) this.audit({ event: 'peer-attempt-judged', side: 'peer', attemptId: cur.attemptId, verdict: j.verdict, finishedFiles: j.finishedFiles, lastFinishedAgoMs: j.lastFinishedAgoMs, stallMs: j.stallMs, ...(childGone ? { childGone: true } : {}) });
      this.judgedVerdicts.set(cur.attemptId, j.verdict);
      return j.verdict !== 'progressing';
    };
    // CMT-2085 D1: a scaled attempt never enters the progress judge; its scaled run bound is its single deadline.
    const why = age > remoteRunBoundMs(cur) && (carrierScale(cur) > 1 || ends()) ? 'run-bound'
      : !this.peerRoleOn() ? 'peer-disabled'
        : this.leaseView && lease.holds ? 'became-lease-holder' : null;
    if (!why) return;
    this.audit({ event: 'peer-attempt-self-cancelled', attemptId: cur.attemptId, pr: cur.pr, reason: why });
    this.peerCancel(cur.attemptId, cur.slotId);
  }

  /**
   * Peer side, spec E: the current attempt's progress from the run's per-lane `*.progress.json` files
   * (each read only when within PROGRESS_MAX_BYTES), with each running file's recorded duration on this
   * machine and this run's measured slowdown. null when the run child is not running or nothing is readable.
   */
  private peerProgress(attemptId: string): PeerProgress | null {
    const f = this.flights().find(x => x.entry.peerAttempt?.id === attemptId);
    if (!f || f.cancelled) return null;
    const p = verifyPaths(this.cfg.agentHome, f.entry.headSha, f.entry.peerSlotId === undefined ? undefined : { attemptId });
    let t = this.peerProgressTracks.get(attemptId);
    if (!t || t.attemptId !== attemptId) {
      t = { attemptId, finishedFiles: 0, lastFinishedAt: null, seen: new Map(), ratios: [], durations: this.readFileDurations(p.durationsPath) };
      this.peerProgressTracks.set(attemptId, t);
    }
    let names: string[];
    try { names = fs.readdirSync(p.reportsDir).filter((n) => n.endsWith('.progress.json')).sort().slice(0, 20); } catch { return null; } // @silent-fallback-ok: no reports yet reads as unmeasurable
    const now = this.now();
    let finished = 0;
    let anyRead = false;
    const running: PeerProgress['running'] = [];
    for (const n of names) {
      const file = path.join(p.reportsDir, n);
      let text: string;
      try {
        if (fs.statSync(file).size > PROGRESS_MAX_BYTES) continue;
        text = fs.readFileSync(file, 'utf-8');
      } catch { continue; } // @silent-fallback-ok: an unreadable lane snapshot is left out
      const pr = readProgress(text, p.runDir, now);
      if (!pr) continue;
      anyRead = true;
      finished += pr.finishedFiles;
      const lane = laneOfKey(n.slice(0, -'.progress.json'.length));
      for (const r of pr.running) {
        const rec = t.durations[r.file];
        running.push({ file: r.file, seconds: r.seconds, lane, recordedMs: typeof rec === 'number' && Number.isFinite(rec) && rec >= 0 ? rec : null });
      }
    }
    if (!anyRead) return null;
    if (finished > t.finishedFiles) { t.finishedFiles = finished; t.lastFinishedAt = now; }
    // A file that left the running list finished (the list is oldest first, so only a finish removes one).
    const still = new Set(running.map((r) => r.file));
    for (const [file, seen] of t.seen) {
      if (still.has(file)) continue;
      t.seen.delete(file);
      const rec = t.durations[file];
      if (typeof rec === 'number' && rec > 0) t.ratios = [...t.ratios, (now - seen.startedAt) / rec].slice(-200);
    }
    for (const r of running) if (!t.seen.has(r.file)) t.seen.set(r.file, { startedAt: now - r.seconds * 1000, lane: r.lane });
    return { finishedFiles: finished, lastFinishedAt: t.lastFinishedAt, running: running.slice(0, 40), slowdown: runSlowdown(t.ratios) };
  }

  /** This machine's recorded per-file durations (ignored unread above DURATIONS_MAX_BYTES; unreadable ⇒ none). */
  private readFileDurations(file: string): Record<string, number> {
    try {
      if (fs.statSync(file).size > DURATIONS_MAX_BYTES) return {};
      const o = JSON.parse(fs.readFileSync(file, 'utf-8')) as unknown;
      return o && typeof o === 'object' && !Array.isArray(o) ? o as Record<string, number> : {};
    } catch { return {}; } // @silent-fallback-ok: no history means every running file uses its lane's hang deadline
  }

  /** Peer side: a peer run ended. Its record is kept for the coordinator, never put in this machine's index. */
  private finishPeerAttempt(f: Pick<InFlight, 'entry' | 'cancelled' | 'runInput'> & { token?: string }, result: VerifyRunResult | null | { kind: 'crash' | 'invalid' } | unknown): void {
    const id = f.entry.peerAttempt!.id;
    const slot = f.entry.peerSlotId === 1 ? 'second' : 'current';
    const cur = this.peerState[slot];
    this.peerProgressTracks.delete(id);
    if (f.cancelled || this.peerState.tombstones[id] !== undefined || !cur || cur.attemptId !== id) {
      this.peerState.tombstones[id] = this.peerState.tombstones[id] ?? this.now();
      if (cur && cur.attemptId === id) this.peerState[slot] = null;
      this.persistPeerState();
      this.audit({ event: 'peer-attempt-dropped', attemptId: id, pr: f.entry.pr });
      return;
    }
    const r = result as { kind?: string; record?: LocalVerifyRecord } | null;
    let record: LocalVerifyRecord;
    if (r && r.kind === 'record' && r.record && validateRecord(r.record).ok) {
      record = r.record;
    } else {
      // Anything else (crash, invalid record, a capacity requeue, a verifier mismatch) is an
      // infrastructure error for this attempt: the coordinator counts it and runs the PR again.
      record = { ...this.syntheticError(f.entry, r && typeof r.kind === 'string' ? `peer-${r.kind}` : 'peer-crash'), attempt: f.entry.peerAttempt,
        // CMT-2085 D1: the same derivation the orchestrator writes, from the input this attempt ran with.
        ...(f.entry.peerDeadlineScale !== undefined && isValidDeadlineScale(f.entry.peerDeadlineScale) && f.entry.peerDeadlineScale > 1
          ? { effectiveLimits: { scale: f.entry.peerDeadlineScale, deadlines: scaledPeerLimits(f.entry.peerDeadlineScale).deadlines } } : {}) };
      // Only this made-up record takes the evidence known at the start. A real record that came
      // back without the field stays without it, so it reads as unknown, never as "no first parts".
      if (record.kind !== 'main' && f.runInput?.firstPartEvidence) record.firstPart = f.runInput.firstPartEvidence;
    }
    if (f.entry.smallPeerTrial) {
      try {
        const receipt = localTrialReceipt(this.cfg.stateDir, id);
        if (receipt) record.smallPeerReceipt = receipt;
      } catch (err) {
        this.audit({event:'small-peer-receipt-refused', attemptId:id, detail:String(err)});
      }
    }
    this.noteFirstPart(f, { ...(r ?? {}), kind: 'record', record });
    // A red `main` run also hands over which files failed: the record itself may not carry them.
    // A green one the coordinator asked per-file counts of hands those over (and nothing else).
    const mainRun = record.kind === 'main' && r && r.kind === 'record'
      ? record.outcome === 'failure' ? parsePeerMainRun({ reasons: (r as { reasons?: unknown }).reasons, failures: (r as { failures?: unknown }).failures })
        : record.outcome === 'success' && f.entry.peerFileCounts ? parsePeerMainRun({ fileCounts: (r as { fileCounts?: unknown }).fileCounts }) : undefined
      // A red PR run hands over the same reasons and each failed file's first error, masked: before,
      // they stayed in this machine's audit log only, and the coordinator's record named no error.
      : record.outcome === 'failure' && r && r.kind === 'record' ? maskedPeerPrRun(r as { reasons?: unknown; failures?: unknown }) : undefined;
    cur.state = 'done';
    cur.record = record;
    if (mainRun) cur.run = mainRun;
    // Per-file counts are about 1 MB: only the newest finished attempt keeps them (a late poll of an older one gets the record without them).
    const older = this.peerState.results.filter((x) => x.attemptId !== id).map((x) => {
      if (!x.run?.fileCounts || x.slotId !== cur.slotId) return x;
      const { fileCounts: _dropped, ...rest } = x.run;
      void _dropped;
      const { run: _run, ...without } = x;
      void _run;
      return rest.reasons.length > 0 || rest.failures.length > 0 ? { ...x, run: rest } : without;
    });
    this.peerState.results = [...older, { ...(cur.slotId === undefined ? {} : { slotId: cur.slotId }), attemptId: id, record, ...(mainRun ? { run: mainRun } : {}), ...(cur.requestDigest ? { requestDigest: cur.requestDigest } : {}) }].slice(-PEER_RESULTS_KEPT);
    if (this.persistPeerState()) this.noteNamedFlakes(record);
    else if (cur.slotId !== undefined) {
      this.peerRecoveryBlocked = true;
      this.peerState[slot] = null;
      this.peerState.results = this.peerState.results.filter(x => x.attemptId !== id);
      return;
    }
    this.audit({ event: 'peer-attempt-done', attemptId: id, pr: record.pr, outcome: record.outcome });
    // Why it went red, in THIS machine's audit log. The coordinator imports only the record, so
    // until now a peer failure named no file on either machine: "unit 65,816 passed / 0 failed,
    // failure" could not be told apart from a real fault (2026-11-13: PRs 3139, 3096, 3133).
    if (record.outcome !== 'success' || record.flakyRetried) {
      const run = r && r.kind === 'record' ? r as { reasons?: string[]; failures?: FailureDetail[]; isolationRefusals?: IsolationRefusals } : undefined;
      this.audit({ event: 'run-detail', source: 'peer-run', attemptId: id, ...runDetail(record, { ...run, ...(f.token ? { runLog: `${f.token}.log` } : {}) }) });
    }
  }

  /** Coordinator: after any pump, try to hand one more entry to an idle peer (never blocks the pump). */
  private localEvidence(r:PairReservation):boolean {
    const o=this.pairs.outcome(r);
    try {
      return r.child.kind==='local' && r.child.machineId===this.cfg.machineId
        && !!o.localExit && !!this.peerKeyLookupFactory
        && verifyLocalExit(this.peerKeyLookupFactory(),r,o.localExit,this.now(),o.child)
        && (!o.child || (!!o.localReceipt && verifyLocalReceipt(this.peerKeyLookupFactory(),r,o.localReceipt,this.now(),o.child)));
    } catch { return false; } // @silent-fallback-ok: unknown key or malformed evidence withholds local credit
  }

  private localLeader(p:PairPermission):PeerTarget|undefined {
    if (!this.pairs.localHelper || p.orderedPeerId!==this.cfg.machineId || p.machineId===this.cfg.machineId) return;
    const targets=this.configuredPeers().filter(t=>t.machineId===p.machineId);
    if (targets.length!==1 || (this.seams.orderedTrial?.activationId!==undefined && targets[0].slots!==undefined) || carrierScale(targets[0])!==1
        || this.smallPeerPolicy(p.machineId) || this.trust().arbitration?.peer===p.machineId) return;
    return targets[0];
  }

  /** A peer green, release alias or inherited equal-tree credit cannot
   * establish the local worker's independent starting point. */
  private localMainAllowsOpening(): boolean {
    const head = this.mainObs.head;
    const health = this.health.snapshot();
    const now = this.now();
    if (!head || health.state !== 'healthy' || health.redHead !== null || health.lastGreenHead !== head
        || this.mainObs.oldestUnverifiedAt !== null || this.health.unverifiedAge().unknownSince !== null
        || this.mainOnPeersOn() || this.mainBaselineRequired() || this.equalTreeMainCredits !== 0
        || this.queue.some(e => e.kind === 'main') || this.remoteMain() || this.mainConfirmationHead()) return false;
    return !!matchingLocalMainReceipt(this.trust(), { head, machineId: this.cfg.machineId,
      verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash, nodeVersion: this.cfg.nodeVersion, now },
      this.leaseState());
  }

  private localHelperOwesMain(): boolean {
    const row = this.pairs.latest;
    if (!row || row.child.kind !== 'local') return false;
    const o = this.pairs.outcome(row);
    if (!o.sendArmed || o.childNotSent) return false;
    return !o.localExit || this.localMainBaselineAt === null || this.localMainBaselineAt <= o.localExit.exitedAt;
  }

  private localOpening(p:PairPermission,e?:QueueEntry):boolean {
    try {
      return !!this.localLeader(p) && this.localMainAllowsOpening() && !this.stopped && !this.restoring && !this.cfg.peerOnly
        && !this.secondFlight && !this.inFlight && (!this.starting || this.starting===e)
        && !this.queue.some(q=>q.kind==='main') && !this.blockedBy && !this.peerRecoveryBlocked
        && !this.reapingSlots && !this.notePause() && !this.verifierHold && !this.mergeHold
        && !this.selfMemory() && !this.failedFileDiagnosisPeer?.busy()
        && this.seams.orderedSlotVacant?.()===true && !this.seams.foreignSuiteHolders().length && !this.verifierChangedOnDisk()
        && (!e || (this.localDiskAllows(e) && !this.plannedGapHolds(e,this.cfg.machineId)))
        && this.peerSigner?.machineId()===this.cfg.machineId
        && this.peerPinned(this.cfg.machineId,this.peerSigner.signerKeyHash());
    } catch { return false; } // @silent-fallback-ok: unavailable capacity or identity leaves the leader ordinary
  }

  private localWorkerReady(p:PairPermission,status:PeerStatus|null,a?:RemoteMarker):boolean {
    const target=this.localLeader(p);
    return !!target && (!a || this.samePeer(a,target)) && orderedWorkerReady(status,p,a,target.slots===undefined)
      && this.peerPinned(p.machineId,status.signerKeyHash) && !!this.peerSigner
      && this.peerSigner.signerKeyHash()!==status.signerKeyHash;
  }

  private pairPermit(): PairPermission | null {
    const config = this.trainSetting();
    const placement = this.readRoutineMainDispatch();
    const l = this.leaseState();
    if (!this.pairs.active || !config || config.predict || !l.holds || l.epoch === null
      || l.holder !== this.cfg.machineId || !placement?.reserveOrdinaryForPreferredPeer
      || placement.preferredPeerMachineId !== config.machineId) return null;
    const permit=this.pairs.permit({machineId:config.machineId,coordinator:this.cfg.machineId,leaseEpoch:l.epoch,
      verifierVersion:this.cfg.verifierVersion,policyHash:this.policyHash});
    return permit && this.pairs.recheck((proof,m)=>this.peerCompletionVerified(proof,m),r=>this.localEvidence(r)) ? permit : null;
  }

  private activeOrdered():PairReservation|undefined {
    const row=this.pairs.latest;
    return row?.orderedPeerId && !this.pairs.unreadable && !this.pairs.outcome(row).disposition ? row : undefined;
  }

  /** All recorded front jobs must still verify against their own original
   * requests. A worker cannot replace one prefix member with another green. */
  private checkedFront(r:PairReservation):number {
    const o=this.pairs.outcome(r);
    const entries=[{marker:r.parent,proof:o.parentProof},...(o.fast ?? [])];
    for (let i=0;i<entries.length;i++) {
      const {marker,proof}=entries[i];
      if (!proof) return i===entries.length-1 ? i : -1;
      const record=proof.record;
      if (!this.peerCompletionVerified(proof,marker) || record.outcome!=='success'
          || record.shortRun || record.borrowed || !hasCompleteGreenGatingLanes(record)
          || record.nodeVersion!==this.cfg.nodeVersion || record.mergeTree!==r.plan.prefix[i].tree
          || record.attempt?.id!==marker.attemptId) return -1;
      const newer=this.index.get(recordKey(this.cfg.repo,record.pr,record.headSha,'main'));
      if (newer && newer.attempt?.id!==marker.attemptId) return -1;
    }
    return entries.length;
  }

  private async orderedPrefix(r:PairReservation,main:string,n:number):Promise<boolean> {
    const plan=r.plan;
    if (n<1 || n>=plan.cars.length || !this.seams.mergedPr || !this.seams.commitInfo) return false;
    const fast=this.pairs.outcome(r).fast ?? [];
    return rollingProof({...plan,cars:plan.cars.slice(0,n+1),prefix:plan.prefix.slice(0,n+1)},main,
      async(pr,head,sha)=>{
        const marker=pr===r.parent.dispatched.pr ? r.parent : fast.find(f=>f.marker.dispatched.pr===pr)?.marker;
        const info=await this.seams.commitInfo!(sha);
        if (!marker || !info?.tree || info.parents[0]!==marker.dispatched.baseSha
            || !await this.seams.mergedPr!(pr,sha,head)) return null;
        return {parentSha:info.parents[0],tree:info.tree};
      });
  }

  /** At catch-up the helper still owns its exact attempt. Any additional
   * work is an ordinary main-based job, never another train or a takeover. */
  private catchUpOwner(r:PairReservation,pending?:RemoteMarker):RemoteMarker|undefined {
    if (!r.orderedPeerId || this.activeOrdered()!==r || this.stopped || this.restoring
        || (this.inFlight && this.inFlight.entry.kind!=='main' && this.inFlight.token!==r.child.attemptId)
        || (this.starting && this.starting.kind!=='main')
        || this.notePause() || this.verifierHold || this.mergeHold
        || this.blockedBy || !this.health.isHealthy() || !this.trainLeaseMatches(r.plan)
        || this.pairs.outcome(r).childProof || !this.pairs.continuing(r)
        || this.checkedFront(r)!==r.plan.cars.length-1) return;
    const owners=this.queue.filter(e=>e.remote && e.remote!==pending);
    if (r.child.kind==='local') {
      const f=this.inFlight;
      if (!owners.length && f && f.token===r.child.attemptId && !f.settled && !f.cancelled && !f.exitObserved
        && !this.retiringStack(f.entry) && this.seams.isGroupAlive(f.pgid)===true) return r.child;
      return;
    }
    if (owners.length!==1 || this.retiringStack(owners[0])) return;
    const marker=owners[0].remote!;
    if (marker.state==='accepted' && marker.attemptId===r.child.attemptId
        && marker.machineId===r.orderedPeerId && marker.requestDigest===r.child.requestDigest
        && marker.slotId===r.child.slotId && marker.endpointDigest===r.child.endpointDigest) return marker;
  }

  // Only positive ancestry between immutable heads permits passing a
  // queued change. Scratch failure and incomplete ancestry are inconclusive.
  private readonly dependentHeads=new WeakMap<QueueEntry,{attempt:string;head:string}>();

  private confirmedDependent(e:QueueEntry,r:PairReservation):boolean {
    const d=this.dependentHeads.get(e);
    return d?.attempt===r.child.attemptId && d.head===e.headSha;
  }

  private async catchUpRelation(r:PairReservation,e:QueueEntry):Promise<'dependent'|'independent'|'unknown'> {
    if (this.confirmedDependent(e,r)) return 'dependent';
    const parent=r.child.dispatched.headSha, head=e.headSha;
    const independent=this.seams.proveIndependent && await this.proveIndependent(parent,head);
    if (independent) return e.headSha===head ? 'independent':'unknown';
    const [forward,reverse]=await Promise.all([this.ancestry(parent,head),this.ancestry(head,parent)]);
    if (head!==e.headSha || !this.queue.includes(e) || !this.catchUpOwner(r)) return 'unknown';
    if (forward || reverse) {
      this.dependentHeads.set(e,{attempt:r.child.attemptId,head});
      return 'dependent';
    }
    // Installed independence checks use complete history. A failed check
    // cannot be overruled by two negative reads from a shallow local clone.
    return !this.seams.proveIndependent && forward===false && reverse===false ? 'independent':'unknown';
  }

  private independentCandidate(e:QueueEntry, r:PairReservation):boolean {
    return !this.confirmedDependent(e,r) && ordinaryTrainEntry(e) && !this.operator.frontOrder(e.pr) && !this.operatorHeld(e.pr)
      && !this.stackDependencies.pins.has(e.pr) && !this.stackFallbackOwed.has(e.pr)
      && !r.plan.cars.some(c=>c.pr===e.pr || c.headSha===e.headSha)
      && !!this.catchUpOwner(r);
  }

  private async observeCatchUp(r:PairReservation, candidate?:QueueEntry):Promise<boolean> {
    const owner=this.catchUpOwner(r), p=this.pairs.continuing(r), client=this.peerClient;
    const peers=p && distinctWorkers(p,this.configuredPeers());
    const local=p && r.child.kind==='local' && this.localLeader(p);
    if (!owner || !p || !client || !this.seams.baseHead
        || (local ? !this.samePeer(r.parent,local)
          : !peers || !this.samePeer(r.parent,peers[0]) || !this.samePeer(owner,peers[1]))) return false;
    const start=this.now();
    const main=await this.seams.baseHead('main');
    const n=r.plan.cars.length-1;
    if (!main || await this.seams.isPrOpen(r.plan.cars[n-1].pr)!==false) return false;
    if (!await this.orderedPrefix(r,main,n)) {
      if (this.catchUpOwner(r)===owner) this.retireOrdered(r,'catch-up-prefix-invalid');
      return false;
    }
    if (candidate) {
      const view=await this.readCoordinatorPr(candidate.pr);
      if (!view || view.headRefOid!==candidate.headSha || view.baseRefName!=='main'
          || !checkEligibility(view,this.logins()).eligible || !await this.seams.isPrOpen(candidate.pr)
          || await this.catchUpRelation(r,candidate)!=='independent') return false;
      candidate.priority=prPriority(view);
    }
    if (local) {
      const [a,live]=await Promise.all([client.status(local),this.seams.baseHead('main')]);
      return client===this.peerClient && this.catchUpOwner(r)===owner && live===main && this.mainObs.head===main
        && this.now()>=start && this.now()-start<STACK_PIN_CHECK_FRESH_MS && this.localWorkerReady(p,a);
    }
    if (!peers) return false;
    const [a,b,live]=await Promise.all([client.status(peers[0]),client.status(peers[1]),this.seams.baseHead('main')]);
    return client===this.peerClient && this.catchUpOwner(r)===owner && live===main && this.mainObs.head===main
      && this.now()>=start && this.now()-start<STACK_PIN_CHECK_FRESH_MS
      && orderedWorkerReady(a,p) && orderedWorkerReady(b,{...p,machineId:owner.machineId},owner)
      && a.signerKeyHash!==b.signerKeyHash && this.peerPinned(p.machineId,a.signerKeyHash)
      && this.peerPinned(owner.machineId,b.signerKeyHash);
  }

  private fastCandidate(entry:QueueEntry):PairReservation|undefined {
    const row=this.activeOrdered();
    if (!row || !ordinaryTrainEntry(entry) || !this.trainLeaseMatches(row.plan)
        || this.operatorHeld(entry.pr) || this.operator.frontOrder(entry.pr)
        || this.plannedGapHolds(entry,row.parent.machineId) || this.notePause()
        || this.mergeHold || this.verifierHold || this.blockedBy || !this.health.isHealthy()
        || !this.pairs.continuing(row)) return;
    const o=this.pairs.outcome(row);
    const i=1+(o.fast?.length ?? 0);
    const car=row.plan.cars[i];
    if (!o.parentProof || o.fast?.some(f=>!f.proof) || i>=row.plan.cars.length-1
        || car.pr!==entry.pr || car.headSha!==entry.headSha
        || this.orderQueue([...this.queue],this.now()).find(q=>!q.kind && !q.remote)!==entry
        || this.queue.some(q=>q.remote && q.remote.attemptId!==row.child.attemptId)) return;
    return row;
  }

  private retireOrdered(r:PairReservation,reason:string):void {
    if (!this.pairs.finish(r,'fallback',reason)) return;
    const key=r.child.dispatched.pr+':'+r.child.dispatched.headSha;
    const intent=this.stackIntents.get(key);
    if (intent && intent.parentAttemptId===r.parent.attemptId) {
      intent.retirementReason='parent-attempt-mismatch';
      this.retireStackChild(intent);
    }
  }

  private async checkFastEntry(entry:QueueEntry,r:PairReservation):Promise<boolean> {
    const n=1+(this.pairs.outcome(r).fast?.length ?? 0);
    const prev=r.plan.cars[n-1];
    const main=await this.seams.baseHead?.('main');
    if (!main || await this.seams.isPrOpen(prev.pr)!==false) return false;
    const view=await this.readCoordinatorPr(entry.pr);
    if (!view || !checkEligibility(view,this.logins()).eligible || view.headRefOid!==entry.headSha
        || view.baseRefName!=='main' || !await this.seams.isPrOpen(entry.pr)
        || !await this.orderedPrefix(r,main,n) || main!==await this.seams.baseHead?.('main')
        || this.checkedFront(r)!==n) {
      if (this.activeOrdered()===r) this.retireOrdered(r,'front-prefix-invalid');
      return false;
    }
    entry.priority=prPriority(view);
    if (this.fastCandidate(entry)!==r || this.mainObs.head!==main) return false;
    entry.baseSha=main;
    entry.baseResolvedAt=this.now();
    return true;
  }

  private async checkOrderedChild(entry:QueueEntry):Promise<boolean> {
    const a=this.queue.find(q=>q.remote?.attemptId===entry.stack?.parentAttemptId);
    if (!a?.remote || !entry.stack?.train) return false;
    const permit=this.pairNext(a,entry);
    if (!permit) return false;
    const snapshot=entry.stack.train;
    const at=this.now();
    const [ready,heads,main]=await Promise.all([
      this.orderedSnapshot(permit,a.remote),
      Promise.all(snapshot.cars.map(async c=>{
        const view=await this.readCoordinatorPr(c.pr);
        const q=this.queue.find(item=>item.pr===c.pr && item.headSha===c.headSha);
        if (!view || !q || view.baseRefName!=='main' || !checkEligibility(view,this.logins()).eligible
            || view.headRefOid!==c.headSha || !await this.seams.isPrOpen(c.pr)) return false;
        q.priority=prPriority(view);
        return true;
      })),
      this.seams.baseHead?.('main'),
    ]);
    return ready && heads.every(Boolean) && main===snapshot.mainSha && this.now()>=at
      && this.now()-at<STACK_PIN_CHECK_FRESH_MS && !!this.pairNext(a,entry)
      && this.queue.includes(entry) && !!a.remote && this.isTrainPair(entry,a);
  }

  private orderedQueue(a:QueueEntry): QueueEntry[] {
    return this.orderQueue([...this.queue],this.now()).filter(q=>q!==a && !q.kind);
  }

  private orderedReady(p:PairPermission, peers:[PeerTarget,PeerTarget], sa:PeerStatus|null, sb:PeerStatus|null, a?:RemoteMarker):boolean {
    const targets=distinctWorkers(p,this.configuredPeers());
    if (!targets || !orderedWorkerReady(sa,p,a) || !orderedWorkerReady(sb,p)
      || !this.peerFitFn || sa.signerKeyHash===sb.signerKeyHash
      || !this.peerPinned(p.machineId,sa.signerKeyHash) || !this.peerPinned(peers[1].machineId,sb.signerKeyHash)
      || (a && !this.samePeer(a,peers[0]))) return false;
    return targets.every((t,i)=>{
      const h=this.peerHealth.get(t.machineId);
      if (t.url!==peers[i].url || this.smallPeerPolicy(t.machineId) || this.trust().arbitration?.peer===t.machineId
          || (h && (!peerHealthy(h,this.now()) || h.consecutiveFailures))) return false;
      if (a && i===0) return true; // A is already working. Its load is not an offer for a new task.
      try { return this.peerFitFn?.(t.machineId,t).eligible===true; }
      catch { return false; } // @silent-fallback-ok: missing fresh capacity refuses this speculative send
    });
  }

  private async orderedSnapshot(p:PairPermission,a?:RemoteMarker):Promise<boolean> {
    if (this.pairs.localHelper) {
      const target=this.localLeader(p), client=this.peerClient, at=this.now();
      if (!target || !client) return false;
      const status=await client.status(target).catch(()=>null);
      return client===this.peerClient && this.now()>=at && this.now()-at<PEER_LIMITS.statusMs
        && this.localOpening(p,this.starting ?? this.trainPlanning ?? undefined) && this.localWorkerReady(p,status,a);
    }
    const peers=distinctWorkers(p,this.configuredPeers());
    const client=this.peerClient;
    if (!peers || !client) return false;
    const at=this.now();
    const [sa,sb]=await Promise.all(peers.map(t=>client.status(t).catch(()=>null)));
    return client===this.peerClient && this.now()>=at && this.now()-at<PEER_LIMITS.statusMs
      && this.orderedReady(p,peers,sa,sb,a);
  }

  private orderedPriorities(a:QueueEntry,b:QueueEntry,p:PairPermission):boolean {
    const order=this.orderedQueue(a);
    const n=p.predecessors!;
    if (!(this.pairs.localHelper ? this.localLeader(p) : distinctWorkers(p,this.configuredPeers())) || order[n-1]!==b
      || order.slice(0,n).some(q=>this.preflightReplays?.get(replayKey({repo:this.cfg.repo,...q,policyHash:this.policyHash})))
      || order.slice(0,n-1).some((q,i)=>!ordinaryTrainEntry(q)
      || q.baseSha!==a.baseSha || q===this.dispatching || this.operatorHeld(q.pr) || this.operator.frontOrder(q.pr)
      || (q.notBefore && q.notBefore>this.now()) || this.plannedGapHolds(q,p.machineId)
      || this.stackDependencies.pins.has(q.pr) || this.stackFallbackOwed.has(q.pr)
      || (!!b.stack && (b.stack.train?.cars[i+1]?.headSha!==q.headSha || b.stack.train?.cars[i+1]?.pr!==q.pr)))) return false;
    return true;
  }

  private pairNext(a:QueueEntry,b:QueueEntry): PairPermission | null {
    const initial = a.remote && this.pairLeaders.get(a.remote);
    if (!initial || this.stopped || this.restoring || (this.starting && (!this.pairs.localHelper || this.starting!==b)) || this.inFlight || this.notePause()
        || !this.health.isHealthy() || this.mergeHold || this.verifierHold || this.blockedBy
        || this.operatorHeld(a.pr) || this.operatorHeld(b.pr) || this.operator.frontOrder(a.pr)
        || this.operator.frontOrder(b.pr) || this.plannedGapHolds(a,initial.machineId)
        || this.plannedGapHolds(b,initial.orderedPeerId ?? initial.machineId)
        || (this.pairs.ordered ? !this.orderedPriorities(a,b,initial) : this.orderedQueue(a)[0]!==b)) return null;
    const live=this.pairPermit();
    return live && live.activationId===initial.activationId && live.generation===initial.generation
      && live.machineId===initial.machineId && live.leaseEpoch===initial.leaseEpoch
      && live.orderedPeerId===initial.orderedPeerId && live.predecessors===initial.predecessors ? live : null;
  }

  /** Only an observed simultaneous vacancy can start a pair. A restored marker
   * alone has no such observation and its ordinary run stays ordinary. */
  private rememberPairLeader(e:QueueEntry,m:RemoteMarker,status:PeerStatus):void {
    if (!this.pairs.active || !ordinaryTrainEntry(e) || this.inFlight || this.starting
      || this.queue.some(q=>q.remote) || this.operator.frontOrder(e.pr) || this.notePause()
      || this.orderQueue([...this.queue],this.now()).find(q=>!q.kind)!==e
      || m.dispatched.confirmationFull || m.deadlineScale || m.trialReceiptExpected) return;
    const permission=this.pairPermit();
    if (!permission || permission.machineId!==m.machineId) return;
    if (this.pairs.localHelper) {
      if (!this.localWorkerReady(permission,status) || (m.slotId===undefined)!==(status.slots===undefined)) return;
    } else if (m.slotId===undefined || status.slots?.length!==2
      || !status.slots.every(row=>row.vacant===true && !row.busy && !row.draining && row.inFlight===null)) return;
    this.pairLeaders.set(m,permission);
  }

  private trainSetting() {
    try { return trainPolicy(this.routineMainDispatchSetting?.()); }
    catch { return null; } // @silent-fallback-ok: unreadable opt-in keeps normal placement
  }

  private deferToTrainPeer(entry: QueueEntry, now: number): boolean {
    if (!ordinaryTrainEntry(entry) || !this.health.isHealthy() || !this.peerClient) return false;
    const target = this.trainSetting()?.machineId;
    if (!target || !this.leaseState().holds) return false;
    const peer = this.configuredPeers().find(p => p.machineId === target);
    const h = this.peerHealth.get(target);
    if (!peer || !trainPeerReady(h, now, this.cfg.verifierVersion, this.policyHash)
      || !this.peerPinned(target, h?.status?.signerKeyHash) || this.smallPeerPolicy(target)
      || this.plannedGapHolds(entry, target)) return false;
    const busy = this.queue.some(q => q.remote?.machineId === target && q.remote.state === 'accepted');
    // A busy host must actually be carrying our work. An unrelated load, fence
    // or missed heartbeat must never reserve the coordinator indefinitely.
    if (!busy && h?.status?.inFlight) return false;
    if (!busy && this.peerFitFn) {
      try { if (!this.peerFitFn(target, peer).eligible) return false; }
      catch { return false; } // @silent-fallback-ok: keep local eligibility on unknown fit
    }
    if (this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, ...entry, policyHash: this.policyHash }))) return false;
    return true;
  }

  private trainPlanning: QueueEntry | null = null;
  private readonly trainTried = new WeakMap<QueueEntry, string>();

  private trainLeaseMatches(plan: TrainPlan): boolean {
    const l = this.leaseState();
    return l.holds && l.epoch === plan.leaseEpoch && l.holder === plan.leaseHolder
      && this.cfg.verifierVersion === plan.verifierVersion && this.policyHash === plan.policyHash;
  }

  /** Convert only waiting entries. Never rewrite either published head or steal
   * an attempt. A failed plan leaves both queue order and ordinary admission intact. */
  private async proveIndependent(parent: string, child: string): Promise<boolean> {
    return this.seams.proveIndependent ? this.seams.proveIndependent(parent, child).catch(() => {
      sendToDegradationReporter(this.seams.onDegradation, 'parent independence', 'retain the parent requirement');
      return false;
    })
      : await this.ancestry(parent, child) === false;
  }

  /* @self-action-controller: local-verify-train-dispatch */
  private planFollowingEntry(): void {
    const option = this.trainSetting();
    const predict = this.seams.predictTrain;
    if (!option || !(this.pairs.active ? this.pairPermit() : option.predict) || !predict || this.repairingBase.size || this.trainPlanning || this.stopped || this.restoring
      || !this.health.isHealthy() || this.mergeHold || this.verifierHold || this.blockedBy
      || this.stackIntents.size || this.stackDependencies.readOnly || this.notePause()) return;
    const a = this.queue.find(e => e.remote?.machineId === option.machineId && e.remote.state === 'accepted'
      && !e.stack && e.kind !== 'main' && e.baseRefName === 'main');
    const lease = this.leaseState();
    if (!a?.remote || a.baseSha !== this.mainObs.head || !lease.holds || lease.epoch === null
      || lease.holder !== this.cfg.machineId || !lease.holder) return;
    const attempt = a.remote.attemptId;
    const now = this.now();
    const ordered=this.pairs.ordered ? this.pairLeaders.get(a.remote) : undefined;
    const window=ordered ? rollingWindow(a.remote,this.orderedQueue(a),ordered.predecessors!) : undefined;
    if (this.pairs.ordered && !window) return;
    const b = window?.at(-1) ?? this.orderQueue(this.queue, now).find(e => ordinaryTrainEntry(e) && e.pr !== a.pr
      && e !== this.starting && e !== this.dispatching && e.headSha !== a.headSha && !this.operatorHeld(e.pr)
      && !this.stackDependencyBlocks(e.pr, e.headSha) && !this.stackDependencies.pins.has(e.pr) && !this.stackFallbackOwed.has(e.pr)
      && !(e.notBefore && e.notBefore > now) && canPlanFollowingEntry(this.trainTried.get(e), attempt)
      && !this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, ...e, policyHash: this.policyHash })));
    if (!b || (this.pairs.active && !this.pairNext(a,b))) return;
    if (ordered && (!canPlanFollowingEntry(this.trainTried.get(b),attempt) || this.stackFallbackOwed.has(b.pr)
        || this.stackDependencies.pins.has(b.pr) || b===this.dispatching || (b.notBefore && b.notBefore>now))) return;
    const group=[a,...(window ?? [b])];
    const snapshot: TrainSnapshot = { mainSha: a.baseSha, leaseEpoch: lease.epoch, leaseHolder: lease.holder,
      policyHash: this.policyHash, verifierVersion: this.cfg.verifierVersion,
      cars: group.map(({pr,headSha}) => ({pr,headSha})) };
    this.trainPlanning = b;
    this.trainTried.set(b, attempt);
    const current = () => {
      const live = this.leaseState();
      const policy = this.trainSetting();
      return !this.stopped && !this.restoring && !this.repairingBase.size && !this.verifierHold && !this.mergeHold && !this.blockedBy
        && this.health.isHealthy() && !this.notePause() && policy?.machineId === option.machineId && (this.pairs.active ? !!this.pairNext(a,b) : policy.predict)
        && this.now() - now < STACK_PIN_CHECK_FRESH_MS && this.now() >= now
        && live.holds && live.epoch === snapshot.leaseEpoch && live.holder === snapshot.leaseHolder
        && this.mainObs.head === snapshot.mainSha && a.baseSha === snapshot.mainSha
        && this.queue.includes(a) && a.remote?.attemptId === attempt && a.remote.state === 'accepted'
        && a.headSha === snapshot.cars[0].headSha && !this.operatorHeld(a.pr)
        && this.queue.includes(b) && ordinaryTrainEntry(b) && b !== this.dispatching && b !== this.starting
        && group.every((q,i)=>this.queue.includes(q) && q.headSha===snapshot.cars[i].headSha && q.pr===snapshot.cars[i].pr) && !this.operatorHeld(b.pr)
        && !this.stackDependencyBlocks(b.pr,b.headSha) && !this.stackDependencies.pins.has(b.pr)
        && !this.stackIntents.size && !this.stackFallbackOwed.has(b.pr);
    };
    const plan = async () => {
      if (ordered && (!await this.orderedSnapshot(ordered,a.remote) || !current())) {
        this.audit({event:'ordered-credit-refused',reason:this.pairs.localHelper?'local-helper-unavailable':'ordered-peer-unavailable',pr:b.pr});
        return;
      }
      // Production prediction proves independence inside the same complete scratch clone.
      if (await this.ancestry(a.headSha, b.headSha) === true || !current()) return;
      const result = await predict(snapshot, current);
      if (!result || !current() || !(ordered ? validOrdered : validPair)(result,a.pr,a.headSha,b.pr,b.headSha,snapshot.mainSha)
        || (ordered && (result.cars.length!==snapshot.cars.length || result.cars.some((c,i)=>
          c.pr!==snapshot.cars[i].pr || c.headSha!==snapshot.cars[i].headSha)))
        || !this.trainLeaseMatches(result)) return;
      const [main, parent, child, parentOpen, childOpen] = await Promise.all([
        this.seams.baseHead?.('main'), this.readCoordinatorPr(a.pr), this.readCoordinatorPr(b.pr),
        this.seams.isPrOpen(a.pr), this.seams.isPrOpen(b.pr),
      ]);
      if (!current() || main !== snapshot.mainSha || !parentOpen || !childOpen
        || parent?.headRefOid !== a.headSha || child?.headRefOid !== b.headSha
        || parent.baseRefName !== 'main' || child.baseRefName !== 'main'
        || !checkEligibility(parent, this.logins()).eligible || !checkEligibility(child, this.logins()).eligible) return;
      if (ordered && (!await this.orderedSnapshot(ordered,a.remote) || !current())) {
        this.audit({event:'ordered-credit-refused',reason:this.pairs.localHelper?'local-helper-unavailable':'ordered-peer-unavailable',pr:b.pr});
        return;
      }
      const stack: QueueStack = { parentAttemptId: attempt, basePr: a.pr, baseHeadSha: a.headSha, observedMainSha: snapshot.mainSha, train: result };
      const intent: StackIntent = { ...stack, pr: b.pr, headSha: b.headSha, at: this.now() };
      const key = b.pr + ':' + b.headSha;
      this.stackIntents.set(key, intent);
      this.stackDependencies.bind(intent, b);
      if (!this.persistStackIntents()) {
        this.stackIntents.delete(key);
        this.stackDependencies.pins.delete(b.pr);
        return;
      }
      b.stack = stack;
      b.baseSha = a.headSha;
      b.baseResolvedAt = 0;
      this.parallelStackAttempts.set(b, attempt);
      this.persistQueue();
      this.audit({ event: 'train-reserved', pr: b.pr, headSha: b.headSha, basePr: a.pr,
        observedMainSha: main, tree: result.prefix.at(-1)!.tree });
    };
    void plan().catch(() => {
      this.audit({ event: 'train-plan-refused', pr: b.pr, basePr: a.pr });
    }).finally(() => {
      this.trainPlanning = null;
      if (!this.stopped) this.pump();
    });
  }

  private isTrainPair(child: QueueEntry, base: QueueEntry): boolean {
    const plan = child.stack?.train;
    return !!plan && !!base.remote && base.remote.state === 'accepted'
      && this.trainLeaseMatches(plan) && this.parallelStackMatches(child, base, base.remote.attemptId)
      && (this.pairs.ordered ? validOrdered : validPair)(plan, base.pr, base.headSha, child.pr, child.headSha, base.baseSha);
  }

  private scheduleDispatch(): void {
    if (this.dispatchScheduled || this.cfg.peerOnly || !this.peerClient) return;
    this.dispatchScheduled = true;
    const run = () => {
      this.dispatchScheduled = false;
      const offer = this.preferredPeerOffer;
      void this.dispatchOnce().catch((e) => this.audit({ event: 'peer-dispatch-error', detail: e instanceof Error ? e.message : String(e) }))
        .finally(() => {
          if (offer && this.preferredPeerOffer === offer) this.finishPreferredPeerOffer(offer);
          // Read the current pass's status after polling. A 31-second tick can
          // otherwise see only expired 30-second samples from a healthy busy peer.
          if (!this.dispatchRunning && !this.stopped) this.observeReservation();
        });
    };
    if (this.seams.setTimer) this.seams.setTimer(run, 0); else setImmediate(run);
  }

  private readonly parallelStackAttempts = new WeakMap<QueueEntry, string>();

  // One child per actual local run, even after a provisional result leaves the queue.
  // Neither a restored entry nor a retry with the same head can inherit this association.
  private readonly localStackChild = new WeakMap<InFlight, {
    child: QueueEntry; pr: number; basePr: number; head: string; baseHead: string; main: string; peer: string;
  }>();

  private localStackMatches(parent: InFlight, child: QueueEntry, peer: string): boolean {
    const pin = this.localStackChild.get(parent);
    const base = parent.entry;
    return !!pin && pin.child === child && pin.peer === peer && this.inFlight === parent
      && !parent.cancelled && !parent.settled && !parent.replacement
      && base.kind !== 'main' && !base.stack && base.baseRefName === 'main'
      && base.pr === pin.basePr && child.pr === pin.pr && base.headSha === pin.baseHead && base.baseSha === pin.main && this.mainObs.head === pin.main
      && child.baseRefName === 'main' && child.headSha === pin.head && child.baseSha === pin.baseHead
      && child.stack?.basePr === base.pr && child.stack.baseHeadSha === pin.baseHead
      && child.stack.observedMainSha === pin.main;
  }

  private parallelChangeAllowed(entry: QueueEntry, placement: 'local' | 'peer', peer?: string): boolean {
    if (entry.kind === 'main') return true;
    if (this.pairs.unreadable) return false;
    if (entry.stack?.train && !this.trainLeaseMatches(entry.stack.train)) return false;
    const policy = this.readRoutineMainDispatch();
    const remote = this.queue.filter((item) => item.kind !== 'main' && item.remote);
    const train = this.trainSetting();
    if (this.pairs.active) {
      if (this.pairs.uncertain(entry.pr) && !entry.remote) return false;
      const active=this.activeOrdered();
      if (active && !entry.remote)
        return placement==='peer' && peer===train?.machineId && peer===active.parent.machineId
          && (!!this.fastCandidate(entry) || this.independentCandidate(entry,active));
      const localBusy = (this.inFlight && this.inFlight.entry.kind!=='main')
        || (this.starting && this.starting !== entry && this.starting.kind!=='main');
      if (remote.length || localBusy || entry.stack?.train) {
        if (this.pairs.ordered) {
          if (this.pairs.localHelper)
            return placement==='local' && !localBusy && remote.length===1 && this.isTrainPair(entry,remote[0])
              && !!this.pairNext(remote[0],entry);
          if (placement!=='peer' || localBusy || remote.length!==1) return false;
          if (this.fastCandidate(entry)) return peer===train?.machineId;
          const permit=this.isTrainPair(entry,remote[0]) && this.pairNext(remote[0],entry);
          return !!permit && peer===permit.orderedPeerId;
        }
        return placement==='peer' && !localBusy && remote.length===1 && peer===train?.machineId
          && remote[0].remote?.machineId===peer && this.isTrainPair(entry,remote[0])
          && !!this.pairNext(remote[0],entry);
      }
    }
    // Even with ordinary parallelism enabled, only the exact dependent can
    // take the second change slot on the nominated machine.
    if (placement === 'peer' && train?.predict && peer === train.machineId
      && remote.some(r => r.remote?.machineId === peer))
      return remote.length === 1 && this.isTrainPair(entry,remote[0]) && !this.starting
        && (!this.inFlight || this.inFlight.entry.kind === 'main');
    if (!policy) return true;
    if (placement === 'peer') {
      if (remote.length === 1 && this.isTrainPair(entry, remote[0]) && !this.starting && (!this.inFlight || this.inFlight.entry.kind === 'main')) return true;
      if (remote.length || (this.starting && this.starting.kind !== 'main')) return false;
      if (!this.inFlight || this.inFlight.entry.kind === 'main') return true;
      return !this.starting && policy.allowPeerStackOnLocal && !!peer && policy.preferredPeerMachineId === peer
        && this.localStackMatches(this.inFlight, entry, peer);
    }

    if (remote.length === 0) return true;
    const base = remote[0];
    return remote.length === 1 && base.remote?.state === 'accepted'
      && this.parallelStackMatches(entry, base, base.remote.attemptId);
  }

  private parallelStackMatches(entry: QueueEntry, base: QueueEntry, attempt: string): boolean {
    const stack = entry.stack;
    return !!stack && !base.stack && base.baseRefName === 'main'
      && stack.basePr === base.pr && stack.baseHeadSha === base.headSha
      && stack.observedMainSha === base.baseSha && stack.observedMainSha === this.mainObs.head
      && this.parallelStackAttempts.get(entry) === attempt;
  }

  private dispatchable(e: QueueEntry, heldPrs: Set<number>, peer?: string): boolean {
    if (this.markHolds(e)) return false;
    if (!e.stack && e.kind !== 'main' && this.stackDependencyBlocks(e.pr, e.headSha)) return false;
    if (this.repairingBase.size || this.retiringStack(e) || e === this.trainPlanning || !this.parallelChangeAllowed(e, 'peer', peer)) return false;
    if (this.manualMergeDefersMain(e)) return false;
    if (e.kind === 'main' && e.headSha === this.mainParentCreditPendingHead) return false;
    if (e.kind !== 'main' && this.mergeConflictCheckHead !== null) return false;
    // The replay marker is coordinator-owned and changes state at local child
    // start. Keep these entries local until peer handoff carries that authority.
    if (this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, ...e, policyHash: this.policyHash }))) return false;
    // A contained preflight error must reach a fresh full-only local attempt;
    // the peer request protocol has no preflight-bypass field.
    if (e.preflightBypassRetry || e.ruleTestsBypassRetry) return false;
    // One `main` verify at a time, on either host: never beside one running here or on a peer.
    // A peer is offered `main` only while the switch is on and main is healthy: a peer can make
    // main suspect, never red (the confirming re-run and every run while suspect or red are the
    // coordinator's own).
    if (e.kind === 'main' && (e.mainFailureFiles || !this.mainOnPeersOn() || !this.health.isHealthy() || this.mainBaselineRequired())) return false;
    // SEC-113 D2.3: no local anchor, no measurement, or main commits only peers have checked past the
    // refresh age: `main` runs here, so a peer's green can never carry main past the 3 h bound alone.
    if (e.kind === 'main' && this.reserveLocalMain(this.fairShareState(), this.now(), false)) return false;
    if (e.kind === 'main' && !peerMainRoutingAllowed(this.trust(), this.now(), MAIN_HEALTH_LIMITS.unverifiedSuspectMs).allowed) return false;
    if (e.kind === 'main' && (this.inFlight?.entry.kind === 'main' || this.starting?.kind === 'main' || this.remoteMain())) return false;
    // The same active grace holds a routine main on either path. Rechecked at
    // reservation after the peer/protected-head awaits; PR choices remain eligible.
    if (e.kind === 'main' && this.routineMainGrace
      && this.applyRoutineMainDispatch(e, [e], this.fairShareState(), this.now(), false) === null) return false;
    return !e.remote && !e.peerAttempt && e !== this.dispatching && e !== this.starting && this.inFlight?.entry !== e
      && !heldPrs.has(e.pr) && (e.remoteAttempts ?? 0) < PEER_LIMITS.maxAttemptsPerEntry && !(e.notBefore && e.notBefore > this.now())
      // Queue controls: a change the operator holds is never handed to a peer.
      && !(e.kind !== 'main' && this.operatorHeld(e.pr));
  }

  /* @self-action-controller: local-verify-peer-dispatch */
  private async dispatchOnce(): Promise<void> {
    if (this.dispatchRunning) return;
    // Lead view only: a peer running an attempt of ours is re-read before any early return below
    // (upgrades/next/lead-peer-status-fresh.md). Decides nothing; no peer is offered work here.
    const leadClient = this.peerClient;
    if (leadClient && !this.stopped && this.queue.some((e) => e.remote)) {
      this.dispatchRunning = true;
      try { await this.refreshOutstandingPeerStatus(leadClient); } finally { this.dispatchRunning = false; }
    }
    const peers = this.fitPeers(this.configuredPeers());
    const offer = this.preferredPeerOffer;
    if (offer && this.now() < offer.until && this.readRoutineMainDispatch()?.preferredPeerMachineId === offer.peer) {
      const index = peers.findIndex((peer) => peer.machineId === offer.peer);
      if (index > 0) peers.unshift(peers.splice(index, 1)[0]);
    }
    const client = this.peerClient;
    if (!client || peers.length === 0) return;
    if (this.stopped || this.restoring || this.blockedBy || this.mergeHold || this.verifierHold) return;
    // docs/specs/local-verify-peer-works-through-restart.md A: a restart pause stops the local slot, and
    // with the setting on only stops PR dispatch to an idle peer when the verifier changed on disk or the
    // restart is forced. `main` is never dispatched while paused.
    // Setting off: exactly as before (a pause returns before the on-disk verifier is even read).
    const paused = this.notePause();
    const worksThroughRestart = paused && this.peerWorksThroughRestartOn();
    if (paused && !worksThroughRestart) return;
    if (!pauseDispatchAllowed({ enabled: true, paused, verifierChanged: this.verifierChangedOnDisk(), bypassHolds: paused && plannedRestartBypassesHolds(this.cfg.stateDir) })) return;
    // The pump has already given the local slot its first chance before this
    // scheduled dispatch runs. If another suite holds that slot, an idle peer
    // can take a queued PR without a local verifier already in flight.
    const lease = this.leaseState();
    if (!lease.holds) return;
    // The coordinator's restart pause as last read (true only with the setting on: off returned above).
    // Not to be confused with a peer that is not offered `main` for now (`peerOffMain`, in the pick).
    let restartPause = paused;
    this.dispatchRunning = true;
    try {
      const now = this.now();
      // `repicks`: how often a reservation gave way to a newer choice in this pass (queue controls; bounded).
      for (let pi = 0, repicks = 0; pi < peers.length; pi++) {
        const peer = peers[pi];
        const h = this.peerHealth.get(peer.machineId) ?? { consecutiveFailures: 0, openUntil: null, status: null, statusAt: 0 };
        this.peerHealth.set(peer.machineId, h);
        if (!peerHealthy(h, now)) continue;
        if ((peer.slots !== 2 || this.pairs.ordered) && this.queue.some(e => e.remote?.machineId === peer.machineId)) continue;
        if (this.trust().arbitration?.peer === peer.machineId) continue;
        // `statusReadWhileBusy`: a status read for the lead view while our attempt ran there never stands
        // in for the read that offers this peer work, so the dispatch reads exactly as it did before.
        const opening=this.pairs.ordered ? this.pairPermit() : null;
        let observedEmpty=false;
        if (peer.slots === 2 || (this.pairs.localHelper && (opening?.machineId===peer.machineId
            || this.activeOrdered()?.parent.machineId===peer.machineId)) || now - h.statusAt >= PEER_LIMITS.statusMs || !h.status || h.statusReadWhileBusy) {
          const group=opening && opening.machineId===peer.machineId && !this.queue.some(q=>q.remote)
            ? distinctWorkers(opening,this.configuredPeers()) : null;
          const standby=group ? client.status(group[1]).catch(()=>null) : null;
          const st = await client.status(peer).catch(() => null);
          if (this.pairs.localHelper && opening && opening.machineId===peer.machineId && !this.queue.some(q=>q.remote)) {
            observedEmpty=this.localOpening(opening) && this.localWorkerReady(opening,st);
            if (!observedEmpty) this.audit({event:'ordered-credit-refused',reason:'local-helper-unavailable'});
          } else if (group && opening) {
            const other=await standby;
            observedEmpty=this.orderedReady(opening,group,st,other);
            if (!observedEmpty) this.audit({event:'ordered-credit-refused',reason:'ordered-peer-unavailable'});
          }
          h.statusAt = this.now();
          h.status = st;
          h.statusReadWhileBusy = false;
          if (!st) { this.peerFailure(peer, h, 'status-unreachable'); continue; }
          // A disabled peer answered: reachable, so it clears the breaker; it takes no work (below).
          if (st.enabled === false) { noteSuccess(h); continue; }
          this.borrowedCall('peer-status-read', (b) => b.onPeerStatus(peer, { ...(st.helperEvents ? { helperEvents: st.helperEvents } : {}), ...(st.wantsBaseline ? { wantsBaseline: true as const } : {}), ...(st.helpers ? { helpers: st.helpers } : {}) }), undefined);
        }
        const st = h.status;
        const trial = this.smallPeerPolicy(peer.machineId);
        if (trial && JSON.stringify(parseSmallPeerTrialPolicy(st?.smallPeerTrial)) !== JSON.stringify(trial)) continue;
        if (st?.enabled === false) continue; // fenced: never offered work, never a skew row (the Line Steward names the fence)
        this.notePeerSkew(peer.machineId, h);
        if (!st || st.verifierVersion !== this.cfg.verifierVersion || st.policyHash !== this.policyHash) continue;
        const slot = availablePeerSlot(peer, st, this.queue);
        if (slot === null || (slot !== 'legacy' && (!!trial || !this.peerFitFn))) continue;
        const binding = slot === 'legacy' ? {} : { slotId: slot };
        if (!this.peerPinned(peer.machineId, st.signerKeyHash)) continue; // SEC-113 D1: never burn a run whose answer could not be verified
        // CMT-2085 D1 (early check): a scaled peer is offered nothing while the restart pause is on.
        if (restartPause && carrierScale(peer) > 1) continue;
        // The choice for this peer: the same order and the same turn rule as the local slot.
        // `null` = nothing to hand off; 'skip-peer' = this peer is offered nothing now.
        // `restartPause` is read when the choice is made (it is read again before reserving): while
        // the coordinator is paused for a restart, only pull requests are eligible, never `main`
        // (docs/specs/local-verify-peer-works-through-restart.md A). A held change is swept out and
        // a fronted change is first among pull requests on that path as on any other.
        const confirmation = (e: QueueEntry, hold: MainRedHoldDecision) =>
          restartPause || trial || slot !== 'legacy' || carrierScale(peer) > 1 || st.slotBusy || st.inFlight
            || this.peerBusyAllowedNow.has(peer.machineId) ? null : this.spareConfirmation(e, peer.machineId, hold);
        const pick = (): QueueEntry | null | 'skip-peer' => {
          this.sweepOperatorHeld(); // a queue entry of a held change goes to held before anything is chosen
          const hold = this.holdDecision();
          const held = new Set(hold.active ? hold.heldPrs.map((x) => x.pr) : []);
          const sorted = this.orderQueue([...this.queue], this.now());
          // CMT-2085 D1/D2b: a peer held to scaled limits, or kept only by its busy opt-in, never takes `main`
          // (arbitration is chosen separately and excludes both: startArbitration).
          const busyAdmitted = this.peerBusyAllowedNow.has(peer.machineId);
          const prOnly = restartPause || !!trial || carrierScale(peer) > 1 || busyAdmitted;
          // Planned gaps: an entry a binding gap on this peer holds back is passed over, so the next
          // eligible one (a ladder car during a drain, say) can still go to it.
          let gapHeld = false;
          let reservedElsewhere = false;
          const eligible = (e: QueueEntry) => {
            const reserved = this.reservedPeer(e, hold);
            if (reserved && reserved !== peer.machineId) { reservedElsewhere = true; return false; }
            const holds = held.has(e.pr) && confirmation(e, hold) ? new Set<number>() : held;
            if (!this.dispatchable(e, holds, peer.machineId) || !this.preferredPeerAllows(e, peer.machineId)) return false;
            if (this.plannedGapHolds(e, peer.machineId)) { gapHeld = true; return false; }
            return true;
          };
          let chosen = sorted.find((e) => (!prOnly || e.kind !== 'main') && eligible(e));
          // Nothing for a pull-request-only peer ends its turn only: a later peer may still take `main`.
          // Nothing because a gap on this peer holds it ends this peer's turn only, too.
          if (!chosen) return busyAdmitted || carrierScale(peer) > 1 || gapHeld || reservedElsewhere ? 'skip-peer' : null;
          if (chosen.kind === 'main') {
            // A free peer takes `main` under the same fair share as the local slot (never by
            // priority alone, which would hand it every opening and starve the waiting PRs).
            const pr = sorted.find((e) => e.kind !== 'main' && eligible(e));
            const turn = pr ? decideStart({ foreignHolders: 0, queue: [chosen, pr], now: this.now(), fairShare: this.fairShareState() }) : null;
            // A peer that keeps failing to confirm main's head is offered PRs only, for a while.
            // SEC-113 D2.4: a quarantined peer is never sent `main` (it still takes PRs).
            const peerOffMain = (this.mainUnconfirmed.get(peer.machineId)?.pausedUntil ?? 0) > this.now() || !!this.trust().quarantine[peer.machineId];
            if (pr && (peerOffMain || (turn && turn.kind === 'start' && turn.index === 1))) chosen = pr;
            else if (peerOffMain) return 'skip-peer';
          }
          return chosen;
        };
        const picked = pick();
        if (picked === null) {
          if (this.pairs.ordered && this.queue.some(e=>e.stack?.train && !e.remote)) continue;
          // A pin for a later peer must not end the whole pass at the first idle peer.
          const pin = this.inFlight && this.localStackChild.get(this.inFlight);
          if (pin && pin.peer !== peer.machineId && this.queue.includes(pin.child)) continue;
          return;
        }
        if (picked === 'skip-peer') continue;
        const entry: QueueEntry = picked;
        const confirming = confirmation(entry, this.holdDecision());
        const grant = confirming && this.spare;
        let checkedBase: string | null = null;
        const originalBase = entry.baseSha;
        const originalResolution = entry.baseResolvedAt;
        const availableAt = this.now();
        const localParent = this.inFlight && this.localStackChild.get(this.inFlight)?.child === entry
          ? this.inFlight : null;
        // A short offer must never acquire an unbounded base-refresh reservation.
        if (offer?.entry === entry && (entry.stack || decideBaseRefresh(entry, { now: this.now(), mainMovedAt: this.mainMovedAt }))) continue;
        let mainAtDispatch: string | null = null;
        if (entry.kind === 'main' && this.seams.readMainForDispatch) {
          this.dispatching = entry;
          let retarget: 'credited' | 'start' | 'stale' = 'start';
          try {
            mainAtDispatch = await this.readQueuedMainTarget(entry);
            // The same bounded exact-tree try as a local start (#4603): a credited landing sends nothing.
            // Asked only when eligible, so an ordinary dispatch gains no extra turn before it is sent.
            if (mainAtDispatch !== null && this.retargetCreditEligible(entry, mainAtDispatch)) retarget = await this.creditRetargetedMainBeforeStart(entry, mainAtDispatch);
          } finally { this.dispatching = null; }
          if (mainAtDispatch === null || retarget !== 'start') continue;
        }
        const advancing=this.fastCandidate(entry);
        const catchUp=entry.kind!=='main' && !advancing ? this.activeOrdered() : undefined;
        if (advancing) {
          this.dispatching=entry;
          try { if (!await this.checkFastEntry(entry,advancing)) continue; }
          finally { this.dispatching=null; }
        }
        // Stacked: the same start-time pin check a local start uses (the peer checks them again).
        if (entry.stack && ((this.pairs.active && entry.stack.train) || localParent || this.stackPinsStale(entry) || decideBaseRefresh(entry, { now: this.now(), mainMovedAt: this.mainMovedAt }))) {
          this.dispatching = entry;
          try {
            await this.checkStackPinsAtStart(entry);
            if (this.pairs.ordered && this.queue.includes(entry) && entry.stack?.train && !await this.checkOrderedChild(entry)) {
              this.audit({event:'ordered-credit-refused',reason:'ordered-peer-unavailable',pr:entry.pr});
              if (this.queue.includes(entry) && !entry.remote) this.unstackEntry(entry,'ordered-final-recheck');
            }
          }
          finally { this.dispatching = null; }
          if (!this.queue.includes(entry)) continue;
        // Today's base first: the same conditional refresh a local start uses.
        } else if (confirming) {
          // A changed description can reveal a repair even with an unchanged PR head.
          const priorFiles = entry.files;
          const priorText = entry.text;
          const read = this.beginBaseRead('main');
          this.dispatching = entry;
          try {
            const [view, base, open] = await Promise.all([
              this.seams.prView(entry.pr), this.seams.baseHead?.('main'), this.seams.isPrOpen(entry.pr),
            ]);
            if (!view || open !== true || !base || !isValidSha(base) || read.problem() || base !== this.mainObs.head
              || view.baseRefName !== 'main' || view.headRefOid !== entry.headSha
              || !checkEligibility(view, this.logins()).eligible) continue;
            if (!grant || this.spare !== grant || !this.queue.includes(entry)
              || entry.files !== priorFiles || entry.text !== priorText
              || confirmation(entry, this.holdDecision()) !== confirming) continue;
            const files = viewFiles(view);
            const text = prMatchText(view.title, view.body);
            const verdict = repairVerdict({ files, text }, grant.failure.files);
            if (verdict.candidate) {
              // Return this entry to normal repair selection. Never spend the spare on it.
              entry.files = files;
              entry.text = text;
              this.pump();
              continue;
            }
            // The PR view returns at most 100 files. A capped list cannot rule out overlap.
            if (verdict.reason !== 'no-overlap' || !files?.length || files.length >= 100
              || files.length !== view.files?.length || files.some(file => !file.trim())
              || typeof view.title !== 'string' || typeof view.body !== 'string') continue;
            checkedBase = base;
          } catch (err) {
            this.audit({ event: 'confirmation-read-refused', pr: entry.pr, detail: String(err) });
            continue;
          } finally { this.dispatching = null; }
        } else if (entry.kind !== 'main' && decideBaseRefresh(entry, { now: this.now(), mainMovedAt: this.mainMovedAt })) {
          this.dispatching = entry;
          const acceptBase = this.beginBaseRefresh(entry);
          const [fresh, open] = await Promise.all([
            this.seams.baseHead ? this.seams.baseHead(entry.baseRefName).catch(() => null) : Promise.resolve(null),
            this.seams.isPrOpen(entry.pr).catch(() => null),
          ]);
          this.dispatching = null;
          if (!this.queue.includes(entry)) continue;
          if (open === false) {
            this.queue.splice(this.queue.indexOf(entry), 1);
            this.audit({ event: 'dequeued', pr: entry.pr, reason: 'closed', headSha: entry.headSha });
            this.operatorOnClosed(entry.pr);
            this.persistQueue();
            this.reconcileSuitePriority();
            continue;
          }
          if (!acceptBase(fresh)) {
            this.reconcileSuitePriority();
            continue;
          }
        }
        if (catchUp) {
          if (!this.independentCandidate(entry,catchUp)) continue;
          this.dispatching=entry;
          try {
            if (!await this.observeCatchUp(catchUp,entry)) {
              if (this.confirmedDependent(entry,catchUp) && repicks++<3) pi--;
              continue;
            }
          }
          finally { this.dispatching=null; }
          if (entry.baseSha!==this.mainObs.head || !this.independentCandidate(entry,catchUp)) continue;
        }
        // Re-check after the await: still queued, unreserved, unheld, dispatchable; peer still free; lease still ours.
        const lease2 = this.leaseState();
        const hold2 = this.holdDecision();
        const held2 = new Set(hold2.active ? hold2.heldPrs.map((x) => x.pr) : []);
        if (confirming) {
          if (!grant || this.spare !== grant || confirmation(entry, hold2) !== confirming
            || entry.baseSha !== originalBase || entry.baseResolvedAt !== originalResolution
            || !checkedBase || this.mainObs.head !== checkedBase || lease2.holder !== lease.holder) continue;
          held2.delete(entry.pr);
        }
        const reserved = this.reservedPeer(entry, hold2);
        if (reserved && reserved !== peer.machineId) continue;
        if (!this.queue.includes(entry) || !this.dispatchable(entry, held2, peer.machineId) || !this.preferredPeerAllows(entry, peer.machineId)
          || !lease2.holds || lease2.epoch !== lease.epoch) continue;
        // The scheduling holds again too: a merge hand-off (or anything else that holds the queue)
        // that began during the awaits means the next verify must wait for it, remote or local.
        if (this.stopped || this.restoring || this.blockedBy || this.mergeHold || this.verifierHold) return;
        const pausedNow = this.notePause();
        if (pausedNow && !this.peerWorksThroughRestartOn()) return;
        restartPause = pausedNow; // the choice made again below (and any later one) follows the pause as it is now
        // CMT-2085 D1 (final check): a scaled attempt is never restart-through eligible, so it is never sent during the pause.
        if (pausedNow && carrierScale(peer) > 1) continue;
        if (!pauseDispatchAllowed({ enabled: true, paused: pausedNow, verifierChanged: this.verifierChangedOnDisk(),
          bypassHolds: pausedNow && plannedRestartBypassesHolds(this.cfg.stateDir), ...(entry.kind === 'main' ? { kind: 'main' as const } : {}) })) return;
        if (this.stopped || this.trust().arbitration?.peer === peer.machineId
          || h.status !== st || availablePeerSlot(peer, st, this.queue) !== slot
          || (slot !== 'legacy' && this.now() - h.statusAt >= PEER_LIMITS.statusMs)) continue;
        // Queue controls, the moment of decision: the choice is made again here, at the point of
        // reserving, with no further wait. A change fronted during the base read now ranks first,
        // so the entry picked before it gives way and this peer is offered the new choice.
        if ((confirming || catchUp || this.queueControlsOn()) && pick() !== entry) {
          if (repicks++ < 3) pi--;
          continue;
        }
        // CMT-2085 D2b: the whole per-peer fit again at the moment of reserving (the reading may have moved
        // during the base read). It honours the opt-in the same way; a peer now busy-admitted never takes main.
        if (this.peerFitFn && !trial) {
          let again: PeerFit;
          let unreadable = false;
          try { again = this.peerFitFn(peer.machineId, peer); } catch { unreadable = true; again = { eligible: true, reason: 'fit-unreadable', score: null }; } // @silent-fallback-ok: as fitPeers, an unreadable fit keeps the peer
          if (confirming && (!again.eligible || unreadable || again.reason === 'fit-unreadable')) continue;
          if (slot !== 'legacy' && (unreadable || again.reason === 'fit-unreadable' || !again.reading)) continue;
          const optin = !again.eligible && peer.takesWorkWhenBusy === true && PEER_BUSY_OVERRIDABLE.has(again.reason);
          if (!again.eligible && !optin) { this.auditPeerFitDecision(peer.machineId, 'skipped-at-reserve', again, this.now()); continue; }
          // An opted-in peer whose fit cannot be read may be busy: never main (as optedInWithoutRoom treats it for an arbitration).
          if ((optin || (unreadable && peer.takesWorkWhenBusy === true)) && entry.kind === 'main') { this.auditPeerFitDecision(peer.machineId, 'skipped-at-reserve', again, this.now()); continue; }
        }
        if (trial && (JSON.stringify(this.smallPeerPolicy(peer.machineId)) !== JSON.stringify(trial)
          || !this.peerFitFn?.(peer.machineId, peer).smallPeerHeadroom || entry.kind === 'main')) continue;
        // Per-peer load ceiling, read from live configuration at the moment of reserving (new offers only;
        // an accepted run's result still imports). A peer that left the configuration is not offered either.
        const currentPeer = this.configuredPeers().find((target) => target.machineId === peer.machineId && target.url === peer.url);
        if (!currentPeer || currentPeer.slots !== peer.slots || !this.meetsPeerLoadCeiling(currentPeer)) continue;
        // Planned gaps, again at the moment of reserving (the gap may have begun during the awaits above).
        if (this.plannedGapHolds(entry, peer.machineId)) continue;
        // A parent ending during the reads must cause a fresh pick, never turn
        // this concurrent reservation into an unchecked ordinary one.
        if (localParent) {
          const policy = this.readRoutineMainDispatch();
          if (!policy?.allowPeerStackOnLocal || policy.preferredPeerMachineId !== peer.machineId
            || !this.localStackMatches(localParent, entry, peer.machineId)) continue;
        }
        // The head is fixed here, before the snapshot: a reserved entry is never retargeted.
        if (mainAtDispatch !== null) {
          // A peer only accepts the current protected head. Keep an older second strike local.
          if (this.isPinnedMainSecondStrike(entry, mainAtDispatch)) continue;
          this.applyQueuedMainTarget(entry, mainAtDispatch);
        } else if (entry.kind === 'main') this.retargetStaleMain(entry);
        // Computed ONCE, before the marker exists: the list that is sent is the list the marker remembers.
        const iso = entry.kind === 'main' ? null : this.isolationInput();
        if (confirming && (pausedNow || this.smallPeerPolicy(peer.machineId) || carrierScale(currentPeer) > 1
          || this.now() - h.statusAt >= PEER_LIMITS.statusMs)) continue;
        const marker: RemoteMarker = {
          ...binding,
          ...(trial ? {trialReceiptExpected: true as const} : {}),
          endpointDigest: this.endpointDigest(peer.url),
          machineId: peer.machineId, attemptId: crypto.randomBytes(16).toString('hex'), leaseEpoch: lease.epoch,
          sentAt: this.now(), state: 'sending',
          dispatched: { pr: entry.pr, headSha: entry.headSha, baseSha: checkedBase ?? entry.baseSha, baseRefName: entry.baseRefName, verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
            ...(confirming ? { confirmationFull: true as const } : {}),
            ...(entry.kind === 'main' ? { kind: 'main' as const } : {}),
            // Stacked start: the pins go into the signed request (requestDigest) and the durable marker.
            ...(entry.stack ? { stackPin: { basePr: entry.stack.basePr, baseHeadSha: entry.stack.baseHeadSha, headSha: entry.headSha, observedMainSha: entry.stack.observedMainSha, ...(entry.stack.train ? { train: entry.stack.train } : {}) } } : {}) },
          // Files and test names only (no failure lines): what a returned import-related clear is checked against.
          ...(iso && iso.flakyOnMain.length > 0 ? { offeredFlakyOnMain: iso.flakyOnMain.map((f) => ({ file: f.file, tests: f.tests.map((t) => t.test) })) } : {}),
          // CMT-2085 D1: fixed at dispatch from the peer entry; a main verify is never scaled (and never offered to a scaled peer).
          ...(entry.kind !== 'main' && peer.deadlineScale !== undefined && isValidDeadlineScale(peer.deadlineScale) && peer.deadlineScale > 1 ? { deadlineScale: peer.deadlineScale } : {}),
        };
        // Same spec, B: an attempt sent during a restart pause is stamped with the restart episode, so it
        // does not hold that episode's restart.
        const episode = pausedNow ? this.noteRestartEpisode() : null;
        if (episode) { marker.sentDuringPause = episode.id; episode.pauseDispatches++; }
        const isMain = entry.kind === 'main';
        const req: PeerRunRequest = {
          ...(trial ? { smallPeerTrial: trial } : {}),
          ...binding, attemptId: marker.attemptId, ...marker.dispatched, coordinatorMachineId: this.cfg.machineId, leaseEpoch: marker.leaseEpoch,
          ...(iso ? { isolation: { allowed: iso.allowed, notCleanOnGreenMain: [...iso.notCleanOnGreenMain], importRelatedRerun: iso.importRelatedRerun, flakyOnMain: iso.flakyOnMain } } : {}),
          ...(entry.preflightRediscoverable === true ? { preflightRediscoverable: true } : {}),
          // Borrowed helpers' baseline results: asked only of a `main` verify, only when a helper is configured here or on a peer.
          ...(isMain && this.borrowedCall('wants-file-counts', (b) => b.wantsMainFileCounts(), false) ? { fileCounts: true as const } : {}),
          ...(isMain ? {} : this.firstPartWire(entry.pr)),
          ...(marker.deadlineScale !== undefined ? { deadlineScale: marker.deadlineScale } : {}),
        };
        // SEC-113 D1: the digest of exactly what is sent; the peer signs it back with its answer.
        marker.requestDigest = requestDigest(req);
        if (trial) {
          try { bindTrial(this.cfg.stateDir, req, peer.machineId, true); }
          catch (err) { this.audit({event:'small-peer-binding-failed', detail:String(err)}); continue; }
        }
        if (confirming) {
          if (!grant || grant !== this.spare || confirmation(entry, this.holdDecision()) !== confirming
            || !checkedBase || checkedBase !== this.mainObs.head) continue;
          this.spare = null; // even a failed write, refusal or lost acknowledgement costs the offer
          this.spareSpent = entry.pr;
          if (!this.writeMainFailure(grant.failure, entry.pr)) continue;
          entry.baseSha = checkedBase;
          entry.baseResolvedAt = this.now();
          this.audit({ event: 'confirmation-offer-spent', pr: entry.pr, baseSha: checkedBase, peer: peer.machineId });
        }
        let reservation: PairReservation | null = null;
        let permit: PairPermission | null = null;
        if (this.pairs.active && entry.stack?.train) {
          const a = this.queue.find(q=>q.remote?.attemptId===entry.stack?.parentAttemptId);
          if (!a?.remote || !this.isTrainPair(entry,a) || !(permit=this.pairNext(a,entry))
            || !trainPeerReady(h,this.now(),this.cfg.verifierVersion,this.policyHash)
            || st.slots?.find(row=>row.slotId===marker.slotId)?.vacant!==true
            || !this.pairLeaders.has(a.remote)) continue;
          reservation=this.pairs.reserve(permit,entry.stack.train,a.remote,marker);
          if (!reservation) { this.unstackEntry(entry,'pair-reservation-refused'); return; }
        } else if (advancing) {
          const permit=this.pairs.continuing(advancing);
          if (!permit || this.fastCandidate(entry)!==advancing
              || (advancing.child.kind==='local' ? !this.localWorkerReady(permit,st) : !orderedWorkerReady(st,permit))
              || !this.samePeer(advancing.parent,peer) || entry.baseSha!==this.mainObs.head) continue;
        } else if (catchUp) {
          this.pairs.observeNoWork(undefined,0);
          if (!this.independentCandidate(entry,catchUp) || !this.samePeer(catchUp.parent,peer)
              || marker.dispatched.baseSha!==this.mainObs.head || pick()!==entry) continue;
        } else if (!this.pairs.ordered || (observedEmpty && opening && this.pairPermit()?.generation===opening.generation))
          this.rememberPairLeader(entry,marker,st);
        entry.remote = marker;
        entry.remoteAttempts = (entry.remoteAttempts ?? 0) + 1;
        if (!this.persistQueue()) { // durable intent BEFORE the send, or no send at all
          entry.remote = undefined;
          entry.remoteAttempts -= 1;
          if (reservation) {
            this.pairs.arm(reservation,undefined);
            this.unstackEntry(entry,'pair-queue-unwritable');
          }
          this.audit({ event: 'peer-dispatch-skipped', pr: entry.pr, reason: 'queue-unwritable' });
          return;
        }
        // The reserved PR no longer needs Studio's next suite slot. Retire a
        // stale claim now, without waiting for the next coordinator tick.
        this.reconcileSuitePriority();
        if (reservation && !this.pairs.arm(reservation,permit ?? undefined)) {
          entry.remote=undefined;
          entry.remoteAttempts -= 1;
          this.audit({event:'peer-dispatch-skipped',pr:entry.pr,reason:'pair-final-permission-refused'});
          this.unstackEntry(entry,'pair-final-permission-refused');
          return;
        }
        if (advancing ? !this.pairs.armFast(advancing,marker)
            : catchUp ? !this.catchUpOwner(catchUp,marker) || entry.remote!==marker || !this.queue.includes(entry)
              || this.operatorHeld(entry.pr) || !!this.operator.frontOrder(entry.pr)
              || marker.dispatched.baseSha!==this.mainObs.head || this.plannedGapHolds(entry,peer.machineId)
              || this.queue.some(q=>!q.remote && !!this.operator.frontOrder(q.pr))
            : !reservation && this.pairs.ordered && !this.armOrderedSolo(entry,marker)) {
          entry.remote=undefined;
          entry.remoteAttempts -= 1;
          this.persistQueue();
          if (advancing) this.retireOrdered(advancing,'ordered-advance-refused');
          return;
        }
        // No callbacks between the durable final grant check and the send.
        const sending = reservation || advancing || catchUp ? client.run(peer,req).catch(()=>null) : undefined;
        this.audit({ event: 'peer-dispatch', ...binding, pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha, peer: peer.machineId, attemptId: marker.attemptId, attempt: entry.remoteAttempts,
          ...(entry.kind === 'main' ? { kind: 'main' } : {}), ...(marker.sentDuringPause ? { sentDuringPause: marker.sentDuringPause } : {}) });
        this.observeStart(entry, 'peer', marker.attemptId, marker.sentAt);
        if (isMain) {
          // What a local start records (see start()): it covers every merge up to now only if it
          // runs main's head as observed now. (`lastStartWasMain` matters only while main is not
          // healthy, and then a peer is never offered main.)
          const curHead = this.mainObs.head;
          this.mainRunOnCurrentHead = curHead !== null && (entry.headSha === curHead || this.releaseAlias.get(curHead) === entry.headSha) ? entry.headSha : null;
        }
        const ans = await (sending ?? client.run(peer, req).catch(() => null));
        if (trial && ans && !ans.ok) finishDelivery(this.cfg.stateDir, marker.attemptId);
        if (entry.remote !== marker) continue; // abandoned meanwhile
        if (ans === null || (ans.ok && (ans.slotId !== marker.slotId || ans.attemptId !== marker.attemptId))) {
          this.audit({ event: 'peer-dispatch-unanswered', pr: entry.pr, peer: peer.machineId, attemptId: marker.attemptId });
        } else if (ans.ok) {
          marker.state = 'accepted';
          if (reservation || advancing) this.pairs.event((reservation ?? advancing)!,'accepted',marker);
          if (trial) this.startTrialRenewal(peer, entry, marker, trial, req.leaseEpoch);
          this.remoteLastOkAt.set(marker.attemptId, this.now()); // the accept was a successful round trip
          this.remoteSilence.delete(marker.attemptId); // silence is counted from the accept, never before it
          this.audit({ event: 'peer-dispatch-accepted', ...binding, pr: entry.pr, peer: peer.machineId, attemptId: marker.attemptId,
            ...(reserved ? { preferredPeerPickedAt: availableAt, pickToAcceptMs: Math.max(0, this.now() - availableAt) } : {}) });
          if (isMain) {
            const raised = this.mainUnconfirmed.get(peer.machineId)?.raised;
            this.mainUnconfirmed.delete(peer.machineId);
            if (raised) { try { this.seams.clearSignal?.(`local-verify:peer-main-unconfirmed:${peer.machineId}`, 'the peer accepted a main verify again'); } catch { /* @silent-fallback-ok: the attention item's own lifecycle still closes it */ } }
          }
          this.writePeerHold(); // a restart requested before the next tick must already see this attempt
          if (!isMain) this.planFollowingEntry();
          // A second offer goes through a fresh scheduler pass and reads the worker again.
          if (marker.slotId !== undefined && this.queue.some(e => !e.remote)) this.scheduleDispatch();
        } else if (reservation || advancing) {
          // A refusal cannot certify vacancy or durable rejection of a delayed duplicate.
          this.pairs.event((reservation ?? advancing)!,'disputed',marker,ans.reason);
        } else if (ans.reason === 'peer-busy') {
          // Backpressure, not a failure: the attempt does not count and the breaker is untouched.
          entry.remote = undefined;
          this.remoteLastAnswer.delete(marker.attemptId); // a poll may have answered while run() was pending
          this.remoteSilence.delete(marker.attemptId);
          entry.remoteAttempts = Math.max(0, (entry.remoteAttempts ?? 1) - 1);
          h.statusAt = 0;
          this.audit({ event: 'peer-dispatch-busy', pr: entry.pr, peer: peer.machineId });
        } else {
          entry.remote = undefined;
          this.remoteLastAnswer.delete(marker.attemptId);
          this.remoteSilence.delete(marker.attemptId);
          this.audit({ event: 'peer-dispatch-refused', pr: entry.pr, peer: peer.machineId, attemptId: marker.attemptId, reason: ans.reason });
          // The peer could not confirm `main` contains this head (its own read of main, a clone
          // that lacks the commit): the attempt is spent, but that says nothing about its health.
          if (!(isMain && (ans.reason === 'head-moved' || ans.reason === 'pr-unreadable'))) this.peerFailure(peer, h, `refused:${ans.reason}`);
          else this.noteMainUnconfirmed(peer, ans.reason);
        }
        this.persistQueue();
        this.reconcileSuitePriority();
      }
    } finally {
      this.dispatchRunning = false;
    }
  }

  /**
   * SEC-113 D1: why a done peer answer's signature does not hold, or null when it does. Checked on
   * the raw body as received, against the digest stored on the marker, with a fresh pinned-key
   * lookup (no cache, so a revocation counts at once) at this machine's receive time.
   */
  private peerResultUnverified(res: Extract<PeerResult, { state: 'done' }>, m: RemoteMarker, peerMachineId: string): PeerResultRefusal | null {
    if (!this.peerKeyLookupFactory || !m.requestDigest) return 'unsigned';
    if (m.dispatched?.confirmationFull && res.record.outcome === 'success'
      && !hasCompleteGreenGatingLanes(res.record)) return 'request-mismatch';
    const raw = res.raw ?? { slotId: res.slotId, record: res.record, run: res.run, requestDigest: res.requestDigest, sig: res.sig };
    try {
      return verifyPeerResult(raw, { peerMachineId, requestDigest: m.requestDigest, slotId: m.slotId }, this.peerKeyLookupFactory(), this.now());
    } catch {
      return 'signature-unknown-key'; // @silent-fallback-ok — an unreadable key history is "could not check": refused, audited by the caller
    }
  }

  /**
   * SEC-113 D1, before dispatch: this coordinator holds a current pinned key for the peer that
   * matches the key the peer says it signs with. A local fact (the hint only names which pin to
   * check), so an unpaired or rotated peer is skipped instead of costing a wasted run.
   */
  private peerPinned(machineId: string, signerKeyHash: string | undefined): boolean {
    const why = !this.peerKeyLookupFactory ? 'no-key-lookup'
      : !signerKeyHash ? 'no-key-hint'
        : (() => { try { return this.peerKeyLookupFactory!()(machineId, signerKeyHash, this.now()).status === 'ok' ? null : 'not-pinned'; } catch { return 'key-history-unreadable'; } })(); // @silent-fallback-ok — unreadable history skips the peer (the safe direction), audited below
    if (!why) return true;
    if (!this.peerUnpinnedAudited.has(machineId)) {
      this.peerUnpinnedAudited.add(machineId);
      this.audit({ event: why === 'no-key-lookup' ? 'peer-verify-unavailable' : 'peer-unpinned', peer: machineId, reason: why });
    }
    return false;
  }

  /** SEC-113 D1: a failed signature or request check opens the peer's breaker at once and raises one deduped item. */
  private notePeerResultTampered(peer: PeerTarget, h: PeerHealth, why: PeerResultRefusal): void {
    h.consecutiveFailures = 0;
    h.openUntil = this.now() + PEER_LIMITS.breakerOpenMs;
    this.peerHealth.set(peer.machineId, h);
    this.audit({ event: 'peer-breaker-open', peer: peer.machineId, why: `unverified:${why}`, untilMs: h.openUntil });
    this.peerResultTampered.add(peer.machineId);
    this.peerResultTamperedCleared.delete(peer.machineId);
    this.seams.signal?.(`local-verify:peer-result-unverified:${peer.machineId}`, {
      peer: peer.machineId, why,
      note: `A test result from ${peer.machineId} failed its check, so that verify ran on this machine instead.`,
    });
  }

  /** SEC-113 D1: the next verified answer from that peer closes its item. */
  private clearPeerResultTampered(machineId: string): void {
    // Not gated on this process having raised it: an item raised before a restart still closes here.
    if (!this.peerResultTampered.delete(machineId) && this.peerResultTamperedCleared.has(machineId)) return;
    this.peerResultTamperedCleared.add(machineId);
    try { this.seams.clearSignal?.(`local-verify:peer-result-unverified:${machineId}`, 'the peer sent a verified result again'); } catch { /* @silent-fallback-ok: the attention item's own lifecycle still closes it */ }
  }

  /**
   * Lead view (`GET /local-verify` peers): a peer holding an attempt of this lead is skipped by dispatch
   * (one outstanding attempt per peer), and is often left out by the fit filter because the run itself
   * loads it, so its cached status stayed the idle pre-dispatch snapshot for the whole run, with no
   * drain shown. Re-read each such peer on the same PEER_LIMITS.statusMs throttle. This decides nothing:
   * a failed read is not counted toward the breaker (the result poll already judges this peer's health,
   * and the breaker never ends an outstanding attempt), no helper notice is passed on, and the read is
   * marked so the dispatch path still re-reads before it offers this peer work again.
   */
  private async refreshOutstandingPeerStatus(client: PeerClient): Promise<void> {
    for (const peer of this.configuredPeers()) {
      if (!this.queue.some((e) => e.remote?.machineId === peer.machineId)) continue;
      const h = this.peerHealth.get(peer.machineId) ?? { consecutiveFailures: 0, openUntil: null, status: null, statusAt: 0 };
      this.peerHealth.set(peer.machineId, h);
      if (this.now() - h.statusAt < PEER_LIMITS.statusMs) continue;
      const st = await client.status(peer).catch(() => null); // @silent-fallback-ok: an unread status shows as null with its age; dispatch re-reads it
      h.status = st;
      h.statusAt = this.now();
      h.statusReadWhileBusy = true;
    }
  }

  private peerFailure(peer: PeerTarget, h: PeerHealth, why: string): void {
    if (noteFailure(h, this.now())) {
      this.audit({ event: 'peer-breaker-open', peer: peer.machineId, why, untilMs: h.openUntil });
      this.seams.signal?.(`local-verify:peer-breaker:${peer.machineId}`, {
        peer: peer.machineId, why, until: h.openUntil ? new Date(h.openUntil).toISOString() : null,
        note: peerBreakerNote(peer.machineId, why, {
          outstanding: this.queue.some((e) => e.remote?.machineId === peer.machineId),
          reserved: this.reservesOrdinaryFor(peer.machineId),
        }),
      });
    }
  }

  /** Coordinator: drop a reservation. `count` = the attempt was spent; `failure` = it counts toward the peer's breaker. */
  private abandonRemote(entry: QueueEntry, reason: string, o: { failure: boolean; cancel: boolean }): void {
    const m = entry.remote;
    if (!m) return;
    if (this.pairs.forAttempt(m.attemptId) && this.pairs.uncertain(entry.pr)) {
      this.audit({event:'pair-credit-unresolved',attemptId:m.attemptId,reason});
      return;
    }
    entry.remote = undefined;
    this.remotePolledAt.delete(m.attemptId);
    this.remoteLastOkAt.delete(m.attemptId);
    this.remoteMisses.delete(m.attemptId);
    this.remoteSilence.delete(m.attemptId);
    this.remoteLastAnswer.delete(m.attemptId);
    this.endPeerHold(m.attemptId, 'abandoned');
    // docs/specs/local-verify-peer-works-through-restart.md C.4: a restart that changed the verifier gives
    // the attempt back, once per entry for its stay in the queue (a new head is a new entry).
    let refunded = false;
    if (reason === 'lease-changed:verifier' && !entry.peerRefunded) {
      entry.remoteAttempts = Math.max(0, (entry.remoteAttempts ?? 1) - 1);
      entry.peerRefunded = true;
      refunded = true;
    }
    this.audit({ event: 'peer-attempt-abandoned', pr: entry.pr, peer: m.machineId, attemptId: m.attemptId, reason,
      ...(reason.startsWith('lease-changed:') ? { refunded, refunds: entry.peerRefunded ? 1 : 0 } : {}) });
    this.writePeerHold(); // this attempt must stop holding a restart now, not on the next tick
    const peer = this.configuredPeers().find((p) => p.machineId === m.machineId);
    if (o.cancel && peer && this.peerClient) {
      const cancel = m.slotId === undefined ? this.peerClient.cancel(peer, m.attemptId)
        : this.peerClient.cancel(peer, m.attemptId, m.slotId);
      void cancel.catch(() => undefined);
    }
    if (o.failure && peer) {
      const h = this.peerHealth.get(peer.machineId) ?? { consecutiveFailures: 0, openUntil: null, status: null, statusAt: 0 };
      this.peerHealth.set(peer.machineId, h);
      this.peerFailure(peer, h, reason);
    }
    // A `main` entry that comes back unreserved beside a newer pending one is covered by it.
    if (entry.kind === 'main' && this.queue.includes(entry) && this.queue.some((e) => e !== entry && e.kind === 'main' && !e.remote)) {
      this.queue.splice(this.queue.indexOf(entry), 1);
      this.audit({ event: 'main-replaced', oldHead: entry.headSha, newHead: this.queue.find((e) => e.kind === 'main' && !e.remote)!.headSha, why: 'peer-attempt-abandoned' });
    }
    this.persistQueue();
  }

  /**
   * Coordinator: a peer refused a `main` request because it could not confirm main contains the
   * head. Not a health failure, but never silent: after `mainUnconfirmedLimit` in a row the peer
   * is offered no `main` verify for `mainUnconfirmedPauseMs`, with one deduped signal.
   */
  private noteMainUnconfirmed(peer: PeerTarget, reason: string): void {
    const s = this.mainUnconfirmed.get(peer.machineId) ?? { count: 0, pausedUntil: 0 };
    s.count += 1;
    if (s.count >= PEER_LIMITS.mainUnconfirmedLimit) {
      s.count = 0;
      s.pausedUntil = this.now() + PEER_LIMITS.mainUnconfirmedPauseMs;
      s.raised = true;
      this.audit({ event: 'peer-main-paused', peer: peer.machineId, reason, untilMs: s.pausedUntil });
      try { this.seams.signal?.(`local-verify:peer-main-unconfirmed:${peer.machineId}`, {
        peer: peer.machineId, reason, until: new Date(s.pausedUntil).toISOString(),
        note: `The peer verifier ${peer.machineId} could not confirm that main contains the head it was asked to verify, ${PEER_LIMITS.mainUnconfirmedLimit} times in a row (last: ${reason}). It is offered no main verify for ${Math.round(PEER_LIMITS.mainUnconfirmedPauseMs / 60_000)} minutes; this machine runs them. Check the peer's GitHub read and its clone.`,
      }); } catch { /* @silent-fallback-ok: the audit row above still records the pause */ }
    }
    this.mainUnconfirmed.set(peer.machineId, s);
  }

  /** Coordinator: the `main` verify a peer is running for this machine, if any. */
  private remoteMain(): QueueEntry | undefined {
    return this.queue.find((e) => e.kind === 'main' && !!e.remote);
  }

  /** A parent failure is authoritative only for the attempt that actually admitted this child.
   * Never infer it from a main movement, a failed lookup, or another run of the same PR. */
  private parentFailed(record: LocalVerifyRecord, attempt: string): void {
    if (record.outcome !== 'failure' || record.kind === 'main' || record.baseRefName !== 'main' || !validParentAttempt(attempt)) return;
    for (const intent of this.stackIntents.values()) {
      if (intent.basePr !== record.pr || intent.baseHeadSha !== record.headSha
        || intent.observedMainSha !== record.baseSha || intent.parentAttemptId !== attempt) continue;
      intent.retirementReason = 'parent-failed';
      this.retireStackChild(intent);
    }
  }

  private retiringStack(e: Pick<QueueEntry, 'stack' | 'kind' | 'pr' | 'headSha' | 'peerAttempt'>): StackIntent | undefined {
    if (!e.stack || e.peerAttempt || e.kind) return undefined;
    const i = this.stackIntents.get(e.pr + ':' + e.headSha);
    return i?.retirementReason && i.basePr === e.stack.basePr && i.baseHeadSha === e.stack.baseHeadSha
      && i.observedMainSha === e.stack.observedMainSha ? i : undefined;
  }

  /** Persist the failed dependency before signalling. A peer must prove exit before the
   * queue gives up its marker. Local teardown is completed by onExit, never by a timer. */
  private retireStackChild(intent: StackIntent): void {
    const reason = intent.retirementReason;
    const row=this.pairs.forAttempt(intent.parentAttemptId);
    if (row?.child.kind==='local' && this.pairs.outcome(row).sendArmed && !this.localEvidence(row)
        && this.inFlight?.token!==row.child.attemptId) return;
    if (!reason || this.stopped || !this.persistStackIntents()) return;
    const lease = this.leaseState();
    if (!lease.holds || (this.leaseView && lease.epoch === null) || lease.holder !== this.cfg.machineId) return;
    const local = this.inFlight;
    if (local && this.retiringStack(local.entry) === intent) {
      if (!local.cancelled && !local.settled && !local.exitObserved) this.cancelInFlight(reason);
      return;
    }
    const entry = this.queue.find(e => this.retiringStack(e) === intent);
    if (entry?.remote) {
      this.checkPeerBases(entry.remote);
      return;
    }
    if (entry) {
      const index = this.queue.indexOf(entry);
      this.queue.splice(index, 1);
      if (!this.persistQueue()) { this.queue.splice(index, 0, entry); return; }
    }
    this.stackFallback(intent.pr, intent.headSha, reason === 'parent-failed'
      ? (entry ? 'base-not-green' : 'base-red') : reason);
  }

  // Coordinator only. A closure or a proven base change may retire an ordinary peer reservation.
  private readonly peerPrRevision = new WeakMap<RemoteMarker, number>();

  private notePeerPrState(pr: number): void {
    for (const e of this.queue) {
      const m = e.remote;
      if (!m || e.pr !== pr || e.kind || e.stack || m.trialReceiptExpected || e.baseRefName !== 'main') continue;
      this.peerPrRevision.set(m, (this.peerPrRevision.get(m) ?? 0) + 1);

    }
  }

  private readonly checkingPeer = new WeakSet<RemoteMarker>();
  private readonly pendingPeerCheck = new WeakSet<RemoteMarker>();
  private readonly ordinaryPeerRead = new WeakSet<RemoteMarker>();
  private readonly peerReads = new WeakMap<RemoteMarker, Set<string>>();
  private peerHeadRead?: Promise<string | null>;

  private endpointDigest(url: string): string {
    return crypto.createHash('sha256').update(url).digest('hex');
  }

  private pairExit(row:PairReservation, peer:PeerTarget, status:PeerStatus|null, marker:RemoteMarker,
    result:PeerResult, authenticated:boolean):boolean {
    const single=row.child.kind==='local' && row.parent.slotId===undefined;
    if (single && (marker.machineId!==row.parent.machineId || peer.slots!==undefined
        || !this.configuredPeers().some(p=>p.machineId===marker.machineId && p.url===peer.url && p.slots===undefined)
        || !status?.signerKeyHash || !this.peerPinned(marker.machineId,status.signerKeyHash))) return false;
    return pairTerminalExited(status,marker,result,authenticated,single);
  }

  private samePeer(m: RemoteMarker, peer: PeerTarget): boolean {
    return m.endpointDigest === this.endpointDigest(peer.url)
      && this.configuredPeers().some(p => p.machineId === m.machineId && p.url === peer.url);
  }

  private peerCompletionVerified(res: Extract<PeerResult, { state: 'done' }>, m: RemoteMarker): boolean {
    const lease = this.leaseState();
    const why = importRefusal(res.record, m, {
      repo: this.cfg.repo, verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
      holdsLease: lease.holds, leaseEpoch: lease.epoch, coordinatorMachineId: this.cfg.machineId,
      adoptionOn: this.peerWorksThroughRestartOn() && carrierScale(m) === 1,
      knownHelpers: [...new Set([...(this.peerHealth.get(m.machineId)?.status?.helpers ?? []),
        ...this.borrowedCall<string[]>('peer-helpers', b => b.peerHelpersSeen(m.machineId), [])])],
    }) ?? this.peerResultUnverified(res, m, m.machineId);
    if (why) this.audit({ event: 'peer-retirement-rejected', attemptId: m.attemptId, reason: why });
    return !why;
  }

  private async onePeerRead<T>(m: RemoteMarker, phase: string, read: () => Promise<T>, until: number): Promise<T | null> {
    const active = this.peerReads.get(m) ?? new Set<string>();
    if (active.has(phase) || this.now() >= until) return null;
    this.peerReads.set(m, active);
    active.add(phase);
    const pending = Promise.resolve().then(read).finally(() => {
      active.delete(phase);
      if (!this.checkingPeer.has(m) && !this.ordinaryPeerRead.has(m) && this.pendingPeerCheck.delete(m)) this.checkPeerBases(m);
    });
    return this.peerEvidence(pending, Math.min(6000, until - this.now()), () =>
      this.audit({ event: 'peer-base-timeout', phase, attemptId: m.attemptId, pr: m.dispatched.pr }));
  }
  private readonly inspectingBase = new WeakSet<RemoteMarker>();
  private readonly keptPeerBase = new WeakMap<RemoteMarker, string>();

  private checkPeerBases(only?: RemoteMarker): void {
    if (this.stopped || this.cfg.peerOnly || !this.peerClient) return;
    const lease = this.leaseState();
    if (!lease.holds || lease.epoch === null || lease.holder !== this.cfg.machineId) return;
    // The lease is unavailable early in boot. Judge restored plans only after the
    // coordinator holds a known epoch, before any ordinary poll can import a child.
    for (const e of this.queue) {
      if (!e.remote || !e.stack?.train || (only && only !== e.remote)) continue;
      const intent = this.stackIntents.get(e.pr + ':' + e.headSha);
      if (intent && !intent.retirementReason && !this.trainLeaseMatches(e.stack.train))
        intent.retirementReason = 'train-lease-changed';
    }
    // A pair cannot use stale retirement's vacant-slot shortcut. Its terminal
    // answer is inspected through pollPeers even after the parent fails.
    const candidates = this.queue.filter(e => e.remote && !this.pairs.forAttempt(e.remote.attemptId) && (!only || e.remote === only) && !e.kind && !e.remote.dispatched.kind
      && ((e.remote.state === 'accepted' && !e.remote.dispatched.stackPin && !e.stack)
        || (this.retiringStack(e) && !stackImportProblem(e, e.remote, e)))
      && !e.remote.trialReceiptExpected && !e.peerAttempt
      && !e.smallPeerTrial && !e.preflightReplay && e.baseRefName === 'main');
    if (!candidates.length) return;
    const revision = this.retriedMainHeadRevision;
    const until = this.now() + 25_000;
    const head = () => {
      if (!this.seams.baseHead) return Promise.resolve(null);
      if (!this.peerHeadRead) this.peerHeadRead = Promise.resolve().then(() => this.seams.baseHead!('main'))
        .finally(() => { this.peerHeadRead = undefined; });
      return this.peerEvidence(this.peerHeadRead, 6000, () => this.audit({ event: 'peer-base-timeout', phase: 'main' }));
    };
    candidates.forEach(async entry => {
      const m = entry.remote!;
      const peer = this.configuredPeers().find(p => p.machineId === m.machineId);
      if (this.checkingPeer.has(m) || this.ordinaryPeerRead.has(m)) { this.pendingPeerCheck.add(m); return; }
      if (!peer || !this.samePeer(m, peer)) return;
      if (this.peerReads.get(m)?.has('cancel') || this.peerReads.get(m)?.has('result')) {
        this.pendingPeerCheck.add(m);
        return;
      }
      this.checkingPeer.add(m);
      const d = m.dispatched;
      const prRevision = this.peerPrRevision.get(m);
      const retiring = this.retiringStack(entry);
      const current = () => {
        const l = this.leaseState();
        return this.now() < until && !this.stopped && !this.restoring && this.retriedMainHeadRevision === revision
          && l.holds && l.epoch === lease.epoch && l.holder === lease.holder
          && markerCurrent(m, l, this.peerWorksThroughRestartOn() && carrierScale(m) === 1)
          && entry.remote === m && this.queue.includes(entry) && this.peerPrRevision.get(m) === prRevision
          && d.pr === entry.pr && d.headSha === entry.headSha && d.baseSha === entry.baseSha
          && d.baseRefName === entry.baseRefName && d.policyHash === this.policyHash && d.verifierVersion === this.cfg.verifierVersion
          && this.samePeer(m, peer) && this.retiringStack(entry) === retiring
          && (!retiring || !stackImportProblem(entry, m, entry));
      };
      try {
        if (retiring) {
          if (!current() || !this.persistStackIntents()) return;
          this.inspectingBase.add(m);
          await this.inspectPeerBase(entry, m, peer, retiring.observedMainSha, false, current, until, retiring);
          return;
        }
        const [main, open] = await Promise.all([head().catch(() => null), this.onePeerRead(m, 'open', () => this.seams.isPrOpen(entry.pr), until)]);
        if (!current()) return;
        if (this.ordinaryPeerRead.has(m)) { this.pendingPeerCheck.add(m); return; }
        if (open === null || (open && !m.staleRetiring && (!main || !isValidSha(main)))) {
          this.audit({ event: 'peer-base-check', pr: entry.pr, attemptId: m.attemptId, reason: open === null ? 'pr-state-unreadable' : 'main-unreadable' });
          return;
        }
        if (open && !m.staleRetiring && main && (main === d.baseSha || this.keptPeerBase.get(m) === main)) return;
        this.inspectingBase.add(m);
        await this.inspectPeerBase(entry, m, peer, main ?? '', open === false, current, until);
      } catch (err) {
        this.audit({ event: 'peer-base-check-error', pr: entry.pr, attemptId: m.attemptId, detail: String(err).slice(0, 140) });
      } finally {
        this.inspectingBase.delete(m);
        this.checkingPeer.delete(m);
        if (this.now() >= until) this.audit({ event: 'peer-base-timeout', phase: 'pass', attemptId: m.attemptId });
        if (this.pendingPeerCheck.delete(m)) this.checkPeerBases(m);
      }
    });
  }

  private async peerEvidence<T>(read: Promise<T>, ms = 6000, expired?: () => void): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([read, new Promise<null>(resolve => {
        timer = setTimeout(() => { expired?.(); resolve(null); }, ms);
        timer.unref?.();
      })]);
    } finally { clearTimeout(timer); }
  }

  private async inspectPeerBase(entry: QueueEntry, m: RemoteMarker, peer: PeerTarget, main: string, closed: boolean, current: () => boolean, until: number, retiring?: StackIntent): Promise<void> {
    const client = this.peerClient!;
    const id = m.attemptId;
    const old = m.dispatched.baseSha;
    const log = (reason: string, target = main) => this.audit({ event: 'peer-base-check', pr: entry.pr,
      headSha: entry.headSha, peer: m.machineId, attemptId: id, testedBaseSha: old, mainSha: target, reason });
    const blocked = () => (this.operatorHeld(entry.pr) || this.verifierHold || this.blockedBy || this.mergeHold
      || this.holdFor(entry.pr).hold || this.notePause() || this.plannedGapHolds(entry, m.machineId)
      || this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, ...entry, policyHash: this.policyHash }))
      || entry.preflightBypassRetry || entry.ruleTestsBypassRetry
      || retireExclusion(entry, { trial: false, newMain: '' }) !== null);
    const read = <T>(phase: string, fn: () => Promise<T>) => this.onePeerRead(m, phase, fn, until);
    const cancelAttempt = () => m.slotId === undefined ? client.cancel(peer, id) : client.cancel(peer, id, m.slotId);
    const result = () => read('result', async () => {
      const reply = await (m.slotId === undefined ? client.result(peer, id) : client.result(peer, id, m.slotId));
      return reply && reply.state !== 'unknown' && reply.slotId !== m.slotId ? null : reply;
    });
    let answer = m.staleRetiring || retiring ? await result() : null;
    if (!current()) return;
    const keepLive = (reason: string) => {
      if (m.staleRetiring && answer?.state === 'running') {
        const target = m.staleRetiring;
        delete m.staleRetiring;
        if (!this.persistQueue()) { m.staleRetiring = target; return log('keep-unpersisted'); }
      }
      this.keptPeerBase.set(m, main);
      log(reason);
    };
    if (retiring) {
      // A late acceptance may still arrive for a send in progress. Only a positive
      // running answer permits signalling this exact child; unknown alone never does.
      if (answer?.state === 'running') {
        log(retiring.retirementReason + '-cancel-requested');
        await read('cancel', async () => current() ? cancelAttempt() : null);
        if (!current() || this.peerReads.get(m)?.has('cancel')) return;
        answer = await result();
      } else if (answer?.state === 'unknown' && m.state === 'sending'
        && (this.dispatchRunning || this.now() - m.sentAt <= PEER_LIMITS.unknownGraceMs)) return log('send-unconfirmed');
    } else if (!m.staleRetiring || answer?.state === 'running') {
      if (!closed) {
        if (!isValidSha(main)) return log('main-unreadable');
        if (main === old) return keepLive('current');
        if (blocked() || !this.seams.commitInfo) return log('ineligible');
        const info = this.seams.commitInfo!.bind(this.seams);
        const [a, b] = await Promise.all([read('tested-tree', () => info(old)), read('new-tree', () => info(main))]);
        if (!current()) return;
        if (!a?.tree || !b?.tree || !isValidSha(a.tree) || !isValidSha(b.tree)) return log('unreadable');
        const release = releaseCollapsesInto(b, new Set([old])) === old;
        const priorProof = m.staleReleaseProven;
        if (priorProof?.attempt === id && priorProof.base === old && priorProof.head === main && priorProof.tree === b.tree
            && /^[a-f0-9]{64}$/.test(priorProof.digest)) return keepLive('release-only-proven-earlier');
        if (release && b.releaseDelta) {
          m.staleReleaseProven = { attempt: id, base: old, head: main, tree: b.tree, digest: b.releaseDelta };
          if (!this.persistQueue()) log('proof-unpersisted');
        }
        if (release || treeVerdict(a.tree, b.tree) === 'equal') {
          return keepLive(release ? 'release-only' : 'equal');
        }
        if (b.parents.length === 1 && b.parents[0] === old && /^chore: release v\S+ \[skip ci\]$/.test(b.subject.trim())
            && !b.releaseDelta) return log('release-unproved');
        const fresh = await read('base', () => this.seams.baseHead!('main'));
        if (!current() || fresh !== main || blocked()) return log('changed-during-proof');
      }
      const openNow = await read('open', () => this.seams.isPrOpen(entry.pr));
      if (!current() || openNow !== !closed) return log('pr-state-changed');
      const running = await result();
      if (!current() || blocked()) return log('changed-before-cancel');
      if (closed && running?.state === 'done') {
        answer = running; // Confirm a free slot now, without signalling a finished child.
      } else {
        if (running?.state !== 'running') return log('changed-before-cancel');
        const prior = m.staleRetiring;
        m.staleRetiring = closed ? 'closed' : main;
        if (!this.persistQueue()) { m.staleRetiring = prior; return log('intent-unpersisted'); }
        log(closed ? 'closed-cancel-requested' : 'cancel-requested');
        await read('cancel', async () => current() && !blocked() ? cancelAttempt() : null);
        if (!current() || this.peerReads.get(m)?.has('cancel')) return;
        answer = await result();
      }
    }
    if (!current()) return;
    if (answer?.state !== 'unknown' && !((closed || retiring) && answer?.state === 'done')) {
      if (answer?.state === 'done') this.remotePolledAt.delete(id);
      return log('exit-unconfirmed');
    }
    if (answer?.state === 'done' && !this.peerCompletionVerified(answer, m)) return;
    // peerCancel clears current before the process group actually leaves.
    const deadline = this.now() + LOCAL_VERIFY_LIMITS.cancelGraceMs + 2000;
    const pause = this.seams.setTimer ?? ((fn: () => void, ms: number) => { setTimeout(fn, ms).unref?.(); });
    for (let n = 0; n <= 12; n++) {
      const status = await read('status', () => client.status(peer));
      if (!current()) return;
      if (!status || status.policyHash !== this.policyHash || status.verifierVersion !== this.cfg.verifierVersion) return log('status-unconfirmed');
      if (peerAttemptExited(status, m)) {
        if (retiring?.retirementReason) {
          const index = this.queue.indexOf(entry);
          this.queue.splice(index, 1);
          if (!this.persistQueue()) { this.queue.splice(index, 0, entry); return log('child-exit-unpersisted'); }
          this.abandonRemote(entry, retiring.retirementReason, { failure: false, cancel: false });
          log('child-exit-confirmed');
          this.stackFallback(entry.pr, entry.headSha, retiring.retirementReason);
          this.pump();
          return;
        }
        const open = await read('open', () => this.seams.isPrOpen(entry.pr));
        if (!current() || open === null) return log('pr-state-unconfirmed');
        if (blocked()) return log('exit-confirmed-held');
        if (!open || (m.staleRetiring === 'closed' && answer.state !== 'done')) {
          // A reopened PR must qualify again. Never replay a withdrawn reservation.
          const index = this.queue.indexOf(entry);
          this.queue.splice(index, 1);
          if (!this.persistQueue()) { this.queue.splice(index, 0, entry); return log('closure-unpersisted'); }
          this.abandonRemote(entry, 'pr-closed', { failure: false, cancel: false });
          log('closed-retired');
          this.pump();
          return;
        }
        if (answer.state === 'done') { this.remotePolledAt.delete(id); return log('reopened-completed'); }
        const fresh = this.seams.baseHead && await read('base', () => this.seams.baseHead!('main'));
        if (!current() || !fresh || !isValidSha(fresh)) return log('base-unconfirmed');
        if (blocked()) return log('exit-confirmed-held');
        const saved = { baseSha: entry.baseSha, baseResolvedAt: entry.baseResolvedAt, remoteAttempts: entry.remoteAttempts, remote: m };
        entry.baseSha = fresh;
        entry.baseResolvedAt = 0;
        entry.remoteAttempts = Math.max(0, (entry.remoteAttempts ?? 1) - 1);
        entry.remote = undefined;
        if (!this.persistQueue()) { Object.assign(entry, saved); return log('replacement-unpersisted', fresh); }
        entry.remote = m; // synchronous cleanup only, no second cancel or refund
        this.abandonRemote(entry, 'stale-base', { failure: false, cancel: false });
        const h = this.peerHealth.get(peer.machineId);
        if (h) h.statusAt = 0;
        log('replacement-ready', fresh);
        this.pump();
        return;
      }
      if (n === 12 || this.now() >= deadline) break;
      await new Promise<void>(resolve => pause(resolve, 1000));
      if (!current()) return;
    }
    log('teardown-pending');
  }

  /* @self-action-controller: local-verify-peer-poll */
  /** Coordinator: poll each reserved entry's attempt (bounded rate) and import, reclaim or abandon. */
  /** A new epoch can recover capacity, never import or adopt the previous epoch's result. */
  private async retireOldPair(entry: QueueEntry, m: RemoteMarker, pair: PairReservation,
    peer: PeerTarget, epoch: number): Promise<void> {
    const client = this.peerClient;
    const saved = m.attemptId===pair.parent.attemptId ? pair.parent : m.attemptId===pair.child.attemptId ? pair.child
      : this.pairs.outcome(pair).fast?.find(f=>f.marker.attemptId===m.attemptId)?.marker;
    if (!saved) return;
    const current = () => {
      const l = this.leaseState();
      return !this.stopped && !this.restoring && !this.pairs.unreadable && this.peerClient === client
        && l.holds && l.holder === this.cfg.machineId && l.epoch === epoch && epoch > pair.plan.leaseEpoch
        && pair.plan.leaseHolder === this.cfg.machineId && this.samePeer(saved,peer)
        && this.queue.includes(entry) && entry.remote === m && m.requestDigest === saved.requestDigest
        && m.machineId === saved.machineId && m.slotId === saved.slotId // Both identities must match the original plan even after adoption.
        && dispatchedAtEpoch(m, pair.plan.leaseEpoch) && dispatchedAtEpoch(saved, pair.plan.leaseEpoch);
    };
    if (!client || !current()) return;
    const result = await client.result(peer,saved.attemptId,saved.slotId).catch(() => null);
    if (!current() || result?.state !== 'done') return;
    const record = result.record;
    if (!validateRecord(record).ok || record.repo !== this.cfg.repo
      || record.attempt?.coordinatorMachineId !== pair.plan.leaseHolder
      || record.verifierVersion !== this.cfg.verifierVersion || record.policyHash !== this.policyHash
      || peerRecordScaleRefusal(record,saved) || this.peerResultUnverified(result,saved,peer.machineId)) return;
    const status = await client.status(peer).catch(() => null);
    if (!current() || !this.pairExit(pair,peer,status,saved,result,!this.peerResultUnverified(result,saved,peer.machineId))
      || !this.pairs.terminal(pair,saved,result)) return;
    if (!this.pairs.finish(pair,'fallback','lease-changed')) return;
    this.pairs.event(pair,'retired',saved,record.outcome);
    this.abandonRemote(entry,'pair-lease-retired',{failure:false,cancel:false});
    if (entry.stack && !entry.remote) this.unstackEntry(entry,'pair-lease-retired');
  }

  private async pollPeers(): Promise<void> {
    if (this.pollRunning || this.cfg.peerOnly) return;
    const reserved = this.queue.filter((e) => e.remote);
    this.pollRunning = true;
    this.checkPeerBases();
    try {
      // A slow completion lookup must never delay the next machine's inspection.
      const pollOne = async (entry: QueueEntry) => {
        const m = entry.remote;
        if (!m) return;
        const pinned = this.configuredPeers().find(p => p.machineId === m.machineId);
        if (m.endpointDigest !== undefined && (!pinned || !this.samePeer(m, pinned))) {
          this.audit({ event: 'peer-endpoint-mismatch', attemptId: m.attemptId });
          return;
        }
        if (this.inspectingBase.has(m) || this.peerReads.get(m)?.has('result') || this.peerReads.get(m)?.has('cancel')) return;
        const now = this.now();
        const lease = this.leaseState();
        // docs/specs/local-verify-peer-works-through-restart.md C.3: current, wait, adopt or abandon. With
        // the setting off every lease change abandons and cancels as before (`lease-changed:disabled`).
        const decision = markerEpochDecision(m, {
          // CMT-2085 D1: a scaled attempt is never restart-through eligible, whatever the switch says.
          enabled: this.peerWorksThroughRestartOn() && carrierScale(m) === 1, lease, self: this.cfg.machineId, holding: this.trust().holding,
          entry: this.queue.includes(entry) ? entry : null, verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
        });
        const retiring = this.retiringStack(entry);
        const pair=this.pairs.forAttempt(m.attemptId);
        if (this.pairs.unreadable && !entry.kind) return;
        if (pair && !this.trainLeaseMatches(pair.plan)) {
          if (now - (this.remotePolledAt.get(m.attemptId) ?? 0) < PEER_LIMITS.pollMs) return;
          this.remotePolledAt.set(m.attemptId, now);
          try {
            if (pinned && lease.epoch !== null) await this.retireOldPair(entry,m,pair,pinned,lease.epoch);
          } finally {
            if (!this.stopped && entry.remote === m && this.queue.includes(entry))
              this.pairs.event(pair,'reconciliation-needed',m,'lease-changed');
          }
          return;
        }
        const disputed = !!pair || !!retiring || !!m.staleRetiring || (m.endpointDigest === undefined && !entry.kind && !entry.stack
          && !m.dispatched.stackPin && !m.trialReceiptExpected && entry.baseRefName === 'main');
        if (disputed && (!pinned || decision.action === 'wait' || decision.action === 'abandon')) {
          this.audit({ event: 'peer-reconciliation-needed', attemptId: m.attemptId, reason: pinned ? decision.action : 'missing-peer' });
          return;
        }
        if (decision.action === 'abandon') { this.abandonRemote(entry, decision.reason, { failure: false, cancel: true }); return; }
        if (decision.action === 'adopt') {
          m.adoptedEpoch = decision.toEpoch;
          if (!this.persistQueue()) {
            m.adoptedEpoch = decision.fromEpoch ?? undefined;
            this.audit({ event: 'peer-reconciliation-needed', attemptId: m.attemptId, reason: 'adoption-unpersisted' });
            return;
          }
          this.audit({ event: 'peer-attempt-adopted', pr: entry.pr, attemptId: m.attemptId, fromEpoch: decision.fromEpoch, toEpoch: decision.toEpoch });
        }
        if (retiring && !pair) {
          if (decision.action === 'adopt') this.checkPeerBases(m);
          return;
        }
        const trialReceipt = m.trialReceiptExpected ? receivedTrial(this.cfg.stateDir, m.attemptId) : null;
        if (decision.action !== 'wait' && trialReceipt?.receipt.outcome === 'capacity') {
          this.abandonRemote(entry, 'small-peer-capacity', { failure: false, cancel: false });
          return;
        }
        const waiting = decision.action === 'wait';
        if (decision.action === 'wait') {
          const key = `${m.attemptId}:${lease.epoch}`;
          if (!this.adoptionWaitAudited.has(key)) {
            if (this.adoptionWaitAudited.size >= 200) this.adoptionWaitAudited.clear(); // bounded dedupe (a re-audit is harmless)
            this.adoptionWaitAudited.add(key);
            this.audit({ event: 'peer-attempt-adoption-waiting', pr: entry.pr, attemptId: m.attemptId, epoch: lease.epoch, why: decision.why });
          }
          // A waiting attempt is judged like any other from the review point on (adoption never resets sentAt).
          if (now - m.sentAt <= remoteRunBoundMs(m)) return;
        }
        const peer = this.configuredPeers().find((p) => p.machineId === m.machineId);
        if (disputed && (!peer || !this.peerClient)) return;
        if (!peer || !this.peerClient) { this.abandonRemote(entry, 'peer-not-configured', { failure: false, cancel: false }); return; }
        if (this.inspectingBase.has(m)) return;
        if (now - (this.remotePolledAt.get(m.attemptId) ?? 0) < PEER_LIMITS.pollMs) return;
        this.ordinaryPeerRead.add(m);
        try {
          this.remotePolledAt.set(m.attemptId, now);
          const reply = await (m.slotId === undefined ? this.peerClient.result(peer, m.attemptId)
            : this.peerClient.result(peer, m.attemptId, m.slotId)).catch(() => null);
          const res = reply && reply.state !== 'unknown' && reply.slotId !== m.slotId ? null : reply;
          if (entry.remote !== m || !this.queue.includes(entry)) {
            this.audit({ event: 'peer-late-answer', attemptId: m.attemptId });
            return;
          }
          if (!pair && this.retiringStack(entry)) { this.pendingPeerCheck.add(m); return; }
          if (m.endpointDigest !== undefined && !this.samePeer(m, peer)) return;
          if (res && res.state !== 'unknown') {
            this.remoteLastOkAt.set(m.attemptId, this.now());
            // Any real answer ends the silence run here, before the completion and waiting paths that
            // return early, so a finished result is never taken back as silent.
            this.remoteSilence.delete(m.attemptId);
          }
          if (res) this.noteRemoteAnswer(m.attemptId, res);
          if (!this.queue.includes(entry)) {
            this.abandonRemote(entry, 'entry-no-longer-queued', { failure: false, cancel: true });
            return;
          }
          if (pair) {
            if (res?.state!=='done' || !this.peerCompletionVerified(res,m) || peerRecordScaleRefusal(res.record,m)) return;
            const snapshot=await this.peerClient.status(peer).catch(()=>null);
            if (this.stopped || this.restoring || entry.remote!==m || !this.queue.includes(entry)
              || !this.samePeer(m,peer) || !this.trainLeaseMatches(pair.plan)
              || !this.pairExit(pair,peer,snapshot,m,res,this.peerCompletionVerified(res,m))
              || !this.pairs.terminal(pair,m,res)) return;
            if (pair.orderedPeerId && m.attemptId!==pair.child.attemptId && this.checkedFront(pair)<0)
              this.retireOrdered(pair,'predecessor-not-green');
            const retirement=this.retiringStack(entry);
            if (retirement || (m.attemptId===pair.child.attemptId && this.pairs.outcome(pair).disposition==='fallback')) {
              this.abandonRemote(entry,'pair-retired',{failure:false,cancel:false});
              this.unstackEntry(entry,retirement?.retirementReason ?? 'pair-retired');
              return;
            }
          }
          if (!waiting && res?.state === 'done' && !entry.kind && !entry.stack && !m.trialReceiptExpected
              && !m.dispatched.stackPin && entry.baseRefName === 'main') {
            const before = this.peerPrRevision.get(m);
            const open = await this.onePeerRead(m, 'completion-open', () => this.seams.isPrOpen(entry.pr), this.now() + 6000).catch(() => null);
            if (pair && open===false && !this.stopped && !this.restoring && entry.remote===m
                && this.queue.includes(entry) && before===this.peerPrRevision.get(m)
                && this.samePeer(m,peer) && this.trainLeaseMatches(pair.plan)) {
              if (pair.orderedPeerId) this.retireOrdered(pair,'predecessor-withdrawn');
              // Signed terminal and matching slot exit are already durable.
              // A closed parent cannot grant speculative credit here.
              const intent=this.stackIntents.get(`${pair.child.dispatched.pr}:${pair.child.dispatched.headSha}`);
              if (intent?.parentAttemptId===m.attemptId) {
                intent.retirementReason='parent-attempt-mismatch';
                if (!this.persistStackIntents()) return;
                this.retireStackChild(intent);
              }
              const index=this.queue.indexOf(entry);
              if (index<0) return;
              this.queue.splice(index,1);
              if (!this.persistQueue()) {this.queue.splice(index,0,entry); return;}
              this.abandonRemote(entry,'pr-closed',{failure:false,cancel:false});
              this.pump();
              return;
            }
            if (open !== true || entry.remote !== m || !this.queue.includes(entry) || before !== this.peerPrRevision.get(m)
                || (m.endpointDigest !== undefined && !this.samePeer(m, peer))) {
              this.remotePolledAt.delete(m.attemptId);
              if (open === false) this.pendingPeerCheck.add(m);
              return;
            }
          }
          if (disputed && res?.state !== 'done') return;
          const age = this.now() - m.sentAt;
          if (waiting) {
            // Never imported while waiting. A finished answer stays on the peer until the backstop; a running
            // one is kept only while it progresses (spec E).
            const ends = res && res.state === 'done' ? this.remoteAttemptEnds(m, age, null, true)
              : this.remoteAttemptEnds(m, age, res && res.state === 'running' ? res.progress ?? null : null);
            if (ends) this.abandonRemote(entry, 'lease-changed:wait-run-bound', { failure: false, cancel: true });
            return;
          }
          const h = this.peerHealth.get(peer.machineId) ?? { consecutiveFailures: 0, openUntil: null, status: null, statusAt: 0 };
          this.peerHealth.set(peer.machineId, h);
          // Main stopped being healthy while the peer holds its verify: the verdict would not be
          // taken (see the import below), so the run is ended now and the coordinator runs it.
          if (entry.kind === 'main' && !this.health.isHealthy() && !(res && res.state === 'done')) {
            this.audit({ event: 'peer-main-unjudged', peer: peer.machineId, attemptId: m.attemptId, headSha: entry.headSha, outcome: null, state: this.health.snapshot().state });
            this.abandonRemote(entry, 'main-not-healthy', { failure: false, cancel: true });
            return;
          }
          // A `main` reservation blocks every other `main` verify: a peer that stopped answering
          // gives it back within minutes, never at the run bound.
          // Two unanswered polls in a row, so one miss after this machine itself was paused never ends a healthy run.
          const misses = res === null || res.state === 'unknown' ? (this.remoteMisses.get(m.attemptId) ?? 0) + 1 : 0;
          if (misses > 0) this.remoteMisses.set(m.attemptId, misses); else this.remoteMisses.delete(m.attemptId);
          // An unbroken run of failed polls: a gap longer than two poll intervals starts the run again,
          // so a coordinator that stopped polling never counts its own gap as the peer's silence.
          const run = this.remoteSilence.get(m.attemptId);
          if (misses === 0) this.remoteSilence.delete(m.attemptId);
          else this.remoteSilence.set(m.attemptId, run && now - run.lastAt <= 2 * PEER_LIMITS.pollMs ? { ...run, lastAt: now } : { since: now, lastAt: now });
          if (entry.kind === 'main' && misses >= 2
            && this.now() - Math.max(this.remoteLastOkAt.get(m.attemptId) ?? m.sentAt, this.queueRestoredAt) > PEER_LIMITS.mainSilentMs) {
            this.abandonRemote(entry, 'main-peer-silent', { failure: true, cancel: true });
            return;
          }
          // An accepted ordinary PR, in confirmed travel fallback (the routine dispatch policy is on, names
          // this peer as preferred, and sets reserveOrdinaryForPreferredPeer to false explicitly; a missing
          // value is not confirmation), whose peer has failed every result poll for ordinarySilentMs is taken
          // back: remote attempts spent (it never goes to another peer), cancelled there, run here. The
          // lease must still be held at the epoch read before the poll, by this machine.
          const silence = this.remoteSilence.get(m.attemptId);
          if (!entry.kind && !entry.stack && !m.dispatched.stackPin && !m.trialReceiptExpected && entry.baseRefName === 'main'
            && m.state === 'accepted' && !this.restoring && silence && silence.lastAt - silence.since >= PEER_LIMITS.ordinarySilentMs
            && this.ordinaryTravelFallback(m.machineId)) {
            const leaseNow = this.leaseState();
            if (!leaseNow.holds || leaseNow.epoch !== lease.epoch
              || !markerCurrent(m, leaseNow, this.peerWorksThroughRestartOn() && carrierScale(m) === 1)) return;
            // Durable first: the retirement is saved before the hold ends or the cancel is sent. If the
            // save fails, the marker and attempts stay as they were (local dispatch stays blocked), so a
            // reboot restores an attempt that was never retired, never one that was retired twice over.
            const attemptsBefore = entry.remoteAttempts;
            entry.remote = undefined;
            entry.remoteAttempts = PEER_LIMITS.maxAttemptsPerEntry;
            const saved = this.persistQueue();
            entry.remote = m;
            if (saved) {
              this.abandonRemote(entry, 'ordinary-peer-silent', { failure: false, cancel: true });
              return;
            }
            // Not saved: the attempt stays the peer's and the existing rules below still apply, so a
            // queue that cannot be written never holds the PR past the run bound.
            entry.remoteAttempts = attemptsBefore;
            if (!silence.unsavedNoted) { // once per silence run; persistQueue already audits each failed write
              silence.unsavedNoted = true;
              this.audit({ event: 'peer-take-back-unsaved', pr: entry.pr, peer: m.machineId, attemptId: m.attemptId });
            }
          }
          if (res === null) {
            // CMT-2085 D1: a scaled attempt is never restart-through eligible; its scaled run bound is its single deadline.
            if (age > remoteRunBoundMs(m) && (carrierScale(m) > 1 || this.remoteAttemptEnds(m, age, null))) this.abandonRemote(entry, 'unreachable-past-run-bound', { failure: true, cancel: true });
            else this.peerFailure(peer, h, 'result-unreachable');
            return;
          }
          if (res.state === 'unknown') {
            if (age > PEER_LIMITS.unknownGraceMs) this.abandonRemote(entry, 'unknown-attempt', { failure: true, cancel: true });
            return;
          }
          if (res.state === 'running') {
            // Spec E: with the setting on, the review point judges progress; off, it ends the attempt as before.
            if (age > remoteRunBoundMs(m) && (carrierScale(m) > 1 || this.remoteAttemptEnds(m, age, res.progress ?? null))) this.abandonRemote(entry, 'run-bound', { failure: true, cancel: true });
            else if (m.state === 'sending') { m.state = 'accepted'; this.persistQueue(); }
            return;
          }
          // The lease is read again NOW (the result fetch awaited): a lease lost or moved meanwhile imports nothing.
          const leaseNow = this.leaseState();
          const adoptionOn = this.peerWorksThroughRestartOn() && carrierScale(m) === 1; // CMT-2085 D1: never for a scaled attempt
          const why = importRefusal(res.record, m, { repo: this.cfg.repo, verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash, holdsLease: leaseNow.holds, leaseEpoch: leaseNow.epoch, coordinatorMachineId: this.cfg.machineId, adoptionOn,
            // A record's borrowed helper must be one the peer itself reported as its own.
            knownHelpers: [...new Set([...(this.peerHealth.get(peer.machineId)?.status?.helpers ?? []), ...this.borrowedCall<string[]>('peer-helpers', (b) => b.peerHelpersSeen(peer.machineId), [])])] });
          // Spec C.5: the lease moved during the result fetch. Not a peer failure: the next poll decides again (C.3).
          if (adoptionOn && ((why === 'lease-epoch-changed' && !markerCurrent(m, leaseNow, true)) || why === 'not-lease-holder')) {
            this.remotePolledAt.delete(m.attemptId);
            return;
          }
          if (why) {
            this.audit({ event: 'peer-record-rejected', pr: entry.pr, peer: peer.machineId, attemptId: m.attemptId, reason: why });
            if (disputed) return;
            // A version or policy skew (an attempt that spans an upgrade) is not the peer's fault (SEC-113 D1).
            const skew = why === 'verifier-mismatch' || why === 'policy-mismatch';
            this.abandonRemote(entry, `rejected:${why}`, { failure: !skew, cancel: false });
            return;
          }
          // SEC-113 D1: the signature is checked AFTER the field checks, on the raw body as received,
          // with the coordinator's receive time and a fresh (uncached) pinned-key lookup.
          const unverified = this.peerResultUnverified(res, m, peer.machineId);
          if (unverified) {
            this.audit({ event: 'peer-result-unverified', pr: entry.pr, peer: peer.machineId, attemptId: m.attemptId, reason: unverified });
            if (disputed) return;
            this.peerLastRefusal.set(peer.machineId, unverified);
            entry.remoteAttempts = PEER_LIMITS.maxAttemptsPerEntry; // the entry runs here, never on another peer
            this.abandonRemote(entry, `unverified:${unverified}`, { failure: true, cancel: false });
            if (unverified === 'signature-bad' || unverified === 'request-mismatch') this.notePeerResultTampered(peer, h, unverified);
            return;
          }
          // CMT-2085 D1, after the signature: the record's limits must be the ones this attempt was sent with.
          // A mismatch is a failed attempt into the retry path; it never opens the peer's breaker.
          const scaleWhy = peerRecordScaleRefusal(res.record, m);
          if (scaleWhy) {
            this.audit({ event: 'peer-record-scale-mismatch', pr: entry.pr, peer: peer.machineId, attemptId: m.attemptId, reason: scaleWhy });
            if (disputed) return;
            this.abandonRemote(entry, `rejected:peer-record-scale-mismatch`, { failure: false, cancel: false });
            return;
          }
          if (m.trialReceiptExpected) {
            if (!trialReceipt) {
              // CMT-2085 receipt grace: missing only after max(run bound, first seen done + 5 min); persisted so a restart never resets it.
              if (m.doneObservedAt === undefined) { m.doneObservedAt = this.now(); this.persistQueue(); }
              if (this.now() >= receiptDeadlineMs(m)) this.abandonRemote(entry, 'missing-trial-receipt', {failure:false, cancel:true});
              return;
            }
            if (trialReceipt.receipt.outcome !== 'completed' || !validTrialReceipt(res.record.smallPeerReceipt, m.attemptId)
              || requestDigest(res.record.smallPeerReceipt) !== requestDigest(trialReceipt.receipt)) {
              this.abandonRemote(entry, 'trial-verdict-receipt-mismatch', {failure:true, cancel:false});
              return;
            }
          }
          this.clearPeerResultTampered(peer.machineId);
          // Stacked start: a stacked answer (pinned in the signed request) never takes the ordinary error retry or import.
          const stackedAnswer = entry.kind !== 'main' && (!!entry.stack || !!m.dispatched.stackPin);
          if (res.record.outcome === 'error' && !stackedAnswer) {
            this.audit({ event: 'peer-record-error', pr: entry.pr, peer: peer.machineId, attemptId: m.attemptId, errorStep: res.record.errorStep });
            if (this.preflightErrorNeedsBypass(res.record.errorStep)) entry.preflightBypassRetry = true;
            if (this.ruleTestsErrorNeedsBypass(res.record.errorStep)) entry.ruleTestsBypassRetry = true;
            // A merge conflict belongs to this PR/base pair. It says nothing about the
            // peer's health, and counting it can open the breaker on a healthy host.
            const peerFault = res.record.errorStep !== 'conflict';
            this.abandonRemote(entry, peerFault ? 'peer-error' : 'merge-conflict', { failure: peerFault, cancel: false });
            return;
          }
          if (entry.kind === 'main' && !this.health.isHealthy()) {
            // Main stopped being healthy while the peer ran (an unverified-too-long suspect, a lease
            // or boot state): its verdict is not taken. The entry comes back and, not being
            // dispatchable while unhealthy, runs here. Only the coordinator's own run judges then.
            noteSuccess(h);
            this.audit({ event: 'peer-main-unjudged', peer: peer.machineId, attemptId: m.attemptId, headSha: entry.headSha, outcome: res.record.outcome, state: this.health.snapshot().state });
            this.abandonRemote(entry, 'main-not-healthy-at-import', { failure: false, cancel: false });
            return;
          }
          // Import: the one completion path, then the entry leaves the queue.
          noteSuccess(h);
          entry.remote = undefined;
          this.remotePolledAt.delete(m.attemptId);
          this.remoteLastOkAt.delete(m.attemptId);
          this.remoteMisses.delete(m.attemptId);
          this.remoteSilence.delete(m.attemptId);
          this.remoteLastAnswer.delete(m.attemptId);
          this.endPeerHold(m.attemptId, 'imported');
          const i = this.queue.indexOf(entry);
          if (i >= 0) this.queue.splice(i, 1);
          this.audit({ event: 'peer-imported', pr: entry.pr, peer: peer.machineId, attemptId: m.attemptId, outcome: res.record.outcome });
          if (entry.kind === 'main') {
            // A `main` verify feeds main health only (never the PR index, the journal or the merge line).
          this.completeMain(res.record, entry, res.run, m.sentAt, 'peer');
          } else if (entry.stack) {
            // Stacked start: the signed answer goes to the provisional store, never into complete().
            this.stackFinish(entry, res.record, 'peer', { res, m });
          } else if (m.dispatched.stackPin) {
            // A pinned answer for an entry that lost its stack is never an ordinary record (its base is the base PR head).
            this.audit({ event: 'stacked-start-discarded', pr: entry.pr, headSha: entry.headSha, reason: 'pin-without-stack' });
            this.stackFallback(entry.pr, entry.headSha, 'pin-without-stack');
          } else {
            // A red PR answer from a newer peer carries why (masked, bounded); an older peer sends none and nothing is written.
            if (res.run && res.record.outcome === 'failure') {
              this.audit({ event: 'run-detail', source: 'peer-import', peer: peer.machineId, attemptId: m.attemptId, ...runDetail(res.record, { reasons: res.run.reasons, failures: res.run.failures }) });
            }
            // SEC-113 D2.1: a peer record is imported, but its flaky list is not taken into flaky history.
            // The signed-import proof is written inside complete(), right after the journal line and
            // before any listener or merge handoff reads the record.
            const imported = this.complete(res.record, 'peer', null, { res, m });
            if (imported) this.parentFailed(imported, m.attemptId);
          }
          this.persistQueue();
          this.writePeerHold(); // the restart this attempt held need not wait for the next tick
        } finally {
          this.ordinaryPeerRead.delete(m);
          if (this.pendingPeerCheck.delete(m)) this.checkPeerBases(m);
        }
      };
      const ordinary = reserved.filter(entry => !entry.remote?.trialReceiptExpected);
      const trials = reserved.filter(entry => entry.remote?.trialReceiptExpected);
      const outcomes = await Promise.allSettled(ordinary.map(pollOne));
      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') this.audit({ event: 'peer-poll-error', detail: String(outcome.reason).slice(0, 140) });
      }
      await this.recoverTrialReceipts();
      for (const trial of trials) await pollOne(trial);
      if (reserved.length === 0) return;
    } finally {
      this.pollRunning = false;
    }
    this.pump();
  }

  /**
   * Signal only: a peer on a different verifier or policy never receives work, and that skip
   * used to leave no trace. One audit row per change of the peer's versions, one when it ends.
   */
  private notePeerSkew(machineId: string, h: PeerHealth): void {
    const st = h.status;
    if (!st) return;
    const skewed = st.verifierVersion !== this.cfg.verifierVersion || st.policyHash !== this.policyHash;
    const key = skewed ? `${st.verifierVersion}|${st.policyHash}|${this.cfg.verifierVersion}|${this.policyHash}` : null;
    if (key === (h.skewKey ?? null)) return;
    const was = h.skewKey ?? null;
    h.skewKey = key;
    if (key) {
      this.audit({ event: 'peer-skipped-skew', peer: machineId, peerVerifierVersion: st.verifierVersion, verifierVersion: this.cfg.verifierVersion, policyMatches: st.policyHash === this.policyHash });
    } else if (was) {
      this.audit({ event: 'peer-skew-cleared', peer: machineId, verifierVersion: this.cfg.verifierVersion });
    }
  }

  /** Coordinator: keep the peer's last result answer for display (`peers.reserved`); progress is already bounded by the client. */
  private noteRemoteAnswer(attemptId: string, res: PeerResult): void {
    const progress = res.state === 'running' && res.progress && Array.isArray(res.progress.running) ? res.progress : null;
    const lanes = progress ? [...new Set(progress.running.map((r) => r.lane))].slice(0, 8) : [];
    this.remoteLastAnswer.set(attemptId, { at: this.now(), state: res.state, finishedFiles: progress ? progress.finishedFiles : null,
      lastFinishedAt: progress ? progress.lastFinishedAt : null, runningLanes: lanes });
  }

  private remoteAnswerInfo(attemptId: string): { lastAnswerAt: string | null; peerState: string | null; finishedFiles: number | null; lastFinishedAt: string | null; runningLanes: string[] } {
    const a = this.remoteLastAnswer.get(attemptId);
    if (!a) return { lastAnswerAt: null, peerState: null, finishedFiles: null, lastFinishedAt: null, runningLanes: [] };
    return { lastAnswerAt: new Date(a.at).toISOString(), peerState: a.state, finishedFiles: a.finishedFiles,
      lastFinishedAt: a.lastFinishedAt !== null && Math.abs(a.lastFinishedAt) <= 8.64e15 ? new Date(a.lastFinishedAt).toISOString() : null, runningLanes: a.runningLanes };
  }

  /** Coordinator view of the peers for `GET /local-verify`. */
  peersInfo(): { pairCredit?: ReturnType<PairCredit['status']>; configured: Array<{ machineId: string; healthy: boolean; status: PeerStatus | null; statusAgeMs: number | null; outstandingAttemptId: string | null; consecutiveFailures: number; openUntil: string | null; deadlineScale: number; busyLoadPerCore: number | null }>;
    reserved: Array<{ pr: number; slotId?: 0 | 1; peer: string; attemptId: string; state: string; sentAt: string; sentDuringPause: string | null; adoptedEpoch: number | null; deadlineScale: number;
      lastAnswerAt: string | null; peerState: string | null; finishedFiles: number | null; lastFinishedAt: string | null; runningLanes: string[] }>;
    trust: ReturnType<LocalVerifyService['peerTrustInfo']>;
    worksThroughRestart: boolean; restartEpisode: { id: string; startedAt: string } | null } {
    const now = this.now();
    return {
      ...(this.pairs.active ? {pairCredit:this.pairs.status()} : {}),
      configured: this.configuredPeers().map((p) => {
        const h = this.peerHealth.get(p.machineId);
        const outstanding = this.queue.find((e) => e.remote?.machineId === p.machineId)?.remote;
        return { machineId: p.machineId, healthy: peerHealthy(h, now), status: h?.status ?? null,
          // How old `status` is (null = never read), and this lead's own attempt running there (known here, no read).
          statusAgeMs: h && h.statusAt > 0 ? Math.max(0, now - h.statusAt) : null, outstandingAttemptId: outstanding?.attemptId ?? null,
          consecutiveFailures: h?.consecutiveFailures ?? 0, openUntil: h?.openUntil ? new Date(h.openUntil).toISOString() : null,
          // CMT-2085: the peer's configured time-limit scale (1 = normal) and its load-average fallback threshold.
          deadlineScale: carrierScale(p), busyLoadPerCore: p.busyLoadPerCore ?? null };
      }),
      // docs/specs/local-verify-peer-works-through-restart.md Visibility: display only (never compared with the lease here).
      reserved: this.queue.filter((e) => e.remote).map((e) => ({ pr: e.pr, ...(e.remote!.slotId !== undefined ? { slotId: e.remote!.slotId } : {}), peer: e.remote!.machineId, attemptId: e.remote!.attemptId, state: e.remote!.state, sentAt: new Date(e.remote!.sentAt).toISOString(),
        sentDuringPause: e.remote!.sentDuringPause ?? null, adoptedEpoch: e.remote!.adoptedEpoch ?? null, deadlineScale: carrierScale(e.remote!),
        // The peer's last poll answer (at most one poll interval old): is it still running, and how far.
        ...this.remoteAnswerInfo(e.remote!.attemptId) })),
      trust: this.peerTrustInfo(),
      worksThroughRestart: this.peerWorksThroughRestartOn(),
      restartEpisode: this.restartEpisode ? { id: this.restartEpisode.id, startedAt: new Date(this.restartEpisode.startedAt).toISOString() } : null,
    };
  }

  /**
   * SEC-113: what the owner (and the console's Testing tile) can see about peer trust: per peer,
   * whether its key is pinned here, whether it is kept off `main`, and its last refused answer; plus
   * this machine's own anchor, how long main has gone without its own check, and how often `main`
   * was kept here (`mainKeptLocal`), so the offload `mainOnPeers` buys is measured, not assumed.
   */
  peerTrustInfo(): { localAnchor: { headSha: string; ageMs: number } | null; notLocallyVerifiedSinceMs: number | null; refreshAgeMs: number | null; mainKeptLocal: number;
    peers: Array<{ machineId: string; pinned: boolean; mainQuarantined: { headSha: string; at: string } | null; lastRefusal: string | null }> } {
    const now = this.now();
    const t = this.cfg.peerOnly ? null : this.trust();
    const anchorAt = t?.anchor ? Date.parse(t.anchor.finishedAt) : NaN;
    return {
      localAnchor: t?.anchor ? { headSha: t.anchor.head, ageMs: Number.isFinite(anchorAt) ? Math.max(0, now - anchorAt) : 0 } : null,
      notLocallyVerifiedSinceMs: t && t.notLocallyVerifiedAt !== null ? now - t.notLocallyVerifiedAt : null,
      refreshAgeMs: t ? refreshAgeMs(t.durations, MAIN_HEALTH_LIMITS.unverifiedSuspectMs) : null,
      mainKeptLocal: this.mainKeptLocalCount,
      peers: this.configuredPeers().map((p) => {
        const q = t?.quarantine[p.machineId];
        const hint = this.peerHealth.get(p.machineId)?.status?.signerKeyHash;
        let pinned = false;
        try { pinned = !!(this.peerKeyLookupFactory && hint && this.peerKeyLookupFactory()(p.machineId, hint, now).status === 'ok'); } catch { pinned = false; } // @silent-fallback-ok — status display only: unreadable reads as not pinned
        return { machineId: p.machineId, pinned, mainQuarantined: q ? { headSha: q.head, at: new Date(q.at).toISOString() } : null, lastRefusal: this.peerLastRefusal.get(p.machineId) ?? null };
      }),
    };
  }

  /** Periodic driver: orphan unblock, starvation signal, start the next run. */
  async tick(): Promise<void> {
    this.checkLocalDeadline();
    const helper=this.inFlight && this.pairs.forAttempt(this.inFlight.token);
    if (this.inFlight && helper?.child.kind==='local' && this.localSettlements.has(this.inFlight))
      this.settleLocalHelper(this.inFlight,helper);
    // Before any await: a slow reap or peer poll must not delay the heartbeat restarts read.
    const paused = this.notePause();
    this.noteRestartEpisode();
    this.writePeerHold();
    if (!this.cfg.peerOnly) this.noteEpisodeProgress(paused);
    if (this.blockedBy && await this.reapOrphan() !== 'incomplete') {
      await reconcileTrialScopes(this.cfg.stateDir);
      finalizeInterruptedTrials(this.cfg.stateDir, this.cfg.machineId);
    }
    // Only when there is an adopted run: with none, this must add no await before the heartbeat
    // and the peer poll below (a hanging poll must not be delayed by an idle check).
    if (this.inFlight?.adopted) await this.checkAdoptedRun();
    if (this.verifierHold) this.recheckVerifierHold();
    this.checkStarved();
    if (!this.cfg.peerOnly) this.checkTrustHolding();
    // SEC-113 D2.2: the older of the two clocks; peers can never move the second one.
    // An unknown age is at least as old as the moment it became unknown: that bound feeds the same 3-hour signal.
    const age = this.health.unverifiedAge();
    this.health.noteUnverifiedAge(
      olderClock(age.unknownSince ?? this.mainObs.oldestUnverifiedAt, this.cfg.peerOnly ? null : this.trust().notLocallyVerifiedAt),
      { atLeast: age.unknownSince !== null },
    );
    if (!this.cfg.peerOnly) this.maybeEnqueueLocalCorroboration();
    if (!this.cfg.peerOnly) await this.pollPeers().catch((e) => this.audit({ event: 'peer-poll-error', detail: e instanceof Error ? e.message : String(e) }));
    if (!this.cfg.peerOnly) await this.pollArbitration().catch((e) => this.audit({ event: 'peer-arbitration-error', detail: e instanceof Error ? e.message : String(e) }));
    if (!this.cfg.peerOnly) await this.sweepReplayCapacity();
    if (!this.cfg.peerOnly) await this.tickWaitingList();
    if (!this.cfg.peerOnly) await this.tickStacked().catch((e) => this.audit({ event: 'stacked-start-tick-error', detail: e instanceof Error ? e.message : String(e) })); // @silent-fallback-ok: audited; open stacks are retried next tick.
    if (!this.cfg.peerOnly) await this.tickOperator().catch((e) => this.audit({ event: 'operator-tick-error', detail: e instanceof Error ? e.message : String(e) }));
    this.checkPeerAttempt();
    this.borrowedCall('tick', (b) => b.tick(), undefined);
    await this.failedFileDiagnosisPeer?.tick();
    this.pump();
    if (!this.cfg.peerOnly) await this.failedFileDiagnosis?.tick([...this.index.values()]);
    if (!this.cfg.peerOnly) this.tickMemory();
    if (this.now() - this.lastLeftoverSweepAt >= MEMORY_CARE.sweepEveryMs) await this.sweepLeftovers('tick');
  }

  /**
   * Every tick on a coordinator: this machine's own reading (so the notice closes even when
   * the queue is empty), and a peer no longer configured reads as fine (its notice closes).
   */
  private tickMemory(): void {
    this.noteMemory(this.cfg.machineId, this.selfMemory(), 'self');
    const peers = new Set(this.configuredPeers().map((p) => p.machineId));
    for (const id of new Set([...this.memoryHeld.keys(), ...this.memoryNoticeOpen.keys()])) {
      if (id !== this.cfg.machineId && !peers.has(id)) this.noteMemory(id, null, 'peer');
    }
  }

  /** Nothing of this service is running or about to run on this machine. */
  private localIdle(): boolean {
    return !this.flights().length && !this.starting && !this.blockedBy && !this.peerRecoveryBlocked && !this.peerRuns().length && !this.failedFileDiagnosisPeer?.busy();
  }

  /**
   * Backstop leftover sweep (spec §2b): the run's own end-of-run reap cannot run when the run
   * child is killed, and piles from older code must go too. This agent's own run and diagnosis
   * worktrees: any age when this service is idle, else past the run ceiling. Shared temp folders
   * (`<tmp>/lv-…`, which another agent's run on this host may be using): always past the run
   * ceiling only (MEMORY_CARE.leftoverMinAgeS).
   */
  async sweepLeftovers(why: 'boot' | 'tick'): Promise<ReapResult | null> {
    if (!this.seams.reapLeftovers || this.leftoverSweeping) return null;
    this.leftoverSweeping = true;
    this.lastLeftoverSweepAt = this.now();
    try {
      const idle = this.localIdle();
      let tempRoot: string | null = null;
      try { tempRoot = this.seams.tempRoot ? this.seams.tempRoot() : null; } catch { tempRoot = null; } // @silent-fallback-ok: an unreadable temp root sweeps only the agent's own run worktrees
      const { runs, diagnosis, temp } = localVerifyRunPrefixes(this.cfg.agentHome, tempRoot ?? '/nonexistent-temp-root');
      const own = idle ? 0 : MEMORY_CARE.leftoverMinAgeS;
      const prefixes: LeftoverPrefix[] = [{ prefix: runs, minAgeS: own }, { prefix: diagnosis, minAgeS: own }];
      if (tempRoot) for (const t of temp) prefixes.push({ prefix: t, minAgeS: MEMORY_CARE.leftoverMinAgeS });
      // A run that starts while the process table is read owns fresh matches: the reaper never
      // takes a process that started after this moment (startedBeforeMs).
      const r = await this.seams.reapLeftovers(prefixes, { startedBeforeMs: this.now() });
      if (r.matched > 0) this.audit({ event: 'leftovers-reaped', where: why, matched: r.matched, killed: r.killed, idle, sample: r.sample });
      // No lsof (minimal Linux/WSL): orphaned tmux servers cannot be seen. Said once per process, never silent.
      if (r.socketsUnreadable && !this.tmuxSocketsUnreadableAudited) {
        this.tmuxSocketsUnreadableAudited = true;
        this.audit({ event: 'leftovers-tmux-sockets-unreadable', detail: 'lsof unavailable: orphaned tmux servers from test runs are not cleared on this machine' });
      }
      return r;
    } catch (e) {
      this.audit({ event: 'leftovers-reap-failed', where: why, detail: e instanceof Error ? e.message : String(e) });
      return null;
    } finally {
      this.leftoverSweeping = false;
    }
  }

  /** This machine's own memory state, read through the seam (null = fine or unknown). */
  private selfMemory(): string | null {
    try { return this.seams.selfMemoryPressure ? this.seams.selfMemoryPressure() : null; } catch { return null; } // @silent-fallback-ok: an unreadable memory state never holds the line (today's behaviour)
  }

  /**
   * One machine's memory reading (null = fine). Holds/lifts at once; the notice opens on the
   * first pressured reading and closes after MEMORY_CARE.clearAfterMs of fine readings (and on
   * the first fine reading after boot, for an item an earlier process left open).
   * Coordinator-side only, so each episode has one voice.
   */
  private noteMemory(machineId: string, reason: string | null, who: 'self' | 'peer'): void {
    const key = `local-verify:memory-pressure:${machineId}`;
    const now = this.now();
    const firstSinceBoot = !this.memoryEvaluated.has(machineId);
    this.memoryEvaluated.add(machineId);
    const held = this.memoryHeld.get(machineId);
    const open = this.memoryNoticeOpen.get(machineId);
    // One voice: only the lease holder raises or closes notices (a peer with a source checkout
    // runs this too, for its own hold). Single-machine installs always hold.
    const voice = this.leaseState().holds;
    if (reason) {
      if (!held) {
        this.memoryHeld.set(machineId, { since: now, reason });
        this.audit({ event: 'memory-hold', machineId, who, reason });
      }
      if (!voice) return;
      if (open) { open.healthySince = null; return; }
      this.memoryNoticeOpen.set(machineId, { healthySince: null });
      const note = who === 'self'
        ? `This machine is short of memory (${reason}), so it has stopped starting tests of its own. Tests it hands to other machines continue. It starts again by itself when memory recovers; if it stays short, it still runs one test every ${Math.round(MEMORY_CARE.selfHoldMaxMs / 60_000)} minutes so merging never stops completely. To help now: quit what is using the memory on this machine.`
        : `A test machine (${machineId.slice(0, 8)}) is short of memory (${reason}), so it is out of the test line. The other machines keep testing. It comes back by itself when memory recovers. To help now: quit what is using the memory on that machine.`;
      try { this.seams.signal?.(key, { machineId, who, reason, note }); } catch { /* @silent-fallback-ok: a signal sink failure never changes the line */ }
      return;
    }
    if (held) {
      this.memoryHeld.delete(machineId);
      this.audit({ event: 'memory-hold-cleared', machineId, who, heldMs: now - held.since });
    }
    if (!voice) return;
    if (!open) {
      // Only where memory care is wired (a memory reader exists): elsewhere no notice was ever raised.
      if (firstSinceBoot && this.seams.selfMemoryPressure) { try { this.seams.clearSignal?.(key, 'memory fine at boot'); } catch { /* @silent-fallback-ok: the attention lifecycle still expires the row */ } }
      return;
    }
    if (open.healthySince === null) open.healthySince = now;
    if (now - open.healthySince < MEMORY_CARE.clearAfterMs) return;
    this.memoryNoticeOpen.delete(machineId);
    try { this.seams.clearSignal?.(key, 'memory recovered'); } catch { /* @silent-fallback-ok: the attention lifecycle still expires the row */ }
  }


  /**
   * Coordinator: publish which accepted peer attempts a planned restart should wait for. The restart
   * consumers run in other processes and can read only files; only this process knows the live lease
   * and each peer's last answer. Attempts drop out on any failed condition, so a failed write or an
   * unreachable peer falls back to restarting exactly as if there were no peer work.
   */
  private writePeerHold(): void {
    const now = this.now();
    const attempts = this.qualifyingPeerAttempts(now);
    // Fewer attempts holding, for any reason including a peer gone quiet: a deferred update
    // restart need not sit out its retry timer.
    const shrank = attempts.length < this.peerHoldCount;
    this.peerHoldCount = attempts.length;
    if (shrank) {
      try { this.runEnded?.(); } catch { /* @silent-fallback-ok: the updater's own re-check still runs within 5 minutes */ }
    }
    try {
      if (attempts.length > 0) {
        SafeFsExecutor.atomicWriteJsonSync(peerHoldPath(this.cfg.stateDir), { v: 1, writtenAt: now, leaseEpoch: this.leaseState().epoch, attempts },
          { operation: 'local-verify:peer-hold', mode: 0o600 });
        this.peerHoldFilePresent = true;
      } else if (this.peerHoldFilePresent) {
        SafeFsExecutor.safeRmSync(peerHoldPath(this.cfg.stateDir), { force: true, operation: 'local-verify:peer-hold-clear' });
        this.peerHoldFilePresent = false;
      }
      this.peerHoldWriteFailed = false;
    } catch (e) {
      // @silent-fallback-ok: no fresh heartbeat means no peer hold; the restart proceeds as before this feature.
      if (!this.peerHoldWriteFailed) this.audit({ event: 'peer-hold-write-failed', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
      this.peerHoldWriteFailed = true;
    }
    this.auditPeerHolds(attempts, now);
  }

  /** Accepted peer attempts under the live lease whose peer answered within two poll periods. */
  private qualifyingPeerAttempts(now: number): Array<{ attemptId: string; pr: number; sentAt: number; lastPollOkAt: number; holdUntil: number }> {
    const reserved = this.queue.filter((e) => e.remote);
    if (reserved.length === 0) return [];
    const lease = this.leaseState();
    // docs/specs/local-verify-peer-works-through-restart.md B: an attempt sent during this restart
    // episode's pause does not hold that restart (a null episode never matches; setting off: no exemption).
    const on = this.peerWorksThroughRestartOn();
    const episode = on ? this.restartEpisode?.id ?? null : null;
    return reserved.flatMap((e) => {
      const m = e.remote!;
      const lastPollOkAt = this.remoteLastOkAt.get(m.attemptId);
      return lease.holds && markerCurrent(m, lease, on) && !(episode !== null && m.sentDuringPause === episode) && m.state === 'accepted'
        && lastPollOkAt !== undefined && now - lastPollOkAt <= 2 * PEER_LIMITS.pollMs
        // CMT-2085 D1: each attempt carries its own hold end (scaled run bound + import grace + one poll).
        ? [{ attemptId: m.attemptId, pr: e.pr, sentAt: m.sentAt, lastPollOkAt, holdUntil: peerAttemptHoldUntil(m.sentAt, carrierScale(m)) }] : [];
    });
  }

  /** The audit trail for a restart that waited on peer work: once per attempt per pending request. */
  private auditPeerHolds(attempts: ReadonlyArray<{ attemptId: string; pr: number; sentAt: number; holdUntil: number }>, now: number): void {
    if (attempts.length === 0 && this.peerHoldsAudited.size === 0) return;
    const restart = readPlannedRestartVerifyState(this.cfg.stateDir, now);
    // The updater never writes its restart request while restartHolds() names an attempt, so that
    // hold shows up as a durable deferral. Its start time can move on each retry, so it is not
    // used as a request identity below.
    let update: UpdatePendingState | null = null;
    try { update = (this.updateProvider ?? this.seams.updatePending)?.() ?? null; } catch { update = null; }
    const updateHold = !restart.pending && update?.restartHeldForPeer === true;
    for (const [attemptId, held] of [...this.peerHoldsAudited]) {
      const pastBound = now >= peerEntryHoldBound(held.sentAt, held.holdUntil);
      if (!restart.pending && !updateHold) { if (pastBound) this.endPeerHold(attemptId, 'bound-reached'); else this.peerHoldsAudited.delete(attemptId); continue; }
      // Checked before the request identity: the bypass writer stamps a new requestedAt.
      if (plannedRestartBypassesHolds(this.cfg.stateDir)) { this.endPeerHold(attemptId, 'bypass'); continue; }
      if (restart.pending && restart.pendingSinceMs !== held.requestedAt) { this.peerHoldsAudited.delete(attemptId); continue; }
      if (pastBound) this.endPeerHold(attemptId, 'bound-reached');
      else if (!attempts.some((a) => a.attemptId === attemptId) && this.remoteEpochCurrent(attemptId)) this.endPeerHold(attemptId, 'no-longer-qualifies');
    }
    if (!updateHold && (!restart.pending || !restart.hold)) return;
    for (const a of attempts) {
      const bound = peerEntryHoldBound(a.sentAt, a.holdUntil);
      if (this.peerHoldsAudited.has(a.attemptId) || bound <= now) continue;
      this.peerHoldsAudited.set(a.attemptId, { pr: a.pr, sentAt: a.sentAt, holdUntil: a.holdUntil, requestedAt: restart.pending ? restart.pendingSinceMs : (update?.pendingSinceMs ?? null) });
      this.audit({ event: 'restart-held-for-peer', attemptId: a.attemptId, pr: a.pr, boundAt: new Date(bound).toISOString() });
    }
  }

  /** A lease change is reported as `abandoned` by the poll that follows; only a peer gone quiet under the current lease is reported here. */
  private remoteEpochCurrent(attemptId: string): boolean {
    const lease = this.leaseState();
    const on = this.peerWorksThroughRestartOn();
    return lease.holds && this.queue.some((e) => e.remote?.attemptId === attemptId && markerCurrent(e.remote, lease, on));
  }

  /**
   * docs/specs/local-verify-peer-works-through-restart.md E, coordinator side: at or past the review point,
   * does this attempt end? Setting off: yes (today's run bound). On: only when the peer's reported progress
   * says stalled or unknown, or past the backstop. `done`: a finished answer held while waiting for adoption.
   */
  private remoteAttemptEnds(m: RemoteMarker, ageMs: number, progress: PeerProgress | null, done = false): boolean {
    if (!this.peerWorksThroughRestartOn()) return true;
    const now = this.now();
    const j = done
      ? { verdict: (ageMs >= PEER_LIMITS.backstopMs ? 'backstop' : 'progressing') as PeerAttemptVerdict, finishedFiles: null, lastFinishedAgoMs: null, stallMs: null }
      : judgePeerAttempt({ ageMs, progress, startedAt: m.sentAt, now, laneDeadlines: LOCAL_VERIFY_DEADLINES.lanes });
    if (this.judgedVerdicts.get(m.attemptId) !== j.verdict) this.audit({ event: 'peer-attempt-judged', side: 'coordinator', attemptId: m.attemptId, verdict: j.verdict, finishedFiles: j.finishedFiles, lastFinishedAgoMs: j.lastFinishedAgoMs, stallMs: j.stallMs, ...(done ? { done: true } : {}) });
    this.judgedVerdicts.set(m.attemptId, j.verdict);
    if (this.judgedVerdicts.size > 64) this.judgedVerdicts.delete(this.judgedVerdicts.keys().next().value as string);
    return j.verdict !== 'progressing';
  }

  /**
   * Same spec, B: keep the restart episode in step with what is pending. Minted (coordinator only, while
   * holding the lease) on the first call that finds an update or a planned restart pending; ended on a
   * call that finds neither. Returns the current episode.
   */
  private noteRestartEpisode(): RestartEpisode | null {
    if (this.cfg.peerOnly || this.stopped) return this.restartEpisode;
    const now = this.now();
    let update: UpdatePendingState | null = null;
    try { update = (this.updateProvider ?? this.seams.updatePending)?.() ?? null; } catch { update = null; } // @silent-fallback-ok: unknown reads as not pending, as notePause does
    const pending = update?.pending === true || readPlannedRestartVerifyState(this.cfg.stateDir, now).pending;
    if (!pending) {
      if (this.restartEpisode) this.endRestartEpisode(false);
      return null;
    }
    if (!this.restartEpisode && this.leaseState().holds) {
      // Tracked with the setting off too (measurement only: the baseline the graduation criterion is
      // recomputed on); only stamping and the restart-hold exemption depend on the setting.
      this.restartEpisode = { id: crypto.randomBytes(16).toString('hex'), startedAt: now, lastNotedAt: now, peerIdleMs: 0, pauseDispatches: 0, qualifyingSeen: false, verifierChanged: false };
    }
    return this.restartEpisode;
  }

  /** The verifier files on disk compute another version (read only: never enters the verifier hold). */
  private diskVerifierDiffers(): boolean {
    if (this.verifierHold) return true;
    try { const d = this.seams.installedVerifierVersion?.() ?? null; return d !== null && d !== this.cfg.verifierVersion; } catch { return false; } // @silent-fallback-ok: unknown is "not changed", as verifierChangedOnDisk reads it
  }

  /**
   * Same spec, B, measurement for the graduation criterion: once per tick while an episode is open, how
   * long a peer sat idle during the pause with a PR it could have taken, and whether the episode qualifies.
   */
  private noteEpisodeProgress(paused: boolean): void {
    const ep = this.restartEpisode;
    if (!ep) return;
    const now = this.now();
    const dt = Math.max(0, now - ep.lastNotedAt);
    ep.lastNotedAt = now;
    // The disk check rehashes the verifier files synchronously: only with the setting on, and at most
    // once a minute, so the off path adds no main-thread cost (second-pass review note 1).
    if (this.peerWorksThroughRestartOn() && !ep.verifierChanged && now - (ep.verifierCheckedAt ?? 0) >= 60_000) {
      ep.verifierCheckedAt = now;
      if (this.diskVerifierDiffers()) ep.verifierChanged = true;
    }
    if (!paused) return;
    const hold = this.holdDecision();
    const held = new Set(hold.active ? hold.heldPrs.map((x) => x.pr) : []);
    let available = false;
    let idle = false;
    for (const p of this.configuredPeers()) {
      const h = this.peerHealth.get(p.machineId);
      const st = h?.status ?? null;
      // "In its own pause": busy, but not with an attempt of ours.
      if (!h || !st || !peerHealthy(h, now) || (st.slotBusy && !st.inFlight) || st.verifierVersion !== this.cfg.verifierVersion) continue;
      const prWaiting = this.queue.some((e) => e.kind !== 'main' && this.dispatchable(e, held, p.machineId));
      const reserved = this.queue.some((e) => e.remote?.machineId === p.machineId);
      if (prWaiting || reserved) available = true;
      if (prWaiting && !reserved && !st.inFlight) idle = true;
    }
    if (available) ep.qualifyingSeen = true;
    if (idle) ep.peerIdleMs += dt;
  }

  private endRestartEpisode(restarted: boolean): void {
    const ep = this.restartEpisode;
    if (!ep) return;
    this.restartEpisode = null;
    const verifierChanged = ep.verifierChanged || this.diskVerifierDiffers();
    this.audit({
      event: 'restart-episode-ended', episodeId: ep.id, restarted, qualifying: ep.qualifyingSeen && !verifierChanged,
      peerIdleMs: ep.peerIdleMs, attemptsInFlightAtRestart: restarted ? this.queue.filter((e) => e.remote).length : 0,
      pauseDispatches: ep.pauseDispatches, durationMs: Math.max(0, this.now() - ep.startedAt),
    });
  }

  private endPeerHold(attemptId: string, reason: 'imported' | 'abandoned' | 'bound-reached' | 'bypass' | 'no-longer-qualifies'): void {
    const held = this.peerHoldsAudited.get(attemptId);
    if (!held) return;
    this.peerHoldsAudited.delete(attemptId);
    this.audit({ event: 'restart-peer-hold-ended', attemptId, pr: held.pr, reason });
  }

  /** Bounded reclamation when terminal keys fill the store; unknown PR state retains proof. */
  private async sweepReplayCapacity(): Promise<void> {
    const store = this.preflightReplays;
    const now = this.now();
    if (!store || store.hasCapacityForNew() || !this.leaseState().holds
      || now - this.replayCapacitySweepAt < 5 * 60_000) return;
    this.replayCapacitySweepAt = now;
    const completed = store.list().filter((r) => r.state === 'completed');
    if (!completed.length) return;
    const count = Math.min(5, completed.length);
    const start = this.replayCapacitySweepCursor % completed.length;
    this.replayCapacitySweepCursor = (start + count) % completed.length;
    for (let n = 0; n < count; n++) {
      if (this.stopped || !this.leaseState().holds) return;
      const marker = completed[(start + n) % completed.length];
      const [view, open] = await Promise.all([
        this.readCoordinatorPr(marker.pr).catch(() => null),
        this.seams.isPrOpen(marker.pr).catch(() => null),
      ]);
      if (open === false || view && (view.headRefOid !== marker.headSha || view.baseRefName !== marker.baseRefName)) {
        try { store.cancel(marker.key); }
        catch (e) { this.audit({ event: 'preflight-replay-capacity-sweep-error', pr: marker.pr, detail: String(e) }); continue; }
        this.audit({ event: 'preflight-replay-capacity-reclaimed', pr: marker.pr, reason: open === false ? 'closed' : 'head-or-target-moved' });
      }
    }
  }

  private prQueueLength(): number {
    return this.queue.reduce((n, e) => n + (e.kind === 'main' ? 0 : 1), 0);
  }

  /**
   * Server shutdown: start nothing else, and deal with the run in flight.
   *
   * A run whose result is already on disk has finished: it is settled here, as its
   * exit handler would have settled it (see finishedResultAtShutdown()).
   *
   * Any other run is stopped. The cancelled entry goes back to the head of the durable
   * queue (not as an attempt), so the next boot resumes it. No timer is armed (the
   * process is exiting); a group that survives SIGTERM is found by the next boot's
   * orphan reap.
   *
   * Every stop writes one `restart-interrupted-runs` row first (also when nothing was running),
   * so restarts and what each one cost are counted here and not reconstructed from logs.
   */
  shutdown(): void {
    if (this.localExpiryTimer) clearTimeout(this.localExpiryTimer);
    if (this.stopped) return;
    this.endRestartEpisode(true); // docs/specs/local-verify-peer-works-through-restart.md B
    this.stopped = true;
    void this.failedFileDiagnosisPeer?.preempt('shutdown');
    this.publishSuitePriority(false);
    const second = this.secondFlight;
    if (second && !second.cancelled) {
      if (this.finishedResultAtShutdown(second).settle) this.onExit(second, { status: null, signal: null });
      else this.cancelInFlight('shutdown', { armKillTimer: false }, second);
    }
    const f = this.inFlight && !this.inFlight.cancelled ? this.inFlight : null;
    const finished = f ? this.finishedResultAtShutdown(f) : null;
    // Observability only: whatever goes wrong while building the row, the stop below still
    // cancels the run, counts the interruption and persists the queue.
    try { this.auditRestartInterruptedRuns(f, finished); }
    catch (e) { this.audit({ event: 'restart-interrupted-runs', error: (e instanceof Error ? e.message : String(e)).slice(0, 200) }); } // @silent-fallback-ok: a minimal row says the stop happened; the stop itself never depends on it
    if (f && finished?.settle) {
      this.audit({ event: 'settled-at-shutdown', ...(f.entry.kind === 'main' ? { kind: 'main' } : { pr: f.entry.pr }), headSha: f.entry.headSha, ranMs: this.now() - f.startedAt });
      this.onExit(f, { status: null, signal: null });
    } else if (f) {
      if (finished?.finished) {
        // A verdict was on disk and is thrown away: counted by its own row, with the reason.
        this.audit({
          event: 'finished-result-discarded-at-shutdown', ...(f.entry.kind === 'main' ? { kind: 'main' } : { pr: f.entry.pr }), headSha: f.entry.headSha,
          ranMs: this.now() - f.startedAt, reason: finished.discardReason, resultKind: finished.resultKind,
          ...(finished.outcome ? { outcome: finished.outcome } : {}),
        });
      }
      this.cancelInFlight('shutdown', { armKillTimer: false });
      if (f.entry.kind !== 'main' && !f.entry.peerAttempt) {
        // The stop killed a real run: it stays counted as an attempt, it is recorded as an
        // interruption (enough of them raise the starved signal), and it goes back first.
        f.entry.interruptions = (f.entry.interruptions ?? 0) + 1;
        f.entry.resumeFirst = true;
        this.queue.unshift(f.entry);
        this.audit({ event: 'interrupted', pr: f.entry.pr, headSha: f.entry.headSha, interruptions: f.entry.interruptions, ranMs: this.now() - f.startedAt });
      }
    }
    this.sweepOperatorHeld(); // an interrupted run of a held change goes to held, not back to the queue
    this.persistQueue();
  }

  /**
   * Has the in-flight run already reached its verdict? The child writes its result with a
   * temporary name and a rename as its last act (after its own worktree cleanup and suite-slot
   * release), so a result file that holds a result object is a finished run. What may not have
   * happened yet is this process handling the child's exit: a planned restart is released the
   * moment the child is no longer alive, and on a busy event loop the stop request can arrive
   * before the exit event does (2026-11-13: a 24-minute run was cancelled 121 ms after it
   * finished, its result discarded, and it ran again from the start).
   *
   * Not settled when the verifier on disk has changed, and that stays so. The result itself is
   * valid for this process (the run child checked its own version against this server's when it
   * started), but a record written here is worth something only if the merge step also acts on
   * it before this process exits, because the restart loads a verifier whose index skips it
   * (`rebuildIndex`). That cannot happen at a stop: the hand-off is refused once the service is
   * stopping (`decideMergeHandoff`), the status poster has already been stopped, the merge
   * itself is several network calls that take from seconds to minutes, and the whole teardown
   * has a hard 20-second deadline (`shutdownDeadline.ts`). A record with no merge would be a
   * green that nothing may use, and the entry would leave the queue; the interruption path
   * instead keeps it at the head of the queue so the next boot runs it again. The loss is
   * recorded as `finished-result-discarded-at-shutdown`, with the reason. The place that
   * prevents the loss is before the stop: the restart guard's settle window keeps a planned
   * restart waiting until the exit handler has recorded the result and offered the merge.
   */
  private finishedResultAtShutdown(f: InFlight): { finished: boolean; settle: boolean; resultKind?: string; outcome?: string; discardReason?: 'verifier-changed-on-disk' } {
    const changed = this.verifierChangedOnDisk();
    const result = this.readResult(f.resultPath) as { kind?: unknown; record?: { outcome?: unknown } } | null;
    if (!result || typeof result !== 'object' || typeof result.kind !== 'string') return { finished: false, settle: false };
    const outcome = typeof result.record?.outcome === 'string' ? result.record.outcome.slice(0, 20) : undefined;
    const resultKind = result.kind.slice(0, 20);
    return changed
      ? { finished: true, settle: false, resultKind, outcome, discardReason: 'verifier-changed-on-disk' }
      : { finished: true, settle: true, resultKind, outcome };
  }

  /**
   * The `restart-interrupted-runs` row: what this stop found in progress. The local run (none
   * or one): which change, how long it had run, whether its child had already exited, whether a
   * verdict was on disk and what became of it. Each peer attempt accepted and not yet imported.
   * And the request that explains the stop, when one was consumed in the last two minutes:
   * planned or not, holds bypassed or not (null = the request wrote neither, or no request
   * explains this stop, such as a signal). A request this process's own `boot` row already
   * named explains its start, not its stop (the process booted from it and was then stopped by
   * something else). Bounded: one run, at most 20 attempts (the total is given). Written with
   * empty lists when nothing was running, so a clean restart is counted too. Every field read
   * from a file (the request log, a persisted queue entry) is type-checked: a malformed one is
   * left out, never thrown on.
   */
  private auditRestartInterruptedRuns(f: InFlight | null, finished: ReturnType<LocalVerifyService['finishedResultAtShutdown']> | null): void {
    const now = this.now();
    let last: ReturnType<typeof readLastRestartRequest> = null;
    try { last = readLastRestartRequest(this.cfg.stateDir); } catch { last = null; } // @silent-fallback-ok: no readable request reads as "no request explains this stop", which is what the row then says
    const at = last ? Date.parse(last.at) : Number.NaN;
    const req = last && typeof last.at === 'string' && Number.isFinite(at) && at <= now + 5_000 && now - at <= RESTART_REQUEST_EXPLAINS_STOP_MS
      && last.at !== this.bootRestartAt ? last : null;
    const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v ? v.slice(0, max) : null);
    const requestedBy = req ? text(req.requestedBy, 200) : null;
    const peerAttemptId = f ? text(f.entry.peerAttempt?.id, 80) : null;
    let childExited: boolean | null = null;
    if (f) { try { childExited = !this.seams.isGroupAlive(f.pgid); } catch { childExited = null; } } // @silent-fallback-ok: an unreadable process table reads as unknown
    const accepted = this.queue.filter((e) => e.remote?.state === 'accepted');
    this.audit({
      event: 'restart-interrupted-runs',
      planned: req && typeof req.plannedRestart === 'boolean' ? req.plannedRestart : null,
      bypassHolds: req && typeof req.bypassHolds === 'boolean' ? req.bypassHolds : null,
      ...(req ? { restartAt: req.at, ...(requestedBy ? { requestedBy } : {}) } : {}),
      localRuns: f ? [{
        ...(f.entry.kind === 'main' ? { kind: 'main' } : { pr: f.entry.pr }),
        headSha: f.entry.headSha, ranMs: Math.max(0, now - f.startedAt), childExited,
        // settled: recorded here; discarded: a verdict was on disk and is thrown away; none: no verdict yet.
        finishedResult: finished?.settle ? 'settled' : finished?.finished ? 'discarded' : 'none',
        ...(peerAttemptId ? { peerAttemptId } : {}),
      }] : [],
      peerAttempts: accepted.slice(0, RESTART_INTERRUPTED_MAX_PEER_ATTEMPTS).map((e) => {
        const sentAt = e.remote?.sentAt;
        return { pr: e.pr, attemptId: text(e.remote?.attemptId, 80), sentAgoMs: typeof sentAt === 'number' && Number.isFinite(sentAt) ? Math.max(0, now - sentAt) : null };
      }),
      peerAttemptsTotal: accepted.length,
    });
  }

  // ---- internals ----

  private checkStarved(): void {
    // Queued PRs plus the one running (or about to): an interrupted PR that resumed first
    // is in flight by the first tick and must still raise its alarm.
    const prs = this.queue.filter((e) => e.kind !== 'main');
    const f = this.inFlight;
    if (f && !f.cancelled && f.entry.kind !== 'main' && !prs.includes(f.entry)) prs.push(f.entry);
    if (prs.length === 0) return;
    const oldest = prs.reduce((a, b) => (a.firstQueuedAt <= b.firstQueuedAt ? a : b));
    // The oldest entry by the clock, and any entry whose run keeps being killed by restarts.
    const candidates = [oldest, ...prs.filter((e) => e !== oldest && (e.interruptions ?? 0) > 0)];
    let changed = false;
    for (const e of candidates) if (this.raiseStarvedIfDue(e)) changed = true;
    if (changed) this.persistQueue(); // once-per-entry survives a crash right after the signal
  }

  /** The starved signal for one entry, once (time paused for a pending update never counts). */
  private raiseStarvedIfDue(e: QueueEntry): boolean {
    const { raise, waitedMs: waited, reason } = decideStarved({ ...e, firstQueuedAt: e.firstQueuedAt + (e.pausedMs ?? 0) }, this.now());
    if (!raise || !reason) return false;
    e.starvedRaised = true;
    const interruptions = e.interruptions ?? 0;
    this.audit({ event: 'starved', pr: e.pr, headSha: e.headSha, waitedMs: waited, reason, interruptions });
    this.seams.onStarved?.({ pr: e.pr, headSha: e.headSha, waitedMs: waited, interruptions, reason });
    return true;
  }

  /** Pause new work while an update or other planned restart waits on a running verify. */
  private notePause(): boolean {
    const now = this.now();
    let state: UpdatePendingState | null = null;
    try { state = (this.updateProvider ?? this.seams.updatePending)?.() ?? null; } catch { state = null; }
    const restart = readPlannedRestartVerifyState(this.cfg.stateDir, now);
    const plannedRestartPause = restart.pending && (restart.deferredDelivery === true
      || (restart.pendingSinceMs !== null
        && decideUpdatePause({ pending: true, pendingSinceMs: restart.pendingSinceMs, otherBlockers: false }, now, VERIFY_RESTART_HOLD_MS)));
    let stewardPaused = false;
    try { stewardPaused = this.stewardPause?.() === true; } catch { stewardPaused = false; } // @silent-fallback-ok — an erroring steward never pauses the line by accident
    const paused = decideUpdatePause(state, now) || plannedRestartPause || stewardPaused;
    if (this.pausedSince !== null) {
      const dt = Math.max(0, now - this.pausedSince);
      for (const e of this.queue) if (e.kind !== 'main') e.pausedMs = (e.pausedMs ?? 0) + dt;
    }
    if (paused && this.pausedSince === null) this.audit({ event: 'update-pause', pendingSinceMs: state?.pendingSinceMs ?? restart.pendingSinceMs ?? null });
    if (!paused && this.pausedSince !== null) this.audit({ event: 'update-pause-ended' });
    this.pausedSince = paused ? now : null;
    return paused;
  }

  /**
   * The installed verifier changed under this server: hold the queue for the restart. One open
   * hold at a time (the first finding is audited; later ones while held are the same event).
   * Never a record, never an attempt — the entries are intact for the next boot, which resumes
   * them in order.
   */
  private enterVerifierHold(detail: string, where: VerifierHold['where'], ctx: Record<string, unknown> = {}): void {
    if (this.verifierHold) return;
    this.verifierHold = { since: this.now(), detail, where, signalled: false };
    this.audit({ event: 'verifier-changed', where, detail, serverVersion: this.cfg.verifierVersion, ...ctx });
  }

  private installedVerifierMatches(): boolean {
    if (this.verifierHold) return false;
    try {
      return this.seams.installedVerifierVersion?.() === this.cfg.verifierVersion;
    } catch {
      return false; // @silent-fallback-ok: unknown cannot authorize receipt reuse
    }
  }

  /**
   * Before a start: do the files on disk still compute this server's verifierVersion? When they
   * do not, a run child spawned now would refuse (`verifier-mismatch`), so the hold is entered
   * without spawning. Unknown (no seam, a read error mid-replacement) ⇒ false: the child's own
   * check still decides.
   */
  private verifierChangedOnDisk(): boolean {
    if (this.verifierHold) return true;
    let disk: string | null = null;
    try { disk = this.seams.installedVerifierVersion?.() ?? null; } catch { disk = null; } // @silent-fallback-ok: unknown never holds; the run child re-checks
    if (disk === null || disk === this.cfg.verifierVersion) return false;
    this.enterVerifierHold(`verifier-mismatch: server ${this.cfg.verifierVersion}, disk ${disk}`, 'before-start');
    return true;
  }

  /**
   * While held: the files may compute this server's version again (a flip that undid itself),
   * which releases the hold; a hold that outlives the restart it waits for is signalled once.
   */
  private recheckVerifierHold(): void {
    const h = this.verifierHold;
    if (!h) return;
    let disk: string | null = null;
    try { disk = this.seams.installedVerifierVersion?.() ?? null; } catch { disk = null; } // @silent-fallback-ok: unknown keeps the hold
    if (disk !== null && disk === this.cfg.verifierVersion) {
      this.verifierHold = null;
      this.audit({ event: 'verifier-hold-released', heldMs: this.now() - h.since, where: h.where });
      return;
    }
    const heldMs = this.now() - h.since;
    if (!h.signalled && heldMs >= VERIFIER_HOLD_SIGNAL_MS) {
      h.signalled = true;
      this.audit({ event: 'verifier-hold-overdue', heldMs, where: h.where, queued: this.queue.length });
      this.seams.signal?.('local-verify:verifier-hold', { heldMs, detail: h.detail, queued: this.queue.length, serverVersion: this.cfg.verifierVersion });
    }
  }

  private wakeReplayAt(at: number): void {
    if (this.stopped || this.replayWakeAt && this.replayWakeAt <= at) return;
    this.replayWakeAt = at;
    const run = () => {
      if (this.replayWakeAt !== at) return;
      this.replayWakeAt = 0;
      this.scheduleReplayAdmission();
    };
    const delay = Math.max(1, at - this.now());
    if (this.seams.setTimer) this.seams.setTimer(run, delay);
    else { const timer = setTimeout(run, delay); timer.unref?.(); }
  }

  /** Persisted, ordinary-priority replay admission; every read is of the current PR. */
  private scheduleReplayAdmission(): void {
    if (this.replayAdmissionRunning || this.stopped || this.cfg.peerOnly || !this.preflightReplays || !this.leaseState().holds) return;
    const due = this.preflightReplays.list().some((r) => r.state === 'pending' || r.state === 'retryable-error');
    if (!due) return;
    this.replayAdmissionRunning = true;
    const run = () => { void this.admitReplays()
      .catch((e) => this.audit({ event: 'preflight-replay-admission-error', detail: String(e) }))
      .finally(() => { this.replayAdmissionRunning = false; }); };
    if (this.seams.setTimer) this.seams.setTimer(run, 0); else setImmediate(run);
  }

  private async admitReplays(): Promise<void> {
    const store = this.preflightReplays;
    if (!store) return;
    for (const marker of store.list()) {
      if (this.stopped || !this.leaseState().holds) return;
      if (marker.state !== 'pending' && marker.state !== 'retryable-error') continue;
      if (this.operatorHeld(marker.pr)) continue; // a held change spends no admission attempt; its replay waits for the release
      const current = store.blockIfExpired(marker.key, this.now());
      if (current?.state === 'blocked') {
        this.audit({ event: 'preflight-replay-blocked', pr: marker.pr, reason: current.blockedReason });
        continue;
      }
      const indexed = this.index.get(recordKey(marker.repo, marker.pr, marker.headSha, marker.baseRefName));
      if (indexed && indexed.outcome !== 'error' && indexed.preflight?.reason !== 'preflight-red') {
        store.completeFromJournal(marker.key, this.now());
        continue;
      }
      const same = (e: QueueEntry) => e.pr === marker.pr && e.headSha === marker.headSha && e.baseRefName === marker.baseRefName;
      if (this.queue.some(same) || this.inFlight && same(this.inFlight.entry)) continue;
      if (this.now() < marker.nextAdmissionAt) { this.wakeReplayAt(marker.nextAdmissionAt); continue; }
      const [view, open] = await Promise.all([this.readCoordinatorPr(marker.pr).catch(() => null), this.seams.isPrOpen(marker.pr).catch(() => null)]);
      if (open === false || view && (view.headRefOid !== marker.headSha || view.baseRefName !== marker.baseRefName)) {
        store.cancel(marker.key);
        this.audit({ event: 'preflight-replay-cancelled', pr: marker.pr, reason: open === false ? 'closed' : 'head-or-target-moved' });
        continue;
      }
      if (!view || open === null) {
        const next = store.admissionFailed(marker.key, this.now(), 'pr-unreadable');
        if (next.state !== 'blocked') this.wakeReplayAt(next.nextAdmissionAt);
        continue;
      }
      const result = await this.request(marker.pr, { explicit: true, force: true, replay: true });
      if (result.ok && (result.status === 'queued' || result.status === 'already-queued' || result.status === 'in-flight')) {
        this.audit({ event: 'preflight-replay-admitted', pr: marker.pr, headSha: marker.headSha, status: result.status });
        continue;
      }
      if (result.ok && result.status === 'recorded' && result.record.preflight?.reason !== 'preflight-red') {
        store.completeFromJournal(marker.key, this.now());
        continue;
      }
      const next = store.admissionFailed(marker.key, this.now(), result.ok ? result.status : result.code);
      this.audit({ event: 'preflight-replay-admission-wait', pr: marker.pr, reason: result.ok ? result.status : result.code, attempt: next.admissionAttempts, state: next.state });
      if (next.state !== 'blocked') this.wakeReplayAt(next.nextAdmissionAt);
    }
  }

  private pump(): void {
    if (this.pairs.active && !this.restoring && !this.stopped) {
      for (const entry of [...this.queue]) {
        if (entry.remote || !entry.stack?.train || entry===this.dispatching) continue;
        const a=this.queue.find(q=>q.remote?.attemptId===entry.stack?.parentAttemptId);
        if (!a || !this.pairNext(a,entry)) this.unstackEntry(entry,'pair-no-longer-eligible');
      }
    }
    this.sweepOperatorHeld(); // queue controls: a queue entry of a held change goes to held before anything is chosen
    this.persistQueue();
    this.scheduleReplayAdmission();
    this.reofferHealthDeclinedGreen();
    for (const flight of this.flights()) {
      if (!flight.suiteSlotAcquired && this.seams.foreignSuiteHolders().some(h => h.pid === flight.pgid)) flight.suiteSlotAcquired = true;
    }
    if (this.cfg.peerOnly || this.secondFlight || this.peerRecoveryBlocked || this.reapingSlots) {
      this.publishSuitePriority(!this.stopped && this.flights().some(f => !f.cancelled && !f.suiteSlotAcquired));
      return;
    } // a peer-only service never starts its own queued work
    if (!this.peerClient) this.observeReservation();
    this.scheduleDispatch();
    this.planFollowingEntry();
    // Keep renewing the reservation through child preparation. Releasing it at
    // spawn let ad-hoc suites take the slot before the child reached its lanes.
    // At cap one, a second runnable entry also owns the next slot after this
    // child acquires it; otherwise an ordinary waiter can overtake the queue.
    if (this.inFlight || this.starting) {
      this.reconcileSuitePriority();
      return;
    }
    const next = this.nextRunnableQueuedEntry(true);
    if (!next) { this.publishSuitePriority(false); return; }
    // This claim is written BEFORE checking an occupied slot. Once that slot
    // releases, ordinary suites yield and the next pump can start this verify.
    this.publishSuitePriority(true);
    if (this.failedFileDiagnosisPeer?.busy()) {
      void this.failedFileDiagnosisPeer.preempt('queued-full-verify').then((cleared) => { if (cleared) this.pump(); });
      return;
    }
    const holders = this.seams.foreignSuiteHolders();
    if (holders.length > 0) {
      this.audit({ event: 'overlap', where: 'before-start', holders: holders.map((h) => h.pid) });
      return;
    }
    if (this.offerPreferredPeerFirst(next)) return;
    if (this.pairs.localHelper && next.stack?.train) {
      this.starting=next;
      void this.prepareLocalHelper(next);
      return;
    }
    if (next.kind !== 'main' && (this.stackPinsStale(next) || decideBaseRefresh(next, { now: this.now(), mainMovedAt: this.mainMovedAt }))) {
      // The verify tests the merge with TODAY's base: re-read it right before the start, and
      // confirm the PR is still open (a PR merged or closed while it waited is dropped, not run).
      this.starting = next;
      void this.refreshBaseThenPump(next);
      return;
    }
    if (next.kind === 'main' && this.seams.readMainForDispatch) {
      this.starting = next;
      void this.refreshMainThenStart(next);
      return;
    }
    if (next.kind === 'main') this.retargetStaleMain(next);
    this.startQueuedEntry(next);
  }

  private async readQueuedMainTarget(entry: QueueEntry): Promise<string | null> {
    const observed = this.mainObs.head;
    const fresh = await this.seams.readMainForDispatch!().catch(() => null);
    if (!this.queue.includes(entry)) return null;
    // Which of the three checks failed, so a run of deferrals can be explained afterwards
    // (ledger B40). Recording only: the 60-second deferral itself is unchanged.
    const cause = !isValidSha(fresh) ? 'read-not-a-commit'
      : (this.mainObs.head !== observed && this.mainObs.head !== fresh) ? 'head-changed-during-read'
        : this.mainSupersededAt.has(fresh) ? 'read-head-superseded'
          : null;
    if (cause) {
      const consecutive = (this.mainReadDeferrals.get(entry) ?? 0) + 1;
      this.mainReadDeferrals.set(entry, consecutive);
      entry.notBefore = this.now() + 60_000;
      this.audit({ event: 'main-dispatch-deferred', headSha: entry.headSha, reason: 'main-read-unconfirmed', cause, consecutive });
      return null;
    }
    this.mainReadDeferrals.delete(entry);
    return fresh as string;
  }

  private mainConfirmationHead(): string | null {
    const h = this.health.snapshot();
    return h.state === 'main-suspect' && h.reason === 'first-failure' && h.redHead && isValidSha(h.redHead)
      ? h.redHead : null;
  }

  private isPinnedMainSecondStrike(entry: QueueEntry, fresh: string): boolean {
    return entry.headSha !== fresh && this.mainConfirmationHead() === entry.headSha;
  }

  private applyQueuedMainTarget(entry: QueueEntry, fresh: string): void {
    if (this.isPinnedMainSecondStrike(entry, fresh)) {
      // A dispatch read can be our first observation of the next landing. Do not
      // re-enter pump between selecting the confirmation and starting it.
      if (this.mainObs.head !== fresh) this.noteMainHead(fresh, false);
      this.enqueueMain(fresh, 'head-changed', false, undefined, 'behind-confirmation', false);
      return;
    }
    if (entry.headSha !== fresh) {
      this.audit({ event: 'main-replaced', oldHead: entry.headSha, newHead: fresh, why: 'protected-read-at-start' });
      delete entry.mainFailureFiles;
      entry.headSha = fresh;
      entry.baseSha = fresh;
      entry.errorRetries = 0;
    }
    if (this.mainObs.head !== fresh) this.noteMainHead(fresh, false);
    this.mainObs.handled = fresh;
    this.mainObs.immediate = false;
    this.mainObs.firstUnverifiedAt = null;
  }

  /**
   * Whether a queued `main` entry about to be retargeted to `fresh` may first try equal-tree credit.
   * Only an ordinary retarget does: a must-run entry (an explicit rerun, a shared-failure check, a
   * local corroboration) and a pinned red-main second strike always run in full, a due independent
   * baseline is run in full, and a
   * peer-only service never credits main.
   */
  private retargetCreditEligible(entry: QueueEntry, fresh: string): boolean {
    return entry.kind === 'main' && !entry.remote && entry.explicitRerun !== true
      && entry.headSha !== fresh && !this.isPinnedMainSecondStrike(entry, fresh)
      && !this.cfg.peerOnly && !!this.seams.commitInfo && this.health.isHealthy() && !this.mainBaselineRequired();
  }

  /**
   * Throughput (#4603): a queued `main` check whose start-time protected read finds a newer landing
   * is retargeted to it, and that retarget marks the landing handled, so the head observation's
   * equal-tree credit never runs for it. Before the retarget, give the landing one bounded try of
   * the existing exact proof (maybeCreditEqualTreeMain: same tree, same verifier, policy and node,
   * complete green gating lanes, lease and baseline rules unchanged).
   * Harm prevented: a full main run spent on a landing whose exact tree already passed.
   * 'credited': the landing is green and the entry was dropped. 'start': run the entry on `fresh`.
   * 'stale': the head, lease or entry moved during the proof; the caller starts nothing on `fresh`.
   * 'stale' wins over a credit: a landing credited by a shared proof stays green, but this caller
   * drops nothing and marks nothing once its entry, head or lease moved.
   */
  private async creditRetargetedMainBeforeStart(entry: QueueEntry, fresh: string): Promise<'credited' | 'start' | 'stale'> {
    if (!this.retargetCreditEligible(entry, fresh)) return 'start';
    const oldHead = entry.headSha;
    const lease = this.leaseState();
    // The proof requires the observed head to be the landing; the retarget would record it anyway.
    if (this.mainObs.head !== fresh) this.noteMainHead(fresh, false);
    const stillCurrent = (): boolean => {
      const live = this.leaseState();
      return !this.stopped && this.queue.includes(entry) && entry.headSha === oldHead && !entry.remote
        && this.mainObs.head === fresh && live.holds && live.epoch === lease.epoch && live.holder === lease.holder;
    };
    // Live eligibility (#4603 review 33518d21): enqueueMain(..., 'rerun') can mark this same queued
    // object an explicit rerun while the proof awaits, and a baseline can come due; either keeps the
    // full run. The credit cap is not rechecked: while this entry is current only this landing can be
    // credited, and its own credit may reach the cap.
    const stillEligible = (): boolean => {
      const baseline = this.mainBaselineRequiredReason();
      return entry.explicitRerun !== true && !this.isPinnedMainSecondStrike(entry, fresh)
        && (baseline === null || baseline === 'equal-tree-credit-cap-reached');
    };
    let timedOut = false;
    const proofMs = this.retargetProofMs;
    const deadline = this.now() + proofMs;
    // Live ownership, read inside the proof at its last await and at the health commit: the race
    // below times out only this caller, so a late proof must see that it no longer owns the start.
    const owned = (): boolean => !timedOut && this.now() < deadline && stillCurrent() && stillEligible();
    const proof = (async (): Promise<boolean> => {
      const info = await this.seams.commitInfo!(fresh).catch(() => null); // @silent-fallback-ok: no commit info declines the proof; the full run stays
      if (!owned()) return false;
      return this.maybeCreditEqualTreeMain(fresh, info, false, owned);
    })().catch((): boolean => false); // @silent-fallback-ok: a failed proof keeps the full main run
    let timer: ReturnType<typeof setTimeout> | null = null;
    const bounded = Promise.race([proof, new Promise<boolean>((resolve) => {
      const t = setTimeout(() => { timedOut = true; resolve(false); }, proofMs);
      t.unref?.();
      timer = t;
    })]).finally(() => { if (timer) clearTimeout(timer); });
    this.pendingMainWork.push(bounded);
    void bounded.finally(() => { const i = this.pendingMainWork.indexOf(bounded); if (i >= 0) this.pendingMainWork.splice(i, 1); });
    const credited = await bounded;
    // Guard first (#4603 hold 00088ea9): a shared credit of the landing can resolve true after the
    // observed main moved or this coordinator lost its lease. Nothing below touches the queue or the
    // observation unless this caller still holds the same entry, head and lease.
    if (!stillCurrent()) {
      this.audit({ event: 'main-retarget-credit-missed', oldHead, headSha: fresh, reason: 'moved-during-proof' });
      return 'stale';
    }
    // A shared proof (an observation's pending or finished credit of the same head) never read
    // `owned`, so eligibility is read again here before the entry is dropped.
    if (credited && this.equalTreeMainCreditedHeads.has(fresh) && stillEligible()) {
      // stillCurrent() held just above, with no await since: the entry is queued on its old head,
      // not peer-reserved, and the observed head is the landing.
      this.queue.splice(this.queue.indexOf(entry), 1);
      this.persistQueue();
      this.mainObs.handled = fresh;
      this.mainObs.immediate = false;
      this.mainObs.firstUnverifiedAt = null;
      this.audit({ event: 'main-retarget-credited', oldHead, headSha: fresh });
      return 'credited';
    }
    const reason = !stillEligible() ? 'not-eligible-after-proof' : timedOut ? 'proof-timeout' : 'proof-declined';
    this.audit({ event: 'main-retarget-credit-missed', oldHead, headSha: fresh, reason });
    return 'start';
  }

  private async refreshMainThenStart(entry: QueueEntry): Promise<void> {
    const lease = this.leaseState();
    let fresh: string | null;
    let retarget: 'credited' | 'start' | 'stale' = 'start';
    try {
      fresh = await this.readQueuedMainTarget(entry);
      // `starting` stays set through the proof so no other start overtakes this one. The proof is
      // awaited only when eligible: an ordinary start (same head, must-run, baseline due) keeps the
      // turn it had before #4603, with no added yield between the protected read and the start.
      if (fresh !== null && this.retargetCreditEligible(entry, fresh)) retarget = await this.creditRetargetedMainBeforeStart(entry, fresh);
    } finally { this.starting = null; }
    const currentLease = this.leaseState();
    if (!currentLease.holds || currentLease.epoch !== lease.epoch) return;
    if (retarget !== 'start') { this.pump(); return; }
    if (fresh !== null && this.nextRunnableQueuedEntry() === entry &&
      this.seams.foreignSuiteHolders().length === 0 &&
      !this.failedFileDiagnosisPeer?.busy()) {
      this.applyQueuedMainTarget(entry, fresh);
      this.startQueuedEntry(entry);
    } else {
      this.pump();
    }
  }

  private localPreparation?:{entry:QueueEntry;parent:RemoteMarker;permission:PairPermission;checked:number};

  private async prepareLocalHelper(entry:QueueEntry):Promise<void> {
    let allowed=false;
    try {
      await this.checkStackPinsAtStart(entry);
      if (entry.stack && this.queue.includes(entry)) allowed=await this.checkOrderedChild(entry);
    } catch { this.audit({event:'ordered-credit-refused',reason:'local-pins-unavailable',pr:entry.pr}); }
    finally { if (this.starting===entry) this.starting=null; }
    if (!this.queue.includes(entry) || this.stopped || entry.remote) return;
    const a=this.queue.find(e=>e.remote?.attemptId===entry.stack?.parentAttemptId);
    const permission=allowed && a?.remote && this.pairNext(a,entry);
    if (!a?.remote || !permission || !this.localOpening(permission,entry) || this.nextRunnableQueuedEntry()!==entry) {
      this.unstackEntry(entry,'local-helper-no-longer-eligible');
      this.pump();
      return;
    }
    this.localPreparation={entry,parent:a.remote,permission,checked:this.now()};
    try { this.startQueuedEntry(entry); }
    finally { this.localPreparation=undefined; }
  }

  private startQueuedEntry(next: QueueEntry): void {
    const [entry] = this.queue.splice(this.queue.indexOf(next), 1);
    this.lastStartWasMain = entry.kind === 'main';
    if (entry.kind !== 'main' && this.routineMainGrace?.groupPr === entry.pr && this.now() < this.routineMainGrace.until) {
      this.audit({ event: 'routine-main-grace-group-started', pr: entry.pr, headSha: entry.headSha });
      this.routineMainGrace.until = this.now();
    }
    // SEC-113: a main verify started here while peers could have served it, because D2.3 kept it local.
    if (entry.kind === 'main' && !this.cfg.peerOnly && this.mainOnPeersOn() && !peerMainRoutingAllowed(this.trust(), this.now(), MAIN_HEALTH_LIMITS.unverifiedSuspectMs).allowed) this.mainKeptLocalCount++;
    this.start(entry);
  }

  /** A pending `main` entry about to start (here or on a peer) moves to main's head as observed now; see pump(). */
  private retargetStaleMain(next: QueueEntry): void {
    if (next.kind !== 'main' || !this.health.isHealthy()) return;
    const cur = this.mainObs.head;
    const target = cur === null ? null : (this.releaseAlias.get(cur) ?? cur);
    // SEC-113 D2.3: while main is routed here, only this machine's own verdicts count as covered
    // (peers can write `lastGreenHead` and `verifiedMainHeads`), so a head a peer called green still runs.
    const local = !this.cfg.peerOnly && this.mainOnPeersOn() && !peerMainRoutingAllowed(this.trust(), this.now(), MAIN_HEALTH_LIMITS.unverifiedSuspectMs).allowed;
    const alreadyCovered = target !== null && cur !== null && (local
      ? (target === this.trust().anchor?.head || this.trust().locallyVerified.includes(target))
      : (target === this.health.snapshot().lastGreenHead || this.verifiedMainHeads.includes(target) || this.mainSupersededAt.has(cur)));
    if (target !== null && target !== next.headSha && !alreadyCovered) {
      this.audit({ event: 'main-replaced', oldHead: next.headSha, newHead: target, why: 'stale-at-start' });
      next.headSha = target; next.baseSha = target;
      // The observed head is now the one being verified: its own debounced enqueue is not needed.
      this.mainObs.handled = cur; this.mainObs.firstUnverifiedAt = null;
    }
  }

  private fairShareState(): FairShareState {
    const health = this.health.snapshot();
    // A missing baseline after boot or lease acquisition is due for any current head.
    // A known red head retains the repair alternation, including after holder changes.
    const baselineHasPriority = health.state === 'healthy' || health.reason === 'unverified-too-long'
      || (this.localMainBaselineAt === null && health.redHead === null
        && (health.reason === 'lease-foreign' || health.reason === 'lease-epoch-gap'));
    return { mainHealthy: health.state === 'healthy', mainRed: health.state === 'main-red',
      // The older of the two clocks, as the 3-hour suspect check reads it (SEC-113 D2.2): a peer's green moves only the
      // pool clock, so reading that alone let the Studio's own clock reach 3 h before main was due (01:37 PT, 10 Dec 2026).
      oldestUnverifiedMainAt: olderClock(this.mainObs.oldestUnverifiedAt, this.cfg.peerOnly ? null : this.trust().notLocallyVerifiedAt), oldestUnverifiedMainUnknown: this.health.unverifiedAge().unknownSince !== null,
      localBaselineOverdue: this.mainCreditGeneration > 0 && !this.baselinePriorityUsed
        && baselineHasPriority && this.mainBaselineRequired(),
      lastStartWasMain: this.lastStartWasMain };
  }

  private reconcileSuitePriority(): void {
    if (this.flights().length || this.starting) {
      const preparing = !!this.starting || this.flights().some(f => !f.cancelled && !f.suiteSlotAcquired);
      let onlySlot = false;
      try { onlySlot = this.seams.suiteCapacity?.() === 1; } catch { /* @silent-fallback-ok: unknown cap never over-reserves */ }
      const nextQueued = !preparing && onlySlot && this.nextRunnableQueuedEntry() !== null;
      this.publishSuitePriority(!this.stopped && (preparing || nextQueued));
      return;
    }
    this.publishSuitePriority(this.nextRunnableQueuedEntry() !== null);
  }

  // Keep the completed grace on its head so another held handoff cannot renew it.
  private manualMergeMainGrace: { proof: CurrentMainBaseProof; until: number; deferred: boolean } | null = null;

  private manualMergeMainDeadline(): number | null {
    const share = this.fairShareState();
    const oldest = share.oldestUnverifiedMainAt;
    return share.mainHealthy && this.health.snapshot().redHead === null
      && !this.mainBaselineRequired() && !share.oldestUnverifiedMainUnknown
      && oldest !== null && oldest <= this.now() ? oldest + MAIN_FAIR_SHARE_MS : null;
  }

  // Only the coordinator can advance its independent coverage clock. Leave
  // unhealthy-main repair alternation, an active run and all start gates intact.
  private reserveLocalMain(share: FairShareState, now: number, competing: boolean, graceMs = 0): boolean {
    if (this.cfg.peerOnly || !share.mainHealthy || share.mainRed ||
        !this.readRoutineMainDispatch()?.reserveOrdinaryForPreferredPeer) return false;
    const lease = this.leaseState();
    return lease.holds && lease.holder === this.cfg.machineId &&
      localMainDue(now, share.oldestUnverifiedMainAt, share.oldestUnverifiedMainUnknown === true,
        this.mainBaselineRequired(), competing, graceMs);
  }

  private manualMergeDefersMain(entry: QueueEntry): boolean {
    const grace = this.manualMergeMainGrace;
    if (entry.kind !== 'main' || entry.explicitRerun || !grace
      || this.now() >= grace.until || this.mainObs.head !== grace.proof.expectedBaseSha
      || entry.headSha !== grace.proof.expectedBaseSha) return false;
    const lease = this.leaseState();
    if (!lease.holds || lease.epoch !== grace.proof.leaseEpoch || lease.holder !== grace.proof.leaseHolder
      || this.mainCreditGeneration !== grace.proof.generation) return false;
    const deadline = this.manualMergeMainDeadline();
    if (deadline === null || this.now() >= deadline) return false;
    grace.deferred = true;
    return true;
  }

  private holdMainForManualMerge(pr: number, proof: CurrentMainBaseProof): void {
    const head = proof.expectedBaseSha;
    if (!this.operatorHeld(pr) || !this.operatorMergeMarker(pr)
      || this.mainObs.head !== head || this.manualMergeMainGrace?.proof.expectedBaseSha === head) return;
    const deadline = this.manualMergeMainDeadline();
    const now = this.now();
    if (deadline === null || deadline <= now) return;
    const until = Math.min(now + MANUAL_MERGE_MAIN_GRACE_MS, deadline);
    const grace = { proof, until, deferred: false };
    this.manualMergeMainGrace = grace;
    this.audit({ event: 'manual-merge-main-grace', pr, headSha: head, until: new Date(until).toISOString() });
    const setTimer = this.seams.setTimer ?? ((fn: () => void, ms: number) => { const timer = setTimeout(fn, ms); timer.unref?.(); });
    setTimer(() => {
      if (this.stopped) return;
      if (this.manualMergeMainGrace === grace && grace.deferred && this.mainObs.head === head && this.now() >= until) {
        this.audit({ event: 'manual-merge-main-grace-expired-unused', pr, headSha: head });
      }
      this.pump();
    }, until - now);
  }

  private routineMainDispatchSetting: (() => unknown) | null = null;
  private preferredPeerOffer: { entry: QueueEntry; peer: string; until: number } | null = null;
  private readonly preferredPeerOffered = new WeakSet<QueueEntry>();
  private routineMainGrace: { anchorAt: string; groupPr: number; until: number } | null = null;

  private lastDiskDecline: string | null = null;

  private localDiskAllows(entry: QueueEntry): boolean {
    const disk = this.seams.localStartDisk;
    if (!disk) return true;
    let availableKiB: number | null = null;
    try {
      const sample = disk.availableKiB();
      if (Number.isSafeInteger(sample) && sample >= 0) availableKiB = sample;
    } catch {
      // @silent-fallback-ok: unknown space declines this start and is audited below. The next tick samples again.
      availableKiB = null;
    }
    if (availableKiB !== null && availableKiB >= disk.minimumKiB) {
      this.lastDiskDecline = null;
      return true;
    }
    const reason = availableKiB === null ? 'space-unreadable' : 'below-floor';
    const key = JSON.stringify([entry.pr, entry.headSha, reason]);
    if (key !== this.lastDiskDecline) {
      this.audit({ event: 'local-start-declined', reason, pr: entry.pr, headSha: entry.headSha,
        machineId: this.cfg.machineId, availableKiB, minimumKiB: disk.minimumKiB });
      this.lastDiskDecline = key;
    }
    return false;
  }

  private nextRunnableQueuedEntry(allowRoutineGrace = false): QueueEntry | null {
    // A merge hand-off holds the queue (bounded): the next PR is verified on top of the merge, not against it.
    if (this.stopped || this.restoring || this.blockedBy || this.mergeHold || this.repairingBase.size || this.verifierHold || this.queue.length === 0) {
      return null;
    }
    if (this.notePause()) return null; // an update is waiting only on us
    // Short of memory: this machine starts nothing of its own (peers keep their dispatches).
    const mem = this.selfMemory();
    this.noteMemory(this.cfg.machineId, mem, 'self');
    if (mem) {
      const held = this.memoryHeld.get(this.cfg.machineId);
      // Held a full window: one entry may go; start() begins the next window when it does.
      if (!held || this.now() - held.since < MEMORY_CARE.selfHoldMaxMs) return null;
    }
    // The files on disk must still be the verifier this server labels records with: an update
    // that landed under us holds the queue for the restart instead of spawning a child that refuses.
    if (this.verifierChangedOnDisk()) return null;
    const now = this.now();
    // Stable: FIFO within a level. An ordinary PR that has waited THROUGHPUT_AGING_MS ranks with
    // the merge-throughput label, so the label can never hold an old PR back indefinitely.
    // Queue controls: a fronted change goes ahead of every other change (the ONE order, also used for the hand-off to a peer).
    this.sweepMarkedQueued();
    const ordered = this.orderQueue(this.queue, now);
    // Main-red hold (CMT-1033): while `main` fails a known check, only a repair candidate
    // (a PR that touches or names a failing file) or a `main` verify may take the slot;
    // every other PR entry keeps its place and waits for green. Never a doomed run.
    const hold = this.holdDecision();
    // An entry reserved for a peer attempt (or being prepared for one) is the peer's, never started here.
    // One `main` verify at a time: a pending one waits while a peer runs another.
    const mainOnPeer = !!this.remoteMain();
    const pin = this.mainConfirmationHead();
    let admissible: QueueEntry[] = ordered.filter((e) => !e.remote && e !== this.dispatching && !this.markHolds(e)
      && (e.kind === 'main' || !!e.stack || !this.stackDependencyBlocks(e.pr, e.headSha))
      && !this.retiringStack(e) && e !== this.trainPlanning && !this.deferToTrainPeer(e, now)
      && !this.reservedPeer(e, hold)
      && this.parallelChangeAllowed(e, 'local')
      // Even during the health write, dispatch read or retry backoff, only the
      // failed head may run. Peer routing already requires healthy main.
      && (e.kind !== 'main' || (!mainOnPeer && (!pin || e.headSha === pin)))
      && !(e.kind === 'main' && e.headSha === this.mainParentCreditPendingHead));
    // Queue controls, the start check: a change the operator holds never starts (its entry is
    // normally already out of the queue; this covers one that could not be moved yet).
    if (this.queueControlsOn() && this.operator.anyHold()) admissible = admissible.filter((e) => e.kind === 'main' || !this.operator.isHeld(e.pr));
    if (hold.active) {
      this.noteHold(hold);
      const held = new Set(hold.heldPrs.map((h) => h.pr));
      admissible = admissible.filter((e) => e.kind === 'main' || !held.has(e.pr));
      if (admissible.length === 0) {
        if (this.holdIdleAudited !== hold.redHead) {
          this.holdIdleAudited = hold.redHead;
          this.audit({ event: 'main-red-hold-idle', redHead: hold.redHead, held: hold.heldPrs.length, failingFiles: hold.failingFiles });
        }
        return null;
      }
    }
    // Planned gaps: an entry a binding gap on this machine holds back keeps its place and waits for the gap's end.
    if (this.seams.plannedGapAdmission) {
      const self = this.plannedGapSelfMachineId();
      admissible = admissible.filter((e) => !this.plannedGapHolds(e, self));
    }
    const fairShare = this.fairShareState();
    // Decide after all safety filters and before optional waits and resumeFirst.
    // A stale-base replacement competes on exactly the same terms as any new start.
    const ready = (e: QueueEntry) => e.notBefore === undefined || e.notBefore <= now;
    const main = admissible.find(e => e.kind === 'main' && ready(e));
    if (main && this.localHelperOwesMain()) return this.localDiskAllows(main) ? main : null;
    if (main) {
      const competing = admissible.some(e => e.kind !== 'main' && ready(e));
      const grace = Math.max(0, (this.manualMergeMainGrace?.until ?? now) - now,
        this.readRoutineMainDispatch()?.groupPr ? ROUTINE_MAIN_GRACE_MS : 0);
      if (this.reserveLocalMain(fairShare, now, competing, grace)) return this.localDiskAllows(main) ? main : null;
    }
    admissible = admissible.filter(e => !this.manualMergeDefersMain(e));
    const d = decideStart({ foreignHolders: 0, queue: admissible, now, fairShare });
    if (d.kind !== 'start') return null;
    const candidate = this.applyRoutineMainDispatch(admissible[d.index], admissible, fairShare, now, allowRoutineGrace);
    // Also reached after the protected main read. Never set notBefore: it would stop a peer too.
    return candidate && this.localDiskAllows(candidate) ? candidate : null;
  }

  // Confirmed travel fallback for one peer: the policy is on, prefers this peer, and turns the ordinary
  // reservation off explicitly. Absent, unreadable or any other value is not confirmation.
  private ordinaryTravelFallback(machineId: string): boolean {
    try {
      const raw = this.routineMainDispatchSetting?.();
      const policy = parseRoutineMainDispatchPolicy(raw);
      return !!policy && policy.preferredPeerMachineId === machineId
        && (raw as { reserveOrdinaryForPreferredPeer?: unknown }).reserveOrdinaryForPreferredPeer === false;
    } catch { return false; } // @silent-fallback-ok: an unreadable setting confirms nothing, so nothing is retired
  }

  private reservesOrdinaryFor(machineId: string): boolean {
    const policy = this.readRoutineMainDispatch();
    return !!policy?.reserveOrdinaryForPreferredPeer && policy.preferredPeerMachineId === machineId;
  }

  private readRoutineMainDispatch(): ReturnType<typeof parseRoutineMainDispatchPolicy> {
    try { return parseRoutineMainDispatchPolicy(this.routineMainDispatchSetting?.()); }
    catch { return null; } // @silent-fallback-ok: unreadable opt-in leaves ordinary scheduling in control
  }

  // Classify the work itself. Lack of a free peer slot never makes an ordinary change local.
  private reservedPeer(e: QueueEntry, hold: MainRedHoldDecision): string | null {
    if (e.kind === 'main' || e.stack || e.peerAttempt || e.preflightBypassRetry || e.ruleTestsBypassRetry
      || (e.remoteAttempts ?? 0) >= PEER_LIMITS.maxAttemptsPerEntry
      || (hold.active && hold.repairPrs.some(r => r.pr === e.pr))) return null;
    const policy = this.readRoutineMainDispatch();
    if (!policy?.reserveOrdinaryForPreferredPeer || !policy.preferredPeerMachineId) return null;
    if (this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, ...e, policyHash: this.policyHash }))) return null;
    return policy.preferredPeerMachineId;
  }

  private reservationWait: { peer: string; since: number; alerted: boolean } | null = null;

  // Use the existing coordinator tick. Never dispatch, retry or lift a hold from this observer.
  private observeReservation(): void {
    const policy = this.readRoutineMainDispatch();
    const peer = policy?.reserveOrdinaryForPreferredPeer && policy.preferredPeerMachineId;
    if (!peer && !this.reservationWait) return;
    const now = this.now();
    const key = 'local-verify:preferred-peer-reservation';
    const hold = this.holdDecision();
    const waiting = peer && !this.stopped && !this.restoring && !this.blockedBy && !this.mergeHold
      && !this.verifierHold && this.leaseState().holds && this.queue.find(e => !e.remote && e !== this.dispatching && e !== this.starting
      && !(e.notBefore && e.notBefore > now) && !this.operatorHeld(e.pr)
      && !(hold.active && hold.heldPrs.some(h => h.pr === e.pr)) && this.reservedPeer(e, hold) === peer
      && !this.plannedGapHolds(e, peer));
    const status = peer ? this.peerHealth.get(peer) : undefined;
    const fresh = status && now - status.statusAt < PEER_LIMITS.statusMs ? status.status : null;
    const busy = this.queue.some(e => e.remote?.machineId === peer)
      || fresh?.inFlight || fresh?.slotBusy || fresh?.draining;
    if (!peer || !waiting || busy || (this.reservationWait && this.reservationWait.peer !== peer)) {
      if (this.reservationWait?.alerted) {
        try { this.seams.clearSignal?.(key, 'The reservation is no longer stalled.'); }
        catch { /* @silent-fallback-ok: attention rows expire independently */ }
      }
      this.reservationWait = null;
      return;
    }
    const wait = this.reservationWait ??= { peer, since: now, alerted: false };
    if (wait.alerted || now - wait.since < 5 * 60_000) return;
    wait.alerted = true;
    const reason = !this.configuredPeers().some(p => p.machineId === peer) ? 'missing'
      : !fresh ? 'no-current-status' : fresh.enabled === false ? 'disabled' : 'no-acceptance';
    const note = 'Change #' + waiting.pr + ' is waiting for ' + peer + ' after five minutes without dispatch (' + reason
      + '). Check peer health and planned holds before deciding on a takeover.';
    this.audit({ event: 'preferred-peer-reservation-stalled', peer, pr: waiting.pr, reason, since: wait.since });
    this.signal(key, { peer, pr: waiting.pr, note });
    const send = this.operatorNotifier;
    if (send) void Promise.resolve().then(() => send({ subject: 'A reserved verification is waiting', body: note }))
      .then(result => this.audit({ event: 'preferred-peer-notice', peer, sent: result.sent }),
        error => this.audit({ event: 'preferred-peer-notice-error', peer, detail: String(error) }));
  }

  private preferredPeerAllows(entry: QueueEntry, machineId: string): boolean {
    const offer = this.preferredPeerOffer;
    return !offer || offer.entry !== entry || this.now() >= offer.until
      || this.readRoutineMainDispatch()?.preferredPeerMachineId !== offer.peer || offer.peer === machineId;
  }

  private finishPreferredPeerOffer(offer: NonNullable<LocalVerifyService['preferredPeerOffer']>): void {
    if (this.preferredPeerOffer !== offer) return;
    this.preferredPeerOffer = null;
    if (!this.stopped) this.pump();
  }

  private offerPreferredPeerFirst(entry: QueueEntry): boolean {
    if (entry.kind === 'main' || entry.stack || entry.resumeFirst || !this.peerClient || !this.health.isHealthy()) return false;
    const policy = this.readRoutineMainDispatch();
    const peer = policy?.preferredPeerMachineId;
    if (!peer || policy.groupPr === entry.pr) return false;
    const now = this.now();
    const previous = this.preferredPeerOffer;
    if (previous?.entry === entry) {
      if (previous.peer === peer && now < previous.until) return true;
      this.preferredPeerOffer = null;
    }
    if (this.preferredPeerOffer || this.preferredPeerOffered.has(entry)
      || decideBaseRefresh(entry, { now, mainMovedAt: this.mainMovedAt })
      || !this.dispatchable(entry, new Set())
      || !this.configuredPeers().some(target => {
        if (target.machineId !== peer) return false;
        if (!this.queue.some(other => other.remote?.machineId === peer)) return true;
        const cached = this.peerHealth.get(peer);
        return target.slots === 2 && !!cached?.status && now - cached.statusAt < PEER_LIMITS.statusMs
          && availablePeerSlot(target, cached.status, this.queue) !== null;
      })) return false;
    this.preferredPeerOffered.add(entry);
    const offer = { entry, peer, until: now + PREFERRED_PEER_OFFER_MS };
    this.preferredPeerOffer = offer;
    this.audit({ event: 'preferred-peer-offer', pr: entry.pr, headSha: entry.headSha, peer, until: new Date(offer.until).toISOString() });
    const setTimer = this.seams.setTimer ?? ((fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); });
    const wake = () => {
      if (this.preferredPeerOffer !== offer) return;
      const remaining = offer.until - this.now();
      if (remaining > 0) { setTimer(wake, remaining); return; }
      this.finishPreferredPeerOffer(offer);
    };
    setTimer(wake, PREFERRED_PEER_OFFER_MS);
    return true;
  }

  private applyRoutineMainDispatch(
    selected: QueueEntry, admissible: QueueEntry[], fairShare: FairShareState, now: number, allowGrace: boolean,
  ): QueueEntry | null {
    const policy = this.readRoutineMainDispatch();
    const oldest = fairShare.oldestUnverifiedMainAt;
    const anchorAt = this.trust().anchor?.finishedAt;
    const lease = this.leaseState();
    if (!policy?.groupPr || !fairShare.mainHealthy || fairShare.oldestUnverifiedMainUnknown
      || oldest === null || oldest > now || !anchorAt || !this.mainObs.head
      || !lease.holds || lease.epoch === null || lease.holder !== this.cfg.machineId
      || this.mainBaselineRequired()) return selected;
    const main = admissible.find((entry) => entry.kind === 'main' && (entry.notBefore === undefined || entry.notBefore <= now));
    if (!main || main.explicitRerun || this.queue.some((entry) => entry.kind === 'main' && entry.explicitRerun)) return selected;
    const latest = routineMainGroupLatestStart(oldest, MAIN_FAIR_SHARE_MS, MAIN_HEALTH_LIMITS.unverifiedSuspectMs);
    if (selected.kind !== 'main') {
      // Normal ordering already picks a ready group. Keep it local through the
      // existing starting/dispatching reservation, only if its runtime fits.
      return selected.pr === policy.groupPr && !selected.resumeFirst && now > latest ? main : selected;
    }
    if (now >= latest || policy.expectedReadyAt === null || policy.expectedReadyAt > Math.min(latest, now + ROUTINE_MAIN_GRACE_MS)
      || this.queue.some((entry) => entry.pr === policy.groupPr && (entry.remote || entry === this.dispatching))) return selected;
    const prior = this.routineMainGrace;
    if (prior?.anchorAt === anchorAt) {
      return prior.groupPr === policy.groupPr && now < prior.until ? null : selected;
    }
    if (!allowGrace || policy.expectedReadyAt < now || this.seams.foreignSuiteHolders().length > 0) return selected;
    const until = Math.min(now + ROUTINE_MAIN_GRACE_MS, latest);
    this.routineMainGrace = { anchorAt, groupPr: policy.groupPr, until };
    this.audit({ event: 'routine-main-grace', headSha: selected.headSha, groupPr: policy.groupPr, until: new Date(until).toISOString() });
    const setTimer = this.seams.setTimer ?? ((fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); });
    setTimer(() => { if (!this.stopped) this.pump(); }, until - now);
    return null;
  }

  /**
   * Does a binding planned gap on `machine` hold this entry back now? Held ⇒ one
   * `planned-gap-deferred` audit row per (gap, PR, head) and a pump armed at the gap's end, so the
   * entry starts when the gap ends with no other event needed. Only admission is asked: a running
   * check is never cancelled. A ladder car (the merge-throughput label level) is held by the
   * window only, never by the drain. A seam that throws, or a record that cannot be read, admits
   * (a broken gap record must never stop the line) and is audited once per distinct error.
   */
  private plannedGapSelfMachineId(): string {
    try {
      const id = this.seams.plannedGapSelfMachineId?.();
      if (typeof id === 'string' && id.length > 0) return id;
    } catch { /* @silent-fallback-ok — the service's own id, which the fallback accessor also produces on a host without an identity */ }
    return this.cfg.machineId;
  }

  private plannedGapHolds(entry: Pick<QueueEntry, 'pr' | 'headSha' | 'kind' | 'priority'>, machine: string): boolean {
    const ask = this.seams.plannedGapAdmission;
    if (!ask) return false;
    let d: AdmissionDecision;
    try {
      d = ask.call(this.seams, {
        machine, now: this.now(), isMain: entry.kind === 'main',
        windowOnly: entry.kind !== 'main' && entry.priority === QUEUE_PRIORITY.mergeThroughput,
      });
    } catch (err) {
      this.notePlannedGapError(err instanceof Error ? err.message : String(err));
      return false; // @silent-fallback-ok — audited once above; a gap check that cannot answer admits, so the line never stops on it
    }
    if (!d.blocked) {
      if (d.recordError) this.notePlannedGapError(d.recordError);
      return false;
    }
    const key = `${d.gapId}:${entry.pr}:${entry.headSha}`;
    if (!this.plannedGapDeferred.has(key)) {
      if (this.plannedGapDeferred.size >= 2000) this.plannedGapDeferred.clear(); // bounded: at worst a repeated row, never growth
      this.plannedGapDeferred.add(key);
      this.audit({ event: PLANNED_GAP_DEFERRED_EVENT, gapId: d.gapId, pr: entry.pr, head: entry.headSha, machine, phase: d.phase, endAt: d.endAt });
    }
    const end = Date.parse(d.endAt);
    if (Number.isFinite(end)) this.wakePlannedGapAt(end);
    return true;
  }

  private notePlannedGapError(detail: string): void {
    const cut = detail.slice(0, 200);
    if (this.plannedGapErrorAudited === cut) return;
    this.plannedGapErrorAudited = cut;
    this.audit({ event: 'planned-gap-check-error', detail: cut, decision: 'admitted' });
  }

  /** Pump once just after a gap ends (the earliest pending end wins; a later one is re-armed by that pump). */
  private wakePlannedGapAt(at: number): void {
    if (this.stopped || (this.plannedGapWakeAt !== 0 && this.plannedGapWakeAt <= at)) return;
    this.plannedGapWakeAt = at;
    const run = () => {
      if (this.plannedGapWakeAt !== at) return;
      this.plannedGapWakeAt = 0;
      if (!this.stopped) this.pump();
    };
    const delay = Math.max(1, at - this.now() + 1);
    if (this.seams.setTimer) this.seams.setTimer(run, delay);
    else { const timer = setTimeout(run, delay); timer.unref?.(); }
  }

  private publishSuitePriority(active: boolean): void {
    if (!active && !this.suitePriorityClaimed) return;
    try {
      this.seams.setSuitePriority?.(active);
      this.suitePriorityClaimed = active;
    } catch (err) {
      this.audit({ event: 'suite-priority-error', detail: err instanceof Error ? err.message.slice(0, 200) : String(err) });
    }
  }

  /** Admission and pre-start refresh both age the answer from the beginning of the
   * read. A main observation or handoff during the await supersedes the answer. */
  private beginBaseRead(baseRefName: string) {
    const at = this.now();
    const revision = this.retriedMainHeadRevision;
    const movedAt = this.mainMovedAt;
    return { at, problem: (): 'superseded' | 'expired' | null => {
      if (baseRefName === 'main' && (revision !== this.retriedMainHeadRevision || movedAt !== this.mainMovedAt)) return 'superseded';
      const now = this.now();
      return now < at || now - at >= MERGE_LINE.baseRefreshAfterMs ? 'expired' : null;
    } };
  }

  /** Local starts (including derived greens) and peer reservations must pass this
   * check when a read is due, even if a second admission refreshed the same PR. */
  private beginBaseRefresh(entry: QueueEntry): (fresh: string | null) => boolean {
    const read = this.beginBaseRead(entry.baseRefName);
    const priorBase = entry.baseSha;
    const priorResolution = entry.baseResolvedAt;
    return (fresh) => {
      const reason = entry.baseSha !== priorBase || entry.baseResolvedAt !== priorResolution ? 'superseded' : read.problem();
      if (!fresh || !isValidSha(fresh) || reason) {
        // A normal tick retries the read. Both selectors respect notBefore, so a
        // failed local read cannot immediately spin or spill onto another machine.
        entry.baseResolvedAt = 0;
        entry.notBefore = Math.max(entry.notBefore ?? 0, this.now() + 60_000);
        this.audit({ event: 'base-refresh-failed', pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha,
          reason: reason ?? 'unreadable', notBefore: entry.notBefore });
        return false;
      }
      if (fresh !== entry.baseSha) {
        this.audit({ event: 'base-refreshed', pr: entry.pr, headSha: entry.headSha, oldBase: entry.baseSha, newBase: fresh });
        entry.baseSha = fresh;
      }
      entry.baseResolvedAt = read.at;
      return true;
    };
  }

  /** A definite closure drops the entry. A required base read must succeed before either starting or deriving a green. */
  private async refreshBaseThenPump(entry: QueueEntry): Promise<void> {
    if (entry.stack) {
      // Stacked: the pins and live main are re-read at the actual start; any change unstacks it.
      await this.checkStackPinsAtStart(entry);
      this.starting = null;
      this.pump();
      return;
    }
    const acceptBase = this.beginBaseRefresh(entry);
    const [fresh, open] = await Promise.all([
      this.seams.baseHead ? this.seams.baseHead(entry.baseRefName).catch(() => null) : Promise.resolve(null),
      this.seams.isPrOpen(entry.pr).catch(() => null),
    ]);
    this.starting = null;
    if (this.stopped) return;
    if (this.queue.includes(entry) && open === false) {
      // Unknown (null) keeps it: only a definite "not open" drops an entry.
      this.queue.splice(this.queue.indexOf(entry), 1);
      this.audit({ event: 'dequeued', pr: entry.pr, reason: 'closed', headSha: entry.headSha });
      this.operatorOnClosed(entry.pr);
    } else if (this.queue.includes(entry) && acceptBase(fresh)) {
      const exec = this.execIndex.get(executionKey(entry.headSha, entry.baseSha));
      if (exec && exec.outcome === 'success' && !entry.stack) {
        this.queue.splice(this.queue.indexOf(entry), 1);
        this.audit({ event: 'derived-at-start', pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha });
        this.complete({ ...exec, pr: entry.pr, baseRefName: entry.baseRefName }, 'derived', null, undefined, undefined, entry.firstObservedAt);
      }
    }
    this.pump();
  }

  private stackDependencyBlocks(pr: number, headSha: string): boolean {
    return this.stackDependencies.blocks(pr, headSha);
  }

  /* @self-action-controller: local-verify-merge-handoff */
  /**
   * Hand a green PR record to the merge watcher at once and hold the queue until that
   * attempt settles (or `MERGE_LINE.handoffMaxMs`), so the next verify starts on top of
   * the merge. One hand-off per record; one hold at a time; every merge gate (lease,
   * latches, breaker, holds, code owners, independent review, safe-merge) stays the
   * watcher's. One transient CI-context read refusal may be retried once through that watcher.
   */
  private offerMerge(record: LocalVerifyRecord, requireCurrentBase = false, retained?: RetainedOffer): void {
    if (this.stackDependencyBlocks(record.pr, record.headSha)) {
      this.audit({ event: 'merge-handoff-skipped', pr: record.pr, headSha: record.headSha, reason: 'stack-dependency-held' });
      return;
    }
    const currentMainHead = this.mainObs.head;
    const d = decideMergeHandoff({ outcome: record.outcome, kind: record.kind, wired: this.mergeHandoff !== null, enabled: this.mergeLineOn(), stopped: this.stopped, holdOpen: this.mergeHold !== null });
    const needsMainBaseProof = record.baseRefName === 'main';
    if (!d.handoff) {
      if (d.skip === 'hold-active') {
        this.audit({ event: 'merge-handoff-skipped', pr: record.pr, headSha: record.headSha, reason: d.skip, holdPr: this.mergeHold?.pr });
        // A green cannot be re-offered safely while another merge owns the hold.
        // Queue a full current-base run after it releases; cached main may lag.
        if (needsMainBaseProof) this.requestFreshStaleBase(record, currentMainHead);
      }
      return;
    }
    if (needsMainBaseProof) {
      const key = `${record.pr}:${record.headSha}`;
      this.handoffReadRetry.supersedePr(record.pr, 'fresh-offer');
      const existing = this.stackedCandidatesByLandingKey.get(key);
      if (!requireCurrentBase && existing && this.now() - existing.preparedAt < MERGE_LINE.handoffMaxMs) {
        this.startMergeHandoff(record, existing, currentMainHead);
        return;
      }
      if (existing) this.stackedCandidatesByLandingKey.delete(key);
      const pair=this.pairs.forAttempt(record.attempt?.id);
      if (pair && pair.child.attemptId===record.attempt?.id) {
        this.requestFreshStaleBase(record,currentMainHead);
        return;
      }
      const hold = { pr: record.pr, headSha: record.headSha, since: this.now() };
      this.mergeHold = hold;
      const leaseAtHandoff = this.leaseState();
      this.writeMergeHold('handoff');
      void this.prepareMainBaseHandoff(record, hold, requireCurrentBase, !!retained?.flight).then((prepared) => {
        // Ownership is sampled here, after preparation's final await and before acting on its
        // answer: a lost hold, lease (holder or epoch) or service wins over every main answer.
        const lostNow = this.handoffOwnershipLost(hold, leaseAtHandoff.epoch, leaseAtHandoff.holder);
        if (lostNow && !(prepared && 'ownershipLost' in prepared)) prepared = { ownershipLost: lostNow };
        if (prepared && 'unhealthyMain' in prepared && this.mergeHold === hold) {
          this.mergeHold = null;
          this.clearMergeHold();
          const retain = !requireCurrentBase
            && (this.healthDeclinedGreens.has(record.pr) || this.healthDeclinedGreens.size < this.queueCap());
          if (retain) {
            this.healthDeclinedGreens.set(record.pr, {
              record, leaseEpoch: leaseAtHandoff.epoch ?? null, leaseHolder: leaseAtHandoff.holder ?? null,
            });
          }
          this.audit({ event: 'merge-handoff-main-unhealthy', pr: record.pr, headSha: record.headSha,
            recordedBase: record.baseSha, currentMainHead: record.baseSha,
            mainHealth: prepared.unhealthyMain, action: retain ? 'retained-until-main-healthy' : 'fresh-verify-requested' });
          if (!retain) this.requestFreshStaleBase(record, record.baseSha, 'main-unhealthy');
          this.pump();
          return;
        }
        if (prepared && 'unreadableMain' in prepared && this.mergeHold === hold) {
          // A failed live-main read proves nothing about the base: release the hold and keep
          // the green for one retry instead of requesting a new verification.
          this.mergeHold = null;
          this.clearMergeHold();
          this.audit({ event: 'merge-handoff-main-base-unreadable', pr: record.pr, headSha: record.headSha,
            recordedBase: record.baseSha, stage: prepared.unreadableMain });
          this.armHandoffReadRetry(record, record.baseSha, 'current-base-main-unreadable', requireCurrentBase || prepared.unreadableMain === 'stability-read', hold.since);
          this.pump();
          return;
        }
        if (prepared && 'ownershipLost' in prepared) {
          // The hold, the lease or the service went away while main was read. Nothing about main is
          // proven: no fresh verification, no read retry, and only this hand-off's own hold is released
          // (another owner's hold is never cleared). The ordinary watcher still sees the green.
          if (this.mergeHold === hold) { this.mergeHold = null; this.clearMergeHold(); }
          this.audit({ event: 'merge-handoff-ownership-lost', pr: record.pr, headSha: record.headSha,
            recordedBase: record.baseSha, why: prepared.ownershipLost, action: 'none' });
          this.pump();
          return;
        }
        if (!prepared || 'unhealthyMain' in prepared || 'unreadableMain' in prepared || this.mergeHold !== hold) {
          if (this.mergeHold === hold) { this.mergeHold = null; this.clearMergeHold(); }
          this.audit({ event: 'merge-handoff-stale-base', pr: record.pr, headSha: record.headSha,
            recordedBase: record.baseSha, currentMainHead, action: 'fresh-verify-requested',
            stackedProof: prepared ? 'invalidated-before-handoff' : 'unavailable-or-mismatched' });
          this.requestFreshStaleBase(record, currentMainHead);
          this.pump();
          return;
        }
        if ('stackedCandidate' in prepared) {
          const candidate = prepared.stackedCandidate;
          this.stackedCandidatesByLandingKey.set(key, candidate);
          while (this.stackedCandidatesByLandingKey.size > 50) {
            this.stackedCandidatesByLandingKey.delete(this.stackedCandidatesByLandingKey.keys().next().value as string);
          }
          this.audit({ event: 'merge-handoff-stacked-tree-accepted', pr: record.pr, headSha: record.headSha,
            testedBaseSha: candidate.recordBaseSha, currentBaseSha: candidate.expectedBaseSha,
            testedTree: candidate.testedTree, prospectiveTree: candidate.releaseBridge?.prospectiveTree ?? candidate.testedTree,
            potentialMergeCommitSha: candidate.potentialMergeCommitSha, ...(candidate.stalePreview ? { stalePreview: candidate.stalePreview } : {}) });
          this.startMergeHandoff(record, candidate, currentMainHead, hold);
        } else {
          this.audit({ event: 'merge-handoff-main-base-accepted', pr: record.pr, headSha: record.headSha,
            testedBaseSha: record.baseSha, currentBaseSha: prepared.currentBaseProof.expectedBaseSha });
          this.startMergeHandoff(record, null, currentMainHead, hold, prepared.currentBaseProof, retained);
        }
      }).catch((error) => {
        // @silent-fallback-ok: proof-read errors release the hold and queue a fresh full verification.
        const lostOnError = this.handoffOwnershipLost(hold, leaseAtHandoff.epoch, leaseAtHandoff.holder);
        if (this.mergeHold === hold) { this.mergeHold = null; this.clearMergeHold(); }
        this.audit({ event: 'merge-handoff-stacked-tree-declined', pr: record.pr, headSha: record.headSha,
          reason: 'proof-read-error', detail: String(error).slice(0, 160), ...(lostOnError ? { ownershipLost: lostOnError } : {}) });
        if (lostOnError) { this.pump(); return; } // a stale owner never requests a repair
        this.requestFreshStaleBase(record, currentMainHead);
        this.pump();
      });
      return;
    }
    if (!d.handoff) {
      this.audit({ event: 'merge-handoff-skipped', pr: record.pr, headSha: record.headSha, reason: d.skip, holdPr: this.mergeHold?.pr });
      return;
    }
    const hold = { pr: record.pr, headSha: record.headSha, since: this.now() };
    this.mergeHold = hold;
    this.writeMergeHold('handoff'); // a planned restart waits (bounded) for this merge attempt
    this.startMergeHandoff(record, null, currentMainHead, hold);
  }

  /**
   * Whether this hand-off still owns the merge line: the service is running, `hold` is still the
   * current merge hold, and the lease is held by the same holder at the same epoch it was proven
   * under. Callers sample it after their final await, immediately before acting.
   */
  private handoffOwnershipLost(hold: { pr: number; headSha: string; since: number },
    epoch: number | null, holder: string | null): 'stopping' | 'hold-lost' | 'lease-lost' | null {
    if (this.stopped) return 'stopping';
    if (this.mergeHold !== hold) return 'hold-lost';
    const live = this.leaseState();
    return !live.holds || live.epoch !== epoch || live.holder !== holder ? 'lease-lost' : null;
  }

  private async prepareMainBaseHandoff(record: LocalVerifyRecord, hold: { pr: number; headSha: string; since: number },
    requireCurrentBase: boolean, exactOnly = false): Promise<
    { currentBaseProof: CurrentMainBaseProof } | { stackedCandidate: StackedMergeCandidate }
    | { unhealthyMain: MainHealthSnapshot['state'] } | { unreadableMain: 'first-read' | 'stability-read' }
    | { ownershipLost: 'stopping' | 'hold-lost' | 'lease-lost' } | null> {
    if (!this.seams.baseHead || record.baseRefName !== 'main' || record.outcome !== 'success'
      || record.pr < 1 || !isValidSha(record.baseSha) || !isValidSha(record.headSha)) return null;
    const lease = this.leaseState();
    // Ownership lost (stop, hold, lease) proves nothing about main: never a stale-base repair.
    const lost = (): { ownershipLost: 'stopping' | 'hold-lost' | 'lease-lost' } | null => {
      const why = this.handoffOwnershipLost(hold, lease.epoch, lease.holder);
      return why ? { ownershipLost: why } : null;
    };
    const lostAtStart = lost();
    if (lostAtStart) return lostAtStart;
    const healthBefore = this.health.snapshot();
    const wasUnhealthy = healthBefore.state !== 'healthy' || healthBefore.redHead !== null;
    let freshBase = await this.seams.baseHead('main').catch(() => null); // @silent-fallback-ok: an unreadable authoritative base refuses this hand-off and keeps the green for one read retry.
    // Sampled after the read, before any answer: lost ownership wins over an unreadable,
    // unchanged or moved first read (a stale owner never asks for a repair).
    const lostAfterFirst = lost();
    if (lostAfterFirst) return lostAfterFirst;
    if (!freshBase || !isValidSha(freshBase)) return { unreadableMain: 'first-read' };
    if (freshBase !== record.baseSha) {
      // Overlap never uses the idle path's release-preview exception.
      if (wasUnhealthy || exactOnly) return null;
      const refusal = { mayPass: false };
      const note = (mayPass: boolean): void => { refusal.mayPass = mayPass; };
      let release = await this.matchesReleasePreview(record, freshBase, note);
      for (const waitMs of RELEASE_RECHECK.waitsMs) {
        if (release || !refusal.mayPass || lost() || this.now() - hold.since >= RELEASE_RECHECK.maxMs) break;
        this.audit({ event: 'merge-handoff-release-recheck', pr: record.pr, headSha: record.headSha, testedBase: record.baseSha, release: freshBase, waitMs });
        await new Promise<void>((resolve) => {
          (this.seams.setTimer ?? ((fn: () => void, ms: number) => { setTimeout(fn, ms).unref?.(); }))(resolve, waitMs);
        });
        if (lost()) break;
        freshBase = await this.seams.baseHead('main').catch(() => null); // @silent-fallback-ok: as the first read above (the green is kept for one read retry).
        const lostAfterRead = lost();
        if (lostAfterRead) return lostAfterRead;
        // Main already moved past the tested base, so a read that shows it again is stale: keep the green, as an unreadable one.
        if (!freshBase || !isValidSha(freshBase) || freshBase === record.baseSha) return { unreadableMain: 'first-read' };
        refusal.mayPass = false;
        release = await this.matchesReleasePreview(record, freshBase, note);
      }
      const lostAfterProof = lost();
      if (lostAfterProof) return lostAfterProof;
      if (!release) {
        if (requireCurrentBase) return null;
        const stackedCandidate = await this.prepareStackedMergeCandidate(record, hold);
        return lost() ?? (stackedCandidate ? { stackedCandidate } : null);
      }
      this.audit({ event: 'merge-handoff-release-preview', pr: record.pr, testedBase: record.baseSha, release: freshBase });
    }
    const stableBase = await this.seams.baseHead('main').catch(() => null); // @silent-fallback-ok: a failed second read cannot establish a stable current-base proof; it is kept for one read retry.
    const lostAfter = lost();
    if (lostAfter) return lostAfter;
    if (stableBase === null || !isValidSha(stableBase)) return { unreadableMain: 'stability-read' };
    if (stableBase !== freshBase) return null; // a proven moved main: the stale-base repair
    const healthAfter = this.health.snapshot();
    if (wasUnhealthy || healthAfter.state !== 'healthy' || healthAfter.redHead !== null) {
      return { unhealthyMain: wasUnhealthy ? healthBefore.state : healthAfter.state };
    }
    return { currentBaseProof: { expectedBaseSha: freshBase, generation: this.mainCreditGeneration,
      leaseEpoch: lease.epoch, leaseHolder: lease.holder } };
  }

  /**
   * Whether live main is the tested base plus certified releases only, and this PR lands there as tested.
   * Every refusal before the proof writes one `merge-handoff-release-refused` line with its stage. `onRefused`
   * is told whether the same question may soon get another answer (a read that failed or was not ready).
   */
  private async matchesReleasePreview(record: LocalVerifyRecord, base: string, onRefused?: (mayPass: boolean) => void): Promise<boolean> {
    const refuse = (stage: 'precondition' | 'chain' | 'preview', reason: string, mayPass: boolean, at?: string): false => {
      this.audit({ event: 'merge-handoff-release-refused', pr: record.pr, headSha: record.headSha, testedBase: record.baseSha, main: base,
        stage, reason, mayPass, ...(at ? { at } : {}) });
      onRefused?.(mayPass);
      return false;
    };
    // The first condition that fails is named, so the line says why the trees were never compared (20 Dec, #4885:
    // a short run met a release, and the one reason 'seams-or-record' was read as a lost full pass).
    // Direct returns keep TypeScript's narrowing of the optional seams for the calls below.
    if (!this.seams.commitInfo || !this.seams.prospectiveMergeTree || (!this.seams.releasePreviewDelta && !this.seams.releaseProof)) return refuse('precondition', 'seams', false);
    if (record.shortRun !== undefined) return refuse('precondition', 'shortRun', false);
    if (record.borrowed) return refuse('precondition', 'borrowed', false);
    if (!isValidSha(record.mergeTree)) return refuse('precondition', 'mergeTree', false);
    if (record.verifierVersion !== this.cfg.verifierVersion) return refuse('precondition', 'verifierVersion', false);
    if (record.policyHash !== this.policyHash) return refuse('precondition', 'policyHash', false);
    if (record.nodeVersion !== this.cfg.nodeVersion) return refuse('precondition', 'nodeVersion', false);
    if (!hasCompleteGreenGatingLanes(record)) return refuse('precondition', 'gatingLanes', false);
    // Live main back to the tested base: only certified releases on the way (Chief 884b32ec, any number).
    // One release is the proof as before; several are proven only locally, path by path (releaseChain.ts).
    const walk = await walkReleaseChain({ testedBase: record.baseSha, mainSha: base, commit: (sha) => this.chainCommit(sha) });
    if (!walk.ok) return refuse('chain', walk.reason, walk.reason === 'unreadable' || walk.reason === 'uncertified-release', walk.at);
    const single = walk.releases.length === 1;
    const info = { releaseDelta: walk.releases[walk.releases.length - 1].delta };
    // A fresh read of the PR: open, to main, at exactly the tested head, cleanly mergeable. These are
    // read from GitHub's live answer, never inferred from its cached merge preview.
    const preview = await this.seams.prospectiveMergeTree(record.pr);
    // null also covers GitHub still working out whether the PR merges, which it does again when main moves.
    if (!preview) return refuse('preview', 'unreadable-or-undecided', true);
    if (preview.state !== 'OPEN' || preview.mergeable !== 'MERGEABLE' || preview.baseRefName !== 'main'
      || preview.headSha !== record.headSha || preview.parents.length !== 2 || preview.parents[1] !== record.headSha) return refuse('preview', 'pr-not-as-tested', false);
    const audit = { pr: record.pr, headSha: record.headSha, testedBase: record.baseSha, release: base, certified: info.releaseDelta,
      testedTree: record.mergeTree, previewFirstParent: preview.parents[0],
      ...(single ? {} : { releases: walk.releases.map((x) => ({ sha: x.sha, delta: x.delta })) }) };
    // GitHub's preview on live main is authoritative: its tree is the prospective merge. Malformed live
    // evidence refuses. A readable remote delta decides; an unreadable one (the tested tree exists only in
    // the runner's clone) is computed locally, and the local prediction must then equal GitHub's tree exactly.
    const authoritativeTree = preview.parents[0] === base ? preview.tree : null;
    if (authoritativeTree !== null && !isValidSha(authoritativeTree)) return refuse('preview', 'malformed-tree', false);
    // The remote digest describes one release only; a chain is decided by the local proof below.
    if (single && authoritativeTree !== null && this.seams.releasePreviewDelta) {
      const remote = await this.seams.releasePreviewDelta(record.mergeTree, authoritativeTree);
      if (remote !== null) {
        this.audit({ event: 'merge-handoff-release-proof', ...audit, source: 'remote', prospectiveTree: authoritativeTree, delta: remote, credit: remote === info.releaseDelta });
        return remote === info.releaseDelta;
      }
    }
    // GitHub's preview is stale (it does not rebuild for a release commit) or unreadable: prove the same
    // thing locally, from the exact commits (Operations release-proof-20261218.md).
    if (!this.seams.releaseProof) return refuse('precondition', 'no-local-proof', false);
    const r = await this.seams.releaseProof({ testedBase: record.baseSha, mainSha: base, headSha: record.headSha,
      ...(single ? {} : { releases: walk.releases.map((x) => ({ sha: x.sha, parent: x.parent })) }) })
      .catch((e): ReleaseProofResult => ({ ok: false, reason: 'merge-failed', detail: String(e).slice(0, 160), ms: 0 })); // @silent-fallback-ok: a thrown calculation gives no proof (the ordinary stale-base path)
    const v = single
      ? decideReleaseProof(r, { recordMergeTree: record.mergeTree, certifiedDelta: info.releaseDelta })
      : decideReleaseChainProof(r, { recordMergeTree: record.mergeTree, certified: walk.releases.map((x) => ({ sha: x.sha, delta: x.delta })) });
    let reason: string | null = v.credit ? null : v.reason;
    if (!reason && r.ok && authoritativeTree !== null && r.prospectiveTree !== authoritativeTree) reason = 'local-prediction-differs-from-live-preview';
    if (!reason && r.ok) {
      // The calculation can take up to two minutes: re-read the PR before returning success. It must still
      // be open, to main, at exactly the tested head and cleanly mergeable; if its preview has meanwhile
      // become authoritative (first parent live main), its tree must be the local prediction.
      const again = await this.seams.prospectiveMergeTree(record.pr).catch(() => null); // @silent-fallback-ok: an unreadable re-read gives no credit
      if (!again) onRefused?.(true);
      if (!again || again.state !== 'OPEN' || again.mergeable !== 'MERGEABLE' || again.baseRefName !== 'main'
        || again.headSha !== record.headSha || again.parents.length !== 2 || again.parents[1] !== record.headSha) reason = 'pr-changed-during-proof';
      else if (again.parents[0] === base && again.tree !== r.prospectiveTree) reason = 'local-prediction-differs-from-live-preview';
    }
    this.audit({ event: 'merge-handoff-release-proof', ...audit, source: 'local', credit: reason === null, ms: r.ms,
      ...(authoritativeTree !== null ? { liveTree: authoritativeTree } : {}),
      ...(r.ok ? { prospectiveTree: r.prospectiveTree, computedTestedTree: r.testedTree, delta: r.delta, fetched: r.fetched } : { gitDetail: r.detail ?? null }),
      ...(reason === null ? {} : { reason }) });
    return reason === null;
  }

  /** releaseChain's view of one main commit: a certified release only through releaseCollapsesInto on its own sole parent. */
  private async chainCommit(sha: string): Promise<ChainCommit | null> {
    const info = this.seams.commitInfo ? await this.seams.commitInfo(sha).catch(() => null) : null; // @silent-fallback-ok: unreadable refuses the walk
    if (!info || !Array.isArray(info.parents)) return null;
    const parent = info.parents.length === 1 ? info.parents[0] : null;
    const certified = parent && info.releaseDelta && releaseCollapsesInto(info, new Set([parent])) === parent;
    return { parents: info.parents, releaseSubject: hasReleaseSubject(String(info.subject ?? '')), ...(certified ? { certifiedRelease: { delta: info.releaseDelta as string } } : {}) };
  }

  private async prepareStackedMergeCandidate(record: LocalVerifyRecord, hold: { pr: number; headSha: string; since: number }): Promise<StackedMergeCandidate | null> {
    if (!this.seams.baseHead
      || record.baseRefName !== 'main' || record.pr < 1 || record.outcome !== 'success'
      || record.borrowed || !isValidSha(record.baseSha) || !isValidSha(record.headSha) || !isValidSha(record.mergeTree)
      || record.verifierVersion !== this.cfg.verifierVersion || record.policyHash !== this.policyHash
      || record.nodeVersion !== this.cfg.nodeVersion || !hasCompleteGreenGatingLanes(record)) return null;
    // A stale preview is accepted here ONLY for the exact head an earlier stacked proof promoted on
    // a stale preview, re-proved from the same stack evidence (memory only: after a restart, strict).
    const remembered = this.stalePreviewProofs.get(`${record.pr}:${record.headSha}`) ?? null;
    let staleTried = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const lease = this.leaseState();
      if (this.stopped || this.mergeHold !== hold || !this.health.isHealthy() || this.health.snapshot().redHead !== null || !lease.holds) return null;
      const freshBase = await this.seams.baseHead('main').catch(() => null); // @silent-fallback-ok: an unreadable base cannot authorize stacked-tree proof.
      if (!freshBase || !isValidSha(freshBase)) return null;
      const stacked = freshBase !== record.baseSha;
      const prospective = stacked ? await this.seams.prospectiveMergeTree?.(record.pr).catch(() => null) ?? null : null; // @silent-fallback-ok: missing prospective-tree evidence refuses the shortcut and falls back to full verification.
      let stale: StalePreviewEvidence | null = null;
      if (stacked && !staleTried && remembered && prospective && prospective.parents[0] !== freshBase
        && remembered.stack.baseHeadSha === record.baseSha && remembered.stack.testedTree === record.mergeTree
        && this.seams.commitInfo && this.seams.mergedPr) {
        staleTried = true;
        const [mainInfo, merged] = await Promise.all([
          this.seams.commitInfo(freshBase).catch(() => null), // @silent-fallback-ok: an unreadable main gives no stale-preview proof (strict).
          this.seams.mergedPr(remembered.stack.basePr, freshBase, remembered.stack.baseHeadSha).catch(() => false), // @silent-fallback-ok: an unconfirmed landing gives no stale-preview proof (strict).
        ]);
        const sp = await this.proveStalePreview(remembered.stack, freshBase, mainInfo, prospective, merged, 'reoffer');
        if (sp.kind === 'proven') {
          const live = await this.readCoordinatorPr(record.pr).catch(() => null); // @silent-fallback-ok: an unreadable head gives no proof (strict).
          if (live && live.headRefOid === record.headSha && live.baseRefName === 'main') stale = sp.evidence;
        }
      }
      const exactProspective = freshBase === record.baseSha || stale !== null || (prospective?.state === 'OPEN' && prospective.baseRefName === 'main'
        && prospective.baseSha === freshBase && prospective.headSha === record.headSha
        && prospective.mergeable === 'MERGEABLE' && prospective.parents.length === 2
        && prospective.parents[0] === freshBase && prospective.parents[1] === record.headSha
        && prospective.tree === record.mergeTree);
      if (!exactProspective) {
        this.audit({ event: 'merge-handoff-stacked-tree-recheck', pr: record.pr, headSha: record.headSha,
          attempt: attempt + 1, reason: prospective ? 'potential-merge-not-current-or-tree-differs' : 'potential-merge-pending-or-unavailable',
          expectedBaseSha: freshBase, actualBaseSha: prospective?.baseSha ?? null,
          expectedHeadSha: record.headSha, actualHeadSha: prospective?.headSha ?? null,
          testedTree: record.mergeTree, prospectiveTree: prospective?.tree ?? null,
          potentialMergeCommitSha: prospective?.commitSha ?? null });
        if (attempt < 2) await new Promise<void>((resolve) => setTimeout(resolve, 250));
        continue;
      }
      let testedBaseTree = '';
      let expectedBaseTree: string | undefined;
      if (stacked) {
        if (!this.seams.commitInfo) return null;
        const testedBasePromise = this.seams.commitInfo(record.baseSha).catch(() => null); // @silent-fallback-ok: unreadable tested-base metadata rejects stacked proof.
        const currentBasePromise = this.seams.commitInfo(freshBase).catch(() => null); // @silent-fallback-ok: unreadable current-base metadata rejects stacked proof.
        const [testedBase, currentBase] = await Promise.all([testedBasePromise, currentBasePromise]);
        if (!testedBase?.tree || !currentBase?.tree || testedBase.tree !== currentBase.tree) {
          this.audit({ event: 'merge-handoff-stacked-tree-declined', pr: record.pr, headSha: record.headSha,
            reason: 'tested-base-tree-differs', testedBaseSha: record.baseSha, testedBaseTree: testedBase?.tree ?? null,
            currentBaseSha: freshBase, currentBaseTree: currentBase?.tree ?? null });
          return null;
        }
        testedBaseTree = testedBase.tree;
        expectedBaseTree = currentBase.tree;
      }
      const stableBase = await this.seams.baseHead('main').catch(() => null); // @silent-fallback-ok: a failed stability read declines proof and requests a fresh full verification.
      const afterLease = this.leaseState();
      if (stableBase !== freshBase || this.mergeHold !== hold || !this.health.isHealthy() || this.health.snapshot().redHead !== null
        || !afterLease.holds || afterLease.epoch !== lease.epoch || afterLease.holder !== lease.holder
        || (stale !== null && !this.stalePreviewOn())) {
        if (attempt < 2) await new Promise<void>((resolve) => setTimeout(resolve, 250));
        continue;
      }
      return { pr: record.pr, headSha: record.headSha, recordBaseSha: record.baseSha,
        testedTree: record.mergeTree, testedBaseTree, expectedBaseSha: freshBase,
        ...(expectedBaseTree ? { expectedBaseTree } : {}), potentialMergeCommitSha: prospective?.commitSha ?? '',
        preparedAt: this.now(), generation: this.mainCreditGeneration, leaseEpoch: lease.epoch, leaseHolder: lease.holder,
        ...(stale ? { stalePreview: stale } : {}) };
    }
    return null;
  }

  // ---- stacked start (POST /local-verify `stackOnPr`) ----
  //
  // One dependent PR may start while its ONE base PR is still being verified on another lane.
  // The dependent's queue entry carries the pins (QueueEntry.stack) and is verified with the
  // pinned base PR head as its base, here or on a peer (the signed peer request carries the same
  // pins). Its green never enters complete(): it is written to its own durable store
  // (stacked-provisional.json) and stays out of the journal, the record index, the execution
  // cache, `onRecord` (status projection) and the merge line until a fresh read proves the named
  // base PR merged, the current main tree is the base's verified tree, and GitHub's prospective
  // merge of the pinned dependent head onto that exact main is the tree the dependent tested.
  // Only that proof calls complete(). A red, an error, a pin change or any failed proof discards
  // the stacked evidence and requests an ordinary verify of the dependent.

  /**
   * Admit `pr` stacked on `basePr`. Exactly one base; no chains (the base may not itself be
   * stacked, queued, running or provisional, and nothing may already stack on `pr`); the base must
   * be running here or reserved by a peer right now; both heads and live main are pinned now.
   * Never reuses a record or a cached result, and never converts an ordinary dependent entry.
   */
  async requestStacked(pr: number, basePr: number): Promise<RequestResult> {
    if (!isValidPr(pr) || !isValidPr(basePr) || pr === basePr) return { ok: false, code: 'stack-invalid' };
    if (this.cfg.peerOnly) return { ok: false, code: 'peer-only' };
    if (this.stopped) return { ok: false, code: 'stopping' };
    // Snapshot before the first await. A repeated request cannot repin a restored child.
    const localParent = !this.restoring && this.inFlight?.entry.pr === basePr ? this.inFlight : null;
    const localPolicy = localParent && this.readRoutineMainDispatch();
    if (this.restoring) await this.restoring.catch(() => undefined); // @silent-fallback-ok: a failed restore still lets the request read live state.
    const refuse = (code: Extract<RequestResult, { ok: false }>['code'], reason: string, extra: Record<string, unknown> = {}): RequestResult => {
      this.audit({ event: 'stacked-start-refused', pr, basePr, reason, ...extra });
      return { ok: false, code };
    };
    // A chain: the base is itself a dependent (its intent stays while queued, running or provisional), or something stacks on `pr`.
    const nested = (): boolean => [...this.stackIntents.values()].some((i) => i.pr === basePr || i.basePr === pr)
      || this.queue.some((e) => e.pr === basePr && !!e.stack) || (!!this.inFlight && this.inFlight.entry.pr === basePr && !!this.inFlight.entry.stack);
    if (nested()) return refuse('stack-nested', 'nested');
    const prior = [...this.stackIntents.values()].find((i) => i.pr === pr) ?? null;
    if (prior?.retirementReason) return refuse('stack-invalid', 'child-retiring');
    if (prior && prior.basePr !== basePr) return refuse('stack-invalid', 'second-base');
    if (prior) {
      // The same pair again: answer the one open stack, never a second entry or run. The live
      // dependent head first: a head pushed since has no stacked run and is never answered as covered.
      const live = await this.readCoordinatorPr(pr).catch(() => null); // @silent-fallback-ok: an unreadable dependent is refused on the next line.
      if (!live || !isValidSha(live.headRefOid)) return { ok: false, code: 'pr-unreadable' };
      const key = `${prior.pr}:${prior.headSha}`;
      // Re-read after the await: a stack that ended meanwhile is no longer answered (admission below decides).
      if (this.stackIntents.get(key) === prior) {
        if (live.headRefOid !== prior.headSha) {
          this.audit({ event: 'stacked-start-repeat-new-head', pr, basePr, stackedHead: prior.headSha, liveHead: live.headRefOid });
          if (this.stackProvisional.has(key)) {
            // The held green is for a head that is gone: end that stack and owe the live head an ordinary verify.
            this.oweStackFallback(pr, prior.headSha, 'dependent-head-moved');
            return (await this.settleStackFallback(pr, live.headRefOid)) ?? { ok: false, code: this.stopped ? 'stopping' : 'pr-unreadable' };
          }
          // Queued or running for the old head: the ordinary path replaces that entry (ending its stack) and answers for the live head.
          return this.request(pr, { explicit: true, admission: live.headRefOid });
        }
        if (this.stackProvisional.has(key)) return { ok: true, status: 'stacked-pending' };
        const f = this.inFlight;
        if (f && !f.cancelled && f.entry.pr === pr && f.entry.stack) return { ok: true, status: 'in-flight' };
        const idx = this.queue.findIndex((e) => e.pr === pr && !!e.stack);
        if (idx >= 0) return { ok: true, status: 'already-queued', position: idx };
        this.dropStackIntent(key, 'stale-intent');
      }
    }
    // An ordinary entry of the dependent is never re-bound to a stack (its binding is its own attempt).
    const ordinaryActive = (): boolean => (!!this.inFlight && !this.inFlight.cancelled && this.inFlight.entry.kind !== 'main' && this.inFlight.entry.pr === pr)
      || this.queue.some((e) => e.kind !== 'main' && e.pr === pr);
    if (ordinaryActive()) return refuse('stack-dependent-active', 'dependent-active');
    if (this.operatorHeld(pr)) return { ok: false, code: 'held' };
    const activeBase = (): QueueEntry | null => {
      const where = this.operatorRunning(basePr);
      const e = where === 'here' ? this.inFlight?.entry ?? null
        : where === 'peer' ? this.queue.find((q) => q.kind !== 'main' && q.pr === basePr && !!q.remote) ?? null : null;
      return e && e.baseRefName === 'main' && !e.stack ? e : null;
    };
    if (!activeBase()) return refuse('stack-base-not-active', 'base-not-active');
    const [baseView, depView, depOpen] = await Promise.all([
      this.readCoordinatorPr(basePr).catch(() => null), // @silent-fallback-ok: an unreadable base refuses the stack.
      this.readCoordinatorPr(pr).catch(() => null), // @silent-fallback-ok: an unreadable dependent refuses the stack.
      this.seams.isPrOpen(pr).catch(() => null), // @silent-fallback-ok: unknown is re-asked at start.
    ]);
    if (!baseView || !depView) return { ok: false, code: 'pr-unreadable' };
    if (depOpen === false) return refuse('pr-closed', 'dependent-closed');
    if (!checkEligibility(depView, this.logins()).eligible) return refuse('untrusted-head', 'untrusted-head');
    if (depView.baseRefName !== 'main' || baseView.baseRefName !== 'main' || !isValidSha(depView.headRefOid) || depView.headRefOid === baseView.headRefOid) {
      return refuse('stack-invalid', 'not-a-main-pair');
    }
    // Live refs/heads/main, never the PR's baseRefOid (the stale field #4597 fixed).
    const liveMain = this.seams.baseHead ? await this.seams.baseHead('main').catch(() => null) : baseView.baseRefOid; // @silent-fallback-ok: unreadable main refuses below.
    if (!isValidSha(liveMain)) return { ok: false, code: 'pr-unreadable' };
    const runningBase = activeBase();
    if (!runningBase) return refuse('stack-base-not-active', 'base-not-active');
    const priorPair=this.pairs.forHead(pr,depView.headRefOid);
    if (priorPair && this.pairs.outcome(priorPair).disposition==='fallback')
      return refuse('stack-invalid','single-fallback-owed');
    const runningAttempt = runningBase.remote?.attemptId;
    if (baseView.headRefOid !== runningBase.headSha) return refuse('stack-base-moved', 'base-head-moved', { running: runningBase.headSha, current: baseView.headRefOid });
    // The base head must contain current main, or the union run misses main's newer commits.
    // Unknown (the object is not in the local clone) admits with an audit: the exact-tree proof
    // still refuses any green that is not the union of main, the base and the dependent.
    const contains = this.seams.isAncestor ? await this.seams.isAncestor(liveMain, runningBase.headSha).catch(() => null) : null; // @silent-fallback-ok: unknown is audited; the tree proof still decides.
    if (contains === false) return refuse('stack-base-behind-main', 'base-behind-main', { liveMain, baseHeadSha: runningBase.headSha });
    // The dependent head must contain the base head: the stacked child refuses to classify a union
    // without it, so such a run spends a full lane and can never be credited. Unknown admits (audited below).
    const onBase = this.seams.isAncestor ? await this.seams.isAncestor(runningBase.headSha, depView.headRefOid).catch(() => null) : null; // @silent-fallback-ok: unknown is audited; the child and the tree proof still decide.
    if (onBase === false) return refuse('stack-dependent-not-on-base', 'dependent-not-on-base', { baseHeadSha: runningBase.headSha, headSha: depView.headRefOid });
    // Re-read after the awaits: still running, unpushed, not nested, not busy as an ordinary verify.
    const base = activeBase();
    if (!base || base.headSha !== runningBase.headSha) return refuse('stack-base-not-active', 'base-not-active');
    if (nested()) return refuse('stack-nested', 'nested');
    if (ordinaryActive()) return refuse('stack-dependent-active', 'dependent-active');
    if ([...this.stackIntents.values()].some((i) => i.pr === pr)) return refuse('stack-invalid', 'concurrent-request');
    if (this.stackIntents.size >= STACKED_START_LIMITS.maxIntents || this.prQueueLength() >= this.queueCap()) return refuse('queue-full', 'queue-full');
    if (contains === null || onBase === null) this.audit({ event: 'stacked-start-ancestry-unknown', pr, basePr, liveMain, baseHeadSha: base.headSha, mainInBase: contains, baseInDependent: onBase });
    const headSha = depView.headRefOid;
    const key = `${pr}:${headSha}`;
    const parentAttemptId = base.remote?.attemptId ?? (this.inFlight?.entry === base ? attemptRef(this.inFlight.token) : undefined);
    if (!validParentAttempt(parentAttemptId)) return refuse('stack-base-not-active', 'base-not-active');
    const intent: StackIntent = { parentAttemptId, pr, headSha, basePr, baseHeadSha: base.headSha, observedMainSha: liveMain, at: this.now() };
    // Durable BEFORE admission, so a restart never finds a stacked entry without its stack.
    // The PR is stacked again: an ordinary verify still owed to it leaves the file in the same write.
    const previousPin = this.stackDependencies.pins.get(pr);
    if (this.stackDependencies.readOnly || this.stackDependencies.unknownParents.has(pr) || (previousPin && !this.stackDependencies.match(intent)))
      return refuse('stack-dependency-held', 'unresolved-prior-stack');
    this.stackDependencies.bind(intent);
    const owedBefore = this.stackFallbackOwed.get(pr);
    this.stackIntents.set(key, intent);
    this.stackFallbackOwed.delete(pr);
    if (!this.persistStackIntents()) {
      this.stackIntents.delete(key);
      if (!previousPin) this.stackDependencies.pins.delete(pr);
      if (owedBefore) this.stackFallbackOwed.set(pr, owedBefore);
      return { ok: false, code: 'stack-state-unwritable' };
    }
    const entry: QueueEntry = {
      id: crypto.randomBytes(6).toString('hex'), pr, headSha, baseSha: base.headSha, baseRefName: 'main',
      // The dependent head's first coordinator sighting (the read above recorded it; this is the cached answer).
      firstObservedAt: this.observeGithubHead(pr, headSha),
      firstQueuedAt: this.now(), attempts: 0, errorRetries: 0, starvedRaised: false, priority: prPriority(depView),
      // 0: the pins and live main are re-read at the actual start (checkStackPinsAtStart).
      baseResolvedAt: 0, files: viewFiles(depView), text: prMatchText(depView.title, depView.body),
      stack: { parentAttemptId, basePr, baseHeadSha: base.headSha, observedMainSha: liveMain },
    };
    if (base === runningBase && runningAttempt
      && runningAttempt === base.remote?.attemptId) {
      this.parallelStackAttempts.set(entry, runningAttempt);
    } else if (localParent && localParent === this.inFlight && localParent.entry === base && base === runningBase
      && !localParent.cancelled && !localParent.settled && !localParent.replacement
      && localPolicy?.allowPeerStackOnLocal && localPolicy.preferredPeerMachineId
      && !this.localStackChild.has(localParent) && liveMain === base.baseSha && liveMain === this.mainObs.head) {
      this.localStackChild.set(localParent, {
        child: entry, pr, basePr, head: headSha, baseHead: base.headSha, main: liveMain, peer: localPolicy.preferredPeerMachineId,
      });
    }
    this.queue.push(entry);
    this.firstPartGroups.assign(pr);
    this.audit({ event: 'stacked-start-admitted', pr, headSha, basePr, baseHeadSha: base.headSha, observedMainSha: liveMain });
    const position = this.queue.indexOf(entry);
    this.pump();
    return { ok: true, status: 'queued', position };
  }

  /**
   * The actual start of a stacked entry (local start and peer send): the base head, the dependent
   * head and live main must still be the pinned ones. Any change or unreadable read ends the stack
   * and the dependent gets an ordinary verify; a closed dependent leaves the queue.
   */
  private async checkStackPinsAtStart(entry: QueueEntry): Promise<void> {
    const st = entry.stack!;
    const checkPair = !!st.train && this.pairs.active;
    const [main, baseView, depView, depOpen, baseOpen] = await Promise.all([
      this.seams.baseHead ? this.seams.baseHead('main').catch(() => null) : Promise.resolve(null), // @silent-fallback-ok: unreadable main unstacks below.
      this.readCoordinatorPr(st.basePr).catch(() => null), // @silent-fallback-ok: an unreadable base unstacks below.
      this.readCoordinatorPr(entry.pr).catch(() => null), // @silent-fallback-ok: an unreadable dependent unstacks below.
      this.seams.isPrOpen(entry.pr).catch(() => null), // @silent-fallback-ok: unknown keeps the entry; the pins decide.
      checkPair ? this.seams.isPrOpen(st.basePr).catch(() => null) : null,
    ]);
    if (this.stopped || !entry.stack || !this.queue.includes(entry) || entry.remote) return;
    if (checkPair) {
      const a=this.queue.find(q=>q.remote?.attemptId===st.parentAttemptId);
      if (!a || !baseOpen || !depOpen || !baseView || !depView
          || !checkEligibility(baseView,this.logins()).eligible || !checkEligibility(depView,this.logins()).eligible) {
        this.unstackEntry(entry,'pair-eligibility-changed');
        return;
      }
      a.priority=prPriority(baseView);
      entry.priority=prPriority(depView);
      if (!this.pairNext(a,entry)) { this.unstackEntry(entry,'pair-priority-changed'); return; }
    }
    if (depOpen === false) {
      this.queue.splice(this.queue.indexOf(entry), 1);
      this.audit({ event: 'dequeued', pr: entry.pr, reason: 'closed', headSha: entry.headSha });
      this.operatorOnClosed(entry.pr);
      this.dropStackIntent(`${entry.pr}:${entry.headSha}`, 'dependent-closed');
      this.persistQueue();
      return;
    }
    const why = !isValidSha(main) ? 'main-unreadable' : main !== st.observedMainSha ? 'main-moved'
      : !baseView || baseView.headRefOid !== st.baseHeadSha || baseView.baseRefName !== 'main' ? 'base-head-moved-or-unreadable'
        : !depView || depView.headRefOid !== entry.headSha || depView.baseRefName !== 'main' ? 'dependent-head-moved-or-unreadable'
          : this.stackBasePinProblem(st);
    if (why) { this.unstackEntry(entry, why); return; }
    entry.baseResolvedAt = this.now();
    this.audit({ event: 'stacked-start-pins-checked', pr: entry.pr, headSha: entry.headSha, basePr: st.basePr, baseHeadSha: st.baseHeadSha, main });
  }

  /** A queued stacked entry whose pins no longer hold: it leaves the queue and an ordinary verify is requested. */
  private unstackEntry(entry: QueueEntry, reason: string): void {
    const i = this.queue.indexOf(entry);
    if (i >= 0) this.queue.splice(i, 1);
    if (entry.remote) this.abandonRemote(entry, `stack-ended:${reason}`, { failure: false, cancel: true });
    this.persistQueue();
    this.stackFallback(entry.pr, entry.headSha, reason);
  }

  /**
   * The one finish path of a stacked run (local child or signed peer import), used INSTEAD of
   * complete(). Only an exact green (the pinned dependent head, tested on the pinned base head;
   * for a peer, the signed pin equal to the entry's) is held, durably, in the provisional store.
   * Anything else discards the stacked evidence: a red can come from the base change, so it is
   * never published as an ordinary record of the dependent.
   */
  private stackFinish(entry: QueueEntry, record: LocalVerifyRecord | null, source: 'run' | 'peer',
    signedImport?: { res: Extract<PeerResult, { state: 'done' }>; m: RemoteMarker }): void {
    const st = entry.stack!;
    const key = `${entry.pr}:${entry.headSha}`;
    const intent = this.stackIntents.get(key);
    const why = !intent || intent.retirementReason || intent.parentAttemptId !== st.parentAttemptId
      || intent.basePr !== st.basePr || intent.baseHeadSha !== st.baseHeadSha
      || ((intent.train || st.train) && (!intent.train || !st.train || !sameTrainPlan(intent.train,st.train))) ? 'stack-intent-missing'
      : st.train && (!this.trainLeaseMatches(st.train) || record?.mergeTree !== st.train.prefix.at(-1)!.tree) ? 'train-result-mismatch'
      : !record ? 'stacked-run-no-record'
        : !validateRecord(record).ok || record.repo !== this.cfg.repo ? 'stacked-record-invalid'
          : record.pr !== entry.pr || record.headSha !== entry.headSha || record.baseSha !== st.baseHeadSha || record.baseRefName !== 'main' || record.kind !== undefined ? 'actual-base-mismatch'
            : source === 'peer' && (!signedImport || signedImport.res.record !== record) ? 'peer-pin-mismatch'
              : source === 'peer' ? stackImportProblem(entry, signedImport!.m, record) ?? (record.outcome !== 'success' ? `stacked-run-${record.outcome}` : null)
              : record.outcome !== 'success' ? `stacked-run-${record.outcome}` : null;
    if (why || !record) { this.stackNonGreen(entry, why ?? 'stacked-run-no-record'); return; }
    const prov: StackProvisional = { record, source, ...(signedImport ? { signedImport } : {}), at: this.now(), prospectivePending: 0, proving: false };
    this.stackProvisional.set(key, prov);
    if (!this.persistStackProvisional()) {
      this.stackProvisional.delete(key);
      this.stackNonGreen(entry, 'provisional-unwritable');
      return;
    }
    this.audit({ event: 'stacked-start-provisional', pr: record.pr, headSha: record.headSha, baseSha: record.baseSha,
      basePr: st.basePr, baseHeadSha: st.baseHeadSha, mergeTree: record.mergeTree, source });
  }

  /** A stacked run that did not give an exact green: its evidence is discarded, never recorded; the dependent gets an ordinary verify. */
  private stackNonGreen(entry: QueueEntry, reason: string): void {
    this.audit({ event: 'stacked-start-discarded', pr: entry.pr, headSha: entry.headSha, basePr: entry.stack?.basePr ?? null, reason });
    this.stackFallback(entry.pr, entry.headSha, reason);
  }

  /** A stacked entry whose pins were not re-checked within STACK_PIN_CHECK_FRESH_MS re-reads them before it starts or is sent. */
  private stackPinsStale(e: QueueEntry): boolean {
    return !!e.stack && !(this.now() - (e.baseResolvedAt ?? 0) < STACK_PIN_CHECK_FRESH_MS);
  }

  /** The dependent's pinned head is queued here as a stacked entry, reserved by a peer, or running here. */
  private stackDependentPending(intent: StackIntent): boolean {
    // Only an entry that carries THIS binding: an ordinary entry for the same head is not the stacked attempt.
    const bound = (e: QueueEntry): boolean => e.kind !== 'main' && e.pr === intent.pr && e.headSha === intent.headSha
      && e.stack?.basePr === intent.basePr && e.stack.baseHeadSha === intent.baseHeadSha;
    const f = this.inFlight;
    if (f && !f.cancelled && bound(f.entry)) return true;
    return this.queue.some(bound);
  }

  /**
   * At start: the base must still be running at its pinned head (here or on a peer), or already
   * have its own green record at that head. A red base, or a base whose run vanished, unstacks.
   */
  private stackBasePinProblem(s: QueueStack): string | null {
    const baseRecord = this.index.get(recordKey(this.cfg.repo, s.basePr, s.baseHeadSha, 'main'));
    if (baseRecord) return baseRecord.outcome === 'success' ? null : 'base-not-green';
    if (this.stackBaseGreen(s.basePr, s.baseHeadSha)) return null; // green retained on an intent (merged since)
    return this.stackBaseActive(s) ? null : 'base-not-active';
  }

  /** A record that counts as the base's exact green at the pinned head, under the current verifier and policy. */
  private isExactBaseGreen(r: LocalVerifyRecord | undefined, basePr: number, baseHeadSha: string): r is LocalVerifyRecord {
    return !!r && r.repo === this.cfg.repo && r.pr === basePr && r.headSha === baseHeadSha && r.baseRefName === 'main' && r.kind === undefined
      && r.outcome === 'success' && isValidSha(r.mergeTree) && r.verifierVersion === this.cfg.verifierVersion && r.policyHash === this.policyHash;
  }

  /**
   * Retain the base's exact green on every open intent stacked on it, durably, BEFORE anything can
   * merge it (called from complete() before the merge offer, and from stackBaseGreen on an index hit).
   * The latest accepted exact green wins: a copy whose main, tested tree, verifier or policy differs
   * is replaced. A copy counts as held only once it is on disk: if the write fails, the intents keep
   * what the file has, so the next call retries.
   */
  private retainStackBaseGreen(r: LocalVerifyRecord): void {
    const prev = new Map<StackIntent, StackBaseGreen | undefined>();
    for (const i of this.stackIntents.values()) {
      if (!this.isExactBaseGreen(r, i.basePr, i.baseHeadSha)) continue;
      const g = i.baseGreen;
      if (i.train && this.pairs.active && i.parentAttemptId !== r.attempt?.id) continue;
      if (g && g.testedBaseSha === r.baseSha && g.mergeTree === r.mergeTree && g.verifierVersion === r.verifierVersion && g.policyHash === r.policyHash) continue;
      prev.set(i, g);
      i.baseGreen = { attemptId: r.attempt?.id ?? null, testedBaseSha: r.baseSha, mergeTree: r.mergeTree, verifierVersion: r.verifierVersion,
        policyHash: r.policyHash, finishedAt: r.finishedAt };
    }
    if (prev.size === 0) return;
    if (this.persistStackIntents()) {
      this.audit({ event: 'stacked-start-base-green-retained', basePr: r.pr, baseHeadSha: r.headSha, attemptId: r.attempt?.id ?? null,
        replaced: [...prev.values()].filter(Boolean).length });
      return;
    }
    // Not on disk: undo, so memory never claims a copy a restart would not have (the next call retries).
    for (const [i, g] of prev) { if (g) i.baseGreen = g; else delete i.baseGreen; }
  }

  /**
   * The base's exact green at its pinned head: the index (open PR) first, else the copy retained on
   * an intent (the base merged and a restart dropped it from the index). null = no proof; the
   * caller falls back to an ordinary verify, never promotes.
   */
  private stackBaseGreen(basePr: number, baseHeadSha: string): { outcome: 'success'; mergeTree: string; attemptId?:string|null } | null {
    const r = this.index.get(recordKey(this.cfg.repo, basePr, baseHeadSha, 'main'));
    if (r) {
      if (!this.isExactBaseGreen(r, basePr, baseHeadSha)) return null;
      this.retainStackBaseGreen(r);
      return { outcome: 'success', mergeTree: r.mergeTree, attemptId:r.attempt?.id };
    }
    for (const i of this.stackIntents.values()) {
      const g = i.baseGreen;
      if (i.basePr === basePr && i.baseHeadSha === baseHeadSha && g && g.verifierVersion === this.cfg.verifierVersion && g.policyHash === this.policyHash) {
        return { outcome: 'success', mergeTree: g.mergeTree, attemptId:g.attemptId };
      }
    }
    return null;
  }

  /** The named base is running here or reserved by a peer at exactly its pinned head. */
  private stackBaseActive(s: QueueStack): boolean {
    const where = this.operatorRunning(s.basePr);
    const e = where === 'here' ? this.inFlight?.entry ?? null
      : where === 'peer' ? this.queue.find((q) => q.kind !== 'main' && q.pr === s.basePr && !!q.remote) ?? null : null;
    return !!e && e.headSha === s.baseHeadSha;
  }

  private dropStackIntent(key: string, reason: string): void {
    const intent = this.stackIntents.get(key);
    if (this.stackProvisional.delete(key)) this.persistStackProvisional();
    if (!intent) return;
    this.stackIntents.delete(key);
    this.persistStackIntents();
    this.audit({ event: 'stacked-start-dropped', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr, reason });
  }

  /**
   * End the stack (discarding any provisional green) and request an ordinary verify of the dependent.
   * The request is OWED, durably, until it is answered: a refusal that a later try can change (one
   * failed GitHub read, a full queue) is retried by the tick, up to ten total attempts. Further recovery needs a direct request.
   */
  private stackFallback(pr: number, headSha: string, reason: string): void {
    const row=this.pairs.forHead(pr,headSha);
    if (row && !this.pairs.outcome(row).disposition) this.pairs.finish(row,'fallback',reason);
    this.oweStackFallback(pr, headSha, reason);
    void this.settleStackFallback(pr);
  }

  /** The stack ends and the ordinary verify is owed, in ONE file write: a crash never finds the PR with neither. */
  private oweStackFallback(pr: number, headSha: string, reason: string): void {
    const key = `${pr}:${headSha}`;
    const hadIntent = this.stackIntents.has(key);
    const pin = this.stackDependencies.pins.get(pr);
    const previous = this.stackFallbackOwed.get(pr);
    const queueAge = (pin?.headSha === headSha ? pin.queueAge : undefined)
      ?? (previous?.headSha === headSha ? previous.queueAge : undefined);
    if (previous && previous.headSha === headSha) {
      // Repeated retirement or boot recovery cannot grant another budget for this debt.
      this.dropStackIntent(key, reason);
      return;
    }
    this.stackFallbackOwed.delete(pr); // one row per PR; the newest goes last
    this.stackFallbackOwed.set(pr, { pr, headSha, queueAge, reason: reason.slice(0, 120), since: this.now(), tries: 0, nextAt: 0 });
    while (this.stackFallbackOwed.size > STACKED_START_LIMITS.maxFallbackOwed) {
      const oldest=[...this.stackFallbackOwed.entries()].find(([id,debt])=>{
        const row=this.pairs.forHead(id,debt.headSha);
        return !row || this.pairs.outcome(row).disposition!=='fallback';
      })?.[0];
      if (oldest===undefined) break;
      const o = this.stackFallbackOwed.get(oldest)!;
      this.stackFallbackOwed.delete(oldest);
      this.audit({ event: 'stacked-start-fallback-owed-overflow', pr: o.pr, headSha: o.headSha, reason: o.reason, tries: o.tries });
    }
    this.dropStackIntent(key, reason); // persists the intents file, which now carries the owed row
    if (!hadIntent) this.persistStackIntents();
    this.audit({ event: 'stacked-start-fallback', pr, headSha, reason });
  }

  /**
   * Ask for the owed ordinary verify once. Any accepted answer (queued, already queued, running,
   * recorded, held as a new stack) or a final refusal (STACK_FALLBACK_FINAL) settles it; anything
   * else keeps it owed with a doubling wait up to the attempt cap. null = nothing was asked (none owed, one in flight, stopping).
   */
  /* @self-action-controller: local-verify-stack-fallback */
  private async settleStackFallback(pr: number, admittedHead?: string): Promise<RequestResult | null> {
    const o = this.stackFallbackOwed.get(pr);
    if (!o || o.busy || o.settlementPending || this.stopped) return null;
    const attempt = nextStackFallbackAttempt(o.tries);
    if (attempt === null) return null;
    // Reserve durably before I/O. Even an interrupted request consumes its slot.
    o.tries = attempt;
    if (!this.persistStackIntents()) {
      o.tries--;
      o.nextAt = this.now() + STACKED_START_LIMITS.fallbackRetryMaxMs;
      return null;
    }
    o.busy = true;
    const r = await this.request(pr, { explicit: true, ...(admittedHead ? { admission: admittedHead } : {}) }).catch(() => null); // @silent-fallback-ok: audited below as request-error; the row stays owed and the tick retries.
    o.busy = false;
    this.audit({ event: 'stacked-start-fallback-requested', pr, headSha: o.headSha, result: r ? (r.ok ? r.status : r.code) : 'request-error', tries: o.tries });
    if (this.stackFallbackOwed.get(pr) !== o) return r; // replaced by a newer row, or the PR was stacked again
    if (r && (r.ok || STACK_FALLBACK_FINAL.has(r.code))) {
      this.finishStackFallback(o);
      return r;
    }
    o.nextAt = this.now() + Math.min(STACKED_START_LIMITS.fallbackRetryMs * 2 ** Math.min(o.tries - 1, 10), STACKED_START_LIMITS.fallbackRetryMaxMs);
    if (o.tries === STACKED_START_LIMITS.fallbackStuckTries) {
      o.nextAt = 0;
      this.signalStackStop(o);
      this.audit({ event: 'stacked-start-fallback-stuck', pr, headSha: o.headSha, reason: o.reason, tries: o.tries, since: new Date(o.since).toISOString() });
    }
    return r;
  }

  private finishStackFallback(o: StackFallbackOwed): void {
    // Keep the debt visible until the next successful snapshot. Never dispatch it again
    // just to retry a failed disk write. Any later intent save can finish the removal.
    o.settlementPending = true;
    o.nextAt = 0;
    if (!this.persistStackIntents()) {
      this.audit({ event: 'stacked-start-settlement-unwritten', pr: o.pr, headSha: o.headSha, tries: o.tries });
      this.signalStackStop(o);
    }
  }

  private signalStackStop(o: StackFallbackOwed): void {
    const key = 'local-verify:stack-fallback-stopped:' + o.pr + ':' + o.headSha;
    this.stackStopSignals.set(key, o);
    this.signal(key, {
      pr: o.pr, headSha: o.headSha, tries: o.tries,
      note: o.settlementPending
        ? 'The request settled but the verifier could not save the result for pull request #' + o.pr + '.'
        : 'Automatic verification reserved ten attempts for pull request #' + o.pr + '. Check the last result before retrying.',
      lift: 'Check disk access and the current queue and result. If still needed, submit a plain verification request.',
    });
  }

  private clearRemovedStackStops(): void {
    for (const [key, prior] of this.stackStopSignals) {
      if (this.stackFallbackOwed.get(prior.pr) === prior) continue;
      try {
        this.seams.clearSignal?.(key, 'This fallback is no longer owed.');
        this.stackStopSignals.delete(key);
      } catch (error) { this.audit({ event: 'stacked-start-clear-failed', pr: prior.pr, detail: String(error) }); }
    }
  }

  private persistStackIntents(): boolean {
    if (this.stackDependencies.readOnly) return false; // preserve corrupt state for recovery
    try {
      fs.mkdirSync(this.lvStateDir, { recursive: true });
      const tmp = this.stackIntentsPath + '.tmp';
      const owed = [...this.stackFallbackOwed.values()].filter(o => !o.settlementPending).map((o) => ({ pr: o.pr, headSha: o.headSha, reason: o.reason, since: o.since, tries: o.tries, queueAge: o.queueAge }));
      fs.writeFileSync(tmp, JSON.stringify({ v: 3, intents: [...this.stackIntents.values()], owed, dependencies: [...this.stackDependencies.pins.values()], unknownParents: [...this.stackDependencies.unknownParents] }), { mode: 0o600 }); /* state-registry: local-verify-queue */
      fs.renameSync(tmp, this.stackIntentsPath);
      for (const [pr, o] of this.stackFallbackOwed) if (o.settlementPending) this.stackFallbackOwed.delete(pr);
      this.clearRemovedStackStops();
      return true;
    } catch (e) { // @silent-fallback-ok: audited; the caller refuses the stack (stack-state-unwritable).
      this.audit({ event: 'stacked-start-persist-failed', file: 'intents', detail: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  /**
   * The provisional store, its own file (never journal.jsonl, which rebuildIndex and outside
   * readers treat as finished runs). A peer item keeps the signed `res` and `m` as received and no
   * separate record copy: on load, `record` is `res.record` again, the bytes that were signed.
   */
  private persistStackProvisional(): boolean {
    if (this.stackDependencies.readOnly) return false;
    try {
      fs.mkdirSync(this.lvStateDir, { recursive: true });
      const items = [...this.stackProvisional.entries()].map(([key, p]) => ({
        key, source: p.source, at: p.at, prospectivePending: p.prospectivePending,
        ...(p.signedImport ? { signedImport: p.signedImport } : { record: p.record }),
      }));
      const tmp = this.stackProvisionalPath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ v: 1, items }), { mode: 0o600 }); /* state-registry: local-verify-queue */
      fs.renameSync(tmp, this.stackProvisionalPath);
      return true;
    } catch (e) { // @silent-fallback-ok: audited; the caller discards the stacked green (ordinary verify).
      this.audit({ event: 'stacked-start-persist-failed', file: 'provisional', detail: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  private *stackAdmissionLogs(): Iterable<string> {
    for (let i = 0; i < LOCAL_VERIFY_LIMITS.auditKeepFiles; i++) {
      const file = i === 0 ? this.auditPath : this.auditPath + '.' + i;
      try { yield fs.readFileSync(file, 'utf8'); }
      catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      }
    }
  }

  private recoverLegacyStackParents(): void {
    const guard = this.stackDependencies;
    if (!guard.unknownParents.size) return;
    const needed = new Map<number, string>();
    for (const pr of guard.unknownParents) {
      const owed = this.stackFallbackOwed.get(pr);
      if (owed && !guard.pins.has(pr)) needed.set(pr, owed.headSha);
    }
    try {
      if (needed.size) {
        const recovered = legacyStackParents(this.stackAdmissionLogs(), needed);
        for (const [pr, pin] of recovered) {
          guard.bind(pin);
          guard.unknownParents.delete(pr);
        }
        if (recovered.size) {
          if (!this.persistStackIntents()) {
            for (const pr of recovered.keys()) { guard.pins.delete(pr); guard.unknownParents.add(pr); }
          } else {
            for (const pin of recovered.values()) this.audit({ event: 'stack-dependency-parent-recovered', ...pin });
          }
        }
      }
    } catch (e) {
      this.audit({ event: 'stack-dependency-audit-unavailable', detail: e instanceof Error ? e.message : String(e) });
    }
    for (const pr of guard.unknownParents) {
      const detail = { pr, headSha: needed.get(pr), note: 'The parent of this earlier stacked pull request is unknown.',
        lift: 'Restore the unambiguous original admission audit and restart. Otherwise leave this pull request held and submit a separately reviewed clean replacement.' };
      this.audit({ event: 'stack-dependency-parent-unknown', ...detail });
      this.signal('local-verify:stack-parent-unknown:' + pr, detail);
    }
  }

  /** Read open stacks before any ordinary pickup or handoff. */
  private loadStackIntents(): void {
    let raw = '';
    try {
      raw = fs.readFileSync(this.stackIntentsPath, 'utf-8');
      const o = JSON.parse(raw) as { v?: unknown; intents?: unknown; owed?: unknown; dependencies?: unknown; unknownParents?: unknown };
      if ((o.v !== 2 && o.v !== 3) || !Array.isArray(o.intents)
        || ((o.v === 3 || o.owed !== undefined) && !Array.isArray(o.owed))) throw new Error('shape');
      this.stackDependencies.restore(o.v === 2 ? o.intents : o.dependencies, o.intents, o.v === 2 ? [] : o.unknownParents);
      // Ordinary verifies still owed from before the restart (a file written before this field has none).
      for (const w of (Array.isArray(o.owed) ? o.owed : []) as Array<Partial<StackFallbackOwed>>) {
        if (!w || !isValidPr(w.pr) || !isValidSha(w.headSha) || typeof w.reason !== 'string' || typeof w.since !== 'number'
          || (w.tries !== undefined && (!Number.isInteger(w.tries) || w.tries < 0 || w.tries > STACKED_START_LIMITS.fallbackStuckTries))
          || this.stackFallbackOwed.has(w.pr)) throw new Error('invalid fallback row');
        if (o.v === 2 && !this.stackDependencies.pins.has(w.pr)) {
          this.stackDependencies.unknownParents.add(w.pr);
        }
        if (this.stackFallbackOwed.size >= STACKED_START_LIMITS.maxFallbackOwed) throw new Error('too many fallback rows');
        this.stackFallbackOwed.set(w.pr, { pr: w.pr, headSha: w.headSha, queueAge: w.queueAge ? stackQueueAge(w.queueAge) : undefined, reason: w.reason.slice(0, 120), since: w.since, tries: w.tries ?? 0, nextAt: 0 });
      }
      for (const i of o.intents as Array<Partial<StackIntent>>) {
        if (!i || !isValidPr(i.pr) || !isValidPr(i.basePr) || i.pr === i.basePr || !isValidSha(i.headSha) || !isValidSha(i.baseHeadSha)
          || !isValidSha(i.observedMainSha) || typeof i.at !== 'number') throw new Error('invalid stack intent');
        if (this.stackIntents.size >= STACKED_START_LIMITS.maxIntents) throw new Error('too many stack intents');
        // A malformed base-green copy is dropped (never trusted); the proof then needs the index or falls back.
        if ((i.parentAttemptId !== undefined && !validParentAttempt(i.parentAttemptId))
          || (i.retirementReason !== undefined && !['parent-failed','parent-attempt-mismatch','train-lease-changed'].includes(i.retirementReason))
          || (i.train !== undefined && (!i.parentAttemptId || !(this.pairs.ordered ? validOrdered : validPair)(i.train,i.basePr,i.baseHeadSha,i.pr,i.headSha,i.observedMainSha))))
          throw new Error('invalid stack pins');
        const { baseGreen, ...rest } = i;
        this.stackIntents.set(`${i.pr}:${i.headSha}`, { ...(rest as StackIntent), ...(isStackBaseGreen(baseGreen) ? { baseGreen } : {}) });
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
      const affected = stackSnapshotChildren(raw);
      this.stackIntents.clear();
      this.stackFallbackOwed.clear();
      this.stackDependencies.pins.clear();
      this.stackDependencies.readOnly = true;
      this.stackDependencies.unreadable = affected === null;
      for (const pr of affected ?? []) this.stackDependencies.unknownParents.add(pr);
      const detail = { file: 'intents', detail: e instanceof Error ? e.message : String(e), prs: affected ?? 'all',
        note: 'Stack dependency evidence is unreadable. Stacked admission and affected pull requests are held.',
        lift: 'Restore the verified stacked-intents.json snapshot with its original parent pins and restart the coordinator. Keep the damaged file for diagnosis.' };
      this.audit({ event: 'stacked-start-restore-unreadable', ...detail });
      this.signal('local-verify:stack-dependency-restore', detail);
      return;
    }
    this.recoverLegacyStackParents();
  }

  /** Boot, after the intents: the durable provisional greens. Each must still match its open stack exactly. */
  private loadStackProvisional(): void {
    let raw: string;
    try { raw = fs.readFileSync(this.stackProvisionalPath, 'utf-8'); } catch { return; } // @silent-fallback-ok: no file = nothing provisional.
    let dropped = 0;
    try {
      const o = JSON.parse(raw) as { v?: unknown; items?: unknown };
      if (o.v !== 1 || !Array.isArray(o.items)) throw new Error('shape');
      for (const it of o.items as Array<Record<string, unknown>>) {
        const key = typeof it?.key === 'string' ? it.key : '';
        const intent = this.stackIntents.get(key);
        const source = it?.source === 'peer' ? 'peer' : it?.source === 'run' ? 'run' : null;
        const signedImport = it?.signedImport as StackProvisional['signedImport'] | undefined;
        const record = (source === 'peer' ? signedImport?.res?.record : it?.record) as LocalVerifyRecord | undefined;
        const ok = !!intent && !!source && !!record && validateRecord(record).ok && record.repo === this.cfg.repo
          && record.outcome === 'success' && record.pr === intent.pr && record.headSha === intent.headSha
          && record.baseSha === intent.baseHeadSha && record.baseRefName === 'main' && record.kind === undefined
          && (source === 'run' || (!!signedImport?.m && isRemoteMarker(signedImport.m) && !!signedImport.m.dispatched.stackPin))
          && typeof it.at === 'number' && Number.isSafeInteger(it.prospectivePending);
        if (!ok) { dropped++; continue; }
        this.stackProvisional.set(key, { record: record!, source: source!, ...(signedImport && source === 'peer' ? { signedImport } : {}),
          at: it.at as number, prospectivePending: it.prospectivePending as number, proving: false });
      }
    } catch (e) { // @silent-fallback-ok: audited; those stacks fall back to ordinary verifies at reconcile.
      this.audit({ event: 'stacked-start-restore-unreadable', file: 'provisional', detail: e instanceof Error ? e.message : String(e) });
    }
    if (dropped > 0) this.audit({ event: 'stacked-start-provisional-restore-dropped', dropped });
  }

  /** The claim is durable before complete(). Inspect the actual append
   * before index filtering or grant checks. Never call complete() again. */
  private reconcileLocalPublication(): void {
    const row = this.pairs.latest;
    if (row?.child.kind !== 'local' || this.pairs.unreadable) return;
    const o = this.pairs.outcome(row);
    if (o.creditClaimedAt === undefined || o.disposition) return;
    try {
      if (!this.localEvidence(row) || !o.child || !o.localReceipt || !o.localExit)
        throw Error('unverified local publication');
      const text = fs.readFileSync(this.journalPath, 'utf8');
      if (!text.trim() || !text.endsWith('\n')) throw Error('incomplete journal');
      let found = false;
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        const entry = JSON.parse(line) as JournalLine;
        if (entry.v !== 1 || !entry.record) throw Error('invalid journal');
        const record = entry.record;
        if (record.attempt?.id !== row.child.attemptId) continue;
        if (found || entry.source !== 'run' || !validateRecord(record).ok || record.repo !== this.cfg.repo
            || record.outcome !== 'success' || record.mergeTree !== row.plan.prefix.at(-1)?.tree
            || localDigest(record) !== o.localReceipt.resultDigest) throw Error('ambiguous publication');
        found = true;
      }
      if (!this.pairs.finish(row, found ? 'credited' : 'fallback',
          found ? 'recorded-before-restart' : 'interrupted-credit-claim')) throw Error('publication persistence');
    } catch {
      this.peerRecoveryBlocked = true;
      this.pairs.fencePublication();
      this.pairs.event(row, 'reconciliation-needed', row.child, 'publication-uncertain');
    }
  }

  /**
   * Boot, after the queue is restored. A restored stacked entry without its open stack becomes an
   * ordinary verify. Per open stack: already promoted (its record is in the journal) → closed; a
   * durable provisional green → kept and re-proved by the tick (never indexed first); a stacked
   * entry still queued → kept; otherwise → ordinary verify.
   */
  private reconcileStackIntentsAtBoot(): void {
    for (const e of [...this.queue]) {
      if (!e.stack) continue;
      const pair=this.pairs.forAttempt(e.remote?.attemptId);
      if (pair && e.remote?.attemptId===pair.child.attemptId && this.pairs.outcome(pair).childNotSent) {
        e.remote=undefined;
        this.unstackEntry(e,'child-not-sent');
        continue;
      }
      const i = this.stackIntents.get(`${e.pr}:${e.headSha}`);
      if (!i || i.basePr !== e.stack.basePr || i.baseHeadSha !== e.stack.baseHeadSha || i.observedMainSha !== e.stack.observedMainSha) {
        this.unstackEntry(e, 'restored-without-intent');
        continue;
      }
      const parent = this.queue.find(q => q.pr === i.basePr && q.headSha === i.baseHeadSha && q.remote);
      if (((i.train || e.stack.train) && (!i.train || !e.stack.train || !sameTrainPlan(i.train,e.stack.train)))
        || i.parentAttemptId !== e.stack.parentAttemptId || (i.parentAttemptId && parent?.remote && parent.remote.attemptId !== i.parentAttemptId))
        i.retirementReason = 'parent-attempt-mismatch';
    }
    for (const [key, intent] of [...this.stackIntents]) {
      // A restart can fall between recording fallback and marking the
      // intent. Recover that decision before any provisional can promote.
      const retired=this.pairs.forAttempt(intent.parentAttemptId);
      if (retired?.child.kind==='local' && this.pairs.outcome(retired).creditClaimedAt!==undefined) {
        if (this.pairs.unreadable) continue;
        if (this.pairs.outcome(retired).disposition==='credited') {
          this.dropStackIntent(key,'already-promoted');
          continue;
        }
      }
      if (retired?.orderedPeerId && this.pairs.outcome(retired).disposition==='fallback'
          && retired.child.dispatched.pr===intent.pr && retired.child.dispatched.headSha===intent.headSha)
        intent.retirementReason ??= 'parent-attempt-mismatch';
      if (retired?.child.kind==='local' && retired.child.dispatched.pr===intent.pr && this.pairs.outcome(retired).sendArmed
          && !this.localEvidence(retired)) {
        this.peerRecoveryBlocked=true;
        continue;
      }
      if (intent.retirementReason) { this.retireStackChild(intent); continue; }
      const recorded = this.index.get(recordKey(this.cfg.repo, intent.pr, intent.headSha, 'main'));
      if (recorded && recorded.baseSha === intent.baseHeadSha) this.dropStackIntent(key, 'already-promoted');
      else if (this.stackProvisional.has(key)) this.audit({ event: 'stacked-start-provisional-restored', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr });
      else if (!this.stackDependentPending(intent)) this.stackFallback(intent.pr, intent.headSha, 'restart-no-provisional');
    }
    for (const key of [...this.stackProvisional.keys()]) if (!this.stackIntents.has(key)) this.stackProvisional.delete(key);
    this.persistStackProvisional();
    // Ordinary verifies owed from before the restart are asked for now (a row just added above is already in flight).
    for (const o of [...this.stackFallbackOwed.values()]) {
      if (o.busy) continue;
      if (o.tries >= STACKED_START_LIMITS.fallbackStuckTries) {
        this.signalStackStop(o); // restore the same attention key even if the last attempt was interrupted
        continue;
      }
      this.audit({ event: 'stacked-start-fallback-owed-restored', pr: o.pr, headSha: o.headSha, reason: o.reason });
      void this.settleStackFallback(o.pr);
    }
  }

  private pairDebtCheckRunning = false;
  private pairDebtCheckedAt: number | undefined;

  /** Replacing a queue entry is not evidence that its old head disappeared.
   * Re-read the actual change after both attempts have definitively exited.
   * A retired debt does not clear a stop, queue a replacement or grant credit. */
  private async reconcilePairDebt(): Promise<void> {
    const row = this.pairs.latest;
    if (!row || this.pairDebtCheckRunning || (this.pairDebtCheckedAt !== undefined
        && this.now() - this.pairDebtCheckedAt < PEER_LIMITS.pollMs)) return;
    const prior = this.pairs.outcome(row);
    const { pr, headSha } = row.child.dispatched;
    const stillOwed = () => !this.stopped && !this.restoring && !this.mergeHold
      && this.pairs.latest === row && this.pairs.outcome(row) === prior
      && prior.disposition === 'fallback' && !!prior.parentProof && !!(prior.childProof || prior.localExit)
      && this.trainLeaseMatches(row.plan) && !this.stackIntents.has(pr + ':' + headSha)
      && !this.stackFallbackOwed.get(pr)?.busy
      && !this.queue.some(q => q.pr === pr && q.headSha === headSha)
      && !(this.inFlight?.entry.pr === pr && this.inFlight.entry.headSha === headSha)
      && !(this.starting?.pr === pr && this.starting.headSha === headSha);
    if (!stillOwed()) return;
    this.pairDebtCheckRunning = true;
    this.pairDebtCheckedAt = this.now();
    try {
      const view = await this.readCoordinatorPr(pr);
      const head = view?.headRefOid;
      if (!stillOwed() || !isValidSha(head) || head === '0'.repeat(40)) return;
      const open = await this.seams.isPrOpen(pr);
      if (!stillOwed() || (open !== true && open !== false) || (open && head === headSha)
          || !this.pairs.recheck((proof, marker) => this.peerCompletionVerified(proof, marker),r=>this.localEvidence(r))) return;
      this.pairs.finish(row, 'obsolete', open ? 'confirmed-head-replaced' : 'confirmed-pr-closed');
    } finally {
      this.pairDebtCheckRunning = false;
    }
  }

  /** An accepted helper keeps its own slot until its signed proof and exit.
   * Only the actual front may advance on A. Never skip a displaced predecessor. */
  private localExpiryTimer?:ReturnType<typeof setTimeout>;
  private watchLocalExpiry(r:PairReservation):void {
    if (this.localExpiryTimer || r.child.kind!=='local' || !r.orderedLimits || this.stopped) return;
    const left=r.parent.sentAt+r.orderedLimits.maxElapsedMs-this.now();
    if (left<=0 || !Number.isSafeInteger(left) || left>r.orderedLimits.maxElapsedMs) {
      this.retireOrdered(r,'local-expiry-or-uncertain-clock');
      return;
    }
    this.localExpiryTimer=setTimeout(()=>{
      this.localExpiryTimer=undefined;
      if (!this.stopped && this.activeOrdered()===r) this.retireOrdered(r,'local-budget-expired');
    },left);
    this.localExpiryTimer.unref();
  }

  private checkLocalDeadline():void {
    const r=this.activeOrdered();
    if (!r || r.child.kind!=='local' || this.stopped || this.restoring) return;
    this.watchLocalExpiry(r);
    if (!this.trainLeaseMatches(r.plan) || !this.pairs.observeClock(r)) {
      this.retireOrdered(r,'local-lease-grant-or-budget-ended');
    }
  }

  private async reconcileOrderedFront():Promise<void> {
    const row=this.activeOrdered();
    if (!row || !this.trainLeaseMatches(row.plan) || this.stopped || this.restoring) return;
    const o=this.pairs.outcome(row);
    if (row.child.kind==='local' && (!this.pairs.continuing(row) || (o.localExit && !this.localEvidence(row)))) {
      this.retireOrdered(row,'local-authorization-or-evidence-invalid');
      return;
    }
    const front=this.checkedFront(row);
    const next=row.plan.cars[front];
    const atFront=front===row.plan.cars.length-1;
    const running=this.queue.some(e=>e.remote && e.pr===next?.pr && e.headSha===next.headSha);
    const waiting=this.orderQueue([...this.queue],this.now()).find(q=>!q.kind && !q.remote);
    const displaced=front>0 && !atFront && !running && (!waiting || waiting.pr!==next?.pr
      || waiting.headSha!==next.headSha || !!this.operator.frontOrder(waiting.pr) || this.operatorHeld(waiting.pr));
    const eligible=()=>{
      const hold=this.holdDecision();
      const held=new Set(hold.active?hold.heldPrs.map(h=>h.pr):[]);
      const id=row.parent.machineId;
      return this.orderQueue([...this.queue],this.now()).find(e=>!e.kind && !e.remote && this.dispatchable(e,held,id)
        && !this.plannedGapHolds(e,id) && this.preferredPeerAllows(e,id));
    };
    let independentEligible=false;
    if (atFront && !o.childProof && !o.localExit && !this.dispatching && this.catchUpOwner(row)) {
      // Bound one pass to the queue as it stood at entry. Unknown evidence
      // cannot justify either skipping that change or counting idle time.
      for (let left=this.queue.length;left>0;left--) {
        const e=eligible();
        if (!e) break;
        const relation=await this.catchUpRelation(row,e);
        if (relation==='dependent') continue;
        independentEligible=relation==='independent' && eligible()===e;
        break;
      }
      if (!this.catchUpOwner(row)) { this.pairs.observeNoWork(undefined,0); return; }
    }
    const decision=rollingDecision({
      invalid:front<0 || displaced || (front>0 && !atFront && !this.pairs.continuing(row)),
      retired:false, helperExited:!!(o.childProof || o.localExit), helperResult:!(o.childProof || o.localExit)?'unknown':o.child?.outcome==='success'?'passed':'failed',
      atFront, independentEligible, takeoverRequired:!!waiting && !!this.operator.frontOrder(waiting.pr),
    });
    if (decision==='retire') this.retireOrdered(row,'ordered-prefix-retired');
    if (decision==='independent') this.scheduleDispatch();
    const idle=decision==='wait' && atFront && !this.dispatching && await this.observeCatchUp(row).catch(()=>{
      this.audit({event:'ordered-idle-unmeasured',reason:'observation-unavailable',opening:row.opening});
      return false;
    }) && !this.dispatching && !eligible();
    this.pairs.observeNoWork(idle?row:undefined,2*PEER_LIMITS.pollMs);
  }

  /** Service tick: drop stacks whose dependent run vanished; try to prove each provisional green. */
  private async tickStacked(): Promise<void> {
    if (this.pairs.ordered) await this.reconcileOrderedFront();
    for (const [key, intent] of [...this.stackIntents]) {
      if (this.stopped) return;
      if (intent.train && this.leaseState().holds && !this.trainLeaseMatches(intent.train)) intent.retirementReason = 'train-lease-changed';
      if (intent.retirementReason) { this.retireStackChild(intent); continue; }
      if (!this.stackProvisional.has(key)) {
        if (!this.stackDependentPending(intent)) {
          if (intent.train) this.stackFallback(intent.pr, intent.headSha, 'dependent-not-pending');
          else this.dropStackIntent(key, 'dependent-not-pending');
        }
        continue;
      }
      await this.tryPromoteStacked(key);
    }
    // Owed ordinary verifies whose wait is over are asked for again (one at a time).
    for (const o of [...this.stackFallbackOwed.values()]) {
      if (this.stopped) return;
      if (this.now() >= o.nextAt) await this.settleStackFallback(o.pr);
    }
    await this.reconcilePairDebt();
  }

  private async tryPromoteStacked(key: string): Promise<void> {
    const intent = this.stackIntents.get(key);
    const prov = this.stackProvisional.get(key);
    if (!intent || intent.retirementReason || !prov || prov.proving || this.stopped || this.stackDependencies.unreadable
      || this.stackDependencies.unknownParents.has(intent.pr) || !this.stackDependencies.match(intent)) return;
    prov.proving = true;
    let proof: StackProof;
    let hold: { pr: number; headSha: string; since: number } | null = null;
    const pendingBefore = prov.prospectivePending;
    try {
      // Cheap reads first, WITHOUT the merge hold: while the base is unmerged nothing else waits on us.
      const pre = await this.stackPrecheck(intent, prov);
      if (pre.kind !== 'ready') proof = pre;
      else {
        if (this.mergeHold !== null) proof = { kind: 'pending', reason: 'merge-hold-busy' };
        else {
          hold = { pr: intent.pr, headSha: intent.headSha, since: this.now() };
          this.mergeHold = hold;
          this.writeMergeHold('handoff');
          proof = await this.stackMergedProof(intent, prov, hold);
        }
      }
    } catch (e) { // @silent-fallback-ok: a proof read error falls back to an ordinary verify.
      proof = { kind: 'fail', reason: 'proof-read-error' };
      this.audit({ event: 'stacked-start-proof-error', pr: intent.pr, detail: String(e).slice(0, 160) });
    } finally {
      prov.proving = false;
    }
    const ownHold = hold !== null && this.mergeHold === hold;
    if (proof.kind === 'ok' && (!ownHold || this.stopped || intent.retirementReason || this.stackProvisional.get(key) !== prov)) proof = { kind: 'pending', reason: 'hold-lost' };
    if (proof.kind !== 'ok' && ownHold) { this.mergeHold = null; this.clearMergeHold(); }
    if (proof.kind === 'pending') {
      if (prov.prospectivePending !== pendingBefore) this.persistStackProvisional(); // the bounded wait survives a restart
      if (prov.lastPending !== proof.reason) {
        prov.lastPending = proof.reason;
        this.audit({ event: 'stacked-start-pending', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr, reason: proof.reason });
      }
      return;
    }
    if (proof.kind === 'fail') {
      if (this.stackProvisional.get(key) === prov) this.stackFallback(intent.pr, intent.headSha, proof.reason);
      return;
    }
    const localRow=this.pairs.forAttempt(prov.record.attempt?.id);
    if (localRow?.child.kind==='local' && (!this.exactPairEvidence(localRow,prov.record)
        || !this.pairs.claimLocal(localRow))) {
      if (ownHold) { this.mergeHold=null; this.clearMergeHold(); }
      this.stackFallback(intent.pr,intent.headSha,'local-credit-claim-refused');
      return;
    }
    const candidate = proof.candidate;
    this.stackedCandidatesByLandingKey.set(key, candidate);
    while (this.stackedCandidatesByLandingKey.size > 50) {
      this.stackedCandidatesByLandingKey.delete(this.stackedCandidatesByLandingKey.keys().next().value as string);
    }
    this.audit({ event: 'stacked-start-proven', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr,
      baseHeadSha: intent.baseHeadSha, testedBaseSha: prov.record.baseSha, currentMainSha: candidate.expectedBaseSha,
      mainTree: candidate.expectedBaseTree, testedTree: candidate.testedTree, potentialMergeCommitSha: candidate.potentialMergeCommitSha,
      ...(candidate.stalePreview ? { stalePreview: candidate.stalePreview, provisionalAgeMs: this.now() - prov.at, pendingReads: prov.prospectivePending } : {}) });
    if (candidate.stalePreview) {
      const sp = candidate.stalePreview;
      this.rememberStalePreviewProof(key, { pr: intent.pr, headSha: intent.headSha, testedTree: candidate.testedTree, basePr: sp.basePr,
        baseHeadSha: sp.baseHeadSha, observedMainSha: sp.observedMainSha, baseVerifiedTree: sp.baseVerifiedTree }, candidate.expectedBaseSha);
    }
    // Only now does the record reach complete(): the journal, the index, the execution cache,
    // onRecord and the merge line. The exact provisional object (for a peer, the signed one) goes in.
    // The promotion proof established the exact parent's landing. Drop the pin with the
    // intent in the same write. A crash before that write keeps the dependency on disk.
    this.stackDependencies.pins.delete(intent.pr);
    const rec = this.complete(prov.record, prov.source, null, prov.signedImport, { hold: hold!, candidate });
    // After complete(): a crash in between finds the record journaled and closes the stack at boot.
    if (rec) {
      const row=this.pairs.forAttempt(rec.attempt?.id);
      if (row) this.pairs.finish(row,'credited','exact-merge-proof');
      this.dropStackIntent(key, 'proven');
    }
    else {
      // complete() refused the record: nothing was published, so the dependent gets an ordinary verify (never just dropped).
      if (this.mergeHold === hold) { this.mergeHold = null; this.clearMergeHold(); }
      this.stackFallback(intent.pr, intent.headSha, 'promotion-refused');
    }
    this.pump();
  }

  /**
   * A peer provisional's signed evidence, checked again before promotion (the saved file was only
   * shape-checked at load): every pin field in the signed request's marker against the open intent,
   * the record against the pinned heads and this attempt, the saved signed bytes against the record
   * that will be promoted, and the peer's signature with the CURRENT pinned-key lookup at this
   * machine's time (a revoked or rotated key, a changed receipt or a missing lookup all fail, and
   * the stack falls back to an ordinary verify). null = the evidence holds; a local run has none.
   */
  /** Revalidate both original answers. The same tree under a different
   * attempt cannot stand in for either signature, including on re-offer. */
  private exactPairEvidence(pair:PairReservation,child:LocalVerifyRecord):boolean {
    const o=this.pairs.outcome(pair);
    const a=o.parentProof, b=o.childProof;
    const result=pair.child.kind==='local' ? o.child : b?.record;
    return !this.pairs.unreadable && this.trainLeaseMatches(pair.plan)
      && !!a && !!result && !!o.sendArmed && (!o.disposition || o.disposition==='credited')
      && (!pair.orderedPeerId || this.checkedFront(pair)===pair.plan.cars.length-1)
      && [a.record,result].every((record,i)=>record.outcome==='success' && !record.shortRun && !record.borrowed
        && record.nodeVersion===this.cfg.nodeVersion && hasCompleteGreenGatingLanes(record)
        && record.mergeTree===(i===0 ? pair.plan.prefix[0] : pair.plan.prefix.at(-1)!).tree)
      && child.attempt?.id===pair.child.attemptId && JSON.stringify(child)===JSON.stringify(result)
      && this.peerCompletionVerified(a,pair.parent) && (pair.child.kind==='local'
        ? this.localEvidence(pair) && !!this.pairs.continuing(pair,true)
        : !!b && this.peerCompletionVerified(b,pair.child));
  }

  private stackSignedEvidenceProblem(intent: StackIntent, prov: StackProvisional): string | null {
    if (prov.source !== 'peer') return null;
    const si = prov.signedImport;
    if (!si || !isRemoteMarker(si.m) || si.res?.state !== 'done' || si.res.record !== prov.record) return 'signed-evidence-missing';
    const { res, m } = si;
    const pinWhy = stackImportProblem({ headSha: intent.headSha, stack: { basePr: intent.basePr, baseHeadSha: intent.baseHeadSha, observedMainSha: intent.observedMainSha, ...(intent.train ? { train: intent.train } : {}) } }, m, res.record);
    if (pinWhy) return pinWhy;
    if (m.dispatched.pr !== intent.pr || m.dispatched.baseRefName !== 'main' || res.record.pr !== intent.pr) return 'stack-pin-mismatch';
    const a = res.record.attempt;
    if (!a || a.id !== m.attemptId || a.coordinatorMachineId !== this.cfg.machineId) return 'signed-attempt-mismatch';
    // The bytes the signature covers must be the record that is promoted.
    if (res.raw && JSON.stringify(res.raw.record) !== JSON.stringify(res.record)) return 'signed-record-changed';
    if (!this.peerKeyLookupFactory) return 'signed-evidence-lookup-unavailable'; // not wired yet: the precheck waits (bounded by provisionalMaxMs)
    const unverified = this.peerResultUnverified(res, m, m.machineId);
    return unverified ? `signed-evidence-${unverified}` : null;
  }

  /** Proof part 1, no hold: exact green record, both heads still pinned, and the base PR closed. */
  private async stackPrecheck(intent: StackIntent, prov: StackProvisional): Promise<Exclude<StackProof, { kind: 'ok' }> | { kind: 'ready' }> {
    const rec = prov.record;
    if (intent.train && (!this.trainLeaseMatches(intent.train) || rec.mergeTree !== intent.train.prefix.at(-1)!.tree))
      return { kind: 'fail', reason: 'train-result-mismatch' };
    if (rec.baseRefName !== 'main' || rec.outcome !== 'success' || rec.borrowed || !isValidSha(rec.mergeTree)
      || rec.verifierVersion !== this.cfg.verifierVersion || rec.policyHash !== this.policyHash
      || rec.nodeVersion !== this.cfg.nodeVersion || !hasCompleteGreenGatingLanes(rec)) return { kind: 'fail', reason: 'record-not-exact-green' };
    if (!this.seams.baseHead || !this.seams.mergedPr || !this.seams.commitInfo || !this.seams.prospectiveMergeTree) return { kind: 'fail', reason: 'proof-seams-missing' };
    if (this.now() - prov.at >= STACKED_START_LIMITS.provisionalMaxMs) return { kind: 'fail', reason: 'provisional-expired' };
    const row=this.pairs.forAttempt(rec.attempt?.id);
    if (row?.orderedPeerId) {
      const n=this.checkedFront(row);
      if (n<0 || this.pairs.outcome(row).disposition) return {kind:'fail',reason:'ordered-prefix-failed'};
      if (n!==row.plan.cars.length-1) return {kind:'pending',reason:'ordered-prefix-incomplete'};
      const last=row.plan.cars[n-1];
      if (await this.seams.isPrOpen(last.pr)!==false) return {kind:'pending',reason:'ordered-prefix-not-landed'};
    }
    const evidenceWhy = this.stackSignedEvidenceProblem(intent, prov);
    if (evidenceWhy === 'signed-evidence-lookup-unavailable') return { kind: 'pending', reason: evidenceWhy };
    if (evidenceWhy) {
      this.audit({ event: 'stacked-start-evidence-refused', pr: intent.pr, headSha: intent.headSha, reason: evidenceWhy });
      return { kind: 'fail', reason: evidenceWhy };
    }
    const [depView, baseView, baseOpen] = await Promise.all([
      this.readCoordinatorPr(intent.pr).catch(() => null), // @silent-fallback-ok: an unreadable dependent fails the proof.
      this.readCoordinatorPr(intent.basePr).catch(() => null), // @silent-fallback-ok: an unreadable base fails the proof.
      this.seams.isPrOpen(intent.basePr).catch(() => null), // @silent-fallback-ok: an unknown base state fails the proof.
    ]);
    if (!depView || depView.headRefOid !== intent.headSha || depView.baseRefName !== 'main') return { kind: 'fail', reason: 'dependent-head-moved-or-unreadable' };
    if (!baseView || baseView.headRefOid !== intent.baseHeadSha) return { kind: 'fail', reason: 'base-head-moved-or-unreadable' };
    const indexed = this.index.get(recordKey(this.cfg.repo, intent.basePr, intent.baseHeadSha, 'main')) ?? null;
    if (indexed && indexed.outcome === 'failure') return { kind: 'fail', reason: 'base-red' };
    if (baseOpen === null) return { kind: 'fail', reason: 'base-state-unreadable' };
    if (baseOpen) return { kind: 'pending', reason: 'base-not-merged' };
    // The index first, else the exact green retained on the intent (rebuildIndex skips a merged base).
    const baseGreen = this.stackBaseGreen(intent.basePr, intent.baseHeadSha);
    if (!baseGreen) return { kind: 'fail', reason: 'base-not-verified-green' };
    if (intent.train && baseGreen.mergeTree !== intent.train.prefix[0].tree)
      return { kind: 'fail', reason: 'train-parent-tree-mismatch' };
    if (!this.health.isHealthy() || this.health.snapshot().redHead !== null) return { kind: 'pending', reason: 'main-not-healthy' };
    if (!this.leaseState().holds) return { kind: 'pending', reason: 'lease-not-held' };
    return { kind: 'ready' };
  }

  /**
   * Proof part 2, under the merge hold: fresh confirmation that THIS base PR at its pinned head
   * is the commit at live main, live main's tree is the base's verified tree, GitHub's prospective
   * merge of the pinned dependent head onto that exact main is the dependent's tested tree, and
   * live main, the lease and main health did not move during the reads.
   */
  private async stackMergedProof(intent: StackIntent, prov: StackProvisional, hold: { pr: number; headSha: string; since: number }): Promise<StackProof> {
    const rec = prov.record;
    const baseRecord = this.stackBaseGreen(intent.basePr, intent.baseHeadSha);
    if (!baseRecord) return { kind: 'fail', reason: 'base-not-verified-green' };
    const lease = this.leaseState();
    if (!lease.holds) return { kind: 'pending', reason: 'lease-not-held' };
    const main = await this.seams.baseHead!('main').catch(() => null); // @silent-fallback-ok: unreadable main fails the proof.
    if (!main || !isValidSha(main)) return { kind: 'fail', reason: 'main-unreadable' };
    const pair=this.pairs.forAttempt(rec.attempt?.id);
    const merged = pair?.orderedPeerId ? await this.orderedPrefix(pair,main,pair.plan.cars.length-1)
      : await this.seams.mergedPr!(intent.basePr, main, intent.baseHeadSha).catch(() => false); // @silent-fallback-ok: an unconfirmed merge fails the proof.
    // Not merged AT live main: certified releases may have followed the base's landing (a release follows every
    // landing about 14 minutes later). The bridge proves that from the exact commits, or the ordinary refusal.
    if (pair || (intent.train && this.pairs.active)) {
      if (!pair || !intent.train || !merged || intent.parentAttemptId!==pair.parent.attemptId
        || baseRecord.attemptId!==pair.parent.attemptId || !sameTrainPlan(pair.plan,intent.train)
        || !this.exactPairEvidence(pair,rec))
        return {kind:'fail',reason:'pair-proof-mismatch'};
    }
    const bridge = merged ? null : await this.stackReleaseBridge(intent, rec.mergeTree, baseRecord.mergeTree, main);
    if (!merged && !bridge) return { kind: 'fail', reason: 'base-merge-not-confirmed-at-main' };
    const mainInfo = await this.seams.commitInfo!(main).catch(() => null); // @silent-fallback-ok: an unreadable main tree fails the proof.
    const requiredTree=pair?.orderedPeerId ? pair.plan.prefix.at(-2)!.tree : baseRecord.mergeTree;
    if (!mainInfo?.tree || (!bridge && mainInfo.tree !== requiredTree)) {
      this.audit({ event: 'stacked-start-main-tree-differs', pr: intent.pr, basePr: intent.basePr, main, mainTree: mainInfo?.tree ?? null, baseVerifiedTree: baseRecord.mergeTree });
      return { kind: 'fail', reason: 'main-tree-differs' };
    }
    const p = await this.seams.prospectiveMergeTree!(intent.pr).catch(() => null); // @silent-fallback-ok: missing evidence waits (bounded), then falls back.
    // The hard check is the preview's actual first parent against the live main read above, never
    // the PR row's baseRefOid (which can lag): a stale preview is waited out, never promoted.
    const computed = !!p && p.state === 'OPEN' && p.baseRefName === 'main' && p.headSha === intent.headSha
      && p.mergeable === 'MERGEABLE' && p.parents.length === 2 && p.parents[0] === main && p.parents[1] === intent.headSha;
    if (p && !computed && p.parents[0] !== main) this.audit({ event: 'stacked-start-preview-stale', pr: intent.pr, previewFirstParent: p.parents[0] ?? null, prBaseRefOid: p.baseSha, liveMain: main });
    // One read of the bounded wait (STACKED_START_LIMITS.prospectivePendingMax): the tenth falls back to an ordinary verify.
    const pendingRead = (): StackProof => {
      prov.prospectivePending++;
      if (prov.prospectivePending < STACKED_START_LIMITS.prospectivePendingMax) return { kind: 'pending', reason: 'prospective-merge-not-ready' };
      if (prov.lastStaleRefusal) {
        this.stalePreviewStats.fallbacksAfterStale++;
        this.audit({ event: 'stacked-start-stale-preview-fallback', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr,
          lastRefusal: prov.lastStaleRefusal, reads: prov.prospectivePending, provisionalAgeMs: this.now() - prov.at, liveMain: main });
      }
      return { kind: 'fail', reason: 'prospective-merge-unavailable' };
    };
    // The narrow exception (docs/specs/local-verify-stale-preview-proof.md): a preview whose ONLY
    // defect is its first parent, proved by an independent merge on exact live main. Off unless set.
    let stale: StalePreviewEvidence | null = null;
    const stack: StalePreviewStack = { pr: intent.pr, headSha: intent.headSha, testedTree: rec.mergeTree, basePr: intent.basePr,
      baseHeadSha: intent.baseHeadSha, observedMainSha: intent.observedMainSha, baseVerifiedTree: baseRecord.mergeTree };
    if ((pair || bridge) && !computed) return pendingRead();
    if (!computed && p && p.parents[0] !== main) {
      const sp = await this.proveStalePreview(stack, main, mainInfo, p, true, 'stack');
      if (sp.kind === 'proven') { stale = sp.evidence; prov.lastStaleRefusal = undefined; }
      else if (sp.kind === 'differs') return { kind: 'fail', reason: sp.reason === 'independent-merge-conflict' ? 'prospective-merge-conflict' : 'prospective-tree-differs' };
      else if (sp.kind === 'unavailable') prov.lastStaleRefusal = sp.reason;
    }
    if (!computed && !stale) return pendingRead();
    if (p!.tree !== (bridge ? bridge.prospectiveTree : rec.mergeTree)) {
      this.audit({ event: 'stacked-start-prospective-tree-differs', pr: intent.pr, testedTree: rec.mergeTree, prospectiveTree: p!.tree, potentialMergeCommitSha: p!.commitSha,
        ...(bridge ? { predictedTree: bridge.prospectiveTree, releases: bridge.releases } : {}) });
      return { kind: 'fail', reason: 'prospective-tree-differs' };
    }
    if (stale) {
      // The dependent's live head after the calculation: a push during it ends the stack.
      const live = await this.readCoordinatorPr(intent.pr).catch(() => null); // @silent-fallback-ok: an unreadable dependent fails the proof.
      if (!live || live.headRefOid !== intent.headSha || live.baseRefName !== 'main') return { kind: 'fail', reason: 'dependent-head-moved-or-unreadable' };
    }
    if (pair?.child.kind==='local') {
      const live=await this.readCoordinatorPr(intent.pr);
      if (!live || live.headRefOid!==intent.headSha || live.baseRefName!=='main'
          || !checkEligibility(live,this.logins()).eligible || !await this.seams.isPrOpen(intent.pr)
          || this.operatorHeld(intent.pr) || this.operator.frontOrder(intent.pr))
        return {kind:'fail',reason:'local-dependent-no-longer-eligible'};
    }
    const stable = await this.seams.baseHead!('main').catch(() => null); // @silent-fallback-ok: a failed stability read fails the proof.
    const after = this.leaseState();
    if (stable !== main || this.mergeHold !== hold || this.stopped || !this.health.isHealthy() || this.health.snapshot().redHead !== null
      || !after.holds || after.epoch !== lease.epoch || after.holder !== lease.holder) return { kind: 'fail', reason: 'main-moved-during-proof' };
    // The signed peer evidence once more, under the hold, right before promotion (a key revoked meanwhile counts).
    const evidenceWhy = this.stackSignedEvidenceProblem(intent, prov);
    if (evidenceWhy) return { kind: 'fail', reason: evidenceWhy };
    if (pair && (this.stackBaseGreen(intent.basePr,intent.baseHeadSha)?.attemptId!==pair.parent.attemptId
        || !this.exactPairEvidence(pair,rec))) return {kind:'fail',reason:'pair-proof-changed'};
    if (stale && !this.stalePreviewOn()) {
      // Switched off during the calculation: no promotion on this evidence (the bounded wait continues).
      this.audit({ event: 'stacked-start-stale-preview-refused', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr, reason: 'disabled-during-proof', liveMain: main });
      this.noteStalePreview(intent.pr, intent.headSha, 'refused', 'disabled-during-proof');
      prov.lastStaleRefusal = 'disabled-during-proof';
      return pendingRead();
    }
    return { kind: 'ok', candidate: { ...(pair ? {pairChildAttempt:pair.child.attemptId} : {}),
      pr: intent.pr, headSha: intent.headSha, recordBaseSha: rec.baseSha,
      testedTree: rec.mergeTree, testedBaseTree: '', expectedBaseSha: main, expectedBaseTree: mainInfo.tree,
      potentialMergeCommitSha: p!.commitSha, preparedAt: this.now(), generation: this.mainCreditGeneration,
      leaseEpoch: lease.epoch, leaseHolder: lease.holder, ...(stale ? { stalePreview: stale } : {}), ...(bridge ? { releaseBridge: bridge } : {}) } };
  }

  /**
   * The release bridge for a stacked dependent: from live main back through certified releases only to the
   * commit whose tree is the base's verified merge (its landing), then the release proof of the dependent's
   * tested merge against live main. null = not proven (the ordinary main-tree-differs refusal).
   */
  private async stackReleaseBridge(intent: StackIntent, testedTree: string, baseVerifiedTree: string, main: string): Promise<StackedMergeCandidate['releaseBridge'] | null> {
    if (!this.seams.releaseProof || !this.seams.commitInfo) return null;
    const releases: Array<{ sha: string; parent: string; delta: string }> = [];
    let landing: string | null = null;
    for (let at = main, step = 0; step < RELEASE_CHAIN_LIMITS.maxSteps; step++) {
      const c = await this.chainCommit(at);
      if (!c?.certifiedRelease || c.parents.length !== 1) return null;
      releases.unshift({ sha: at, parent: c.parents[0], delta: c.certifiedRelease.delta });
      const below = await this.seams.commitInfo(c.parents[0]).catch(() => null); // @silent-fallback-ok: unreadable refuses the bridge
      if (!below?.tree) return null;
      if (below.tree === baseVerifiedTree) { landing = c.parents[0]; break; }
      at = c.parents[0];
    }
    if (!landing) return null;
    // The base merged exactly at that landing (its merge commit), at the pinned base head.
    const mergedAtLanding = await this.seams.mergedPr!(intent.basePr, landing, intent.baseHeadSha).catch(() => false); // @silent-fallback-ok: an unconfirmed merge refuses the bridge
    if (!mergedAtLanding) {
      this.audit({ event: 'stacked-start-release-bridge', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr, landing, main,
        releases: releases.map((x) => x.sha), credit: false, reason: 'base-merge-not-at-landing' });
      return null;
    }
    const single = releases.length === 1;
    const r = await this.seams.releaseProof({ testedBase: landing, mainSha: main, headSha: intent.headSha,
      ...(single ? {} : { releases: releases.map((x) => ({ sha: x.sha, parent: x.parent })) }) })
      .catch((e): ReleaseProofResult => ({ ok: false, reason: 'merge-failed', detail: String(e).slice(0, 160), ms: 0 })); // @silent-fallback-ok: a thrown calculation gives no proof
    const v = single
      ? decideReleaseProof(r, { recordMergeTree: testedTree, certifiedDelta: releases[0].delta })
      : decideReleaseChainProof(r, { recordMergeTree: testedTree, certified: releases.map((x) => ({ sha: x.sha, delta: x.delta })) });
    this.audit({ event: 'stacked-start-release-bridge', pr: intent.pr, headSha: intent.headSha, basePr: intent.basePr, landing, main,
      releases: releases.map((x) => x.sha), credit: v.credit, ...(v.credit ? {} : { reason: v.reason }),
      ...(r.ok ? { prospectiveTree: r.prospectiveTree, delta: r.delta } : { gitDetail: r.detail ?? null }) });
    if (!v.credit || !r.ok) return null;
    return { landing, prospectiveTree: r.prospectiveTree, releases: releases.map((x) => ({ sha: x.sha, delta: x.delta })) };
  }

  /** The proven dependent goes to the watcher under the hold its proof took, with the stacked-tree proof. */
  private offerStackedPromotion(record: LocalVerifyRecord, p: { hold: { pr: number; headSha: string; since: number }; candidate: StackedMergeCandidate }): void {
    const d = decideMergeHandoff({ outcome: record.outcome, kind: record.kind, wired: this.mergeHandoff !== null, enabled: this.mergeLineOn(), stopped: this.stopped, holdOpen: false });
    if (!d.handoff || this.mergeHold !== p.hold) {
      if (this.mergeHold === p.hold) { this.mergeHold = null; this.clearMergeHold(); }
      this.audit({ event: 'merge-handoff-skipped', pr: record.pr, headSha: record.headSha, reason: d.skip ?? 'stacked-hold-lost' });
      return;
    }
    this.audit({ event: 'merge-handoff-stacked-tree-accepted', pr: record.pr, headSha: record.headSha,
      testedBaseSha: p.candidate.recordBaseSha, currentBaseSha: p.candidate.expectedBaseSha,
      testedTree: p.candidate.testedTree, prospectiveTree: p.candidate.releaseBridge?.prospectiveTree ?? p.candidate.testedTree,
      potentialMergeCommitSha: p.candidate.potentialMergeCommitSha, stackedStart: true,
      ...(p.candidate.stalePreview ? { stalePreview: p.candidate.stalePreview } : {}) });
    this.startMergeHandoff(record, p.candidate, this.mainObs.head, p.hold);
  }

  /** Ordinary verifies owed to dependents whose stack ended and whose request has not been accepted yet (GET /local-verify `stacked.fallbackOwed`). */
  stackedFallbacksOwed(): Array<{ pr: number; headSha: string; reason: string; since: string; tries: number; stopped: boolean; settlementPending: boolean; nextTryAt: string | null }> {
    return [...this.stackFallbackOwed.values()].map((o) => ({ pr: o.pr, headSha: o.headSha, reason: o.reason, since: new Date(o.since).toISOString(),
      tries: o.tries, settlementPending: !!o.settlementPending, stopped: !!o.settlementPending || (!o.busy && o.tries >= STACKED_START_LIMITS.fallbackStuckTries), nextTryAt: o.nextAt > 0 ? new Date(o.nextAt).toISOString() : null }));
  }

  /** Open stacks for the read surface (GET /local-verify `stacked.open`). */
  stackedInfo(): Array<{ pr: number; headSha: string; basePr: number; baseHeadSha: string; since: string; provisional: boolean }> {
    return [...this.stackIntents.entries()].map(([key, i]) => ({ pr: i.pr, headSha: i.headSha, basePr: i.basePr, baseHeadSha: i.baseHeadSha,
      since: new Date(i.at).toISOString(), provisional: this.stackProvisional.has(key) }));
  }

  // A green may still owe a run on a newer main. Preserve the operator's
  // exact mark while the handoff decides, including the asynchronous requeue.
  private readonly repairingBase = new Set<LocalVerifyRecord>();
  private readonly decidingFront = new Map<LocalVerifyRecord, number>();

  private settleFronts(): void {
    for (const [record, order] of this.decidingFront) {
      if (this.repairingBase.has(record)
        || (this.mergeHold?.pr === record.pr && this.mergeHold.headSha === record.headSha)) continue;
      this.decidingFront.delete(record);
      if (this.stopped || this.operator.frontOrder(record.pr) !== order
        || this.operatorPresent(record.pr) || this.waiting.get(record.pr)) continue;
      this.operatorOnResult(record);
    }
  }

  private requestFreshStaleBase(record: LocalVerifyRecord, observedMainHead: string | null,
    cause: 'stale-base' | 'main-unhealthy' = 'stale-base'): void {
    if (this.strandedGreens.get(record.pr) === record) this.strandedGreens.delete(record.pr);
    this.strandedRetry = this.strandedRetry.filter((candidate) => candidate.pr !== record.pr || candidate.headSha !== record.headSha);
    if (this.strandedStatusKeys.delete(`${record.pr}:${record.headSha}`)) this.writeStrandedKeys();
    this.transientHandoffReady.delete(`${record.pr}:${record.headSha}`);
    const event = cause === 'main-unhealthy' ? 'merge-handoff-main-unhealthy-reverify' : 'merge-handoff-stale-base-reverify';
    if (this.repairingBase.has(record)) return;
    this.repairingBase.add(record);
    const release = (expired = false) => {
      if (!this.repairingBase.delete(record)) return;
      if (expired) {
        // A hung transport must not freeze all dispatch. Keep the mark until
        // the late answer or a subsequent result establishes the outcome.
        this.decidingFront.delete(record);
        this.audit({ event: 'merge-handoff-requeue-timeout', pr: record.pr, headSha: record.headSha });
      }
      this.settleFronts();
      if (!this.stopped) this.pump();
    };
    const timer = this.seams.setTimer ?? ((fn: () => void, ms: number) => { setTimeout(fn, ms).unref(); });
    timer(() => release(true), MERGE_LINE.baseRefreshAfterMs);
    void this.request(record.pr, { explicit: true, staleRepair: true }).then((result) => {
      this.audit({ event, pr: record.pr, headSha: record.headSha,
        currentMainHead: observedMainHead, result: result.ok ? result.status : result.code });
    }, () => {
      this.audit({ event, pr: record.pr, headSha: record.headSha,
        currentMainHead: observedMainHead, result: 'request-error' });
    }).finally(() => release());
  }

  private startMergeHandoff(record: LocalVerifyRecord, stackedCandidate: StackedMergeCandidate | null, currentMainHead: string | null,
    existingHold?: { pr: number; headSha: string; since: number }, currentBaseProof?: CurrentMainBaseProof, retained?: RetainedOffer): void {
    const fn = this.mergeHandoff;
    const hold = existingHold ?? { pr: record.pr, headSha: record.headSha, since: this.now() };
    if (!fn || this.mergeHold !== hold) return;
    const baseIsCurrentMain = stackedCandidate || currentBaseProof ? true
      : record.baseRefName !== 'main' || currentMainHead === null ? null : currentMainHead === record.baseSha;
    if (!existingHold) { this.mergeHold = hold; this.writeMergeHold('handoff'); }
    this.mergeLineStats.handoffs++;
    this.mergeLineStats.lastPr = record.pr;
    this.audit({ event: 'merge-handoff', pr: record.pr, headSha: record.headSha, baseSha: record.baseSha, baseIsCurrentMain, currentMainHead });
    let settled = false;
    const finish = (outcome: string, acted: boolean, detail?: string) => {
      if (settled) {
        // The watcher answered after the hold timed out (a long in-flight wait plus its own merge).
        // The hold is gone, but a landed merge still moves main: the next start re-reads its base.
        if (outcome !== 'timeout') {
          if (acted) this.mainMovedAt = this.now();
          if (!acted && stackedCandidate) this.stackedCandidatesByLandingKey.delete(`${record.pr}:${record.headSha}`);
          this.audit({ event: 'merge-handoff-late-answer', pr: record.pr, headSha: record.headSha, outcome, acted, heldMs: this.now() - hold.since, inFlight: this.inFlight?.entry.pr ?? null });
        }
        return;
      }
      settled = true;
      if (this.mergeHold === hold) {
        if (!acted && outcome === 'handoff-not-eligible:held' && currentBaseProof) {
          this.holdMainForManualMerge(record.pr, currentBaseProof);
        }
        this.mergeHold = null;
        this.clearMergeHold();
      }
      this.mergeLineStats.lastOutcome = outcome;
      if (acted) {
        this.mergeLineStats.merged++;
        this.mainMovedAt = this.now(); // the next PR verify re-reads its base: it is tested on top of this merge
      }
      const safeDetail = detail && /^(?:http-status:[1-5]\d\d|network:(?:ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH)|unclassified-read-error)$/.test(detail) ? detail : undefined;
      this.audit({ event: 'merge-handoff-result', pr: record.pr, headSha: record.headSha, outcome, acted, heldMs: this.now() - hold.since, ...(safeDetail ? { detail: safeDetail } : {}) });
      if (!acted && stackedCandidate && outcome !== 'timeout') {
        this.stackedCandidatesByLandingKey.delete(`${record.pr}:${record.headSha}`);
        this.audit({ event: 'merge-handoff-stacked-tree-declined', pr: record.pr, headSha: record.headSha,
          reason: outcome === 'refused:stacked-base-moved' ? 'base-moved-before-merge' : 'handoff-not-acted', outcome });
        // An unreadable base on an unmoved main is a failed read, not a moved base: keep the green
        // for the one budgeted retry, which re-proves a fresh stacked candidate through offerMerge.
        if (outcome === 'refused:stacked-base-unreadable' && stackedCandidate.expectedBaseSha === this.mainObs.head
          && this.handoffRetriesSpent(`${record.pr}:${record.headSha}`) < HANDOFF_READ_RETRY.budgetPerHead) {
          this.armHandoffReadRetry(record, stackedCandidate.expectedBaseSha, outcome, false, hold.since);
        } else if (outcome === 'refused:stacked-base-moved' || outcome === 'refused:stacked-base-unreadable') {
          this.requestFreshStaleBase(record, this.mainObs.head);
        }
      }
      if (!acted && currentBaseProof && outcome !== 'timeout'
        && (outcome === 'refused:main-base-moved' || outcome === 'current-base-moved')) {
        this.audit({ event: 'merge-handoff-current-base-declined', pr: record.pr, headSha: record.headSha,
          reason: outcome, expectedBaseSha: currentBaseProof.expectedBaseSha });
        const reofferKey = `${record.pr}:${record.headSha}`;
        if (!retained && !this.movedBaseReoffered.has(reofferKey) && !this.stopped) {
          // One bounded re-offer, not a new run: offerMerge re-reads live main and accepts it only through
          // the release proof (a difference made of certified release commits) and the live checks. It asks
          // for the current base, so a failed proof never falls back to a stacked candidate; a real change or
          // a failed proof takes the existing single fresh verify there, an unreadable main the budgeted read
          // retry. A retained offer (an overlapping flight, an operator pause) keeps its own restrictions and
          // stays on the existing fresh path.
          this.movedBaseReoffered.add(reofferKey);
          while (this.movedBaseReoffered.size > 200) {
            this.movedBaseReoffered.delete(this.movedBaseReoffered.values().next().value as string);
          }
          this.audit({ event: 'merge-handoff-moved-base-reoffer', pr: record.pr, headSha: record.headSha,
            reason: outcome, expectedBaseSha: currentBaseProof.expectedBaseSha });
          this.offerMerge(record, true);
        } else {
          this.requestFreshStaleBase(record, this.mainObs.head);
        }
      }
      if (!acted && outcome.startsWith('status-')) {
        this.strandedGreens.set(record.pr, record);
        this.strandedStatusKeys.add(`${record.pr}:${record.headSha}`);
        this.writeStrandedKeys(); // survives a restart before main is green again
        this.audit({ event: 'merge-handoff-stranded', pr: record.pr, headSha: record.headSha, outcome });
      } else if (!acted && outcome === 'refused:contexts-unverifiable'
        && (safeDetail !== undefined && (/^http-status:(?:408|425|429|5\d\d)$/.test(safeDetail)
          || /^network:(?:ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH)$/.test(safeDetail)))
        // The 30 s timer is only ever the FIRST re-offer; any later one waits for a successful
        // status reconciliation (the general branch below), which proves GitHub reads work again.
        && this.handoffRetriesSpent(`${record.pr}:${record.headSha}`) === 0) {
        this.scheduleTimedReoffer(record, 'contexts-unverifiable', 30_000, setTimer);
      } else if (!acted && isMergerNotReady(outcome)
        && this.handoffRetriesSpent(`${record.pr}:${record.headSha}`) < HANDOFF_READ_RETRY.budgetPerHead) {
        // The merger was not ready to judge this green (warm-up, busy, a hold or its release
        // debounce): offer the same PR/head again after a back-off instead of leaving it to the
        // merger's 10-minute tick. Dispatch is not held; each re-offer passes the merger's every
        // gate again, including the live hold.
        this.scheduleTimedReoffer(record, outcome, mergerNotReadyReofferDelay(this.handoffRetriesSpent(`${record.pr}:${record.headSha}`)), setTimer);
      } else {
        if (!acted && isMergerNotReady(outcome)) {
          this.audit({ event: 'merge-handoff-retry-exhausted', pr: record.pr, headSha: record.headSha, reason: outcome,
            attempts: this.handoffRetriesSpent(`${record.pr}:${record.headSha}`), ...LEFT_FOR_WATCHER });
        }
        this.strandedGreens.delete(record.pr);
        if (this.strandedStatusKeys.delete(`${record.pr}:${record.headSha}`)) this.writeStrandedKeys();
        this.transientHandoffReady.delete(`${record.pr}:${record.headSha}`);
        // A current-main hand-off that failed on a read before any merge call keeps its green for
        // a re-offer on the next successful status reconciliation (never a new verify), within the
        // per-head budget. A failure after a merge call, or of unknown position, is not retryable.
        // safe-merge's own failed reads (checks, or the opening PR read) are kept only when their kept
        // category says the read itself failed: a transient HTTP status, a named network code, or an
        // unclassified read error. A definite answer (403 and other 4xx) or a missing category is
        // never re-offered, as on main.
        const scriptRead = outcome === 'refused:contexts-unverifiable' || outcome === 'error:pr-unreadable' || outcome === 'refused:verify-record-unmeasurable';
        const failedReadCategory = safeDetail !== undefined && (safeDetail === 'unclassified-read-error'
          || /^http-status:(?:408|425|429|5\d\d)$/.test(safeDetail)
          || /^network:(?:ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH)$/.test(safeDetail));
        if (!acted && currentBaseProof && isRetryableHandoffReadFailure(outcome) && (!scriptRead || failedReadCategory)) {
          this.armHandoffReadRetry(record, currentBaseProof.expectedBaseSha, outcome, true, hold.since);
        }
      }
      this.reofferStranded();
      this.pump();
    };
    const setTimer = this.seams.setTimer ?? ((f: () => void, ms: number) => { const t = setTimeout(f, ms); t.unref?.(); });
    setTimer(() => finish('timeout', false), MERGE_LINE.handoffMaxMs);
    Promise.resolve()
      .then(async () => {
        const bound=this.pairs.forAttempt(record.attempt?.id);
        if (bound?.orderedPeerId && bound.child.attemptId===record.attempt?.id && !stackedCandidate) {
          return {acted:false,reason:'refused:main-base-moved'};
        }
        if (stackedCandidate) {
          // Promotion proved every landing against this immutable SHA. Recheck the exact
          // candidate and the latest main after all reads, including on a retained offer.
          const fresh = await this.seams.baseHead?.('main').catch(() => null) ?? null; // @silent-fallback-ok: an unreadable main refuses the stacked shortcut (stacked policy below)
          // Ownership is sampled after the read, immediately before acting: a stale owner neither
          // merges nor asks for the stacked repair (stacked-ownership-lost).
          if (this.handoffOwnershipLost(hold, stackedCandidate.leaseEpoch, stackedCandidate.leaseHolder)) {
            return { acted: false, reason: 'stacked-ownership-lost' };
          }
          const pair=this.pairs.forAttempt(record.attempt?.id);
          if (stackedCandidate.pairChildAttempt || pair) {
            if (!pair || stackedCandidate.pairChildAttempt!==pair.child.attemptId
              || (pair.orderedPeerId && (stackedCandidate.expectedBaseTree!==pair.plan.prefix.at(-2)!.tree
                || stackedCandidate.testedTree!==pair.plan.prefix.at(-1)!.tree
                || stackedCandidate.recordBaseSha!==record.baseSha || stackedCandidate.headSha!==record.headSha))
              || stackedCandidate.releaseBridge || stackedCandidate.stalePreview
              || !this.exactPairEvidence(pair,record)) return {acted:false,reason:'refused:stacked-base-moved'};
          }
          const valid = this.stackedCandidatesByLandingKey.get(`${record.pr}:${record.headSha}`) === stackedCandidate
            && stackedCandidate.generation === this.mainCreditGeneration
            && this.health.isHealthy() && this.health.snapshot().redHead === null
            && fresh === stackedCandidate.expectedBaseSha;
          if (!valid) return { acted: false, reason: 'refused:stacked-base-moved' };
        }
        if (currentBaseProof) {
          const fresh = await this.seams.baseHead?.('main').catch(() => null) ?? null; // @silent-fallback-ok: an unreadable main refuses this attempt and is kept for one read retry below
          // Ownership is sampled after the read, immediately before acting (stop, hold, lease holder
          // or epoch): nothing about main is proven, so neither a fresh verification nor a read
          // retry follows, and lost ownership wins over an unreadable, unchanged or moved main.
          if (this.handoffOwnershipLost(hold, currentBaseProof.leaseEpoch, currentBaseProof.leaseHolder)) {
            return { acted: false, reason: 'current-base-ownership-lost' };
          }
          const pinsHold = currentBaseProof.generation === this.mainCreditGeneration
            && this.health.isHealthy() && this.health.snapshot().redHead === null;
          // An unreadable main is not a moved main: it never asks for a new verification.
          if (fresh === null || !isValidSha(fresh)) return { acted: false, reason: 'current-base-main-unreadable' };
          // Only a proven changed main asks for a fresh verification (the stale-base repair).
          if (fresh !== currentBaseProof.expectedBaseSha) return { acted: false, reason: 'refused:main-base-moved' };
          // Same main, but its health or credit generation changed since the proof: not a moved base.
          // Kept for the one budgeted retry, which waits for a healthy main and proves everything again.
          if (!pinsHold) return { acted: false, reason: 'current-base-pins-changed' };
          if (retained) {
            // An operator pause has no successor. A request saved under that pause does.
            if (this.retainedSuperseded(record)) return { acted: false, reason: 'retained-request-superseded' };
            const paused = this.operatorHeld(record.pr);
            const flight = retained.flight;
            const changed = flight ? fresh !== record.baseSha || !this.canShareMainCheck(record, flight)
              : !!(this.inFlight || this.secondFlight || this.starting || this.dispatching
                || this.repairingBase.size || this.queue.some(q => q.remote));
            if (paused || changed) {
              // No writer has been called. Restore under the original lease before
              // finish pumps. A lost flight gets only the ordinary idle path.
              if (!this.healthDeclinedGreens.has(record.pr) && this.healthDeclinedGreens.size < this.queueCap()) {
                this.healthDeclinedGreens.set(record.pr, { record, leaseHolder: retained.leaseHolder,
                  leaseEpoch: retained.leaseEpoch, ...(changed || retained.idleOnly ? { idleOnly: true as const } : {}) });
              }
              return { acted: false, reason: paused ? 'retained-operator-held' : 'main-check-changed' };
            }
          }
        }
        // An ordinary handoff can start before a stack is admitted and finish preparing after it.
        if (this.stackDependencyBlocks(record.pr, record.headSha)) return { acted: false, reason: 'stack-dependency-held' };
        return fn(record, { baseIsCurrentMain, currentMainHead: stackedCandidate?.expectedBaseSha ?? currentBaseProof?.expectedBaseSha ?? currentMainHead,
          ...(currentBaseProof ? { expectedBaseSha: currentBaseProof.expectedBaseSha } : {}),
          ...(stackedCandidate ? { stackedTreeProof: { expectedBaseSha: stackedCandidate.expectedBaseSha,
            testedBaseSha: stackedCandidate.recordBaseSha, testedTree: stackedCandidate.testedTree,
            prospectiveTree: stackedCandidate.releaseBridge?.prospectiveTree ?? stackedCandidate.testedTree, potentialMergeCommitSha: stackedCandidate.potentialMergeCommitSha } } : {}) });
      })
      .then(
        (r) => finish(r && typeof r.reason === 'string' ? r.reason : 'unknown', r?.acted === true, r?.detail),
        () => finish('error:handoff', false, 'unclassified-read-error'),
      );
  }

  private recoveryWake = false;

  private retainedSuperseded(record: LocalVerifyRecord): boolean {
    const held = this.operator.get(record.pr)?.hold;
    return !!(held?.entry || held?.waiter || held?.wanted || this.waiting.get(record.pr))
      || this.queue.some(q => q.pr === record.pr)
      || [...this.index.values()].some(r => r.pr === record.pr && r !== record
        && Date.parse(r.finishedAt) > Date.parse(record.finishedAt));
  }

  /** A PR run would lose its base. A routine main check keeps verifying its own
   * immutable head, and ordinary main observation still owes the successor. */
  private canShareMainCheck(record: LocalVerifyRecord, flight: InFlight): boolean {
    const e = flight.entry;
    const start = this.localMainRunLease;
    const lease = this.leaseState();
    return this.inFlight === flight && !this.secondFlight && !this.starting && !this.dispatching
      && !this.stopped && !this.restoring && !this.blockedBy && !this.verifierHold && !this.cfg.peerOnly
      && !this.reapingSlots && !this.peerRecoveryBlocked && !this.peerRuns().length
      && !this.repairingBase.size && !this.mainFailure
      && !this.queue.some(q => q.remote || q.pr === record.pr || q.mainFailureFiles)
      && !flight.cancelled && !flight.exitObserved && !flight.settled && !flight.replacement
      && e.kind === 'main' && !e.explicitRerun && !e.mainFailureFiles && !e.peerAttempt
      && record.baseRefName === 'main' && record.baseSha === this.mainObs.head
      && e.headSha === record.baseSha && e.baseSha === record.baseSha
      && !!start && start.generation === this.mainCreditGeneration && lease.holds
      && start.epoch === lease.epoch && start.holder === lease.holder;
  }

  private reofferHealthDeclinedGreen(): void {
    if (this.healthDeclinedGreens.size === 0 || this.stopped || this.restoring || this.cfg.peerOnly
      || this.blockedBy || this.verifierHold || this.mergeHold || !this.mergeHandoff || !this.mergeLineOn()
      || !this.health.isHealthy() || this.health.snapshot().redHead !== null
      || this.secondFlight || this.starting || this.dispatching || this.repairingBase.size
      || this.queue.some((entry) => entry.remote)) return;
    const alongside = this.inFlight;
    const lease = this.leaseState();
    if (!lease.holds) return;
    for (const [pr, waiting] of this.healthDeclinedGreens) {
      if (this.operatorHeld(pr)) continue;
      if (this.retainedSuperseded(waiting.record)) {
        this.healthDeclinedGreens.delete(pr);
        continue;
      }
      if (alongside && (waiting.idleOnly || !this.canShareMainCheck(waiting.record, alongside)
        || lease.epoch !== waiting.leaseEpoch || lease.holder !== waiting.leaseHolder)) continue;
      this.healthDeclinedGreens.delete(pr);
      const { record } = waiting;
      if ((lease.epoch ?? null) !== waiting.leaseEpoch || (lease.holder ?? null) !== waiting.leaseHolder) {
        this.requestFreshStaleBase(record, this.mainObs.head);
        return;
      }
      this.audit({ event: 'merge-handoff-main-healthy-reoffer', pr, headSha: record.headSha, testedBase: record.baseSha,
        ...(alongside ? { alongsideMain: alongside.entry.headSha } : {}) });
      this.offerMerge(record, true, { flight: alongside, idleOnly: waiting.idleOnly,
        leaseEpoch: waiting.leaseEpoch, leaseHolder: waiting.leaseHolder });
      return;
    }
  }

  /**
   * Keep a current-main green whose hand-off failed on a read before any merge attempt, for ONE
   * retry woken by the next successful status reconciliation of its head. The per-head transient
   * budget is shared with the CI-context retry: a head that already used it is not kept (the
   * ordinary watcher can still find it). Never requests a new verification.
   */
  private handoffRetriesSpent(key: string): number { return this.transientHandoffRetried.get(key) ?? 0; }

  /** Spends one re-offer for this PR/head and returns its number (1..budgetPerHead). */
  private spendHandoffRetry(key: string): number {
    const n = this.handoffRetriesSpent(key) + 1;
    this.transientHandoffRetried.set(key, n);
    return n;
  }

  private armHandoffReadRetry(record: LocalVerifyRecord, expectedBaseSha: string, reason: string,
    requireCurrentBase: boolean, handoffStartedAt: number): void {
    const key = `${record.pr}:${record.headSha}`;
    if (this.handoffRetriesSpent(key) >= HANDOFF_READ_RETRY.budgetPerHead) {
      this.handoffReadRetry.noteExhausted(record.pr, record.headSha, reason);
      this.audit({ event: 'merge-handoff-retry-exhausted', pr: record.pr, headSha: record.headSha, reason, attempts: this.handoffRetriesSpent(key), ...LEFT_FOR_WATCHER });
      return;
    }
    const lease = this.leaseState();
    if (this.stopped || this.cfg.peerOnly || !lease.holds) {
      this.audit({ event: 'merge-handoff-read-retry-not-armed', pr: record.pr, headSha: record.headSha, reason,
        why: this.stopped ? 'stopping' : this.cfg.peerOnly ? 'peer-only' : 'lease-not-held' });
      return;
    }
    // Arming spends the budget now: an entry that later expires, is evicted or is invalidated has
    // still used it, so nothing ever turns an ended entry into a second, unbudgeted attempt.
    const attempt = this.spendHandoffRetry(key);
    const p = this.handoffReadRetry.arm({ key, pr: record.pr, headSha: record.headSha, record, reason, expectedBaseSha,
      requireCurrentBase, handoffStartedAt, leaseEpoch: lease.epoch ?? null, leaseHolder: lease.holder ?? null });
    this.audit({ event: 'merge-handoff-retry-scheduled', pr: record.pr, headSha: record.headSha, reason, attempt, maxAttempts: HANDOFF_READ_RETRY.budgetPerHead,
      waitFor: 'status-reconciled', expectedBaseSha, expiresAt: new Date(p.expiresAt).toISOString(), budgetSpent: true,
      sinceHandoffMs: p.armedAt - handoffStartedAt });
  }

  /**
   * The status loop finished a successful reconciliation of `headSha` with GitHub's settings
   * readable, no local-floor hold, and a success status for the head. `passStartedAt` is when
   * that pass's reads began: only a green kept before then is woken (a pass that read before
   * the failure proves nothing). Level-triggered: every such pass wakes it, so a recovery that
   * raced the failure waits one pass at most. No-op when nothing is kept. `settingsReadableAgainAt`
   * (when GitHub's settings read last worked again after failing, or null) is record only: the
   * ready line reports the time from it to the re-offer.
   */
  onStatusReconciled(headSha: string, passStartedAt: number, settingsReadableAgainAt: number | null = null): void {
    if (this.handoffReadRetry.size === 0) return;
    for (const p of this.handoffReadRetry.due(headSha, passStartedAt)) this.fireHandoffReadRetry(p, settingsReadableAgainAt);
  }

  private fireHandoffReadRetry(p: PendingHandoffReadRetry<LocalVerifyRecord>, settingsReadableAgainAt: number | null = null): void {
    const record = p.record;
    const lease = this.leaseState();
    // Invalidated: the kept green can no longer be the one this machine hands off.
    const invalid = this.stopped ? 'stopping'
      : !lease.holds || (lease.epoch ?? null) !== p.leaseEpoch || (lease.holder ?? null) !== p.leaseHolder ? 'lease-changed'
        : this.getRecord(record.pr, record.headSha, record.baseRefName) !== record
          || [...this.index.values()].some((r) => r.pr === record.pr && r !== record && Date.parse(r.finishedAt) > Date.parse(record.finishedAt)) ? 'superseded'
          : record.verifierVersion !== this.cfg.verifierVersion || record.policyHash !== this.policyHash ? 'record-no-longer-valid'
            : null;
    if (invalid) { this.handoffReadRetry.invalidate(p, invalid); return; }
    // Deferred: a normal gate is closed right now; the next successful pass wakes it again.
    const defer = this.restoring ? 'restoring'
      : !this.mergeHandoff || !this.mergeLineOn() ? 'merge-line-off'
        : this.mergeHold ? 'hold-active'
          : this.blockedBy || this.verifierHold ? 'queue-held'
            : !this.health.isHealthy() || this.health.snapshot().redHead !== null ? 'main-not-healthy'
              : this.operatorHeld(record.pr) ? 'operator-held'
                : null;
    // A verify running, starting or being dispatched is NOT a reason to wait: the ordinary hand-off
    // (offerMerge on complete()) runs beside a running check too, and the merge hold it opens is what
    // keeps the next start behind the merge. The running check is never cancelled or delayed by this.
    if (defer) {
      if (p.lastDeferReason !== defer) {
        p.lastDeferReason = defer;
        this.audit({ event: 'merge-handoff-read-retry-deferred', pr: record.pr, headSha: record.headSha, reason: p.reason, why: defer });
      }
      return;
    }
    if (!this.handoffReadRetry.take(p)) return; // another wake already took it
    const now = this.now();
    // Record only (14 Dec, #4707: ready 221 s after the settings read worked again): the time from
    // GitHub's settings read working again, when that happened during this hand-off, to this re-offer.
    const readOkAgain = settingsReadableAgainAt !== null && settingsReadableAgainAt >= p.handoffStartedAt && settingsReadableAgainAt <= now
      ? { sinceSettingsReadableMs: now - settingsReadableAgainAt } : {};
    this.audit({ event: 'merge-handoff-retry-ready', pr: record.pr, headSha: record.headSha, reason: p.reason,
      trigger: 'status-reconciled', waitedMs: now - p.armedAt, sinceHandoffMs: now - p.handoffStartedAt, ...readOkAgain });
    this.offerMerge(record, p.requireCurrentBase);
  }

  /** Re-offer the next stranded green (one hold at a time), only while main is healthy and it is still its PR's latest record. */
  /**
   * Keep a green whose hand-off ended without a merge or a definite refusal, and offer it again
   * after `delayMs`, spending one slot of its per-head budget now. When the timer fires the green
   * is re-offered only if it is still the kept one and main is healthy; otherwise it waits for a
   * green main as a stranded green does. The re-offer runs the normal hand-off (reofferStranded).
   */
  private scheduleTimedReoffer(record: LocalVerifyRecord, reason: string, delayMs: number, setTimer: (f: () => void, ms: number) => void): void {
    const retryKey = `${record.pr}:${record.headSha}`;
    const attempt = this.spendHandoffRetry(retryKey);
    this.strandedGreens.set(record.pr, record);
    this.audit({ event: 'merge-handoff-retry-scheduled', pr: record.pr, headSha: record.headSha, reason, delayMs, attempt, maxAttempts: HANDOFF_READ_RETRY.budgetPerHead });
    setTimer(() => {
      if (this.strandedGreens.get(record.pr) !== record) return;
      this.transientHandoffReady.add(retryKey);
      if (!this.health.isHealthy()) {
        this.audit({ event: 'merge-handoff-retry-waiting-main-green', pr: record.pr, headSha: record.headSha, reason });
        return;
      }
      this.strandedGreens.delete(record.pr);
      this.transientHandoffReady.delete(retryKey);
      this.strandedRetry.push(record);
      this.audit({ event: 'merge-handoff-retry-ready', pr: record.pr, headSha: record.headSha, reason });
      this.reofferStranded();
    }, delayMs);
  }

  private reofferStranded(): void {
    while (this.strandedRetry.length > 0 && this.mergeHold === null && this.health.isHealthy()) {
      const rec = this.strandedRetry.shift()!;
      const newer = [...this.index.values()].some((r) => r.pr === rec.pr && r !== rec && Date.parse(r.finishedAt) > Date.parse(rec.finishedAt));
      if (newer) { this.audit({ event: 'merge-handoff-reoffer-skipped', pr: rec.pr, headSha: rec.headSha, reason: 'superseded' }); continue; }
      this.audit({ event: 'merge-handoff-reoffer', pr: rec.pr, headSha: rec.headSha });
      this.offerMerge(rec);
      return;
    }
  }

  private start(entry: QueueEntry): void {
    if (entry.kind !== 'main' && !entry.peerAttempt && this.changeCausedBlock(entry.pr, entry.headSha)) {
      this.audit({ event: 'dequeued', pr: entry.pr, reason: 'change-caused-failure', headSha: entry.headSha });
      this.persistQueue();
      return;
    }
    if (!entry.stack && !entry.peerAttempt && this.stackDependencyBlocks(entry.pr, entry.headSha)) {
      this.oweStackFallback(entry.pr, entry.headSha, 'stack-dependency-held');
      this.persistQueue();
      return;
    }
    const memHeld = this.memoryHeld.get(this.cfg.machineId);
    if (memHeld && this.now() - memHeld.since >= MEMORY_CARE.selfHoldMaxMs) {
      memHeld.since = this.now(); // the one start a long memory hold allows per window
      this.audit({ event: 'memory-hold-window-start', machineId: this.cfg.machineId, pr: entry.pr, reason: memHeld.reason });
    }
    const replay = entry.kind === 'main' || entry.peerAttempt ? null : this.preflightReplays?.get(replayKey({ repo: this.cfg.repo, ...entry, policyHash: this.policyHash }));
    if (replay && (replay.state === 'pending' || replay.state === 'retryable-error')) {
      try {
        this.preflightReplays?.admitted(replay.key, this.now());
        entry.preflightReplay = true;
      } catch (e) {
        this.queue.unshift(entry);
        this.audit({ event: 'preflight-replay-start-persist-failed', pr: entry.pr, detail: String(e) });
        return;
      }
    }
    const token = crypto.randomBytes(16).toString('hex');
    const local=this.localPreparation?.entry===entry ? this.localPreparation : undefined;
    if (this.pairs.localHelper && entry.stack?.train && !entry.peerAttempt && !local) {
      this.unstackEntry(entry,'local-helper-not-prepared');
      return;
    }
    const managesRetryHistory = !entry.peerAttempt && !this.cfg.peerOnly;
    if (managesRetryHistory && !this.beginEqualTreeRetryHistoryAttempt(token)) {
      entry.notBefore = this.now() + 60_000;
      this.queue.unshift(entry);
      this.persistQueue();
      const retryTimer = this.seams.setTimer ?? ((fn: () => void, ms: number) => { const timer = setTimeout(fn, ms); timer.unref?.(); });
      retryTimer(() => this.pump(), 60_000);
      return;
    }
    fs.mkdirSync(this.runsDir, { recursive: true });
    this.sweepRunLogs();
    const inputPath = path.join(this.runsDir, `${token}.input.json`);
    const resultPath = path.join(this.runsDir, `${token}.result.json`);
    const logFile = path.join(this.runsDir, `${token}.log`);
    if (entry.mainFailureFiles && (entry.kind !== 'main' || entry.peerAttempt || this.mainBaselineRequired()
      || !this.health.isHealthy() || this.health.snapshot().lastGreenHead !== entry.headSha)) {
      delete entry.mainFailureFiles;
      this.voidMainCreditReceiptForMustRun(entry.headSha);
    }
    const input: VerifyRunInput = {
      ...(entry.mainFailureFiles ? { mainFailureFiles: entry.mainFailureFiles } : {}),
      repo: this.cfg.repo, pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha, baseRefName: entry.baseRefName,
      // Stacked start: baseSha is the pinned base PR head; the flags and the independent review are judged on main→head.
      ...(entry.kind !== 'main' && entry.stack ? { stackReviewBaseSha: entry.stack.observedMainSha, ...(entry.stack.train ? { train: entry.stack.train } : {}) } : {}),
      agentHome: this.cfg.agentHome, remoteUrl: this.cfg.remoteUrl, nodeVersion: this.cfg.nodeVersion,
      machineId: this.cfg.machineId, verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
      protectedList: this.cfg.protectedList, extraHarnessGlobs: this.cfg.extraHarnessGlobs, baseEnv: this.cfg.baseEnv,
      // PR verifies: an isolation re-run needs this machine's last green main record.
      ...(entry.kind === 'main' ? {} : { isolation: this.childIsolation(entry) }),
      namedFlakeRetry: this.namedFlakeRetryInput(),
      // CMT-2085 D1, peer side: a scaled PR attempt runs under the scaled limits (never a main verify: the parser refused it).
      ...(entry.kind !== 'main' && entry.peerDeadlineScale !== undefined && isValidDeadlineScale(entry.peerDeadlineScale)
        ? { deadlines: scaledPeerLimits(entry.peerDeadlineScale).deadlines, deadlineScale: entry.peerDeadlineScale } : {}),
      // PR verifies: stop the other lanes once one lane has a failure its re-run did not clear.
      ...(entry.kind !== 'main' && this.failFastOn() ? { failFast: true } : {}),
      ...(entry.kind !== 'main' ? { preflightMode: replay || entry.preflightBypassRetry ? 'off' as const : this.preflightMode() } : {}),
      // Tests-and-documents short run: PR verifies only; the child decides whether the change qualifies.
      ...(entry.kind !== 'main' && !local && !entry.peerConfirmationFull && this.shortRunOn() ? { shortRun: 'on' as const } : {}),
      ...(entry.kind !== 'main' ? { preflightRediscoverable: entry.preflightRediscoverable === true } : {}),
      // Rule tests first: PR verifies only, never on a replay or a bypass retry (both are the authoritative full run).
      ...(() => { const m = entry.kind === 'main' || replay || entry.ruleTestsBypassRetry ? 'off' : this.ruleTestsFirstMode(); return m !== 'off' ? { ruleTestsFirst: m } : {}; })(),
      ...(() => { const ls = entry.smallPeerTrial ? { unitWorkers: entry.smallPeerTrial.unitWorkers, integration: 1, e2e: 1 } : this.laneShards(); return ls ? { laneShards: ls } : {}; })(),
      ...(entry.kind === 'main' ? { kind: 'main' as const } : {}),
      // Borrowed helpers' baseline results: a `main` verify reports its per-file counts only when someone keeps them
      // (a peer run: the coordinator asked; a local run: a helper is configured here or on a peer). Absent otherwise.
      ...(entry.kind === 'main' && (entry.peerAttempt ? entry.peerFileCounts === true : this.borrowedCall('wants-file-counts', (b) => b.wantsMainFileCounts(), false)) ? { fileCounts: true as const } : {}),
      // A peer run answers one coordinator attempt: the record carries it (spec local-verify-capacity.md Part D).
      ...(local ? {attempt:{id:token,coordinatorMachineId:this.cfg.machineId,leaseEpoch:local.permission.leaseEpoch}}
        : entry.peerAttempt ? { attempt: entry.peerAttempt } : {}),
      ...(entry.peerSlotId !== undefined && entry.peerAttempt ? { slotId: entry.peerSlotId, attemptId: entry.peerAttempt.id } : {}),
      // PR verifies with the setting on or alternate here: the first parts' inputs. Off ⇒ nothing is added.
      ...(local ? {} : this.firstPartInput(entry)),
      // A verify of a waiting change with a borrowed helper configured here: how its child reaches the helper. Absent otherwise.
      ...(() => {
        if (local || entry.kind === 'main') return {};
        const b = this.borrowedCall('child-input', (x) => x.childInput(token), null);
        return b ? { borrowed: b } : {};
      })(),
    };
    let localRow:PairReservation|null=null;
    if (local && entry.stack?.train) {
      const stack=entry.stack;
      localRow=this.pairs.reserve(local.permission,entry.stack.train,local.parent,{
        kind:'local',state:'sending',attemptId:token,machineId:this.cfg.machineId,
        requestDigest:localDigest(input),sentAt:this.now(),leaseEpoch:local.permission.leaseEpoch,
        dispatched:{pr:entry.pr,headSha:entry.headSha,baseSha:entry.baseSha,baseRefName:'main',
          policyHash:this.policyHash,verifierVersion:this.cfg.verifierVersion,
          stackPin:{basePr:stack.basePr,baseHeadSha:stack.baseHeadSha,headSha:entry.headSha,
            observedMainSha:stack.observedMainSha,train:stack.train}},
      });
      if (!localRow) { this.unstackEntry(entry,'local-reservation-refused'); return; }
    }
    if (localRow) {
      try {
        fs.writeFileSync(inputPath,JSON.stringify(input),{flag:'wx',mode:0o600});
        this.syncHelperStart(inputPath);
      } catch {
        this.pairs.arm(localRow,undefined);
        this.unstackEntry(entry,'local-request-unwritable');
        return;
      }
    } else fs.writeFileSync(inputPath, JSON.stringify(input), { mode: 0o600 });

    // Phase 1: durable intent BEFORE the spawn.
    const intent: InFlightIntent = {
      ...(entry.peerSlotId !== undefined && entry.peerAttempt ? { slotId: entry.peerSlotId, attemptId: entry.peerAttempt.id } : {}),
      pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha, baseRefName: entry.baseRefName,
      attemptToken: token, startedAt: this.now(), pid: null, pgid: null,
    };
    if (localRow) {
      try { this.writeInFlight(intent); this.syncHelperStart(this.inFlightPath); }
      catch {
        this.pairs.arm(localRow,undefined);
        this.unstackEntry(entry,'local-intent-unwritable');
        return;
      }
    } else this.writeInFlight(intent);
    entry.attempts++;
    delete entry.resumeFirst; // it has its turn now

    // Spend priority at launch attempt. A spawn failure leaves the baseline due but
    // cannot repeatedly jump ahead of ready PRs.
    if (entry.kind === 'main' && !entry.peerAttempt && this.fairShareState().localBaselineOverdue) {
      this.baselinePriorityUsed = true;
    }
    const childArgs = [this.cfg.mainEntry, '--input', inputPath, '--result', resultPath, '--attempt-token', token];
    const useNice = this.cfg.nice ?? true;
    let handle: ChildHandle;
    try {
      const runArgs = {
        command: useNice ? 'nice' : this.cfg.nodePath,
        args: useNice ? ['-n', '10', this.cfg.nodePath, ...childArgs] : childArgs,
        env: this.cfg.baseEnv, logFile,
      };
      if (entry.peerSlotId !== undefined) {
        const lease = this.leaseState();
        if (this.stopped || this.peerDraining() || !this.peerRoleOn() || this.notePause()
          || (this.leaseView && (lease.holds || lease.holder !== entry.peerAttempt?.coordinatorMachineId || lease.epoch !== entry.peerAttempt?.leaseEpoch))
          || performance.now() - (this.slotSamples.get(entry)?.start ?? -Infinity) > 2000
          || this.peerSlotBusy(entry.peerSlotId, entry.peerAttempt?.id)) throw new Error('peer slot no longer available');
      }
      if (local) {
        const current=localRow && this.trainLeaseMatches(localRow.plan) && this.now()>=local.checked
          && this.now()-local.checked<STACK_PIN_CHECK_FRESH_MS && this.localOpening(local.permission,entry)
          && this.queue.some(q=>q.remote===local.parent) && !this.operatorHeld(entry.pr)
          && !this.operator.frontOrder(entry.pr) && !this.queue.some(q=>this.operator.frontOrder(q.pr));
        if (!localRow || !this.pairs.arm(localRow,current?local.permission:undefined)) {
          this.clearInFlight();
          this.unstackEntry(entry,'local-arm-refused');
          return;
        }
      }
      const trial = entry.smallPeerTrial;
      handle = trial && entry.peerAttempt
        ? spawnSmallPeerSupervisor({ ...runArgs, stateDir: this.cfg.stateDir, attemptId: entry.peerAttempt.id, policy: trial },
            () => this.trialPolicyCurrent(trial) && this.peerRoleOn() && !this.stopped)
        : this.seams.spawnRun(runArgs);
      this.observeStart(entry, 'local', token, intent.startedAt);
    } catch (e) {
      if (localRow) {
        this.blockedBy=intent;
        this.pairs.event(localRow,'reconciliation-needed',localRow.child,'local-spawn-uncertain');
        return;
      }
      if (entry.peerSlotId !== undefined && e instanceof LaunchdNoFallbackError) {
        // launchd could not confirm bootout. There may be a child with no known PID.
        this.blockedBy = intent;
        this.peerRecoveryBlocked = true;
        this.audit({ event: 'peer-spawn-unconfirmed', slotId: entry.peerSlotId, attemptId: entry.peerAttempt?.id });
        return;
      }
      this.clearInFlight(entry.peerSlotId);
      if (entry.preflightReplay && replay) {
        try { this.preflightReplays?.finished(replay.key, this.now(), 'error'); }
        catch (persistError) { this.audit({ event: 'preflight-replay-finish-persist-failed', pr: entry.pr, detail: String(persistError) }); }
      }
      if (entry.peerAttempt) {
        // A peer attempt never touches this machine's own index or queue: the coordinator gets an error record.
        this.audit({ event: 'spawn-failed', pr: entry.pr, detail: e instanceof Error ? e.message : String(e), peerAttempt: entry.peerAttempt.id });
        this.finishPeerAttempt({ entry, cancelled: false, runInput: input, token }, { kind: 'crash' });
        return;
      }
      if (entry.stack) {
        // Stacked: no ordinary error record for the dependent at the base head; ordinary verify instead.
        this.audit({ event: 'spawn-failed', pr: entry.pr, detail: e instanceof Error ? e.message : String(e), stacked: true });
        this.stackNonGreen(entry, 'stacked-spawn-failed');
        this.pump();
        return;
      }
      if (entry.mainFailureFiles) {
        this.persistEqualTreeRetryHistory(true, token);
        this.finishMainFocus(entry, 'inconclusive');
        return;
      }
      const failed = this.syntheticError(entry, 'spawn');
      if (input.firstPartEvidence) failed.firstPart = input.firstPartEvidence;
      this.complete(failed, 'run', null, undefined, undefined, entry.firstObservedAt);
      this.noteFirstPart({ runInput: input, token }, { kind: 'record', record: failed });
      this.audit({ event: 'spawn-failed', pr: entry.pr, detail: e instanceof Error ? e.message : String(e) });
      if (!entry.preflightReplay) this.handleErrorRetry(entry);
      this.persistEqualTreeRetryHistory(true, token);
      this.pump();
      return;
    }
    // Phase 2: patch pid/pgid (detached: the child's pid IS its pgid).
    intent.pid = handle.pid;
    intent.pgid = handle.pid;
    // A `main` run covers every merge up to its start only if it starts on main's head as observed
    // then. A run of an older head (it waited in the queue, an error retry, the re-run after a first
    // failure) leaves a newer merge uncovered, so its green must not move the unverified clock.
    if (entry.kind === 'main' && !entry.peerAttempt) {
      const lease = this.leaseState();
      this.localMainRunLease = { generation: this.mainCreditGeneration, epoch: lease.epoch, holder: lease.holder };
      if (!entry.mainFailureFiles && !entry.peerAttempt) this.localFullMainParent = entry.headSha;
      const cur = this.mainObs.head;
      this.mainRunOnCurrentHead = cur !== null && (entry.headSha === cur || this.releaseAlias.get(cur) === entry.headSha) ? entry.headSha : null;
    }
    const mine: InFlight = { entry, token, ...(entry.smallPeerTrial ? { trialHandle: handle, trialExpiresAt: performance.now() + 10_000 } : {}), pgid: handle.pid, inputPath, resultPath, cancelled: false, startedAt: intent.startedAt,
      preflightAllowanceMs: runInputAllowanceMs(input),
      runInput: input };
    if (entry.peerSlotId === 1) this.secondFlight = mine;
    else this.inFlight = mine;
    if (entry.kind === 'main' && !entry.peerAttempt && entry.headSha === this.stalledConfirmation) {
      this.stalledConfirmation = null;
      try { this.seams.clearSignal?.(`local-verify:main-confirmation-stalled:${entry.headSha}`, 'The confirmation started again.'); }
      catch { /* @silent-fallback-ok: an attention sink error cannot interrupt a running check */ }
    }
    handle.exited.then((x) => {
      mine.trialCleanupDone = !!entry.smallPeerTrial;
      this.onExit(mine, x, true);
    }, () => {
      if (entry.smallPeerTrial) {
        this.audit({ event: 'small-peer-cleanup-unproven', pr: entry.pr, attemptId: entry.peerAttempt?.id });
        mine.cancelled = true; // Keep the in-flight slot until startup reconciliation proves cleanup.
      } else this.onExit(mine, { status: null, signal: null });
    });
    this.writeInFlight(intent);
    if (localRow) {
      try { this.syncHelperStart(this.inFlightPath); }
      catch { this.pairs.event(localRow,'reconciliation-needed',localRow.child,'local-pid-sync-uncertain'); }
      this.watchLocalExpiry(localRow);
    }
    this.publishSuitePriority(true);
    this.persistQueue();
    this.audit({ event: 'started', pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha, pgid: handle.pid, attempt: entry.attempts,
      ...(entry.firstRefusedAt !== undefined ? { firstRefusedAt: entry.firstRefusedAt } : {}) });
    if (entry.kind === 'main' && !entry.peerAttempt) this.notifyMainRunObserver('start', { headSha: entry.headSha, runToken: token, startedAt: intent.startedAt });
    // The server's own record of this verify for the borrowed-helper side (the loopback proxy reads the commits from it, never from the child).
    this.borrowedCall('verify-start', (b) => b.onVerifyStart({ token, kind: entry.kind === 'main' ? 'main' : 'waiting', pr: entry.pr, baseSha: entry.baseSha, headSha: entry.headSha, startedAt: intent.startedAt }), undefined);
    mine.borrowedHelper = this.borrowedCall('helper-for', (b) => b.helperFor(token), null);
    // Queue controls, the harm detector: a start of a change that is held at that moment. The start
    // check and the dispatch check make this impossible; the row exists so the review can count zero.
    if (entry.kind !== 'main' && !entry.peerAttempt && this.operatorHeld(entry.pr)) this.audit({ event: 'operator-held-started', pr: entry.pr, headSha: entry.headSha });
  }

  /**
   * The isolation block a run child gets. A local run builds it now, so a queued entry takes the
   * switch and the list as they are at its start. A peer run uses the coordinator's block, and
   * applies the import-related rule only when the block enables it AND this machine's own switch
   * is on; otherwise the rule is passed off with an empty list. A block without the switch field
   * (an older shape) is passed through as it came.
   */
  private childIsolation(entry: QueueEntry): IsolationInput {
    const sent = entry.peerIsolation;
    if (!sent) return this.isolationInput();
    if (!('importRelatedRerun' in sent)) return sent;
    const on = sent.importRelatedRerun === true && this.importRelatedRerunOn();
    return { allowed: sent.allowed, notCleanOnGreenMain: sent.notCleanOnGreenMain, importRelatedRerun: on, flakyOnMain: on ? sent.flakyOnMain ?? [] : [] };
  }

  /**
   * Run logs are kept 30 days (the full-output pointers on the audit lines rest on them), then
   * removed: at most once an hour, when a run starts. Only `<token>.log` files in the runs folder.
   */
  private sweepRunLogs(): void {
    const now = this.now();
    if (now - this.runLogsSweptAt < 60 * 60_000) return;
    this.runLogsSweptAt = now;
    const trace = studioTraceBegin('run-log-sweep');
    let failed = false;
    let removed = 0;
    try {
      for (const name of fs.readdirSync(this.runsDir)) {
        if (!/^[0-9a-f]{16,64}\.log$/.test(name)) continue;
        const file = path.join(this.runsDir, name);
        if (now - fs.statSync(file).mtimeMs <= IMPORT_RELATED_RERUN.runLogKeepMs) continue;
        SafeFsExecutor.safeRmSync(file, { force: true, operation: 'local-verify:run-log-retention' });
        removed++;
      }
    } catch (e) {
      failed = true;
      this.audit({ event: 'run-logs-sweep-failed', detail: e instanceof Error ? e.message : String(e) });
    } finally {
      studioTraceEnd(trace, failed ? 'error' : 'ok');
    }
    if (removed > 0) this.audit({ event: 'run-logs-swept', removed, keepDays: IMPORT_RELATED_RERUN.runLogKeepMs / (24 * 60 * 60_000) });
  }

  // ---- a PR run whose base moved, and the operator's cancel (docs/specs/local-verify-stale-run-retire.md) ----

  /** (attempt token, main head) pairs being checked, so a repeated observation never starts a second check. */
  private staleRetireChecks = new Set<string>();
  /** Release-only proofs already given to the in-flight attempt, keyed by attempt token, tested base and main.
   * A later failed object read must not turn the same certified release into a code change (#4751, 18 Dec). */
  private staleReleaseProven = new Map<string, { digest: string; mainTree: string | undefined }>();

  /**
   * Protected main moved while a local PR run is going. The run is retired only when its tested
   * base TREE differs from the new main's tree: the same rule the merge hand-off applies, which
   * would refuse its green anyway. Equal or unreadable trees keep it running. Every async read is
   * followed by a check of the exact run, live main and the continuous lease.
   */
  private considerStaleRetire(newMain: string): void {
    const f = this.inFlight;
    if (!f || f.cancelled || f.settled || f.replacement || this.stopped || this.cfg.peerOnly || !this.seams.commitInfo) return;
    if (retireExclusion(f.entry, { trial: !!f.trialHandle, newMain }) !== null) return;
    const lease = this.leaseState();
    if (!lease.holds) return;
    const key = `${f.token}:${newMain}`;
    if (this.staleRetireChecks.has(key)) return;
    this.staleRetireChecks.add(key);
    const testedBase = f.entry.baseSha;
    const ref = attemptRef(f.token);
    const still = (): boolean => {
      const live = this.leaseState();
      return this.inFlight === f && !f.cancelled && !f.settled && !f.replacement && !this.stopped
        && this.mainObs.head === newMain && f.entry.baseSha === testedBase
        && live.holds && live.epoch === lease.epoch && live.holder === lease.holder;
    };
    const keep = (reason: string, extra: Record<string, unknown> = {}) =>
      this.audit({ event: 'stale-base-kept', pr: f.entry.pr, headSha: f.entry.headSha, testedBaseSha: testedBase, mainSha: newMain, attemptRef: ref, reason, ...extra });
    const commitInfo = this.seams.commitInfo.bind(this.seams);
    const work = Promise.all([
      commitInfo(testedBase).catch(() => null), // @silent-fallback-ok: an unreadable tree keeps the run (audited below)
      commitInfo(newMain).catch(() => null), // @silent-fallback-ok: an unreadable tree keeps the run (audited below)
    ]).then(([tested, main]) => {
      if (!still()) return; // a newer observation, the run's own exit, a cancel or a lease change decides instead
      const proofKey = `${f.token}:${testedBase}:${newMain}`;
      if (main?.releaseDelta && releaseCollapsesInto(main, new Set([testedBase])) === testedBase) {
        for (const k of this.staleReleaseProven.keys()) if (!k.startsWith(`${f.token}:`)) this.staleReleaseProven.delete(k);
        this.staleReleaseProven.set(proofKey, { digest: main.releaseDelta, mainTree: main.tree });
        keep('release-only');
        return;
      }
      // The same attempt and SHA pair was proved release-only before; this read lost the proof but the
      // landed tree is unchanged. Keep the earlier verdict instead of retiring a run the release never touched.
      const earlier = this.staleReleaseProven.get(proofKey);
      if (earlier && main?.tree !== undefined && main.tree === earlier.mainTree) {
        keep('release-only-proven-earlier', { releaseDelta: earlier.digest });
        return;
      }
      const verdict = treeVerdict(tested?.tree, main?.tree);
      if (verdict !== 'differs') { keep(verdict === 'equal' ? 'base-tree-equal' : 'base-tree-unreadable'); return; }
      if (this.operatorHeld(f.entry.pr)) { keep('operator-held'); return; }
      // A result already on disk is a finished run: the merge hand-off's own base check decides it.
      if (this.readResult(f.resultPath)) { keep('result-on-disk'); return; }
      this.retireStaleRun(f, newMain, { testedBaseTree: tested!.tree!, mainTree: main!.tree! });
    }).catch((e) => {
      this.audit({ event: 'stale-base-check-error', pr: f.entry.pr, attemptRef: ref, detail: String(e).slice(0, 160) });
    }).finally(() => { this.staleRetireChecks.delete(key); });
    this.pendingMainWork.push(work);
    void work.finally(() => { const i = this.pendingMainWork.indexOf(work); if (i >= 0) this.pendingMainWork.splice(i, 1); });
  }

  /**
   * Persist one replacement entry, then signal the exact old child. The replacement keeps the
   * entry's age, priority, interruptions and backoff; its start is not counted as an attempt
   * (a moved main is not a failure) and its base is re-read by the normal pre-start refresh.
   * It is queued only when the old child's exit is handled (placeReplacement).
   */
  private retireStaleRun(f: InFlight, newMain: string, trees: { testedBaseTree: string; mainTree: string }): void {
    const e = f.entry;
    const replacement: QueueEntry = { ...e, id: crypto.randomBytes(6).toString('hex'), baseSha: newMain, baseResolvedAt: 0, attempts: Math.max(0, e.attempts - 1) };
    f.replacement = replacement;
    if (!this.persistQueue()) {
      // Without a durable replacement a crash would lose the PR's place: keep the run instead.
      delete f.replacement;
      this.persistQueue();
      this.audit({ event: 'stale-base-kept', pr: e.pr, headSha: e.headSha, testedBaseSha: e.baseSha, mainSha: newMain, attemptRef: attemptRef(f.token), reason: 'replacement-unpersisted' });
      return;
    }
    this.audit({ event: 'stale-base-retired', pr: e.pr, headSha: e.headSha, testedBaseSha: e.baseSha, mainSha: newMain, attemptRef: attemptRef(f.token), ...trees });
    this.cancelInFlight('main-moved');
  }

  /** The retired run's child has exited: its replacement takes the queue place (unless a newer head already did). */
  private placeReplacement(f: InFlight): void {
    const r = f.replacement;
    delete f.replacement;
    if (!r) return;
    if (this.queue.some((q) => q.pr === r.pr && q.kind !== 'main')) {
      this.audit({ event: 'stale-base-replacement-dropped', pr: r.pr, headSha: r.headSha, reason: 'already-queued' });
      this.persistQueue();
      return;
    }
    this.queue.unshift(r);
    this.audit({ event: 'stale-base-replacement-queued', pr: r.pr, headSha: r.headSha, firstQueuedAt: r.firstQueuedAt });
    this.sweepOperatorHeld(); // a hold placed meanwhile wins: the entry goes to held, not to a run
    this.persistQueue();
  }

  /**
   * One explicit full rerun of a recorded failure (POST /local-verify/queue/rerun-failure; spec
   * docs/specs/local-verify-recorded-failure-rerun.md). The admission session asks, naming the exact
   * head and failure and the two readers who judged it unrelated; the route's existing queue-control
   * authority authorizes it, and `by` and the readers are audit evidence, not proof of identity.
   * One spend per (repo, pr, head), durable before the entry exists. Never automatic.
   */
  async operatorRerunRecordedFailure(req: FailureRerunRequest): Promise<FailureRerunResult> {
    if (!this.queueControlsOn()) return { ok: false, code: 'disabled' };
    if (this.cfg.peerOnly) return { ok: false, code: 'peer-only' };
    if (this.stopped) return { ok: false, code: 'stopping' };
    const lease = this.leaseState();
    if (!lease.holds) return { ok: false, code: 'lease-lost' };
    const live = (): boolean => (this.inFlight !== null && !this.inFlight.cancelled && this.inFlight.entry.pr === req.pr && this.inFlight.entry.headSha === req.headSha)
      || (this.inFlight?.replacement?.pr === req.pr && this.inFlight.replacement.headSha === req.headSha)
      || this.queue.some((e) => e.pr === req.pr && e.headSha === req.headSha && e.kind !== 'main');
    const prior = this.failureRerunStore.get(this.cfg.repo, req.pr, req.headSha);
    if (prior) {
      // A repeat: the admission it already has, or spent. A spend that never reached the queue is placed again below.
      if (prior.result || prior.failureRef !== req.failureRef) return { ok: false, code: 'rerun-spent', admission: prior };
      if (live()) return { ok: true, status: 'already-admitted', pr: req.pr, headSha: req.headSha, failureRef: prior.failureRef, admission: prior };
    }
    let spent: FailureRerunRecord | null = null;
    const r = await this.request(req.pr, {
      explicit: true,
      failureRerun: {
        headSha: req.headSha, failureRef: req.failureRef, lease: { epoch: lease.epoch, holder: lease.holder },
        spend: (failure) => {
          const rec: FailureRerunRecord = {
            repo: this.cfg.repo, pr: req.pr, headSha: req.headSha, baseRefName: failure.baseRefName, failureRef: req.failureRef,
            failure: { baseSha: failure.baseSha, startedAt: failure.startedAt, finishedAt: failure.finishedAt, ...(failure.failedFiles ? { failedFiles: failure.failedFiles.slice(0, 20) } : {}) },
            by: req.by, reason: req.reason, readers: req.readers.map((x) => ({ ...x })),
            admittedAt: new Date(this.now()).toISOString(), counts: 'first-pass-rerun',
          };
          spent = this.failureRerunStore.spend(rec) ? rec : null;
          return spent;
        },
      },
    });
    const admission = this.failureRerunStore.get(this.cfg.repo, req.pr, req.headSha);
    if (!r.ok) {
      const code = r.code as FailureRerunRefusal;
      if (code === 'state-unwritable' && this.failureRerunStore.unreadable) this.audit({ event: 'recorded-failure-rerun-store-unreadable', pr: req.pr, path: path.basename(this.failureRerunStore.path) });
      return { ok: false, code, ...(admission ? { admission } : {}) };
    }
    if (r.status === 'recorded') return { ok: true, status: 'recorded', pr: req.pr, headSha: req.headSha, record: r.record };
    if (r.status === 'queued' && admission) {
      if (spent) {
        this.audit({ event: 'recorded-failure-rerun-admitted', actor: 'admission-session', by: req.by, pr: req.pr, headSha: req.headSha,
          failureRef: req.failureRef, reason: req.reason, readers: req.readers, counts: 'first-pass-rerun', position: r.position ?? null });
      }
      return { ok: true, status: spent ? 'admitted' : 'already-admitted', pr: req.pr, headSha: req.headSha, failureRef: admission.failureRef, ...(r.position !== undefined ? { position: r.position } : {}), admission };
    }
    // Queued or running already: its own admission when this head spent one, otherwise an ordinary run for this head.
    if (admission && !admission.result) return { ok: true, status: 'already-admitted', pr: req.pr, headSha: req.headSha, failureRef: admission.failureRef, admission };
    return { ok: false, code: 'already-running' };
  }

  /** The rerun's result, linked to the failure it answers. Counted as a first-pass rerun, never a first-pass green. */
  private settleFailureRerun(record: LocalVerifyRecord, source: string): void {
    const a = this.failureRerunStore.get(record.repo, record.pr, record.headSha);
    if (!a || a.result || a.baseRefName !== record.baseRefName) return;
    if (failureRefOf(record) === a.failureRef) return; // the original failure itself (a replayed line), not the rerun
    const done = this.failureRerunStore.settle(record.repo, record.pr, record.headSha, { outcome: record.outcome, baseSha: record.baseSha, finishedAt: record.finishedAt, source });
    if (!done) return;
    this.audit({ event: 'recorded-failure-rerun-result', pr: record.pr, headSha: record.headSha, failureRef: a.failureRef, outcome: record.outcome,
      source, baseSha: record.baseSha, counts: 'first-pass-rerun', firstPassGreen: false, routeClosed: true });
  }

  /** The spent reruns for GET /local-verify (newest first, at most 20). */
  failureRerunsInfo(): FailureRerunRecord[] {
    return this.failureRerunStore.list().sort((a, b) => (a.admittedAt < b.admittedAt ? 1 : -1)).slice(0, 20);
  }

  /**
   * The operator cancels one exact local PR run (POST /local-verify/queue/cancel-run). The route
   * has already verified the owner's console session; `by` is only the audit label. The run is
   * named by its non-secret `attemptRef`, so a stale page never cancels a newer attempt. It is not
   * run again by itself: the change stays eligible for an explicit request. GitHub state is untouched.
   */
  operatorCancelRun(req: { pr: number; attemptRef: string; by: string; reason: string }): OperatorCancelRunResult {
    if (this.cfg.peerOnly) return { ok: false, code: 'peer-only' };
    if (this.stopped) return { ok: false, code: 'stopping' };
    if (!this.leaseState().holds) return { ok: false, code: 'lease-lost' };
    if (!ATTEMPT_REF_RE.test(req.attemptRef)) return { ok: false, code: 'stale-attempt' };
    const f = this.inFlight;
    const exact = !!f && !f.cancelled && !f.settled && attemptRef(f.token) === req.attemptRef;
    if (!exact || !f) {
      return { ok: false, code: this.queue.some((e) => e.pr === req.pr && e.remote) ? 'remote-run' : 'stale-attempt' };
    }
    if (f.entry.kind === 'main') return { ok: false, code: 'main-check' };
    if (f.entry.peerAttempt) return { ok: false, code: 'remote-run' };
    if (f.entry.pr !== req.pr) return { ok: false, code: 'stale-attempt' };
    if (f.entry.stack || f.entry.preflightReplay || f.trialHandle) return { ok: false, code: 'pinned-run' };
    this.audit({ event: 'operator-cancel', actor: 'owner', by: req.by, pr: f.entry.pr, headSha: f.entry.headSha, attemptRef: req.attemptRef, reason: req.reason });
    this.cancelInFlight('operator-cancel');
    this.persistQueue();
    return { ok: true, pr: f.entry.pr, headSha: f.entry.headSha, attemptRef: req.attemptRef, cancelled: true };
  }

  private flightIntent(f: InFlight): InFlightIntent {
    const { pr, headSha, baseSha, baseRefName, peerSlotId, peerAttempt } = f.entry;
    return { pr, headSha, baseSha, baseRefName, slotId: peerSlotId, attemptId: peerAttempt?.id,
      attemptToken: f.token, startedAt: f.startedAt, pid: f.pgid, pgid: f.pgid };
  }

  private async escalateSlot(f: InFlight): Promise<void> {
    const active = () => !this.stopped && !f.exitObserved && !f.settled && this.flights().includes(f);
    if (!active()) return;
    const rec = this.flightIntent(f);
    const matches = await this.slotLeaderMatches(rec);
    if (!active() || !this.markObservationOnly(rec)) return;
    if (!matches) {
      this.audit({ event: 'peer-cancel-unconfirmed', slotId: rec.slotId, attemptId: rec.attemptId });
      return;
    }
    try { this.seams.killGroup(f.pgid, 'SIGKILL'); }
    catch (e) { this.audit({ event: 'peer-cancel-failed', slotId: rec.slotId, detail: String(e) }); }
  }

  private cancelInFlight(reason: string, opts: { armKillTimer?: boolean } = {}, f = this.inFlight): void {
    if (!f || f.cancelled) return;
    f.cancelled = true;
    f.cancelledAt = this.now();
    if (f.entry.kind === 'main') this.invalidateRetriedMainPair();
    if (f.trialHandle) { f.trialHandle.cancelTrial?.(reason); return; }
    this.publishSuitePriority(!this.stopped && this.flights().some(x => !x.cancelled && !x.suiteSlotAcquired));
    this.audit({ event: 'cancel', pr: f.entry.pr, headSha: f.entry.headSha, reason });
    if (f.exitObserved) return;
    // At a shutdown the signal may not get out before the process exits: the in-flight marker stays, and
    // the next boot finds the run, checks whose it is and stops it (its entry is queued, not in flight).
    if (f.adopted) void this.signalAdoptedGroup(f, 'SIGTERM', () => !f.settled).catch((e) => this.audit({ event: 'adopted-signal-failed', pr: f.entry.pr, detail: String(e) }));
    else try { this.seams.killGroup(f.pgid, 'SIGTERM'); } catch { /* @silent-fallback-ok: group may already be gone */ }
    if (opts.armKillTimer === false) return;
    const setTimer = this.seams.setTimer ?? ((fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); });
    setTimer(() => {
      if (f.entry.peerSlotId !== undefined) {
        void this.escalateSlot(f).catch(e => this.audit({ event: 'peer-cancel-failed', detail: String(e) }));
        return;
      }
      if (f.adopted) { void this.signalAdoptedGroup(f, 'SIGKILL', () => !f.settled && this.flights().includes(f)).catch((e) => this.audit({ event: 'adopted-signal-failed', pr: f.entry.pr, detail: String(e) })); return; }
      if (!f.settled && this.flights().includes(f) && this.seams.isGroupAlive(f.pgid)) {
        try { this.seams.killGroup(f.pgid, 'SIGKILL'); } catch { /* @silent-fallback-ok: best-effort */ }
      }
    }, LOCAL_VERIFY_LIMITS.cancelGraceMs);
  }

  // An exit callback from the supervisor is necessary. Shutdown snapshots,
  // a missing PID and the passage of time cannot stand in for it.
  private readonly localSettlements=new WeakMap<InFlight,{status:number|null;signal:string|null}>();

  private settleLocalHelper(f:InFlight,r:PairReservation):void {
    const exit=this.localSettlements.get(f);
    if (!exit || f.settled || this.inFlight!==f || this.stopped || !this.peerSigner || !this.peerKeyLookupFactory) return;
    try {
      const intent=this.sameSlotIntent(this.flightIntent(f));
      if (!intent || intent.pr!==r.child.dispatched.pr || intent.headSha!==r.child.dispatched.headSha
          || intent.baseSha!==r.child.dispatched.baseSha || !this.groupGone(f.pgid)
          || this.seams.foreignSuiteHolders().some(h=>h.pid===f.pgid)) return;
      const parsed=this.readResult(f.resultPath);
      const record=parsed?.kind==='record' ? parsed.record:undefined;
      const at=this.now(), lookup=this.peerKeyLookupFactory();
      const input=f.runInput;
      const d=r.child.dispatched;
      const exact=!f.cancelled && exit.status===0 && exit.signal===null && input && record
        && localDigest(input)===r.child.requestDigest && input.attempt?.id===f.token && input.train
        && sameTrainPlan(input.train,r.plan) && validateRecord(record).ok && record.repo===this.cfg.repo
        && record.attempt?.id===f.token && record.attempt.coordinatorMachineId===this.cfg.machineId
        && record.attempt.leaseEpoch===r.plan.leaseEpoch && record.pr===d.pr && record.headSha===d.headSha
        && record.baseSha===d.baseSha && record.baseRefName==='main' && !record.kind
        && record.machineId===this.cfg.machineId && record.verifierVersion===r.plan.verifierVersion
        && record.policyHash===r.plan.policyHash && record.nodeVersion===this.cfg.nodeVersion && !record.shortRun
        && !record.borrowed && record.mergeTree===r.plan.prefix.at(-1)!.tree
        && (record.outcome==='failure' || (record.outcome==='success' && hasCompleteGreenGatingLanes(record)));
      const verified=exact ? record:undefined;
      if (verified) {
        const receipt=this.pairs.outcome(r).localReceipt ?? signLocalReceipt(this.peerSigner,r,verified);
        if (!verifyLocalReceipt(lookup,r,receipt,at,verified)
            || (!this.pairs.outcome(r).localReceipt && !this.pairs.localResult(r,receipt,verified))) return;
      }
      if (!this.groupGone(f.pgid) || !this.sameSlotIntent(this.flightIntent(f))
          || this.seams.orderedSlotVacant?.()!==true || this.seams.foreignSuiteHolders().some(h=>h.pid===f.pgid)) return;
      const evidence=signLocalExit(this.peerSigner,r,f.pgid,this.now(),exit.status,exit.signal,verified);
      if (!verifyLocalExit(lookup,r,evidence,this.now(),verified)
          || !this.pairs.localTerminal(r,evidence,verified)) return;
      this.localSettlements.delete(f);
      if (!this.pairs.continuing(r) || !this.trainLeaseMatches(r.plan) || !verified) {
        this.retireOrdered(r,'local-terminal-unusable');
        f.cancelled=true;
      }
      this.settleExit(f,exit,verified ? parsed : null);
    } catch (e) {
      this.pairs.event(r,'reconciliation-needed',r.child,'local-evidence-unavailable');
      sendToDegradationReporter(this.seams.onDegradation,'local worker exit','retain the occupied slot');
    }
  }

  private onExit(f: InFlight, exit: { status: number | null; signal: string | null }, reaped=false): void {
    // Handled exactly once: shutdown() settles a run whose result is already on disk, and the
    // child's real exit event may still arrive afterwards. Handling it again would find the
    // result file gone and record a crash over the real verdict.
    if (f.settled || (f.trialHandle && !f.trialCleanupDone)) return;
    const local=this.pairs.forAttempt(f.token);
    if (local?.child.kind==='local' && local.child.attemptId===f.token) {
      if (!reaped || this.inFlight!==f || f.exitObserved || (exit.status===null && !exit.signal)) return;
      f.exitObserved=true;
      this.localSettlements.set(f,exit);
      this.settleLocalHelper(f,local);
      return;
    }
    if (f.entry.peerSlotId !== undefined) {
      if (f.exitObserved || !this.flights().includes(f)) return;
      f.exitObserved = true;
      const rec = this.flightIntent(f);
      if (!this.sameSlotIntent(rec)) return;
      if (!this.groupGone(f.pgid)) {
        // A recycled group number cannot identify descendants. Never signal on
        // this path, including from the legacy sweep in settleExit.
        f.cancelled = true;
        this.markObservationOnly(rec);
        const until = this.now() + LOCAL_VERIFY_LIMITS.cancelGraceMs;
        const observe = (remaining: number): void => {
          if (this.stopped || f.settled || !this.flights().includes(f)) return;
          if (this.groupGone(f.pgid)) {
            if (this.sameSlotIntent(rec)) this.settleExit(f, exit);
            return;
          }
          if (remaining <= 1 || this.now() >= until) {
            this.audit({ event: 'peer-group-unconfirmed', slotId: rec.slotId, attemptId: rec.attemptId, pgid: f.pgid });
            return; // Retain flight and durable intent. Recovery may only observe.
          }
          schedule(remaining - 1);
        };
        const schedule = (remaining: number) => {
          const check = () => observe(remaining);
          if (this.seams.setTimer) this.seams.setTimer(check, 1000);
          else setTimeout(check, 1000).unref();
        };
        if (!this.stopped) schedule(10);
        return;
      }
    }
    this.settleExit(f, exit);
  }

  private settleExit(f: InFlight, exit: { status: number | null; signal: string | null },
      localResult?:ReturnType<LocalVerifyService['readResult']>): void {
    f.settled = true;
    // The verify is over for the borrowed-helper side whatever follows: its attempt token no longer opens the loopback proxy.
    this.borrowedCall('verify-end', (b) => b.onVerifyEnd({ token: f.token, recorded: false, outcome: null, cancelled: f.cancelled }), undefined);
    // Sweep leftovers of the group right away (step processes the child left behind).
    if (f.adopted) void this.signalAdoptedGroup(f, 'SIGKILL').catch((e) => this.audit({ event: 'adopted-signal-failed', pr: f.entry.pr, detail: String(e) }));
    else if (localResult===undefined && f.entry.peerSlotId === undefined && this.seams.isGroupAlive(f.pgid)) {
      try { this.seams.killGroup(f.pgid, 'SIGKILL'); } catch { /* @silent-fallback-ok: best-effort */ }
    }
    // A PR run that may be handed to the merge line keeps a short restart hold across the gap
    // between its child exiting and the hand-off being offered (written BEFORE the in-flight
    // marker goes, so a waiting restart never sees neither).
    const settling = !f.cancelled && !f.entry.peerAttempt && f.entry.kind !== 'main' && this.mergeHandoff !== null && this.mergeLineOn() && !this.stopped;
    if (settling && this.mergeHoldFile !== 'handoff') this.writeMergeHold('settling'); // never replace another PR's open hand-off marker
    this.clearInFlight(f.entry.peerSlotId);
    if (this.secondFlight === f) this.secondFlight = null;
    if (this.inFlight === f) this.inFlight = null;
    // The restart hold this run held is gone: let a waiting update restart now, not at its next re-check.
    // (also when the settling marker could not be written: nothing would announce the end later)
    if (!settling || this.mergeHoldFile === null) { try { this.runEnded?.(); } catch { /* @silent-fallback-ok: the updater's own re-check still runs within 5 minutes */ } }
    let result = localResult===undefined ? this.readResult(f.resultPath) : localResult;
    if (f.adopted && result && 'kind' in result && result.kind === 'record') {
      // This process did not write the run's input, so the record is held to the entry it was
      // adopted for and to this server's verifier and policy before it can be journaled.
      const r = result.record;
      const matches = r && r.repo === this.cfg.repo && r.pr === f.entry.pr && r.headSha === f.entry.headSha
        && r.baseSha === f.entry.baseSha && r.baseRefName === f.entry.baseRefName
        && r.verifierVersion === this.cfg.verifierVersion && r.policyHash === this.policyHash;
      if (!matches) {
        this.audit({ event: 'adopted-record-mismatch', pr: f.entry.pr, headSha: f.entry.headSha, baseSha: f.entry.baseSha,
          record: r ? { repo: r.repo, pr: r.pr, headSha: r.headSha, baseSha: r.baseSha, baseRefName: r.baseRefName, verifierVersion: r.verifierVersion, policyHash: r.policyHash, outcome: r.outcome } : null });
        result = { kind: 'crash', detail: 'the adopted run wrote a record for a different PR, head, base, verifier or policy' };
      }
    }
    if (f.entry.smallPeerTrial && f.entry.peerAttempt) {
      const id = f.entry.peerAttempt.id;
      let receipt: TrialReceipt | null = null;
      try { receipt = JSON.parse(fs.readFileSync(path.join(trialDirectory(this.cfg.stateDir, id), 'receipt.json'), 'utf8')); }
      catch (e) { this.audit({ event: 'small-peer-receipt-unreadable', attemptId: id, detail: String(e) }); }
      if (!validTrialReceipt(receipt, id) || receipt.outcome !== 'completed') {
        result = null;
        this.beginTrialRecovery(f.entry.smallPeerTrial, receipt?.reserveBreached === true || !receipt || ['measurement-failed', 'setup-failed', 'cleanup-timeout', 'watchdog-lost'].includes(receipt.reason));
      }
      this.audit({ event: 'small-peer-receipt', pr: f.entry.pr, headSha: f.entry.headSha, attemptId: id, receipt });
      if (receipt && result && 'record' in result && result.record) result.record.smallPeerReceipt = receipt;
    }
    if (!f.runInput) {
      try { f.runInput = JSON.parse(fs.readFileSync(f.inputPath, 'utf8')) as VerifyRunInput; }
      catch { /* An incomplete observation discloses an unavailable run input after restart. */ }
    }
    this.removeRunFiles(f);
    // The borrowed-helper side hears what the verify's lane flow reported once the record is handled (null: no record, no helper).
    const tellBorrowed = (outcome: 'success' | 'failure' | 'error', recorded: boolean) => this.borrowedCall('verify-result', (b) => b.onVerifyResult({
      token: f.token, pr: f.entry.pr, headSha: f.entry.headSha, outcome,
      flow: recorded && !f.cancelled && result?.kind === 'record' && result.borrowed ? result.borrowed : null,
    }), undefined);
    let borrowedOutcome: { outcome: 'success' | 'failure' | 'error'; recorded: boolean } = { outcome: 'error', recorded: false };
    for (const d of (result && 'degradations' in result && Array.isArray(result.degradations)) ? result.degradations : []) {
      try { this.seams.onDegradation?.(d); } catch { /* @silent-fallback-ok: the run log still carries the event */ }
    }
    if (f.entry.peerAttempt) {
      this.publishSuitePriority(!this.stopped && this.flights().some(x => !x.cancelled && !x.suiteSlotAcquired));
      this.finishPeerAttempt(f, result);
      tellBorrowed(result?.kind === 'record' ? result.record.outcome : 'error', result?.kind === 'record');
      if (this.flights().length) return;
      const waiters = this.idleWaiters;
      this.idleWaiters = [];
      for (const w of waiters) w();
      return;
    }
    if (f.entry.kind === 'main' && (f.cancelled || result?.kind === 'requeue' || isVerifierMismatch(result))) {
      this.invalidateRetriedMainPair();
      // A local full main run that ends with no record to decide no longer holds its parent's landings back;
      // one that records keeps holding them until that record is decided (end of the main record's work).
      if (this.localFullMainParent === f.entry.headSha) this.localFullMainParent = null;
    }
    if (f.cancelled) {
      this.audit({ event: 'cancelled', pr: f.entry.pr, headSha: f.entry.headSha, exit });
      if (f.replacement) this.placeReplacement(f);
      const retired = this.retiringStack(f.entry);
      if (retired?.retirementReason && !this.stopped) this.stackFallback(retired.pr, retired.headSha, retired.retirementReason);
      if (f.entry.kind === 'main' && !f.entry.peerAttempt && !this.cfg.peerOnly) this.persistEqualTreeRetryHistory(true, f.token);
    } else if (isVerifierMismatch(result)) {
      // The run child found the installed verifier differs from this server's (an update landed
      // on disk; the restart follows). Not this entry's fault and not an attempt: it goes back
      // to the head of the queue with no record, and nothing starts until the restart. PR and
      // `main` entries alike — the old 'error' record burned the whole queue in a second
      // (2026-10-24, three times: 9, 4 and 10 PRs), each record dequeuing its entry, so the next boot restored nothing.
      f.entry.attempts = Math.max(0, f.entry.attempts - 1);
      this.retry(f.entry);
      this.enterVerifierHold(String((result as { detail: string }).detail), 'run', { pr: f.entry.pr, headSha: f.entry.headSha, ...(f.entry.kind ? { kind: f.entry.kind } : {}), exit });
    } else if (f.entry.kind === 'main' && f.entry.mainFailureFiles && result?.kind !== 'requeue') {
      this.mainRunOnCurrentHead = null;
      this.localMainRunLease = null;
      this.persistEqualTreeRetryHistory(true, f.token);
      const focusResult = result?.kind === 'main-focus' ? result : null;
      const trusted = exit.status === 0 && !exit.signal && focusResult
        && focusResult.headSha === f.entry.headSha && JSON.stringify(focusResult.files) === JSON.stringify(f.entry.mainFailureFiles);
      this.finishMainFocus(f.entry, trusted && (focusResult.outcome === 'passed' || focusResult.outcome === 'failed')
        ? focusResult.outcome : 'inconclusive');
    } else if (f.entry.kind === 'main' && result?.kind !== 'requeue') {
      if (!result || result.kind === 'crash' || result.kind === 'invalid' || result.kind === 'main-focus') {
        this.audit({ event: 'run-error', kind: 'main', headSha: f.entry.headSha, exit });
        this.completeMain(this.syntheticError(f.entry, !result || result.kind === 'crash' ? 'crash' : 'invalid-record'), f.entry,
          undefined, undefined, 'local', f.token);
      } else {
        this.completeMain(result.record, f.entry, { reasons: result.reasons, failures: result.failures, runLog: `${f.token}.log`, flakyTestLines: result.flakyTestLines, fileCounts: result.fileCounts, retriedMainEvidence: result.retriedMainEvidence }, undefined, 'local', f.token);
      }
    } else if (f.entry.stack && result?.kind !== 'requeue') {
      // Stacked start: the run's result goes to the provisional store (exact green) or is discarded
      // (red, error, crash, wrong base) for an ordinary verify. Never complete() before proof.
      if (!result || result.kind !== 'record') this.audit({ event: 'run-error', pr: f.entry.pr, step: !result || result.kind === 'crash' ? 'crash' : 'invalid-record', exit, stacked: true });
      else for (const o of result.overlaps) this.audit({ event: 'overlap', where: `before-${o.beforeLane}`, holders: o.holders });
      this.stackFinish(f.entry, result?.kind === 'record' ? result.record : null, 'run');
    } else if (!result || result.kind === 'crash' || result.kind === 'invalid' || result.kind === 'main-focus') {
      const step = !result ? 'crash' : result.kind === 'crash' ? 'crash' : 'invalid-record';
      this.audit({ event: 'run-error', pr: f.entry.pr, step, exit, detail: result && 'detail' in result ? result.detail : undefined });
      const synthetic = this.syntheticError(f.entry, step);
      if (f.runInput?.firstPartEvidence) synthetic.firstPart = f.runInput.firstPartEvidence;
      this.complete(synthetic, 'run', null, undefined, undefined, f.entry.firstObservedAt);
      this.noteFirstPart(f, { kind: 'record', record: synthetic });
      if (!f.entry.preflightReplay) this.handleErrorRetry(f.entry);
    } else if (result.kind === 'requeue') {
      // A capacity wait is never an attempt.
      f.entry.attempts = decideVerifyRetry(f.entry, 'requeue').attempts;
      if (f.entry.preflightReplay) {
        try { this.preflightReplays?.releasedForCapacity(replayKey({ repo: this.cfg.repo, ...f.entry, policyHash: this.policyHash }), this.now()); }
        catch (e) { this.audit({ event: 'preflight-replay-capacity-release-failed', pr: f.entry.pr, detail: String(e) }); }
      }
      this.audit({ event: 'requeued', pr: f.entry.pr, reason: result.reason, overlaps: result.overlaps.length });
      if (f.entry.kind === 'main' && !f.entry.peerAttempt && !this.cfg.peerOnly) this.persistEqualTreeRetryHistory(true, f.token);
      this.retry(f.entry);
    } else {
      for (const o of result.overlaps) this.audit({ event: 'overlap', where: `before-${o.beforeLane}`, holders: o.holders });
      const rec = this.complete(result.record, 'run', f.borrowedHelper ?? null, undefined, undefined, f.entry.firstObservedAt);
      if (rec) this.parentFailed(rec, attemptRef(f.token));
      if (rec) borrowedOutcome = { outcome: rec.outcome, recorded: true };
      if (rec && (rec.outcome !== 'success' || rec.flakyRetried)) {
        // Why it went red (or what was flaky), bounded: reasons, each failed file's first error, the flaky re-runs.
        this.audit({ event: 'run-detail', ...runDetail(rec, { ...result, runLog: `${f.token}.log` }) });
      }
      if (rec) this.noteFlaky(rec);
      if (rec && rec.outcome === 'success' && f.entry.kind !== 'main') this.rearmMainAfterGreen(rec.pr);
      if (rec && rec.outcome === 'error' && !f.entry.preflightReplay) this.handleErrorRetry(f.entry, rec.errorStep);
      // Record machine-local observations after the verify has been accepted.
      if (rec) this.noteFirstPart(f, result);
    }
    // No hand-off was opened for this run (red, error, re-queued, or the line held by another
    // PR): the settling hold ends here and a waiting restart may go.
    if (settling && this.mergeHoldFile === 'settling') this.clearMergeHold();
    if (f.entry.kind !== 'main') tellBorrowed(borrowedOutcome.outcome, borrowedOutcome.recorded);
    if (f.entry.kind === 'main' && !f.entry.peerAttempt) {
      // After completeMain: the record is written before the borrowed shadow compares anything.
      const recorded = !f.entry.mainFailureFiles && !f.cancelled && !isVerifierMismatch(result) && result?.kind !== 'requeue';
      const rr = recorded && result?.kind === 'record' ? result : null;
      this.notifyMainRunObserver('end', {
        headSha: f.entry.headSha, runToken: f.token, recorded, outcome: recorded ? (result?.kind === 'record' ? result.record.outcome : 'error') : null, cancelled: f.cancelled,
        ...(rr ? { mergeTree: rr.record.mergeTree } : {}), ...(rr?.fileCounts ? { fileCounts: rr.fileCounts } : {}), ...(rr?.confirmedFailed ? { confirmedFailed: rr.confirmedFailed } : {}),
      });
    }
    if (f.entry.kind !== 'main' && !f.entry.peerAttempt && !this.cfg.peerOnly) this.persistEqualTreeRetryHistory(true, f.token);
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const w of waiters) w();
    this.pump();
  }

  /** A green PR run after `main`'s error retries ran out re-arms one `main` verify (see decideMainRearmAfterGreen). */
  private rearmMainAfterGreen(pr: number): void {
    const head = this.mainObs.head;
    if (head === null) return;
    const pin = this.mainConfirmationHead();
    const target = pin ?? this.releaseAlias.get(head) ?? head;
    const rearm = decideMainRearmAfterGreen({
      priorRetries: this.mainErrorRetries.get(target) ?? 0,
      mainPending: this.queue.some((e) => e.kind === 'main' && (!pin || e.headSha === pin)),
      mainInFlight: this.inFlight?.entry.kind === 'main' && !this.inFlight.cancelled,
      healthState: this.health.snapshot().state,
    });
    if (!rearm) return;
    this.mainErrorRetries.set(target, 0);
    this.audit({ event: 'main-retry-rearmed-after-green', headSha: target, afterPr: pr });
    this.enqueueMain(target, 'rerun');
  }

  /** The restart guard's view of a merge in progress (`PlannedRestartVerifyGuard`): a short, bounded marker. */
  private mergeHoldFile: 'settling' | 'handoff' | null = null;
  private writeMergeHold(phase: 'settling' | 'handoff'): void {
    try {
      SafeFsExecutor.atomicWriteJsonSync(mergeHoldPath(this.cfg.stateDir), { v: 1, phase, since: this.now() },
        { operation: 'local-verify:merge-hold', mode: 0o600 });
      this.mergeHoldFile = phase;
    } catch (e) {
      // @silent-fallback-ok: no marker means no merge hold; the restart proceeds as before this feature.
      this.audit({ event: 'merge-hold-write-failed', phase, detail: String(e).slice(0, 200) });
    }
  }
  /** Stranded greens (`strandedStatusKeys`) on disk, so a restart before main is green again does not drop their re-offer (#4542, 10 Dec 2026). */
  private strandedPath(): string { return path.join(path.dirname(mergeHoldPath(this.cfg.stateDir)), 'stranded-greens.json'); }
  private writeStrandedKeys(): void {
    try {
      const entries = [...this.strandedStatusKeys].map((k) => { const i = k.indexOf(':'); return { pr: Number(k.slice(0, i)), headSha: k.slice(i + 1) }; });
      SafeFsExecutor.atomicWriteJsonSync(this.strandedPath(), { v: 1, entries }, { operation: 'local-verify:stranded-greens', mode: 0o600 });
    } catch (e) {
      // @silent-fallback-ok: the in-memory set still re-offers; only a restart before main is green loses it, as before this file.
      this.audit({ event: 'stranded-greens-write-failed', detail: String(e).slice(0, 200) });
    }
  }
  /** Boot: put back each stranded green that is still its PR's latest success record (the same newest test as reofferStranded). */
  private restoreStranded(): void {
    let entries: Array<{ pr?: unknown; headSha?: unknown }>;
    try {
      const raw = JSON.parse(fs.readFileSync(this.strandedPath(), 'utf-8')) as { entries?: unknown };
      entries = Array.isArray(raw?.entries) ? raw.entries as Array<{ pr?: unknown; headSha?: unknown }> : [];
    } catch { return; } // @silent-fallback-ok: no file (or a torn one) means nothing stranded to restore
    if (entries.length === 0) return;
    const all = [...this.index.values()];
    let restored = 0;
    for (const e of entries) {
      // A damaged or older file must never stop boot: an entry that is not { pr: number, headSha: string } is dropped.
      if (!e || typeof e !== 'object' || typeof e.pr !== 'number' || typeof e.headSha !== 'string') continue;
      const rec = all.find((r) => r.kind !== 'main' && r.pr === e.pr && r.headSha === e.headSha && r.outcome === 'success');
      if (!rec || all.some((r) => r.pr === rec.pr && r !== rec && Date.parse(r.finishedAt) > Date.parse(rec.finishedAt))) continue;
      this.strandedGreens.set(rec.pr, rec);
      this.strandedStatusKeys.add(`${rec.pr}:${rec.headSha}`);
      restored++;
    }
    this.writeStrandedKeys();
    this.audit({ event: 'merge-handoff-stranded-restored', restored, dropped: entries.length - restored });
  }
  private clearMergeHold(): void {
    // A stale verdict registers its repair in the same turn as the release.
    if (this.decidingFront.size) queueMicrotask(() => this.settleFronts());
    if (this.mergeHoldFile === null) return;
    this.mergeHoldFile = null;
    try { SafeFsExecutor.safeRmSync(mergeHoldPath(this.cfg.stateDir), { force: true, operation: 'local-verify:merge-hold-clear' }); }
    catch { /* @silent-fallback-ok: the marker's own short bound releases the restart */ }
    // The hold is gone: let a waiting restart go now, not at its next re-check.
    try { this.runEnded?.(); } catch { /* @silent-fallback-ok: the updater's own re-check still runs within 5 minutes */ }
  }

  /* @self-action-controller: local-verify-error-rerun */
  private handleErrorRetry(entry: QueueEntry, errorStep?: string): void {
    // A merge conflict is decided by the head and the base alone: re-running the same pair a
    // second later gives the same conflict (it only doubled every conflict record and status
    // post). The head runs again when it moves, or on an explicit request for the same head.
    if (errorStep === 'conflict') return;
    const d = decideVerifyRetry(entry, 'error');
    if (d.action !== 're-run') return;
    entry.errorRetries = d.errorRetries;
    if (this.preflightErrorNeedsBypass(errorStep)) entry.preflightBypassRetry = true;
    if (this.ruleTestsErrorNeedsBypass(errorStep)) entry.ruleTestsBypassRetry = true;
    this.audit({ event: 'error-auto-retry', pr: entry.pr, headSha: entry.headSha });
    this.retry(entry);
  }

  private preflightErrorNeedsBypass(errorStep?: string): boolean {
    return errorStep?.startsWith('preflight-') === true || errorStep?.startsWith('deadline:preflight') === true;
  }

  /** A rule-tests infrastructure error: the retry skips only the rule-tests step, never the preflight. */
  private ruleTestsErrorNeedsBypass(errorStep?: string): boolean {
    return errorStep?.startsWith('rule-tests-') === true || errorStep?.startsWith('deadline:rule-tests') === true;
  }

  /* @self-action-controller: local-verify-capacity-requeue */
  /** The automatic re-run emit: back to the front of the queue (an error re-run or a capacity requeue). */
  private retry(entry: QueueEntry): void {
    if (entry.mainFailureFiles) {
      const pending = this.queue.find(e => e.kind === 'main' && !e.remote);
      if (pending) {
        // A newer head supersedes this diagnostic. A full run always has priority.
        if (pending.headSha === entry.headSha && pending.mainFailureFiles) {
          pending.mainFailureFiles = [...new Set([...pending.mainFailureFiles, ...entry.mainFailureFiles])];
        }
        return;
      }
    }
    this.queue.unshift(entry);
  }

  private syntheticError(entry: QueueEntry, step: string): LocalVerifyRecord {
    const at = new Date(this.now()).toISOString();
    return {
      repo: this.cfg.repo, pr: entry.pr, headSha: entry.headSha, baseSha: entry.baseSha, baseRefName: entry.baseRefName,
      mergeTree: '', lanes: [], nodeVersion: this.cfg.nodeVersion, machineId: this.cfg.machineId,
      startedAt: at, finishedAt: at, outcome: 'error', errorStep: step,
      harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
      verifierVersion: this.cfg.verifierVersion, policyHash: this.policyHash,
      ...(entry.kind === 'main' ? { kind: 'main' as const } : {}),
    };
  }

  private invalidateRetriedMainPair(): void {
    this.retriedMainCompletionRevision++;
    this.retriedMainCandidate = null;
  }

  private async considerRetriedMainBaseline(
    candidate: RetriedMainCandidate, previous: RetriedMainCandidate | null, completionRevision: number,
  ): Promise<void> {
    const head = await this.seams.baseHead?.('main').catch(() => null); // @silent-fallback-ok: without a protected read, no fallback grant
    const lease = this.leaseState();
    if (this.stopped || head !== candidate.head || this.mainObs.head !== head || !this.health.isHealthy()
      || this.health.snapshot().lastGreenHead !== head || !lease.holds || lease.epoch !== candidate.epoch
      || lease.holder !== candidate.holder || this.mainCreditGeneration !== candidate.generation
      || candidate.headRevision !== this.retriedMainHeadRevision
      || completionRevision !== this.retriedMainCompletionRevision
      || !this.installedVerifierMatches() || this.equalTreeRetryHistoryKnown || this.localMainBaselineAt !== null
      || !Number.isFinite(candidate.finishedAt) || candidate.finishedAt > this.now()) return;
    if (previous) {
      if (previous.head !== head || previous.tree !== candidate.tree || previous.coverage !== candidate.coverage
        || previous.headRevision !== candidate.headRevision
        || previous.generation !== candidate.generation || previous.epoch !== candidate.epoch
        || previous.holder !== candidate.holder || previous.attempt === candidate.attempt
        || previous.finishedAt >= candidate.finishedAt
        || this.now() - previous.finishedAt >= EQUAL_TREE_REPEAT_RETRY_WINDOW_MS) return;
      if (!this.saveMainCreditReceipt(null)) {
        this.failEqualTreeRetryHistoryPersistence('retried-main-stale-receipt-clear-failed');
        return;
      }
      this.retriedMainBaseline = true;
      this.equalTreeRetryHistoryKnown = true;
      this.equalTreeCleanMain = null;
      this.equalTreeCleanMainFresh = false;
      this.localMainBaselineAt = candidate.finishedAt;
      this.equalTreeMainCredits = 0;
      this.equalTreeMainCreditedHeads.clear();
      this.baselinePriorityUsed = false;
      this.lastMainBaselineRequestAt = null;
      this.audit({ event: 'main-retried-baseline-established', headSha: head, coverage: candidate.coverage });
      return;
    }
    if (this.retriedMainConfirmationHead === head) return;
    this.retriedMainCandidate = candidate;
    this.retriedMainConfirmationHead = head;
    this.audit({ event: 'main-retried-baseline-confirmation-queued', headSha: head, coverage: candidate.coverage });
    this.enqueueMain(head, 'rerun');
  }

  /** A full run may finish after a later landing earned credit. Preserve its result and
   * local refresh accounting, but only a proved descendant may replace that credit.
   * The verifier clone can lack the squash commit, so also accept a direct parent
   * from the same commit metadata used by the landing proof. */
  private async canAdvanceCreditedMain(previous: string, head: string): Promise<boolean> {
    const forward = await this.ancestry(previous, head);
    if (forward !== null) return forward;
    // @silent-fallback-ok: unreadable metadata refuses advancement and the caller audits the refusal.
    const info = await this.seams.commitInfo?.(head).catch(() => null);
    if (info?.parents[0] === previous) return true;
    // A peer can verify several landings ahead of the coordinator's clone.
    // @silent-fallback-ok: unresolved history keeps the saved green and is audited by the caller.
    return (await this.seams.compareMainHeads?.(previous, head).catch(() => null)) === true;
  }

  /* @self-action-controller: local-verify-pinned-confirmation */
  private retryMainError(entry: QueueEntry): void {
    const head = entry.headSha;
    const confirming = head === this.mainConfirmationHead();
    const mainPending = this.queue.some((e) => e.kind === 'main' && matchesMainRetry(head, e.headSha, confirming));
    const d = decideMainErrorRetry({ priorRetries: this.mainErrorRetries.get(head) ?? 0, mainPending, now: this.now() });
    const n = d.retries;
    this.mainErrorRetries.set(head, n);
    if (d.requeue) {
      this.queue.splice(confirming ? 0 : this.queue.length, 0, { ...entry, id: crypto.randomBytes(6).toString('hex'), notBefore: d.notBefore });
      this.audit({ event: 'main-error-retry', headSha: head, attempt: n });
    }
    if (confirming && !mainPending && !d.requeue) {
      const note = `The check of main at ${head} failed once. Errors prevented confirmation, and automatic retries have stopped. Newer main checks must wait. Investigate the last verification error first. A successful pull request check on this coordinator requeues the failed commit when main is known. If none can run, arrange an idle coordinator restart with the same lease holder to restore the confirmation.`;
      this.audit({ event: 'main-confirmation-retries-exhausted', headSha: head });
      this.stalledConfirmation = head;
      this.signal(`local-verify:main-confirmation-stalled:${head}`, { note, headSha: head });
      this.tellOperator({ subject: `Main confirmation stopped at ${head.slice(0, 12)}`, body: note });
    }
  }

  /** Completion of a `main` verify: feeds main health only, never the PR index or journal. */
  private completeMain(record: LocalVerifyRecord, entry: QueueEntry, run?: { reasons: string[]; failures?: FailureDetail[]; runLog?: string; flakyTestLines?: unknown; fileCounts?: unknown; retriedMainEvidence?: { coverage: string; failedFiles: string[] } }, dispatchedAt?: number, source: 'local' | 'peer' = 'local', attemptToken?: string): void {
    const previousRetriedMain = this.retriedMainCandidate;
    this.invalidateRetriedMainPair();
    const completionRevision = this.retriedMainCompletionRevision;
    const v = validateRecord(record);
    if (!v.ok || record.kind !== 'main' || record.headSha !== entry.headSha) {
      this.audit({ event: 'record-rejected', kind: 'main', errors: v.ok ? ['kind-or-head'] : v.errors });
      if (entry.headSha === this.mainConfirmationHead()) this.retryMainError(entry);
      return;
    }
    const head = record.headSha;
    // The saved watermark survives a lease change or credit-budget reset. Its order
    // must not depend on the shorter-lived set used for equal-tree accounting.
    const previous = this.health.snapshot().lastGreenHead;
    const protectedGreen = record.outcome === 'success' && previous && previous !== head ? previous : null;
    const retryEvidence = run?.retriedMainEvidence;
    const started = this.localMainRunLease;
    const retryHistory = source === 'local' && retryEvidence && !this.equalTreeRetryHistoryKnown
      ? this.readFlakyHistory() : null;
    const now = this.now();
    // Unrestorable history cannot grant credit. Retain its unexpired negative evidence so a
    // first fallback candidate doesn't erase an earlier retry before the second run is compared.
    for (const { file, seenAt } of retryHistory?.equalTreeRetryHistory?.files ?? []) {
      if (seenAt <= now && now - seenAt < EQUAL_TREE_REPEAT_RETRY_WINDOW_MS && !this.equalTreeRepeatRetryFiles.has(file)) {
        this.equalTreeRepeatRetryFiles.set(file, seenAt);
      }
    }
    const mainRetryState = this.inspectEqualTreeRetryFiles(record);
    const retriedMain = source === 'local' && !this.cfg.peerOnly && record.outcome === 'success'
      && this.localMainBaselineAt === null && !this.equalTreeRetryHistoryKnown && !this.retriedMainBaseline
      && attemptToken && started && typeof started.epoch === 'number' && started.holder === this.cfg.machineId
      && this.mainObs.head === head && this.mainRunOnCurrentHead === head && record.baseSha === head
      && !record.borrowed && record.machineId === this.cfg.machineId && record.verifierVersion === this.cfg.verifierVersion
      && record.policyHash === this.policyHash && record.nodeVersion === this.cfg.nodeVersion
      && hasCompleteGreenGatingLanes(record) && isValidSha(record.mergeTree)
      && retryEvidence && /^[a-f0-9]{64}$/.test(retryEvidence.coverage) && Array.isArray(retryEvidence.failedFiles)
      && mainRetryState.files.length > 0 && mainRetryState.files.length === record.flakyRetried?.length
      && mainRetryState.files.every((file) => /^tests\/(?:[^/\\\s]+\/)*[^/\\\s]+$/.test(file)
        && !file.split('/').some((part) => part === '.' || part === '..') && retryEvidence.failedFiles.includes(file))
      && retryEvidence.failedFiles.length === mainRetryState.files.length
      && mainRetryState.repeats.length === 0 && !retryHistory?.unreadable
      ? { head, tree: record.mergeTree, coverage: retryEvidence.coverage, headRevision: this.retriedMainHeadRevision, attempt: attemptToken,
        finishedAt: Date.parse(record.finishedAt), generation: started.generation, epoch: started.epoch, holder: started.holder }
      : null;
    const repeatedMainFiles = this.equalTreeRetryHistoryKnown
      ? mainRetryState.repeats.map((file) => ({ file, firstSeenAt: this.equalTreeRepeatRetryFiles.get(file) ?? null })) : [];
    const repeatedMainRetry = this.equalTreeRetryHistoryKnown && mainRetryState.repeats.length > 0;
    const cleanLocalMainCandidate = record.outcome === 'success' && source === 'local'
      && mainRetryState.files.length === 0;
    // One retry rule for both ways this green can become the baseline (directly below, or through a
    // child that landed during the run): no retry, or a first retry while retry history is known.
    // Fixed here, before any state below changes; a clean run that makes history known has no retry.
    const mainRetryDeclineReason = repeatedMainRetry ? 'parent-repeat-retry'
      : mainRetryState.files.length > 0 && !this.equalTreeRetryHistoryKnown ? 'parent-retry-history-unknown' : null;
    if (mainRetryState.files.length > 0) this.rememberEqualTreeRetryFiles(mainRetryState.files);
    if (mainRetryState.files.length > 0 && !this.equalTreeRetryHistoryKnown) {
      this.audit({ event: 'main-baseline-declined', headSha: head, reason: 'retry-history-unknown',
        retriedFiles: mainRetryState.files, expected: 'clean, complete, current local main in this process' });
    }
    if (repeatedMainRetry) {
      this.invalidateMainBaselineForRepeatRetry();
      this.audit({ event: 'main-equal-tree-repeat-retry', headSha: head, reason: 'repeat-retry', files: repeatedMainFiles,
        windowMs: EQUAL_TREE_REPEAT_RETRY_WINDOW_MS });
      this.reportEqualTreeRepeatRetry(mainRetryState.repeats, { headSha: head, phase: 'main' });
    }
    // `finishedAt` with the head identifies this verify (a replica is merged on it); `lanesCompleted`
    // says which lanes ran to their end with a report, so a rate counts only real observations.
    this.audit({
      event: 'main-record', headSha: head, outcome: record.outcome, errorStep: record.errorStep, finishedAt: record.finishedAt,
      lanesCompleted: record.outcome === 'error' ? [] : record.lanes.filter((l) => l.files > 0).map((l) => l.name),
      ...(source === 'local' ? (run?.runLog ? { runLog: run.runLog } : {}) : { source: 'peer' }),
    });
    let detail = runDetail(record, run);
    if (record.outcome === 'failure') {
      // Kept (and written durably) for the main-red hold: which files failed, so a repair can be told from a doomed run.
      this.spare = null;
      this.spareSpent = null;
      this.mainFailure = mainFailureFromRunDetail(head, run, new Date(this.now()).toISOString());
      this.writeMainFailure(this.mainFailure);
      detail = { ...detail, hold: this.holdLists(this.mainFailure) };
    }
    if (record.outcome !== 'error') this.noteMainHeadVerified(head);
    // SEC-113 D2.1: only this machine's own green becomes the isolation baseline; a peer green never does.
    if (record.outcome === 'success' && source === 'local') this.saveGreenMain(record);
    // Borrowed helpers' baseline results: a green `main` verify (this machine's, or a peer's signed one) with its per-file counts.
    // Inert with no helper configured anywhere; it never touches main health or the isolation baseline above.
    if (record.outcome === 'success') this.borrowedCall('green-main', (b) => b.onGreenMain({ commit: head, finishedAt: record.finishedAt, machineId: record.machineId, fileCounts: run?.fileCounts }), undefined);
    // A red `main` (this machine's run or a peer's signed one): any helper pass that counted for a change merged
    // into it, on a file that failed finally there, is reported. A file that passed alone on its re-run is not.
    if (record.outcome === 'failure' && run?.failures && run.failures.length > 0) {
      const flaky = new Set((record.flakyRetried ?? []).map((x) => x.file));
      const failedFiles = [...new Set(run.failures.map((x) => x.file))].filter((x) => !flaky.has(x));
      if (failedFiles.length > 0) this.borrowedCall('main-red', (b) => b.onMainRed({ headSha: head, failedFiles }), undefined);
    }
    if (record.outcome === 'success' && this.preflightReplays) {
      const work = (async () => {
        for (const marker of this.preflightReplays!.list().filter((r) => r.state === 'blocked')) {
          const [view, open] = await Promise.all([this.readCoordinatorPr(marker.pr).catch(() => null), this.seams.isPrOpen(marker.pr).catch(() => null)]);
          if (open === false || view && (view.headRefOid !== marker.headSha || view.baseRefName !== marker.baseRefName)) {
            this.preflightReplays!.cancel(marker.key);
            continue;
          }
          if (open !== true || !view) continue;
          if (this.preflightReplays!.rearmOnce(marker.key, this.now())) this.audit({ event: 'preflight-replay-rearmed', pr: marker.pr, trigger: 'healthy-main' });
        }
        this.scheduleReplayAdmission();
      })().catch((e) => this.audit({ event: 'preflight-replay-rearm-failed', detail: String(e) }));
      this.pendingMainWork.push(work);
    }
    if (record.outcome !== 'success' || record.flakyRetried) this.audit({ event: 'run-detail', kind: 'main', ...detail });
    // SEC-113 D2.1: a peer's flaky list never writes flaky history or raises flaky items.
    // Main evidence (named tests that failed and passed alone) is written here and nowhere else:
    // only from a `main` verify this machine ran itself that ended `success`.
    if (source === 'local') this.noteFlaky(record, record.outcome === 'success' ? { mainEvidence: { runLog: run?.runLog ?? '', lines: run?.flakyTestLines } } : {});
    if (record.outcome === 'error') {
      // Only `failure` counts as red; an error re-queues with backoff, at most 3 times per head.
      this.retryMainError(entry);
      if (source === 'local' && !this.cfg.peerOnly) this.persistEqualTreeRetryHistory(true, attemptToken);
      return;
    }
    const current = this.mainObs.head;
    if (record.outcome === 'success') {
      const isCurrent = current !== null && (head === current || this.releaseAlias.get(current) === head);
      const coversToStart = this.mainRunOnCurrentHead === head;
      const moved = oldestUnverifiedAfterGreen(
        this.mainObs.oldestUnverifiedAt, isCurrent,
        // A peer run covers merges up to its dispatch, by THIS machine's clock (never the peer's).
        coversToStart ? (dispatchedAt ?? Date.parse(record.startedAt)) : null,
        supersededAtFor(head, this.mainSupersededAt, this.releaseAlias),
      );
      // Never later than now: a record with a skewed start time must not park the clock in the future.
      this.mainObs.oldestUnverifiedAt = moved === null ? null : Math.min(moved, this.now());
      if (!this.cfg.peerOnly) {
        const t = this.trust();
        if (source === 'local') {
          // SEC-113 D2.2: only this machine's own green moves the second clock, by the same rule.
          const movedLocal = oldestUnverifiedAfterGreen(
            t.notLocallyVerifiedAt, isCurrent,
            coversToStart ? Date.parse(record.startedAt) : null,
            supersededAtFor(head, this.mainSupersededAt, this.releaseAlias),
          );
          t.notLocallyVerifiedAt = movedLocal === null ? null : Math.min(movedLocal, this.now());
          if (coversToStart) {
            t.anchor = { head, finishedAt: record.finishedAt };
            const live = this.leaseState();
            const started = this.localMainRunLease;
            const establishesRetryHistory = cleanLocalMainCandidate && isCurrent && this.mainObs.head === head
              && started?.generation === this.mainCreditGeneration
              && live.holds && started.epoch === live.epoch && started.holder === live.holder
              && !record.borrowed && record.machineId === this.cfg.machineId
              && record.verifierVersion === this.cfg.verifierVersion && record.nodeVersion === this.cfg.nodeVersion
              && record.policyHash === this.policyHash && hasCompleteGreenGatingLanes(record);
            if (establishesRetryHistory) {
              this.retriedMainBaseline = false;
              this.equalTreeRepeatRetryFiles.clear();
              this.equalTreeRetryHistoryKnown = true;
              this.equalTreeCleanMain = { headSha: head, finishedAt: record.finishedAt };
              this.equalTreeCleanMainFresh = true;
            }
            const baselineFailedChecks = [
              ...(isCurrent ? [] : ['head-not-current']),
              ...(started ? [] : ['run-lease-not-recorded']),
              ...(started && started.generation !== this.mainCreditGeneration ? ['credit-generation-mismatch'] : []),
              ...(live.holds ? [] : ['lease-not-held']),
              ...(started && started.epoch !== live.epoch ? ['lease-epoch-mismatch'] : []),
              ...(started && started.holder !== live.holder ? ['lease-holder-mismatch'] : []),
              ...(record.borrowed ? ['result-borrowed'] : []),
              ...(record.machineId !== this.cfg.machineId ? ['machine-mismatch'] : []),
              ...(record.verifierVersion !== this.cfg.verifierVersion ? ['verifier-mismatch'] : []),
              ...(record.nodeVersion !== this.cfg.nodeVersion ? ['node-version-mismatch'] : []),
              ...(record.policyHash !== this.policyHash ? ['policy-mismatch'] : []),
              ...(hasCompleteGreenGatingLanes(record) ? [] : ['gating-lanes-incomplete']),
              ...(mainRetryDeclineReason ? [mainRetryDeclineReason] : []),
            ];
            if (baselineFailedChecks.length > 0) {
              this.mainBaselineRefusedMain = { headSha: head, at: new Date(this.now()).toISOString(), failedChecks: baselineFailedChecks,
                retriedFiles: mainRetryState.files.length, retryHistoryKnown: this.equalTreeRetryHistoryKnown };
            }
            if (isCurrent && started && started.generation === this.mainCreditGeneration
              && live.holds && started.epoch === live.epoch && started.holder === live.holder
              && !record.borrowed && record.machineId === this.cfg.machineId
              && record.verifierVersion === this.cfg.verifierVersion && record.nodeVersion === this.cfg.nodeVersion
              && record.policyHash === this.policyHash && hasCompleteGreenGatingLanes(record)
              && mainRetryDeclineReason === null && !this.retriedMainBaseline) {
              t.anchor = {
                head, finishedAt: record.finishedAt, fullEvidence: true,
                machineId: record.machineId, verifierVersion: record.verifierVersion,
                policyHash: record.policyHash, nodeVersion: record.nodeVersion,
              };
              this.localMainBaselineAt = this.now();
              this.baselinePriorityUsed = false;
              this.lastMainBaselineRequestAt = null;
              this.equalTreeMainCredits = 0;
              this.equalTreeMainCreditedHeads.clear();
            }
          }
        } else {
          // SEC-113 D2.4: remembered so a later local red on this exact head can be judged against it.
          rememberPeerGreen(t, { head, peer: record.machineId, verifierVersion: record.verifierVersion, policyHash: record.policyHash, at: this.now() });
        }
        this.saveTrust();
      }
    }
    if (source === 'local' && !this.cfg.peerOnly) {
      // SEC-113 D2.3: the refresh age is derived from this machine's own completed main runs.
      // `locallyVerified`: heads this machine recorded a main verdict for itself (green or red), the
      // only "already covered" set while main runs here, and always for release collapsing.
      const ms = Date.parse(record.finishedAt) - Date.parse(record.startedAt);
      noteLocallyVerified(this.trust(), head);
      if (Number.isFinite(ms)) noteDuration(this.trust(), ms);
      this.saveTrust();
    }
    const parentRunLease = this.localMainRunLease;
    const currentLease = this.leaseState();
    let parentEvidenceDeclineReason: string | null = null;
    if (source !== 'local') parentEvidenceDeclineReason = 'parent-result-not-local';
    else if (record.outcome !== 'success') parentEvidenceDeclineReason = 'parent-result-not-green';
    else if (this.cfg.peerOnly) parentEvidenceDeclineReason = 'peer-only-service';
    else if (this.mainRunOnCurrentHead !== head) parentEvidenceDeclineReason = 'parent-run-not-started-on-observed-head';
    else if (record.borrowed) parentEvidenceDeclineReason = 'parent-result-borrowed';
    else if (record.machineId !== this.cfg.machineId) parentEvidenceDeclineReason = 'parent-machine-mismatch';
    else if (record.verifierVersion !== this.cfg.verifierVersion) parentEvidenceDeclineReason = 'parent-verifier-mismatch';
    else if (record.nodeVersion !== this.cfg.nodeVersion) parentEvidenceDeclineReason = 'parent-node-version-mismatch';
    else if (record.policyHash !== this.policyHash) parentEvidenceDeclineReason = 'parent-policy-mismatch';
    else if (!hasCompleteGreenGatingLanes(record)) parentEvidenceDeclineReason = 'parent-gating-lanes-incomplete';
    // The parent's retry refuses the child only where it refuses the parent as a
    // baseline (a repeat, or a retry while history is unknown). A known first retry passes this line
    // and the child still has to clear every proof gate in maybeCreditEqualTreeMain.
    else if (mainRetryDeclineReason) parentEvidenceDeclineReason = mainRetryDeclineReason;
    else if (this.retriedMainBaseline && mainRetryState.files.length > 0) parentEvidenceDeclineReason = 'parent-fallback-needs-clean-run';
    else if (parentRunLease?.generation !== this.mainCreditGeneration) parentEvidenceDeclineReason = 'parent-credit-generation-mismatch';
    else if (!currentLease.holds) parentEvidenceDeclineReason = 'lease-not-held-at-parent-completion';
    else if (parentRunLease.epoch !== currentLease.epoch) parentEvidenceDeclineReason = 'parent-lease-epoch-mismatch';
    else if (parentRunLease.holder !== currentLease.holder) parentEvidenceDeclineReason = 'parent-lease-holder-mismatch';
    const localParentFullEvidence = parentEvidenceDeclineReason === null;
    const pendingChildHead = this.mainObs.head;
    if (pendingChildHead && pendingChildHead !== head && isValidSha(pendingChildHead) && !localParentFullEvidence) {
      this.audit({ event: 'main-equal-tree-credit-declined', parentHead: head, headSha: pendingChildHead, reason: parentEvidenceDeclineReason ?? 'parent-full-evidence-unavailable',
        ...(mainRetryDeclineReason && parentEvidenceDeclineReason === mainRetryDeclineReason ? { comparison: {
          field: 'parent.flakyRetried.files', retriedFiles: mainRetryState.files.slice(0, 10), repeatedFiles: repeatedMainFiles.slice(0, 10),
          retryHistoryKnown: this.equalTreeRetryHistoryKnown,
          expected: 'no retry, or a first retry while retry history is known',
        } } : {}) });
    }
    // A moved main head does not refresh the ordinary baseline unless the exact child is
    // credited below; otherwise SEC-113 still schedules a full check of the current head.
    const pendingCreditHead = localParentFullEvidence && this.mainObs.head !== head ? this.mainObs.head : null;
    if (pendingCreditHead && isValidSha(pendingCreditHead)) this.mainParentCreditPendingHead = pendingCreditHead;
    this.lateParentEvidence = localParentFullEvidence && pendingCreditHead && isValidSha(pendingCreditHead) ? {
      head, finishedAt: record.finishedAt, clean: cleanLocalMainCandidate, generation: this.mainCreditGeneration,
      epoch: currentLease.epoch ?? null, holder: currentLease.holder ?? null,
      machineId: record.machineId, verifierVersion: record.verifierVersion, policyHash: record.policyHash, nodeVersion: record.nodeVersion,
    } : null;
    this.mainRunOnCurrentHead = null;
    // A green verify hands the age over, so it is written in the same watermark write as the green head (and ends an unknown age).
    const redBefore = this.health.snapshot().redHead;
    const age = record.outcome === 'success' ? { oldestUnverifiedAt: this.mainObs.oldestUnverifiedAt } : undefined;
    const updateCredited = async (prior: string) => {
      const before = this.health.snapshot();
      const generation = this.mainCreditGeneration;
      const forward = await this.canAdvanceCreditedMain(prior, head);
      // Recheck at the write, including after an asynchronous red-head ancestry read.
      const unchanged = () => {
        const live = this.health.snapshot();
        return !this.stopped && this.mainCreditGeneration === generation && live.lastGreenHead === prior
          && live.state === before.state && live.redHead === before.redHead && this.mainObs.head === current;
      };
      if (!forward || !unchanged()) {
        this.audit({ event: 'main-green-retained', headSha: head, lastGreenHead: this.health.snapshot().lastGreenHead,
          reason: forward ? 'state-changed' : 'descendant-not-proved' });
        return 'stale' as const;
      }
      return this.health.onVerify(head, record.outcome, detail, age, unchanged);
    };
    const failed = record.outcome === 'failure' && source === 'local' && !entry.mainFailureFiles
      && !record.borrowed && this.health.isHealthy() && started?.generation === this.mainCreditGeneration
      && started.epoch === currentLease.epoch && started.holder === this.cfg.machineId ? this.mainFailure : null;
    const failedLease = failed && currentLease;
    const admitted = failed && new Map(this.queue
      .filter(q => q.kind !== 'main' && !q.remote && !q.stack && !q.peerAttempt)
      .map(q => [q, q.headSha] as const));
    const healthWrite = protectedGreen ? updateCredited(protectedGreen) : this.health.onVerify(head, record.outcome, detail, age);
    const work = healthWrite.then(async (action) => {
      // An inconclusive ancestry check cannot clear the watermark. Keep a
      // bounded retry available instead of stranding the newer main behind it.
      if (action === 'stale' && head === this.mainConfirmationHead() && !this.stopped) this.retryMainError(entry);
      if (this.health.isHealthy()) {
        this.clearMainFailure();
        if (this.strandedGreens.size > 0) {
          for (const [pr, stranded] of this.strandedGreens) {
            const retryKey = `${pr}:${stranded.headSha}`;
            if (!this.strandedStatusKeys.has(retryKey) && !this.transientHandoffReady.has(retryKey)) continue;
            this.strandedRetry.push(stranded);
            this.strandedGreens.delete(pr);
            this.strandedStatusKeys.delete(retryKey);
            this.transientHandoffReady.delete(retryKey);
          }
          this.writeStrandedKeys();
          this.reofferStranded();
        }
      }
      if (action === 'cleared') {
        // Close the main-red row so the next red opens a visibly new item (it stayed open from 20 Nov to 9 Dec).
        try { this.seams.clearSignal?.('local-verify:main-red', `main is green on ${head.slice(0, 12)}`); } catch { /* @silent-fallback-ok: the attention lifecycle still expires the row */ }
        this.tellOperator(this.mainRedNotice.onGreen(head));
      }
      const redNow = this.health.snapshot();
      if (redNow.state === 'main-red' && redNow.redHead) {
        const f = this.mainFailure ? this.holdLists(this.mainFailure) : { failingFiles: [], heldPrs: [] };
        this.tellOperator(this.mainRedNotice.onRed(redNow.redHead, f.failingFiles, f.heldPrs.length, redNow.lastGreenHead));
      }
      try {
        if (this.health.isHealthy()) this.firstPartReport.green();
        const snapshot = this.health.snapshot();
        if (snapshot.state === 'main-red' && snapshot.redHead && !this.cfg.peerOnly
          && !this.firstPartReport.hasOpenEpisode()) {
          const episode = redMainEpisode(snapshot.redHead, snapshot.lastGreenHead, this.now(), null, []);
          const records = [...this.index.values()];
          this.firstPartReport.episode(episode); // Reserve once before starting asynchronous history work.
          void Promise.resolve().then(async () => {
            const history = snapshot.lastGreenHead ? await this.seams.firstPartHistory?.(snapshot.lastGreenHead, snapshot.redHead!).catch(() => null) : null;
            this.firstPartReport.completeEpisode(redMainEpisode(episode.redHead, episode.lastGreenHead, episode.at, history, records));
          }).catch((e) => { // @silent-fallback-ok: first-part episode bookkeeping is diagnostic and cannot change verify or queue decisions
            this.audit({ event: 'first-part-episode-write-failed', detail: String(e) });
          });
        }
      } catch (e) { this.audit({ event: 'first-part-episode-write-failed', detail: String(e) }); } // @silent-fallback-ok: the write failure is recorded in the audit log
      // SEC-113 D2.4: this machine's own red on a head a peer called green (after the two-strike rerun).
      if (source === 'local' && record.outcome === 'failure' && !this.cfg.peerOnly) {
        const snap = this.health.snapshot();
        if (snap.state === 'main-red' && snap.redHead === head) this.judgePeerDisagreement(head);
      }
      if (action === 'rerun') {
        if (failed && admitted?.size && failed === this.mainFailure && failedLease?.holds && failedLease.epoch !== null
          && failedLease.holder === this.cfg.machineId && started?.generation === this.mainCreditGeneration
          && head === this.mainConfirmationHead() && !this.stopped) {
          this.spare = { failure: failed, epoch: failedLease.epoch, admitted };
        }
        this.enqueueMain(head, 'rerun');
      }
      else if (action === 'cleared') { this.recoveryLift = null; if (redBefore) await this.rerunFailures(redBefore); }
      // The parent's health is written and its retry judged (a rerun it needs is queued must-run just above and still
      // holds its landings back): its run no longer does, so the late child credit below may cross it.
      if (source === 'local' && this.localFullMainParent === head) this.localFullMainParent = null;
      if (localParentFullEvidence && pendingCreditHead) {
        try { if (action !== 'stale') await this.creditCurrentLandingAfterParentGreen(head); }
        finally {
          if (this.mainParentCreditPendingHead === pendingCreditHead) this.mainParentCreditPendingHead = null;
          if (this.lateParentEvidence?.head === head) this.lateParentEvidence = null;
        }
      }
      if (source === 'local' && !this.cfg.peerOnly) {
        const historySaved = this.persistEqualTreeRetryHistory(true, attemptToken);
        if (historySaved && retriedMain && action !== 'stale' && action !== 'rerun') {
          await this.considerRetriedMainBaseline(retriedMain, previousRetriedMain, completionRevision);
        }
      }
      this.pump(); // a hold that just lifted (or just engaged) changes what may start
    }).catch((e) => {
      if (localParentFullEvidence && pendingCreditHead) {
        // @silent-fallback-ok: clears only the pending parent credit so the queued full check still runs; the error is audited.
        if (this.mainParentCreditPendingHead === pendingCreditHead) this.mainParentCreditPendingHead = null;
        this.pump();
        this.audit({ event: 'main-equal-tree-credit-declined', parentHead: head, headSha: pendingCreditHead, reason: 'parent-health-processing-error' });
      }
      this.audit({ event: 'main-health-error', detail: e instanceof Error ? e.message : String(e) });
    }).finally(() => {
      // The parent's result is decided (health written, retry judged, late child credit tried): landings on it
      // are no longer held back by the run itself. A must-run rerun it queued keeps holding them (parentResultPending).
      if (source === 'local' && this.localFullMainParent === head) this.localFullMainParent = null;
    });
    this.pendingMainWork.push(work);
  }

  /**
   * Parent continuity veto (Scaling rule A, 10016eb8 / c4d96e6c / 108e869e): the landing parent `baseSha`
   * (or the head a certified release `baseSha` collapses into) has this machine's own full main run in
   * flight or awaiting its decision, or a queued must-run recheck. Its result decides, a repeat-retry refusal
   * included, so a landing on it is not credited past it. An ordinary replaceable queued-only parent does not veto.
   */
  private parentResultPending(baseSha: string): boolean {
    const names = (h: string) => h === baseSha || this.releaseAlias.get(baseSha) === h;
    if (this.localFullMainParent !== null && names(this.localFullMainParent)) return true;
    return this.queue.some((entry) => entry.kind === 'main' && !entry.remote && entry.explicitRerun === true && names(entry.headSha));
  }

  /**
   * Red → green (or the repair landed): re-run the PR verifies that failed AGAINST the red main,
   * once per red episode, oldest first, up to the queue cap; overflow stays failed and is logged.
   * Only a PR's latest record counts, and only when its base was the red head or built on it: a
   * failure on a green base is the PR's own (2026-12-09: #4478, #4480 and #4488 were all re-queued
   * whether the red main had touched them or not).
   */
  private async rerunFailures(redHead: string): Promise<void> {
    if (this.rerunDoneFor === redHead) return;
    this.rerunDoneFor = redHead;
    const all = [...this.index.values()].filter((r) => r.kind === undefined);
    const latest = new Map<number, LocalVerifyRecord>();
    for (const r of all) { const l = latest.get(r.pr); if (!l || r.finishedAt > l.finishedAt) latest.set(r.pr, r); }
    const failed = [...latest.values()]
      .filter((r) => r.outcome === 'failure')
      .sort((a, b) => (a.finishedAt < b.finishedAt ? -1 : a.finishedAt > b.finishedAt ? 1 : 0));
    // Confirmed descendants of the red head go first, then unknown ancestry: when ancestry reads
    // fail, old unrelated failures must not fill the queue cap ahead of the red episode's own
    // (Scaling review of 0dd8c906, 10 Dec 2026). Each group keeps its oldest-first order.
    const confirmed: LocalVerifyRecord[] = [];
    const unknown: LocalVerifyRecord[] = [];
    for (const r of failed) {
      const anc = r.baseSha === redHead ? true : await (this.seams.isAncestor?.(redHead, r.baseSha) ?? Promise.resolve(null)).catch(() => null);
      // Unknown ancestry re-runs (Scaling: skipping it would leave a red-caused failure un-retried for the episode).
      if (anc === true) confirmed.push(r);
      else if (anc === false) this.audit({ event: 'rerun-after-green-skipped', pr: r.pr, headSha: r.headSha, baseSha: r.baseSha, redHead });
      else unknown.push(r);
    }
    const seen = new Set<number>();
    for (const r of [...confirmed, ...unknown]) {
      if (seen.has(r.pr)) continue;
      seen.add(r.pr);
      // Skipped at the ordinary cap BEFORE asking (an overflow is audited and left failed, as
      // before). Below the cap the re-run is not held back by the waiting list (fb-7fde7f49-8ee).
      if (this.prQueueLength() >= this.queueCap()) {
        this.audit({ event: 'rerun-after-green-overflow', pr: r.pr, headSha: r.headSha });
        continue;
      }
      const res = await this.request(r.pr, { explicit: true, force: true, rerunAfterGreen: true });
      this.audit({ event: 'rerun-after-green', pr: r.pr, result: res.ok ? res.status : res.code });
    }
  }

  // ---- first parts: the list, the assignment, the verdict check (spec local-verify-likely-failing-first.md) ----

  /** Late-bind `monitoring.localVerify.likelyFailingFirst` (`off` | `on` | `alternate`; absent ⇒ off). Read at the start of each verify this machine runs. */
  setLikelyFailingFirst(fn: (() => unknown) | null): void { this.likelyFailingFirstSetting = fn; }

  /** Late-bind the writer that sets `monitoring.localVerify.likelyFailingFirst` to `off` on this machine (the verdict check's brake). */
  setLikelyFailingFirstOff(fn: (() => void) | null): void { this.likelyFailingFirstOff = fn; }

  /**
   * This machine's setting as it applies now. An unreadable setting is `off` (today's behaviour).
   */
  likelyFailingFirst(): FirstPartSetting {
    let value: unknown = 'off';
    try { value = this.likelyFailingFirstSetting?.() ?? 'off'; }
    catch { /* An unreadable setting uses the existing off default. */ }
    const setting = parseFirstPartSetting(value);
    try { this.firstPartReport.readSetting(setting); }
    catch (e) { this.audit({ event: 'first-part-marker-write-failed', detail: String(e) }); }
    return setting;
  }

  /**
   * The files a pull request failed finally on in its previous verify (the newest record this
   * coordinator holds for it, whatever its head), at most 3. A file whose re-run alone was cut
   * off by another lane's failure is left out: a cut-off re-run is no evidence that it fails.
   */
  previousFailures(pr: number): string[] {
    let latest: LocalVerifyRecord | null = null;
    for (const r of this.index.values()) {
      if (r.pr !== pr || r.kind === 'main') continue;
      if (!latest || Date.parse(r.finishedAt) > Date.parse(latest.finishedAt)) latest = r;
    }
    if (!latest || latest.outcome !== 'failure' || !Array.isArray(latest.failedFiles)) return [];
    const cut = new Set(latest.rerunCutOff ?? []);
    return latest.failedFiles.filter((f) => !cut.has(f)).slice(0, FIRST_PART_LIMITS.previousMax);
  }

  /**
   * What the coordinator attaches to a verify of `pr`: its assignment (drawn when it was first
   * queued, kept for every later verify), its previous failures, and the 90 listed files that
   * failed for the most different pull requests other than this one. Built whether or not the
   * setting is on anywhere, so the list is ready when a switch is turned on.
   */
  firstPartFor(pr: number): { group: FirstPartGroup; previous: string[]; list: string[] } {
    return { group: this.firstPartGroups.assign(pr), previous: this.previousFailures(pr), list: this.likelyFailing.listFor(pr) };
  }

  /**
   * The two request fields a hand-off to a peer carries: the assignment, and (only when not
   * empty) the list in use with the previous failures, at most 100 paths. A path over 300
   * characters is left out with an audit row; that file runs in its lane as usual.
   */
  private firstPartWire(pr: number): { firstPartGroup: FirstPartGroup; likelyFailing?: LikelyFailingWire } {
    const fp = this.firstPartFor(pr);
    const { field, dropped } = boundLikelyFailingWire(fp.list, fp.previous);
    if (dropped.length > 0) this.audit({ event: 'likely-failing-path-too-long', pr, count: dropped.length, paths: dropped.slice(0, 5).map((x) => boundedHead(x, 400)) });
    return { firstPartGroup: fp.group, ...(field ? { likelyFailing: field } : {}) };
  }

  /** The `likelyFailingFirst` block of a run input, plus start evidence; off omits the block but retains evidence. */
  private firstPartInput(entry: QueueEntry): { likelyFailingFirst?: FirstPartInput; firstPartEvidence?: FirstPartEvidence } {
    if (entry.kind === 'main') return {};
    const setting = this.likelyFailingFirst();
    // A peer run uses what the coordinator sent (a peer never builds its own list); with no
    // assignment sent, a pull request counts as `without`.
    const src = entry.peerAttempt
      ? { group: entry.peerFirstPartGroup ?? null, previous: entry.peerLikelyFailing?.previous ?? [], list: entry.peerLikelyFailing?.list ?? [] }
      : this.firstPartFor(entry.pr);
    const evidence: FirstPartEvidence = { setting, group: src.group ?? 'without', ran: false };
    return { firstPartEvidence: evidence, ...(setting === 'off' ? {} : {
      likelyFailingFirst: { setting, ...(src.group ? { group: src.group } : {}), previous: src.previous, list: src.list },
    }) };
  }

  likelyFailingFirstStatus() {
    const report = this.firstPartReport.counts();
    return { setting: this.likelyFailingFirst(), list: this.likelyFailing.info(), open: report.open, overdue: report.overdue };
  }

  /** Record evidence only on the machine that ran this verify. */
  private noteFirstPart(f: Pick<InFlight, 'runInput'> & { token?: string }, result: unknown): void {
    const r = result as { kind?: unknown; record?: LocalVerifyRecord; firstPart?: FirstPartSummary; observation?: ObservationDetail } | null;
    if (!r || r.kind !== 'record' || !r.record || r.record.kind === 'main') return;
    const rec = r.record;
    const evidence = rec.firstPart ?? f.runInput?.firstPartEvidence ?? { setting: 'off', group: 'without', ran: false };
    try {
      // A short run (tests and documents only) ran a selection: its minutes are no reference for the trial's comparison.
      if (!rec.shortRun) this.firstPartReport.observe(observation(rec, rec.attempt?.id ?? f.token ?? `${rec.pr}:${rec.startedAt}`, evidence, r.observation));
      this.firstPartReport.daily(() => {
        if (!this.likelyFailingFirstOff) throw new Error('config writer unavailable');
        this.likelyFailingFirstOff();
        if (parseFirstPartSetting(this.likelyFailingFirstSetting?.()) !== 'off') throw new Error('config write did not persist off');
      }, (detail) => this.seams.signal?.(`local-verify:first-part-cost-limit:${String(detail.trial)}`, detail));
    } catch (e) { this.audit({ event: 'first-part-observation-write-failed', detail: String(e) }); }
    if (r.firstPart) this.audit({ event: 'first-part', pr: rec.pr, headSha: rec.headSha, ...r.firstPart, outcome: rec.outcome, minutes: Math.round((Date.parse(rec.finishedAt) - Date.parse(rec.startedAt)) / 6000) / 10 });
  }

  private armOrderedSolo(entry: QueueEntry, marker: RemoteMarker): boolean {
    const r = this.pairs.forHead(entry.pr, entry.headSha);
    return !r || this.pairs.armRepeat(r, marker);
  }

  /**
   * THE completion path: the only writer of the journal and the index.
   * Validates, appends, indexes, then derives records for queued PRs that share
   * the execution key (dedupe by merge-tree inputs).
   */
  private complete(record: LocalVerifyRecord, source: 'run' | 'derived' | 'peer', startHelper: string | null = null,
    signedImport?: { res: Extract<PeerResult, { state: 'done' }>; m: RemoteMarker },
    stackedPromotion?: { hold: { pr: number; headSha: string; since: number }; candidate: StackedMergeCandidate },
    firstObservedAt?: number | null): LocalVerifyRecord | null {
    // A run or derived result carries only the coordinator's own first sighting of this PR and SHA (never a
    // copied PR's, never one later than the verdict). A signed peer import stays the exact signed record, and a
    // stacked promotion publishes the exact provisional object the proof checked: neither is stamped here.
    if (!signedImport && !stackedPromotion) {
      const observed = typeof firstObservedAt === 'number' && firstObservedAt <= Date.parse(record.finishedAt) ? firstObservedAt : undefined;
      if (observed !== undefined || record.firstObservedAt !== undefined) record = { ...record, firstObservedAt: observed };
    }
    const asSigned = record;
    const v = validateRecord(record);
    if (!v.ok || record.repo !== this.cfg.repo) {
      this.audit({ event: 'record-rejected', pr: record.pr, errors: v.ok ? ['repo'] : v.errors });
      return null;
    }
    // The record check validates a borrowed helper's id by format; whether it is a known machine is checked here,
    // where this machine's own run is imported (a peer's record is checked in importRefusal before it gets here).
    // The helper named when the run started is known for its own record even if the setting was switched off since.
    if (record.borrowed && source === 'run' && record.borrowed.helper !== startHelper && !this.borrowedCall('known-helper', (b) => b.knownHelper(record.borrowed!.helper), false)) {
      this.audit({ event: 'record-rejected', pr: record.pr, errors: ['borrowed-helper-unknown'] });
      return null;
    }
    // Stacked start, defence in depth: a stacked run's results go through stackFinish(), never
    // here. A record of an open stack's dependent tested on its pinned base PR head reaches the
    // journal, the index, the cache, status and the merge line ONLY through a proven promotion.
    const openStack = record.kind !== 'main' ? this.stackIntents.get(`${record.pr}:${record.headSha}`) : undefined;
    if (!stackedPromotion && this.stackDependencyBlocks(record.pr, record.headSha)) {
      this.audit({ event: 'record-rejected', pr: record.pr, headSha: record.headSha, source, errors: ['stack-dependency-held'] });
      return null;
    }
    if (!stackedPromotion && openStack && record.baseSha === openStack.baseHeadSha) {
      this.audit({ event: 'record-rejected', pr: record.pr, headSha: record.headSha, source, errors: ['stacked-record-outside-proof'] });
      return null;
    }
    const enforcedRed = record.preflight?.mode === 'enforce' && record.preflight.outcome === 'red' && record.preflight.reason === 'preflight-red';
    if (enforcedRed) {
      try {
        if (!this.preflightReplays) throw new Error('replay store unavailable');
        this.preflightReplays.ensureRed(record, this.now()); // durable BEFORE the red journal record
      } catch (e) {
        this.audit({ event: 'preflight-replay-persist-failed', pr: record.pr, detail: e instanceof Error ? e.message : String(e) });
        record = { ...record, outcome: 'error', errorStep: 'preflight-replay-persist', preflight: undefined };
      }
    }
    const line: JournalLine = { v: 1, writtenAt: new Date(this.now()).toISOString(), source, record };
    fs.mkdirSync(path.dirname(this.journalPath), { recursive: true });
    fs.appendFileSync(this.journalPath, JSON.stringify(line) + '\n'); /* state-registry: local-verify-journal */
    const key = recordKey(record.repo, record.pr, record.headSha, record.baseRefName);
    this.index.set(key, record);
    if (record.kind !== 'main') this.settleFailureRerun(record, source);
    const owed=this.pairs.forHead(record.pr,record.headSha);
    if (owed && this.pairs.outcome(owed).disposition==='fallback' && !stackedPromotion
        && !openStack && source!=='derived' && record.outcome!=='error' && record.baseRefName==='main'
        && record.baseSha!==owed.child.dispatched.baseSha && record.attempt?.id!==owed.child.attemptId
        && !signedImport?.m.dispatched.stackPin && !record.shortRun && !record.borrowed
        && (record.outcome==='failure' || hasCompleteGreenGatingLanes(record))) {
      this.pairs.completeRepeat(owed,record);
    }
    // Stacked start: a base's green is retained on its open stacks NOW, before the merge offer below
    // can land it (a merged base leaves the index at the next rebuild).
    if (this.stackIntents.size > 0) this.retainStackBaseGreen(record);
    // Provenance only for a verified peer import whose journal line is the exact signed record
    // (a rewrite to an error is a new object and gets none). Before every reader below.
    if (signedImport && source === 'peer' && record === asSigned) this.recordSignedImportProof(record, signedImport.res, signedImport.m);
    if (!enforcedRed) {
      const replay = this.preflightReplays?.get(replayKey(record));
      if (replay?.state === 'running') {
        try { this.preflightReplays?.finished(replay.key, this.now(), record.outcome); }
        catch (e) { this.audit({ event: 'preflight-replay-finish-persist-failed', pr: record.pr, detail: String(e) }); }
      } else if (replay && record.outcome !== 'error') {
        try { this.preflightReplays?.completeFromJournal(replay.key, this.now()); }
        catch (e) { this.audit({ event: 'preflight-replay-completion-persist-failed', pr: record.pr, detail: String(e) }); }
      }
      if (record.outcome === 'success' && (record.preflight?.outcome === 'red' || replay)) {
        this.audit({ event: 'preflight-false-red', pr: record.pr, headSha: record.headSha, baseSha: record.baseSha,
          mode: record.preflight?.outcome === 'red' ? 'observe' : 'enforce',
          repeatedFailedFile: record.preflight?.repeatedFailedFile ?? null });
      }
    }
    this.audit({ event: 'record', source, pr: record.pr, headSha: record.headSha, baseSha: record.baseSha, outcome: record.outcome, errorStep: record.errorStep });
    // The likely-failing list learns from every verify of a change this coordinator records, its
    // own or a peer's: the files it failed finally on. Not a derived copy (no verify ran for it),
    // and never a file whose re-run alone was cut off by another lane's failure.
    if (source !== 'derived' && record.kind !== 'main' && record.outcome === 'failure' && Array.isArray(record.failedFiles)) {
      const cut = new Set(record.rerunCutOff ?? []);
      const counted = record.failedFiles.filter((f) => !cut.has(f));
      if (counted.length > 0) this.likelyFailing.record({ pr: record.pr, files: counted, at: Date.parse(record.finishedAt) });
      const shared = this.sharedFailures.note(this.mainObs.head, { pr: record.pr, baseSha: record.baseSha, files: counted }, this.now());
      if (shared) this.onSharedFailure(shared, counted);
    }
    this.seams.onRecord?.(record);
    const order = record.kind !== 'main' && record.outcome === 'success' && this.queueControlsOn()
      ? this.operator.frontOrder(record.pr) : 0;
    if (stackedPromotion) this.offerStackedPromotion(record, stackedPromotion);
    else this.offerMerge(record);
    if (order && (this.repairingBase.has(record)
      || (this.mergeHold?.pr === record.pr && this.mergeHold.headSha === record.headSha))) {
      this.decidingFront.set(record, order);
    } else this.operatorOnResult(record);
    if (enforcedRed || this.preflightReplays?.get(replayKey(record))?.state === 'retryable-error') this.scheduleReplayAdmission();
    if (record.outcome !== 'error') {
      const ek = executionKey(record.headSha, record.baseSha);
      if (source === 'run' && record.preflight?.reason !== 'preflight-red') this.execIndex.set(ek, record);
      if (this.pairs.forAttempt(record.attempt?.id)) return record;
      if (record.preflight?.reason === 'preflight-red') return record; // another PR cannot inherit this liveness-costly early red
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const e = this.queue[i];
        if (!e.remote && !e.stack && e.headSha === record.headSha && e.baseSha === record.baseSha && !(e.pr === record.pr && e.baseRefName === record.baseRefName)) {
          this.queue.splice(i, 1);
          this.complete({ ...record, pr: e.pr, baseRefName: e.baseRefName }, 'derived', null, undefined, undefined, e.firstObservedAt);
        }
      }
      this.persistQueue();
    }
    return record;
  }

  // ---- operator queue controls (spec local-verify-queue-controls.md) ----
  //
  // Two controls, hold and front, that take effect at once and never touch a running verify.
  // The operator's choices live per PR number in `operatorQueue.ts`; everything here reads
  // them at the moment it admits, orders, starts or hands off work. Off unless the live
  // switch is `true`: with it off the records are kept but nothing below applies them.

  /** Late-bind the live `monitoring.localVerify.queueControls` switch. Absent ⇒ off; on only for a real `true`. */
  setQueueControlsEnabled(fn: (() => boolean) | null): void { this.queueControlsEnabled = fn; }

  queueControlsOn(): boolean {
    try { return this.queueControlsEnabled ? this.queueControlsEnabled() === true : false; } catch { return false; } // @silent-fallback-ok: an unreadable switch reads as off (the queue as it was before the controls)
  }

  get operatorQueuePath(): string { return this.operator.path; }

  /**
   * Late-bind how a notice reaches the session that operates the line (an agent message to the
   * session named in `monitoring.localVerify.operatorSession`). `sent` is true only when the
   * message router reports the message delivered; anything else (no session set, queued for a
   * session that is not running, a failure, a throw) falls back to an attention item.
   */
  setOperatorNotifier(fn: ((m: { subject: string; body: string }) => Promise<{ sent: boolean; phase?: string | null }>) | null): void { this.operatorNotifier = fn; }
  private operatorNotifier: ((m: { subject: string; body: string }) => Promise<{ sent: boolean; phase?: string | null }>) | null = null;

  /** Held by the operator right now: the switch is on and the change has a hold that is not being released. */
  private operatorHeld(pr: number): boolean {
    return this.queueControlsOn() && this.operator.isHeld(pr);
  }

  /**
   * The ONE order of the queue, used by the coordinator's own choice (which passes the queue
   * itself: sorted in place, as before the controls) and by the hand-off to a peer (which
   * passes a copy). First the order as it always was: priority, FIFO within a level, an aged
   * PR at the throughput level. Then, with the switch on, the fronted changes are taken to
   * the front of the CHANGES, most recently fronted first; a `main` verify keeps its place.
   * The marks never reorder the queue itself and nothing is written into an entry's priority,
   * so a change that is unfronted is back in its ordinary place.
   */
  private orderQueue(list: QueueEntry[], now: number): QueueEntry[] {
    list.sort((a, b) => effectivePriority(b, now) - effectivePriority(a, now));
    if (!this.queueControlsOn() || !this.operator.anyFront()) return list;
    const mark = (e: QueueEntry) => (e.kind === 'main' ? 0 : this.operator.frontOrder(e.pr));
    const fronted = list.filter((e) => mark(e) > 0);
    if (fronted.length === 0) return list;
    fronted.sort((a, b) => mark(b) - mark(a));
    return [...list.filter((e) => e.kind === 'main'), ...fronted, ...list.filter((e) => e.kind !== 'main' && mark(e) === 0)];
  }

  /** A verify of this change is running: in flight here, or reserved by a peer. The controls never touch it. */
  private operatorRunning(pr: number): 'here' | 'peer' | null {
    const f = this.inFlight;
    if (f && !f.cancelled && f.entry.kind !== 'main' && !f.entry.peerAttempt && f.entry.pr === pr) return 'here';
    return this.queue.some((e) => e.kind !== 'main' && e.pr === pr && !!e.remote) ? 'peer' : null;
  }

  /** Queued or running here (placing a change that is already placed changes nothing). */
  private operatorPresent(pr: number): boolean {
    const f = this.inFlight;
    return this.queue.some((e) => e.kind !== 'main' && e.pr === pr)
      || (!!f && !f.cancelled && f.entry.kind !== 'main' && !f.entry.peerAttempt && f.entry.pr === pr);
  }

  /** Places of the operator overflow in use: entries a front or a release admitted over the cap that are still queued. */
  private operatorOverflowUsed(): number {
    return this.operator.overflowUsed(new Set(this.queue.filter((e) => e.kind !== 'main').map((e) => e.pr)));
  }

  /** How many more entries a restore may bring back: the operator overflow, when it is or was in use. */
  private operatorRestoreAllowance(): number {
    return this.queueControlsOn() || this.operator.overCapCount() > 0 ? OPERATOR_QUEUE_LIMITS.overflow : 0;
  }

  private operatorRefusal(pr: number): OperatorRefusal | null {
    if (!this.queueControlsOn()) return 'disabled';
    if (this.cfg.peerOnly) return 'peer-only';
    if (this.stopped) return 'stopping';
    if (!isValidPr(pr)) return 'invalid-pr';
    return null;
  }

  private savedEntryOf(e: QueueEntry): SavedQueueEntry {
    // A held stacked entry loses its stack (the next tick ends it): it returns ordinary, on the pinned main, re-read before start.
    return {
      headSha: e.headSha, baseSha: e.stack ? e.stack.observedMainSha : e.baseSha, baseRefName: e.baseRefName, firstQueuedAt: e.firstQueuedAt, firstObservedAt: e.firstObservedAt,
      attempts: e.attempts, errorRetries: e.errorRetries, starvedRaised: e.starvedRaised,
      ...(e.firstRefusedAt !== undefined ? { firstRefusedAt: e.firstRefusedAt } : {}),
      ...(e.pausedMs ? { pausedMs: e.pausedMs } : {}),
      ...(e.baseResolvedAt && !e.stack ? { baseResolvedAt: e.baseResolvedAt } : {}),
      ...(e.interruptions ? { interruptions: e.interruptions } : {}),
      ...(e.resumeFirst ? { resumeFirst: true as const } : {}),
      ...(e.priority === QUEUE_PRIORITY.mergeThroughput ? { priority: e.priority } : {}),
      ...(e.remoteAttempts ? { remoteAttempts: e.remoteAttempts } : {}),
      ...(e.preflightBypassRetry ? { preflightBypassRetry: true as const } : {}),
        ...(e.ruleTestsBypassRetry ? { ruleTestsBypassRetry: true as const } : {}),
      ...(e.preflightRediscoverable ? { preflightRediscoverable: true as const } : {}),
    };
  }

  /** The entry a hold took out, as it goes back: everything it carried, and the held time counted as paused (not as waiting). */
  private entryFromSaved(pr: number, s: SavedQueueEntry, heldMs: number): QueueEntry {
    const pausedMs = (s.pausedMs ?? 0) + Math.max(0, heldMs);
    return {
      id: crypto.randomBytes(6).toString('hex'), pr, headSha: s.headSha, baseSha: s.baseSha, baseRefName: s.baseRefName,
      firstQueuedAt: s.firstQueuedAt, firstObservedAt: s.firstObservedAt, attempts: s.attempts, errorRetries: s.errorRetries, starvedRaised: s.starvedRaised,
      priority: s.priority === QUEUE_PRIORITY.mergeThroughput ? QUEUE_PRIORITY.mergeThroughput : QUEUE_PRIORITY.ordinary,
      // In memory only on a live entry: the next request for the change re-reads its files and text.
      files: null, text: '',
      ...(s.firstRefusedAt !== undefined ? { firstRefusedAt: s.firstRefusedAt } : {}),
      ...(pausedMs > 0 ? { pausedMs } : {}),
      ...(s.baseResolvedAt ? { baseResolvedAt: s.baseResolvedAt } : {}),
      ...(s.interruptions ? { interruptions: s.interruptions } : {}),
      ...(s.resumeFirst ? { resumeFirst: true as const } : {}),
      ...(s.remoteAttempts ? { remoteAttempts: s.remoteAttempts } : {}),
      ...(s.preflightBypassRetry ? { preflightBypassRetry: true as const } : {}),
      ...(s.ruleTestsBypassRetry ? { ruleTestsBypassRetry: true as const } : {}),
      ...(s.preflightRediscoverable ? { preflightRediscoverable: true } : {}),
    };
  }

  /**
   * Move a held change's queue entry and waiting-list place into its hold record. The operator
   * file is written BEFORE the entry leaves the queue; when that write fails the entry stays
   * where it is (the start check and the dispatch check still refuse it). An entry a peer has
   * reserved is running and is left alone.
   */
  private takeToHeld(pr: number, why: 'hold' | 'found-queued'): 'queue' | 'waiting-list' | null {
    const rec = this.operator.get(pr);
    if (!rec?.hold || rec.hold.releasing) return null;
    const idx = this.queue.findIndex((e) => e.kind !== 'main' && e.pr === pr && !e.remote && !e.peerAttempt);
    const waiter = this.waiting.get(pr);
    if (idx < 0 && !waiter) return null;
    const before = this.operator.copyOf(pr);
    const h = rec.hold;
    if (idx >= 0) {
      const saved = this.savedEntryOf(this.queue[idx]);
      // The first time the change queued is kept across every trip in and out of the queue.
      if (h.entry) saved.firstQueuedAt = Math.min(saved.firstQueuedAt, h.entry.firstQueuedAt);
      h.entry = saved;
    }
    if (waiter) h.waiter = { firstRefusedAt: waiter.firstRefusedAt, lastOfferedAt: waiter.lastOfferedAt, refusals: waiter.refusals, ...(waiter.head ? { head: waiter.head } : {}), ...(waiter.explicit ? { explicit: true as const } : {}) };
    h.takenAt = this.now();
    if (!this.operator.persist()) { this.operator.restore(pr, before); return null; }
    if (idx >= 0) this.queue.splice(idx, 1);
    if (waiter) this.waiting.remove(pr, 'held');
    const from = idx >= 0 ? 'queue' as const : 'waiting-list' as const;
    this.audit({ event: 'operator-held-out', pr, from, why });
    return from;
  }

  /**
   * The one rule that covers every gap: whenever a queue entry (or a waiting-list place) is
   * found for a held change, at boot or when the service next looks for work, it moves to held.
   * This is how a run that comes back without a result (an interruption, an error re-run, a
   * peer attempt abandoned on a restart) goes to held instead of back to the queue.
   */
  private sweepOperatorHeld(): void {
    if (this.restoring || this.cfg.peerOnly || !this.queueControlsOn() || !this.operator.anyHold()) return;
    let moved = false;
    for (const r of this.operator.held()) {
      if (r.hold!.releasing) continue;
      if (this.takeToHeld(r.pr, 'found-queued') === 'queue') moved = true;
    }
    if (moved) this.persistQueue();
  }

  /** A request arrived for a held change: the hold remembers it, durably, so a release admits the change. */
  private noteOperatorWanted(pr: number, how: 'explicit' | 'watcher'): void {
    const h = this.operator.get(pr)?.hold;
    if (!h || h.wanted === 'explicit' || h.wanted === how) return;
    h.wanted = how;
    this.operator.persist();
  }

  /** A change closed or merged: its hold and its front mark are dropped. */
  private operatorOnClosed(pr: number): void {
    this.operatorSeen.delete(pr);
    if (!this.operator.drop(pr)) return;
    this.operator.persist();
    this.audit({ event: 'operator-record-dropped', pr, reason: 'closed' });
  }

  private endOperatorFront(pr: number, why: string): void {
    this.operatorSeen.delete(pr);
    if (!this.operator.get(pr)?.front) return;
    this.operator.clearFront(pr);
    this.operator.persist();
    this.audit({ event: 'operator-front-ended', pr, why });
  }

  /**
   * The front mark ends when the change gets a result, pass or fail, for its CURRENT commit and
   * target branch (the result index's key), from a verify that ran or from a derived record.
   * Not at a start: an interrupted run, an error re-run or an abandoned peer attempt comes back
   * first. A result for an older commit or another target branch leaves the mark alone.
   */
  private operatorOnResult(record: LocalVerifyRecord): void {
    if (record.kind === 'main' || !this.queueControlsOn()) return;
    const pr = record.pr;
    const order = this.operator.frontOrder(pr);
    if (order === 0) return;
    const work: Promise<void> = (async () => {
      const view = await this.readCoordinatorPr(pr).catch(() => null);
      const current = view ? { headSha: view.headRefOid, baseRefName: view.baseRefName } : (this.operatorSeen.get(pr) ?? null);
      if (current && (current.headSha !== record.headSha || current.baseRefName !== record.baseRefName)) return;
      // An error that is being re-run has given no result yet.
      if (record.outcome === 'error' && this.operatorPresent(pr)) return;
      if (this.operator.frontOrder(pr) !== order) return; // fronted again meanwhile
      this.endOperatorFront(pr, `result:${record.outcome}`);
    })().catch((e) => this.audit({ event: 'operator-front-result-error', pr, detail: e instanceof Error ? e.message : String(e) }));
    this.pendingMainWork.push(work);
    void work.finally(() => { const i = this.pendingMainWork.indexOf(work); if (i >= 0) this.pendingMainWork.splice(i, 1); });
  }

  /**
   * An unreadable operator file is reported at once, one time: the previous good copy was used
   * (the most recent change may be missing), or nothing could be read and no hold is in force.
   */
  private reportOperatorLoad(): void {
    if (this.operatorLoadReported) return;
    this.operatorLoadReported = true;
    const r = this.operator.loadReport();
    // Records that were readable only in part: a lost hold or front mark, or a hold that lost what it had saved. Never audit-only.
    const issues = this.operator.loadIssues();
    const lost = issues.filter((i) => i.what === 'hold-dropped' || i.what === 'front-dropped' || i.what === 'record-dropped');
    const stripped = issues.filter((i) => i.what === 'saved-entry-dropped' || i.what === 'saved-waiter-dropped');
    const names = (list: typeof issues) => [...new Set(list.map((i) => (i.pr === null ? 'a record with no usable number' : `PR #${i.pr}`)))].join(', ');
    const partial = issues.length === 0 ? '' : ` Part of the list was damaged.${lost.length ? ` A hold or front mark was lost for: ${names(lost)}; those changes are not held now, so set them again.` : ''}${stripped.length ? ` Still held, but what the hold had saved (the place in the queue, a pending re-test) was lost for: ${names(stripped)}; after a release, request those changes again.` : ''}`;
    const key = `local-verify:operator-file-unreadable:${new Date(this.now()).toISOString()}`;
    if (r.status !== 'restored-from-previous' && r.status !== 'lost') {
      if (issues.length === 0) return;
      this.audit({ event: 'operator-file-unreadable', used: 'file-in-part', lost: lost.map((i) => i.pr), savedLost: stripped.map((i) => i.pr) });
      this.signal(key, {
        note: `The file that remembers which changes are held back from testing could be read only in part.${partial}`,
        used: 'file-in-part', lost: lost.map((i) => i.pr), savedLost: stripped.map((i) => i.pr),
      });
      return;
    }
    if (r.status === 'restored-from-previous') {
      const list = r.holds.length ? r.holds.map((h) => `PR #${h.pr} (${h.reason})`).join('; ') : 'none';
      this.audit({ event: 'operator-file-unreadable', used: 'previous-copy', held: r.holds.map((h) => h.pr), fronted: r.fronted });
      this.signal(key, {
        note: `The file that remembers which changes are held back from testing could not be read, so its previous copy is in use. Held now: ${list}. Moved to the front now: ${r.fronted.length ? r.fronted.map((p) => `PR #${p}`).join(', ') : 'none'}. The most recent hold, release or front may be missing: check this list and set it again if it is.${partial}`,
        used: 'previous-copy', held: r.holds.map((h) => h.pr), fronted: r.fronted,
      });
      return;
    }
    this.audit({ event: 'operator-file-unreadable', used: 'nothing', held: [], fronted: [] });
    this.signal(key, {
      note: 'The file that remembers which changes are held back from testing could not be read, and neither could its previous copy. No change is held and none is moved to the front now, so held changes may be tested. Set the holds again.',
      used: 'nothing',
    });
  }

  /** Room for one more record: changes GitHub reports closed or merged are dropped first. */
  private async makeOperatorRoom(pr: number): Promise<boolean> {
    if (this.operator.hasRoomFor(pr)) return true;
    for (const r of this.operator.records()) {
      const open = await this.seams.isPrOpen(r.pr).catch(() => null);
      if (open === false) this.operatorOnClosed(r.pr);
    }
    return this.operator.hasRoomFor(pr);
  }

  /**
   * Hold a change: it is out of the queue and the waiting list and is not admitted until it is
   * released. A verify of it that is already running, here or on a peer, is left alone
   * (`running: true`). After the room check nothing here waits, so a hold and the final step of
   * a start or a peer reservation cannot interleave: whichever runs first decides both this
   * answer and whether the verify starts.
   */
  async operatorHold(a: { pr: number; by: string; reason: string; until?: number }): Promise<OperatorHoldResult> {
    const refused = this.operatorRefusal(a.pr);
    if (refused) return { ok: false, code: refused };
    // Checked before anything is stored: a time a Date cannot hold could be neither shown nor audited.
    if (a.until !== undefined && !isValidTime(a.until)) return { ok: false, code: 'invalid-time' };
    if (this.restoring) await this.restoring.catch(() => undefined);
    this.reportOperatorLoad();
    if (!(await this.makeOperatorRoom(a.pr))) {
      this.audit({ event: 'operator-file-full', pr: a.pr, by: a.by, records: this.operator.size() });
      return { ok: false, code: 'operator-file-full' };
    }
    if (this.stopped) return { ok: false, code: 'stopping' };
    const before = this.operator.copyOf(a.pr);
    const rec = this.operator.ensure(a.pr);
    const old = rec.hold;
    const alreadyHeld = !!old && !old.releasing;
    const until = a.until !== undefined ? { until: a.until } : {};
    if (alreadyHeld && old) {
      // Held already: who, why and until are updated; what the hold took out stays as it is.
      const { until: _oldUntil, reminded: _oldReminded, ...kept } = old; void _oldUntil;
      rec.hold = { ...kept, by: a.by, reason: a.reason, ...until, ...(_oldReminded && a.until === old.until ? { reminded: true as const } : {}) };
    } else {
      // New, or a release that had not placed the change yet: what was saved stays saved.
      rec.hold = {
        by: a.by, reason: a.reason, at: this.now(), ...until,
        ...(old?.entry ? { entry: old.entry } : {}), ...(old?.waiter ? { waiter: old.waiter } : {}),
        ...(old?.takenAt !== undefined ? { takenAt: old.takenAt } : {}), ...(old?.wanted ? { wanted: old.wanted } : {}),
      };
    }
    if (!this.operator.persist()) { this.operator.restore(a.pr, before); return { ok: false, code: 'state-unwritable' }; }
    const running = this.operatorRunning(a.pr);
    this.audit({
      event: 'operator-hold', pr: a.pr, by: a.by, reason: a.reason, running: running ?? false, alreadyHeld,
      ...(a.until !== undefined ? { until: safeIso(a.until) } : {}),
    });
    const removed = this.takeToHeld(a.pr, 'hold');
    if (removed === 'queue') this.persistQueue();
    this.pump(); // the freed place is filled by the queue's usual rules; something else may start now
    return { ok: true, pr: a.pr, held: true, alreadyHeld, running: running !== null, ...(running ? { where: running } : {}), removed };
  }

  /**
   * Release a hold and put back exactly what it took out: the saved queue entry (its first
   * queued time, any pending re-test it carried), the waiting-list place, or the request made
   * while it was held. A hold that took nothing and was never asked for only ends: a release
   * never causes a test by itself. `releasing` is written first and cleared once the change is
   * durably placed, so a restart in between finishes the release.
   */
  async operatorRelease(a: { pr: number; by: string }): Promise<OperatorReleaseResult> {
    const refused = this.operatorRefusal(a.pr);
    if (refused) return { ok: false, code: refused };
    if (this.restoring) await this.restoring.catch(() => undefined);
    this.reportOperatorLoad();
    const rec = this.operator.get(a.pr);
    if (!rec?.hold) return { ok: false, code: 'not-held' };
    const savedHead = rec.hold.entry?.headSha;
    if (savedHead && !rec.hold.releasing && this.marksOn()) {
      await this.refreshMark(a.pr, savedHead);
      if (this.changeCausedBlock(a.pr, savedHead)) {
        this.audit({ event: 'refused', pr: a.pr, headSha: savedHead, reason: 'change-caused-failure', by: a.by, control: 'release' });
        return { ok: false, code: 'change-caused-failure' };
      }
    }
    if (!rec.hold.releasing) {
      const before = this.operator.copyOf(a.pr);
      rec.hold.releasing = { by: a.by, at: this.now() };
      if (!this.operator.persist()) { this.operator.restore(a.pr, before); return { ok: false, code: 'state-unwritable' }; }
      this.audit({
        event: 'operator-release', pr: a.pr, by: a.by, heldMs: this.now() - rec.hold.at,
        restores: rec.hold.entry ? 'queue-entry' : rec.hold.waiter ? 'waiting-place' : rec.hold.wanted ? 'request' : 'nothing',
      });
    }
    return this.finishOperatorRelease(a.pr, false);
  }

  /** Place the released change and clear `releasing`. Also run at boot and on ticks for a release a restart or an unreadable change interrupted. */
  private async finishOperatorRelease(pr: number, retry: boolean): Promise<OperatorReleaseResult> {
    const h = this.operator.get(pr)?.hold;
    if (!h?.releasing) return { ok: false, code: 'not-held' };
    const token = h.releasing.at;
    const heldMs = h.takenAt !== undefined ? Math.max(0, this.now() - h.takenAt) : 0;
    const pending = (why: string): OperatorReleaseResult => {
      const cur = this.operator.get(pr)?.hold;
      // Only an unreadable change spends the retry budget. A full waiting list or a failed write is
      // not a reason to give up the hold: it stays pending (and durable) until it is placed.
      if (why === 'waiting-list-full' || why === 'queue-unwritable') return { ok: true, pr, released: false, placed: 'pending', detail: why };
      if (retry && cur?.releasing) {
        cur.releasing.tries = (cur.releasing.tries ?? 0) + 1;
        if (cur.releasing.tries > OPERATOR_QUEUE_LIMITS.pendingRetries) {
          // The change could not be read for a long time: the hold still ends, and nothing is placed.
          this.operator.clearHold(pr);
          this.audit({ event: 'operator-release-abandoned', pr, reason: why });
        }
        this.operator.persist();
      }
      return { ok: true, pr, released: false, placed: 'pending', detail: why };
    };
    let placed: 'queue' | 'waiting-list' | 'already-placed' | 'none' = 'none';
    let overCap = false;
    let detail: string | undefined;
    let savedEntryDropped = false;
    if (this.operatorPresent(pr)) placed = 'already-placed';
    else if (this.waiting.get(pr)) placed = 'waiting-list'; // placed there before a restart: its place is kept
    else if (h.entry) {
      const full = this.prQueueLength() >= this.queueCap();
      if (full && this.operatorOverflowUsed() >= OPERATOR_QUEUE_LIMITS.overflow) {
        // The queue and its operator overflow are full: the head of the waiting list, so it takes the next free place.
        // Preserve the revision. The saved queue entry's run attempts are not carried.
        if (!this.waiting.put(pr, h.entry.firstRefusedAt ?? h.entry.firstQueuedAt, {
          head: true, revision: { headSha: h.entry.headSha, baseRefName: h.entry.baseRefName }, explicit: true,
        })) return pending('waiting-list-full');
        placed = 'waiting-list';
        savedEntryDropped = true;
        detail = 'placed on the waiting list; the saved re-test was not kept';
      } else {
        const entry = this.entryFromSaved(pr, h.entry, heldMs);
        this.queue.push(entry);
        if (full) this.operator.markOverCap(pr);
        if (!this.persistQueue()) {
          this.queue.splice(this.queue.indexOf(entry), 1);
          if (full) this.operator.unmarkOverCap(pr);
          return pending('queue-unwritable');
        }
        placed = 'queue';
        overCap = full;
        if (full) this.audit({ event: 'release-admitted-over-cap', pr, headSha: entry.headSha, used: this.operatorOverflowUsed(), max: OPERATOR_QUEUE_LIMITS.overflow });
      }
    } else if (h.waiter || h.wanted) {
      const r = await this.request(pr, {
        explicit: h.waiter?.explicit === true || h.wanted !== 'watcher', operator: 'release',
        carry: { ...(h.waiter ? { firstRefusedAt: h.waiter.firstRefusedAt } : {}), ...(heldMs > 0 ? { pausedMs: heldMs } : {}) },
      });
      const cur = this.operator.get(pr)?.hold;
      if (!cur?.releasing || cur.releasing.at !== token) {
        // Held again, or dropped as closed, while the change was read: this release placed nothing more.
        return { ok: true, pr, released: !cur, placed: 'none', detail: r.ok ? 'superseded' : r.code };
      }
      if (r.ok && r.status === 'recorded') detail = 'recorded';
      else if (r.ok) { placed = 'queue'; overCap = r.status === 'queued' && r.operatorOverCap === true; }
      else if (r.code === 'overflow-full') {
        if (!this.waiting.put(pr, h.waiter?.firstRefusedAt ?? this.now(), {
          head: true, ...(h.waiter ? { refusals: h.waiter.refusals, revision: h.waiter.head, explicit: h.waiter.explicit } : {}),
        })) return pending('waiting-list-full');
        placed = 'waiting-list';
      } else if (r.code === 'pr-unreadable' || r.code === 'pr-invalid-shas' || r.code === 'stopping') return pending(r.code);
      else detail = r.code;
    }
    this.operator.clearHold(pr);
    this.operator.persist();
    this.audit({ event: 'operator-release-placed', pr, placed, ...(overCap ? { overCap: true } : {}), ...(savedEntryDropped ? { savedEntryDropped: true } : {}), ...(detail ? { detail } : {}) });
    // A restored entry is tested at the change's newest commit, as any entry is: the same read
    // a re-request makes (a moved head takes the entry's place; an unreadable change keeps it).
    if (h.entry && placed === 'queue') await this.request(pr, { explicit: true }).catch(() => null);
    this.pump();
    return { ok: true, pr, released: true, placed, ...(overCap ? { overCap: true as const } : {}), ...(detail ? { detail } : {}) };
  }

  /**
   * Front a change: it is the next CHANGE to start (the most recently fronted first). A change
   * that is not queued is admitted by this call, into a full queue too, within the operator
   * overflow. Front orders changes among themselves and passes no gate: a due `main` verify, an
   * update pause, a memory hold, the main-red hold and the verifier hold apply as before.
   */
  async operatorFront(a: { pr: number; by: string; reason: string }): Promise<OperatorFrontResult> {
    const refused = this.operatorRefusal(a.pr);
    if (refused) return { ok: false, code: refused };
    if (this.restoring) await this.restoring.catch(() => undefined);
    this.reportOperatorLoad();
    const limit = (): OperatorFrontResult | null => {
      const fronted = this.operator.fronted();
      if (this.operator.get(a.pr)?.front || fronted.length < OPERATOR_QUEUE_LIMITS.maxFronted) return null;
      return { ok: false, code: 'front-limit', fronted: fronted.map((r) => ({ pr: r.pr, reason: r.front!.reason, by: r.front!.by, at: safeIso(r.front!.at) })) };
    };
    const over = limit();
    if (over) return over;
    const queuedHead = this.queue.find((e) => e.kind !== 'main' && !e.remote && e.pr === a.pr)?.headSha;
    if (queuedHead && this.marksOn()) {
      await this.refreshMark(a.pr, queuedHead);
      if (this.changeCausedBlock(a.pr, queuedHead)) {
        this.sweepMarkedQueued();
        this.audit({ event: 'refused', pr: a.pr, headSha: queuedHead, reason: 'change-caused-failure', by: a.by, control: 'front' });
        return { ok: false, code: 'change-caused-failure' };
      }
    }
    if (!(await this.makeOperatorRoom(a.pr))) {
      this.audit({ event: 'operator-file-full', pr: a.pr, by: a.by, records: this.operator.size() });
      return { ok: false, code: 'operator-file-full' };
    }
    if (this.stopped) return { ok: false, code: 'stopping' };
    const overNow = limit(); // the room check may have waited
    if (overNow) return overNow;
    const running = this.operatorRunning(a.pr);
    const queuedAt = this.queue.findIndex((e) => e.kind !== 'main' && e.pr === a.pr);
    const held = this.operator.isHeld(a.pr);
    const admitting = running === null && queuedAt < 0 && !held;
    const before = this.operator.copyOf(a.pr);
    const rec = this.operator.ensure(a.pr);
    const order = this.operator.takeOrder();
    // "front, admitting" is written BEFORE the change is admitted: a restart in between finishes the admission at boot.
    rec.front = { order, by: a.by, reason: a.reason, at: this.now(), ...(admitting ? { admitting: true as const } : {}) };
    // A held change stays held and is first when released: the hold remembers it is wanted.
    if (held && rec.hold && rec.hold.wanted !== 'explicit') rec.hold.wanted = 'explicit';
    if (!this.operator.persist()) { this.operator.restore(a.pr, before); return { ok: false, code: 'state-unwritable' }; }
    const state = running ? 'running' : held ? 'held' : admitting ? 'admitting' : 'queued';
    this.audit({ event: 'operator-front', pr: a.pr, by: a.by, reason: a.reason, order, state });
    if (running) return { ok: true, pr: a.pr, status: 'running', order, where: running };
    if (held) return { ok: true, pr: a.pr, status: 'held', order };
    if (!admitting) {
      const e = this.queue[queuedAt];
      if (e) this.operatorSeen.set(a.pr, { headSha: e.headSha, baseRefName: e.baseRefName });
      this.pump();
      return { ok: true, pr: a.pr, status: 'fronted', order, rank: this.operatorFrontRank(a.pr) };
    }
    return this.finishOperatorFront(a.pr, false);
  }

  /** A fronted change's place among the fronted changes, most recently fronted first: 1 = the next change to start. */
  private operatorFrontRank(pr: number): number {
    return this.operator.fronted().findIndex((r) => r.pr === pr) + 1;
  }

  /** Admit a fronted change that was not queued, then clear "admitting". Also run at boot and on ticks. */
  private async finishOperatorFront(pr: number, retry: boolean): Promise<OperatorFrontResult> {
    const f = this.operator.get(pr)?.front;
    if (!f?.admitting) return { ok: true, pr, status: 'fronted', ...(f ? { order: f.order } : {}) };
    const order = f.order;
    const r = await this.request(pr, { explicit: true, operator: 'front' });
    const cur = this.operator.get(pr)?.front;
    if (!cur || cur.order !== order) {
      // Unfronted, fronted again or dropped as closed while the change was read.
      return r.ok ? { ok: true, pr, status: r.status === 'recorded' ? 'recorded' : 'admitted' } : { ok: false, code: r.code };
    }
    if (r.ok && r.status !== 'recorded') {
      delete cur.admitting;
      delete cur.tries;
      this.operator.persist();
      this.pump();
      return {
        ok: true, pr, status: 'admitted', order,
        ...(r.status === 'queued' && r.operatorOverCap ? { overCap: true as const } : {}),
        rank: this.operatorFrontRank(pr),
      };
    }
    if (r.ok) {
      // It already has a result for its current commit: nothing to test, so nothing to put first.
      this.endOperatorFront(pr, 'recorded');
      return { ok: true, pr, status: 'recorded' };
    }
    if (r.code === 'held') {
      delete cur.admitting;
      this.noteOperatorWanted(pr, 'explicit');
      this.operator.persist();
      return { ok: true, pr, status: 'held', order };
    }
    if (retry && (r.code === 'pr-unreadable' || r.code === 'pr-invalid-shas' || r.code === 'stopping')) {
      cur.tries = (cur.tries ?? 0) + 1;
      if (cur.tries <= OPERATOR_QUEUE_LIMITS.pendingRetries) { this.operator.persist(); return { ok: false, code: r.code }; }
    }
    this.endOperatorFront(pr, r.code);
    return { ok: false, code: r.code };
  }

  /** End a front mark: the entry stays queued at its ordinary priority. */
  operatorUnfront(a: { pr: number; by: string }): OperatorUnfrontResult {
    const refused = this.operatorRefusal(a.pr);
    if (refused) return { ok: false, code: refused };
    this.reportOperatorLoad();
    if (!this.operator.get(a.pr)?.front) return { ok: false, code: 'not-fronted' };
    const before = this.operator.copyOf(a.pr);
    this.operator.clearFront(a.pr);
    if (!this.operator.persist()) { this.operator.restore(a.pr, before); return { ok: false, code: 'state-unwritable' }; }
    this.operatorSeen.delete(a.pr);
    this.audit({ event: 'operator-unfront', pr: a.pr, by: a.by });
    this.pump();
    return { ok: true, pr: a.pr, unfronted: true };
  }

  /**
   * Remember on a hold the exact `[HOLD: …] ` prefix its `blockMerge` added on GitHub, so the
   * release removes exactly that. Kept only while the change is held (not being released).
   */
  operatorNoteMergeMarker(pr: number, marker: string): boolean {
    const h = this.operator.get(pr)?.hold;
    if (!h || h.releasing || !isMergeMarker(marker)) return false;
    const before = this.operator.copyOf(pr);
    h.mergeMarker = marker;
    if (!this.operator.persist()) { this.operator.restore(pr, before); return false; }
    this.audit({ event: 'operator-merge-marker-noted', pr });
    return true;
  }

  /** The `[HOLD: …] ` prefix this change's hold added on GitHub, or null when it added none. */
  operatorMergeMarker(pr: number): string | null {
    return this.operator.get(pr)?.hold?.mergeMarker ?? null;
  }

  /** The operator's holds and front marks for `GET /local-verify`; null while the switch is off. */
  operatorQueue(): OperatorQueueView | null {
    if (this.cfg.peerOnly || !this.queueControlsOn()) return null;
    const now = this.now();
    const iso = (ms: number) => safeIso(ms); // never throws on a bad time
    return {
      enabled: true,
      held: this.operator.held().map((r) => {
        const h = r.hold!;
        return {
          pr: r.pr, reason: h.reason, by: h.by, at: iso(h.at), until: h.until !== undefined ? iso(h.until) : null, heldMs: Math.max(0, now - h.at),
          wanted: !!(h.entry || h.waiter || h.wanted), reminded: h.reminded === true, running: this.operatorRunning(r.pr) !== null,
          releasing: !!h.releasing, savedEntry: !!h.entry,
        };
      }),
      fronted: this.operator.fronted().map((r) => {
        const f = r.front!;
        return {
          pr: r.pr, reason: f.reason, by: f.by, at: iso(f.at), order: f.order, held: this.operator.isHeld(r.pr),
          queued: this.queue.some((e) => e.kind !== 'main' && e.pr === r.pr), running: this.operatorRunning(r.pr) !== null, admitting: f.admitting === true,
        };
      }),
      overflow: { used: this.operatorOverflowUsed(), max: OPERATOR_QUEUE_LIMITS.overflow },
      limits: { fronted: OPERATOR_QUEUE_LIMITS.maxFronted, records: OPERATOR_QUEUE_LIMITS.maxRecords },
    };
  }

  /** The `boot` audit row: why this process started, when the restart request carried a reason; `unknown` otherwise. */
  private auditBoot(): void {
    let last: ReturnType<typeof readLastRestartRequest> = null;
    try { last = readLastRestartRequest(this.cfg.stateDir); } catch { last = null; } // @silent-fallback-ok: no readable request reads as unknown, which is what the row then says
    const b = bootReason(last, this.lastBootRestartAt(), this.now());
    this.bootRestartAt = b.restartAt ?? null;
    this.audit({ event: 'boot', ...b, localStartMinFreeKiB: this.seams.localStartDisk?.minimumKiB });
  }
  /** The restart request this process's own `boot` row named: it explains this start, so it cannot also explain this process's stop. */
  private bootRestartAt: string | null = null;

  /** The restart request the newest earlier `boot` row named (so one request explains one start). Reads only the log's tail. */
  private lastBootRestartAt(): string | null {
    try {
      const size = fs.statSync(this.auditPath).size;
      const fd = fs.openSync(this.auditPath, 'r');
      try {
        const len = Math.min(size, 256 * 1024);
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, size - len);
        const lines = buf.toString('utf8').split('\n');
        for (let i = lines.length - 1; i >= 0; i--) {
          if (!lines[i].includes('"event":"boot"')) continue;
          try {
            const o = JSON.parse(lines[i]) as { event?: unknown; restartAt?: unknown };
            if (o.event === 'boot') return typeof o.restartAt === 'string' ? o.restartAt : null;
          } catch { /* @silent-fallback-ok: a torn first line from the tail cut */ }
        }
      } finally { fs.closeSync(fd); }
    } catch { /* @silent-fallback-ok: no audit log yet (first boot) */ }
    return null;
  }

  /**
   * Boot: an unreadable operator file is reported, and what a restart interrupted is finished
   * (a front that was still admitting, a release that had not placed its change). The restored
   * queue was already swept: an entry of a held change is in its hold record.
   */
  private async bootOperator(): Promise<void> {
    if (!this.queueControlsOn()) return;
    this.reportOperatorLoad();
    // Only the machine that holds the lease admits or places anything; elsewhere the tick does it once the lease is held.
    if (this.leaseState().holds) await this.finishOperatorPending();
    this.sweepOperatorHeld();
    this.persistQueue();
  }

  private async finishOperatorPending(): Promise<void> {
    for (const r of this.operator.records()) {
      if (this.stopped) return;
      if (r.hold?.releasing) await this.finishOperatorRelease(r.pr, true);
      if (this.operator.get(r.pr)?.front?.admitting) await this.finishOperatorFront(r.pr, true);
    }
  }

  /**
   * Every tick on a coordinator. Switch off: held changes that were wanted go back through
   * ordinary admission, so nothing is stranded outside the queue (the records are kept).
   * Switch on: the unreadable-file report, the lease notice, what a restart interrupted, the
   * sweep, and once an hour the reminder for due holds and the drop of closed changes.
   */
  private async tickOperator(): Promise<void> {
    if (this.operatorTicking || this.stopped) return;
    this.operatorTicking = true;
    try {
      if (!this.queueControlsOn()) {
        await this.readmitHeldWhileOff();
        return;
      }
      this.reportOperatorLoad();
      if (this.operator.size() === 0) return;
      const lease = this.leaseState();
      if (lease.unreadable) return;
      if (!lease.holds) {
        // Two readable reads in a row (as the peer-trust check does): one odd read tells nobody.
        if (this.operator.leaseNoticeSentAt() === null && ++this.operatorLeaseMisses >= 2) this.noticeOperatorLeaseLost(lease.holder);
        return;
      }
      this.operatorLeaseMisses = 0;
      // The lease is back on this machine after a notice: the records from the earlier period are kept.
      if (this.operator.leaseNoticeSentAt() !== null) this.noteOperatorRecordsKept();
      await this.finishOperatorPending();
      this.sweepOperatorHeld();
      if (this.now() - this.operatorCheckAt >= OPERATOR_QUEUE_LIMITS.checkEveryMs) await this.checkOperatorHolds();
    } finally {
      this.operatorTicking = false;
    }
  }

  /**
   * This machine has the lease again (after another machine held it, or after its own notice)
   * and finds holds or front marks in its own file from the earlier period: they are kept, and
   * one audit row lists them.
   */
  private noteOperatorRecordsKept(): void {
    if (this.cfg.peerOnly || !this.queueControlsOn()) return;
    const noticed = this.operator.leaseNoticeSentAt() !== null;
    this.operatorLeaseMisses = 0;
    if (noticed) { this.operator.setLeaseNotice(null); this.operator.persist(); }
    if (this.operator.size() === 0) return;
    this.audit({ event: 'operator-records-kept', held: this.operator.held().map((r) => r.pr), fronted: this.operator.fronted().map((r) => r.pr) });
  }

  /**
   * This machine holds records and no longer holds the coordinator lease: the machine that took
   * over cannot read this file and starts with no holds. One notice lists each held and fronted
   * change with its reason, so they can be set again there.
   */
  private noticeOperatorLeaseLost(holder: string | null): void {
    const held = this.operator.held().map((r) => ({ pr: r.pr, reason: r.hold!.reason, by: r.hold!.by }));
    const fronted = this.operator.fronted().map((r) => ({ pr: r.pr, reason: r.front!.reason, by: r.front!.by }));
    this.operator.setLeaseNotice(this.now());
    this.operator.persist();
    const line = (x: { pr: number; reason: string; by: string }) => `PR #${x.pr} (${x.reason}; set by ${x.by})`;
    const note = `This machine no longer runs the test line${holder ? ` (${holder} does now)` : ''}, and the machine that took over does not know these choices. Held back from testing here: ${held.length ? held.map(line).join('; ') : 'none'}. Moved to the front here: ${fronted.length ? fronted.map(line).join('; ') : 'none'}. Set them again on the machine that runs the line now.`;
    const key = `local-verify:operator-lease-moved:${new Date(this.now()).toISOString()}`;
    const attention = () => this.signal(key, { note, holder, held, fronted });
    const row = (to: 'operating-session' | 'attention', why?: string, phase?: string | null) =>
      this.audit({ event: 'operator-lease-lost', holder, held: held.map((h) => h.pr), fronted: fronted.map((f) => f.pr), announcedTo: to, ...(why ? { why } : {}), ...(phase !== undefined ? { phase } : {}) });
    const send = this.operatorNotifier;
    if (!send) { row('attention', 'no-operating-session-set'); attention(); return; }
    // The operating session is told directly; the attention item is the fallback when no session is set or the message could not be sent.
    const work: Promise<void> = Promise.resolve()
      .then(() => send({ subject: 'Local Verify: held changes stayed on a machine that no longer runs the line', body: note }))
      .then((r) => { if (r.sent) row('operating-session', undefined, r.phase ?? null); else { row('attention', 'not-delivered', r.phase ?? null); attention(); } },
        (e) => { row('attention', `send-failed: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`); attention(); });
    this.pendingMainWork.push(work);
    void work.finally(() => { const i = this.pendingMainWork.indexOf(work); if (i >= 0) this.pendingMainWork.splice(i, 1); });
  }

  /** Switch off: every held change that was wanted (queued, waiting, requested or fronted) goes back through ordinary admission. */
  private async readmitHeldWhileOff(): Promise<void> {
    if (!this.operator.anyHold() && !this.operator.anyFront()) return;
    if (!this.leaseState().holds) return;
    let changed = false;
    for (const r of this.operator.records()) {
      if (this.stopped) break;
      const f = this.operator.get(r.pr)?.front;
      if (f?.admitting) {
        // A front that was still admitting when the switch went off: one ordinary request, then nothing pending.
        const res = await this.request(r.pr, { explicit: true });
        // Refused for a full queue and not recorded on the waiting list: the demand stays, asked again next tick.
        if (!res.ok && res.code === 'queue-full' && res.waitingRecorded === false) continue;
        if (!res.ok && (res.code === 'pr-unreadable' || res.code === 'pr-invalid-shas') && (f.tries = (f.tries ?? 0) + 1) <= OPERATOR_QUEUE_LIMITS.pendingRetries) { changed = true; continue; }
        const cur = this.operator.get(r.pr)?.front;
        if (cur) { delete cur.admitting; delete cur.tries; changed = true; }
      }
      const h = this.operator.get(r.pr)?.hold;
      if (!h || !(h.entry || h.waiter || h.wanted || h.releasing)) continue;
      const heldMs = h.takenAt !== undefined ? Math.max(0, this.now() - h.takenAt) : 0;
      let placed = 'already-placed';
      if (!this.operatorPresent(r.pr) && !this.waiting.get(r.pr)) {
        if (h.entry && this.prQueueLength() < this.queueCap()) {
          this.queue.push(this.entryFromSaved(r.pr, h.entry, heldMs));
          placed = 'queue';
        } else if (h.entry || h.waiter) {
          // No free place (or it was waiting): the waiting list, with the time it first waited.
          if (!this.waiting.put(r.pr, h.waiter?.firstRefusedAt ?? h.entry?.firstRefusedAt ?? h.entry?.firstQueuedAt ?? this.now(),
            h.waiter ? { refusals: h.waiter.refusals, revision: h.waiter.head, explicit: h.waiter.explicit }
              // A saved queue entry keeps its revision: a moved head starts a new wait instead of inheriting this place.
              : h.entry ? { revision: { headSha: h.entry.headSha, baseRefName: h.entry.baseRefName }, explicit: true } : {})) continue;
          placed = 'waiting-list';
        } else if (h.wanted) {
          const res = await this.request(r.pr, { explicit: h.wanted !== 'watcher' });
          // Refused for a full queue and not recorded on the waiting list: the wanted mark stays, asked again next tick.
          if (!res.ok && res.code === 'queue-full' && res.waitingRecorded === false) continue;
          if (!res.ok && (res.code === 'pr-unreadable' || res.code === 'pr-invalid-shas')) {
            // Asked again on the next tick, a bounded number of times; then the request is given up (audited below).
            const tries = (this.operatorReadmitTries.get(r.pr) ?? 0) + 1;
            this.operatorReadmitTries.set(r.pr, tries);
            if (tries <= OPERATOR_QUEUE_LIMITS.pendingRetries) continue;
          }
          this.operatorReadmitTries.delete(r.pr);
          placed = res.ok ? res.status : res.code;
        } else placed = 'none';
      }
      const cur = this.operator.get(r.pr);
      if (!cur?.hold) continue; // dropped as closed while it was read
      if (cur.hold.releasing) this.operator.clearHold(r.pr); // a release in progress simply ends
      else { delete cur.hold.entry; delete cur.hold.waiter; delete cur.hold.wanted; delete cur.hold.takenAt; }
      changed = true;
      this.audit({ event: 'operator-readmitted-switch-off', pr: r.pr, placed });
    }
    if (changed) { this.operator.persist(); this.pump(); }
  }

  /**
   * Hourly, on the coordinator: a held or fronted change that has closed is dropped; a hold
   * past its `until`, or 24 hours old with none, is reminded ONCE. Holds found due at the same
   * check share one attention item, whose id carries the check time.
   */
  private async checkOperatorHolds(): Promise<void> {
    const now = this.now();
    this.operatorCheckAt = now;
    const due: OperatorRecord[] = [];
    const rest: OperatorRecord[] = [];
    for (const r of this.operator.records()) (r.hold && !r.hold.releasing && holdReminderDue(r.hold, now) ? due : rest).push(r);
    // Closed changes: every due hold is checked (a closed one is dropped, not reminded), plus a bounded, rotating part of the rest.
    const n = Math.min(OPERATOR_QUEUE_LIMITS.closedChecksPerPass, rest.length);
    const start = rest.length ? this.operatorClosedCursor % rest.length : 0;
    this.operatorClosedCursor = rest.length ? (start + n) % rest.length : 0;
    const sample = Array.from({ length: n }, (_, i) => rest[(start + i) % rest.length]);
    const stillDue: OperatorRecord[] = [];
    for (const r of [...due, ...sample]) {
      if (this.stopped) return;
      const open = await this.seams.isPrOpen(r.pr).catch(() => null);
      if (open === false) this.operatorOnClosed(r.pr);
      else if (due.includes(r) && this.operator.get(r.pr)?.hold) stillDue.push(r);
    }
    if (stillDue.length === 0) return;
    const items = stillDue.flatMap((r) => {
      const h = this.operator.get(r.pr)?.hold;
      if (!h || h.releasing || !holdReminderDue(h, now)) return [];
      h.reminded = true;
      this.audit({ event: 'operator-hold-due', pr: r.pr, by: h.by, reason: h.reason, heldMs: now - h.at, ...(h.until !== undefined ? { until: safeIso(h.until) } : {}) });
      return [{ pr: r.pr, by: h.by, reason: h.reason, heldHours: Math.round((now - h.at) / 3_600_000), until: h.until !== undefined ? safeIso(h.until) : null }];
    });
    if (items.length === 0) return;
    this.operator.persist();
    const line = (x: (typeof items)[number]) => `PR #${x.pr} (held ${x.heldHours} h by ${x.by}: ${x.reason}${x.until ? `; expected release ${x.until}` : ''})`;
    this.signal(`local-verify:operator-hold-due:${new Date(now).toISOString()}`, {
      note: `${items.length === 1 ? 'A change is' : `${items.length} changes are`} still held back from testing past ${items.length === 1 ? 'its' : 'their'} expected release: ${items.map(line).join('; ')}. A held change is not tested and cannot merge on a new result. Release it when it should be tested again; this reminder is sent once per hold.`,
      holds: items,
    });
  }

  // ---- durable files ----

  private syncHelperStart(file:string):void {
    for (const name of [file,path.dirname(file)]) {
      const fd=fs.openSync(name,'r');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    }
  }

  private writeInFlight(rec: InFlightIntent): void {
    fs.mkdirSync(this.lvStateDir, { recursive: true });
    const file = rec.slotId === 1 ? this.inFlightPath + '.slot1' : this.inFlightPath;
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(rec), { mode: 0o600 }); /* state-registry: local-verify-inflight */
    fs.renameSync(tmp, file);
  }

  /**
   * Persist the PR queue (the in-flight PR entry first, then the pending ones) with an
   * atomic write. `main` entries are not persisted: the reconcile loop re-derives them.
   */
  private persistQueue(): boolean {
    if (this.restoring) return true; // restore writes once it has the whole picture
    try {
      const entries: QueueEntry[] = [];
      const f = this.inFlight;
      if (f && !f.cancelled && !f.replacement && f.entry.kind !== 'main' && !f.entry.peerAttempt) entries.push(f.entry);
      // A run retired because main moved: its replacement holds the run's place (unmarked, so a
      // crash before the old child is reaped restores one entry, not an interruption).
      if (f && f.replacement) entries.push(f.replacement);
      // A `main` entry is saved only while a peer holds it: the reservation must outlive a restart.
      for (const e of this.queue) if ((e.kind !== 'main' || e.remote) && !e.peerAttempt && !entries.includes(e)) entries.push(e);
      const out: PersistedQueueEntry[] = entries.map((e) => ({
        ...(e.kind === 'main' ? { kind: 'main' as const } : {}),
        pr: e.pr, headSha: e.headSha, baseSha: e.baseSha, baseRefName: e.baseRefName,
        firstQueuedAt: e.firstQueuedAt, firstObservedAt: e.firstObservedAt, attempts: e.attempts, errorRetries: e.errorRetries, starvedRaised: e.starvedRaised,
        ...(e.firstRefusedAt !== undefined ? { firstRefusedAt: e.firstRefusedAt } : {}),
        ...(e.pausedMs ? { pausedMs: e.pausedMs } : {}),
        ...(e.baseResolvedAt ? { baseResolvedAt: e.baseResolvedAt } : {}),
        ...(e.interruptions ? { interruptions: e.interruptions } : {}),
        ...(e.resumeFirst ? { resumeFirst: true as const } : {}),
        ...(e.priority === QUEUE_PRIORITY.mergeThroughput ? { priority: e.priority } : {}),
        ...(e.remote ? { remote: e.remote } : {}),
        ...(e.remoteAttempts ? { remoteAttempts: e.remoteAttempts } : {}),
        ...(e.peerRefunded ? { peerRefunded: true as const } : {}),
        ...(e.preflightBypassRetry ? { preflightBypassRetry: true as const } : {}),
        ...(e.ruleTestsBypassRetry ? { ruleTestsBypassRetry: true as const } : {}),
        ...(e.stack ? { stack: { ...e.stack } } : {}),
        // The running entry is marked: a clean shutdown re-queues it unmarked, so a marked
        // entry found at boot means the server died mid-run.
        ...(f && !f.cancelled && f.entry === e ? { inFlight: true as const } : {}),
      }));
      const json = JSON.stringify({ v: 1, entries: out });
      if (json === this.lastQueueJson) return true; // unchanged: no write
      fs.mkdirSync(this.lvStateDir, { recursive: true });
      const tmp = this.queuePath + '.tmp';
      fs.writeFileSync(tmp, json, { mode: 0o600 }); /* state-registry: local-verify-queue */
      fs.renameSync(tmp, this.queuePath);
      this.lastQueueJson = json;
      return true;
    } catch (e) {
      this.audit({ event: 'queue-persist-failed', detail: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  /**
   * Read the saved queue. A file that exists but cannot be parsed (or has the wrong shape)
   * is moved aside to `queue.json.corrupt-<ts>` and audited `queue-restore-unreadable`, so
   * the evidence survives and the next write starts clean. Individually invalid entries are
   * skipped and counted.
   */
  private readQueueFile(): PersistedQueueEntry[] {
    let text: string;
    try { text = fs.readFileSync(this.queuePath, 'utf-8'); } catch { return []; } // @silent-fallback-ok: no saved queue (first boot)
    let o: { v?: number; entries?: unknown } | null = null;
    try { o = JSON.parse(text) as { v?: number; entries?: unknown }; } catch { o = null; }
    if (!o || o.v !== 1 || !Array.isArray(o.entries)) {
      const aside = `${this.queuePath}.corrupt-${this.now()}`;
      try { fs.renameSync(this.queuePath, aside); } catch { /* @silent-fallback-ok: audited below either way */ }
      this.audit({ event: 'queue-restore-unreadable', movedTo: path.basename(aside), bytes: text.length });
      return [];
    }
    const valid = o.entries.filter((e): e is PersistedQueueEntry => {
      const x = e as PersistedQueueEntry;
      const prOk = x && x.kind === 'main' ? x.pr === MAIN_VERIFY_PR && isRemoteMarker(x.remote) && x.remote.dispatched.kind === 'main' : !!x && x.kind === undefined && isValidPr(x.pr);
      return !!x && prOk && isValidSha(x.headSha) && isValidSha(x.baseSha) && typeof x.baseRefName === 'string'
        && Number.isFinite(x.firstQueuedAt) && Number.isFinite(x.attempts) && Number.isFinite(x.errorRetries)
        // Stacked start: a malformed pin, or a peer marker pinned to a stack the entry no longer
        // carries, is never guessed into an ordinary entry (its base is a base PR head, not main).
        && (x.stack === undefined
          ? !(x.remote && typeof x.remote === 'object' && (x.remote as { dispatched?: { stackPin?: unknown } }).dispatched?.stackPin !== undefined)
          : x.kind === undefined && x.baseRefName === 'main' && isQueueStack(x.stack, x.headSha, x.baseSha, x.pr));
    }).map((x) => ({
      ...x, starvedRaised: x.starvedRaised === true,
      firstObservedAt: Number.isSafeInteger(x.firstObservedAt) && x.firstObservedAt! > 0 ? x.firstObservedAt : undefined,
      firstRefusedAt: Number.isFinite(x.firstRefusedAt) && (x.firstRefusedAt as number) > 0 ? x.firstRefusedAt : undefined,
      pausedMs: Number.isFinite(x.pausedMs) && (x.pausedMs as number) > 0 ? x.pausedMs : undefined,
      baseResolvedAt: Number.isFinite(x.baseResolvedAt) && (x.baseResolvedAt as number) > 0 ? x.baseResolvedAt : undefined,
      inFlight: x.inFlight === true ? true as const : undefined,
      // A malformed optional marker field (sentDuringPause, adoptedEpoch, deadlineScale, doneObservedAt) is dropped alone, never the marker.
      remote: isRemoteMarker(x.remote) ? cleanMarkerExtras(x.remote) : undefined,
      remoteAttempts: Number.isSafeInteger(x.remoteAttempts) && (x.remoteAttempts as number) > 0 ? x.remoteAttempts : undefined,
      peerRefunded: x.peerRefunded === true ? true as const : undefined,
      preflightBypassRetry: x.preflightBypassRetry === true ? true as const : undefined,
      ruleTestsBypassRetry: x.ruleTestsBypassRetry === true ? true as const : undefined,
      interruptions: Number.isInteger(x.interruptions) && (x.interruptions as number) > 0 ? x.interruptions : undefined,
      resumeFirst: x.resumeFirst === true ? true as const : undefined,
      stack: isQueueStack(x.stack, x.headSha, x.baseSha, x.pr) ? x.stack : undefined,
    }));
    if (valid.length !== o.entries.length) this.audit({ event: 'queue-restore-invalid-entries', skipped: o.entries.length - valid.length });
    return valid;
  }

  private readInFlight(slotId: 0 | 1): InFlightIntent | null {
    const file = slotId === 1 ? this.inFlightPath + '.slot1' : this.inFlightPath;
    try {
      const o = JSON.parse(fs.readFileSync(file, 'utf-8')) as InFlightIntent;
      if (typeof o.pr !== 'number' || typeof o.attemptToken !== 'string' || (o.slotId ?? 0) !== slotId) throw new Error('bad intent');
      if ((o.observationOnly !== undefined && (o.observationOnly !== true || o.slotId === undefined))
        || (o.attemptId !== undefined && o.slotId === undefined)) throw new Error('ambiguous slot intent');
      if (o.slotId !== undefined && ((o.slotId !== 0 && o.slotId !== 1) || !/^[0-9a-f]{32}$/.test(o.attemptToken)
        || !o.attemptId || !/^[0-9a-f]{32}$/.test(o.attemptId)
        || o.pid !== o.pgid || (o.pid !== null && (!Number.isSafeInteger(o.pid) || o.pid <= 1)))) throw new Error('bad slot intent');
      return o;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.peerRecoveryBlocked = true;
        this.audit({ event: 'orphan-intent-unreadable', slotId, detail: String(e) });
      }
      return null;
    }
  }

  private clearInFlight(slotId?: 0 | 1): void {
    const file = slotId === 1 ? this.inFlightPath + '.slot1' : this.inFlightPath;
    try { SafeFsExecutor.safeRmSync(file, { force: true, operation: 'local-verify:clear-in-flight' }); }
    catch (e) {
      if (slotId !== undefined) this.peerRecoveryBlocked = true;
      this.audit({ event: 'orphan-clear-failed', slotId, detail: String(e) });
    }
    if (slotId === 1) return;
    // The restart guard's "pid first seen gone" note belongs to the run whose marker just went.
    try { SafeFsExecutor.safeRmSync(exitSeenPath(this.cfg.stateDir), { force: true, operation: 'local-verify:clear-exit-seen' }); } catch { /* @silent-fallback-ok: it is keyed by the attempt token, so a leftover never applies to another run */ }
  }

  private readResult(p: string): (VerifyRunResult | { kind: 'crash'; detail: string }) | null {
    // Only a JSON object can be a result. A file holding a bare string, number or `null` parses
    // without error, and the exit handler's `'degradations' in result` then threw on it: an
    // unhandled rejection in the server, and no record for the run.
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(p, 'utf-8'));
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed as VerifyRunResult | { kind: 'crash'; detail: string } : null;
    } catch { return null; } // @silent-fallback-ok: an absent or unparseable result file is "no result"; the caller records the crash
  }

  private removeRunFiles(f: InFlight): void {
    for (const p of [f.inputPath, f.resultPath]) {
      try { SafeFsExecutor.safeRmSync(p, { force: true, operation: 'local-verify:remove-run-file' }); } catch { /* @silent-fallback-ok: best-effort */ }
    }
  }

  private readJournal(): JournalLine[] {
    let text = '';
    try { text = fs.readFileSync(this.journalPath, 'utf-8'); } catch { return []; }
    const out: JournalLine[] = [];
    for (const raw of text.split('\n')) {
      if (!raw.trim()) continue;
      try {
        const l = JSON.parse(raw) as JournalLine;
        if (l && l.v === 1 && typeof l.writtenAt === 'string'
          && (l.source === undefined || l.source === 'run' || l.source === 'derived' || l.source === 'peer')
          && validateRecord(l.record).ok) out.push(l);
      } catch { /* @silent-fallback-ok: a torn last line is skipped */ }
    }
    return out;
  }

  private rewriteJournal(lines: JournalLine[]): void {
    fs.mkdirSync(path.dirname(this.journalPath), { recursive: true });
    const tmp = this.journalPath + '.tmp';
    fs.writeFileSync(tmp, lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : '')); /* state-registry: local-verify-journal */
    fs.renameSync(tmp, this.journalPath);
  }

  private readClosedSeen(): Record<number, number> {
    try {
      const o = JSON.parse(fs.readFileSync(this.closedSeenPath, 'utf-8'));
      return o && typeof o === 'object' ? o : {};
    } catch { return {}; }
  }

  private writeClosedSeen(o: Record<number, number>): void {
    fs.mkdirSync(this.lvStateDir, { recursive: true });
    fs.writeFileSync(this.closedSeenPath, JSON.stringify(o)); /* state-registry: local-verify-journal */
  }

  /**
   * Every record with `flakyRetried` (PR or main) counts each file and raises ONE deduped
   * signal per file (`local-verify:flaky:<file>`), so each flaky test becomes a tracked item.
   */
  private noteFlaky(record: LocalVerifyRecord, opts: { signal?: boolean; mainEvidence?: { runLog: string; lines?: unknown } } = {}): void {
    if (!record.flakyRetried?.length) return;
    const hist = this.readFlakyHistory();
    for (const f of record.flakyRetried) {
      const prev = this.flaky.get(f.file);
      this.flaky.set(f.file, { count: (prev?.count ?? 0) + 1, lastSeen: record.finishedAt > (prev?.lastSeen ?? '') ? record.finishedAt : prev!.lastSeen, lane: f.lane });
      if (opts.signal === false) continue;
      const base = { file: f.file, lane: f.lane, firstMessage: f.firstMessage, headSha: record.headSha, ...(record.kind === 'main' ? { kind: 'main' } : { pr: record.pr }) };
      // Durable per-file history: re-run passes in the last 7 days, and the last escalation.
      const h = hist.files[f.file] ?? { seen: [], escalatedAt: null };
      const nowMs = this.now();
      h.seen = [...h.seen, record.finishedAt].filter((iso) => nowMs - Date.parse(iso) <= FLAKY_REPEAT.windowMs).slice(-FLAKY_REPEAT.keep);
      const d = decideFlakyEscalation({ seen: h.seen, escalatedAt: h.escalatedAt }, nowMs);
      if (d.escalate) {
        h.escalatedAt = new Date(nowMs).toISOString();
        this.signal(`local-verify:flaky:${f.file}:repeat-${h.escalatedAt.slice(0, 10)}`, { ...base, count: d.count, windowDays: 7 });
      }
      if (opts.mainEvidence && record.kind === 'main' && record.outcome === 'success') this.noteMainSeen(h, f, record.finishedAt, opts.mainEvidence, nowMs);
      hist.files[f.file] = h;
      const key = `local-verify:flaky:${f.file}`;
      if (this.flakySignalled.has(key)) continue;
      this.flakySignalled.add(key);
      this.signal(key, base);
    }
    if (opts.signal !== false) {
      this.writeFlakyHistory(hist);
      this.noteNamedFlakes(record);
    }
  }

  /** Only this machine's own completed named reruns can inform its quarantine. */
  private noteNamedFlakes(record: LocalVerifyRecord): void {
    const observed = record.flakyRetried?.filter((retry) => retry.namedRetry === true) ?? [];
    if (record.machineId !== this.cfg.machineId || observed.length === 0) return;
    this.audit({ event: 'named-flake-retry-result', pr: record.pr, headSha: record.headSha, recovered: record.outcome === 'success' });
    const history = this.readFlakyHistory();
    if (history.unreadable) return;
    const now = this.now();
    const rows = new Map((history.named ?? []).map((row) => [`${row.file}\0${row.test}`, row]));
    for (const retry of observed) {
      for (const test of retry.failedTests ?? []) {
        const key = `${retry.file}\0${test}`;
        const row = rows.get(key) ?? { file: retry.file, test, owner: NAMED_FLAKE_OWNER, seen: [], quarantinedAt: null };
        row.seen = [...new Set([...row.seen, record.finishedAt])]
          .filter((at) => now - Date.parse(at) <= FLAKY_REPEAT.windowMs).slice(-FLAKY_REPEAT.keep);
        const disposition = decideFlakyEscalation({ seen: row.seen, escalatedAt: row.quarantinedAt }, now);
        if (disposition.escalate) {
          row.quarantinedAt = new Date(now).toISOString();
          this.audit({ event: 'named-flake-quarantined', file: row.file, test, owner: row.owner, count: disposition.count, headSha: record.headSha });
        }
        rows.delete(key);
        rows.set(key, row);
      }
    }
    history.named = [...rows.values()].slice(-NAMED_FLAKE_HISTORY_LIMIT);
    this.writeFlakyHistory(history);
  }

  /**
   * Main evidence for one file of a green `main` verify this machine ran: every name that failed
   * in the lane AND was reported passed by name when the file ran alone. One entry per test with
   * its newest time, 7 days, at most 40 per file (newest kept). A name dropped by that cap, or
   * left out of the record for its length, marks the file `mainSeenCut`.
   */
  private noteMainSeen(h: FlakyHistory['files'][string], f: FlakyRetry, at: string, src: { runLog: string; lines?: unknown }, nowMs: number): void {
    const L = IMPORT_RELATED_RERUN;
    const fresh = (iso: string) => nowMs - Date.parse(iso) <= FLAKY_REPEAT.windowMs;
    let list = (Array.isArray(h.mainSeen) ? h.mainSeen : []).filter((e) => usableMainSeen(e) && fresh(e.at));
    // The record holds fewer names than failed (a name over the length bound, or more than 20): disclosed.
    let cut = (f.failedTestsTotal ?? 0) > (f.failedTests?.length ?? 0);
    const linesOf = src.lines && typeof src.lines === 'object' ? (src.lines as Record<string, unknown>)[f.file] : undefined;
    const lines = Array.isArray(linesOf) ? linesOf as Array<{ test?: unknown; line?: unknown; lineCut?: unknown }> : [];
    if (typeof f.testSetHash === 'string' && /^[0-9a-f]{64}$/.test(f.testSetHash)) {
      for (const name of new Set(f.soloPassedByName ?? [])) {
        if (name.length < 1 || name.length > L.nameChars) { cut = true; continue; }
        const prev = list.find((e) => e.test === name);
        if (prev && prev.at > at) continue; // one entry per test, the newest time
        const found = lines.find((x) => x && x.test === name);
        const raw = found && typeof found.line === 'string' ? found.line : '';
        const line = boundedHead(raw, L.lineChars);
        list = list.filter((e) => e.test !== name);
        list.push({ test: name, at, line, ...(found?.lineCut === true || line !== raw ? { lineCut: true as const } : {}), setHash: f.testSetHash, runLog: /^[0-9a-f]{16,64}\.log$/.test(src.runLog) ? src.runLog : '' });
      }
    }
    if (list.length > L.namesPerFile) {
      list = list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-L.namesPerFile);
      cut = true;
    }
    if (list.length > 0) h.mainSeen = list; else delete h.mainSeen;
    if (cut) h.mainSeenCut = new Date(nowMs).toISOString();
    else if (typeof h.mainSeenCut === 'string' && !fresh(h.mainSeenCut)) delete h.mainSeenCut;
  }

  /**
   * The list of main-flaky tests offered with a PR run, from `mainSeen` ONLY (never from `seen`
   * or `notCleanOnGreenMain`), inside its bounds: 7 days, 40 names per file, 200 files (those
   * with the newest evidence), and 8 MB for the whole serialized isolation block measured in
   * UTF-8 bytes (oldest evidence dropped first). Every cut marks the file `namesCut` and is
   * audited, and a cut only ever removes eligibility.
   */
  private flakyOnMainList(hist: FlakyHistory, base: { allowed: boolean; notCleanOnGreenMain: readonly string[] }): FlakyOnMainFile[] {
    const L = IMPORT_RELATED_RERUN;
    const now = this.now();
    const fresh = (iso: string) => now - Date.parse(iso) <= FLAKY_REPEAT.windowMs;
    const newest = (f: FlakyOnMainFile) => f.tests.reduce((m, t) => (t.at > m ? t.at : m), '');
    let files: FlakyOnMainFile[] = [];
    for (const [file, h] of Object.entries(hist.files)) {
      if (!h || typeof h !== 'object' || file.length < 1 || file.length > 300) continue;
      const stored = Array.isArray(h.mainSeen) ? h.mainSeen.filter((e) => usableMainSeen(e) && fresh(e.at)) : [];
      const tests = [...stored].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, L.namesPerFile)
        .map((e) => ({ test: e.test, at: e.at, line: e.line, ...(e.lineCut === true ? { lineCut: true as const } : {}), setHash: e.setHash, runLog: e.runLog }));
      const cut = tests.length < stored.length || (typeof h.mainSeenCut === 'string' && !Number.isNaN(Date.parse(h.mainSeenCut)) && fresh(h.mainSeenCut));
      if (tests.length === 0 && !cut) continue;
      files.push({ file, tests, ...(cut ? { namesCut: true as const } : {}) });
    }
    const bounded: Record<string, unknown> = {};
    if (files.length > L.wireFiles) {
      const total = files.length;
      files = files.sort((a, b) => (newest(a) < newest(b) ? 1 : newest(a) > newest(b) ? -1 : a.file < b.file ? -1 : 1)).slice(0, L.wireFiles);
      bounded.files = total;
      bounded.keptFiles = files.length;
    }
    files.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
    // A body limit is in bytes and the bounds above are in characters: measure the block as it is sent.
    const size = () => Buffer.byteLength(JSON.stringify({ ...base, importRelatedRerun: true, flakyOnMain: files }), 'utf8');
    const before = size();
    if (before > L.wireBytes) {
      const oldestFirst = files.flatMap((f) => f.tests.map((t) => ({ f, t }))).sort((a, b) => (a.t.at < b.t.at ? -1 : a.t.at > b.t.at ? 1 : 0));
      const gone = new Set<FlakyOnMainTest>();
      let estimate = before;
      let i = 0;
      const drop = () => {
        const { f, t } = oldestFirst[i++];
        gone.add(t);
        estimate -= Buffer.byteLength(JSON.stringify(t), 'utf8') + 1;
        if (!f.namesCut) { f.namesCut = true; estimate += '"namesCut":true,'.length; }
      };
      const apply = () => { for (const f of files) if (f.tests.some((t) => gone.has(t))) f.tests = f.tests.filter((t) => !gone.has(t)); };
      // Bounded: at most one pass over the (already bounded) entries, then exact re-measures while still over.
      while (estimate > L.wireBytes && i < oldestFirst.length) drop();
      apply();
      while (size() > L.wireBytes && i < oldestFirst.length) { drop(); apply(); }
      bounded.bytes = before;
      bounded.bytesLimit = L.wireBytes;
      bounded.droppedTests = gone.size;
      bounded.bytesAfter = size();
    }
    if (Object.keys(bounded).length > 0) this.audit({ event: 'flaky-on-main-bounded', ...bounded });
    return files;
  }

  private signal(key: string, detail: Record<string, unknown>): void {
    try { this.seams.signal?.(key, detail); } catch { /* @silent-fallback-ok: a signal sink failure never changes a record */ }
  }

  private get flakyHistoryPath(): string { return path.join(this.lvStateDir, 'flaky-history.json'); }
  private get equalTreeRetryPendingPath(): string { return path.join(this.lvStateDir, 'equal-tree-retry-history.pending.json'); }

  private syncRetryHistoryDirectory(): void {
    const fd = fs.openSync(this.lvStateDir, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }

  /** A durable pending marker makes a failed state rewrite fail closed across restart. */
  private beginEqualTreeRetryHistoryAttempt(token: string): boolean {
    try {
      let attempts: Array<{ attemptToken: string; at: string }> = [];
      if (fs.existsSync(this.equalTreeRetryPendingPath)) {
        let existing: unknown;
        try { existing = JSON.parse(fs.readFileSync(this.equalTreeRetryPendingPath, 'utf8')); }
        catch (error) {
          this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'pending-marker-unreadable', detail: String(error).slice(0, 160) });
          return false; // @silent-fallback-ok: an unreadable marker refuses a new run instead of losing an outstanding attempt
        }
        if (existing && typeof existing === 'object') {
          const marker = existing as { v?: unknown; processToken?: unknown; attempts?: unknown; attemptToken?: unknown; at?: unknown };
          if (marker.v === 1 && typeof marker.processToken === 'string' && marker.processToken === this.equalTreeRetryHistoryProcessToken
            && Array.isArray(marker.attempts) && marker.attempts.every((row) => row && typeof row.attemptToken === 'string'
              && typeof row.at === 'string' && Number.isFinite(Date.parse(row.at)))) {
            attempts = marker.attempts as Array<{ attemptToken: string; at: string }>;
          } else if (marker.v === 1 && typeof marker.processToken === 'string'
            && marker.processToken !== this.equalTreeRetryHistoryProcessToken) {
            // A previous process cannot still have an in-flight attempt. Its marker already made
            // restore fail closed, so the first new local run can replace that stale process's list.
            attempts = [];
          } else if (typeof marker.attemptToken === 'string' && typeof marker.at === 'string') {
            // A single-token marker from the pre-array format belongs to an earlier process.
            attempts = [];
          } else {
            this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'pending-marker-unreadable' });
            return false;
          }
        }
      }
      if (!attempts.some((row) => row.attemptToken === token)) attempts.push({ attemptToken: token, at: new Date(this.now()).toISOString() });
      if (attempts.length > 100) {
        this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'pending-marker-cap' });
        return false;
      }
      SafeFsExecutor.atomicWriteJsonSync(this.equalTreeRetryPendingPath,
        { v: 1, processToken: this.equalTreeRetryHistoryProcessToken, attempts },
        { operation: 'local-verify:equal-tree-retry-pending', mode: 0o600 });
      this.syncRetryHistoryDirectory();
      return true;
    } catch (error) {
      // @silent-fallback-ok: a failed pending-marker write aborts the local attempt and keeps retry evidence untrusted
      this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'pending-marker', detail: String(error).slice(0, 160) });
      return false;
    }
  }

  private clearEqualTreeRetryHistoryAttempt(attemptToken?: string | null): boolean {
    try {
      if (fs.existsSync(this.equalTreeRetryPendingPath)) {
        let pending: unknown;
        try { pending = JSON.parse(fs.readFileSync(this.equalTreeRetryPendingPath, 'utf8')); }
        catch { return false; } // @silent-fallback-ok: an unreadable marker remains on disk so restart cannot trust stale retry history
        const marker = pending && typeof pending === 'object'
          ? pending as { processToken?: unknown; attempts?: unknown; attemptToken?: unknown } : null;
        if (!marker || marker.processToken !== this.equalTreeRetryHistoryProcessToken
          || !Array.isArray(marker.attempts) || !attemptToken) {
          this.audit({ event: 'equal-tree-retry-history-pending-retained', reason: 'attempt-token-mismatch' });
          return true;
        }
        const remaining = marker.attempts.filter((row) => !!row && typeof row === 'object'
          && (row as { attemptToken?: unknown }).attemptToken !== attemptToken);
        if (remaining.length === marker.attempts.length) {
          this.audit({ event: 'equal-tree-retry-history-pending-retained', reason: 'attempt-token-not-found' });
          return true;
        }
        if (remaining.length > 0) {
          SafeFsExecutor.atomicWriteJsonSync(this.equalTreeRetryPendingPath,
            { v: 1, processToken: this.equalTreeRetryHistoryProcessToken, attempts: remaining },
            { operation: 'local-verify:equal-tree-retry-pending', mode: 0o600 });
        } else {
          SafeFsExecutor.safeUnlinkSync(this.equalTreeRetryPendingPath, { operation: 'local-verify:equal-tree-retry-pending' });
        }
        this.syncRetryHistoryDirectory();
      }
      return true;
    } catch (error) {
      // @silent-fallback-ok: marker-clear failure returns false so the caller disables retry history and keeps recovery fail-closed
      this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'clear-pending-marker', detail: String(error).slice(0, 160) });
      return false;
    }
  }

  private failEqualTreeRetryHistoryPersistence(reason: string): void {
    this.mainBaselineClearedBy = { cause: 'retry-history-persistence-failed', at: new Date(this.now()).toISOString(), detail: reason };
    this.equalTreeRetryHistoryKnown = false;
    this.equalTreeCleanMain = null;
    this.localMainBaselineAt = null;
    this.mainCreditGeneration++;
    this.equalTreeMainCredits = 0;
    this.equalTreeMainCreditedHeads.clear();
    this.equalTreeCleanMainFresh = false;
    const trust = this.trust();
    if (trust.anchor) delete trust.anchor.fullEvidence;
    delete trust.mainCredit;
    // The explicit invalidation travels with this trust write: a restart refuses the saved retry
    // history while it stands, even if the history rewrite and the pending marker below both fail.
    trust.retryHistoryInvalidatedAt = new Date(this.now()).toISOString();
    this.saveTrust();
    this.recordRetryHistoryUnknownOnDisk();
    this.audit({ event: 'equal-tree-retry-history-disabled', reason });
    if (!this.cfg.peerOnly && this.mainObs.head) this.enqueueMain(this.mainObs.head, 'rerun');
  }

  /**
   * Retry history restores from its own evidence, not from the full-evidence anchor this failure
   * strips, so the failure must reach the history file itself: the saved history is rewritten as
   * not known, and when that write cannot be made a pending marker makes the restore refuse. An
   * existing marker already does. Harm prevented: a restart restoring a known history that is
   * missing the retry whose write just failed, so a repeat of it reads as a first retry.
   */
  private recordRetryHistoryUnknownOnDisk(): void {
    if (this.cfg.peerOnly) return;
    try {
      const history = this.readFlakyHistory();
      const state = history.equalTreeRetryHistory;
      if (!history.unreadable && (!state || !state.known)) return;
      if (state && !history.unreadable) {
        history.equalTreeRetryHistory = { ...state, known: false, writtenAt: new Date(this.now()).toISOString() };
        if (this.writeFlakyHistory(history)) {
          this.syncRetryHistoryDirectory();
          return;
        }
      }
    } catch (error) {
      // @silent-fallback-ok: an unwritten not-known history falls through to the pending marker below
      this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'mark-unknown', detail: String(error).slice(0, 160) });
    }
    if (fs.existsSync(this.equalTreeRetryPendingPath)) return;
    if (!this.beginEqualTreeRetryHistoryAttempt('retry-history-persistence-failed')) {
      this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'mark-unknown-marker' });
    }
  }

  /**
   * Which restore check failed first, in the order of the refusal condition in
   * restoreEqualTreeRetryHistory (ledger B16). Recording only: it never decides. The retry evidence
   * is restored from its own proof (who wrote it, the clean origin, both holdings kept by the live
   * held lease, and its write age), never from the full-evidence anchor, which only credit needs.
   */
  private retryHistoryRestoreFailure(history: FlakyHistory, trust: PeerTrustState,
    lease: { holds: boolean; epoch: number | null; holder: string | null; unreadable?: true }, decidedAt: number): { failed: string; historyAgeMs?: number } {
    const state = history.equalTreeRetryHistory;
    const me = this.cfg.machineId;
    if (!state?.known) return { failed: 'history-not-known' };
    if (!state.cleanMain) return { failed: 'history-no-clean-main' };
    if (trust.retryHistoryInvalidatedAt) return { failed: 'trust-retry-invalidated' };
    // holdingDecision returns keep for a missing stored holding, so both must be present first.
    if (!state.holding) return { failed: 'history-no-holding' };
    if (!trust.holding) return { failed: 'trust-no-holding' };
    if (!lease.holds) return { failed: 'lease-not-held' };
    if (holdingDecision(state.holding, lease, me) !== 'keep') return { failed: 'history-holding-changed' };
    if (holdingDecision(trust.holding, lease, me) !== 'keep') return { failed: 'trust-holding-changed' };
    const proof = retryHistoryProof(state);
    if (!proof) return { failed: 'history-proof-missing' };
    const writtenAt = Date.parse(state.writtenAt);
    const historyAgeMs = decidedAt - writtenAt;
    if (!Number.isFinite(writtenAt) || historyAgeMs < 0) return { failed: 'history-time-invalid' };
    if (historyAgeMs >= PEER_TRUST_LIMITS.refreshCapMs) return { failed: 'history-age', historyAgeMs };
    if (proof.machineId !== me) return { failed: 'history-machine' };
    if (proof.verifierVersion !== this.cfg.verifierVersion) return { failed: 'history-verifier-version' };
    if (proof.policyHash !== this.policyHash) return { failed: 'history-policy' };
    if (proof.nodeVersion !== this.cfg.nodeVersion) return { failed: 'history-node-version' };
    if (!Number.isFinite(Date.parse(state.cleanMain.finishedAt)) || Date.parse(state.cleanMain.finishedAt) > writtenAt
      || !isValidSha(state.cleanMain.headSha)) return { failed: 'clean-main-invalid' };
    if (history.greenMain?.origin === 'local'
      && history.greenMain.notClean.some((file) => !state.files.some((row) => row.file === file))) return { failed: 'not-clean-file-missing' };
    return { failed: 'unidentified' };
  }

  /**
   * Make the retry history known again after a restart or same-holder lease acquisition. Only the
   * retry rows (which files retried, and when) are restored: they started from a clean local main
   * and every later attempt rewrote them under a pending marker. Restoring them never creates,
   * refreshes or extends credit, its age or its budget; a startup receipt still needs the full
   * anchor and green pair (fullRetryReceiptPaired). Harm prevented: a late or retried green that
   * replaced the anchor making every later main run after a restart refused as a baseline.
   */
  private restoreEqualTreeRetryHistory(): boolean {
    this.equalTreeRetryHistoryKnown = false;
    this.equalTreeRepeatRetryFiles.clear();
    this.equalTreeCleanMain = null;
    this.equalTreeCleanMainFresh = false;
    if (this.cfg.peerOnly || !this.startupReceiptAllowed || !this.health.isHealthy()) return false;
    if (fs.existsSync(this.equalTreeRetryPendingPath)) {
      this.audit({ event: 'equal-tree-retry-history-restore-refused', reason: 'pending-attempt', failed: 'pending-attempt' });
      return false;
    }
    const history = this.readFlakyHistory();
    const state = history.equalTreeRetryHistory;
    const trust = this.trust();
    const lease = this.leaseState();
    const me = this.cfg.machineId;
    // One clock reading decides the history age and names the cause, so the two can never disagree.
    const decidedAt = this.now();
    const proof = state ? retryHistoryProof(state) : null;
    const writtenAt = state ? Date.parse(state.writtenAt) : NaN;
    if (!state?.known || !state.cleanMain || !!trust.retryHistoryInvalidatedAt || !state.holding || !trust.holding
      || !lease.holds || holdingDecision(state.holding, lease, me) !== 'keep'
      || holdingDecision(trust.holding, lease, me) !== 'keep'
      || !proof || !Number.isFinite(writtenAt) || writtenAt > decidedAt
      || decidedAt - writtenAt >= PEER_TRUST_LIMITS.refreshCapMs
      || proof.machineId !== me || proof.verifierVersion !== this.cfg.verifierVersion
      || proof.policyHash !== this.policyHash || proof.nodeVersion !== this.cfg.nodeVersion
      || !Number.isFinite(Date.parse(state.cleanMain.finishedAt)) || Date.parse(state.cleanMain.finishedAt) > writtenAt
      || !isValidSha(state.cleanMain.headSha)
      || (history.greenMain?.origin === 'local'
        && history.greenMain.notClean.some((file) => !state.files.some((row) => row.file === file)))) {
      // B16: name the first check that failed (recording only; the condition above decides).
      this.audit({ event: 'equal-tree-retry-history-restore-refused', reason: 'receipt-or-identity-mismatch',
        ...this.retryHistoryRestoreFailure(history, trust, lease, decidedAt) });
      return false;
    }
    const now = this.now();
    if (state.files.some((row) => row.seenAt > now || !row.file || row.file.includes('\0'))) {
      this.audit({ event: 'equal-tree-retry-history-restore-refused', reason: 'invalid-or-future-entry', failed: 'invalid-or-future-entry' });
      return false;
    }
    for (const row of state.files) {
      if (now - row.seenAt < EQUAL_TREE_REPEAT_RETRY_WINDOW_MS) this.equalTreeRepeatRetryFiles.set(row.file, row.seenAt);
    }
    this.equalTreeCleanMain = state.cleanMain;
    this.equalTreeRetryHistoryKnown = true;
    this.audit({ event: 'equal-tree-retry-history-restored', cleanHead: state.cleanMain.headSha,
      writtenAt: state.writtenAt, headSha: trust.anchor?.head ?? null, finishedAt: trust.anchor?.finishedAt ?? null,
      anchorFullEvidence: trust.anchor?.fullEvidence === true, files: this.equalTreeRepeatRetryFiles.size });
    return true;
  }

  /**
   * Persist retry state. The retry rows are known whenever this process knows them from a clean
   * origin, bound to this process identity and the lease holding; they no longer depend on the
   * anchor having full evidence. The full-evidence anchor is still saved beside them, paired with
   * the local green, for the startup receipt check.
   */
  private persistEqualTreeRetryHistory(clearPendingMarker = true, attemptToken?: string): boolean {
    this.pruneEqualTreeRepeatRetryFiles();
    const trust = this.trust();
    const anchor = trust.anchor?.fullEvidence ? trust.anchor : null;
    const state: EqualTreeRetryHistory = {
      v: 1,
      known: this.equalTreeRetryHistoryKnown && !!this.equalTreeCleanMain,
      files: [...this.equalTreeRepeatRetryFiles].map(([file, seenAt]) => ({ file, seenAt })).sort((a, b) => a.file.localeCompare(b.file)),
      cleanMain: this.equalTreeCleanMain,
      anchor,
      holding: trust.holding,
      proof: { machineId: this.cfg.machineId, verifierVersion: this.cfg.verifierVersion,
        policyHash: this.policyHash, nodeVersion: this.cfg.nodeVersion },
      writtenAt: new Date(this.now()).toISOString(),
    };
    const history = this.readFlakyHistory();
    if (anchor && (history.greenMain?.origin !== 'local' || history.greenMain.headSha !== anchor.head
      || history.greenMain.finishedAt !== anchor.finishedAt)) {
      this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'green-main-anchor-mismatch' });
      this.failEqualTreeRetryHistoryPersistence('green-main-anchor-mismatch');
      return false;
    }
    history.equalTreeRetryHistory = state;
    if (!this.writeFlakyHistory(history)) {
      this.failEqualTreeRetryHistoryPersistence('history-write-failed');
      return false;
    }
    try { this.syncRetryHistoryDirectory(); }
    catch (error) {
      // @silent-fallback-ok: directory sync failure disables retry history and blocks the baseline before credit can continue
      this.audit({ event: 'equal-tree-retry-history-write-failed', phase: 'sync-state-directory', detail: String(error).slice(0, 160) });
      this.failEqualTreeRetryHistoryPersistence('sync-state-directory-failed');
      return false;
    }
    if (clearPendingMarker && !this.clearEqualTreeRetryHistoryAttempt(attemptToken)) {
      this.failEqualTreeRetryHistoryPersistence('pending-marker-clear-failed');
      return false;
    }
    // A recorded invalidation is lifted only by fresh evidence: a clean main established in this
    // process, now saved and synced as known history. The history is on disk before the trust
    // write, so a crash between them leaves the invalidation standing (restore refuses). A failed
    // trust write also leaves it standing.
    if (trust.retryHistoryInvalidatedAt && state.known && this.equalTreeCleanMainFresh) {
      delete trust.retryHistoryInvalidatedAt;
      if (this.saveTrust()) this.audit({ event: 'equal-tree-retry-history-invalidation-cleared', cleanHead: state.cleanMain?.headSha ?? null });
      else trust.retryHistoryInvalidatedAt = new Date(this.now()).toISOString();
    }
    return true;
  }

  private readFlakyHistory(): FlakyHistory {
    try {
      const o = JSON.parse(fs.readFileSync(this.flakyHistoryPath, 'utf-8')) as Partial<FlakyHistory>;
      if (o && o.v === 1 && o.files && typeof o.files === 'object') {
        const green = o.greenMain ?? null;
        if (green !== null && (!green || typeof green !== 'object' || typeof green.headSha !== 'string'
          || !isValidSha(green.headSha) || typeof green.finishedAt !== 'string'
          || !Number.isFinite(Date.parse(green.finishedAt)) || !Array.isArray(green.notClean)
          || !green.notClean.every((file) => typeof file === 'string')
          || green.origin !== undefined && green.origin !== 'local')) {
          return { v: 1, files: o.files, greenMain: null, unreadable: true };
        }
        if (o.named !== undefined && (!Array.isArray(o.named) || !o.named.every((row) => row
          && typeof row.file === 'string' && typeof row.test === 'string' && typeof row.owner === 'string'
          && Array.isArray(row.seen) && row.seen.every((at) => typeof at === 'string' && Number.isFinite(Date.parse(at)))
          && (row.quarantinedAt === null || (typeof row.quarantinedAt === 'string' && Number.isFinite(Date.parse(row.quarantinedAt))))))) {
          return { v: 1, files: o.files, greenMain: o.greenMain ?? null, unreadable: true };
        }
        return { v: 1, files: o.files, greenMain: o.greenMain ?? null, ...(o.named ? { named: o.named } : {}),
          ...(validEqualTreeRetryHistory(o.equalTreeRetryHistory) ? { equalTreeRetryHistory: o.equalTreeRetryHistory } : {}) };
      }
    } catch (error) {
      // @silent-fallback-ok: missing history starts unknown and cannot authorize retry-bearing credit or baseline reuse
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { v: 1, files: {}, greenMain: null };
    }
    return { v: 1, files: {}, greenMain: null, unreadable: true };
  }

  private writeFlakyHistory(h: FlakyHistory): boolean {
    if (h.unreadable) return false;
    try {
      // Bounded: newest 500 files.
      const entries = Object.entries(h.files).sort(([, a], [, b]) => ((a.seen.at(-1) ?? '') < (b.seen.at(-1) ?? '') ? 1 : -1)).slice(0, 500);
      const out: FlakyHistory = { v: 1, files: Object.fromEntries(entries), greenMain: h.greenMain,
        ...(h.named ? { named: h.named } : {}), ...(h.equalTreeRetryHistory ? { equalTreeRetryHistory: h.equalTreeRetryHistory } : {}) };
      fs.mkdirSync(this.lvStateDir, { recursive: true });
      const tmp = this.flakyHistoryPath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(out)); /* state-registry: local-verify-flaky */
      const fd = fs.openSync(tmp, 'r');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(tmp, this.flakyHistoryPath);
      return true;
    } catch (e) {
      // @silent-fallback-ok: a failed history write returns false; retry-history callers disable credit and retain pending state
      this.audit({ event: 'flaky-history-write-failed', detail: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  /** The last green `main` record this machine holds (its head and the files that were NOT clean on it). */
  private saveGreenMain(record: LocalVerifyRecord): void {
    const h = this.readFlakyHistory();
    h.greenMain = { headSha: record.headSha, finishedAt: record.finishedAt, notClean: (record.flakyRetried ?? []).map((f) => f.file), origin: 'local' };
    this.writeFlakyHistory(h);
  }

  /**
   * What a PR verify's isolation re-run may use: allowed only with a green main record on this
   * machine. `importRelatedRerun` is the live switch and `flakyOnMain` the named tests a `main`
   * verify here saw fail and pass alone (empty when the switch is off, or nothing is allowed):
   * with both, a failed file that imports a changed file may be re-run three times (spec
   * local-verify-import-related-rerun.md). Read when a run starts and once per peer dispatch.
   */
  isolationInput(): { allowed: boolean; notCleanOnGreenMain: string[]; importRelatedRerun: boolean; flakyOnMain: FlakyOnMainFile[] } {
    const hist = this.readFlakyHistory();
    const g = hist.greenMain;
    // SEC-113 D2.1: checked on every read. A record without `origin: 'local'` (written by older code,
    // possibly from a peer green, including after a rollback) never enables isolation re-runs.
    const base = g && g.origin === 'local' ? { allowed: true, notCleanOnGreenMain: g.notClean } : { allowed: false, notCleanOnGreenMain: [] as string[] };
    const on = this.importRelatedRerunOn();
    return { ...base, importRelatedRerun: on, flakyOnMain: on && base.allowed ? this.flakyOnMainList(hist, base) : [] };
  }

  /** file → { count, lastSeen, lane } over the journal and this process's records. */
  flakyFiles(): Record<string, { count: number; lastSeen: string; lane: string }> {
    return Object.fromEntries([...this.flaky.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  /**
   * Once-per-episode bookkeeping for an active hold: one `main-red-held` audit line per held
   * PR, and — only once `main` is RED (a first failure raises no notice, spec §2) — one deduped
   * item for the "main is red" condition (`local-verify:main-red-hold`) naming the failing
   * check and every PR already fixing it, re-raised (same id: the row's body refreshes) only
   * when the red head or the sorted fixing list changes, so a second session does not write
   * the same fix.
   */
  private readonly mainRedNotice = new MainRedNotice();

  /** Tell the operating session (monitoring.localVerify.operatorSession) once; the attention row stays the record. */
  private tellOperator(m: LineNotice | null): void {
    const send = this.operatorNotifier;
    if (!m || !send) return;
    void send(m).then((r) => this.audit({ event: 'main-red-notice', subject: m.subject, sent: r.sent, phase: r.phase ?? null }),
      (e) => this.audit({ event: 'main-red-notice', subject: m.subject, sent: false, why: (e instanceof Error ? e.message : String(e)).slice(0, 120) }));
  }

  private noteHold(d: Extract<MainRedHoldDecision, { active: true }>): void {
    for (const r of d.repairPrs) if (!this.repairSeen.has(r.pr)) this.repairSeen.set(r.pr, r);
    for (const h of d.heldPrs) {
      if (this.heldAudited.get(h.pr) === d.redHead) continue;
      this.heldAudited.set(h.pr, d.redHead);
      this.audit({ event: 'main-red-held', pr: h.pr, redHead: d.redHead, reason: h.reason, failingFiles: d.failingFiles, state: d.state });
    }
    if (d.state !== 'main-red') return;
    this.tellOperator(this.mainRedNotice.onRed(d.redHead, d.failingFiles, d.heldPrs.length, this.health.snapshot().lastGreenHead));
    // Sorted: the same PRs in another order (one started, one was remembered, a label re-sorted
    // the queue) is the same news and must not repost the item or reopen an acknowledged row.
    const prs = d.repairPrs.map((r) => r.pr).sort((a, b) => a - b);
    const signature = `${d.redHead}|${prs.join(',')}`;
    if (this.holdSignalled === signature) return;
    this.holdSignalled = signature;
    const key = MAIN_RED_HOLD_SIGNAL_KEY;
    const fixing = d.repairPrs.length === 0
      ? 'No queued PR is fixing it yet.'
      : `Already fixing it: ${prs.map((pr) => `PR #${pr}`).join(', ')}. Check ${prs.length === 1 ? 'it' : 'them'} before writing another fix.`;
    const detail = {
      // `note` first: the attention summary reads it as the plain-words body.
      note: `main is red on ${d.failingFiles.join(', ')}. ${fixing} ${d.heldPrs.length} other PR${d.heldPrs.length === 1 ? '' : 's'} held until main is green. A fix runs first when its diff touches the failing file or its title or body names it; a revert of the breaking change also runs first.`,
      redHead: d.redHead, lastGreenHead: this.health.snapshot().lastGreenHead ?? 'unknown', failingFiles: d.failingFiles,
      repairPrs: [...d.repairPrs].sort((a, b) => a.pr - b.pr).map((r) => ({ pr: r.pr, by: r.by, file: r.file })), heldPrs: d.heldPrs.map((h) => h.pr),
    };
    this.audit({ event: 'signal', key, ...detail });
    try { this.seams.signal?.(key, detail); } catch { /* @silent-fallback-ok: a signal sink failure never changes the queue */ }
  }

  /**
   * Close the hold item. Keyed on the stable id, not on memory: after a restart the item may be
   * open while nothing in memory says so; closing a row that is not open is a no-op.
   */
  private clearHoldSignal(resolution: string): void {
    this.holdSignalled = null;
    this.audit({ event: 'signal-cleared', key: MAIN_RED_HOLD_SIGNAL_KEY, resolution });
    try { this.seams.clearSignal?.(MAIN_RED_HOLD_SIGNAL_KEY, resolution); } catch { /* @silent-fallback-ok: a clear-sink failure never changes the queue; the attention lifecycle still expires the row */ }
  }

  private clearMainFailure(): void {
    if (this.mainFailure === null && this.heldAudited.size === 0 && this.holdSignalled === null && this.repairSeen.size === 0) return;
    this.spare = null;
    this.spareSpent = null;
    this.mainFailure = null;
    this.heldAudited.clear();
    this.clearHoldSignal('main is green again');
    this.repairSeen.clear();
    this.holdIdleAudited = null;
    try {
      SafeFsExecutor.safeRmSync(this.mainFailurePath, { force: true, operation: 'local-verify:main-failure-cleared' });
    } catch (e) {
      this.audit({ event: 'main-failure-remove-failed', detail: e instanceof Error ? e.message : String(e) });
    }
  }

  private readMainFailure(): MainFailureDetail | null {
    try {
      const o = JSON.parse(fs.readFileSync(this.mainFailurePath, 'utf-8')) as { v?: unknown; detail?: MainFailureDetail; spent?: number };
      const d = o?.v === 1 ? o.detail : undefined;
      if (d && isValidSha(d.headSha) && Array.isArray(d.files) && d.files.every((f) => typeof f === 'string') && Array.isArray(d.reasons) && typeof d.recordedAt === 'string') {
        this.spareSpent = o.spent && Number.isSafeInteger(o.spent) && o.spent > 0 ? o.spent : null;
        return { headSha: d.headSha, files: d.files, reasons: d.reasons.filter((r): r is string => typeof r === 'string'), messages: d.messages && typeof d.messages === 'object' ? d.messages : {}, recordedAt: d.recordedAt };
      }
    } catch { /* @silent-fallback-ok: missing/unreadable ⇒ failing files unknown ⇒ no hold (today's behaviour) */ }
    return null;
  }

  private writeMainFailure(d: MainFailureDetail, spent?: number): boolean {
    try {
      fs.mkdirSync(this.lvStateDir, { recursive: true });
      const tmp = `${this.mainFailurePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ v: 1, detail: d, spent }), { mode: 0o600 }); /* state-registry: local-verify-main-failure */
      fs.renameSync(tmp, this.mainFailurePath);
      return true;
    } catch (e) {
      this.audit({ event: 'main-failure-write-failed', detail: e instanceof Error ? e.message : String(e) });
      return false; // @silent-fallback-ok: the audit records the failed write and the coordinator refuses the offer.
    }
  }

  /** Metadata-only audit log, rotating at 5 MB, 10 files kept. */
  /** The trusted logins for eligibility, with the operator login read live when a reader is wired. */
  private logins(): { expectedGhLogin: string; operatorGhLogin: string | null } {
    const live = this.cfg.liveOperatorGhLogin;
    return { expectedGhLogin: this.cfg.expectedGhLogin, operatorGhLogin: live ? live() : (this.cfg.operatorGhLogin ?? null) };
  }

  private audit(event: Record<string, unknown>): void {
    appendLocalVerifyAudit(this.auditPath, event, this.now());
  }
}

/** The PR's changed files from its view (null when the seam did not read them). */
function viewFiles(view: PrView): string[] | null {
  if (!Array.isArray(view.files)) return null;
  return view.files.filter((f) => !!f && typeof f.path === 'string').map((f) => f.path).slice(0, 300);
}

/** Append one metadata-only line to the local-verify audit log (rotates at 5 MB, 10 files kept). Never throws. */
export function appendLocalVerifyAudit(p: string, event: Record<string, unknown>, nowMs: number): void {
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const line = JSON.stringify({ ts: new Date(nowMs).toISOString(), ...event }) + '\n';
    let size = 0;
    try { size = fs.statSync(p).size; } catch { size = 0; }
    if (size + line.length > LOCAL_VERIFY_LIMITS.auditRotateBytes) {
      const keep = LOCAL_VERIFY_LIMITS.auditKeepFiles - 1; // base file + .1 … .9
      try { SafeFsExecutor.safeRmSync(`${p}.${keep}`, { force: true, operation: 'local-verify:audit-rotate' }); } catch { /* @silent-fallback-ok */ }
      for (let i = keep - 1; i >= 1; i--) {
        if (fs.existsSync(`${p}.${i}`)) fs.renameSync(`${p}.${i}`, `${p}.${i + 1}`);
      }
      if (fs.existsSync(p)) fs.renameSync(p, `${p}.1`);
    }
    fs.appendFileSync(p, line); /* state-registry: local-verify-audit */
  } catch { /* @silent-fallback-ok: the audit log never breaks a verify */ }
}
