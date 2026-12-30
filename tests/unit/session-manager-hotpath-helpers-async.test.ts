/**
 * tmux-event-loop-resilience §A — the async hot-path helper twins.
 *
 * Each `...Async` twin runs the bounded, SIGKILL-capped wrapper but preserves the
 * sync original's observable contract EXACTLY (the parsing/scan logic is shared so
 * it cannot drift). These tests exercise the REAL methods through a mocked
 * `node:child_process`; the per-op handler decides each tmux/ps outcome.
 *
 * Covered:
 *  - captureOutputAsync → null on a non-success (indeterminate) outcome
 *  - hasActiveProcessesAsync → TRUE fail-safe on an indeterminate list-panes
 *  - hasActiveProcessesAsync → identical verdict to the sync path on the same ps tree
 *  - hasActiveProcessesAsync → one shared `ps` for all sessions, TRUE when it fails
 *  - detectCompletionAsync / detectSessionCompletionAsync → same .includes scan as sync
 *  - currentPaneCwdAsync → uses the lighter 2000ms budget (NOT 9000)
 *  - sendKeyAsync → converts a send-keys to the async wrapper (success → true)
 *  - sendKeyAsync → fails CLOSED (false) at the max-in-flight ceiling
 *  - the INJECTION send-keys sequence is NOT routed through the async wrapper
 *    (stays synchronous — its timing IS the correctness mechanism)
 */

import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// ── Per-op programmable driver, separate for the async (execFile) and sync
// (execFileSync) channels so a test can prove which channel a method used. ──
// `pending` lets a test hang a call on a shared gate (to occupy the in-flight
// ceiling) and resolve it later.
type SyncResult = { ok: string } | { reject: Error };
type OpResult = SyncResult | { pending: Promise<string> };
let asyncHandlers: Record<string, (args: string[], opts: Record<string, unknown>) => OpResult> = {};
let syncHandlers: Record<string, (args: string[]) => SyncResult> = {};
const asyncCalls: Array<{ cmd: string; args: string[]; opts: Record<string, unknown> }> = [];
const syncCalls: Array<{ cmd: string; args: string[] }> = [];

