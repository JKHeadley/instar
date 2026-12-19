/**
 * The browser lane: one real-Chrome test file at a time on this machine.
 *
 * WHY. Local Verify runs the integration lane as 2 vitest processes and the e2e
 * lane as 3, beside the parallel unit lane, and a pre-push run or a second
 * checkout can start beside that. Each lane is file-serial inside its own process
 * (fileParallelism: false), but nothing stopped two processes from each starting
 * headless Chrome at the same moment. Under that load Chrome misses its deadlines
 * (cdp-timeout:Target.setAutoAttach, chrome-launch-timeout, an empty page read
 * right after Page.navigate) and a file that passes alone goes red, failing the
 * whole shared run for a PR that never touched a browser.
 *
 * WHAT. A file that starts a real Chrome calls useBrowserLane() once, at top
 * level. Its beforeAll takes an O_EXCL lock file (browserLaneLockPath()) and its
 * afterAll gives it back, so the file's Chrome launches never overlap another
 * lane file's. The lock is per machine user, not per checkout or per TMPDIR,
 * because Chrome processes from two checkouts or two Local Verify lane processes
 * compete for the same CPU. A lock whose holder
 * process is dead is taken over; a lock this process already holds (a reused
 * worker whose release was missed) is kept; a live holder past the wait fails the
 * file loudly with its pid. Same lock-file shape as tests/setup/distBuildLock.ts,
 * but async, because the lane is held across a whole file rather than one call.
 *
 * JOIN. A new test file that launches a real Chrome (ChromeCdpReloginBrowser,
 * PlainChromeReloginBrowser, or any Chrome binary) adds, right after its imports:
 *
 *   import { TEST_CHROME_ARGS, useBrowserLane } from '../setup/browserLane.js';
 *   useBrowserLane();
 *
 * and passes `extraChromeArgs: TEST_CHROME_ARGS` to every browser it constructs.
 *
 * Files that only script a fake CDP `send` (no Chrome process) do not join.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/setup/browserLane.ts';

/**
 * Switches every test-launched Chrome gets, so it never touches the macOS system keychain.
 * On 10 Dec 2026 a headless test Chrome found no keychain under the run's temporary home and
 * macOS put a "Keychain Not Found" dialog (with "Reset To Defaults") in front of the person
 * at the Laptop. The same pair puppeteer and playwright pass by default.
 */
export const TEST_CHROME_ARGS: readonly string[] = Object.freeze(['--use-mock-keychain', '--password-store=basic']);

/** How long a file waits for another file's Chrome to finish before failing. */
export const BROWSER_LANE_WAIT_MS = 15 * 60_000;

/**
 * One path per machine user. NOT os.tmpdir(): Local Verify gives every lane
 * process its own TMPDIR, so a lock there would never be shared. On POSIX it is
 * /tmp plus the uid; elsewhere the temp folder.
 */
export function browserLaneLockPath(): string {
  const dir = process.platform === 'win32'
    ? path.join(os.tmpdir(), 'instar-test-browser-lane')
    : path.join('/tmp', `instar-test-browser-lane-${os.userInfo().uid}`);
  return path.join(dir, 'chrome.lock');
}

/** Where a sandbox that refuses the shared folder takes the lane: unshared, but the file still runs. */
function localLockPath(): string {
  return path.join(os.tmpdir(), 'instar-test-browser-lane', 'chrome.lock');
}

function isDenied(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException).code;
  return code === 'EPERM' || code === 'EACCES' || code === 'EROFS';
}

export interface BrowserLaneOptions {
  lockPath?: string;
  waitMs?: number;
  pollMs?: number;
  /** Defaults to signal 0; tests inject one that plays a live or dead holder. */
  isAlive?: (pid: number) => boolean;
}

function pidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function readHolder(lockPath: string): string | null {
  try { return fs.readFileSync(lockPath, 'utf-8').trim(); } catch { return null; }
}

function removeLock(lockPath: string): void {
  try { SafeFsExecutor.safeUnlinkSync(lockPath, { operation: OP }); } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
}

/** A dead holder, or a lock that never got a pid written and is over 30 s old. */
function holderIsStale(holder: string, lockPath: string, isAlive: (pid: number) => boolean): boolean {
  const pid = Number.parseInt(holder, 10);
  if (Number.isInteger(pid) && pid > 0) return !isAlive(pid);
  try { return Date.now() - fs.statSync(lockPath).mtimeMs > 30_000; } catch { return false; }
}

/** Wait for the lane, take it, and return the function that gives it back. */
export async function acquireBrowserLane(o: BrowserLaneOptions = {}): Promise<() => void> {
  let lockPath = o.lockPath ?? browserLaneLockPath();
  const isAlive = o.isAlive ?? pidAlive;
  const me = String(process.pid);
  const deadline = Date.now() + (o.waitMs ?? BROWSER_LANE_WAIT_MS);
  for (;;) {
    try {
      fs.mkdirSync(path.dirname(lockPath), { recursive: true });
      const fd = fs.openSync(lockPath, 'wx');
      try { fs.writeSync(fd, me); } finally { fs.closeSync(fd); }
      break;
    } catch (err) {
      // A private fallback would allow two paired test processes to run Chrome together.
      if (isDenied(err) && process.env.LOCAL_VERIFY_SLOT === undefined && lockPath !== localLockPath()) { lockPath = localLockPath(); continue; }
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
    const holder = readHolder(lockPath);
    if (holder === null) continue; // released between our open and our read
    if (holder === me) break;
    if (holderIsStale(holder, lockPath, isAlive)) {
      // Remove only the stale lock we judged, never one a racing waiter just took.
      if (readHolder(lockPath) === holder) removeLock(lockPath);
      continue;
    }
    if (Date.now() >= deadline) {
      throw new Error(`browser lane ${lockPath} is still held by pid ${holder || '(none written)'}; refusing to start Chrome beside it`);
    }
    await new Promise((resolve) => setTimeout(resolve, o.pollMs ?? 500));
  }
  // Release only our own lock, never one a takeover handed to someone else.
  return () => { if (readHolder(lockPath) === me) removeLock(lockPath); };
}

/**
 * Hold the browser lane for the whole calling test file. Call once, at top level.
 * The lane is given back at afterAll, or when the process exits without reaching it.
 * No signal handler is installed: a runner that catches SIGINT/SIGTERM to cancel keeps
 * the lane through its own teardown, and a worker killed outright leaves a lock whose
 * dead pid the next waiter takes over (holderIsStale).
 */
export function useBrowserLane(): void {
  let teardown: (() => void) | null = null;
  beforeAll(async () => {
    teardown = holdUntilTeardown(await acquireBrowserLane());
  }, BROWSER_LANE_WAIT_MS + 30_000);
  afterAll(() => { teardown?.(); teardown = null; });
}

type ExitProcess = Pick<NodeJS.Process, 'once' | 'removeListener'>;

/**
 * Keep a taken lane until teardown or process exit, whichever comes first, and release
 * it once. Returns the teardown (the afterAll path), which also removes the exit listener.
 */
export function holdUntilTeardown(release: () => void, proc: ExitProcess = process): () => void {
  let held = true;
  const releaseOnce = () => {
    if (!held) return;
    held = false;
    proc.removeListener('exit', releaseOnce);
    release();
  };
  proc.once('exit', releaseOnce);
  return releaseOnce;
}
