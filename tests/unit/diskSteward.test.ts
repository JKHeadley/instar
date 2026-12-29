import { TranscriptArchive } from '../../src/monitoring/contextLayers/TranscriptArchive.js';
import { LayerStore } from '../../src/monitoring/contextLayers/LayerStore.js';
/** DiskSteward heal-then-notify cycle, cadence and holder delivery (spec docs/specs/disk-steward.md §3.4–§3.5). */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DiskSteward, type DiskStewardDeps, type DuePost, type PeerHandle } from '../../src/monitoring/DiskSteward.js';
import { makeDiskStewardSender } from '../../src/monitoring/DiskStewardPoster.js';
import { createDiskSteward } from '../../src/monitoring/diskSteward/wiring.js';
import { PruneRunner } from '../../src/monitoring/diskSteward/pruneRunner.js';
import { realPruneSeams } from '../../src/monitoring/diskSteward/pruneCategories.js';
import { parseArgs, runPruneChild, type PruneChildResult } from '../../src/monitoring/diskStewardMain.js';
import { cleanupMarkDir, readCleanup } from '../../src/monitoring/diskSteward/cleanupMark.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const GiB = 1024 ** 3;
const TOTAL = 926 * GiB;
const MIN = 60_000;

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-steward-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/diskSteward.test.ts' }); });

function harness(o: { holder?: boolean; prune?: boolean; freeAfterPrune?: number; peers?: PeerHandle[]; sendFails?: boolean } = {}) {
  let now = 1_800_000_000_000;
  let free = 200 * GiB;
  const sent: DuePost[] = [];
  const runs: Array<{ trigger: string; dryRun: boolean }> = [];
  const wholeDiskAsks: boolean[] = [];
  const logs: Array<Record<string, unknown>> = [];
  const degrades: string[] = [];
  const result = (dryRun: boolean): PruneChildResult => ({
    runId: 'r' + runs.length, startedAt: now, finishedAt: now, trigger: 'auto', dryRun,
    categories: [{ category: 'npm-cache', plannedBytes: 9 * GiB, plannedItems: 1, removedItems: dryRun ? 0 : 1, bytesFreed: dryRun ? 0 : 9 * GiB }],
    bytesFreed: dryRun ? 0 : 9 * GiB, statfsBefore: free, statfsAfter: free, cachesLock: 'held',
  });
  const deps: DiskStewardDeps = {
    machineId: 'm_studio', machineName: () => 'Mac Studio', agentHome: dir,
    stateFile: path.join(dir, 'state.json'), now: () => now,
    statfs: () => ({ free, total: TOTAL }),
    isHolder: () => o.holder ?? true,
    runner: {
      start: (req) => {
        runs.push({ trigger: req.trigger, dryRun: req.dryRun });
        wholeDiskAsks.push(!!req.wholeDisk);
        if (!req.dryRun && o.freeAfterPrune !== undefined) free = o.freeAfterPrune;
        return { record: { runId: 'r' + runs.length, deadline: now + 30 * MIN, resultPath: '', startedAt: now, trigger: req.trigger, dryRun: req.dryRun }, done: Promise.resolve({ ...result(req.dryRun), ...(req.wholeDisk ? { wholeDisk: {
          at: now, partial: false, usedBytes: TOTAL - free, measuredBytes: 100 * GiB, notOpenedBytes: TOTAL - free - 100 * GiB,
          owners: [{ owner: '~/Projects', agent: false, bytes: 100 * GiB, paths: [] }] } } : {}) }) };
      },
      running: () => null,
    },
    pruneEnabled: () => !!o.prune, pruneDryRun: () => false, reaperArmed: () => false,
    thresholds: () => ({ warnPercent: 15, warnMinGiB: 100, escalatePercent: 10, escalateMinGiB: 60, forecastEscalateDays: 3 }),
    pruneMinIntervalMs: () => 6 * 60 * MIN,
    peers: async () => o.peers ?? [],
    send: async (p) => { if (o.sendFails) throw new Error('telegram down'); sent.push(p); return 'posted'; },
    log: (e) => { logs.push(e); },
    degrade: (f) => { degrades.push(f); },
  };
  const make = () => new DiskSteward(deps);
  return {
    deps, make, sent, runs, wholeDiskAsks, logs, degrades,
    setFree: (g: number) => { free = g * GiB; },
    setSendFails: (v: boolean) => { o.sendFails = v; },
    advance: (ms: number) => { now += ms; },
    async tickAll(s: DiskSteward) { await s.tick(); await s.settle(); await s.tick(); },
  };
}

