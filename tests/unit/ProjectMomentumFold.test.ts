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
