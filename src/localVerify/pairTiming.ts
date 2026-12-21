import type { LocalVerifyRecord } from './record.js';

type ClockRecord = Pick<LocalVerifyRecord, 'startedAt' | 'finishedAt' | 'machineId'>;

export type PairTiming =
  | { state: 'pending' }
  | { state: 'stop'; reason: string; elapsedMs?: number }
  | { state: 'ok'; elapsedMs: number };

// The trial requires a strict improvement over 34:32. Never round at the boundary.
const SERIAL_CUTOFF_MS = (34 * 60 + 32) * 1000;

function instant(iso: string): number {
  // The worker emits toISOString(). Reject local time and normalized invalid dates.
  const ms = typeof iso === 'string' ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) && new Date(ms).toISOString() === iso ? ms : NaN;
}

/** Timing restricts future openings only. The caller authenticates and binds both
 * records to the reservation and handles terminal evidence loss separately. */
export function pairTiming(parent: ClockRecord | undefined, child: ClockRecord | undefined): PairTiming {
  if (!parent || !child) return { state: 'pending' };
  if (!parent.machineId || parent.machineId !== child.machineId) {
    return { state: 'stop', reason: 'different-worker-clocks' };
  }
  const start = instant(parent.startedAt);
  const secondStart = instant(child.startedAt);
  const firstEnd = instant(parent.finishedAt);
  const secondEnd = instant(child.finishedAt);
  if (!(start <= secondStart && start < firstEnd && secondStart < secondEnd)) {
    return { state: 'stop', reason: 'invalid-worker-timing' };
  }
  const elapsedMs = Math.max(firstEnd, secondEnd) - start;
  return elapsedMs >= SERIAL_CUTOFF_MS
    ? { state: 'stop', reason: 'serial-cutoff', elapsedMs }
    : { state: 'ok', elapsedMs };
}
