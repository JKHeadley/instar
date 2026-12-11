import { describe, expect, it } from 'vitest';
import { endBodyTiming, startSetupTiming } from '../helpers/phaseTiming.js';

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
