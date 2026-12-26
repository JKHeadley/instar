/**
 * SyncCallRecorder — wraps execFileSync / spawnSync / execSync, spawn and fs.*Sync; records slow calls, sums up short ones:
 * the command basename, duration and caller, never arguments or paths.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync as esmExecFileSync } from 'node:child_process';
import fs, { lstatSync as esmLstatSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cpModule from 'node:child_process';
import Database from 'better-sqlite3';
import { withSyncOp } from '../../src/core/InFlightSyncOpMarker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SyncCallRecorder, commandBasename, callerFrom, sumCallerFrom, installSyncCallRecorder, SYNC_CALLS_FILE, type SyncCallRecord } from '../../src/monitoring/SyncCallRecorder.js';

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

  it('records named filesystem checks only above 250ms and redacts untrusted path segments', () => {
    const out: string[] = [];
    const error = new Error('unavailable');
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 1000, clock: clockSteps([250, 251, 400]), write: l => out.push(l) });
    const name = '/private/account-token/archive/message-identifier.json';
    expect(rec.measureFs('message-store-housekeeping', 'message-retention', 'statSync', name, () => 0)).toBe(0);
    expect(rec.measureFs('message-store-housekeeping', 'message-retention', 'statSync', name, () => undefined)).toBeUndefined();
    expect(() => rec!.measureFs('agent-registry-heartbeat', 'host-registry', 'existsSync', '/account/.instar/registry.json', () => { throw error; })).toThrow(error);
    expect(out.map(line => JSON.parse(line))).toMatchObject([
      { fn: 'statSync', cmd: 'fs', callback: 'message-store-housekeeping', pathCategory: 'message-retention', pathTail: ['archive', '[redacted]'], ms: 251 },
      { fn: 'existsSync', cmd: 'fs', callback: 'agent-registry-heartbeat', pathCategory: 'host-registry', pathTail: ['.instar', 'registry.json'], ms: 400 },
    ]);
    expect(out.join('')).not.toMatch(/account-token|message-identifier/);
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
    // Distinctive on purpose: '0.3' also occurs in an ISO timestamp such as 10.307Z.
    esmExecFileSync('/bin/sleep', ['0.300001']);
    rec.uninstall(); rec = null;
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0])).toMatchObject({ fn: 'execFileSync', cmd: 'sleep' });
    expect(out[0]).not.toContain('0.300001');
  });
});

describe('commandBasename and callerFrom', () => {
  it('writes a program name only from the fixed list; every shell string is sh; else other', () => {
    expect(commandBasename('execFileSync', '/usr/local/bin/git')).toBe('git');
    expect(commandBasename('spawnSync', '/opt/homebrew/bin/tmux')).toBe('tmux');
    expect(commandBasename('spawnSync', 'C:\\Windows\\System32\\cmd.exe')).toBe('cmd.exe');
    expect(commandBasename('execFileSync', '/opt/tools/mysecretprogram')).toBe('other');
    // Token-shaped first words (fake, not real credentials) are never in the list.
    expect(commandBasename('execFileSync', ['sk', 'ant', 'api03', 'FAKEFAKEFAKEFAKE'].join('-'))).toBe('other');
    expect(commandBasename('execFileSync', ['ghp', 'FAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKE'].join('_'))).toBe('other');
    expect(commandBasename('execFileSync', '/bin/we\nird;name')).toBe('other');
    expect(commandBasename('execFileSync', undefined)).toBe('other');
    for (const c of ['FOO=secret cmd', 'TOKEN=abc123 git push', 'sudo -u admin touch x', 'env -u SECRET_VAR tool',
      'nice -n 5 make', 'sudo -E -- secretname', 'exec -a secret git', 'sh -c "TOKEN=zz git push"', '$(cat secret) x']) {
      expect(commandBasename('execSync', c)).toBe('sh');
    }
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

  it('a second copy of the module never re-wraps a function another copy wrapped (marker)', () => {
    const { cp } = fakeCp();
    const first = new SyncCallRecorder({ projectDir: '/tmp/x', write: () => {} }).install(cp);
    const wrapped = cp.execFileSync;
    const second = new SyncCallRecorder({ projectDir: '/tmp/x', write: () => {} }).install(cp);
    expect(cp.execFileSync).toBe(wrapped);
    second.uninstall();
    first.uninstall();
  });

  it('enabled false leaves the real functions identical', () => {
    const before = { e: cpModule.execFileSync, s: cpModule.spawnSync, x: cpModule.execSync };
    expect(installSyncCallRecorder({ projectDir: '/tmp/x', monitoring: { syncCallRecorder: { enabled: false } } })).toBeNull();
    expect({ e: cpModule.execFileSync, s: cpModule.spawnSync, x: cpModule.execSync }).toEqual(before);
  });

  it('names a slow file call and the start of an asynchronous child, without path or argument', async () => {
    const before = { lstat: fs.lstatSync, spawn: cpModule.ChildProcess.prototype.spawn, native: fs.realpathSync.native };
    const out: string[] = [];
    let t = 0;
    const rec = new SyncCallRecorder({ projectDir: '/tmp/x', clock: () => (t += 300), write: (l) => out.push(l) }).install();
    try {
      expect(fs.realpathSync.native).toBe(before.native);
      expect(esmLstatSync(os.tmpdir())).toBeTruthy();
      expect(() => fs.lstatSync(path.join(os.tmpdir(), 'no-such-private-name'))).toThrow(/ENOENT/);
      const child = cpModule.spawn('/bin/echo', ['private-argument'], { stdio: 'ignore' });
      expect(await new Promise((r) => child.on('close', r))).toBe(0);
    } finally { rec.uninstall(); }
    expect(fs.lstatSync).toBe(before.lstat);
    expect(cpModule.ChildProcess.prototype.spawn).toBe(before.spawn);
    const own = out.map((l) => JSON.parse(l) as SyncCallRecord).filter((r) => r.caller?.file === 'SyncCallRecorder.test.ts');
    expect(own.map((r) => [r.fn, r.cmd])).toEqual([['lstatSync', 'fs'], ['lstatSync', 'fs'], ['spawn', 'other']]);
    expect(out.join('')).not.toMatch(/no-such-private-name|private-argument/);
  });

  it('names who made a database call, the BEGIN and COMMIT of a transaction too, and never the query or a value', () => {
    const out: string[] = [];
    const rec = new SyncCallRecorder({ projectDir: '/tmp/x', thresholdMs: 0, maxRecordsPerMinute: 10_000, write: (l) => out.push(l) }).install();
    const db = new Database(':memory:');
    try {
      function makesTable() { db.exec('CREATE TABLE secret_table (v TEXT UNIQUE)'); }
      makesTable();
      const insert = db.prepare('INSERT INTO secret_table VALUES (?)');
      function savesOne() { return insert.run('secret-value'); }
      function savesTwo() { db.transaction(() => { insert.run('b'); insert.run('c'); })(); }
      function readsOne() { return db.prepare('SELECT v FROM secret_table WHERE v = ?').get('b'); }
      function readsAll() { return db.prepare('SELECT v FROM secret_table ORDER BY v').all(); }
      function asksPragma() { return db.pragma('user_version', { simple: true }); }
      expect(savesOne()).toMatchObject({ changes: 1 });
      savesTwo();
      expect(readsOne()).toEqual({ v: 'b' });
      expect(readsAll()).toEqual([{ v: 'b' }, { v: 'c' }, { v: 'secret-value' }]);
      expect(asksPragma()).toBe(0);
      expect(savesOne).toThrow(/UNIQUE constraint failed/); // the call's own error stands
    } finally { closesIt(); rec.uninstall(); }
    function closesIt() { db.close(); }
    const sql = out.map((l) => JSON.parse(l) as SyncCallRecord).filter((r) => r.fn.startsWith('sql'));
    expect(sql.every((r) => r.cmd === 'sql' && r.caller?.file === 'SyncCallRecorder.test.ts')).toBe(true);
    const by = (name: string) => sql.filter((r) => r.caller?.fn === name).map((r) => r.fn);
    expect(by('makesTable')).toEqual(['sqlExec']);
    expect(by('savesOne')).toEqual(['sqlRun', 'sqlRun']);
    expect(by('savesTwo')).toEqual(['sqlRun', 'sqlRun']); // BEGIN and COMMIT; the two rows belong to the function inside
    expect(by('readsOne')).toEqual(['sqlPrepare', 'sqlGet']);
    expect(by('readsAll')).toEqual(['sqlPrepare', 'sqlAll']);
    expect(by('asksPragma')).toEqual(['sqlPragma']); // once, not also the read inside it
    expect(by('closesIt')).toEqual(['sqlClose']);
    expect(out.join('\n')).not.toMatch(/secret|INSERT|SELECT|user_version/);
  });

  it('gives the database functions back when it is taken out', () => {
    const db = new Database(':memory:');
    try {
      const statement = Object.getPrototypeOf(db.prepare('SELECT 1')) as Record<string, unknown>;
      const all = () => [statement.run, statement.get, statement.all, ...(['prepare', 'exec', 'pragma', 'close'] as const).map((k) => Database.prototype[k])];
      const before = all();
      const rec = new SyncCallRecorder({ projectDir: '/tmp/x', write: () => {} }).install();
      const during = all();
      rec.uninstall();
      expect(during.every((fn, i) => fn !== before[i])).toBe(true);
      expect(all()).toEqual(before);
    } finally { db.close(); }
  });

  it('adds up many short calls per caller, one line every five minutes', () => {
    const out: string[] = [];
    let now = 1000;
    const files = { lstatSync: () => 1, statSync: () => 2 } as Record<string, () => number>;
    const rec = new SyncCallRecorder({ projectDir: '/tmp/x', now: () => now, clock: clockSteps([20, 20, 20, 0.4, 5]), write: (l) => out.push(l) }).install({}, files);
    function manyQuestions() { for (let i = 0; i < 3; i++) files.lstatSync(); }
    manyQuestions();
    files.statSync();
    expect(out).toEqual([]);
    now += 5 * 60_000;
    expect(files.statSync()).toBe(2);
    expect(out).toHaveLength(1);
    const sum = JSON.parse(out[0]) as SyncCallRecord;
    expect(sum).toMatchObject({ fn: 'sum', sinceMs: 300_000, ms: 65, short: { statSync: { calls: 1, ms: 0 } }, rest: { calls: 0, ms: 0 } });
    expect(sum.top).toHaveLength(2);
    expect(sum.top![0]).toMatchObject({ fn: 'lstatSync', calls: 3, ms: 60 });
    expect(sum.top![0].at).toMatch(/^manyQuestions SyncCallRecorder\.test\.ts:\d+$/);
    rec.uninstall();
  });

  it('names who asked, when many places call through one helper around withSyncOp', () => {
    const out: string[] = [];
    let now = 1000;
    const cp = { execFileSync: () => 'screen' } as Record<string, () => string>;
    const rec = new SyncCallRecorder({ projectDir: '/tmp/x', now: () => now, clock: clockSteps([5, 5, 5, 5]), write: (l) => out.push(l) }).install(cp, {});
    function readScreen() { return withSyncOp(() => cp.execFileSync()); }
    function busyWatcher() { readScreen(); }
    function quietWatcher() { readScreen(); }
    for (let i = 0; i < 2; i++) busyWatcher();
    quietWatcher();
    now += 5 * 60_000;
    cp.execFileSync();
    const top = (JSON.parse(out[0]) as SyncCallRecord).top!;
    const line = (fn: string) => `${fn} SyncCallRecorder.test.ts:N`;
    expect(top.map((c) => `${c.calls} ${c.at.replace(/:\d+/g, ':N')}`).slice(0, 2)).toEqual([
      `2 ${line('readScreen')} for ${line('busyWatcher')}`,
      `1 ${line('readScreen')} for ${line('quietWatcher')}`,
    ]);
    expect(top).toHaveLength(3);
    rec.uninstall();
  });

  describe('caller names in the sums', () => {
    const stack = (...names: string[]) => ['Error', ...names.map((name, i) => `    at ${name} (/app/File.js:${i + 1}:5)`)].join('\n');

    it('stops at the direct asker for each of the three common helpers', () => {
      for (const name of ['MachineIdentityManager.loadIdentity', 'assertGraphLocalPath', 'StateManager.readAllSessionsCached']) {
        expect(sumCallerFrom(stack(name, 'scan', 'tick'))).toBe(name + ' File.js:1 for scan File.js:2');
      }
    });

    it('leaves longer names and the existing terminal labels alone', () => {
      for (const name of ['reloadIdentity', 'loadIdentityBackup', 'SessionManager.tmuxExecAsync']) {
        expect(sumCallerFrom(stack(name, 'scan', 'tick'))).toBe(name + ' File.js:1');
      }
      expect(sumCallerFrom(stack('exec', 'Module.withSyncOp', 'SessionManager.captureOutput', 'loadIdentity', 'watch')))
        .toBe('SessionManager.captureOutput File.js:3 for loadIdentity File.js:4');
    });

    it('names the first asker outside a chain of listed helpers', () => {
      expect(sumCallerFrom(stack('loadIdentity', 'assertGraphLocalPath', 'StateManager.readAllSessionsCached', 'loadIdentity', 'scan')))
        .toBe('loadIdentity File.js:1 for scan File.js:5');
    });

    it('keeps the original label when the stack ends before the asker', () => {
      expect(sumCallerFrom(stack('loadIdentity', 'assertGraphLocalPath') + '\n    at processTicksAndRejections (node:internal/process/task_queues:95:5)'))
        .toBe('loadIdentity File.js:1');
    });
  });

  describe('who makes the calls under 1 ms', () => {
    let took = 0, t = 0, now = 1000;
    let out: string[] = [];
    const files = {} as Record<'readFileSync' | 'statSync', () => number>;
    let rec: SyncCallRecorder;
    const start = (random: () => number) => {
      took = 0; t = 0; now = 1000; out = [];
      Object.assign(files, { readFileSync: () => 1, statSync: () => 2 });
      let begins = true;
      const clock = () => { if (!begins) t += took; begins = !begins; return t; };
      rec = new SyncCallRecorder({ projectDir: '/tmp/x', now: () => now, clock, random, write: (l) => out.push(l) }).install({}, files);
    };
    const summary = (): SyncCallRecord => { now += 5 * 60_000; took = 0; files.statSync(); return JSON.parse(out.at(-1)!) as SyncCallRecord; };
    /** Repeatable numbers, evenly spread between 0 and 1. */
    const spread = () => { let n = 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
    afterEach(() => rec.uninstall());

    it('names one call of a step, counts it for the whole step, and starts again after the summary', () => {
      start(() => 0.5); // every step is 200
      function reader(n: number) { took = 0.02; for (let i = 0; i < n; i++) files.readFileSync(); }
      reader(199);
      expect(summary()).toMatchObject({ short: { readFileSync: { calls: 199, ms: 4 } }, shortTop: [] });
      reader(1);
      const sum = summary();
      expect(sum.shortTop).toEqual([{ fn: 'readFileSync', at: expect.stringMatching(/^reader SyncCallRecorder\.test\.ts:\d+$/), calls: 200, ms: 4 }]);
      expect(sum).toMatchObject({ top: [], rest: { calls: 0, ms: 0 }, short: { readFileSync: { calls: 1, ms: 0 } } });
      expect(summary().shortTop).toEqual([]);
    });

    it('finds both callers in a loop as long as the step, and puts the one with more time first', () => {
      start(spread());
      function often() { took = 0.01; for (let i = 0; i < 150; i++) files.readFileSync(); }
      function slowly() { took = 0.3; for (let i = 0; i < 50; i++) files.readFileSync(); }
      for (let i = 0; i < 1000; i++) { often(); slowly(); }
      const [first, second, ...more] = summary().shortTop!;
      expect(more).toEqual([]);
      expect(first.at).toMatch(/^slowly /);
      expect(second.at).toMatch(/^often /);
      expect(Math.abs(first.ms - 15_000)).toBeLessThan(3_000);
      expect(Math.abs(first.calls - 50_000)).toBeLessThan(10_000);
      expect(Math.abs(second.calls - 150_000)).toBeLessThan(15_000);
    });

    it('counts each function by itself, so a rare one is not lost behind a frequent one', () => {
      start(() => 0.5);
      took = 0.01;
      for (let i = 0; i < 200; i++) { for (let k = 0; k < 10; k++) files.readFileSync(); files.statSync(); }
      expect(summary().shortTop!.map((c) => [c.fn, c.calls]).sort()).toEqual([['readFileSync', 2000], ['statSync', 200]]);
    });
  });

  it('counts a call made inside another recorded call only once, the outer one', () => {
    const out: string[] = [];
    let now = 1000;
    const files: Record<string, () => number> = { openSync: () => 1, writeFileSync: () => files.openSync() + 1 };
    const rec = new SyncCallRecorder({ projectDir: '/tmp/x', now: () => now, clock: clockSteps([300, 20]), write: (l) => out.push(l) }).install({}, files);
    expect(files.writeFileSync()).toBe(2);
    now += 5 * 60_000;
    expect(files.openSync()).toBe(1);
    rec.uninstall();
    const lines = out.map((l) => JSON.parse(l) as SyncCallRecord);
    expect(lines.map((l) => [l.fn, l.ms])).toEqual([['writeFileSync', 300], ['sum', 320]]);
    expect(lines[1].top!.map((c) => [c.fn, c.calls])).toEqual([['writeFileSync', 1], ['openSync', 1]]);
  });

  it('creates logs/ when missing, appends real lines, and keeps one full previous file', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-'));
    const { cp } = fakeCp();
    const rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxBytes: 400, maxRecordsPerMinute: 100, clock: clockSteps(Array(20).fill(5)) }).install(cp);
    const progs = ['git', 'tmux', 'ps', 'df', 'du', 'lsof'];
    for (const p of progs) (cp.execFileSync as (...a: unknown[]) => unknown)(p);
    const file = path.join(dir, SYNC_CALLS_FILE);
    const text = () => { try { return fs.readFileSync(file, 'utf-8'); } catch { return ''; /* between two files during a rotation */ } };
    for (let i = 0; i < 50 && !text().includes('lsof'); i++) await new Promise((r) => setTimeout(r, 20));
    await new Promise((r) => setTimeout(r, 100));
    const read = (f: string) => fs.readFileSync(f, 'utf-8').trim().split('\n').map((l) => (JSON.parse(l) as SyncCallRecord).cmd);
    const kept = [...read(`${file}.1`), ...read(file)];
    expect(kept).toEqual(progs.slice(-kept.length)); // in order, newest last, nothing lost between the two files
    expect(fs.statSync(file).size).toBeLessThanOrEqual(400);
    expect(fs.statSync(`${file}.1`).size).toBeLessThanOrEqual(400);
    rec.uninstall();
  });
});
