import { describe, expect, it } from 'vitest';
import { RELEASE_CHAIN_LIMITS, composeReleaseRows, composedReleaseDigest, walkReleaseChain, type ChainCommit } from '../../src/localVerify/releaseChain.js';
import { digestRows } from '../../src/localVerify/releaseDelta.js';

const sha = (c: string) => c.repeat(40);
const blob = (n: number) => n.toString(16).padStart(40, '0');
const row = (p: string, o: number | null, n: number | null) => JSON.stringify([p, o === null ? undefined : blob(o), n === null ? undefined : blob(n)]);

describe('composeReleaseRows — releases combine path by path, never by digest', () => {
  it('one release composes to its own rows, so its digest is the certified digest', () => {
    const r = [row('package.json', 1, 2), row('upgrades/1.0.1.md', null, 3), row('upgrades/next/a.md', 4, null)].sort();
    expect(composeReleaseRows([r])).toEqual(r);
    expect(composedReleaseDigest([r])).toBe(digestRows(r));
  });

  it('two releases: a shared path keeps the first old blob and the last new blob', () => {
    const r1 = [row('package.json', 1, 2), row('upgrades/1.0.1.md', null, 3), row('upgrades/next/a.md', 4, null)];
    const r2 = [row('package.json', 2, 5), row('upgrades/1.0.2.md', null, 6), row('upgrades/next/b.md', 7, null)];
    expect(composeReleaseRows([r1, r2])).toEqual([
      row('package.json', 1, 5), row('upgrades/1.0.1.md', null, 3), row('upgrades/1.0.2.md', null, 6),
      row('upgrades/next/a.md', 4, null), row('upgrades/next/b.md', 7, null),
    ].sort());
  });

  it('a path that does not continue (something else changed it in between) refuses', () => {
    expect(composeReleaseRows([[row('package.json', 1, 2)], [row('package.json', 9, 5)]])).toBeNull();
  });

  it('a change made and undone across releases leaves no row', () => {
    expect(composeReleaseRows([[row('x.md', 1, 2), row('package.json', 3, 4)], [row('x.md', 2, 1)]])).toEqual([row('package.json', 3, 4)]);
  });

  it('refuses empty input, an empty release, a duplicate path, an unchanged row and a bad blob', () => {
    expect(composeReleaseRows([])).toBeNull();
    expect(composeReleaseRows([[]])).toBeNull();
    expect(composeReleaseRows([[row('a', 1, 2), row('a', 2, 3)]])).toBeNull();
    expect(composeReleaseRows([[row('a', 1, 1)]])).toBeNull();
    expect(composeReleaseRows([[JSON.stringify(['a', 'nothex', blob(1)])]])).toBeNull();
    expect(composeReleaseRows([['not json']])).toBeNull();
  });
});

describe('walkReleaseChain — live main back to the tested base through certified releases only', () => {
  const D = (c: string) => c.repeat(64);
  const graph = (g: Record<string, ChainCommit>) => async (s: string) => g[s] ?? null;
  const T = sha('a'), R1 = sha('b'), L = sha('c'), R2 = sha('d'), X = sha('e');

  it('one release', async () => {
    const w = await walkReleaseChain({ testedBase: T, mainSha: R1, commit: graph({ [R1]: { parents: [T], certifiedRelease: { delta: D('1') } } }) });
    expect(w).toEqual({ ok: true, releases: [{ sha: R1, parent: T, delta: D('1') }], landings: [] });
  });

  it('release, landing, release: refused for a single car, credited for a car tested on the landing', async () => {
    const g = graph({
      [R2]: { parents: [L], certifiedRelease: { delta: D('2') } },
      [L]: { parents: [R1] },
      [R1]: { parents: [T], certifiedRelease: { delta: D('1') } },
    });
    expect(await walkReleaseChain({ testedBase: T, mainSha: R2, commit: g })).toEqual({ ok: false, reason: 'unexpected-commit', at: L });
    const w = await walkReleaseChain({ testedBase: T, mainSha: R2, landings: new Set([L]), commit: g });
    expect(w).toEqual({ ok: true, releases: [{ sha: R1, parent: T, delta: D('1') }, { sha: R2, parent: L, delta: D('2') }], landings: [L] });
  });

  it('two releases back to back', async () => {
    const w = await walkReleaseChain({ testedBase: T, mainSha: R2, commit: graph({
      [R2]: { parents: [R1], certifiedRelease: { delta: D('2') } },
      [R1]: { parents: [T], certifiedRelease: { delta: D('1') } },
    }) });
    expect(w.ok && w.releases.map((r) => r.sha)).toEqual([R1, R2]);
  });

  it('refuses: no release, merge commit, unreadable, throwing reader, bad input, too long', async () => {
    expect(await walkReleaseChain({ testedBase: T, mainSha: L, landings: new Set([L]), commit: graph({ [L]: { parents: [T] } }) }))
      .toEqual({ ok: false, reason: 'no-release' });
    expect(await walkReleaseChain({ testedBase: T, mainSha: R1, commit: graph({ [R1]: { parents: [T, X], certifiedRelease: { delta: D('1') } } }) }))
      .toEqual({ ok: false, reason: 'merge-commit', at: R1 });
    expect(await walkReleaseChain({ testedBase: T, mainSha: R1, commit: graph({}) })).toEqual({ ok: false, reason: 'unreadable', at: R1 });
    expect(await walkReleaseChain({ testedBase: T, mainSha: R1, commit: async () => { throw new Error('x'); } })).toEqual({ ok: false, reason: 'unreadable', at: R1 });
    expect(await walkReleaseChain({ testedBase: T, mainSha: T, commit: graph({}) })).toEqual({ ok: false, reason: 'invalid-input' });
    expect(await walkReleaseChain({ testedBase: 'short', mainSha: R1, commit: graph({}) })).toEqual({ ok: false, reason: 'invalid-input' });
    // A chain one longer than the bound.
    const g: Record<string, ChainCommit> = {};
    const ids = Array.from({ length: RELEASE_CHAIN_LIMITS.maxSteps + 1 }, (_, i) => (i + 1).toString(16).padStart(40, '0'));
    ids.forEach((id, i) => { g[id] = { parents: [i === 0 ? T : ids[i - 1]], certifiedRelease: { delta: D('1') } }; });
    expect(await walkReleaseChain({ testedBase: T, mainSha: ids[ids.length - 1], commit: graph(g) })).toMatchObject({ ok: false, reason: 'too-long' });
  });

  it('a release delta that is not a digest is not a certified release', async () => {
    expect(await walkReleaseChain({ testedBase: T, mainSha: R1, commit: graph({ [R1]: { parents: [T], certifiedRelease: { delta: 'nope' } } }) }))
      .toEqual({ ok: false, reason: 'unexpected-commit', at: R1 });
  });
});
