/**
 * Project Momentum S12a wait states (docs/specs/project-momentum-s12-states.md §1, §4, §5): counting toward all-held
 * (settled rulings, owner confirmation, horizons, structural lineage, the 7-day node cap), coverage of a non-empty
 * runnable set, "last verified at T", "not rechecked (budget)", the probe streak and `unknown`, and the probe-record
 * plan. Both sides of every boundary; records go through the real fold.
 */
import { describe, it, expect } from 'vitest';
import {
  lineageOf, probeStreak, probeRows, nodeHeldSince, storedSourceId, rawRevisions, judgeRows, computeWaitStates, planProbeWrites, settledByLineage, clampWaitStateLimits, waitLineage,
  WAIT_STATE_LIMITS, BUDGET_SKIP_REASON, type ProbeRow,
} from '../../src/core/MomentumWaitStates.js';
import { foldProjectMomentum, type MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { MOMENTUM_AGENT_KEY } from '../../src/core/ProjectMomentumRecords.js';

const KEY = 'telegram:150870';
const T0 = Date.parse('2026-11-29T08:00:00Z');
const MIN = 60_000;
const H = 60 * MIN;
const DAY = 24 * H;
const FAR = '2026-12-30T00:00:00Z';

let seq = 0;
function rec(type: string, writerRole: string, at: number, body: Record<string, unknown>, key = KEY): MomentumUnionEntry {
  seq++;
  return { origin: 'm', data: { recordType: type, writerRole, conversationKey: key, recordKey: `${type}:${seq}`, op: 'put', hlc: { physical: at, logical: seq, node: 'm' }, body: { ...(key === KEY ? { conversationKey: key } : {}), ...body } } };
}
const node = (id: string, at: number, over: Record<string, unknown> = {}) => rec('milestone-node', 'project-session', at, { nodeId: id, parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '4078' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [], ...over });
const wait = (id: string, at: number, over: Record<string, unknown> = {}) => rec('momentum-wait', 'project-session', at, { waitId: id, objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '4078' }], reviewDeadline: FAR, ...over });
function judged(entries: MomentumUnionEntry[], waitId: string, at: number, dispositions: Record<string, string>, extra: Record<string, unknown> = {}, writerRole = 'judge'): MomentumUnionEntry {
  const w = foldProjectMomentum(KEY, entries, at).waits.find((x) => x.waitId === waitId)!;
  return rec('wait-judgment', writerRole, at, { waitId, waitRevision: w.revision, dispositions, category: 'external', reason: 'r', recheckAt: null, ...extra });
}
const states = (entries: MomentumUnionEntry[], at: number) => computeWaitStates(foldProjectMomentum(KEY, entries, at), entries, at);
const probe = (lineage: string, at: number, outcome: 'failed' | 'ok', slot: number, sourceId = 'pr:4078') => rec('source-probe', 'server', at, { lineage, sourceId, slot, outcome, at });
/** One node held by one wait the judge ruled `blocks` at T0. */
function held(over: Record<string, unknown> = {}): MomentumUnionEntry[] {
  const e = [node('n1', T0 - MIN), wait('w1', T0 - MIN, over)];
  e.push(judged(e, 'w1', T0, { n1: 'blocks' }));
  return e;
}

describe('lineageOf: structural, never the objective', () => {
  it('the same evidence and held nodes in any order give one lineage; other evidence or nodes another', () => {
    const a = lineageOf([{ type: 'pr', ref: '1' }, { type: 'ci-run', ref: '9' }], ['n2', 'n1']);
    expect(lineageOf([{ type: 'ci-run', ref: '9' }, { type: 'pr', ref: '1' }, { type: 'pr', ref: '1' }], ['n1', 'n2'])).toBe(a);
    expect(lineageOf([{ type: 'pr', ref: '1' }], ['n1', 'n2'])).not.toBe(a);
    expect(lineageOf([{ type: 'pr', ref: '1' }, { type: 'ci-run', ref: '9' }], ['n1'])).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
  });
  it('a reworded refile of a wait keeps its lineage (the objective is not part of it)', () => {
    const e = [node('n1', T0), wait('w1', T0, { objective: 'first' })];
    const l1 = waitLineage(foldProjectMomentum(KEY, e, T0).waits[0], rawRevisions(e, KEY));
    e.push(wait('w1', T0 + H, { objective: 'reworded entirely' }));
    expect(waitLineage(foldProjectMomentum(KEY, e, T0 + H).waits[0], rawRevisions(e, KEY))).toBe(l1);
  });
});

