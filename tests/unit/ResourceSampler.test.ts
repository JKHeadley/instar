import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { ResourceLedger } from '../../src/monitoring/ResourceLedger.js';
import { ResourceSampler } from '../../src/monitoring/ResourceSampler.js';

/** A real (in-memory) ledger so we exercise the actual write path, plus fully
 *  injected OS seams so the test is deterministic and never forks `ps`. */
function harness(opts: {
  totalMemoryFn?: () => number;
  requestMemoryRestart?: () => Promise<true | string>;
  cpuSamples?: NodeJS.CpuUsage[];
  memSamples?: NodeJS.MemoryUsage[];
  nows?: number[];
  sessionPids?: () => Array<{ id: string; pid: number }>;
  samplePidsFn?: (pids: number[]) => Promise<Map<number, { cpuPercent: number; rssBytes: number }>>;
  intervalMs?: number;
  idleIntervalMs?: number;
}) {
  const ledger = new ResourceLedger({ dbPath: ':memory:' });
  let cpuIdx = 0;
  let memIdx = 0;
  let nowIdx = 0;
  const cpuDefaults: NodeJS.CpuUsage = { user: 0, system: 0 };
  const memDefaults = { rss: 50 * 1024 * 1024, heapUsed: 20 * 1024 * 1024, heapTotal: 0, external: 0, arrayBuffers: 0 } as NodeJS.MemoryUsage;
  const sampler = new ResourceSampler({
    ledger,
    totalMemoryFn: opts.totalMemoryFn,
    requestMemoryRestart: opts.requestMemoryRestart,
    getSessionPids: opts.sessionPids ?? (() => []),
    intervalMs: opts.intervalMs ?? 60_000,
    idleIntervalMs: opts.idleIntervalMs ?? 300_000,
    cpuUsageFn: () => opts.cpuSamples ? (opts.cpuSamples[Math.min(cpuIdx++, opts.cpuSamples.length - 1)]) : cpuDefaults,
    memoryUsageFn: () => opts.memSamples ? (opts.memSamples[Math.min(memIdx++, opts.memSamples.length - 1)]) : memDefaults,
    now: () => opts.nows ? (opts.nows[Math.min(nowIdx++, opts.nows.length - 1)]) : Date.now(),
    samplePidsFn: opts.samplePidsFn ?? (async () => new Map()),
  });
  return { ledger, sampler };
}

