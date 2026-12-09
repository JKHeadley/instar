import { describe, it, expect } from 'vitest';
import { SharedFailureWatch } from '../../src/localVerify/sharedFailureWatch.js';

const MAIN = '9652a7e03afd44716d6e6f0ab88685282ff4a543';
const BOMB = 'tests/unit/antigravity-server-wiring.test.ts';

describe('SharedFailureWatch', () => {
  it('replays 9 Dec 2026: fires on the second change that failed the date-bombed file on the same main head', () => {
    const w = new SharedFailureWatch();
    // #4446 finished 06:53Z, #4450 at 07:47Z, both on main 9652a7e0, neither touching the file.
    expect(w.note(MAIN, { pr: 4446, baseSha: MAIN, files: [BOMB] })).toBeNull();
    expect(w.note(MAIN, { pr: 4450, baseSha: MAIN, files: ['tests/integration/mobile-slack-holder-proxy.test.ts', BOMB] }))
      .toEqual({ file: BOMB, prs: [4446, 4450] });
  });

  it('fires once per main head, and again on a new head', () => {
    const w = new SharedFailureWatch();
    w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] });
    expect(w.note(MAIN, { pr: 2, baseSha: MAIN, files: ['a'] })).not.toBeNull();
    expect(w.note(MAIN, { pr: 3, baseSha: MAIN, files: ['a'] })).toBeNull();
    w.note('next', { pr: 4, baseSha: 'next', files: ['a'] });
    expect(w.note('next', { pr: 5, baseSha: 'next', files: ['a'] })).toEqual({ file: 'a', prs: [4, 5] });
  });

  it('does not fire for one change failing twice, different files, or a change on an older base', () => {
    const w = new SharedFailureWatch();
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] })).toBeNull();
    expect(w.note(MAIN, { pr: 1, baseSha: MAIN, files: ['a'] })).toBeNull();
    expect(w.note(MAIN, { pr: 2, baseSha: MAIN, files: ['b'] })).toBeNull();
    expect(w.note(MAIN, { pr: 3, baseSha: 'older', files: ['a'] })).toBeNull();
    expect(w.note(null, { pr: 4, baseSha: MAIN, files: ['a'] })).toBeNull();
  });
});
