// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Unit tests for WorktreeManager clone-default behavior.
 *
 * Closes the mid-session sandbox-revocation failure class observed
 * 2026-05-22: `git worktree add` keeps per-worktree metadata inside the
 * SOURCE repo's `.git/worktrees/<name>/` path. When the sandbox EPERMs
 * that path, every git command from the worktree dies. The fix routes
 * cross-project worktree creation through `git clone` instead, producing
 * a self-contained `.git/` directory under agent home.
 *
 * Spec: docs/specs/silently-stopped-trio.md
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { WorktreeManager } from '../../../src/core/WorktreeManager.js';
import { createTwoSessionHarness, type HarnessHandle } from '../../fixtures/two-session-harness.js';

type EnvChange = Record<string, string | undefined>;

/** Both overrides are cleared unless the case sets one; everything is put back afterwards. */
function changeEnv(change: EnvChange): () => void {
  const full: EnvChange = { INSTAR_WORKTREE_FORCE_CLONE: undefined, INSTAR_WORKTREE_FORCE_WORKTREE: undefined, ...change };
  const apply = (values: EnvChange): void => {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  };
  const saved: EnvChange = Object.fromEntries(Object.keys(full).map(key => [key, process.env[key]]));
  apply(full);
  return () => apply(saved);
}

/** The real private decision. It reads only opts.projectDir and the environment. */
function shouldCloneInsteadOfWorktree(projectDir: string, env: EnvChange): boolean {
  const manager = Object.create(WorktreeManager.prototype) as { shouldCloneInsteadOfWorktree(): boolean };
  Object.assign(manager, { opts: { projectDir } });
  const restore = changeEnv(env);
  try { return manager.shouldCloneInsteadOfWorktree(); } finally { restore(); }
}

describe('WorktreeManager — shouldCloneInsteadOfWorktree decision', () => {
  let tmpRoot: string;

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-decide-'));
  });
  afterAll(() => {
    try { SafeFsExecutor.safeRmSync(tmpRoot, { recursive: true, force: true, operation: 'WorktreeManager-clone-default.test:cleanup' }); } catch { /* ignore */ }
  });

  it('clones when source is OUTSIDE ~/.instar (the sandbox hazard case)', () => {
    const outside = path.join(tmpRoot, 'outside-source');
    fs.mkdirSync(outside, { recursive: true });
    expect(shouldCloneInsteadOfWorktree(outside, { HOME: tmpRoot })).toBe(true);
  });

  it('uses worktree when source is INSIDE ~/.instar (no hazard)', () => {
    const inside = path.join(tmpRoot, '.instar', 'agents', 'fake-agent');
    fs.mkdirSync(inside, { recursive: true });
    expect(shouldCloneInsteadOfWorktree(inside, { HOME: tmpRoot })).toBe(false);
  });

  it('honors INSTAR_WORKTREE_FORCE_CLONE=1 override', () => {
    const inside = path.join(tmpRoot, '.instar', 'agents', 'fake-agent-2');
    fs.mkdirSync(inside, { recursive: true });
    expect(
      shouldCloneInsteadOfWorktree(inside, {
        HOME: tmpRoot,
        INSTAR_WORKTREE_FORCE_CLONE: '1',
      })
    ).toBe(true);
  });

  it('honors INSTAR_WORKTREE_FORCE_WORKTREE=1 override (rollback escape hatch)', () => {
    const outside = path.join(tmpRoot, 'outside-source-2');
    fs.mkdirSync(outside, { recursive: true });
    expect(
      shouldCloneInsteadOfWorktree(outside, {
        HOME: tmpRoot,
        INSTAR_WORKTREE_FORCE_WORKTREE: '1',
      })
    ).toBe(false);
  });

  it('fail-safes to clone when realpath fails (missing source dir)', () => {
    const ghost = path.join(tmpRoot, 'does-not-exist');
    expect(shouldCloneInsteadOfWorktree(ghost, { HOME: tmpRoot })).toBe(true);
  });
});

describe('WorktreeManager — a new workspace on each path', () => {
  let h: HarnessHandle;
  let restore: () => void;

  beforeEach(async () => { restore = () => {}; h = await createTwoSessionHarness(); });
  afterEach(() => { restore(); h.cleanup(); });

  it('default (source outside ~/.instar): the workspace has its own .git DIRECTORY, not a pointer into the source', async () => {
    restore = changeEnv({});
    const session = await h.spawn({ topicId: 5601, slug: 'own-git' });
    expect(fs.lstatSync(path.join(session.cwd!, '.git')).isDirectory()).toBe(true);
    expect(fs.existsSync(path.join(h.projectDir, '.git', 'worktrees'))).toBe(false);
  });

  it('contrast: the worktree override leaves a .git FILE that points back at the source', async () => {
    restore = changeEnv({ INSTAR_WORKTREE_FORCE_WORKTREE: '1' });
    const session = await h.spawn({ topicId: 5602, slug: 'shared-git' });
    const gitPath = path.join(session.cwd!, '.git');
    expect(fs.lstatSync(gitPath).isFile()).toBe(true);
    expect(fs.readFileSync(gitPath, 'utf-8')).toMatch(/^gitdir:.*\/repo\/\.git\/worktrees\/topic-5602-shared-git/);
  });
});
