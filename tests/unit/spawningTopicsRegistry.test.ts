/**
 * F7 Piece 1 — SpawningTopicsRegistry (docs/specs/verify-after-reachability.md §Piece 1).
 *
 * Locks the ABA token-guard (a late `.finally` from a superseded spawn cannot delete a
 * newer entry), the `.finally`-is-the-sole-clearer property (no timeout/sweep), and the
 * stuck-detection seam the verifier reads.
 */
import { describe, it, expect } from 'vitest';
import { SpawningTopicsRegistry } from '../../src/core/SpawningTopicsRegistry.js';

describe('SpawningTopicsRegistry', () => {
  it('add → has true; clear with the right token → has false', () => {
    const r = new SpawningTopicsRegistry();
    const t = r.add(42);
    expect(r.has(42)).toBe(true);
    r.clear(42, t);
    expect(r.has(42)).toBe(false);
  });

  it('clear with a STALE token is a no-op (does not delete a newer entry — the ABA fix)', () => {
    const r = new SpawningTopicsRegistry();
    const tokenA = r.add(7); // spawn A
    const tokenB = r.add(7); // spawn B supersedes A (e.g. A wedged, registry re-added)
    expect(tokenA).not.toBe(tokenB);
    // A's late .finally fires with A's token → must NOT delete B's entry
    r.clear(7, tokenA);
    expect(r.has(7)).toBe(true);
    // B's own .finally clears it
    r.clear(7, tokenB);
    expect(r.has(7)).toBe(false);
  });

  it('clear is the SOLE clearer — nothing else removes an entry over time', () => {
    let now = 1000;
    const r = new SpawningTopicsRegistry({ now: () => now });
    r.add(9);
    now += 10 * 60_000; // 10 minutes pass — no timeout, no sweep
    expect(r.has(9)).toBe(true); // a hung spawn KEEPS its flag (surfaced, never auto-cleared)
  });

  it('stuckSinceMs returns the in-flight age; undefined for an unknown topic', () => {
    let now = 5000;
    const r = new SpawningTopicsRegistry({ now: () => now });
    r.add(3);
    now = 5000 + 190_000; // 190s later
    expect(r.stuckSinceMs(3, now)).toBe(190_000);
    expect(r.stuckSinceMs(999, now)).toBeUndefined();
  });

  it('entries() snapshots currently-spawning topics with their start time', () => {
    let now = 100;
    const r = new SpawningTopicsRegistry({ now: () => now });
    r.add(1);
    now = 250;
    r.add(2);
    const e = r.entries().sort((a, b) => a.topic - b.topic);
    expect(e).toEqual([
      { topic: 1, startedAtMs: 100 },
      { topic: 2, startedAtMs: 250 },
    ]);
    expect(r.size()).toBe(2);
  });
});

describe('SpawningTopicsRegistry.waitUntilClear (ACT-091)', () => {
  it('resolves true immediately when nothing is spawning', async () => {
    const r = new SpawningTopicsRegistry();
    expect(await r.waitUntilClear(7, { boundMs: 1000, sleep: async () => { throw new Error('must not sleep'); } })).toBe(true);
  });
  it('waits while the entry is present and resolves true once it is cleared', async () => {
    let t = 0;
    const r = new SpawningTopicsRegistry({ now: () => t });
    const tok = r.add(7);
    let polls = 0;
    const sleep = async (ms: number) => { t += ms; polls++; if (polls === 3) r.clear(7, tok); };
    expect(await r.waitUntilClear(7, { boundMs: 10_000, pollMs: 500, sleep })).toBe(true);
    expect(polls).toBe(3);
  });
  it('resolves false at the bound while the entry is still present, and never clears it', async () => {
    let t = 0;
    const r = new SpawningTopicsRegistry({ now: () => t });
    r.add(7);
    const sleep = async (ms: number) => { t += ms; };
    expect(await r.waitUntilClear(7, { boundMs: 2000, pollMs: 500, sleep })).toBe(false);
    expect(r.has(7)).toBe(true);
  });

  it('kept messages: released by the clear of whichever start ends last, once each and in order', () => {
    const cleared: number[] = [];
    const r = new SpawningTopicsRegistry({ onClear: (topic) => cleared.push(topic) });
    const handOver = async () => {};
    const first = r.add(5, 10);
    r.keep(5, { messageId: 10, handOver }); // the message the start began with, forwarded again
    expect(r.hasKept(5)).toBe(false);
    r.keep(5, { messageId: 11, handOver });
    r.keep(5, { messageId: 12, handOver });
    r.keep(5, { messageId: 11, handOver });
    const second = r.add(5);
    r.clear(5, first);
    expect(cleared).toEqual([]);
    r.clear(5, second);
    expect(cleared).toEqual([5]);
    expect([r.takeKept(5), r.takeKept(5), r.takeKept(5)].map((m) => m?.messageId)).toEqual([11, 12, undefined]);
    r.clear(5, r.add(5));
    expect(cleared).toEqual([5]); // nothing kept, nothing to hand over
  });

  it('kept messages: one written before a stop is left out, one written after it is not', () => {
    let now = 1_000;
    const r = new SpawningTopicsRegistry({ now: () => now });
    r.add(5);
    r.keep(5, { messageId: 11, handOver: async () => {} });
    now = 3_000;
    r.keep(5, { messageId: 12, handOver: async () => {} });
    expect(r.takeKept(5, (since) => 2_000 > Date.parse(since))?.messageId).toBe(12);
    expect(r.hasKept(5)).toBe(false);
  });

  it('kept messages: in the history only by number and in full, and only for the start that read it', () => {
    const r = new SpawningTopicsRegistry();
    r.add(5);
    const handOver = async () => {};
    r.keep(5, { messageId: 11, handOver });
    r.keep(5, { messageId: 12, handOver });
    r.keep(5, { messageId: 13, handOver });
    r.keep(5, { messageId: 14, handOver });
    r.noteHistory(5, 4, () => [{ messageId: 11, text: 'blue' }, { messageId: 12, text: 'green' }, { messageId: 13, text: 'yellow' }, { messageId: 9, text: 'same' }]);
    expect([1, 2, 3, 4].map(() => r.takeKept(5)?.inHistory)).toEqual([true, false, false, false]);
    r.keep(5, { messageId: 15, handOver });
    r.noteHistory(5, 4, () => [{ messageId: 15, text: 'blue' }]);
    r.add(5); // the next start reads its own history
    expect(r.takeKept(5)?.inHistory).toBe(false);
  });
});
