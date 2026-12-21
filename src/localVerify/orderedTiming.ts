import type { LocalVerifyRecord } from './record.js';
import type { PairTiming } from './pairTiming.js';

type Clock = Pick<LocalVerifyRecord, 'startedAt' | 'finishedAt' | 'machineId'>;
function sane(record: Clock): boolean {
  const times = [record.startedAt, record.finishedAt];
  return !!record.machineId?.trim() && times.every(s => typeof s === 'string' &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s)
    && Date.parse(times[0]) < Date.parse(times[1]);
}

/** Observations are coordinator timestamps taken after authenticating both
 * terminal evidence and slot exit. Never subtract clocks from different hosts. */
export function orderedTiming(parent: Clock | undefined, child: Clock | undefined,
  dispatchedAt: number, parentObservedAt: number | undefined, childObservedAt: number | undefined,
  maxElapsedMs: number): PairTiming {
  if (![dispatchedAt, maxElapsedMs].every(n => Number.isSafeInteger(n) && n > 0))
    return { state: 'stop', reason: 'invalid-ordered-bounds' };
  if ((parent && !sane(parent)) || (child && !sane(child)) ||
      (parent && child && parent.machineId === child.machineId))
    return { state: 'stop', reason: 'invalid-ordered-worker' };
  for (const t of [parentObservedAt, childObservedAt]) {
    if (t !== undefined && (!Number.isSafeInteger(t) || t <= dispatchedAt))
      return { state: 'stop', reason: 'invalid-observation' };
  }
  if (!parent || !child || parentObservedAt === undefined || childObservedAt === undefined)
    return { state: 'pending' };
  const elapsedMs = Math.max(parentObservedAt, childObservedAt) - dispatchedAt;
  return elapsedMs >= maxElapsedMs ? { state: 'stop', reason: 'ordered-cutoff', elapsedMs }
    : { state: 'ok', elapsedMs };
}
