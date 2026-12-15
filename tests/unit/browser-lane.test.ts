/**
 * The browser lane (tests/setup/browserLane.ts): one real-Chrome test file at a
 * time per machine. Every case uses a throwaway lock path and injected holder
 * liveness, so nothing here starts Chrome or touches the shared lane.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { acquireBrowserLane, browserLaneLockPath, holdUntilTeardown, warmChrome } from '../setup/browserLane.js';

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
  const browserFiles = testFiles(path.join(root, 'tests'))
    .map((f) => path.relative(root, f).split(path.sep).join('/'))
    .filter((f) => f !== 'tests/unit/browser-lane.test.ts' && REAL_BROWSER.test(fs.readFileSync(path.join(root, f), 'utf8')));

  it('finds the real-browser files (guards against a scan that finds nothing)', () => {
    expect(browserFiles.length).toBeGreaterThanOrEqual(8);
  });

  it.each(browserFiles)('%s calls useBrowserLane()', (f) => {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    expect(src, `${f} starts a real Chrome: add useBrowserLane() at its top level (tests/setup/browserLane.ts)`).toContain('useBrowserLane()');
  });
});

describe('warmChrome — pays the cold first Chrome start before any case runs', () => {
  function fake(open: () => Promise<unknown>) {
    const calls: string[] = [];
    const dirs: string[] = [];
    const createBrowser = async (dir: string) => {
      dirs.push(dir);
      calls.push('create');
      return { open: async (url: string) => { calls.push(`open:${url}`); return open(); }, close: async () => { calls.push('close'); } };
    };
    return { calls, dirs, createBrowser };
  }

  it('opens and closes one browser, then removes its profile', async () => {
    const f = fake(async () => undefined);
    await warmChrome({ chromePath: () => '/fake/chrome', createBrowser: f.createBrowser });
    expect(f.calls).toEqual(['create', 'open:about:blank', 'close']);
    expect(fs.existsSync(f.dirs[0])).toBe(false);
  });

  it('does nothing when there is no system Chrome', async () => {
    const f = fake(async () => undefined);
    await warmChrome({ chromePath: () => null, createBrowser: f.createBrowser });
    expect(f.calls).toEqual([]);
  });

  it('swallows a failed launch and still closes the browser', async () => {
    const f = fake(async () => { throw new Error('cdp-timeout:Target.setAutoAttach'); });
    await expect(warmChrome({ chromePath: () => '/fake/chrome', createBrowser: f.createBrowser })).resolves.toBeUndefined();
    expect(f.calls).toEqual(['create', 'open:about:blank', 'close']);
  });

  it('gives up on a launch that overruns its budget, without throwing', async () => {
    const f = fake(() => new Promise(() => {}));
    const t0 = Date.now();
    await expect(warmChrome({ chromePath: () => '/fake/chrome', createBrowser: f.createBrowser, timeoutMs: 50 })).resolves.toBeUndefined();
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(f.calls).toContain('close');
  });
});
