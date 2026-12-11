/**
 * Setup vs body timing for slow integration tests, kept in the Vitest JSON report.
 *
 * The Local Verify run log keeps no test stderr, but the JSON reporter (vitest 2.1.9)
 * copies each test task's `meta` into its assertion result. So a test file calls
 * `startSetupTiming(ctx.task)` first in beforeEach, the returned function last in
 * beforeEach, and `endBodyTiming(ctx.task)` first in afterEach; the report then shows
 * `meta.phaseTiming = { setupMs, bodyMs }` for each test. Timing only: nothing here
 * changes an assertion, a timeout or the test order.
 */

export interface PhaseTiming {
  setupMs: number;
  bodyMs: number | null;
}

/** The part of a Vitest task this helper touches. */
export interface TimedTask {
  meta: object;
}

type Clock = () => number;
const defaultClock: Clock = () => performance.now();
const setupEndedAt = new WeakMap<object, number>();
const round = (ms: number): number => Math.round(ms * 10) / 10;

/** Call first in beforeEach; call the returned function last in beforeEach. */
export function startSetupTiming(task: TimedTask, now: Clock = defaultClock): () => void {
  const startedAt = now();
  return () => {
    const endedAt = now();
    setupEndedAt.set(task, endedAt);
    (task.meta as { phaseTiming?: PhaseTiming }).phaseTiming = { setupMs: round(endedAt - startedAt), bodyMs: null };
  };
}

/** Call first in afterEach: the body is the time from the end of setup to here. */
export function endBodyTiming(task: TimedTask, now: Clock = defaultClock): void {
  const setupEnd = setupEndedAt.get(task);
  if (setupEnd === undefined) return;
  setupEndedAt.delete(task);
  const meta = task.meta as { phaseTiming?: PhaseTiming };
  meta.phaseTiming = { setupMs: meta.phaseTiming?.setupMs ?? 0, bodyMs: round(now() - setupEnd) };
}
