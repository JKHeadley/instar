/**
 * The shadow-install swap lock (docs/specs/held-in-service-copy.md, "Serialized with installs").
 *
 * Every writer that renames the active install (UpdateChecker's promotion, rollback and
 * interrupted-promotion recovery) and every step that publishes or retires a held copy of it
 * runs inside one short exclusive lock, `shadow-install.swap.lock`. Each swap also writes a new
 * random generation token, `state/shadow-install-generation`, inside the lock BEFORE renaming, so
 * a reader that recorded the token before a long copy can tell that the install was switched away
 * and back even when the same folder (the same inode) is active again.
 *
 * `acquireFileLock` is the one lock routine, shared with the held-copy pass's use of the restore
 * helper's lock (instar-shadow-restore.mjs `takeLock`), and it follows that helper's protocol:
 *   - create-if-absent by hard-linking a fully written temp file (so the content appears at once);
 *   - a stale lock is judged on one snapshot and taken over only inside a serialized takeover
 *     gate (`<lock>.takeover`, a directory made with mkdir), and only if what was moved aside is
 *     that snapshot;
 *   - a holder releases only a lock whose content is its own;
 *   - every retry passes the deadline check, so the wait is always bounded;
 *   - a lock path that is not a regular file, or that cannot be read, is unsafe: the caller fails
 *     closed and changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { readBoundedSync, readSmallTextSync } from './boundedRead.js';

/** Lock files hold one short line. */
const LOCK_MAX = 4096;

export const SWAP_LOCK_NAME = 'shadow-install.swap.lock';
export const SWAP_GENERATION_REL = path.join('state', 'shadow-install-generation');
const WAIT_MS = 5_000;
/** Swap lock: a holder whose pid cannot be read is judged stale only after this age. A known live holder is never evicted. */
const SWAP_INVALID_STALE_MS = 2 * 60_000;
/** A takeover gate older than this was left by a contender killed mid-takeover (a takeover takes milliseconds). Same as the helper. */
const TAKEOVER_STALE_MS = 60_000;
/** Quick retries right after a lock vanished or was taken over; every other retry waits and checks the deadline. */
const QUICK_RETRIES = 3;

export class ShadowSwapBusyError extends Error {
  constructor(holder: string) { super(`another install swap or held-copy step holds the lock (${holder.trim().slice(0, 60)})`); }
}

/** The lock or the generation file is in a state no writer creates: fail closed, change nothing. */
export class ShadowSwapUnsafeError extends Error {
  constructor(what: string) { super(`refusing to proceed: ${what}`); }
}

