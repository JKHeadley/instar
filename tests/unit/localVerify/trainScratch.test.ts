import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeTrainPlan, independentHeads } from '../../../src/localVerify/trainScratch.js';
import { realScratchGit, type ScratchGitRunner } from '../../../src/localVerify/stalePreviewProof.js';
import { buildStalePreviewFixture, cleanupStalePreviewFixtures } from '../../helpers/stalePreviewGitFixture.js';

afterEach(() => cleanupStalePreviewFixtures());

function setup(sourceClone: 'main-only' | 'full' = 'main-only') {
  const f = buildStalePreviewFixture({ sourceClone });
  // L and C have only M0 in common. L makes the same edit as P, and C adds another file change.
  const snapshot = {
    mainSha: f.ids.M0, leaseEpoch: 7, leaseHolder: 'studio',
    policyHash: 'a'.repeat(64), verifierVersion: 'vh3:' + 'b'.repeat(32),
    cars: [{ pr: 31, headSha: f.ids.L }, { pr: 32, headSha: f.ids.C }],
  };
  return { f, input: { verifyRoot: f.verifyRoot, remoteUrl: f.remote, snapshot } };
}

describe('train scratch prediction on real Git fixtures', () => {
  it('rebuilds the same commits, fetches real heads only and leaves the verifier clone untouched', async () => {
    const { input, f } = setup();
    const before = f.snapshot(path.join(f.verifyRoot, 'repo.git'));
    const git = vi.fn(realScratchGit);
    const first = await computeTrainPlan(input, { git });
    expect(first?.prefix.map(s => s.tree)).toEqual([f.trees.P, f.trees.C]);
    expect(first?.prefix[1].baseSha).toBe(first?.prefix[0].commit);
    expect(git.mock.calls.filter(([args]) => args[0] === 'fetch').map(([args]) => args.slice(-3)))
      .toEqual([[f.ids.M0, f.ids.L, f.ids.C]]);
    expect(await computeTrainPlan(input)).toEqual(first);
    expect(f.snapshot(path.join(f.verifyRoot, 'repo.git'))).toEqual(before);
    expect(fs.readdirSync(path.join(f.verifyRoot, 'train'))).toEqual([]);
  });

  it('refuses the complete plan when the second merge conflicts, without a fetch on a complete clone', async () => {
    const { input, f } = setup('full');
    input.snapshot.cars[1].headSha = f.ids.C6;
    const git = vi.fn(realScratchGit);
    expect(await computeTrainPlan(input, { git })).toBeNull();
    expect(git.mock.calls.filter(([args]) => args[0] === 'merge-tree')).toHaveLength(2);
    expect(git.mock.calls.some(([args]) => args[0] === 'fetch')).toBe(false);
    expect(fs.readdirSync(path.join(f.verifyRoot, 'train'))).toEqual([]);
  });

  it('refuses invalid paths and stops at the first lost lease or expired deadline', async () => {
    const { input, f } = setup();
    let current = true;
    let now = 0;
    const fake: ScratchGitRunner = async () => {
      current = false;
      now += 200_000;
      return { status: 0, stdout: '', stderr: '', timedOut: false };
    };
    const git = vi.fn(fake);
    expect(await computeTrainPlan({ ...input, verifyRoot: f.home }, { git })).toBeNull();
    expect(await computeTrainPlan({ ...input, remoteUrl: 'ssh://elsewhere' }, { git })).toBeNull();
    expect(git).not.toHaveBeenCalled();
    expect(await computeTrainPlan({ ...input, isCurrent: () => current }, { git })).toBeNull();
    expect(git).toHaveBeenCalledTimes(1);
    expect(await computeTrainPlan(input, { git, now: () => now })).toBeNull();
    expect(git).toHaveBeenCalledTimes(2);
    expect(fs.readdirSync(path.join(f.verifyRoot, 'train'))).toEqual([]);
  });
});

describe('independence before prediction and fallback', () => {
  it('proves the real heads without fetching main or creating a synthetic commit', async () => {
    const { input, f } = setup();
    const git = vi.fn(realScratchGit);
    expect(await independentHeads({ ...input, parent: f.ids.L, child: f.ids.C }, { git })).toBe(true);
    const calls = git.mock.calls.map(([a]) => a);
    expect(calls.filter(a => a[0] === 'fetch')).toEqual([[
      'fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head', 'origin', f.ids.L, f.ids.C,
    ]]);
    expect(calls.some(a => a[0] === 'merge-tree' || a[0] === 'commit-tree')).toBe(false);
    expect(fs.readdirSync(path.join(f.verifyRoot, 'train'))).toEqual([]);
  });

  it('refuses a stack in either order and ambiguous or equal heads', async () => {
    const { f, input } = setup('full');
    for (const [parent, child] of [[f.ids.P, f.ids.C], [f.ids.C, f.ids.P], [f.ids.X1, f.ids.Y1], [f.ids.P, f.ids.P]]) {
      expect(await independentHeads({ ...input, parent, child })).toBe(false);
      input.snapshot.cars[0].headSha = parent;
      input.snapshot.cars[1].headSha = child;
      expect(await computeTrainPlan(input)).toBeNull();
    }
  });

  it('declines a shallow or promisor object store even if both tips are present', async () => {
    const shallow = buildStalePreviewFixture({ sourceClone: 'shallow' });
    expect(await independentHeads({
      verifyRoot: shallow.verifyRoot, remoteUrl: shallow.remote, parent: shallow.ids.L, child: shallow.ids.C,
    })).toBe(false);
    const { input, f } = setup('full');
    fs.writeFileSync(path.join(f.verifyRoot, 'repo.git', 'objects', 'pack', 'fixture.promisor'), '');
    expect(await independentHeads({ ...input, parent: f.ids.L, child: f.ids.C })).toBe(false);
    expect(await computeTrainPlan(input)).toBeNull();
  });

  it('rejects an unreadable ancestor or inconclusive negative proof', async () => {
    const { f, input } = setup('full');
    for (const fail of ['log', '--is-ancestor']) {
      const git: ScratchGitRunner = async (args, opts) => args.includes(fail)
        ? { status: 128, timedOut: false, stdout: '', stderr: 'missing object' }
        : realScratchGit(args, opts);
      expect(await independentHeads({ ...input, parent: f.ids.L, child: f.ids.C }, { git })).toBe(false);
      expect(await computeTrainPlan(input, { git })).toBeNull();
    }
  });
});
