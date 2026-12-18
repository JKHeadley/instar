// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * The local release proof on real Git (Operations release-proof-20261218.md; Chief 8a79361b, 95c1a916).
 *
 * Shape of #4750 with fresh commits:
 *   T   the tested base (545cce14): version 1.0.1, one pending fragment upgrades/next/fix-a.md
 *   H   the PR head (70aeb2bb), one commit on T: adds src/b.ts and its own fragment upgrades/next/pr-b.md
 *   R   the certified release (67d70bf5), sole parent T: version 1.0.2, fix-a.md folds into upgrades/1.0.2.md
 *   L   the landing (84427c17): sole parent R, tree = merge(R, H)
 * Negatives: a PR that also edits package.json (Hp), a main with an extra ordinary commit above the
 * release (X), and a PR whose own merge conflicts with the release (Hc).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeGitExecutor } from '../../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { releaseDelta } from '../../../src/localVerify/releaseDelta.js';
import {
  RELEASE_PROOF_LIMITS, computeReleaseProof, decideReleaseProof, releaseProofBusy,
} from '../../../src/localVerify/releaseLocalProof.js';

const roots: string[] = [];
afterEach(() => {
  for (const d of roots.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'releaseLocalProof.test' });
});

const pkg = (v: string, priv = true) => `{\n  "name": "x",\n  "version": "${v}",\n  "private": ${priv}\n}\n`;
const lock = (v: string) => `{\n  "name": "x",\n  "version": "${v}",\n  "packages": {\n    "": {\n      "name": "x",\n      "version": "${v}"\n    }\n  }\n}\n`;

function fixture(opts: { verifierClone?: boolean } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrp-')));
  roots.push(root);
  const work = path.join(root, 'work');
  const verifyRoot = path.join(root, 'home', '.worktrees', '.verify');
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(verifyRoot, { recursive: true });
  const git = (args: string[], cwd = work): string => SafeGitExecutor.run(args, { cwd, operation: 'releaseLocalProof.test' }).trim();
  const write = (rel: string, text: string) => { fs.mkdirSync(path.join(work, path.dirname(rel)), { recursive: true }); fs.writeFileSync(path.join(work, rel), text); };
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
  const T = commit('T (545cce14)');
  git(['checkout', '-q', '-b', 'pr']);
  write('src/b.ts', 'b\n'); write('upgrades/next/pr-b.md', 'note b\n');
  const H = commit('H (70aeb2bb)');
  git(['checkout', '-q', '-b', 'pr-pkg', T]);
  write('src/b.ts', 'b\n'); write('package.json', pkg('1.0.1', false));
  const Hp = commit('Hp: also edits package.json');
  git(['checkout', '-q', '-b', 'pr-conflict', T]);
  write('upgrades/1.0.2.md', 'a different note\n');
  const Hc = commit('Hc: writes the release note file');
  git(['checkout', '-q', 'main']);
  write('package.json', pkg('1.0.2')); write('package-lock.json', lock('1.0.2'));
  SafeFsExecutor.safeRmSync(path.join(work, 'upgrades/next/fix-a.md'), { force: true, operation: 'release-local-proof-test' });
  write('upgrades/1.0.2.md', 'note a\n');
  const R = commit('chore: release v1.0.2 [skip ci]');
  git(['checkout', '-q', '-b', 'extra']);
  write('src/c.ts', 'c\n');
  const X = commit('X: an ordinary change above the release');
  git(['checkout', '-q', 'main']);
  const tree = (rev: string) => git(['rev-parse', `${rev}^{tree}`]);
  const mergeTree = (a: string, b: string) => git(['merge-tree', '--write-tree', a, b]).split('\n')[0];
  const read = async (resource: string): Promise<string | null> => {
    const b = /^blobs\/([0-9a-f]{40})$/.exec(resource);
    if (b) return JSON.stringify({ sha: b[1], encoding: 'base64', content: Buffer.from(git(['cat-file', 'blob', b[1]]) + '\n').toString('base64') });
    const m = /^trees\/([0-9a-f]{40})$/.exec(resource);
    if (!m) return null;
    const out = git(['ls-tree', '-z', m[1]]);
    const entries = out.split('\0').filter(Boolean).map((rec) => {
      const t = rec.indexOf('\t'); const [mode, type, sha] = rec.slice(0, t).split(' ');
      return { path: rec.slice(t + 1), mode, type, sha };
    });
    return JSON.stringify({ sha: m[1], truncated: false, tree: entries });
  };
  if (opts.verifierClone !== false) git(['clone', '-q', '--bare', work, path.join(verifyRoot, 'repo.git')], root);
  return { root, work, verifyRoot, remote: work, ids: { T, H, Hp, Hc, R, X }, tree, mergeTree, read, git };
}

type Fx = ReturnType<typeof fixture>;
const certifiedOf = async (f: Fx) => releaseDelta(f.read, f.tree(f.ids.T), f.tree(f.ids.R), '1.0.2');
const scratchLeft = (f: Fx) => {
  const d = path.join(f.verifyRoot, 'release-proof');
  return fs.existsSync(d) ? fs.readdirSync(d).filter((n) => n.startsWith('rp-')) : [];
};

