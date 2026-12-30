import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// No Chrome runs here: spawn and execFile are replaced, and each launch path's argument list
// is recorded. 10 Dec 2026: a test Chrome opened the macOS keychain and a "Keychain Not Found"
// dialog with "Reset To Defaults" appeared in front of the person at the Laptop.

const state = vi.hoisted(() => ({ launches: [] as Array<{ cmd: string; args: string[] }>, psTable: '' }));
const launches = state.launches;

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  const { EventEmitter } = await import('node:events');
  return {
    ...real,
    spawn: (cmd: string, args: string[]) => {
      state.launches.push({ cmd, args: [...args] });
      const child = Object.assign(new EventEmitter(), {
        exitCode: 1, signalCode: null, stdio: [null, null, null, null, null], kill: () => true,
      });
      if (cmd === '/usr/bin/open') {
        const dir = args.find((a) => a.startsWith('--user-data-dir='));
        state.psTable = `  4242 /fake/Chrome.app/Contents/MacOS/Chrome ${dir} --no-first-run\n`;
        process.nextTick(() => child.emit('exit', 0));
      }
      return child;
    },
    execFile: (_cmd: string, _args: string[], _opts: unknown, cb: (e: null, out: string) => void) => { cb(null, state.psTable); },
  };
});

const { ChromeCdpReloginBrowser } = await import('../../src/core/ChromeCdpReloginBrowser.js');
const { PlainChromeReloginBrowser } = await import('../../src/core/PlainChromeReloginBrowser.js');
const { TEST_CHROME_ARGS } = await import('../setup/browserLane.js');
const { SafeFsExecutor } = await import('../../src/core/SafeFsExecutor.js');

const KEYCHAIN = ['--use-mock-keychain', '--password-store=basic'];
const NO_DOWNLOADS = ['--disable-background-networking', '--disable-features=Prerender2,SpeculationRulesPrefetchFuture,OptimizationHints'];
const dirs: string[] = [];
function tmp(): string { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-keychain-')); dirs.push(d); return d; }
const realPlatform = process.platform;
afterEach(() => {
  launches.length = 0;
  state.psTable = '';
  Object.defineProperty(process, 'platform', { value: realPlatform });
  vi.useRealTimers();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'mock-keychain unit cleanup' });
});

/** Run the three debugging-protocol launch paths (tcp, pipe, plain warm-up) and return each argument list. */
async function cdpLaunchArgs(extra?: { extraChromeArgs: readonly string[] }): Promise<string[][]> {
  const chromePath = process.execPath; // exists, never run: spawn is replaced
  const tcp = new ChromeCdpReloginBrowser({ userDataDir: tmp(), chromePath, headless: true, launchTimeoutMs: 30_000, ...extra });
  await expect(tcp.open('about:blank')).rejects.toThrow('chrome-launch-exited');
  const pipe = new ChromeCdpReloginBrowser({ userDataDir: tmp(), chromePath, headless: true, passkeyMode: true, ...extra });
  await expect(pipe.open('about:blank')).rejects.toThrow('chrome-pipe-unavailable');
  vi.useFakeTimers();
  const warm = new ChromeCdpReloginBrowser({ userDataDir: tmp(), chromePath, headless: true, ...extra });
  const done = warm.warmUpPlain('https://example.com/', 5_000);
  await vi.advanceTimersByTimeAsync(5_000);
  await done;
  vi.useRealTimers();
  return launches.splice(0).map((l) => l.args);
}

describe('test-launched Chrome never touches the macOS keychain', () => {
  it('the shared test switches are exactly the mock-keychain pair and the two that stop Chrome\'s own downloads', () => {
    expect([...TEST_CHROME_ARGS]).toEqual([...KEYCHAIN, ...NO_DOWNLOADS]);
  });

  it('with TEST_CHROME_ARGS every debugging-protocol launch path passes both switches', async () => {
    const all = await cdpLaunchArgs({ extraChromeArgs: TEST_CHROME_ARGS });
    expect(all).toHaveLength(3);
    for (const args of all) expect(args).toEqual(expect.arrayContaining(KEYCHAIN));
    const pipe = all.find(args => args.includes('--remote-debugging-pipe'))!;
    const features = pipe.filter(arg => arg.startsWith('--disable-features=')).at(-1);
    expect(features?.split('=')[1].split(',')).toEqual(expect.arrayContaining(['Prerender2', 'SpeculationRulesPrefetchFuture']));
  });

  it('production defaults pass neither switch, so a real profile keeps its keychain', async () => {
    const all = await cdpLaunchArgs();
    expect(all).toHaveLength(3);
    for (const args of all) for (const s of KEYCHAIN) expect(args).not.toContain(s);
  });

  it('the plain (LaunchServices) browser passes both switches only when given them', async () => {
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    const page = async () => '{"ok":true,"v":"complete"}';
    for (const extra of [{ extraChromeArgs: TEST_CHROME_ARGS }, {}]) {
      const browser = new PlainChromeReloginBrowser({ userDataDir: tmp(), chromePath: '/fake/Chrome.app/Contents/MacOS/Chrome',
        allowFixtureUrls: true, runAppleEvent: page, ...extra });
      state.psTable = '';
      await browser.open('data:text/html,ok');
      const open = launches.splice(0).find((l) => l.cmd === '/usr/bin/open');
      expect(open).toBeDefined();
      for (const s of KEYCHAIN) expect(open!.args.includes(s)).toBe('extraChromeArgs' in extra);
    }
  });
});
