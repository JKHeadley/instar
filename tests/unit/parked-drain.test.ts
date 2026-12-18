/**
 * runParkedDrain (tests/helpers/parkedDrain.ts): the loop the native hook
 * backlog test uses to drain its frozen worker. A fake worker mirrors
 * NativeHookEventIngest.drainTurn: take up to `take` items, re-park while any
 * remain.
 */
import { describe, it, expect } from 'vitest';
import { runParkedDrain } from '../helpers/parkedDrain.js';

function fakeWorker(items: number, takes: number[]) {
  const parked: Array<() => void> = [];
  let queue = items;
  let turn = 0;
  const drainTurn = (): void => {
    const take = takes[turn] ?? takes[takes.length - 1];
    turn++;
    queue -= Math.min(take, queue);
    if (queue > 0) parked.push(drainTurn);
  };
  parked.push(drainTurn);
  return { parked, pending: () => queue };
}

describe('runParkedDrain', () => {
  it('a full queue drained by one empty turn and then 1,000 one-item turns completes (1,001 callbacks)', async () => {
    const w = fakeWorker(1000, [0, 1]);
    const r = await runParkedDrain(w.parked, w.pending, (fn) => setImmediate(fn));
    expect(w.pending()).toBe(0);
    expect(r).toEqual({ callbacks: 1001, idle: 1 });
  });

  it('a productive callback resets the idle count: 99 idle, 1 productive, 99 idle, 1 productive completes (200 callbacks, 198 idle)', async () => {
    const w = fakeWorker(2, [...Array(99).fill(0), 1, ...Array(99).fill(0), 1]);
    const r = await runParkedDrain(w.parked, w.pending, (fn) => setImmediate(fn));
    expect(w.pending()).toBe(0);
    expect(r).toEqual({ callbacks: 200, idle: 198 });
  });

  it('a lost wake-up (items left, nothing parked) returns with the items still pending', async () => {
    const w = fakeWorker(10, [3]);
    w.parked.length = 0;
    const r = await runParkedDrain(w.parked, w.pending, (fn) => setImmediate(fn));
    expect(r.callbacks).toBe(0);
    expect(w.pending()).toBe(10);
  });

  it('a worker that keeps re-parking without progress fails after the idle cap', async () => {
    const w = fakeWorker(5, [0]);
    await expect(runParkedDrain(w.parked, w.pending, (fn) => setImmediate(fn), 100))
      .rejects.toThrow('drain made no progress in 100 callbacks in a row (5 pending)');
  });

  it('an error thrown by a callback reaches the caller', async () => {
    const parked: Array<() => void> = [() => { throw new Error('turn failed'); }];
    await expect(runParkedDrain(parked, () => 1, (fn) => setImmediate(fn))).rejects.toThrow('turn failed');
  });
});