describe('is the automatic cleanup alive, as seen from outside', () => {
  const DAY = 24 * 60 * MIN;
  const lstat = (p: string) => { try { return fs.lstatSync(p); } catch { return null; } };
  function watched(o: Parameters<typeof harness>[0] = { prune: true }) {
    const h = harness(o);
    h.deps.stateFile = path.join(cleanupMarkDir(path.join(dir, '.instar')), 'm_studio.json');
    const s = h.make();
    return {
      h, s,
      state: (cleaner: 'caches' | 'work-copies' = 'caches') => readCleanup(lstat, dir, cleaner, h.deps.now()).state,
      async days(n: number) { for (let i = 0; i < n * 4; i++) { h.advance(6 * 60 * MIN); await s.tick(); await s.settle(); } },
    };
  }

  it('is alive on a disk with room, although nothing had to be cleaned for days', async () => {
    const w = watched();
    await w.days(4);
    expect(w.h.runs.filter((r) => !r.dryRun)).toHaveLength(0);
    expect(w.state()).toBe('alive');
  });

  it('has stopped when the disk is low and every run fails for more than two days', async () => {
    const w = watched();
    await w.days(1);
    const start = w.h.deps.runner.start;
    w.h.deps.runner.start = (req) => {
      const run = start(req)!;
      return { ...run, done: run.done.then((r) => (r ? { ...r, categories: r.categories.map((c) => ({ ...c, error: 'example failure' })) } : r)) };
    };
    w.h.setFree(80);
    await w.days(1);
    expect(w.state()).toBe('alive');
    await w.days(2);
    expect(w.h.runs.some((r) => !r.dryRun)).toBe(true);
    expect(w.state()).toBe('stopped');
  });

  it('has stopped when a run never ends', async () => {
    const w = watched();
    await w.days(1);
    const start = w.h.deps.runner.start;
    w.h.deps.runner.start = (req) => ({ ...start(req)!, done: new Promise(() => {}) });
    w.h.setFree(80);
    for (let i = 0; i < 12; i++) { w.h.advance(6 * 60 * MIN); await w.s.tick(); }
    expect(w.state()).toBe('stopped');
  });

  it('is not called stopped by its own first run after the server was off for days', async () => {
    for (const cleanedBefore of [true, false]) {
      const w = watched({ prune: true, freeAfterPrune: 80 * GiB });
      await w.days(1);
      if (cleanedBefore) { w.h.setFree(80); await w.days(1); }
      w.h.setFree(300);
      await w.days(1);
      const again = w.h.make(); // a new start, three days later, on a low disk
      w.h.advance(3 * DAY);
      w.h.setFree(80);
      expect(w.state()).toBe('stopped');
      let read = '';
      const start = w.h.deps.runner.start;
      w.h.deps.runner.start = (req) => { read = w.state(); return start(req); };
      await again.tick();
      await again.settle();
      expect(read).toBe('alive');
    }
  });

  it('is alive while it waits on purpose after a run that ended well', async () => {
    const w = watched({ prune: true, freeAfterPrune: 80 * GiB });
    await w.days(1);
    w.h.setFree(80);
    await w.days(5);
    expect(w.h.runs.some((r) => !r.dryRun)).toBe(true);
    expect(w.state()).toBe('alive');
  });

  it('says off while it is off or only a preview, and alive again after it is switched on', async () => {
    const w = watched({ prune: false });
    await w.days(1);
    expect(w.state()).toBe('off');
    w.h.deps.pruneEnabled = () => true;
    await w.days(1);
    expect(w.state()).toBe('alive');
    w.h.deps.pruneDryRun = () => true;
    await w.days(1);
    expect(w.state()).toBe('off');
    expect(w.state('work-copies')).toBe('off');
    w.h.deps.reaperArmed = () => true; // the cleaner of work copies is on by itself, and only its own run may call it alive
    await w.days(1);
    expect(w.state()).toBe('off');
    expect(w.state('work-copies')).toBe('never-seen');
  });

  it('goes on watching when the mark cannot be written, and says so in its log', async () => {
    const w = watched();
    fs.mkdirSync(path.join(path.dirname(w.h.deps.stateFile), 'last-cleanup-caches'), { recursive: true });
    await w.days(1);
    expect(w.h.logs.some((l) => l.event === 'cleanup-mark-failed')).toBe(true);
    expect(w.s.status().measured).toBe(true);
    expect(w.state()).toBe('never-seen');
  });
});

