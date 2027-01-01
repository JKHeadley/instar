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
 * file that joins the lane, including ones written later. The warm-up fits inside the
 * hook's existing budget and is skipped when too little is left. A process that a closed
 * warm-up browser leaves behind on its private profile is ended: a starting Chrome can hang
 * with a copy of itself that never becomes a program of its own, and closing ends only the
 * browser (2026-12-31, one whole run red without a failed case). A warm-up browser that still
 * cannot be confirmed gone (no process left using its profile) stops the file and keeps the lane
 * until its process exits.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll } from 'vitest';
import { PASSKEY_SESSION_CHROME_ARGS } from '../../src/core/PasskeyBrowserPolicy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/setup/browserLane.ts';

// Chrome uses the last feature list. Test arguments follow the passkey policy
// in pipe launches, so carry its exclusions into the shared test list.
const passkeyExclusions = PASSKEY_SESSION_CHROME_ARGS.find(arg => arg.startsWith('--disable-features='));

/**
 * Switches every test-launched Chrome gets, so it never touches the macOS system keychain.
 * On 10 Dec 2026 a headless test Chrome found no keychain under the run's temporary home and
 * macOS put a "Keychain Not Found" dialog (with "Reset To Defaults") in front of the person
 * at the Laptop. The same pair puppeteer and playwright pass by default.
 * The last two switches keep fresh test profiles from fetching Chrome's optimization model.
 */
export const TEST_CHROME_ARGS: readonly string[] = Object.freeze(['--use-mock-keychain', '--password-store=basic',
  '--disable-background-networking', passkeyExclusions ? passkeyExclusions + ',OptimizationHints' : '--disable-features=OptimizationHints']);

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
  const hookMs = BROWSER_LANE_WAIT_MS + 30_000;
  beforeAll(async () => {
    const started = Date.now();
    teardown = holdUntilTeardown(await acquireBrowserLane());
    // The warm-up lives inside the hook's existing budget: whatever taking the lane left, less a
    // margin. With too little left it is skipped (warmChrome decides), never given more time.
    const left = hookMs - (Date.now() - started) - CHROME_WARMUP_HOOK_MARGIN_MS;
    const warm = await warmChrome({ timeoutMs: Math.min(CHROME_WARMUP_MS, left) });
    if (warm === 'uncertain') {
      // A warm-up browser that could not be confirmed closed may still be running. Keep the lane
      // until this process exits (holdUntilTeardown's exit listener gives it back then), so no
      // other file starts Chrome beside it, and stop this file here.
      teardown = null;
      throw new Error('browser lane: the warm-up Chrome was not confirmed closed; this file stops and keeps the lane until its process exits');
    }
  }, hookMs);
  afterAll(() => { teardown?.(); teardown = null; });
}

/** The most a warm-up may take, its cleanup included, before the file's cases start anyway. */
export const CHROME_WARMUP_MS = 90_000;
/** Kept back from the warm-up budget to confirm its browser is gone (a late start, a slow close, the exit check). */
export const CHROME_WARMUP_CLEANUP_MS = 20_000;
/** A warm-up left with less than this for the start itself is skipped, not attempted. */
export const CHROME_WARMUP_MIN_WORK_MS = 10_000;
/** How long processes of a closed warm-up browser may take to leave its profile before they are ended. */
export const CHROME_WARMUP_LEFTOVER_MS = 2_000;
/** Left unused at the end of the lane hook's budget. */
export const CHROME_WARMUP_HOOK_MARGIN_MS = 5_000;

/** The one browser the warm-up starts. Matches ChromeCdpReloginBrowser's open/close. */
export interface WarmableBrowser {
  open(url: string): Promise<unknown>;
  close(): Promise<unknown>;
}

/**
 * warmed: started, closed, and no process using its profile is left.
 * skipped: no system Chrome, not a POSIX system, or too little time to try.
 * failed: the start did not complete, and nothing it may have started is left.
 * uncertain: a browser may still be running (a creation or close did not settle in time, or a
 * process still uses the profile, or the process table could not be read).
 */
export type WarmChromeResult = 'warmed' | 'skipped' | 'failed' | 'uncertain';

