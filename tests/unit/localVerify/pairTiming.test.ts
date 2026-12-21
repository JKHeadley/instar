import { describe, expect, it } from 'vitest';
import { pairTiming } from '../../../src/localVerify/pairTiming.js';

const origin = Date.parse('2026-12-20T23:59:00.000Z');
const at = (ms: number) => new Date(origin + ms).toISOString();
const run = (start: number, end: number) => ({
  machineId: 'worker', startedAt: at(start), finishedAt: at(end),
});

describe('paired verification timing', () => {
  it('waits for both results in either arrival order', () => {
    const r = run(0, 500);
    expect(pairTiming(undefined, undefined)).toEqual({ state: 'pending' });
    expect(pairTiming(r, undefined)).toEqual({ state: 'pending' });
    expect(pairTiming(undefined, r)).toEqual({ state: 'pending' });
  });

  it('includes start skew and the tail of whichever job finishes last across midnight', () => {
    expect(pairTiming(run(0, 1_080_000), run(60_000, 1_020_000))).toEqual({ state: 'ok', elapsedMs: 1_080_000 });
    expect(pairTiming(run(0, 1_080_000), run(60_000, 1_320_000))).toEqual({ state: 'ok', elapsedMs: 1_320_000 });
    expect(pairTiming(run(0, 500), run(0, 500))).toEqual({ state: 'ok', elapsedMs: 500 });
  });

  it('uses a strict millisecond cutoff even if the first worker step ends last', () => {
    expect(pairTiming(run(0, 1_000_000), run(100, 2_071_999))).toEqual({ state: 'ok', elapsedMs: 2_071_999 });
    for (const elapsedMs of [2_072_000, 2_072_001]) {
      const stopped = { state: 'stop', reason: 'serial-cutoff', elapsedMs };
      expect(pairTiming(run(0, elapsedMs), run(1, 800_000))).toEqual(stopped);
      expect(pairTiming(run(0, 800_000), run(1, elapsedMs))).toEqual(stopped);
    }
  });

  it('refuses invalid, ambiguous, reversed and cross-worker times', () => {
    for (const c of [run(-1, 500), run(100, 100), run(200, 100),
      { ...run(5, 500), startedAt: '2026-12-20T23:59:00' },
      { ...run(5, 500), finishedAt: '2026-02-31T00:00:00.000Z' },
      { ...run(5, 500), finishedAt: 'unknown' },
      { ...run(5, 500), machineId: 'other' }]) {
      expect(pairTiming(run(0, 400), c).state).toBe('stop');
    }
    expect(pairTiming(run(100, 99), run(200, 300)).state).toBe('stop');
  });
});
