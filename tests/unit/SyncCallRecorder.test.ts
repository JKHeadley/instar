/**
 * SyncCallRecorder — wraps execFileSync / spawnSync / execSync and records only slow calls:
 * the command basename, duration and caller, never arguments or paths.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync as esmExecFileSync } from 'node:child_process';
import { SyncCallRecorder, commandBasename, callerFrom, type SyncCallRecord } from '../../src/monitoring/SyncCallRecorder.js';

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
    expect(commandBasename('execFileSync', undefined)).toBe('(unknown)');
  });

  it('skips this module and node internals, and returns the first app frame', () => {
    const stack = ['Error', '    at SyncCallRecorder.wrap (/x/dist/monitoring/SyncCallRecorder.js:10:5)', '    at node:child_process:900:1', '    at SessionMonitor.poll (/x/dist/monitoring/SessionMonitor.js:242:9)'].join('\n');
    expect(callerFrom(stack)).toEqual({ fn: 'SessionMonitor.poll', file: 'SessionMonitor.js', line: 242 });
    expect(callerFrom(undefined)).toBeNull();
  });
});
