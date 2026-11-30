/**
 * Project Momentum wait-check scheduling, pure logic (docs/specs/project-momentum-registry-additions.md §4.2).
 *
 * Decides, for each evidence source, when it should next be read and whether its breaker is
 * open. It performs no I/O and no model calls; the service (S3) feeds it results and asks what
 * is due. Every number is a starting value from config (`projectMomentum.waitCheck`).
 *
 * Rules:
 * - Checks are grouped per evidence source: one read per source per pass covers every wait on it.
 * - A failed read backs off, doubling from the interval, never beyond the ceiling, the earliest
 *   recheckAt of the waits on that source, or the source's own recovery.
 * - A source-stated retry time (for example a rate-limit reset) is a hard minimum that recheckAt
 *   cannot shorten.
 * - After `breakerFailures` consecutive failures the breaker opens: no reads except one probe
 *   when a dependent wait's recheckAt comes due, and the breaker re-trips immediately if that
 *   probe fails. While the breaker is open, or before a stated retry time, nothing calls the judge.
 */

export interface WaitCheckConfig {
  intervalMs: number;
  backoffCeilingMs: number;
  breakerFailures: number;
}

export const DEFAULT_WAIT_CHECK: WaitCheckConfig = { intervalMs: 180_000, backoffCeilingMs: 1_800_000, breakerFailures: 10 };

export interface SourceState {
  sourceId: string;
  consecutiveFailures: number;
  lastReadAt: number | null;
  nextReadAt: number;
  /** A retry time the source itself stated (hard minimum). */
  statedRetryAt: number | null;
  breakerOpen: boolean;
  /** True once the Chief of Staff has been told about this outage (one note per outage). */
  outageNoted: boolean;
}

export function newSource(sourceId: string, now: number): SourceState {
  return { sourceId, consecutiveFailures: 0, lastReadAt: null, nextReadAt: now, statedRetryAt: null, breakerOpen: false, outageNoted: false };
}

export function backoffMs(failures: number, cfg: WaitCheckConfig): number {
  if (failures <= 0) return cfg.intervalMs;
  return Math.min(cfg.backoffCeilingMs, cfg.intervalMs * 2 ** Math.min(failures - 1, 20));
}

export type ReadOutcome =
  | { kind: 'ok' }
  | { kind: 'failed'; statedRetryAt?: number | null }
  | { kind: 'recovered' }; // the source's own health signal says it is back

export interface ScheduleResult {
  state: SourceState;
  /** True when this result should produce one Chief of Staff note (first breaker trip of an outage). */
  noteOutage: boolean;
}

/**
 * Apply a read result. `earliestRecheckAt` is the soonest recheckAt among waits on this source,
 * which caps the backoff unless the source stated a retry time.
 */
export function applyRead(s: SourceState, outcome: ReadOutcome, now: number, earliestRecheckAt: number | null, cfg: WaitCheckConfig = DEFAULT_WAIT_CHECK): ScheduleResult {
  if (outcome.kind === 'ok' || outcome.kind === 'recovered') {
    return { state: { ...s, consecutiveFailures: 0, lastReadAt: now, nextReadAt: now + cfg.intervalMs, statedRetryAt: null, breakerOpen: false, outageNoted: false }, noteOutage: false };
  }
  const failures = s.consecutiveFailures + 1;
  const stated = outcome.statedRetryAt ?? null;
  let next = now + backoffMs(failures, cfg);
  if (earliestRecheckAt !== null && earliestRecheckAt > now) next = Math.min(next, earliestRecheckAt);
  if (stated !== null && stated > next) next = stated; // a stated retry time is a hard minimum
  const breakerOpen = s.breakerOpen || failures >= cfg.breakerFailures;
  const noteOutage = breakerOpen && !s.outageNoted;
  return { state: { ...s, consecutiveFailures: failures, lastReadAt: now, nextReadAt: next, statedRetryAt: stated, breakerOpen, outageNoted: s.outageNoted || noteOutage }, noteOutage };
}

export type DueDecision =
  | { due: false }
  | { due: true; mode: 'read' }   // a normal read
  | { due: true; mode: 'probe' }; // one probe through an open breaker

/**
 * Is this source due for a read now? With the breaker open, only a probe when a dependent
 * wait's recheckAt has come due, and never before a stated retry time.
 */
export function readDue(s: SourceState, now: number, earliestRecheckAt: number | null): DueDecision {
  if (s.statedRetryAt !== null && now < s.statedRetryAt) return { due: false };
  if (s.breakerOpen) {
    // One probe once a dependent wait's recheck is due AND the backoff gap has passed, so a past deadline can't probe every pass.
    return earliestRecheckAt !== null && now >= Math.max(earliestRecheckAt, s.nextReadAt) ? { due: true, mode: 'probe' } : { due: false };
  }
  return now >= s.nextReadAt ? { due: true, mode: 'read' } : { due: false };
}

/** The judge may be called for a wait on this source only when its evidence has resolved. */
export function judgeAllowed(s: SourceState, now: number): boolean {
  if (s.breakerOpen) return false;
  if (s.statedRetryAt !== null && now < s.statedRetryAt) return false;
  return true;
}

/**
 * A couldn't-check judgment must not set recheckAt sooner than the source's current backoff gap.
 */
export function clampRecheckAt(proposed: number, s: SourceState, now: number, cfg: WaitCheckConfig = DEFAULT_WAIT_CHECK): number {
  const floor = now + backoffMs(s.consecutiveFailures, cfg);
  return Math.max(proposed, floor, s.statedRetryAt ?? 0);
}
