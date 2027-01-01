/**
 * The browser lane (tests/setup/browserLane.ts): one real-Chrome test file at a
 * time per machine. Every case uses a throwaway lock path and injected holder
 * liveness, so nothing here starts Chrome or touches the shared lane.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { acquireBrowserLane, browserLaneLockPath, holdUntilTeardown, warmChrome, type WarmableBrowser, type WarmChromeOptions, type WarmChromeResult } from '../setup/browserLane.js';

const OP = 'tests/unit/browser-lane.test.ts';
const OTHER_PID = '999999';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: OP });
});

function lockPath(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-lane-'));
  roots.push(root);
  return path.join(root, 'lane', 'chrome.lock');
}

describe('browser lane', () => {
  it('takes a free lane, writes its own pid, and gives it back', async () => {
    const p = lockPath();
    const release = await acquireBrowserLane({ lockPath: p });
    expect(fs.readFileSync(p, 'utf-8')).toBe(String(process.pid));
    release();
    expect(fs.existsSync(p)).toBe(false);
  });

  it('waits while a live holder has the lane and takes it the moment it is released', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, OTHER_PID);
    let got = false;
    const waiting = acquireBrowserLane({ lockPath: p, isAlive: () => true, pollMs: 10, waitMs: 5_000 }).then((r) => { got = true; return r; });
    await new Promise((r) => setTimeout(r, 80));
    expect(got).toBe(false);
    SafeFsExecutor.safeUnlinkSync(p, { operation: OP });
    const release = await waiting;
    expect(fs.readFileSync(p, 'utf-8')).toBe(String(process.pid));
    release();
  });

  it('fails loudly, naming the holder, when a live holder outlasts the wait', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, OTHER_PID);
    await expect(acquireBrowserLane({ lockPath: p, isAlive: () => true, pollMs: 10, waitMs: 50 }))
      .rejects.toThrow(`held by pid ${OTHER_PID}`);
    expect(fs.readFileSync(p, 'utf-8')).toBe(OTHER_PID);
  });

  it('takes over a lane whose holder process is dead', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, OTHER_PID);
    const release = await acquireBrowserLane({ lockPath: p, isAlive: () => false, pollMs: 10, waitMs: 50 });
    expect(fs.readFileSync(p, 'utf-8')).toBe(String(process.pid));
    release();
  });

  it('keeps a lane this process already holds (a reused worker) instead of waiting on itself', async () => {
    const p = lockPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, String(process.pid));
    const release = await acquireBrowserLane({ lockPath: p, isAlive: () => true, pollMs: 10, waitMs: 50 });
    release();
    expect(fs.existsSync(p)).toBe(false);
  });

  it('release never removes a lane that another process now holds', async () => {
    const p = lockPath();
    const release = await acquireBrowserLane({ lockPath: p });
    fs.writeFileSync(p, OTHER_PID);
    release();
    expect(fs.readFileSync(p, 'utf-8')).toBe(OTHER_PID);
  });

  it.skipIf(process.platform === 'win32')('the shared lock path ignores TMPDIR, so separate lane processes meet on one lock', () => {
    const before = process.env.TMPDIR;
    try {
      process.env.TMPDIR = '/private/tmp/lane-a';
      const a = browserLaneLockPath();
      process.env.TMPDIR = '/private/tmp/lane-b';
      expect(browserLaneLockPath()).toBe(a);
    } finally {
      if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before;
    }
  });
});

describe('browser lane: held through teardown, never released on a signal (Momentum review of #4408)', () => {
  const fakeProc = () => new EventEmitter() as unknown as Pick<NodeJS.Process, 'once' | 'removeListener'> & EventEmitter;

  it('an intercepted SIGINT leaves the lane held until teardown, which releases it once', async () => {
    const p = lockPath();
    const proc = fakeProc();
    let released = 0;
    const release = await acquireBrowserLane({ lockPath: p });
    const teardown = holdUntilTeardown(() => { released++; release(); }, proc);
    proc.on('SIGINT', () => undefined); // a runner that catches the signal to cancel
    proc.emit('SIGINT');
    expect(fs.existsSync(p)).toBe(true);
    expect(released).toBe(0);
    teardown();
    expect(fs.existsSync(p)).toBe(false);
    teardown();
    proc.emit('exit');
    expect(released).toBe(1);
    expect(proc.listenerCount('exit')).toBe(0);
  });

  it('a process that exits before teardown gives the lane back once', async () => {
    const p = lockPath();
    const proc = fakeProc();
    let released = 0;
    const release = await acquireBrowserLane({ lockPath: p });
    const teardown = holdUntilTeardown(() => { released++; release(); }, proc);
    proc.emit('exit');
    expect(fs.existsSync(p)).toBe(false);
    teardown();
    expect(released).toBe(1);
  });
});

describe('ratchet: every test file that starts a real Chrome joins the browser lane', () => {
  // A file starts a real browser when it asks for the real Chrome binary, or launches
  // Chromium through Playwright. Fake launchers (chromePath: '/bin/true') do not count.
  const REAL_BROWSER = /resolveChromeExecutable\(|chromium\.launch\(/;
  function testFiles(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'fixtures') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) testFiles(full, out);
      else if (/\.test\.[cm]?ts$/.test(e.name)) out.push(full);
    }
    return out;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  // Its launches are texts given to a check that reads commands; none is started.
  const TEXTS_ONLY = 'tests/unit/signin-profile-guard.test.ts';
  const browserFiles = testFiles(path.join(root, 'tests'))
    .map((f) => path.relative(root, f).split(path.sep).join('/'))
    .filter((f) => f !== 'tests/unit/browser-lane.test.ts' && f !== TEXTS_ONLY && REAL_BROWSER.test(fs.readFileSync(path.join(root, f), 'utf8')));

  it('finds the real-browser files (guards against a scan that finds nothing)', () => {
    expect(browserFiles.length).toBeGreaterThanOrEqual(8);
  });

  it('the one file left out imports no browser library and asks for no real Chrome', () => {
    const imports = fs.readFileSync(path.join(root, TEXTS_ONLY), 'utf8').split('\n').filter((line) => line.startsWith('import '));
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((line) => /playwright|puppeteer|resolveChromeExecutable/.test(line))).toEqual([]);
  });

  it.each(browserFiles)('%s calls useBrowserLane()', (f) => {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    expect(src, `${f} starts a real Chrome: add useBrowserLane() at its top level (tests/setup/browserLane.ts)`).toContain('useBrowserLane()');
  });
});

describe('warmChrome — pays the cold first Chrome start before any case runs, and leaves no browser', () => {
  // A controlled clock: the budgets below are exact, whatever else the machine is doing.
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); });
  afterEach(() => { vi.useRealTimers(); });

  /** Run the warm-up, moving the clock in 10 ms steps until it answers. */
  async function warm(o: WarmChromeOptions): Promise<WarmChromeResult> {
    let settled = false;
    const answer = warmChrome(o).finally(() => { settled = true; });
    for (let step = 0; !settled; step++) {
      if (step > 500) throw new Error('the warm-up gave no answer within 5 s of its own clock');
      await vi.advanceTimersByTimeAsync(10);
    }
    return answer;
  }

  const none = () => [] as number[];
  const fast = { chromePath: () => '/fake/chrome', timeoutMs: 400, cleanupMs: 200, minWorkMs: 0, platform: 'darwin' as const, processesUsing: none, endProcesses: () => {} };

  function fake(o: { open?: () => Promise<unknown>; close?: () => Promise<unknown> } = {}) {
    const calls: string[] = [];
    const dirs: string[] = [];
    const make = (): WarmableBrowser => ({
      open: async (url: string) => { calls.push(`open:${url}`); return (o.open ?? (async () => undefined))(); },
      close: async () => { calls.push('close'); return (o.close ?? (async () => undefined))(); },
    });
    const createBrowser = async (dir: string) => { dirs.push(dir); calls.push('create'); return make(); };
    return { calls, dirs, createBrowser };
  }

  it('opens and closes one browser, confirms nothing uses its profile, then removes it', async () => {
    const f = fake();
    const checked: string[] = [];
    const processesUsing = (dir: string) => { checked.push(dir); return []; };
    const removal = vi.spyOn(SafeFsExecutor, 'safeRm');
    try {
      expect(await warm({ ...fast, createBrowser: f.createBrowser, processesUsing })).toBe('warmed');
      expect(f.calls).toEqual(['create', 'open:about:blank', 'close']);
      expect(checked).toEqual([f.dirs[0]]);
      // The clock above is controlled but the removal is real disk work, so on a slow disk the controlled deadline
      // passes first and the warm-up answers while its folder is still going. Wait for that removal itself.
      expect(removal.mock.calls.map(([dir]) => dir)).toEqual([f.dirs[0]]);
      await removal.mock.results[0].value;
      expect(fs.existsSync(f.dirs[0])).toBe(false);
    } finally { removal.mockRestore(); }
  });

  it('does nothing when there is no system Chrome, or on Windows', async () => {
    const f = fake();
    expect(await warm({ ...fast, chromePath: () => null, createBrowser: f.createBrowser })).toBe('skipped');
    expect(await warm({ ...fast, platform: 'win32', createBrowser: f.createBrowser })).toBe('skipped');
    expect(f.calls).toEqual([]);
  });

  it('is skipped, not attempted, when too little of the budget is left', async () => {
    const f = fake();
    expect(await warm({ ...fast, createBrowser: f.createBrowser, timeoutMs: 25_000, cleanupMs: 20_000, minWorkMs: 10_000 })).toBe('skipped');
    expect(f.calls).toEqual([]);
  });

  it('a failed launch still closes the browser and reports failed', async () => {
    const f = fake({ open: async () => { throw new Error('cdp-timeout:Target.setAutoAttach'); } });
    expect(await warm({ ...fast, createBrowser: f.createBrowser })).toBe('failed');
    expect(f.calls).toEqual(['create', 'open:about:blank', 'close']);
  });

  it('an open that overruns is given up by the deadline and the browser is closed', async () => {
    const f = fake({ open: () => new Promise(() => {}) });
    const t0 = Date.now();
    expect(await warm({ ...fast, createBrowser: f.createBrowser })).toBe('failed');
    expect(Date.now() - t0).toBeLessThan(1_000);
    expect(f.calls).toEqual(['create', 'open:about:blank', 'close']);
  });

  it('a browser whose creation resolves after the start budget is still closed', async () => {
    const f = fake();
    const lateBy = 300; // after the 200 ms start budget, before the 600 ms deadline
    const late = async (dir: string) => { await new Promise((r) => setTimeout(r, lateBy)); return f.createBrowser(dir); };
    expect(await warm({ ...fast, timeoutMs: 600, cleanupMs: 400, createBrowser: late })).toBe('failed');
    expect(f.calls).toEqual(['create', 'close']);
  });

  it('a creation that never settles is reported uncertain, by the deadline', async () => {
    const t0 = Date.now();
    expect(await warm({ ...fast, createBrowser: () => new Promise(() => {}) })).toBe('uncertain');
    expect(Date.now() - t0).toBeLessThan(1_000);
  });

  it('a close that stalls or fails is reported uncertain, by the deadline', async () => {
    const stalled = fake({ close: () => new Promise(() => {}) });
    const t0 = Date.now();
    expect(await warm({ ...fast, createBrowser: stalled.createBrowser })).toBe('uncertain');
    expect(Date.now() - t0).toBeLessThan(1_000);
    const failing = fake({ close: async () => { throw new Error('close failed'); } });
    expect(await warm({ ...fast, createBrowser: failing.createBrowser })).toBe('uncertain');
  });

  it('a close that resolves while a process still uses the profile is uncertain, and the profile is kept', async () => {
    const f = fake();
    const t0 = Date.now();
    const ended: number[][] = []; // it is ended, and stays all the same
    expect(await warm({ ...fast, timeoutMs: 2_600, cleanupMs: 2_400, createBrowser: f.createBrowser, processesUsing: () => [4242], endProcesses: (pids) => { ended.push(pids); } })).toBe('uncertain');
    expect(Date.now() - t0).toBeLessThan(3_000);
    expect(ended[0]).toEqual([4242]);
    expect(f.calls).toEqual(['create', 'open:about:blank', 'close']);
    expect(fs.existsSync(f.dirs[0])).toBe(true);
    roots.push(f.dirs[0]);
  });

  it('ends a process that a closed browser left behind on its profile, and no other', async () => {
    let left: ChildProcess | undefined;
    let beside: ChildProcess | undefined; // another lane's browser: its folder is not ours, though its name begins the same
    const start = (dir: string) => spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', '--', `--user-data-dir=${dir}`], { stdio: 'ignore' });
    const createBrowser = async (dir: string): Promise<WarmableBrowser> => ({
      open: async () => {
        left = start(dir);
        beside = start(`${dir}-beside`);
        roots.push(dir);
        throw new Error('cdp-timeout:Target.setAutoAttach');
      },
      close: async () => {}, // ends the browser itself, not this one
    });
    // Real programs and a real folder need real time, which the controlled clock above does not wait for.
    vi.useRealTimers();
    try {
      // The real look at the process table and the real end.
      expect(await warmChrome({ ...fast, timeoutMs: 25_000, cleanupMs: 15_000, createBrowser, processesUsing: undefined, endProcesses: undefined })).toBe('failed');
      expect(left!.signalCode ?? (await once(left!, 'exit'))[1]).toBe('SIGKILL');
      expect([beside!.exitCode, beside!.signalCode, beside!.kill(0)]).toEqual([null, null, true]);
    } finally { left?.kill('SIGKILL'); beside?.kill('SIGKILL'); }
  }, 30_000);

  it('a process that leaves the profile after a few checks is waited for; an unreadable process table is uncertain', async () => {
    let n = 0;
    const leaving = fake();
    expect(await warm({ ...fast, timeoutMs: 1_200, cleanupMs: 900, createBrowser: leaving.createBrowser, processesUsing: () => (++n < 3 ? [4242] : []) })).toBe('warmed');
    expect(n).toBe(3);
    const unreadable = fake();
    expect(await warm({ ...fast, createBrowser: unreadable.createBrowser, processesUsing: () => null })).toBe('uncertain');
    roots.push(unreadable.dirs[0]);
  });

  it('setup that spends the start budget never starts a browser, and a module load that hangs is bounded', async () => {
    const f = fake();
    const slowDir = () => { vi.setSystemTime(Date.now() + 250); /* spends the 200 ms start budget */ return fs.mkdtempSync(path.join(os.tmpdir(), 'browser-lane-warm-test-')); };
    expect(await warm({ ...fast, createBrowser: f.createBrowser, makeDir: slowDir })).toBe('failed');
    expect(f.calls).toEqual([]);
    const t0 = Date.now();
    expect(await warm({ ...fast, chromePath: undefined, createBrowser: undefined, loadModule: () => new Promise(() => {}) })).toBe('failed');
    expect(Date.now() - t0).toBeLessThan(1_000);
  });

  it('setup failures (Chrome lookup, temp folder, a synchronous create throw) never escape', async () => {
    const f = fake();
    await expect(warm({ ...fast, chromePath: () => { throw new Error('lookup'); }, createBrowser: f.createBrowser })).resolves.toBe('failed');
    await expect(warm({ ...fast, createBrowser: f.createBrowser, makeDir: () => { throw new Error('mkdtemp'); } })).resolves.toBe('failed');
    await expect(warm({ ...fast, createBrowser: () => { throw new Error('sync'); } })).resolves.toBe('failed');
    expect(f.calls).toEqual([]);
  });
});
