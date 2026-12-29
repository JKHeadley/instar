import { describe, it, expect } from 'vitest';
import { MomentumSpendLedger, spendRecordKey, type SpendBlockBody } from '../../src/core/MomentumSpendLedger.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const NOW = Date.parse('2026-11-29T01:00:00Z');
const DAY = '2026-11-29';

function rec(body: SpendBlockBody, physical: number): MomentumUnionEntry {
  return { origin: 'm', data: { recordType: 'momentum-spend', writerRole: 'server', conversationKey: 'momentum:spend', recordKey: spendRecordKey(body.day, body.blockId), op: 'put', hlc: { physical, logical: 0, node: 'm' }, body } } as never;
}
function block(over: Partial<SpendBlockBody> = {}): SpendBlockBody {
  return { day: DAY, blockId: 'b1', holder: 'm-old', component: 'momentum-wait-check', reservedCents: 10, usedCents: null, settled: false, ...over };
}

function ledger(opts: { entries?: MomentumUnionEntry[]; complete?: boolean; cap?: number; emitOutcome?: string } = {}) {
  const written: SpendBlockBody[] = [];
  let now = NOW;
  const l = new MomentumSpendLedger({
    holder: 'm-new',
    emit: (_k, b) => { written.push(b); return { outcome: opts.emitOutcome ?? 'emitted' }; },
    readUnion: () => ({ complete: opts.complete ?? true, entries: opts.entries ?? [], ...(opts.complete === false ? { reason: 'peer-stream-incomplete' } : {}) }),
    capCents: () => opts.cap ?? 180,
    now: () => now,
  });
  return { l, written, setNow: (n: number) => { now = n; } };
}

describe('MomentumSpendLedger', () => {
  it('writes a 10-cent block before the first call, and charges within it', () => {
    const { l, written } = ledger();
    expect(l.reserve('momentum-wait-check', 0.25)).toBe(true);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ day: DAY, reservedCents: 10, settled: false, holder: 'm-new' });
    l.charge('momentum-wait-check', 0.25);
    expect(l.reserve('momentum-wait-check', 0.25)).toBe(true);
    expect(written).toHaveLength(1); // same block
  });

  it('a block that is not durably written means no spend', () => {
    const { l } = ledger({ emitOutcome: 'dropped:rate-limited' });
    expect(l.reserve('momentum-wait-check', 0.25)).toBe(false);
  });

  it('refuses to spend when the union cannot be read completely (the complete-read gate)', () => {
    const { l, written } = ledger({ complete: false });
    expect(l.reserve('momentum-wait-check', 0.25)).toBe(false);
    expect(l.spentToday('momentum-wait-check')).toBeNull();
    expect(written).toHaveLength(0);
  });

  it('seeds from the union: a previous holder’s open block counts in full, a settled one by what it used', () => {
    const entries = [rec(block({ blockId: 'a' }), 1), rec(block({ blockId: 'b' }), 2), rec(block({ blockId: 'b', usedCents: 3, settled: true }), 3), rec(block({ blockId: 'c', day: '2026-11-28' }), 4)];
    const { l } = ledger({ entries });
    expect(l.spentToday('momentum-wait-check')).toBe(13);
  });

  it('stops at the cap', () => {
    const entries = [rec(block({ blockId: 'a', reservedCents: 10 }), 1)];
    const { l } = ledger({ entries, cap: 15 });
    expect(l.reserve('momentum-wait-check', 0.25)).toBe(true);
    l.charge('momentum-wait-check', 0.25);
    expect(l.reserve('momentum-wait-check', 5)).toBe(false);
    expect(ledger({ entries, cap: 20 }).l.reserve('momentum-wait-check', 0.25)).toBe(true);
  });

  it('settles a used-up block and opens the next; settling counts only what was used', () => {
    const { l, written } = ledger();
    l.reserve('momentum-wait-check', 5); l.charge('momentum-wait-check', 5);
    l.reserve('momentum-wait-check', 4); l.charge('momentum-wait-check', 4);
    expect(l.reserve('momentum-wait-check', 4)).toBe(true); // 1 left: settle, then a new block
    expect(written.map((w) => w.settled)).toEqual([false, true, false]);
    expect(written[1].usedCents).toBe(9);
    l.charge('momentum-wait-check', 4);
    l.settleAll();
    expect(l.spentToday('momentum-wait-check')).toBe(13);
  });

  it('keeps components apart and rolls over at the day boundary', () => {
    const { l, setNow } = ledger();
    l.reserve('momentum-judge', 3);
    expect(l.spentToday('momentum-wait-check')).toBe(0);
    expect(l.spentToday('momentum-judge')).toBe(10);
    setNow(Date.parse('2026-11-30T00:00:01Z'));
    expect(l.spentToday('momentum-judge')).toBe(0);
  });

  it('refuses a call larger than one block', () => {
    expect(ledger().l.reserve('momentum-judge', 11)).toBe(false);
  });
});

it('reserves the last eight cents at 112 of 120 and never crosses the cap', () => {
  const entries = Array.from({ length: 12 }, (_, i) => rec(block({ blockId: String(i), component: 'momentum-judge', settled: true, usedCents: i === 11 ? 2 : 10 }), i));
  const { l, written } = ledger({ entries, cap: 120 });
  expect(l.reserve('momentum-judge', 5)).toBe(true);
  expect(written[0].reservedCents).toBe(8);
  l.charge('momentum-judge', 5);
  expect(l.reserve('momentum-judge', 5)).toBe(false);
  expect(l.reserve('momentum-judge', 3)).toBe(true);
  l.charge('momentum-judge', 3);
  expect(l.reserve('momentum-judge', 1)).toBe(false);
  expect(l.spentToday('momentum-judge')).toBe(120);
});

it('does not debit or close a replacement block after midnight or lease loss', () => {
  for (const rollover of [true, false]) {
    const { l, setNow } = ledger();
    l.reserve('momentum-judge', 3);
    const old = l.blockId?.('momentum-judge');
    if (rollover) setNow(NOW + 86_400_000);
    else l.reset();
    l.reserve('momentum-judge', 2);
    const current = l.blockId?.('momentum-judge');
    l.charge('momentum-judge', 3, old);
    l.settle('momentum-judge', old);
    expect(l.blockId?.('momentum-judge')).toBe(current);
    l.charge('momentum-judge', 2, current);
    l.settle('momentum-judge', current);
    expect(l.spentToday('momentum-judge')).toBe(2);
  }
});