interface BrowserModule {
  resolveChromeExecutable: () => string | null;
  createBrowser: (userDataDir: string) => WarmableBrowser;
}

export interface WarmChromeOptions {
  /** Defaults to resolveChromeExecutable(); null means no system Chrome, so nothing to warm. */
  chromePath?: () => string | null;
  /** Defaults to a passkey-mode (pipe) ChromeCdpReloginBrowser, the transport that timed out. */
  createBrowser?: (userDataDir: string) => Promise<WarmableBrowser>;
  /** Loads the browser module when chromePath or createBrowser is not given. Bounded by the start budget. */
  loadModule?: () => Promise<BrowserModule>;
  /**
   * Pids of processes whose command names `--user-data-dir=<dir>`, or null when the process
   * table cannot be read. This is the exit proof: a resolved close() alone is not, because
   * ChromeCdpReloginBrowser.close() does not report whether its child exited.
   */
  processesUsing?: (dir: string, timeoutMs: number) => number[] | null;
  /** Ends processes for good. Only given processes that use the warm-up's own private profile. */
  endProcesses?: (pids: number[]) => void;
  /** The whole warm-up, cleanup included, from the call. Defaults to CHROME_WARMUP_MS. */
  timeoutMs?: number;
  cleanupMs?: number;
  minWorkMs?: number;
  /** Defaults to a new folder under the temp folder. */
  makeDir?: () => string;
  /** Defaults to process.platform; the exit proof reads the POSIX process table. */
  platform?: NodeJS.Platform;
}

type Settled<T> = { state: 'ok'; value: T } | { state: 'error' } | { state: 'pending' };

