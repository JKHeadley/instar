import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { classifyWindowsDesktopBootstrapError } from '../../src/core/WindowsDesktopBootstrapStatus.js';

// Run the shipped entry point and locked child. Only Node can be started,
// always with the stand-ins preloaded. No Windows commands or display access.
function run(scenario: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-retry-'));
  try {
    const put = (name: string, data: string) => {
      const file = path.join(dir, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
    };
    const script = 'scripts/install-windows-desktop-companion.mjs';
    put(script, fs.readFileSync(script, 'utf8'));
    put('package.json', '{"type":"module"}');
    put('dist/native/windows/InstarDesktopCompanion.cs', '');
    put('scripts/install-windows-desktop-companion.ps1', '');
    put('scripts/windows-desktop-local-transport.ps1', '');
    put('InstarDesktop/companion.secret', 'x'.repeat(32));
    put('dist/core/WindowsDesktopBridgeAddress.js', 'export const readWindowsDesktopUnicastAddresses = () => [], validateWindowsDesktopBridgeAddress = x => x;');
    put('dist/core/WindowsDesktopBootstrapStatus.js', 'export const classifyWindowsDesktopPrepareFailure = () => "unused";');
    put('dist/core/WslInteropSocket.js', 'export const ensureWslInteropSocket = () => ({ state: "kept" });');
    put('dist/core/WindowsDesktopCompanionDiscovery.js', 'export const discoverWindowsDesktopCompanion = () => ({});');
    put('dist/core/WindowsDesktopLocalTransport.js', 'export const windowsDesktopLocalSend = () => null;');
    put('dist/core/WindowsDesktopHost.js', `
      import fs from 'node:fs';
      export class WindowsDesktopHost {
        async probe() {
          record('probe');
          if (scenario === 'locked') return { windows: { locked: true } };
          if (scenario === 'late' || (scenario === 'recover' && fs.existsSync('confirmed'))) return {};
          throw new Error('unavailable');
        }
      }
    `);
    put('standin.mjs', String.raw`
      import fs from 'node:fs';
      import os from 'node:os';
      import cp from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      globalThis.scenario = process.env.CASE;
      globalThis.record = event => fs.appendFileSync('events', event + '\n');
      Object.defineProperty(process, 'platform', { value: 'linux' });
      os.release = () => 'WSL';
      let elapsed = 0;
      Object.defineProperty(performance, 'now', { value: () => elapsed });
      globalThis.setTimeout = (fn, ms) => { elapsed += ms; record(ms); queueMicrotask(fn); };
      const read = fs.readFileSync;
      fs.readFileSync = (file, ...args) => file === '/proc/net/route'
        ? 'header\nnet 00000000 0100000A\n' : read(file, ...args);
      const exec = cp.execFileSync;
      cp.execFileSync = (file, args, options) => {
        if (file === process.execPath || file === 'flock') {
          const child = file === 'flock' ? args.slice(4) : args;
          try {
            return exec(process.execPath, ['--import', './standin.mjs', ...child], options);
          } finally {
            if (child.includes('--retry') && scenario === 'slow-stage') elapsed += 44_000;
            if (child.includes('--attempt') && scenario === 'long') elapsed += 132_000;
            if (child.includes('--attempt') && scenario === 'edge') elapsed += 40_000;
            if (child.includes('--probe') && scenario === 'edge') elapsed += 4_000;
          }
        }
        if (file === 'cmd.exe') return 'C:\\Fixture';
        if (file === 'wslpath') return process.cwd();
        if (file !== 'powershell.exe') throw new Error('unexpected command');
        const phase = args[args.indexOf('-Phase') + 1];
        record(phase);
        if (phase === 'Stage') {
          if (scenario === 'slow-stage' && process.argv.includes('--retry')) {
            process.hrtime.bigint = () => BigInt(process.argv.at(-1)) + 34_000_000_000n;
          }
          return JSON.stringify({ staged: true, taskRunning: ['busy', 'running'].includes(scenario) && fs.existsSync('started') });
        }
        if (phase !== 'InstallPrepared') throw new Error('unexpected update');
        const first = !fs.existsSync('started');
        fs.writeFileSync('started', '');
        if (scenario === 'fail' || (first && !['running', 'silent'].includes(scenario)) || (!first && scenario === 'silent'))
          throw new Error('Task Scheduler service unavailable');
        fs.writeFileSync('confirmed', '');
        return JSON.stringify({ installed: true, bindAddress: '127.0.0.1', port: 44818 });
      };
      syncBuiltinESMExports();
    `);
    const result = spawnSync(process.execPath, ['--import', './standin.mjs', script, '--enable'], {
      cwd: dir, env: { ...process.env, CASE: scenario }, encoding: 'utf8', timeout: 20_000,
    });
    const events = fs.readFileSync(path.join(dir, 'events'), 'utf8').trim().split('\n');
    return { status: result.status, output: result.stdout.trim(), events,
      failure: classifyWindowsDesktopBootstrapError({ stderr: result.stderr }) };
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'desktop retry fixture cleanup' });
  }
}

