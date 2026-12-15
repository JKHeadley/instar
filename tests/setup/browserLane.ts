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
 *
 * WARM-UP. After taking the lane, useBrowserLane() starts and closes one throwaway
 * Chrome (warmChrome()) before the file's own cases run. The first Chrome start in a
 * loaded CI worker is cold (binary, frameworks and fonts not yet paged in) and took
 * 20-41s, past the 30s launch cap, so whichever case happened to run first failed with
 * cdp-timeout:Target.setAutoAttach while every later launch in the same file took
 * 1-5s. passkey-browser-fixture.test.ts got its own warm-up for this on 2026-11-26
 * (#4000) and stopped failing; on 2026-12-14 web-chat-durable-outbox-alive.test.ts,
 * which had none, failed its first case the same way at 32.7s (run 49192203639, node
 * 20 shard 3/4) and its five later cases passed in 1-2s. Doing it here covers every
 * file that joins the lane, including ones written later.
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
      if (isDenied(err) && lockPath !== localLockPath()) { lockPath = localLockPath(); continue; }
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
    await warmChrome();
  }, BROWSER_LANE_WAIT_MS + CHROME_WARMUP_MS + 30_000);
  afterAll(() => { teardown?.(); teardown = null; });
}

/** The most a warm-up may take before the file's cases start anyway. */
export const CHROME_WARMUP_MS = 90_000;

/** The one browser the warm-up starts. Matches ChromeCdpReloginBrowser's open/close. */
export interface WarmableBrowser {
  open(url: string): Promise<unknown>;
  close(): Promise<unknown>;
}

export interface WarmChromeOptions {
  /** Defaults to resolveChromeExecutable(); null means no system Chrome, so nothing to warm. */
  chromePath?: () => string | null;
  /** Defaults to a passkey-mode (pipe) ChromeCdpReloginBrowser, the transport that timed out. */
  createBrowser?: (userDataDir: string) => Promise<WarmableBrowser>;
  timeoutMs?: number;
}

/**
 * Start one throwaway headless Chrome and close it, so the cold first start is paid
 * here and not by whichever test case runs first. Never throws: a warm-up that fails
 * or overruns is not a test result, and every case still launches its own browser and
 * fails on its own if Chrome is really broken. Call it only while holding the lane.
 */
export async function warmChrome(o: WarmChromeOptions = {}): Promise<void> {
  let chromePath = o.chromePath;
  let createBrowser = o.createBrowser;
  if (!chromePath || !createBrowser) {
    // Loaded lazily so files that only test the lane lock never load the browser module.
    const mod = await import('../../src/core/ChromeCdpReloginBrowser.js');
    chromePath ??= mod.resolveChromeExecutable;
    createBrowser ??= async (userDataDir) => new mod.ChromeCdpReloginBrowser({
      userDataDir, headless: true, passkeyMode: true, launchTimeoutMs: 30_000, extraChromeArgs: TEST_CHROME_ARGS,
    });
  }
  if (chromePath() === null) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-lane-warm-'));
  let browser: WarmableBrowser | null = null;
  let timer: NodeJS.Timeout | undefined;
  try {
    browser = await createBrowser(dir);
    const opening = browser.open('about:blank');
    opening.catch(() => {}); // @silent-fallback-ok — an overrun warm-up's late rejection is not a result
    await Promise.race([
      opening,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('chrome-warmup-timeout')), o.timeoutMs ?? CHROME_WARMUP_MS); }),
    ]);
  } catch {
    // @silent-fallback-ok — warm-up only; real Chrome failures surface in the file's own cases
  } finally {
    if (timer) clearTimeout(timer);
    if (browser) await browser.close().catch(() => {}); // @silent-fallback-ok — throwaway browser
    await SafeFsExecutor.safeRm(dir, { recursive: true, force: true, maxRetries: 3, operation: OP }).catch(() => {}); // @silent-fallback-ok — tmp profile
  }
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
