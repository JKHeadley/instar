/**
 * DriftProfiler — after an event-loop drift, one bounded async_hooks window names the
 * callbacks that held the loop (no CPU profiler: SIGPROF sampling crashed the live server).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import {
  DriftProfiler, DRIFT_PROFILES_FILE, shortenStack, serializeBounded, wireDriftProfiler,
  type SlowCallbackWindow, type DriftProfileSummary,
} from '../../src/monitoring/DriftProfiler.js';
import type { SlowCallback } from '../../src/monitoring/BootSlowCallbackAttributor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function fakeWindow(reports: SlowCallback[], opts: { throwOnStart?: boolean } = {}) {
  const calls = { started: 0, stopped: 0, options: [] as unknown[] };
  const factory = (o: unknown): SlowCallbackWindow => {
    calls.options.push(o);
    return {
      start: () => { calls.started += 1; if (opts.throwOnStart) throw new Error('hook unavailable'); },
      stop: () => { calls.stopped += 1; return reports; },
    };
  };
  return { factory, calls };
}

const SAMPLE: SlowCallback[] = [
  { type: 'Timeout', ms: 4200, atMs: 1500, hops: 0, scheduledAt: 'at SessionMonitor.poll (/Users/x/echo/.instar/shadow-install/node_modules/instar/dist/monitoring/SessionMonitor.js:242:9)\n    at listOnTimeout (node:internal/timers:581:17)' },
  { type: 'PROMISE', ms: 1300, atMs: 9000, hops: -1, scheduledAt: null },
];

describe('DriftProfiler', () => {
  let dir: string;
  let now: number;
  let evidence: Array<{ kind: string; reason: string }>;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-profiler-')); now = 1_000_000; evidence = []; });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/DriftProfiler.test.ts' }); });

  const make = (factory: (o: unknown) => SlowCallbackWindow, extra: Record<string, unknown> = {}) => new DriftProfiler({
    projectDir: dir, windowFactory: factory as never, sleep: async () => {}, now: () => now,
    warn: () => {}, recordEvidence: (kind, reason) => { evidence.push({ kind, reason }); }, ...extra,
  });
  const lines = () => fs.readFileSync(path.join(dir, DRIFT_PROFILES_FILE), 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as DriftProfileSummary);

  it('opens a window only at or above the drift threshold', async () => {
    const w = fakeWindow(SAMPLE);
    const p = make(w.factory);
    expect(p.onDrift(4.9)).toBeNull();
    expect(p.onDrift(Number.NaN)).toBeNull();
    await p.onDrift(5);
    expect(w.calls.started).toBe(1);
  });

  it('runs one window at a time and respects the cooldown from the start of the last window', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const w = fakeWindow(SAMPLE);
    const p = make(w.factory, { sleep: () => gate });
    const first = p.onDrift(10);
    expect(first).not.toBeNull();
    expect(p.onDrift(30)).toBeNull(); // one at a time
    release(); await first;
    now += 599_000;
    expect(p.onDrift(30)).toBeNull(); // cooldown
    now += 2_000;
    expect(p.onDrift(30)).not.toBeNull();
  });

  it('disarms the attributor end timer and its own log, and stops the window itself', async () => {
    const w = fakeWindow(SAMPLE);
    await make(w.factory, { windowMs: 60_000, thresholdMs: 1_000, maxReports: 7 }).onDrift(9);
    const o = w.calls.options[0] as { windowMs: number; thresholdMs: number; maxReports: number; setTimer: () => unknown; log: (s: string) => void };
    expect(o).toMatchObject({ windowMs: 60_000, thresholdMs: 1_000, maxReports: 7 });
    expect(o.setTimer()).toEqual({});
    expect(w.calls.stopped).toBe(1);
  });

  it('writes one bounded summary line with shortened paths and no values', async () => {
    const w = fakeWindow(SAMPLE);
    await make(w.factory).onDrift(12);
    const [line] = lines();
    expect(line.driftSeconds).toBe(12);
    expect(line.thresholdMs).toBe(1_000);
    expect(line.slowCallbacks.map((c) => c.type)).toEqual(['Timeout', 'PROMISE']);
    expect(line.slowCallbacks[0].scheduledAt).toContain('monitoring/SessionMonitor.js:242:9');
    expect(line.slowCallbacks[0].scheduledAt).not.toContain('/Users/');
    expect(line.slowCallbacks[1].scheduledAt).toBeNull();
    expect(evidence).toEqual([{ kind: 'fired', reason: 'drift-window-written' }]);
  });

  it('keeps the file to the last maxLines lines', async () => {
    const w = fakeWindow(SAMPLE);
    const p = make(w.factory, { maxLines: 3, cooldownMs: 0 });
    for (let i = 0; i < 5; i++) { now += 1; await p.onDrift(5 + i); }
    expect(lines().map((l) => l.driftSeconds)).toEqual([7, 8, 9]);
  });

  it('a window that fails to start is reported once, stopped, and never reaches the caller', async () => {
    const warned: string[] = [];
    const w = fakeWindow(SAMPLE, { throwOnStart: true });
    const p = make(w.factory, { warn: (m: string) => warned.push(m), cooldownMs: 0 });
    await p.onDrift(9);
    now += 1; await p.onDrift(9);
    expect(warned).toHaveLength(1);
    expect(w.calls.stopped).toBe(2);
    expect(p.getStats().errors).toBe(2);
    expect(fs.existsSync(path.join(dir, DRIFT_PROFILES_FILE))).toBe(false);
  });

  it('a real attributor window names a timer callback that blocked the loop', async () => {
    const p = new DriftProfiler({ projectDir: dir, windowMs: 1_600, thresholdMs: 500, warn: () => {}, recordEvidence: () => {} });
    const done = p.onDrift(9);
    setTimeout(function driftProfilerBlockingTimer() { const end = Date.now() + 700; while (Date.now() < end) { /* hold the loop */ } }, 50);
    await done;
    const [line] = lines();
    const timer = line.slowCallbacks.find((c) => c.type === 'Timeout');
    expect(timer, JSON.stringify(line)).toBeDefined();
    expect(timer!.ms).toBeGreaterThanOrEqual(500);
    expect(timer!.scheduledAt ?? '').toContain('DriftProfiler.test.ts');
  }, 10_000);
});

