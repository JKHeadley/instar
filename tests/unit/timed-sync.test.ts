/**
 * timedSync (CMT-137 / CMT-2098): a pure passthrough that records only slow synchronous work, through the
 * same writer, cap and file as the child-process recorder, under a fixed label; and the sites that use it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { VERIFIER_ROOTS } from '../../src/localVerify/verifierVersion.js';
import { SyncCallRecorder, callerFrom, installSyncCallRecorder, timedSync, type SyncCallRecord } from '../../src/monitoring/SyncCallRecorder.js';

const SLOT = Symbol.for('instar.syncCallRecorder.instance');
const slot = () => globalThis as unknown as Record<symbol, unknown>;

describe('timedSync', () => {
  let rec: SyncCallRecorder | null = null;
  let t = 0;
  let out: string[] = [];
  const work = (ms: number, ret: unknown = 'r') => () => { t += ms; return ret; };
  const install = (over: Partial<ConstructorParameters<typeof SyncCallRecorder>[0]> = {}) => {
    rec = new SyncCallRecorder({ projectDir: '/tmp/x', clock: () => t, write: (l) => out.push(l), ...over }).install();
    return rec;
  };
  afterEach(() => { rec?.uninstall(); rec = null; t = 0; out = []; delete slot()[SLOT]; });

  it('returns exactly what the call returns and throws the same object, recorded or not', () => {
    const value = { a: 1 };
    const err = new Error('disk');
    expect(timedSync('X.y', () => value)).toBe(value); // no recorder installed
    install();
    expect(timedSync('X.y', work(400, value))).toBe(value);
    let caught: unknown;
    try { timedSync('X.y', () => { t += 400; throw err; }); } catch (e) { caught = e; }
    expect(caught).toBe(err);
    expect(out).toHaveLength(2); // a slow call that throws is recorded too
  });

  it('writes a call at the threshold and not one under it, with the label, duration and caller only', () => {
    install();
    timedSync('EvolutionArchive.write', work(249));
    expect(out).toEqual([]);
    function slowSite() { return timedSync('EvolutionArchive.write', work(250)); }
    slowSite();
    expect(out).toHaveLength(1);
    const r = JSON.parse(out[0]) as SyncCallRecord;
    expect(Object.keys(r).sort()).toEqual(['at', 'caller', 'cmd', 'fn', 'ms', 'pid']);
    expect(r).toMatchObject({ fn: 'fs', cmd: 'EvolutionArchive.write', ms: 250, pid: process.pid });
    expect(r.caller).toMatchObject({ fn: 'slowSite', file: 'timed-sync.test.ts' });
  });

  it('a label that is not a fixed-shape name is written as other', () => {
    install();
    for (const bad of ['/Users/someone/secret.json', 'a b', 'token=abc', '', 'x'.repeat(200), 'A.b.c.d', 'line\nbreak']) timedSync(bad, work(300));
    expect(out.map((l) => (JSON.parse(l) as SyncCallRecord).cmd)).toEqual(Array(7).fill('other'));
    expect(out.join('')).not.toContain('secret');
  });

  it('each kind has its own cap, in both directions, and the drop count is shared', () => {
    for (const first of ['timed', 'child'] as const) {
      out = [];
      const cp: Record<string, unknown> = { execFileSync: () => { t += 300; return 'x'; } };
      const r = new SyncCallRecorder({ projectDir: '/tmp/x', clock: () => t, now: () => 1_000, maxRecordsPerMinute: 2, write: (l) => out.push(l) }).install(cp);
      slot()[SLOT] = r;
      const child = () => (cp.execFileSync as (p: string) => unknown)('ps');
      const timed = () => timedSync('X.y', work(300));
      for (let i = 0; i < 5; i++) (first === 'timed' ? timed : child)();
      expect(out).toHaveLength(2);
      (first === 'timed' ? child : timed)(); // the other kind still gets through
      expect(out).toHaveLength(3);
      expect((JSON.parse(out[2]) as SyncCallRecord).dropped).toBe(3);
      r.uninstall(); delete slot()[SLOT];
    }
  });

  it('a clock that throws at the start, or only at the end, reaches no caller, for a site and for a child process', () => {
    for (const bad of [1, 2]) for (const throws of [false, true]) for (const kind of ['timed', 'child'] as const) {
      let n = 0; out = [];
      const boom = new Error('mine');
      const body = () => { if (throws) throw boom; return 'r'; };
      const cp: Record<string, unknown> = { execFileSync: body };
      const r = new SyncCallRecorder({ projectDir: '/tmp/x', clock: () => { if (++n === bad) throw new Error('clock'); return n * 1000; }, write: (l) => out.push(l) }).install(cp);
      slot()[SLOT] = r;
      const call = () => (kind === 'timed' ? timedSync('X.y', body) : (cp.execFileSync as (p: string) => unknown)('ps'));
      let got: unknown; let caught: unknown;
      try { got = call(); } catch (e) { caught = e; }
      expect([got, caught]).toEqual(throws ? [undefined, boom] : ['r', undefined]);
      expect(out).toEqual([]);
      expect(r.stats().faults).toBe(1);
      r.uninstall(); delete slot()[SLOT];
    }
  });

  it('a throwing writer keeps a thrown error too, and a stack that is not text counts a fault', () => {
    const boom = new Error('mine');
    const w = install({ write: () => { throw new Error('disk full'); } });
    expect(() => timedSync('X.y', () => { t += 300; throw boom; })).toThrow(boom);
    expect(w.stats()).toMatchObject({ faults: 1, dropped: 1 });
    w.uninstall(); rec = null;
    const r = install();
    const prev = Error.prepareStackTrace;
    Error.prepareStackTrace = (_e, frames) => frames;
    try { expect(timedSync('X.y', work(300, 'ok'))).toBe('ok'); } finally { Error.prepareStackTrace = prev; }
    expect(out.map((l) => JSON.parse(l) as SyncCallRecord)).toMatchObject([{ cmd: 'X.y', ms: 300, caller: null, faults: 1 }]);
    expect(r.stats()).toMatchObject({ faults: 1, dropped: 0 });
    r.uninstall(); rec = null; out = [];
    const cp: Record<string, unknown> = { execFileSync: () => { t += 300; return 'x'; } };
    const c = new SyncCallRecorder({ projectDir: '/tmp/x', clock: () => t, write: (l) => out.push(l) }).install(cp);
    Error.prepareStackTrace = (_e, frames) => frames;
    try { expect((cp.execFileSync as (p: string) => unknown)('ps')).toBe('x'); } finally { Error.prepareStackTrace = prev; c.uninstall(); }
    expect(JSON.parse(out[0])).toMatchObject({ fn: 'execFileSync', cmd: 'ps', caller: null, faults: 1 });
  });

  it('a dropped line never formats a stack, and a fast call never reads its label', () => {
    install({ maxRecordsPerMinute: 1, now: () => 1_000 });
    const prev = Error.prepareStackTrace;
    let formatted = 0;
    Error.prepareStackTrace = (e) => { formatted += 1; return String(e); };
    try { for (let i = 0; i < 5; i++) timedSync('X.y', work(300)); } finally { Error.prepareStackTrace = prev; }
    expect(formatted).toBe(1);
    const tested = vi.spyOn(RegExp.prototype, 'test');
    timedSync('X.y', work(1));
    const labelReads = tested.mock.calls.length;
    tested.mockRestore();
    expect(labelReads).toBe(0);
  });

  it('the minute window follows the wall clock: a step back holds it, a step forward opens it', () => {
    let now = 1_000_000;
    const r = install({ maxRecordsPerMinute: 1, now: () => now });
    timedSync('X.a', work(300));
    now -= 500_000; timedSync('X.b', work(300));
    now += 500_000 + 60_000; timedSync('X.c', work(300));
    expect(out.map((l) => (JSON.parse(l) as SyncCallRecord).cmd)).toEqual(['X.a', 'X.c']);
    expect(r.stats().dropped).toBe(1);
    expect((JSON.parse(out[1]) as SyncCallRecord).dropped).toBe(1);
  });

  it('a function name made at run time never reaches the log', () => {
    install();
    const secret = 'topic 12345 owner@example.com';
    for (const key of [secret, 'topic123456', 'deadbeefdeadbeefdeadbeef', 'a/b', 'x'.repeat(200)]) {
      const o = { [key]() { return timedSync('X.y', work(300)); } };
      o[key]!();
    }
    for (const f of ['a b@c.com', 'owner@example.com', '12345.ts', 'topic']) expect(callerFrom(`Error\n    at f (/x/${f}:1:1)`)).toMatchObject({ file: '(other)' });
    expect(out).toHaveLength(5);
    expect(out.map((l) => (JSON.parse(l) as SyncCallRecord).caller?.fn)).toEqual(Array(5).fill('(other)'));
    expect(out.join('')).not.toContain('12345');
    function ordinary() { return timedSync('X.y', work(300)); }
    ordinary();
    expect((JSON.parse(out[5]) as SyncCallRecord).caller?.fn).toBe('ordinary');
  });

  it('a failed install warns once, returns null and never throws, even when the console throws', () => {
    const spy = vi.spyOn(SyncCallRecorder.prototype, 'install').mockImplementation(() => { throw new Error('frozen'); });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(installSyncCallRecorder({ projectDir: '/tmp/x' })).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain('not installed: frozen');
      warn.mockImplementation(() => { throw new Error('console'); });
      expect(installSyncCallRecorder({ projectDir: '/tmp/x' })).toBeNull();
    } finally { spy.mockRestore(); warn.mockRestore(); }
  });

  it('honours a threshold other than the default', () => {
    install({ thresholdMs: 1000 });
    timedSync('X.y', work(999));
    expect(out).toEqual([]);
    timedSync('X.y', work(1000));
    expect(out).toHaveLength(1);
  });

  it('a throwing stack formatter: the line has no caller, the fault is counted and shown, and the result or error stands', () => {
    const r = install();
    const prev = Error.prepareStackTrace;
    const boom = new RangeError('x');
    Error.prepareStackTrace = () => { throw new Error('formatter'); };
    let got: unknown; let caught: unknown;
    try {
      got = timedSync('X.y', work(300, 'ok'));
      try { timedSync('X.z', () => { t += 300; throw boom; }); } catch (e) { caught = e; }
    } finally { Error.prepareStackTrace = prev; }
    expect(got).toBe('ok');
    expect(caught).toBe(boom);
    expect(out.map((l) => JSON.parse(l) as SyncCallRecord).map((x) => [x.cmd, x.caller, x.faults])).toEqual([['X.y', null, 1], ['X.z', null, 2]]);
    expect(r.stats().faults).toBe(2);
  });

  it('a foreign object in the slot counts as no recorder, and an install replaces it', () => {
    for (const foreign of [{}, { startTimed: 1 }, 'x', 7]) {
      slot()[SLOT] = foreign;
      expect(timedSync('X.y', () => 7)).toBe(7);
    }
    const trap = { get startTimed(): never { throw new Error('getter'); } };
    const mine = new Error('mine'); let ran = 0;
    slot()[SLOT] = trap;
    expect(timedSync('X.y', () => { ran += 1; return mine; })).toBe(mine);
    let thrown: unknown;
    try { timedSync('X.y', () => { ran += 1; throw mine; }); } catch (e) { thrown = e; }
    expect([thrown, ran]).toEqual([mine, 2]);
    const r = install();
    expect(slot()[SLOT]).toBe(r);
    r.uninstall(); rec = null;
    const boom = new Error('mine');
    slot()[SLOT] = { startTimed: () => { throw new Error('a'); }, endTimed: () => { throw new Error('b'); } };
    expect(timedSync('X.y', () => 7)).toBe(7);
    expect(() => timedSync('X.y', () => { throw boom; })).toThrow(boom);
  });

  it('switched off by the setting: nothing is installed, and a call reads no clock', () => {
    rec = installSyncCallRecorder({ projectDir: '/tmp/x', monitoring: { syncCallRecorder: { enabled: false } } });
    expect(rec).toBeNull();
    const now = vi.spyOn(performance, 'now');
    try {
      expect(timedSync('X.y', () => 7)).toBe(7);
      expect(now).not.toHaveBeenCalled();
    } finally { now.mockRestore(); }
  });

  it('names who called a site that is wrapped inside its own method, and falls back to the site itself', () => {
    const at = (fn: string, line: number) => `    at ${fn} (/x/dist/core/F.js:${line}:1)`;
    const stack = ['Error', '    at timedSync (/x/dist/monitoring/SyncCallRecorder.js:9:1)', at('EvolutionArchive.write', 1), at('EvolutionArchiveSync.onPeerRecorded', 2)].join('\n');
    expect(callerFrom(stack, 'EvolutionArchive.write')).toMatchObject({ fn: 'EvolutionArchiveSync.onPeerRecorded', line: 2 });
    expect(callerFrom(stack)).toMatchObject({ fn: 'EvolutionArchive.write' });
    expect(callerFrom(['Error', at('readLedgerTail', 1)].join('\n'), 'hostTestRunner.readLedgerTail')).toMatchObject({ fn: 'readLedgerTail' });
    // The same short name in another file is a real caller.
    const twin = ['Error', at('A.write', 1), '    at B.write (/x/dist/core/G.js:2:1)'].join('\n');
    expect(callerFrom(twin, 'A.write')).toMatchObject({ fn: 'B.write', file: 'G.js' });
    // Through timedSync itself: a site wrapped in its own method names who called it.
    install();
    const site = { write() { return timedSync('X.write', work(300)); } };
    function outer() { return site.write(); }
    outer();
    expect((JSON.parse(out[0]) as SyncCallRecord).caller).toMatchObject({ fn: 'outer', file: 'timed-sync.test.ts' });
    // A site inside a differently named function is already the caller.
    expect(callerFrom(['Error', at('StuckInputSentinel.evaluateSession', 3), at('tick', 4)].join('\n'), 'StuckInputSentinel.captureOutput')).toMatchObject({ fn: 'StuckInputSentinel.evaluateSession' });
  });

  it('a throwing clock or writer never reaches the caller', () => {
    const r = install({ clock: () => { throw new Error('no clock'); } });
    expect(timedSync('X.y', () => 'ok')).toBe('ok');
    expect(r.stats().faults).toBeGreaterThan(0);
    r.uninstall(); rec = null;
    const w = install({ write: () => { throw new Error('disk full'); } });
    expect(timedSync('X.y', work(300, 'ok'))).toBe('ok');
    expect(w.stats().faults).toBe(1);
  });

  it('a second loaded copy of the module uses the registered recorder: one writer, one cap', async () => {
    const first = install({ maxRecordsPerMinute: 2, now: () => 1_000 });
    vi.resetModules();
    const copy = await import('../../src/monitoring/SyncCallRecorder.js');
    expect(copy.SyncCallRecorder).not.toBe(SyncCallRecorder); // really a second copy
    expect(copy.installSyncCallRecorder({ projectDir: '/tmp/other' })).toBe(first);
    copy.timedSync('X.a', work(300));
    timedSync('X.b', work(300));
    copy.timedSync('X.c', work(300));
    expect(out.map((l) => (JSON.parse(l) as SyncCallRecord).cmd)).toEqual(['X.a', 'X.b']);
    expect(first.stats().dropped).toBe(1);
    expect(slot()[SLOT]).toBe(first);
    first.uninstall(); rec = null;
    expect(slot()[SLOT]).toBeNull();
    expect(copy.timedSync('X.d', () => 1)).toBe(1);
    expect(out).toHaveLength(2);
  });
});

describe('timedSync sites', () => {
  const SITES: Array<[string, string[]]> = [
    ['src/core/EvolutionArchive.ts', ['EvolutionArchive.writeSyncPeer', 'EvolutionArchive.write']],
    ['src/monitoring/CommitmentTracker.ts', ['CommitmentTracker.saveStore']],
    ['src/monitoring/TokenLedger.ts', ['TokenLedger.ingestFile']],
    ['src/core/hostTestRunnerSemaphore.ts', ['hostTestRunner.readLedgerTail', 'hostTestRunner.status']],
    ['src/messaging/TelegramAdapter.ts', ['TelegramAdapter.seedTailCacheFromLog', 'TelegramAdapter.scanLogForTopic', 'TelegramAdapter.seedMessageLogDedupe']],
    ['src/core/LeaseCoordinator.ts', ['LeaseCoordinator.effectiveView']],
    ['src/core/FencedLease.ts', ['FencedLease.verifyLease']],
    ['src/messaging/MessageStore.ts', ['MessageStore.get']],
    ['src/core/MachineHeartbeat.ts', ['MachineHeartbeat.listAll']],
    ['src/core/CoherenceJournal.ts', ['CoherenceJournal.readTailTolerant']],
    ['src/core/CartographerTree.ts', ['CartographerTree.realpathSync', 'CartographerTree.readdirSync']],
    ['src/core/JournalSyncApplier.ts', ['JournalSyncApplier.writeMetaFence', 'JournalSyncApplier.persistMeta']],
    ['src/core/StuckInputSentinel.ts', ['StuckInputSentinel.captureOutput']],
    ['src/monitoring/neverSilent/NeverSilentWatcher.ts', ['NeverSilentWatcher.resolveSession']],
  ];
  const root = path.join(__dirname, '..', '..');
  const callsIn = (file: string) => {
    const sf = ts.createSourceFile(file, fs.readFileSync(path.join(root, file), 'utf-8'), ts.ScriptTarget.Latest, true);
    const found: Array<{ label: string | null; async: boolean; generator: boolean; awaits: boolean }> = [];
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && n.expression.getText(sf) === 'timedSync') {
        const [label, fn] = n.arguments;
        const isFn = !!fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn));
        let awaits = !isFn;
        const look = (x: ts.Node): void => { if (ts.isAwaitExpression(x) || ts.isYieldExpression(x)) awaits = true; ts.forEachChild(x, look); };
        if (fn) look(fn);
        found.push({
          label: label && ts.isStringLiteral(label) ? label.text : null,
          async: isFn && !!(fn as ts.ArrowFunction).modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword),
          generator: isFn && !!(fn as ts.FunctionExpression).asteriskToken,
          awaits,
        });
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return found;
  };

  it.each(SITES)('%s wraps its site with a literal label and a synchronous inline callback', (file, labels) => {
    const calls = callsIn(file);
    expect(calls.map((c) => c.label)).toEqual(labels);
    expect(calls.every((c) => !c.async && !c.generator && !c.awaits)).toBe(true);
  });

  it('a labelled place depends on the leaf only: the recorder is not in its import graph', () => {
    const graph = (start: string): string[] => {
      const seen = new Set<string>(); const todo = [path.join(root, start)];
      while (todo.length) {
        const f = todo.pop()!;
        if (seen.has(f)) continue;
        seen.add(f);
        for (const m of fs.readFileSync(f, 'utf-8').matchAll(/(?:from|import)\s*\(?['"](\.[^'"]+)\.js['"]/g)) { const g = path.resolve(path.dirname(f), `${m[1]}.ts`); if (fs.existsSync(g)) todo.push(g); }
      }
      return [...seen].map((f) => path.relative(root, f));
    };
    expect(graph('src/monitoring/timedSync.ts')).toEqual([path.join('src', 'monitoring', 'timedSync.ts')]);
    const recorder = path.join('src', 'monitoring', 'SyncCallRecorder.ts');
    for (const [file] of SITES) expect(graph(file), file).not.toContain(recorder);
    const roots = VERIFIER_ROOTS.map((n) => `src/localVerify/${n}.ts`);
    expect(roots.filter((f) => !fs.existsSync(path.join(root, f)))).toEqual([]);
    for (const file of roots) expect(graph(file), file).not.toContain(recorder);
  });

  it('no other source file calls it', () => {
    const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []));
    const callers = files(path.join(root, 'src')).filter((f) => /\btimedSync(?:<[^(]*>)?\(/.test(fs.readFileSync(f, 'utf-8'))).map((f) => path.relative(root, f)).sort();
    expect(callers.filter((f) => f !== path.join('src', 'monitoring', 'timedSync.ts'))).toEqual(SITES.map(([f]) => f).sort());
  });

  it('no wrapped method was left async, and every moved body is reached only through its wrapper', () => {
    for (const [file] of SITES) {
      const src = fs.readFileSync(path.join(root, file), 'utf-8');
      expect(src).not.toMatch(/(?:async\s+|\*\s*)\w+Untimed\(/);
      for (const name of new Set([...src.matchAll(/\b(\w+Untimed)\(/g)].map((m) => m[1]))) {
        expect([...src.matchAll(new RegExp(`\\b${name}\\(`, 'g'))].length, `${file} ${name}`).toBe(2); // one definition, one wrapped call
      }
    }
  });
});
