/**
 * Work Board: the day of a moment, and the end of that day.
 *
 * The board counts the cards the agent has withdrawn, by day, at every read. For each of them it asked for the day,
 * and with it came the end of the day, found in steps of 15 minutes with a new date formatter at each step. Nobody
 * read that end. Seen on 25 December 2026: one read of the board took between 0.45 and 2.6 seconds and held the
 * whole server.
 *
 * The end of the day is now worked out only when somebody reads it. The cases count formatters, not milliseconds,
 * so a slow machine changes nothing. The runtime and its service are the real ones; all cards are made up.
 */
import { describe, it, expect } from 'vitest';
import { workedMs } from '../helpers/elapsedBound.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardRuntime, type WorkBoardRuntimeSeams } from '../../src/core/WorkBoardRuntime.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';
import type { WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { boardJson } from '../../src/core/workBoardViews.js';

const AGENT: WorkPrincipal = { kind: 'agent' };
const CARDS = 30;

function board(maxPerDay: number, journal: UnionEntry[] = []) {
  let logical = 0;
  let clock = Date.parse('2026-12-25T20:00:00Z'); // noon in Los Angeles: twelve hours to the end of the day
  const seams: WorkBoardRuntimeSeams = {
    machineId: 'm_a', enabled: () => true, rawSettings: () => ({ maxAgentCardsPerDay: maxPerDay }), saveSettings: () => true,
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: (clock += 1000), logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a'); if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    awaitDurable: async () => {}, loadUnion: () => journal, journalBytes: () => 0,
    conversation: {
      create: () => {}, exists: () => true, appendSystemLine: () => {}, remove: () => {}, serves: () => false, aliasFor: () => 7, hasLiveSession: () => false,
      dispatchSystem: async () => ({ outcome: 'refused' as const, reason: 'not here' }), injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
    },
    relayReady: () => true, capacityProbe: () => ({ ok: true }), ownerPersonKey: () => 'owner', displayName: () => 'Owner', timezone: () => 'America/Los_Angeles',
    detectCredential: () => null, ledgerNote: () => {}, degradation: () => {}, leaseHolder: () => null, now: () => clock,
  };
  const rt = new WorkBoardRuntime(seams);
  const add = (n: number) => rt.svc.createCard(AGENT, { title: `Made-up card ${n}`, need: `Made-up need ${n}`, doneWhen: [{ id: 'd1', text: 'Done' }], outward: false });
  return { rt, add, journal };
}

/** The records of a board that was cleaned up before this version: every card opened and withdrawn by the agent. */
function cleanedUp(cards: number): UnionEntry[] {
  const { rt, add, journal } = board(1000);
  const card = add(0); if (!card.ok) throw new Error(card.error);
  if (!rt.svc.agentWithdraw(AGENT, card.cardId, { reason: 'No longer needed' }, { phoneOnly: false, peers: () => ({ ok: true }) }).ok) throw new Error('not withdrawn');
  const one = JSON.stringify(journal);
  return Array.from({ length: cards }, (_, n) => JSON.parse(one.replaceAll(card.cardId, `wc_${n.toString(16).padStart(16, '0')}`)) as UnionEntry[]).flat();
}

/** How many date formatters are built while `work` runs. */
function formattersIn(work: () => void): number {
  const real = Intl.DateTimeFormat; let built = 0;
  Intl.DateTimeFormat = new Proxy(real, { construct(target, args) { built++; return Reflect.construct(target, args); } });
  try { work(); } finally { Intl.DateTimeFormat = real; }
  return built;
}

describe('asking only for the day', () => {
  it('a board with 900 cards withdrawn earlier is read with at most one formatter for each day asked', () => {
    const { rt } = board(1000, cleanedUp(900));
    rt.start(); rt.controller.stop();
    let days: Record<string, number> = {}; let archived = 0; let built = 0;
    const took = workedMs(() => { built = formattersIn(() => { // the two parts of one GET /work-board
      const read = boardJson(rt.svc, { personKey: 'owner', isOwner: true, isAgent: false }, () => true, () => 'Owner', { softOpenCards: 20, agentCardsOnly: true });
      archived = (read.lanes as Array<{ lane: string; cards: unknown[] }>).find((l) => l.lane === 'archived')!.cards.length;
      days = rt.svc.agentWithdrawalsByDay(14);
    }); });
    expect(archived).toBe(900);
    expect(days['2026-12-25']).toBe(900);
    expect(Object.keys(days)).toHaveLength(14);
    expect(built).toBeLessThanOrEqual(14 + 900); // the proof
    expect(took).toBeLessThan(2_000); // a wide limit beside it, for a full machine
  });

  it('opening one more card looks for the end of one day, not for one with every card before it', () => {
    const { add } = board(1000);
    for (let n = 0; n < CARDS; n++) expect(add(n).ok).toBe(true);
    let opened = false;
    const built = formattersIn(() => { opened = add(CARDS).ok; });
    expect(opened).toBe(true);
    expect(built).toBeLessThanOrEqual(CARDS + 1 + 100); // the days, and at most 100 steps to the one end the limit names
  });
});

describe('what stays', () => {
  it('the day and its end are right, on an ordinary day and on both days when the clocks change', () => {
    const { rt } = board(1000);
    const at = (iso: string) => { const d = rt.dayOf(Date.parse(iso)); return [d.day, d.resetsAt]; };
    expect(at('2026-12-26T05:30:00Z')).toEqual(['2026-12-25', '2026-12-26T08:00:00.000Z']);
    expect(at('2026-03-08T09:00:00Z')).toEqual(['2026-03-08', '2026-03-09T07:00:00.000Z']); // 23 hours long
    expect(at('2026-11-01T08:00:00Z')).toEqual(['2026-11-01', '2026-11-02T08:00:00.000Z']); // 25 hours long
  });

  it('a copy and a JSON text of the answer still carry the end of the day', () => {
    const { rt } = board(1000);
    const whole = { day: '2026-12-25', resetsAt: '2026-12-26T08:00:00.000Z' };
    expect({ ...rt.dayOf(Date.parse('2026-12-25T20:00:00Z')) }).toEqual(whole);
    expect(JSON.parse(JSON.stringify(rt.dayOf(Date.parse('2026-12-25T20:00:00Z'))))).toEqual(whole);
  });

  it('a card over the daily limit is refused and told when the limit starts anew', () => {
    const { add } = board(2);
    expect([add(1).ok, add(2).ok]).toEqual([true, true]);
    const refused = add(3); if (refused.ok) throw new Error('not refused');
    expect([refused.status, refused.error]).toEqual([429, 'daily-card-ceiling']);
    expect([refused.detail?.limit, refused.detail?.resetsAt]).toEqual([2, '2026-12-26T08:00:00.000Z']);
  });
});
