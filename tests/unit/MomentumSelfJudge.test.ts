import { describe, it, expect } from 'vitest';
import { MomentumOutageRecorder } from '../../src/core/MomentumOutageRecorder.js';
import { decideSelfJudgedWait, decideSelfJudgedDone, evaluateTripwire, planSelfJudgment, parseSelfJudgmentRequest, tripwireInputsFromUnion } from '../../src/core/MomentumSelfJudge.js';

const MIN = 60_000;
const T0 = Date.parse('2026-11-29T00:00:00Z');
function openOutage(at = T0) { const r = new MomentumOutageRecorder(); for (let i = 0; i < 3; i++) r.record('timeout', at); return r; }

const goodDone = {
  node: { nodeId: 'n1', parentId: 'root', checkAccepted: true, acceptanceHash: 'h1', doneItemOwnerConfirms: false },
  checkResults: [{ acceptanceHash: 'h1', passed: true, writerRole: 'origin-runner', artifactHash: 'a' }],
  acceptedAt: T0 - 60 * MIN,
};

describe('self-judged waits', () => {
  it('refused without an open outage', () => {
    expect(decideSelfJudgedWait({ waitId: 'w', verdict: 'keep', previousRecheckAt: null, renewal: false }, new MomentumOutageRecorder(), T0, 3 * MIN)).toEqual({ allowed: false, why: 'no-open-outage' });
  });
  it('a keep lasts to the previous recheckAt, or one interval for a never-judged wait', () => {
    const o = openOutage();
    expect(decideSelfJudgedWait({ waitId: 'w', verdict: 'keep', previousRecheckAt: '2026-11-29T00:30:00Z', renewal: false }, o, T0 + MIN, 3 * MIN)).toEqual({ allowed: true, outageId: 1, expiresAt: '2026-11-29T00:30:00.000Z' });
    expect(decideSelfJudgedWait({ waitId: 'w', verdict: 'keep', previousRecheckAt: null, renewal: false }, o, T0 + MIN, 3 * MIN)).toEqual({ allowed: true, outageId: 1, expiresAt: new Date(T0 + 4 * MIN).toISOString() });
  });
  it('after 4 hours a keep can’t be renewed, but a wait can still be ended', () => {
    const o = openOutage();
    expect(decideSelfJudgedWait({ waitId: 'w', verdict: 'keep', previousRecheckAt: null, renewal: true }, o, T0 + 241 * MIN, 3 * MIN).allowed).toBe(false);
    expect(decideSelfJudgedWait({ waitId: 'w', verdict: 'end', previousRecheckAt: null, renewal: false }, o, T0 + 241 * MIN, 3 * MIN).allowed).toBe(true);
  });
});

describe('self-judged dones', () => {
  it('allowed with a pre-outage accepted check and a passing server-written result', () => {
    expect(decideSelfJudgedDone(goodDone, openOutage(), T0 + MIN)).toEqual({ allowed: true, outageId: 1 });
  });
  it('refuses the root, owner-confirms items, unaccepted checks, checks accepted during the outage, and missing results', () => {
    const o = openOutage();
    expect(decideSelfJudgedDone({ ...goodDone, node: { ...goodDone.node, parentId: null } }, o, T0 + MIN)).toMatchObject({ why: 'root-never-self-judged' });
    expect(decideSelfJudgedDone({ ...goodDone, node: { ...goodDone.node, doneItemOwnerConfirms: true } }, o, T0 + MIN)).toMatchObject({ why: 'owner-confirms-only-through-owner' });
    expect(decideSelfJudgedDone({ ...goodDone, node: { ...goodDone.node, checkAccepted: false } }, o, T0 + MIN)).toMatchObject({ why: 'check-not-accepted' });
    expect(decideSelfJudgedDone({ ...goodDone, acceptedAt: T0 + 1 }, o, T0 + MIN)).toMatchObject({ why: 'check-accepted-during-outage' });
    expect(decideSelfJudgedDone({ ...goodDone, checkResults: [{ ...goodDone.checkResults[0], writerRole: 'project-session' }] }, o, T0 + MIN)).toMatchObject({ why: 'no-passing-server-check-result' });
    expect(decideSelfJudgedDone({ ...goodDone, checkResults: [{ ...goodDone.checkResults[0], acceptanceHash: 'old' }] }, o, T0 + MIN)).toMatchObject({ why: 'no-passing-server-check-result' });
  });
  it('refused while the outage is frozen or over 4 hours', () => {
    const o = openOutage();
    o.record('admission-refused', T0 + 5 * MIN, true);
    expect(decideSelfJudgedDone(goodDone, o, T0 + 6 * MIN)).toMatchObject({ allowed: false, why: 'outage-frozen' });
    expect(decideSelfJudgedDone(goodDone, openOutage(), T0 + 241 * MIN)).toMatchObject({ allowed: false, why: 'outage-over-limit' });
  });
});

