/**
 * A preflight field is evidence about an attempt, not independent proof of full-suite green.
 * The local-verify record (spec local-verify-merge-authority.md §2 step 6, Keys).
 *
 * Records are keyed by (repo, pr, headSha, baseRefName); execution is
 * deduplicated separately by (headSha, baseSha). The commit-status
 * description puts the state label first and is cut to GitHub's 140-char limit.
 */

import { validFirstPartEvidence, type FirstPartEvidence } from './firstPartReport.js';
import type { LaneTotals } from './laneReport.js';
import { isBoundedFailedFileSet } from './failedFileDiagnosis.js';
import { isTracePath } from '../../scripts/lib/instar-dev-trace.mjs';

export type VerifyOutcome = 'success' | 'failure' | 'error';

/** Bounded early-test evidence. It never authorizes a green merge verdict. */
export interface PreflightEvidence {
  mode: 'observe' | 'enforce';
  outcome: 'pass' | 'red' | 'skip' | 'timeout' | 'error';
  reason: string;
  elapsedMs: number;
  changedFiles: number;
  selectedFiles: string[];
  selectedCases: number;
  headSha: string;
  baseSha: string;
  /** Present only when two trusted attempts failed assertions in this selected file. */
  repeatedFailedFile?: string;
}

export const PREFLIGHT_MAX_SELECTED_FILES = 5;

/**
 * Rule tests first (spec local-verify-rule-tests-first.md): bounded evidence from the PR-only run
 * of the merged tree's tests/rule-tests.json before the full lanes. It never authorizes green.
 */
export interface RuleTestsEvidence {
  /** The mode configured on the machine that ran the step. */
  mode: 'observe' | 'enforce';
  /** Slice 1: always false (an 'enforce' setting is only observed until the red mark lands). */
  enforced: false;
  outcome: 'pass' | 'red' | 'skip' | 'timeout' | 'error';
  reason: string;
  elapsedMs: number;
  /** Usable entries in the merged tree's list. */
  listLength: number;
  /** The files run, at most RULE_TESTS_MAX_FILES, in list order. */
  filesRun: string[];
  /** The list had more usable files than were run. */
  truncated: boolean;
  /** The change edits tests/rule-tests.json. */
  listChanged: boolean;
  headSha: string;
  baseSha: string;
  /** Present only when two attempts failed assertions in this listed file with zero unhandled errors. */
  repeatedFailedFile?: string;
}

export const RULE_TESTS_MAX_FILES = 12;
const RULE_TESTS_KEYS = ['mode', 'enforced', 'outcome', 'reason', 'elapsedMs', 'listLength', 'filesRun', 'truncated', 'listChanged', 'headSha', 'baseSha', 'repeatedFailedFile'];
const RULE_TEST_FILE = /^tests\/(unit|integration)\/[A-Za-z0-9_./-]+\.test\.ts$/;

