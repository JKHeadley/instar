/**
 * The shadow-restore helper (src/templates/scripts/instar-shadow-restore.mjs) restores a
 * missing shadow install at its RECORDED version only, or refuses and changes nothing.
 * Spec: docs/specs/watchdog-heal-keeps-version.md.
 *
 * Runs the real .mjs as a child process against temporary state folders. npm is a stub
 * (INSTAR_SHADOW_RESTORE_NPM_CLI) that records its arguments and builds a fake package,
 * so no network and no real install happen.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HELPER = path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-shadow-restore.mjs');

let tmp: string;
let stateDir: string;
let npmLog: string;
let npmStub: string;

/** A fake installed package: package.json with `version`, and dist/cli.js unless `noCli`. */
function fakeInstall(dir: string, version: string, opts: { noCli?: boolean; lockVersion?: string } = {}): void {
  const pkg = path.join(dir, 'node_modules', 'instar');
  fs.mkdirSync(path.join(pkg, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'instar', version }));
  if (!opts.noCli) fs.writeFileSync(path.join(pkg, 'dist', 'cli.js'), `// instar ${version}\n`);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'instar-shadow', private: true, dependencies: { instar: version } }));
  if (opts.lockVersion !== undefined) {
    fs.writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/instar': { version: opts.lockVersion } } }));
  }
}

function writeNpmStub(installs: string | null): void {
  // Records argv; on `install instar@X --prefix DIR` builds a fake package at `installs` (or X).
  fs.writeFileSync(npmStub, `
const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(npmLog)}, JSON.stringify(args) + '\\n');
if (args[0] === 'rebuild') process.exit(0);
const spec = args.find((a) => a.startsWith('instar@'));
const prefix = args[args.indexOf('--prefix') + 1];
const version = ${installs === null ? 'null' : JSON.stringify(installs)} ?? (spec ? spec.slice('instar@'.length) : null);
if (process.env.NPM_STUB_SLEEP_MS) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.NPM_STUB_SLEEP_MS));
if (!version) process.exit(1);
const pkg = path.join(prefix, 'node_modules', 'instar');
fs.mkdirSync(path.join(pkg, 'dist'), { recursive: true });
fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'instar', version }));
fs.writeFileSync(path.join(pkg, 'dist', 'cli.js'), '// stub\\n');
`);
}

