import { describe, expect, it } from 'vitest';
import { endBodyTiming, startSetupTiming, timePart, timePartAsync } from '../helpers/phaseTiming.js';

function clock(...times: number[]) {
  return () => times.shift()!;
}

describe('phaseTiming', () => {
  it('writes setup and body time onto the task meta', () => {
    const task = { meta: {} as Record<string, unknown> };
    const now = clock(100, 350, 1350);
    const setupDone = startSetupTiming(task, now);
    setupDone();
    expect(task.meta.phaseTiming).toEqual({ setupMs: 250, bodyMs: null });
    endBodyTiming(task, now);
    expect(task.meta.phaseTiming).toEqual({ setupMs: 250, bodyMs: 1000 });
  });

  it('writes nothing for a test whose setup never finished', () => {
    const task = { meta: {} as Record<string, unknown> };
    startSetupTiming(task, clock(0));
    endBodyTiming(task, clock(10));
    expect(task.meta.phaseTiming).toBeUndefined();
  });

  it('records the real task of a running test', (ctx) => {
    const done = startSetupTiming(ctx.task);
    done();
    endBodyTiming(ctx.task);
    const timing = (ctx.task.meta as { phaseTiming?: { setupMs: number; bodyMs: number } }).phaseTiming;
    expect(typeof timing?.setupMs).toBe('number');
    expect(typeof timing?.bodyMs).toBe('number');
  });
});

describe('partTiming', () => {
  it('sums repeated calls of a named part and keeps parts apart', async () => {
    const task = { meta: {} as Record<string, unknown> };
    const now = clock(0, 40, 100, 160, 200, 230);
    expect(timePart(task, 'stage', () => 'a', now)).toBe('a');
    expect(timePart(task, 'stage', () => 'b', now)).toBe('b');
    expect(await timePartAsync(task, 'prepare', async () => 7, now)).toBe(7);
    expect(task.meta.partTiming).toEqual({ stage: { count: 2, ms: 100 }, prepare: { count: 1, ms: 30 } });
  });

  it('records a part that throws and passes the error on', async () => {
    const task = { meta: {} as Record<string, unknown> };
    const now = clock(0, 5, 10, 25);
    expect(() => timePart(task, 'cleanup', () => { throw new Error('rm failed'); }, now)).toThrow('rm failed');
    await expect(timePartAsync(task, 'prepare', async () => { throw new Error('prepare failed'); }, now)).rejects.toThrow('prepare failed');
    expect(task.meta.partTiming).toEqual({ cleanup: { count: 1, ms: 5 }, prepare: { count: 1, ms: 15 } });
  });

  it('leaves phaseTiming as it was', () => {
    const task = { meta: {} as Record<string, unknown> };
    const now = clock(0, 10, 20, 30, 40);
    const setupDone = startSetupTiming(task, now);
    timePart(task, 'stage', () => undefined, now);
    setupDone();
    expect(task.meta.phaseTiming).toEqual({ setupMs: 30, bodyMs: null });
    expect(task.meta.partTiming).toEqual({ stage: { count: 1, ms: 10 } });
  });
});

describe('partTiming never changes what the part does', () => {
  const throwingClock = () => { throw new Error('clock broke'); };
  const failsSecond = () => { let n = 0; return () => { if (n++ === 0) return 0; throw new Error('clock broke'); }; };
  /** The value a call throws (toThrow(error) compares only the message). */
  const caught = (fn: () => unknown): unknown => { try { fn(); } catch (err) { return err; } return undefined; };

  for (const [label, makeClock] of [['a throwing first clock read', () => throwingClock], ['a throwing last clock read', failsSecond]] as const) {
    it(`${label}: the part runs once and its result or error is returned unchanged`, async () => {
      const task = { meta: {} as Record<string, unknown> };
      const value = { v: 1 };
      const error = new Error('real failure');
      let calls = 0;
      expect(timePart(task, 'p', () => { calls++; return value; }, makeClock())).toBe(value);
      expect(caught(() => timePart(task, 'p', () => { calls++; throw error; }, makeClock()))).toBe(error);
      expect(await timePartAsync(task, 'p', async () => { calls++; return value; }, makeClock())).toBe(value);
      await expect(timePartAsync(task, 'p', async () => { calls++; throw error; }, makeClock())).rejects.toBe(error);
      expect(calls).toBe(4);
      expect(task.meta.partTiming).toBeUndefined();
    });
  }

  it('a frozen parts map: the result or error is unchanged and the sample is skipped', async () => {
    const task = { meta: { partTiming: Object.freeze({}) } as Record<string, unknown> };
    const value = { v: 2 };
    const error = new Error('real failure');
    let calls = 0;
    expect(timePart(task, 'cleanup', () => { calls++; return value; }, clock(0, 5))).toBe(value);
    expect(caught(() => timePart(task, 'cleanup', () => { calls++; throw error; }, clock(0, 5)))).toBe(error);
    expect(await timePartAsync(task, 'prepare', async () => { calls++; return value; }, clock(0, 5))).toBe(value);
    await expect(timePartAsync(task, 'prepare', async () => { calls++; throw error; }, clock(0, 5))).rejects.toBe(error);
    expect(calls).toBe(4);
    expect(task.meta.partTiming).toEqual({});
  });

  it('a clock that runs backwards or gives no number: the sample is skipped', () => {
    const task = { meta: {} as Record<string, unknown> };
    expect(timePart(task, 'p', () => 'a', clock(10, 5))).toBe('a');
    expect(timePart(task, 'p', () => 'b', clock(Number.NaN, 5))).toBe('b');
    expect(task.meta.partTiming).toBeUndefined();
  });
});