describe('shortenStack and serializeBounded', () => {
  it('shortens absolute paths to after dist/ or src/, else the last two segments', () => {
    expect(shortenStack('at f (/a/b/node_modules/instar/dist/core/X.js:1:2)')).toBe('at f (core/X.js:1:2)');
    expect(shortenStack('at g (/Users/someone/proj/lib/y.js:3:4)')).toBe('at g (lib/y.js:3:4)');
    expect(shortenStack(null)).toBeNull();
  });

  it('drops the shortest callbacks first to fit the byte cap, and marks it truncated', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ type: 'Timeout', ms: 1000 + i, atMs: i, hops: 0, scheduledAt: 'at x (core/X.js:1:1)'.repeat(5) }));
    const out = JSON.parse(serializeBounded({ timestamp: 't', driftSeconds: 9, windowMs: 1, thresholdMs: 1000, slowCallbacks: many }, 1200)) as DriftProfileSummary;
    expect(Buffer.byteLength(JSON.stringify(out))).toBeLessThanOrEqual(1200);
    expect(out.truncated).toBe(true);
    expect(out.slowCallbacks[0].ms).toBe(1039);
  });
});

describe('wireDriftProfiler', () => {
  it('is off outside development agents and on for them; explicit false wins', () => {
    const det = new EventEmitter();
    const quiet = { info: () => {}, error: () => {} };
    expect(wireDriftProfiler(det as never, { projectDir: '/tmp/x', monitoring: {} } as never, quiet)).toBeNull();
    expect(wireDriftProfiler(det as never, { projectDir: '/tmp/x', developmentAgent: true, monitoring: {} } as never, quiet)).not.toBeNull();
    expect(wireDriftProfiler(det as never, { projectDir: '/tmp/x', developmentAgent: true, monitoring: { driftProfiler: { enabled: false } } } as never, quiet)).toBeNull();
  });
});
