// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
// safe-git-allow: test fixture setup — builds the instar-shaped home the production scope guards (as safeGitCarveOut.test.ts).
/**
 * The release-equal CHAIN proof on real Git (Chief 884b32ec, 2fd5686a; Scaling 2bb782e8).
 *
 *   T   the tested base: version 1.0.1, one pending fragment upgrades/next/fix-a.md
 *   H   the PR head, one commit on T: adds src/b.ts and its OWN fragment upgrades/next/pr-b.md
 *   R1  certified release, sole parent T: 1.0.2, fix-a.md folds into upgrades/1.0.2.md
 *   R2  certified release, sole parent R1: 1.0.3, writes upgrades/1.0.3.md (every certified release writes its note file)
 *   X   an ordinary commit between R1 and a release R2x above it (a landing the car was NOT tested on)
 * Negatives: a PR that also edits package.json (Hp), a PR that writes a path a release consumes (Hc).
 * The verify root sits in an instar-shaped home, so every git step runs under the production scope.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeGitExecutor } from '../../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { releaseDelta } from '../../../src/localVerify/releaseDelta.js';
import { walkReleaseChain, type ChainCommit } from '../../../src/localVerify/releaseChain.js';
import { computeReleaseProof, decideReleaseChainProof } from '../../../src/localVerify/releaseLocalProof.js';

const roots: string[] = [];
afterEach(() => {
  for (const d of roots.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'releaseChainProof.test' });
});

const pkg = (v: string, priv = true) => `{\n  "name": "x",\n  "version": "${v}",\n  "private": ${priv}\n}\n`;
const lock = (v: string) => `{\n  "name": "x",\n  "version": "${v}",\n  "packages": {\n    "": {\n      "name": "x",\n      "version": "${v}"\n    }\n  }\n}\n`;

function fixture() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrc-')));
  roots.push(root);
  const work = path.join(root, 'work');
  // The production scope: an instar-shaped agent home (itself a checkout, with the source-tree marker), so the
  // scoped runner admits only LOCAL_VERIFY_CLONE_VERBS here, exactly as on the Studio (Scaling a5825536: a
  // `rev-list` read passed in a plain temp folder and was refused in production).
  const home = path.join(root, 'home');
  const verifyRoot = path.join(home, '.worktrees', '.verify');
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  // Raw git: SafeGitExecutor rightly refuses to build a marked source tree.
  const homeGit = (args: string[]) => execFileSync('git', args, { cwd: home, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  homeGit(['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(home, '.instar-source-tree'), '');
  fs.writeFileSync(path.join(home, 'package.json'), '{"name":"instar"}\n');
  fs.writeFileSync(path.join(home, '.gitignore'), '.worktrees/\n');
  homeGit(['add', '-A']);
  homeGit(['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'home']);
  fs.mkdirSync(verifyRoot, { recursive: true });
  const git = (args: string[], cwd = work): string => SafeGitExecutor.run(args, { cwd, operation: 'releaseChainProof.test' }).trim();
  const write = (rel: string, text: string) => { fs.mkdirSync(path.join(work, path.dirname(rel)), { recursive: true }); fs.writeFileSync(path.join(work, rel), text); };
  const remove = (rel: string) => SafeFsExecutor.safeRmSync(path.join(work, rel), { force: true, operation: 'releaseChainProof.test' });
  const commit = (msg: string): string => { git(['add', '-A']); git(['commit', '-q', '-m', msg]); return git(['rev-parse', 'HEAD']); };
  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.name', 'Fixture']);
  git(['config', 'user.email', 'fixture@example.invalid']);
  git(['config', 'commit.gpgsign', 'false']);
  git(['config', 'merge.directoryRenames', 'false']);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true']);
  git(['config', 'uploadpack.allowReachableSHA1InWant', 'true']);
  write('package.json', pkg('1.0.1')); write('package-lock.json', lock('1.0.1')); write('src/a.ts', 'a\n');
  write('upgrades/next/README.md', 'pending notes\n'); write('upgrades/next/fix-a.md', 'note a\n'); write('upgrades/1.0.1.md', 'old\n');
  const T = commit('T');
  git(['checkout', '-q', '-b', 'pr']);
  write('src/b.ts', 'b\n'); write('upgrades/next/pr-b.md', 'note b\n');
  const H = commit('H: adds its own fragment');
  git(['checkout', '-q', '-b', 'pr-pkg', T]);
  write('src/b.ts', 'b\n'); write('package.json', pkg('1.0.1', false));
  const Hp = commit('Hp: also edits package.json');
  git(['checkout', '-q', '-b', 'pr-consumed', T]);
  write('upgrades/1.0.2.md', 'a different note\n');
  const Hc = commit('Hc: writes a path the release consumes');
  git(['checkout', '-q', 'main']);
  write('package.json', pkg('1.0.2')); write('package-lock.json', lock('1.0.2'));
  remove('upgrades/next/fix-a.md'); write('upgrades/1.0.2.md', 'note a\n');
  const R1 = commit('chore: release v1.0.2 [skip ci]');
  write('package.json', pkg('1.0.3')); write('package-lock.json', lock('1.0.3')); write('upgrades/1.0.3.md', 'no pending notes\n');
  const R2 = commit('chore: release v1.0.3 [skip ci]');
  git(['checkout', '-q', '-b', 'other', R1]);
  write('src/c.ts', 'c\n');
  const X = commit('X: an ordinary landing the car was not tested on');
  write('package.json', pkg('1.0.3')); write('package-lock.json', lock('1.0.3')); write('upgrades/1.0.3.md', 'no pending notes\n');
  const R2x = commit('chore: release v1.0.3 [skip ci]');
  git(['checkout', '-q', 'main']);
  const tree = (rev: string) => git(['rev-parse', `${rev}^{tree}`]);
  const mergeTree = (a: string, b: string) => git(['merge-tree', '--write-tree', a, b]).split('\n')[0];
  const read = async (resource: string): Promise<string | null> => {
    const b = /^blobs\/([0-9a-f]{40})$/.exec(resource);
    if (b) return JSON.stringify({ sha: b[1], encoding: 'base64', content: Buffer.from(git(['cat-file', 'blob', b[1]]) + '\n').toString('base64') });
    const m = /^trees\/([0-9a-f]{40})$/.exec(resource);
    if (!m) return null;
    const entries = git(['ls-tree', '-z', m[1]]).split('\0').filter(Boolean).map((rec) => {
      const t = rec.indexOf('\t'); const [mode, type, sha] = rec.slice(0, t).split(' ');
      return { path: rec.slice(t + 1), mode, type, sha };
    });
    return JSON.stringify({ sha: m[1], truncated: false, tree: entries });
  };
  git(['clone', '-q', '--bare', work, path.join(verifyRoot, 'repo.git')], root);
  const certify = async (rel: string, parent: string, v: string) => ({ sha: rel, delta: (await releaseDelta(read, tree(parent), tree(rel), v))! });
  return { verifyRoot, remote: work, ids: { T, H, Hp, Hc, R1, R2, X, R2x }, tree, mergeTree, git, certify };
}

describe('the release chain proof on real Git', () => {
  it('a car that adds its own fragment is credited across two back-to-back releases, and its fragment survives', async () => {
    const f = fixture();
    const { T, H, R1, R2 } = f.ids;
    const certified = [await f.certify(R1, T, '1.0.2'), await f.certify(R2, R1, '1.0.3')];
    expect(certified.every((c) => /^[0-9a-f]{64}$/.test(c.delta))).toBe(true);
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: T, mainSha: R2, headSha: H,
      releases: [{ sha: R1, parent: T }, { sha: R2, parent: R1 }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.prospectiveTree).toBe(f.mergeTree(R2, H));
    expect(r.chain?.perRelease.map((x) => x.delta)).toEqual(certified.map((c) => c.delta));
    expect(r.delta).toBe(r.chain?.composed);
    expect(decideReleaseChainProof(r, { recordMergeTree: f.mergeTree(T, H), certified })).toEqual({ credit: true });
    // The car's own fragment is in the prospective merge; the consumed one is not.
    const ls = f.git(['ls-tree', '-r', '--name-only', r.prospectiveTree, 'upgrades/']).split('\n');
    expect(ls).toContain('upgrades/next/pr-b.md');
    expect(ls).not.toContain('upgrades/next/fix-a.md');
  });

  it('refuses a car that edits package.json, and a car that writes a path a release consumes', async () => {
    const f = fixture();
    const { T, Hp, Hc, R1, R2 } = f.ids;
    const certified = [await f.certify(R1, T, '1.0.2'), await f.certify(R2, R1, '1.0.3')];
    const releases = [{ sha: R1, parent: T }, { sha: R2, parent: R1 }];
    for (const head of [Hp, Hc]) {
      const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: T, mainSha: R2, headSha: head, releases });
      expect(decideReleaseChainProof(r, { recordMergeTree: f.mergeTree(T, head), certified }).credit).toBe(false);
    }
  });

  it('refuses a wrong parent for a release, and a certificate that does not match the local release delta', async () => {
    const f = fixture();
    const { T, H, R1, R2 } = f.ids;
    const bad = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: T, mainSha: R2, headSha: H,
      releases: [{ sha: R1, parent: T }, { sha: R2, parent: T }] });
    expect(bad).toMatchObject({ ok: false, reason: 'chain-invalid' });
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: T, mainSha: R2, headSha: H,
      releases: [{ sha: R1, parent: T }, { sha: R2, parent: R1 }] });
    const c1 = await f.certify(R1, T, '1.0.2');
    expect(decideReleaseChainProof(r, { recordMergeTree: f.mergeTree(T, H), certified: [c1, { sha: R2, delta: 'b'.repeat(64) }] }))
      .toEqual({ credit: false, reason: 'release-delta-uncertified' });
  });

  it('an ordinary landing between the releases stops the walk for a single car, before any proof is computed', async () => {
    const f = fixture();
    const { T, R1, X, R2x } = f.ids;
    const parentOf = (c: string) => f.git(['rev-list', '--parents', '-n', '1', c]).split(' ').slice(1);
    const certifiedAt = new Map([[R1, 'd'.repeat(64)], [R2x, 'e'.repeat(64)]]);
    const commit = async (sha: string): Promise<ChainCommit> => ({ parents: parentOf(sha),
      ...(certifiedAt.has(sha) ? { certifiedRelease: { delta: certifiedAt.get(sha)! } } : {}) });
    expect(await walkReleaseChain({ testedBase: T, mainSha: R2x, commit })).toEqual({ ok: false, reason: 'unexpected-commit', at: X });
  });
});
