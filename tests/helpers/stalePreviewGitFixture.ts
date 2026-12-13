// safe-fs-allow: test helper — SafeFsExecutor used for tmpdir cleanup.
/**
 * Real Git fixtures for the stale merge preview proof (docs/specs/local-verify-stale-preview-proof.md).
 *
 * Reproduces the SHAPE of #4656 with fresh commits (Git ids cannot be reproduced; the labels map
 * each fixture commit to the production commit it stands for):
 *
 *   M0  (370643e4)  main before the parent landed
 *   P   (60f99126)  the parent PR's tested head, one commit on M0 (changes a.txt)
 *   L   (de7b971c)  the parent's SQUASH landing: one parent M0, tree = P's tree (f651f1c3)
 *   Lm              the parent's MERGE landing: parents [M0, P], tree = P's tree
 *   C   (195730dc)  the dependent head, one commit on P (changes b.txt); tested tree T = C's tree (ea62c407)
 *   C2              #4659's shape: a dependent two commits above P (changes b.txt then c.txt)
 *   C6              Group 6s: a dependent on P that changes the line P changed (conflicts against a squash landing)
 *   X1, Y1          a criss-cross pair (two best merge bases: ambiguous)
 *
 * The "remote" is a local work repository that serves any SHA (uploadpack.allowAnySHA1InWant), so
 * the adapter's fetch is exercised without the network. The agent home has the real verify-root
 * shape (`<home>/.worktrees/.verify`) and, optionally, the verifier's own bare clone with only M0.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

export interface StalePreviewGitFixture {
  root: string;
  remote: string;
  home: string;
  verifyRoot: string;
  ids: { M0: string; P: string; L: string; Lm: string; C: string; C2: string; C6: string; X1: string; Y1: string; A: string };
  trees: { P: string; C: string; C2: string };
  git(args: string[], cwd?: string): string;
  /** Every ref and the loose/packed object count of a repository (to prove nothing was written there). */
  snapshot(gitDir: string): { refs: string; objects: number };
  cleanup(): void;
}

const roots: string[] = [];

export function cleanupStalePreviewFixtures(): void {
  for (const d of roots.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'stalePreviewGitFixture' });
}

export function buildStalePreviewFixture(opts: { sourceClone?: 'main-only' | 'shallow' | 'full' | 'none'; shallowRemote?: boolean } = {}): StalePreviewGitFixture {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvsp-')));
  roots.push(root);
  const work = path.join(root, 'work');
  const home = path.join(root, 'home');
  const verifyRoot = path.join(home, '.worktrees', '.verify');
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(verifyRoot, { recursive: true });
  const git = (args: string[], cwd = work): string => SafeGitExecutor.run(args, { cwd, operation: 'stalePreviewGitFixture' }).trim();
  const write = (f: string, text: string) => fs.writeFileSync(path.join(work, f), text);
  const commit = (msg: string): string => { git(['add', '-A']); git(['commit', '-q', '-m', msg]); return git(['rev-parse', 'HEAD']); };
  const commitTree = (tree: string, parents: string[], msg: string): string =>
    git(['commit-tree', tree, ...parents.flatMap((p) => ['-p', p]), '-m', msg]);

  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.name', 'Fixture']);
  git(['config', 'user.email', 'fixture@example.invalid']);
  git(['config', 'commit.gpgsign', 'false']);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true']);
  git(['config', 'uploadpack.allowReachableSHA1InWant', 'true']);
  write('a.txt', 'x\n'); write('b.txt', '1\n'); write('c.txt', 'k\n');
  const M0 = commit('M0 (370643e4)');
  git(['checkout', '-q', '-b', 'parent']);
  write('a.txt', 'y\n');
  const P = commit('P (60f99126)');
  git(['checkout', '-q', '-b', 'child']);
  write('b.txt', '2\n');
  const C = commit('C (195730dc)');
  write('c.txt', 'k2\n');
  const C2 = commit('C2 (#4659 shape)');
  git(['checkout', '-q', '-b', 'group6s', P]);
  write('a.txt', 'z\n');
  const C6 = commit('C6 (Group 6s)');
  git(['checkout', '-q', 'main']);
  const treeOf = (c: string) => git(['rev-parse', `${c}^{tree}`]);
  const L = commitTree(treeOf(P), [M0], 'L squash landing (de7b971c)');
  const Lm = commitTree(treeOf(P), [M0, P], 'Lm merge landing');
  const A = commitTree(treeOf(M0), [M0], 'A');
  const B = commitTree(treeOf(M0), [M0], 'B');
  const X1 = commitTree(treeOf(M0), [A, B], 'X1');
  const Y1 = commitTree(treeOf(M0), [B, A], 'Y1');
  for (const [ref, c] of [['landed-squash', L], ['landed-merge', Lm], ['cross-x', X1], ['cross-y', Y1]] as const) git(['update-ref', `refs/heads/${ref}`, c]);

  let remote = work;
  if (opts.shallowRemote) {
    // A shallow serving repository: it has only the tips, so fetched history is incomplete.
    remote = path.join(root, 'shallow-remote');
    git(['clone', '-q', '--no-local', '--depth', '1', '--no-single-branch', `file://${work}`, remote], root);
    git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], remote);
  }

  const source = path.join(verifyRoot, 'repo.git');
  if (opts.sourceClone === 'full') {
    // The verifier's own clone already holds every commit (a run fetched them): no network step is needed.
    git(['init', '-q', '--bare', source], verifyRoot);
    git(['fetch', '-q', '--no-tags', `file://${work}`, '+refs/heads/*:refs/heads/*'], source);
  }
  if (opts.sourceClone === 'main-only' || opts.sourceClone === 'shallow') {
    git(['init', '-q', '--bare', source], verifyRoot);
    git(['fetch', '-q', '--no-tags', ...(opts.sourceClone === 'shallow' ? ['--depth', '1'] : []), `file://${work}`, `${M0}:refs/heads/main`], source);
  }

  const snapshot = (gitDir: string) => {
    const refs = git(['for-each-ref', '--format=%(refname) %(objectname)'], gitDir);
    let objects = 0;
    const objDir = path.join(gitDir, 'objects');
    for (const name of fs.existsSync(objDir) ? fs.readdirSync(objDir) : []) {
      const p = path.join(objDir, name);
      if (fs.statSync(p).isDirectory()) objects += fs.readdirSync(p).length;
    }
    return { refs, objects };
  };
  return {
    root, remote, home, verifyRoot,
    ids: { M0, P, L, Lm, C, C2, C6, X1, Y1, A },
    trees: { P: treeOf(P), C: treeOf(C), C2: treeOf(C2) },
    git, snapshot,
    cleanup: () => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'stalePreviewGitFixture' }),
  };
}
