/**
 * Elapsed wall-clock bounds in tests (Chief 6eb6d76c / da7da72e, 15 Dec 2026).
 *
 * A test that times real work must bound it by the LIMIT the code actually has (a deadline, a force-close timer,
 * a sniff window, a stated budget) plus ONE shared scheduling margin, never by a hand-picked number a hair above
 * the limit. On a loaded test machine a process start or a timer can run late by more than a second (the 15 Dec
 * guard test measured 5020 ms against a 5000 ms bound), so a bound equal to its limit fails without any defect.
 * The margin outlasts a stop of the whole computer (almost three seconds were seen on 30 Dec 2026) and is small next to the slow
 * path each test guards against: that one never ends, or takes many times as long.
 */
export const SCHEDULING_MARGIN_MS = 4_000;

/**
 * The time the program itself WORKED for `fn`, in milliseconds. For pure computing ("this pattern stays linear") use this and
 * not the clock: a computer that stands still for two seconds adds nothing here, a slow pattern adds all of it.
 */
export function workedMs(fn: () => void): number {
  const from = process.cpuUsage();
  fn();
  const { user, system } = process.cpuUsage(from);
  return (user + system) / 1000;
}

/** The bound for work whose real limit is `limitMs`: the limit plus the shared scheduling margin. */
export function withinLimit(limitMs: number): number {
  return limitMs + SCHEDULING_MARGIN_MS;
}
