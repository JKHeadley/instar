/**
 * isInUse must not run the whole-machine process-cwd scan (`lsof`) when the
 * inbound-link index was never built: the answer is "in use" either way, and
 * the scan blocked the server's main thread for seconds every 10 minutes from
 * the OrphanedWorkSentinel, which never calls preparePass.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { makeAgentWorktreeReaperDeps } from '../../src/monitoring/agentWorktreeGit.js';

const OP = 'tests/unit/agent-worktree-inuse-no-lsof-without-index.test.ts';

describe('isInUse and the process-cwd scan', () => {
  let home: string;
  let worktrees: string;
  let wt: string;

  beforeEach(() => {
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'inuse-no-lsof-')));
    worktrees = path.join(home, '.worktrees');
    wt = path.join(worktrees, 'one');
    fs.mkdirSync(wt, { recursive: true });
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: OP });
  });

  const build = (inboundLinks: () => Promise<Set<string> | null>) => {
    let scans = 0;
    const deps = makeAgentWorktreeReaperDeps({
      instarRepo: home,
      worktreesDir: worktrees,
      readGit: () => '',
      cwdRoots: () => { scans += 1; return new Set<string>(); },
      inboundLinks,
      commandLines: () => [],
      githubMergeCheck: false,
    });
    return { deps, scans: () => scans };
  };

  it('index never built: in use, and the cwd scan is not run', () => {
    const { deps, scans } = build(async () => new Set<string>());
    expect(deps.isInUse(wt)).toBe(true);
    expect(scans()).toBe(0);
  });

  it('index failed to build: in use, and the cwd scan is not run', async () => {
    const { deps, scans } = build(async () => null);
    await deps.preparePass();
    expect(deps.isInUse(wt)).toBe(true);
    expect(scans()).toBe(0);
  });

  it('index built: the cwd scan runs and an idle checkout is not in use', async () => {
    const { deps, scans } = build(async () => new Set<string>());
    await deps.preparePass();
    expect(deps.isInUse(wt)).toBe(false);
    expect(scans()).toBe(1);
  });

  it('index built: a process cwd inside the checkout still keeps it', async () => {
    let scans = 0;
    const deps = makeAgentWorktreeReaperDeps({
      instarRepo: home,
      worktreesDir: worktrees,
      readGit: () => '',
      cwdRoots: () => { scans += 1; return new Set<string>([wt]); },
      inboundLinks: async () => new Set<string>(),
      commandLines: () => [],
      githubMergeCheck: false,
    });
    await deps.preparePass();
    expect(deps.isInUse(wt)).toBe(true);
    expect(scans).toBe(1);
  });
});
