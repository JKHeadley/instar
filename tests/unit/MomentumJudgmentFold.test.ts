import { describe, it, expect } from 'vitest';
import { latestJudgments, waitStandings } from '../../src/core/MomentumJudgmentFold.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const NOW = Date.parse('2026-11-29T01:00:00Z');
let seq = 0;
function j(body: Record<string, unknown>, writerRole = 'judge', physical = ++seq): MomentumUnionEntry {
  return { origin: 'm1', data: { recordType: 'wait-judgment', writerRole, conversationKey: KEY, recordKey: `wj:${seq}`, op: 'put', hlc: { physical, logical: 0, node: 'm1' }, body: { waitId: 'w1', waitRevision: 'r1', ...body } } } as never;
}
const rev = () => 'r1';
const outage = (id = 1): MomentumUnionEntry => ({ origin: 'm1', data: { recordType: 'momentum-state', writerRole: 'server', conversationKey: 'momentum:agent', recordKey: `momentum-state:o${id}`, op: 'put', hlc: { physical: ++seq, logical: 0, node: 'm1' }, body: { kind: 'judge-outage', streak: 3, openSince: 1, lastProbeAt: 1, frozen: false, outageId: id, event: 'opened', at: '2026-11-29T00:00:00Z' } } } as never);

describe('latestJudgments', () => {
  it('takes the newest judge record for the current wait revision', () => {
    const m = latestJudgments([j({ dispositions: { n1: 'blocks' } }), j({ dispositions: { n1: 'not-blocking' } })], KEY, rev, NOW);
    expect(m.get('w1')!.dispositions).toEqual({ n1: 'not-blocking' });
  });
  it('ignores a judgment for an older wait revision', () => {
    expect(latestJudgments([j({ waitRevision: 'r0', dispositions: { n1: 'not-blocking' } })], KEY, rev, NOW).size).toBe(0);
  });
  it('a self-judged verdict needs an outage the server recorded, and an unexpired keep', () => {
    expect(latestJudgments([j({ dispositions: { n1: 'blocks' } }, 'project-session')], KEY, rev, NOW).size).toBe(0);
    expect(latestJudgments([j({ dispositions: { n1: 'blocks' }, outageId: 7 }, 'project-session')], KEY, rev, NOW).size).toBe(0); // id never recorded
    expect(latestJudgments([outage(), j({ dispositions: { n1: 'blocks' }, outageId: 1, expiresAt: '2026-11-29T00:59:00Z' }, 'project-session')], KEY, rev, NOW).size).toBe(0);
    expect(latestJudgments([outage(), j({ dispositions: { n1: 'blocks' }, outageId: 1, expiresAt: '2026-11-29T01:10:00Z' }, 'project-session')], KEY, rev, NOW).get('w1')!.selfJudged).toBe(true);
  });
  it('the newest record wins: a later judge verdict reviews a self-judged one', () => {
    const m = latestJudgments([outage(), j({ dispositions: { n1: 'not-blocking' }, outageId: 1 }, 'project-session'), j({ dispositions: { n1: 'blocks' } }, 'judge')], KEY, rev, NOW);
    expect(m.get('w1')!.writerRole).toBe('judge');
    const self = latestJudgments([outage(), j({ dispositions: { n1: 'blocks' } }, 'judge'), j({ dispositions: { n1: 'not-blocking' }, outageId: 1 }, 'project-session')], KEY, rev, NOW);
    expect(self.get('w1')!.selfJudged).toBe(true);
  });
  it('a judge couldn’t-check never displaces a self-judged verdict', () => {
    const m = latestJudgments([outage(), j({ dispositions: { n1: 'not-blocking' }, outageId: 1 }, 'project-session'), j({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'timeout' }, 'judge')], KEY, rev, NOW);
    expect(m.get('w1')!.selfJudged).toBe(true);
  });
  it('a judge couldn’t-check never replaces a settled judge ruling; it only moves the recheck', () => {
    const m = latestJudgments([j({ dispositions: { n1: 'not-blocking' } }), j({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'timeout', recheckAt: '2026-11-29T02:00:00Z' })], KEY, rev, NOW);
    expect(m.get('w1')!.dispositions).toEqual({ n1: 'not-blocking' });
    expect(m.get('w1')!.recheckAt).toBe('2026-11-29T02:00:00Z');
  });
  it('an objective-only ruling is provisional: never settled, and the next couldn’t-check replaces it (unknown again)', () => {
    const one = latestJudgments([j({ dispositions: { n1: 'blocks' }, objectiveOnly: true })], KEY, rev, NOW);
    expect(one.get('w1')!.everSettled).toBe(false);
    const two = latestJudgments([j({ dispositions: { n1: 'blocks' }, objectiveOnly: true }), j({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'evidence-unreadable' })], KEY, rev, NOW);
    expect(two.get('w1')!.couldNotCheck).toBe(true);
    expect(two.get('w1')!.everSettled).toBe(false);
    // An objective-only release stands through a later couldn't-check (releasing is the side that exposes a stall).
    const rel = latestJudgments([j({ dispositions: { n1: 'not-blocking' }, objectiveOnly: true }), j({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'evidence-unreadable' })], KEY, rev, NOW);
    expect(rel.get('w1')!.dispositions).toEqual({ n1: 'not-blocking' });
  });
  it('a settled blocks ruling lapses after 3 looks in a row that could not read its evidence (unknown, never covered)', () => {
    const cc = () => j({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'evidence-unreadable' });
    const two = latestJudgments([j({ dispositions: { n1: 'blocks' } }), cc(), cc()], KEY, rev, NOW);
    expect(two.get('w1')!.dispositions).toEqual({ n1: 'blocks' });
    const three = latestJudgments([j({ dispositions: { n1: 'blocks' } }), cc(), cc(), cc()], KEY, rev, NOW);
    expect(three.get('w1')!.couldNotCheck).toBe(true);
    expect(three.get('w1')!.everSettled).toBe(false);
    // Other couldn't-check reasons (a judge timeout) never make a settled ruling lapse.
    const timeouts = latestJudgments([j({ dispositions: { n1: 'blocks' } }), ...[1, 2, 3].map(() => j({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'timeout' }))], KEY, rev, NOW);
    expect(timeouts.get('w1')!.dispositions).toEqual({ n1: 'blocks' });
  });
  it('drops a record with an invalid disposition or another writer role', () => {
    expect(latestJudgments([j({ dispositions: { n1: 'maybe' } })], KEY, rev, NOW).size).toBe(0);
    expect(latestJudgments([j({ dispositions: { n1: 'not-blocking' } }, 'server')], KEY, rev, NOW).size).toBe(0);
  });
});

