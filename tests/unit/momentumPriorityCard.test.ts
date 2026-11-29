/**
 * The daily priority card against the REAL Work Board service (not a stand-in): it opens as a server card with its
 * question, the owner's answer and taps read back, an unreadable answer is asked again, and a closed card never is.
 * And the suggestion call's budget is its own: a judge that used its daily calls never refuses it.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { priorityCardOps } from '../../src/server/momentumPriorityCard.js';
import { cardIdFor } from '../../src/core/MomentumPrioritySuggestionService.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'owner1', proof: 'pin', isOwner: true };

function makeService() {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-11-29T06:00:00Z');
  let logical = 0;
  const settings = resolveWorkBoardSettings({ maxAgentCardsPerDay: 200, softOpenCards: 30 });
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal,
    now: () => clock,
    settings: () => settings,
    ownerPersonKey: () => 'owner1',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  return { svc, advance: (ms: number) => { clock += ms; } };
}
const input = (cardId: string) => ({ cardId, title: 'Priority suggestions for 2026-11-29', need: '1. Easy Setup: Normal → High. It is stalled.', question: 'Which do you agree with? Reply with the numbers, all, or none.', recommendation: 'Set the ones you agree with on the Work page.', whyYou: 'Only you set project priorities.' });

describe('the daily priority card on the real Work Board', () => {
  it('opens once with its question at a wc_ id; a second open is "exists"', () => {
    const { svc } = makeService();
    const ops = priorityCardOps(() => svc);
    const id = cardIdFor('2026-11-29');
    expect(id).toMatch(/^wc_[0-9a-f]{16}$/);
    expect(ops.openCard(input(id))).toEqual({ ok: true });
    expect(ops.readCard(id)).toEqual({ answers: [], approved: false, closed: false, openQuestion: true });
    expect(ops.openCard(input(id))).toEqual({ ok: false, error: 'exists' });
  });

  it('reads the owner’s answer back, asks again on an unreadable one, and never re-asks a closed card', () => {
    const { svc } = makeService();
    const ops = priorityCardOps(() => svc);
    const id = cardIdFor('2026-11-29');
    ops.openCard(input(id));
    const q = svc.view(id)!.card.openQuestion!;
    expect(svc.tap(OWNER, id, { action: 'answer', questionId: q.id, answer: 'the first one' }).ok).toBe(true);
    expect(ops.readCard(id)).toMatchObject({ answers: ['the first one'], openQuestion: false });
    expect(ops.askAgain(id, 'Sorry, reply with the numbers.')).toEqual({ ok: true });
    expect(ops.readCard(id)!.openQuestion).toBe(true);
    const q2 = svc.view(id)!.card.openQuestion!;
    svc.tap(OWNER, id, { action: 'answer', questionId: q2.id, answer: '1' });
    expect(ops.readCard(id)!.answers.at(-1)).toBe('1');
    expect(svc.tap(OWNER, id, { action: 'archive', closeAs: 'not-important', note: 'not now' }).ok).toBe(true);
    expect(ops.readCard(id)!.closed).toBe(true);
    expect(ops.askAgain(id, 'again?')).toEqual({ ok: false });
  });

  it('the Work Board off is a refusal the service retries, never a crash', () => {
    const ops = priorityCardOps(() => null);
    expect(ops.openCard(input(cardIdFor('2026-11-29')))).toEqual({ ok: false, error: 'work-board-off' });
    expect(ops.readCard('wc_0000000000000000')).toBeNull();
  });
});

describe('the suggestion call has its own budget', () => {
  it('six judge calls in a day never refuse the priority call', async () => {
    const q = new LlmQueue({ maxConcurrent: 2, interactiveReservePct: 0, maxDailyCents: 300 });
    const req = (component: string) => ({ component, estimatedInputTokens: 100, maxOutputTokens: 10, estimatedCostCents: 1, hourly: { requests: 6 }, daily: { requests: 6, inputTokens: 60_000, outputTokens: 6_000, costCents: 50 }, run: async () => 'ok' });
    for (let i = 0; i < 6; i++) await q.enqueueMetered(req('momentum-judge') as never);
    await expect(q.enqueueMetered(req('momentum-judge') as never)).rejects.toBeTruthy();
    await expect(q.enqueueMetered(req('momentum-priority') as never)).resolves.toBe('ok');
  });
});
