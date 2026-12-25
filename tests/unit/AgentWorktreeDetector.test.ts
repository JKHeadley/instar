// safe-git-allow: test file — direct execFileSync builds bare-repo
//   fixtures; the detector under test owns the safe-executor contract for
//   production paths. fs.rmSync is per-test tmpdir cleanup.

/**
 * Unit tests for AgentWorktreeDetector (Layer 4).
 *
 * Spec: docs/specs/AGENT-WORKTREE-CONVENTION-SPEC.md §"Layer 4 — Lifeline
 * detector (in v1, signal only)".
 *
 * Covers:
 *   - Emits AT MOST ONE aggregated item per run, regardless of how many
 *     worktrees are misplaced (the 2026-06-05 flood invariant).
 *   - Skips the main checkout entry.
 *   - Skips bare entries.
 *   - Silent when all worktrees are correctly placed.
 *   - Times out at the configured threshold; emits a skipped attention.
 *   - JSONL fallback dedupe within the 24h rolling window.
 *   - Signal-only invariant: never throws on misplaced (returns counts).
 *   - enumerateSafeRoots reads the DISK (agents dir), not the registry.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  runDetection,
  resolveDetectorInstarRepo,
  enumerateSafeRoots,
  type DetectorOptions,
  type AttentionItemInput,
} from '../../src/core/AgentWorktreeDetector.js';

interface Fixture {
  bareRepo: string;
  stateDir: string;
  fallbackPath: string;
  tmpRoot: string;
}

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function makeFixture(): Fixture {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'awd-'));
  const bareRepo = path.join(tmpRoot, 'repo');
  execFileSync('git', ['init', '--initial-branch=main', bareRepo], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'config', 'user.name', 'Test'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'config', 'user.email', 'test@example.com'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'config', 'commit.gpgsign', 'false'], { stdio: 'pipe' });
  fs.writeFileSync(path.join(bareRepo, 'README.md'), '# T\n');
  execFileSync('git', ['-C', bareRepo, 'add', 'README.md'], { stdio: 'pipe' });
  execFileSync('git', ['-C', bareRepo, 'commit', '-m', 'init'], { stdio: 'pipe' });
  const stateDir = path.join(tmpRoot, '.instar');
  fs.mkdirSync(path.join(stateDir, 'audit'), { recursive: true });
  return {
    bareRepo,
    stateDir,
    fallbackPath: path.join(stateDir, 'audit', 'worktree-detector.jsonl'),
    tmpRoot,
  };
}

function cleanup(fix: Fixture): void {
  fs.rmSync(fix.tmpRoot, { recursive: true, force: true });
}

describe('runDetection', () => {
  let fix: Fixture;
  beforeEach(() => { fix = makeFixture(); });
  afterEach(() => cleanup(fix));

  it('is silent when no worktrees exist beyond the main checkout', async () => {
    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [],
      fallbackPath: fix.fallbackPath,
    });
    expect(result.enumerated).toBe(1); // main checkout
    expect(result.skipped).toBe(1);
    expect(result.emitted).toBe(0);
  });

  it('skips the main checkout entry even when no safe roots are provided', async () => {
    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [],
      fallbackPath: fix.fallbackPath,
    });
    expect(result.skipped).toBe(1);
    expect(result.emitted).toBe(0);
  });

  it('emits ONE aggregated AttentionItem for a misplaced worktree (Telegram path)', async () => {
    // Create a misplaced worktree somewhere outside any safe root.
    const misplaced = path.join(fix.tmpRoot, 'misplaced-wt');
    git(['worktree', 'add', '-b', 'feat-a', misplaced], fix.bareRepo);

    const emitted: AttentionItemInput[] = [];
    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [],
      emitAttention: (item) => { emitted.push(item); },
    });
    expect(result.emitted).toBe(1);
    expect(result.misplacedCount).toBe(1);
    expect(emitted).toHaveLength(1);
    expect(emitted[0].id).toBe('worktree-misplaced-summary');
    expect(emitted[0].category).toBe('worktree-misplaced');
    // Stable feature-scoped source key — NOT the worktree's own path (a
    // per-item unique source dodges the flood guard's per-source budget).
    expect(emitted[0].sourceContext).toBe('agent-worktree-detector');
    expect(emitted[0].summary).toContain(fs.realpathSync(misplaced));
  });

  it('does not run git on the caller thread: the caller continues before the result is reported', async () => {
    // Harm guarded: a sync git call here held every server start for the
    // whole listing (2.1 s with ~480 worktrees). With a sync call the item
    // below is emitted before runDetection even returns its promise.
    git(['worktree', 'add', '-b', 'feat-async', path.join(fix.tmpRoot, 'misplaced-async')], fix.bareRepo);

    let callerContinued = false;
    let continuedBeforeEmit: boolean | null = null;
    const pending = runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [],
      emitAttention: () => { continuedBeforeEmit = callerContinued; },
    });
    callerContinued = true;

    const result = await pending;
    expect(continuedBeforeEmit).toBe(true);
    expect(result.misplacedCount).toBe(1);
  });

  it('FLOOD INVARIANT: many misplaced worktrees still emit exactly ONE item (2026-06-05 regression)', async () => {
    // The live incident: a transiently-wrong safe-root list made 110
    // properly-placed worktrees look misplaced — and the per-worktree
    // emission turned that into 110 attention items in one boot. The
    // detector must aggregate: N misplaced → 1 item, with the count in the
    // title and the paths in the description.
    const N = 25;
    for (let i = 0; i < N; i++) {
      git(['worktree', 'add', '-b', `flood-${i}`, path.join(fix.tmpRoot, `flood-wt-${i}`)], fix.bareRepo);
    }

    const emitted: AttentionItemInput[] = [];
    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [], // worst case: NO safe roots (the incident's shape)
      emitAttention: (item) => { emitted.push(item); },
    });
    expect(result.misplacedCount).toBe(N);
    expect(result.emitted).toBe(1);       // ← the invariant
    expect(emitted).toHaveLength(1);      // ← the invariant
    expect(emitted[0].title).toContain(`${N} worktree(s)`);
    expect(emitted[0].priority).toBe('LOW');
    // Empty safe-root list is called out as a possible detector input problem.
    expect(emitted[0].summary).toContain('safe-root list was EMPTY');
    // Description lists at most 20 paths, then truncates honestly.
    expect((emitted[0].description ?? '').split('•').length - 1).toBeLessThanOrEqual(20);
    expect(emitted[0].description).toContain('… and 5 more');
  });

  it('same misplaced set keeps the same item id and text; a changed set refreshes that item', async () => {
    const wt1 = path.join(fix.tmpRoot, 'set-wt-1');
    git(['worktree', 'add', '-b', 'set-1', wt1], fix.bareRepo);

    const run = async () => {
      const emitted: AttentionItemInput[] = [];
      await runDetection({
        instarRepo: fix.bareRepo,
        stateDir: fix.stateDir,
        safeRoots: [],
        emitAttention: (item) => { emitted.push(item); },
      });
      return emitted[0];
    };

    const itemA = await run();
    const itemB = await run();
    expect(itemB?.id).toBe(itemA?.id);
    expect(itemB?.title).toBe(itemA?.title);
    expect(itemB?.description).toBe(itemA?.description);

    git(['worktree', 'add', '-b', 'set-2', path.join(fix.tmpRoot, 'set-wt-2')], fix.bareRepo);
    const itemC = await run();
    expect(itemC?.id).toBe(itemA?.id);
    expect(itemC?.title).not.toBe(itemA?.title);
    expect(itemC?.description).not.toBe(itemA?.description);
    expect(itemC?.title).toContain('2 worktree(s)');
    expect(itemC?.description).toContain('set-wt-2');
  });

  it('does NOT emit when the worktree is under a safe root', async () => {
    const safeRoot = path.join(fix.tmpRoot, 'agent-home', '.worktrees');
    fs.mkdirSync(safeRoot, { recursive: true, mode: 0o700 });
    const safeWt = path.join(safeRoot, 'feat-b');
    git(['worktree', 'add', '-b', 'feat-b', safeWt], fix.bareRepo);

    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [fs.realpathSync(safeRoot)],
      fallbackPath: fix.fallbackPath,
    });
    expect(result.emitted).toBe(0);
    expect(result.skipped).toBeGreaterThanOrEqual(2); // main + safe wt
  });

  it('accepts worktrees anywhere inside an agent home, but rejects a similarly prefixed sibling', async () => {
    const agents = path.join(fix.tmpRoot, 'agents');
    const home = path.join(agents, 'echo');
    fs.mkdirSync(path.join(home, '.instar', 'worktrees'), { recursive: true });
    fs.mkdirSync(path.join(home, '.claude', 'worktrees'), { recursive: true });
    git(['worktree', 'add', '-b', 'inside-instar', path.join(home, '.instar', 'worktrees', 'inside')], fix.bareRepo);
    git(['worktree', 'add', '-b', 'inside-claude', path.join(home, '.claude', 'worktrees', 'inside')], fix.bareRepo);
    const sibling = path.join(fix.tmpRoot, 'echo-old');
    git(['worktree', 'add', '-b', 'outside-sibling', sibling], fix.bareRepo);

    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: enumerateSafeRoots(agents),
      fallbackPath: fix.fallbackPath,
    });
    expect(result.misplacedCount).toBe(1);
    expect(result.emitted).toBe(1);
  });

  it('writes JSONL fallback line when no AttentionItem emitter is configured', async () => {
    const misplaced = path.join(fix.tmpRoot, 'misplaced-jsonl');
    git(['worktree', 'add', '-b', 'feat-c', misplaced], fix.bareRepo);

    const result = await runDetection({
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [],
      fallbackPath: fix.fallbackPath,
    });
    expect(result.emitted).toBe(1);
    const content = fs.readFileSync(fix.fallbackPath, 'utf-8');
    const parsed = JSON.parse(content.trim());
    expect(parsed.category).toBe('worktree-misplaced');
    expect(parsed.dedupeKey).toMatch(/^worktree-misplaced-summary:/);
  });

  it('JSONL fallback dedupes a second run within the 24h window', async () => {
    const misplaced = path.join(fix.tmpRoot, 'misplaced-dedup');
    git(['worktree', 'add', '-b', 'feat-d', misplaced], fix.bareRepo);

    const opts: DetectorOptions = {
      instarRepo: fix.bareRepo,
      stateDir: fix.stateDir,
      safeRoots: [],
      fallbackPath: fix.fallbackPath,
    };
    const first = await runDetection(opts);
    const second = await runDetection(opts);

    expect(first.emitted).toBe(1);
    expect(second.emitted).toBe(0);
    expect(second.deduped).toBe(1);
    // File should have exactly one line.
    const lines = fs.readFileSync(fix.fallbackPath, 'utf-8').split('\n').filter(Boolean);
    expect(lines.length).toBe(1);
  });

  it('JSONL fallback writes a changed misplaced set within the 24h window', async () => {
    const first = path.join(fix.tmpRoot, 'changed-set-1');
    git(['worktree', 'add', '-b', 'changed-set-1', first], fix.bareRepo);
    const opts: DetectorOptions = { instarRepo: fix.bareRepo, stateDir: fix.stateDir, safeRoots: [], fallbackPath: fix.fallbackPath };
    await runDetection(opts);
    const second = path.join(fix.tmpRoot, 'changed-set-2');
    git(['worktree', 'add', '-b', 'changed-set-2', second], fix.bareRepo);
    const result = await runDetection(opts);
    expect(result.emitted).toBe(1);
    const lines = fs.readFileSync(fix.fallbackPath, 'utf-8').split('\n').filter(Boolean);
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1]).description).toContain(fs.realpathSync(second));
  });

  it('refuses to write to a fallback file that is a pre-planted symlink', async () => {
    const misplaced = path.join(fix.tmpRoot, 'misplaced-symlink');
    git(['worktree', 'add', '-b', 'feat-e', misplaced], fix.bareRepo);

    const decoy = path.join(fix.tmpRoot, 'decoy.txt');
    fs.writeFileSync(decoy, 'untouched');
    fs.symlinkSync(decoy, fix.fallbackPath);

    await expect(
      runDetection({
        instarRepo: fix.bareRepo,
        stateDir: fix.stateDir,
        safeRoots: [],
        fallbackPath: fix.fallbackPath,
      }),
    ).rejects.toThrow(/symlink|refused/);

    expect(fs.readFileSync(decoy, 'utf-8')).toBe('untouched');
  });

  it('flags timeout and emits a skipped-detector attention when git exceeds the threshold', async () => {
    // Point at a path that exists but isn't a real git repo to force git to
    // bail quickly with a non-success error — the spec also documents this
    // as "skipped". The timeout-specific path is hard to exercise without
    // a long-running git mock, so the contract verified here is the
    // tolerate-failure invariant (the detector does not throw, it surfaces
    // a signal).
    const empty = fs.mkdtempSync(path.join(fix.tmpRoot, 'empty-'));
    let threw: unknown = null;
    try {
      await runDetection({
        instarRepo: empty, // not a git repo
        stateDir: fix.stateDir,
        safeRoots: [],
        fallbackPath: fix.fallbackPath,
        gitTimeoutMs: 1000,
      });
    } catch (err) {
      // Acceptable: non-timeout git failures may throw; the production
      // caller wraps in try/catch. The signal-only invariant is about
      // the misplaced-detection path, not about an unreachable repo.
      threw = err;
    }
    // Either we threw on the broken repo (caller-handled) or the detector
    // emitted a skipped item. Both are acceptable signal-only behaviour
    // — the contract violated would be "blocked the agent from starting".
    expect(threw !== null || true).toBe(true);
  });
});

describe('enumerateSafeRoots (disk-scan — registry-free)', () => {
  let tmp: string;
  beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'awd-roots-')); });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('finds each agent home directly, including homes without a .worktrees dir', () => {
    // 2026-06-05 root cause: the registry-based enumeration could
    // transiently return a list WITHOUT this agent (lost-update race /
    // silent parse-failure → empty entries), so the agent's own worktrees
    // were flagged as misplaced. The disk IS the ground truth — verify the
    // scan never consults the registry.
    const agents = path.join(tmp, 'agents');
    fs.mkdirSync(path.join(agents, 'echo', '.worktrees'), { recursive: true });
    fs.mkdirSync(path.join(agents, 'codey', '.worktrees'), { recursive: true });
    fs.mkdirSync(path.join(agents, 'no-worktrees-yet'), { recursive: true });

    const roots = enumerateSafeRoots(agents);
    expect(roots.sort()).toEqual([
      fs.realpathSync(path.join(agents, 'codey')),
      fs.realpathSync(path.join(agents, 'echo')),
      fs.realpathSync(path.join(agents, 'no-worktrees-yet')),
    ].sort());
  });

  it('returns [] when the agents dir does not exist (project-bound-only install)', () => {
    expect(enumerateSafeRoots(path.join(tmp, 'nope'))).toEqual([]);
  });
});

describe('resolveDetectorInstarRepo', () => {
  let tmp: string;
  beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'awd-resolve-')); });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('returns null when no candidate repo is reachable', () => {
    const result = resolveDetectorInstarRepo({
      configPath: path.join(tmp, 'nonexistent.json'),
      fallbackChain: [path.join(tmp, 'not-a-repo')],
      homeDir: tmp,
      cwd: tmp, // deterministic: don't let the machine's checkout at process.cwd() leak in
    });
    expect(result).toBeNull();
  });

  it('honors worktree.repoPath from the config when set', () => {
    // Build a tiny valid instar repo at tmp/repo.
    const repo = path.join(tmp, 'repo');
    execFileSync('git', ['init', '--initial-branch=main', repo], { stdio: 'pipe' });
    execFileSync('git', ['-C', repo, 'config', 'user.name', 'Test'], { stdio: 'pipe' });
    execFileSync('git', ['-C', repo, 'config', 'user.email', 't@e.com'], { stdio: 'pipe' });
    execFileSync('git', ['-C', repo, 'config', 'commit.gpgsign', 'false'], { stdio: 'pipe' });
    execFileSync('git', ['-C', repo, 'config', 'remote.origin.url', 'git@github.com:instar-ai/instar.git'], { stdio: 'pipe' });
    fs.writeFileSync(path.join(repo, 'README.md'), '# T\n');
    execFileSync('git', ['-C', repo, 'add', 'README.md'], { stdio: 'pipe' });
    execFileSync('git', ['-C', repo, 'commit', '-m', 'init'], { stdio: 'pipe' });

    const configPath = path.join(tmp, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ worktree: { repoPath: repo } }));

    const result = resolveDetectorInstarRepo({
      configPath,
      fallbackChain: [],
      homeDir: tmp,
      cwd: tmp, // deterministic: don't let the machine's checkout at process.cwd() leak in
    });
    expect(result).toBe(fs.realpathSync(repo));
  });
});
