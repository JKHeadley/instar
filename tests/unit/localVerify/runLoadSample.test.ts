import { describe, expect, it } from 'vitest';
import { createRunLoadSampler, type RunLoadSample } from '../../../src/localVerify/runLoadSample.js';

function cpu(user: number, idle: number) {
  return [{ times: { user, nice: 0, sys: 0, idle, irq: 0 } }];
}

describe('createRunLoadSampler', () => {
  it('writes one bounded sample with a measured CPU window and volume data', () => {
    let now = 1000;
    let cpuRead = 0;
    let scheduled: (() => void) | null = null;
    const samples: RunLoadSample[] = [];
    const sampler = createRunLoadSampler('/verify', (sample) => samples.push(sample), {
      now: () => now,
      readCpus: () => (++cpuRead === 1 ? cpu(500, 500) : cpu(1000, 1000)),
      readDisk: () => ({ freeBytes: 40_000, totalBytes: 100_000 }),
      readProcessMemory: () => ({ rssBytes: 5_000, externalBytes: 300 }),
      schedule: (callback) => { scheduled = callback; return { unref() {} }; },
      cancel: () => {},
    });

    sampler.start();
    now += 30_000;
    scheduled!();
    sampler.finish();

    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({
      event: 'run-load-sample', reason: '30s-after-first-lane', sampleWindowMs: 30_000,
      cpuBusyPct: 50, cpuCores: 1, verifyDiskFreeBytes: 40_000, verifyDiskTotalBytes: 100_000,
      verifierRssBytes: 5_000, verifierExternalBytes: 300, hostSwapUsedBytes: null,
      serverRssBytes: null, activeSessionCount: null,
    });
  });

  it('writes one early unknown sample when no measurable lane window exists', () => {
    const samples: RunLoadSample[] = [];
    let now = 500;
    const sampler = createRunLoadSampler('/verify', (sample) => samples.push(sample), {
      now: () => now,
      readCpus: () => cpu(10, 10),
      readDisk: () => null,
      readProcessMemory: () => ({ rssBytes: 100, externalBytes: 0 }),
      schedule: () => ({ unref() {} }),
      cancel: () => {},
    });

    sampler.start();
    now += 5_000;
    sampler.finish();
    sampler.finish();

    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({
      event: 'run-load-sample', reason: 'run-ended-before-window', sampleWindowMs: 5_000,
      cpuBusyPct: null, verifyDiskFreeBytes: null, verifyDiskTotalBytes: null,
    });
  });

  it('writes one unknown sample when setup ends before any lane starts', () => {
    const samples: RunLoadSample[] = [];
    const sampler = createRunLoadSampler('/verify', (sample) => samples.push(sample), {
      readCpus: () => cpu(10, 10),
      readDisk: () => null,
      readProcessMemory: () => ({ rssBytes: 100, externalBytes: 0 }),
      schedule: () => ({ unref() {} }),
      cancel: () => {},
    });

    sampler.finish();
    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({
      event: 'run-load-sample', reason: 'no-lane-started', sampleWindowMs: null, cpuBusyPct: null,
    });
  });
});
