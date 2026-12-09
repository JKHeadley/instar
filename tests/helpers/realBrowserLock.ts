// safe-git-allow: removes only its own lock file (one fixed per-user path under /tmp), and only when the row in it is its own or a proven-stale holder.
// One real browser at a time per machine, across every test runner.
//
// Suites that start a real Chrome (passkey fixtures, the web-chat outbox, the CDP re-login
// browser) fail with timeouts when two of them run side by side on one machine: on the Mac
// Mini on 7 Dec 2026 two screens in a row went red that way (#4325's six web-chat
// timeouts, a passkey setup failure) while another screen overlapped. The Mini starts tests
// from several scripts and from ad-hoc sessions, so a lock in any one script would miss the
// others. The lock lives here instead: a file that starts real Chrome calls
// useRealBrowserLock() at its top level, and the ratchet test
// (tests/unit/real-browser-lock-ratchet.test.ts) fails any such file that does not.
//
// The lock is one file per OS user at a fixed /tmp path, so it does not depend on TMPDIR
// (screen scripts set their own). It is held from the file's beforeAll to its afterAll. A
// second file waits, printing one line saying who holds it, for up to 20 minutes
// (TEST_REAL_BROWSER_LOCK_WAIT_MS), then fails with that holder named. A holder whose
// process is gone, or whose pid now belongs to a different process (start time differs),
// is cleared. Files without a real browser never touch the lock.

import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import { afterAll, beforeAll } from 'vitest';
import { gatherPidEvidence, selfProcessFingerprint } from '../../src/core/hostTestRunnerSemaphore.js';

export interface RealBrowserLockHolder {
  pid: number;
  token: string;
  startedAt: string;
  file: string;
  since: string;
}

const DEFAULT_WAIT_MS = 20 * 60_000;
const POLL_MS = 1_000;

export function realBrowserLockPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.TEST_REAL_BROWSER_LOCK_PATH || `/tmp/instar-test-real-browser-${os.userInfo().uid}.lock`;
}

function readHolder(lockPath: string): RealBrowserLockHolder | null {
  try {
    const h = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as RealBrowserLockHolder;
    return Number.isInteger(h.pid) && typeof h.token === 'string' ? h : null;
  } catch {
    return null; // missing, or caught between create and write: the caller retries
  }
}

/** True when the holder's process is gone, or its pid now names a different process. */
export function holderIsStale(
  h: RealBrowserLockHolder,
  alive: (pid: number) => boolean = pidAlive,
  startOf: (pid: number) => number | null = (pid) => gatherPidEvidence([pid], alive).startMs.get(pid) ?? null,
): boolean {
  if (h.pid === process.pid) return false; // another worker thread of this same process holds it
  if (!alive(h.pid)) return true;
  if (!h.startedAt) return false;
  const now = startOf(h.pid); // null when unreadable: kept as live (never clear on doubt)
  const then = Date.parse(h.startedAt);
  return now != null && Number.isFinite(then) && Math.abs(now - then) > 2_000;
}

function pidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Take the machine's real-browser lock. Resolves with a release function. */
export async function acquireRealBrowserLock(file: string, opts: { waitMs?: number; lockPath?: string; log?: (s: string) => void } = {}): Promise<() => void> {
  const lockPath = opts.lockPath ?? realBrowserLockPath();
  const waitMs = opts.waitMs ?? (Number(process.env.TEST_REAL_BROWSER_LOCK_WAIT_MS) || DEFAULT_WAIT_MS);
  const log = opts.log ?? ((s: string) => process.stderr.write(s + '\n'));
  const me: RealBrowserLockHolder = {
    pid: process.pid, token: crypto.randomUUID(), startedAt: selfProcessFingerprint().startedAt, file, since: '',
  };
  const deadline = Date.now() + waitMs;
  let announced = false;
  for (;;) {
    try {
      me.since = new Date().toISOString();
      const fd = fs.openSync(lockPath, 'wx', 0o600);
      try { fs.writeSync(fd, JSON.stringify(me)); } finally { fs.closeSync(fd); }
      if (announced) log(`[real-browser-lock] ${file} took the lock after waiting`);
      return () => {
        const h = readHolder(lockPath);
        if (h && h.token === me.token) { try { fs.unlinkSync(lockPath); } catch { /* already gone */ } }
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    const holder = readHolder(lockPath);
    if (holder && holderIsStale(holder)) {
      // Clear only the exact stale row we read, so a fresh holder that just replaced it survives.
      const again = readHolder(lockPath);
      if (again && again.token === holder.token) { try { fs.unlinkSync(lockPath); } catch { /* raced */ } }
      continue;
    }
    if (Date.now() >= deadline) {
      throw new Error(`real-browser lock: ${file} waited ${Math.round(waitMs / 1000)} s for ${lockPath}, held by ${holder ? `${holder.file} (pid ${holder.pid}, since ${holder.since})` : 'an unreadable holder'}. Real-Chrome suites on one machine run one at a time.`);
    }
    if (!announced && holder) {
      announced = true;
      log(`[real-browser-lock] ${file} waits: ${holder.file} (pid ${holder.pid}) holds the real browser since ${holder.since}`);
    }
    await sleep(POLL_MS);
  }
}

/**
 * Call once at the top level of a test file that starts a real browser, with the file's
 * repo-relative path. Holds the machine's real-browser lock from beforeAll to afterAll.
 */
export function useRealBrowserLock(file: string): void {
  let release: (() => void) | null = null;
  let unhook: (() => void) | null = null;
  const waitMs = Number(process.env.TEST_REAL_BROWSER_LOCK_WAIT_MS) || DEFAULT_WAIT_MS;
  const releaseOnce = () => { release?.(); release = null; };
  beforeAll(async () => { release = await acquireRealBrowserLock(file, { waitMs }); unhook = releaseOnSignals(releaseOnce); }, waitMs + 30_000);
  afterAll(() => { unhook?.(); unhook = null; releaseOnce(); });
  process.once('exit', releaseOnce);
}

type SignalProcess = Pick<NodeJS.Process, 'on' | 'removeListener' | 'listenerCount'>;

/**
 * Releases the lock when the worker is stopped by SIGTERM, SIGINT or SIGHUP. A signal does not run
 * 'exit' listeners, so a stopped worker used to leave its lock file behind (seen on the M5,
 * 7 Dec 2026). The next waiter then had to detect it as stale. After releasing, the handler
 * removes itself, and re-raises the signal when no other listener remains, so the process still
 * stops as it would have. Returns a function that removes the handlers (used at afterAll).
 */
export function releaseOnSignals(
  release: () => void,
  deps: { proc?: SignalProcess; kill?: (signal: NodeJS.Signals) => void } = {},
): () => void {
  const proc = deps.proc ?? process;
  const kill = deps.kill ?? ((signal: NodeJS.Signals) => { process.kill(process.pid, signal); });
  const handlers = new Map<NodeJS.Signals, () => void>();
  const off = () => { for (const [signal, handler] of handlers) proc.removeListener(signal, handler); handlers.clear(); };
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as NodeJS.Signals[]) {
    const handler = () => {
      off();
      try { release(); } catch { /* @silent-fallback-ok: a dead holder is detected as stale by the next waiter */ }
      if (proc.listenerCount(signal) === 0) kill(signal);
    };
    handlers.set(signal, handler);
    proc.on(signal, handler);
  }
  return off;
}
