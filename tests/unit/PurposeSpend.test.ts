/**
 * S11 spend reservations visible to every successor (docs/specs/project-momentum-s11-purpose-review.md §12, F7).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PurposeSpendLedger, purposeSpendHeldHandler, purposeSpendFromUnion, type PurposeSpendBlock, type PurposeSpendDeps } from '../../src/core/PurposeSpend.js';
import { MOMENTUM_SPEND_KEY, validateSpendBlock } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { PurposeComponent } from '../../src/core/PurposeReviewRecords.js';

/** A shared replicated store: the holder's writes land locally at once; `replicate()` copies them to the peer. */
function world() {
  const holder: MomentumUnionEntry[] = [];
  const peer: MomentumUnionEntry[] = [];
  let seq = 0;
  const emit = (recordKey: string, body: PurposeSpendBlock) => {
    validateSpendBlock(body);
    holder.push({ origin: 'm1', data: { recordType: 'momentum-spend', conversationKey: MOMENTUM_SPEND_KEY, recordKey, body, hlc: { physical: 1, logical: ++seq, node: 'm1' } } });
    return { outcome: 'emitted' };
  };
  return { holder, peer, emit, replicate: () => { for (const e of holder) if (!peer.includes(e)) peer.push(e); } };
}
const caps: Record<PurposeComponent, number> = { 'purpose-records': 100, 'purpose-daily': 250, 'purpose-window': 100, 'purpose-self-review': 50 };
function ledger(w: ReturnType<typeof world>, over: Partial<PurposeSpendDeps> = {}) {
  return new PurposeSpendLedger({
    holder: 'm1', emit: w.emit, readUnion: () => ({ complete: true, entries: w.holder }), capCents: (c) => caps[c], totalCapCents: () => 500,
    peersToAck: () => [], askPeerHeld: async () => true, now: () => Date.parse('2026-11-29T12:00:00Z'), ...over,
  });
}
const call = (cost: number | null) => async () => ({ result: 'ok', costCents: cost });

describe('S11 case 84: components, ordering and the budget', () => {
  it('window checks reaching their budget never reduce the daily review’s share', async () => {
    const w = world(); const l = ledger(w);
    // 30-cent reservations of unknown cost (counted in full): three fit the 100-cent window share, the fourth does not.
    for (let i = 0; i < 3; i++) expect((await l.runCall('purpose-window', call(null))).kind).toBe('ran');
    const fourth = await ledger(w).runCall('purpose-window', call(10));
    expect(fourth).toEqual({ kind: 'refused', reason: 'budget' });
    expect((await ledger(w).runCall('purpose-daily', call(10))).kind).toBe('ran');
  });
  it('calls run one at a time, each reserved before it is made', async () => {
    const w = world(); const l = ledger(w);
    let inFlight = 0; let maxInFlight = 0; const reservedBefore: number[] = [];
    const slow = async () => { reservedBefore.push(w.holder.length); inFlight++; maxInFlight = Math.max(maxInFlight, inFlight); await new Promise((r) => setTimeout(r, 5)); inFlight--; return { result: 1, costCents: 5 }; };
    await Promise.all([l.runCall('purpose-daily', slow), l.runCall('purpose-daily', slow), l.runCall('purpose-daily', slow)]);
    expect(maxInFlight).toBe(1);
    expect(reservedBefore.every((n) => n > 0)).toBe(true);
  });
  it('a call above the per-call ceiling is refused so the group is split', async () => {
    expect(await ledger(world()).runCall('purpose-daily', call(1), 45)).toEqual({ kind: 'refused', reason: 'over-ceiling' });
  });
  it('a settled cost lowers a reservation, never raises it; a charge above it is an overrun', async () => {
    const w = world(); const l = ledger(w);
    const r = await l.runCall('purpose-daily', call(45));
    expect(r).toMatchObject({ kind: 'ran', overrunCents: 15 });
    expect(l.spentToday('purpose-daily')).toBe(30);
    const l2 = ledger(w); await l2.runCall('purpose-daily', call(4));
    expect(l2.spentToday('purpose-daily')).toBe(34);
  });
  it('an incomplete union refuses spend (the complete-read gate)', async () => {
    const l = ledger(world(), { readUnion: () => ({ complete: false, entries: [] }) });
    expect(await l.runCall('purpose-daily', call(1))).toEqual({ kind: 'refused', reason: 'spend-unknown' });
  });
});

describe('S11 case 85: crash mid-call', () => {
  it('the successor counts an acknowledged, unsettled reservation as spent in full', async () => {
    const w = world();
    const l = ledger(w, { peersToAck: () => ['m2'], askPeerHeld: async () => { w.replicate(); return true; } });
    await expect(l.runCall('purpose-daily', async () => { throw new Error('holder crashed before settling'); })).rejects.toThrow();
    const seen = purposeSpendFromUnion({ complete: true, entries: w.peer }, '2026-11-29');
    expect(seen?.get('purpose-daily')).toBe(30);
  });
});

