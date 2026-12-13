import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { agentRegistryPath } from '../core/AgentRegistryPaths.js';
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
  hostMemoryAvailableBytes: number | null;
  hostSwapUsedBytes: number | null;
  serverRssBytes: number | null;
  activeSessionCount: null;
}

/** Host memory, swap and agent-server memory at one moment; each is null when it could not be read. */
export interface HostNowSample {
  hostMemoryAvailableBytes: number | null;
  hostSwapUsedBytes: number | null;
  serverRssBytes: number | null;
}

export const NO_HOST_SAMPLE: HostNowSample = Object.freeze({ hostMemoryAvailableBytes: null, hostSwapUsedBytes: null, serverRssBytes: null });

/** Each external read is capped at this; a slow or missing tool reads as null. */
export const HOST_READ_TIMEOUT_MS = 2_000;

export interface HostNowDeps {
  platform?: NodeJS.Platform;
  /** Run a command and resolve its stdout; rejects on any failure (the real one is capped at 2 s). */
  run?: (command: string, args: string[]) => Promise<string>;
  readFile?: (file: string) => Promise<string>;
  freemem?: () => number;
  /** The agent server's pid, or null when unknown. */
  serverPid?: () => Promise<number | null>;
}

function runBounded(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { encoding: 'utf8', timeout: HOST_READ_TIMEOUT_MS, maxBuffer: 64 * 1024 }, (error, stdout) => {
      if (error) reject(error); else resolve(String(stdout));
    });
  });
}

const finiteOrNull = (n: number): number | null => (Number.isFinite(n) && n >= 0 ? n : null);

/** `vm_stat` text: (free + inactive + purgeable + speculative pages) * page size. */
export function parseVmStatAvailable(text: string): number | null {
  const pageSize = /page size of (\d+) bytes/.exec(text);
  if (!pageSize) return null;
  let pages = 0;
  for (const name of ['free', 'inactive', 'purgeable', 'speculative']) {
    const m = new RegExp(`^Pages ${name}:\\s+(\\d+)\\.?\\s*$`, 'm').exec(text);
    if (!m) return null;
    pages += Number(m[1]);
  }
  return finiteOrNull(pages * Number(pageSize[1]));
}

const UNIT: Record<string, number> = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 };

/** `sysctl -n vm.swapusage` text ("total = 2048.00M  used = 123.45M  free = ..."). */
export function parseSwapUsageUsed(text: string): number | null {
  const m = /used = ([\d.]+)([BKMGT])/.exec(text);
  return m ? finiteOrNull(Math.round(Number(m[1]) * UNIT[m[2]])) : null;
}

/** /proc/meminfo text: MemAvailable and SwapTotal - SwapFree, in bytes. */
export function parseMeminfo(text: string): { availableBytes: number | null; swapUsedBytes: number | null } {
  const kib = (name: string): number | null => {
    const m = new RegExp(`^${name}:\\s+(\\d+) kB`, 'm').exec(text);
    return m ? Number(m[1]) * 1024 : null;
  };
  const available = kib('MemAvailable');
  const total = kib('SwapTotal');
  const free = kib('SwapFree');
  return {
    availableBytes: available === null ? null : finiteOrNull(available),
    swapUsedBytes: total === null || free === null ? null : finiteOrNull(total - free),
  };
}

/** `ps -o rss= -p <pid>` text (KiB) as bytes. */
export function parsePsRss(text: string): number | null {
  const t = text.trim();
  return /^\d+$/.test(t) ? finiteOrNull(Number(t) * 1024) : null;
}

/**
 * The agent server's pid from the machine agent registry (~/.instar/registry.json), the file
 * the server registers itself in at boot (keyed by its project folder, which is the verify's
 * agentHome). The verify child is not the server and, under the performance-cores launchd
 * job, not its child either, so process.ppid would not name it.
 */
