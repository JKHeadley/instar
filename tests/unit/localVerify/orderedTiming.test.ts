import { expect, it } from 'vitest';
import { orderedTiming } from '../../../src/localVerify/orderedTiming.js';

const clock = (machineId: string, year: number) => ({ machineId,
  startedAt: new Date(Date.UTC(year, 0, 1)).toISOString(),
  finishedAt: new Date(Date.UTC(year, 0, 1, 0, 1)).toISOString() });
const a = clock('fast', 2027), b = clock('helper', 2025);

it('uses coordinator observations in either order despite skew across workers', () => {
  for (const times of [[90, 80], [80, 90]]) {
    expect(orderedTiming(a, b, 10, times[0], times[1], 81)).toEqual({ state: 'ok', elapsedMs: 80 });
    expect(orderedTiming(a, b, 10, times[0], times[1], 80)).toEqual({ state: 'stop', reason: 'ordered-cutoff', elapsedMs: 80 });
  }
});
it('requires both receipts and observations including exit', () => {
  expect(orderedTiming(a, undefined, 1, 2, 3, 10).state).toBe('pending');
  expect(orderedTiming(a, b, 1, undefined, 3, 10).state).toBe('pending');
  expect(orderedTiming(a, b, 1, 3, undefined, 10).state).toBe('pending');
});
it('rejects invalid bounds, rollback, same machine and bad worker times', () => {
  for (const value of [0, -1, NaN, Infinity, 1.5]) expect(orderedTiming(a, b, 1, 2, 3, value).state).toBe('stop');
  expect(orderedTiming(a, b, 2, 1, 3, 10).state).toBe('stop');
  expect(orderedTiming(a, a, 1, 2, 3, 10).state).toBe('stop');
  expect(orderedTiming(a, { ...b, startedAt: b.finishedAt }, 1, 2, 3, 10).state).toBe('stop');
});
