// safe-git-allow: builds a throwaway git repo in a per-test tmpdir to prove the helper's read-only git calls.
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { branchRatchetScope, readAtCommit, type GitRunner } from '../helpers/ratchetScope.js';
import { sanitizedGitEnv } from '../helpers/git-test-env.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function fakeGit(answers: Record<string, string>): { git: GitRunner; calls: string[] } {
  const calls: string[] = [];
  const git: GitRunner = (args) => {
    const key = args.join(' ');
    calls.push(key);
    if (!(key in answers)) throw new Error(`unexpected git ${key}`);
    return answers[key];
  };
  return { git, calls };
}

describe('branchRatchetScope (injected git)', () => {
  const branch = {
    'rev-parse HEAD': 'aaa\n',
    'merge-base HEAD origin/main': 'bbb\n',
    'diff --name-only bbb HEAD': 'src/core/A.ts\nsrc/server/B.ts\n',
    'diff --name-only HEAD': 'src/core/A.ts\nsrc/core/C.ts\n',
    'ls-files --others --exclude-standard': 'src/core/New.ts\n',
  };

  it('on a branch: committed, uncommitted and untracked changes, deduped, with the merge-base', () => {
    const { git } = fakeGit(branch);
    expect(branchRatchetScope({ git, env: {} })).toEqual({
      base: 'bbb',
      changed: ['src/core/A.ts', 'src/core/C.ts', 'src/core/New.ts', 'src/server/B.ts'],
    });
  });

  it('on main (HEAD is the merge-base): null, judge the whole tree', () => {
    const { git } = fakeGit({ ...branch, 'merge-base HEAD origin/main': 'aaa\n' });
    expect(branchRatchetScope({ git, env: {} })).toBeNull();
  });

  it('INSTAR_RATCHET_FULL=1: null without asking git', () => {
    const { git, calls } = fakeGit(branch);
    expect(branchRatchetScope({ git, env: { INSTAR_RATCHET_FULL: '1' } })).toBeNull();
    expect(calls).toEqual([]);
  });

  it('INSTAR_RATCHET_FULL set to anything else still scopes to the branch', () => {
    const { git } = fakeGit(branch);
    expect(branchRatchetScope({ git, env: { INSTAR_RATCHET_FULL: '0' } })).not.toBeNull();
  });

  it('git or origin/main unavailable: null', () => {
    const { git } = fakeGit({ 'rev-parse HEAD': 'aaa\n' }); // merge-base throws
    expect(branchRatchetScope({ git, env: {} })).toBeNull();
  });

  it('readAtCommit: null when the file did not exist at the commit', () => {
    const { git } = fakeGit({ 'show bbb:src/core/A.ts': 'text' });
    expect(readAtCommit('bbb', 'src/core/A.ts', { git })).toBe('text');
    expect(readAtCommit('bbb', 'src/core/Missing.ts', { git })).toBeNull();
  });
});

describe('branchRatchetScope (real git in a throwaway repo)', () => {
  let dir = '';
  afterEach(() => {
    if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ratchetScope.test.ts' });
    dir = '';
  });

  function sh(...args: string[]): string {
    return execFileSync('git', args, { cwd: dir, encoding: 'utf-8', env: sanitizedGitEnv() });
  }

  function repoOnMain(): void {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-scope-'));
    sh('init', '-q', '-b', 'main');
    sh('config', 'user.email', 't@example.invalid');
    sh('config', 'user.name', 'test');
    sh('config', 'commit.gpgsign', 'false');
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'a.ts'), 'a\n');
    fs.writeFileSync(path.join(dir, 'src', 'b.ts'), 'b\n');
    sh('add', '.');
    sh('commit', '-q', '-m', 'base');
    sh('update-ref', 'refs/remotes/origin/main', 'HEAD');
  }

  it('null when HEAD is origin/main', () => {
    repoOnMain();
    expect(branchRatchetScope({ cwd: dir, env: {} })).toBeNull();
  });

  it('lists the branch\'s committed, unstaged and untracked files, and reads the base copy', () => {
    repoOnMain();
    const base = sh('rev-parse', 'HEAD').trim();
    fs.writeFileSync(path.join(dir, 'src', 'a.ts'), 'a2\n');
    sh('commit', '-q', '-am', 'branch change');
    fs.writeFileSync(path.join(dir, 'src', 'b.ts'), 'b2\n');
    fs.writeFileSync(path.join(dir, 'src', 'c.ts'), 'c\n');
    const scope = branchRatchetScope({ cwd: dir, env: {} });
    expect(scope).toEqual({ base, changed: ['src/a.ts', 'src/b.ts', 'src/c.ts'] });
    expect(readAtCommit(base, 'src/a.ts', { cwd: dir })).toBe('a\n');
    expect(readAtCommit(base, 'src/c.ts', { cwd: dir })).toBeNull();
  });
});