/** Bounded shape check for a record's `ruleTests` field (own runs and peer imports alike). */
export function isValidRuleTestsEvidence(v: unknown, headSha: unknown, baseSha: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const r = v as Record<string, unknown>;
  const isCount = (n: unknown, max: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
  const files = r.filesRun;
  const filesOk = Array.isArray(files) && files.length <= RULE_TESTS_MAX_FILES && new Set(files).size === files.length
    && files.every((f) => typeof f === 'string' && f.length <= 300 && RULE_TEST_FILE.test(f) && !f.includes('..'));
  if (!filesOk) return false;
  const run = files as string[];
  return (r.mode === 'observe' || r.mode === 'enforce')
    && r.enforced === false
    && ['pass', 'red', 'skip', 'timeout', 'error'].includes(String(r.outcome))
    && typeof r.reason === 'string' && r.reason.length > 0 && r.reason.length <= 200
    && isCount(r.elapsedMs, 60_000)
    && isCount(r.listLength, 10_000)
    && typeof r.truncated === 'boolean' && typeof r.listChanged === 'boolean'
    && (r.truncated === false || (run.length === RULE_TESTS_MAX_FILES && (r.listLength as number) > RULE_TESTS_MAX_FILES))
    && run.length <= (r.listLength as number)
    && r.headSha === headSha && r.baseSha === baseSha
    && (r.repeatedFailedFile === undefined || (typeof r.repeatedFailedFile === 'string' && run.includes(r.repeatedFailedFile)))
    && (r.outcome === 'red') === (r.repeatedFailedFile !== undefined)
    && Object.keys(r).every((k) => RULE_TESTS_KEYS.includes(k));
}

export interface LocalVerifyRecord {
  /** Compact Linux evidence inside the peer's signed record. Raw reports stay on the controller. */
  rental?: import('./rentalRunner.js').RentalReceipt;
  /** The bulk of this run was tested on borrowed Linux machines, started and judged by this machine: only a green has it. */
  outside?: import('./outsideRun.js').OutsideNote;
  smallPeerReceipt?: import('./smallPeerWatchdog.js').TrialReceipt;
  /** First observed on GitHub by the coordinator, in Unix milliseconds. Historical records can omit it. */
  firstObservedAt?: number;
  repo: string;
  pr: number;
  headSha: string;
  baseSha: string;
  baseRefName: string;
  /** The merge commit's tree SHA (from `git merge-tree --write-tree`); '' only on an `error` that stopped before it. */
  mergeTree: string;
  lanes: LaneTotals[];
  nodeVersion: string;
  machineId: string;
  startedAt: string;
  finishedAt: string;
  outcome: VerifyOutcome;
  /** For outcome 'error': the step whose deadline or failure ended the run. */
  errorStep?: string;
  harnessChanging: boolean;
  protectedPath: boolean;
  skipsAdded: boolean;
  testsRemoved: boolean;
  verifierVersion: string;
  policyHash: string;
  /**
   * A flagged record's independent second-pass review (spec "Harness-changing PRs"):
   * an instar-dev trace the PR changed, read from the head's tree, whose second pass
   * concurred and whose coveredFiles include every flagged path. Absent = none found.
   */
  independentReview?: { trace: string; concurred: true };
  /** fix-classification §4: the switched-off set, main against the merge tree. Absent counts as unmeasurable. */
  switchedOff?: { status: 'measured' | 'unmeasurable'; added: string[]; left: string[] };
  /**
   * 'main' for a post-merge verify of `main` itself (piece 3a): pr is 0, headSha == baseSha,
   * and the record never enters the PR index or journal (it feeds main health only).
   * Absent on every PR record.
   */
  kind?: 'main';
  /**
   * Files that failed in their lane and then passed when re-run alone in the same verify:
   * once, or three times in a row for an import-related file whose failed tests `main` has
   * shown flaky (the evidence-per-run form of the spec's "known-flaky" idea, Throughput
   * budget; spec local-verify-import-related-rerun.md). Present only when at least one file
   * was re-run and passed; the lane then counted as passing. Each one is a tracked item to
   * fix (`local-verify:flaky:<file>`).
   */
  flakyRetried?: FlakyRetry[];
  /** Complete failed test-file set when a full PR run failed in 1–3 inventoried files. */
  failedFiles?: string[];
  /**
   * The files of `failedFiles` whose re-run alone was cut off because another lane had already
   * failed: they failed once in their lane and were never shown to fail again. The likely-failing
   * list and a change's previous failures leave them out (spec local-verify-likely-failing-first.md B).
   * Present only when there is at least one.
   */
  rerunCutOff?: string[];
  /**
   * Present only on a record a PEER verifier produced for a coordinator's hand-off
   * (spec local-verify-capacity.md Part D): the attempt it answers, the coordinator that
   * dispatched it and that coordinator's lease epoch at dispatch. The coordinator imports
   * a peer record only when all three match its own dispatch marker.
   */
  attempt?: PeerAttemptRef;
  /**
   * docs/specs/local-verify-per-peer-lane-limit.md D1: on a peer record of an attempt sent with a
   * deadline scale above 1, the scale and the deadlines the run actually used (written by the
   * orchestrator from its resolved deadlines). Absent = scale 1, the constant deadlines.
   */
  effectiveLimits?: { scale: number; deadlines: import('./policy.js').LocalVerifyDeadlines };
  /** Diagnostic or early-red preflight evidence, validated before journal/peer import. */
  preflight?: PreflightEvidence;
  /** Rule-tests-first evidence (PR verifies only), validated before journal/peer import. */
  ruleTests?: RuleTestsEvidence;
  firstPart?: FirstPartEvidence;
  /**
   * Present only when a borrowed helper took part in this verify (spec
   * local-verify-borrowed-slices-count.md, F "The record"): which helper, whether the verify was
   * assigned to count its passes or drawn compare-only (one in ten, before the helper was asked),
   * and per lane a count and a digest of the files sent. Never on a `main` record: a main verify
   * never counts a helper's results. A peer's signed record carries the field unchanged.
   */
  borrowed?: BorrowedRecordField;
  /**
   * Present only on a short run (src/localVerify/shortRun.ts): a pull request whose changed files
   * are all tests and documents ran only the selected files, counted here per lane. Never on a
   * `main` record. A short pass merges like any pass, but it never counts as a complete run where a
   * full run is credited (hasCompleteGreenGatingLanes in LocalVerifyService.ts).
   */
  shortRun?: { files: { unit: number; integration: number; e2e: number } };
}

/** The record check of `shortRun`: exactly `files` with the three lanes as non-negative whole numbers. */
export function isValidShortRunField(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).length !== 1 || !o.files || typeof o.files !== 'object' || Array.isArray(o.files)) return false;
  const f = o.files as Record<string, unknown>;
  const lanes = ['unit', 'integration', 'e2e'];
  return Object.keys(f).length === lanes.length && lanes.every((l) => Number.isSafeInteger(f[l]) && (f[l] as number) >= 0);
}