describe('tripwire', () => {
  const base = { reviews: [], dones: [], replayReopenRate: 0, previousTrip: { wait: null, done: null }, clearedAt: { wait: null, done: null }, now: T0 };
  it('trips on more than 20% review disagreement in a week', () => {
    const reviews = [...Array(4).fill({ type: 'wait', at: T0 - MIN, agreed: true }), { type: 'wait', at: T0 - MIN, agreed: false }];
    expect(evaluateTripwire({ ...base, reviews }).wait.tripped).toBe(false); // exactly 20%
    expect(evaluateTripwire({ ...base, reviews: [...reviews, { type: 'wait', at: T0 - MIN, agreed: false }] }).wait.tripped).toBe(true);
    expect(evaluateTripwire({ ...base, reviews: [{ type: 'wait', at: T0 - 8 * 86_400_000, agreed: false }] }).wait.tripped).toBe(false);
  });
  it('trips done on a reopen rate above the replay rate (a single reopen when the replay rate is 0)', () => {
    expect(evaluateTripwire({ ...base, dones: [{ at: T0 - MIN, reopened: true }, { at: T0 - MIN, reopened: false }] }).done.tripped).toBe(true);
    expect(evaluateTripwire({ ...base, dones: [{ at: T0 - MIN, reopened: false }] }).done.tripped).toBe(false);
  });
  it('stays tripped until a maturation review clears it', () => {
    expect(evaluateTripwire({ ...base, previousTrip: { wait: T0 - MIN, done: null } }).wait).toMatchObject({ tripped: true, why: 'held-until-maturation-review' });
    expect(evaluateTripwire({ ...base, previousTrip: { wait: T0 - 2 * MIN, done: null }, clearedAt: { wait: T0 - MIN, done: null } }).wait.tripped).toBe(false);
  });
});

describe('planSelfJudgment', () => {
  const view = {
    waits: [{ waitId: 'w1', revision: 'r1', holds: ['n1', 'n2'] }],
    nodes: [{ nodeId: 'n1', parentId: 'root', checkAccepted: true, checkAcceptedAt: T0 - 60 * MIN, acceptanceHash: 'h1' }],
  };
  const base = (outage: MomentumOutageRecorder, req: unknown) => planSelfJudgment({
    view, req: parseSelfJudgmentRequest(req)!, outage, now: T0 + MIN, waitCheckIntervalMs: 3 * MIN,
    previous: () => ({ recheckAt: null, selfKeepExists: false }),
    checkResults: () => [{ acceptanceHash: 'h1', passed: true, writerRole: 'origin-runner', artifactHash: 'a' }],
    ownerConfirmsItem: () => false,
  });
  it('parses only the two request shapes', () => {
    expect(parseSelfJudgmentRequest({ kind: 'wait', waitId: 'w1', verdict: 'end' })).toEqual({ kind: 'wait', waitId: 'w1', verdict: 'end' });
    expect(parseSelfJudgmentRequest({ kind: 'wait', waitId: 'w1', verdict: 'maybe' })).toBeNull();
    expect(parseSelfJudgmentRequest({ kind: 'done', nodeId: '../x y' })).toBeNull();
  });
  it('a measured milestone waits for the judge, whatever its stored result says', () => {
    const plan = (type: string) => planSelfJudgment({ view: { waits: [], nodes: [{ nodeId: 'n1', parentId: 'root', checkAccepted: true, checkAcceptedAt: T0 - 60 * MIN, acceptanceHash: 'h1', check: { type } }] }, req: { kind: 'done', nodeId: 'n1' }, outage: openOutage(), now: T0 + MIN, waitCheckIntervalMs: 3 * MIN,
      previous: () => ({ recheckAt: null, selfKeepExists: false }), checkResults: () => goodDone.checkResults, ownerConfirmsItem: () => false });
    expect(plan('metric-reached')).toEqual({ ok: false, why: 'measured-only-through-judge' });
    expect(plan('pr-merged').ok).toBe(true);
  });
  it('without an outage, nothing is planned', () => {
    expect(base(new MomentumOutageRecorder(), { kind: 'wait', waitId: 'w1', verdict: 'end' })).toEqual({ ok: false, why: 'no-open-outage' });
  });
  it('an ended wait releases every node it holds, marked self-judged with the outage id', () => {
    const p = base(openOutage(), { kind: 'wait', waitId: 'w1', verdict: 'end' });
    expect(p).toMatchObject({ ok: true, type: 'wait-judgment', body: { waitRevision: 'r1', dispositions: { n1: 'not-blocking', n2: 'not-blocking' }, selfJudged: true, outageId: 1, provisional: true } });
  });
  it('a kept wait blocks its nodes and expires', () => {
    const p = base(openOutage(), { kind: 'wait', waitId: 'w1', verdict: 'keep' });
    expect(p).toMatchObject({ ok: true, body: { dispositions: { n1: 'blocks' }, expiresAt: new Date(T0 + 4 * MIN).toISOString() } });
  });
  it('a self-judged done is provisional and needs the floor', () => {
    expect(base(openOutage(), { kind: 'done', nodeId: 'n1' })).toMatchObject({ ok: true, type: 'done-judgment', body: { verdict: 'done', selfJudged: true, provisional: true } });
    expect(base(openOutage(), { kind: 'done', nodeId: 'nope' })).toEqual({ ok: false, why: 'unknown-node' });
  });
});

