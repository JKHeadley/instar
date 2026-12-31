/**
 * Focused preflight may shorten a stable red, but a green still requires every full lane.
 * The local-verify run orchestrator (spec local-verify-merge-authority.md §2 Run
 * steps 1–5 and 8): one verify of one (head, base) merge, driven entirely through
 * injected seams (git, process, fs, clock, test-runner holders) so it is unit
 * testable without spawning anything. The real seams live in `orchestratorSeams.ts`
 * and run inside the `runVerifyMain` child process, never in the server.
 *
 * This is the TRUSTED side: it always runs from the installed server's copy.
 * From the merge tree it takes only what the run is meant to exercise (the
 * package.json build and lint command lists, the vitest configs, tests/setup).
 *
 * Outcomes: `error` is infrastructure (a deadline, a crash, an install failure,
 * a merge conflict); `failure` is a check that failed (build, lint, a test, a
 * dirty tree). A foreign full suite seen before lane 1, or still present after
 * waiting in place before lane 2/3, returns `requeue` — never an attempt.
 */

import crypto from 'node:crypto';
import { validateRentalAggregate } from './rentalEvidence.js';
import { MAC_TESTS_MAX, mayTestOutside, PLACE_LINES, type NeedsAMac } from './landingApart.js';
import { homeFiles, OUTSIDE_MAX_MS, runOutside, type OutsideNote } from './outsideRun.js';
import { runRental, type RentalRunInput, type RentalReceipt, type RentalTransport } from './rentalRunner.js';
import type { SplitAssignment, SplitReport } from './splitEvidence.js';
import { validOrdered } from './trainDispatch.js';
import { predictTrainMerge } from './trainGit.js';
import { recomputeTrainPlan, sameTrainPlan, type TrainPlan } from './trainPrefix.js';
import path from 'node:path';
import { FailureEvidence, FAILURE_EVIDENCE_FILE, keepRawReports, maskedLabel } from './failureEvidence.js';
import type { UnitProcessOutput } from './unitProcessOutput.js';
import { createRunLoadSampler, NO_HOST_SAMPLE, type HostNowSample } from './runLoadSample.js';

export interface UnitProcessTranscript {
  step: string;
  status: number | null;
  signal: string | null;
  stdout: UnitProcessOutput;
  stderr: UnitProcessOutput;
}
import { computeInventory, isInventoried, LANES, type LaneName } from './inventory.js';
import { FILE_CAUSES_SUFFIX, progressQuietMs, readFileCauses, readProgress, readTaskUpdateTimeouts, readUnhandledErrors } from './unhandledErrorsReporter.js';
import type { OpaqueReach } from './runtimeImportGraph.js';
import { FLAKY_LIST_PATH, flakyListEligibility, parseFlakyList, type FlakyList, type FlakyListEntry } from './flakyList.js';
import { clearNamedFlakeFailures, namedFlakeRetryPassed, namedFlakeRetryPattern, namedFlakeRetrySelection } from './namedFlakeRetry.js';

/** A progress snapshot larger than this is ignored (it is at most ~10 short paths). */
export const PROGRESS_MAX_BYTES = 64 * 1024;
/** No test file or case reported for this long at a lane's deadline: hung. The slowest file takes 71 seconds (2026-12-27). */
export const STILL_MOVING_MS = 10 * 60_000;
import {
  decideIsolationRerun, evaluateRun, importRelatedEligibility, parseVitestJson, passedByName, successfulLaneFileTimings, withoutNames,
  type FileCounts, type FlakyOnMainFile, type FlakyOnMainTest, type ImportRelatedRefusal, type LaneRunInput, type LaneTotals, type ParsedLaneReport,
} from './laneReport.js';
import { boundedTail } from '../core/boundedInput.js';
import { loadTrainParser } from './trainParser.js';
import { evaluateSkipRatchet, loadTypescript, type ChangedTestFile, type TsModule } from './skipRatchet.js';
import { classifyHarness, harnessReasonPaths, protectedPath as isProtectedPath, protectedPathMatches } from './harnessClassifier.js';
import { independentReviewProblem, isTracePath } from '../../scripts/lib/instar-dev-trace.mjs';
import { FLAKY_RETRIED_MAX, isValidSha, validateRecord, type FlakyRetry, type LocalVerifyRecord, type PreflightEvidence, type RuleTestsEvidence } from './record.js';
import { effectivePreflightMode, PREFLIGHT_LIMITS } from './preflight.js';
import { PreflightCleanupError, runFocusedPreflight } from './runFocusedPreflight.js';
import { effectiveRuleTestsMode, RULE_TESTS_LIMITS, RULE_TESTS_LIST_PATH } from './ruleTestsFirst.js';
import { runRuleTestsFirst } from './runRuleTestsFirst.js';
import { ATTEMPT_ID_RE, attemptOwns, attemptRootPath, claimAttempt, processAlive, realPathOf, resolvesWithin, sweepAttemptRoots, type AttemptClaim } from './attemptRoot.js';
import { measureSwitchedOff, parseUniverseOutput, universeScript, withOneRetry, type EvalResult, type SwitchedOff } from './switchedOffSet.js';
import { IMPORT_RELATED_RERUN, LOCAL_VERIFY_DEADLINES, LOCAL_VERIFY_IDENTITY, LOCAL_VERIFY_LIMITS, type LocalVerifyDeadlines } from './policy.js';
export type { FlakyOnMainFile, FlakyOnMainTest, ImportRelatedRefusal } from './laneReport.js';
import { DURATIONS_MAX_BYTES, filterOverlapGroups, mergeDurations, partitionFiles, planShards, type FileDurations } from './shardPlan.js';
import { ONE_RETRY_FILE, ONE_RETRY_MS, oneRetryRefusal, oneRetryRow, readOneRetryRows } from './oneRetry.js';
import type { LeftoverPrefix, ReapOptions, ReapResult } from './leftoverReaper.js';
import { RUN_TEMP_NAME } from './runTempName.js';
import { firstPartActive, selectFirstPart, type FirstPartInput, type FirstPartLaneSummary, type FirstPartSelection, type FirstPartSummary } from './firstPart.js';
import { documentsReadBySource, qualifiesForShortRun, selectShortRun } from './shortRun.js';
import { validFirstPartEvidence, type FirstPartEvidence, type ObservationDetail, type FileFailure } from './firstPartReport.js';
import {
  BorrowedLaneFlow, admitHelperPasses, editsCheckFixtures, filesDigest, selectVerifyBaseline, FLOW_LANES, LANE_FLOW,
  type BorrowedChildInput, type BorrowedFlowResult, type FileComparison, type FlowLane, type ProxyCall,
} from './borrowedLaneFlow.js';

/** Upper bounds on processes per slow lane. Defaults are set separately in LOCAL_VERIFY_LIMITS. */
export const MAX_LANE_SHARDS = { integration: 10, e2e: 8 } as const;
/** Upper bound for the per-machine unit-lane worker setting (`laneShards.unitWorkers`). */
export const MAX_UNIT_WORKERS = 12;
/** Upper bound for per-machine unit-lane processes (`laneShards.unitParts`). */
export const MAX_UNIT_PARTS = 4;

// ── Seams ──────────────────────────────────────────────────────────────

export interface GitResult {
  status: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export interface ExecResult {
  status: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  deadlineKilled: boolean;
  /** Stopped through `opts.signal` (fail-fast: a sibling lane already failed); never set with `deadlineKilled`. */
  aborted?: boolean;
  pid: number | null;
  /** For isolated preflight commands, every process in the dedicated group exited. */
  quiescent?: boolean;
  /** Set with `quiescent: false` when the last read of the group was its own `ps`, ended by its timeout: the group is unknown, not proved alive. */
  groupReadDeadlineKilled?: true;
  /** The final observation could not establish membership within its budget. */
  groupReadUnknown?: true;
  /** Set when the final read still saw members: their program names, never their arguments. */
  groupLeftover?: string;
  unitOutput?: Pick<UnitProcessTranscript, 'stdout' | 'stderr'>;
}

export interface GitCallOpts {
  /** Apply the fixed identity and timestamp only to a predicted commit-tree. */
  trainCommit?: boolean;
  cwd: string;
  operation: string;
  timeoutMs: number;
  gitDir: string;
  workTree?: string;
}

export interface OrchestratorFs {
  exists(p: string): boolean;
  mkdirp(p: string): void;
  writeFile(p: string, data: string | Uint8Array, options?: { mode: number; flag: 'wx' }): void;
  /** null when absent or unreadable. */
  readFile(p: string): string | null;
  /** Size in bytes, null when absent or unreadable. Absent seam ⇒ the duration history is never read. */
  size?(p: string): number | null;
  /** A fresh private temp directory (outside the worktree). */
  mkdtemp(prefix: string): string;
  /** Recursive delete, scoped to local-verify's own directories by the real seam. */
  removeTree(p: string): Promise<void>;
  /** Entry names of a directory; null when unreadable. Absent seam ⇒ the orphan sweep is skipped. */
  list?(p: string): string[] | null;
  /** Resolved path; null when it cannot be resolved. */
  realpath?(p: string): string | null;
  /**
   * Whether any running process uses `dir` (its working folder is inside it, or
   * its command line names it). null when that cannot be read. Absent seam ⇒
   * the orphan sweep is skipped.
   */
  inUse?(dir: string): boolean | null;
  /** The same as `inUse`, from a process view read now (no reuse). Absent ⇒ the attempt sweep is skipped. */
  inUseNow?(dir: string): boolean | null;
  /** The folder `mkdtemp` creates run temp folders in. Absent seam ⇒ leftover `lv-tmp-` folders are not swept. */
  tempRoot?(): string;
  /** Modification time (ms) of a real directory, never following a symlink; null for anything else or when unreadable. */
  dirMtimeMs?(p: string): number | null;
  /** True only when the lane temp folder's owner marker names this agent's verifier; false when absent, foreign or unreadable. */
  ownsTemp?(dir: string): boolean;
  /**
   * Reads the process list NOW and returns whether a run child whose attempt token starts with a given
   * prefix is running (null when the list could not be read). The sweep calls it once, after listing
   * the folders, so every listed folder's run started before the read. Absent seam ⇒ run-named temp
   * folders wait for the age rule like the rest.
   */
  runsAlive?(): (tokenPrefix: string) => boolean | null;
  /** Bytes under `dir` (every file, recursively); null when that cannot be read. Absent seam ⇒ kept entries are listed without a size. */
  treeSize?(dir: string): number | null;
  /**
   * Reads at most `maxBytes` of a regular file, never blocking on a FIFO or device and never
   * following a symlink. `over: true` when the file holds more than `maxBytes` (judged on bytes
   * actually read, so a file growing while it is read is caught). Absent seam ⇒ raw reports are not kept.
   */
  readRegularBounded?(p: string, maxBytes: number): { data: Uint8Array; bytes: number } | { skipped: 'over' | 'not-regular' | 'unreadable' };
}

export interface OrchestratorSeams {
  rentalTransport?: RentalTransport;
  /** Whether a process is running (the attempt sweep's owner check). Absent ⇒ signal 0. */
  pidAlive?(pid: number): boolean;
  /**
   * Run git with repository discovery closed: `gitDir` (the bare clone, or a run worktree's
   * admin dir under `<bare>/worktrees/`) and, for working-tree steps, `workTree` are pinned
   * explicitly by the real seam (GIT_DIR / GIT_WORK_TREE / GIT_CEILING_DIRECTORIES).
   */
  git(args: string[], opts: GitCallOpts): Promise<GitResult>;
  exec(
    command: string,
    args: string[],
    opts: { cwd: string; env: NodeJS.ProcessEnv; deadlineMs: number; /** Asked when the deadline is reached: this much longer, or 0 to stop. */ moreTimeMs?: () => number; onPid?: (pid: number) => void; signal?: AbortSignal; isolatedGroup?: boolean; captureUnitOutput?: boolean },
  ): Promise<ExecResult>;
  fs: OrchestratorFs;
  keepUnitTranscripts?(input: {
    headSha: string;
    startedAtMs: number;
    transcripts: readonly UnitProcessTranscript[];
  }): Promise<string>;
  now(): number;
  sleep(ms: number): Promise<void>;
  /** Live full-suite holders of the host test-runner bound that are not one of `ours`. */
  foreignSuiteHolders(ours: ReadonlySet<number>): Array<{ pid: number }>;
  /**
   * Take ONE full-suite slot of the host test-runner bound for the lane phase, so the
   * concurrent lane processes (children of this process) nest under it. Returns the
   * release function, 'busy' when the slot is held elsewhere (the run re-queues), or
   * null when the bound admitted without a slot (fail-open). Absent ⇒ no hold.
   */
  holdSuiteSlot?(): Promise<(() => void) | 'busy' | null>;
  /** Atomic host admission before any paired setup. Never admits on an uncertain lock. */
  holdPairedSlot?(tag: string): Promise<(() => void) | 'busy' | null>;
  log(event: Record<string, unknown>): void;
  /**
   * Record a degradation beyond the run log, so a problem that silently stops a safety
   * behaviour (an unreadable kept-failed.json stopping all sweeping) is seen without
   * reading a run's log. The run child collects these into its result; the server's
   * DegradationReporter records them (the child must not write the server's file). Absent ⇒ log only.
   */
  degrade?(event: RunDegradation): void;
  /**
   * Every file reachable through relative RUNTIME imports from `files` (absolute paths; roots
   * included): runtimeImportGraph.ts. Throws when the scan cannot be trusted; the caller refuses.
   */
  importGraph?(files: string[]): string[];
  /** Of `tests`, those that can reach one of `sources`, all repo-relative (runtimeImportGraph.ts). Throws when nothing can be read. */
  testsReaching?(runDir: string, tests: readonly string[], sources: readonly string[]): string[];
  /**
   * For a failed file no import edge links to the change: the first test-side file of its graph
   * (`rel`, repo-relative) that can run changed code anyway (built output, a runnable entry, a
   * spawned process, a changed file named), or null. Throws when a file cannot be read; the caller
   * refuses on a throw or when this seam is absent (runtimeImportGraph.ts testSideRuntimeReach).
   */
  runtimeReach?(runDir: string, rel: readonly string[], changed: ReadonlySet<string>): { file: string; reason: OpaqueReach } | null;
  /** Absolute path of the trusted unhandled-errors reporter; null/absent ⇒ unknown ⇒ no isolation re-run. */
  unhandledErrorsReporter?(): string | null;
  /**
   * The verify's way to its own server's borrowed-helper proxy (loopback, the attempt token, 5 s a
   * call; any failure is no answer). Absent ⇒ a verify never asks a helper, whatever its input says.
   */
  borrowedProxy?(b: BorrowedChildInput): ProxyCall;
  /** The borrowed flow's own wait between polls (real time; never the run's clock). Absent ⇒ a timer. */
  borrowedSleep?(ms: number): Promise<void>;
  /**
   * The TypeScript module for the skip ratchet's parser. Absent ⇒ resolved from the
   * run worktree (installed by `npm ci`), then the verifier's own install.
   */
  typescript?(): TsModule;
  /**
   * End this machine's leftover processes under the given path prefixes (leftoverReaper.ts:
   * own user only, never this process or its ancestors; SIGCONT then SIGKILL). Absent ⇒ no reap.
   */
  reapLeftovers?(prefixes: LeftoverPrefix[], opts?: ReapOptions): Promise<ReapResult>;
  /**
   * One host reading for diagnostics: free memory, swap, the agent server's memory and the
   * 1-minute load (runLoadSample.sampleHostNow). Never throws; unknown parts are null.
   * Absent ⇒ no step-load events and the run-load sample keeps those fields null.
   */
  sampleHost?(agentHome: string): Promise<StepLoadSample>;
}

/** A sampleHost reading: the host sample plus the 1-minute load average. */
export type StepLoadSample = HostNowSample & { cpuLoad1: number | null };

/**
 * The run's own folders as reaper prefixes: its run worktree and every temp folder it made,
 * in both spellings macOS shows for `/private/tmp` (commands print either).
 */
export function runLeftoverPrefixes(runDir: string, tempDirs: readonly string[]): LeftoverPrefix[] {
  const out = new Set<string>();
  for (const d of [runDir, ...tempDirs]) {
    const bare = d.replace(/\/+$/, '');
    if (bare.length < 6) continue;
    out.add(bare);
    if (bare.startsWith('/private/')) out.add(bare.slice('/private'.length));
  }
  return [...out].map((prefix) => ({ prefix, minAgeS: 0 }));
}

// ── Input / output ─────────────────────────────────────────────────────

export interface VerifyRunInput {
  repo: string;
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  /** 'main' for a post-merge verify of `main` (pr 0, headSha == baseSha); absent for a PR. */
  kind?: 'main';
  /** Coordinator-only failed-file diagnostic. Never produces a verification record. */
  mainFailureFiles?: string[];
  /** The agent home; the verifier owns `<agentHome>/.worktrees/.verify/` only. */
  agentHome: string;
  /**
   * Opt-in: a trusted attempt id (lower-case hex, 16-64). When set, every path the run writes
   * lives under `<verifyRoot>/attempts/<id>/`, claimed exclusively before set-up (attemptRoot.ts),
   * so two attempts on one head never remove each other's files. Absent: the paths are unchanged.
   */
  attemptId?: string;
  /** Both slots require distinct private attempt roots. Omit for single-run hosts. */
  slotId?: 0 | 1;
  /** Fetch URL for the bare clone's `origin`. */
  remoteUrl: string;
  nodeVersion: string;
  machineId: string;
  verifierVersion: string;
  policyHash: string;
  /** The watcher's protected-path list (prefix semantics). */
  protectedList: readonly string[];
  /**
   * PR verifies only: whether an isolation re-run may treat a failed file as possibly flaky.
   * `allowed` is false when this machine has no green `main` record; `notCleanOnGreenMain`
   * lists files that did not pass cleanly there (they were themselves re-run-passed). Absent
   * on a PR verify ⇒ no re-run. `main` verifies ignore it (the plain rule).
   * `importRelatedRerun` (the coordinator's switch, absent ⇒ off) and `flakyOnMain` (its list
   * of tests a `main` verify saw fail and pass alone) let a failed file that imports a changed
   * file be re-run three times when every one of its failed tests is on that list (spec
   * local-verify-import-related-rerun.md). This child reads neither config nor the history.
   */
  isolation?: IsolationInput;
  /** A peer verify (spec local-verify-capacity.md Part D): copied onto the record as `attempt`. */
  attempt?: { id: string; coordinatorMachineId: string; leaseEpoch: number | null };
  /**
   * PR verifies only: once a lane ends with a failure the isolation re-run did not clear, stop
   * the other lanes (the verdict is already `failure`). Absent/false ⇒ every lane runs to the end.
   */
  failFast?: boolean;
  /** Host-local focused preflight posture, read once when this attempt starts. */
  preflightMode?: 'off' | 'observe' | 'enforce';
  /** True only for an automatic watcher candidate that can be rediscovered after a lease move. */
  preflightRediscoverable?: boolean;
  /**
   * Host-local rule-tests-first posture (`monitoring.localVerify.ruleTestsFirst`), read once when
   * this attempt starts (spec local-verify-rule-tests-first.md). Absent or 'off' ⇒ the step never
   * runs. PR verifies only. Slice 1: 'enforce' is recorded but behaves exactly like 'observe'.
   */
  ruleTestsFirst?: 'off' | 'observe' | 'enforce';
  /**
   * A `main` verify only: also report each test file's counts and its names-and-outcomes digest
   * (`fileCounts` in the result), for the baseline results of borrowed helpers (spec
   * local-verify-borrowed-slices-count.md, F "Baseline results"). Absent: the lane reports are
   * parsed exactly as before and the result carries no such field.
   */
  fileCounts?: true;
  /**
   * Processes per slow lane (`monitoring.localVerify.laneShards`, 1..10 for integration and 1..8 for e2e),
   * and the per-machine unit-lane worker count `unitWorkers` (1..MAX_UNIT_WORKERS) and part count
   * `unitParts` (1..MAX_UNIT_PARTS; absent ⇒ 1, preserving the single-process lane). With a
   * likely-failing-first part, this bounds the parallel rest processes; the serial first part is
   * the existing prelude and is unchanged.
   * Absent ⇒ `LOCAL_VERIFY_LIMITS.integrationShards` / `e2eShards` / `unitWorkersParallel`.
   */
  laneShards?: { integration?: number; e2e?: number; unitWorkers?: number; unitParts?: number; oneRetry?: true };
  extraHarnessGlobs?: readonly string[];
  /**
   * PR verifies only (spec local-verify-likely-failing-first.md): this machine's setting is `on`
   * or `alternate`, with the coordinator's assignment of the pull request, the change's previous
   * failures and the likely-failing list in use. Absent ⇒ the setting is off here and the verify
   * runs exactly as it did before first parts existed. `main` verifies ignore it.
   */
  likelyFailingFirst?: FirstPartInput;
  /**
   * PR verifies only (`monitoring.localVerify.shortRunTestsDocs`, src/localVerify/shortRun.ts): the
   * setting is on for this machine. A change whose files are all tests and documents then runs only
   * its own tests, the tests that name a changed file and the folder scanners; the record carries
   * `shortRun`. Absent ⇒ every lane runs in full. `main` verifies and stacked reviews ignore it.
   */
  shortRun?: 'on';
  /** The setting and assignment read by the run machine before starting. */
  firstPartEvidence?: FirstPartEvidence;
  /**
   * PR verifies only, with a borrowed helper configured on this machine (spec
   * local-verify-borrowed-slices-count.md, F "Where the exchange runs"): the server's port, this
   * verify's own attempt token and the kept baseline results. Absent ⇒ the verify runs exactly as
   * without helpers. `main` verifies ignore it.
   */
  borrowed?: BorrowedChildInput;
  /** Already-scrubbed base environment (allowlisted by the service). */
  baseEnv: Record<string, string>;
  deadlines?: LocalVerifyDeadlines;
  /** CMT-2085 D1: the peer deadline scale these deadlines were derived from (absent = 1). */
  deadlineScale?: number;
  namedFlakeRetry?: { quarantined: ReadonlyArray<{ file: string; test: string }>; unavailable?: true };
  /**
   * Stacked start only: `baseSha` is the pinned base PR head and this is the main pinned with it.
   * The flags and the independent-review search then read main→head, the exact union the combined
   * change brings to main, and the pinned base head must be in the dependent head (else the
   * classification fails closed as unreadable). Absent: classified on baseSha→head as before.
   */
  stackReviewBaseSha?: string;
  /** Independently admitted child. Keep the real A and B heads on the record. */
  train?: TrainPlan;
  /** Supplied only by the peer's own local booking, never from a remote command. */
  rental?: RentalRunInput;
  /** Absolute path of the program that has the bulk of the tests run on borrowed Linux machines (outsideRun.ts). */
  outside?: string;
  /** Only with `outside`: the program that has the files that need a Mac run on another Mac. Absent: they run here. */
  outsideMac?: string;
}

/** The isolation block of a run input (built by the service; sent whole to a peer). */
export interface IsolationInput {
  allowed: boolean;
  notCleanOnGreenMain: readonly string[];
  importRelatedRerun?: boolean;
  flakyOnMain?: readonly FlakyOnMainFile[];
}

/**
 * Import-related failed files that got no re-run, by kind, each list bounded with its true
 * count beside it (the PR `run-detail` audit line carries them: the review reads the audit log).
 */
export interface IsolationRefusals {
  noMainEvidence: ImportRelatedRefusal[];
  noMainEvidenceCount: number;
  noMainEvidenceForTest: ImportRelatedRefusal[];
  noMainEvidenceForTestCount: number;
  importRelatedRefused: ImportRelatedRefusal[];
  importRelatedRefusedCount: number;
}

/** The first failing test of a failed file, bounded (spec §2: the full detail lives in the audit, not the status). */
export interface FailureDetail {
  file: string;
  lane: string;
  failed: number;
  message: string;
  /**
   * Set when the file was re-run alone and failed again: the re-run's message. For an
   * import-related file it starts `solo run n of 3: ` (or names a detail-only run) and the text
   * after it keeps the END of the failure, with a cut disclosed.
   */
  rerunMessage?: string;
}

/** At most this many failure details travel with a result. */
export const FAILURE_DETAILS_MAX = 30;

export interface Overlap {
  at: number;
  beforeLane: LaneName;
  holders: number[];
}

/** A degradation the run child noticed (disk-steward §5); the server's reporter records it. */
export interface RunDegradation { feature: string; primary: string; fallback: string; reason: string; impact: string }

export type VerifyRunResult = (
  | {
    kind: 'record'; record: LocalVerifyRecord; reasons: string[]; overlaps: Overlap[]; keptWorktree: string | null; failures?: FailureDetail[]; flakyRetried?: FlakyRetry[];
    /** PR verifies with the import-related rule on: the import-related files that got no re-run. */
    isolationRefusals?: IsolationRefusals;
    /** List-eligible files (reviewed flaky list) that got no rescue attempt, with why: counted beside rescues. */
    flakyRescueNotAttempted?: { count: number; files: Array<{ file: string; reason: string }> };
    /**
     * `main` verifies: for each `flakyRetried` file, the distinguishing failure line of each test
     * the record names (the same names, nothing more). The service stores it with the evidence.
     */
    flakyTestLines?: Record<string, Array<{ test: string; line: string; lineCut?: true }>>;
    /**
     * `main` verifies asked for it (`input.fileCounts`): file → [passed, failed, skipped, to-do,
     * names-and-outcomes digest], for every file that ran clean in its lane (a file that failed
     * there has no row, even when it passed alone afterwards). The server keeps it only from a green verify.
     */
    fileCounts?: Record<string, [number, number, number, number, string]>;
    /** Present when the run input carried `likelyFailingFirst`: the assignment, the setting, and each lane's first part as numbers. */
    firstPart?: FirstPartSummary;
    observation?: ObservationDetail;
    /** Complete first-pass failed-file inventory and lane coverage for a local main fallback. */
    retriedMainEvidence?: { coverage: string; failedFiles: string[] };
    /** Present when a borrowed helper took part: what it was sent, finished and how its results compared (the server alone updates the practice record). */
    borrowed?: BorrowedFlowResult;
    /** `main` verifies with per-file counts asked for: files that failed in their lane and failed again alone (at most 200). */
    confirmedFailed?: string[];
  }
  | { kind: 'requeue'; reason: RequeueReason; overlaps: Overlap[] }
  | { kind: 'main-focus'; headSha: string; files: string[]; outcome: 'passed' | 'failed' | 'inconclusive' }
  | { kind: 'invalid'; errors: string[] }
) & {
  /** Carried from the run child to the server, which has the only DegradationReporter that reaches /health. */
  degradations?: RunDegradation[];
};

export interface VerifyPaths {
  verifyRoot: string;
  bare: string;
  runsDir: string;
  runDir: string;
  reportsDir: string;
  keptListFile: string;
  /** Per-file durations of earlier runs on this machine (balanced shards only; never a verdict input). */
  durationsPath: string;
}

export function verifyPaths(agentHome: string, headSha: string, opts?: { attemptId?: string }): VerifyPaths {
  const verifyRoot = path.join(agentHome, '.worktrees', '.verify');
  const sha12 = headSha.slice(0, 12);
  // With an attempt id, everything but the verify root (the executors' boundary) moves under the
  // attempt's private root. attemptRootPath refuses an id that is not trusted hex.
  const base = opts?.attemptId !== undefined ? attemptRootPath(verifyRoot, opts.attemptId) : verifyRoot;
  return {
    verifyRoot,
    bare: path.join(base, 'repo.git'),
    runsDir: path.join(base, 'runs'),
    runDir: path.join(base, 'runs', sha12),
    reportsDir: path.join(base, 'reports', sha12),
    keptListFile: path.join(base, 'kept-failed.json'),
    durationsPath: path.join(base, 'file-durations.json'),
  };
}

/** The fixed bare-clone config, rewritten before every run (a test cannot persist a change). */
export function bareConfigTemplate(remoteUrl: string): string {
  return [
    '[core]',
    '\trepositoryformatversion = 0',
    '\tfilemode = true',
    '\tbare = true',
    '\thooksPath = hooks',
    '[remote "origin"]',
    `\turl = ${remoteUrl}`,
    '[user]',
    `\tname = ${LOCAL_VERIFY_IDENTITY.name}`,
    `\temail = ${LOCAL_VERIFY_IDENTITY.email}`,
    '[gc]',
    '\tauto = 0',
    // GitHub's mergeability check does not guess directory renames. Git's guess
    // misfires on this repo: every release empties upgrades/next/, so a PR that
    // adds a fragment there "conflicts" with a rename that never happened.
    '[merge]',
    '\tdirectoryRenames = false',
    '',
  ].join('\n');
}

/** Split a package.json script on `&&` into its command list. */
export function splitScript(script: string | undefined): string[] {
  if (typeof script !== 'string') return [];
  return script.split('&&').map((s) => s.trim()).filter(Boolean);
}

// Only this reviewed list is independent apart from its one report writer.
// A new command or flag restores serial order until reviewed and measured.
const MEASURED_LINT = '62eab9dfe978e7205eec3ba77af7751f077b4b5a85a1d5d0f964805c2ddcc216';

// This build was reviewed too: its first command writes a source file that checks read, and of what the others make only
// AFTER_BUILD reads anything (the copy of the standards in src/data). So the other checks may run beside the build.
const MEASURED_BUILD = 'bb298841c62c0bbaed88bf42772a6e00df14c8ded3bed361da4607d5c8c3b198';
const AFTER_BUILD = 'node scripts/lint-migration-consumer-completeness.js';
const isMeasured = (script: string | undefined, sha: string): boolean =>
  typeof script === 'string' && crypto.createHash('sha256').update(script).digest('hex') === sha;

async function runBuildAndLint(scripts: Record<string, string>, lint: boolean, check: (phase: 'build' | 'lint', cmd: string) => Promise<void>): Promise<boolean> {
  const build = splitScript(scripts.build);
  const beside = lint && isMeasured(scripts.build, MEASURED_BUILD) && isMeasured(scripts.lint, MEASURED_LINT);
  if (!beside) {
    for (const cmd of build) await check('build', cmd);
    if (lint) await runLint(scripts.lint, (cmd) => check('lint', cmd));
    return false;
  }
  await check('build', build[0]);
  const rest = async () => { for (const cmd of build.slice(1)) await check('build', cmd); };
  // Both end before a failure can reach the worktree cleanup; a failed build is named before a failed check.
  const ended = await Promise.allSettled([rest(), runLint(scripts.lint, (cmd) => check('lint', cmd), 8)]);
  for (const part of ended) if (part.status === 'rejected') throw part.reason;
  await check('lint', AFTER_BUILD);
  return true;
}

/** `together`: so many checks at a time, the report writer among them (no check reads its report), without AFTER_BUILD. Absent: four, the writer alone. */
async function runLint(script: string | undefined, check: (cmd: string) => Promise<void>, together?: number): Promise<void> {
  const commands = splitScript(script);
  if (!isMeasured(script, MEASURED_LINT)) {
    for (const cmd of commands) await check(cmd);
    return;
  }
  const readers = async (list: string[]) => {
    let next = 0;
    let first: { error: unknown } | undefined;
    const worker = async () => {
      while (!first && next < list.length) {
        try { await check(list[next++]); }
        catch (error) { first ??= { error }; }
      }
    };
    // Drain every started child before a failure can reach worktree cleanup.
    await Promise.all(Array.from({ length: together ?? 4 }, worker));
    if (first) throw first.error;
  };
  if (together) return readers(commands.filter((cmd) => cmd !== AFTER_BUILD));
  const writer = commands.indexOf('node scripts/lint-documented-only-countdown.mjs');
  await readers(commands.slice(0, writer));
  await check(commands[writer]);
  await readers(commands.slice(writer + 1));
}

/** Parse `git diff --name-status --no-renames` output. */
export function parseNameStatus(out: string): Array<{ status: string; path: string }> {
  const rows: Array<{ status: string; path: string }> = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    rows.push({ status: line.slice(0, tab).trim().charAt(0), path: line.slice(tab + 1) });
  }
  return rows;
}

