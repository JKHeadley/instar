import { describe, expect, it } from 'vitest';
import {
  createRunLoadSampler, parseMeminfo, parsePsRss, parseSwapUsageUsed, parseVmStatAvailable, registryServerPid, sampleHostNow,
  type RunLoadSample,
} from '../../../src/localVerify/runLoadSample.js';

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

const VM_STAT = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               10.
Pages active:                             999.
Pages inactive:                           20.
Pages speculative:                         3.
Pages throttled:                           0.
Pages wired down:                         50.
Pages purgeable:                           7.
`;
const SWAP = 'total = 2048.00M  used = 1.50M  free = 2046.50M  (encrypted)\n';
const MEMINFO = 'MemTotal:       16000000 kB\nMemFree:  100 kB\nMemAvailable:    8000 kB\nSwapTotal:       4000 kB\nSwapFree:        1000 kB\n';

/** A fake command runner: answers from `out`, rejects anything else (a missing tool). */
function runner(out: Record<string, string>, calls: string[][] = []) {
  return async (command: string, args: string[]) => {
    calls.push([command, ...args]);
    const key = [command, ...args].join(' ');
    if (key in out) return out[key];
    throw new Error(`no ${command}`);
  };
}

describe('host reading parsers', () => {
  it('reads macOS available memory as (free + inactive + purgeable + speculative) pages', () => {
    expect(parseVmStatAvailable(VM_STAT)).toBe((10 + 20 + 7 + 3) * 16384);
    expect(parseVmStatAvailable(VM_STAT.replace(/^Pages purgeable.*$/m, ''))).toBeNull();
    expect(parseVmStatAvailable('garbage')).toBeNull();
  });

  it('reads macOS swap used with its unit', () => {
    expect(parseSwapUsageUsed(SWAP)).toBe(Math.round(1.5 * 1024 * 1024));
    expect(parseSwapUsageUsed('total = 0.00M  used = 0.00M  free = 0.00M')).toBe(0);
    expect(parseSwapUsageUsed('')).toBeNull();
  });

  it('reads Linux MemAvailable and SwapTotal - SwapFree', () => {
    expect(parseMeminfo(MEMINFO)).toEqual({ availableBytes: 8000 * 1024, swapUsedBytes: 3000 * 1024 });
    expect(parseMeminfo('MemTotal: 5 kB\n')).toEqual({ availableBytes: null, swapUsedBytes: null });
  });

  it('reads ps rss in KiB as bytes, and anything else as unknown', () => {
    expect(parsePsRss('  2048\n')).toBe(2048 * 1024);
    expect(parsePsRss('')).toBeNull();
    expect(parsePsRss('rss\n')).toBeNull();
  });
});

describe('sampleHostNow', () => {
  it('macOS: memory from vm_stat, swap from sysctl, server memory from ps of the server pid', async () => {
    const calls: string[][] = [];
    const h = await sampleHostNow({
      platform: 'darwin',
      run: runner({ vm_stat: VM_STAT, 'sysctl -n vm.swapusage': SWAP, 'ps -o rss= -p 4242': '1000\n' }, calls),
      serverPid: async () => 4242,
    });
    expect(h).toEqual({ hostMemoryAvailableBytes: 40 * 16384, hostSwapUsedBytes: Math.round(1.5 * 1024 * 1024), serverRssBytes: 1000 * 1024 });
    expect(calls).toContainEqual(['ps', '-o', 'rss=', '-p', '4242']);
  });

  it('each failed read is null on its own and nothing throws', async () => {
    expect(await sampleHostNow({ platform: 'darwin', run: runner({ 'sysctl -n vm.swapusage': SWAP }), serverPid: async () => 4242 }))
      .toEqual({ hostMemoryAvailableBytes: null, hostSwapUsedBytes: Math.round(1.5 * 1024 * 1024), serverRssBytes: null });
    expect(await sampleHostNow({ platform: 'darwin', run: runner({ vm_stat: VM_STAT }), serverPid: async () => { throw new Error('x'); } }))
      .toEqual({ hostMemoryAvailableBytes: 40 * 16384, hostSwapUsedBytes: null, serverRssBytes: null });
    expect(await sampleHostNow({ platform: 'linux', readFile: async () => { throw new Error('no proc'); }, run: runner({}), serverPid: async () => 7 }))
      .toEqual({ hostMemoryAvailableBytes: null, hostSwapUsedBytes: null, serverRssBytes: null });
  });

  it('no server pid means no ps call and null server memory', async () => {
    const calls: string[][] = [];
    const h = await sampleHostNow({ platform: 'darwin', run: runner({ vm_stat: VM_STAT, 'sysctl -n vm.swapusage': SWAP }, calls), serverPid: async () => null });
    expect(h.serverRssBytes).toBeNull();
    expect(calls.some((c) => c[0] === 'ps')).toBe(false);
  });

  it('Linux reads /proc/meminfo; other platforms use free memory and unknown swap', async () => {
    expect(await sampleHostNow({ platform: 'linux', readFile: async (f) => (f === '/proc/meminfo' ? MEMINFO : ''), run: runner({}) }))
      .toEqual({ hostMemoryAvailableBytes: 8000 * 1024, hostSwapUsedBytes: 3000 * 1024, serverRssBytes: null });
    expect(await sampleHostNow({ platform: 'win32', freemem: () => 123, run: runner({}) }))
      .toEqual({ hostMemoryAvailableBytes: 123, hostSwapUsedBytes: null, serverRssBytes: null });
    expect(await sampleHostNow({ platform: 'win32', freemem: () => { throw new Error('x'); }, run: runner({}) }))
      .toEqual({ hostMemoryAvailableBytes: null, hostSwapUsedBytes: null, serverRssBytes: null });
  });
});

describe('registryServerPid', () => {
  const registry = (entries: unknown[]) => async () => JSON.stringify({ version: 1, entries });

  it('returns the running server pid registered for this agent home', async () => {
    expect(await registryServerPid('/agents/echo', registry([
      { path: '/agents/other', pid: 1, status: 'running' }, { path: '/agents/echo', pid: 4242, status: 'running' },
    ]))).toBe(4242);
  });

  it('a stopped entry, a missing entry, a bad pid or an unreadable registry is null', async () => {
    expect(await registryServerPid('/agents/echo', registry([{ path: '/agents/echo', pid: 4242, status: 'stopped' }]))).toBeNull();
    expect(await registryServerPid('/agents/echo', registry([{ path: '/agents/echo', pid: 0, status: 'running' }]))).toBeNull();
    expect(await registryServerPid('/agents/echo', registry([]))).toBeNull();
    expect(await registryServerPid('/agents/echo', async () => 'not json')).toBeNull();
    expect(await registryServerPid('/agents/echo', async () => { throw new Error('ENOENT'); })).toBeNull();
  });
});

describe('createRunLoadSampler host fields', () => {
  const base = {
    readCpus: () => cpu(10, 10),
    readDisk: () => null,
    readProcessMemory: () => ({ rssBytes: 100, externalBytes: 0 }),
    schedule: () => ({ unref() {} }),
    cancel: () => {},
  };

  it('fills host memory, swap and server memory into the sample', async () => {
    const samples: RunLoadSample[] = [];
    const sampler = createRunLoadSampler('/verify', (s) => samples.push(s), {
      ...base, sampleHost: async () => ({ hostMemoryAvailableBytes: 9, hostSwapUsedBytes: 8, serverRssBytes: 7 }),
    });
    sampler.finish();
    await new Promise((r) => setImmediate(r));
    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({ reason: 'no-lane-started', hostMemoryAvailableBytes: 9, hostSwapUsedBytes: 8, serverRssBytes: 7 });
  });

  it('a failed or throwing host read still writes the sample with null host fields', async () => {
    for (const sampleHost of [async () => { throw new Error('x'); }, () => { throw new Error('sync'); }]) {
      const samples: RunLoadSample[] = [];
      const sampler = createRunLoadSampler('/verify', (s) => samples.push(s), { ...base, sampleHost: sampleHost as never });
      sampler.finish();
      await new Promise((r) => setImmediate(r));
      expect(samples).toHaveLength(1);
      expect(samples[0]).toMatchObject({ hostMemoryAvailableBytes: null, hostSwapUsedBytes: null, serverRssBytes: null });
    }
  });
});
