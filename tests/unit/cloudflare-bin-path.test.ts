/**
 * The cloudflared binary lives in the state cache, and every use reads ONE resolved path
 * (docs/specs/caches-outside-install-folder.md §3).
 *
 * Instar is ESM and `cloudflared` is CommonJS: `import { bin }` is a snapshot the package's
 * `use()` never updates. So both providers hold `this.binPath` and use it for every existence
 * check, install, token-file check and spawn, and call `use(this.binPath)` before constructing
 * the package's `Tunnel`. The managed cache installs atomically, re-installs once per instar
 * version through the same install (parity with the old per-update package install) and heals
 * once per instar version. There is no automatic refresh between versions (security review
 * 2026-12-08): nothing contacts a release index, and a `.next` staged by an older build is
 * removed, never run or swapped in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

const h = vi.hoisted(() => ({
  currentBin: '' as string,
  useCalls: [] as string[],
  tunnels: [] as Array<{ args: string[]; bin: string; binContent: string | null; t: any }>,
  installCalls: [] as Array<{ to: string; version?: string }>,
  installImpl: null as null | ((to: string, version?: string) => Promise<string>),
  spawnCalls: [] as Array<{ bin: string; args: string[] }>,
}));

vi.mock('cloudflared', async () => {
  const { EventEmitter } = await import('node:events');
  const nodeFs = await import('node:fs');
  class Tunnel extends EventEmitter {
    args: string[];
    process = { pid: 999999 };
    constructor(args: string[]) {
      super();
      this.args = args;
      let binContent: string | null = null;
      try { binContent = nodeFs.readFileSync(h.currentBin, 'utf-8'); } catch { binContent = null; }
      h.tunnels.push({ args, bin: h.currentBin, binContent, t: this });
    }
    stop() {}
    static quick(url: string, opts: Record<string, string>) { return new Tunnel(['tunnel', '--url', url, '--config', opts['--config']]); }
    static withToken(token: string) { return new Tunnel(['tunnel', 'run', '--token', token]); }
  }
  return {
    bin: '/pkg/default/cloudflared',
    DEFAULT_CLOUDFLARED_BIN: '/pkg/default/cloudflared',
    use: vi.fn((p: string) => { h.currentBin = p; h.useCalls.push(p); }),
    install: vi.fn(async (to: string, version?: string) => {
      h.installCalls.push({ to, version });
      return h.installImpl!(to, version);
    }),
    Tunnel,
  };
});

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { EventEmitter } = await import('node:events');
  return {
    ...actual,
    spawn: vi.fn((bin: string, args: string[]) => {
      h.spawnCalls.push({ bin, args });
      const child: any = new EventEmitter();
      child.stderr = new EventEmitter();
      child.pid = 999998;
      child.kill = () => true;
      return child;
    }),
  };
});

import { CloudflareQuickProvider } from '../../src/tunnel/CloudflareQuickProvider.js';
import { CloudflareNamedProvider } from '../../src/tunnel/CloudflareNamedProvider.js';
import {
  CloudflaredCache,
  inFlightTempPaths,
  resolveCloudflaredBin,
  sweepTempsUnlocked,
  withCacheLock,
  type CloudflaredCacheDeps,
  type ProbeResult,
} from '../../src/core/externalCaches.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-bin-')); dirs.push(d); return d; };

function script(version: string, opts: { exit?: number; tokenFile?: boolean } = {}): string {
  return [
    '#!/bin/sh',
    `if [ "$1" = "--version" ]; then echo "cloudflared version ${version} (built test)"; exit ${opts.exit ?? 0}; fi`,
    `if [ "$1" = "tunnel" ]; then echo "${opts.tokenFile === false ? '--token value' : '--token-file value  Filepath'}"; fi`,
    '',
  ].join('\n');
}

function writeBin(p: string, content: string): void {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, { mode: 0o755 });
  fs.chmodSync(p, 0o755);
}

/** Install that writes a working fake binary reporting `version`. */
function installWriting(version = '2026.12.0', opts: { tokenFile?: boolean } = {}) {
  return async (to: string) => { writeBin(to, script(version, opts)); return to; };
}

/** Record that this version's once-per-version install already happened (an existing, current binary). */
function markInstalledFor(stateDir: string, version = '1.0.0'): void {
  const dir = path.dirname(resolveCloudflaredBin(stateDir, {}).path);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'cloudflared.json'), JSON.stringify({ installedFor: version }));
}

