// Read-only evidence for paired maintenance. Never consumed by poll decisions or recovery.
import fs from 'node:fs';
import path from 'node:path';
import { pidAlive } from '../core/pollIntent.js';
import { ProcessIntegrity } from '../core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

const FILE = 'lifeline-poll-sample.json';
const validVersion = (v: unknown): v is string => typeof v === 'string' && v.length <= 64
  && v !== '0.0.0' && /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(v);

function record(dir: string, file: string): Record<string, unknown> {
  const fd = fs.openSync(path.join(dir, file), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024) throw new Error('Invalid polling record');
    const bytes = Buffer.alloc(1025);
    if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== stat.size) throw new Error('Changed polling record');
    const parsed = JSON.parse(bytes.toString('utf8', 0, stat.size));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid polling object');
    // Both local writers emit compact JSON.stringify bytes. A duplicate key
    // (including an escaped alias) cannot survive this round trip.
    if (!bytes.subarray(0, stat.size).equals(Buffer.from(JSON.stringify(parsed)))) {
      throw new Error('Noncanonical polling record');
    }
    return parsed;
  } finally { fs.closeSync(fd); }
}

export function sampleWriter(dir: string, version: string) {
  try {
    const { pid, startedAt } = record(dir, 'lifeline.lock');
    if (pid !== process.pid || !validVersion(version) || typeof startedAt !== 'string'
        || new Date(startedAt).toISOString() !== startedAt) return;
    const target = path.join(dir, FILE);
    const tmp = target + '.' + pid;
    return (polling: boolean | null) => {
      let created = false;
      try {
        const lock = record(dir, 'lifeline.lock');
        if (lock.pid !== pid || lock.startedAt !== startedAt) return;
        const fd = fs.openSync(tmp, 'wx', 0o600);
        created = true;
        try {
          fs.writeFileSync(fd, JSON.stringify({ pid, startedAt, version, ts: Date.now(), polling }));
        } finally { fs.closeSync(fd); }
        fs.renameSync(tmp, target);
      } catch {
        // @silent-fallback-ok — never alter poll control. An older sample retains its original age.
        if (created) {
          try { SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'lifeline polling sample cleanup' }); }
          catch { /* @silent-fallback-ok — a blocked sample expires as unknown */ }
        }
      }
    };
  } catch { // @silent-fallback-ok — no bound lock means no sample
    return undefined;
  }
}

export function readSample(dir: string, now: number) {
  try {
    const { pid, startedAt, version, ts, polling } = record(dir, FILE);
    const lock = record(dir, 'lifeline.lock');
    if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 0 || pid > 0x7fffffff || pid !== lock.pid || !pidAlive(pid)
        || typeof startedAt !== 'string' || startedAt !== lock.startedAt || new Date(startedAt).toISOString() !== startedAt
        || !validVersion(version) || typeof ts !== 'number' || !Number.isSafeInteger(ts) || ts < Date.parse(startedAt)
        || ts > now || now - ts > 30_000 || typeof polling !== 'boolean') return null;
    return { pid, startedAt, version, ts, polling };
  } catch { // @silent-fallback-ok — absent, unreadable and transitional evidence is unknown
    return null;
  }
}

type Topology = { resolved: boolean; configured: boolean; mode: 'server-polling' | 'send-only' | null };
type Adapter = { readonly isPolling: boolean; readonly pollRetiring: boolean };

export function currentPolling(dir: string, topology: Topology, adapter?: Adapter) {
  const integrity = ProcessIntegrity.getInstance();
  if (!integrity || !validVersion(integrity.runningVersion) || !topology.resolved || !topology.configured
      || (topology.mode !== 'server-polling' && topology.mode !== 'send-only')
      || !adapter || adapter.pollRetiring !== false || typeof adapter.isPolling !== 'boolean') return null;
  const sampledAt = Date.now();
  return {
    sampledAt, pid: process.pid, bootedAt: integrity.bootedAt, version: integrity.runningVersion,
    mode: topology.mode, polling: adapter.isPolling, lifeline: readSample(dir, sampledAt),
  };
}