describe('DiskSteward', () => {
  it('posts a manual cache cleanup even when automatic runs are disabled or preview only', async () => {
    for (const preview of [false, true]) {
      const h = harness({ prune: preview });
      h.deps.pruneDryRun = () => preview;
      const start = vi.spyOn(h.deps.runner, 'start');
      const s = h.make();
      await s.manualPrune({ dryRun: false, post: true, cachesOnly: true }).promise;
      expect(start).toHaveBeenCalledWith(expect.objectContaining({ dryRun: false, cachesOnly: true }));
      expect(s.status().duePost?.kind).toBe('manual');
    }
  });

  it('counts only the two advertised caches in a cleanup offer', async () => {
    const h = harness();
    const start = h.deps.runner.start;
    h.deps.runner.start = req => {
      const run = start(req)!;
      return { ...run, done: run.done.then(r => {
        if (r) for (const category of ['derived-data', 'context-archive', 'update-leftovers'] as const) {
          r.categories.push({ category, plannedBytes: GiB, plannedItems: 1, removedItems: 0, bytesFreed: 0 });
        }
        return r;
      }) };
    };
    const s = h.make();
    await s.manualPrune({ dryRun: true, post: true }).promise;
    expect(s.status().duePost?.cacheReclaimableBytes).toBe(10 * GiB);
  });

  it('the cache-only child leaves eligible transcript spans and interrupted updates alone', async () => {
    dir = fs.realpathSync(dir);
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'shadow-install'), { recursive: true });
    const leftover = path.join(stateDir, 'shadow-install.pending-0f9d3a52-1c2b-4e5f-8a9b-0c1d2e3f4a5b');
    fs.mkdirSync(leftover);
    fs.utimesSync(leftover, 1, 1);
    const archive = new TranscriptArchive({ stateDir, liveSecrets: () => [] });
    archive.archiveSpan('t', 'old', [{ entryId: 'e', fields: { text: 'a synthetic old entry' } }]);
    const store = new LayerStore({ stateDir, liveSecrets: () => [] });
    store.writeDerived('t', 'h2', 'current', { text: 'phase' }, {
      author: { sessionId: 's', machine: 'm', model: 'example', kind: 'derived' },
      asOf: { at: 1000, lastMessageId: 1 }, spanIds: ['current'],
    });
    let argv: string[] = [];
    const runner = new PruneRunner({
      stateDir: dir, agent: 'test', agentHome: dir, mainScript: 'child', nodePath: 'node',
      npmCacheMaxGiB: () => 5, auditPath: path.join(dir, 'audit'),
    }, {
      spawnChild(args) { argv = args; return { pid: undefined }; },
      groupAlive: () => false, groupCommands: () => [], findGroupByArg: () => null,
      killGroup: () => {}, readFile: () => null, writeFile: () => true,
      now: Date.now, setTimer: () => ({ cancel() {} }),
    });
    runner.start({ trigger: 'manual', dryRun: false, measure: false, cachesOnly: true });
    const { input } = parseArgs(argv)!;
    input.contextArchiveMaxGiB = 1 / GiB;
    const seams = { ...realPruneSeams(), home: dir, processes: async () => [],
      run: async () => ({ stdout: path.join(dir, '.npm') }), sizeOf: async () => 1024,
      remove: async () => { throw new Error('unexpected removal'); } };
    const check = await runPruneChild({ ...input, dryRun: true, cachesOnly: false }, seams);
    expect(check.categories.slice(2).map(c => c.plannedItems)).toEqual([1, 1]);
    const result = await runPruneChild(input, seams);
    expect(result.categories.map(c => c.category)).toEqual(['npm-cache', 'derived-data']);
    expect(archive.spanState('t', 'old')).toBe('present');
    expect(fs.existsSync(leftover)).toBe(true);
  });

  it('a silent manual preview never queues a notice on completion or timeout', async () => {
    vi.useFakeTimers();
    try {
      for (const timeout of [false, true]) {
        const h = harness({ prune: true });
        if (timeout) {
          const start = h.deps.runner.start;
          h.deps.runner.start = req => ({ ...start(req)!, done: new Promise(() => {}) });
        }
        const s = h.make();
        const preview = s.manualPrune({ dryRun: true, post: false });
        if (timeout) await vi.advanceTimersByTimeAsync(45 * MIN);
        await preview.promise;
        expect(h.runs).toEqual([{ trigger: 'manual', dryRun: true }]);
        expect(s.status().duePost).toBeNull();
        expect(h.sent).toHaveLength(0);
      }
    } finally { vi.useRealTimers(); }
  });

  it('is quiet on a healthy disk', async () => {
    const h = harness();
    const s = h.make();
    await h.tickAll(s);
    expect(h.sent).toEqual([]);
    expect(h.runs).toEqual([]);
    expect(s.status().level).toBe('ok');
  });

  it.each([false, true])('plans and offers a manual cleanup when automatic cleanup is off or in preview (preview=%s)', async preview => {
    const h = harness({ prune: preview });
    h.deps.pruneDryRun = () => preview;
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.runs).toEqual([{ trigger: 'auto', dryRun: true }]);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ machineName: 'Mac Studio', level: 'warn', kind: 'alert', pruneEnabled: false, cacheReclaimableBytes: 9 * GiB });
    expect(s.status().duePost).toBeNull();
    // the next tick inside the repeat window does not post again
    h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.sent).toHaveLength(1);
  });

  it('heal first: when the cleanup fixes it, nothing is posted', async () => {
    const h = harness({ prune: true, freeAfterPrune: 200 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.runs).toEqual([{ trigger: 'auto', dryRun: false }]);
    expect(h.sent).toEqual([]);
    expect(h.logs.some((l) => l.event === 'healed')).toBe(true);
  });

  it('a finished cleanup collected again at every boot counts its recovery once (Mac Mini, 2026-11-16)', async () => {
    const h = harness();
    const done: PruneChildResult = {
      runId: 'boot-run', startedAt: 1_800_000_000_000, finishedAt: 1_800_000_000_000, trigger: 'auto', dryRun: false,
      categories: [{ category: 'npm-cache', plannedBytes: 9 * GiB, plannedItems: 1, removedItems: 1, bytesFreed: 9 * GiB }],
      bytesFreed: 9 * GiB, statfsBefore: 100 * GiB, statfsAfter: 109 * GiB, cachesLock: 'held',
    };
    const recoveredOnDisk = () => (JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8')).samples as Array<{ recovered?: number }>)
      .reduce((a, x) => a + (x.recovered ?? 0), 0);
    const first = h.make();
    await first.tick();
    first.adoptRecoveredResult(done);
    expect(recoveredOnDisk()).toBe(9 * GiB);
    // Five more boots, each a new steward reading the same state and the same run.json result.
    for (let i = 0; i < 5; i++) {
      h.advance(15 * MIN);
      const s = h.make();
      await s.tick();
      s.adoptRecoveredResult(done);
    }
    expect(recoveredOnDisk()).toBe(9 * GiB);
    expect(h.logs.filter((l) => l.event === 'prune-already-recorded')).toHaveLength(5);
    // A different run still counts.
    const s = h.make();
    s.adoptRecoveredResult({ ...done, runId: 'next-run', statfsBefore: 100 * GiB, statfsAfter: 102 * GiB, bytesFreed: 2 * GiB });
    expect(recoveredOnDisk()).toBe(11 * GiB);
  });

  it('a state written before run ids were kept still refuses its last run a second time', async () => {
    const h = harness();
    const s0 = h.make();
    await s0.tick();
    const done: PruneChildResult = {
      runId: 'old-run', startedAt: 1_800_000_000_000, finishedAt: 1_800_000_000_000, trigger: 'auto', dryRun: false,
      categories: [], bytesFreed: 9 * GiB, statfsBefore: 100 * GiB, statfsAfter: 109 * GiB, cachesLock: 'held',
    };
    s0.adoptRecoveredResult(done);
    const st = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    delete st.recordedRuns;
    fs.writeFileSync(h.deps.stateFile, JSON.stringify(st));
    const s1 = h.make();
    s1.adoptRecoveredResult(done);
    const after = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8')).samples.reduce((a: number, x: { recovered?: number }) => a + (x.recovered ?? 0), 0);
    expect(after).toBe(9 * GiB);
  });

  /** The real steward and the real sender; only the cleanup child and Telegram are stand-ins. */
  function noticeHarness(o: { prune: boolean; preview?: boolean; cleaner: boolean; freeAfterPrune?: number }) {
    const h = harness({ prune: o.prune, freeAfterPrune: o.freeAfterPrune });
    const start = h.deps.runner.start;
    h.deps.runner.start = (req) => {
      const run = start(req);
      return run && { ...run, done: run.done.then((r) => r && { ...r, worktrees: { reclaimable: 2, reclaimableBytes: 3 * GiB, kept: {} } }) };
    };
    h.deps.pruneDryRun = () => o.preview === true;
    h.deps.reaperArmed = () => o.cleaner;
    const texts: string[] = [];
    h.deps.send = makeDiskStewardSender({ resolveTopicId: async () => 42, sendToTopic: async (_topic, text) => { texts.push(text); return {}; }, log: () => {} });
    return { ...h, texts };
  }
  it('a worktree cleaner that is on in preview is not called switched off (real switch reading)', async () => {
    const reaper = { enabled: true, dryRun: true };
    const wired = createDiskSteward({
      readConfig: () => ({ diskSteward: {}, developmentAgent: false, reaper }),
      stateDir: path.join(dir, '.instar'), agentHome: dir, agentName: 'test', machineId: 'm_self', machineName: () => 'Self',
      isHolder: () => true, authToken: '', peers: () => [],
      getTopicId: () => null, setTopicId: () => {}, canCreateTopic: () => false,
    });
    const realSwitch = (wired.steward as unknown as { deps: DiskStewardDeps }).deps.reaperArmed;
    expect(realSwitch()).toBe(false);
    reaper.dryRun = false;
    expect(realSwitch()).toBe(true);
  });

  it('in preview at the critical line the warning still goes out, with the truth about cleanup and no request', async () => {
    const h = noticeHarness({ prune: true, preview: true, cleaner: false });
    const s = h.make();
    await s.tick();
    h.setFree(40); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.runs.every((r) => r.dryRun)).toBe(true);
    expect(h.texts).toHaveLength(1);
    expect(h.texts[0]).toContain("New files can't be uploaded there until there is more room. Automatic clearing is off there");
    expect(h.texts[0]).not.toMatch(/reply|clear disk on|if you ask/i);
  });

  it('still low after the cleanup: posts what was cleared', async () => {
    const h = harness({ prune: true, freeAfterPrune: 125 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].pruneEnabled).toBe(true);
    expect(h.sent[0].cleared).toEqual([{ category: 'npm-cache', bytes: 9 * GiB }]);
  });

  it('runs cleanup again after six hours even when the warning stays silent', async () => {
    const h = harness({ prune: true, freeAfterPrune: 30 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(30); h.advance(15 * MIN);
    await h.tickAll(s);
    const firstRuns = h.runs.length;
    h.advance(6 * 60 * MIN);
    await h.tickAll(s);
    expect(h.runs.length).toBe(firstRuns + 1);
    expect(h.sent).toHaveLength(1);
  });

  /** 15 minute rounds, as in production. */
  async function rounds(h: ReturnType<typeof harness>, s: DiskSteward, hours: number) {
    for (let i = 0; i < hours * 4; i++) { h.advance(15 * MIN); await h.tickAll(s); }
  }

  it('one shortage is told at its start, once when full, and at its end', async () => {
    const h = harness({ prune: true });
    const s = h.make();
    await s.tick();
    h.setFree(120); await rounds(h, s, 72);
    expect(h.sent.map((p) => p.kind)).toEqual(['alert']);
    h.setFree(80); await rounds(h, s, 72);
    expect(h.sent).toHaveLength(1);
    h.setFree(40); await rounds(h, s, 72);
    expect(h.sent.map((p) => p.critical)).toEqual([false, true]);
    const cleanups = h.runs.length;
    expect(cleanups).toBeGreaterThan(6); // the cleaning went on through the quiet rounds
    expect(h.logs.filter((e) => e.event === 'repeat-recorded').length).toBeGreaterThan(3);
    h.setFree(200); await rounds(h, s, 23);
    expect(h.sent).toHaveLength(2); // not yet a day
    await rounds(h, s, 72);
    expect(h.sent.map((p) => p.kind)).toEqual(['alert', 'alert', 'recovery']);
    h.setFree(120); await rounds(h, s, 1);
    expect(h.sent).toHaveLength(4); // a new shortage after a told end is told
  });

  it('up and down around the line for days is one shortage', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    for (let day = 0; day < 4; day++) { h.setFree(120); await rounds(h, s, 12); h.setFree(200); await rounds(h, s, 12); }
    expect(h.sent).toHaveLength(1);
  });

  it('full again after days of more room is told again, a change every 12 h is not', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(20); await rounds(h, s, 24);
    h.setFree(115); await rounds(h, s, 96); // still below the warning line: the shortage goes on
    expect(h.sent).toHaveLength(1);
    h.setFree(20); await rounds(h, s, 24);
    expect(h.sent.map((p) => p.critical)).toEqual([true, true]);
    for (let d = 0; d < 8; d++) { h.setFree(115); await rounds(h, s, 12); h.setFree(20); await rounds(h, s, 12); }
    expect(h.sent).toHaveLength(2);
  });

  it('a forecast alone cleans but is never told as serious or full', async () => {
    const h = harness({ prune: true });
    const s = h.make();
    await s.tick();
    for (let i = 0; i < 60; i++) { h.setFree(200 - i * 1.7); h.advance(15 * MIN); await h.tickAll(s); } // ends at 99.7: under a day to the floor
    expect(s.status().critical).toBe(true);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].critical).toBe(false);
    expect(h.runs.some((r) => !r.dryRun)).toBe(true);
  });

  it('a full disk is told although the first notice could not be sent, and after a restart nothing is told twice', async () => {
    const h = harness();
    let s = h.make();
    await s.tick();
    h.setSendFails(true);
    h.setFree(120); await rounds(h, s, 2);
    h.setFree(30); await rounds(h, s, 2);
    h.setSendFails(false);
    s = h.make();
    await rounds(h, s, 12);
    expect(h.sent.at(-1)).toMatchObject({ kind: 'alert', critical: true, free: 30 * GiB });
    const told = h.sent.length;
    await rounds(h, h.make(), 48);
    expect(h.sent).toHaveLength(told);
  });

  it('a start notice that is held back does not hold back the word that the disk is full', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    const send = h.deps.send;
    h.deps.send = async (p) => (p.critical ? send(p) : 'not-delivered');
    h.setFree(120); await rounds(h, s, 1);
    h.setFree(30); await rounds(h, s, 0.25);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ critical: true, free: 30 * GiB });
  });

  it('a waiting notice is sent with the figures of that moment, not of the hour it was written', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setSendFails(true);
    h.setFree(30); await rounds(h, s, 1);
    h.setFree(80); await rounds(h, s, 0.25);
    h.setSendFails(false);
    await rounds(h, s, 12);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ critical: false, free: 80 * GiB });
    h.setFree(30); await rounds(h, s, 1);
    expect(h.sent.at(-1)).toMatchObject({ critical: true, free: 30 * GiB });
    expect(h.sent).toHaveLength(2);
  });

  it('a worse step that passed before it could be sent is not told', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(80); await rounds(h, s, 1);
    h.setSendFails(true);
    h.setFree(30); await rounds(h, s, 1);
    h.setFree(80); await rounds(h, s, 0.25);
    h.setSendFails(false);
    await rounds(h, s, 12);
    expect(h.sent).toHaveLength(1);
    expect(s.status().duePost).toBeNull();
  });

  it('a full disk is told when the cleaning cannot even start', async () => {
    const h = harness({ prune: true });
    const s = h.make();
    await s.tick();
    h.deps.runner.start = () => { throw new Error('ENOSPC'); };
    h.setFree(5); await rounds(h, s, 48);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].critical).toBe(true);
    expect(h.logs.some((e) => e.event === 'prune-start-failed')).toBe(true);
  });

  it('a restart during the first cleaning does not lose the notice', async () => {
    const h = harness({ prune: true });
    const s = h.make();
    await s.tick();
    const start = h.deps.runner.start;
    h.deps.runner.start = (req) => ({ ...start(req)!, done: new Promise(() => {}) });
    h.setFree(30); h.advance(15 * MIN); await s.tick();
    expect(h.sent).toHaveLength(0);
    h.deps.runner.start = start;
    await rounds(h, h.make(), 1);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].critical).toBe(true);
  });

  it('an end that was sent but not acknowledged does not silence the next shortage', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(30); await rounds(h, s, 2);
    const send = h.deps.send;
    h.deps.send = async (p) => { await send(p); return p.kind === 'recovery' ? 'failed' : 'posted'; };
    h.setFree(200); await rounds(h, s, 24.5);
    expect(h.sent.at(-1)?.kind).toBe('recovery');
    h.deps.send = send;
    h.setFree(30); await rounds(h, s, 1);
    expect(h.sent.at(-1)).toMatchObject({ kind: 'alert', critical: true });
  });

  it('the notice carries the free space after the cleaning, so it does not call a disk full that no longer is', async () => {
    const h = harness({ prune: true, freeAfterPrune: 80 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(40); await rounds(h, s, 0.25);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ critical: false, free: 80 * GiB });
  });

  it('a state from before this rule does not repeat the last notice, and a worse step is still told', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(80); await rounds(h, s, 1);
    expect(h.sent).toHaveLength(1);
    const st = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    delete st.told; delete st.okSince;
    fs.writeFileSync(h.deps.stateFile, JSON.stringify({ ...st, lastPost: { ...st.lastPost, critical: true } })); // critical on a forecast alone
    const again = h.make();
    await rounds(h, again, 48);
    expect(h.sent).toHaveLength(1);
    h.setFree(30); await rounds(h, again, 2);
    expect(h.sent).toHaveLength(2);
    // A notice from long before this shortage is no reason to stay silent now.
    const old = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    delete old.told;
    fs.writeFileSync(h.deps.stateFile, JSON.stringify({ ...old, lastPost: { ...old.lastPost, at: old.episodeStart - 14 * 24 * 60 * MIN } }));
    await rounds(h, h.make(), 1);
    expect(h.sent).toHaveLength(3);
  });

  it('does not post a second episode at the same fullness within 24 hours', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN); await h.tickAll(s);
    h.setFree(200); h.advance(15 * MIN); await h.tickAll(s);
    expect(s.status().level).toBe('ok'); // the first episode really ended
    h.setFree(120); h.advance(15 * MIN); await h.tickAll(s);
    expect(s.status().level).toBe('warn');
    expect(h.sent).toHaveLength(1);
  });

  it('an unsent warning is dropped when the disk is fine again', async () => {
    const h = harness({ sendFails: true });
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN); await h.tickAll(s);
    expect(s.status().duePost).toBeTruthy();
    h.setFree(200); h.advance(15 * MIN); await h.tickAll(s);
    expect(s.status().level).toBe('ok');
    h.setSendFails(false);
    for (let i = 0; i < 24; i++) { h.advance(15 * MIN); await h.tickAll(s); }
    expect(h.sent).toEqual([]);
    expect(s.status().duePost).toBeNull();
  });

  it('a failed worse-state post keeps the same post and its retry time instead of starting a new one', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN); await h.tickAll(s);
    h.setSendFails(true);
    h.setFree(30); h.advance(15 * MIN); await h.tickAll(s);
    const due = s.status().duePost;
    expect(due).toBeTruthy();
    const { postId, failures, nextAttemptAt } = due!;
    h.advance(5 * MIN); await h.tickAll(s); // looked at again before the wait is over
    expect(s.status().duePost).toMatchObject({ postId, failures, nextAttemptAt });
  });

  it('critical with nothing to clear: told once, and the cleaning rounds still stretch to one a day (2026-11-12)', async () => {
    const h = harness({ prune: true, freeAfterPrune: 30 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(30);
    await rounds(h, s, 96);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].critical).toBe(true);
    const steady = h.runs.length;
    expect(steady).toBeGreaterThanOrEqual(4);
    expect(steady).toBeLessThanOrEqual(12);
    // Free space falls by 2% of the disk: the next cleaning round comes within the base 2 h.
    h.setFree(10);
    await rounds(h, s, 2.25);
    expect(h.runs.length).toBeGreaterThan(steady);
  });

  it('a restart restores the level and does not post again', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.sent).toHaveLength(1);
    const again = h.make();
    h.advance(15 * MIN);
    await h.tickAll(again);
    expect(h.sent).toHaveLength(1);
    expect(again.status().level).toBe('warn');
  });

  it('a standby never sends; its due post waits for the holder acknowledgement', async () => {
    const h = harness({ holder: false });
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.sent).toEqual([]);
    const due = s.status().duePost!;
    expect(due).toBeTruthy();
    expect(s.applyAck('wrong-id', 'posted')).toBe(false);
    expect(s.applyAck(due.postId, 'posted')).toBe(true);
    expect(s.status().duePost).toBeNull();
  });

  it('a quiet hold (not-delivered) does not reset the repeat clock or count as a broken send (no-data-loss §6.2)', async () => {
    const h = harness({ holder: false });
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    const due = s.status().duePost!;
    expect(due).toBeTruthy();
    for (let i = 0; i < 5; i++) {
      expect(s.applyAck(due.postId, 'not-delivered')).toBe(true);
      // Still due: nobody saw it, so it is retried on the send backoff and the clock did not move.
      expect(s.status().duePost?.postId).toBe(due.postId);
      expect(s.status().lastPost).toBeNull();
    }
    expect(s.status().duePost!.nextAttemptAt).toBeGreaterThan(1_800_000_000_000);
    // A choice the owner made is not a send failure: no degradation report after 4+ quiet holds.
    expect(h.degrades).toEqual([]);
    expect(h.logs.some((e) => e.event === 'post-not-delivered')).toBe(true);
    // The other side of the boundary: a real delivery resets the clock.
    expect(s.applyAck(due.postId, 'posted')).toBe(true);
    expect(s.status().duePost).toBeNull();
    expect(s.status().lastPost?.postId).toBe(due.postId);
  });

  it('a peer on an older version that refuses not-delivered is acknowledged as failed', async () => {
    const acks: Array<[string, string]> = [];
    const peerDue: DuePost = {
      postId: 'p9', machineId: 'm_old', machineName: 'Old', kind: 'alert', level: 'warn', critical: false,
      episodeStart: 1, stage: 0, createdAt: 1, free: 30 * GiB, total: 250 * GiB, change24h: null, daysToFloor: null,
      cleared: [], cacheReclaimableBytes: 0, reaperArmed: null, pruneEnabled: false, cleanupNotHelping: false, failures: 0, nextAttemptAt: 0,
    };
    const h = harness({ peers: [{ machineId: 'm_old', status: async () => ({ ok: true as const, body: { duePost: peerDue } as never }), ack: async (id, outcome) => { acks.push([id, outcome]); return outcome !== 'not-delivered'; } }] });
    h.deps.send = async () => 'not-delivered';
    const s = h.make();
    await h.tickAll(s);
    expect(acks.slice(0, 2)).toEqual([['p9', 'not-delivered'], ['p9', 'failed']]);
  });

  it('the holder renders and sends a peer due post, then acknowledges it', async () => {
    const acks: Array<[string, string]> = [];
    const peerDue: DuePost = {
      postId: 'p1', machineId: 'm_laptop', machineName: 'Laptop', kind: 'alert', level: 'escalate', critical: false,
      episodeStart: 1, stage: 0, createdAt: 1, free: 30 * GiB, total: 250 * GiB, change24h: null, daysToFloor: null,
      cleared: [], cacheReclaimableBytes: 0, reaperArmed: null, pruneEnabled: false, cleanupNotHelping: false, failures: 0, nextAttemptAt: 0,
    };
    const peer: PeerHandle = {
      machineId: 'm_laptop',
      status: async () => ({ ok: true, body: { duePost: peerDue } as never }),
      ack: async (id, outcome) => { acks.push([id, outcome]); return true; },
    };
    const h = harness({ peers: [peer] });
    const s = h.make();
    await s.tick();
    expect(h.sent.map((p) => p.machineName)).toEqual(['Laptop']);
    expect(acks).toEqual([['p1', 'posted']]);
  });

  it('a failed send backs off, bumps a critical stage, and reports after 4 failures', async () => {
    const h = harness({ sendFails: true });
    const s = h.make();
    await s.tick();
    h.setFree(40); h.advance(15 * MIN); // below the floor: critical
    await h.tickAll(s);
    const due = s.status().duePost!;
    expect(due.critical).toBe(true);
    expect(due.failures).toBe(1);
    expect(due.stage).toBe(1);
    for (const wait of [15, 30, 60]) { h.advance(wait * MIN + 1); await s.tick(); }
    expect(h.degrades).toContain('DiskSteward.post');
  });

  it('a statfs failure posts nothing and is reported once', async () => {
    const h = harness();
    h.deps.statfs = () => null;
    const s = h.make();
    await s.tick(); await s.tick();
    expect(h.degrades.filter((d) => d === 'DiskSteward.measure')).toHaveLength(1);
    expect(h.sent).toEqual([]);
    expect(s.status().measured).toBe(false);
  });

  it('measures the whole disk by owner at most once a day and carries it in the post and the status', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.wholeDiskAsks).toEqual([true]);
    expect(h.sent[0].wholeDisk?.owners[0]).toMatchObject({ owner: '~/Projects', bytes: 100 * GiB });
    expect(s.status().wholeDisk?.usedBytes).toBe(TOTAL - 120 * GiB);
    // Later runs inside the day (the 6 h folder sizes) do not walk the whole disk again.
    for (let i = 0; i < 4 * 23; i++) { h.advance(15 * MIN); await h.tickAll(s); }
    expect(h.wholeDiskAsks.filter(Boolean)).toHaveLength(1);
    // Past a day, the next run walks it again. Here the rounds run at 0 h and 6 h, then
    // at 54 h: the 9 GiB plan is under 1% of the disk, so the rounds backed off (§3.5).
    for (let i = 0; i < 4 * 33; i++) { h.advance(15 * MIN); await h.tickAll(s); }
    expect(h.wholeDiskAsks.filter(Boolean)).toHaveLength(2);
    // It survives a restart.
    expect(h.make().status().wholeDisk?.owners[0].owner).toBe('~/Projects');
  });
});

