/** DiskSteward heal-then-notify cycle, cadence and holder delivery (spec docs/specs/disk-steward.md §3.4–§3.5). */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DiskSteward, type DiskStewardDeps, type DuePost, type PeerHandle } from '../../src/monitoring/DiskSteward.js';
import { PruneRunner } from '../../src/monitoring/diskSteward/pruneRunner.js';
import { realPruneSeams } from '../../src/monitoring/diskSteward/pruneCategories.js';
import { parseArgs, runPruneChild, type PruneChildResult } from '../../src/monitoring/diskStewardMain.js';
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
    advance: (ms: number) => { now += ms; },
    async tickAll(s: DiskSteward) { await s.tick(); await s.settle(); await s.tick(); },
  };
}

describe('DiskSteward', () => {
  it('is quiet on a healthy disk', async () => {
    const h = harness();
    const s = h.make();
    await h.tickAll(s);
    expect(h.sent).toEqual([]);
    expect(h.runs).toEqual([]);
    expect(s.status().level).toBe('ok');
  });

  it('below the warn line with cleanup off: plans (dry run), then posts once, naming the machine', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.runs).toEqual([{ trigger: 'auto', dryRun: true }]);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ machineName: 'Mac Studio', level: 'warn', kind: 'alert', cacheReclaimableBytes: 9 * GiB });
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

  it('still low after the cleanup: posts what was cleared', async () => {
    const h = harness({ prune: true, freeAfterPrune: 125 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].cleared).toEqual([{ category: 'npm-cache', bytes: 9 * GiB }]);
  });

  it('repeats a warn after 24 h, and posts once when it recovers', async () => {
    const h = harness();
    const s = h.make();
    await s.tick();
    h.setFree(120); h.advance(15 * MIN);
    await h.tickAll(s);
    h.advance(24 * 60 * MIN);
    await h.tickAll(s);
    expect(h.sent).toHaveLength(2);
    h.setFree(200);
    h.advance(15 * MIN); await h.tickAll(s);
    h.advance(15 * MIN); await h.tickAll(s);
    h.advance(15 * MIN); await h.tickAll(s);
    expect(h.sent.at(-1)!.kind).toBe('recovery');
    expect(s.status().level).toBe('ok');
  });

  it('critical with nothing to clear: repeats back off to once a day, and a 2% drop posts again at once (2026-11-12)', async () => {
    const h = harness({ prune: true, freeAfterPrune: 30 * GiB });
    const s = h.make();
    await s.tick();
    h.setFree(30); h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.sent.filter((p) => p.kind === 'alert')).toHaveLength(1);
    expect(h.sent[0].critical).toBe(true);
    // Four days with the disk steady: the old fixed 2 h repeat posted 48 times.
    for (let i = 0; i < 4 * 96; i++) { h.advance(15 * MIN); await h.tickAll(s); }
    const steady = h.sent.filter((p) => p.kind === 'alert').length;
    expect(steady).toBeLessThanOrEqual(9);
    expect(steady).toBeGreaterThanOrEqual(4);
    const times = h.sent.slice(-2).map((p) => p.createdAt);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(23 * 60 * MIN);
    // Free space falls by 2% of the disk: the next post comes at the base 2 h.
    h.setFree(10);
    const before = h.sent.length;
    for (let i = 0; i < 9; i++) { h.advance(15 * MIN); await h.tickAll(s); }
    expect(h.sent.length).toBeGreaterThan(before);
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
    // Past a day, the next run walks it again. Here the warn posts at 0 h and 6 h, then
    // repeats at 54 h: the 9 GiB plan is under 1% of the disk, so the repeat backed off (§3.5).
    for (let i = 0; i < 4 * 33; i++) { h.advance(15 * MIN); await h.tickAll(s); }
    expect(h.wholeDiskAsks.filter(Boolean)).toHaveLength(2);
    // It survives a restart.
    expect(h.make().status().wholeDisk?.owners[0].owner).toBe('~/Projects');
  });
});

