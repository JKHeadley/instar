// safe-git-allow: test fixture cleanup removes only its own mkdtemp folders under os.tmpdir().
// The machine-wide real-browser lock (tests/helpers/realBrowserLock.ts), and the ratchet
// that every test file starting a real Chrome takes it.
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { acquireRealBrowserLock, holderIsStale, releaseOnSignals, realBrowserLockPath, type RealBrowserLockHolder } from '../helpers/realBrowserLock.js';

const dirs: string[] = [];
function lockFile(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rbl-'));
  dirs.push(d);
  return path.join(d, 'browser.lock');
}
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('real-browser lock', () => {
  it('defaults to one fixed per-user path under /tmp, whatever TMPDIR says', () => {
    expect(realBrowserLockPath({ TMPDIR: '/somewhere/else' })).toBe(`/tmp/instar-test-real-browser-${os.userInfo().uid}.lock`);
    expect(realBrowserLockPath({ TEST_REAL_BROWSER_LOCK_PATH: '/x/y.lock' })).toBe('/x/y.lock');
  });

  it('lets one holder in and makes the second wait until the first releases', async () => {
    const lockPath = lockFile();
    const lines: string[] = [];
    const releaseA = await acquireRealBrowserLock('a.test.ts', { lockPath, log: (s) => lines.push(s) });
    let bIn = false;
    const b = acquireRealBrowserLock('b.test.ts', { lockPath, waitMs: 10_000, log: (s) => lines.push(s) }).then((rel) => { bIn = true; return rel; });
    await new Promise((r) => setTimeout(r, 1_500));
    expect(bIn).toBe(false);
    expect(lines.join('\n')).toContain('b.test.ts waits: a.test.ts');
    releaseA();
    const releaseB = await b;
    expect(bIn).toBe(true);
    expect(JSON.parse(fs.readFileSync(lockPath, 'utf8')).file).toBe('b.test.ts');
    releaseB();
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('fails with the holder named when the wait runs out', async () => {
    const lockPath = lockFile();
    const release = await acquireRealBrowserLock('holder.test.ts', { lockPath, log: () => {} });
    await expect(acquireRealBrowserLock('late.test.ts', { lockPath, waitMs: 1_200, log: () => {} }))
      .rejects.toThrow(/late\.test\.ts waited 1 s .*held by holder\.test\.ts/);
    release();
  });

  it('clears a holder whose process has exited, and takes the lock', async () => {
    const lockPath = lockFile();
    const child = spawn(process.execPath, ['-e', '0']);
    const deadPid = await new Promise<number>((r) => child.on('exit', () => r(child.pid!)));
    const stale: RealBrowserLockHolder = { pid: deadPid, token: 'old', startedAt: '', file: 'gone.test.ts', since: new Date().toISOString() };
    fs.writeFileSync(lockPath, JSON.stringify(stale));
    const release = await acquireRealBrowserLock('new.test.ts', { lockPath, waitMs: 5_000, log: () => {} });
    expect(JSON.parse(fs.readFileSync(lockPath, 'utf8')).file).toBe('new.test.ts');
    release();
  });

  it('treats a live pid with a different start time as a reused pid (stale), and a matching one as live', () => {
    const base = { token: 't', file: 'f', since: '' };
    expect(holderIsStale({ ...base, pid: process.pid, startedAt: 'Mon Jan  1 00:00:00 2001' })).toBe(false); // own process: a sibling worker
    const then = Date.parse('Mon Jan  1 00:00:00 2001');
    expect(holderIsStale({ ...base, pid: 4242, startedAt: 'Mon Jan  1 00:00:00 2001' }, () => true, () => then + 60_000)).toBe(true); // pid reused
    expect(holderIsStale({ ...base, pid: 4242, startedAt: 'Mon Jan  1 00:00:00 2001' }, () => true, () => then + 500)).toBe(false); // same process
    expect(holderIsStale({ ...base, pid: 4242, startedAt: 'Mon Jan  1 00:00:00 2001' }, () => true, () => null)).toBe(false); // unreadable: never clear on doubt
    expect(holderIsStale({ ...base, pid: 999_999_9, startedAt: '' }, () => false)).toBe(true);
  });

  it('never removes a lock it does not hold on release', async () => {
    const lockPath = lockFile();
    const release = await acquireRealBrowserLock('a.test.ts', { lockPath, log: () => {} });
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, token: 'someone-else', startedAt: '', file: 'x', since: '' }));
    release();
    expect(fs.existsSync(lockPath)).toBe(true);
  });
});

describe('ratchet: every test file that starts a real Chrome takes the lock', () => {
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
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
  const browserFiles = testFiles(path.join(root, 'tests'))
    .map((f) => path.relative(root, f))
    .filter((f) => f !== 'tests/unit/real-browser-lock.test.ts' && REAL_BROWSER.test(fs.readFileSync(path.join(root, f), 'utf8')));

  it('finds the real-browser files (guards against a scan that finds nothing)', () => {
    expect(browserFiles.length).toBeGreaterThanOrEqual(8);
  });

  it.each(browserFiles)('%s calls useRealBrowserLock with its own path', (f) => {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    expect(src, `${f} starts a real Chrome: add useRealBrowserLock('${f}') at its top level (tests/helpers/realBrowserLock.ts)`).toContain(`useRealBrowserLock('${f}')`);
  });
});

describe('real-browser lock: a stopped worker releases its lock (7 Dec 2026, M5)', () => {
  const fakeProc = () => new EventEmitter() as unknown as Pick<NodeJS.Process, 'on' | 'removeListener' | 'listenerCount'> & EventEmitter;

  it('SIGTERM releases the held lock file, then re-raises the signal when nothing else listens', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rbl-sig-'));
    const lockPath = path.join(dir, 'lock');
    try {
      const release = await acquireRealBrowserLock('tests/x.test.ts', { lockPath, waitMs: 1000 });
      const proc = fakeProc(), kills: string[] = [];
      releaseOnSignals(release, { proc, kill: (s) => kills.push(s) });
      expect(fs.existsSync(lockPath)).toBe(true);
      proc.emit('SIGTERM');
      expect(fs.existsSync(lockPath)).toBe(false);
      expect(kills).toEqual(['SIGTERM']);
      for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) expect(proc.listenerCount(s), s).toBe(0);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('does not re-raise when another listener owns the signal, and releases only once', () => {
    const proc = fakeProc(), kills: string[] = [];
    let released = 0;
    proc.on('SIGINT', () => undefined); // e.g. the test runner's own handler
    releaseOnSignals(() => { released++; }, { proc, kill: (s) => kills.push(s) });
    proc.emit('SIGINT');
    proc.emit('SIGTERM'); // the handlers were removed by the first signal
    expect(released).toBe(1);
    expect(kills).toEqual([]);
  });

  it('the returned function removes every handler without releasing (afterAll path)', () => {
    const proc = fakeProc();
    let released = 0;
    const off = releaseOnSignals(() => { released++; }, { proc, kill: () => undefined });
    expect(proc.listenerCount('SIGHUP')).toBe(1);
    off();
    for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) expect(proc.listenerCount(s), s).toBe(0);
    expect(released).toBe(0);
  });
});