/** Where a promise stands at `until` (an absolute Date.now() time); the timer is always cleared. */
async function settleBy<T>(p: Promise<T>, until: number): Promise<Settled<T>> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      p.then((value): Settled<T> => ({ state: 'ok', value }), (): Settled<T> => ({ state: 'error' })),
      new Promise<Settled<T>>((resolve) => { timer = setTimeout(() => resolve({ state: 'pending' }), Math.max(0, until - Date.now())); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function loadBrowserModule(): Promise<BrowserModule> {
  const mod = await import('../../src/core/ChromeCdpReloginBrowser.js');
  return {
    resolveChromeExecutable: mod.resolveChromeExecutable,
    createBrowser: (userDataDir) => new mod.ChromeCdpReloginBrowser({
      userDataDir, headless: true, passkeyMode: true, launchTimeoutMs: 30_000, extraChromeArgs: TEST_CHROME_ARGS,
    }),
  };
}

/** Every process (not this one) whose command line names `--user-data-dir=<dir>`; null if ps cannot answer. */
function psProcessesUsing(dir: string, timeoutMs: number): number[] | null {
  if (timeoutMs <= 0) return null;
  let out: string;
  try {
    out = execFileSync('ps', ['-A', '-ww', '-o', 'pid=,args='], { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null; // @silent-fallback-ok — reported as uncertain by the caller, never as gone
  }
  const flag = `--user-data-dir=${dir}`;
  const pids: number[] = [];
  for (const line of out.split('\n')) {
    const m = /^\s*(\d+)\s+(.*)$/.exec(line);
    if (!m || Number(m[1]) === process.pid) continue;
    const cmd = m[2];
    const at = cmd.indexOf(flag);
    // The flag must end at a word boundary, so a folder whose name extends ours does not count.
    if (at >= 0 && (at + flag.length === cmd.length || cmd[at + flag.length] === ' ')) pids.push(Number(m[1]));
  }
  return pids;
}

function endForGood(pids: number[]): void {
  for (const pid of pids) {
    try { process.kill(pid, 'SIGKILL'); } catch { /* @silent-fallback-ok — already gone; the next look at the profile decides */ }
  }
}

/**
 * Start one throwaway headless Chrome and close it, so the cold first start is paid here and
 * not by whichever test case runs first. Never throws. One absolute deadline, set at the call,
 * covers everything: the start (module load, Chrome lookup, temp profile, create, open) must
 * finish by deadline - cleanupMs, and nothing new is started after that; cleanup (waiting out a
 * creation that resolves late, the close, the exit proof, removing the temp profile) ends at
 * the deadline. It reports 'uncertain' instead of claiming a browser is gone when that could
 * not be confirmed. Call it only while holding the lane.
 */
export async function warmChrome(o: WarmChromeOptions = {}): Promise<WarmChromeResult> {
  const t0 = Date.now();
  const deadline = t0 + (o.timeoutMs ?? CHROME_WARMUP_MS);
  const workEnd = deadline - (o.cleanupMs ?? CHROME_WARMUP_CLEANUP_MS);
  if (workEnd - t0 < (o.minWorkMs ?? CHROME_WARMUP_MIN_WORK_MS)) return 'skipped';
  if ((o.platform ?? process.platform) === 'win32') return 'skipped';
  const processesUsing = o.processesUsing ?? psProcessesUsing;
  let dir: string | null = null;
  let creating: Promise<WarmableBrowser> | null = null;
  let browser: WarmableBrowser | null = null;
  let opened = false;
  let skipped = false;
  try {
    let chromePath = o.chromePath;
    let createBrowser = o.createBrowser;
    if (!chromePath || !createBrowser) {
      // Loaded lazily so files that only test the lane lock never load the browser module.
      const loaded = await settleBy((o.loadModule ?? loadBrowserModule)(), workEnd);
      if (loaded.state !== 'ok') throw new Error('browser module did not load in time');
      const mod = loaded.value;
      chromePath ??= mod.resolveChromeExecutable;
      createBrowser ??= async (userDataDir) => mod.createBrowser(userDataDir);
    }
    if (chromePath() === null) { skipped = true; throw new Error('no system Chrome'); }
    if (Date.now() >= workEnd) throw new Error('start budget spent before the profile');
    dir = (o.makeDir ?? (() => fs.mkdtempSync(path.join(os.tmpdir(), 'browser-lane-warm-'))))();
    if (Date.now() >= workEnd) throw new Error('start budget spent before creation'); // never start a browser late
    const create = createBrowser;
    const userDataDir = dir;
    creating = Promise.resolve().then(() => create(userDataDir)); // a synchronous throw becomes a rejection
    const made = await settleBy(creating, workEnd);
    if (made.state === 'ok') {
      browser = made.value;
      const b = browser;
      const open = await settleBy(Promise.resolve().then(() => b.open('about:blank')), workEnd);
      opened = open.state === 'ok';
    }
  } catch {
    // @silent-fallback-ok — warm-up start only (module load, Chrome lookup, temp folder); every case still launches its own Chrome
  }
  // Cleanup, all of it by the one deadline: anything the warm-up may have started is either
  // confirmed gone or reported as uncertain.
  let confirmed = true;
  if (!browser && creating) {
    const late = await settleBy(creating, deadline);
    if (late.state === 'ok') browser = late.value;
    else if (late.state === 'pending') confirmed = false;
  }
  if (browser) {
    const b = browser;
    const closed = await settleBy(Promise.resolve().then(() => b.close()), deadline);
    if (closed.state !== 'ok') confirmed = false;
  }
  if (confirmed && dir) {
    // The exit proof: no process may still be using the warm-up's private profile. The browser is
    // closed, so whatever stays on that profile is a leftover of it and is ended.
    const endAt = Date.now() + CHROME_WARMUP_LEFTOVER_MS;
    for (;;) {
      const left = processesUsing(dir, Math.min(5_000, deadline - Date.now()));
      if (left !== null && left.length === 0) break;
      if (left === null || Date.now() + 100 >= deadline) { confirmed = false; break; }
      if (Date.now() >= endAt) (o.endProcesses ?? endForGood)(left);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  // Remove the profile only once nothing uses it; a profile left behind beside a live browser is
  // the lesser harm, and the uncertain result says so.
  if (confirmed && dir) {
    const d = dir;
    await settleBy(SafeFsExecutor.safeRm(d, { recursive: true, force: true, maxRetries: 3, operation: OP }), deadline); // @silent-fallback-ok — tmp profile
  }
  if (!confirmed) return 'uncertain';
  if (skipped) return 'skipped';
  return opened ? 'warmed' : 'failed';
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