function npmCalls(): string[][] {
  if (!fs.existsSync(npmLog)) return [];
  return fs.readFileSync(npmLog, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function run(...extra: string[]): { code: number | null; out: string; err: string } {
  const r = spawnSync(process.execPath, [HELPER, stateDir, ...extra], {
    encoding: 'utf-8',
    env: { ...process.env, INSTAR_SHADOW_RESTORE_NPM_CLI: npmStub },
    timeout: 30_000,
  });
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

/** Every file under `dir` with its content, for byte-for-byte comparison. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = fs.readFileSync(p, 'utf-8');
    }
  };
  walk(dir);
  return out;
}

const shadow = () => path.join(stateDir, 'shadow-install');
const shadowVersion = () => JSON.parse(fs.readFileSync(path.join(shadow(), 'node_modules', 'instar', 'package.json'), 'utf-8')).version;
const hasCli = () => fs.existsSync(path.join(shadow(), 'node_modules', 'instar', 'dist', 'cli.js'));

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shadow-restore-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  npmLog = path.join(tmp, 'npm-calls.jsonl');
  npmStub = path.join(tmp, 'npm-cli-stub.js');
  writeNpmStub(null);
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/shadow-restore-helper.test.ts:cleanup' });
});

describe('shadow-restore helper: restores the recorded version or refuses', () => {
  it('does nothing when the entry point is present', () => {
    fakeInstall(shadow(), '1.3.2300');
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(r.out).toMatch(/nothing to restore/);
    expect(npmCalls()).toHaveLength(0);
  });

  it('a plain release recorded in the lock: npm installs exactly that version, and the result is swapped in', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true, lockVersion: '1.3.2300' });
    // The installed package.json is the first source; make it unreadable so the lock is used.
    fs.writeFileSync(path.join(shadow(), 'node_modules', 'instar', 'package.json'), '{ not json');
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(r.out).toMatch(/restored v1\.3\.2300 \(recorded in package-lock\.json\) from the registry/);
    const calls = npmCalls();
    // Install with scripts off, then rebuild the native module: the update path's two steps.
    expect(calls).toHaveLength(2);
    expect(calls[1].slice(0, 2)).toEqual(['rebuild', 'better-sqlite3']);
    expect(calls[0]).toContain('instar@1.3.2300');
    expect(calls[0]).toContain('--save-exact');
    expect(calls[0]).toContain('--ignore-scripts');
    expect(calls[0].some((a) => a === 'instar' || a === 'instar@latest' || a.includes('latest'))).toBe(false);
    expect(shadowVersion()).toBe('1.3.2300');
    expect(hasCli()).toBe(true);
    // The broken folder is kept aside, never deleted.
    expect(fs.readdirSync(stateDir).some((n) => n.startsWith('shadow-install.broken-'))).toBe(true);
  });

  it('a partial install: the version in its own package.json is restored', () => {
    fakeInstall(shadow(), '1.3.2301', { noCli: true });
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(npmCalls()[0]).toContain('instar@1.3.2301');
    expect(shadowVersion()).toBe('1.3.2301');
  });

  it('a development build with a matching .previous: copied, and the copy it came from is left byte for byte', () => {
    const dev = '1.3.2215-dev.47914499405001.d68d1ae15a71';
    fakeInstall(shadow(), dev, { noCli: true });
    const prev = path.join(stateDir, 'shadow-install.previous');
    fakeInstall(prev, dev);
    const before = snapshot(prev);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(r.out).toMatch(/from local copy shadow-install\.previous/);
    expect(npmCalls()).toHaveLength(0);
    expect(shadowVersion()).toBe(dev);
    expect(hasCli()).toBe(true);
    expect(snapshot(prev)).toEqual(before);
  });

  it('a development build matched only by a held-previous copy: copied from it', () => {
    const dev = '1.3.2215-dev.1.abc';
    fakeInstall(shadow(), dev, { noCli: true });
    fakeInstall(path.join(stateDir, 'shadow-install.previous'), '1.3.2214'); // a different version: not used
    const held = path.join(stateDir, 'shadow-install.held-previous-ST-1');
    fakeInstall(held, dev);
    const before = snapshot(held);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(r.out).toMatch(/shadow-install\.held-previous-ST-1/);
    expect(shadowVersion()).toBe(dev);
    expect(snapshot(held)).toEqual(before);
  });

  it('a development build with no matching copy: refuses, calls no npm, changes nothing', () => {
    const dev = '1.3.2215-dev.47914499405001.d68d1ae15a71';
    fakeInstall(shadow(), dev, { noCli: true });
    fakeInstall(path.join(stateDir, 'shadow-install.previous'), '1.3.2214');
    const before = snapshot(stateDir);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(3);
    expect(r.out).toMatch(/refused: .*development or prerelease build/);
    expect(npmCalls()).toHaveLength(0);
    expect(snapshot(stateDir)).toEqual(before);
  });

  it('the whole folder vanished: the version from last-migrated-version.json is restored exactly', () => {
    fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: '1.3.2299' }));
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(r.out).toMatch(/recorded in last-migrated-version\.json/);
    expect(npmCalls()[0]).toContain('instar@1.3.2299');
    expect(shadowVersion()).toBe('1.3.2299');
  });

  it('no recorded version anywhere: refuses and never writes "latest"', () => {
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(3);
    expect(r.out).toMatch(/no recorded version/);
    expect(npmCalls()).toHaveLength(0);
    expect(fs.existsSync(shadow())).toBe(false);
  });

  it('npm installs a different version than recorded: fails, nothing is swapped in, and its own staging folder is removed', () => {
    writeNpmStub('1.3.9999');
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(1);
    expect(r.out).toMatch(/npm installed v1\.3\.9999, not v1\.3\.2300/);
    expect(hasCli()).toBe(false);
    expect(shadowVersion()).toBe('1.3.2300');
    // Repeated failures (the watchdog retries) must not pile up staging folders or a lock.
    run();
    expect(fs.readdirSync(stateDir).filter((n) => n.startsWith('shadow-install.restore'))).toEqual([]);
  });

  it('works from a folder whose path has a space and a non-ASCII character', () => {
    const odd = path.join(tmp, 'with space é', '.instar');
    fs.mkdirSync(path.join(odd, 'state'), { recursive: true });
    const helperCopy = path.join(odd, 'instar-shadow-restore.mjs');
    fs.copyFileSync(HELPER, helperCopy);
    fs.writeFileSync(path.join(odd, 'state', 'last-migrated-version.json'), JSON.stringify({ version: '1.3.2299' }));
    const r = spawnSync(process.execPath, [helperCopy, odd], { encoding: 'utf-8', env: { ...process.env, INSTAR_SHADOW_RESTORE_NPM_CLI: npmStub }, timeout: 30_000 });
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
    expect(r.stdout).toMatch(/restored v1\.3\.2299/);
    expect(fs.existsSync(path.join(odd, 'shadow-install', 'node_modules', 'instar', 'dist', 'cli.js'))).toBe(true);
  });

  it('one restore at a time: a fresh lock refuses, a stale one is taken over', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    const lock = `${shadow()}.restore.lock`;
    fs.writeFileSync(lock, `${process.pid} now\n`); // a live holder (this test process)
    const held = run();
    expect(held.code).toBe(3);
    expect(held.out).toMatch(/another restore of this install is running/);
    expect(npmCalls()).toHaveLength(0);
    const old = new Date(Date.now() - 20 * 60 * 1000);
    fs.utimesSync(lock, old, old);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(fs.existsSync(lock)).toBe(false);
  });

  it('a killed run: its lock is taken over at once (the pid is gone) and its old staging folder is swept, a fresh one kept', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    // Above macOS kern.maxproc and Linux pid_max: never a live process.
    fs.writeFileSync(`${shadow()}.restore.lock`, `99999999 2026-12-08T00:00:00Z\n`);
    const old = path.join(stateDir, 'shadow-install.restore-Old123');
    const fresh = path.join(stateDir, 'shadow-install.restore-New123');
    fs.mkdirSync(old); fs.mkdirSync(fresh);
    const t = new Date(Date.now() - 20 * 60 * 1000);
    fs.utimesSync(old, t, t);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
    expect(fs.existsSync(`${shadow()}.restore.lock`)).toBe(false);
    expect(fs.statSync(shadow()).mode & 0o777).toBe(0o755);
  });

  it('six restores racing for a dead run\'s lock: exactly one installs', async () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    fs.writeFileSync(`${shadow()}.restore.lock`, `99999999 2026-12-08T00:00:00Z\n`);
    const { spawn } = await import('node:child_process');
    const runs = Array.from({ length: 6 }, () => new Promise<number | null>((resolve) => {
      const c = spawn(process.execPath, [HELPER, stateDir], { env: { ...process.env, INSTAR_SHADOW_RESTORE_NPM_CLI: npmStub, NPM_STUB_SLEEP_MS: '400' }, stdio: 'ignore' });
      c.on('exit', (code) => resolve(code));
    }));
    const codes = await Promise.all(runs);
    expect(npmCalls().filter((a) => a[0] === 'install')).toHaveLength(1);
    expect(codes.filter((c) => c === 1)).toEqual([]);
    expect(hasCli()).toBe(true);
    expect(fs.existsSync(`${shadow()}.restore.lock`)).toBe(false);
  }, 30_000);

  it('a dead lock while another run is mid-takeover: this run yields and installs nothing', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    fs.writeFileSync(`${shadow()}.restore.lock`, `99999999 2026-12-08T00:00:00Z\n`);
    fs.mkdirSync(`${shadow()}.restore.lock.takeover`);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(3);
    expect(r.out).toMatch(/another restore of this install is running/);
    expect(npmCalls()).toHaveLength(0);
    expect(fs.existsSync(`${shadow()}.restore.lock.takeover`)).toBe(true);
  });

  it('a takeover folder left by a run killed mid-takeover is cleared, and the dead lock is taken over', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    fs.writeFileSync(`${shadow()}.restore.lock`, `99999999 2026-12-08T00:00:00Z\n`);
    const takeover = `${shadow()}.restore.lock.takeover`;
    fs.mkdirSync(takeover);
    const t = new Date(Date.now() - 2 * 60 * 1000);
    fs.utimesSync(takeover, t, t);
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(npmCalls().filter((a) => a[0] === 'install')).toHaveLength(1);
    expect(hasCli()).toBe(true);
    expect(fs.existsSync(takeover)).toBe(false);
    expect(fs.existsSync(`${shadow()}.restore.lock`)).toBe(false);
  });

  // A root user ignores the folder's write bit, so the fault cannot be made there.
  it.skipIf(typeof process.getuid === 'function' && process.getuid() === 0)('a lock that cannot be written is refused by its error code, not reported as a busy restore', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    fs.chmodSync(stateDir, 0o555);
    let r: ReturnType<typeof run>;
    try {
      r = run();
    } finally {
      fs.chmodSync(stateDir, 0o755);
    }
    expect(r.code, `${r.out}\n${r.err}`).toBe(3);
    expect(r.out).toMatch(/restore lock could not be taken \(EACCES/);
    expect(r.out).not.toMatch(/another restore of this install is running/);
    expect(npmCalls()).toHaveLength(0);
    expect(fs.existsSync(`${shadow()}.restore.lock`)).toBe(false);
  });

  it('--local-only (the lifeline preflight) never uses the registry', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    const r = run('--local-only');
    expect(r.code, `${r.out}\n${r.err}`).toBe(3);
    expect(r.out).toMatch(/does not use the registry/);
    expect(npmCalls()).toHaveLength(0);
  });

  it('--dry-run reports what it would do and changes nothing', () => {
    fakeInstall(shadow(), '1.3.2300', { noCli: true });
    const before = snapshot(stateDir);
    const r = run('--dry-run');
    expect(r.code, `${r.out}\n${r.err}`).toBe(0);
    expect(r.out).toMatch(/dry run: would install exactly instar@1\.3\.2300/);
    expect(npmCalls()).toHaveLength(0);
    expect(snapshot(stateDir)).toEqual(before);
  });

  it('a version string that is not a version is never used', () => {
    fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: 'latest' }));
    const r = run();
    expect(r.code, `${r.out}\n${r.err}`).toBe(3);
    expect(npmCalls()).toHaveLength(0);
  });
});