const VERIFY_COMMIT_MESSAGE = 'local-verify merge';

/** Everything of the repository that `npm ci` reads, the files of its postinstall script included. */
export const INSTALL_INPUTS = ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', '.npmrc',
  'scripts/fix-better-sqlite3.cjs', 'scripts/resolve-node-binary.cjs', 'scripts/install-without-tunnel.sh'];

/**
 * The environment of `npm ci` in `dir`. The shell it names runs every install script but one: the tunnel program's, which loads
 * 20 MB from outside in each run and which no test needs. A tree without that file installs as before.
 */
function installEnv(seams: OrchestratorSeams, dir: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const shell = path.join(dir, 'scripts', 'install-without-tunnel.sh');
  return { ...env, HUSKY: '0', ...(seams.fs.exists(shell) ? { npm_config_script_shell: shell } : {}) };
}

class RunError extends Error {
  constructor(public readonly step: string, detail: string) {
    super(`${step}: ${detail}`);
  }
}

/** The record flags plus the independent review a flagged record may carry. */
type Flags = Pick<LocalVerifyRecord, 'harnessChanging' | 'protectedPath' | 'skipsAdded' | 'testsRemoved' | 'independentReview'>;

class RunFailure extends Error {
  constructor(public readonly reason: string) {
    super(reason);
  }
}

/** `outside-*`: a run outside did not end green. It is no result: the first lane tests the change. */
export type RequeueReason = 'foreign-suite-at-start' | 'foreign-suite-wait-exceeded' | 'outside-needs-a-mac' | 'outside-incomplete' | 'outside-red';

class Requeue extends Error {
  constructor(public readonly reason: RequeueReason) {
    super(reason);
  }
}

// ── The run ────────────────────────────────────────────────────────────

/**
 * An attempt's view of the seams: a write, a directory creation, a removal or a git worktree add
 * or remove is refused (logged, then thrown) unless its target is inside the attempt's claimed
 * root (checked again each time: same directory, same place, no symlink) or inside a temp folder
 * this run made. The verify root and its attempts folder may be created. Everything else passes.
 */
export function attemptScopedSeams(seams: OrchestratorSeams, verifyRoot: string, claim: AttemptClaim): OrchestratorSeams {
  const attempts = path.resolve(path.dirname(claim.root));
  const ownTemps = new Set<string>();
  // Real paths of this run's own temp folders; a target counts only if it resolves inside one.
  const inOwnTemp = (target: string): boolean => {
    for (const d of ownTemps) if (resolvesWithin(d, target)) return true;
    return false;
  };
  const check = (op: string, target: string): void => {
    if (inOwnTemp(target)) return;
    const why = attemptOwns(verifyRoot, claim, target);
    if (!why) return;
    seams.log({ event: 'attempt-scope-refused', attemptId: claim.id, op, target, reason: why });
    throw new Error(`attempt-scope-refused: ${op} ${why}`);
  };
  const fsx: OrchestratorFs = {
    ...seams.fs,
    mkdirp: (p) => {
      const r = path.resolve(p);
      if (r !== path.resolve(verifyRoot) && r !== attempts) check('mkdirp', p);
      seams.fs.mkdirp(p);
    },
    mkdtemp: (prefix) => { const d = seams.fs.mkdtemp(prefix); ownTemps.add(realPathOf(d)); return d; },
    writeFile: (p, data, options) => { check('writeFile', p); seams.fs.writeFile(p, data, options); },
    removeTree: async (p) => { check('removeTree', p); await seams.fs.removeTree(p); },
  };
  return {
    ...seams,
    fs: fsx,
    git: async (args, opts) => {
      if (args[0] === 'worktree' && (args[1] === 'add' || args[1] === 'remove')) {
        const target = args.slice(2).find((a) => !a.startsWith('-'));
        if (target === undefined) throw new Error(`attempt-scope-refused: git worktree ${args[1]} with no target`);
        check(`git-worktree-${args[1]}`, target);
      }
      return seams.git(args, opts);
    },
  };
}

/**
 * Signals a machine sends to stop a process (shutdown, reboot, a session ending). Only these make
 * a lane "killed by the machine"; a crash signal (SIGSEGV, SIGABRT, ...) can come from the change
 * under test and stays a failure.
 */
const STOP_SIGNALS: ReadonlySet<string> = new Set(['SIGTERM', 'SIGKILL', 'SIGHUP', 'SIGINT', 'SIGQUIT']);

/** The installed verifier must recognize the shared Chrome lock and the two
 * independent mock listeners before pairing. Review any fixture change before
 * updating its digest. An unrecognized harness is still eligible for solo runs. */
export const PAIRED_FIXTURES = Object.freeze({
  'tests/integration/pi-framework-real-binary.test.ts': 'b924d422b1d8ab30a70533607155a88c13d2b4219e4104ac21581c7ad2986bed',
  'tests/integration/pi-rpc-adapter-real-binary.test.ts': '3a08c3a46a79cd392997cd402be1197b55d2bcb7b7791f41975af88ad3c94baf',
  'tests/setup/browserLane.ts': 'cb482f532da5fc4177dd5b927b5393e6239ea277570f95655ca956ea30a491b1',
});

/** `handOut` receives a green result before the run's folders are deleted; the promise still ends only after the deletion. */
export async function runVerify(input: VerifyRunInput, seams: OrchestratorSeams, handOut?: (result: VerifyRunResult) => void): Promise<VerifyRunResult> {
  if (input.slotId === undefined) return runInWorkspace(input, seams, handOut);
  if ((input.slotId !== 0 && input.slotId !== 1)
    || typeof input.attemptId !== 'string' || !ATTEMPT_ID_RE.test(input.attemptId)
    || (input.attempt && input.attempt.id !== input.attemptId)) {
    return { kind: 'invalid', errors: ['Paired verification requires a valid slot and a matching private attempt ID.'] };
  }
  // Include the verifier version so an old child cannot pair with a new installation.
  const group = crypto.createHash('sha256').update(JSON.stringify([
    path.resolve(input.agentHome), input.machineId, input.repo, input.verifierVersion, input.policyHash,
  ])).digest('hex');
  const release = await seams.holdPairedSlot?.(group + ':' + input.slotId + ':' + input.attemptId);
  if (typeof release !== 'function') {
    seams.log({ event: 'paired-slot-unavailable', slotId: input.slotId });
    return { kind: 'requeue', reason: 'foreign-suite-at-start', overlaps: [] };
  }
  try {
    return await runInWorkspace(input, seams, handOut);
  } finally {
    release();
  }
}

