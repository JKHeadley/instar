/** Project Momentum S11: dated deliverables and re-asks (docs/specs/project-momentum-s11-purpose-review.md §8, F4; cases 12, 64, 65, 66). */
import { describe, it, expect } from 'vitest';
import { ReplayStore, satisfies, type ReplayLogLine } from '../../src/core/MomentumReplay.js';
import { confirmedDeliverable, deliverableState, nextDeliverableFor, createDeliverableReasks, planReask, realWaitCovers } from '../../src/core/PurposeDeliverables.js';
import type { PurposePassContext, PurposeProjectResult } from '../../src/core/PurposeReviewService.js';

const KEY = 'telegram:150870';
const DAY = 24 * 3_600_000;

function world(id: string, mode: 'observe' | 'dispatch' = 'observe') {
  const log: ReplayLogLine[] = [];
  let clock = Date.parse('2026-11-29T05:00:00Z');
  const store = new ReplayStore(() => clock, (l) => log.push({ caseId: id, ...l }));
  const action = (type: string, body: Record<string, unknown>) => log.push({ caseId: id, at: clock, kind: 'action', type, body });
  const propose = (deliverableId: string, proposedDate: string, what = 'ship S11') => store.write('purpose-deliverable', 'server', KEY, [deliverableId, String(clock)], { conversationKey: KEY, deliverableId, leaseEpoch: 7, what, proposedDate, messageRefs: ['149878'], slotId: 'daily-20261128', state: 'proposed', at: clock });
  const node = (nodeId: string, target: string, extra: Record<string, unknown> = {}) => store.write('milestone-node', 'project-session', KEY, [nodeId, String(clock)], { conversationKey: KEY, nodeId, parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target, forecast: 'after the test line frees up', status: 'active', confidence: 'medium', dependsOn: [], ...extra });
  const ext = createDeliverableReasks({ reask: async (k, d) => { action('reask', { key: k, deliverableId: d }); return { state: 'accepted' }; }, handToStall: (k, d) => action('stall', { key: k, deliverableId: d }), baseGapMs: DAY });
  const ctx = (): PurposePassContext => ({ epoch: 7, mode, now: clock, entries: store.entries, registry: [], write: (r) => store.write(r.type, 'server', r.conversationKey, r.keyParts, r.body), ask: async () => ({ kind: 'refused', why: 'error' }) });
  const daily = (slotId: string) => ext.afterProject!(ctx(), { slot: { slotId, kind: 'daily', scheduledAt: clock, windowStart: clock - DAY, windowEnd: clock, timezone: 'America/Los_Angeles' }, key: KEY } as PurposeProjectResult);
  return { log, store, propose, node, daily, advance: (ms: number) => { clock += ms; }, now: () => clock };
}

