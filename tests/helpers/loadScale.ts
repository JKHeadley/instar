/**
 * One load-scale setting for test waits.
 *
 * Harm it removes: under machine load a polled condition that WOULD come true
 * missed the shared waitFor's fixed 5 s deadline, the test went red, and a whole
 * full run was lost to a flaky red. Waits now stretch by one factor instead.
 *
 * Setting: INSTAR_TEST_LOAD_SCALE (default 3). Values below 1 or not a number
 * fall back so a wait is never SHORTER than the caller asked for.
 */

export const DEFAULT_TEST_LOAD_SCALE = 3;

/** Read the scale from the environment each call (a test may set it). */
export function testLoadScale(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.INSTAR_TEST_LOAD_SCALE;
  if (raw === undefined || raw.trim() === '') return DEFAULT_TEST_LOAD_SCALE;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_TEST_LOAD_SCALE;
  return n < 1 ? 1 : n;
}

/** Multiply a wait by the load scale. */
export function scaled(ms: number, env: NodeJS.ProcessEnv = process.env): number {
  return Math.round(ms * testLoadScale(env));
}

/** Share of the runner's test timeout a single wait may use, so a failing wait
 *  reports its own clear message instead of a bare "Test timed out". */
export const WAIT_SHARE_OF_TEST_TIMEOUT = 0.8;

/** The running vitest worker's configured testTimeout, or undefined outside vitest. */
export function currentTestTimeoutMs(): number | undefined {
  const worker = (globalThis as { __vitest_worker__?: { config?: { testTimeout?: unknown } } }).__vitest_worker__;
  const t = worker?.config?.testTimeout;
  return typeof t === 'number' && t > 0 ? t : undefined;
}

/**
 * Effective deadline for a wait the caller asked to last `requestedMs`:
 * scaled, then capped below the test timeout, but never below what the caller
 * asked for (so this change can only make a wait longer, never shorter).
 */
export function waitDeadlineMs(
  requestedMs: number,
  testTimeoutMs: number | null | undefined = currentTestTimeoutMs(),
  env: NodeJS.ProcessEnv = process.env,
): number {
  const stretched = scaled(requestedMs, env);
  // null = no test timeout (outside vitest). An omitted argument reads the
  // running worker's timeout, so a test that wants "no cap" must say null.
  if (testTimeoutMs === undefined || testTimeoutMs === null) return stretched;
  const cap = Math.floor(testTimeoutMs * WAIT_SHARE_OF_TEST_TIMEOUT);
  return Math.max(requestedMs, Math.min(stretched, cap));
}

/**
 * The limit for a program the test started itself and whose own end it waits for. It is there only to end a
 * program that hangs, so it is the whole share of the test's time and no guess how long a busy computer needs:
 * on 1 January 2027 a check that takes a fraction of a second was ended at 30 s, and the test read that as a wrong answer.
 */
export function hangLimitMs(testTimeoutMs: number = currentTestTimeoutMs() ?? 120_000): number {
  return Math.floor(testTimeoutMs * WAIT_SHARE_OF_TEST_TIMEOUT);
}
