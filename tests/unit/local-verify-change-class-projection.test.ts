import { describe, it, expect } from 'vitest';
import { ChangeClassProjector, checkOutcomeFromResult, type CheckOutcome } from '../../src/localVerify/changeClassProjector.js';
import { projectLocal, type ProjectionInput } from '../../src/localVerify/statusProjection.js';

const out = (state: 'pass' | 'policy' | 'transient' | 'unknown', requests = 10, rateLimited = false): CheckOutcome => ({ verdict: { state, reason: state }, requests, rateLimited });

function projector(results: (pr: number) => CheckOutcome, budget = 30) {
  const clock = { t: 0 };
  const calls: number[] = [];
  const p = new ChangeClassProjector({ check: async (pr) => { calls.push(pr); return results(pr); }, now: () => clock.t, budgetPerPass: budget, maxAgeMs: 15 * 60_000 });
  return { p, calls, clock };
}
const cands = (...prs: number[]) => prs.map((pr) => ({ pr, key: `k${pr}` }));

describe('ChangeClassProjector: the read budget (fix-classification §2)', () => {
  it('is checked between PRs: an evaluation that starts always finishes, and the overrun is debited', async () => {
    const { p, calls } = projector(() => out('pass', 25));
    const r = await p.pass(cands(1, 2, 3));
    expect(calls).toEqual([1, 2]); // 25 < 30 so PR 2 starts; 50 >= 30 stops before PR 3
    expect(r.spent).toBe(50);
    expect(p.outstandingDebt()).toBe(20);
  });
  it('debt is repaid before new evaluations, and every PR is reached least recently computed first', async () => {
    const { p, calls, clock } = projector(() => out('pass', 25));
    await p.pass(cands(1, 2, 3)); // evaluates 1, 2; debt 20
    clock.t += 60_000;
    await p.pass(cands(1, 2, 3)); // available 10: evaluates 3 (never computed), spent 25 → debt 15
    expect(calls).toEqual([1, 2, 3]);
    expect(p.outstandingDebt()).toBe(15);
  });
  it('recomputes on a key change or after 15 minutes, and only then', async () => {
    const { p, calls, clock } = projector(() => out('pass', 1));
    await p.pass(cands(1));
    clock.t += 60_000;
    await p.pass(cands(1));
    expect(calls).toEqual([1]);
    await p.pass([{ pr: 1, key: 'changed' }]);
    expect(calls).toEqual([1, 1]);
    clock.t += 15 * 60_000;
    await p.pass([{ pr: 1, key: 'changed' }]);
    expect(calls).toEqual([1, 1, 1]);
  });
  it('a rate limit stops the pass; the interrupted PR keeps its previous verdict and its place', async () => {
    let limited = false;
    const { p, calls, clock } = projector((pr) => (limited && pr === 2 ? out('unknown', 1, true) : out(pr === 2 ? 'policy' : 'pass', 1)));
    await p.pass(cands(1, 2, 3));
    expect(p.verdictFor(2, 'k2')).toMatchObject({ state: 'policy' });
    limited = true;
    clock.t += 15 * 60_000; // all due again
    await p.pass(cands(1, 2, 3));
    expect(calls.slice(3)).toEqual([1, 2]); // stopped at 2; 3 not tried
    expect(p.verdictFor(2, 'k2')).toMatchObject({ state: 'policy' }); // previous verdict kept
  });
  it('a verdict is served only for the exact key it was computed against', async () => {
    const { p } = projector(() => out('policy', 1));
    await p.pass(cands(5));
    expect(p.verdictFor(5, 'k5')).toMatchObject({ state: 'policy' });
    expect(p.verdictFor(5, 'other')).toBeNull();
  });
});

describe('checkOutcomeFromResult', () => {
  it('maps safe-merge result lines', () => {
    expect(checkOutcomeFromResult({ result: 'change-class:pass', requests: 7 })).toEqual({ verdict: { state: 'pass' }, requests: 7, rateLimited: false });
    expect(checkOutcomeFromResult({ result: 'refused:change-class-policy', reason: 'r', requests: 9 })).toMatchObject({ verdict: { state: 'policy', reason: 'r' }, requests: 9 });
    expect(checkOutcomeFromResult({ result: 'deferred:rate-limited' })).toMatchObject({ rateLimited: true });
    expect(checkOutcomeFromResult({ result: 'refused:draft' })).toMatchObject({ verdict: { state: 'unknown' } });
    expect(checkOutcomeFromResult(null)).toMatchObject({ verdict: { state: 'unknown' }, requests: 170 });
    expect(checkOutcomeFromResult({ result: 'refused:draft' }).requests).toBe(170);
  });
});

describe('projectLocal mirrors only a policy refusal (fix-classification §2)', () => {
  const base: ProjectionInput = {
    pr: { number: 1, headSha: 'a'.repeat(40), baseRefName: 'main', eligible: true, floor: 'local', hold: null },
    repo: 'JKHeadley/instar',
    record: {
      repo: 'JKHeadley/instar', pr: 1, headSha: 'a'.repeat(40), baseSha: 'b'.repeat(40), baseRefName: 'main', mergeTree: 't',
      lanes: [{ name: 'unit', gating: true, files: 1, tests: 1, failed: 0 }], nodeVersion: 'v24', machineId: 'm', startedAt: 'x', finishedAt: 'y',
      outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false, verifierVersion: 'v', policyHash: 'p',
    } as unknown as ProjectionInput['record'],
    verifying: false,
    mainHealth: { state: 'healthy', mainHeadSha: 'b'.repeat(40) },
  };
  it('policy turns success into failure; pass, transient, unknown and absent do not', () => {
    expect(projectLocal({ ...base, changeClass: { state: 'policy', reason: 'no Change class line' } })).toMatchObject({ state: 'failure', reason: 'change-class-policy' });
    for (const state of ['pass', 'transient', 'unknown'] as const) expect(projectLocal({ ...base, changeClass: { state } }).state).toBe('success');
    expect(projectLocal(base).state).toBe('success');
  });
});

describe('second-pass finding 6: the budget fails closed', () => {
  it('a check with no count stops the pass, and unknown never clears a known verdict', async () => {
    let hung = false;
    const clock = { t: 0 };
    const calls: number[] = [];
    const p = new ChangeClassProjector({ now: () => clock.t, budgetPerPass: 30, check: async (pr) => { calls.push(pr); return hung ? checkOutcomeFromResult(null) : out('policy', 1); } });
    await p.pass([{ pr: 1, key: 'k1' }, { pr: 2, key: 'k2' }]);
    hung = true;
    clock.t += 15 * 60_000;
    await p.pass([{ pr: 1, key: 'k1' }, { pr: 2, key: 'k2' }]);
    expect(calls).toEqual([1, 2, 1]); // the hung check is charged 170, so PR 2 waits
    expect(p.verdictFor(1, 'k1')).toMatchObject({ state: 'policy' });
  });
});