const start = ['Stage', 'InstallPrepared'];
it('recovers a failed start after probing before the next attempt', () => {
  const result = run('recover');
  expect(result.events).toEqual([...start, '2000', 'probe', ...start, '6000', 'probe']);
  expect(result.status).toBe(0);
}, 25_000);

it('stops after three failures and retains the scheduler reason', () => {
  const result = run('fail');
  expect(result.events).toEqual([...start, '2000', 'probe', ...start, '6000', 'probe', ...start, '2000', 'probe']);
  expect(result.status).toBe(1);
  expect(result.failure).toEqual({ state: 'install-failed', phase: 'install', code: 'windows-task-scheduler-failed' });
}, 25_000);

it('accepts a late reply without installing a second helper', () => {
  const result = run('late');
  expect(result.events).toEqual([...start, '2000', 'probe']);
  expect(result.output).toBe('ready');
  expect(result.status).toBe(0);
}, 25_000);

it('reports a locked screen without another start', () => {
  const result = run('locked');
  expect(result.output).toBe('screen-locked');
  expect(result.status).toBe(0);
  expect(result.events).toEqual([...start, '2000', 'probe']);
}, 25_000);

it('leaves a running task alone even when the probe fails', () => {
  const result = run('busy');
  expect(result.events).toEqual([...start, '2000', 'probe', 'Stage', '2000', 'probe']);
  expect(result.status).toBe(0);
  expect(result.output).toBe('started-not-answering');
}, 25_000);

it('keeps an accepted start pending after later scheduler failures', () => {
  const result = run('silent');
  expect(result.events).toEqual([...start, '2000', 'probe', ...start, '6000', 'probe', ...start, '2000', 'probe']);
  expect(result.status).toBe(0);
  expect(result.output).toBe('started-not-answering');
}, 25_000);

it('waits for an accepted running helper without launching another', () => {
  const result = run('running');
  expect(result.output).toBe('started-not-answering');
  expect(result.status).toBe(0);
  expect(result.events).toEqual([...start, '2000', 'probe', 'Stage', '2000', 'probe']);
}, 25_000);

it('only probes after a long first attempt', () => {
  const result = run('long');
  expect(result.events).toEqual([...start, 'probe']);
  expect(result.status).toBe(1);
}, 25_000);

it('checks the retry window again after a slow probe', () => {
  const result = run('edge');
  expect(result.events).toEqual([...start, '2000', 'probe']);
  expect(result.status).toBe(1);
}, 25_000);

it('does not begin replacement without time for the full install phase', () => {
  const result = run('slow-stage');
  expect(result.events).toEqual([...start, '2000', 'probe', 'Stage', 'probe']);
  expect(result.status).toBe(1);
}, 25_000);