describe('probeStreak (§5)', () => {
  const L = 'a'.repeat(32);
  const rows = (rs: MomentumUnionEntry[]) => probeRows(rs, KEY);
  it('counts failed slots since the last success and the last settled ruling', () => {
    expect(probeStreak(rows([probe(L, T0 + 1, 'failed', 1), probe(L, T0 + 2, 'failed', 2)]), L, null).failed).toBe(2);
    expect(probeStreak(rows([probe(L, T0 + 1, 'failed', 1), probe(L, T0 + 2, 'ok', 2), probe(L, T0 + 3, 'failed', 3)]), L, null).failed).toBe(1);
    expect(probeStreak(rows([probe(L, T0 + 1, 'failed', 1), probe(L, T0 + 3, 'failed', 3)]), L, T0 + 2).failed).toBe(1);
  });
  it('several sources failing in one slot are one failed probe; another lineage does not count', () => {
    const st = probeStreak(rows([probe(L, T0 + 1, 'failed', 1, 'pr:1'), probe(L, T0 + 1, 'failed', 1, 'ci-run:9'), probe('b'.repeat(32), T0 + 2, 'failed', 2)]), L, null);
    expect(st).toMatchObject({ failed: 1, firstFailedAt: T0 + 1, lastFailedAt: T0 + 1 });
  });
  it('a probe written by anyone but the server is ignored', () => {
    expect(probeRows([rec('source-probe', 'project-session', T0, { lineage: L, sourceId: 'pr:1', slot: 1, outcome: 'failed', at: T0 })], KEY)).toEqual([]);
  });
});

describe('nodeHeldSince: a chain of waits (§1)', () => {
  it('overlapping waits merge into one stretch; a released stretch with a gap does not', () => {
    const chain = [node('n1', T0), wait('w1', T0), wait('w2', T0 + 3 * DAY, { evidence: [{ type: 'pr', ref: '5000' }] })];
    chain.push(judged(chain, 'w1', T0 + 4 * DAY, { n1: 'not-blocking' }));
    expect(nodeHeldSince(rawRevisions(chain, KEY), judgeRows(chain, KEY), 'n1', T0 + 8 * DAY, true)).toBe(T0);
    const gap = [node('n1', T0), wait('w1', T0), wait('w2', T0 + 5 * DAY, { evidence: [{ type: 'pr', ref: '5000' }] })];
    gap.push(judged(gap, 'w1', T0 + 2 * DAY, { n1: 'not-blocking' }));
    expect(nodeHeldSince(rawRevisions(gap, KEY), judgeRows(gap, KEY), 'n1', T0 + 8 * DAY, true)).toBe(T0 + 5 * DAY);
  });
  it('null when the node is not held now', () => {
    const e = [node('n1', T0), wait('w1', T0)];
    expect(nodeHeldSince(rawRevisions(e, KEY), judgeRows(e, KEY), 'n1', T0 + DAY, false)).toBeNull();
  });
});

