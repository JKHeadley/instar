// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
// safe-git-allow: test fixture setup — builds throwaway repos for the trusted-git assertions.
/**
 * Trusted git in the executor's own attempt clones (docs/specs/feedback-triage-and-execution.md §4
 * step 8): real git against throwaway repos. A clone is created at the base SHA; a commit in the
 * publish clone runs no hook and no repository-config helper (a planted pre-commit/commit-msg/
 * post-commit hook, a planted hooksPath and a planted fsmonitor never run); the push is argv-pinned
 * (explicit https remote, --no-verify, hooks off, credential helper reset). The SafeGitExecutor
 * carve-out admits only the enumerated verbs, only inside `.worktrees/feedback-*-a<n>[-publish|-base|-head|-gate|-reference]`.
 */
import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor, isAttemptBaseRefPin, isFeedbackAttemptClonePath } from '../../../src/core/SafeGitExecutor.js';
import { SourceTreeGuardError } from '../../../src/core/SourceTreeGuard.js';
import { SafeAttemptGit } from '../../../src/feedback-factory/execute/executorPorts.js';
import { FeedbackExecutorService } from '../../../src/feedback-factory/execute/FeedbackExecutorService.js';

const dirs: string[] = [];
afterEach(() => { vi.restoreAllMocks(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'execute-attempt-git.test.ts' }); });

const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
function rawGit(cwd: string, args: string[]): string {
  // Fixture setup only (the code under test goes through SafeGitExecutor).
  return execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' });
}

/** An instar-shaped source repo (SourceTreeGuard recognises it) with one commit. */
function sourceRepo(): { root: string; src: string; sha: string } {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'exec-git-')));
  dirs.push(root);
  const src = path.join(root, 'source');
  fs.mkdirSync(src);
  rawGit(src, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(src, '.instar-source-tree'), '');
  fs.writeFileSync(path.join(src, 'package.json'), '{"name":"instar"}\n');
  fs.mkdirSync(path.join(src, 'src'));
  fs.writeFileSync(path.join(src, 'src', 'a.ts'), 'export const a = 1;\n');
  rawGit(src, ['add', '-A']);
  rawGit(src, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base']);
  return { root, src, sha: rawGit(src, ['rev-parse', 'HEAD']).trim() };
}

describe('the SafeGitExecutor carve-out for attempt clones', () => {
  it('matches only feedback attempt clone directories under .worktrees', () => {
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-1234abcd-a1')).toBe(true);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-1234abcd-a2-publish/src')).toBe(true);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a3-base')).toBe(true);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a3-head')).toBe(true);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a3-gate/src')).toBe(true);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a3-reference')).toBe(true);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a3-review')).toBe(false);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a3-reports')).toBe(false);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/feedback-x-a1-tmp')).toBe(false);
    expect(isFeedbackAttemptClonePath('/h/.worktrees/other-branch')).toBe(false);
    expect(isFeedbackAttemptClonePath('/h/feedback-x-a1')).toBe(false);
    expect(isFeedbackAttemptClonePath('/h')).toBe(false);
  });

  it('admits every clone the executor creates for an attempt, and none of its other folders', () => {
    // The pattern and attemptPaths must not drift apart: a missing -head stalled every verified
    // attempt in `verifying` (2026-11-29) because the head check's base-ref pin was refused.
    const p = FeedbackExecutorService.prototype.attemptPaths.call(
      { opts: { paths: { agentHome: '/h' } } } as unknown as FeedbackExecutorService,
      { initiativeId: 'feedback-66f8c06c-674e-46d1-9ffb-d7fb92b88950', attempt: 6 },
    );
    // Every folder attemptPaths defines must be classified here, so a new one forces a decision.
    const clones = new Set(['workspace', 'publishClone', 'baseClone', 'headClone', 'gateClone', 'referenceClone']);
    const notClones = new Set(['reviewDir', 'reportsDir', 'tmpDir']);
    for (const [key, dir] of Object.entries(p)) {
      expect(clones.has(key) || notClones.has(key), `unclassified attempt folder ${key}`).toBe(true);
      expect(isFeedbackAttemptClonePath(dir), `${key}: ${dir}`).toBe(clones.has(key));
    }
    expect(Object.keys(p).length).toBe(clones.size + notClones.size);
  });

  it('without the opt-in an instar clone is protected; with it only the enumerated verbs run; elsewhere it never applies', async () => {
    const { root, src, sha } = sourceRepo();
    const dest = path.join(root, '.worktrees', 'feedback-x-1234abcd-a1-publish');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await new SafeAttemptGit().createClone(src, dest, sha);
    expect(() => SafeGitExecutor.execSync(['add', '-A'], { cwd: dest, operation: 't' })).toThrow(SourceTreeGuardError);
    expect(() => SafeGitExecutor.execSync(['add', '-A'], { cwd: dest, operation: 't', feedbackAttemptCloneOk: true })).not.toThrow();
    expect(() => SafeGitExecutor.execSync(['reset', '--hard'], { cwd: dest, operation: 't', feedbackAttemptCloneOk: true })).toThrow(SourceTreeGuardError);
    expect(() => SafeGitExecutor.execSync(['checkout', '-b', 'x'], { cwd: dest, operation: 't', feedbackAttemptCloneOk: true })).toThrow(SourceTreeGuardError);
    // The agent's own checkout (the source) never qualifies.
    expect(() => SafeGitExecutor.execSync(['add', '-A'], { cwd: src, operation: 't', feedbackAttemptCloneOk: true })).toThrow(SourceTreeGuardError);
  });

  it('update-ref is admitted only to pin main or origin/main at a full SHA', () => {
    const sha = 'a'.repeat(40);
    expect(isAttemptBaseRefPin(['refs/remotes/origin/main', sha])).toBe(true);
    expect(isAttemptBaseRefPin(['refs/heads/main', sha])).toBe(true);
    expect(isAttemptBaseRefPin(['refs/heads/other', sha])).toBe(false);
    expect(isAttemptBaseRefPin(['-d', 'refs/heads/main'])).toBe(false);
    expect(isAttemptBaseRefPin(['refs/heads/main', 'HEAD'])).toBe(false);
    expect(isAttemptBaseRefPin(['refs/heads/main', sha, 'b'.repeat(40)])).toBe(false);
    expect(isAttemptBaseRefPin(['--stdin'])).toBe(false);
  });
});