describe('computeReleaseProof on real Git', () => {
  it('#4750 shape: the tested merge and the prospective merge differ by exactly the certified release delta', async () => {
    const f = fixture();
    const certified = await certifiedOf(f);
    expect(certified).toMatch(/^[0-9a-f]{64}$/);
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.testedTree).toBe(f.mergeTree(f.ids.T, f.ids.H));
    expect(r.prospectiveTree).toBe(f.mergeTree(f.ids.R, f.ids.H));
    expect(r.delta).toBe(certified);
    expect(decideReleaseProof(r, { recordMergeTree: f.mergeTree(f.ids.T, f.ids.H), certifiedDelta: certified! })).toEqual({ credit: true });
    expect(scratchLeft(f)).toEqual([]);
  });

  it('the PR carries its own release fragment beside the folded one: still exactly the release delta', async () => {
    const f = fixture();
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const prospective = f.mergeTree(f.ids.R, f.ids.H); // the same tree, written into the fixture (the proof's scratch is gone)
    expect(r.prospectiveTree).toBe(prospective);
    expect(f.git(['ls-tree', '--name-only', prospective, 'upgrades/next/']).split('\n')).toEqual(
      ['upgrades/next/README.md', 'upgrades/next/pr-b.md']);
  });

  it('a PR that also changes package.json gets no credit (the merges differ beyond the release, or conflict)', async () => {
    const f = fixture();
    const certified = (await certifiedOf(f))!;
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.Hp });
    const v = decideReleaseProof(r, { recordMergeTree: f.mergeTree(f.ids.T, f.ids.Hp), certifiedDelta: certified });
    expect(v.credit).toBe(false);
  });

  it('main with an ordinary commit above the release: the delta is not the certified one', async () => {
    const f = fixture();
    const certified = (await certifiedOf(f))!;
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.X, headSha: f.ids.H });
    // src/c.ts is not a release file, so the two merges differ by more than any release: no delta at all.
    expect(r).toMatchObject({ ok: false, reason: 'delta-unavailable' });
    expect(decideReleaseProof(r, { recordMergeTree: f.mergeTree(f.ids.T, f.ids.H), certifiedDelta: certified })).toEqual({ credit: false, reason: 'git-delta-unavailable' });
  });

  it('a PR whose merge conflicts with the release is a conflict at the prospective stage, and the scratch is removed', async () => {
    const f = fixture();
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.Hc });
    expect(r).toMatchObject({ ok: false, reason: 'conflict', stage: 'prospective' });
    expect(decideReleaseProof(r, { recordMergeTree: 'f'.repeat(40), certifiedDelta: 'a'.repeat(64) })).toEqual({ credit: false, reason: 'git-conflict-prospective' });
    expect(scratchLeft(f)).toEqual([]);
  });

  it('a wrong certified hash or a different recorded tested tree refuses', async () => {
    const f = fixture();
    const certified = (await certifiedOf(f))!;
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
    const tested = f.mergeTree(f.ids.T, f.ids.H);
    expect(decideReleaseProof(r, { recordMergeTree: tested, certifiedDelta: 'b'.repeat(64) })).toEqual({ credit: false, reason: 'release-delta-differs' });
    expect(tested).toBe(f.tree(f.ids.H)); // H descends from T: the tested merge is H's own tree
    expect(decideReleaseProof(r, { recordMergeTree: f.tree(f.ids.T), certifiedDelta: certified })).toEqual({ credit: false, reason: 'tested-tree-differs' });
    expect(decideReleaseProof(r, { recordMergeTree: tested, certifiedDelta: 'not-a-digest' })).toEqual({ credit: false, reason: 'release-delta-differs' });
  });

  it('objects missing from the verifier clone are fetched from the canonical remote by exact id', async () => {
    const f = fixture({ verifierClone: false });
    f.git(['init', '-q', '--bare', path.join(f.verifyRoot, 'repo.git')], f.root);
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
    expect(r).toMatchObject({ ok: true, fetched: true });
  });

  it('objects missing everywhere: no proof, and the scratch is removed', async () => {
    const f = fixture({ verifierClone: false });
    f.git(['init', '-q', '--bare', path.join(f.verifyRoot, 'repo.git')], f.root);
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: path.join(f.root, 'nowhere'), testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
    expect(r.ok).toBe(false);
    expect(scratchLeft(f)).toEqual([]);
  });

  it('nothing is written to the verifier clone', async () => {
    const f = fixture();
    const clone = path.join(f.verifyRoot, 'repo.git');
    const before = f.git(['for-each-ref'], clone) + f.git(['count-objects', '-v'], clone);
    await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
    expect(f.git(['for-each-ref'], clone) + f.git(['count-objects', '-v'], clone)).toBe(before);
  });

  it('a step timeout gives no proof', async () => {
    const f = fixture();
    const r = await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H },
      { git: async () => ({ status: null, stdout: '', stderr: '', timedOut: true }) });
    expect(r).toMatchObject({ ok: false, reason: 'timeout' });
    expect(RELEASE_PROOF_LIMITS.totalMs).toBeLessThanOrEqual(120_000);
  });

  it('a second concurrent call is refused as busy (single flight), never queued', async () => {
    const f = fixture();
    const input = { verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H };
    const first = computeReleaseProof(input);
    expect(releaseProofBusy()).toBe(true);
    expect(await computeReleaseProof(input)).toMatchObject({ ok: false, reason: 'busy' });
    expect((await first).ok).toBe(true);
    expect(releaseProofBusy()).toBe(false);
  });

  it('invalid ids or a verify root of the wrong shape are refused before any Git call', async () => {
    const f = fixture();
    let calls = 0;
    const git = async () => { calls++; return { status: null, stdout: '', stderr: '', timedOut: true }; };
    expect(await computeReleaseProof({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, testedBase: 'HEAD', mainSha: f.ids.R, headSha: f.ids.H }, { git }))
      .toMatchObject({ ok: false, reason: 'invalid-input' });
    expect(await computeReleaseProof({ verifyRoot: f.root, remoteUrl: f.remote, testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H }, { git }))
      .toMatchObject({ ok: false, reason: 'verify-root-invalid' });
    expect(calls).toBe(0);
  });
});