describe('S11 case 109: three calls during a replication delay', () => {
  it('no call runs before its own acknowledgement; the successor counts the unsettled third in full', async () => {
    const w = world(); const order: string[] = [];
    const l = ledger(w, { peersToAck: () => ['m2'], askPeerHeld: async (_m, a) => { await new Promise((r) => setTimeout(r, 3)); w.replicate(); order.push(`ack:${a.blockIds.length}`); return true; } });
    await l.runCall('purpose-daily', async () => { order.push('call1'); return { result: 1, costCents: 10 }; });
    await l.runCall('purpose-daily', async () => { order.push('call2'); return { result: 2, costCents: 10 }; });
    await l.runCall('purpose-daily', async () => { order.push('call3'); return { result: 3, costCents: null }; }); // never settles
    expect(order).toEqual(['ack:3', 'call1', 'ack:3', 'call2', 'ack:3', 'call3']);
    w.replicate();
    expect(purposeSpendFromUnion({ complete: true, entries: w.peer }, '2026-11-29')?.get('purpose-daily')).toBe(10 + 10 + 30);
  });
});

describe('S11 case 110: a reservation that never replicates', () => {
  it('the call is never submitted, the pass stops, and the reservation counts as spent', async () => {
    const w = world(); let submitted = 0;
    const l = ledger(w, { peersToAck: () => ['m2'], askPeerHeld: () => new Promise(() => { /* never answers */ }), ackTimeoutMs: 20 });
    expect(await l.runCall('purpose-daily', async () => { submitted++; return { result: 1, costCents: 1 }; })).toEqual({ kind: 'refused', reason: 'spend-not-replicated' });
    expect(submitted).toBe(0);
    expect(l.stopped).toBe(true);
    expect(await l.runCall('purpose-daily', call(1))).toEqual({ kind: 'refused', reason: 'stopped' });
    expect(l.spentToday('purpose-daily')).toBe(30);
  });
  it('on a pool of one no acknowledgement is needed', async () => {
    let asked = 0;
    const l = ledger(world(), { askPeerHeld: async () => { asked++; return true; } });
    expect((await l.runCall('purpose-daily', call(5))).kind).toBe('ran');
    expect(asked).toBe(0);
  });
  it('the purposeSpendHeld handler answers from the peer’s own replica', async () => {
    const w = world();
    const l = ledger(w, { peersToAck: () => ['m2'], askPeerHeld: async (_m, a) => purposeSpendHeldHandler(() => ({ complete: true, entries: w.peer }))({ type: 'purposeSpendHeld', ...a }).held, ackTimeoutMs: 20 });
    expect(await l.runCall('purpose-daily', call(1))).toEqual({ kind: 'refused', reason: 'spend-not-replicated' }); // nothing replicated yet
    w.replicate();
    const ids = (w.holder.map((e) => (e.data.body as PurposeSpendBlock).blockId));
    expect(purposeSpendHeldHandler(() => ({ complete: true, entries: w.peer }))({ day: '2026-11-29', blockIds: ids })).toEqual({ held: true, missing: [] });
  });
});

describe('S11 §12: a stopped pass stops only itself', () => {
  it('after an acknowledgement timeout the next slot pass (beginPass) can spend again', async () => {
    const w = world();
    let peerUp = false;
    const l = ledger(w, { peersToAck: () => ['m2'], askPeerHeld: async () => peerUp, ackTimeoutMs: 20 });
    expect(await l.runCall('purpose-daily', call(5))).toEqual({ kind: 'refused', reason: 'spend-not-replicated' });
    expect(await l.runCall('purpose-daily', call(5))).toEqual({ kind: 'refused', reason: 'stopped' }); // the rest of that pass
    peerUp = true;
    l.beginPass(); // the next slot pass
    expect((await l.runCall('purpose-daily', call(5))).kind).toBe('ran');
  });
  it('the review pass calls beginPass at the start of every slot', () => {
    const svc = fs.readFileSync(path.join(__dirname, '../../src/core/PurposeReviewService.ts'), 'utf8');
    expect(svc).toContain("this.writeSlot(plan, epoch, 'claimed');\n    // A reservation that could not be made visible stops only the pass it happened in");
    expect(svc).toContain('this.d.beginPass?.()');
    expect(fs.readFileSync(path.join(__dirname, '../../src/server/purposeReviewServiceRuntime.ts'), 'utf8')).toContain('beginPass: () => spend.beginPass(),');
  });
});