export async function registryServerPid(agentHome: string, readFile: (file: string) => Promise<string> = (f) => fs.promises.readFile(f, 'utf8')): Promise<number | null> {
  try {
    const data = JSON.parse(await readFile(agentRegistryPath())) as { entries?: Array<{ path?: unknown; pid?: unknown; status?: unknown }> };
    const home = path.resolve(agentHome);
    const entry = Array.isArray(data.entries) ? data.entries.find((e) => e && e.path === home) : undefined;
    const pid = entry?.pid;
    return entry?.status === 'running' && typeof pid === 'number' && Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null; // @silent-fallback-ok: no registry or an unreadable one leaves server memory unknown
  }
}

/** One host reading for diagnostics. Never throws; every part that cannot be read is null. */
export async function sampleHostNow(deps: HostNowDeps = {}): Promise<HostNowSample> {
  const platform = deps.platform ?? process.platform;
  const run = deps.run ?? runBounded;
  const readFile = deps.readFile ?? ((f: string) => fs.promises.readFile(f, 'utf8'));
  const freemem = deps.freemem ?? (() => os.freemem());
  const serverPid = deps.serverPid ?? (async () => null);

  const memoryAndSwap = async (): Promise<[number | null, number | null]> => {
    if (platform === 'darwin') {
      const memory = run('vm_stat', []).then(parseVmStatAvailable, () => null); // @silent-fallback-ok: no vm_stat reads as unknown memory
      const swap = run('sysctl', ['-n', 'vm.swapusage']).then(parseSwapUsageUsed, () => null); // @silent-fallback-ok: no sysctl reads as unknown swap
      return Promise.all([memory, swap]);
    }
    if (platform === 'linux') {
      try {
        const m = parseMeminfo(await readFile('/proc/meminfo'));
        return [m.availableBytes, m.swapUsedBytes];
      } catch {
        return [null, null]; // @silent-fallback-ok: an unreadable /proc/meminfo reads as unknown memory and swap
      }
    }
    try { return [finiteOrNull(freemem()), null]; } catch { return [null, null]; } // @silent-fallback-ok: no free-memory figure reads as unknown
  };
  const serverRss = async (): Promise<number | null> => {
    try {
      const pid = await serverPid();
      if (pid === null || !Number.isInteger(pid) || pid <= 0) return null;
      return parsePsRss(await run('ps', ['-o', 'rss=', '-p', String(pid)]));
    } catch {
      return null; // @silent-fallback-ok: a gone or unreadable server process reads as unknown server memory
    }
  };
  try {
    const [[hostMemoryAvailableBytes, hostSwapUsedBytes], serverRssBytes] = await Promise.all([memoryAndSwap(), serverRss()]);
    return { hostMemoryAvailableBytes, hostSwapUsedBytes, serverRssBytes };
  } catch {
    return { ...NO_HOST_SAMPLE }; // @silent-fallback-ok: diagnostics never fail the caller
  }
}

interface RunLoadSampleDeps {
  now?: () => number;
  readCpus?: () => ReturnType<typeof os.cpus>;
  readDisk?: (root: string) => { freeBytes: number; totalBytes: number } | null;
  readProcessMemory?: () => { rssBytes: number; externalBytes: number };
  schedule?: (callback: () => void, ms: number) => TimerLike;
  cancel?: (timer: TimerLike) => void;
  /** Host memory, swap and server memory for the sample. Absent ⇒ those fields stay null. */
  sampleHost?: () => Promise<HostNowSample>;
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
    const write = (s: RunLoadSample): void => {
      try { log(s); } catch { /* @silent-fallback-ok: diagnostics never change the verify outcome */ }
    };
    if (!deps.sampleHost) { write(sample); return; }
    let pending: Promise<HostNowSample>;
    try { pending = deps.sampleHost(); } catch { pending = Promise.resolve(NO_HOST_SAMPLE); } // @silent-fallback-ok: a throwing host reader leaves the host fields null
    void pending.then((h) => write({
      ...sample, hostMemoryAvailableBytes: h.hostMemoryAvailableBytes, hostSwapUsedBytes: h.hostSwapUsedBytes, serverRssBytes: h.serverRssBytes,
    }), () => write(sample)); // @silent-fallback-ok: a failed host read writes the sample with host fields null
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