describe('computeWaitStates: counting and coverage (§1)', () => {
  it('a settled judge-written blocks covering the only runnable node: all-held', () => {
    const st = states(held(), T0 + MIN);
    expect(st).toMatchObject({ facet: 'all-held', runnable: ['n1'], covered: ['n1'], uncovered: [] });
    expect(st.waits[0]).toMatchObject({ counts: true, why: null, covers: ['n1'] });
  });
  it('a wait no look has settled covers nothing: the node is uncovered and there is no facet', () => {
    const e = [node('n1', T0), wait('w1', T0)];
    expect(states(e, T0 + MIN)).toMatchObject({ facet: null, uncovered: ['n1'] });
    e.push(judged(e, 'w1', T0 + MIN, { n1: 'couldnt-check' }, { couldNotCheck: 'evidence-unreadable' }));
    expect(states(e, T0 + 2 * MIN).waits[0].why).toBe('not-settled');
  });
  it('an objective-only ruling is provisional: it never counts', () => {
    const e = [node('n1', T0), wait('w1', T0)];
    e.push(judged(e, 'w1', T0 + MIN, { n1: 'blocks' }, { objectiveOnly: true }));
    expect(states(e, T0 + 2 * MIN).waits[0].why).toBe('not-settled');
  });
  it('the ruling horizon: counts until 72 h after the latest settled ruling, not at it', () => {
    expect(states(held(), T0 + 72 * H - 1).facet).toBe('all-held');
    const st = states(held(), T0 + 72 * H);
    expect(st.facet).toBeNull(); expect(st.waits[0]).toMatchObject({ why: 'horizon', horizonAt: T0 + 72 * H });
  });
  it('the review deadline is a horizon too, when it is sooner', () => {
    const e = held({ reviewDeadline: new Date(T0 + 10 * H).toISOString() });
    expect(states(e, T0 + 10 * H - 1).facet).toBe('all-held');
    expect(states(e, T0 + 10 * H).waits[0].why).toBe('horizon');
  });
  it('the lineage horizon: 7 days from the lineage\'s first filing, whatever the waitId or wording', () => {
    const e = [node('n1', T0 - MIN), wait('w1', T0 - MIN)];
    e.push(judged(e, 'w1', T0, { n1: 'blocks' }));
    e.push(wait('w9', T0 + 6 * DAY, { objective: 'a fresh filing of the same thing' })); // same evidence and nodes
    e.push(judged(e, 'w9', T0 + 6 * DAY + MIN, { n1: 'blocks' }));
    e.push(judged(e, 'w1', T0 + 6 * DAY + MIN, { n1: 'blocks' }));
    expect(states(e, T0 + 7 * DAY - 2 * MIN).facet).toBe('all-held');
    expect(states(e, T0 + 7 * DAY).facet).toBeNull();
    expect(states(e, T0 + 7 * DAY).waits.every((w) => w.why === 'horizon')).toBe(true);
  });
  it('the 7-day node cap: a node held by a chain of waits for more than 7 days stops counting', () => {
    const e = [node('n1', T0), wait('w1', T0)];
    e.push(judged(e, 'w1', T0 + MIN, { n1: 'blocks' }));
    e.push(wait('w2', T0 + 3 * DAY, { evidence: [{ type: 'pr', ref: '5000' }] }));
    e.push(judged(e, 'w1', T0 + 4 * DAY, { n1: 'not-blocking' }));
    e.push(judged(e, 'w2', T0 + 6 * DAY, { n1: 'blocks' }));
    expect(states(e, T0 + 7 * DAY).facet).toBe('all-held'); // exactly 7 days is not "more than"
    const st = states(e, T0 + 7 * DAY + 1);
    expect(st.facet).toBeNull(); expect(st.waits.find((w) => w.waitId === 'w2')!.why).toBe('node-held-too-long');
  });
  it('a wait naming two nodes but blocking one covers only that one; the other keeps the Chief of Staff\'s assessment', () => {
    const e = [node('n1', T0), node('n2', T0), wait('w1', T0, { holds: ['n1', 'n2'] })];
    e.push(judged(e, 'w1', T0 + MIN, { n1: 'blocks', n2: 'not-blocking' }));
    expect(states(e, T0 + 2 * MIN)).toMatchObject({ facet: null, covered: ['n1'], uncovered: ['n2'] });
  });
  it('S12a keeps an owner-held node uncovered even after a confirmed judge record', () => {
    const e = [node('n1', T0), wait('w1', T0, { accountableParty: 'owner' })];
    e.push(judged(e, 'w1', T0 + MIN, { n1: 'blocks' }));
    expect(states(e, T0 + 2 * MIN).waits[0].why).toBe('owner-wait');
    e.push(judged(e, 'w1', T0 + 2 * MIN, { n1: 'blocks' }, { ownerConfirm: 'couldnt-check' }));
    expect(states(e, T0 + 3 * MIN).facet).toBeNull();
    e.push(judged(e, 'w1', T0 + 3 * MIN, { n1: 'blocks' }, { ownerConfirm: 'confirmed', ownerAction: { kind: 'instruction', service: 'apple-developer', instruction: 'Scan your passport' } }));
    expect(states(e, T0 + 4 * MIN)).toMatchObject({ facet: null, covered: [], uncovered: ['n1'] });
  });
  it('a self-judged keep during a recorded outage counts only when the judge\'s last ruling before it was blocks', () => {
    const outage = rec('momentum-state', 'server', T0, { kind: 'judge-outage', streak: 3, openSince: T0, lastProbeAt: null, frozen: false, outageId: 1, event: 'opened', at: new Date(T0).toISOString() }, MOMENTUM_AGENT_KEY);
    const self = (e: MomentumUnionEntry[], at: number) => judged(e, 'w1', at, { n1: 'blocks' }, { selfJudged: true, outageId: 1, expiresAt: new Date(at + H).toISOString() }, 'project-session');
    const withPrior = [outage, ...held()];
    withPrior.push(self(withPrior, T0 + 10 * MIN));
    expect(states(withPrior, T0 + 20 * MIN).facet).toBe('all-held');
    const noPrior = [outage, node('n1', T0), wait('w1', T0)];
    noPrior.push(self(noPrior, T0 + 10 * MIN));
    expect(states(noPrior, T0 + 20 * MIN).waits[0].why).toBe('not-settled');
    const priorReleased = [outage, node('n1', T0 - MIN), wait('w1', T0 - MIN, { holds: ['n1'] })];
    priorReleased.push(judged(priorReleased, 'w1', T0, { n1: 'couldnt-check' }, { couldNotCheck: 'model-error' }));
    priorReleased.push(self(priorReleased, T0 + 10 * MIN));
    expect(states(priorReleased, T0 + 20 * MIN).facet).toBeNull();
  });
  it('a facet needs a non-empty runnable set: a root with nothing runnable gets the root-idle look, never a facet', () => {
    const e = [node('r', T0, { dependsOn: ['c'] }), node('c', T0, { parentId: 'r', dependsOn: ['r'] })];
    const idle = foldProjectMomentum(KEY, e, T0 + MIN).waits.find((w) => w.synthetic === 'root-idle');
    expect(idle).toBeTruthy();
    e.push(judged(e, idle!.waitId, T0 + MIN, { r: 'blocks' }));
    const st = states(e, T0 + 2 * MIN);
    expect(st).toMatchObject({ facet: null, runnable: [] });
    expect(st.waits.find((w) => w.waitId === idle!.waitId)!.why).toBe('root-idle');
  });
});