function sleepSync(ms: number): void {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const mono = () => Number(process.hrtime.bigint() / 1_000_000n);
const code = (err: unknown) => (err as NodeJS.ErrnoException | null)?.code;

/** The pid's state: 'dead' only on ESRCH; EPERM means it runs under another user. */
function holderState(content: string): 'alive' | 'dead' | 'unknown' {
  const field = String(content).split(' ')[0].trim();
  const pid = Number.parseInt(field, 10);
  if (!Number.isInteger(pid) || pid <= 0 || String(pid) !== field) return 'unknown';
  try { process.kill(pid, 0); return 'alive'; } catch (err) { return code(err) === 'ESRCH' ? 'dead' : 'alive'; }
}

function tryCreate(lock: string, mine: string): boolean {
  const tmp = `${lock}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(tmp, mine, { mode: 0o600, flag: 'wx' });
  try {
    fs.linkSync(tmp, lock);
    return true;
  } catch (err) {
    if (code(err) === 'EEXIST') return false;
    if (!['EPERM', 'ENOTSUP', 'ENOSYS', 'EOPNOTSUPP'].includes(code(err) ?? '')) throw err;
    // No hard links on this filesystem: exclusive create. Its content can briefly read empty,
    // which the staleness rule below treats as an unknown holder, never as a dead one.
    try {
      const fd = fs.openSync(lock, 'wx', 0o600);
      try { fs.writeSync(fd, mine); } finally { fs.closeSync(fd); }
      return true;
    } catch (err2) {
      if (code(err2) === 'EEXIST') return false;
      throw err2;
    }
  } finally {
    try { SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'shadowSwapLock:temp' }); } catch { /* @silent-fallback-ok: our own temp file */ }
  }
}

/** One contender at a time judges and removes a stale lock (the helper's enterTakeover). */
function enterTakeover(lock: string): boolean {
  const dir = `${lock}.takeover`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { fs.mkdirSync(dir, { mode: 0o700 }); return true; } catch (err) { if (code(err) !== 'EEXIST') throw new ShadowSwapUnsafeError(`takeover gate: ${code(err) ?? String(err)}`); }
    if (attempt === 1) return false;
    let st: fs.Stats;
    try { st = fs.lstatSync(dir); } catch (err) { if (code(err) === 'ENOENT') continue; throw new ShadowSwapUnsafeError(`takeover gate unreadable: ${code(err)}`); }
    if (!st.isDirectory()) throw new ShadowSwapUnsafeError('takeover gate is not a directory');
    if (Date.now() - st.mtimeMs < TAKEOVER_STALE_MS) return false;
    try { SafeFsExecutor.safeRmdirSync(dir, { operation: 'shadowSwapLock:stale-takeover-gate' }); } catch (err) { if (code(err) !== 'ENOENT') return false; }
  }
  return false;
}

function leaveTakeover(lock: string): void {
  try { SafeFsExecutor.safeRmdirSync(`${lock}.takeover`, { operation: 'shadowSwapLock:leave-takeover' }); } catch { /* @silent-fallback-ok: the gate is ours; a later contender clears a leftover by age */ }
}

export interface FileLockOptions {
  /** Longest wait for a busy lock, on a monotonic clock. 0 = one attempt plus a takeover check. */
  waitMs: number;
  /** Age after which a lock is stale. */
  staleMs: number;
  /**
   * true: a lock older than staleMs is stale even with a live holder (the restore helper's rule,
   * whose holders are bounded runs). false: a live holder is never evicted on age; only a holder
   * whose pid cannot be read is judged by age.
   */
  evictLiveOnAge: boolean;
}

type Judgement = 'busy' | 'gone' | 'took-over';

function judge(lock: string, opts: FileLockOptions): Judgement {
  const snapshot = (): { content: string; mtimeMs: number } | null => {
    let st: fs.Stats;
    try { st = fs.lstatSync(lock); } catch (err) { if (code(err) === 'ENOENT') return null; throw new ShadowSwapUnsafeError(`lock unreadable: ${code(err)}`); }
    if (!st.isFile()) throw new ShadowSwapUnsafeError('the lock path is not a regular file');
    // The path can change between the lstat and the read: the read checks the opened descriptor.
    const r = readBoundedSync(lock, LOCK_MAX);
    if (r.kind === 'absent') return null;
    if (r.kind === 'unsafe') throw new ShadowSwapUnsafeError(`lock unreadable: ${r.why}`);
    return { content: r.data.toString('utf8'), mtimeMs: st.mtimeMs };
  };
  const stale = (s: { content: string; mtimeMs: number }) => {
    const who = holderState(s.content);
    const old = Date.now() - s.mtimeMs >= opts.staleMs;
    if (who === 'dead') return true;
    if (who === 'alive') return opts.evictLiveOnAge && old;
    return old; // unknown holder (an empty or garbled lock): only by age, never at once
  };
  const first = snapshot();
  if (!first) return 'gone';
  if (!stale(first)) return 'busy';
  if (!enterTakeover(lock)) return 'busy';
  try {
    const snap = snapshot();
    if (!snap) return 'gone';
    if (!stale(snap)) return 'busy';
    const aside = `${lock}.stale-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    try { fs.renameSync(lock, aside); } catch (err) { if (code(err) === 'ENOENT') return 'gone'; throw new ShadowSwapUnsafeError(`could not move a stale lock aside: ${code(err)}`); }
    let moved: string | null = null;
    moved = readSmallTextSync(aside, LOCK_MAX); // absent or unsafe: treat as not ours
    if (moved !== snap.content) {
      try { fs.linkSync(aside, lock); } catch { /* someone holds it */ }
      try { SafeFsExecutor.safeUnlinkSync(aside, { operation: 'shadowSwapLock:put-back' }); } catch { /* @silent-fallback-ok: our renamed copy */ }
      return 'busy';
    }
    try { SafeFsExecutor.safeUnlinkSync(aside, { operation: 'shadowSwapLock:stale-aside' }); } catch { /* @silent-fallback-ok: our renamed copy */ }
    return 'took-over';
  } finally {
    leaveTakeover(lock);
  }
}

