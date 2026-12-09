/**
 * Build the shared dist/ at most once at a time, and judge it fresh by a stamp
 * written only after a build finished.
 *
 * WHY. Local Verify and `npm run test:all`-style runs start the unit, integration
 * and e2e lanes side by side in ONE checkout, and every lane's globalSetup asked
 * "is dist/ fresh?" by the mtime of one file (dist/core/cartographerDetect.worker.js).
 * Two lanes could both decide "stale" and both run tsc into dist/, and a lane that
 * asked while another lane's tsc was midway saw the worker already rewritten,
 * called dist "fresh", and started importing half-written modules: "does not
 * provide an export named ..." (nuke-c-min, codex-connect-cli,
 * recovery-installation-lifecycle) and "fixture-build-changed-during-snapshot"
 * (conversation-graph-live-fixture, local-verify-lifecycle). Each one cost a whole
 * full run.
 *
 * WHAT. One lock per checkout around the decide-and-build step, and a stamp that
 * records the identity of the compiled sources (path, size and mtime of every
 * src .ts file). A stamp that matches answers "fresh" with no lock and no build.
 * Anything else takes the lock, then decides again:
 *   - the stamp now matches (another lane just built): fresh, no build;
 *   - no build of ours was in flight and dist/ is newer than every source (it was
 *     built by `npm run build` or Local Verify before the lanes started): adopt it
 *     and write the stamp, no build. This keeps the old rule's cost;
 *   - otherwise build, with the stamp saying "building" until tsc returns, so a
 *     build that died midway is never adopted as fresh.
 *
 * The lock and stamp live in the OS temp folder, keyed by the checkout path: the
 * destructive-operation guard refuses deletes inside the source tree, and dist/ is
 * packed into the npm package, so neither can live beside dist/.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** The stamp's content while a build is running. Never equal to a source identity. */
export const BUILDING = 'building';

const OP = 'tests/setup/distBuildLock.ts';

/** Where one checkout keeps its lock and stamp. */
export function distStateDir(root: string): string {
  let real = root;
  try { real = fs.realpathSync(root); } catch { /* use the path as given */ }
  const key = crypto.createHash('sha256').update(real).digest('hex').slice(0, 16);
  return path.join(os.tmpdir(), `instar-test-dist-${key}`);
}

/** Identity of the compiled sources, and the newest source mtime, in one walk. */
export function scanSrc(srcDir: string): { identity: string; newestMtimeMs: number } {
  const rows: string[] = [];
  let newestMtimeMs = 0;
  const walk = (dir: string): void => {
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.ts')) {
        try {
          const st = fs.statSync(p);
          rows.push(`${path.relative(srcDir, p)}\t${st.size}\t${st.mtimeMs}`);
          newestMtimeMs = Math.max(newestMtimeMs, st.mtimeMs);
        } catch { /* vanished mid-walk */ }
      }
    }
  };
  walk(srcDir);
  rows.sort();
  return { identity: crypto.createHash('sha256').update(rows.join('\n')).digest('hex'), newestMtimeMs };
}

function readStamp(stampPath: string): string | null {
  try { return fs.readFileSync(stampPath, 'utf-8').trim(); } catch { return null; }
}

/** Write through a temp file and a rename, so a reader never sees half a stamp. */
function writeStamp(stampPath: string, value: string): void {
  const tmp = `${stampPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, value);
  fs.renameSync(tmp, stampPath);
}

function pidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export interface LockOptions {
  /** Defaults to a blocking sleep; tests inject one that plays the other lane. */
  sleep?: (ms: number) => void;
  /** Defaults to signal 0. */
  isAlive?: (pid: number) => boolean;
  /** How long to wait for a live holder before failing loudly. Default 20 minutes. */
  timeoutMs?: number;
  pollMs?: number;
}

/** A lock whose holder is dead, or that never got a pid written and is over 30 s old. */
function lockIsStale(lockPath: string, isAlive: (pid: number) => boolean): boolean {
  let text: string;
  let mtimeMs: number;
  try {
    text = fs.readFileSync(lockPath, 'utf-8').trim();
    mtimeMs = fs.statSync(lockPath).mtimeMs;
  } catch { return false; } // released between our open and our read: just retry the open
  const pid = Number.parseInt(text, 10);
  if (Number.isInteger(pid) && pid > 0) return !isAlive(pid);
  return Date.now() - mtimeMs > 30_000;
}

function removeLock(lockPath: string): void {
  try { SafeFsExecutor.safeUnlinkSync(lockPath, { operation: OP }); } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
}

/** Run `fn` while holding an O_EXCL lock file; a lock from a dead process is taken over. */
export function withExclusiveLock<T>(lockPath: string, opts: LockOptions, fn: () => T): T {
  const sleep = opts.sleep ?? sleepSync;
  const isAlive = opts.isAlive ?? pidAlive;
  const deadline = Date.now() + (opts.timeoutMs ?? 20 * 60_000);
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try { fs.writeSync(fd, String(process.pid)); } finally { fs.closeSync(fd); }
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
    if (lockIsStale(lockPath, isAlive)) { removeLock(lockPath); continue; }
    if (Date.now() >= deadline) {
      throw new Error(`dist/ build lock ${lockPath} is still held by a live process; refusing to build dist/ beside it`);
    }
    sleep(opts.pollMs ?? 500);
  }
  try {
    return fn();
  } finally {
    // Release only our own lock, never one a takeover handed to someone else.
    if (readStamp(lockPath) === String(process.pid)) removeLock(lockPath);
  }
}

export interface EnsureDistOptions extends LockOptions {
  srcDir: string;
  /** A file the build emits; dist/ without it is never fresh. */
  distMarker: string;
  stateDir: string;
  build: () => void;
}

export type DistDecision = 'fresh' | 'adopted' | 'built';

export function ensureDistBuiltOnce(o: EnsureDistOptions): DistDecision {
  const stampPath = path.join(o.stateDir, 'stamp');
  const markerExists = (): boolean => fs.existsSync(o.distMarker);
  // Fast path, no lock: a stamp is written only after a finished build.
  if (readStamp(stampPath) === scanSrc(o.srcDir).identity && markerExists()) return 'fresh';
  return withExclusiveLock(path.join(o.stateDir, 'build.lock'), o, () => {
    const src = scanSrc(o.srcDir);
    const stamp = readStamp(stampPath);
    if (stamp === src.identity && markerExists()) return 'fresh';
    if (stamp !== BUILDING && markerExists() && fs.statSync(o.distMarker).mtimeMs >= src.newestMtimeMs) {
      writeStamp(stampPath, src.identity);
      return 'adopted';
    }
    writeStamp(stampPath, BUILDING);
    o.build();
    // The identity read BEFORE the build: a source edited during tsc makes the next run rebuild.
    writeStamp(stampPath, src.identity);
    return 'built';
  });
}