describe('waitStandings', () => {
  const waits = [{ waitId: 'w1', holds: ['n1', 'n2'] }, { waitId: 'w2', holds: ['n2'] }];
  it('an unjudged wait holds all its nodes', () => {
    const { standings, heldNodes } = waitStandings(waits, new Map());
    expect([...heldNodes].sort()).toEqual(['n1', 'n2']);
    expect(standings.every((s) => s.unjudged && !s.ended)).toBe(true);
  });
  it('a node is released only when every wait holding it says not-blocking; a wait ends when it blocks nothing', () => {
    const m = new Map([['w1', { waitId: 'w1', waitRevision: 'r1', dispositions: { n1: 'not-blocking' as const, n2: 'not-blocking' as const }, writerRole: 'judge' as const, selfJudged: false, couldNotCheck: false, expiresAt: null, recheckAt: null, outageId: null, hlc: { physical: 1, logical: 0, node: 'm' } as never }]]);
    const { standings, heldNodes } = waitStandings(waits, m);
    expect(standings.find((s) => s.waitId === 'w1')!.ended).toBe(true);
    expect([...heldNodes]).toEqual(['n2']); // still held by the unjudged w2
  });
  it('couldnt-check keeps the node held', () => {
    const m = new Map([['w1', { waitId: 'w1', waitRevision: 'r1', dispositions: { n1: 'couldnt-check' as const, n2: 'not-blocking' as const }, writerRole: 'judge' as const, selfJudged: false, couldNotCheck: false, expiresAt: null, recheckAt: null, outageId: null, hlc: { physical: 1, logical: 0, node: 'm' } as never }]]);
    expect(waitStandings([waits[0]], m).heldNodes.has('n1')).toBe(true);
  });
});

describe('S12 §0: the judge\'s structured answers on the standing judgment', () => {
  it('a judge record carries its answers; an invalid one is dropped as unanswered', () => {
    const m = latestJudgments([j({ dispositions: { n1: 'blocks' }, ownerConfirm: 'confirmed', ownerAction: { kind: 'instruction', service: 'apple-developer', instruction: 'Scan your passport' }, agentFixable: null })], KEY, rev, NOW);
    expect(m.get('w1')!.answers).toEqual({ ownerConfirm: 'confirmed', ownerAction: { kind: 'instruction', service: 'apple-developer', instruction: 'Scan your passport' }, agentFixable: null });
    expect(latestJudgments([j({ dispositions: { n1: 'blocks' }, ownerConfirm: 'probably' })], KEY, rev, NOW).get('w1')!.answers).toBeUndefined();
    expect(latestJudgments([j({ dispositions: { n1: 'blocks' } })], KEY, rev, NOW).get('w1')!.answers).toBeUndefined();
  });
  it('answers on a record not written by the judge count for nothing', () => {
    const m = latestJudgments([outage(), j({ dispositions: { n1: 'blocks' }, outageId: 1, expiresAt: '2026-11-29T01:10:00Z', ownerConfirm: 'confirmed' }, 'project-session')], KEY, rev, NOW);
    expect(m.get('w1')!.selfJudged).toBe(true);
    expect(m.get('w1')!.answers).toBeUndefined();
  });
});
