/**
 * Setup vs body timing for slow integration tests, kept in the Vitest JSON report.
 *
 * The Local Verify run log keeps no test stderr, but the JSON reporter (vitest 2.1.9)
 * copies each test task's `meta` into its assertion result. So a test file calls
 * `startSetupTiming(ctx.task)` first in beforeEach, the returned function last in
 * beforeEach, and `endBodyTiming(ctx.task)` first in afterEach; the report then shows
 * `meta.phaseTiming = { setupMs, bodyMs }` for each test. `timePart` and
 * `timePartAsync` add named parts inside those phases to `meta.partTiming`
 * (`{ [name]: { count, ms } }`). Timing only: nothing here changes an assertion,
 * a timeout or the test order.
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

/** Time spent in one named part of a test, summed over its calls. */
export interface PartTiming {
  count: number;
  ms: number;
}

/** A clock reading, or null when the clock throws or gives no finite number. */
function readClock(now: Clock): number | null {
  try {
    const t = now();
    return Number.isFinite(t) ? t : null;
  } catch {
    return null; // @silent-fallback-ok — timing only: a bad clock skips this sample
  }
}

/** Add one sample to `task.meta.partTiming[name]`; an invalid sample or a failed write is skipped. */
function recordPart(task: TimedTask, name: string, startedAt: number | null, now: Clock): void {
  if (startedAt === null) return;
  const endedAt = readClock(now);
  if (endedAt === null || endedAt < startedAt) return;
  try {
    const meta = task.meta as { partTiming?: Record<string, PartTiming> };
    const parts = meta.partTiming ?? {};
    const prior = parts[name] ?? { count: 0, ms: 0 };
    parts[name] = { count: prior.count + 1, ms: round(prior.ms + (endedAt - startedAt)) };
    meta.partTiming = parts;
  } catch {
    // @silent-fallback-ok — timing only: a metadata write that fails never changes the test
  }
}

/**
 * Run `fn` once and add its time to `task.meta.partTiming[name]` (count and summed ms),
 * also when it throws. Only the clock reads and the metadata write are guarded: `fn`
 * always runs exactly once, and its own result or error passes through unchanged.
 */
export function timePart<T>(task: TimedTask, name: string, fn: () => T, now: Clock = defaultClock): T {
  const startedAt = readClock(now);
  let result: T;
  try {
    result = fn();
  } catch (err) {
    recordPart(task, name, startedAt, now);
    throw err;
  }
  recordPart(task, name, startedAt, now);
  return result;
}

/** As timePart, for an async part: the time runs until the promise settles. */
export async function timePartAsync<T>(task: TimedTask, name: string, fn: () => Promise<T>, now: Clock = defaultClock): Promise<T> {
  const startedAt = readClock(now);
  let result: T;
  try {
    result = await fn();
  } catch (err) {
    recordPart(task, name, startedAt, now);
    throw err;
  }
  recordPart(task, name, startedAt, now);
  return result;
}
