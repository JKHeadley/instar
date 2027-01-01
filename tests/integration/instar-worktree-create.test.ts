// safe-git-allow: test file — direct execFileSync and fs.rmSync are for
//   bare-repo fixture setup + tmpdir teardown only. The integration target
//   (InstarWorktreeManager) is the layer that owns the safe-executor
//   contract for production code paths.

/**
 * Integration tests for `instar worktree create` — exercises the manager
 * against a real bare git repo + a real agent home, including the happy
 * path, default node_modules sharing, --no-share-node-modules, idempotency
 * on collision, the prune-before-add behaviour, and the error messages
 * for directory-exists vs stale-metadata cases.
 *
 * Concurrent-invocation safety (two agent homes against the same bare repo)
 * is covered by the file-level non-overlap assertion in the last test.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import * as space from '../../src/core/installDiskSpace.js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeStandInScript } from '../helpers/standInScript.js';
import {
  createWorktree,
  DEFAULT_INSTAR_REPO_URL_ALLOWLIST,
} from '../../src/core/InstarWorktreeManager.js';

interface Fixture {
  instarHome: string;
  agentHome: string;
  agentName: string;
  bareRepo: string;
  registryLookup: () => Set<string>;
  repoAllowlist: string[];
}

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const AGENT_NAME = 'integ-agent';
const FAKE_REMOTE = 'git@github.com:instar-ai/instar.git';

/** The agent home and repo every case starts from: built once per file, copied for each case (makeFixture). */
function buildTemplate(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iwm-int-template-'));
  const agentHome = path.join(tmp, '.instar-root', 'agents', AGENT_NAME);
  fs.mkdirSync(path.join(agentHome, '.instar'), { recursive: true });
  fs.writeFileSync(path.join(agentHome, '.instar', 'AGENT.md'), '# Agent\n');

  // Bare repo with an initial commit on `main` and origin/HEAD pointing to it.
  const bareRepo = path.join(tmp, 'repo');
  execFileSync('git', ['init', '--initial-branch=main', bareRepo], { stdio: 'pipe' });
  // Seed identity locally so the test commit lands.
  execFileSync('git', ['-C', bareRepo, 'config', 'user.name', 'Test'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'config', 'user.email', 'test@example.com'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'config', 'commit.gpgsign', 'false'], { stdio: 'pipe' });
  // No detached auto-gc/maintenance: one still writing .git/objects after the
  // test made cleanup's rmdir fail with ENOTEMPTY (CI, PR #2097).
  execFileSync('git', ['-C', bareRepo, 'config', 'gc.auto', '0'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'config', 'maintenance.auto', 'false'], { stdio: 'pipe' });
  fs.writeFileSync(path.join(bareRepo, 'README.md'), '# Test\n');
  fs.writeFileSync(path.join(bareRepo, 'package.json'), JSON.stringify({
    name: 'instar',
    scripts: { prepare: 'node scripts/fake-husky.mjs' },
  }));
  fs.mkdirSync(path.join(bareRepo, 'src', 'core'), { recursive: true });
  fs.writeFileSync(path.join(bareRepo, 'src', 'core', 'GitSync.ts'), '');
  fs.writeFileSync(path.join(bareRepo, 'tsconfig.json'), '{}');
  fs.mkdirSync(path.join(bareRepo, '.husky'), { recursive: true });
  fs.writeFileSync(path.join(bareRepo, '.husky', 'pre-commit'), 'npm run lint\nnode scripts/instar-dev-precommit.js\n');
  fs.mkdirSync(path.join(bareRepo, '.husky', '_'), { recursive: true });
  fs.writeFileSync(path.join(bareRepo, '.husky', '_', 'h'), '#!/usr/bin/env sh\nexit 0\n');
  fs.chmodSync(path.join(bareRepo, '.husky', '_', 'h'), 0o755);
  execFileSync('git', ['-C', bareRepo, 'config', 'core.hooksPath', '.husky/_'], { stdio: 'pipe' });
  fs.mkdirSync(path.join(bareRepo, 'scripts'), { recursive: true });
  fs.writeFileSync(
    path.join(bareRepo, 'scripts', 'fake-husky.mjs'),
    [
      "import fs from 'node:fs';",
      "fs.mkdirSync('.husky/_', { recursive: true });",
      "fs.writeFileSync('.husky/_/pre-commit', '#!/usr/bin/env sh\\n. \"$(dirname \"$0\")/h\"\\n');",
      "fs.writeFileSync('.husky/_/h', '#!/usr/bin/env sh\\nsh -e \"$(dirname \"$(dirname \"$0\")\")/$(basename \"$0\")\" \"$@\"\\n');",
      "fs.chmodSync('.husky/_/pre-commit', 0o755);",
      "fs.chmodSync('.husky/_/h', 0o755);",
      '',
    ].join('\n'),
  );
  execFileSync('git', ['-C', bareRepo, 'add', 'README.md'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'add', 'package.json', 'src/core/GitSync.ts', 'tsconfig.json', '.husky/pre-commit', 'scripts/fake-husky.mjs'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'commit', '-m', 'init'], { stdio: 'pipe' });
  // Allowlisted remote URL.
  execFileSync('git', ['-C', bareRepo, 'config', 'remote.origin.url', FAKE_REMOTE], { stdio: 'pipe' });
  // origin/HEAD shorthand — fetch refs/heads/main into refs/remotes/origin/main
  // so the manager's base-branch resolution has something to point at.
  execFileSync('git', ['-C', bareRepo, 'update-ref', 'refs/remotes/origin/main', 'HEAD'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main'], { stdio: 'pipe' });
  return tmp;
}

/** This case's own copy of the template, so nothing a case writes reaches another one. */
function makeFixture(template: string): Fixture {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iwm-int-'));
  fs.cpSync(template, tmp, { recursive: true, preserveTimestamps: true });
  const instarHome = path.join(tmp, '.instar-root');
  const bareRepo = path.join(tmp, 'repo');
  // Written per case, not in the template: a copied stand-in is a new executable, which macOS scans at its first start.
  writeStandInScript(path.join(bareRepo, '.husky', '_', 'pre-commit'), '#!/bin/sh\n. "$(dirname "$0")/h"\n');
  return {
    instarHome,
    agentHome: path.join(instarHome, 'agents', AGENT_NAME),
    agentName: AGENT_NAME,
    bareRepo,
    registryLookup: () => new Set([AGENT_NAME]),
    repoAllowlist: [FAKE_REMOTE],
  };
}

function cleanup(fix: Fixture): void {
  fs.rmSync(path.dirname(fix.instarHome), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

describe('createWorktree (integration)', () => {
  let template: string;
  let fix: Fixture;

  beforeAll(() => { template = buildTemplate(); });
  afterAll(() => { fs.rmSync(template, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  beforeEach(() => { fix = makeFixture(template); });
  afterEach(() => { vi.restoreAllMocks(); cleanup(fix); });

  function createCopy() {
    return createWorktree({
      branch: 'sprout', shareNodeModules: false, baseBranch: 'HEAD',
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome }, instarHome: fix.instarHome, registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: { env: { INSTAR_REPO: fix.bareRepo }, fallbackChain: [], urlAllowlist: fix.repoAllowlist },
    });
  }

  function linked(name: string, days = 2) {
    const p = path.join(fix.agentHome, '.worktrees', name);
    git(['worktree', 'add', '-b', name, p, 'HEAD'], fix.bareRepo);
    const made = new Date(Date.now() - days * 86_400_000);
    fs.utimesSync(path.join(p, '.git'), made, made);
    return fs.realpathSync(p);
  }

  async function diskPressure(busy = new Set<string>()) {
    const reaping = await import('../../src/monitoring/agentWorktreeGit.js');
    const make = reaping.makeAgentWorktreeReaperDeps;
    vi.spyOn(reaping, 'makeAgentWorktreeReaperDeps').mockImplementation(opts => make({
      ...opts, cwdRoots: () => busy, commandLines: () => [],
    }));
    return vi.spyOn(space, 'availableBytes').mockReturnValue(space.MIN_FREE_BYTES - 1);
  }

  it('reclaims only the oldest finished checkout and stops at the update minimum', async () => {
    // A tracked package is clean under the existing removal rule.
    const objects = 'node_modules/x/src/objects';
    fs.mkdirSync(path.join(fix.bareRepo, objects), { recursive: true });
    fs.writeFileSync(path.join(fix.bareRepo, objects, 'index.js'), 'export {};');
    git(['add', '-f', objects], fix.bareRepo);
    git(['commit', '-m', 'vendored package'], fix.bareRepo);
    git(['update-ref', 'refs/remotes/origin/main', 'HEAD'], fix.bareRepo);
    const newer = linked('amber');
    const older = linked('zinc', 3);
    const room = await diskPressure();
    room.mockImplementation(() => fs.existsSync(older) ? 1024 : space.MIN_FREE_BYTES);
    const result = await createCopy();
    expect(fs.existsSync(older)).toBe(false);
    expect(fs.existsSync(newer)).toBe(true);
    expect(git(['branch', '--show-current'], result.worktreePath)).toBe('sprout');
  }, 60_000);

  it('refuses before creating a branch when only new, dirty, busy, unmerged or object-bearing copies remain', async () => {
    const edit = linked('edit');
    fs.appendFileSync(path.join(edit, 'README.md'), 'draft');
    const ahead = linked('ahead');
    fs.appendFileSync(path.join(ahead, 'README.md'), 'new');
    git(['commit', '-am', 'local change'], ahead);
    const busy = linked('busy');
    const store = linked('store');
    // This clean checkout can supply objects to another repository.
    git(['init', '--bare', '--template=', 'nested.git'], store);
    git(['add', '-f', 'nested.git'], store);
    git(['commit', '-m', 'embedded data'], store);
    git(['update-ref', 'refs/remotes/origin/main', git(['rev-parse', 'HEAD'], store)], fix.bareRepo);
    const finished = linked('finished');
    // Clean and without a commit, like a checkout another session made a moment ago.
    const fresh = linked('fresh', 0);
    await diskPressure(new Set([busy]));
    await expect(createCopy()).rejects.toThrow(/1\.49 GB.*1\.50 GB/);
    expect(fs.existsSync(finished)).toBe(false);
    for (const p of [edit, ahead, busy, store, fresh]) expect(fs.existsSync(p)).toBe(true);
    expect(git(['rev-parse', '--is-bare-repository'], path.join(store, 'nested.git'))).toBe('true');
    expect(git(['branch', '--list', 'sprout'], fix.bareRepo)).toBe('');
    expect(fs.existsSync(path.join(fix.agentHome, '.worktrees', 'sprout'))).toBe(false);
  }, 60_000);

  it('keeps existing copies at the floor and checks out committed bytes without source extras', async () => {
    const old = linked('resting');
    vi.spyOn(space, 'availableBytes').mockReturnValue(space.MIN_FREE_BYTES);
    const repo = fix.bareRepo;
    fs.writeFileSync(path.join(repo, '.gitignore'), 'scratch\n');
    fs.writeFileSync(path.join(repo, 'launch'), 'run\n', { mode: 0o755 });
    fs.symlinkSync('launch', path.join(repo, 'alias'));
    git(['add', '.gitignore', 'launch', 'alias'], repo);
    git(['commit', '-m', 'link and mode'], repo);
    fs.writeFileSync(path.join(repo, 'README.md'), 'edited\n');
    for (const name of ['scratch', 'draft']) fs.writeFileSync(path.join(repo, name), 'local');
    const { worktreePath: p } = await createCopy();
    expect(fs.existsSync(old)).toBe(true);
    expect(fs.readFileSync(path.join(p, 'README.md'), 'utf8')).toBe('# Test\n');
    expect(fs.readlinkSync(path.join(p, 'alias'))).toBe('launch');
    expect(fs.statSync(path.join(p, 'launch')).mode & 0o111).not.toBe(0);
    for (const name of ['scratch', 'draft']) expect(fs.existsSync(path.join(p, name))).toBe(false);
    expect(git(['diff', 'HEAD', '--'], p)).toBe('');
  }, 60_000);

  it.skipIf(os.type() !== 'Darwin')('shares actual APFS blocks without linking the two files', async () => {
    const source = path.join(fix.bareRepo, 'payload');
    fs.writeFileSync(source, Buffer.alloc(1024 * 1024, 23));
    git(['add', 'payload'], fix.bareRepo);
    git(['commit', '-m', 'data'], fix.bareRepo);
    const target = path.join((await createCopy()).worktreePath, 'payload');
    // Darwin getattrlist, extended common attributes, ATTR_CMNEXT_CLONEID.
    const ids = execFileSync('/usr/bin/python3', ['-I', '-c', `
import ctypes, os, struct, sys
attr = struct.pack('=HHIIIII', 5, 0, 0, 0, 0, 0, 0x100)
for name in sys.argv[1:]:
    buf = ctypes.create_string_buffer(12)
    assert ctypes.CDLL(None).getattrlist(os.fsencode(name), attr, buf, 12, 0x20) == 0
    print(struct.unpack('=IQ', buf.raw)[1])
`, source, target], { encoding: 'utf8', timeout: 20_000 }).trim().split('\n');
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe('0');
    expect(ids[1]).toBe(ids[0]);
    expect(fs.statSync(source).ino).not.toBe(fs.statSync(target).ino);
    fs.writeFileSync(target, 'changed');
    expect(fs.statSync(source).size).toBe(1024 * 1024);
  }, 60_000);

  it.skipIf(os.type() !== 'Darwin')('keeps ordinary Git files when clone inputs cannot be listed', async () => {
    const list = vi.spyOn(SafeGitExecutor, 'read').mockRejectedValueOnce(new Error('listing unavailable'));
    const { worktreePath } = await createCopy();
    expect(list).toHaveBeenCalled();
    expect(git(['diff', 'HEAD', '--'], worktreePath)).toBe('');
    expect(fs.readFileSync(path.join(worktreePath, 'README.md'), 'utf8')).toBe('# Test\n');
  }, 60_000);

  it.skipIf(process.platform !== 'darwin')('uses the verified provider before the SQLite and hook checks', async () => {
    const manifest = path.join(fix.bareRepo, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    pkg.dependencies = { 'better-sqlite3': '12.8.0' };
    fs.writeFileSync(manifest, JSON.stringify(pkg));
    git(['add', 'package.json'], fix.bareRepo);
    git(['commit', '-m', 'declare native fixture'], fix.bareRepo);
    const head = git(['rev-parse', 'HEAD'], fix.bareRepo);
    const state = path.join(fix.agentHome, '.instar');
    const helper = path.join(state, 'state', 'studio-worktree-dependencies', 'bin', 'verified-worktree-dependencies');
    fs.mkdirSync(path.dirname(helper), { recursive: true });
    const contents = '#!/bin/sh\nmkdir -p "$1/node_modules/better-sqlite3"\nprintf "module.exports = class { close() {} }" > "$1/node_modules/better-sqlite3/index.js"\n';
    fs.writeFileSync(helper, contents, { mode: 0o700 });
    fs.writeFileSync(path.join(state, 'config.json'), JSON.stringify({
      worktree: {
        verifiedDependencyStore: true,
        verifiedDependencyHelperSha256: createHash('sha256').update(contents).digest('hex'),
      },
    }));
    const result = await createWorktree({
      branch: 'test/verified-store',
      baseBranch: head,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    expect(result.verifiedDependencyOutcome).toBe('verified-clone');
    expect(fs.statSync(path.join(result.worktreePath, '.husky', '_', 'pre-commit')).mode & 0o111).not.toBe(0);
  });

  it('refuses at the physical directory cap before adding a git worktree', async () => {
    const root = path.join(fix.agentHome, '.worktrees');
    fs.mkdirSync(root);
    for (let i = 0; i < 500; i++) fs.mkdirSync(path.join(root, `old-${i}`));
    await expect(createWorktree({
      branch: 'spec/over-cap',
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    })).rejects.toThrow(/worktree-capacity: 500 directories/);
    expect(git(['worktree', 'list', '--porcelain'], fix.bareRepo).match(/^worktree /gm)).toHaveLength(1);
  });

  it('serializes concurrent creates at 499 directories', async () => {
    const root = path.join(fix.agentHome, '.worktrees');
    fs.mkdirSync(root);
    for (let i = 0; i < 499; i++) fs.mkdirSync(path.join(root, `old-${i}`));
    const opts = (branch: string) => ({
      branch,
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    const outcomes = await Promise.allSettled([
      createWorktree(opts('spec/race-a')),
      createWorktree(opts('spec/race-b')),
    ]);
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((o) => o.status === 'rejected')).toHaveLength(1);
    expect(fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())).toHaveLength(500);
    expect(fs.existsSync(path.join(fix.agentHome, '.instar', 'local', 'worktree-create.lock'))).toBe(false);
  });

  it('refuses a symlinked worktree container before chmod or lock creation', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'iwm-outside-'));
    try {
      fs.chmodSync(outside, 0o755);
      fs.symlinkSync(outside, path.join(fix.agentHome, '.worktrees'));
      await expect(createWorktree({
        branch: 'spec/symlinked-container',
        shareNodeModules: false,
        resolveAgentHomeOpts: {
          env: { INSTAR_AGENT_HOME: fix.agentHome },
          instarHome: fix.instarHome,
          registryLookup: fix.registryLookup,
        },
        resolveInstarRepoOpts: {
          env: { INSTAR_REPO: fix.bareRepo },
          fallbackChain: [],
          urlAllowlist: fix.repoAllowlist,
        },
      })).rejects.toThrow(/path-containment/);
      expect(fs.statSync(outside).mode & 0o777).toBe(0o755);
      expect(fs.existsSync(path.join(fix.agentHome, '.instar', 'local', 'worktree-create.lock'))).toBe(false);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it.each(['new', 'existing'] as const)('allows a %s-branch checkout beyond the general Git deadline without extending other operations', async (branchKind) => {
    const branch = `fix/slow-checkout-${branchKind}`;
    if (branchKind === 'existing') git(['branch', branch], fix.bareRepo);
    const actualExec = SafeGitExecutor.execSync.bind(SafeGitExecutor);
    const exec = vi.spyOn(SafeGitExecutor, 'execSync').mockImplementation((args, options) => {
      const worktreeVerb = args.indexOf('worktree');
      if (worktreeVerb >= 0 && args[worktreeVerb + 1] === 'add') {
        // Model a 45-second checkout at the real executor boundary, without a
        // wall-clock sleep. Older code inherits 30 seconds and fails here.
        if ((options.timeout ?? 30_000) < 45_000) throw new Error('checkout exceeded the general 30-second Git deadline');
      }
      return actualExec(args, options);
    });
    const read = vi.spyOn(SafeGitExecutor, 'readSync');
    const result = await createWorktree({
      branch,
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    expect(result.createdBranch).toBe(branchKind === 'new');
    expect(git(['branch', '--show-current'], result.worktreePath)).toBe(branch);
    expect(fs.readFileSync(path.join(result.worktreePath, 'README.md'), 'utf8')).toBe('# Test\n');
    expect(JSON.parse(fs.readFileSync(path.join(fix.agentHome, '.worktrees', '.ledger.jsonl'), 'utf8').trim())).toMatchObject({ branch });
    const addCalls = exec.mock.calls.filter(([args]) => {
      const i = args.indexOf('worktree');
      return i >= 0 && args[i + 1] === 'add';
    });
    expect(addCalls).toHaveLength(1);
    expect(addCalls[0][1].timeout).toBe(300_000);
    for (const [args, options] of exec.mock.calls) {
      if (args.includes('worktree') && args.includes('add')) continue;
      expect(options.timeout).toBeUndefined();
    }
    expect(read.mock.calls.length).toBeGreaterThan(0);
    for (const [, options] of read.mock.calls) expect(options.timeout).toBeUndefined();
  });

  it('still reports a checkout deadline failure once without a success ledger', async () => {
    const actualExec = SafeGitExecutor.execSync.bind(SafeGitExecutor);
    const exec = vi.spyOn(SafeGitExecutor, 'execSync').mockImplementation((args, options) => {
      const i = args.indexOf('worktree');
      if (i >= 0 && args[i + 1] === 'add') throw new Error('checkout timed out at its bounded deadline');
      return actualExec(args, options);
    });
    await expect(createWorktree({
      branch: 'fix/deadline-failure',
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    })).rejects.toThrow('checkout timed out at its bounded deadline');
    expect(exec.mock.calls.filter(([args]) => {
      const i = args.indexOf('worktree');
      return i >= 0 && args[i + 1] === 'add';
    })).toHaveLength(1);
    expect(fs.existsSync(path.join(fix.agentHome, '.worktrees', '.ledger.jsonl'))).toBe(false);
    expect(fs.existsSync(path.join(fix.agentHome, '.instar', 'local', 'worktree-create.lock'))).toBe(false);
  });

  it('happy path: places worktree under <agent_home>/.worktrees, sets identity, writes ledger + audit mirror', async () => {
    const result = await createWorktree({
      branch: 'spec/integ-foo',
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });

    // Both sides realpath'd — macOS resolves /var/folders → /private/var/folders.
    const expectedPrefix = path.join(fs.realpathSync(fix.agentHome), '.worktrees') + path.sep;
    expect(result.worktreePath.startsWith(expectedPrefix)).toBe(true);
    expect(result.slug).toBe('spec-integ-foo');
    expect(result.createdBranch).toBe(true);
    expect(fs.existsSync(result.worktreePath)).toBe(true);

    // Per-worktree git identity is RESOLVED, not minted; signing config is NOT touched.
    //
    // W26 item 0(a): this used to assert `Instar Agent (<agent>)` /
    // `<agent>@instar.local` — an address linked to no account, which trips
    // GitHub's unattributed-changes rule and turns every release into a human
    // approval. The manager now resolves the identity (config → agent repo →
    // refuse) and hardcodes no domain, so the worktree inherits what the agent
    // repo itself commits as. This fixture's repo is 'Test <test@example.com>'.
    const name = git(['config', 'user.name'], result.worktreePath);
    const email = git(['config', 'user.email'], result.worktreePath);
    expect(name).toBe('Test');
    expect(email).toBe('test@example.com');
    expect(email).not.toContain('instar.local');
    // user.signingkey at the worktree-local scope must be unset (the manager
    // never touches it; the test passes `null` cwd default → empty stdout if absent).
    let signingKey = '';
    try {
      signingKey = git(['config', '--local', '--get', 'user.signingkey'], result.worktreePath);
    } catch {
      signingKey = ''; // unset → exit code 1 → caught here
    }
    expect(signingKey).toBe('');

    // 0700 on .worktrees/
    const mode = fs.statSync(path.join(fix.agentHome, '.worktrees')).mode & 0o777;
    expect(mode).toBe(0o700);

    // Ledger + audit mirror.
    const local = fs.readFileSync(path.join(fix.agentHome, '.worktrees', '.ledger.jsonl'), 'utf-8');
    expect(JSON.parse(local.trim())).toMatchObject({
      agent: fix.agentName,
      branch: 'spec/integ-foo',
      slug: 'spec-integ-foo',
      shareNodeModules: false,
    });
    const mirror = fs.readFileSync(
      path.join(fix.agentHome, '.instar', 'audit', 'worktree-ops.jsonl'),
      'utf-8',
    );
    expect(JSON.parse(mirror.trim())).toMatchObject({ agent: fix.agentName, slug: 'spec-integ-foo' });
  });

  it('activates the Husky pre-commit shim in a newly created worktree', async () => {
    const result = await createWorktree({
      branch: 'spec/husky-shim',
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });

    const hookPath = path.join(result.worktreePath, '.husky', '_', 'pre-commit');
    expect(fs.existsSync(hookPath)).toBe(true);
    expect(fs.statSync(hookPath).mode & 0o111).not.toBe(0);
    expect(git(['config', '--get', 'core.hooksPath'], result.worktreePath)).toBe('.husky/_');
  });

  it('activates hooks when husky exists only in the source repo node_modules (the real prepare script)', async () => {
    // The real package.json prepare script is `husky`, a node_modules binary. A fresh
    // worktree has no node_modules of its own, so hook activation must run after the
    // source repo's node_modules is shared into it.
    const pkgPath = path.join(fix.bareRepo, 'package.json');
    fs.writeFileSync(pkgPath, JSON.stringify({ name: 'instar', scripts: { prepare: 'husky' } }));
    execFileSync('git', ['-C', fix.bareRepo, 'commit', '-qam', 'prepare: husky'], { stdio: 'pipe' });
    execFileSync('git', ['-C', fix.bareRepo, 'update-ref', 'refs/remotes/origin/main', 'HEAD'], { stdio: 'pipe' });
    const bin = path.join(fix.bareRepo, 'node_modules', '.bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, 'husky'), '#!/bin/sh\nexec node scripts/fake-husky.mjs\n');
    fs.chmodSync(path.join(bin, 'husky'), 0o755);

    // The test runner's own PATH carries this checkout's node_modules/.bin (with a real
    // husky); without removing it, `npm run prepare` would find that one and the test
    // would pass whatever the order of operations.
    const savedPath = process.env.PATH;
    process.env.PATH = (savedPath ?? '').split(path.delimiter).filter((d) => !/node_modules[\\/]\.bin/.test(d)).join(path.delimiter);
    let result: Awaited<ReturnType<typeof createWorktree>>;
    try {
    result = await createWorktree({
      branch: 'spec/husky-from-source-node-modules',
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    } finally {
      process.env.PATH = savedPath;
    }

    const hookPath = path.join(result.worktreePath, '.husky', '_', 'pre-commit');
    expect(fs.statSync(hookPath).mode & 0o111).not.toBe(0);
    expect(git(['config', '--get', 'core.hooksPath'], result.worktreePath)).toBe('.husky/_');
  });

  it('symlinks node_modules in symlink mode when the source exists; --no-share-node-modules opts out', async () => {
    // Provide a real node_modules in the bare repo.
    fs.mkdirSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg'), { recursive: true });
    fs.writeFileSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg', 'index.js'), '');

    // Symlink mode (the default off macOS).
    const shared = await createWorktree({
      branch: 'feature/shared',
      nodeModulesShareMode: 'symlink',
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    const sharedNm = path.join(shared.worktreePath, 'node_modules');
    expect(fs.lstatSync(sharedNm).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(sharedNm)).toBe(path.join(fs.realpathSync(fix.bareRepo), 'node_modules'));

    // Opt-out: no symlink.
    const isolated = await createWorktree({
      branch: 'feature/isolated',
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    expect(fs.existsSync(path.join(isolated.worktreePath, 'node_modules'))).toBe(false);
  });

  it('clones node_modules (own folder) in clone mode, so an install there cannot empty the shared source', async () => {
    fs.mkdirSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg'), { recursive: true });
    fs.writeFileSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg', 'index.js'), 'shared');
    const opts = {
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    };
    const wt = await createWorktree({ branch: 'feature/cloned', nodeModulesShareMode: 'clone', ...opts });
    const nm = path.join(wt.worktreePath, 'node_modules');
    if (process.platform === 'darwin') {
      // APFS (the macOS test host): a real folder with the shared contents.
      expect(wt.nodeModulesShared).toBe('clone');
      expect(fs.lstatSync(nm).isSymbolicLink()).toBe(false);
      expect(fs.readFileSync(path.join(nm, 'a-pkg', 'index.js'), 'utf8')).toBe('shared');
      // Emptying the worktree's own folder (what `npm ci` does) leaves the source intact.
      fs.rmSync(nm, { recursive: true, force: true });
      expect(fs.readFileSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg', 'index.js'), 'utf8')).toBe('shared');
    } else {
      // No clonefile support: falls back to the symlink rather than failing the create.
      expect(['clone', 'symlink']).toContain(wt.nodeModulesShared);
      expect(fs.existsSync(path.join(nm, 'a-pkg', 'index.js'))).toBe(true);
    }
    // No staging folder is left beside the worktree's node_modules.
    expect(fs.readdirSync(wt.worktreePath).filter((n) => n.startsWith('node_modules.clone-'))).toEqual([]);
  });

  it('shares no node_modules when the source install was built from a different lockfile', async () => {
    // 30 Nov, 1 Dec, 6 Dec: a worktree reused the shared install although its
    // own lockfile differed, so it ran the wrong packages.
    fs.writeFileSync(path.join(fix.bareRepo, 'package-lock.json'), '{"lockfileVersion":3,"v":"branch"}');
    execFileSync('git', ['-C', fix.bareRepo, 'add', 'package-lock.json'], { stdio: 'pipe' });
    execFileSync('git', ['-C', fix.bareRepo, 'commit', '-q', '-m', 'lock'], { stdio: 'pipe' });
    // The shared install in the source checkout came from a different lockfile.
    fs.writeFileSync(path.join(fix.bareRepo, 'package-lock.json'), '{"lockfileVersion":3,"v":"source"}');
    fs.mkdirSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg'), { recursive: true });
    fs.writeFileSync(path.join(fix.bareRepo, 'node_modules', 'a-pkg', 'index.js'), 'shared');
    const wt = await createWorktree({
      branch: 'feature/lock-differs',
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    expect(wt.nodeModulesShared).toBeNull();
    expect(fs.existsSync(path.join(wt.worktreePath, 'node_modules', 'a-pkg'))).toBe(false);
  });

  it('refuses a second worktree at the same slug without removing partial state', async () => {
    const first = await createWorktree({
      branch: 'spec/collide',
      shareNodeModules: false,
      resolveAgentHomeOpts: {
        env: { INSTAR_AGENT_HOME: fix.agentHome },
        instarHome: fix.instarHome,
        registryLookup: fix.registryLookup,
      },
      resolveInstarRepoOpts: {
        env: { INSTAR_REPO: fix.bareRepo },
        fallbackChain: [],
        urlAllowlist: fix.repoAllowlist,
      },
    });
    const sentinel = path.join(first.worktreePath, 'SENTINEL');
    fs.writeFileSync(sentinel, 'first-survivor');

    // Re-running with the same slug (and a different branch to dodge git's
    // branch-already-checked-out refusal): must hit the slug-collision guard
    // and never touch the first worktree.
    await expect(
      createWorktree({
        branch: 'spec/collide-2',
        slug: 'spec-collide',
        shareNodeModules: false,
        resolveAgentHomeOpts: {
          env: { INSTAR_AGENT_HOME: fix.agentHome },
          instarHome: fix.instarHome,
          registryLookup: fix.registryLookup,
        },
        resolveInstarRepoOpts: {
          env: { INSTAR_REPO: fix.bareRepo },
          fallbackChain: [],
          urlAllowlist: fix.repoAllowlist,
        },
      }),
    ).rejects.toThrow(/collision/);

    expect(fs.readFileSync(sentinel, 'utf-8')).toBe('first-survivor');
  });

  it('refuses .worktrees/ that is a symlink (path-containment)', async () => {
    // Pre-plant a symlink at .worktrees/ pointing outside the agent home.
    const decoy = fs.mkdtempSync(path.join(os.tmpdir(), 'iwm-decoy-'));
    fs.symlinkSync(decoy, path.join(fix.agentHome, '.worktrees'));
    try {
      await expect(
        createWorktree({
          branch: 'spec/symlink',
          shareNodeModules: false,
          resolveAgentHomeOpts: {
            env: { INSTAR_AGENT_HOME: fix.agentHome },
            instarHome: fix.instarHome,
            registryLookup: fix.registryLookup,
          },
          resolveInstarRepoOpts: {
            env: { INSTAR_REPO: fix.bareRepo },
            fallbackChain: [],
            urlAllowlist: fix.repoAllowlist,
          },
        }),
      ).rejects.toThrow(/path-containment.*symlink/);
    } finally {
      fs.rmSync(decoy, { recursive: true, force: true });
    }
  });

  it('refuses when the resolved instar repo has no allowlisted remote', async () => {
    // Strip the remote we set up.
    execFileSync('git', ['-C', fix.bareRepo, 'config', '--unset', 'remote.origin.url'], { stdio: 'pipe' });
    await expect(
      createWorktree({
        branch: 'spec/no-remote',
        shareNodeModules: false,
        resolveAgentHomeOpts: {
          env: { INSTAR_AGENT_HOME: fix.agentHome },
          instarHome: fix.instarHome,
          registryLookup: fix.registryLookup,
        },
        resolveInstarRepoOpts: {
          env: { INSTAR_REPO: fix.bareRepo },
          cwd: path.dirname(fix.instarHome),
          fallbackChain: [],
          urlAllowlist: fix.repoAllowlist,
        },
      }),
    ).rejects.toThrow(/integrity validation/);
  });

  it('the default URL allowlist contains exactly the canonical entries', () => {
    // JKHeadley/instar is where instar is developed and released; instar-ai/instar is kept for existing checkouts.
    expect([...DEFAULT_INSTAR_REPO_URL_ALLOWLIST].sort()).toEqual([
      'git@github.com:JKHeadley/instar.git',
      'https://github.com/JKHeadley/instar.git',
      'git@github.com:instar-ai/instar.git',
      'https://github.com/instar-ai/instar.git',
    ].sort());
  });
});
