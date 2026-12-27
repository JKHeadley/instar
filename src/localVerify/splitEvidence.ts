/**
 * Evidence only. The coordinator supplies the trusted inventory and pinned
 * assignments, authenticated originals and the entire consumed grant ledger.
 * It owns retry policy, signer checks, freshness and the final evaluateRun.
 */
import { LOCAL_VERIFY_LIMITS } from './policy.js';
import { LANES, type Inventory, type LaneName } from './inventory.js';
import { fullTestName, outcomeDigest, parseVitestJson, testOutcome, withoutNames, type FileCounts, type LaneRunInput } from './laneReport.js';

export interface SplitAssignment {
  host: string;
  lane: LaneName;
  files: readonly string[];
}

export interface SplitReport {
  host: string;
  lane: LaneName;
  rootDir: string;
  json: string;
  exitCode: number | null;
  signal: string | null;
  seconds: number;
  unhandledErrors: number | null;
}

export interface SplitGrant {
  reason: 'isolation' | 'import-related';
  pass: number;
  id: string;
  host: string;
  lane: LaneName;
  file: string;
  failedTests: readonly string[];
}

export interface SplitRetry extends SplitReport {
  grantId: string;
}

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(`Invalid split evidence: ${reason}`);
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function key({ host, lane }: Pick<SplitAssignment, 'host' | 'lane'>): string {
  return JSON.stringify([host, lane]);
}