describe('tripwireInputsFromUnion', () => {
  let n = 0;
  const r = (recordType: string, writerRole: string, body: Record<string, unknown>, key = 'telegram:1') => ({ data: { recordType, writerRole, conversationKey: key, body, hlc: { physical: ++n, logical: 0, node: 'm' } } });
  it('pairs each self-judged verdict with the judge’s later ruling', () => {
    const rows = [
      r('momentum-state', 'server', { kind: 'judge-outage', streak: 3, openSince: 1, lastProbeAt: 1, frozen: false, outageId: 1, event: 'opened', at: 't' }, 'momentum:agent'),
      r('wait-judgment', 'project-session', { waitId: 'w', waitRevision: 'r1', dispositions: { a: 'not-blocking' }, outageId: 1 }),
      r('wait-judgment', 'judge', { waitId: 'w', waitRevision: 'r1', dispositions: { a: 'blocks' } }),
      r('done-judgment', 'project-session', { kind: 'done', nodeId: 'n', acceptanceHash: 'h', verdict: 'done', outageId: 1 }),
      r('done-judgment', 'judge', { kind: 'done', nodeId: 'n', acceptanceHash: 'h', verdict: 'not-done' }),
    ];
    const i = tripwireInputsFromUnion(rows, 0);
    expect(i.reviews.map((x) => [x.type, x.agreed])).toEqual([['wait', false], ['done', false]]);
    expect(i.dones.map((x) => x.reopened)).toEqual([true]);
  });
  it('reads a persisted trip so it holds', () => {
    const i = tripwireInputsFromUnion([r('momentum-state', 'server', { kind: 'tripwire', judgmentType: 'done', why: 'x', at: 't' }, 'momentum:agent')], 0);
    expect(i.previousTrip.done).not.toBeNull();
    expect(i.previousTrip.wait).toBeNull();
  });
});

describe('review fixes', () => {
  it('a self-judged done uses only the newest server-written result (an older pass never outweighs a newer failure)', () => {
    const req = { ...goodDone, checkResults: [{ acceptanceHash: 'h1', passed: true, writerRole: 'origin-runner', artifactHash: 'a', physical: 1 }, { acceptanceHash: 'h1', passed: false, writerRole: 'origin-runner', artifactHash: 'a', physical: 2 }] };
    expect(decideSelfJudgedDone(req, openOutage(), T0 + MIN)).toEqual({ allowed: false, why: 'no-passing-server-check-result' });
  });
  it('evidence from before a maturation review’s clearance never re-trips the tripwire', () => {
    const reviews = [{ type: 'wait' as const, at: T0 - 2 * MIN, agreed: false }];
    const base = { reviews, dones: [], replayReopenRate: 0, previousTrip: { wait: T0 - 3 * MIN, done: null }, now: T0 };
    expect(evaluateTripwire({ ...base, clearedAt: { wait: T0 - MIN, done: null } }).wait.tripped).toBe(false);
    expect(evaluateTripwire({ ...base, reviews: [...reviews, { type: 'wait', at: T0 - 30_000, agreed: false }], clearedAt: { wait: T0 - MIN, done: null } }).wait.tripped).toBe(true);
  });
  it('a judge couldn’t-check after a self-judged verdict is not a review', () => {
    let n = 0;
    const r = (recordType: string, writerRole: string, body: Record<string, unknown>) => ({ data: { recordType, writerRole, conversationKey: 'telegram:1', body, hlc: { physical: ++n, logical: 0, node: 'm' } } });
    const i = tripwireInputsFromUnion([
      r('wait-judgment', 'project-session', { waitId: 'w', waitRevision: 'r1', dispositions: { a: 'not-blocking' }, outageId: 1 }),
      r('wait-judgment', 'judge', { waitId: 'w', waitRevision: 'r1', dispositions: { a: 'couldnt-check' }, couldNotCheck: 'timeout' }),
    ], 0);
    expect(i.reviews).toEqual([]);
  });
});

