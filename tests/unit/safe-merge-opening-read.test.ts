/**
 * safe-merge's opening PR read retries with the checks read's backoff, strictly inside the
 * deadline: a wait starts only when it ends before the deadline (14 Dec slow-network episode).
 */

import { describe, it, expect } from 'vitest';
import { pairingWithRetry, readOpeningWithRetry } from '../../scripts/safe-merge.mjs';

describe('readOpeningWithRetry: never reads after the deadline (fake clock)', () => {
  const run = (failures: number, deadline: number, overrunMs = 0) => {
    let t = 0; let reads = 0; const waits: number[] = []; const readAt: number[] = [];
    const read = () => { reads++; readAt.push(t); if (reads <= failures) throw new Error(`read ${reads} failed`); return 'view'; };
    let out: string | Error;
    try { out = readOpeningWithRetry(read, (ms: number) => { waits.push(ms); t += ms + overrunMs; }, [5_000, 10_000], deadline, () => t); }
    catch (e) { out = e as Error; }
    return { out, reads, waits, t, readAt };
  };
  it('one failure then success, with room for the wait', () => {
    expect(run(1, 60_000)).toMatchObject({ out: 'view', reads: 2, waits: [5_000] });
  });
  it('keeps failing with a long deadline: three reads, both waits, last error thrown', () => {
    const r = run(99, 60_000);
    expect(r.reads).toBe(3);
    expect(r.waits).toEqual([5_000, 10_000]);
    expect((r.out as Error).message).toBe('read 3 failed');
  });
  it('a wait that would reach the deadline is not started: every read happens before it', () => {
    expect(run(99, 5_000)).toMatchObject({ reads: 1, waits: [] });
    expect(run(99, 12_000)).toMatchObject({ reads: 2, waits: [5_000], t: 5_000 });
    expect(run(99, 15_000)).toMatchObject({ reads: 2, waits: [5_000] });
  });
  it('a sleep that overruns into the deadline does not read after it: one read, the original error', () => {
    // 5001 ms left: the 5000 ms wait is allowed to start, the sleep overruns by 2 ms.
    const r = run(1, 5_001, 2);
    expect(r.waits).toEqual([5_000]);
    expect(r.reads).toBe(1);
    expect((r.out as Error).message).toBe('read 1 failed');
  });
  it('no read ever starts at or after the deadline, for any deadline', () => {
    for (const deadline of [1, 4_999, 5_000, 5_001, 9_999, 15_000, 15_001, 60_000]) {
      for (const overrun of [0, 1, 3]) {
        const r = run(99, deadline, overrun);
        expect(r.readAt.every((at) => at < deadline), `deadline ${deadline}, overrun ${overrun}`).toBe(true);
      }
    }
  });
});

describe('pairingWithRetry: the rule-book check uses the same waits (fake clock)', () => {
  type Refusal = { result: string; state: string; detail: string; message: string };
  const refusal = (state: string, detail: string): Refusal => ({ result: 'refused:constitution-counterpart', state, detail, message: 'REFUSING. Add one line' });
  const run = (answers: Array<Refusal | null>, deadline = 60_000) => {
    let t = 0; let reads = 0; const waits: number[] = [];
    const out = pairingWithRetry(() => answers[Math.min(reads++, answers.length - 1)], (ms: number) => { waits.push(ms); t += ms; }, [5_000, 10_000], deadline, () => t);
    return { out, reads, waits };
  };

  it.each([
    ['HTTP 408'], ['HTTP 425'], ['HTTP 429'], ['HTTP 500'], ['HTTP 502'], ['HTTP 503'], ['net/http: TLS handshake timeout'],
  ])('%s is a failed read: three reads, then its own name and message', (detail) => {
    for (const state of ['unread', 'unknown']) {
      const r = run([refusal(state, `gh: ${detail}`)]);
      expect(r).toMatchObject({ reads: 3, waits: [5_000, 10_000], out: { result: 'error:counterpart-unreadable', state, detail: `gh: ${detail}` } });
      expect(r.out.message).toContain('nothing about the PR needs changing');
      expect(r.out.message).not.toContain('Add one line');
    }
  });

  it.each([
    ['gh: Not Found (HTTP 404)'], ['gh: Forbidden (HTTP 403)'], ['gh: API rate limit exceeded (HTTP 403)'], ['gh: Bad credentials (HTTP 401)'],
  ])('%s is a definite answer: one read, the refusal unchanged', (detail) => {
    for (const state of ['unread', 'unknown']) {
      const given = refusal(state, detail);
      expect(run([given])).toEqual({ out: given, reads: 1, waits: [] });
    }
  });

  it('a timeout followed by a missing line is the real refusal', () => {
    const real = refusal('refuse', 'no "Constitution counterpart:" line');
    expect(run([refusal('unread', 'timeout'), real])).toEqual({ out: real, reads: 2, waits: [5_000] });
  });

  it('a timeout followed by a pass is a pass; a wait that would reach the deadline is not started', () => {
    expect(run([refusal('unread', 'timeout'), null])).toEqual({ out: null, reads: 2, waits: [5_000] });
    expect(run([refusal('unread', 'timeout')], 5_000)).toMatchObject({ reads: 1, waits: [], out: { result: 'error:counterpart-unreadable' } });
  });
});