export function assertSplitManifest(inventory: Inventory, assignments: readonly SplitAssignment[]): void {
  check(inventory.errors.length === 0, 'unlaned files');
  const left = new Map(inventory.files.map(f => [f.path, f.lane]));
  check(left.size === inventory.files.length, 'duplicate inventory path');
  const indexed = new Set<string>();
  for (const { name } of LANES) {
    check(inventory.byLane[name].length > 0, 'empty lane');
    for (const path of inventory.byLane[name]) {
      check(left.get(path) === name && !indexed.has(path), 'inventory mismatch');
      indexed.add(path);
    }
  }
  check(indexed.size === left.size, 'incomplete lane index');
  const hosts = new Set<string>();
  const groups = new Set<string>();
  for (const group of assignments) {
    check(nonempty(group.host) && group.host.trim() === group.host, 'host');
    check(LANES.some(l => l.name === group.lane), 'lane');
    check(!groups.has(key(group)), 'duplicate assignment');
    groups.add(key(group));
    hosts.add(group.host);
    check(Array.isArray(group.files) && group.files.length > 0, 'empty assignment');
    for (const file of group.files) {
      check(left.get(file) === group.lane && left.delete(file), 'unknown, duplicate or misplaced file');
      check(!file.split('/').some((part: string) => !part || part === '.' || part === '..'), 'path');
    }
  }
  check(hosts.size === 2 && left.size === 0, 'incomplete partition');
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// The ordinary reporter combines repeated file entries. Check the raw entries
// before that can hide a duplicate or a contradictory file status.
export function readReport(report: SplitReport, expected: readonly string[]): Map<string, FileCounts> {
  check(report.signal === null && report.unhandledErrors === 0, 'interrupted or unhandled error');
  check(Number.isFinite(report.seconds) && report.seconds >= 0, 'duration');
  check(typeof report.rootDir === 'string' && report.rootDir.startsWith('/'), 'checkout root');
  check(typeof report.json === 'string', 'missing JSON');
  const doc = JSON.parse(report.json);
  check(Array.isArray(doc?.testResults) && doc.testResults.length === expected.length, 'file count');
  const root = report.rootDir.replace(/\/+$/, '') + '/';
  const remaining = new Set(expected);
  let failedFiles = 0;
  for (const row of doc.testResults) {
    check(nonempty(row?.name) && Array.isArray(row.assertionResults), 'file result');
    const path = row.name.startsWith(root) ? row.name.slice(root.length) : row.name;
    check(remaining.delete(path), 'unexpected or duplicate file');
    check(row.status === 'passed' || row.status === 'failed', 'file status');
    check(row.message === undefined || typeof row.message === 'string', 'file message');
    if (row.status === 'failed') failedFiles++;
    else check(!row.message && row.assertionResults.length > 0, 'empty or contradictory pass');
    for (const assertion of row.assertionResults) {
      const name = fullTestName(assertion);
      check(nonempty(name), 'missing test name');
      const { status, failureMessages } = assertion;
      check(['passed', 'failed', 'skipped', 'disabled', 'todo'].includes(status), 'test status');
      if (status === 'failed') {
        check(row.status === 'failed' && Array.isArray(failureMessages)
          && nonempty(failureMessages[0]) && failureMessages.every(nonempty), 'failure evidence');
      } else {
        check(failureMessages === undefined || (Array.isArray(failureMessages) && !failureMessages.length),
          'hidden failure');
      }
    }
  }
  const { files } = parseVitestJson(report.json, report.rootDir, { solo: true, namedRetry: true, outcomeDigest: true });
  check(files.size === expected.length && expected.every(file => files.has(file)), 'file mismatch');
  let passed = 0, failed = 0, skipped = 0, todo = 0;
  for (const counts of files.values()) {
    passed += counts.passed;
    failed += counts.assertionFailures ?? 0; // Collection errors count against the file only.
    skipped += counts.skipped;
    todo += counts.todo;
  }
  check(doc.numPassedTests === passed && doc.numFailedTests === failed && doc.numPendingTests === skipped
    && doc.numTodoTests === todo && doc.numTotalTests === passed + failed + skipped + todo, 'test counts');
  check(count(doc.numPendingTestSuites) && count(doc.numFailedTestSuites)
    && (failedFiles ? doc.numFailedTestSuites >= failedFiles : doc.numFailedTestSuites === 0), 'suite counts');
  if (doc.numTotalTestSuites !== undefined || doc.numPassedTestSuites !== undefined) {
    check(count(doc.numPassedTestSuites) && count(doc.numTotalTestSuites)
      && doc.numTotalTestSuites >= files.size
      && doc.numTotalTestSuites === doc.numPassedTestSuites + doc.numFailedTestSuites + doc.numPendingTestSuites, 'suite totals');
  }
  check(doc.success === (failedFiles === 0) && report.exitCode === (failedFiles ? 1 : 0), 'runner outcome');
  return files;
}

// Vitest may reorder assertions or report repeated names. Compare a sorted
// multiset with duplicates kept, changing only explicit failures to passes.
// The ordinary order-sensitive hashes remain available for policy decisions.
function recoveredDigest(c: FileCounts): string {
  check(c.passedTests && c.notPassedTests, 'missing identities');
  return outcomeDigest([
    ...c.passedTests.map(name => ({ name, outcome: 'passed' as const })),
    ...c.notPassedTests.map(({ name, status }) => ({
      name, outcome: testOutcome(status === 'failed' ? 'passed' : status),
    })),
  ]);
}

/** Only full-file reruns can replace a failed result. All attempts must agree
 * on all test identities and the outcomes of every unaffected test. A red
 * retry keeps the original red even if another authorized attempt passes.
 */
export function joinSplitEvidence(
  inventory: Inventory,
  assignments: readonly SplitAssignment[],
  originals: readonly SplitReport[],
  grants: readonly SplitGrant[] = [],
  retries: readonly SplitRetry[] = [],
): LaneRunInput[] {
  assertSplitManifest(inventory, assignments);
  const pending = new Map(assignments.map(a => [key(a), a]));
  const initial = new Map<string, { owner: SplitReport; counts: FileCounts }>();
  const elapsed = new Map<string, number>();
  function addTime(report: SplitReport) {
    const seconds = (elapsed.get(key(report)) ?? 0) + report.seconds;
    check(Number.isFinite(seconds), 'duration overflow');
    elapsed.set(key(report), seconds);
  }
  for (const original of originals) {
    const group = pending.get(key(original));
    check(group && !('grantId' in original), 'unexpected original');
    pending.delete(key(original));
    for (const [file, counts] of readReport(original, group.files)) {
      initial.set(file, { owner: original, counts });
    }
    addTime(original);
  }
  check(pending.size === 0, 'missing original');

  const outstanding = new Map<string, SplitGrant>();
  const granted = new Map<string, { reason: SplitGrant['reason']; count: number }>();
  for (const grant of grants) {
    const previous = granted.get(grant.file);
    check((grant.reason === 'isolation' || grant.reason === 'import-related')
      && (!previous || previous.reason === grant.reason) && grant.pass === (previous?.count ?? 0) + 1, 'retry sequence');
    granted.set(grant.file, { reason: grant.reason, count: grant.pass });
    check(nonempty(grant.id) && !outstanding.has(grant.id), 'duplicate or missing grant');
    const entry = initial.get(grant.file);
    check(entry && key(entry.owner) === key(grant), 'grant owner');
    const c = entry.counts;
    check(c.failed > 0 && !c.duplicateFailedName && !c.fileLevelFailure && !c.nonAssertionFailure && c.failedTests?.length === c.failed,
      'ineligible failure');
    const names = new Set(c.failedTests.map(t => t.name));
    check(Array.isArray(grant.failedTests) && grant.failedTests.length === c.failed
      && grant.failedTests.every(name => names.delete(name)) && !names.size, 'failed test set');
    outstanding.set(grant.id, grant);
  }

  check(granted.size <= LOCAL_VERIFY_LIMITS.isolationRerunBudget, 'retry budget');
  for (const entry of granted.values()) {
    check(entry.count === (entry.reason === 'isolation' ? 1 : LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses), 'retry count');
  }
  const recovered = new Map<string, FileCounts>();
  const stillFailed = new Set<string>();
  for (const retry of retries) {
    const grant = outstanding.get(retry.grantId);
    check(grant && key(grant) === key(retry), 'unknown, reused or misplaced retry');
    outstanding.delete(grant.id);
    const { owner, counts } = initial.get(grant.file)!;
    check(owner.rootDir === retry.rootDir, 'retry checkout');
    const next = readReport(retry, [grant.file]).get(grant.file)!;
    addTime(retry);
    check(recoveredDigest(counts) === recoveredDigest(next),
      'changed tests or skipped recovery');
    if (next.failed) stillFailed.add(grant.file);
    else recovered.set(grant.file, next);
  }
  check(!outstanding.size, 'missing retry');

  return LANES.map(({ name: lane }) => {
    const files = new Map<string, FileCounts>();
    let exitCode = 0;
    for (const file of inventory.byLane[lane]) {
      const original = initial.get(file)!.counts;
      const final = stillFailed.has(file) ? original : recovered.get(file) ?? original;
      if (final.failed) exitCode = 1;
      if (final.failed) {
        // Keep the ordinary failed-file evidence needed for eligibility.
        const { passedTests, notPassedTests, ...failed } = final;
        files.set(file, failed);
      } else {
        files.set(file, withoutNames(final));
      }
    }
    const seconds = Math.max(...assignments.filter(a => a.lane === lane).map(a => elapsed.get(key(a))!));
    return { lane, report: { files }, seconds, exitCode };
  });
}