describe('weak cleanups never turn the next one into a dry run', () => {
  /** The Studio on 21 December: three weak cleanups counted, the shortage still open. */
  async function afterThreeWeakRuns() {
    const h = harness({ prune: true });
    h.setFree(80);
    await h.tickAll(h.make());
    const state = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    fs.writeFileSync(h.deps.stateFile, JSON.stringify({ ...state, breaker: 3, criticalRetryUsed: true }));
    return h; // runs[0] is the setup run; the harness numbers runs by the array length
  }

  it('cleans for real again after a try that met a running npm', async () => {
    const h = await afterThreeWeakRuns();
    const start = h.deps.runner.start;
    h.deps.runner.start = (req) => {
      const run = start(req)!;
      return { ...run, done: run.done.then((r) => ({ ...r!, bytesFreed: 0,
        categories: [{ category: 'npm-cache', plannedBytes: 2 * GiB, plannedItems: 1, removedItems: 0, bytesFreed: 0, skipped: 'npm-busy' }] })) };
    };
    h.advance(49 * 60 * MIN);
    await h.tickAll(h.make());
    h.deps.runner.start = start; // npm is idle again
    h.advance(49 * 60 * MIN);
    const s = h.make();
    await h.tickAll(s);
    expect(h.runs.slice(1)).toEqual([{ trigger: 'auto', dryRun: false }, { trigger: 'auto', dryRun: false }]);
    expect(s.status().prune.lastRun?.bytesFreed).toBe(9 * GiB);
  });

  it('still says in the notice that cleaning does not help', async () => {
    const h = await afterThreeWeakRuns();
    h.setFree(40); // worse than told
    h.advance(49 * 60 * MIN);
    await h.tickAll(h.make());
    expect(h.sent.at(-1)?.cleanupNotHelping).toBe(true);
  });

  it('stays dry when cleanup is switched off or set to dry runs', async () => {
    const h = await afterThreeWeakRuns();
    for (const mode of ['disabled', 'dry']) {
      h.deps.pruneEnabled = () => mode !== 'disabled';
      h.deps.pruneDryRun = () => mode === 'dry';
      h.advance(49 * 60 * MIN);
      await h.tickAll(h.make());
    }
    expect(h.runs.length).toBeGreaterThan(1);
    expect(h.runs.slice(1).filter((r) => !r.dryRun)).toEqual([]);
  });
});

