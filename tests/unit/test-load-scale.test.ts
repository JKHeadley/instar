import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  DEFAULT_TEST_LOAD_SCALE,
  scaled,
  testLoadScale,
  waitDeadlineMs,
} from '../helpers/loadScale.js';
import { waitFor } from '../helpers/setup.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** A condition that becomes true once `ms` of (fake) time has passed. */
function trueAfter(ms: number): () => boolean {
  const start = Date.now();
  return () => Date.now() - start >= ms;
}

describe('test load scale', () => {
  it('scaled() multiplies by the setting', () => {
    expect(scaled(1000, { INSTAR_TEST_LOAD_SCALE: '4' })).toBe(4000);
    expect(scaled(1000, { INSTAR_TEST_LOAD_SCALE: '1' })).toBe(1000);
  });

  it('defaults to 3 when unset, blank or not a number', () => {
    expect(DEFAULT_TEST_LOAD_SCALE).toBe(3);
    expect(testLoadScale({})).toBe(3);
    expect(testLoadScale({ INSTAR_TEST_LOAD_SCALE: '' })).toBe(3);
    expect(testLoadScale({ INSTAR_TEST_LOAD_SCALE: 'fast' })).toBe(3);
  });

  it('never shrinks a wait: a scale below 1 reads as 1', () => {
    expect(testLoadScale({ INSTAR_TEST_LOAD_SCALE: '0.5' })).toBe(1);
    expect(scaled(1000, { INSTAR_TEST_LOAD_SCALE: '0' })).toBe(1000);
  });

  it('the default 5 s wait becomes scaled(5000) when the test timeout allows it', () => {
    expect(waitDeadlineMs(5000, 120_000, {})).toBe(scaled(5000, {}));
    // null, not undefined: undefined takes the running worker's timeout (smoke runner: 10 s)
    expect(waitDeadlineMs(5000, null, {})).toBe(15_000);
  });

  it('caps the stretched wait below the test timeout so the wait reports its own error', () => {
    // push config: testTimeout 10 s -> cap 8 s
    expect(waitDeadlineMs(5000, 10_000, {})).toBe(8000);
  });

  it('never goes below what the caller asked, even past the cap', () => {
    expect(waitDeadlineMs(30_000, 10_000, {})).toBe(30_000);
  });
});

describe('vi.waitFor, vi.waitUntil and expect.poll outlast a stop of the computer (tests/vitest-setup.ts)', () => {
  const standStill = (ms: number) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }; // nothing in this program moves meanwhile

  it('a wait without a limit looks again after the stop', async () => {
    let ready = false;
    setTimeout(() => { ready = true; }, 100);
    const all = Promise.all([
      vi.waitFor(() => { expect(ready).toBe(true); return 'waited'; }),
      vi.waitUntil(() => ready, { interval: 20 }),
      expect.poll(() => ready).toBe(true).then(() => 'polled'),
    ]);
    standStill(1_500);
    await expect(all).resolves.toEqual(['waited', true, 'polled']);
  });

  it('a wait that names its limit keeps it, and still fails with its own words', async () => {
    vi.stubEnv('INSTAR_TEST_LOAD_SCALE', '50'); // stretched, a limit of 100 ms would last five seconds
    const stretched = 5_000;
    const started = performance.now();
    await expect(vi.waitFor(() => { throw new Error('still closed'); }, { timeout: 100 })).rejects.toThrow('still closed');
    await expect(vi.waitUntil(() => false, 100)).rejects.toThrow('Timed out in waitUntil!');
    expect(performance.now() - started).toBeLessThan(stretched);
  });
});

describe('shared waitFor uses the load scale', () => {
  it('a condition that comes true at 6 s passes under the default scale', async () => {
    vi.useFakeTimers();
    const done = waitFor(trueAfter(6000));
    await vi.advanceTimersByTimeAsync(6200);
    await expect(done).resolves.toBeUndefined();
  });

  it('the default timeout is scaled(5000): fails just after it, with its own message', async () => {
    vi.stubEnv('INSTAR_TEST_LOAD_SCALE', '1.5'); // 7.5 s, under every config's cap
    vi.useFakeTimers();
    const done = waitFor(() => false);
    const assertion = expect(done).rejects.toThrow(/^waitFor timed out after 7500ms \(asked 5000ms, load scale 1\.5\)$/);
    await vi.advanceTimersByTimeAsync(7700);
    await assertion;
  });

  it('an explicit timeout is scaled too (both sides of the stretched deadline)', async () => {
    vi.stubEnv('INSTAR_TEST_LOAD_SCALE', '1.5');
    vi.useFakeTimers();
    const passes = waitFor(trueAfter(2500), 2000);
    await vi.advanceTimersByTimeAsync(2700);
    await expect(passes).resolves.toBeUndefined();

    const fails = waitFor(trueAfter(3500), 2000);
    const assertion = expect(fails).rejects.toThrow(/after 3000ms \(asked 2000ms/);
    await vi.advanceTimersByTimeAsync(3200);
    await assertion;
  });
});
