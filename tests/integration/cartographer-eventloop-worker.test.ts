// safe-git-allow: test file — execFileSync('git') builds the fixture repo; fs.rmSync is per-test tmpdir cleanup.
/**
 * Tier 2 (integration) — the event-loop-safety proof for fix instar#1069, run
 * against the REAL compiled worker in dist/. Source-only CI lanes do not build
 * that ignored artifact and skip this suite, matching store-snapshot-mesh; the
 * source-level production lifecycle remains covered by the Tier 3 E2E test.
 * These
 * tests prove what unit tests in-process cannot:
 *   - the PROD worker path resolves (`new URL('./cartographerDetect.worker.js',
 *     import.meta.url)`) and returns a bounded result + writes the snapshot;
 *   - detect on a LARGE index does NOT starve the main event loop (no stretch of
 *     more than 250ms of work on the main thread between two turns of the loop;
 *     see startLoopProbe) — the regression guard: reverting detect to the main
 *     thread spikes it and fails this test;
 *   - detectTimeoutMs bounds the worker (a 1ms budget refuses detect-timeout);
 *   - the detectInWorker:false rollback runs the SAME bounded module synchronously.
 */
import { describe, it, expect, beforeEach, beforeAll, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import type { CartographerIndex } from '../../src/core/CartographerTree.js';
import type {
  SweepEngineConfig,
  SweepRouterLike,
  SweepLlmQueueLike,
} from '../../src/core/CartographerSweepEngine.js';
import type { PressureReading } from '../../src/monitoring/SessionReaper.js';
import { writeStandInScript } from '../helpers/standInScript.js';

// fix instar#1069: load the engine + tree FROM dist (built by globalSetup) so the
// worker resolves via the engine's dist import.meta.url — proving the PROD path.
// Runtime-resolved paths so `tsc --noEmit` (which may run before dist exists) does
// not try to statically resolve them.
type EngineMod = typeof import('../../src/core/CartographerSweepEngine.js');
type TreeMod = typeof import('../../src/core/CartographerTree.js');
type PopulationMod = typeof import('../../src/core/cartographerPopulation.js');
let CartographerSweepEngine: EngineMod['CartographerSweepEngine'];
let CartographerTree: TreeMod['CartographerTree'];
let populateCartographer: PopulationMod['populateCartographer'];
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'core');
const DIST_BUILT = fs.existsSync(path.join(DIST, 'CartographerSweepEngine.js'))
  && fs.existsSync(path.join(DIST, 'cartographerPopulation.js'));
beforeAll(async () => {
  if (!DIST_BUILT) return;
  const eng = (await import(/* @vite-ignore */ path.join(DIST, 'CartographerSweepEngine.js'))) as EngineMod;
  const tre = (await import(/* @vite-ignore */ path.join(DIST, 'CartographerTree.js'))) as TreeMod;
  const pop = (await import(/* @vite-ignore */ path.join(DIST, 'cartographerPopulation.js'))) as PopulationMod;
  CartographerSweepEngine = eng.CartographerSweepEngine;
  CartographerTree = tre.CartographerTree;
  populateCartographer = pop.populateCartographer;
});

function git(cwd: string, args: string[]): void {
  execFileSync('git', args, {
    cwd, stdio: 'pipe',
    env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' },
  });
}

let repo: string, stateDir: string;

beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'carto-elw-'));
  stateDir = path.join(repo, '.instar');
  fs.mkdirSync(path.join(stateDir, 'cartographer'), { recursive: true });
  git(repo, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(repo, 'seed.txt'), 'x\n');
  git(repo, ['add', '-A']); git(repo, ['commit', '-q', '-m', 'init']);
});
afterEach(() => { fs.rmSync(repo, { recursive: true, force: true }); });

const tree = (): CartographerTree => new CartographerTree({ projectDir: repo, stateDir });
const normalPressure = (): PressureReading => ({ tier: 'normal' });
const queueStub: SweepLlmQueueLike = { enqueue: (_l, fn) => fn(new AbortController().signal) };
const routerStub: SweepRouterLike = {
  defaultFramework: 'claude-code',
  for: () => ({ component: 'CartographerSweep', category: 'job', framework: 'codex-cli', available: true }),
  evaluate: async () => 'summary',
};

