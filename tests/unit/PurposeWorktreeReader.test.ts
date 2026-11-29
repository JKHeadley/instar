/**
 * S11 worktree readings and new-work counting (docs/specs/project-momentum-s11-purpose-review.md §5, §6), on a real
 * temporary git repository with a bare remote.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  readWorktree, readMachineWorktrees, worktreeReadingBodies, newWorkSince, baselineBody, baselineSets,
  readingCoversWindow, entryComplete, type GitRunner,
} from '../../src/core/PurposeWorktreeReader.js';
import { validatePurposeBody } from '../../src/core/PurposeReviewRecords.js';
import { purposeWorktreeGit } from '../../src/server/purposeReviewServiceRuntime.js';

const KEY = 'telegram:149855';
let root = '';
let repo = '';
// Every git call goes through the SafeGitExecutor funnel (the repo's no-direct-destructive rule applies to tests too).
const READ_VERBS = new Set(['rev-parse', 'log', 'show', 'status', 'diff', 'cat-file', 'ls-files', 'merge-base']);
const sh = (cwd: string, ...args: string[]) => String((READ_VERBS.has(args[0]) ? SafeGitExecutor.readSync(args, { cwd, encoding: 'utf8', operation: 'tests/unit/PurposeWorktreeReader.test.ts:fixture' }) : SafeGitExecutor.execSync(args, { cwd, encoding: 'utf8', operation: 'tests/unit/PurposeWorktreeReader.test.ts:fixture' })) ?? '').trim();
// The exact runner the pass uses (purposeReviewServiceRuntime.ts), so the test covers the real git path.
const git: GitRunner = purposeWorktreeGit;
const commit = (msg: string, file = 'a.txt') => { fs.appendFileSync(path.join(repo, file), `${msg}\n`); sh(repo, 'add', '.'); sh(repo, 'commit', '-q', '-m', msg); return sh(repo, 'rev-parse', 'HEAD'); };
const deps = (over: Record<string, unknown> = {}) => ({ machineId: 'm-studio', git, indexMtime: () => 1000, now: () => 5000, defaultBranch: 'main', ...over });

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-wt-'));
  const bare = path.join(root, 'remote.git');
  repo = path.join(root, 'work');
  fs.mkdirSync(bare);
  sh(bare, 'init', '-q', '--bare');
  fs.mkdirSync(repo);
  sh(repo, 'init', '-q', '-b', 'main');
  sh(repo, 'config', 'user.name', 't');
  sh(repo, 'config', 'user.email', 't@x');
  sh(repo, 'remote', 'add', 'origin', bare);
  commit('base');
  sh(repo, 'push', '-q', 'origin', 'main');
  sh(repo, 'checkout', '-q', '-b', 'feature');
});
afterAll(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/PurposeWorktreeReader.test.ts:cleanup' }); });

describe('S11 case 51: a machine reads its own worktrees', () => {
  it('records unpushed commits with the recorded binding, and a worktree with no binding belongs to no project', async () => {
    const c1 = commit('one');
    const e = await readWorktree({ path: repo, conversationKey: KEY }, deps());
    expect(e.head).toBe(c1);
    expect(e.commits.map((c) => c.id)).toEqual([c1]); // from the merge-base with main, never the whole history
    expect(e.commits[0].pushed).toBe(false);
    expect(e.commits[0].patchId).toMatch(/^[0-9a-f]{40}$/);
    const none = await readWorktree({ path: repo, conversationKey: null }, deps());
    expect(none.conversationKey).toBeNull();
    const [body] = worktreeReadingBodies('m-studio', [e], 5000, false);
    expect(() => validatePurposeBody('purpose-worktree-reading', body, 'm-studio')).not.toThrow();
    expect(() => validatePurposeBody('purpose-worktree-reading', body, 'm-laptop')).toThrow(/origin/);
  });
  it('a pushed commit reads as pushed', async () => {
    sh(repo, 'push', '-q', 'origin', 'feature');
    const e = await readWorktree({ path: repo, conversationKey: KEY }, deps());
    expect(e.commits.every((c) => c.pushed)).toBe(true);
  });
  it('a window ending after the latest reading has incomplete coverage', () => {
    expect(readingCoversWindow(5000, 6000)).toBe(false);
    expect(readingCoversWindow(7000, 6000)).toBe(true);
    expect(readingCoversWindow(null, 6000)).toBe(false);
  });
  it('a worktree that cannot be read is incomplete coverage, never quiet', async () => {
    const e = await readWorktree({ path: path.join(root, 'nope'), conversationKey: KEY }, deps());
    expect(e.readError).toBeTruthy();
    expect(entryComplete(e)).toBe(false);
  });
});

describe('S11 case 101: a truncated commit list', () => {
  it('keeps 500, records truncated and the left-out count', async () => {
    const fake: GitRunner = async (_cwd, args) => {
      if (args[0] === 'rev-parse') return { code: 0, stdout: 'f'.repeat(40) };
      if (args[0] === 'merge-base') return { code: 0, stdout: 'e'.repeat(40) };
      if (args[0] === 'rev-list' && args.includes('--reverse')) return { code: 0, stdout: Array.from({ length: 800 }, (_, i) => i.toString(16).padStart(40, '0')).join('\n') };
      if (args[0] === 'rev-list') return { code: 0, stdout: '' };
      return { code: 0, stdout: '' };
    };
    const e = await readWorktree({ path: '/w', conversationKey: KEY }, deps({ git: fake }));
    expect(e.commits).toHaveLength(500);
    expect(e.truncated).toBe(true);
    expect(e.leftOut).toBe(300);
    expect(entryComplete(e)).toBe(false);
  });
  it('pages beyond 200 entries per record', async () => {
    const entries = Array.from({ length: 480 }, (_, i) => ({ pathHash: i.toString(16).padStart(64, '0'), conversationKey: null, head: null, commits: [], truncated: false, leftOut: 0, indexMtimeMs: null }));
    const bodies = worktreeReadingBodies('m-studio', entries, 1, true);
    expect(bodies.map((b) => (b.entries as unknown[]).length)).toEqual([200, 200, 80]);
    expect(bodies.every((b) => b.pages === 3 && b.prOpener === true)).toBe(true);
    const many = await readMachineWorktrees([], deps());
    expect(many).toHaveLength(1);
  });
});

describe('S11 case 38: an unchanged open pull request counts once', () => {
  it('commits in the previous baseline are context, not new work', () => {
    const commits = [{ id: 'a1', patchId: 'p1' }, { id: 'a2', patchId: 'p2' }];
    expect(newWorkSince(baselineSets(null), commits)).toHaveLength(2); // slot 1
    const b = baselineBody({ conversationKey: KEY, slotId: 's1', leaseEpoch: 3, prs: [{ ref: 'pr:9', head: 'a2', commitIds: ['a1', 'a2'], patchIds: ['p1', 'p2'] }], worktrees: [], at: 1 });
    expect(() => validatePurposeBody('purpose-baseline', b)).not.toThrow();
    expect(newWorkSince(baselineSets(b), commits)).toHaveLength(0); // slots 2 and 3
  });
});

describe('S11 case 39: a rebase adds nothing', () => {
  it('rewritten commits with the same patch ids are not new', async () => {
    sh(repo, 'checkout', '-q', 'main');
    commit('main moves on', 'b.txt');
    sh(repo, 'push', '-q', 'origin', 'main');
    sh(repo, 'checkout', '-q', 'feature');
    const before = await readWorktree({ path: repo, conversationKey: KEY }, deps());
    const base = baselineSets({ worktrees: [{ commitIds: before.commits.map((c) => c.id), patchIds: before.commits.map((c) => c.patchId).filter(Boolean) }] });
    sh(repo, 'rebase', '-q', 'main');
    const after = await readWorktree({ path: repo, conversationKey: KEY }, deps());
    expect(after.commits.map((c) => c.id)).not.toEqual(before.commits.map((c) => c.id));
    expect(newWorkSince(base, after.commits)).toEqual([]);
  });
});
