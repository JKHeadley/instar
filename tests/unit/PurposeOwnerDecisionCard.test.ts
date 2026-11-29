/** Project Momentum S11 owner asks: the Open-question-2 card and held decisions (§8, F22; case 77). */
import { describe, it, expect } from 'vitest';
import { closePolicyCardExtension, heldDecisionExtension, parseClosePolicyAnswer, heldDecisionIds, CLOSE_POLICY_CARD_ID, type OwnerCardOps } from '../../src/core/PurposeOwnerDecisionCard.js';
import { parseLifecycleProposal } from '../../src/core/PurposeVerdict.js';
import { validatePurposeStateKind } from '../../src/core/PurposeReviewRecords.js';
import type { PurposePassContext, PurposeProjectResult, PurposeWrite } from '../../src/core/PurposeReviewService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
function world(mode: 'observe' | 'dispatch') {
  const entries: MomentumUnionEntry[] = [];
  const writes: PurposeWrite[] = [];
  const cards = new Map<string, { answers: string[]; approved: boolean; closed: boolean; openQuestion: boolean; question: string }>();
  const opened: string[] = [];
  const ops: OwnerCardOps = {
    openCard: (i) => { if (cards.has(i.cardId)) return { ok: false, error: 'exists' }; opened.push(i.cardId); cards.set(i.cardId, { answers: [], approved: false, closed: false, openQuestion: true, question: i.question }); return { ok: true }; },
    readCard: (id) => { const c = cards.get(id); return c ? { answers: c.answers, approved: c.approved, closed: c.closed, openQuestion: c.openQuestion } : null; },
    askAgain: () => ({ ok: true }),
  };
  const ctx = (): PurposePassContext => ({ epoch: 7, mode, now: 1_000, entries, registry: [], ask: async () => ({ kind: 'refused', why: 'error' }),
    write: (r) => { writes.push(r); entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: r.conversationKey, recordKey: `${r.type}:${r.keyParts.join('/')}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body: r.body } }); return { outcome: 'emitted' }; } });
  return { entries, writes, cards, opened, ops, ctx };
}
const result = (over: Partial<PurposeProjectResult> = {}): PurposeProjectResult => ({ slot: { slotId: 'daily-20261129', kind: 'daily', scheduledAt: 0, windowStart: 0, windowEnd: 0, timezone: 'America/Los_Angeles' }, key: KEY, facts: {} as never, evidence: {} as never, outcome: {} as never, verdictRef: 'v'.repeat(64), reviewerNote: 'no on-purpose work for a week', ...over });

describe('S11 Open question 2: the close-policy card (F22)', () => {
  it('is asked once, its answer recorded as the setting, and the hold stays until he answers', async () => {
    const w = world('observe');
    const x = closePolicyCardExtension({ cards: () => w.ops });
    await x.onTick!(w.ctx());
    await x.onTick!(w.ctx());
    expect(w.opened).toEqual([CLOSE_POLICY_CARD_ID]);
    expect(w.writes.filter((r) => r.body.kind === 'purpose-close-policy')).toHaveLength(0); // unanswered: still holding
    w.cards.get(CLOSE_POLICY_CARD_ID)!.answers.push('B');
    await x.onTick!(w.ctx());
    expect(w.writes.find((r) => r.body.kind === 'purpose-close-policy')?.body).toMatchObject({ policy: 'cos-may-close', cardId: CLOSE_POLICY_CARD_ID });
    await x.onTick!(w.ctx());
    expect(w.writes.filter((r) => r.body.kind === 'purpose-close-policy')).toHaveLength(1);
  });
  it('reads the answer strictly; an approving tap is the recommendation (keep holding)', () => {
    expect(parseClosePolicyAnswer({ answers: ['A'], approved: false })).toBe('hold');
    expect(parseClosePolicyAnswer({ answers: ['maybe later'], approved: false })).toBe('unreadable');
    expect(parseClosePolicyAnswer({ answers: [], approved: true })).toBe('hold');
    expect(parseClosePolicyAnswer({ answers: [], approved: false })).toBeNull();
  });
  it('the close-policy records validate', () => {
    expect(validatePurposeStateKind({ kind: 'purpose-close-policy', policy: 'hold', at: 1, cardId: 'wc_x' })).toMatchObject({ policy: 'hold' });
    expect(() => validatePurposeStateKind({ kind: 'purpose-close-policy', policy: 'always', at: 1, cardId: 'wc_x' })).toThrow();
  });
});

describe('S11 held decisions (§8 Lifecycle actions)', () => {
  const deps = (w: ReturnType<typeof world>, proposal: unknown, extra: Partial<Parameters<typeof heldDecisionExtension>[0]> = {}) => {
    const applied: string[] = [];
    const x = heldDecisionExtension({ cards: () => w.ops, proposalFor: () => parseLifecycleProposal(proposal), nameOf: (k) => (k === KEY ? 'Scaling the Test Line' : 'Increasing Throughput'), roleCovers: (a) => a === 'pause', applyLifecycle: (k, a, t) => { applied.push(`${a}:${k}:${t ?? ''}`); return { ok: true }; }, ...extra });
    return { x, applied };
  };
  it('S11 case 77: a proposed close becomes a held decision with one card ("close", the name, one note), applied only on the owner\'s yes', async () => {
    const w = world('dispatch');
    const { x, applied } = deps(w, { action: 'close' });
    await x.afterProject!(w.ctx(), result());
    await x.afterProject!(w.ctx(), result()); // a later slot finds the same proposal: one card, no repeat
    const ids = heldDecisionIds(KEY, 'close', null);
    expect(w.opened).toEqual([ids.cardId]);
    expect(w.cards.get(ids.cardId)!.question).toBe('Approve "close" for Scaling the Test Line?');
    expect(w.writes.filter((r) => r.type === 'purpose-held-decision')).toHaveLength(1);
    await x.onTick!(w.ctx());
    expect(applied).toEqual([]);
    w.cards.get(ids.cardId)!.approved = true;
    await x.onTick!(w.ctx());
    await x.onTick!(w.ctx());
    expect(applied).toEqual([`close:${KEY}:`]);
    expect(w.writes.some((r) => r.type === 'purpose-held-decision' && r.body.state === 'approved')).toBe(true);
  });
  it('S11 case 77: a covered pause is carried out and reported with no card; an uncovered rebind is only a proposal', async () => {
    const w = world('dispatch');
    const pause = deps(w, { action: 'pause' });
    await pause.x.afterProject!(w.ctx(), result());
    expect(pause.applied).toEqual([`pause:${KEY}:`]);
    const rebind = deps(w, { action: 'rebind' });
    await rebind.x.afterProject!(w.ctx(), result());
    expect(rebind.applied).toEqual([]);
    expect(w.opened).toEqual([]);
    expect(w.writes.map((r) => r.body.outcome)).toEqual(['lifecycle-done:pause', 'lifecycle-proposal:rebind']);
  });
  it('a merge always waits for the owner; a merge with no target or an unknown action is dropped', async () => {
    expect(parseLifecycleProposal({ action: 'merge-into' })).toBeNull();
    expect(parseLifecycleProposal({ action: 'archive' })).toBeNull();
    const w = world('dispatch');
    const { x } = deps(w, { action: 'merge-into', target: 'telegram:2' });
    await x.afterProject!(w.ctx(), result());
    expect(w.cards.get(heldDecisionIds(KEY, 'merge-into', 'telegram:2').cardId)!.question).toBe('Approve "merge into" for Scaling the Test Line Increasing Throughput?');
  });
  it('S11 case 73 (lifecycle half): observe mode opens no card and takes no lifecycle action', async () => {
    const w = world('observe');
    const { x, applied } = deps(w, { action: 'close' });
    await x.afterProject!(w.ctx(), result());
    await x.onTick!(w.ctx());
    expect(w.opened).toEqual([]);
    expect(applied).toEqual([]);
    expect(w.writes).toEqual([]);
  });
  it('F22: with the owner\'s cos-may-close answer, a proposed close goes to the Chief of Staff, not to a card', async () => {
    const w = world('dispatch');
    w.ctx().write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['p'], body: { kind: 'purpose-close-policy', policy: 'cos-may-close', at: 1, cardId: 'wc_x' } });
    const asked: string[] = [];
    const { x } = deps(w, { action: 'close' }, { cosRequest: (k) => asked.push(k) });
    await x.afterProject!(w.ctx(), result());
    expect(asked).toEqual([KEY]);
    expect(w.opened).toEqual([]);
  });
});