describe('SafeAttemptGit', () => {
  it('createClone: a standalone clone detached at the base SHA, refusing an existing destination', async () => {
    const { root, src, sha } = sourceRepo();
    const dest = path.join(root, '.worktrees', 'feedback-x-1234abcd-a1');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const git = new SafeAttemptGit();
    await git.createClone(src, dest, sha);
    expect(fs.readFileSync(path.join(dest, 'src', 'a.ts'), 'utf8')).toContain('a = 1');
    expect(rawGit(dest, ['rev-parse', 'HEAD']).trim()).toBe(sha);
    await expect(git.createClone(src, dest, sha)).rejects.toThrow(/exists/);
    await expect(git.createClone(src, `${dest}-x`, 'not-a-sha')).rejects.toThrow(/invalid base sha/);
  });

  it('createClone pins main and origin/main at the base even when the source main is far behind (2026-11-28)', async () => {
    // The source's local main stays at an old commit; the base is newer. The clone's origin/main is the
    // source's local main, so without the pin every lint diffing against origin/main judged the gap.
    const { root, src, sha: oldMain } = sourceRepo();
    rawGit(src, ['checkout', '-q', '-b', 'work']);
    fs.writeFileSync(path.join(src, 'src', 'b.ts'), 'export const b = 2;\n');
    rawGit(src, ['add', '-A']);
    rawGit(src, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'newer']);
    const base = rawGit(src, ['rev-parse', 'HEAD']).trim();
    expect(rawGit(src, ['rev-parse', 'main']).trim()).toBe(oldMain);
    const dest = path.join(root, '.worktrees', 'feedback-x-1234abcd-a1');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await new SafeAttemptGit().createClone(src, dest, base);
    expect(rawGit(dest, ['rev-parse', 'refs/remotes/origin/main']).trim()).toBe(base);
    expect(rawGit(dest, ['rev-parse', 'refs/heads/main']).trim()).toBe(base);
    expect(rawGit(dest, ['rev-parse', 'HEAD']).trim()).toBe(base);
    // The source's own main is untouched.
    expect(rawGit(src, ['rev-parse', 'main']).trim()).toBe(oldMain);
  });

  it('fetchBase + createClone: a base that only origin/main reaches (no local branch) still checks out in the attempt clone', async () => {
    // The live failure (2026-10-23): a clone of the source copies only objects reachable from its
    // branches and tags, so an origin/main ahead of every local branch left the attempt clone with
    // "unable to read tree" and every attempt failed in preparation.
    const upstream = sourceRepo();
    const src = path.join(upstream.root, 'agent-home');
    rawGit(upstream.root, ['clone', '-q', upstream.src, src]);
    rawGit(src, ['checkout', '-q', '-b', 'other']);
    rawGit(src, ['branch', '-q', '-D', 'main']);
    fs.writeFileSync(path.join(upstream.src, 'src', 'a.ts'), 'export const a = 2;\n');
    rawGit(upstream.src, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'ahead']);
    const ahead = rawGit(upstream.src, ['rev-parse', 'HEAD']).trim();
    // The fixture's origin is a local path, which the hardened config refuses (production origin is
    // https); let only the fetch through with the file transport allowed, argv otherwise unchanged.
    const real = SafeGitExecutor.spawn.bind(SafeGitExecutor);
    const spy = vi.spyOn(SafeGitExecutor, 'spawn').mockImplementation(((args: string[], opts: never) =>
      real(args.includes('fetch') ? args.map((a) => (a === 'protocol.file.allow=never' ? 'protocol.file.allow=always' : a)) : args, opts)) as never);
    const git = new SafeAttemptGit();
    const base = await git.fetchBase(src);
    expect(spy.mock.calls[0][0]).toEqual(expect.arrayContaining(['+refs/heads/main:refs/heads/feedback-execute/base']));
    expect(base).toBe(ahead);
    expect(rawGit(src, ['branch', '--list', 'feedback-execute/base'])).toContain('feedback-execute/base');
    const dest = path.join(upstream.root, '.worktrees', 'feedback-x-1234abcd-a1');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await git.createClone(src, dest, base);
    expect(rawGit(dest, ['rev-parse', 'HEAD']).trim()).toBe(ahead);
    expect(fs.readFileSync(path.join(dest, 'src', 'a.ts'), 'utf8')).toContain('a = 2');
  });

  it('commit in the publish clone runs no planted hook or repository-config helper; the push argv is pinned', async () => {
    const { root, src, sha } = sourceRepo();
    const pub = path.join(root, '.worktrees', 'feedback-x-1234abcd-a1-publish');
    fs.mkdirSync(path.dirname(pub), { recursive: true });
    const git = new SafeAttemptGit();
    await git.createClone(src, pub, sha);
    const marker = path.join(root, 'HOOK-RAN');
    const hook = `#!/bin/sh\necho ran >> ${marker}\n`;
    for (const name of ['pre-commit', 'commit-msg', 'post-commit', 'pre-push', 'prepare-commit-msg']) {
      fs.writeFileSync(path.join(pub, '.git', 'hooks', name), hook, { mode: 0o755 });
    }
    const altHooks = path.join(root, 'alt-hooks');
    fs.mkdirSync(altHooks);
    fs.writeFileSync(path.join(altHooks, 'pre-commit'), hook, { mode: 0o755 });
    fs.writeFileSync(path.join(root, 'fsmon.sh'), hook, { mode: 0o755 });
    fs.appendFileSync(path.join(pub, '.git', 'config'), `[core]\n\thooksPath = ${altHooks}\n\tfsmonitor = ${path.join(root, 'fsmon.sh')}\n`);
    fs.writeFileSync(path.join(pub, 'src', 'a.ts'), 'export const a = 2;\n');

    const real = SafeGitExecutor.spawn.bind(SafeGitExecutor);
    let pushArgs: readonly string[] | null = null;
    vi.spyOn(SafeGitExecutor, 'spawn').mockImplementation((args, opts) => {
      if (args.includes('push')) {
        pushArgs = args;
        const child = new EventEmitter() as unknown as ChildProcess;
        setImmediate(() => child.emit('close', 0, null));
        return child;
      }
      return real(args, opts);
    });
    const head = await git.commitAndPush(pub, { branch: 'feedback/item-a1', message: 'fix(feedback): x\n\nbody\n', remoteUrl: 'https://github.com/owner/repo.git',
      authorName: 'Echo', authorEmail: 'echo@example.com', credentialHelper: '!gh auth git-credential' });
    expect(fs.existsSync(marker)).toBe(false);
    expect(head).toMatch(/^[0-9a-f]{40}$/);
    expect(rawGit(pub, ['log', '-1', '--format=%an <%ae>|%s']).trim()).toBe('Echo <echo@example.com>|fix(feedback): x');
    expect(rawGit(pub, ['show', '--stat', '--format=', 'HEAD'])).toContain('src/a.ts');
    expect(pushArgs).not.toBeNull();
    const a = pushArgs!.join(' ');
    expect(a).toContain('core.hooksPath=/dev/null');
    expect(a).toContain('core.fsmonitor=false');
    expect(a).toContain('push --no-verify --quiet https://github.com/owner/repo.git HEAD:refs/heads/feedback/item-a1');
    expect(pushArgs!.indexOf('credential.helper=')).toBeGreaterThan(-1);
    expect(a).toContain('credential.helper=!gh auth git-credential');
  });

  it('refuses a non-feedback branch or a non-https GitHub remote', async () => {
    const git = new SafeAttemptGit();
    await expect(git.commitAndPush('/nowhere', { branch: 'main', message: 'm', remoteUrl: 'https://github.com/o/r.git', authorName: 'a', authorEmail: 'e', credentialHelper: null })).rejects.toThrow(/invalid feedback branch/);
    await expect(git.commitAndPush('/nowhere', { branch: 'feedback/x-a1', message: 'm', remoteUrl: '/tmp/local.git', authorName: 'a', authorEmail: 'e', credentialHelper: null })).rejects.toThrow(/explicit https GitHub URL/);
  });
});
