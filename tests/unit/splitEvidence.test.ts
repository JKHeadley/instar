import { describe, expect, it } from 'vitest';
import { computeInventory } from '../../src/localVerify/inventory.js';
import {
  assertSplitManifest, joinSplitEvidence, type SplitAssignment, type SplitGrant, type SplitReport,
} from '../../src/localVerify/splitEvidence.js';

const a = 'tests/unit/a.test.ts';
const b = 'tests/unit/b.test.ts';
const c = 'tests/integration/c.test.ts';
const d = 'tests/e2e/d.test.ts';
const inventory = computeInventory([a, b, c, d]);
const plan: SplitAssignment[] = [
  { host: 'one', lane: 'unit', files: [a] },
  { host: 'two', lane: 'unit', files: [b] },
  { host: 'two', lane: 'integration', files: [c] },
  { host: 'one', lane: 'e2e', files: [d] },
];

function report({ host, lane, files }: SplitAssignment, statuses = ['passed']): SplitReport {
  const rootDir = '/canary/' + host;
  const failed = statuses.includes('failed');
  const count = (...kinds: string[]) => statuses.filter(s => kinds.includes(s)).length * files.length;
  const json = JSON.stringify({
    success: !failed,
    numFailedTestSuites: failed ? files.length : 0, numPendingTestSuites: 0,
    numPassedTestSuites: failed ? 0 : files.length, numTotalTestSuites: files.length,
    numPassedTests: count('passed'), numFailedTests: count('failed'),
    numPendingTests: count('skipped', 'disabled'), numTodoTests: count('todo'),
    numTotalTests: statuses.length * files.length,
    testResults: files.map(path => ({
      name: rootDir + '/' + path, status: failed ? 'failed' : 'passed',
      assertionResults: statuses.map((status, i) => ({
        fullName: 'test ' + i, status, failureMessages: status === 'failed' ? ['AssertionError: canary'] : [],
      })),
    })),
  });
  return { host, lane, rootDir, json, exitCode: failed ? 1 : 0, seconds: 2, signal: null, unhandledErrors: 0 };
}

const red = report(plan[0], ['failed', 'passed', 'skipped', 'todo']);
const rest = plan.slice(1).map(p => report(p));
const originals = [red, ...rest];
const grant: SplitGrant = { reason: 'isolation', pass: 1, id: 'g', file: a, host: 'one', lane: 'unit', failedTests: ['test 0'] };
const retry = { ...report(plan[0], ['passed', 'passed', 'skipped', 'todo']), grantId: grant.id };
function join(first = red, grants: SplitGrant[] = [], retries: typeof retry[] = []) {
  return joinSplitEvidence(inventory, plan, [first, ...rest], grants, retries);
}

describe('two-host manifest and original coverage', () => {
  it('requires a complete disjoint inventory and two hosts', () => {
    expect(() => assertSplitManifest(inventory, plan)).not.toThrow();
    for (const bad of [
      plan.slice(1), [...plan, plan[0]], plan.map(p => ({ ...p, host: 'one' })),
      ...[{ host: 'three' }, { lane: 'integration' as const }, { files: [a, a] }, { files: [] },
        { files: [b] }, { files: ['tests/unit/extra.test.ts'] }]
        .map(change => [{ ...plan[0], ...change }, ...plan.slice(1)]),
    ]) expect(() => assertSplitManifest(inventory, bad)).toThrow();
    expect(() => assertSplitManifest(computeInventory([a,b,c,d,'src/unlaned.test.ts']), plan)).toThrow();
    expect(() => assertSplitManifest({ ...inventory, byLane: { ...inventory.byLane, unit: [a] } }, plan)).toThrow();
  });

  it('joins in inventory order, retains original failures and counts skips and todos', () => {
    const runs = joinSplitEvidence(inventory, plan, [...originals].reverse());
    expect(runs.map(r => r.lane)).toEqual(['unit', 'integration', 'e2e']);
    expect([...runs[0].report!.files.keys()]).toEqual([a,b]);
    expect(runs[0].exitCode).toBe(1);
    expect(runs[0].report!.files.get(a)).toMatchObject({
      passed: 1, failed: 1, skipped: 1, todo: 1, failedTests: [{ name: 'test 0' }],
    });
    expect(join(report(plan[0], ['passed', 'disabled']))[0].report!.files.get(a)?.skipped).toBe(1);
  });

  it('preserves collected all-skipped files and rejects missing or unsupported rows', () => {
    const skipped = report(plan[0], ['skipped','skipped']);
    expect(join(skipped)[0].report!.files.get(a)).toMatchObject({passed:0, skipped:2});
    const raw = JSON.parse(skipped.json);
    raw.testResults[0].status = 'skipped';
    expect(() => join({...skipped,json:JSON.stringify(raw)})).toThrow('file status');
  });

  it('allows skipped suites and preserves repeated names, but refuses ambiguous recovery', () => {
    const doc = JSON.parse(retry.json);
    doc.numPendingTestSuites = 1;
    doc.numTotalTestSuites++;
    doc.testResults[0].assertionResults[0].fullName = 'test 1';
    expect(join({ ...report(plan[0]), json: JSON.stringify(doc) })[0].report!.files.get(a)?.passed).toBe(2);
    const ambiguous = { ...red, json: red.json.replace('test 0', 'test 1') };
    expect(join(ambiguous)[0].report!.files.get(a)?.duplicateFailedName).toBe(true);
    expect(() => join(ambiguous, [{ ...grant, failedTests: ['test 1'] }],
      [{ ...retry, json: JSON.stringify(doc) }])).toThrow();
  });

  it('rejects swapped files with equal totals, missing originals and duplicate reports', () => {
    const swapped = [report({ ...plan[0], files: [b] }), report({ ...plan[1], files: [a] }), ...rest.slice(1)];
    for (const bad of [swapped, rest, [...originals, red], [retry, ...rest]]) {
      expect(() => joinSplitEvidence(inventory, plan, bad)).toThrow();
    }
    const combined = [{ ...plan[0], files: [a,b] }, ...plan.slice(2)];
    const duplicate = report({ ...combined[0], files: [a,a] });
    expect(() => joinSplitEvidence(inventory, combined, [duplicate, ...rest.slice(1)])).toThrow();
    expect(joinSplitEvidence(inventory, combined, combined.map(p => report(p)))[0].report!.files.size).toBe(2);
  });

  it('rejects incomplete, conflicting and malformed evidence', () => {
    for (const change of [
      { signal: 'SIGTERM' }, { unhandledErrors: null }, { unhandledErrors: 1 }, { seconds: -1 },
      { exitCode: null }, { exitCode: 0 }, { json: '{' }, { rootDir: '/elsewhere' },
    ]) expect(() => join({ ...red, ...change })).toThrow();
    for (const change of [
      { numFailedTests: 0 }, { numPendingTests: 0 }, { numTodoTests: -1 }, { numTotalTests: 5 },
      { numPassedTests: undefined }, { numPendingTestSuites: 1 }, { numFailedTestSuites: 0 },
      { numTotalTestSuites: 9 }, { success: true },
    ]) expect(() => join({ ...red, json: JSON.stringify({ ...JSON.parse(red.json), ...change }) })).toThrow();
    for (const change of [
      { fullName: '' }, { status: undefined }, { status: 'pending' },
      { failureMessages: [] }, { failureMessages: undefined },
    ]) {
      const doc = JSON.parse(red.json);
      Object.assign(doc.testResults[0].assertionResults[0], change);
      expect(() => join({ ...red, json: JSON.stringify(doc) })).toThrow();
    }
    const doc = JSON.parse(retry.json);
    doc.testResults[0].assertionResults[0].failureMessages = ['hidden'];
    expect(() => join(red, [grant], [{ ...retry, json: JSON.stringify(doc) }])).toThrow();
    expect(() => join(report(plan[0], []))).toThrow();
  });
});