describe('ResourceSampler — CPU/memory sampling (Phase B)', () => {
  let ledger: ResourceLedger | null = null;
  let sampler: ResourceSampler | null = null;
  afterEach(() => { sampler?.stop(); ledger?.close(); ledger = null; sampler = null; });

  it('opens one quiet server finding after two readings and closes only on measured recovery', async () => {
    const limit = 8 * 1024 ** 3;
    const reporter = DegradationReporter.getInstance();
    const events = () => reporter.getEvents().filter(e => e.feature === 'ResourceSampler.serverMemory');
    const h = harness({
      totalMemoryFn: () => 48 * 1024 ** 3,
      memSamples: [limit, limit + 1, 0, limit + 1, limit + 2, limit + 3, 0, limit]
        .map((rss, heapUsed) => ({ rss, heapUsed, heapTotal: 16, external: 0, arrayBuffers: 0 })),
      nows: [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000],
    });
    ledger = h.ledger; sampler = h.sampler;
    try {
      for (let i = 0; i < 4; i++) await sampler.tick();
      expect(events()).toHaveLength(0);
      await sampler.tick();
      expect(events()).toHaveLength(1);
      expect(events()[0]).toMatchObject({ internalOnly: true, alerted: false, reported: true });
      expect(events()[0].reason).toContain(new Date(4000).toISOString());
      expect(events()[0].reason).toContain('heap grew');
      await sampler.tick();
      await sampler.tick();
      expect(events()).toHaveLength(1);
      expect(events()[0].resolvedAt).toBeUndefined();
      await sampler.tick();
      expect(events()[0].resolvedAt).toBeTruthy();
    } finally { DegradationReporter.resetForTesting(); }
  });

  it('keeps feedback empty and closes the original disk finding on the first good reading after boot', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-finding-'));
    const config = { stateDir, agentName: 'Glider', instarVersion: '0.0.0' };
    const boot = () => {
      DegradationReporter.resetForTesting();
      const reporter = DegradationReporter.getInstance();
      reporter.configure(config);
      return reporter;
    };
    const totalMemoryFn = () => 48 * 1024 ** 3;
    const high = { rss: 9 * 1024 ** 3, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    let feedback = 0;
    try {
      const reporter = boot();
      reporter.connectDownstream({ feedbackSubmitter: async () => { feedback++; } });
      const first = harness({ totalMemoryFn, memSamples: [high] });
      ledger = first.ledger; sampler = first.sampler;
      await sampler.tick();
      await sampler.tick();
      expect(feedback).toBe(0);
      const opened = reporter.getEvents().find(event => event.feature === 'ResourceSampler.serverMemory');
      expect(opened).toBeDefined();
      ledger.close();
      ledger = null;
      const next = boot();
      const second = harness({ totalMemoryFn });
      ledger = second.ledger; sampler = second.sampler;
      await sampler.tick();
      const rows = next.getEvents().filter(event => event.feature === 'ResourceSampler.serverMemory');
      expect(rows).toHaveLength(1);
      expect(rows[0].timestamp).toBe(opened!.timestamp);
      expect(rows[0].resolvedAt).toBeTruthy();
      expect(boot().openInternalEvent('ResourceSampler.serverMemory')).toBeUndefined();
    } finally {
      DegradationReporter.resetForTesting();
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ResourceSampler.test.ts' });
    }
  });

  it('resets nine high readings on equality or a missing sample and retries a held cap only while high', async () => {
    const cap = 12 * 1024 ** 3;
    const high = Array<number>(9).fill(cap + 1);
    let requests = 0;
    const h = harness({
      totalMemoryFn: () => 48 * 1024 ** 3,
      memSamples: [...high, cap, ...high, 0, ...high, cap + 1, cap, ...high, cap + 1, cap + 1]
        .map(rss => ({ rss, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 })),
      requestMemoryRestart: async () => ++requests === 3 ? true as const : 'verification',
    });
    ledger = h.ledger; sampler = h.sampler;
    try {
      for (let i = 0; i < 29; i++) await sampler.tick();
      expect(requests).toBe(0);
      await sampler.tick();
      expect(requests).toBe(1);
      const restarts = () => DegradationReporter.getInstance().getEvents()
        .filter(event => event.feature === 'ResourceSampler.memoryRestart');
      expect(restarts()).toHaveLength(1);
      expect(restarts()[0].reason).toContain('restart held by verification');
      for (let i = 0; i < 10; i++) await sampler.tick();
      expect(requests).toBe(1);
      await sampler.tick();
      await sampler.tick();
      expect(requests).toBe(3);
      expect(restarts()).toHaveLength(2);
      expect(restarts()[0].resolvedAt).toBeTruthy();
      expect(restarts()[1].reason).toContain('restart asked for');
      expect(restarts()[1]).toMatchObject({ reported: true, internalOnly: true });
    } finally { DegradationReporter.resetForTesting(); }
  });

  it('closes the stored finding after newer events pushed it out of memory', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-finding-'));
    const totalMemoryFn = () => 48 * 1024 ** 3;
    const high = { rss: 9 * 1024 ** 3, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    const low = { rss: 50 * 1024 * 1024, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    try {
      DegradationReporter.resetForTesting();
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir, agentName: 'Glider', instarVersion: '0.0.0' });
      const h = harness({ totalMemoryFn, memSamples: [high, high, low] });
      ledger = h.ledger; sampler = h.sampler;
      await sampler.tick();
      await sampler.tick();
      for (let i = 0; i < 500; i++) {
        reporter.noteInMemory({
          feature: 'SyntheticFiller.event',
          primary: 'Primary path',
          fallback: 'Fallback path',
          reason: `Synthetic filler ${i}`,
          impact: 'None',
        });
      }
      expect(reporter.getEvents().filter(e => e.feature === 'ResourceSampler.serverMemory')).toHaveLength(0);
      await sampler.tick();
      const stored = JSON.parse(
        fs.readFileSync(path.join(stateDir, 'degradations.json'), 'utf-8'),
      ) as Array<{ feature: string; resolvedAt?: string }>;
      const row = stored.find(e => e.feature === 'ResourceSampler.serverMemory');
      expect(row).toBeDefined();
      expect(row?.resolvedAt).toBeTruthy();
    } finally {
      DegradationReporter.resetForTesting();
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ResourceSampler.test.ts' });
    }
  });

  it('reports a later rise after the stored finding was lost', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-finding-'));
    const totalMemoryFn = () => 48 * 1024 ** 3;
    const high = { rss: 9 * 1024 ** 3, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    const low = { rss: 50 * 1024 * 1024, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    try {
      DegradationReporter.resetForTesting();
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir, agentName: 'Glider', instarVersion: '0.0.0' });
      const h = harness({ totalMemoryFn, memSamples: [high, high, low, high, high] });
      ledger = h.ledger; sampler = h.sampler;
      await sampler.tick();
      await sampler.tick();
      for (let i = 0; i < 500; i++) {
        reporter.noteInMemory({
          feature: 'SyntheticFiller.event',
          primary: 'Primary path',
          fallback: 'Fallback path',
          reason: `Synthetic filler ${i}`,
          impact: 'None',
        });
      }
      expect(reporter.getEvents().filter(e => e.feature === 'ResourceSampler.serverMemory')).toHaveLength(0);
      const file = path.join(stateDir, 'degradations.json');
      const stored = JSON.parse(fs.readFileSync(file, 'utf-8')) as Array<{ feature: string }>;
      fs.writeFileSync(
        file,
        JSON.stringify(stored.filter(e => e.feature !== 'ResourceSampler.serverMemory'), null, 2),
      );
      await sampler.tick();
      await sampler.tick();
      await sampler.tick();
      const open = reporter
        .getEvents()
        .filter(e => e.feature === 'ResourceSampler.serverMemory' && !e.resolvedAt);
      expect(open).toHaveLength(1);
    } finally {
      DegradationReporter.resetForTesting();
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ResourceSampler.test.ts' });
    }
  });

  it('closes the stored restart finding after newer events pushed it out of memory', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-finding-'));
    const totalMemoryFn = () => 48 * 1024 ** 3;
    const high = { rss: 13 * 1024 ** 3, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    const low = { rss: 50 * 1024 * 1024, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    try {
      DegradationReporter.resetForTesting();
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir, agentName: 'Glider', instarVersion: '0.0.0' });
      const h = harness({
        totalMemoryFn,
        requestMemoryRestart: async () => 'verification',
        memSamples: [...Array<NodeJS.MemoryUsage>(10).fill(high), low],
      });
      ledger = h.ledger; sampler = h.sampler;
      for (let i = 0; i < 10; i++) await sampler.tick();
      for (let i = 0; i < 500; i++) {
        reporter.noteInMemory({
          feature: 'SyntheticFiller.event',
          primary: 'Primary path',
          fallback: 'Fallback path',
          reason: `Synthetic filler ${i}`,
          impact: 'None',
        });
      }
      expect(reporter.getEvents().filter(e => e.feature === 'ResourceSampler.memoryRestart')).toHaveLength(0);
      await sampler.tick();
      const stored = JSON.parse(
        fs.readFileSync(path.join(stateDir, 'degradations.json'), 'utf-8'),
      ) as Array<{ feature: string; resolvedAt?: string }>;
      const row = stored.find(e => e.feature === 'ResourceSampler.memoryRestart');
      expect(row).toBeDefined();
      expect(row?.resolvedAt).toBeTruthy();
    } finally {
      DegradationReporter.resetForTesting();
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ResourceSampler.test.ts' });
    }
  });

  it('reports a continuing hold again after the stored restart finding was lost', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-finding-'));
    const totalMemoryFn = () => 48 * 1024 ** 3;
    const high = { rss: 13 * 1024 ** 3, heapUsed: 1, heapTotal: 16, external: 0, arrayBuffers: 0 };
    try {
      DegradationReporter.resetForTesting();
      const reporter = DegradationReporter.getInstance();
      reporter.configure({ stateDir, agentName: 'Glider', instarVersion: '0.0.0' });
      const h = harness({
        totalMemoryFn,
        requestMemoryRestart: async () => 'verification',
        memSamples: [high],
      });
      ledger = h.ledger; sampler = h.sampler;
      for (let i = 0; i < 10; i++) await sampler.tick();
      for (let i = 0; i < 500; i++) {
        reporter.noteInMemory({
          feature: 'SyntheticFiller.event',
          primary: 'Primary path',
          fallback: 'Fallback path',
          reason: `Synthetic filler ${i}`,
          impact: 'None',
        });
      }
      expect(reporter.getEvents().filter(e => e.feature === 'ResourceSampler.memoryRestart')).toHaveLength(0);
      const file = path.join(stateDir, 'degradations.json');
      const stored = JSON.parse(fs.readFileSync(file, 'utf-8')) as Array<{ feature: string }>;
      fs.writeFileSync(
        file,
        JSON.stringify(stored.filter(e => e.feature !== 'ResourceSampler.memoryRestart'), null, 2),
      );
      await sampler.tick();
      const open = reporter
        .getEvents()
        .filter(e => e.feature === 'ResourceSampler.memoryRestart' && !e.resolvedAt);
      expect(open).toHaveLength(1);
      expect(open[0].reason).toContain('restart held by verification');
    } finally {
      DegradationReporter.resetForTesting();
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ResourceSampler.test.ts' });
    }
  });

  it('computes own-process CPU% from the cpuUsage delta over wall time', async () => {
    // start() primes baseline at now=1000 with cpu=0. The first tick is at
    // now=2000 (1s wall) consuming 500_000µs CPU → 50% of one core.
    const h = harness({
      cpuSamples: [
        { user: 0, system: 0 },           // start() baseline
        { user: 300_000, system: 200_000 }, // tick: +500_000µs over 1000ms wall
      ],
      nows: [1000, 2000, 2000, 2000],
    });
    ledger = h.ledger; sampler = h.sampler;
    sampler.start();        // primes baseline (cpu#0 @ now#0=1000)
    await sampler.tick();   // tick uses cpu#1 @ now#1=2000
    const srv = ledger.summary(0).find(r => r.source === 'agent-server')!;
    // 500_000µs / (1000ms*1000) * 100 = 50%
    expect(srv.currentCpuPercent).toBe(50);
  });

  it('returns 0% own CPU on the first tick when no baseline exists yet', async () => {
    const h = harness({
      cpuSamples: [{ user: 999, system: 999 }],
      nows: [5000, 5000],
    });
    ledger = h.ledger; sampler = h.sampler;
    // Call tick() WITHOUT start() → no primed baseline → 0%.
    await sampler.tick();
    const srv = ledger.summary(0).find(r => r.source === 'agent-server')!;
    expect(srv.currentCpuPercent).toBe(0);
  });

  it('samples session PIDs via the injected pid sampler and records per-session rows', async () => {
    const h = harness({
      sessionPids: () => [{ id: 'sess-a', pid: 111 }, { id: 'sess-b', pid: 222 }],
      samplePidsFn: async (pids) => {
        expect(pids.sort()).toEqual([111, 222]); // batched in one call
        return new Map([
          [111, { cpuPercent: 15, rssBytes: 100 * 1024 * 1024 }],
          [222, { cpuPercent: 25, rssBytes: 200 * 1024 * 1024 }],
        ]);
      },
      nows: [0, 0, 0, 0],
    });
    ledger = h.ledger; sampler = h.sampler;
    sampler.start();
    await sampler.tick();
    const rows = ledger.summary(0);
    expect(rows.find(r => r.source === 'session:sess-a')!.currentCpuPercent).toBe(15);
    expect(rows.find(r => r.source === 'session:sess-b')!.currentCpuPercent).toBe(25);
  });

  it('computes an aggregate = server + all sampled sessions', async () => {
    const h = harness({
      cpuSamples: [{ user: 0, system: 0 }, { user: 100_000, system: 0 }], // 10% over 1s
      nows: [0, 1000, 1000, 1000, 1000],
      sessionPids: () => [{ id: 's1', pid: 7 }],
      samplePidsFn: async () => new Map([[7, { cpuPercent: 40, rssBytes: 10 }]]),
    });
    ledger = h.ledger; sampler = h.sampler;
    sampler.start();
    await sampler.tick();
    const agg = ledger.summary(0).find(r => r.source === 'aggregate')!;
    // server 10% + session 40% = 50%
    expect(agg.currentCpuPercent).toBe(50);
  });

  it('tolerates a dead PID — absent from the ps map → that session is skipped, not crashed', async () => {
    const h = harness({
      sessionPids: () => [{ id: 'alive', pid: 1 }, { id: 'dead', pid: 999999 }],
      samplePidsFn: async () => new Map([[1, { cpuPercent: 5, rssBytes: 10 }]]), // 999999 absent
      nows: [0, 0, 0, 0],
    });
    ledger = h.ledger; sampler = h.sampler;
    sampler.start();
    await sampler.tick();
    const rows = ledger.summary(0);
    expect(rows.find(r => r.source === 'session:alive')).toBeTruthy();
    expect(rows.find(r => r.source === 'session:dead')).toBeUndefined(); // dead pid skipped
  });

  it('is fail-open — a throwing pid sampler never crashes the tick', async () => {
    const h = harness({
      sessionPids: () => [{ id: 's', pid: 5 }],
      samplePidsFn: async () => { throw new Error('ps blew up'); },
      nows: [0, 0, 0, 0],
    });
    ledger = h.ledger; sampler = h.sampler;
    sampler.start();
    await expect(sampler.tick()).resolves.toBeUndefined();
    // server + aggregate still recorded even though session sampling failed
    expect(ledger.summary(0).find(r => r.source === 'agent-server')).toBeTruthy();
  });

  it('is fail-open — a throwing getSessionPids never crashes the tick', async () => {
    const h = harness({
      sessionPids: () => { throw new Error('session enum blew up'); },
      nows: [0, 0, 0, 0],
    });
    ledger = h.ledger; sampler = h.sampler;
    sampler.start();
    await expect(sampler.tick()).resolves.toBeUndefined();
    expect(ledger.summary(0).find(r => r.source === 'agent-server')).toBeTruthy();
  });

  it('prunes beyond the retention window each tick', async () => {
    const h = harness({ nows: [0, 10_000_000, 10_000_000, 10_000_000] });
    ledger = h.ledger; sampler = h.sampler;
    // Seed an ancient sample directly.
    ledger.record({ ts: 0, source: 'aggregate', pid: 0, cpuPercent: 1, rssBytes: 1 });
    // retentionMs default is 7d; with now=10_000_000 (~2.8h) the seed at ts=0 is
    // NOT older than now-7d (negative), so use an explicit small retention.
    const ledger2 = new ResourceLedger({ dbPath: ':memory:' });
    ledger.close();
    ledger = ledger2;
    sampler.stop();
    sampler = new ResourceSampler({
      ledger: ledger2,
      getSessionPids: () => [],
      retentionMs: 1000, // 1s retention
      now: () => 10_000, // current
      memoryUsageFn: () => ({ rss: 1, heapUsed: 1, heapTotal: 0, external: 0, arrayBuffers: 0 } as NodeJS.MemoryUsage),
      cpuUsageFn: () => ({ user: 0, system: 0 }),
    });
    ledger2.record({ ts: 100, source: 'aggregate', pid: 0, cpuPercent: 1, rssBytes: 1 }); // ancient (< 10_000-1000)
    sampler.start();
    await sampler.tick();
    // The ancient ts=100 row is pruned; only this tick's fresh rows (ts=10_000) remain.
    expect(ledger2.recentSamples({ sinceMs: 0 }).every(r => r.ts >= 9000)).toBe(true);
  });
});
