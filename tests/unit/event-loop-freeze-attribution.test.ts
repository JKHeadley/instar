/**
 * Event-loop freeze attribution: when a 5 s gauge window holds a main-thread
 * freeze of 1 s or more, the server names the longest wrapped synchronous span
 * that ran in it (a periodic callback or an HTTP handler), logs one capped
 * line, and keeps the last 50 for the authed /health eventLoop block.
 *
 * Both sides of the boundary: a 1.2 s block inside a named tick is named; a
 * fast tick logs nothing.
 */
import { execFileSync } from 'node:child_process';
import v8 from 'node:v8';
import vm from 'node:vm';
import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { WriteAdmission } from '../../src/core/WriteAdmission.js';
import { buildWriteDomainRegistry } from '../../src/core/WriteDomainRegistry.js';
import { configureBlockingIntervalLog } from '../../src/core/BlockingIntervalLog.js';
import { withSyncOp } from '../../src/core/InFlightSyncOpMarker.js';
import { SyncCallRecorder } from '../../src/monitoring/SyncCallRecorder.js';
import { FreezeLog, noteSpan, spanMiddleware, takeFreezeDetail, takeLongestSpan, timedTick, watchFreezes, watchGarbageCollection } from '../../src/core/eventLoopSpans.js';

const SELF = 'm_self';

/** A WriteAdmission with its real event-loop histogram running (timers on). */
function makeGaugedWA(): WriteAdmission {
  return new WriteAdmission({
    thisMachineId: SELF,
    isReadOnly: () => false,
    isPoolActive: () => true,
    registry: buildWriteDomainRegistry({ machineId: SELF }),
    dryRun: false,
  });
}

/** Hold the main thread for `ms` without yielding. */
function block(ms: number): void {
  const end = performance.now() + ms;
  while (performance.now() < end) { /* busy */ }
}

const yieldLoop = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const sample = (wa: WriteAdmission) => (wa as unknown as { sampleGauge(): void }).sampleGauge();
const freezeLines = (spy: ReturnType<typeof vi.spyOn>) =>
  spy.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith('[event-loop]'));

