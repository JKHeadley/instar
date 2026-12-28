import { describe, it, expect } from 'vitest';
import { foldProjectMomentum, cycleMembers, type MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { acceptanceHash, validateNodeRevision } from '../../src/core/ProjectMomentumRecords.js';

const KEY = 'telegram:150870';
let tick = 0;
const hlc = () => ({ physical: 1_700_000_000_000 + ++tick, logical: 0, node: 'm1' });

function nodeBody(id: string, over: Record<string, unknown> = {}) {
  return {
    conversationKey: KEY, nodeId: id, parentId: null, title: `node ${id}`, result: `result ${id}`,
    check: { type: 'pr-merged', spec: '1' }, target: '2026-11-29T19:00:00Z', forecast: 'soon',
    status: 'active', confidence: 'medium', dependsOn: [], ...over,
  };
}
const rec = (recordType: string, body: Record<string, unknown>, writerRole = 'project-session', key = KEY): MomentumUnionEntry => ({
  origin: 'm1',
  data: { recordType, writerRole, conversationKey: key, body, recordKey: `${recordType}:x${tick}`, hlc: hlc(), op: 'put' },
});

describe('foldProjectMomentum', () => {
  it('takes the newest revision of each node', () => {
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a', { title: 'old' })), rec('milestone-node', nodeBody('a', { title: 'new' }))]);
    expect(v.nodes).toHaveLength(1);
    expect(v.nodes[0].title).toBe('new');
  });

  it('ignores records for other projects and malformed replicas', () => {
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a'), 'project-session', 'telegram:1'), rec('milestone-node', { ...nodeBody('b'), status: 'done' })]);
    expect(v.nodes).toHaveLength(0);
  });

  it('derives done only from a judge record for the current acceptance hash (§3.1, §5.2)', () => {
    const body = nodeBody('a');
    const hash = acceptanceHash(validateNodeRevision(body));
    const judged = foldProjectMomentum(KEY, [rec('milestone-node', body), rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done' }, 'judge')]);
    expect(judged.nodes[0].status).toBe('done');
    // A changed result changes the hash, so the old verdict no longer applies.
    const changed = foldProjectMomentum(KEY, [rec('milestone-node', body), rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done' }, 'judge'), rec('milestone-node', nodeBody('a', { result: 'something else' }))]);
    expect(changed.nodes[0].status).toBe('active');
  });

  it('dates a completion by the first ruling for the node as it stands; reopened it has none, changed back it has the first again', () => {
    const body = nodeBody('a'); const hash = acceptanceHash(validateNodeRevision(body));
    const done = () => rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done' }, 'judge');
    const first = done(); const at = new Date((first.data.hlc as { physical: number }).physical).toISOString();
    const when = (...e: MomentumUnionEntry[]) => foldProjectMomentum(KEY, e).nodes[0].completedAt;
    const node = rec('milestone-node', body);
    expect(when(node)).toBe(null);
    expect(when(node, done(), first)).toBe(at);
    const other = rec('milestone-node', nodeBody('a', { result: 'something else' }));
    expect(when(node, first, other)).toBe(null);
    expect(when(node, first, other, rec('milestone-node', body))).toBe(at);
    expect(when(node, rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done' }, 'project-session'))).toBe(null);
  });
  it('does not count a self-judged done as done (it stays provisional, §5.3)', () => {
    const body = nodeBody('a');
    const hash = acceptanceHash(validateNodeRevision(body));
    const v = foldProjectMomentum(KEY, [rec('milestone-node', body), rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done' }, 'project-session')]);
    expect(v.nodes[0].status).toBe('active');
  });

  it('clears checkAccepted when the acceptance hash changes', () => {
    const body = nodeBody('a');
    const hash = acceptanceHash(validateNodeRevision(body));
    const acc = rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'accept-check', verdict: 'accepted' }, 'judge');
    expect(foldProjectMomentum(KEY, [rec('milestone-node', body), acc]).nodes[0].checkAccepted).toBe(true);
    expect(foldProjectMomentum(KEY, [rec('milestone-node', body), acc, rec('milestone-node', nodeBody('a', { check: { type: 'ci-green', spec: '1' } }))]).nodes[0].checkAccepted).toBe(false);
  });

  it('counts a check acceptance only from the judge, never from a session record', () => {
    const body = nodeBody('a');
    const hash = acceptanceHash(validateNodeRevision(body));
    const v = foldProjectMomentum(KEY, [rec('milestone-node', body), rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'accept-check', verdict: 'accepted' }, 'project-session')]);
    expect(v.nodes[0].checkAccepted).toBe(false);
  });

  it('marks nodes in a dependency cycle not runnable, and drops no edge (§1 Bounds)', () => {
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a', { dependsOn: ['b'] })), rec('milestone-node', nodeBody('b', { dependsOn: ['a'] })), rec('milestone-node', nodeBody('c'))]);
    expect(v.cycleNodes).toEqual(['a', 'b']);
    expect(v.nodes.find((n) => n.nodeId === 'a')!.runnable).toBe(false);
    expect(v.nodes.find((n) => n.nodeId === 'a')!.dependsOn).toEqual(['b']);
    expect(v.nodes.find((n) => n.nodeId === 'c')!.runnable).toBe(true);
  });

  it('a node is runnable only once its local dependencies are done', () => {
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), rec('milestone-node', nodeBody('b', { dependsOn: ['a'] }))]);
    expect(v.nodes.find((n) => n.nodeId === 'b')!.runnable).toBe(false);
  });

  it('is the same on every replica whatever the arrival order', () => {
    tick = 0;
    const rows = [rec('milestone-node', nodeBody('a', { title: 'one' })), rec('milestone-node', nodeBody('a', { title: 'two' })), rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o', accountableParty: 'owner', reason: 'external', holds: ['a'], evidence: [], reviewDeadline: '2026-11-30T00:00:00Z' })];
    const forward = foldProjectMomentum(KEY, rows);
    const backward = foldProjectMomentum(KEY, [...rows].reverse());
    expect(backward).toEqual(forward);
  });
});

describe('cycleMembers', () => {
  it('finds self-loops and multi-node cycles, and ignores edges to unknown nodes', () => {
    expect([...cycleMembers(new Map([['a', ['a']]]))]).toEqual(['a']);
    expect([...cycleMembers(new Map([['a', ['x']], ['b', []]]))]).toEqual([]);
    expect([...cycleMembers(new Map([['a', ['b']], ['b', ['c']], ['c', ['a']]]))].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('foldProjectMomentum — wait judgments (S4)', () => {
  const waitBody = (over: Record<string, unknown> = {}) => ({ conversationKey: KEY, waitId: 'w1', objective: 'vendor reply', accountableParty: 'outside-party', reason: 'external', holds: ['a'], evidence: [{ type: 'pr', ref: '1' }], reviewDeadline: '2026-11-30T00:00:00Z', ...over });

  it('an unjudged wait holds its nodes, so they are not runnable', () => {
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), rec('momentum-wait', waitBody())]);
    expect(v.nodes[0]).toMatchObject({ heldByWait: true, runnable: false });
    expect(v.waits[0].standing).toEqual({ ended: false, blockedNodes: ['a'], unjudged: true, recheckAt: null });
  });

  it('a judge verdict of not-blocking for the current revision ends the wait and frees the node', () => {
    const w = rec('momentum-wait', waitBody());
    const rev = `${(w.data.hlc as { physical: number }).physical}.0.m1`;
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w, rec('wait-judgment', { waitId: 'w1', waitRevision: rev, dispositions: { a: 'not-blocking' } }, 'judge')]);
    expect(v.waits[0].standing.ended).toBe(true);
    expect(v.nodes[0]).toMatchObject({ heldByWait: false, runnable: true });
  });

  it('a verdict for an older wait revision no longer counts once the project revises the wait', () => {
    const w1 = rec('momentum-wait', waitBody());
    const rev1 = `${(w1.data.hlc as { physical: number }).physical}.0.m1`;
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w1, rec('wait-judgment', { waitId: 'w1', waitRevision: rev1, dispositions: { a: 'not-blocking' } }, 'judge'), rec('momentum-wait', waitBody({ objective: 'new reason', evidence: [{ type: 'pr', ref: '2' }] }))]);
    expect(v.waits[0].standing.unjudged).toBe(true);
    expect(v.nodes[0].runnable).toBe(false);
  });

  it('a wait filed again unchanged after the judge ended it covers nothing until judged (§4.1)', () => {
    const w1 = rec('momentum-wait', waitBody());
    const rev1 = `${(w1.data.hlc as { physical: number }).physical}.0.m1`;
    const ended = rec('wait-judgment', { waitId: 'w1', waitRevision: rev1, dispositions: { a: 'not-blocking' } }, 'judge');
    const same = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w1, ended, rec('momentum-wait', waitBody({ objective: 'still waiting, honest' }))]);
    expect(same.waits[0].standing.unjudged).toBe(true);
    expect(same.nodes[0].runnable).toBe(true);
    // The same evidence under a new wait id is the same wait.
    const renamed = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w1, ended, rec('momentum-wait', waitBody({ waitId: 'w2' }))]);
    expect(renamed.nodes[0].runnable).toBe(true);
    // Holding another node too: the released node stays uncovered, the new one is held until the first look.
    const wider = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), rec('milestone-node', nodeBody('b')), w1, ended, rec('momentum-wait', waitBody({ holds: ['a', 'b'] }))]);
    expect(wider.nodes.find((n) => n.nodeId === 'a')!.runnable).toBe(true);
    expect(wider.nodes.find((n) => n.nodeId === 'b')!.runnable).toBe(false);
    // Repeating the evidence ref, or new evidence the ended look didn't see: the same ref repeated is still a subset.
    const dup = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w1, ended, rec('momentum-wait', waitBody({ evidence: [{ type: 'pr', ref: '1' }, { type: 'pr', ref: '1' }] }))]);
    expect(dup.nodes[0].runnable).toBe(true);
    const fresh = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w1, ended, rec('momentum-wait', waitBody({ evidence: [{ type: 'pr', ref: '1' }, { type: 'pr', ref: '2' }] }))]);
    expect(fresh.nodes[0].runnable).toBe(false);
  });

  it('a session’s own verdict without a recorded outage counts for nothing', () => {
    const w = rec('momentum-wait', waitBody());
    const rev = `${(w.data.hlc as { physical: number }).physical}.0.m1`;
    const v = foldProjectMomentum(KEY, [rec('milestone-node', nodeBody('a')), w, rec('wait-judgment', { waitId: 'w1', waitRevision: rev, dispositions: { a: 'not-blocking' } }, 'project-session')]);
    expect(v.nodes[0].runnable).toBe(false);
  });
});