export interface BorrowedRecordField {
  /** The helper's machine id. Checked here by format only; whether it is a known machine is checked where the record is imported. */
  helper: string;
  assigned: 'counting' | 'compare-only';
  lanes: Array<{ lane: 'unit' | 'integration' | 'e2e'; files: number; filesDigest: string }>;
}

const BORROWED_HELPER_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const BORROWED_LANES: readonly string[] = Object.freeze(['unit', 'integration', 'e2e']);
/** At most this many files of one lane on a helper. */
export const BORROWED_RECORD_MAX_FILES = 20_000;

/**
 * The record check of `borrowed`: a machine id by format, `assigned` one of its two values, at
 * most three lanes (each lane once), a whole number of files up to 20,000 and a 64-character
 * digest; exactly these keys at every level. Pure.
 */
export function isValidBorrowedField(v: unknown): v is BorrowedRecordField {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  if (!Object.keys(x).every((k) => k === 'helper' || k === 'assigned' || k === 'lanes')) return false;
  if (typeof x.helper !== 'string' || !BORROWED_HELPER_ID.test(x.helper)) return false;
  if (x.assigned !== 'counting' && x.assigned !== 'compare-only') return false;
  if (!Array.isArray(x.lanes) || x.lanes.length > 3) return false;
  const seen = new Set<string>();
  for (const l of x.lanes) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) return false;
    const t = l as Record<string, unknown>;
    if (!Object.keys(t).every((k) => k === 'lane' || k === 'files' || k === 'filesDigest')) return false;
    if (typeof t.lane !== 'string' || !BORROWED_LANES.includes(t.lane) || seen.has(t.lane)) return false;
    seen.add(t.lane);
    if (typeof t.files !== 'number' || !Number.isSafeInteger(t.files) || t.files < 0 || t.files > BORROWED_RECORD_MAX_FILES) return false;
    if (typeof t.filesDigest !== 'string' || !/^[0-9a-f]{64}$/.test(t.filesDigest)) return false;
  }
  return true;
}

export interface PeerAttemptRef {
  /** 32 lowercase hex characters (16 random bytes). */
  id: string;
  coordinatorMachineId: string;
  /** The coordinator's serving-lease epoch when it dispatched (null when the pool reports none). */
  leaseEpoch: number | null;
}

export const ATTEMPT_ID_RE = /^[0-9a-f]{32}$/;