async function runInWorkspace(input: VerifyRunInput, seams: OrchestratorSeams, handOut?: (result: VerifyRunResult) => void): Promise<VerifyRunResult> {
  const d = input.deadlines ?? LOCAL_VERIFY_DEADLINES;
  const p = verifyPaths(input.agentHome, input.headSha, input.attemptId !== undefined ? { attemptId: input.attemptId } : undefined);
  // Claimed before anything is created, sampled or cleaned: a refused claim (a reused id, an
  // existing root, a symlink) throws here, so a losing duplicate never reaches the cleanup that
  // would remove the winner's files.
  const attempt: AttemptClaim | null = input.attemptId !== undefined ? claimAttempt(p.verifyRoot, input.attemptId) : null;
  /** With an attempt: may this run remove `dir`? Logs and returns false when it may not. */
  const mayRemove = (dir: string): boolean => {
    if (!attempt) return true;
    const why = attemptOwns(p.verifyRoot, attempt, dir);
    if (why) seams.log({ event: 'attempt-cleanup-refused', attemptId: attempt.id, target: dir, reason: why });
    return why === null;
  };
  // With an attempt, every write, directory creation, removal and worktree add or remove the run
  // makes (set-up, the orphan sweep, the measurement checkout, eviction from the kept list, the
  // fallback removal) is refused outside the attempt's claimed root or the run's own temp folders.
  // Other attempts' finished roots are removed by the sweep below, before this run's seams are
  // scoped to its own root; the sweep checks each root's identity itself.
  const unscoped = seams;
  if (attempt) seams = attemptScopedSeams(seams, p.verifyRoot, attempt);
  const sampleHost = seams.sampleHost ? (() => seams.sampleHost!(input.agentHome)) : null;
  const runLoadSample = createRunLoadSampler(p.verifyRoot, (sample) => seams.log(sample), sampleHost ? { sampleHost } : {});
  const startedAtMs = seams.now();
  // Written at the start, so a set-up failure and a verify with empty first parts stay in their group.
  const firstPartInput = input.kind === 'main' || input.rental ? undefined : input.likelyFailingFirst;
  const firstPartOn = firstPartActive(firstPartInput, input.kind);
  const firstParts = new Map<LaneName, FirstPartSelection>();
  const firstPartNotes = new Map<LaneName, FirstPartLaneSummary>();
  if (firstPartInput) seams.log({ event: 'first-part-setting', pr: input.pr, setting: firstPartInput.setting, group: firstPartInput.group ?? null, active: firstPartOn });
  /** Failed files whose re-run alone was cut off by another lane's failure (never shown to fail again). */
  const rerunCutOff = new Set<string>();
  const interruptedReruns = new Set<string>();
  const startedFirstParts = new Set<LaneName>();
  const observedFailures = new Map<string, FileFailure>();
  const failureEvidence = new FailureEvidence();
  const unitTranscripts: UnitProcessTranscript[] = [];
  /** Diagnostic only: a logger that throws while recording a capture fault cannot replace the run's own verdict. */
  const logCaptureFault = () => {
    try { seams.log({ event: 'failure-evidence-capture-failed' }); } catch { /* The verdict is kept; this diagnostic is lost. */ }
  };
  const captureFailures = (lane: LaneName, report: ParsedLaneReport) => {
    try { failureEvidence.capture(lane, report); }
    catch { logCaptureFault(); }
  };
  /** Diagnostic only: a bounded summary in case this report is too large to keep raw on a red run. */
  const noteReport = (reportPath: string, report: ParsedLaneReport, trusted: readonly string[]) => {
    try { failureEvidence.noteReport(reportPath, report, trusted); }
    catch { logCaptureFault(); }
  };
  /** Diagnostic only: a capture fault is logged and never changes the verdict. */
  const captureProcessExit = (step: string, r: { status: number | null; signal?: string | null; stdout: string; stderr: string }, reporterJson: string | null = null) => {
    try { failureEvidence.captureProcessExit({ step, status: r.status, signal: r.signal ?? null, stdout: r.stdout, stderr: r.stderr }, reporterJson); }
    catch { logCaptureFault(); }
  };
  const detail: ObservationDetail = { incomplete: true, completedLanes: [], firstPartFiles: {}, failures: [], failuresTotal: 0 };
  let evidenceIncomplete = false;
  const collectEvidence = (collect: () => void) => {
    try { collect(); }
    catch {
      evidenceIncomplete = true; detail.incomplete = true;
      try { seams.log({ event: 'first-part-evidence-incomplete', pr: input.pr }); } catch { /* Evidence logging cannot affect completion. */ }
    }
  };
  let expectedFiles: Partial<Record<LaneName, string[]>> = {};
  const overlaps: Overlap[] = [];
  const ourPids = new Set<number>();
  const laneRuns: LaneRunInput[] = [];
  let rentalReceipt: RentalReceipt | undefined;
  let rentalCurrent: (() => boolean) | undefined;
  let outsideNote: OutsideNote | undefined;
  let sentOutside = false;
  let needsAMac: NeedsAMac = { tests: [], sources: [] };
  let staysHome: string[] = [];
  const tempDirs: string[] = [];
  /** Raw lane and re-run reports written this run; a red run keeps them (bounded) beside its record. */
  const rawReportFiles: string[] = [];
  const causeFiles: string[] = [];
  let mergeTree = '';
  let mergeCommit = '';
  const proposed = input.train;
  let train: TrainPlan | undefined;
  let trainCurrent: (() => boolean) | undefined;
  let changeBase = input.baseSha;
  let changeHead = input.headSha;
  let worktreeCreated = false;
  let measurementWorktree: string | null = null;
  let mainMeasurement: EvalResult = { ok: false, reason: 'base measurement did not run', retryable: false };
  let flags: Flags = { harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false };
  // fix-classification §4: the switched-off set, measured after the lanes once the install succeeded.
  let installed = false;
  let switchedOff: SwitchedOff | null = null;
  let enteredPreflight = false;
  let preflight: PreflightEvidence | undefined;
  let preflightStartedAt: number | null = null;
  let preflightEnded = false;
  let enteredRuleTests = false;
  let ruleTests: RuleTestsEvidence | undefined;

  const remaining = () => d.totalActiveMs + (enteredPreflight ? PREFLIGHT_LIMITS.totalMs : 0)
    + (enteredRuleTests ? RULE_TESTS_LIMITS.totalMs : 0) - (seams.now() - startedAtMs);
  /** Deadline for a step: its own budget, capped by what is left of the total. */
  const budget = (stepMs: number) => {
    const left = remaining();
    if (left <= 0) throw new RunError('deadline:total', 'active-work deadline exhausted');
    return { ms: Math.min(stepMs, left), capped: left < stepMs };
  };

  /** A bare-clone git step (cwd = verifyRoot, GIT_DIR = the bare clone) unless `wt` names the run worktree. */
  const git = async (args: string[], step: string, wt?: { gitDir: string; workTree: string }, stepMs = d.gitStepMs) => {
    const b = budget(stepMs);
    const r = await seams.git(args, {
      cwd: wt ? wt.workTree : p.verifyRoot, operation: `local-verify:${step}`, timeoutMs: b.ms,
      gitDir: wt ? wt.gitDir : p.bare, ...(wt ? { workTree: wt.workTree } : {}),
    });
    if (r.timedOut) throw new RunError(b.capped ? 'deadline:total' : `deadline:${step}`, 'git timed out');
    return r;
  };
  const gitOk = async (args: string[], step: string, wt?: { gitDir: string; workTree: string }, stepMs?: number) => {
    const r = await git(args, step, wt, stepMs);
    if (r.status !== 0) throw new RunError(step, (r.stderr || r.stdout).trim().slice(0, 300));
    return r.stdout;
  };

  const tmpDir = seams.fs.mkdtemp('lv-tmp-');
  const tmuxDir = seams.fs.mkdtemp('lv-tmux-');
  tempDirs.push(tmpDir, tmuxDir);
  const binDir = path.join(p.runDir, 'node_modules', '.bin');
  const runEnv: NodeJS.ProcessEnv = { ...input.baseEnv };
  delete runEnv.CI;
  if (input.slotId === undefined) delete runEnv.LOCAL_VERIFY_SLOT;
  else runEnv.LOCAL_VERIFY_SLOT = String(input.slotId);
  runEnv.TMPDIR = tmpDir;
  runEnv.TMUX_TMPDIR = tmuxDir;
  // A UTF-8 locale, as GitHub's runners have (LANG=C.UTF-8). Without one, tmux
  // fixtures behave differently: found on the first full real run, where
  // dead-job-pane-cleanup failed only because the server had no locale set.
  if (!runEnv.LANG && !runEnv.LC_ALL && !runEnv.LC_CTYPE) runEnv.LANG = 'C.UTF-8';
  runEnv.PATH = [binDir, input.baseEnv.PATH ?? ''].filter(Boolean).join(path.delimiter);

  /** Run one process step; a deadline is an error naming the step. */
  /** Host load at a lane part's start or end (metadata only). Never awaited by the step; a failed read logs nulls. */
  const logStepLoad = (step: string, phase: 'start' | 'end'): void => {
    if (!sampleHost) return;
    const sampledAt = new Date(seams.now()).toISOString();
    const write = (h: StepLoadSample): void => {
      try {
        seams.log({ event: 'step-load', step, phase, sampledAt, hostMemoryAvailableBytes: h.hostMemoryAvailableBytes,
          hostSwapUsedBytes: h.hostSwapUsedBytes, serverRssBytes: h.serverRssBytes, cpuLoad1: h.cpuLoad1 });
      } catch { /* @silent-fallback-ok: diagnostics never change the step */ }
    };
    let pending: Promise<StepLoadSample>;
    try { pending = sampleHost(); } catch { pending = Promise.reject(new Error('sampleHost threw')); } // @silent-fallback-ok: a throwing reader logs nulls below
    void pending.then(write, () => write({ ...NO_HOST_SAMPLE, cpuLoad1: null })); // @silent-fallback-ok: a failed host read logs nulls
  };

  /** `sampleLoad`: a lane part (one vitest process) logs step-load at its start and end; short steps do not. */
  const exec = async (command: string, args: string[], step: string, deadline: { ms: number; capped: boolean }, env = runEnv, signal?: AbortSignal, captureUnitOutput = false, sampleLoad = false, moreTimeMs?: () => number) => {
    if (sampleLoad) logStepLoad(step, 'start');
    const t0 = seams.now();
    const r = await seams.exec(command, args, {
      cwd: p.runDir, env, deadlineMs: deadline.ms,
      onPid: (pid) => { ourPids.add(pid); },
      ...(signal ? { signal } : {}),
      ...(captureUnitOutput ? { captureUnitOutput } : {}),
      ...(moreTimeMs ? { moreTimeMs } : {}),
    });
    // Per-step timing (metadata only): the Acceptance measurement reads these.
    seams.log({ event: 'step', step, ms: seams.now() - t0, status: r.status ?? null, deadlineKilled: r.deadlineKilled, ...(r.signal ? { signal: r.signal } : {}), ...(r.aborted ? { stoppedEarly: true } : {}) });
    if (sampleLoad) logStepLoad(step, 'end');
    if (r.deadlineKilled) throw new RunError(deadline.capped ? 'deadline:total' : `deadline:${step}`, `${command} hit its deadline`);
    return r;
  };

  let failureReason: string | null = null;
  let evaluationReasons: string[] = [];
  /** Errors outside every test case, from lanes that failed without a failed file: which file, and its words. */
  const errorsOutsideTests: Array<{ lane: string; text: string }> = [];
  let failures: FailureDetail[] = [];
  let boundedFailedFiles: string[] | null = null;
  const flakyRetried: FlakyRetry[] = [];
  const importRelatedRefusals: ImportRelatedRefusal[] = [];
  /** The reviewed flaky list read at the trusted main commit (null: none, unread or unusable). */
  let flakyList: FlakyList | null = null;
  /** Import-related files cleared for three passes on the list's evidence, with the entries used. */
  const listRescue = new Map<string, FlakyListEntry[]>();
  /** List-eligible files that got no rescue attempt, each with why (bounded on the result). */
  const rescueNotAttempted: Array<{ file: string; reason: string }> = [];
  const noteNotAttempted = (lane: string, files: readonly string[], reason: string) => {
    for (const file of files) {
      if (!listRescue.has(file) || rescueNotAttempted.some((x) => x.file === file)) continue;
      rescueNotAttempted.push({ file, reason });
      seams.log({ event: 'flaky-rescue-not-attempted', lane, file, reason });
    }
  };
  const flakyTestLines: Record<string, Array<{ test: string; line: string; lineCut?: true }>> = {};
  /** Only with `input.fileCounts` on a `main` verify: each clean file's counts and digest (the baseline results). */
  const wantFileCounts = input.kind === 'main' && input.fileCounts === true;
  const mainFileCounts: Record<string, [number, number, number, number, string]> = {};
  const firstMessages = new Map<string, string>();
  const rerunMessages = new Map<string, string>();
  /** Files re-run alone that failed again (a confirmed local failure, for the helper comparison). */
  const soloFailed = new Set<string>();
  /** Borrowed helper (PR verifies with `input.borrowed`): the session, each local file's digest, and each lane's comparisons. */
  let flow: BorrowedLaneFlow | null = null;
  const localDigests = new Map<string, string>();
  const borrowedPer: Partial<Record<FlowLane, { comparisons: Map<string, FileComparison>; counted: string[]; localFailed: Array<{ file: string; failedTests: string[]; confirmed: boolean }> }>> = {};
  let borrowedResult: BorrowedFlowResult | null = null;
  /** Counting lanes that admitted helper passes: the final local pass each runs if the verify ends with more than five disagreements. */
  const lateFinalPasses = new Map<FlowLane, (run: LaneRunInput) => Promise<void>>();
  let rerunBudget = LOCAL_VERIFY_LIMITS.isolationRerunBudget;
  const reporter = seams.unhandledErrorsReporter?.() ?? null;
  let changedForIsolation: Set<string> | null = null;
  /** The time-limited trial of oneRetry.ts, on this machine, for a change only. */
  const oneRetry = input.laneShards?.oneRetry === true && input.kind !== 'main';
  const oneRetryPath = path.join(path.dirname(p.durationsPath), ONE_RETRY_FILE);
  /** Files that get their repeat only because of the trial; failed cases per lane part; files a repeat was noted for. */
  const oneRetryFiles = new Set<string>();
  const failedCases = new Map<string, number>();
  const oneRetryNoted = new Set<string>();
  const oneRetryRows = () => readOneRetryRows(seams.fs.exists(oneRetryPath), seams.fs.readFile(oneRetryPath));
  const noteOneRetry = (file: string, counts: FileCounts | undefined, seconds: number | null, result: string): void => {
    if (!oneRetry || oneRetryNoted.has(file)) return;
    oneRetryNoted.add(file);
    const row = oneRetryRow({ at: new Date(seams.now()).toISOString(), pr: input.pr, head: input.headSha, file, ownFile: changedForIsolation?.has(file) ?? false, oldRule: seconds !== null && !oneRetryFiles.has(file), seconds, result }, counts);
    seams.log({ event: 'one-retry', ...row });
    const before = oneRetryRows();
    if (before) try { seams.fs.writeFile(oneRetryPath, `${[...before, row].slice(-500).map((r) => JSON.stringify(r)).join('\n')}\n`); } catch { /* @silent-fallback-ok: the run's own log has the row */ }
  };
  /** Set when this verify is a short run: the files each lane ran. */
  let shortRunFiles: Record<LaneName, number> | null = null;
  let outcome: LocalVerifyRecord['outcome'] = 'success';
  let errorStep: string | undefined;

  try {
    if (input.rental !== undefined && (!input.rental || !proposed || !input.attempt || !reporter)) {
      throw new RunError('rental-input', 'An assigned split needs a predicted peer run and the trusted reporter');
    }
    // ── 1. Bare clone, fetch, merge commit, worktree ──
    seams.fs.mkdirp(p.verifyRoot);
    seams.fs.mkdirp(p.runsDir);
    if (!bareCloneLooksIntact(seams, p.bare)) {
      // A missing or damaged clone (e.g. a crash mid-init left only HEAD) is wiped and re-made.
      if (seams.fs.exists(p.bare)) await seams.fs.removeTree(p.bare);
      await gitOk(['init', '--bare', '--quiet', p.bare], 'bare-clone');
    }
    seams.fs.writeFile(path.join(p.bare, 'config'), bareConfigTemplate(input.remoteUrl));
    await seams.fs.removeTree(path.join(p.bare, 'hooks'));
    seams.fs.mkdirp(path.join(p.bare, 'hooks'));
    // Checkouts left by runs cut short (restart, update, crash) are never cleaned by
    // their own run; sweep them now, while this run is the only one (disk-steward §5).
    await sweepOrphanVerifyRuns(seams, p);
    // Roots of attempts that are over (owner gone, folder unused) beyond the newest kept few.
    if (attempt && unscoped.fs.inUse && unscoped.fs.inUseNow) {
      const inUse = unscoped.fs.inUse.bind(unscoped.fs);
      const inUseNow = unscoped.fs.inUseNow.bind(unscoped.fs);
      await sweepAttemptRoots(p.verifyRoot, attempt.id, LOCAL_VERIFY_LIMITS.keepFailedWorktrees, {
        inUse, inUseNow, pidAlive: unscoped.pidAlive ?? processAlive,
        removeTree: (dir) => unscoped.fs.removeTree(dir),
        log: (e) => seams.log(e),
        ...(unscoped.fs.treeSize ? { treeSize: unscoped.fs.treeSize.bind(unscoped.fs) } : {}),
      });
    }

    if (proposed !== undefined) {
      const bound = () => input.kind === undefined && input.mainFailureFiles === undefined
        && input.baseRefName === 'main' && !!input.stackReviewBaseSha
        && validOrdered(proposed, proposed?.cars?.[0]?.pr, input.baseSha, input.pr, input.headSha, input.stackReviewBaseSha)
        && input.verifierVersion === proposed.verifierVersion && input.policyHash === proposed.policyHash
        && (input.attempt === undefined ? input.machineId === proposed.leaseHolder
          : (input.attempt.leaseEpoch === proposed.leaseEpoch
          && input.attempt.coordinatorMachineId === proposed.leaseHolder));
      if (!bound()) throw new RunError('train-input', 'unbound train pins');
      // The service transports this as JSON. Preserve a detached copy across Git awaits.
      const pinned: TrainPlan = JSON.parse(JSON.stringify(proposed));
      const current = () => bound() && sameTrainPlan(pinned, input.train);
      await gitOk(['fetch', '--no-tags', '--no-recurse-submodules', 'origin',
        pinned.mainSha, ...pinned.cars.map(car => car.headSha)], 'fetch', undefined, d.fetchMs);
      const report = (event: RunDegradation) => seams.degrade?.(event);
      const rebuilt = await recomputeTrainPlan(pinned, pinned, {
        onDegradation: report,
        isCurrent: current,
        mergeTree: (base, head) => predictTrainMerge(base, head, (args, opts) => seams.git(args, {
          cwd: p.verifyRoot, gitDir: p.bare, operation: opts.operation, timeoutMs: budget(d.gitStepMs).ms,
          ...(opts.trainCommit ? { trainCommit: true } : {}),
        }), report),
      });
      if (!rebuilt || !current()) throw new RunError('train-recompute', 'train did not reproduce exactly');
      trainCurrent = current;
      train = rebuilt;
      mergeTree = train.prefix.at(-1)!.tree;
      mergeCommit = changeHead = train.prefix.at(-1)!.commit;
      changeBase = train.mainSha;
    } else {
      await gitOk(['fetch', '--no-tags', '--no-recurse-submodules', 'origin', input.headSha, input.baseSha], 'fetch', undefined, d.fetchMs);
    }
    await gitOk(['update-ref', 'refs/heads/main', changeBase], 'update-ref');
    await gitOk(['update-ref', 'refs/remotes/origin/main', changeBase], 'update-ref');

    if (train) {
      // Capture flags before executing any code from either candidate.
      flags = await classify();
      if (!flags.independentReview && (flags.harnessChanging || flags.protectedPath || flags.skipsAdded || flags.testsRemoved)) {
        throw new RunError('train-review', 'union needs ordinary verification');
      }
    } else {
      const mt = await git(['merge-tree', '--write-tree', input.baseSha, input.headSha], 'merge-tree');
      if (mt.status === 1) throw new RunError('conflict', 'merge conflict');
      if (mt.status !== 0) throw new RunError('merge-tree', mt.stderr.trim().slice(0, 300));
      mergeTree = mt.stdout.split('\n')[0].trim();
      mergeCommit = (await gitOk(
        // A `main` verify has head == base: one parent (a duplicate -p is an error line in git).
        input.headSha === input.baseSha
          ? ['commit-tree', mergeTree, '-p', input.baseSha, '-m', VERIFY_COMMIT_MESSAGE]
          : ['commit-tree', mergeTree, '-p', input.baseSha, '-p', input.headSha, '-m', VERIFY_COMMIT_MESSAGE],
        'commit-tree',
      )).trim();
      if (input.outside) {
        const needs = await maySendOutside();
        if (!needs) throw new Requeue('outside-needs-a-mac');
        needsAMac = needs;
      }
    }

    if (trainCurrent && !trainCurrent()) throw new RunError('train-input', 'pins changed before base measurement');
    // Evaluate the base while its checkout, lockfile and dependencies are still
    // outside PR command custody. Keep only the result in memory for the comparison.
    // One folder serves both when they install the same packages.
    const oneFolder = !input.mainFailureFiles && await measureBaseInRunDir();
    if (!oneFolder) {
      if (!input.mainFailureFiles) mainMeasurement = await measureTrustedBase();
      if (seams.fs.exists(p.runDir)) await removeWorktree(seams, p, p.runDir);
      await gitOk(['worktree', 'add', '--detach', p.runDir, mergeCommit], 'worktree-add');
      worktreeCreated = true;
    }
    if (input.slotId !== undefined) {
      // The harness comes from the tested tree. An older tree can only run solo.
      for (const [file, expected] of Object.entries(PAIRED_FIXTURES)) {
        const fixture = seams.fs.readRegularBounded?.(path.join(p.runDir, file), 128 * 1024);
        if (!fixture || 'skipped' in fixture || crypto.createHash('sha256').update(fixture.data).digest('hex') !== expected) {
          throw new RunError('paired-harness', 'Missing paired verification support in ' + file);
        }
      }
    }
    if (needsAMac.tests.length || needsAMac.sources.length) staysHome = await testsForAMac(needsAMac);
    await seams.fs.removeTree(p.reportsDir);
    seams.fs.mkdirp(p.reportsDir);

    if (trainCurrent && !trainCurrent()) throw new RunError('train-input', 'pins changed before candidate install');
    // ── 2. Install ──
    // HUSKY=0 for the install only: set for the lanes it makes husky's prepare
    // script print "HUSKY=0 skip install" on stdout, which breaks every test that
    // parses `npm pack --json` (found on the first full real runs).
    if (!oneFolder) {
      const ci = await exec('npm', ['ci', '--no-audit', '--no-fund'], 'npm-ci', budget(d.npmCiMs), installEnv(seams, p.runDir, runEnv));
      if (ci.status !== 0) {
        captureProcessExit('npm-ci', ci);
        throw new RunError('npm-ci', `exit ${ci.status ?? ci.signal}`);
      }
    }
    installed = true;

    // ── 3. Build, then the lint command list, then the lanes ──
    const pkgText = seams.fs.readFile(path.join(p.runDir, 'package.json'));
    let scripts: Record<string, string> = {};
    try {
      scripts = (JSON.parse(pkgText ?? '') as { scripts?: Record<string, string> }).scripts ?? {};
    } catch {
      throw new RunError('build-config', 'package.json unreadable in the merge tree');
    }
    const buildLintDeadlineAt = seams.now() + d.buildLintMs;
    const shared = () => {
      const b = budget(Math.max(0, buildLintDeadlineAt - seams.now()));
      if (b.ms <= 0) throw new RunError('deadline:build-lint', 'build + lint budget exhausted');
      return b;
    };
    const check = async (phase: 'build' | 'lint', cmd: string) => {
      const r = await exec('sh', ['-c', cmd], 'build-lint', shared());
      if (r.status !== 0) {
        // The command is masked before it is cut, so neither the evidence nor the failure reason keeps part of a key.
        const label = maskedLabel(cmd, 80);
        captureProcessExit(`${phase}:${label}`, r);
        throw new RunFailure(`${phase}-failed:${label}`);
      }
    };
    const beside = await runBuildAndLint(scripts, !input.mainFailureFiles, check);
    seams.log({ event: 'build-and-checks', beside });

    // Charge the optional preflight for its exact-base changed-file scan too.
    // The scan remains necessary for isolation re-runs when preflight is off.
    const mode = effectivePreflightMode(input.preflightMode, input.kind === 'main' ? 'main' : 'pr', input.preflightRediscoverable === true);
    preflightStartedAt = mode === 'off' ? null : seams.now();
    if (preflightStartedAt !== null) enteredPreflight = true;
    const preflightGitBudget = (reserveMs: number = PREFLIGHT_LIMITS.teardownReserveMs) => {
      if (preflightStartedAt === null) return d.gitStepMs;
      const left = PREFLIGHT_LIMITS.totalMs - (seams.now() - preflightStartedAt) - reserveMs;
      if (left <= 0) throw new RunError('deadline:preflight', 'preflight budget exhausted');
      return Math.min(d.gitStepMs, left);
    };
    // Changed files (merge-base→head) for the isolation re-run's PR rule; null = unreadable.
    if (input.kind !== 'main') {
      // Trains retain the same union paths classified before either checkout.
      if (!train) {
        try {
          const mb = (await gitOk(['merge-base', input.baseSha, input.headSha], 'merge-base', undefined, preflightGitBudget())).trim();
          changedForIsolation = new Set(parseNameStatus(await gitOk(['diff', '--name-status', '--no-renames', mb, input.headSha], 'diff', undefined, preflightGitBudget())).map((r) => r.path));
        } catch { changedForIsolation = null; }
      }
      // The reviewed flaky list, from the trusted main commit only: the main pinned with a stacked
      // start, else the base when it is main. Never the head or the candidate tree, so a change
      // (or a lower car of a stack) cannot grant itself a rescue. No file, an unreadable one or a
      // malformed one: no list rescue, logged.
      const trusted = input.stackReviewBaseSha ?? (input.baseRefName === 'main' ? input.baseSha : null);
      if (input.isolation?.importRelatedRerun === true && trusted) {
        const shown = await git(['show', `${trusted}:${FLAKY_LIST_PATH}`], 'flaky-list', undefined, preflightGitBudget());
        if (shown.status !== 0) seams.log({ event: 'flaky-list-unread', at: trusted, error: (shown.stderr || '').trim().slice(0, 200) });
        else {
          try {
            flakyList = parseFlakyList(shown.stdout, seams.now());
            seams.log({ event: 'flaky-list-read', at: trusted, entries: flakyList.entries.length, ignored: flakyList.ignored.slice(0, 20) });
          } catch (e) {
            seams.log({ event: 'flaky-list-unread', at: trusted, error: String((e as Error)?.message ?? e).slice(0, 200) });
          }
        }
      }
    }

    // The installed verifier, not the PR's test code, decides whether this
    // synthetic merge may spend the bounded diagnostic preflight budget.
    if (mode !== 'off') {
      // Full classification reads every changed test and remains on the ordinary
      // record path below. The early check needs only a conservative harness
      // veto; package changes without both revisions are deliberately skipped.
      const harnessChanging = changedForIsolation !== null && classifyHarness({
        changedPaths: [...changedForIsolation], packageJson: { base: null, head: pkgText },
        extraGlobs: input.extraHarnessGlobs,
      }).harnessChanging;
      if (harnessChanging || changedForIsolation === null) {
        preflight = {
          mode, outcome: 'skip', reason: harnessChanging ? 'harness-changing' : 'changed-files-unreadable',
          elapsedMs: Math.min(PREFLIGHT_LIMITS.totalMs, Math.max(0, seams.now() - preflightStartedAt!)), changedFiles: Math.min(changedForIsolation?.size ?? 0, 10_000), selectedFiles: [], selectedCases: 0,
          headSha: input.headSha, baseSha: input.baseSha,
        };
      } else {
        preflight = await runFocusedPreflight({
          seams, runDir: p.runDir, reportsDir: p.reportsDir, binDir, baseEnv: runEnv,
          baseSha: changeBase, headSha: input.headSha, mode,
          startedAtMs: preflightStartedAt!,
          changedFiles: changedForIsolation.size, reporter,
          activeRemainingMs: remaining, onPid: (pid) => { ourPids.add(pid); },
        });
        // The changed-files query runs against main. Record identity stays A/B.
        if (train) preflight.baseSha = input.baseSha;
        const wtGitDir = worktreeGitDir(seams, p);
        if (!wtGitDir) throw new RunError('preflight-porcelain', 'run worktree admin dir unreadable');
        const clean = await git(['status', '--porcelain'], 'preflight-porcelain', { gitDir: wtGitDir, workTree: p.runDir }, preflightGitBudget(0));
        if (clean.status !== 0 || clean.stdout.trim()) throw new RunError('preflight-dirty-tree', 'preflight changed the merge worktree');
      }
      preflight.elapsedMs = Math.min(PREFLIGHT_LIMITS.totalMs, Math.max(0, seams.now() - preflightStartedAt!));
      preflightEnded = true;
      seams.log({ event: 'preflight', mode, outcome: preflight.outcome, reason: preflight.reason, elapsedMs: preflight.elapsedMs,
        changedFiles: preflight.changedFiles, selectedFiles: preflight.selectedFiles.length, selectedCases: preflight.selectedCases,
        headSha: input.headSha, baseSha: input.baseSha, baseRefName: input.baseRefName });
      if (mode === 'enforce' && preflight.outcome === 'red') throw new RunFailure('preflight-red');
    }

    // Rule tests first (spec local-verify-rule-tests-first.md): PR verifies only, read from the
    // merged tree (the run worktree). The active-work clock is extended by exactly
    // RULE_TESTS_LIMITS.totalMs only when the step runs. Diagnostic in slice 1: every outcome,
    // including a stable red, continues to the full lanes (enforcement lands with the red mark
    // and tombstone in slice 2).
    const ruleTestsMode = effectiveRuleTestsMode(input.ruleTestsFirst, input.kind === 'main' ? 'main' : 'pr');
    if (ruleTestsMode !== 'off') {
      const ruleTestsStartedAt = seams.now();
      enteredRuleTests = true;
      const ruleTestsGitBudget = () => {
        const left = RULE_TESTS_LIMITS.totalMs - (seams.now() - ruleTestsStartedAt);
        if (left <= 0) throw new RunError('deadline:rule-tests', 'rule-tests budget exhausted');
        return Math.min(d.gitStepMs, left);
      };
      const rt = await runRuleTestsFirst({
        seams, runDir: p.runDir, reportsDir: p.reportsDir, binDir, baseEnv: runEnv,
        baseSha: input.baseSha, headSha: input.headSha, mode: ruleTestsMode,
        startedAtMs: ruleTestsStartedAt,
        listChanged: changedForIsolation?.has(RULE_TESTS_LIST_PATH) ?? false, reporter,
        activeRemainingMs: remaining, onPid: (pid) => { ourPids.add(pid); },
      });
      const rtGitDir = worktreeGitDir(seams, p);
      if (!rtGitDir) throw new RunError('rule-tests-porcelain', 'run worktree admin dir unreadable');
      const clean = await git(['status', '--porcelain'], 'rule-tests-porcelain', { gitDir: rtGitDir, workTree: p.runDir }, ruleTestsGitBudget());
      if (clean.status !== 0 || clean.stdout.trim()) throw new RunError('rule-tests-dirty-tree', 'rule tests changed the merge worktree');
      rt.elapsedMs = Math.min(RULE_TESTS_LIMITS.totalMs, Math.max(0, seams.now() - ruleTestsStartedAt));
      // Only a step whose processes, artifacts and worktree were confirmed clean is recorded.
      ruleTests = rt;
      seams.log({ event: 'rule-tests-first', mode: ruleTestsMode, outcome: rt.outcome, reason: rt.reason,
        elapsedMs: rt.elapsedMs, files: rt.filesRun, headSha: input.headSha, baseSha: input.baseSha });
    }

    // The inventory comes first: the isolation re-run needs each lane's assigned files.
    const tree = await gitOk(['ls-tree', '-r', '--name-only', mergeCommit], 'inventory');
    const inventory = computeInventory(tree.split('\n').filter(Boolean));
    // Per-file durations from earlier runs on this machine (balanced shards); unreadable ⇒ none.
    // Test code runs as the same user and could write this file: it is read only when small,
    // and it can only change which process runs a file (see shardPlan.ts), never a verdict.
    let durations: FileDurations = {};
    try {
      const size = seams.fs.size ? seams.fs.size(p.durationsPath) : null;
      if (size !== null && size <= DURATIONS_MAX_BYTES) durations = mergeDurations(JSON.parse(seams.fs.readFile(p.durationsPath) ?? '{}'), {});
      else if (size !== null) seams.log({ event: 'durations-ignored', bytes: size });
    } catch { durations = {}; }

    // The short run (src/localVerify/shortRun.ts): a PR whose changed files are all tests and
    // documents runs only its own tests, the tests naming a changed file and the folder scanners.
    // Every refusal runs in full. The narrowed inventory is the one every later step uses, so the
    // verdict (evaluateRun) judges exactly the files that were meant to run.
    if (input.shortRun === 'on' && input.kind !== 'main' && !input.stackReviewBaseSha) {
      const harness = changedForIsolation !== null && classifyHarness({
        changedPaths: [...changedForIsolation], packageJson: { base: null, head: pkgText },
        extraGlobs: input.extraHarnessGlobs,
      }).harnessChanging;
      const q0 = qualifiesForShortRun(changedForIsolation, harness);
      // A document that source code reads (a folder walk in src/) can break a test that never names it: full run.
      const q = q0.ok ? documentsReadBySource(changedForIsolation!, tree.split('\n').filter(Boolean),
        (f) => seams.fs.readFile(path.join(p.runDir, f))) : q0;
      const sel = q.ok ? selectShortRun({
        inventory, changed: changedForIsolation!, durations,
        readText: (f) => seams.fs.readFile(path.join(p.runDir, f)),
      }) : null;
      if (!q.ok) seams.log({ event: 'short-run-refused', reason: q.reason, ...(q.path ? { path: q.path.slice(0, 300) } : {}) });
      else if (!sel) seams.log({ event: 'short-run-refused', reason: 'test-file-unreadable' });
      else {
        const kept = new Set(Object.values(sel.byLane).flat());
        for (const lane of LANES) inventory.byLane[lane.name] = sel.byLane[lane.name] ?? [];
        inventory.files = inventory.files.filter((f) => kept.has(f.path));
        shortRunFiles = Object.fromEntries(LANES.map((l) => [l.name, inventory.byLane[l.name]!.length])) as Record<LaneName, number>;
        seams.log({ event: 'short-run', files: shortRunFiles, why: sel.why });
      }
    }
    expectedFiles = inventory.byLane;

    // A borrowed helper (spec local-verify-borrowed-slices-count.md, F): only a PR verify whose input
    // carries it, whose change does not edit the check slice's fixtures, and whose server answers.
    // A short run never borrows: the helper plans from the full lane.
    if (!train && input.borrowed && input.kind !== 'main' && !shortRunFiles && seams.borrowedProxy && !editsCheckFixtures(changedForIsolation)) {
      try {
        const call = seams.borrowedProxy(input.borrowed);
        const planFacts = await BorrowedLaneFlow.open(call);
        if (planFacts) {
          const sel = await selectVerifyBaseline(input.borrowed.baselines, input.baseSha, mergeCommit, async (args) => {
            const r = await git(args, 'borrowed-baseline');
            return { status: r.status, stdout: r.stdout };
          });
          const flowSleep = seams.borrowedSleep ?? ((ms: number) => new Promise<void>((r) => { const tm = setTimeout(r, ms); tm.unref?.(); }));
          flow = new BorrowedLaneFlow(planFacts, { call, now: seams.now, sleep: flowSleep, log: seams.log }, mergeTree, sel.rows, changedForIsolation ?? new Set());
          seams.log({ event: 'borrowed-open', helper: planFacts.helper, mode: planFacts.mode, assigned: planFacts.assigned, baseline: sel.commit, baselineRows: sel.rows.size });
        }
      } catch (e) {
        // A failure here is "no helper": the lanes run as without one.
        if (e instanceof RunError && e.step.startsWith('deadline:')) throw e;
        flow = null;
        seams.log({ event: 'borrowed-open-failed', detail: String(e instanceof Error ? e.message : e).slice(0, 200) });
      }
    }

    // ── 4. The lanes, all at once, inside one suite slot ──
    // One foreign-suite check, then this run takes ONE full-suite slot of the host
    // test-runner bound and holds it for every lane; each lane's vitest is a child of
    // this (verify) process, so its own slot request nests under that hold instead of
    // queuing behind its sibling lanes. The e2e lane runs as LOCAL_VERIFY_LIMITS.e2eShards
    // vitest shards. Every lane process gets its own TMPDIR and TMUX_TMPDIR (its own
    // tmux server), which is what made a parallel e2e safe (spec "Parallel lanes").
    // Paired runs already own a strict suite slot. The host checks for foreign
    // suites and duplicate slots atomically with the holder write.
    if (input.slotId === undefined) await singleFlight(LANES[0].name);
    const releaseSlot = input.slotId === undefined && seams.holdSuiteSlot ? await seams.holdSuiteSlot() : null;
    if (releaseSlot === 'busy') {
      const o = { at: seams.now(), beforeLane: LANES[0].name, holders: seams.foreignSuiteHolders(ourPids).map((h) => h.pid) };
      overlaps.push(o);
      seams.log({ event: 'overlap', ...o, slot: 'busy' });
      throw new Requeue('foreign-suite-at-start');
    }
    // Fail-fast (PR verifies, `input.failFast`): the first lane to end with a failure the
    // isolation re-run did not clear stops its siblings; their lanes are reported as stopped.
    const stopLanes = new AbortController();
    const failFast = input.failFast === true && input.kind !== 'main';
    const observed: FileDurations = {};
    // The first parts (PR verifies with the setting on for this pull request): chosen once, before
    // any lane starts, from the changed paths, the change's previous failures and the list.
    if (firstPartOn && firstPartInput) {
      for (const lane of LANES) {
        const sel = selectFirstPart({
          lane: lane.name, laneFiles: inventory.byLane[lane.name] ?? [], changed: changedForIsolation,
          previous: firstPartInput.previous, list: firstPartInput.list, durations,
        });
        firstPartNotes.set(lane.name, { lane: lane.name, files: sel.files.length, fromChange: sel.fromChange, fromPrevious: sel.fromPrevious, fromList: sel.fromList, partners: sel.partners, ms: null, endedHere: false });
        // An empty first part is skipped: the lane starts as it does without this feature.
        if (sel.files.length > 0) firstParts.set(lane.name, sel);
        seams.log({ event: 'first-part-plan', lane: lane.name, files: sel.files, fromChange: sel.fromChange, fromPrevious: sel.fromPrevious, fromList: sel.fromList, partners: sel.partners, recordedMs: sel.ms });
      }
    }
    // The helper's share, planned once for every lane before any lane starts (spec "Which lanes, and how much").
    const borrowedShards = new Map<LaneName, string[][] | null>();
    if (flow) {
      try {
        const lanesIn = LANES.map((lane) => {
          const shards = lane.name === 'e2e' ? shardCount('e2e', input.laneShards?.e2e, LOCAL_VERIFY_LIMITS.e2eShards)
            : lane.name === 'integration' ? shardCount('integration', input.laneShards?.integration, LOCAL_VERIFY_LIMITS.integrationShards)
              : unitPartCount(input.laneShards?.unitParts);
          const uw = input.laneShards?.unitWorkers;
          const workers = typeof uw === 'number' && Number.isInteger(uw) && uw >= 1 && uw <= MAX_UNIT_WORKERS ? uw : LOCAL_VERIFY_LIMITS.unitWorkersParallel;
          const files = inventory.byLane[lane.name] ?? [];
          return {
            lane: lane.name as FlowLane, files, procs: shards, balanced: shards === 1 || (lane.name === 'unit' && files.length > 0
              ? partitionFiles(files, shards, durations).length === Math.min(shards, filterOverlapGroups(files).length)
              : planShards(files, shards, durations) !== null),
            firstPart: firstParts.has(lane.name), wallPerMs: lane.name === 'unit' ? LANE_FLOW.unitWallFactor / (workers * shards) : 1 / shards,
          };
        });
        flow.planLanes(lanesIn, durations);
        // Counting lanes: the lane's own shard plan without the helper's files, and each shard's portion.
        for (const l of lanesIn) {
          const lp = flow.lanePlan(l.lane);
          if (!lp || lp.mode !== 'count') continue;
          const held = new Set(lp.sent);
          const own = l.files.filter((f) => !held.has(f));
          const shardPlan = l.procs > 1 ? (l.lane === 'unit' ? partitionFiles(own, l.procs, durations) : planShards(own, l.procs, durations)) : null;
          if (l.procs > 1 && (!shardPlan || shardPlan.length === 0)) { flow.demote(l.lane); continue; }
          const w = (f: string) => (Number.isFinite(durations[f]) ? durations[f] : LANE_FLOW.unknownFileMs);
          const ownMs = shardPlan ? shardPlan.map((xs) => xs.reduce((n, f) => n + w(f), 0)) : [own.reduce((n, f) => n + w(f), 0)];
          flow.setPortions(l.lane, ownMs, durations);
          borrowedShards.set(l.lane as LaneName, shardPlan);
        }
        flow.start(Math.max(...LANES.map((l) => d.lanes[l.name])));
      } catch (e) {
        seams.log({ event: 'borrowed-plan-failed', detail: String(e instanceof Error ? e.message : e).slice(0, 200) });
        await flow.stop().catch(() => undefined);
        flow = null;
      }
    }
    try {
      if (input.mainFailureFiles) {
        const files = input.mainFailureFiles;
        const outcome = await checkMainFailures(files);
        await cleanup(false);
        return { kind: 'main-focus', headSha: input.headSha, files, outcome };
      }
      if (input.rental) {
        if (!train || !trainCurrent?.() || shortRunFiles || flow) throw new RunError('rental-input', 'Expected the complete ordered inventory');
        const lockfile = await gitOk(['show', mergeCommit + ':package-lock.json'], 'rental-lock');
        const lock = crypto.createHash('sha256').update(lockfile).digest('hex');
        const deadlineMs = budget(Math.max(...LANES.map(l => d.lanes[l.name]))).ms;
        // Stop early enough for a red answer to finish while the booking still holds.
        const secondTryUntil = Math.min(seams.now() + deadlineMs, input.rental.untilMs) - 30_000;
        try {
          const result = await runRental({
            input, inventory, train, current: trainCurrent, lock, stop: stopLanes,
            deadlineMs,
            runMac: group => runLane(LANES.find(l => l.name === group.lane)!, group),
            transport: seams.rentalTransport,
          });
          laneRuns.push(...result.lanes);
          rentalReceipt = result.receipt;
          rentalCurrent = result.stillCurrent;
        } catch (e) {
          seams.log({ event: 'rental-incomplete', reason: e instanceof Error ? e.message.slice(0, 200) : 'unknown' });
          throw new RunError('rental-incomplete', 'Could not verify both assigned portions of this run');
        }
        for (const run of laneRuns) await secondTry(run, secondTryUntil);
      } else if (input.outside) {
        sentOutside = true;
        if (train || shortRunFiles || flow || input.kind === 'main') throw new Requeue('outside-needs-a-mac');
        const lines = budget(Math.max(...LANES.map(l => d.lanes[l.name])));
        const until = seams.now() + lines.ms;
        // Which files left a case out there before. Only a matter of time: without the list they run here in a second round.
        const leftOutPath = path.join(p.verifyRoot, 'left-out-outside.txt');
        const leftOut = new Set((seams.fs.readFile(leftOutPath) ?? '').split('\n').filter(Boolean));
        let result: Awaited<ReturnType<typeof runOutside>>;
        try {
          const tree = (await gitOk(['rev-parse', mergeCommit + '^{tree}'], 'outside')).trim();
          const { outside, outsideMac } = input;
          // Both programs get the same question and answer in the same form.
          const ask = async (program: string, name: string, files: readonly SplitAssignment[]) => {
            const askFile = path.join(p.reportsDir, `${name}-ask.json`);
            const answer = path.join(p.reportsDir, `${name}-answer.json`);
            seams.fs.writeFile(askFile, JSON.stringify({ repo: input.repo, head: input.headSha, base: input.baseSha, tree, node: input.nodeVersion, agentHome: input.agentHome, files,
              home: inventory.files.map(f => f.path).filter(file => !files.some(g => g.files.includes(file))) }));
            // Not the run's own environment: its PATH begins with programs of the tested change.
            const r = await exec(process.execPath, [program, askFile, answer], 'outside', budget(Math.min(OUTSIDE_MAX_MS, lines.ms)), input.baseEnv, stopLanes.signal);
            if (r.status !== 0 || r.signal || r.aborted) throw new Error('No answer from outside');
            return seams.fs.readFile(answer) ?? '';
          };
          result = await runOutside({
            inventory, tree, node: input.nodeVersion, stop: stopLanes,
            textOf: file => seams.fs.readFile(path.join(p.runDir, file)),
            staysHome,
            runHome: group => runLane(LANES.find(l => l.name === group.lane)!, group),
            askOutside: files => ask(outside, 'outside', files),
            ...(outsideMac ? { askMac: files => ask(outsideMac, 'mac', files) } : {}),
            leftOut,
          });
        } catch (e) {
          seams.log({ event: 'outside-incomplete', reason: e instanceof Error ? e.message.slice(0, 200) : 'unknown' });
          throw new Requeue('outside-incomplete');
        }
        if (result) {
          laneRuns.push(...result.lanes);
          outsideNote = result.note;
          if (result.again.length) try {
            seams.fs.writeFile(leftOutPath, [...leftOut, ...result.again].filter(f => inventory.files.some(i => i.path === f)).join('\n'));
          } catch { /* @silent-fallback-ok: the next run asks for these files in a second round, as this one did */ }
          for (const run of laneRuns) await secondTry(run, until);
        }
        const red = laneRuns.flatMap(run => [...run.report!.files].filter(([, c]) => c.failed > 0).map(([file]) => file));
        seams.log({ event: 'outside', ...result?.note, red: result ? red : 'more-than-three' });
        if (!result || red.length || laneRuns.some(run => run.exitCode !== 0)) throw new Requeue('outside-red');
      } else {
        const settled = await Promise.allSettled(LANES.map((lane) => runLane(lane)));
        const firstError = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
        if (firstError) throw firstError.reason;
        for (const s of settled) if (s.status === 'fulfilled') laneRuns.push(s.value);
      }
      // More than five disagreements across the whole verify: no helper result is used. Every lane
      // that admitted helper passes makes one final local pass over them before any verdict.
      if (flow && flow.massDisagreement() && lateFinalPasses.size > 0) {
        for (const [fl, finalPass] of lateFinalPasses) {
          const run = laneRuns.find((r) => r.lane === fl);
          if (run) await finalPass(run);
        }
      }
    } finally {
      if (typeof releaseSlot === 'function') releaseSlot();
      if (flow) {
        await flow.stop().catch(() => undefined);
        try { borrowedResult = flow.result(borrowedPer); } catch (e) { seams.log({ event: 'borrowed-result-failed', detail: String(e instanceof Error ? e.message : e).slice(0, 200) }); }
      }
      // Keep what this run measured for the next run's shard plan (never part of a verdict).
      if (Object.keys(observed).length > 0) {
        try { seams.fs.writeFile(p.durationsPath, JSON.stringify(mergeDurations(durations, observed))); } catch { /* @silent-fallback-ok: a missed update only makes the next plan less balanced */ }
      }
    }

    /** The change itself, asked once more on the real files: what needs a Mac is not sent (landingApart.ts). It reads git only, so nothing is installed or built for a change that stays. */
    async function maySendOutside(): Promise<NeedsAMac | null> {
      try {
        // A stacked run is the first to test both changes together, so both are asked.
        const span = (input.stackReviewBaseSha ?? input.baseSha) + '...' + input.headSha;
        const rows = parseNameStatus(await gitOk(['diff', '--name-status', '--no-renames', span], 'outside'));
        const texts = new Map<string, string>();
        for (const { status, path: file } of rows) {
          if (file.startsWith('"')) return null; // a name git had to quote
          if (/^(src|packages)\//.test(file)) texts.set(file, await gitOk(['diff', '--no-ext-diff', '--no-renames', '-U' + PLACE_LINES, span, '--', file], 'outside'));
          else if (file.startsWith('tests/')) texts.set(file, status === 'D' ? '' : await gitOk(['show', mergeCommit + ':' + file], 'outside'));
        }
        return mayTestOutside(rows.map(r => r.path), file => texts.get(file) ?? null);
      } catch { return null; } // @silent-fallback-ok — what cannot be read stays with the first machine; the give-back is logged
    }

    /** The test files of this change that must run on a Mac, read from the joined checkout. Too many, or a walk that fails: the whole change stays. */
    async function testsForAMac(needs: NeedsAMac): Promise<string[]> {
      let on: string[] | null = null;
      let all = 0;
      try {
        const files = computeInventory((await gitOk(['ls-tree', '-r', '--name-only', mergeCommit], 'inventory')).split('\n').filter(Boolean));
        const names = files.files.map(f => f.path);
        const own = new Set([...needs.tests, ...(needs.sources.length ? seams.testsReaching!(p.runDir, names, needs.sources) : [])]);
        on = names.filter(f => own.has(f));
        all = new Set([...on, ...homeFiles(files, file => seams.fs.readFile(path.join(p.runDir, file)))]).size;
      } catch (e) {
        // @silent-fallback-ok — the whole change stays with the first machine, and the log says why
        seams.log({ event: 'outside-mac-tests', reason: e instanceof Error ? e.message.slice(0, 200) : 'unknown' });
      }
      seams.log({ event: 'outside-mac-tests', changedTests: needs.tests.length, sources: needs.sources, onAMac: all, max: MAC_TESTS_MAX });
      if (!on || all > MAC_TESTS_MAX) throw new Requeue('outside-needs-a-mac');
      return on;
    }

    /** A joined lane gets an ordinary lane's second try: its failed files run alone here, under the same rule and budget. */
    async function secondTry(run: LaneRunInput, until: number): Promise<void> {
      const report = run.report!;
      const failed = [...report.files].filter(([, c]) => c.failed > 0).map(([file]) => file);
      if (!failed.length || input.namedFlakeRetry?.unavailable) return;
      const lane = LANES.find(l => l.name === run.lane)!;
      const { ineligible, importRelated } = await ineligibleFor(failed, report);
      // The join already refused any unhandled error on either machine.
      const decision = decideIsolationRerun({
        report, laneFiles: inventory.byLane[lane.name], maxFiles: LOCAL_VERIFY_LIMITS.isolationRerunMaxFiles,
        budgetLeft: rerunBudget, unhandledErrors: 0, ineligible, importRelated: new Set(importRelated.keys()),
      });
      if (decision.reason !== 'eligible') {
        noteNotAttempted(lane.name, [...importRelated.keys()], decision.reason);
        seams.log({ event: 'isolation-rerun-skipped', lane: lane.name, reason: decision.reason });
        return;
      }
      rerunBudget -= decision.rerun.length;
      const env = { ...runEnv, ...(lane.name === 'integration' ? { LOCAL_VERIFY_REQUIRE_LAN: '1' } : {}),
        ...(lane.name === 'unit' ? { AUDIT_CHANGE_KIND: 'pull_request', AUDIT_CHANGE_BASE_SHA: changeBase, AUDIT_CHANGE_HEAD_SHA: changeHead } : {}) };
      const threePass = new Map(decision.threePass.map(file => [file, importRelated.get(file)!]));
      if (await isolationRerun(lane.name, lane.config, decision.rerun, report, env, until, stopLanes.signal, threePass)) run.exitCode = 0;
    }

    // Use the same isolated checkout, inventory, suite lock and reporter as a full run.
    // Vitest filters by substring. Refuse ambiguous selections before executing any file.
    async function checkMainFailures(files: string[]): Promise<'passed' | 'failed' | 'inconclusive'> {
      if (!reporter || input.kind !== 'main' || input.pr !== 0 || input.baseSha !== input.headSha
        || !files.length || inventory.errors.length) return 'inconclusive';
      const wanted = new Set(files);
      const selected = inventory.files.filter(f => wanted.has(f.path));
      if (selected.length !== files.length) return 'inconclusive';
      const end = seams.now() + 5 * 60_000;
      for (const lane of LANES) {
        const paths = selected.filter(f => f.lane === lane.name).map(f => f.path);
        if (!paths.length) continue;
        const filters = paths.map(f => f.toLowerCase());
        if (inventory.byLane[lane.name].some(f => !wanted.has(f) && filters.some(q => f.toLowerCase().includes(q)))) return 'inconclusive';
        const out = path.join(p.reportsDir, lane.name + '-focus.json');
        const errors = out + '.errors';
        const tmp = seams.fs.mkdtemp('lv-tmp-');
        const tmux = seams.fs.mkdtemp('lv-tmux-');
        tempDirs.push(tmp, tmux);
        const left = end - seams.now();
        if (left <= 0) return 'inconclusive';
        const r = await exec(path.join(binDir, 'vitest'), ['run', '--config', lane.config,
          '--allowOnly=false', '--reporter=json', '--reporter=' + reporter, '--outputFile=' + out, ...paths],
        'main-focus-' + lane.name, budget(left), { ...runEnv, TMPDIR: tmp, TMUX_TMPDIR: tmux,
          LOCAL_VERIFY_UNHANDLED_ERRORS_FILE: errors, AUDIT_CHANGE_KIND: 'pull_request',
          AUDIT_CHANGE_BASE_SHA: input.baseSha, AUDIT_CHANGE_HEAD_SHA: input.headSha });
        const raw = seams.fs.readFile(out) ?? '';
        const report = parseVitestJson(raw, p.runDir, { checkCompletion: true });
        if (report.files.size !== paths.length || paths.some(f => !report.files.has(f))) return 'inconclusive';
        const counts = [...report.files.values()];
        if (r.signal || r.aborted || readUnhandledErrors(seams.fs.readFile(errors), true) !== 0
          || counts.some(c => !(c.passed + c.failed) || c.skipped || c.todo || c.nonAssertionFailure)) return 'inconclusive';
        if (r.status === 1 && counts.some(c => c.failed > 0)) {
          const summary = JSON.parse(raw);
          const failed = counts.reduce((n, c) => n + c.failed, 0);
          const passed = counts.reduce((n, c) => n + c.passed, 0);
          return summary.success === false && summary.testResults.length === paths.length
            && summary.numFailedTests === failed && summary.numPassedTests === passed
            && summary.numPendingTests === 0 && summary.numTodoTests === 0 && summary.numTotalTests === failed + passed
            ? 'failed' : 'inconclusive';
        }
        if (r.status !== 0 || !report.completeAndClean) return 'inconclusive';
      }
      return 'passed';
    }

    async function runLane(lane: (typeof LANES)[number]): Promise<LaneRunInput>;
    async function runLane(lane: (typeof LANES)[number], mac: SplitAssignment): Promise<SplitReport>;
    async function runLane(lane: (typeof LANES)[number], mac?: SplitAssignment): Promise<LaneRunInput | SplitReport> {
      const shards = mac ? 1 : lane.name === 'e2e' ? shardCount('e2e', input.laneShards?.e2e, LOCAL_VERIFY_LIMITS.e2eShards)
        : lane.name === 'integration' ? shardCount('integration', input.laneShards?.integration, LOCAL_VERIFY_LIMITS.integrationShards)
          : unitPartCount(input.laneShards?.unitParts);
      const laneFiles = inventory.byLane[lane.name] ?? [];
      // The rest of the lane (spec local-verify-likely-failing-first.md D): every file that is not
      // in the first part. Without a first part it is the whole lane, planned exactly as before.
      const first = firstParts.get(lane.name) ?? null;
      const firstSet = first ? new Set(first.files) : null;
      const restFiles = firstSet ? laneFiles.filter((f) => !firstSet.has(f)) : laneFiles;
      // A sharded lane with a plan from recorded times: the first part's files are left out before
      // the plan is made, so the shards are balanced on what remains.
      // A counting lane with a borrowed helper (spec local-verify-borrowed-slices-count.md, F "The plan
      // (counting)"): the helper's files are held out of the lane's own processes, planned before
      // any lane started, and each shard takes back what has no accepted pass when its own files end.
      const helperPlan = flow && !first ? flow.lanePlan(lane.name as FlowLane) : null;
      const counting = helperPlan?.mode === 'count' && borrowedShards.has(lane.name);
      const heldOut = counting ? new Set(helperPlan!.sent) : null;
      let plan = counting ? borrowedShards.get(lane.name) ?? null : shards > 1
        ? (lane.name === 'unit' ? partitionFiles(restFiles, shards, durations) : planShards(restFiles, shards, durations)) : null;
      // Fewer files left than processes: one process runs them by name (a first part is closed
      // under path overlap, so a named rest file can never match a first-part file).
      if (first && shards > 1 && plan === null && restFiles.length > 0 && restFiles.length < shards) plan = [[...restFiles].sort()];
      // A short run names every file it runs: a lane process given no file list (the one-process
      // unit lane, or a shard without a plan) would run the lane's whole configuration.
      if (shortRunFiles && plan === null && restFiles.length > 0) plan = [[...restFiles].sort()];
      const procs = plan ? plan.length : shards;
      // The unit lane (one process, no file list) and a sharded lane without a plan: the first
      // part's files are excluded by name.
      const excludes = first ? first.files.map((f) => `--exclude=${f}`) : heldOut && !plan ? [...heldOut].sort().map((f) => `--exclude=${f}`) : [];
      if (shards > 1) seams.log({ event: lane.name === 'unit' ? 'unit-parts-plan' : 'shard-plan', lane: lane.name, shards, actualParts: plan?.length ?? shards, balanced: plan !== null });
      const laneEnv: NodeJS.ProcessEnv = { ...runEnv };
      let unitWorkers: number | null = null;
      if (lane.name === 'unit') {
        // Keep the per-process worker setting separate from the opt-in unit process count.
        // The nested clamp only applies while it enforces; this verify already owns the suite slot.
        const uw = input.laneShards?.unitWorkers;
        const workers = typeof uw === 'number' && Number.isInteger(uw) && uw >= 1 && uw <= MAX_UNIT_WORKERS ? uw : LOCAL_VERIFY_LIMITS.unitWorkersParallel;
        laneEnv.INSTAR_TEST_WORKERS = String(workers);
        unitWorkers = workers;
        // This run already holds the host suite slot. Its own unit lane is a child of that
        // holder, so the host test-runner bound's nested clamp capped it at 4 workers whatever
        // was asked (2026-11-12: 8 workers ran no faster, 1159 s). Declare the lane as the
        // holder's own suite: the bound then skips only the clamp (the kill switch would also
        // log a disabled bound on every run and trip the self-disable detector).
        laneEnv.INSTAR_HOST_TEST_OWN_SUITE_HOLDER = String(process.pid);
        seams.log({ event: 'unit-workers', workers, source: workers === uw ? 'machine-setting' : 'policy-default' });
        laneEnv.AUDIT_CHANGE_KIND = 'pull_request';
        laneEnv.AUDIT_CHANGE_BASE_SHA = changeBase;
        laneEnv.AUDIT_CHANGE_HEAD_SHA = changeHead;
      }
      const t = seams.now();
      let laneDeadlineAt = t + d.lanes[lane.name];
      type Part = { raw?: string; report: ParsedLaneReport | null; status: number | null; signal: string | null; unhandled: number | null; aborted: boolean; taskUpdateTimeouts?: number };
      /**
       * One vitest process of this lane. `afterFirst`: it runs the rest of a lane whose first part
       * already ran, so it gets what is left of the lane's deadline (the deadline covers both parts).
       */
      const runPart = async (key: string, fileArgs: readonly string[], afterFirst: boolean): Promise<Part> => {
        const reportPath = path.join(p.reportsDir, `${key}.json`);
        const errorsPath = path.join(p.reportsDir, `${key}.errors.json`);
        rawReportFiles.push(reportPath, errorsPath);
        // A withheld file-level cause points at this file (FALLBACK_CAUSE_WITHHELD, CMT-5043); kept after every report.
        causeFiles.push(`${errorsPath}${FILE_CAUSES_SUFFIX}`);
        const pTmp = seams.fs.mkdtemp('lv-tmp-');
        const pTmux = seams.fs.mkdtemp('lv-tmux-');
        tempDirs.push(pTmp, pTmux);
        const progressPath = path.join(p.reportsDir, `${key}.progress.json`);
        const env: NodeJS.ProcessEnv = { ...laneEnv, TMPDIR: pTmp, TMUX_TMPDIR: pTmux };
        if (mac && lane.name === 'integration') env.LOCAL_VERIFY_REQUIRE_LAN = '1';
        if (reporter) {
          env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE = errorsPath;
          env.LOCAL_VERIFY_PROGRESS_FILE = progressPath;
        }
        const stepBudget = () => {
          if (!afterFirst) return budget(d.lanes[lane.name]);
          const left = laneDeadlineAt - seams.now();
          if (left <= 0) throw new RunError(`deadline:${key}`, 'the lane deadline was spent before the rest of the lane started');
          return budget(left);
        };
        // At its deadline a lane whose tests still report is slow, not hung: it goes on, up to the run's total.
        const moreTimeMs = () => {
          const size = reporter && seams.fs.size ? seams.fs.size(progressPath) : null;
          const quietMs = size !== null && size <= PROGRESS_MAX_BYTES ? progressQuietMs(seams.fs.readFile(progressPath), seams.now()) : null;
          const more = quietMs !== null && quietMs < STILL_MOVING_MS ? Math.min(STILL_MOVING_MS, remaining()) : 0;
          if (more <= 0) return 0;
          laneDeadlineAt = Math.max(laneDeadlineAt, seams.now() + more);
          seams.log({ event: 'deadline-extended', step: key, quietMs, moreMs: more });
          return more;
        };
        if (key === `${lane.name}-first`) collectEvidence(() => { startedFirstParts.add(lane.name); });
        let r: Awaited<ReturnType<typeof exec>>;
        try {
          runLoadSample.start();
          // The signal is always passed: a deadline anywhere ends the run as an error, so the
          // sibling lanes stop then too (fail-fast or not); before, they ran on for up to
          // ~11 min holding the suite slot for a run already lost (brainstorm 2026-11-12 E2).
          r = await exec(
            path.join(binDir, 'vitest'),
            ['run', '--config', lane.config, '--allowOnly=false', '--reporter=json', ...(reporter ? [`--reporter=${reporter}`] : []), `--outputFile=${reportPath}`,
              ...fileArgs],
            key, stepBudget(), env, stopLanes.signal, lane.name === 'unit', true, moreTimeMs,
          );
        } catch (e) {
          if (e instanceof RunError && e.step.startsWith('deadline:')) {
            // Deadline forensics: which files were still running at the kill.
            // Written by test-side code: read only when small (like the durations file).
            const progressSize = seams.fs.size ? seams.fs.size(progressPath) : null;
            const progress = reporter && (progressSize === null || progressSize <= PROGRESS_MAX_BYTES)
              ? readProgress(seams.fs.readFile(progressPath), p.runDir, seams.now()) : null;
            seams.log({ event: 'deadline-in-flight', step: key, ...(progress ?? { unknown: true }) });
            if (!stopLanes.signal.aborted) {
              seams.log({ event: 'lanes-stop', after: key, reason: 'deadline' });
              stopLanes.abort();
            }
            if (progress && progress.running.length > 0) {
              throw new RunError(e.step, `vitest hit its deadline; ${progress.finishedFiles} files finished; still running: ${progress.running.map((x) => `${x.file} (${x.seconds}s)`).join(', ')}`.slice(0, 1500));
            }
          }
          throw e;
        }
        if (r.aborted) return { report: null, status: null, signal: null, unhandled: null, aborted: true };
        const errors = reporter ? seams.fs.readFile(errorsPath) : null;
        const unhandled = readUnhandledErrors(errors, !!mac || !!input.namedFlakeRetry || key === 'unit-task-update-retry');
        const taskUpdateTimeouts = lane.name === 'unit' && r.status === 1 && !r.signal
          ? readTaskUpdateTimeouts(errors) : null;
        let report: ParsedLaneReport | null = null;
        // What the reporter saw per file (message text only): for a red file the JSON leaves silent, and for an error outside every test.
        const fileCauses = reporter ? readFileCauses(seams.fs.readFile(`${errorsPath}${FILE_CAUSES_SUFFIX}`), p.runDir) : null;
        const text = seams.fs.readFile(reportPath);
        if (text != null) {
          const wantDigest = wantFileCounts || flow !== null;
          try { report = parseVitestJson(text, p.runDir, {
            outcomeDigest: wantDigest, namedRetry: !!input.namedFlakeRetry, ...(fileCauses ? { fileCauses } : {}),
            checkCompletion: taskUpdateTimeouts !== null || key === 'unit-task-update-retry' || (lane.name === 'unit' && procs > 1),
          }); } catch { report = null; }
          if (report && wantDigest) {
            // The digest is taken aside and removed again, so the lane report every later step
            // reads is exactly the one it would have been without the option.
            for (const [f, c] of report.files) {
              if (wantFileCounts && c.failed === 0 && typeof c.outcomeDigest === 'string') mainFileCounts[f] = [c.passed, c.failed, c.skipped, c.todo, c.outcomeDigest];
              if (flow && typeof c.outcomeDigest === 'string') localDigests.set(f, c.outcomeDigest);
              delete c.outcomeDigest;
            }
          }
        }
        if (report) { captureFailures(lane.name, report); noteReport(reportPath, report, inventory.byLane[lane.name] ?? []); }
        collectEvidence(() => {
          if (report) for (const [file, counts] of report.files) if (counts.failed > 0) observedFailures.set(file, {
            file, lane: lane.name, firstPart: firstParts.get(lane.name)?.files.includes(file) ?? false,
            own: changedForIsolation?.has(file) ?? false, result: 'failed',
          });
        });
        if ((r.status !== 0 || r.signal) && ![...(report?.files.values() ?? [])].some(counts => counts.failed > 0)) {
          if (lane.name === 'unit' && r.unitOutput) unitTranscripts.push({ step: key, status: r.status, signal: r.signal, ...r.unitOutput });
          captureProcessExit(key, r, errors);
          for (const [file, cause] of [...(fileCauses?.causes ?? [])].slice(0, 5)) errorsOutsideTests.push({ lane: lane.name, text: maskedLabel(`error-outside-tests:${file}: ${cause}`, 400) });
        }
        return { ...(mac && text ? { raw: text } : {}), report, status: r.status, signal: r.signal, unhandled, aborted: false, ...(taskUpdateTimeouts === null ? {} : { taskUpdateTimeouts }) };
      };
      if (mac) {
        const part = await runPart(lane.name + '-mac', mac.files, false);
        if (part.aborted || !part.raw || part.signal || part.unhandled !== 0 || (part.status !== 0 && part.status !== 1)) {
          throw new RunError('rental-mac', 'The Mac test process did not finish cleanly');
        }
        return {
          lane: lane.name, host: 'mac', json: part.raw, rootDir: p.runDir,
          exitCode: part.status, signal: part.signal, unhandledErrors: part.unhandled,
          seconds: (seams.now() - t) / 1000,
        };
      }
      /** The lane's usual processes, side by side. allSettled: every process has exited before the lane settles, even when one hits its deadline (nothing is left running outside the slot or the cleanup). */
      const runProcs = async (afterFirst: boolean): Promise<Part[]> => {
        const settledParts = await Promise.allSettled(Array.from({ length: procs }, (_, k) => runPart(
          shards > 1 ? `${lane.name}-${k + 1}` : lane.name,
          [...(plan ? plan[k] : shards > 1 ? [`--shard=${k + 1}/${shards}`] : []), ...(plan ? [] : excludes)],
          afterFirst,
        )));
        const shardError = settledParts.find((x): x is PromiseRejectedResult => x.status === 'rejected');
        if (shardError) throw shardError.reason;
        return settledParts.map((x) => (x as PromiseFulfilledResult<Part>).value);
      };
      /**
       * A counting lane's processes: each shard runs its own files, then takes back whatever in its
       * portion has no accepted helper pass (and its spot re-runs) and runs those in a second
       * process, under the lane's own deadline. Its exit code and unhandled errors count toward the
       * lane exactly as the first process's do. Nothing taken back: no second process.
       */
      const runProcsWithTakeBack = async (): Promise<Part[]> => {
        const settledParts = await Promise.allSettled(Array.from({ length: procs }, async (_, k): Promise<Part[]> => {
          const key = procs > 1 ? `${lane.name}-${k + 1}` : lane.name;
          const own = await runPart(key, [...(plan ? plan[k] : []), ...(plan ? [] : excludes)], false);
          if (own.aborted || stopLanes.signal.aborted) return [own];
          const back = await flow!.takeBack(lane.name as FlowLane, k);
          if (back.files.length === 0) return [own];
          return [own, await runPart(`${key}-back`, back.files, true)];
        }));
        const shardError = settledParts.find((x): x is PromiseRejectedResult => x.status === 'rejected');
        if (shardError) throw shardError.reason;
        return settledParts.flatMap((x) => (x as PromiseFulfilledResult<Part[]>).value);
      };
      /** What the run machine ran itself in this lane, as the comparison reads it (final counts, digest, failed names). */
      const localView = (report: ParsedLaneReport | null, ran: ReadonlySet<string> | null) => {
        const out = new Map<string, { failed: number; digest: string | null; failedTests: readonly string[] }>();
        if (!report) return out;
        for (const [f, c] of report.files) {
          if (ran && !ran.has(f)) continue;
          out.set(f, { failed: c.failed, digest: localDigests.get(f) ?? null, failedTests: (c.failedTests ?? []).map((x) => x.name) });
        }
        return out;
      };
      /**
       * After the lane's final local result: compare with the helper, cancel what is outstanding,
       * and (a counting lane) admit the accepted passes, unless the verify has seen more than five
       * disagreements, in which case one final local pass runs the files the helper passed.
       */
      const borrowedLaneEnd = async (report: ParsedLaneReport | null, exitCode: number | null): Promise<{ report: ParsedLaneReport | null; exitCode: number | null }> => {
        if (!flow || !helperPlan) return { report, exitCode };
        const fl = lane.name as FlowLane;
        const solo = { failed: soloFailed, passed: new Set(flakyRetried.map((r) => r.file)) };
        const comparisons = flow.compareLane(fl, localView(report, null), solo);
        flow.noteDisagreements([...comparisons.values()].filter((c) => c === 'digest-differs-both-pass' || c === 'helper-failed-local-passed' || c === 'confirmed-wrong-pass').length);
        await flow.laneEnded(fl);
        let counted: string[] = [];
        let outReport = report;
        let outExit = exitCode;
        if (counting && report) {
          const accepted = flow.acceptedPasses(fl);
          if (accepted.size > 0 && flow.massDisagreement()) {
            // More than five disagreements: no helper result is used; one final local pass over the files it passed.
            flow.markFinalLocalPass(fl);
            seams.log({ event: 'borrowed-final-local-pass', lane: lane.name, files: accepted.size });
            const fin = await runPart(`${lane.name}-final`, [...accepted.keys()].sort(), true);
            const finReport = fin.aborted ? null : mergeParts([fin]);
            if (!finReport) outReport = null;
            else {
              for (const [f, c] of finReport.files) {
                if (outReport!.files.has(f)) { seams.log({ event: 'file-in-multiple-shards', lane: lane.name, file: f, part: 'final' }); outReport = null; break; }
                outReport!.files.set(f, c);
              }
              const finExit = await rerunPhase(finReport, [...accepted.keys()], fin.unhandled, combineExit([fin.status]), outReport ? [...outReport.files.values()].filter((c) => c.failed > 0).length : 0);
              outExit = combineExit([exitCode, finExit]);
            }
          } else if (accepted.size > 0) {
            counted = admitHelperPasses(report, accepted);
            seams.log({ event: 'borrowed-counted', lane: lane.name, files: counted.length });
            // The mass rule is the whole verify's: a lane ending later may still take the count past
            // five. Then, after every lane has ended, these passes are taken out again and run here.
            const admitted = [...counted];
            lateFinalPasses.set(fl, async (run: LaneRunInput) => {
              if (!run.report) return;
              for (const f of admitted) run.report.files.delete(f);
              flow!.markFinalLocalPass(fl);
              seams.log({ event: 'borrowed-final-local-pass', lane: lane.name, files: admitted.length, after: 'all-lanes' });
              const fin = await runPart(`${lane.name}-final`, admitted, true);
              const finReport = fin.aborted ? null : mergeParts([fin]);
              if (!finReport) { run.report = null; return; }
              for (const [f, c] of finReport.files) {
                if (run.report.files.has(f)) { seams.log({ event: 'file-in-multiple-shards', lane: lane.name, file: f, part: 'final' }); run.report = null; return; }
                run.report.files.set(f, c);
              }
              const finExit = await rerunPhase(finReport, admitted, fin.unhandled, combineExit([fin.status]), [...run.report.files.values()].filter((c) => c.failed > 0).length);
              run.exitCode = combineExit([run.exitCode ?? null, finExit]);
              const per = borrowedPer[fl];
              if (per) per.counted = [];
            });
          }
        }
        const localFailed = report ? [...report.files.entries()].filter(([f, c]) => c.failed > 0 && !counted.includes(f)).map(([f, c]) => ({ file: f, failedTests: (c.failedTests ?? []).map((x) => x.name).slice(0, 50), confirmed: soloFailed.has(f) })) : [];
        borrowedPer[fl] = { comparisons, counted, localFailed };
        return { report: outReport, exitCode: outExit };
      };
      // A lane's report is the union of its shards' reports; a missing shard report is a
      // missing lane report (the inventory rule then fails the run).
      // A file reported by two shards makes the lane report untrusted (missing): the verdict
      // must not depend on which shard's entry was kept.
      const mergeParts = (parts: readonly Part[]): ParsedLaneReport | null => {
        let report: ParsedLaneReport | null = { files: new Map() };
        for (const part of parts) {
          if (!part.report || !report) { report = null; continue; }
          for (const [f, c] of part.report.files) {
            // Every lane's files are recorded, unit included (docs/specs/local-verify-borrowed-unit-slices.md, A):
            // shard planners only read a lane's own files. Unit timings can balance opted-in unit parts,
            // but the unit first part is still sized by file count alone (firstPart.ts: unit is not a timed lane),
            // so unit entries do not change integration/e2e plans or first-part selection. The history stays
            // under its caps (20,000 files, 2 MB: about 5,600 files and 0.3 MB with
            // the unit lane in, 2026-11-19). Past 20,000 files the oldest-inserted entries go first, whatever
            // their lane; a history file over 2 MB is not read at all for that run (`durations-ignored`).
            if (typeof c.ms === 'number') observed[f] = c.ms;
            if (report.files.has(f)) {
              seams.log({ event: 'file-in-multiple-shards', lane: lane.name, file: f });
              report = null;
              break;
            }
            report.files.set(f, c);
          }
        }
        return report;
      };
      // A numeric non-zero exit of any shard wins over a signal exit (null), so a shard killed
      // after writing its report can never hide its sibling's failed exit.
      const combineExit = (codes: ReadonlyArray<number | null>): number | null => {
        const nonZero = codes.find((x) => typeof x === 'number' && x !== 0);
        return nonZero !== undefined ? nonZero : codes.some((x) => x === null) ? null : 0;
      };
      /**
       * A lane the machine took down (a reboot). Every process WITHOUT a report must have ended on
       * a stop signal with no exit code, none of them stopped by this runner (a deadline kill
       * throws before a part exists; a fail-fast stop is `aborted`). Every process WITH a report
       * must have exited 0 with no failed test: a red inside a half-killed lane stays a missing
       * report and a failure. Crash signals (SIGSEGV, SIGABRT, any other) are not in the class:
       * the change under test can cause those. The finished processes' reports are kept as the
       * lane's report, so the record and `evaluateRun` still see every file that did run.
       */
      const killedMark = (report: ParsedLaneReport | null, parts: readonly Part[]): { killedBySignal?: string; report?: ParsedLaneReport } => {
        if (report) return {};
        const lost = parts.filter((x) => !x.report);
        if (lost.length === 0) return {}; // every process reported: the lane report is untrusted for another reason
        if (!lost.every((x) => !x.aborted && x.status === null && x.signal !== null && STOP_SIGNALS.has(x.signal))) return {};
        const finished = parts.filter((x) => x.report);
        if (!finished.every((x) => x.status === 0 && [...x.report!.files.values()].every((c) => c.failed === 0))) return {};
        const kept = finished.length > 0 ? mergeParts(finished) : null;
        if (finished.length > 0 && !kept) return {}; // the finished reports disagree (a file in two shards): untrusted
        const signal = lost[0].signal as string;
        seams.log({ event: 'lane-killed-by-signal', lane: lane.name, signal, killedParts: lost.length, finishedParts: finished.length });
        return { killedBySignal: signal, ...(kept ? { report: kept } : {}) };
      };
      /** Whether any file of this lane was re-run alone (marks the unit wall-factor row, below). */
      let reran = false;
      const combineUnhandled = (counts: ReadonlyArray<number | null>): number | null => (counts.some((x) => x === null) ? null : counts.reduce<number>((n, x) => n + (x as number), 0));
      /**
       * Isolation re-run: a lane (or one part of it) whose only problem is 1..3 failed files re-runs
       * exactly those files, one at a time, under what is left of the lane budget: once, or three
       * times for an import-related file whose failed tests main has all shown flaky. `files` are
       * the files the report must cover; `priorFailed` counts the lane's earlier failures (its
       * first part). Returns the exit code after the re-runs.
       */
      const rerunPhase = async (report: ParsedLaneReport | null, files: readonly string[], unhandled: number | null, exit: number | null, priorFailed: number, part?: 'first'): Promise<number | null> => {
        let exitCode = exit;
        const failedHere = report ? [...report.files.entries()].filter(([, c]) => c.failed > 0).map(([f]) => f) : [];
        failedCases.set(`${lane.name}-${part ?? ''}`, failedHere.reduce((n, f) => n + report!.files.get(f)!.failed, 0));
        const classed = failedHere.length > 0 && report ? await ineligibleFor(failedHere, report) : { ineligible: new Set<string>(), importRelated: new Map<string, FlakyOnMainTest[]>() };
        // Read and spend the shared re-run budget with no await in between: lanes finish concurrently.
        const decision = decideIsolationRerun({
          report, laneFiles: files,
          maxFiles: LOCAL_VERIFY_LIMITS.isolationRerunMaxFiles, budgetLeft: rerunBudget,
          unhandledErrors: unhandled,
          ineligible: classed.ineligible,
          importRelated: new Set(classed.importRelated.keys()),
          ...(priorFailed > 0 ? { priorFailed } : {}),
        });
        if (decision.reason !== 'eligible') noteNotAttempted(lane.name, [...classed.importRelated.keys()], decision.reason);
        if (decision.reason === 'eligible' && decision.rerun.length > 0 && report) {
          // A record entry names at most 3 tests (record.ts), so a file with more failed tests takes
          // the whole-file re-run below instead of a name filter.
          const selected = input.namedFlakeRetry ? namedFlakeRetrySelection(report, decision.rerun) : null;
          const named = selected && [...selected.values()].every((names) => names.length <= 3) ? selected : null;
          // The budget counts files: a named retry of one file costs 1 however many of its tests
          // failed (main adc2966c, 2026-12-10: one file's 3 named tests spent the whole budget).
          const cost = named ? named.size : decision.rerun.length;
          // A failure that is not one uniquely named assertion (a test timeout, a hook or file-level
          // error) cannot be proved by a name filter. It falls back to the ordinary whole-file re-run
          // below, the same proof every lane used before named retries. With no fallback, Studio main
          // 1680e43f, 549dc15c and 8ef27fa1 (2026-12-05/06) each lost a 50-minute run to one e2e file
          // that passed alone. An unreadable history still gets no retry. A quarantined test is
          // re-run alone like any other: refusing it made a test that only fails under load a
          // certain red for every run for 7 days (main adc2966c, 2026-12-10). Its quarantine row,
          // audit event and owner stay, and the run's flake record still names it.
          const nfr = input.namedFlakeRetry;
          const refusedBy = !nfr ? null
            : nfr.unavailable ? 'history-unavailable'
            : exit !== 1 ? 'lane-exit'
            : named && cost > rerunBudget ? 'budget'
            : null;
          if (refusedBy) {
            noteNotAttempted(lane.name, decision.rerun, `named-flake-retry-${refusedBy}`);
            for (const f of decision.rerun) noteOneRetry(f, report.files.get(f), null, refusedBy);
            seams.log({ event: 'named-flake-retry-refused', lane: lane.name, reason: refusedBy, ...(part ? { part } : {}) });
            return exitCode;
          }
          if (input.namedFlakeRetry && !named) seams.log({ event: 'named-flake-retry-whole-file-fallback', lane: lane.name, files: decision.rerun, ...(part ? { part } : {}) });
          rerunBudget -= cost;
          reran = true;
          const threePass = new Map(decision.threePass.map((f) => [f, classed.importRelated.get(f)!]));
          const allPassed = await isolationRerun(lane.name, lane.config, decision.rerun, report, laneEnv, laneDeadlineAt, stopLanes.signal, threePass, part ? `${lane.name}-${part}` : lane.name, named);
          // The exit code is cleared only when the failed files explain it: they all passed alone
          // AND the lane reported zero unhandled errors (checked before the re-run).
          if (allPassed && unhandled === 0) exitCode = 0;
        } else if (decision.reason !== 'no-failures') {
          seams.log({ event: 'isolation-rerun-skipped', lane: lane.name, reason: decision.reason, ...(part ? { part } : {}) });
          for (const f of failedHere) noteOneRetry(f, report?.files.get(f), null, changedForIsolation?.has(f) ? 'own test file' : decision.reason);
        }
        return exitCode;
      };
      const seconds = () => Math.round((seams.now() - t) / 1000);
      /**
       * Same spec, A: how far the unit lane's wall time is from its file time spread over its parallel
       * workers (1.22 on the Studio, 11-18). Later slice and lane projections scale by it. Written once, for a
       * unit lane that ran to its end with a readable report. Two marks say when a row is not a clean
       * sample, so a reader can leave it out: `firstPart` (the lane used a first part, whose own run is
       * inside the wall time) and `reran` (files were re-run alone: the wall time holds those re-runs,
       * and the report holds a re-run file's solo time in place of its time in the lane).
       */
      const noteUnitWallFactor = (report: ParsedLaneReport | null, firstPartUsed: boolean): void => {
        if (lane.name !== 'unit' || !report || unitWorkers === null) return;
        const laneMs = seams.now() - t;
        let fileMs = 0;
        for (const c of report.files.values()) if (typeof c.ms === 'number') fileMs += c.ms;
        const parallelWorkers = unitWorkers * procs;
        const ideal = fileMs / parallelWorkers;
        if (ideal > 0) seams.log({ event: 'unit-wall-factor', workers: unitWorkers, ...(procs > 1 ? { parts: procs } : {}), fileSeconds: Math.round(fileMs / 1000), laneSeconds: Math.round(laneMs / 1000), factor: Math.round((laneMs / ideal) * 100) / 100, ...(firstPartUsed ? { firstPart: true } : {}), ...(reran ? { reran: true } : {}) });
      };
      /** Keep only a bounded, path-safe sample from a complete successful lane report. */
      const noteSuccessfulFileTimings = (report: ParsedLaneReport | null, exitCode: number | null): void => {
        // Counting lanes can combine local and peer timings. The journal has no per-file source
        // attribution, so omit those samples rather than label a peer's time as this host's.
        if (counting) return;
        const summary = successfulLaneFileTimings(report, laneFiles, exitCode);
        if (!summary) return;
        seams.log({ event: 'lane-file-timings', lane: lane.name, files: summary.fileCount,
          measuredFiles: summary.measuredFileCount, top: summary.top, ...(reran ? { includesIsolationRerun: true } : {}) });
      };

      if (!first) {
        let parts = counting ? await runProcsWithTakeBack() : await runProcs(false);
        const hasTaskUpdateTimeouts = parts.some((part) => part.taskUpdateTimeouts !== undefined);
        const originalReport = lane.name === 'unit' && !counting && hasTaskUpdateTimeouts ? mergeParts(parts) : null;
        const taskUpdateTimeouts = parts.reduce((sum, part) => sum + (part.taskUpdateTimeouts ?? 0), 0);
        const originalUnhandled = combineUnhandled(parts.map((part) => part.unhandled));
        if (lane.name === 'unit' && !counting && taskUpdateTimeouts > 0
            && parts.every(part => part.report?.completeAndClean
              && [...part.report.files.values()].every(counts => counts.failed === 0 && !counts.message))
            && originalReport !== null && originalReport.files.size === laneFiles.length
            && laneFiles.every(file => originalReport.files.has(file))
            && !stopLanes.signal.aborted && seams.now() < laneDeadlineAt) {
          seams.log({ event: 'unit-task-update-retry', step: 'unit', timeouts: taskUpdateTimeouts,
            files: originalReport.files.size, remainingMs: laneDeadlineAt - seams.now() });
          reran = true;
          const retry = await runPart('unit-task-update-retry', [], true);
          const comparable = retry.report?.completeAndClean && retry.report.files.size === originalReport.files.size
            && [...originalReport.files].every(([file, counts]) => {
              const observed = retry.report?.files.get(file);
              return observed?.passed === counts.passed && observed.failed === 0
                && observed.skipped === counts.skipped && observed.todo === counts.todo && !observed.message;
            });
          const accepted = retry.status === 0 && retry.unhandled === 0 && comparable === true;
          seams.log({ event: 'unit-task-update-retry-result', step: 'unit-task-update-retry', status: retry.status,
            unhandled: retry.unhandled, timeouts: retry.taskUpdateTimeouts ?? null, files: retry.report?.files.size ?? null, accepted });
          const retryFailedTests = [...(retry.report?.files.values() ?? [])].some(counts => counts.failed > 0);
          if (accepted || retry.aborted) parts = [retry];
          else if (retryFailedTests) {
            // Preserve the assertion failure and the original worker error. A
            // file isolation pass cannot substitute for a clean full retry.
            parts = [{ ...retry, unhandled: combineUnhandled([originalUnhandled, retry.unhandled]) }];
          }
        }
        if (parts.some((x) => x.aborted)) {
          seams.log({ event: 'lane-stopped-early', lane: lane.name });
          if (flow && helperPlan) await flow.laneEnded(lane.name as FlowLane);
          return { lane: lane.name, report: null, seconds: seconds(), exitCode: null, stoppedEarly: true };
        }
        let report = mergeParts(parts);
        const unhandled = combineUnhandled(parts.map((x) => x.unhandled));
        // The isolation re-run's file list: the files this machine ran (a counting lane's accepted helper files are not run here).
        const ranHere = counting && report ? laneFiles.filter((f) => report!.files.has(f) || !heldOut!.has(f)) : laneFiles;
        let exitCode = await rerunPhase(report, ranHere, unhandled, combineExit(parts.map((x) => x.status)), 0);
        if (flow && helperPlan) ({ report, exitCode } = await borrowedLaneEnd(report, exitCode));
        if (failFast && !stopLanes.signal.aborted && laneFailedFinally(report, exitCode)) {
          seams.log({ event: 'lanes-stop', after: lane.name });
          stopLanes.abort();
        }
        noteUnitWallFactor(report, false);
        noteSuccessfulFileTimings(report, exitCode);
        return { lane: lane.name, report, seconds: seconds(), exitCode, ...killedMark(report, parts) };
      }

      // ── A lane in two parts (spec local-verify-likely-failing-first.md A, C, D) ──
      // The first part runs to its end before its lane decides anything. The existing rules are
      // then applied to it: the re-run alone on the first part's own files, and, if the lane has
      // failed finally, fail-fast. A clean first part only lets the rest start: it is never a pass.
      const note = firstPartNotes.get(lane.name)!;
      const t1 = seams.now();
      const fp = await runPart(`${lane.name}-first`, first.files, false);
      note.ms = seams.now() - t1;
      if (fp.aborted) {
        seams.log({ event: 'lane-stopped-early', lane: lane.name, part: 'first' });
        return { lane: lane.name, report: null, seconds: seconds(), exitCode: null, stoppedEarly: true };
      }
      const firstReport = mergeParts([fp]);
      const firstFailed = firstReport ? [...firstReport.files.values()].filter((c) => c.failed > 0).length : 0;
      const firstExit = await rerunPhase(firstReport, first.files, fp.unhandled, combineExit([fp.status]), 0, 'first');
      /** The lane as it stands when it is cut short after its first part: only the first part's report. */
      const cutShort = (): LaneRunInput => ({ lane: lane.name, report: firstReport, seconds: seconds(), exitCode: firstExit, ...(firstReport ? { cutShort: true } : { stoppedEarly: true }) });
      const firstFinal = laneFailedFinally(firstReport, firstExit);
      if (firstFinal && failFast) {
        // The lane has failed finally: the rest does not start, and fail-fast stops the other lanes.
        note.endedHere = true;
        seams.log({ event: 'first-part', lane: lane.name, files: first.files.length, ms: note.ms, failedFinally: true, endedHere: true });
        if (!stopLanes.signal.aborted) {
          seams.log({ event: 'lanes-stop', after: `${lane.name}-first` });
          stopLanes.abort();
        }
        // A first part with no readable report is a missing lane report, as for any lane.
        return firstReport ? cutShort() : { lane: lane.name, report: null, seconds: seconds(), exitCode: firstExit, ...killedMark(null, [fp]) };
      }
      seams.log({ event: 'first-part', lane: lane.name, files: first.files.length, ms: note.ms, failedFinally: firstFinal, endedHere: false });
      // The whole lane fitted in its first part: the lane is completed from that one report.
      if (restFiles.length === 0) {
        noteUnitWallFactor(firstReport, true);
        noteSuccessfulFileTimings(firstReport, firstExit);
        return { lane: lane.name, report: firstReport, seconds: seconds(), exitCode: firstExit, ...killedMark(firstReport, [fp]) };
      }
      if (stopLanes.signal.aborted) {
        seams.log({ event: 'lane-stopped-early', lane: lane.name, part: 'rest' });
        return cutShort();
      }
      const rest = await runProcs(true);
      if (rest.some((x) => x.aborted)) {
        seams.log({ event: 'lane-stopped-early', lane: lane.name, part: 'rest' });
        return cutShort();
      }
      const restReport = mergeParts(rest);
      // Unhandled errors and exit codes are combined across the two parts as they are across shards.
      const laneUnhandled = combineUnhandled([fp.unhandled, ...rest.map((x) => x.unhandled)]);
      const restExit = await rerunPhase(restReport, restFiles, laneUnhandled, combineExit(rest.map((x) => x.status)), firstFailed);
      let report: ParsedLaneReport | null = null;
      if (firstReport && restReport) {
        report = { files: new Map(firstReport.files) };
        for (const [f, c] of restReport.files) {
          if (report.files.has(f)) {
            // A file the first part ran was run again by the rest: the lane report is untrusted (missing).
            seams.log({ event: 'file-in-multiple-shards', lane: lane.name, file: f, part: 'first' });
            report = null;
            break;
          }
          report.files.set(f, c);
        }
      }
      const exitCode = combineExit([firstExit, restExit]);
      if (failFast && !stopLanes.signal.aborted && laneFailedFinally(report, exitCode)) {
        seams.log({ event: 'lanes-stop', after: lane.name });
        stopLanes.abort();
      }
      noteUnitWallFactor(report, true);
      noteSuccessfulFileTimings(report, exitCode);
      return { lane: lane.name, report, seconds: seconds(), exitCode, ...killedMark(report, [fp, ...rest]) };
    }

    /** Invalid settings fall back to the lane default. */
    function shardCount(lane: keyof typeof MAX_LANE_SHARDS, v: number | undefined, fallback: number): number {
      return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_LANE_SHARDS[lane] ? v : fallback;
    }
    /** Absent is deliberately one: fleet behavior changes only after a machine opts in. */
    function unitPartCount(v: number | undefined): number {
      return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_UNIT_PARTS ? v : 1;
    }

    /**
     * A lane that will fail the run whatever its siblings do (counted after any isolation re-run).
     * Mirrors `evaluateRun`'s lane rules exactly: a missing report, a failed file, or a NUMERIC
     * non-zero exit (a null exit with a clean report is not a lane failure there, so not here).
     */
    function laneFailedFinally(report: ParsedLaneReport | null, exitCode: number | null): boolean {
      if (!report) return true;
      for (const c of report.files.values()) if (c.failed > 0) return true;
      return exitCode != null && exitCode !== 0;
    }

    // ── 5. Tree must be clean, then the inventory rule ──
    const wtGitDir = worktreeGitDir(seams, p);
    if (!wtGitDir) throw new RunError('porcelain', 'run worktree admin dir unreadable');
    const st = await git(['status', '--porcelain'], 'porcelain', { gitDir: wtGitDir, workTree: p.runDir });
    if (st.status !== 0) throw new RunError('porcelain', st.stderr.trim().slice(0, 200));
    const dirty = st.stdout.trim().length > 0;

    const ev = evaluateRun(inventory, laneRuns);
    evaluationReasons = ev.reasons;
    // Every lane without a full report was taken down by a stop signal this runner did not send,
    // and nothing else is wrong (lanes the runner stopped after a killed lane are allowed): the
    // run says nothing about the tests. An error is re-run with backoff and never counts as a
    // red; a failure here held main red for about 40 minutes after the Studio reboot of
    // 2026-12-11 with no failed test. A dirty tree keeps the failure.
    if (ev.killedBySignalOnly && !dirty) {
      seams.log({ event: 'lanes-killed-by-signal', lanes: laneRuns.filter((r) => r.killedBySignal).map((r) => `${r.lane}:${r.killedBySignal}`) });
      throw new RunError('lanes-killed-by-signal', `the machine ended these lanes with a stop signal the runner did not send: ${ev.reasons.join(', ')}`.slice(0, 500));
    }
    failures = Object.entries(ev.perFile)
      .filter(([, c]) => c.failed > 0)
      .slice(0, FAILURE_DETAILS_MAX)
      .map(([file, c]) => ({ file, lane: c.lane, failed: c.failed, message: firstMessages.get(file) ?? c.message ?? '', ...(rerunMessages.has(file) ? { rerunMessage: rerunMessages.get(file)! } : {}) }));
    const allFailedFiles = Object.entries(ev.perFile)
      .filter(([, c]) => c.failed > 0)
      .map(([file]) => file).sort();
    const onlyAssertionFailureReasons = ev.reasons.every((r) => /^file-failed:|^lane-failed:|^lane-zero-passed:|^lane-stopped-early:/.test(r));
    if (!dirty && onlyAssertionFailureReasons && allFailedFiles.length >= 1 && allFailedFiles.length <= 3
      && allFailedFiles.every((file) => isInventoried(file)
        && (ev.perFile[file]?.assertionFailures ?? 0) > 0 && !ev.perFile[file]?.nonAssertionFailure)) boundedFailedFiles = allFailedFiles;
    if (dirty) evaluationReasons = [...evaluationReasons, 'dirty-tree'];
    // Only explains a lane that is red already; it never makes a run red.
    evaluationReasons = [...evaluationReasons, ...errorsOutsideTests.filter((x) => ev.reasons.some((r) => r.startsWith(`lane-exit-nonzero:${x.lane}:`))).map((x) => x.text)];
    if (evaluationReasons.length > 0) {
      outcome = 'failure';
      failureReason = evaluationReasons[0];
    }
    if (!train) flags = await classify();
    if (installed && worktreeCreated) {
      switchedOff = await measureSwitchedOff({
        main: mainMeasurement,
        evaluateHead: () => evaluateUniverse(p.runDir, runEnv),
        log: seams.log,
      });
    }
  } catch (e) {
    if (preflight && preflightStartedAt !== null && !preflightEnded) {
      preflight.elapsedMs = Math.min(PREFLIGHT_LIMITS.totalMs, Math.max(0, seams.now() - preflightStartedAt));
      preflightEnded = true;
    }
    if (e instanceof Requeue) {
      await cleanup(false);
      return { kind: 'requeue', reason: e.reason, overlaps };
    }
    if (input.mainFailureFiles) {
      seams.log({ event: 'main-focus-inconclusive', step: e instanceof RunError ? e.step : 'setup-or-report' });
      await cleanup(false);
      return { kind: 'main-focus', headSha: input.headSha, files: input.mainFailureFiles, outcome: 'inconclusive' };
    }
    if (e instanceof RunFailure) {
      outcome = 'failure';
      failureReason = e.reason;
      evaluationReasons = [e.reason];
      if (!train) flags = await classify().catch(() => ({ ...flags, harnessChanging: true }));
    } else {
      outcome = 'error';
      errorStep = e instanceof RunError ? e.step
        // The rule-tests step reuses the preflight's cleanup error, prefixed 'rule-tests '.
        : e instanceof PreflightCleanupError ? (e.message.startsWith('rule-tests ') ? 'rule-tests-cleanup' : 'preflight-cleanup') : 'crash';
      evaluationReasons = [e instanceof Error ? e.message : String(e)];
    }
  }

  // Whatever went wrong on the way outside or after it, a changed checkout included, says nothing about the change.
  if (sentOutside && outcome !== 'success') {
    seams.log({ event: 'outside-incomplete', reason: errorStep ?? failureReason ?? 'unknown' });
    await cleanup(false);
    return { kind: 'requeue', reason: 'outside-incomplete', overlaps };
  }

  collectEvidence(() => {
    for (const lane of LANES) {
      const run = laneRuns.find((r) => r.lane === lane.name);
      const files = expectedFiles[lane.name];
      if (files && run?.report && files.every((f) => run.report!.files.has(f))) detail.completedLanes.push(lane.name);
      if (startedFirstParts.has(lane.name)) detail.firstPartFiles[lane.name] = firstParts.get(lane.name)?.files ?? [];
    }
    detail.incomplete = evidenceIncomplete || detail.completedLanes.length !== LANES.length;
    for (const f of observedFailures.values()) {
      if (rerunCutOff.has(f.file) || interruptedReruns.has(f.file)) f.result = 'rerun-interrupted';
      else if (flakyRetried.some((r) => r.file === f.file)) f.result = 'passed-on-rerun';
    }
    detail.failuresTotal = observedFailures.size;
    detail.failures = [...observedFailures.values()].slice(0, 50);
  });
  const retriedMainEvidence = input.kind === 'main' && !input.attempt && outcome === 'success'
    && !detail.incomplete && observedFailures.size > 0 && observedFailures.size <= FLAKY_RETRIED_MAX
    && LANES.every((lane) => {
      const planned = expectedFiles[lane.name];
      const report = laneRuns.find((run) => run.lane === lane.name)?.report;
      return planned && report && planned.length === report.files.size;
    })
    && [...observedFailures.values()].every((failure) => failure.result === 'passed-on-rerun')
    ? {
      coverage: filesDigest(LANES.map((lane) => `${lane.name}:${filesDigest(expectedFiles[lane.name]!)}`)),
      failedFiles: [...observedFailures.keys()].sort(),
    }
    : null;
  const lanes = laneTotals(laneRuns);
  const record: LocalVerifyRecord = {
    repo: input.repo, pr: input.pr, headSha: input.headSha, baseSha: input.baseSha, baseRefName: input.baseRefName,
    mergeTree, lanes, nodeVersion: input.nodeVersion, machineId: input.machineId,
    ...(rentalReceipt ? { rental: rentalReceipt } : {}),
    ...(outsideNote ? { outside: outsideNote } : {}),
    startedAt: new Date(startedAtMs).toISOString(), finishedAt: new Date(seams.now()).toISOString(),
    outcome, ...flags, verifierVersion: input.verifierVersion, policyHash: input.policyHash,
    ...(shortRunFiles ? { shortRun: { files: shortRunFiles } } : {}),
  };
  collectEvidence(() => {
    if (input.kind === 'main') return;
    const evidence = {
      setting: input.firstPartEvidence?.setting ?? firstPartInput?.setting ?? 'off',
      group: input.firstPartEvidence?.group ?? firstPartInput?.group ?? 'without',
      ran: startedFirstParts.size > 0,
    };
    if (!validFirstPartEvidence(evidence)) throw new Error('invalid first-part evidence');
    record.firstPart = evidence;
  });
  if (errorStep) record.errorStep = errorStep;
  if (switchedOff) record.switchedOff = { status: switchedOff.status, added: switchedOff.added, left: switchedOff.left };
  if (input.kind === 'main') record.kind = 'main';
  // A borrowed helper took part (it was sent files): which helper, the assignment, and per lane a count and a digest of the files sent.
  if (borrowedResult && input.kind !== 'main') {
    const lanesSent = FLOW_LANES.filter((l) => (borrowedResult!.sentFiles[l]?.length ?? 0) > 0);
    if (lanesSent.length > 0) {
      record.borrowed = {
        helper: borrowedResult.helper, assigned: borrowedResult.assigned,
        lanes: lanesSent.map((l) => ({ lane: l, files: borrowedResult!.sentFiles[l]!.length, filesDigest: filesDigest(borrowedResult!.sentFiles[l]!) })),
      };
    }
  }
  if (input.attempt) record.attempt = { id: input.attempt.id, coordinatorMachineId: input.attempt.coordinatorMachineId, leaseEpoch: input.attempt.leaseEpoch };
  // CMT-2085 D1: a scaled peer run records the deadlines it actually used (the resolved `d`), signed with the record.
  if (input.attempt && typeof input.deadlineScale === 'number' && input.deadlineScale > 1) record.effectiveLimits = { scale: input.deadlineScale, deadlines: d };
  if (flakyRetried.length > 0) record.flakyRetried = flakyRetried.slice(0, FLAKY_RETRIED_MAX);
  if (preflight) record.preflight = preflight;
  if (ruleTests) record.ruleTests = ruleTests;
  if (outcome === 'failure' && input.kind !== 'main' && boundedFailedFiles) {
    record.failedFiles = boundedFailedFiles;
    const cut = boundedFailedFiles.filter((f) => rerunCutOff.has(f));
    if (cut.length > 0) record.rerunCutOff = cut;
  }
  const firstPartSummary: FirstPartSummary | null = firstPartInput ? {
    setting: firstPartInput.setting, ...(firstPartInput.group ? { group: firstPartInput.group } : {}), active: firstPartOn,
    lanes: LANES.map((l) => firstPartNotes.get(l.name)).filter((x): x is FirstPartLaneSummary => !!x),
    endedInFirstPart: outcome === 'failure' && [...firstPartNotes.values()].some((x) => x.endedHere),
  } : null;
  if (firstPartSummary) seams.log({ event: 'first-part-summary', pr: input.pr, ...firstPartSummary, outcome });
  // A green result does not wait for the deletion of the run's folders. A red one does: what is kept belongs to it.
  const green = outcome === 'success';
  if (green) await endLeftovers();
  const kept = green ? null : await cleanup(true);
  const end = async (result: VerifyRunResult): Promise<VerifyRunResult> => {
    if (!green) return result;
    try {
      if (result.kind === 'record') handOut?.(result);
    } finally {
      await removeFolders(false); // each failed removal is a log line; the next run's sweep removes what is left
    }
    return result;
  };
  if (record.rental && (!train || !input.rental
    || !validateRentalAggregate(record, input.rental.childDigest, train, input.rental)
    || !rentalCurrent?.())) return end({ kind: 'invalid', errors: ['rental-stale'] });
  const v = validateRecord(record);
  if (!v.ok) return end({ kind: 'invalid', errors: v.errors });
  seams.log({ event: 'run-finished', pr: input.pr, headSha: input.headSha, outcome, errorStep, failureReason, reasons: evaluationReasons.slice(0, 20) });
  const cap = IMPORT_RELATED_RERUN.auditRefusals;
  const of = (...reasons: string[]) => importRelatedRefusals.filter((x) => reasons.includes(x.reason));
  const others = importRelatedRefusals.filter((x) => x.reason !== 'noMainEvidence' && x.reason !== 'noMainEvidenceForTest');
  const isolationRefusals: IsolationRefusals | null = importRelatedRefusals.length === 0 ? null : {
    noMainEvidence: of('noMainEvidence').slice(0, cap), noMainEvidenceCount: of('noMainEvidence').length,
    noMainEvidenceForTest: of('noMainEvidenceForTest').slice(0, cap), noMainEvidenceForTestCount: of('noMainEvidenceForTest').length,
    importRelatedRefused: others.slice(0, cap), importRelatedRefusedCount: others.length,
  };
  return end({
    kind: 'record', record, reasons: evaluationReasons, overlaps, keptWorktree: kept, failures, ...(flakyRetried.length ? { flakyRetried } : {}),
    ...(isolationRefusals ? { isolationRefusals } : {}),
    ...(rescueNotAttempted.length > 0 ? { flakyRescueNotAttempted: { count: rescueNotAttempted.length, files: rescueNotAttempted.slice(0, 10) } } : {}),
    ...(input.kind === 'main' && Object.keys(flakyTestLines).length > 0 ? { flakyTestLines } : {}),
    ...(retriedMainEvidence ? { retriedMainEvidence } : {}),
    ...(wantFileCounts ? { fileCounts: mainFileCounts } : {}),
    ...(wantFileCounts && soloFailed.size > 0 ? { confirmedFailed: [...soloFailed].sort().slice(0, 200) } : {}),
    ...(firstPartSummary ? { firstPart: firstPartSummary } : {}),
    ...(input.kind !== 'main' ? { observation: detail } : {}),
    ...(borrowedResult ? { borrowed: borrowedResult } : {}),
  });

  // ── helpers (closures over the run) ──

  /**
   * Class each failed file of a PR verify (spec local-verify-import-related-rerun.md "Rule
   * proposed"), in this order: unavailable (no green `main` record, no isolation input,
   * unreadable diff, no import scan) and edited (the PR changed the test file) are ineligible, as
   * before; a file whose import graph reaches a changed file is ineligible too, UNLESS the
   * import-related rule is on and every one of its failed tests is on main's list
   * (`importRelatedEligibility`): then it is returned in `importRelated` with its evidence and
   * needs three passes. Everything else is plain (one solo run). A file re-run-passed on the last
   * green `main` gets no exemption from the import check. With the switch off, or no list, the
   * second set is empty and the first is the old result exactly. A `main` verify uses the plain
   * rule (nothing is ineligible).
   */
  async function ineligibleFor(failed: readonly string[], report: ParsedLaneReport): Promise<{ ineligible: Set<string>; importRelated: Map<string, FlakyOnMainTest[]> }> {
    const importRelated = new Map<string, FlakyOnMainTest[]>();
    if (input.kind === 'main') return { ineligible: new Set(), importRelated };
    const iso = input.isolation;
    if (!iso || !iso.allowed || changedForIsolation === null) return { ineligible: new Set(failed), importRelated };
    const out = new Set<string>();
    const notClean = new Set(iso.notCleanOnGreenMain);
    const ruleOn = iso.importRelatedRerun === true;
    const listed = new Map((ruleOn && Array.isArray(iso.flakyOnMain) ? iso.flakyOnMain : []).filter((e) => e && typeof e.file === 'string').map((e) => [e.file, e]));
    const refused: ImportRelatedRefusal[] = [];
    const oneMoreTry = (f: string): boolean => {
      if (!oneRetry) return false;
      const why = oneRetryRefusal(f, report.files.get(f), [...failedCases.values()].reduce((a, b) => a + b, 0), oneRetryRows(), seams.now());
      if (why === null) oneRetryFiles.add(f);
      else noteOneRetry(f, report.files.get(f), null, why);
      return why === null;
    };
    for (const f of failed) {
      if (changedForIsolation.has(f)) { out.add(f); continue; }
      if (notClean.has(f)) seams.log({ event: 'isolation-rerun-flaky-on-main', file: f });
      if (!seams.importGraph) { out.add(f); continue; } // no import scan available ⇒ cannot rule a change out
      let graph: string[];
      try { graph = seams.importGraph([path.join(p.runDir, f)]); } catch (e) {
        // An import scan that throws (unreadable file, parse diagnostics, a computed import target,
        // no compiler) cannot rule the change out: the file gets no re-run. It used to read as an
        // empty graph, which made the file "plain" (unrelated) and re-runnable.
        seams.log({ event: 'import-scan-failed', file: f, error: String((e as Error)?.message ?? e).slice(0, 300) });
        out.add(f);
        continue;
      }
      const rel = graph.map((g) => path.relative(p.runDir, g).split(path.sep).join('/'));
      if (!rel.some((g) => changedForIsolation!.has(g))) {
        // No import edge reaches the change. A test (or a helper it imports) that runs the built
        // output, a runnable entry, a spawned process, or names a changed file can still run the
        // change: it is treated as import-related, never as plain (runtimeImportGraph.ts).
        if (!seams.runtimeReach) { out.add(f); continue; } // no runtime-reach check ⇒ cannot rule a change out
        let reach: { file: string; reason: OpaqueReach } | null;
        try { reach = seams.runtimeReach(p.runDir, rel, changedForIsolation); } catch (e) {
          seams.log({ event: 'import-scan-failed', file: f, error: String((e as Error)?.message ?? e).slice(0, 300) });
          out.add(f);
          continue;
        }
        if (!reach) continue; // plain
        seams.log({ event: 'isolation-runtime-reach', file: f, via: reach.file, reason: reach.reason });
      }
      if (!ruleOn) { if (!oneMoreTry(f)) out.add(f); continue; }
      const verdict = importRelatedEligibility(report.files.get(f), listed.get(f));
      if (verdict.eligible) { importRelated.set(f, verdict.evidence); continue; }
      // The reviewed list is the second source: every failed test must match an owned, unexpired
      // entry by full name and first error line, and the change must edit no subject file.
      const byList = flakyListEligibility(f, report.files.get(f), flakyList, changedForIsolation, IMPORT_RELATED_RERUN.recordNames);
      if (byList.eligible) {
        importRelated.set(f, byList.evidence);
        listRescue.set(f, byList.entries);
        seams.log({ event: 'flaky-list-eligible', file: f, tests: byList.entries.map((e) => e.test).slice(0, 20) });
        continue;
      }
      if (oneMoreTry(f)) continue;
      if (byList.reason !== 'noListEntry' || byList.test !== undefined) seams.log({ event: 'flaky-list-refused', file: f, reason: byList.reason, ...(byList.test !== undefined ? { test: byList.test } : {}) });
      out.add(f);
      refused.push({ file: f, reason: verdict.reason, ...(verdict.test !== undefined ? { test: verdict.test } : {}), ...(verdict.namesCut ? { namesCut: true as const } : {}) });
    }
    if (out.size) {
      const kind = (r: string) => refused.filter((x) => x.reason === r).slice(0, 10);
      seams.log({
        event: 'isolation-rerun-ineligible', files: [...out].slice(0, 10),
        ...(ruleOn ? {
          noMainEvidence: kind('noMainEvidence'), noMainEvidenceForTest: kind('noMainEvidenceForTest'),
          refused: refused.filter((x) => x.reason !== 'noMainEvidence' && x.reason !== 'noMainEvidenceForTest').slice(0, 10),
        } : {}),
      });
    }
    importRelatedRefusals.push(...refused);
    return { ineligible: out, importRelated };
  }

  /* @self-action-controller: local-verify-flake-rerun */
  /**
   * Re-run each failed file alone with the lane's own config, env and flags: once, or three
   * times in a row for a file in `threePass` (import-related, every failed test shown flaky on
   * `main`). A file that passes replaces its counts in the lane report and is recorded as flaky;
   * one that fails keeps the lane run's counts and both messages. A three-pass file is cleared
   * only when all three runs pass AND each reports every lane-failed test `passed` by full name
   * AND skips exactly as many tests as the lane run did (`skipped-count-changed` otherwise);
   * its first run that does not pass ends the sequence. Once a file in this lane has failed
   * finally the lane cannot clear: a three-pass file after it gets ONE detail-only run, whose
   * pass is written into the failure detail and nowhere else. Each run computes its own
   * deadline (what is left of the lane's, or of the total), gets a fresh TMPDIR and TMUX_TMPDIR
   * and writes its own report files. A run that would start past the lane deadline, or hits it,
   * counts as failing (never an infrastructure error: the lane itself finished in time).
   * Returns true when every file was cleared.
   */
  async function isolationRerun(
    lane: LaneName, config: string, files: readonly string[], report: ParsedLaneReport, env: NodeJS.ProcessEnv, laneDeadlineAt: number,
    signal?: AbortSignal, threePass: ReadonlyMap<string, readonly FlakyOnMainTest[]> = new Map(),
    /** Report-file prefix: the lane, or `<lane>-first` for a first part's re-runs (so the two never share a file). */
    namePrefix: string = lane,
    namedSelection: ReadonlyMap<string, readonly string[]> | null = null,
  ): Promise<boolean> {
    let all = true;
    const L = IMPORT_RELATED_RERUN;
    for (let k = 0; k < files.length; k++) {
      const file = files[k];
      const first = report.files.get(file)!;
      firstMessages.set(file, first.message ?? '');
      const evidence = threePass.get(file);
      const ir = evidence !== undefined;
      // The lane already holds a final failure: this file cannot clear it. One run, for the detail only.
      const detailOnly = ir && !all;
      if (detailOnly) noteNotAttempted(lane, [file], 'lane-already-failed');
      const named = first.failedTests ?? [];
      const failedNames = named.map((x) => x.name);
      const selectedNames = ir ? undefined : namedSelection?.get(file);
      const confirmFile = !!selectedNames && first.passed + first.failed + first.skipped + first.todo > 1;
      const runs = ir && !detailOnly ? LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses : confirmFile ? 2 : 1;
      const label = (n: number) => (detailOnly ? 'solo run 1 of 1 (detail only, the lane had already failed): ' : `solo run ${n} of ${runs}: `);
      let cleared = true;
      let last: FileCounts | undefined;
      let stillPassed: string[] = failedNames;
      const soloSeconds: number[] = [];
      // The trial's 60 seconds hold for the whole repeat of a file, and its line is written after the last pass.
      const one = oneRetryFiles.has(file);
      const oneFrom = seams.now();
      let oneResult = 'passed';
      for (let n = 1; n <= runs; n++) {
        const filterNames = n === 1 ? selectedNames : undefined;
        const irLog = ir ? { importRelated: true, run: n, of: runs, detailOnly } : {};
        const oneLeft = one ? oneFrom + ONE_RETRY_MS - seams.now() : Infinity;
        const ms = Math.min(laneDeadlineAt - seams.now(), remaining(), oneLeft);
        if (ms <= 0) {
          oneResult = oneLeft <= 0 ? 'over 60 seconds' : 'no time left in the lane';
          rerunMessages.set(file, ir ? `${label(n)}not finished inside the lane deadline` : 'isolation re-run not started: lane budget spent');
          if (n === 1) noteNotAttempted(lane, [file], 'deadline');
          seams.log({ event: 'isolation-rerun', lane, file, outcome: ir ? 'deadline' : 'no-budget', ...irLog, ...(ir ? { seconds: 0 } : {}) });
          cleared = false;
          break;
        }
        const out = path.join(p.reportsDir, `${namePrefix}-rerun-${k}-${n}.json`);
        const errs = path.join(p.reportsDir, `${namePrefix}-rerun-${k}-${n}.errors.json`);
        rawReportFiles.push(out, errs);
        causeFiles.push(`${errs}${FILE_CAUSES_SUFFIX}`);
        // A fresh TMPDIR and TMUX_TMPDIR for each re-run (nothing from the lane run, or an earlier solo run, leaks in).
        const rTmp = seams.fs.mkdtemp('lv-tmp-');
        const rTmux = seams.fs.mkdtemp('lv-tmux-');
        tempDirs.push(rTmp, rTmux);
        const rEnv: NodeJS.ProcessEnv = { ...env, TMPDIR: rTmp, TMUX_TMPDIR: rTmux, ...(reporter ? { LOCAL_VERIFY_UNHANDLED_ERRORS_FILE: errs } : {}) };
        const t0 = seams.now();
        const r = await seams.exec(
          path.join(binDir, 'vitest'),
          ['run', '--config', config, '--allowOnly=false', '--reporter=json', ...(reporter ? [`--reporter=${reporter}`] : []), `--outputFile=${out}`,
            ...(filterNames ? [`--testNamePattern=${namedFlakeRetryPattern(filterNames)}`] : []), file],
          { cwd: p.runDir, env: rEnv, deadlineMs: ms, onPid: (pid) => { ourPids.add(pid); }, ...(signal ? { signal } : {}) },
        );
        if (r.aborted || r.deadlineKilled) collectEvidence(() => { interruptedReruns.add(file); });
        if (r.aborted) {
          // The run already failed in another lane: the re-run's answer no longer matters.
          rerunMessages.set(file, 'isolation re-run stopped: another lane had already failed');
          rerunCutOff.add(file);
          oneResult = 'stopped';
          if (n === 1) noteNotAttempted(lane, [file], 'stopped');
          seams.log({ event: 'isolation-rerun', lane, file, outcome: 'stopped', ...irLog });
          cleared = false;
          break;
        }
        let again: ParsedLaneReport | null = null;
        const text = r.deadlineKilled ? null : seams.fs.readFile(out);
        if (text != null) { try { again = parseVitestJson(text, p.runDir, { solo: true, namedRetry: !!selectedNames }); } catch { again = null; } }
        // Diagnostic trust only: the re-run's file is kept in its summary only when the inventory
        // assigned it to this lane (a first report can name an extra failed path; that never makes it trusted).
        if (again) { captureFailures(lane, again); noteReport(out, again, (expectedFiles[lane] ?? []).includes(file) ? [file] : []); }
        const c = again?.files.get(file);
        const rerunErrors = r.deadlineKilled ? null : seams.fs.readFile(errs);
        const rerunUnhandled = r.deadlineKilled ? null : readUnhandledErrors(rerunErrors, !!selectedNames);
        // A re-run that exited badly with no failing test to explain it keeps its output tail.
        if ((r.status !== 0 || r.signal || r.deadlineKilled) && ![...(again?.files.values() ?? [])].some(counts => counts.failed > 0)) {
          captureProcessExit(`${namePrefix}-rerun-${k}-${n}`, r, rerunErrors);
        }
        // The pass rule every solo run has always had: nothing failed, something passed, exit 0, no unhandled error.
        const ranClean = !!c && c.failed === 0 && c.passed > 0 && r.status === 0 && rerunUnhandled === 0;
        // By name: which of the lane-failed tests this run reported `passed`. A three-pass run needs all of them.
        const byName = passedByName(failedNames, c?.passedTests ?? []);
        // A three-pass run must also skip exactly as many tests as the lane run did. A failed nested
        // hook (a beforeAll inside a describe) is reported only as its tests being SKIPPED, so a hook
        // that failed under load and passes alone shows up as a different skipped count: not a pass.
        const sameSkipped = !!c && c.skipped === first.skipped;
        const sameTestInventory = !!first.testSetHash && c?.testSetHash === first.testSetHash && c.fileLevelFailure === false;
        const confirmedFile = !!c && byName.notPassed.length === 0 && sameSkipped && c.todo === first.todo
          && c.passed === first.passed + first.failed && again?.files.size === 1
          && !!first.recoveredOutcomeHash && c.recoveredOutcomeHash === first.recoveredOutcomeHash;
        // A three-pass run also reproduces the lane run's test inventory and to-do count, with no signal.
        const passed = ranClean && (!one || !!selectedNames || (byName.notPassed.length === 0 && sameSkipped)) && (!ir || (byName.notPassed.length === 0 && sameSkipped && sameTestInventory && c!.todo === first.todo && !r.signal))
          && (!selectedNames || (!r.signal && c?.fileLevelFailure === false
            && (filterNames ? (confirmFile || sameTestInventory) && namedFlakeRetryPassed(again, file, filterNames) : sameTestInventory && confirmedFile)));
        const seconds = Math.round((seams.now() - t0) / 1000);
        const outcome = passed ? 'passed' : r.deadlineKilled ? 'deadline' : !ranClean ? 'failed' : byName.notPassed.length > 0 ? 'failed-test-not-passed'
          : !sameSkipped ? 'skipped-count-changed' : 'inventory-changed';
        seams.log({ event: 'isolation-rerun', lane, file, outcome, ...irLog, ...(ir ? { seconds } : {}) });
        oneResult = outcome === 'deadline' && ms === oneLeft ? 'over 60 seconds' : outcome;
        if (!passed) {
          cleared = false;
          // Ran alone to its end and failed again: a confirmed local failure (the helper comparison reads it).
          if (!r.deadlineKilled) soloFailed.add(file);
          if (!ir) {
            rerunMessages.set(file, r.deadlineKilled ? 'isolation re-run hit the lane deadline' : (c?.message || `isolation re-run exit ${r.status ?? r.signal}`));
          } else if (r.deadlineKilled) {
            rerunMessages.set(file, `${label(n)}not finished inside the lane deadline`);
          } else if (ranClean && byName.notPassed.length === 0 && !sameSkipped) {
            rerunMessages.set(file, `${label(n)}skipped-count-changed: ${first.skipped} skipped in the lane run, ${c!.skipped} in the solo run`);
          } else if (ranClean && byName.notPassed.length === 0) {
            rerunMessages.set(file, `${label(n)}inventory-changed: the solo run's test set or to-do count differs from the lane run`);
          } else if (ranClean) {
            const miss = byName.notPassed[0];
            const was = c!.notPassedTests?.find((x) => x.name === miss)?.status ?? ((c!.passedTests ?? []).includes(miss) ? 'passed fewer times than it failed' : 'missing');
            rerunMessages.set(file, `${label(n)}failed-test-not-passed: "${miss}" was ${was} in the solo run`);
          } else {
            // The END of the failure is where the assertion is: bounded keeping it, the cut disclosed, the prefix added after.
            const f0 = c?.failedTests?.[0];
            const whole = f0 ? `${f0.name}: ${f0.full}` : (c?.message || `isolation re-run exit ${r.status ?? r.signal}`);
            rerunMessages.set(file, `${label(n)}${boundedTail(whole, L.rerunMessageChars)}`);
          }
          break;
        }
        last = c;
        soloSeconds.push(seconds);
        stillPassed = stillPassed.filter((x) => byName.passed.includes(x));
      }
      noteOneRetry(file, first, Math.round((seams.now() - oneFrom) / 1000), oneResult);
      if (!cleared) { all = false; continue; }
      if (detailOnly) {
        // Never a flaky record, never a clear: the file stays failed and only its detail says it passed alone.
        rerunMessages.set(file, `${label(1)}passed`);
        continue;
      }
      report.files.set(file, selectedNames ? clearNamedFlakeFailures(first) : { ...withoutNames(last!), message: '' });
      const recordNames = failedNames.slice(0, L.recordNames);
      const entry: FlakyRetry = {
        file, lane, firstMessage: (first.message ?? '').slice(0, 400),
        ...(selectedNames ? { namedRetry: true as const } : {}),
        // Shared name fields, written whatever the switch says (they are what `main` evidence is made of).
        ...(first.failedTests !== undefined ? {
          failedTests: recordNames, failedTestsTotal: first.failed,
          soloPassedByName: stillPassed.filter((x) => recordNames.includes(x)).slice(0, recordNames.length),
        } : {}),
        ...(typeof first.testSetHash === 'string' ? { testSetHash: first.testSetHash } : {}),
        ...(ir ? {
          importRelated: true as const, soloPasses: 3 as const, soloSeconds,
          evidence: named.map((x, i) => ({
            test: x.name, mainAt: evidence![i].at, mainLine: evidence![i].line, prLine: x.line,
            ...(evidence![i].lineCut ? { mainLineCut: true as const } : {}), ...(x.lineCut ? { prLineCut: true as const } : {}),
            mainRunLog: evidence![i].runLog,
          })),
          ...(listRescue.has(file) ? { flakyList: listRescue.get(file)!.map((e) => ({ test: e.test, owner: e.owner, added: e.added, expires: e.expires })) } : {}),
        } : {}),
      };
      flakyRetried.push(entry);
      // The pointer to the full output: one event per named failed test of the entry, whole (bounded keeping the end).
      for (const x of named.slice(0, L.recordNames)) seams.log({ event: 'failure-full', lane, file, test: x.name, message: x.full });
      // A failure with no named test (a test or hook timeout, a file-level error) leaves no failure-full line, and a
      // green run keeps no failure evidence: record its first message so a retried green can still be attributed.
      // Record-only: no outcome, budget or re-run decision reads it.
      if (named.length === 0 && first.message) seams.log({ event: 'failure-first-message', lane, file, message: boundedTail(first.message, L.rerunMessageChars) });
      if (input.kind === 'main') flakyTestLines[file] = named.slice(0, L.recordNames).map((x) => ({ test: x.name, line: x.line, ...(x.lineCut ? { lineCut: true as const } : {}) }));
    }
    return all;
  }

  /** A live foreign full suite before the lanes start re-queues the run (never an attempt). */
  async function singleFlight(lane: LaneName): Promise<void> {
    const holders = seams.foreignSuiteHolders(ourPids);
    if (holders.length === 0) return;
    const o = { at: seams.now(), beforeLane: lane, holders: holders.map((h) => h.pid) };
    overlaps.push(o);
    seams.log({ event: 'overlap', ...o });
    throw new Requeue('foreign-suite-at-start');
  }

  /** The measurement may use only the time still available to the run. */
  function measurementDeadline(stepMs: number): number | null {
    const ms = Math.min(stepMs, remaining());
    return ms >= 5_000 ? ms : null;
  }

  async function evaluateUniverse(treeDir: string, env: NodeJS.ProcessEnv): Promise<EvalResult> {
    const evalMs = measurementDeadline(60_000);
    if (evalMs === null) return { ok: false, reason: 'out of run time', retryable: false };
    const viteNode = path.join(treeDir, 'node_modules', 'vite-node', 'vite-node.mjs');
    if (!seams.fs.exists(viteNode)) return { ok: false, reason: 'vite-node is not installed in the tree', retryable: false };
    const scriptDir = seams.fs.mkdtemp('lv-universe-');
    tempDirs.push(scriptDir);
    const script = path.join(scriptDir, 'universe.mts');
    seams.fs.writeFile(script, universeScript(treeDir));
    const r = await seams.exec(process.execPath, [viteNode, script], {
      cwd: treeDir, env, deadlineMs: evalMs, onPid: (pid) => ourPids.add(pid),
    });
    if (r.deadlineKilled) return { ok: false, reason: 'timeout', retryable: true };
    if (r.status !== 0) return { ok: false, reason: `exit ${r.status ?? r.signal}: ${String(r.stderr).slice(-200)}`, retryable: true };
    const keys = parseUniverseOutput(r.stdout);
    return keys ? { ok: true, keys } : { ok: false, reason: 'unparseable output', retryable: true };
  }

  /**
   * Main first, then the change, in the run's own folder: one checkout and one install instead of two.
   * Main is measured before any command of the change runs, as with a folder of its own. Only when
   * both install the same packages. False: the folder is gone and the caller goes the longer way.
   */
  async function measureBaseInRunDir(): Promise<boolean> {
    let reason = 'packages-differ';
    try {
      const same = await git(['diff', '--quiet', changeBase, mergeCommit, '--', ...INSTALL_INPUTS], 'install-inputs');
      if (same.status === 0) {
        reason = 'worktree-add';
        if (seams.fs.exists(p.runDir)) await removeWorktree(seams, p, p.runDir);
        worktreeCreated = true; // Cleaned up even if the add fails partway through.
        await gitOk(['worktree', 'add', '--detach', p.runDir, changeBase], 'worktree-add');
        reason = 'npm-ci';
        const ci = await exec('npm', ['ci', '--no-audit', '--no-fund'], 'npm-ci', budget(d.npmCiMs), installEnv(seams, p.runDir, runEnv));
        if (ci.status === 0) {
          mainMeasurement = await withOneRetry(() => evaluateUniverse(p.runDir, runEnv), 'main', seams.log);
          reason = 'checkout';
          const gitDir = worktreeGitDir(seams, p);
          if (gitDir) {
            await gitOk(['checkout', '--quiet', '--detach', mergeCommit], 'checkout', { gitDir, workTree: p.runDir });
            seams.log({ event: 'base-folder', way: 'shared' });
            return true;
          }
        }
      }
    } catch (e) {
      if (e instanceof RunError && e.step === 'deadline:total') throw e;
      reason += `: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200);
    }
    seams.log({ event: 'base-folder', way: 'separate', reason });
    if (seams.fs.exists(p.runDir)) await removeWorktree(seams, p, p.runDir);
    worktreeCreated = false;
    return false;
  }

  async function measureTrustedBase(): Promise<EvalResult> {
    const failed = (reason: string): EvalResult => ({ ok: false, reason, retryable: false });
    try {
      const checkoutMs = measurementDeadline(d.gitStepMs);
      if (checkoutMs === null) return failed('out of run time');
      const mainDir = path.join(p.runsDir, crypto.randomBytes(6).toString('hex'));
      if (seams.fs.exists(mainDir)) return failed('base worktree path already exists');
      measurementWorktree = mainDir; // Clean up even if the guarded add fails partway through.
      const checkout = await seams.git(['worktree', 'add', '--detach', mainDir, changeBase], {
        cwd: p.verifyRoot, operation: 'switched-off-base-worktree', timeoutMs: checkoutMs, gitDir: p.bare,
      });
      if (checkout.status !== 0) return failed('worktree checkout of main failed');

      const installMs = measurementDeadline(d.npmCiMs);
      if (installMs === null) return failed('out of run time');
      const mainBin = path.join(mainDir, 'node_modules', '.bin');
      const mainEnv: NodeJS.ProcessEnv = {
        ...runEnv, HUSKY: '0', PATH: [mainBin, input.baseEnv.PATH ?? ''].filter(Boolean).join(path.delimiter),
      };
      const install = await seams.exec('npm', ['ci', '--no-audit', '--no-fund'], {
        cwd: mainDir, env: installEnv(seams, mainDir, mainEnv), deadlineMs: installMs, onPid: (pid) => ourPids.add(pid),
      });
      if (install.status !== 0) return failed(install.deadlineKilled ? 'main install timed out' : 'main install failed');
      return await withOneRetry(() => evaluateUniverse(mainDir, mainEnv), 'main', seams.log);
    } catch (e) {
      return failed(e instanceof Error ? e.message.slice(0, 200) : 'base measurement failed');
    } finally {
      if (measurementWorktree) await cleanMeasurementWorktree();
    }
  }

  async function cleanMeasurementWorktree(): Promise<void> {
    if (!measurementWorktree) return;
    try {
      await removeWorktree(seams, p, measurementWorktree);
      measurementWorktree = null;
    } catch (e) {
      // Keep the path for a second cleanup attempt after the verifier reaps leftovers.
      seams.log({ event: 'switched-off-base-cleanup-failed', detail: e instanceof Error ? e.message : String(e) });
    }
  }

  async function classify(): Promise<Flags> {
    const out: Flags = { harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false };
    let rows: Array<{ status: string; path: string }> | null = null;
    try {
      if (!train && input.stackReviewBaseSha) {
        // Stacked start: main→dependent head is the whole union only when the dependent contains the pinned base head.
        const inHead = await git(['merge-base', '--is-ancestor', input.baseSha, input.headSha], 'merge-base');
        if (inHead.status !== 0) throw new Error('stacked base head is not in the dependent head');
      }
      const mb = train ? changeBase : (await gitOk(['merge-base', input.stackReviewBaseSha ?? input.baseSha, input.headSha], 'merge-base')).trim();
      const diff = await gitOk(['diff', '--name-status', '--no-renames', mb, changeHead], 'diff');
      rows = parseNameStatus(diff);
      // Quoted Git paths cannot be classified by the plain path matcher.
      if (train && (rows.some(r => r.path.startsWith('"') || r.path.includes('\uFFFD'))
        || rows.map(r => r.status + '\t' + r.path + '\n').join('') !== diff)) throw new Error('ambiguous train path');
      const show = async (rev: string, file: string): Promise<string | null> => {
        const r = await git(['show', `${rev}:${file}`], 'show');
        if (r.status !== 0) throw new Error(`show ${rev}:${file} failed`);
        return r.stdout;
      };
      const pair = async (file: string, status: string) => ({
        base: status === 'A' ? null : await show(mb, file),
        head: status === 'D' ? null : await show(changeHead, file),
      });
      const changedPaths = rows.map((r) => r.path);
      if (train) changedForIsolation = new Set(changedPaths);
      const pj = rows.find((r) => r.path === 'package.json');
      const pl = rows.find((r) => r.path === 'package-lock.json');
      const verdict = classifyHarness({
        changedPaths,
        packageJson: pj ? await pair(pj.path, pj.status) : { base: null, head: await show(changeHead, 'package.json').catch(() => null) },
        packageLock: pl ? await pair(pl.path, pl.status) : undefined,
        extraGlobs: input.extraHarnessGlobs,
      });
      out.harnessChanging = verdict.harnessChanging;
      out.protectedPath = isProtectedPath(changedPaths, input.protectedList);
      const tests: ChangedTestFile[] = [];
      for (const r of rows) {
        if (!r.path.endsWith('.test.ts')) continue;
        const t = await pair(r.path, r.status);
        tests.push({ path: r.path, base: t.base, head: t.head });
      }
      // The ratchet cannot be measured without the parser. That is not a harness
      // change: the record says what it could not rule out (skips added, tests
      // removed), and the changed test files are the paths a review must cover.
      let ratchetPaths: string[];
      try {
        // Train classification precedes both installs. Only the verifier may supply its parser.
        const parser = train ? loadTrainParser().parser : (seams.typescript ? seams.typescript() : loadTypescript([p.runDir]));
        const ratchet = evaluateSkipRatchet(tests, parser);
        out.skipsAdded = ratchet.skipsAdded;
        out.testsRemoved = ratchet.testsRemoved;
        ratchetPaths = ratchet.perFile.map((f) => f.path);
      } catch (e) {
        ratchetPaths = tests.map((t) => t.path).filter((f) => isInventoried(f));
        // Always logged (the 2026-10-23 misclassification went unseen for lack of a signal); flagged only when it matters.
        seams.log({ event: 'skip-ratchet-failure', inventoriedChanged: ratchetPaths.length, detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
        if (ratchetPaths.length > 0) {
          out.skipsAdded = true;
          out.testsRemoved = true;
        }
      }
      if (out.harnessChanging || out.protectedPath || out.skipsAdded || out.testsRemoved) {
        // The paths that flagged the record; an independent second-pass review must cover them all.
        const harnessPaths = out.harnessChanging ? harnessReasonPaths(verdict.reasons) : [];
        const flaggedPaths = harnessPaths === null ? null : [...new Set([
          ...harnessPaths,
          ...protectedPathMatches(changedPaths, input.protectedList),
          ...(out.skipsAdded || out.testsRemoved ? ratchetPaths : []),
        ])].sort();
        const review = await findIndependentReview(rows, flaggedPaths, show, mb);
        if (review) out.independentReview = review;
      }
    } catch (e) {
      // Any read failure classifies the PR as harness-changing (routes it to the operator).
      seams.log({ event: 'classify-read-failure', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
      out.harnessChanging = true;
      if (rows) out.protectedPath = isProtectedPath(rows.map((r) => r.path), input.protectedList);
      else out.protectedPath = true;
    }
    return out;
  }

  /**
   * An instar-dev trace this PR added or changed, read from the head's tree (so
   * nothing committed after the head counts), whose second pass concurred and
   * whose coveredFiles include every flagged path. One judge, shared with the
   * pre-commit gate (scripts/lib/instar-dev-trace.mjs).
   *
   * Bound to the head (replaces the head-binding the operator approval had, i.e.
   * dismiss-stale-reviews-on-push): no flagged path may have changed after the
   * trace's last commit — `git log <traceLast>..<head> -- <flagged>` must be empty,
   * so the last commit touching any flagged path is the trace's commit or an
   * ancestor of it. A later push that edits a flagged file needs a new review.
   */
  async function findIndependentReview(
    rows: Array<{ status: string; path: string }>,
    flaggedPaths: string[] | null,
    show: (rev: string, file: string) => Promise<string | null>,
    mergeBase: string,
  ): Promise<{ trace: string; concurred: true } | null> {
    const problems: string[] = [];
    for (const r of rows) {
      if (r.status === 'D' || !isTracePath(r.path)) continue;
      let trace: unknown = null;
      try { trace = JSON.parse((await show(input.headSha, r.path)) ?? ''); } catch { /* @silent-fallback-ok: an unreadable trace counts as no review; the absence is logged below */ trace = null; }
      const artifactPath = trace && typeof trace === 'object' ? (trace as { artifactPath?: unknown }).artifactPath : undefined;
      if (train) {
        // Reuse only a review attributable entirely to the child. Require that
        // child to include main and that the parent contributes nothing to the
        // flagged paths, trace or artifact. Compare blob identities and modes.
        if (!flaggedPaths?.length || typeof artifactPath !== 'string' || !artifactPath) continue;
        const paths = [...flaggedPaths, r.path, artifactPath];
        if (paths.some(p => !/^[a-zA-Z0-9._/-]+$/.test(p) || p.startsWith('/') || p.split('/').includes('..'))
          || !flaggedPaths.every(p => rows.some(row => row.path === p))) continue;
        const unchanged = async (a: string, b: string) => (await git([
          'diff', '--quiet', '--no-ext-diff', '--no-textconv', '--ignore-submodules=none', a, b, '--',
          ...paths.map(p => ':(literal)' + p),
        ], 'review-binding')).status === 0;
        if ((await git(['merge-base', '--is-ancestor', train.mainSha, input.headSha], 'review-binding')).status !== 0
          || !await unchanged(train.mainSha, train.prefix.at(-2)!.commit)
          || !await unchanged(input.headSha, changeHead)) continue;
      }
      const artifactText = typeof artifactPath === 'string' && artifactPath
        ? await show(input.headSha, artifactPath).catch(() => null)
        : null;
      const problem = independentReviewProblem({ trace, flaggedPaths, artifactText }) ?? await staleAfterTrace(r.path, flaggedPaths ?? [], mergeBase);
      if (problem === null) return { trace: r.path, concurred: true };
      problems.push(`${r.path}: ${problem}`);
    }
    seams.log({ event: 'independent-review-absent', flaggedPaths: flaggedPaths ?? 'unknown', problems: problems.slice(0, 10) });
    return null;
  }

  /** null when no flagged path changed after the trace's last commit; otherwise the reason. */
  async function staleAfterTrace(tracePath: string, flaggedPaths: string[], mergeBase: string): Promise<string | null> {
    const t = await git(['log', '-1', '--format=%H', `${mergeBase}..${input.headSha}`, '--', tracePath], 'review-binding');
    const traceLast = t.status === 0 ? t.stdout.trim() : '';
    if (!isValidSha(traceLast)) return 'trace-commit-unreadable';
    const later = await git(['log', '--format=%H', `${traceLast}..${input.headSha}`, '--', ...flaggedPaths], 'review-binding');
    if (later.status !== 0) return 'review-binding-unreadable';
    const after = later.stdout.split('\n').map((x) => x.trim()).filter(Boolean);
    return after.length ? `flagged-changed-after-trace:${after[0].slice(0, 12)}` : null;
  }

  async function cleanup(failed: boolean): Promise<string | null> {
    await endLeftovers();
    return removeFolders(failed);
  }

  async function endLeftovers(): Promise<void> {
    runLoadSample.finish();
    // First, end whatever the run's tests left running (a detached tmux server, a stopped
    // helper): every lane is over, so a process still pointing into this run's own folders
    // is a leftover. Before the folders go, so nothing still holds them open.
    if (seams.reapLeftovers) {
      try {
        const paths = measurementWorktree ? [...tempDirs, measurementWorktree] : tempDirs;
        const r = await seams.reapLeftovers(runLeftoverPrefixes(p.runDir, paths), { startedBeforeMs: seams.now() });
        if (r.matched > 0) seams.log({ event: 'leftovers-reaped', where: 'run-end', matched: r.matched, killed: r.killed, sample: r.sample });
      } catch (e) {
        seams.log({ event: 'leftovers-reap-failed', where: 'run-end', detail: e instanceof Error ? e.message : String(e) }); // @silent-fallback-ok: logged; the folders go all the same
      }
    }
  }

  async function removeFolders(failed: boolean): Promise<string | null> {
    let kept: string | null = null;
    if (failed && unitTranscripts.length > 0 && seams.keepUnitTranscripts) {
      try {
        const transcriptPath = await seams.keepUnitTranscripts({
          headSha: input.headSha, startedAtMs, transcripts: unitTranscripts,
        });
        seams.log({ event: 'unit-transcript-kept', path: transcriptPath });
      } catch {
        seams.log({ event: 'unit-transcript-write-failed' });
      }
    }
    // A root that is no longer this attempt's (swapped, moved, a symlink) gets nothing written,
    // kept or removed under it, and its path is never reported as kept.
    // The checkout itself is checked too: a runs/<sha> replaced by a link elsewhere is never kept.
    const rootStillOurs = !attempt || (mayRemove(attempt.root) && mayRemove(p.runDir));
    // The folders of a run do not depend on each other: they go at the same time. The checkout is
    // deleted directly first, because `git worktree remove` reads the whole tree before it deletes
    // and blocks this process meanwhile; it then only drops its own entry, or removes what is left.
    const removals: Promise<void>[] = [];
    const cleanupFailed = (e: unknown) => seams.log({ event: 'cleanup-failed', detail: e instanceof Error ? e.message : String(e) });
    try {
      if (worktreeCreated && rootStillOurs) {
        if (failed) {
          kept = p.runDir;
          // Processes have stopped. Replace only this diagnostic, never follow a
          // pre-existing symlink, and never let a diagnostic failure change the verdict.
          const evidencePath = path.join(p.runDir, FAILURE_EVIDENCE_FILE);
          try {
            await seams.fs.removeTree(evidencePath);
            const evidence = failureEvidence.serialize();
            seams.fs.writeFile(evidencePath, evidence, { mode: 0o600, flag: 'wx' });
            seams.log({ event: 'failure-evidence-kept', path: evidencePath, bytes: Buffer.byteLength(evidence) });
          } catch {
            seams.log({ event: 'failure-evidence-write-failed', path: evidencePath });
          }
          try {
            const held = failureEvidence.reportSummaries();
            const raw = await keepRawReports(seams.fs, p.runDir, rawReportFiles, held.summaries, causeFiles);
            seams.log({ event: 'raw-reports-kept', path: raw.dir, files: raw.kept, bytes: raw.bytes, ...(raw.summarized > 0 ? { summarized: raw.summarized } : {}), ...(raw.causesKept > 0 ? { causesKept: raw.causesKept } : {}), ...(held.dropped > 0 ? { summariesDropped: held.dropped } : {}), ...(raw.skipped.length > 0 ? { skipped: raw.skipped } : {}) });
          } catch (e) {
            seams.log({ event: 'raw-reports-write-failed', detail: e instanceof Error ? e.message : String(e) });
          }
          if (mayRemove(p.keptListFile)) await keepFailed(seams, p);
        } else if (mayRemove(p.runDir)) {
          removals.push(seams.fs.removeTree(p.runDir).catch(cleanupFailed)
            .then(() => removeWorktree(seams, p, p.runDir)).catch(cleanupFailed));
        }
      }
    } catch (e) {
      cleanupFailed(e);
    }
    if (measurementWorktree) removals.push(cleanMeasurementWorktree());
    for (const dir of mayRemove(p.reportsDir) ? [...tempDirs, p.reportsDir] : tempDirs) {
      removals.push(seams.fs.removeTree(dir).catch(() => { /* @silent-fallback-ok: temp cleanup is best-effort; logged by the seam */ }));
    }
    await Promise.all(removals);
    // A finished attempt that kept nothing gives back its whole root (its own clone included).
    // The used-id marker beside it stays, so the id can never be claimed again. A failed attempt
    // keeps its root: the checkout, its failure evidence and raw reports stay for diagnosis.
    if (attempt && kept === null && mayRemove(attempt.root)) {
      await seams.fs.removeTree(attempt.root).catch((e) => { // @silent-fallback-ok: logged; the root stays and its id stays used
        seams.log({ event: 'attempt-root-remove-failed', attemptId: attempt.id, detail: e instanceof Error ? e.message : String(e) });
      });
    }
    return kept;
  }
}

function laneTotals(runs: readonly LaneRunInput[]): LaneTotals[] {
  // Totals for lanes that actually ran (a run stopped early records fewer lanes).
  if (runs.length === 0) return [];
  const ev = evaluateRun({ files: [], errors: [], byLane: { unit: [], integration: [], e2e: [] } }, runs);
  const ran = new Set(runs.map((r) => r.lane));
  return ev.lanes.filter((l) => ran.has(l.name));
}

/** A usable bare clone has HEAD, objects/ and refs/ (init is skipped only then). */
export function bareCloneLooksIntact(seams: OrchestratorSeams, bare: string): boolean {
  return ['HEAD', 'objects', 'refs'].every((x) => seams.fs.exists(path.join(bare, x)));
}

/**
 * The run worktree's admin dir, read from its `.git` file (`gitdir: <bare>/worktrees/<name>`);
 * null when unreadable or not under the bare clone's worktrees/ (the seam refuses anything else too).
 */
export function worktreeGitDir(seams: OrchestratorSeams, p: VerifyPaths): string | null {
  const text = seams.fs.readFile(path.join(p.runDir, '.git'));
  const m = text?.match(/^gitdir:\s*(.+)\s*$/m);
  if (!m) return null;
  const dir = path.resolve(p.runDir, m[1].trim());
  // The admin dir is `<bare>/worktrees/<name>`; git writes it realpath'd, so compare the shape
  // here and leave the scope check (realpath inside verifyRoot) to the SafeGitExecutor carve-out.
  return path.basename(path.dirname(dir)) === 'worktrees' && path.basename(path.dirname(path.dirname(dir))) === path.basename(p.bare)
    ? dir : null;
}

/** `worktree remove`, falling back to deleting the directory and `worktree prune`. */
export async function removeWorktree(seams: OrchestratorSeams, p: VerifyPaths, dir: string): Promise<void> {
  const r = await seams.git(['worktree', 'remove', dir], {
    cwd: p.verifyRoot, gitDir: p.bare, operation: 'local-verify:worktree-remove', timeoutMs: LOCAL_VERIFY_DEADLINES.gitStepMs,
  });
  if (r.status === 0 && !seams.fs.exists(dir)) return;
  await seams.fs.removeTree(dir);
  await seams.git(['worktree', 'prune'], {
    cwd: p.verifyRoot, gitDir: p.bare, operation: 'local-verify:worktree-prune', timeoutMs: LOCAL_VERIFY_DEADLINES.gitStepMs,
  });
}

/**
 * The kept failed-run list. `ok: false` when the file exists but cannot be parsed:
 * then nothing may be swept (any run could be a kept one) and the file is left as
 * it is for a person to repair (disk-steward §5).
 */
export function readKeptList(seams: OrchestratorSeams, p: VerifyPaths): { ok: true; list: string[] } | { ok: false } {
  const raw = seams.fs.readFile(p.keptListFile);
  if (raw === null) return seams.fs.exists(p.keptListFile) ? { ok: false } : { ok: true, list: [] };
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { ok: false };
    return { ok: true, list: parsed.filter((x): x is string => typeof x === 'string') };
  } catch {
    return { ok: false }; // @silent-fallback-ok — reported by the callers (sweep stops, keepFailed leaves the file)
  }
}

/**
 * Remove run checkouts under `runs/` that no run owns: not the current run, not a
 * kept failed run. Removal uses the same guarded fallback as normal run cleanup
 * when untracked test reports make `git worktree remove` refuse. Never throws:
 * a sweep problem must not fail a verify.
 */
export async function sweepOrphanVerifyRuns(seams: OrchestratorSeams, p: VerifyPaths): Promise<{ removed: string[]; kept: string[]; skipped?: string }> {
  const removed: string[] = [];
  const kept: string[] = [];
  await sweepOrphanTempDirs(seams);
  try {
    if (!seams.fs.list || !seams.fs.inUse) return { removed, kept, skipped: 'no-list-seam' };
    const kl = readKeptList(seams, p);
    if (!kl.ok) {
      seams.log({ event: 'orphan-sweep-skipped', detail: 'kept-failed.json unreadable; nothing swept until it parses again' });
      degradeKeptList(seams, p, 'the orphan sweep removes nothing until it parses again, so run checkouts cut short accumulate');
      return { removed, kept, skipped: 'kept-list-unreadable' };
    }
    const real = (x: string) => seams.fs.realpath?.(x) ?? null;
    const protectedPaths = new Set<string>();
    for (const k of [...kl.list, p.runDir]) {
      protectedPaths.add(path.resolve(k));
      const r = real(k);
      if (r) protectedPaths.add(r);
    }
    // Only checkouts the verifier itself made: its 12-hex run-id name AND
    // registered in its own clone. Anything else in runs/ (a hand-made copy,
    // an entry orphaned by a re-made clone) is left alone and listed.
    const listed = await seams.git(['worktree', 'list', '--porcelain'], {
      cwd: p.verifyRoot, gitDir: p.bare, operation: 'local-verify:worktree-list', timeoutMs: LOCAL_VERIFY_DEADLINES.gitStepMs,
    });
    if (listed.status !== 0) {
      seams.log({ event: 'orphan-sweep-skipped', detail: `git worktree list failed (${listed.status}); nothing swept this run`, stderr: listed.stderr.slice(0, 500) });
      return { removed, kept, skipped: 'worktree-list-failed' };
    }
    const registered = new Set<string>();
    for (const line of listed.stdout.split('\n')) {
      if (!line.startsWith('worktree ')) continue;
      const w = line.slice('worktree '.length).trim();
      registered.add(path.resolve(w));
      const r = real(w);
      if (r) registered.add(r);
    }
    const names = seams.fs.list(p.runsDir) ?? [];
    for (const name of names) {
      const dir = path.join(p.runsDir, name);
      const r = real(dir);
      if (protectedPaths.has(path.resolve(dir)) || (r && protectedPaths.has(r))) continue;
      if (!/^[0-9a-f]{12}$/.test(name) || !(registered.has(path.resolve(dir)) || (r && registered.has(r)))) { kept.push(dir); continue; }
      if (seams.fs.inUse(dir) !== false) { kept.push(dir); continue; }
      try { await removeWorktree(seams, p, dir); } catch { /* still present: listed as kept below */ }
      if (!seams.fs.exists(dir)) removed.push(dir);
      else kept.push(dir);
    }
    if (removed.length > 0) {
      await seams.git(['worktree', 'prune'], {
        cwd: p.verifyRoot, gitDir: p.bare, operation: 'local-verify:worktree-prune', timeoutMs: LOCAL_VERIFY_DEADLINES.gitStepMs,
      });
    }
    // Kept entries are listed with their size (disk-steward §5), so a person can see what
    // the sweep is leaving behind and how much it costs without a du of their own.
    const keptEntries = kept.slice(0, 20).map((dir) => ({ dir, bytes: seams.fs.treeSize?.(dir) ?? null }));
    seams.log({ event: 'orphan-sweep', removed: removed.length, kept: kept.length, keptEntries });
  } catch (e) {
    seams.log({ event: 'orphan-sweep-failed', detail: e instanceof Error ? e.message : String(e) });
  }
  return { removed, kept };
}

/**
 * A lane temp folder older than this is no live run's: a run ends (or is ended) within its
 * total active deadline, and the doubling covers slot waits that deadline does not count.
 */
export const ORPHAN_TMP_MIN_AGE_MS = 2 * LOCAL_VERIFY_DEADLINES.totalActiveMs;

/**
 * Remove `lv-tmp-*` folders directly in the run temp root that this agent's verifier made
 * (owner marker names it; the root is shared by every agent on the machine) and no live run
 * owns: older than ORPHAN_TMP_MIN_AGE_MS by modification time and used by no running process. A run cut by a
 * server restart never reaches its own cleanup, so its lane temp stayed behind (Studio,
 * 2026-12-10: 13 folders, 1.55 GiB). A folder named for its run (runTempName.ts) goes, at any age,
 * only once no process carries that run's token, read after the listing; age alone never removes it. Real directories only,
 * never through a symlink; removal goes through the same scoped seam as the run-end cleanup. Never throws.
 */
export async function sweepOrphanTempDirs(seams: OrchestratorSeams): Promise<{ removed: string[]; kept: string[] }> {
  const removed: string[] = [];
  const kept: string[] = [];
  try {
    const fsx = seams.fs;
    if (!fsx.tempRoot || !fsx.list || !fsx.dirMtimeMs || !fsx.inUse || !fsx.ownsTemp) return { removed, kept };
    const root = fsx.tempRoot();
    const now = seams.now();
    const names = fsx.list(root) ?? [];
    // Read after the list: a run that made a listed folder had started before this read.
    const runAlive = fsx.runsAlive && names.some((n) => RUN_TEMP_NAME.test(n)) ? fsx.runsAlive() : null;
    for (const name of names) {
      if (!/^lv-tmp-/.test(name)) continue;
      const dir = path.join(root, name);
      const mtime = fsx.dirMtimeMs(dir);
      // Another agent's folder (foreign or no marker) is not ours to judge: skipped, not counted.
      if (!fsx.ownsTemp(dir)) continue;
      // A folder named for its run goes only once that run's process is known to be gone, whatever its
      // age (a run stopped by a signal skips its own cleanup; a live, unknown or unreadable run keeps it).
      // Any other name waits for the age rule.
      const token = RUN_TEMP_NAME.exec(name)?.[1];
      const removable = token !== undefined
        ? runAlive !== null && runAlive(token) === false
        : mtime !== null && now - mtime >= ORPHAN_TMP_MIN_AGE_MS;
      if (mtime === null || !removable || fsx.inUse(dir) !== false) { kept.push(dir); continue; }
      try { await fsx.removeTree(dir); } catch { /* still present: listed as kept below */ }
      if (fsx.exists(dir)) kept.push(dir);
      else removed.push(dir);
    }
    seams.log({ event: 'orphan-tmp-sweep', removed: removed.length, kept: kept.length });
  } catch (e) {
    // @silent-fallback-ok: a failed sweep only leaves old temp folders for the next run; it is logged.
    seams.log({ event: 'orphan-tmp-sweep-failed', detail: e instanceof Error ? e.message : String(e) });
  }
  return { removed, kept };
}

/** The one degradation both readers of an unparseable kept-failed.json record (disk-steward §5). */
function degradeKeptList(seams: OrchestratorSeams, p: VerifyPaths, impact: string): void {
  seams.degrade?.({
    feature: 'LocalVerify.keptList',
    primary: 'the kept-failed list (kept-failed.json in the verify root) names the failed runs kept for diagnosis',
    fallback: 'the unreadable list exactly as it is, untouched, until a person repairs or removes it',
    reason: 'kept-failed.json exists but is not a JSON array of paths',
    impact,
  });
}

/** Record a kept failed-run worktree; drop the oldest beyond the cap. Exported for its tests. */
export async function keepFailed(seams: OrchestratorSeams, p: VerifyPaths): Promise<void> {
  const kl = readKeptList(seams, p);
  if (!kl.ok) {
    // Never overwrite a list we cannot read: it may name runs someone is keeping.
    seams.log({ event: 'kept-list-unreadable', detail: 'kept-failed.json left as is; this run is kept but not listed' });
    // The run folder's absolute path stays in the run log; the degradation text reaches /health.
    seams.log({ event: 'kept-list-unreadable-run', detail: p.runDir });
    degradeKeptList(seams, p, 'this failed run is kept but not listed; the next sweep removes it once the list parses again');
    return;
  }
  let list = kl.list;
  list = list.filter((d) => d !== p.runDir);
  list.push(p.runDir);
  while (list.length > LOCAL_VERIFY_LIMITS.keepFailedWorktrees) {
    const oldest = list.shift()!;
    if (seams.fs.exists(oldest)) await removeWorktree(seams, p, oldest);
  }
  seams.fs.writeFile(p.keptListFile, JSON.stringify(list));
}