/**
 * Take `lock` with content `mine`. Throws ShadowSwapBusyError when it stays held past the wait,
 * ShadowSwapUnsafeError when the lock is in a state no writer makes (nothing is changed then).
 * Returns the release function, which removes the lock only while its content is still `mine`.
 */
export function acquireFileLock(lock: string, mine: string, opts: FileLockOptions): () => void {
  const deadline = mono() + opts.waitMs;
  let quick = 0;
  let lastHolder = '';
  for (;;) {
    if (tryCreate(lock, mine)) break;
    const j = judge(lock, opts);
    if (j !== 'busy' && quick < QUICK_RETRIES) { quick++; continue; }
    if (j === 'busy') lastHolder = readSmallTextSync(lock, LOCK_MAX) ?? lastHolder;
    if (mono() >= deadline) throw new ShadowSwapBusyError(lastHolder);
    sleepSync(Math.min(50, Math.max(1, deadline - mono())));
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try { if (readSmallTextSync(lock, LOCK_MAX) === mine) SafeFsExecutor.safeUnlinkSync(lock, { operation: 'shadowSwapLock:release' }); } catch { /* @silent-fallback-ok: never remove another holder's lock */ }
  };
}

/** Run `fn` holding the swap lock. Synchronous: the callers' critical sections are renames. */
export function withShadowSwapLock<T>(stateDir: string, fn: (stillHeld: () => boolean) => T, opts: { waitMs?: number } = {}): T {
  const lock = path.join(stateDir, SWAP_LOCK_NAME);
  const mine = `${process.pid} ${new Date().toISOString()} ${crypto.randomBytes(8).toString('hex')}\n`;
  const release = acquireFileLock(lock, mine, { waitMs: opts.waitMs ?? WAIT_MS, staleMs: SWAP_INVALID_STALE_MS, evictLiveOnAge: false });
  const stillHeld = () => readSmallTextSync(lock, LOCK_MAX) === mine;
  try {
    return fn(stillHeld);
  } finally {
    release();
  }
}

/** Generation token of a never-switched install. */
export const INITIAL_GENERATION = 'initial';

/**
 * The current swap generation token. A missing file is the initial generation; a file that
 * cannot be read or does not hold a token is unsafe (ShadowSwapUnsafeError): a reader must not
 * treat it as "unchanged".
 */
export function readSwapGeneration(stateDir: string): string {
  // Only a genuinely missing file is the initial generation; a link (dangling or not), a FIFO or
  // any other special file, or an oversized file is unsafe (boundedRead.ts never blocks on one).
  const r = readBoundedSync(path.join(stateDir, SWAP_GENERATION_REL), 256);
  if (r.kind === 'absent') return INITIAL_GENERATION;
  if (r.kind === 'unsafe') throw new ShadowSwapUnsafeError(`swap generation unreadable: ${r.why}`);
  const t = r.data.toString('utf8').trim();
  if (!/^[0-9a-f]{32}$/.test(t)) throw new ShadowSwapUnsafeError('swap generation is not a token');
  return t;
}

/**
 * Write a new random generation token. Call inside withShadowSwapLock, before the renames. It
 * never reads the old value, so a corrupt file never blocks an update: the new token differs
 * from anything a reader could have recorded.
 */
export function bumpSwapGeneration(stateDir: string): string {
  const file = path.join(stateDir, SWAP_GENERATION_REL);
  const next = crypto.randomBytes(16).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, next, { mode: 0o644 });
  fs.renameSync(tmp, file);
  return next;
}

/** UpdateChecker's swap wrapper: lock, confirm still held, new token, confirm again, then the renames. */
export function guardedSwap<T>(stateDir: string, renames: () => T): T {
  return withShadowSwapLock(stateDir, (stillHeld) => {
    if (!stillHeld()) throw new ShadowSwapBusyError('lock lost before the swap');
    bumpSwapGeneration(stateDir);
    if (!stillHeld()) throw new ShadowSwapBusyError('lock lost before the swap');
    return renames();
  });
}
