/**
 * Round-8 D66: the Antigravity reserve is ONE agent-wide replicated value, set with a
 * logged reason. A higher generation wins; "strictest" applies only to concurrent
 * conflicting writes at one generation. Also carries the agent-wide reviewerModels (P9).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  AGY_AGENT_RESERVE_RELATIVE,
  AgyAgentReserveStore,
  mergeAgyAgentReserve,
  parseAgyAgentReserve,
  type AgyAgentReserve,
} from '../../src/providers/adapters/antigravity-cli/agentReserve.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const rec = (gen: number, five: number, week: number, over: Partial<AgyAgentReserve> = {}): AgyAgentReserve =>
  ({ minFiveHourPct: five, minWeeklyPct: week, reason: 'r', setAtMs: NOW, setBy: 'm', generation: gen, ...over });

function withStore<T>(fn: (store: AgyAgentReserveStore, dir: string, logs: string[]) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-reserve-'));
  const logs: string[] = [];
  try { return fn(new AgyAgentReserveStore({ stateDir: dir, log: (m) => logs.push(m), selfMachineId: () => 'm-self' }), dir, logs); } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-agent-reserve.test.ts' });
  }
}

describe('mergeAgyAgentReserve', () => {
  it('a higher generation wins either way round; a lower one is ignored', () => {
    expect(mergeAgyAgentReserve(rec(1, 30, 15), rec(2, 10, 5))).toEqual(rec(2, 10, 5));
    expect(mergeAgyAgentReserve(rec(3, 10, 5), rec(2, 40, 40))).toEqual(rec(3, 10, 5));
    expect(mergeAgyAgentReserve(null, rec(1, 25, 15))).toEqual(rec(1, 25, 15));
    expect(mergeAgyAgentReserve(rec(1, 25, 15), null)).toEqual(rec(1, 25, 15));
  });

  it('concurrent conflicting writes (same generation) keep the strictest of each, the same in either order', () => {
    const a = rec(4, 30, 10, { setBy: 'm-a' });
    const b = rec(4, 20, 25, { setBy: 'm-b' });
    const ab = mergeAgyAgentReserve(a, b)!;
    const ba = mergeAgyAgentReserve(b, a)!;
    expect([ab.minFiveHourPct, ab.minWeeklyPct, ab.generation]).toEqual([30, 25, 4]);
    expect([ba.minFiveHourPct, ba.minWeeklyPct]).toEqual([30, 25]);
    expect(ab.setBy).toBe('merged');
  });

  it('identical records do not churn', () => {
    const a = rec(2, 20, 15);
    expect(mergeAgyAgentReserve(a, rec(2, 20, 15, { setBy: 'other' }))).toBe(a);
  });

  it('reviewerModels conflict at one generation converges on one list in either order', () => {
    const a = rec(2, 20, 15, { reviewerModels: ['gemini-b'] });
    const b = rec(2, 20, 15, { reviewerModels: ['gemini-a'] });
    expect(mergeAgyAgentReserve(a, b)?.reviewerModels).toEqual(mergeAgyAgentReserve(b, a)?.reviewerModels);
  });
});

describe('parseAgyAgentReserve', () => {
  it('needs a reason and a whole generation; clamps above 50', () => {
    expect(parseAgyAgentReserve({ ...rec(1, 20, 15), reason: '' })).toBeNull();
    expect(parseAgyAgentReserve({ ...rec(1, 20, 15), generation: 0 })).toBeNull();
    expect(parseAgyAgentReserve({ ...rec(1.5, 20, 15) })).toBeNull();
    expect(parseAgyAgentReserve(rec(1, 80, 15))?.minFiveHourPct).toBe(50);
  });
});

describe('AgyAgentReserveStore', () => {
  it('unset → null (the configured reserve applies)', () => withStore((store) => {
    expect(store.current()).toBeNull();
    expect(store.values()).toBeNull();
  }));

  it('set needs a reason, bumps the generation, stamps the setter, logs the change, writes 0600', () => withStore((store, dir, logs) => {
    expect(() => store.set({ minFiveHourPct: 25, minWeeklyPct: 15, reason: ' ' }, NOW)).toThrow(/reason/);
    const one = store.set({ minFiveHourPct: 25, minWeeklyPct: 15, reason: 'owner uses the account mornings' }, NOW);
    expect(one).toEqual(expect.objectContaining({ generation: 1, setBy: 'm-self', minFiveHourPct: 25 }));
    expect(store.set({ minFiveHourPct: 30, minWeeklyPct: 15, reason: 'tighter' }, NOW + 1).generation).toBe(2);
    expect(logs.at(-1)).toMatch(/generation 2\): tighter/);
    const file = path.join(dir, ...AGY_AGENT_RESERVE_RELATIVE.split('/'));
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(store.values()).toEqual({ minFiveHourPct: 30, minWeeklyPct: 15 });
  }));

  it('a value above 50 % is clamped and the log says so', () => withStore((store, _dir, logs) => {
    expect(store.set({ minFiveHourPct: 80, minWeeklyPct: 15, reason: 'x' }, NOW).minFiveHourPct).toBe(50);
    expect(logs.at(-1)).toMatch(/clamped/);
  }));

  it("merges a peer's newer record; ignores an older or malformed one", () => withStore((store) => {
    store.set({ minFiveHourPct: 20, minWeeklyPct: 15, reason: 'mine' }, NOW);
    expect(store.mergePeer(rec(3, 35, 20, { setBy: 'm-peer' }))).toBe(true);
    expect(store.values()).toEqual({ minFiveHourPct: 35, minWeeklyPct: 20 });
    expect(store.mergePeer(rec(2, 5, 5))).toBe(false);
    expect(store.mergePeer({ junk: true })).toBe(false);
    expect(store.current()?.generation).toBe(3);
  }));

  it('reviewerModels: kept when omitted, replaced when given, cleared by null', () => withStore((store) => {
    store.set({ minFiveHourPct: 20, minWeeklyPct: 15, reason: 'a', reviewerModels: ['gemini-3-pro'] }, NOW);
    store.set({ minFiveHourPct: 25, minWeeklyPct: 15, reason: 'b' }, NOW + 1);
    expect(store.reviewerModels()).toEqual(['gemini-3-pro']);
    store.set({ minFiveHourPct: 25, minWeeklyPct: 15, reason: 'c', reviewerModels: null }, NOW + 2);
    expect(store.reviewerModels()).toBeNull();
  }));
});