describe('event-loop freeze attribution', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    configureBlockingIntervalLog({ enabled: false });
    takeLongestSpan();
    takeFreezeDetail();
  });

  it('a freeze entered late in the round of timers that reads the gauge is not lost', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }); // setImmediate stays real
    const wa = makeGaugedWA();
    try {
      // The histogram after a freeze: what its own timer has not entered yet, a reset drops.
      let pending = 2_000e6;
      const gauge = { max: 0, percentile: () => 0, reset() { this.max = 0; pending = 0; }, disable() {} };
      const real = (wa as unknown as { histogram: { disable(): void } }).histogram;
      real.disable();
      (wa as unknown as { histogram: unknown }).histogram = gauge;
      const entry = setInterval(() => { gauge.max = Math.max(gauge.max, pending); }, 5000); // later in the same round
      vi.advanceTimersByTime(5000);
      clearInterval(entry);
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(wa.recentFreezes().map((f) => f.maxMs)).toEqual([2000]);
    } finally {
      wa.stop();
      vi.useRealTimers();
    }
  });

  it('a 1.2 s block inside a named tick is logged once and kept in recentFreezes', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wa = makeGaugedWA();
    try {
      await yieldLoop(60); // let the histogram start ticking
      takeLongestSpan(); // a clean window
      await new Promise<void>((resolve) => {
        setTimeout(timedTick('test:slow-tick', () => { block(1200); resolve(); }), 0);
      });
      await yieldLoop(60); // the histogram's late timer records the delay
      sample(wa);

      const lines = freezeLines(warn);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^\[event-loop\] freeze \d+ ms; longest span test:slow-tick \d+ ms; whole stretch \d+ ms: .*largest sums .*test:slow-tick 1x \d+ ms/);

      const recent = wa.recentFreezes();
      expect(recent).toHaveLength(1);
      expect(recent[0].spanName).toBe('test:slow-tick');
      expect(recent[0].spanMs).toBeGreaterThanOrEqual(1150);
      expect(recent[0].maxMs).toBeGreaterThanOrEqual(1000);
      expect(Number.isNaN(Date.parse(recent[0].at))).toBe(false);
      // The existing gauge is unchanged: the window still counts as starved.
      expect(wa.eventLoopStats().starvedWindows24h).toBe(1);

      // The next window starts clean: the old span is not carried over.
      expect(takeLongestSpan()).toBeNull();
    } finally {
      wa.stop();
    }
  }, 15_000);

  it('a freeze made of several short steps and a started program says so, with the processor time used', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    configureBlockingIntervalLog({ enabled: true, log: () => {} });
    const wa = makeGaugedWA();
    try {
      await yieldLoop(250); // past the first beat
      takeLongestSpan();
      takeFreezeDetail();
      await new Promise<void>((resolve) => {
        setTimeout(() => {
          const step = timedTick('test:short-step', () => block(300));
          step(); step(); step();
          withSyncOp(() => execFileSync(process.execPath, ['-e', 'setTimeout(() => {}, 700)']));
          resolve();
        }, 0);
      });
      await yieldLoop(250);
      sample(wa);

      const line = freezeLines(warn)[0];
      const m = /longest span .* \d+ ms; whole stretch (\d+) ms: main thread computed (\d+) ms; process interrupted \d+x, memory read back \d+x; largest sums (.*)$/.exec(line);
      expect(m, line).not.toBeNull();
      expect(Number(m![1])).toBeGreaterThanOrEqual(1500);
      // Waiting for the started program is not computing.
      expect(Number(m![1]) - Number(m![2])).toBeGreaterThanOrEqual(500);
      expect(m![3]).toMatch(/test:short-step 3x (9\d\d|\d{4,}) ms/);
      expect(m![3]).toMatch(/program other:withSyncOp 1x \d+ ms/);
      expect(wa.recentFreezes()[0].detail).toContain('test:short-step 3x');

      // The next window starts clean.
      expect(takeFreezeDetail()).toBeNull();
    } finally {
      wa.stop();
    }
  }, 15_000);

  it('a freeze says how often the process was interrupted and memory was read back in that stretch; a system that does not count adds nothing', async () => {
    const real = process.resourceUsage();
    let interrupted = 100;
    let readBack = 5;
    const usage = vi.spyOn(process, 'resourceUsage').mockImplementation(
      () => ({ ...real, involuntaryContextSwitches: interrupted, majorPageFault: readBack }),
    );
    const stop = watchFreezes();
    try {
      await yieldLoop(250);
      interrupted += 40; // before the freeze: must not be counted
      await yieldLoop(250);
      takeFreezeDetail();
      await new Promise<void>((resolve) => {
        setTimeout(() => { interrupted += 2300; readBack += 6; block(1200); resolve(); }, 0);
      });
      await yieldLoop(250);
      expect(takeFreezeDetail()).toContain('process interrupted 2300x, memory read back 6x; largest sums');

      interrupted = 0;
      readBack = 0;
      await yieldLoop(250);
      takeFreezeDetail();
      await new Promise<void>((resolve) => { setTimeout(() => { block(1200); resolve(); }, 0); });
      await yieldLoop(250);
      expect(takeFreezeDetail()).toMatch(/main thread computed \d+ ms; largest sums/);
    } finally {
      stop();
      usage.mockRestore();
    }
  }, 15_000);

  it('a freeze made of many short blocking calls names the three largest sums by caller, and nothing from before it', async () => {
    let t = 0;
    const took = (ms: number) => () => { t += ms; };
    const files: Record<string, () => void> = { readFileSync: took(0.5), statSync: took(4), writeFileSync: took(30), mkdirSync: took(2) };
    const rec = new SyncCallRecorder({ projectDir: '/tmp/x', clock: () => t, random: () => 0, write: () => {} }).install({}, files);
    function early() { for (let i = 0; i < 50; i++) files.writeFileSync(); }
    function manyReads() { for (let i = 0; i < 400; i++) files.readFileSync(); }
    function manyStats() { for (let i = 0; i < 40; i++) files.statSync(); }
    function oneWrite() { files.writeFileSync(); }
    function fewFolders() { for (let i = 0; i < 3; i++) files.mkdirSync(); }
    const stop = watchFreezes();
    try {
      early();
      await yieldLoop(250);
      takeFreezeDetail();
      fewFolders(); oneWrite(); manyStats(); manyReads();
      block(1200);
      await yieldLoop(250);
      const at = (fn: string) => `${fn} event-loop-freeze-attribution\\.test\\.ts:\\d+`;
      expect(takeFreezeDetail()).toMatch(new RegExp(`largest sums [^;]*; blocking calls readFileSync under 1 ms each \\(e\\.g\\. ${at('manyReads')}\\) 400x 200 ms, statSync ${at('manyStats')} 40x 160 ms, writeFileSync ${at('oneWrite')} 1x 30 ms$`));

      // A freeze without such calls reads as it always did.
      block(1200);
      await yieldLoop(250);
      expect(takeFreezeDetail()).toMatch(/largest sums [^;]*$/);
    } finally {
      stop();
      rec.uninstall();
    }
  }, 15_000);

  it('a fast tick logs nothing and records no freeze', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wa = makeGaugedWA();
    try {
      await yieldLoop(60);
      takeLongestSpan();
      let ran = false;
      await new Promise<void>((resolve) => {
        setTimeout(timedTick('test:fast-tick', () => { ran = true; resolve(); }), 0);
      });
      await yieldLoop(60);
      sample(wa);
      expect(ran).toBe(true);
      expect(freezeLines(warn)).toHaveLength(0);
      expect(wa.recentFreezes()).toEqual([]);
      expect(wa.eventLoopStats().starvedWindows24h).toBe(0);
    } finally {
      wa.stop();
    }
  }, 15_000);

  it('a freeze with no wrapped span says "none", so an unwrapped cause is visible as such', () => {
    const lines: string[] = [];
    const log = new FreezeLog((l) => lines.push(l));
    log.sample(2400, 1000, 1_000_000, null);
    expect(lines).toEqual(['[event-loop] freeze 2400 ms; longest span none 0 ms']);
    expect(log.recentFreezes()[0]).toMatchObject({ maxMs: 2400, spanName: null, spanMs: 0 });
  });

  it('a window under the threshold is not a freeze; exactly the threshold is', () => {
    const lines: string[] = [];
    const log = new FreezeLog((l) => lines.push(l));
    log.sample(999, 1000, 1_000_000, { name: 'a', ms: 900 });
    expect(lines).toHaveLength(0);
    log.sample(1000, 1000, 1_005_000, { name: 'a', ms: 990 });
    expect(lines).toEqual(['[event-loop] freeze 1000 ms; longest span a 990 ms']);
  });

  it('logs at most 60 freezes an hour, says when it stops, then one summary line; memory keeps the last 50', () => {
    const lines: string[] = [];
    const log = new FreezeLog((l) => lines.push(l));
    const t0 = 10_000_000;
    for (let i = 0; i < 70; i++) log.sample(1500, 1000, t0 + i * 5000, { name: `tick-${i}`, ms: 1400 });
    expect(lines).toHaveLength(61);
    expect(lines[60]).toMatch(/^\[event-loop\] 60 freezes logged this hour; further ones get no line until the hour ends/);
    expect(log.recentFreezes()).toHaveLength(50);
    expect(log.recentFreezes()[49].spanName).toBe('tick-69'); // capped lines are still kept in memory
    expect(log.recentFreezes()[0].spanName).toBe('tick-20');

    // A quiet window after the hour ends writes the one summary line, and nothing else.
    log.sample(3, 1000, t0 + 60 * 60 * 1000, null);
    expect(lines).toHaveLength(62);
    expect(lines[61]).toMatch(/^\[event-loop\] 10 more freezes in the last hour were not logged/);

    // The new hour logs again.
    log.sample(1500, 1000, t0 + 60 * 60 * 1000 + 5000, { name: 'next-hour', ms: 1400 });
    expect(lines).toHaveLength(63);
    // An hour with no capped freeze writes no summary.
    log.sample(3, 1000, t0 + 2 * 60 * 60 * 1000 + 5000, null);
    expect(lines).toHaveLength(63);
  });

  it('the summary covers the whole hour, unlogged freezes included, with the largest steps first', () => {
    const lines: string[] = [];
    const log = new FreezeLog((l) => lines.push(l));
    const t0 = 10_000_000;
    const hour = 60 * 60 * 1000;
    // 60 logged freezes of a small step, then 10 unlogged ones of the step that costs the most.
    for (let i = 0; i < 60; i++) log.sample(1000, 1000, t0 + i * 5000, { name: 'small', ms: 100 });
    for (let i = 60; i < 69; i++) log.sample(3000, 1000, t0 + i * 5000, { name: 'large', ms: 2500 });
    log.sample(2000, 1000, t0 + 69 * 5000, null);
    log.sample(3, 1000, t0 + hour, null);
    expect(lines.at(-1)).toContain('whole hour 70 freezes, 89.0 s, 28.5 s in the longest named step of each: large 9x 22.5 s, small 60x 6.0 s;');

    // The next hour starts from zero.
    for (let i = 0; i < 61; i++) log.sample(1000, 1000, t0 + hour + i * 5000, null);
    log.sample(3, 1000, t0 + 2 * hour + 5000, null);
    expect(lines.at(-1)).toContain('whole hour 61 freezes, 61.0 s, 0.0 s in the longest named step of each: none;');
  });

  it('timedTick changes nothing about the callback: same return value, same thrown error', () => {
    expect(timedTick('t', () => 42)()).toBe(42);
    const boom = new Error('boom');
    expect(() => timedTick('t', () => { throw boom; })()).toThrow(boom);
    const p = Promise.resolve('x');
    expect(timedTick('t', () => p)()).toBe(p);
  });

  it('keeps only the longest span of a window, and an async callback counts up to its first await', async () => {
    takeLongestSpan();
    // The three steps bring their own clock: a stop of the computer inside a short one would make that the longest.
    let at = 1_000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => at);
    timedTick('short', () => { at += 5; })();
    timedTick('long', () => { at += 40; })();
    timedTick('short-again', () => { at += 5; })();
    clock.mockRestore();
    const longest = takeLongestSpan();
    expect(longest?.name).toBe('long');
    expect(longest!.ms).toBeGreaterThanOrEqual(35);

    // The span is there as soon as the callback hands back, and the wait after it adds nothing.
    // No limit in ms: a busy machine can pause the process inside the 20 ms.
    const pending = timedTick('async', async () => { block(20); await yieldLoop(80); })();
    const asyncSpan = takeLongestSpan();
    expect(asyncSpan?.name).toBe('async');
    expect(asyncSpan!.ms).toBeGreaterThanOrEqual(18);
    await pending;
    expect(takeLongestSpan()).toBeNull();

    noteSpan('direct', 12);
    expect(takeLongestSpan()).toEqual({ name: 'direct', ms: 12 });
    expect(takeLongestSpan()).toBeNull();
  });

  it('the HTTP middleware names the route pattern, never the request URL', async () => {
    const app = express();
    app.use(spanMiddleware());
    app.get('/jobs/:slug/history', (_req, res) => { block(30); res.json({ ok: true }); });

    takeLongestSpan();
    const res = await request(app).get('/jobs/private-job-id/history?token=not-for-logs');
    expect(res.status).toBe(200);
    const span = takeLongestSpan();
    expect(span?.name).toBe('GET /jobs/:slug/history');
    expect(span!.ms).toBeGreaterThanOrEqual(25);

    const miss = await request(app).get('/nothing-here/private-id?token=not-for-logs');
    expect(miss.status).toBe(404);
    expect(takeLongestSpan()?.name).toBe('GET (no route)');
  });

  it('a parameterised router mount never puts its concrete path into the span name', async () => {
    const app = express();
    app.use(spanMiddleware());
    const inner = express.Router({ mergeParams: true });
    inner.get('/history', (_req, res) => { block(30); res.json({ ok: true }); });
    app.use('/agents/:agentId', inner);

    takeLongestSpan();
    const res = await request(app).get('/agents/private-agent-id/history');
    expect(res.status).toBe(200);
    const span = takeLongestSpan();
    expect(span?.name).toBe('GET /history (mounted router)');
    expect(span!.name).not.toContain('private-agent-id');
  });

  it('timedTick passes the receiver and arguments through to the callback', () => {
    const receiver = { k: 7 };
    const wrapped = timedTick('t', function (this: { k: number }, a: number, b: string) { return `${this.k}:${a}:${b}`; });
    expect(wrapped.call(receiver, 3, 'x')).toBe('7:3:x');
  });

  it('the middleware passes a handler error through unchanged', async () => {
    const app = express();
    app.use(spanMiddleware());
    app.get('/explode', () => { throw new Error('handler failed'); });
    app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: err.message });
    });
    const res = await request(app).get('/explode');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('handler failed');
  });

  it('a garbage-collection pause is named like any other step, and no longer after the watch is stopped', async () => {
    // --expose-gc cannot be passed to a test worker, so gc() is taken from a fresh context.
    v8.setFlagsFromString('--expose-gc');
    const gc = vm.runInNewContext('gc') as () => void;
    const stop = watchGarbageCollection();
    try {
      takeLongestSpan();
      gc();
      await vi.waitFor(() => {
        const span = takeLongestSpan();
        expect(span?.name).toBe('garbage collection');
      }, { timeout: 10_000 });
    } finally {
      stop();
    }
    await yieldLoop(60);
    takeLongestSpan();
    gc();
    await yieldLoop(60);
    expect(takeLongestSpan()).toBeNull();
  });

  it('the server\'s gauge starts the watch, and stop() ends it', async () => {
    v8.setFlagsFromString('--expose-gc');
    const gc = vm.runInNewContext('gc') as () => void;
    const wa = makeGaugedWA();
    try {
      takeLongestSpan();
      gc();
      await vi.waitFor(() => expect(takeLongestSpan()?.name).toBe('garbage collection'), { timeout: 10_000 });
    } finally {
      wa.stop();
    }
    await yieldLoop(60);
    takeLongestSpan();
    gc();
    await yieldLoop(60);
    expect(takeLongestSpan()).toBeNull();
  });
});
