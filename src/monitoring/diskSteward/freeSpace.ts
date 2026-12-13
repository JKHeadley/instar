/**
 * Free disk space that counts what macOS will reclaim on demand.
 *
 * On macOS, `statfs` free space (bavail) leaves out "purgeable" space: local
 * Time Machine snapshots and caches the system clears the moment something
 * needs the room. A Mac holding the owner's hourly snapshots can read 48 GB
 * free by statfs while the system reports about 200 GB available for important
 * use, and the Disk Steward levels and the upload floor then call a healthy
 * machine critical.
 *
 * This reader returns the system's "available for important use" capacity
 * (NSURLVolumeAvailableCapacityForImportantUsageKey, read through the stock
 * `osascript -l JavaScript` bridge) as `free`, and keeps the plain statfs
 * figure alongside as `plainFree`. The system figure is read in the background
 * and cached; a caller is never blocked on it. Whenever there is no fresh
 * system reading (not macOS, first call, the read failed or timed out) `free`
 * is the plain figure and `source` says 'plain'.
 *
 * Scope: Disk Steward levels and the app-media upload floor only. Anything that
 * decides whether a test run may START keeps reading plain free space until it
 * is shown that purgeable space is released fast enough under a running full
 * (operator ruling, 2026-12-06): a run must never fail mid-way waiting for the
 * system to purge.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';

export type FreeSource = 'important-usage' | 'plain';

export interface FreeSpaceReading {
  /** Bytes to use for levels and floors. */
  free: number;
  total: number;
  /** Plain statfs free bytes (bavail × bsize), always reported. */
  plainFree: number;
  source: FreeSource;
}

export type ImportantUsageProbe = (volumePath: string, done: (bytes: number | null) => void) => void;

export interface FreeSpaceReaderOptions {
  platform?: NodeJS.Platform;
  now?: () => number;
  /** A system reading younger than this is used as-is. */
  freshMs?: number;
  /** How long the probe may run before it counts as failed. */
  probeTimeoutMs?: number;
  statfs?: (volumePath: string) => { free: number; total: number } | null;
  probe?: ImportantUsageProbe;
}

const JXA = [
  'function run(argv) {',
  '  ObjC.import("Foundation");',
  '  var u = $.NSURL.fileURLWithPath(argv[0]);',
  '  var r = Ref();',
  '  if (!u.getResourceValueForKeyError(r, $.NSURLVolumeAvailableCapacityForImportantUsageKey, null)) return "";',
  '  return String(r[0].js);',
  '}',
].join('\n');

export function plainStatfs(volumePath: string): { free: number; total: number } | null {
  try {
    const s = fs.statfsSync(volumePath);
    return { free: Number(s.bavail) * Number(s.bsize), total: Number(s.blocks) * Number(s.bsize) };
  } catch { return null; } // @silent-fallback-ok — the caller reports an unreadable volume
}

export function osascriptProbe(timeoutMs: number): ImportantUsageProbe {
  return (volumePath, done) => {
    try {
      execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', JXA, volumePath], { timeout: timeoutMs }, (err, stdout) => {
        if (err) return done(null);
        done(parseImportantUsage(String(stdout)));
      });
    } catch { done(null); } // @silent-fallback-ok — no reading means the plain figure is used
  };
}

/** A positive whole number of bytes, or null. */
export function parseImportantUsage(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Math.floor(Number(t));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function createFreeSpaceReader(opts: FreeSpaceReaderOptions = {}): (volumePath: string) => FreeSpaceReading | null {
  const platform = opts.platform ?? process.platform;
  const now = opts.now ?? (() => Date.now());
  const freshMs = opts.freshMs ?? 10 * 60_000;
  const statfs = opts.statfs ?? plainStatfs;
  const probe = opts.probe ?? osascriptProbe(opts.probeTimeoutMs ?? 5_000);
  const cache = new Map<string, { bytes: number; at: number }>();
  const inFlight = new Set<string>();

  const refresh = (volumePath: string): void => {
    if (inFlight.has(volumePath)) return;
    inFlight.add(volumePath);
    probe(volumePath, (bytes) => {
      inFlight.delete(volumePath);
      if (bytes === null) { cache.delete(volumePath); return; }
      cache.set(volumePath, { bytes, at: now() });
    });
  };

  return (volumePath) => {
    const plain = statfs(volumePath);
    if (!plain) return null;
    if (platform !== 'darwin') return { free: plain.free, total: plain.total, plainFree: plain.free, source: 'plain' };
    const hit = cache.get(volumePath);
    const fresh = !!hit && now() - hit.at < freshMs;
    if (!fresh) refresh(volumePath);
    if (!hit || !fresh || hit.bytes > plain.total) return { free: plain.free, total: plain.total, plainFree: plain.free, source: 'plain' };
    return { free: hit.bytes, total: plain.total, plainFree: plain.free, source: 'important-usage' };
  };
}

let shared: ((volumePath: string) => FreeSpaceReading | null) | null = null;

/** The process-wide reader (one cache, one probe in flight per volume). */
export function readFreeSpace(volumePath: string): FreeSpaceReading | null {
  if (!shared) shared = createFreeSpaceReader();
  return shared(volumePath);
}
