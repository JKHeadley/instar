import { describe, it, expect } from 'vitest';
// @ts-expect-error — .mjs script, no types; we only exercise its exports.
import { installWhenReady, notThereYet, READY_DEADLINE_MS, versionMatches } from '../../scripts/post-publish-smoke.mjs';

describe('post-publish-smoke versionMatches (Track A)', () => {
  it('matches the bare version output (commander prints just the version)', () => {
    expect(versionMatches('1.3.55\n', '1.3.55')).toBe(true);
    expect(versionMatches('1.3.55', '1.3.55')).toBe(true);
    expect(versionMatches('  1.3.55  ', '1.3.55')).toBe(true);
  });

  it('matches when the version is one token among others', () => {
    expect(versionMatches('instar 1.3.55 (build x)', '1.3.55')).toBe(true);
  });

  it('does NOT match a different version (catches a stale/mis-tagged publish)', () => {
    expect(versionMatches('1.3.54\n', '1.3.55')).toBe(false);
    expect(versionMatches('', '1.3.55')).toBe(false);
  });

  it('does not false-match a substring (1.3.5 vs 1.3.55)', () => {
    expect(versionMatches('1.3.5\n', '1.3.55')).toBe(false);
  });
});

const LISTED_NOT_SERVED = 'npm error code E404\nnpm error 404 Not Found - GET https://registry.npmjs.org/instar/-/instar-1.3.55.tgz - Not found\n';
const NOT_LISTED = 'npm error code ETARGET\nnpm error notarget No matching version found for instar@1.3.55.\n';

/** A made clock: every wait moves it on, and npm answers by the minute it is asked. */
async function smoke(answer: (minute: number) => string | null) {
  let ms = 0; let asked = 0; const lines: string[] = [];
  const failed = await installWhenReady('1.3.55', READY_DEADLINE_MS, {
    install: () => { asked++; return answer(ms / 60_000); },
    now: () => ms, wait: async (n: number) => { ms += n; }, log: (l: string) => lines.push(l),
  }).then(() => null, (e: Error) => e.message);
  return { failed, asked, minutes: ms / 60_000, lines };
}

describe('post-publish-smoke waits until npm has every file', () => {
  it('installs once when npm is ready', async () => {
    expect(await smoke(() => null)).toMatchObject({ failed: null, asked: 1, minutes: 0 });
  });

  it('tries again while the version is listed but a file of it is not served yet', async () => {
    const r = await smoke((m) => (m < 12 ? NOT_LISTED : m < 17 ? LISTED_NOT_SERVED : null));
    expect(r.failed).toBeNull();
    expect(r.minutes).toBe(17);
    expect(r.lines.length).toBeGreaterThan(10);
  });

  it('outlasts the 55 minutes npm sometimes needs', async () => {
    expect((await smoke((m) => (m < 55.1 ? NOT_LISTED : null))).failed).toBeNull();
  });

  it.each(['ECONNRESET', 'EAI_AGAIN', 'E503'])('is not ended by a passing %s', async (code) => {
    const r = await smoke((m) => (m < 1 ? `npm error code ${code}\n` : null));
    expect(r.failed).toBeNull();
    expect(r.minutes).toBe(1);
  });

  it('gives up at the deadline and says what npm answered', async () => {
    const r = await smoke(() => LISTED_NOT_SERVED);
    expect(r.minutes).toBe(READY_DEADLINE_MS / 60_000);
    expect(r.failed).toContain(`within ${READY_DEADLINE_MS / 60_000}m`);
    expect(r.failed).toContain('instar-1.3.55.tgz');
  });

  it('does not try again after any other error', async () => {
    const r = await smoke(() => 'npm error code EINTEGRITY\nnpm error sha512 mismatch, 404 bytes\n');
    expect(r.asked).toBe(1);
    expect(r.failed).toContain('EINTEGRITY');
    expect(notThereYet('spawnSync npm ETIMEDOUT')).toBe(false);
  });
});
