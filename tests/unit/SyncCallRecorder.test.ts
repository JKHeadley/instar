/**
 * SyncCallRecorder — wraps execFileSync / spawnSync / execSync and records only slow calls:
 * the command basename, duration and caller, never arguments or paths.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync as esmExecFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cpModule from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SyncCallRecorder, commandBasename, callerFrom, installSyncCallRecorder, SYNC_CALLS_FILE, type SyncCallRecord } from '../../src/monitoring/SyncCallRecorder.js';

function fakeCp() {
  const calls: unknown[][] = [];
  const mk = (name: string, ret: unknown) => function namedOriginal(...a: unknown[]) { calls.push([name, ...a]); if (a[0] === 'boom') throw new Error('child failed'); return ret; };
  return { cp: { execFileSync: mk('execFileSync', 'out'), spawnSync: mk('spawnSync', { status: 0 }), execSync: mk('execSync', 'x'), other: 1 } as Record<string, unknown>, calls };
}

function clockSteps(durations: number[]) {
  let t = 0; let i = 0; let start = true;
  return () => { if (start) { start = false; return t; } start = true; t += durations[i++] ?? 0; return t; };
}

describe('SyncCallRecorder', () => {
  let rec: SyncCallRecorder | null = null;
  afterEach(() => { rec?.uninstall(); rec = null; });

  it('records only calls at or above the threshold, with basename, duration and caller', () => {
    const out: string[] = [];
    const { cp } = fakeCp();
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 250, clock: clockSteps([10, 400]), write: (l) => out.push(l) }).install(cp);
    function fastCaller() { return (cp.execFileSync as (...a: unknown[]) => unknown)('/opt/homebrew/bin/tmux', ['capture-pane', '-t', '=secret-session']); }
    function slowCaller() { return (cp.execFileSync as (...a: unknown[]) => unknown)('/opt/homebrew/bin/tmux', ['has-session', '-t', '=secret-session']); }
    expect(fastCaller()).toBe('out');
    expect(slowCaller()).toBe('out');
    expect(out).toHaveLength(1);
    const r = JSON.parse(out[0]) as SyncCallRecord;
    expect(r).toMatchObject({ fn: 'execFileSync', cmd: 'tmux', ms: 400 });
    expect(r.caller).toMatchObject({ fn: 'slowCaller', file: 'SyncCallRecorder.test.ts' });
    expect(out[0]).not.toContain('secret-session');
    expect(out[0]).not.toContain('/opt/homebrew');
  });

  it('never changes the result or the error of the call', () => {
    const { cp, calls } = fakeCp();
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 0, clock: clockSteps([1, 1, 1]), write: () => {} }).install(cp);
    expect((cp.spawnSync as (...a: unknown[]) => unknown)('git', ['status'])).toEqual({ status: 0 });
    expect(() => (cp.execFileSync as (...a: unknown[]) => unknown)('boom')).toThrow('child failed');
    expect(calls.map((c) => c[0])).toEqual(['spawnSync', 'execFileSync']);
    expect((cp.execFileSync as { name: string }).name).toBe('namedOriginal');
  });

  it('a throwing writer is counted and never reaches the caller', () => {
    const { cp } = fakeCp();
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 0, clock: clockSteps([5]), write: () => { throw new Error('disk full'); } }).install(cp);
    expect((cp.execSync as (...a: unknown[]) => unknown)('ls -la /private')).toBe('x');
    expect(rec.stats().faults).toBe(1);
  });

  it('caps records per minute and carries the dropped count on the next record', () => {
    const out: string[] = [];
    let now = 0;
    const { cp } = fakeCp();
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 0, maxRecordsPerMinute: 2, now: () => now, clock: clockSteps(Array(10).fill(5)), write: (l) => out.push(l) }).install(cp);
    for (let i = 0; i < 5; i++) (cp.execFileSync as (...a: unknown[]) => unknown)('ps');
    expect(out).toHaveLength(2);
    now += 61_000;
    (cp.execFileSync as (...a: unknown[]) => unknown)('ps');
    expect(JSON.parse(out[2]).dropped).toBe(3);
  });

  it('install is idempotent and uninstall restores the originals', () => {
    const { cp } = fakeCp();
    const orig = cp.execFileSync;
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', write: () => {} }).install(cp);
    const wrapped = cp.execFileSync;
    rec.install(cp);
    expect(cp.execFileSync).toBe(wrapped);
    rec.uninstall(); rec = null;
    expect(cp.execFileSync).toBe(orig);
  });

  it('on the real module, an ES-module named import sees the wrapper (syncBuiltinESMExports)', () => {
    const out: string[] = [];
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 150, write: (l) => out.push(l) }).install();
    esmExecFileSync('/bin/sleep', ['0.3']);
    rec.uninstall(); rec = null;
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0])).toMatchObject({ fn: 'execFileSync', cmd: 'sleep' });
    expect(out[0]).not.toContain('0.3');
  });
});

describe('commandBasename and callerFrom', () => {
  it('keeps only the basename, and for execSync only the first word', () => {
    expect(commandBasename('execFileSync', '/usr/local/bin/git')).toBe('git');
    expect(commandBasename('execSync', '"/a b/tmux" capture-pane -t =x')).toBe('tmux');
    expect(commandBasename('spawnSync', 'C:\\Tools\\git.exe')).toBe('git.exe');
    expect(commandBasename('execFileSync', undefined)).toBe('other');
  });

  it('never logs a leading environment assignment or a prefix word: the first real command only', () => {
    expect(commandBasename('execSync', 'FOO=secret cmd --flag')).toBe('cmd');
    expect(commandBasename('execSync', 'TOKEN=abc123 git push origin')).toBe('git');
    expect(commandBasename('execSync', 'A=1 B="two words" /usr/bin/env -i PATH=/x sudo -E /opt/bin/tool arg')).toBe('tool');
    expect(commandBasename('execSync', 'TOKEN=abc123')).toBe('other');
    expect(commandBasename('execSync', 'sh -c "TOKEN=zz git push"')).toBe('sh>git');
    expect(commandBasename('execSync', "bash -c 'echo hi'")).toBe('bash>echo');
    expect(commandBasename('execFileSync', '/bin/we\nird;name')).toBe('other');
    expect(commandBasename('execSync', '$(cat secret) x')).toBe('other');
    for (const c of ['FOO=secret cmd', 'TOKEN=abc123 git push', 'TOKEN=abc123', 'sh -c "TOKEN=abc123 git"']) expect(commandBasename('execSync', c)).not.toMatch(/secret|abc123/);
  });

  it('skips this module and node internals, and returns the first app frame', () => {
    const stack = ['Error', '    at SyncCallRecorder.wrap (/x/dist/monitoring/SyncCallRecorder.js:10:5)', '    at node:child_process:900:1', '    at SessionMonitor.poll (/x/dist/monitoring/SessionMonitor.js:242:9)'].join('\n');
    expect(callerFrom(stack)).toEqual({ fn: 'SessionMonitor.poll', file: 'SessionMonitor.js', line: 242 });
    expect(callerFrom(undefined)).toBeNull();
  });
});

describe('SyncCallRecorder on the real module and the real file', () => {
  let dir: string;
  afterEach(() => { if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/SyncCallRecorder.test.ts' }); });

  it('wraps the real module only once per process, however many instances ask', () => {
    const before = cpModule.execFileSync;
    const a = new SyncCallRecorder({ projectDir: '/tmp/x', write: () => {} }).install();
    const once = cpModule.execFileSync;
    const b = new SyncCallRecorder({ projectDir: '/tmp/x', write: () => {} }).install();
    expect(cpModule.execFileSync).toBe(once);
    expect(installSyncCallRecorder({ projectDir: '/tmp/x' })).toBe(a);
    b.uninstall(); // not the installed one: must not restore anything
    expect(cpModule.execFileSync).toBe(once);
    a.uninstall();
    expect(cpModule.execFileSync).toBe(before);
  });

  it('enabled false leaves the real functions identical', () => {
    const before = { e: cpModule.execFileSync, s: cpModule.spawnSync, x: cpModule.execSync };
    expect(installSyncCallRecorder({ projectDir: '/tmp/x', monitoring: { syncCallRecorder: { enabled: false } } })).toBeNull();
    expect({ e: cpModule.execFileSync, s: cpModule.spawnSync, x: cpModule.execSync }).toEqual(before);
  });

  it('creates logs/ when missing, appends real lines, and trims to maxLines', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-'));
    const { cp } = fakeCp();
    const rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxLines: 3, trimEvery: 1, maxRecordsPerMinute: 100, clock: clockSteps(Array(20).fill(5)) }).install(cp);
    for (let i = 0; i < 6; i++) (cp.execFileSync as (...a: unknown[]) => unknown)(`cmd${i}`);
    const file = path.join(dir, SYNC_CALLS_FILE);
    for (let i = 0; i < 50 && !(fs.existsSync(file) && fs.readFileSync(file, 'utf-8').includes('cmd5')); i++) await new Promise((r) => setTimeout(r, 20));
    await new Promise((r) => setTimeout(r, 100));
    const lines = fs.readFileSync(file, 'utf-8').trim().split('\n');
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.map((l) => JSON.parse(l).cmd)).toContain('cmd5');
    rec.uninstall();
  });
});
