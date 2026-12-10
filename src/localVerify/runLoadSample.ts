import fs from 'node:fs';
import os from 'node:os';
import { busyPctBetween, snapshotFromCpus, type CpuTickSnapshot } from '../monitoring/hostCpuBusySampler.js';

const CPU_WINDOW_MS = 30_000;

type TimerLike = { unref?: () => void };

export interface RunLoadSample extends Record<string, unknown> {
  event: 'run-load-sample';
  reason: '30s-after-first-lane' | 'run-ended-before-window' | 'no-lane-started';
  sampleWindowMs: number | null;
  cpuBusyPct: number | null;
  cpuCores: number | null;
  verifyDiskFreeBytes: number | null;
  verifyDiskTotalBytes: number | null;
  verifierRssBytes: number | null;
  verifierExternalBytes: number | null;
  hostMemoryAvailableBytes: null;
  hostSwapUsedBytes: null;
  serverRssBytes: null;
  activeSessionCount: null;
}

interface RunLoadSampleDeps {
  now?: () => number;
  readCpus?: () => ReturnType<typeof os.cpus>;
  readDisk?: (root: string) => { freeBytes: number; totalBytes: number } | null;
  readProcessMemory?: () => { rssBytes: number; externalBytes: number };
  schedule?: (callback: () => void, ms: number) => TimerLike;
  cancel?: (timer: TimerLike) => void;
}

/**
 * Emits at most one non-blocking host sample for a Local Verify run folder.
 * The normal sample uses a 30-second CPU tick delta while lanes are active. If
 * the run ends first, finish() writes one sample with CPU honestly unknown.
 */
export function createRunLoadSampler(
  verifyRoot: string,
  log: (sample: RunLoadSample) => void,
  deps: RunLoadSampleDeps = {},
): { start: () => void; finish: () => void } {
  const now = deps.now ?? (() => Date.now());
  const readCpus = deps.readCpus ?? (() => os.cpus());
  const readDisk = deps.readDisk ?? ((root) => {
    try {
      const stat = fs.statfsSync(root);
      const freeBytes = stat.bavail * stat.bsize;
      const totalBytes = stat.blocks * stat.bsize;
      return Number.isFinite(freeBytes) && Number.isFinite(totalBytes) ? { freeBytes, totalBytes } : null;
    } catch { return null; }
  });
  const readProcessMemory = deps.readProcessMemory ?? (() => {
    const memory = process.memoryUsage();
    return { rssBytes: memory.rss, externalBytes: memory.external };
  });
  const schedule = deps.schedule ?? ((callback, ms) => setTimeout(callback, ms));
  const cancel = deps.cancel ?? ((timer) => clearTimeout(timer as NodeJS.Timeout));

  let startedAt: number | null = null;
  let baseline: CpuTickSnapshot | null = null;
  let timer: TimerLike | null = null;
  let emitted = false;

  const emit = (reason: RunLoadSample['reason']): void => {
    if (emitted) return;
    emitted = true;
    if (timer) cancel(timer);
    timer = null;
    const sampledAt = now();
    let cpus: ReturnType<typeof os.cpus> | null = null;
    try { cpus = readCpus(); } catch { /* @silent-fallback-ok: an unavailable CPU table is honestly unknown */ }
    const windowMs = startedAt === null ? null : Math.max(0, sampledAt - startedAt);
    const cpuBusyPct = windowMs !== null && windowMs >= CPU_WINDOW_MS
      ? busyPctBetween(baseline, cpus ? snapshotFromCpus(cpus) : null) : null;
    let disk: { freeBytes: number; totalBytes: number } | null = null;
    try { disk = readDisk(verifyRoot); } catch { /* @silent-fallback-ok: disk capacity is optional observability */ }
    let memory: { rssBytes: number; externalBytes: number } | null = null;
    try { memory = readProcessMemory(); } catch { /* @silent-fallback-ok: process memory is optional observability */ }
    const sample: RunLoadSample = {
      event: 'run-load-sample', reason, sampleWindowMs: windowMs, cpuBusyPct,
      cpuCores: cpus?.length ?? null,
      verifyDiskFreeBytes: disk?.freeBytes ?? null, verifyDiskTotalBytes: disk?.totalBytes ?? null,
      verifierRssBytes: memory?.rssBytes ?? null, verifierExternalBytes: memory?.externalBytes ?? null,
      hostMemoryAvailableBytes: null, hostSwapUsedBytes: null, serverRssBytes: null, activeSessionCount: null,
    };
    try { log(sample); } catch { /* @silent-fallback-ok: diagnostics never change the verify outcome */ }
  };

  return {
    start(): void {
      if (startedAt !== null || emitted) return;
      startedAt = now();
      try { baseline = snapshotFromCpus(readCpus()); } catch { baseline = null; }
      timer = schedule(() => emit('30s-after-first-lane'), CPU_WINDOW_MS);
      timer.unref?.();
    },
    finish(): void {
      emit(startedAt === null ? 'no-lane-started' : 'run-ended-before-window');
    },
  };
}