function readRecord(stateDir: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(path.dirname(resolveCloudflaredBin(stateDir, {}).path), 'cloudflared.json'), 'utf-8'));
}

const noNetwork: Partial<CloudflaredCacheDeps> = {
  instarVersion: async () => '1.0.0',
  env: {},
};

let reports: any[] = [];
const baseDeps = (extra: Partial<CloudflaredCacheDeps> = {}): Partial<CloudflaredCacheDeps> => ({
  ...noNetwork,
  report: (e) => { reports.push(e); },
  ...extra,
});

beforeEach(() => {
  h.currentBin = '';
  h.useCalls.length = 0;
  h.tunnels.length = 0;
  h.installCalls.length = 0;
  h.spawnCalls.length = 0;
  h.installImpl = installWriting();
  reports = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/cloudflare-bin-path.test.ts' });
});

/**
 * The limit of a test that really launches a freshly written program. A loaded Mac can hold such a first launch for
 * more than 10 s; the product allows an install 60 s for it. Given to the test and to its wait, so every config agrees.
 */
const FIRST_LAUNCH_TEST_MS = 90_000;

/** Wait until `started` has made its tunnel, or throw the reason of a start that failed first. */
async function tunnelMade(started: Promise<unknown>): Promise<void> {
  const failures: unknown[] = [];
  started.catch((reason) => { failures.push(reason); });
  await vi.waitFor(() => { if (failures.length === 0) expect(h.tunnels.length).toBeGreaterThan(0); }, { timeout: waitDeadlineMs(10_000, FIRST_LAUNCH_TEST_MS) });
  if (failures.length > 0) throw failures[0];
}

async function startQuick(p: CloudflareQuickProvider) {
  const started = p.start(4099);
  await tunnelMade(started);
  h.tunnels[h.tunnels.length - 1].t.emit('url', 'https://brave-lion.trycloudflare.com');
  return started;
}

describe('no provider reads the imported `bin`', () => {
  it('neither provider imports or reads `bin` from cloudflared', () => {
    for (const file of ['tunnel/CloudflareQuickProvider.ts', 'tunnel/CloudflareNamedProvider.ts']) {
      const code = fs.readFileSync(path.join(SRC, file), 'utf-8')
        .split('\n').filter((l) => !/^(\/\/|\/\*|\*)/.test(l.trim())).join('\n');
      const imp = /import\s*\{([^}]*)\}\s*from\s*'cloudflared'/.exec(code);
      expect(imp, file).not.toBeNull();
      expect(imp![1].split(',').map((s) => s.trim())).not.toContain('bin');
      expect(/[^.\w]bin\b(?!Path)/.test(code.replace(imp![0], '')), `${file} reads a bare \`bin\``).toBe(false);
    }
  });
});

describe('CloudflareQuickProvider uses this.binPath everywhere', () => {
  it('installs into a temp beside the state path, renames into place, calls use() with it before Tunnel', async () => {
    const stateDir = tmp();
    const expected = resolveCloudflaredBin(stateDir, {}).path;
    const p = new CloudflareQuickProvider({ port: 4099, stateDir, startTimeoutMs: 10_000, cloudflaredCacheDeps: baseDeps() });
    expect(p.binPath).toBe(expected);
    const handle = await startQuick(p);
    expect(handle.url).toBe('https://brave-lion.trycloudflare.com');
    expect(h.installCalls).toHaveLength(1);
    expect(path.dirname(path.dirname(h.installCalls[0].to))).toBe(path.dirname(expected));
    expect(path.basename(path.dirname(h.installCalls[0].to))).toMatch(new RegExp(`^cloudflared\\.tmp-${process.pid}-[0-9a-f]+$`));
    expect(fs.existsSync(expected)).toBe(true);
    expect(h.useCalls).toEqual([expected]);
    expect(h.tunnels[0].bin).toBe(expected);
    // The temp folder was cleaned up.
    expect(fs.readdirSync(path.dirname(expected)).filter((n) => n.includes('.tmp-'))).toEqual([]);
  }, FIRST_LAUNCH_TEST_MS);
});