export function isValidAttemptRef(a: unknown): a is PeerAttemptRef {
  if (!a || typeof a !== 'object') return false;
  const x = a as Record<string, unknown>;
  return typeof x.id === 'string' && ATTEMPT_ID_RE.test(x.id)
    && typeof x.coordinatorMachineId === 'string' && x.coordinatorMachineId.length > 0 && x.coordinatorMachineId.length <= 200
    && (x.leaseEpoch === null || (typeof x.leaseEpoch === 'number' && Number.isSafeInteger(x.leaseEpoch) && x.leaseEpoch >= 0))
    && Object.keys(x).every((k) => k === 'id' || k === 'coordinatorMachineId' || k === 'leaseEpoch');
}

/** One cleared test of an import-related clear: when `main` showed it flaky, and both failure lines. */
export interface FlakyEvidence {
  test: string;
  /** When a `main` verify saw this test fail in its lane and pass alone by name. */
  mainAt: string;
  /** The distinguishing error line on `main` and in this PR run, each bounded with its disclosure. */
  mainLine: string;
  prLine: string;
  /** Set when the stored line was shortened: open the full output. */
  mainLineCut?: true;
  prLineCut?: true;
  /** The run log of that `main` verify (a file name under `state/local-verify/runs/` on the machine that ran it). */
  mainRunLog: string;
}

/**
 * One file that failed in its lane and then passed alone. Spec
 * local-verify-import-related-rerun.md "Recording": the SHARED name fields may ride on any
 * entry (PR or `main`, plain or import-related); the CLEARANCE fields only with
 * `importRelated: true` (three consecutive by-name solo passes on named main evidence).
 */
export interface FlakyRetry {
  file: string;
  lane: string;
  /** The first run's failure (first failing test + message), bounded. */
  firstMessage: string;
  /** The verifier reran these named assertions, retaining the original file inventory. */
  namedRetry?: true;
  /** Shared: full names of the tests that failed in the lane run, at most 20, each whole (a longer name is left out). */
  failedTests?: string[];
  /** Shared: the true number of failed tests, so a shorter list is disclosed. */
  failedTestsTotal?: number;
  /** Shared: the subset of `failedTests` reported passed by name in the solo run (in all three for a clear). */
  soloPassedByName?: string[];
  /** Shared: sha256 of the file's full test names in report (definition) order in the lane run. */
  testSetHash?: string;
  /** Clearance: the file imports a file the PR changed and was cleared on main evidence. */
  importRelated?: true;
  /** Clearance: always 3. */
  soloPasses?: 3;
  /** Clearance: the three solo runs' wall seconds. */
  soloSeconds?: number[];
  /** Clearance: one entry per cleared test, in `failedTests` order. */
  evidence?: FlakyEvidence[];
  /** Clearance on the reviewed flaky list (tests/flaky-list.json at the trusted main commit): the entries used. */
  flakyList?: Array<{ test: string; owner: string; added: string; expires: string }>;
}

/** The record-side bounds of the name fields (mirrors policy.ts IMPORT_RELATED_RERUN; record.ts imports no policy). */
const NAME_FIELDS = Object.freeze({ names: 20, nameChars: 300, lineChars: 400, runLogChars: 200 });

