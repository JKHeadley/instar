import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ensureWslInteropSocket, prepareWslInteropForServer, waitForWslInteropSocket } from '../../src/core/WslInteropSocket.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Unix socket paths are limited to ~104 bytes on macOS, so use a short temp root.
let root: string;
let runDir: string;
let procDir: string;
const servers: net.Server[] = [];

async function makeSocket(name: string, mtime?: Date): Promise<string> {
  const file = path.join(runDir, name);
  const server = net.createServer();
  servers.push(server);
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(file, () => resolve()); });
  if (mtime) fs.utimesSync(file, mtime, mtime);
  return file;
}
function livePid(pid: string): void { fs.mkdirSync(path.join(procDir, pid), { recursive: true }); }

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'wi-'));
  runDir = path.join(root, 'r');
  procDir = path.join(root, 'p');
  fs.mkdirSync(runDir); fs.mkdirSync(procDir);
});
afterEach(async () => {
  await Promise.all(servers.splice(0).map(s => new Promise<void>(resolve => s.close(() => resolve()))));
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/wsl-interop-socket.test.ts:cleanup' });
});

describe('ensureWslInteropSocket', () => {
  it('keeps an existing WSL_INTEROP that is a live socket', async () => {
    livePid('9');
    const file = await makeSocket('9_interop');
    const env: NodeJS.ProcessEnv = { WSL_INTEROP: file };
    expect(ensureWslInteropSocket(env, runDir, procDir)).toEqual({ state: 'kept' });
    expect(env.WSL_INTEROP).toBe(file);
  });

  it('replaces a kept PID-named socket whose process has exited', async () => {
    livePid('70');
    const dead = await makeSocket('71_interop', new Date());
    const live = await makeSocket('70_interop', new Date(Date.now() - 60_000));
    const env: NodeJS.ProcessEnv = { WSL_INTEROP: dead };
    expect(ensureWslInteropSocket(env, runDir, procDir)).toEqual({ state: 'set' });
    expect(env.WSL_INTEROP).toBe(live);
  });

  it('sets the newest live socket when WSL_INTEROP is unset or stale', async () => {
    livePid('10'); livePid('20');
    await makeSocket('10_interop', new Date(Date.now() - 60_000));
    const newest = await makeSocket('20_interop', new Date());
    const env: NodeJS.ProcessEnv = { WSL_INTEROP: path.join(runDir, 'gone_interop') };
    expect(ensureWslInteropSocket(env, runDir, procDir)).toEqual({ state: 'set' });
    expect(env.WSL_INTEROP).toBe(newest);
  });

  it('ignores a socket whose pid is no longer alive', async () => {
    livePid('10');
    const live = await makeSocket('10_interop', new Date(Date.now() - 60_000));
    await makeSocket('30_interop', new Date());
    const env: NodeJS.ProcessEnv = {};
    expect(ensureWslInteropSocket(env, runDir, procDir)).toEqual({ state: 'set' });
    expect(env.WSL_INTEROP).toBe(live);
  });

  it('ignores regular files and non-pid names', async () => {
    livePid('40'); livePid('41');
    fs.writeFileSync(path.join(runDir, '40_interop'), 'not a socket');
    await makeSocket('abc_interop');
    await makeSocket('41_other');
    const env: NodeJS.ProcessEnv = {};
    expect(ensureWslInteropSocket(env, runDir, procDir)).toEqual({ state: 'unavailable' });
    expect(env.WSL_INTEROP).toBeUndefined();
  });

  it('reports unavailable for a missing or unreadable directory without throwing', () => {
    const env: NodeJS.ProcessEnv = {};
    expect(ensureWslInteropSocket(env, path.join(root, 'missing'), procDir)).toEqual({ state: 'unavailable' });
    const file = path.join(root, 'plain');
    fs.writeFileSync(file, 'x');
    expect(ensureWslInteropSocket(env, file, procDir)).toEqual({ state: 'unavailable' });
    expect(env.WSL_INTEROP).toBeUndefined();
  });
});

describe('waitForWslInteropSocket', () => {
  it('picks up a socket that appears after a delay and logs the wait once', async () => {
    livePid('50');
    const env: NodeJS.ProcessEnv = {};
    let waits = 0; let sleeps = 0;
    const result = await waitForWslInteropSocket({
      env, dir: runDir, procDir, timeoutMs: 20_000, intervalMs: 1_000,
      onWait: () => { waits++; },
      sleep: async () => { sleeps++; if (sleeps === 3) await makeSocket('50_interop'); },
    });
    expect(result).toEqual({ state: 'set' });
    expect(env.WSL_INTEROP).toBe(path.join(runDir, '50_interop'));
    expect(waits).toBe(1);
    expect(sleeps).toBe(3);
  });

  it('gives up after the bounded wait', async () => {
    let sleeps = 0;
    const result = await waitForWslInteropSocket({
      env: {}, dir: runDir, procDir, timeoutMs: 20_000, intervalMs: 1_000, sleep: async () => { sleeps++; },
    });
    expect(result).toEqual({ state: 'unavailable' });
    expect(sleeps).toBe(20);
  });
});

describe('prepareWslInteropForServer', () => {
  it('returns the socket it found and reports unavailable after the bounded wait', async () => {
    livePid('60');
    await makeSocket('60_interop');
    const env: NodeJS.ProcessEnv = {};
    expect(await prepareWslInteropForServer({ env, dir: runDir, procDir })).toEqual({ state: 'set' });
    expect(env.WSL_INTEROP).toBe(path.join(runDir, '60_interop'));
    let sleeps = 0;
    expect(await prepareWslInteropForServer({ env: {}, dir: path.join(root, 'none'), procDir, onWait: () => {}, sleep: async () => { sleeps++; } }))
      .toEqual({ state: 'unavailable' });
    expect(sleeps).toBe(20);
  });
});

describe('WSL interop wiring', () => {
  it('the installer sets interop before its first cmd.exe call and names the failure', () => {
    const src = fs.readFileSync('scripts/install-windows-desktop-companion.mjs', 'utf8');
    const ensure = src.indexOf('ensureWslInteropSocket()');
    expect(ensure).toBeGreaterThan(-1);
    expect(ensure).toBeLessThan(src.indexOf("execFileSync('cmd.exe'"));
    expect(src).toContain("throw new Error('WSL interop unavailable')");
  });

  it('the server waits for interop before running the installer', () => {
    const src = fs.readFileSync('src/commands/server.ts', 'utf8');
    const wait = src.indexOf('await prepareWslInteropForServer(');
    expect(wait).toBeGreaterThan(-1);
    expect(wait).toBeLessThan(src.indexOf("scripts/install-windows-desktop-companion.mjs'), '--enable'"));
  });

  it('the server keeps answering while the installer runs', () => {
    const src = fs.readFileSync('src/commands/server.ts', 'utf8');
    const script = src.indexOf("scripts/install-windows-desktop-companion.mjs'), '--enable'");
    expect(src.slice(0, script).match(/\bexecFile\w*\(/g)?.at(-1)).toBe('execFileAsync(');
  });
});