vi.mock('node:child_process', async () => {
  const { promisify } = await vi.importActual<typeof import('node:util')>('node:util');
  const execFile = (
    cmd: string,
    args: string[],
    opts: unknown,
    cb?: (e: Error | null, r: { stdout: string; stderr: string }) => void,
  ) => {
    let options: Record<string, unknown> = {};
    let callback = cb;
    if (typeof opts === 'function') callback = opts as typeof cb;
    else options = (opts as Record<string, unknown>) ?? {};
    asyncCalls.push({ cmd, args, opts: options });
    const key = cmd === 'ps' ? 'ps' : args[0];
    const h = asyncHandlers[key];
    const r: OpResult = h ? h(args, options) : { ok: '' };
    if ('pending' in r) {
      r.pending
        .then((stdout) => setImmediate(() => callback?.(null, { stdout, stderr: '' })))
        .catch((err: Error) => setImmediate(() => callback?.(err, { stdout: '', stderr: '' })));
      return;
    }
    setImmediate(() => {
      if ('reject' in r) callback?.(r.reject, { stdout: '', stderr: '' });
      else callback?.(null, { stdout: r.ok, stderr: '' });
    });
  };
  // As in Node: promisify(execFile) starts the program outside the promise, so a refused start throws at once.
  Object.defineProperty(execFile, promisify.custom, { value: (cmd: string, args: string[], opts: unknown) => {
    let done!: (r: { stdout: string; stderr: string }) => void; let fail!: (e: Error) => void;
    const result = new Promise<{ stdout: string; stderr: string }>((resolve, reject) => { done = resolve; fail = reject; });
    execFile(cmd, args, opts, (e, r) => (e ? fail(e) : done(r)));
    return result;
  } });
  const execFileSync = vi.fn().mockImplementation((cmd: string, args?: string[]) => {
    syncCalls.push({ cmd, args: args ?? [] });
    if (!args) return '';
    const key = cmd === 'ps' ? 'ps' : args[0];
    const h = syncHandlers[key];
    const r: SyncResult = h ? h(args) : { ok: '' };
    if ('reject' in r) throw r.reject;
    return r.ok;
  });
  return { execFile, execFileSync };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { Session, SessionManagerConfig } from '../../src/core/types.js';

function timeoutErr(): Error {
  const e = new Error('Command failed (timeout)') as Error & { killed?: boolean; signal?: string };
  e.killed = true;
  e.signal = 'SIGKILL';
  return e;
}

type Helpers = {
  captureOutputAsync(s: string, lines?: number): Promise<string | null>;
  hasActiveProcessesAsync(s: string): Promise<boolean>;
  hasActiveProcesses(s: string): boolean;
  detectCompletionAsync(s: string): Promise<boolean>;
  detectSessionCompletionAsync(s: Session): Promise<boolean>;
  currentPaneCwdAsync(s: string): Promise<string | null>;
  sendKeyAsync(s: string, key: string): Promise<boolean>;
  tmuxInflightCount: number;
};
const helpers = (m: SessionManager): Helpers => m as unknown as Helpers;

type SyncProbes = {
  hasActiveProcesses(s: string): boolean;
  hasLiveToolShell(s: string): boolean;
  descendantCpuSeconds(s: string): number;
  getRunningSessionPanePids(): Array<{ id: string; pid: number }>;
  psTableSyncCache: Map<string, unknown>;
  psSnapshotShared: unknown;
};
const probes = (m: SessionManager): SyncProbes => m as unknown as SyncProbes;

describe('SessionManager async hot-path helper twins (§A)', () => {
  let tmpDir: string;
  let state: StateManager;
  let manager: SessionManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-hotpath-'));
    const stateDir = path.join(tmpDir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    state = new StateManager(stateDir);
    const config = {
      projectName: 'test-agent',
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 5,
      protectedSessions: [],
      completionPatterns: ['Session complete'],
    } as unknown as SessionManagerConfig;
    manager = new SessionManager(config, state, { tmuxAsyncEnabled: true, tmuxMaxInFlight: 2, tmuxCallTimeoutMs: 9000 });
    asyncHandlers = {};
    syncHandlers = {};
    asyncCalls.length = 0;
    syncCalls.length = 0;
  });

  afterEach(() => {
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/session-manager-hotpath-helpers-async.test.ts' });
  });

  it('captureOutputAsync returns the pane text on success', async () => {
    asyncHandlers = { 'capture-pane': () => ({ ok: 'hello world\n' }) };
    expect(await helpers(manager).captureOutputAsync('s')).toBe('hello world\n');
  });

  it('listRunningSessions is state-served and issues zero sync tmux calls in async-hot-path mode', () => {
    state.saveSession({
      id: 'state-served', name: 'state-served', tmuxSession: 'state-served',
      status: 'running', startedAt: new Date().toISOString(),
    } as Session);

    const running = manager.listRunningSessions();

    expect(running.map((session) => session.tmuxSession)).toContain('state-served');
    expect(syncCalls).toEqual([]);
  });

  it('captureOutputAsync returns NULL on an indeterminate (timed-out) capture', async () => {
    asyncHandlers = { 'capture-pane': () => ({ reject: timeoutErr() }) };
    expect(await helpers(manager).captureOutputAsync('s')).toBeNull();
  });

  it('hasActiveProcessesAsync returns TRUE (fail-safe — do not kill) on an indeterminate list-panes', async () => {
    asyncHandlers = { 'list-panes': () => ({ reject: timeoutErr() }) };
    expect(await helpers(manager).hasActiveProcessesAsync('s')).toBe(true);
  });

  it('hasActiveProcessesAsync returns FALSE on an absent / unparseable pane PID', async () => {
    asyncHandlers = { 'list-panes': () => ({ ok: 'not-a-pid\n' }) };
    expect(await helpers(manager).hasActiveProcessesAsync('s')).toBe(false);
  });

  it('hasActiveProcessesAsync gives the IDENTICAL verdict to the sync path on the same ps tree', async () => {
    // pane pid 1000; a non-baseline descendant (vim) under it ⇒ active=true.
    const psTree = 'PID PPID COMMAND\n1000 1 -bash\n2000 1000 vim file.txt\n';
    asyncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: psTree }) };
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: psTree }) };
    const a = await helpers(manager).hasActiveProcessesAsync('s');
    const b = helpers(manager).hasActiveProcesses('s');
    expect(a).toBe(true);
    expect(b).toBe(true);
    expect(a).toBe(b);

    // And the IDLE tree (only baseline) ⇒ both false.
    const idleTree = 'PID PPID COMMAND\n1000 1 -bash\n';
    asyncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: idleTree }) };
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: idleTree }) };
    // Both probes remember their ps read for 2 s; drop it so the new tree is read.
    probes(manager).psTableSyncCache.clear();
    probes(manager).psSnapshotShared = null;
    expect(await helpers(manager).hasActiveProcessesAsync('s')).toBe(false);
    expect(helpers(manager).hasActiveProcesses('s')).toBe(false);
  });

  it('hasActiveProcessesAsync reads the process table once for five idle sessions, and again after 2 s', async () => {
    let now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const ps = () => asyncCalls.filter((c) => c.cmd === 'ps').length;
    try {
      asyncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
      for (const name of ['a', 'b', 'c', 'd', 'e']) expect(await helpers(manager).hasActiveProcessesAsync(name)).toBe(false);
      expect(ps()).toBe(1);
      now += 2_000;
      asyncHandlers.ps = () => ({ ok: ACTIVE_TREE });
      expect(await helpers(manager).hasActiveProcessesAsync('a')).toBe(true); // a new table, and its answer is used
      expect(ps()).toBe(2);
    } finally {
      clock.mockRestore();
    }
  });

  it('hasActiveProcessesAsync returns TRUE (do not kill) when the process table cannot be read', async () => {
    asyncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ reject: timeoutErr() }) };
    expect(await helpers(manager).hasActiveProcessesAsync('s')).toBe(true);
    expect(await helpers(manager).hasActiveProcessesAsync('t')).toBe(true);
  });

  // ── The sync probes share one `ps` read per 2 s (a reaper pass over N
  // sessions used to read the whole process table 2N times on the main thread).
  const ACTIVE_TREE = 'PID PPID COMMAND\n1000 1 -bash\n2000 1000 vim file.txt\n';
  const IDLE_TREE = 'PID PPID COMMAND\n1000 1 -bash\n';
  const psCalls = () => syncCalls.filter((c) => c.cmd === 'ps');

  it('joins a slow ps even after the refresh interval has elapsed', async () => {
    let now = 10000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      asyncHandlers = { ps: () => ({ ok: ACTIVE_TREE }) };
      const first = manager.warmProcessTable();
      now += 2300;
      await Promise.all([first, manager.warmProcessTable()]);
      expect(manager.psSnapshotForks).toBe(1);
    } finally { clock.mockRestore(); }
  });

  it('skips failed and expired observations without a blocking ps', async () => {
    let now = 10000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }) };
      const read = vi.fn(() => manager.hasActiveProcesses('s'));
      asyncHandlers = { ps: () => ({ reject: timeoutErr() }) };
      await manager.warmProcessTable();
      expect(manager.observeProcesses).toBeTypeOf('function');
      expect(manager.observeProcesses(read)).toBeUndefined();
      now += 2000;
      asyncHandlers.ps = () => ({ ok: ACTIVE_TREE });
      await manager.warmProcessTable();
      expect(manager.observeProcesses(read)).toBe(true);
      now += 2000;
      expect(manager.observeProcesses(read)).toBeUndefined();
      expect(read).toHaveBeenCalledTimes(1);
      expect(psCalls()).toHaveLength(0);
    } finally { clock.mockRestore(); }
  });

  it('a direct action sees a child exit after the observation', async () => {
    asyncHandlers = { ps: () => ({ ok: ACTIVE_TREE }) };
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
    await manager.warmProcessTable();
    expect(manager.hasActiveProcesses('s')).toBe(true);
    expect(manager.hasActiveProcesses('s', true)).toBe(false);
    expect(psCalls()).toHaveLength(1);
  });

  it('both sync probes across 5 sessions start exactly ONE ps', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000); // the table may not age while the computer stands still
    onTestFinished(() => { clock.mockRestore(); });
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: ACTIVE_TREE }) };
    for (const name of ['a', 'b', 'c', 'd', 'e']) {
      expect(probes(manager).hasActiveProcesses(name)).toBe(true);
      expect(probes(manager).hasLiveToolShell(name)).toBe(false);
    }
    expect(psCalls()).toHaveLength(1);
  });

  it('a new ps is started once the 2 s TTL has passed, and its result is used', () => {
    let now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: ACTIVE_TREE }) };
      expect(probes(manager).hasActiveProcesses('s')).toBe(true);
      syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
      now += 1_999;
      expect(probes(manager).hasActiveProcesses('s')).toBe(true); // still the remembered table
      expect(psCalls()).toHaveLength(1);
      now += 1;
      expect(probes(manager).hasActiveProcesses('s')).toBe(false); // fresh table
      expect(psCalls()).toHaveLength(2);
    } finally {
      clock.mockRestore();
    }
  });

  it('a sync probe takes the table the shared async read just fetched, for 2 s', async () => {
    let now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const shared = manager as unknown as { getPsSnapshotShared(): Promise<string | null> };
      asyncHandlers = { ps: () => ({ ok: ACTIVE_TREE }) };
      syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
      expect(await shared.getPsSnapshotShared()).toBe(ACTIVE_TREE);
      now += 1_999;
      expect(probes(manager).hasActiveProcesses('s')).toBe(true);
      expect(psCalls()).toHaveLength(0);
      now += 1;
      expect(probes(manager).hasActiveProcesses('s')).toBe(false); // its own fresh read
      expect(psCalls()).toHaveLength(1);
    } finally {
      clock.mockRestore();
    }
  });

  it('after a warm-up the sync probes start no ps, even when that ps took longer than the table lives', async () => {
    let now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const asyncPs = () => asyncCalls.filter((c) => c.cmd === 'ps').length;
    try {
      asyncHandlers = { ps: () => { now += 4_400; return { ok: ACTIVE_TREE }; } };
      syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
      await manager.warmProcessTable();
      expect(probes(manager).hasActiveProcesses('s')).toBe(true);
      probes(manager).descendantCpuSeconds('s');
      expect(psCalls()).toHaveLength(0);

      now += 999;
      await manager.warmProcessTable();
      expect(asyncPs()).toBe(1); // young enough for one more session, however long that ps took
      now += 1;
      await manager.warmProcessTable();
      expect(asyncPs()).toBe(2); // read anew before it runs out between two probes
    } finally {
      clock.mockRestore();
    }
  });

  it('a failed shared async read leaves nothing behind for the sync probes', async () => {
    asyncHandlers = { ps: () => ({ reject: new Error('ps failed') }) };
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
    expect(await (manager as unknown as { getPsSnapshotShared(): Promise<string | null> }).getPsSnapshotShared()).toBeNull();
    expect(probes(manager).hasActiveProcesses('s')).toBe(false);
    expect(psCalls()).toHaveLength(1);
  });

  it('a ps the system refuses to start is a failed read like any other: no error leaves, and the next read works', async () => {
    let now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      asyncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => { throw Object.assign(new Error('spawn EPERM'), { code: 'EPERM' }); } };
      await expect(manager.warmProcessTable()).resolves.toBeUndefined();
      expect(await helpers(manager).hasActiveProcessesAsync('s')).toBe(true); // unread: assume active
      now += 2_000;
      asyncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
      await manager.warmProcessTable();
      expect(await helpers(manager).hasActiveProcessesAsync('s')).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it('a failing ps is not remembered: each probe keeps its failure answer and the next call retries', () => {
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ reject: new Error('ps failed') }) };
    expect(probes(manager).hasActiveProcesses('s')).toBe(true); // fail-safe: assume active
    expect(() => probes(manager).hasLiveToolShell('s')).toThrow('ps failed'); // unknown, not "no shell"
    expect(probes(manager).descendantCpuSeconds('s')).toBeNaN(); // unknown, not "used no CPU"
    expect(psCalls()).toHaveLength(3);

    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: IDLE_TREE }) };
    expect(probes(manager).hasActiveProcesses('s')).toBe(false); // a real read, not a remembered failure
  });

  // The rows as `ps -eo pid,ppid,time,command` prints them on macOS and Linux.
  const TIMED_TREE = [
    '  PID  PPID      TIME COMMAND',
    '    1     0  12:00.50 /sbin/launchd',
    ' 1000     1   0:00.10 -bash',
    ' 2000  1000   1:02.50 vim 10:30 notes.txt',
    ' 2100  1000  00:00:07 node build.js',
    ' 2200  2100 1-00:00:01 worker',
    '',
  ].join('\n');
  const WITHOUT_TIME = [
    '  PID  PPID      TIME COMMAND',
    '    1     0 /sbin/launchd',
    ' 1000     1 -bash',
    ' 2000  1000 vim 10:30 notes.txt',
    ' 2100  1000 node build.js',
    ' 2200  2100 worker',
    '',
  ].join('\n');

  it('the processor time and the other sync probes come from ONE ps, whichever asks first', () => {
    for (const order of [['cpu', 'active'], ['active', 'cpu']]) {
      syncCalls.length = 0;
      probes(manager).psTableSyncCache.clear();
      syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ ok: TIMED_TREE }) };
      for (const what of order) {
        if (what === 'active') expect(probes(manager).hasActiveProcesses('s')).toBe(true);
        else expect(probes(manager).descendantCpuSeconds('s')).toBeGreaterThan(62.5 + 7);
      }
      expect(psCalls().map((c) => c.args)).toEqual([['-eo', 'pid,ppid,time,command']]);
    }
  });

  it('a probe that asks for no time sees the rows without it, a clock time inside a command untouched', async () => {
    const table = manager as unknown as { psTableSync(columns: string): string; getPsSnapshotShared(): Promise<string | null> };
    syncHandlers = { ps: () => ({ ok: TIMED_TREE }) };
    asyncHandlers = { ps: () => ({ ok: TIMED_TREE }) };
    expect(table.psTableSync('pid,ppid,command')).toBe(WITHOUT_TIME);
    expect(table.psTableSync('pid,ppid,time,command')).toBe(TIMED_TREE);
    expect(await table.getPsSnapshotShared()).toBe(WITHOUT_TIME);
  });

  it('the real process list of this machine loses its time column in every row, and nothing else', async () => {
    const real = await vi.importActual<typeof import('node:child_process')>('node:child_process');
    const ps = (args: string[]) => real.execFileSync('ps', args, { encoding: 'utf-8', maxBuffer: 32 * 1024 * 1024 });
    const timed = ps(['-eo', 'pid,ppid,time,command']);
    syncHandlers = { ps: () => ({ ok: timed }) };
    const rows = (manager as unknown as { psTableSync(columns: string): string }).psTableSync('pid,ppid,command').split('\n').slice(1, -1);
    const before = timed.split('\n').slice(1, -1);
    expect(rows).toHaveLength(before.length);
    const wrong = rows.filter((row, i) => {
      const [pid, ppid, time, ...rest] = before[i].trim().split(/\s+/);
      return !time.includes(':') || row.trim().split(/\s+/).join(' ') !== [pid, ppid, ...rest].join(' ');
    });
    expect(wrong.length).toBe(0); // a number, so that no command line of this machine is printed
    // The row of this very process is the one `ps` prints when it is asked without the time.
    const own = ps(['-o', 'pid,ppid,command', '-p', String(process.pid)]).split('\n')[1].trim().split(/\s+/).slice(0, 3);
    expect(rows.map((row) => row.trim().split(/\s+/).slice(0, 3)).find((row) => row[0] === String(process.pid))).toEqual(own);
  });

  it('the shared async read also answers the processor time, without a blocking ps', async () => {
    asyncHandlers = { ps: () => ({ ok: TIMED_TREE }) };
    syncHandlers = { 'list-panes': () => ({ ok: '1000\n' }), ps: () => ({ reject: new Error('must not be asked') }) };
    await (manager as unknown as { getPsSnapshotShared(): Promise<string | null> }).getPsSnapshotShared();
    expect(probes(manager).descendantCpuSeconds('s')).toBeGreaterThan(62.5 + 7);
    expect(psCalls()).toHaveLength(0);
  });

  it('getRunningSessionPanePids reads every session from ONE tmux list-panes', () => {
    for (const name of ['one', 'two-panes', 'two-windows', 'gone']) {
      state.saveSession({
        id: name, name, tmuxSession: name,
        status: 'running', startedAt: new Date().toISOString(),
      } as Session);
    }
    syncHandlers = {
      'list-panes': () => ({
        ok: [
          '111 1 one',
          '221 1 two-panes', // active window with two panes: omitted, as before
          '222 1 two-panes',
          '331 0 two-windows', // background window: ignored, as before
          '332 1 two-windows',
          '999 1 not-ours',
          '',
        ].join('\n'),
      }),
    };
    const got = probes(manager).getRunningSessionPanePids().sort((x, y) => x.id.localeCompare(y.id));
    expect(got).toEqual([{ id: 'one', pid: 111 }, { id: 'two-windows', pid: 332 }]);
    expect(syncCalls.filter((c) => c.args[0] === 'list-panes')).toHaveLength(1);
  });

  it('detectCompletionAsync matches the same completion pattern the sync scan would', async () => {
    asyncHandlers = { 'capture-pane': () => ({ ok: '...\nSession complete\n' }) };
    expect(await helpers(manager).detectCompletionAsync('s')).toBe(true);

    asyncHandlers = { 'capture-pane': () => ({ ok: 'still working\n' }) };
    expect(await helpers(manager).detectCompletionAsync('s')).toBe(false);
  });

  it('detectCompletionAsync returns false on an unreadable (null) capture', async () => {
    asyncHandlers = { 'capture-pane': () => ({ reject: timeoutErr() }) };
    expect(await helpers(manager).detectCompletionAsync('s')).toBe(false);
  });

  it('detectSessionCompletionAsync scans the session-specific patterns', async () => {
    const session = { id: 'x', tmuxSession: 's', completionPatterns: ['DONE-MARK'] } as unknown as Session;
    asyncHandlers = { 'capture-pane': () => ({ ok: 'foo DONE-MARK bar\n' }) };
    expect(await helpers(manager).detectSessionCompletionAsync(session)).toBe(true);

    asyncHandlers = { 'capture-pane': () => ({ ok: 'foo bar\n' }) };
    expect(await helpers(manager).detectSessionCompletionAsync(session)).toBe(false);
  });

  it('detectSessionCompletionAsync returns false when the session has no patterns', async () => {
    const session = { id: 'x', tmuxSession: 's', completionPatterns: [] } as unknown as Session;
    asyncHandlers = { 'capture-pane': () => ({ ok: 'anything\n' }) };
    expect(await helpers(manager).detectSessionCompletionAsync(session)).toBe(false);
  });

  it('currentPaneCwdAsync uses the lighter 2000ms budget (not the 9000ms default)', async () => {
    asyncHandlers = { 'display-message': () => ({ ok: '/home/agent/work\n' }) };
    const cwd = await helpers(manager).currentPaneCwdAsync('s');
    expect(cwd).toBe('/home/agent/work');
    const dispCall = asyncCalls.find((c) => c.args[0] === 'display-message')!;
    expect(dispCall.opts.timeout).toBe(2000);
  });

  it('currentPaneCwdAsync returns null on a non-success outcome', async () => {
    asyncHandlers = { 'display-message': () => ({ reject: timeoutErr() }) };
    expect(await helpers(manager).currentPaneCwdAsync('s')).toBeNull();
  });

  it('sendKeyAsync converts to the async wrapper — success ⇒ true', async () => {
    asyncHandlers = { 'send-keys': () => ({ ok: '' }) };
    expect(await helpers(manager).sendKeyAsync('s', 'Enter')).toBe(true);
    // it went through the async (execFile) channel, NOT the sync one
    expect(asyncCalls.some((c) => c.args[0] === 'send-keys')).toBe(true);
    expect(syncCalls.some((c) => c.args[0] === 'send-keys')).toBe(false);
  });

  it('sendKeyAsync fails CLOSED (false) at the max-in-flight ceiling', async () => {
    // Occupy the ceiling (tmuxMaxInFlight = 2) with two hung in-flight calls.
    let release!: (s: string) => void;
    const gate = new Promise<string>((res) => { release = res; });
    asyncHandlers = {
      gateA: () => ({ pending: gate }),
      gateB: () => ({ pending: gate }),
    };
    const f = manager as unknown as { tmuxExecCoalesced(op: string, s: string, a: string[]): Promise<unknown> };
    const p1 = f.tmuxExecCoalesced('op1', 'a', ['gateA']);
    const p2 = f.tmuxExecCoalesced('op2', 'b', ['gateB']);
    expect(helpers(manager).tmuxInflightCount).toBe(2);

    // sendKeyAsync sees the ceiling and returns false WITHOUT spawning.
    const before = asyncCalls.length;
    expect(await helpers(manager).sendKeyAsync('c', 'Enter')).toBe(false);
    expect(asyncCalls.length).toBe(before); // no new subprocess

    release('ok');
    await Promise.all([p1, p2]);
  });

  it('the INJECTION send-keys sequence is NOT routed through the async wrapper (stays synchronous)', () => {
    // No inputGuard → injectMessage → rawInject → all send-keys via execFileSync.
    syncHandlers = {}; // default ok for every sync op
    const ok = manager.injectMessage('s', 'hello there');
    expect(ok).toBe(true);
    // The injection used the SYNC channel for send-keys …
    expect(syncCalls.some((c) => c.args[0] === 'send-keys')).toBe(true);
    // … and NEVER the async wrapper (execFile) for the send-keys sequence.
    expect(asyncCalls.some((c) => c.args[0] === 'send-keys')).toBe(false);
  });
});