/** Shared and clearance field rules of one `flakyRetried` entry. Pure. */
function flakyNameFieldsOk(r: Record<string, unknown>): boolean {
  const isName = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= NAME_FIELDS.nameChars;
  const names = r.failedTests;
  if (names !== undefined && !(Array.isArray(names) && names.length <= NAME_FIELDS.names && names.every(isName))) return false;
  const list = (names as string[] | undefined) ?? [];
  if (r.failedTestsTotal !== undefined && !(typeof r.failedTestsTotal === 'number' && Number.isSafeInteger(r.failedTestsTotal) && r.failedTestsTotal >= list.length)) return false;
  if (r.soloPassedByName !== undefined) {
    const p = r.soloPassedByName;
    if (!Array.isArray(p) || p.length > list.length || !p.every((n) => typeof n === 'string' && list.includes(n))) return false;
  }
  if (r.testSetHash !== undefined && !(typeof r.testSetHash === 'string' && /^[0-9a-f]{64}$/.test(r.testSetHash))) return false;
  const clearance = r.soloPasses !== undefined || r.soloSeconds !== undefined || r.evidence !== undefined;
  if (r.namedRetry !== undefined && (r.namedRetry !== true || r.importRelated !== undefined || list.length < 1 || list.length > 3
    || typeof r.testSetHash !== 'string' || r.failedTestsTotal !== list.length || new Set(list).size !== list.length || !Array.isArray(r.soloPassedByName)
    || r.soloPassedByName.length !== list.length || !list.every((name, index) => name === (r.soloPassedByName as string[])[index]))) return false;
  if (r.importRelated === undefined) return !clearance;
  if (r.importRelated !== true) return false;
  if (r.soloPasses !== 3) return false;
  if (!Array.isArray(r.soloSeconds) || r.soloSeconds.length !== 3 || !r.soloSeconds.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return false;
  if (names === undefined || list.length < 1 || r.failedTestsTotal !== list.length) return false;
  const passed = r.soloPassedByName;
  if (!Array.isArray(passed) || passed.length !== list.length || !passed.every((n, i) => n === list[i])) return false;
  if (typeof r.testSetHash !== 'string') return false;
  const ev = r.evidence;
  if (!Array.isArray(ev) || ev.length !== list.length) return false;
  const line = (v: unknown) => typeof v === 'string' && v.length <= NAME_FIELDS.lineChars;
  return ev.every((e, i) => {
    const x = e as Record<string, unknown> | null;
    return !!x && typeof x === 'object' && x.test === list[i] && isIso(x.mainAt) && line(x.mainLine) && line(x.prLine)
      && (x.mainLineCut === undefined || x.mainLineCut === true) && (x.prLineCut === undefined || x.prLineCut === true)
      && typeof x.mainRunLog === 'string' && x.mainRunLog.length <= NAME_FIELDS.runLogChars;
  });
}

/** At most this many flaky entries on a record (the re-run budget may not be larger). */
export const FLAKY_RETRIED_MAX = 10;

/** The `pr` value a `main` verify carries (records keyed by PR never use it). */
export const MAIN_VERIFY_PR = 0;

export const SHA40 = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
// git check-ref-format essentials: no spaces, control chars, ~^:?*[\, no "..", no leading "-" or "/".
const REF = /^(?!-)(?!\/)(?!.*\.\.)(?!.*\/\/)(?!.*@\{)[^\s~^:?*[\\\x00-\x1f\x7f]+(?<!\/)(?<!\.lock)(?<!\.)$/;
const STATUS_LIMIT = 140;

/** A branch name a record may carry as `baseRefName` (the same check `validateRecord` applies). */
export function isValidBaseRef(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 255 && REF.test(v);
}

export function isValidPr(pr: unknown): pr is number {
  return typeof pr === 'number' && Number.isSafeInteger(pr) && pr > 0;
}

export function isValidSha(s: unknown): s is string {
  return typeof s === 'string' && SHA40.test(s);
}

function isIso(s: unknown): s is string {
  return typeof s === 'string' && !Number.isNaN(Date.parse(s)) && /^\d{4}-\d{2}-\d{2}T/.test(s);
}

/** Shape check only (a finite scale in [1, 2] and positive finite deadlines); the coordinator compares values. */
function isValidEffectiveLimits(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false;
  const e = v as { scale?: unknown; deadlines?: unknown };
  if (typeof e.scale !== 'number' || !Number.isFinite(e.scale) || e.scale < 1 || e.scale > 2) return false;
  const d = e.deadlines as Record<string, unknown> | null;
  if (!d || typeof d !== 'object') return false;
  const pos = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!['fetchMs', 'npmCiMs', 'buildLintMs', 'totalActiveMs', 'gitStepMs'].every((k) => pos(d[k]))) return false;
  const lanes = d.lanes as Record<string, unknown> | null;
  return !!lanes && typeof lanes === 'object' && Object.keys(lanes).length > 0 && Object.keys(lanes).length <= 8 && Object.values(lanes).every(pos);
}

export function validateRecord(r: unknown): { ok: true; record: LocalVerifyRecord } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!r || typeof r !== 'object') return { ok: false, errors: ['not-an-object'] };
  const x = r as Record<string, unknown>;
  if (x.firstObservedAt !== undefined && !(typeof x.firstObservedAt === 'number'
    && Number.isSafeInteger(x.firstObservedAt) && x.firstObservedAt > 0
    && typeof x.finishedAt === 'string' && x.firstObservedAt <= Date.parse(x.finishedAt))) errors.push('firstObservedAt');
  if (typeof x.repo !== 'string' || !REPO.test(x.repo)) errors.push('repo');
  if (x.kind !== undefined && x.kind !== 'main') errors.push('kind');
  if (x.kind === 'main') {
    if (x.pr !== MAIN_VERIFY_PR) errors.push('pr');
    if (x.headSha !== x.baseSha) errors.push('main-head-ne-base');
  } else if (!isValidPr(x.pr)) errors.push('pr');
  if (!isValidSha(x.headSha)) errors.push('headSha');
  if (!isValidSha(x.baseSha)) errors.push('baseSha');
  // An `error` run may stop before the merge tree exists (a fetch failure, a conflict).
  if (!isValidSha(x.mergeTree) && !(x.outcome === 'error' && x.mergeTree === '')) errors.push('mergeTree');
  if (typeof x.baseRefName !== 'string' || !REF.test(x.baseRefName)) errors.push('baseRefName');
  if (!Array.isArray(x.lanes) || !x.lanes.every((l) => {
    if (!l || typeof l !== 'object') return false;
    const t = l as Record<string, unknown>;
    return typeof t.name === 'string' && typeof t.gating === 'boolean'
      && ['files', 'tests', 'failed', 'seconds'].every((k) => typeof t[k] === 'number' && Number.isFinite(t[k] as number) && (t[k] as number) >= 0);
  })) errors.push('lanes');
  for (const k of ['nodeVersion', 'machineId', 'verifierVersion', 'policyHash'] as const) {
    if (typeof x[k] !== 'string' || (x[k] as string).length === 0) errors.push(k);
  }
  if (!isIso(x.startedAt)) errors.push('startedAt');
  if (!isIso(x.finishedAt)) errors.push('finishedAt');
  if (isIso(x.startedAt) && isIso(x.finishedAt) && Date.parse(x.finishedAt) < Date.parse(x.startedAt)) errors.push('finishedAt<startedAt');
  if (x.outcome !== 'success' && x.outcome !== 'failure' && x.outcome !== 'error') errors.push('outcome');
  if (x.firstPart !== undefined && (x.kind === 'main' || !validFirstPartEvidence(x.firstPart))) errors.push('firstPart');
  if (x.errorStep !== undefined && typeof x.errorStep !== 'string') errors.push('errorStep');
  for (const k of ['harnessChanging', 'protectedPath', 'skipsAdded', 'testsRemoved'] as const) {
    if (typeof x[k] !== 'boolean') errors.push(k);
  }
  if (x.flakyRetried !== undefined) {
    const ok = Array.isArray(x.flakyRetried) && x.flakyRetried.length <= FLAKY_RETRIED_MAX && x.flakyRetried.every((f) => {
      const r = f as Record<string, unknown>;
      return !!r && typeof r.file === 'string' && r.file.length > 0 && r.file.length <= 300 && typeof r.lane === 'string'
        && typeof r.firstMessage === 'string' && r.firstMessage.length <= 2000 && flakyNameFieldsOk(r);
    });
    if (!ok) errors.push('flakyRetried');
  }
  if (x.failedFiles !== undefined) {
    if (!isBoundedFailedFileSet(x.failedFiles) || x.outcome !== 'failure' || x.kind === 'main') errors.push('failedFiles');
  }
  if (x.rerunCutOff !== undefined) {
    const named = Array.isArray(x.failedFiles) ? x.failedFiles as unknown[] : [];
    if (!Array.isArray(x.rerunCutOff) || x.rerunCutOff.length < 1 || x.rerunCutOff.length > named.length
      || new Set(x.rerunCutOff).size !== x.rerunCutOff.length || !x.rerunCutOff.every((f) => typeof f === 'string' && named.includes(f))) errors.push('rerunCutOff');
  }
  if (x.switchedOff !== undefined) {
    const so = x.switchedOff as Record<string, unknown> | null;
    const keys = (v: unknown) => Array.isArray(v) && v.every((k) => typeof k === 'string');
    if (!so || typeof so !== 'object' || (so.status !== 'measured' && so.status !== 'unmeasurable') || !keys(so.added) || !keys(so.left)) errors.push('switchedOff');
  }
  if (x.independentReview !== undefined) {
    const ir = x.independentReview as Record<string, unknown> | null;
    if (!ir || typeof ir !== 'object' || ir.concurred !== true || !isTracePath(ir.trace)) errors.push('independentReview');
  }
  // A `main` verify a peer ran for the coordinator carries its attempt like any peer record.
  if (x.attempt !== undefined && !isValidAttemptRef(x.attempt)) errors.push('attempt');
  if (x.rental !== undefined && (!isValidAttemptRef(x.attempt) || x.kind !== undefined
    || x.baseRefName !== 'main' || x.borrowed !== undefined || x.shortRun !== undefined
    || x.smallPeerReceipt !== undefined || !compactRentalReceipt(x.rental))) errors.push('rental');
  if (x.outside !== undefined) {
    const o = x.outside as unknown as Record<string, unknown> | null;
    const whole = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
    if (!o || Object.keys(o).length !== 4 || typeof o.run !== 'string' || !o.run || o.run.length > 200 || ![o.files, o.home, o.again].every(whole)
      || x.attempt !== undefined || x.kind !== undefined || x.outcome !== 'success') errors.push('outside');
  }
  if (x.effectiveLimits !== undefined && !isValidEffectiveLimits(x.effectiveLimits)) errors.push('effectiveLimits');
  if (x.preflight !== undefined) {
    const p = x.preflight as Record<string, unknown> | null;
    const isCount = (n: unknown, max: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
    const selected = p && Array.isArray(p.selectedFiles) && p.selectedFiles.length <= PREFLIGHT_MAX_SELECTED_FILES
      && p.selectedFiles.every((f) => typeof f === 'string' && f.length > 0 && f.length <= 300 && !f.startsWith('/') && !f.includes('..') && !f.includes('\\'));
    const valid = p && x.kind !== 'main'
      && (p.mode === 'observe' || p.mode === 'enforce')
      && ['pass', 'red', 'skip', 'timeout', 'error'].includes(String(p.outcome))
      && typeof p.reason === 'string' && p.reason.length <= 200
      && isCount(p.elapsedMs, 90_000)
      && isCount(p.changedFiles, p.outcome === 'skip' ? 10_000 : 40)
      && selected && isCount(p.selectedCases, p.outcome === 'skip' ? 10_000 : 200)
      && p.headSha === x.headSha && p.baseSha === x.baseSha
      && (p.repeatedFailedFile === undefined || (typeof p.repeatedFailedFile === 'string' && (p.selectedFiles as string[]).includes(p.repeatedFailedFile)))
      && (p.outcome !== 'red' || (p.repeatedFailedFile !== undefined && (p.selectedCases as number) > 0))
      && (p.mode !== 'enforce' || p.outcome !== 'red' || (p.reason === 'preflight-red' && x.outcome === 'failure' && Array.isArray(x.lanes) && x.lanes.length === 0))
      && (p.mode !== 'observe' || !(x.outcome === 'failure' && Array.isArray(x.lanes) && x.lanes.length === 0 && p.outcome === 'red'))
      && Object.keys(p).every((k) => ['mode', 'outcome', 'reason', 'elapsedMs', 'changedFiles', 'selectedFiles', 'selectedCases', 'headSha', 'baseSha', 'repeatedFailedFile'].includes(k));
    if (!valid) errors.push('preflight');
  }
  if (x.ruleTests !== undefined && (x.kind === 'main' || !isValidRuleTestsEvidence(x.ruleTests, x.headSha, x.baseSha))) errors.push('ruleTests');
  if (x.borrowed !== undefined && (!isValidBorrowedField(x.borrowed) || x.kind === 'main')) errors.push('borrowed');
  if (x.shortRun !== undefined && (!isValidShortRunField(x.shortRun) || x.kind === 'main')) errors.push('shortRun');
  return errors.length ? { ok: false, errors } : { ok: true, record: x as unknown as LocalVerifyRecord };
}

/** Structural check only. Import also verifies the outer signature and the pinned assignment. */
function compactRentalReceipt(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  try {
    if (JSON.stringify(value).length > 8192) return false;
  } catch { return false; } // @silent-fallback-ok: non-wire receipts cannot enter the journal
  const r = value as NonNullable<LocalVerifyRecord['rental']>;
  const packet = r.packet as { record?: unknown; run?: unknown; sig?: unknown; slotId?: unknown; requestDigest?: unknown };
  const digest = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
  return Object.keys(r).length === 5 && digest(r.packetDigest) && digest(r.joinDigest)
    && typeof r.publicKeyPem === 'string' && r.publicKeyPem.length <= 256 && r.publicKeyPem.startsWith('-----BEGIN PUBLIC KEY-----')
    && !!r.assignment && r.assignment.purpose === 'rental-result-v1' && r.assignment.host === 'linux'
    && r.assignment.slotId === 0 && digest(r.assignment.bookingDigest) && digest(r.assignment.childDigest)
    && digest(r.assignment.planDigest) && digest(r.assignment.orderedPlanDigest) && digest(r.assignment.lock)
    && !!packet && packet.slotId === 0 && digest(packet.requestDigest) && !!packet.record && !!packet.run && !!packet.sig
    && Object.keys(packet).length === 5;
}

/** Record key: (repo, pr, headSha, baseRefName). Throws on invalid parts. */
export function recordKey(repo: string, pr: number, headSha: string, baseRefName: string): string {
  if (!REPO.test(repo)) throw new Error(`invalid repo: ${repo}`);
  if (!isValidPr(pr)) throw new Error(`invalid pr: ${pr}`);
  if (!isValidSha(headSha)) throw new Error(`invalid headSha: ${headSha}`);
  if (!REF.test(baseRefName)) throw new Error(`invalid baseRefName: ${baseRefName}`);
  return JSON.stringify([repo, pr, headSha, baseRefName]);
}

/** Execution dedup key: the merge-tree inputs. */
export function executionKey(headSha: string, baseSha: string): string {
  if (!isValidSha(headSha) || !isValidSha(baseSha)) throw new Error('invalid sha');
  return `${headSha}:${baseSha}`;
}

/** The state label that leads the status description. */
export function stateLabel(r: Pick<LocalVerifyRecord, 'outcome' | 'errorStep' | 'harnessChanging' | 'protectedPath' | 'skipsAdded' | 'testsRemoved'>): string {
  if (r.outcome === 'error') return r.errorStep ? `error:${r.errorStep}` : 'error';
  if (r.outcome === 'failure') return 'failed';
  const flags: string[] = [];
  if (r.harnessChanging) flags.push('harness-changing');
  if (r.protectedPath) flags.push('protected-path');
  if (r.skipsAdded) flags.push('skips-added');
  if (r.testsRemoved) flags.push('tests-removed');
  return flags.length ? flags.join('+') : 'verified';
}

function wall(startedAt: string, finishedAt: string): string {
  const s = Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000));
  if (!Number.isFinite(s)) return '?';
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${m % 60}m` : m > 0 ? `${m}m${s % 60}s` : `${s}s`;
}

/** Status description: label, wall time, per-lane counts; at most 140 characters. */
export function statusDescription(r: LocalVerifyRecord): string {
  const lanes = r.lanes.map((l) => `${l.name} ${l.tests}t/${l.failed}f`).join(' ');
  // CMT-2085 D1: a run held to scaled limits says so (only when it carries them; every other line is unchanged).
  const held = r.effectiveLimits && r.effectiveLimits.scale > 1 ? ` · held to ${r.effectiveLimits.scale.toFixed(1)}× limits` : '';
  const full = `${stateLabel(r)} · ${wall(r.startedAt, r.finishedAt)}${held} · ${lanes}`.trim();
  if (full.length <= STATUS_LIMIT) return full;
  return full.slice(0, STATUS_LIMIT - 1) + '…';
}