describe('computeWaitStates: last verified, budget, unknown (§4, §5)', () => {
  it('from the first failed probe after the last settled ruling, "last verified at" its time; none before', () => {
    const e = held();
    const lineage = states(e, T0 + MIN).waits[0].lineage;
    expect(states(e, T0 + MIN).waits[0].lastVerifiedAt).toBeNull();
    e.push(probe(lineage, T0 + 3 * MIN, 'failed', 1));
    expect(states(e, T0 + 4 * MIN).waits[0]).toMatchObject({ lastVerifiedAt: new Date(T0).toISOString(), probeStreak: 1, unknown: false, counts: true });
  });
  it('three failed probes: the held node reads unknown and the settled blocks lapses (it stops counting, it is still held)', () => {
    const e = held();
    const lineage = states(e, T0 + MIN).waits[0].lineage;
    e.push(probe(lineage, T0 + 3 * MIN, 'failed', 1), probe(lineage, T0 + 6 * MIN, 'failed', 2));
    expect(states(e, T0 + 7 * MIN).unknownNodes).toEqual([]);
    e.push(probe(lineage, T0 + 12 * MIN, 'failed', 4));
    const st = states(e, T0 + 13 * MIN);
    expect(st).toMatchObject({ facet: null, unknownNodes: ['n1'], unknownSources: ['pr:4078'] });
    expect(st.waits[0]).toMatchObject({ unknown: true, why: 'unknown', probeStreak: 3 });
    expect(foldProjectMomentum(KEY, e, T0 + 13 * MIN).nodes[0].runnable).toBe(false);
  });
  it('a later settled ruling resets the streak', () => {
    const e = held();
    const lineage = states(e, T0 + MIN).waits[0].lineage;
    e.push(probe(lineage, T0 + 3 * MIN, 'failed', 1), probe(lineage, T0 + 6 * MIN, 'failed', 2), probe(lineage, T0 + 12 * MIN, 'failed', 4));
    e.push(judged(e, 'w1', T0 + 13 * MIN, { n1: 'blocks' }));
    expect(states(e, T0 + 14 * MIN).waits[0]).toMatchObject({ probeStreak: 0, unknown: false, counts: true });
    expect(settledByLineage(e, KEY).get(lineage)).toBe(T0 + 13 * MIN);
  });
  it('a missed recheck for budget reasons shows "not rechecked (budget)" and never counts toward the streak', () => {
    const e = held();
    e.push(judged(e, 'w1', T0 + H, { n1: 'couldnt-check' }, { couldNotCheck: BUDGET_SKIP_REASON }));
    const ws = states(e, T0 + H + MIN).waits[0];
    expect(ws).toMatchObject({ notRechecked: 'budget', probeStreak: 0, counts: true });
    e.push(judged(e, 'w1', T0 + 2 * H, { n1: 'blocks' }));
    expect(states(e, T0 + 2 * H + MIN).waits[0].notRechecked).toBeNull();
  });
});

