/**
 * The freeze diagnosis (docs/specs/lease-git-off-event-loop.md §2.1) is SIGNAL ONLY: with the
 * BlockingIntervalLog on, the detector logs a diagnosis next to its verdict, and the verdict and wake
 * recovery are identical to the run with the log off, on the same inputs.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SleepWakeDetector, type WakeEvent, type StallEvent } from '../../src/core/SleepWakeDetector.js';
import { configureBlockingIntervalLog, blockingStart, blockingEnd, __resetBlockingIntervalLog, __setBlockingClocks } from '../../src/core/BlockingIntervalLog.js';

describe('SleepWakeDetector — blocking diagnosis never changes the verdict', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-11-29T09:04:00Z') }));
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); __resetBlockingIntervalLog(); });

  function runScenario(logOn: boolean, cpuBurnedMs: number) {
    __resetBlockingIntervalLog();
    let mono = 0;
    __setBlockingClocks(() => mono, () => Date.now());
    const logged: string[] = [];
    configureBlockingIntervalLog({ enabled: logOn, log: () => undefined });
    const warn = vi.spyOn(console, 'warn').mockImplementation((m: unknown) => { logged.push(String(m)); });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    let cpuMicros = 0;
    const wakes: WakeEvent[] = [];
    const stalls: StallEvent[] = [];
    const d = new SleepWakeDetector({ checkIntervalMs: 1000, driftThresholdMs: 5000, minWakeIntervalMs: 0, loadAvgProvider: () => [0, 0, 0], cpuUsageProvider: () => cpuMicros });
    d.on('wake', (e) => wakes.push(e));
    d.on('stall', (e) => stalls.push(e));
    d.start();
    vi.advanceTimersByTime(1000); // one on-time tick opens a fresh window
    // A 40 s synchronous git push inside a 44 s gap.
    const t = blockingStart('git-network', 'push lease.store');
    mono += 40_000;
    blockingEnd(t, 'ok');
    mono += 4_000;
    vi.setSystemTime(new Date(Date.now() + 44_000));
    cpuMicros += cpuBurnedMs * 1000;
    vi.advanceTimersByTime(1000);
    d.stop();
    warn.mockRestore();
    return { wakes: wakes.length, stalls: stalls.length, diagnosis: logged.filter((l) => l.startsWith('[blocking] gap diagnosis')) };
  }

  for (const [name, cpu] of [['an idle-CPU gap (today reads as sleep)', 0], ['a CPU-busy gap (today reads as stall)', 44_000]] as const) {
    it(`${name}: same verdict with the log on and off, and a diagnosis only when on`, () => {
      const off = runScenario(false, cpu);
      const on = runScenario(true, cpu);
      expect(on.wakes).toBe(off.wakes);
      expect(on.stalls).toBe(off.stalls);
      expect(off.diagnosis).toEqual([]);
      expect(on.diagnosis).toHaveLength(1);
      expect(on.diagnosis[0]).toContain('git-network:push lease.store 40000ms×1');
    });
  }
});
