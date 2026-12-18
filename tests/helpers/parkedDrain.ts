/**
 * Run a frozen worker's parked callbacks one at a time, each dispatched through
 * `dispatch` (the worker's own scheduler), until no callback is parked.
 *
 * Progress is read from `pending()`, not assumed per callback: a callback that
 * leaves `pending()` where it was is idle (a drain turn may legitimately take
 * nothing, e.g. when its time budget is spent before its first item). Idle
 * callbacks in a row are capped, so a worker that keeps re-parking without
 * progress ends here instead of running until a test time-out, which does not
 * cancel it. Productive callbacks need no cap: each lowers `pending()`.
 *
 * Returning with `pending() > 0` means a lost wake-up (work left, nothing
 * parked); the caller asserts on it.
 */
export async function runParkedDrain(
  parked: Array<() => void>,
  pending: () => number,
  dispatch: (fn: () => void) => void,
  maxIdleInARow = 100,
): Promise<{ callbacks: number; idle: number }> {
  let callbacks = 0;
  let idle = 0;
  let idleInARow = 0;
  while (parked.length > 0) {
    const before = pending();
    const fn = parked.shift()!;
    await new Promise<void>((resolve, reject) => {
      dispatch(() => {
        try { fn(); resolve(); } catch (err) { reject(err); }
      });
    });
    callbacks++;
    if (pending() < before) {
      idleInARow = 0;
      continue;
    }
    idle++;
    idleInARow++;
    if (idleInARow >= maxIdleInARow) {
      throw new Error(`drain made no progress in ${idleInARow} callbacks in a row (${pending()} pending)`);
    }
  }
  return { callbacks, idle };
}