describe('cleanup through the runner and child', () => {
  it('keeps the saved folder total when only the whole disk is due and the agent walk times out', async () => {
    const h = harness();
    await h.make().tick();
    const state = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    state.sizes = { at: h.deps.now() - 80 * MIN, partial: false, folders: [{ name: 'a', bytes: 5e9 }, { name: 'b', bytes: 3e9 }] };
    fs.writeFileSync(h.deps.stateFile, JSON.stringify(state));
    const start = vi.spyOn(h.deps.runner, 'start');
    await h.make().cycle({ firstCritical: false, prevLevel: 'ok' });
    const req = start.mock.calls[0][0];
    expect(req.measure).toBe(false);
    const home = path.join(dir, 'test');
    fs.mkdirSync(home);
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'registry.json'), JSON.stringify({ entries: [{ name: 'test', path: home }] }));
    let argv: string[] = [];
    const runner = new PruneRunner({
      stateDir: dir, agent: 'test', agentHome: home, mainScript: 'child', nodePath: 'node',
      npmCacheMaxGiB: () => 5, auditPath: path.join(dir, 'audit'),
    }, {
      spawnChild(args) { argv = args; return { pid: undefined }; },
      groupAlive: () => false, groupCommands: () => [], findGroupByArg: () => null,
      killGroup: () => {}, readFile: () => null, writeFile: () => true,
      now: Date.now, setTimer: () => ({ cancel() {} }),
    });
    runner.start(req);
    const result = await runPruneChild({ ...parseArgs(argv)!.input, cachesOnly: true, dryRun: true }, {
      ...realPruneSeams(), home: dir, processes: async () => [], run: async () => ({ stdout: path.join(dir, '.npm') }),
      sizeAtLeast: async p => p === home ? null : { bytes: 1, complete: true },
    });
    expect(result.wholeDisk?.owners[0]).toMatchObject({ owner: 'test', bytes: 8e9 });
  });

  for (const mode of ['idle', 'busy', 'locked']) {
    it('preserves the npm safeguards when ' + mode, async () => {
      const cache = path.join(dir, '.npm');
      fs.mkdirSync(path.join(cache, '_cacache'), { recursive: true });
      let argv: string[] = [];
      const runner = new PruneRunner({
        stateDir: dir, agent: 'test', agentHome: dir, mainScript: 'child', nodePath: 'node',
        npmCacheMaxGiB: () => 5, auditPath: path.join(dir, 'audit'),
      }, {
        spawnChild(args) { argv = args; return { pid: undefined }; },
        groupAlive: () => false, groupCommands: () => [], findGroupByArg: () => null,
        killGroup: () => {}, readFile: () => null, writeFile: () => true,
        now: Date.now, setTimer: () => ({ cancel() {} }),
      });
      runner.start({ trigger: 'auto', dryRun: false, measure: false });
      const { input } = parseArgs(argv)!;
      const calls: string[][] = [];
      if (mode === 'locked') {
        const lock = path.join(dir, '.instar', 'disk-steward');
        fs.mkdirSync(lock, { recursive: true });
        fs.writeFileSync(path.join(lock, 'caches.lock'), JSON.stringify({ pid: process.pid }));
      }
      const result = await runPruneChild(input, {
        ...realPruneSeams(), home: dir, platform: 'darwin',
        processes: async () => mode === 'busy' ? [{ command: 'npm ci', elapsedSec: 1 }] : [],
        sizeOf: async () => 7 * GiB,
        run: async (cmd, args) => { calls.push([cmd, ...args]); return { stdout: cache }; },
        remove: async () => { throw new Error('unexpected removal'); },
      });
      expect(result.categories.map(c => c.category)).toEqual(
        ['npm-cache', 'derived-data', 'context-archive', 'update-leftovers']);
      expect(calls.filter(c => c[1] === 'cache')).toHaveLength(mode === 'busy' || mode === 'locked' ? 0 : 1);
      if (mode === 'busy') expect(result.categories[0].skipped).toBe('npm-busy');
      if (mode === 'locked') expect(result.categories[0].skipped).toBe('another-agent-running');
    });
  }
});