describe('CloudflareNamedProvider uses this.binPath everywhere', () => {
  it('token mode: the token-file check reads the state path (so the token stays off the command line)', async () => {
    const stateDir = tmp();
    const expected = resolveCloudflaredBin(stateDir, {}).path;
    const p = new CloudflareNamedProvider({ token: 'tok', hostname: 'h.example', stateDir, cloudflaredCacheDeps: baseDeps() });
    expect(p.binPath).toBe(expected);
    const started = p.start(0);
    await tunnelMade(started);
    expect(h.tunnels.length).toBe(1);
    h.tunnels[0].t.emit('connected');
    await started;
    expect(h.installCalls).toHaveLength(1);
    expect(h.useCalls).toEqual([expected]);
    expect(h.tunnels[0].args).toEqual(['tunnel', 'run', '--token-file', path.join(stateDir, 'secrets', 'cloudflared-token')]);
  }, FIRST_LAUNCH_TEST_MS);

  it('config-file mode: spawns the state path and never installs a missing binary', async () => {
    const stateDir = tmp();
    const expected = resolveCloudflaredBin(stateDir, {}).path;
    const configFile = path.join(stateDir, 'cf.yml');
    fs.writeFileSync(configFile, 'tunnel: x\n');
    const missing = new CloudflareNamedProvider({ configFile, hostname: 'h.example', stateDir, cloudflaredCacheDeps: baseDeps() });
    await expect(missing.start(0)).rejects.toThrow(/binary-missing/);
    expect(h.installCalls).toHaveLength(0);

    writeBin(expected, script('2026.12.0'));
    markInstalledFor(stateDir);
    const p = new CloudflareNamedProvider({ configFile, hostname: 'h.example', stateDir, startTimeoutMs: 50, cloudflaredCacheDeps: baseDeps() });
    await p.start(0);
    expect(h.installCalls).toHaveLength(0);
    expect(h.spawnCalls).toHaveLength(1);
    expect(h.spawnCalls[0].bin).toBe(expected);
  });

  it('config-file mode with a cached binary on a new instar version: no re-install, no probe, no heal; spawns the existing binary (Identity 7090ab5f)', async () => {
    const stateDir = tmp();
    const expected = resolveCloudflaredBin(stateDir, {}).path;
    const configFile = path.join(stateDir, 'cf.yml');
    fs.writeFileSync(configFile, 'tunnel: x\n');
    writeBin(expected, script('2026.11.0'));
    // No installedFor record (as on the first boot after an update) and a probe that would call it damaged:
    // the default route would re-install and heal; config-file mode must do neither.
    const before = fs.readFileSync(expected);
    const probe = vi.fn(async (): Promise<ProbeResult> => ({ kind: 'damaged', reason: '--version exited 1' }));
    const p = new CloudflareNamedProvider({
      configFile, hostname: 'h.example', stateDir, startTimeoutMs: 50,
      cloudflaredCacheDeps: baseDeps({ instarVersion: async () => '9.9.9', probe }),
    });
    await p.start(0);
    expect(h.installCalls).toHaveLength(0);
    expect(probe).not.toHaveBeenCalled();
    expect(fs.readFileSync(expected).equals(before)).toBe(true);
    expect(h.spawnCalls).toHaveLength(1);
    expect(h.spawnCalls[0].bin).toBe(expected);
    expect(reports).toHaveLength(0);
  });
});

