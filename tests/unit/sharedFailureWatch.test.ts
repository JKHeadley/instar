import { describe, it, expect } from 'vitest';
import { SharedFailureWatch, STALE_HEAD_MS } from '../../src/localVerify/sharedFailureWatch.js';

const MAIN = '9652a7e03afd44716d6e6f0ab88685282ff4a543';
const BOMB = 'tests/unit/antigravity-server-wiring.test.ts';
const H = 60 * 60 * 1000;

describe('SharedFailureWatch', () => {
  it('replays 9 Dec 2026: one change failing on a head unchanged for hours starts a verify (stale-head)', () => {
    const w = new SharedFailureWatch();
    // 9652a7e0 merged about 03:05Z; #4446 failed the date-bombed file at 06:53Z.
    w.noteHead(MAIN, 3 * H);
    expect(w.note(MAIN, { pr: 4446, baseSha: MAIN, files: [BOMB] }, 6.9 * H)).toEqual({ kind: 'stale-head', file: BOMB, prs: [4446] });
    // #4450 at 07:47Z: the shared signal still fires once, for the alert.
    expect(w.note(MAIN, { pr: 4450, baseSha: MAIN, files: [BOMB] }, 7.8 * H)).toEqual({ kind: 'shared', file: BOMB, prs: [4446, 4450] });
  });

  it('a head newer than the limit: one failure is quiet, the second change on the same file is shared', () => {
    const w = new SharedFailureWatch();
    w.noteHead(MAIN, 0);
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] }, STALE_HEAD_MS - 1)).toBeNull();
    expect(w.note(MAIN, { pr: 2, baseSha: MAIN, files: ['a'] }, STALE_HEAD_MS - 1)).toEqual({ kind: 'shared', file: 'a', prs: [1, 2] });
    // shared already verified this head: no stale-head after it
    expect(w.note(MAIN, { pr: 3, baseSha: MAIN, files: ['b'] }, STALE_HEAD_MS + 1)).toBeNull();
  });

  it('each signal fires once per head and again on a new head', () => {
    const w = new SharedFailureWatch();
    w.noteHead(MAIN, 0);
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] }, STALE_HEAD_MS)?.kind).toBe('stale-head');
    expect(w.note(MAIN, { pr: 2, baseSha: MAIN, files: ['b'] }, STALE_HEAD_MS)).toBeNull();
    w.noteHead('next', STALE_HEAD_MS);
    expect(w.note('next', { pr: 4, baseSha: 'next', files: ['a'] }, STALE_HEAD_MS + 1)).toBeNull();
    expect(w.note('next', { pr: 5, baseSha: 'next', files: ['a'] }, STALE_HEAD_MS + 1)).toEqual({ kind: 'shared', file: 'a', prs: [4, 5] });
  });

  it('does not fire for one change failing twice, different files, an older base, no head or no files', () => {
    const w = new SharedFailureWatch();
    w.noteHead(MAIN, 0);
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] }, 1)).toBeNull();
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] }, 1)).toBeNull();
    expect(w.note(MAIN, { pr: 2, baseSha: MAIN, files: ['b'] }, 1)).toBeNull();
    expect(w.note(MAIN, { pr: 3, baseSha: 'older', files: ['a'] }, 10 * H)).toBeNull();
    expect(w.note(null, { pr: 4, baseSha: MAIN, files: ['a'] }, 10 * H)).toBeNull();
    expect(w.note(MAIN, { pr: 5, baseSha: MAIN, files: [] }, 10 * H)).toBeNull();
  });

  it('a head first seen at a failure (after a restart) counts its age from then', () => {
    const w = new SharedFailureWatch();
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] }, 100 * H)).toBeNull();
    expect(w.note(MAIN, { pr: 2, baseSha: MAIN, files: ['b'] }, 100 * H + STALE_HEAD_MS)?.kind).toBe('stale-head');
  });
});