describe('one critical cleanup while automatic pruning is paused', () => {
  async function paused(critical: boolean) {
    const h = harness({ prune: true });
    const original = h.deps.runner.start;
    h.deps.runner.start = req => {
      expect(req.npmCacheOnly).toBe(false);
      return original(req);
    };
    h.setFree(critical ? 35 : 80);
    await h.tickAll(h.make());
    h.deps.runner.start = original;
    const state = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    state.breaker = 3;
    delete state.criticalRetryUsed; // The installed version predates this field.
    fs.writeFileSync(h.deps.stateFile, JSON.stringify(state));
    // Retain the setup run because the harness uses the array length to assign unique run IDs.
    return h;
  }

  it('keeps a warning paused, then permits one real attempt on first critical even within the interval', async () => {
    const h = await paused(false);
    const start = h.deps.runner.start;
    h.deps.runner.start = req => {
      expect(req.npmCacheOnly).toBe(!req.dryRun);
      return start(req);
    };
    const s = h.make();
    h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.runs.slice(1)).toEqual([]);
    h.setFree(35);
    h.advance(15 * MIN);
    await h.tickAll(s);
    expect(h.runs.slice(1)).toEqual([{ trigger: 'auto', dryRun: false }]);
    expect(s.status().prune.breaker).toBe(4);
    h.advance(25 * 60 * MIN);
    await h.tickAll(h.make());
    expect(h.runs.slice(1).filter(r => !r.dryRun)).toHaveLength(1);
  });

  it('covers a persisted critical episode once, even across restarts, and rearms only on recovery', async () => {
    const h = await paused(true);
    const start = h.deps.runner.start;
    h.deps.runner.start = req => {
      if (!req.dryRun) {
        expect(req.npmCacheOnly).toBe(true);
        expect(req.measure || req.wholeDisk).toBe(false);
        expect(JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8')).criticalRetryUsed).toBe(true);
      }
      return start(req);
    };
    for (let i = 0; i < 3; i++) {
      h.advance(25 * 60 * MIN);
      await h.tickAll(h.make());
    }
    expect(h.runs.slice(1).filter(r => !r.dryRun)).toHaveLength(1);
    expect(h.make().status().prune.breaker).toBe(4);
    h.setFree(220);
    h.advance(25 * 60 * MIN);
    await h.tickAll(h.make());
    const saved = JSON.parse(fs.readFileSync(h.deps.stateFile, 'utf8'));
    expect(saved.criticalRetryUsed).toBe(false);
    expect(saved.breaker).toBe(0);
  });

  it('respects disabled and dry-only settings and returns the reservation if the runner declines', async () => {
    const h = await paused(true);
    const start = h.deps.runner.start;
    for (const mode of ['disabled', 'dry', 'busy', 'enabled']) {
      h.deps.pruneEnabled = () => mode !== 'disabled';
      h.deps.pruneDryRun = () => mode === 'dry';
      h.deps.runner.start = mode === 'busy' ? () => null : start;
      h.advance(25 * 60 * MIN);
      await h.tickAll(h.make());
      expect(h.runs.slice(1).filter(r => !r.dryRun)).toHaveLength(mode === 'enabled' ? 1 : 0);
    }
  });

  it('leaves cleanup paused when it cannot persist the reservation', async () => {
    const h = await paused(true);
    const s = h.make();
    h.deps.stateFile = path.join(h.deps.stateFile, 'cannot-write-under-a-file');
    h.advance(25 * 60 * MIN);
    await h.tickAll(s);
    expect(h.runs.slice(1)).toEqual([]);
    expect(h.logs.some(r => r.event === 'state-write-failed')).toBe(true);
    expect(s.status().prune.breaker).toBe(3);
  });
});

describe('critical retry scope through the runner and child', () => {
  for (const mode of ['idle', 'busy', 'locked', 'ordinary']) {
    it('limits only the extra attempt and preserves the npm safeguards when ' + mode, async () => {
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
      const restricted = mode !== 'ordinary';
      runner.start({ trigger: 'auto', dryRun: false, npmCacheOnly: restricted, measure: false });
      const { input } = parseArgs(argv)!;
      expect(input.npmCacheOnly).toBe(restricted);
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
      expect(result.categories.map(c => c.category)).toEqual(restricted ? ['npm-cache'] :
        ['npm-cache', 'derived-data', 'context-archive', 'update-leftovers']);
      expect(calls.filter(c => c[1] === 'cache')).toHaveLength(mode === 'busy' || mode === 'locked' ? 0 : 1);
      if (mode === 'busy') expect(result.categories[0].skipped).toBe('npm-busy');
      if (mode === 'locked') expect(result.categories[0].skipped).toBe('another-agent-running');
    });
  }
});