describe('atomic install and heal', () => {
  const damaged = () => async (): Promise<ProbeResult> => ({ kind: 'damaged', reason: '--version exited 1' });

  it('a failed --version with a failing heal download leaves the existing binary byte-identical', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.1.0', { exit: 1 }));
    markInstalledFor(stateDir);
    const before = fs.readFileSync(bin);
    h.installImpl = async () => { throw new Error('offline'); };
    const cache = new CloudflaredCache(stateDir, { install: (t) => h.installImpl!(t), ...baseDeps() });
    await expect(cache.prepareForStart()).rejects.toThrow(/binary-missing/);
    expect(fs.readFileSync(bin).equals(before)).toBe(true);
    expect(reports).toHaveLength(1);
  });

  it('a --version timeout triggers no heal', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.1.0'));
    markInstalledFor(stateDir);
    const install = vi.fn(installWriting());
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps({ probe: async () => ({ kind: 'timeout' }) }) });
    await cache.prepareForStart();
    expect(install).not.toHaveBeenCalled();
  });

  it('EACCES is reported, never healed', async () => {
    const stateDir = tmp();
    writeBin(resolveCloudflaredBin(stateDir, {}).path, script('2026.1.0'));
    markInstalledFor(stateDir);
    const install = vi.fn(installWriting());
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps({ probe: async () => ({ kind: 'eacces', reason: 'EACCES' }) }) });
    await cache.prepareForStart();
    expect(install).not.toHaveBeenCalled();
    expect(reports).toHaveLength(1);
  });

  it('heals at most once per instar version, across restarts', async () => {
    const stateDir = tmp();
    writeBin(resolveCloudflaredBin(stateDir, {}).path, script('2026.1.0', { exit: 1 }));
    markInstalledFor(stateDir);
    const install = vi.fn(async () => { throw new Error('offline'); });
    const first = new CloudflaredCache(stateDir, { install, ...baseDeps({ probe: damaged() }) });
    await expect(first.prepareForStart()).rejects.toThrow(/binary-missing/);
    expect(install).toHaveBeenCalledTimes(1);
    // "Restart": a new instance, same version — no second heal; the start proceeds with a report.
    const second = new CloudflaredCache(stateDir, { install, ...baseDeps({ probe: damaged() }) });
    await second.prepareForStart();
    expect(install).toHaveBeenCalledTimes(1);
    // A new instar version gets a new budget (its per-version re-install fails first, then the heal).
    const third = new CloudflaredCache(stateDir, { install, ...baseDeps({ probe: damaged(), instarVersion: async () => '1.0.1' }) });
    await expect(third.prepareForStart()).rejects.toThrow(/binary-missing/);
    expect(install).toHaveBeenCalledTimes(3);
  });

  it('install probe uses a 60 s timeout, start probe 10 s (a 30 s install probe is accepted)', async () => {
    const stateDir = tmp();
    const calls: number[] = [];
    const cache = new CloudflaredCache(stateDir, {
      install: installWriting(),
      ...baseDeps({ probe: async (_b, t) => { calls.push(t); return { kind: 'ok', version: '2026.12.0' }; } }),
    });
    await cache.prepareForStart(); // missing → install → install probe
    await cache.prepareForStart(); // present → start probe
    expect(calls).toEqual([60_000, 10_000]);
    expect(30_000).toBeLessThan(calls[0]);
  });

  it('a second download while one is in flight is not started', async () => {
    const stateDir = tmp();
    let finish!: () => void;
    const gate = new Promise<void>((r) => { finish = r; });
    const install = vi.fn(async (to: string) => { writeBin(to, script('2026.12.0')); await gate; return to; });
    const a = new CloudflaredCache(stateDir, { install, ...baseDeps() });
    const b = new CloudflaredCache(stateDir, { install, ...baseDeps() });
    const pa = a.prepareForStart();
    await vi.waitFor(() => expect(install).toHaveBeenCalledTimes(1));
    const pb = b.prepareForStart();
    await new Promise((r) => setTimeout(r, 30));
    finish();
    await Promise.all([pa, pb]);
    expect(install).toHaveBeenCalledTimes(1);
  });

  it('the sweep spares the temp folder of a running download (in-flight set, under the lock)', async () => {
    const stateDir = tmp();
    let finish!: () => void;
    const gate = new Promise<void>((r) => { finish = r; });
    const cache = new CloudflaredCache(stateDir, { install: async (to) => { writeBin(to, script('2026.12.0')); await gate; return to; }, ...baseDeps() });
    const started = cache.prepareForStart();
    await vi.waitFor(() => expect([...inFlightTempPaths()].some((p) => p.startsWith(cache.dir))).toBe(true));
    const temp = [...inFlightTempPaths()].find((p) => p.startsWith(cache.dir))!;
    await vi.waitFor(() => expect(fs.existsSync(temp)).toBe(true));
    const removed = await withCacheLock(cache.dir, () => sweepTempsUnlocked(cache.dir));
    expect(removed).toEqual([]);
    expect(fs.existsSync(temp)).toBe(true);
    finish();
    await started;
  });

  it('an abandoned (stalled) download leaves the binary untouched and a late completion renames nothing', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.1.0', { exit: 1 }));
    markInstalledFor(stateDir);
    const before = fs.readFileSync(bin);
    let finish!: () => void;
    const gate = new Promise<void>((r) => { finish = r; });
    let tempTarget = '';
    const cache = new CloudflaredCache(stateDir, {
      install: async (to) => { tempTarget = to; await gate; writeBin(to, script('2026.12.0')); return to; },
      ...baseDeps({ probe: async (b) => (b === bin ? { kind: 'damaged', reason: 'exit 1' } : { kind: 'ok', version: '2026.12.0' }), stallMs: 60, stallPollMs: 20 }),
    });
    await expect(cache.prepareForStart()).rejects.toThrow(/binary-missing/);
    // The slot and set entry were freed at once.
    expect([...inFlightTempPaths()].some((p) => p.startsWith(cache.dir))).toBe(false);
    finish(); // late completion
    await vi.waitFor(() => expect(fs.existsSync(tempTarget)).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.readFileSync(bin).equals(before)).toBe(true);
    // The next sweep removes the abandoned temp (own pid, not in the set).
    const removed = await withCacheLock(cache.dir, () => sweepTempsUnlocked(cache.dir));
    expect(removed).toContain(path.dirname(tempTarget));
  });
});