/** Overwrite the index with N synthetic never-authored entries (no real files needed). */
function writeLargeIndex(t: CartographerTree, n: number): void {
  const index: CartographerIndex = { schemaVersion: 2, root: '', generatedAt: '2026-01-01T00:00:00.000Z', nodes: {} };
  for (let i = 0; i < n; i++) {
    index.nodes[`src/d${i % 50}/f${i}.ts`] = { kind: 'file', summaryUpdatedAt: null, codeHash: null, hasChildren: false };
  }
  fs.writeFileSync(t.indexFilePath(), JSON.stringify(index));
}

function engineFor(t: CartographerTree, over: Partial<SweepEngineConfig> = {}): CartographerSweepEngine {
  const config: SweepEngineConfig = {
    maxNodesPerPass: 25, maxCentsPerPass: 25, estCentsPerAuthor: 1, maxLeafBytes: 24576,
    minSummaryChars: 10, maxSummaryChars: 600, allowClaudeFallback: false,
    nodeFailQuarantineThreshold: 3, maxDeferredPasses: 5, revalidateSamplePerPass: 0, minNodesUnderPressure: 3,
    detectInWorker: true, detectTimeoutMs: 120000, detectWorkerHeapMb: 1024,
    maxIndexBytes: 256 * 1024 * 1024, snapshotSampleMax: 500, gitMaxBuffer: 64 * 1024 * 1024,
    detectCandidateHeadroom: 4, ...over,
  };
  return new CartographerSweepEngine({
    tree: t, router: routerStub, llmQueue: queueStub, pressure: normalPressure,
    holdsLease: () => true, authorizePaidAuthoring: () => ({ ok: true }), config, stateDir,
  });
}

/**
 * Measures the longest stretch the test's own thread spent working without letting the event loop
 * turn. A 20 ms timer fires once per loop turn when it is due; between two firings the probe reads
 * how much CPU time THIS thread used (`process.threadCpuUsage`, Node 23.9+).
 *
 * The earlier form of these two tests measured how late the timer fired on the wall clock. That
 * also counts every moment the operating system gave the processor to something else, so on a host
 * running all test lanes at once it read 738 ms with the work correctly chunked ("expected 738 to
 * be less than 250", 2026-11-12..19, fourteen verify runs). CPU time used by this thread does not
 * move when another process is busy.
 *
 * What it still catches: any change that makes the code under test hold the thread in one piece —
 * detect parsed on the main thread, an unchunked walk or write pass, the index serialized in one
 * call. Each of those is CPU work on this thread between two timer firings and reads the same on a
 * quiet or a busy host. What it no longer counts: time this thread spent waiting, not working
 * (a slow disk call, or the processor being elsewhere) — the part that depended on the machine.
 *
 * On a Node without `process.threadCpuUsage` the probe falls back to the wall-clock reading.
 */
function startLoopProbe(sampleMs = 20): { stop: () => { maxHeldMs: number; maxWallLagMs: number; source: 'thread-cpu' | 'wall-clock' } } {
  const threadCpu = (process as unknown as { threadCpuUsage?: () => NodeJS.CpuUsage }).threadCpuUsage?.bind(process);
  let maxCpuMs = 0;
  let maxWallLagMs = 0;
  let lastWall = Date.now();
  let lastCpu = threadCpu?.();
  const sample = (expectedGapMs: number): void => {
    const now = Date.now();
    maxWallLagMs = Math.max(maxWallLagMs, now - lastWall - expectedGapMs);
    lastWall = now;
    if (threadCpu && lastCpu) {
      const cpu = threadCpu();
      maxCpuMs = Math.max(maxCpuMs, (cpu.user - lastCpu.user + cpu.system - lastCpu.system) / 1000);
      lastCpu = cpu;
    }
  };
  const timer = setInterval(() => sample(sampleMs), sampleMs);
  return {
    stop: () => {
      clearInterval(timer);
      sample(0); // the stretch since the last firing counts too
      return threadCpu
        ? { maxHeldMs: maxCpuMs, maxWallLagMs, source: 'thread-cpu' }
        : { maxHeldMs: maxWallLagMs, maxWallLagMs, source: 'wall-clock' };
    },
  };
}

