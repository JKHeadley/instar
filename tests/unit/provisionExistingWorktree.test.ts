// safe-git-allow: test file — direct execFileSync and fs.rmSync are for
//   per-test repo + tmpdir fixture setup/teardown only. The code under test
//   (InstarWorktreeManager) routes its own git calls through SafeGitExecutor.

/**
 * `instar worktree provision` gives a checkout made some other way (raw
 * `git worktree add`, a lane script) the same setup `worktree create` gives:
 * live hooks, the hook Node pin, dependencies that load under that Node.
 *
 * Real harm it prevents (Version Compatibility, topic 155011): hand-made
 * folders that committed with no hooks (13 Jun – 9 Dec, ten dated cases),
 * including shims copied in with core.hooksPath left empty (27 Nov).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { provisionExistingWorktree, realpathOfNearestExisting, repoPinnedNode } from '../../src/core/InstarWorktreeManager.js';

const REMOTE = 'https://github.com/JKHeadley/instar.git';

function sh(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, stdio: 'pipe' }).toString().trim();
}

describe('provisionExistingWorktree', () => {
  let tmp: string;
  let agentHome: string;
  let instarHome: string;
  let repo: string;

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iwm-provision-')));
    instarHome = path.join(tmp, 'home');
    agentHome = path.join(instarHome, 'agents', 'tester');
    fs.mkdirSync(path.join(agentHome, '.instar'), { recursive: true });

    repo = path.join(tmp, 'repo');
    fs.mkdirSync(repo);
    sh(repo, 'init', '--initial-branch=main');
    sh(repo, 'config', 'user.email', 't@example.invalid');
    sh(repo, 'config', 'user.name', 'Tester');
    sh(repo, 'config', 'remote.origin.url', REMOTE);
    fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({
      name: 'instar',
      scripts: { prepare: 'husky' },
    }));
    fs.mkdirSync(path.join(repo, 'src', 'core'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'src', 'core', 'GitSync.ts'), '');
    fs.writeFileSync(path.join(repo, 'tsconfig.json'), '{}');
    fs.mkdirSync(path.join(repo, '.husky'));
    fs.writeFileSync(path.join(repo, '.husky', 'pre-commit'), 'exit 0\n');
    fs.writeFileSync(path.join(repo, '.gitignore'), '.husky/_\nnode_modules\n');
    // A real instar checkout has its own generated .husky/_; resolveInstarRepo
    // requires a shared core.hooksPath to resolve inside the repo.
    fs.mkdirSync(path.join(repo, '.husky', '_'));
    sh(repo, 'add', '-A');
    sh(repo, 'commit', '-q', '-m', 'init');
  });

  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  function opts(worktreePath: string) {
    return {
      worktreePath,
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: agentHome },
        instarHome,
        registryLookup: () => new Set(['tester']),
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: repo },
        cwd: tmp,
        fallbackChain: [],
        urlAllowlist: [REMOTE],
      },
    };
  }

  /** The hand-made folder of the incident rows: raw add + copied shims. */
  function handMadeFolder(name: string): string {
    const wt = path.join(tmp, name);
    sh(repo, 'worktree', 'add', '-q', '--detach', wt, 'HEAD');
    const shim = path.join(wt, '.husky', '_', 'pre-commit');
    fs.mkdirSync(path.dirname(shim), { recursive: true });
    fs.writeFileSync(shim, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    return wt;
  }

  it('THE DEFECT: copied shims with no core.hooksPath get hooksPath pointed at .husky/_', () => {
    const wt = handMadeFolder('wt-a');
    expect(() => sh(wt, 'config', '--get', 'core.hooksPath')).toThrow();

    const result = provisionExistingWorktree(opts(wt));

    expect(result.worktreePath).toBe(wt);
    expect(sh(wt, 'config', '--get', 'core.hooksPath')).toBe('.husky/_');
  });

  it('CONTROL: a folder already pointing at .husky/_ is left as it is', () => {
    const wt = handMadeFolder('wt-b');
    sh(wt, 'config', 'core.hooksPath', '.husky/_');
    provisionExistingWorktree(opts(wt));
    expect(sh(wt, 'config', '--get', 'core.hooksPath')).toBe('.husky/_');
  });

  it('clears a per-folder hooksPath override that would win over the shared value', () => {
    sh(repo, 'config', 'extensions.worktreeConfig', 'true');
    sh(repo, 'config', 'core.hooksPath', '.husky/_');
    const wt = handMadeFolder('wt-d');
    sh(wt, 'config', '--worktree', 'core.hooksPath', '/nonexistent/hooks');
    expect(sh(wt, 'config', '--get', 'core.hooksPath')).toBe('/nonexistent/hooks');

    provisionExistingWorktree(opts(wt));

    expect(sh(wt, 'config', '--get', 'core.hooksPath')).toBe('.husky/_');
  });

  it('refuses a node_modules link to another install, and leaves the target alone', () => {
    const wt = handMadeFolder('wt-c');
    const borrowed = path.join(tmp, 'borrowed-node-modules');
    fs.mkdirSync(borrowed);
    fs.writeFileSync(path.join(borrowed, 'marker'), 'x');
    fs.symlinkSync(borrowed, path.join(wt, 'node_modules'));

    expect(() => provisionExistingWorktree(opts(wt))).toThrow(/link to another install/);
    expect(fs.existsSync(path.join(borrowed, 'marker'))).toBe(true);
  });

  it('refuses a folder that is not a checkout of the resolved repo', () => {
    const other = path.join(tmp, 'other');
    fs.mkdirSync(other);
    sh(other, 'init', '-q', '--initial-branch=main');
    expect(() => provisionExistingWorktree(opts(other))).toThrow(/not a checkout of the instar repo/);
  });

  it('refuses a path that is not a folder', () => {
    expect(() => provisionExistingWorktree(opts(path.join(tmp, 'missing')))).toThrow(/is not a folder/);
  });

  /**
   * A truly fresh folder has no .husky/_ shim, so provision runs the repo's
   * prepare script. Use one that writes the shim itself, so these tests never
   * depend on a husky binary installed on the machine (run-418, 9 Dec).
   */
  function useSelfContainedPrepare(): void {
    fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({
      name: 'instar',
      scripts: { prepare: "mkdir -p .husky/_ && printf '#!/bin/sh\\nexit 0\\n' > .husky/_/pre-commit && chmod +x .husky/_/pre-commit" },
    }));
    sh(repo, 'commit', '-q', '-am', 'self-contained prepare');
  }

  // CMT-3530 (9 Dec, Orders Come Back on the M5): run from inside a brand-new
  // linked worktree, the shared hooksPath names a .husky/_ that does not exist
  // there yet, and repo detection called it "outside the repo".
  it('CMT-3530: a fresh linked worktree whose shared .husky/_ is missing is accepted as the repo', () => {
    useSelfContainedPrepare();
    sh(repo, 'config', 'core.hooksPath', '.husky/_');
    const wt = path.join(tmp, 'wt-fresh');
    sh(repo, 'worktree', 'add', '-q', '--detach', wt, 'HEAD');
    expect(fs.existsSync(path.join(wt, '.husky', '_'))).toBe(false);

    const o = opts(wt);
    const result = provisionExistingWorktree({
      ...o,
      resolveInstarRepoOpts: { ...o.resolveInstarRepoOpts, env: {}, cwd: wt },
    });

    expect(result.instarRepo).toBe(fs.realpathSync(wt));
    expect(sh(wt, 'config', '--get', 'core.hooksPath')).toBe('.husky/_');
  });

  it('CMT-3530: a missing hooks folder behind a link that leaves the repo still counts as outside', () => {
    const outside = path.join(tmp, 'outside');
    fs.mkdirSync(outside);
    fs.symlinkSync(outside, path.join(repo, 'escape'));
    expect(realpathOfNearestExisting(path.join(repo, 'escape', 'hooks'))).toBe(path.join(outside, 'hooks'));
    expect(realpathOfNearestExisting(path.join(repo, '.husky', 'nope'))).toBe(path.join(repo, '.husky', 'nope'));
  });

  // CMT-3530 (9 Dec, One Decision Card on the Laptop): a lane checkout outside
  // the agent home could not find the home without INSTAR_AGENT_HOME.
  it('CMT-3530: finds the agent home from the folder being provisioned when cwd is elsewhere', () => {
    useSelfContainedPrepare();
    fs.writeFileSync(path.join(agentHome, '.instar', 'AGENT.md'), '# tester\n');
    const wt = path.join(agentHome, '.worktrees', 'lane');
    fs.mkdirSync(path.dirname(wt), { recursive: true });
    sh(repo, 'worktree', 'add', '-q', '--detach', wt, 'HEAD');
    const o = opts(wt);
    const result = provisionExistingWorktree({
      ...o,
      resolveAgentHomeOpts: { ...o.resolveAgentHomeOpts, env: {}, cwd: tmp },
    });
    expect(result.worktreePath).toBe(fs.realpathSync(wt));
  });

  it('CMT-3530: with no agent home anywhere it still refuses, naming every place it looked', () => {
    const wt = handMadeFolder('wt-nohome');
    const o = opts(wt);
    expect(() => provisionExistingWorktree({
      ...o,
      resolveAgentHomeOpts: { ...o.resolveAgentHomeOpts, env: {}, cwd: tmp, extraStarts: [wt] },
    })).toThrow(new RegExp(`no \\.instar/AGENT\\.md found walking up from .*${wt}`));
  });

  // CMT-3530 (9 Dec, Laptop): the check ran under whatever Node started the
  // command (Homebrew Node 26) instead of the Node the repo builds with.
  it("CMT-3530: the repo's pinned hook Node is used only when it is an absolute runnable path", () => {
    const pin = path.join(repo, '.husky', '_', 'instar-node');
    expect(repoPinnedNode(repo)).toBeNull();
    fs.writeFileSync(pin, process.execPath + '\n');
    expect(repoPinnedNode(repo)).toBe(process.execPath);
    fs.writeFileSync(pin, 'node\n');
    expect(repoPinnedNode(repo)).toBeNull();
    fs.writeFileSync(pin, path.join(tmp, 'no-such-node') + '\n');
    expect(repoPinnedNode(repo)).toBeNull();
  });
});