describe('no automatic refresh (security review 2026-12-08)', () => {
  it('prepareForStart never contacts a release index and never downloads when the binary exists and installedFor is the current version', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.11.0'));
    markInstalledFor(stateDir, '1.0.0');
    const before = fs.readFileSync(bin);
    const install = vi.fn(installWriting());
    const request = vi.spyOn(https, 'request');
    const get = vi.spyOn(https, 'get');
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps({ probe: async () => ({ kind: 'ok', version: '2026.11.0' }) }) });
    await cache.prepareForStart();
    await cache.prepareForStart();
    await new Promise((r) => setTimeout(r, 30));
    expect(install).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(fs.readFileSync(bin).equals(before)).toBe(true);
    // The refresh API and its network dependency are gone, not merely unused.
    const deps = (cache as unknown as { deps: Record<string, unknown> }).deps;
    expect('fetchLatestTag' in deps).toBe(false);
    expect('onSwap' in deps).toBe(false);
    expect((cache as unknown as Record<string, unknown>).checkFreshness).toBeUndefined();
    expect((cache as unknown as Record<string, unknown>).scheduleFreshnessCheck).toBeUndefined();
    const code = fs.readFileSync(path.join(SRC, 'core', 'externalCaches.ts'), 'utf-8');
    expect(code).not.toMatch(/releases\/latest/);
    expect(code).not.toMatch(/node:https/);
  });

  it('a leftover .next from an older build is never run or swapped in: the binary is unchanged and .next is removed', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.11.0'));
    const before = fs.readFileSync(bin);
    const next = path.join(path.dirname(bin), 'cloudflared.next');
    writeBin(next, script('2026.12.0'));
    markInstalledFor(stateDir);
    const probed: string[] = [];
    const install = vi.fn(installWriting());
    const cache = new CloudflaredCache(stateDir, {
      install,
      ...baseDeps({ probe: async (b) => { probed.push(b); return { kind: 'ok', version: '2026.11.0' }; } }),
    });
    await cache.prepareForStart();
    expect(fs.readFileSync(bin).equals(before)).toBe(true);
    expect(fs.existsSync(next)).toBe(false);
    expect(probed).toEqual([bin]);
    expect(install).not.toHaveBeenCalled();
  });

  it('tunnel providers schedule nothing after start', async () => {
    for (const file of ['tunnel/CloudflareQuickProvider.ts', 'tunnel/CloudflareNamedProvider.ts']) {
      const code = fs.readFileSync(path.join(SRC, file), 'utf-8');
      expect(code, file).not.toMatch(/scheduleFreshnessCheck|checkFreshness|onSwap/);
    }
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    const request = vi.spyOn(https, 'request');
    const p = new CloudflareQuickProvider({ port: 4099, stateDir, startTimeoutMs: 10_000, cloudflaredCacheDeps: baseDeps() });
    await startQuick(p);
    await new Promise((r) => setTimeout(r, 50));
    expect(h.installCalls).toHaveLength(1); // the install-if-missing only
    expect(request).not.toHaveBeenCalled();
    expect(fs.readdirSync(path.dirname(bin)).filter((n) => n.includes('.next'))).toEqual([]);
  }, FIRST_LAUNCH_TEST_MS);
});