describe('foldProjectMomentum — self-judged dones (§5.3)', () => {
  it('a self-judged done under a recorded outage is done, provisionally; the judge’s not-done reopens it', () => {
    const body = nodeBody('a', { parentId: 'root' });
    const hash = acceptanceHash(validateNodeRevision(body));
    const self = rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done', outageId: 1 }, 'project-session');
    expect(foldProjectMomentum(KEY, [rec('milestone-node', body), self]).nodes[0].status).toBe('active'); // no recorded outage: counts for nothing
    const o = rec('momentum-state', { kind: 'judge-outage', streak: 3, openSince: 1, lastProbeAt: 1, frozen: false, outageId: 1, event: 'opened', at: 't' }, 'server', 'momentum:agent');
    const v = foldProjectMomentum(KEY, [o, rec('milestone-node', body), self]);
    expect(v.nodes[0]).toMatchObject({ status: 'done', doneProvisional: true });
    const reopened = foldProjectMomentum(KEY, [o, rec('milestone-node', body), self, rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'not-done' }, 'judge')]);
    expect(reopened.nodes[0]).toMatchObject({ status: 'active', doneProvisional: false });
    const confirmed = foldProjectMomentum(KEY, [o, rec('milestone-node', body), self, rec('done-judgment', { nodeId: 'a', acceptanceHash: hash, kind: 'done', verdict: 'done' }, 'judge')]);
    expect(confirmed.nodes[0]).toMatchObject({ status: 'done', doneProvisional: false });
  });
  it('the root is never done by a self-judged verdict', () => {
    const body = nodeBody('r');
    const hash = acceptanceHash(validateNodeRevision(body));
    const v = foldProjectMomentum(KEY, [rec('milestone-node', body), rec('done-judgment', { nodeId: 'r', acceptanceHash: hash, kind: 'done', verdict: 'done', outageId: 1 }, 'project-session')]);
    expect(v.nodes[0].status).toBe('active');
  });
  it('a provisional done never moves the root', () => {
    const child = nodeBody('c', { parentId: 'r' });
    const root = nodeBody('r', { dependsOn: ['c'] });
    const hash = acceptanceHash(validateNodeRevision(child));
    const o = rec('momentum-state', { kind: 'judge-outage', streak: 3, openSince: 1, lastProbeAt: 1, frozen: false, outageId: 1, event: 'opened', at: 't' }, 'server', 'momentum:agent');
    const v = foldProjectMomentum(KEY, [o, rec('milestone-node', child), rec('milestone-node', root), rec('done-judgment', { nodeId: 'c', acceptanceHash: hash, kind: 'done', verdict: 'done', outageId: 1 }, 'project-session')]);
    expect(v.nodes.find((n) => n.nodeId === 'c')!.doneProvisional).toBe(true);
    expect(v.nodes.find((n) => n.nodeId === 'r')!.dependenciesMet).toBe(false);
  });
});