describe('planProbeWrites (§5)', () => {
  const L = 'a'.repeat(32);
  const plan = (rows: ProbeRow[], read: { ok: boolean; reason?: string }, now: number, slot: number, settled = new Map<string, number>()) =>
    planProbeWrites({ conversationKey: KEY, waits: [{ lineage: L, sourceIds: ['pr:4078'] }], reads: new Map([['pr:4078', read]]), rows, settled, now, slot });
  const row = (at: number, slot: number, outcome: 'failed' | 'ok' = 'failed'): ProbeRow => ({ lineage: L, sourceId: 'pr:4078', slot, outcome, at });
  it('a failed read writes one record per slot until the streak reaches 3', () => {
    expect(plan([], { ok: false, reason: 'offline' }, T0, 1)).toEqual([{ keyParts: ['probe', L, 'pr:4078', '1', 'failed'], body: { lineage: L, sourceId: 'pr:4078', slot: 1, outcome: 'failed', reason: 'offline', at: T0 } }]);
    expect(plan([row(T0, 1), row(T0 + MIN, 2)], { ok: false }, T0 + 2 * MIN, 3)).toHaveLength(1);
    expect(plan([row(T0, 1)], { ok: false }, T0 + MIN, 1)).toEqual([]); // that slot already counts
  });
  it('past the streak, at most one per source per day', () => {
    const three = [row(T0, 1), row(T0 + MIN, 2), row(T0 + 2 * MIN, 3)];
    expect(plan(three, { ok: false }, T0 + 6 * H, 100)).toEqual([]);
    expect(plan(three, { ok: false }, T0 + 2 * MIN + DAY, 9999)).toHaveLength(1);
  });
  it('the first success after a failure writes one ok record; a success with no failure writes nothing', () => {
    expect(plan([row(T0, 1)], { ok: true }, T0 + MIN, 2)[0].body).toMatchObject({ outcome: 'ok' });
    expect(plan([], { ok: true }, T0 + MIN, 2)).toEqual([]);
    expect(plan([row(T0, 1), row(T0 + MIN, 2, 'ok')], { ok: true }, T0 + 2 * MIN, 3)).toEqual([]);
  });
  it('a source id over 200 characters is stored in its bounded form, and the once-a-day limit still holds for it', () => {
    const long = `message-ref:${'x'.repeat(300)}`;
    const first = planProbeWrites({ conversationKey: KEY, waits: [{ lineage: L, sourceIds: [long] }], reads: new Map([[long, { ok: false }]]), rows: [], settled: new Map(), now: T0, slot: 1 });
    const stored = String(first[0].body.sourceId);
    expect(stored).toHaveLength(200); expect(stored).toBe(storedSourceId(long)); expect(storedSourceId('pr:1')).toBe('pr:1');
    const three: ProbeRow[] = [1, 2, 3].map((slot) => ({ lineage: L, sourceId: stored, slot, outcome: 'failed', at: T0 + slot }));
    expect(planProbeWrites({ conversationKey: KEY, waits: [{ lineage: L, sourceIds: [long] }], reads: new Map([[long, { ok: false }]]), rows: three, settled: new Map(), now: T0 + 6 * H, slot: 50 })).toEqual([]);
  });
  it('a healthy source cannot reset a failing sibling across probe order or lease handoff', () => {
    const ci = 'ci-run:9';
    const pr = 'pr:4078';
    const run = (sourceIds: string[]) => {
      const rows: ProbeRow[] = [row(T0, 0)];
      for (const slot of [1, 2, 3]) {
        const priorLease = slot === 2 ? [...rows].reverse() : rows;
        const writes = planProbeWrites({
          conversationKey: KEY, waits: [{ lineage: L, sourceIds }],
          reads: new Map([[pr, { ok: true }], [ci, { ok: false }]]),
          rows: priorLease, settled: new Map(), now: T0 + slot * MIN, slot,
        });
        for (const write of writes) rows.push(write.body as unknown as ProbeRow);
      }
      expect(rows.filter((entry) => entry.sourceId === pr && entry.outcome === 'ok')).toHaveLength(1);
      return probeStreak(rows, L, null);
    };
    expect(run([pr, ci])).toMatchObject({ failed: 3, firstFailedAt: T0 + MIN, lastFailedAt: T0 + 3 * MIN });
    expect(run([ci, pr])).toEqual(run([pr, ci]));
  });
  it('does not record a budget refusal as failed evidence', () => {
    expect(plan([], { ok: false, reason: 'no-spend-block' }, T0, 1)).toEqual([]);
  });
  it('canonicalizes duplicate probe times before applying a settled ruling', () => {
    const entries = [
      probe(L, T0 + 1, 'failed', 1), probe(L, T0 + 3, 'failed', 1),
      probe(L, T0 + 4, 'failed', 2), probe(L, T0 + 5, 'failed', 3),
    ];
    const fold = (records: typeof entries) => probeStreak(probeRows(records, KEY), L, T0 + 2);
    expect(fold(entries)).toMatchObject({ failed: 2, firstFailedAt: T0 + 4 });
    expect(fold([...entries].reverse())).toEqual(fold(entries));
  });
  it('a reason with line breaks is stored on one line', () => {
    expect(plan([], { ok: false, reason: 'gh failed:\nHTTP 502\r\nretry' }, T0, 1)[0].body.reason).toBe('gh failed: HTTP 502 retry');
  });
  it('a source not read this pass writes nothing; two lineages on one source each get their own record', () => {
    expect(planProbeWrites({ conversationKey: KEY, waits: [{ lineage: L, sourceIds: ['pr:1'] }], reads: new Map([['pr:2', { ok: false }]]), rows: [], settled: new Map(), now: T0, slot: 1 })).toEqual([]);
    const two = planProbeWrites({ conversationKey: KEY, waits: [{ lineage: L, sourceIds: ['pr:1'] }, { lineage: 'b'.repeat(32), sourceIds: ['pr:1'] }, { lineage: L, sourceIds: ['pr:1'] }], reads: new Map([['pr:1', { ok: false }]]), rows: [], settled: new Map(), now: T0, slot: 1 });
    expect(two.map((w) => w.body.lineage)).toEqual([L, 'b'.repeat(32)]);
  });
});

describe('clampWaitStateLimits', () => {
  it('horizons clamped to [24 h, 14 days]; the probe count can only tighten', () => {
    expect(clampWaitStateLimits(undefined)).toEqual(WAIT_STATE_LIMITS);
    expect(clampWaitStateLimits({ rulingHorizonHours: 1, lineageHorizonDays: 30, nodeHeldCapDays: 0 })).toMatchObject({ rulingHorizonMs: 24 * H, lineageHorizonMs: 14 * DAY, nodeHeldCapMs: DAY });
    expect(clampWaitStateLimits({ unknownAfterFailedProbes: 10 }).unknownAfterFailedProbes).toBe(3);
    expect(clampWaitStateLimits({ unknownAfterFailedProbes: 2 }).unknownAfterFailedProbes).toBe(2);
  });
});