describe('once-per-version re-install (parity with the old per-update package install)', () => {
  it('a new instar version with a working binary re-installs exactly once and records installedFor; the same version again installs nothing', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.11.0'));
    markInstalledFor(stateDir, '1.0.0');
    const install = vi.fn(installWriting('2026.12.0'));
    const deps = baseDeps({ instarVersion: async () => '1.0.1' });
    const first = new CloudflaredCache(stateDir, { install, ...deps });
    await first.prepareForStart();
    expect(install).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(bin, 'utf-8')).toContain('2026.12.0');
    expect(readRecord(stateDir).installedFor).toBe('1.0.1');
    // "Restart" on the same version: nothing is downloaded.
    const second = new CloudflaredCache(stateDir, { install, ...deps });
    await second.prepareForStart();
    expect(install).toHaveBeenCalledTimes(1);
  });

  it('a record without installedFor (first boot after this update) re-installs once', async () => {
    const stateDir = tmp();
    writeBin(resolveCloudflaredBin(stateDir, {}).path, script('2026.11.0'));
    const install = vi.fn(installWriting('2026.12.0'));
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps() });
    await cache.prepareForStart();
    await cache.prepareForStart();
    expect(install).toHaveBeenCalledTimes(1);
    expect(readRecord(stateDir).installedFor).toBe('1.0.0');
  });

  it('a failed per-version download keeps the old binary byte-identical, reports once and does not throw', async () => {
    const stateDir = tmp();
    const bin = resolveCloudflaredBin(stateDir, {}).path;
    writeBin(bin, script('2026.11.0'));
    markInstalledFor(stateDir, '1.0.0');
    const before = fs.readFileSync(bin);
    const install = vi.fn(async (): Promise<string> => { throw new Error('offline'); });
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps({ instarVersion: async () => '1.0.1' }) });
    await expect(cache.prepareForStart()).resolves.toBeUndefined();
    expect(install).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(bin).equals(before)).toBe(true);
    expect(reports).toHaveLength(1);
    expect(reports[0].feature).toBe('Tunnel.cloudflaredBinary');
    expect(reports[0].fallback).toBe('keep the current cloudflared binary');
    // Claimed before the download: the next start on this version does not retry.
    expect(readRecord(stateDir).installedFor).toBe('1.0.1');
    await cache.prepareForStart();
    expect(install).toHaveBeenCalledTimes(1);
  });

  it('a missing binary installed at start records installedFor (no second download for this version)', async () => {
    const stateDir = tmp();
    const install = vi.fn(installWriting());
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps() });
    await cache.prepareForStart();
    expect(readRecord(stateDir).installedFor).toBe('1.0.0');
    await cache.prepareForStart();
    expect(install).toHaveBeenCalledTimes(1);
  });

  it('CLOUDFLARED_BIN set: a new instar version never installs', async () => {
    const stateDir = tmp();
    const own = path.join(tmp(), 'my-cloudflared');
    writeBin(own, script('2025.1.0'));
    const install = vi.fn(installWriting());
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps({ env: { CLOUDFLARED_BIN: own }, instarVersion: async () => '9.9.9' }) });
    await cache.prepareForStart();
    await cache.prepareForStart();
    expect(install).not.toHaveBeenCalled();
    expect(fs.readFileSync(own, 'utf-8')).toContain('2025.1.0');
  });
});

describe('CLOUDFLARED_BIN', () => {
  it('non-empty disables install, heal and deletes', async () => {
    const stateDir = tmp();
    const own = path.join(tmp(), 'my-cloudflared');
    writeBin(own, script('2025.1.0', { exit: 1 }));
    const install = vi.fn(installWriting());
    const cache = new CloudflaredCache(stateDir, { install, ...baseDeps({ env: { CLOUDFLARED_BIN: own } }) });
    expect(cache.binPath).toBe(own);
    expect(cache.managed).toBe(false);
    await cache.prepareForStart();
    expect(install).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(stateDir, 'state', 'caches'))).toBe(false);
  });

  it('empty means unset (managed)', () => {
    const cache = new CloudflaredCache(tmp(), { install: installWriting(), ...baseDeps({ env: { CLOUDFLARED_BIN: '' } }) });
    expect(cache.managed).toBe(true);
  });
});