describe.skipIf(!DIST_BUILT)('cartographer event-loop safety — REAL dist worker (fix instar#1069)', () => {
  it('the loop probe reports a stretch of work that held the thread, and nothing for a wait', async () => {
    // The probe is the instrument for the two "does not starve the event loop" cases below, so it
    // is checked here against both things it must tell apart.
    const threadCpu = (process as unknown as { threadCpuUsage?: () => NodeJS.CpuUsage }).threadCpuUsage?.bind(process);
    const workedMs = (): number => {
      if (!threadCpu) return performance.now();
      const cpu = threadCpu();
      return (cpu.user + cpu.system) / 1000;
    };

    const idle = startLoopProbe();
    await new Promise((resolve) => setTimeout(resolve, 300)); // waiting, not working
    const idleHeld = idle.stop();
    // Only the CPU reading can promise this on a busy host; the wall-clock fallback cannot.
    if (idleHeld.source === 'thread-cpu') expect(idleHeld.maxHeldMs).toBeLessThan(250);

    const busy = startLoopProbe();
    await new Promise((resolve) => setTimeout(resolve, 40));
    // Hold the thread in one piece, as a regression would, for 400 ms of this thread's own work
    // (not 400 ms on the clock, which on a busy host could be far less work).
    const spinUntil = workedMs() + 400;
    while (workedMs() < spinUntil) { /* spin */ }
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(busy.stop().maxHeldMs).toBeGreaterThan(250);
  });

  it('detect runs in the dist worker, returns a bounded result, and writes the snapshot', async () => {
    const t = tree();
    writeLargeIndex(t, 20000);
    const engine = engineFor(t);
    const r = await engine.runPass();
    // Not a refusal → the worker resolved from dist and answered (NOT worker-start-failure).
    expect(r.refused).toBe(false);
    expect(r.detectStatus).toBe('ok');
    expect(r.candidateCount).toBe(20000);
    // Snapshot written + served by the routes.
    const snap = t.readSnapshot();
    expect(snap).not.toBeNull();
    expect(snap!.counts.nodeCount).toBe(20000);
    expect(snap!.lastDetectStatus).toBe('ok');
  });

  it('detect on a large index does NOT starve the event loop (max sampled lag < 250ms)', async () => {
    const t = tree();
    writeLargeIndex(t, 60000); // big enough that a MAIN-THREAD parse would blow past 250ms
    const engine = engineFor(t);

    const probe = startLoopProbe();
    let held: ReturnType<typeof probe.stop>;
    try {
      await engine.runPass();
    } finally {
      held = probe.stop();
    }
    // With detect in the worker, the main loop stays responsive. Reverting detect to
    // the main thread (the #1069 regression) spikes this well past 250ms.
    expect(held.maxHeldMs, `source ${held.source}, wall-clock lag ${held.maxWallLagMs}ms`).toBeLessThan(250);
  });

  it('detectTimeoutMs bounds the worker → refused detect-timeout', async () => {
    const t = tree();
    writeLargeIndex(t, 20000);
    const engine = engineFor(t, { detectTimeoutMs: 1 }); // 1ms — the worker cannot even start+answer
    const r = await engine.runPass();
    expect(r.refused).toBe(true);
    expect(r.refusalReason).toBe('detect-timeout');
    expect(r.detectStatus).toBe('timeout');
  });

  it('worker timeout explicitly reaps a hung streaming git child', async () => {
    const t = tree();
    writeLargeIndex(t, 100);
    const bin = path.join(repo, 'fake-bin');
    const pidFile = path.join(repo, 'hung-git.pid');
    fs.mkdirSync(bin);
    const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    const fakeGit = path.join(bin, 'git');
    writeStandInScript(fakeGit, `#!/bin/sh\nif [ "$1" = "ls-tree" ]; then\n  echo $$ > "${pidFile}"\n  exec sleep 60\nfi\nexec "${realGit}" "$@"\n`);
    const priorPath = process.env.PATH;
    process.env.PATH = `${bin}:${priorPath ?? ''}`;
    try {
      // Let the real worker and fake Git process start even when all verifier lanes
      // are busy. The sixty-second child is still bounded and must be reaped.
      const r = await engineFor(t, { detectTimeoutMs: 10_000 }).runPass();
      expect(r.refused).toBe(true);
      expect(r.refusalReason).toBe('detect-timeout');
      expect(fs.existsSync(pidFile)).toBe(true);
      const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(() => process.kill(pid, 0)).toThrow();
    } finally {
      if (priorPath === undefined) delete process.env.PATH;
      else process.env.PATH = priorPath;
    }
    // The worker deadline above is 10s, which equals the unit lane's default test
    // timeout, so the test must outlast the deadline it is waiting for (#3965).
  }, 30_000);

  it('rollback (detectInWorker:false) runs the SAME bounded module synchronously', async () => {
    const t = tree();
    writeLargeIndex(t, 5000);
    const engine = engineFor(t, { detectInWorker: false });
    const r = await engine.runPass();
    expect(r.refused).toBe(false);
    expect(r.candidateCount).toBe(5000); // bounded detect still sees the full count
    expect(t.readSnapshot()).not.toBeNull();
  });

  it('zero-cost boot population publishes real counts without starving the event loop (lag < 250ms)', async () => {
    const t = tree();
    // Generate a large real directory tree (~6000 leaf files) so the walk + per-node
    // writes + the streamed index serialize are all non-trivial. Unchunked (the
    // regression) this would block the loop; chunked, per-yield lag stays bounded.
    const DIRS = 40, PER = 150;
    for (let d = 0; d < DIRS; d++) {
      const dir = path.join(repo, 'src', `m${d}`);
      fs.mkdirSync(dir, { recursive: true });
      for (let f = 0; f < PER; f++) fs.writeFileSync(path.join(dir, `f${f}.ts`), `export const x${f} = ${f};\n`);
    }
    const probe = startLoopProbe();
    let held: ReturnType<typeof probe.stop>;
    try {
      const result = await populateCartographer({
        tree: t,
        config: { scaffoldChunkNodes: 200, detectTimeoutMs: 120000, maxIndexBytes: 256 * 1024 * 1024 },
      });
      expect(result.refused).toBe(false);
      expect(result.nodeCount).toBeGreaterThan(6000);
    } finally {
      held = probe.stop();
    }
    expect(held.maxHeldMs, `source ${held.source}, wall-clock lag ${held.maxWallLagMs}ms`).toBeLessThan(250);
    // The index was written incrementally and is readable.
    const loaded = t.loadIndexBounded(256 * 1024 * 1024);
    expect(loaded.state).toBe('ok');
    expect(loaded.nodeCount).toBeGreaterThan(6000);
    const snap = t.readSnapshot();
    expect(snap?.counts.nodeCount).toBe(loaded.nodeCount);
    expect(snap?.freshness.freshRatio).toBeNull();
  });

  it('boot population refreshes an existing hierarchy when repository structure changes', async () => {
    const t = tree();
    fs.mkdirSync(path.join(repo, 'src'));
    fs.writeFileSync(path.join(repo, 'src', 'a.ts'), 'export const a = 1;\n');
    git(repo, ['add', '-A']); git(repo, ['commit', '-q', '-m', 'add a']);
    const first = await populateCartographer({ tree: t });

    fs.writeFileSync(path.join(repo, 'src', 'b.ts'), 'export const b = 2;\n');
    git(repo, ['add', '-A']); git(repo, ['commit', '-q', '-m', 'add b']);
    const second = await populateCartographer({ tree: t });

    expect(second.nodeCount).toBe(first.nodeCount + 1);
    expect(t.getNode('src/b.ts')).not.toBeNull();
    expect(t.readSnapshot()?.counts.nodeCount).toBe(second.nodeCount);
  });
});