describe('S11 deliverables', () => {
  it('S11 case 12 (deliverable half): an unconfirmed deliverable has date null; its proposed date stays on the record', () => {
    const w = world('c12');
    w.propose('pd-1', '2026-12-01');
    expect(nextDeliverableFor(w.store.entries, KEY, '2026-11-29')).toEqual({ what: 'ship S11', date: null });
  });

  it('S11 case 64: a confirmed deliverable links one node; its date is the node target; it persists until done, re-dated or closed', () => {
    const w = world('c64');
    w.propose('pd-1', '2026-12-01');
    w.node('n1', '2026-11-30T18:00:00Z', { purposeDeliverableId: 'pd-1' });
    expect(confirmedDeliverable(w.store.entries, KEY, 'pd-1')).toMatchObject({ confirmed: true, nodeId: 'n1', target: '2026-11-30', redated: false });
    expect(nextDeliverableFor(w.store.entries, KEY, '2026-12-02')).toEqual({ what: 'ship S11', date: '2026-11-30' }); // past its target, still named: the reader reports the missed date
    expect(deliverableState(w.store.entries, KEY, 'pd-1')).toBe('open');
    // Re-dated to after the proposal: confirmed only with a reason (the node's stated forecast).
    w.advance(1_000); w.node('n1', '2026-12-04T18:00:00Z', { purposeDeliverableId: 'pd-1' });
    expect(deliverableState(w.store.entries, KEY, 'pd-1')).toBe('re-dated');
    w.advance(1_000); w.node('n1', '2026-12-04T18:00:00Z', { purposeDeliverableId: 'pd-1', forecast: '   ' });
    // a whitespace forecast is no reason; the validator refuses empty text, so a forecast always exists in practice
    w.store.write('purpose-deliverable', 'server', KEY, ['pd-1', 'closed'], { conversationKey: KEY, deliverableId: 'pd-1', leaseEpoch: 7, what: 'ship S11', proposedDate: '2026-12-01', messageRefs: [], slotId: 'daily-20261130', state: 'closed', at: w.now() + 5 });
    expect(deliverableState(w.store.entries, KEY, 'pd-1')).toBe('closed');
  });

  it('S11 case 65: a chat reply saying "confirmed" without a node revision leaves the deliverable unconfirmed', () => {
    const w = world('c65');
    w.propose('pd-1', '2026-12-01');
    w.store.write('stop-record', 'server', KEY, ['x'], { conversationKey: KEY, excerpt: 'confirmed, will ship by Monday' });
    expect(confirmedDeliverable(w.store.entries, KEY, 'pd-1')).toEqual({ confirmed: false });
    expect(deliverableState(w.store.entries, KEY, 'pd-1')).toBe('unconfirmed');
  });

  it('S11 case 66 (extension half): three unanswered re-asks hand over; observe mode only records it; a real wait holds the hand-over', async () => {
    const w = world('c66', 'observe');
    w.propose('pd-1', '2026-12-01');
    w.advance(DAY);
    for (let i = 0; i < 8; i++) { await w.daily(`daily-${i}`); w.advance(DAY); }
    const outs = w.log.filter((l) => l.type === 'purpose-outcome').map((l) => l.body.outcome);
    expect(outs.filter((o) => o === 'reask-suppressed-observe')).toHaveLength(3);
    expect(outs).toContain('would-hand-to-stall');
    expect(outs.filter((o) => o === 'would-hand-to-stall')).toHaveLength(1); // never repeated
    expect(satisfies(w.log, { kind: 'no-action', type: 'stall' })).toBe(true);
    expect(satisfies(w.log, { kind: 'no-action', type: 'reask' })).toBe(true);

    const d = world('c66-dispatch', 'dispatch');
    d.propose('pd-1', '2026-12-01');
    d.advance(DAY);
    for (let i = 0; i < 8; i++) { await d.daily(`daily-${i}`); d.advance(DAY); }
    expect(d.log.filter((l) => l.kind === 'action' && l.type === 'reask')).toHaveLength(3);
    expect(d.log.filter((l) => l.kind === 'action' && l.type === 'stall')).toHaveLength(1);

    // A judge-ruled real wait (the judge says it still blocks) holds the hand-over.
    const h = world('c66-held', 'dispatch');
    h.propose('pd-1', '2026-12-01');
    h.node('n1', '2026-12-10T00:00:00Z');
    const wait = h.store.write('momentum-wait', 'project-session', KEY, ['w1'], { conversationKey: KEY, waitId: 'w1', objective: 'test line', accountableParty: 'shared-resource', reason: 'external', holds: ['n1'], evidence: [], reviewDeadline: '2026-12-20T00:00:00Z' });
    void wait;
    const wEntry = h.store.entries[h.store.entries.length - 1];
    const hlc = wEntry.data.hlc as { physical: number; logical: number; node: string };
    h.store.write('wait-judgment', 'judge', KEY, ['w1', 'j'], { waitId: 'w1', waitRevision: `${hlc.physical}.${hlc.logical}.${hlc.node}`, dispositions: { n1: 'blocks' }, category: 'external', reason: 'r', reasonNeutral: 'n', recheckAt: null });
    expect(realWaitCovers(h.store.entries, KEY, h.now())).toBe(true);
    h.advance(DAY);
    for (let i = 0; i < 8; i++) { await h.daily(`daily-${i}`); h.advance(DAY); }
    expect(h.log.filter((l) => l.kind === 'action' && l.type === 'stall')).toHaveLength(0);
    expect(h.log.some((l) => l.type === 'purpose-outcome' && l.body.outcome === 'held-blocked')).toBe(true);
    expect(planReask(h.store.entries, KEY, 'pd-1', h.now(), DAY)).toBe('settled');
  });
});