describe('authorized full-file retries', () => {
  it('requires all grants and does not mutate original evidence', () => {
    const before = JSON.stringify(originals);
    const grants = ['g','h','i'].map((id,i) => ({ ...grant, id, reason: 'import-related' as const, pass: i+1 }));
    const retries = grants.map(g => ({ ...retry, grantId: g.id }));
    expect(() => join(red, grants.slice(0,2), retries.slice(0,2))).toThrow('retry count');
    expect(() => join(red, [...grants, {...grants[0],pass:4,id:'j'}], retries)).toThrow('retry count');
    expect(() => join(red, [grant, {...grant,pass:2,id:'h'}], retries)).toThrow('retry count');
    const runs = join(red, grants, retries);
    expect(runs[0]).toMatchObject({ exitCode: 0, seconds: 8 });
    expect(runs[0].report!.files.get(a)).toMatchObject({ passed: 2, failed: 0, skipped: 1, todo: 1 });
    expect(JSON.stringify(originals)).toBe(before);
    expect(() => join(red, grants, retries.slice(1))).toThrow();
    retries[1] = { ...red, grantId: 'h' };
    expect(join(red, grants, retries)[0].report!.files.get(a)?.failed).toBe(1);
  });

  it('rejects unauthorized, replayed and misplaced attempts', () => {
    expect(() => join(red, [], [retry])).toThrow();
    expect(() => join(red, [grant, grant], [retry, retry])).toThrow();
    expect(() => join(red, [grant], [retry, retry])).toThrow();
    expect(() => join(report(plan[0]), [grant], [retry])).toThrow();
    for (const change of [
      { failedTests: [] }, { failedTests: ['test 1'] }, { failedTests: ['test 0','test 0'] },
      { host: 'two' }, { file: b },
    ]) expect(() => join(red, [{ ...grant, ...change }], [retry])).toThrow();
    for (const change of [{ host: 'two' }, { grantId: 'other' }, { signal: 'SIGTERM' }]) {
      expect(() => join(red, [grant], [{ ...retry, ...change }])).toThrow();
    }
  });

  it('accepts reorderings while preserving duplicate multiplicity and status', () => {
    const first = { ...red, json: red.json.replace('test 2', 'test 1') };
    const doc = JSON.parse(retry.json.replace('test 2', 'test 1'));
    doc.testResults[0].assertionResults.reverse();
    expect(join(first, [grant], [{ ...retry, json: JSON.stringify(doc) }])[0].exitCode).toBe(0);
    expect(() => join(first, [grant], [retry])).toThrow();
  });

  it('rejects missing, renamed, skipped and swapped outcomes including unchanged totals', () => {
    for (const statuses of [
      ['passed'], ['skipped','passed','skipped','todo'], ['passed','passed','todo','skipped'],
      ['passed','skipped','passed','todo'],
    ]) {
      expect(() => join(red, [grant], [{ ...report(plan[0], statuses), grantId: 'g' }])).toThrow();
    }
    const renamed = { ...retry, json: retry.json.replace('test 0', 'different') };
    expect(() => join(red, [grant], [renamed])).toThrow();
  });
});
