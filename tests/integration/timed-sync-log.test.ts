/**
 * The sync-call log through the real writer and real sites (CMT-2098): what startServer calls first
 * (installSyncCallRecorder on the loaded config), then production code, then the file on disk.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EvolutionArchive } from '../../src/core/EvolutionArchive.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitFor } from '../helpers/setup.js';
import { installSyncCallRecorder, timedSync, SyncCallRecorder, SYNC_CALLS_FILE, type SyncCallRecord } from '../../src/monitoring/SyncCallRecorder.js';

/** At a threshold of 0 ms every file call is a line, this test's own look at the log included; the cases that count lines time labelled places only. */
const NO_FILES = {};

describe('timedSync through the real writer', () => {
  let dir = ''; let rec: SyncCallRecorder | null = null;
  afterEach(() => { vi.restoreAllMocks(); rec?.uninstall(); rec = null; SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/timed-sync-log.test.ts' }); });
  const tmp = () => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timed-sync-')); return dir; };
  const file = () => path.join(dir, SYNC_CALLS_FILE);
  // The log has no name for a moment during a rotation.
  const text = () => { try { return fs.readFileSync(file(), 'utf-8'); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''; throw e; } };
  const rows = (): SyncCallRecord[] => text().split('\n').filter(Boolean).map((l) => JSON.parse(l) as SyncCallRecord);
  const until = (ok: () => boolean) => waitFor(ok, 5_000, 20);
  const setting = (over: Record<string, unknown> = {}) => ({ projectDir: tmp(), monitoring: { syncCallRecorder: { thresholdMs: 0, ...over } } });

  it('is alive: the install writes its start line, and a real archive write is named with its caller', async () => {
    rec = installSyncCallRecorder(setting());
    expect(rec).not.toBeNull();
    const archive = new EvolutionArchive(dir);
    archive.preserve('actions', []);
    function saveTheArchive() { archive.write(archive.read()); }
    saveTheArchive();
    await until(() => rows().some((r) => r.cmd === 'EvolutionArchive.write' && r.caller?.fn === 'saveTheArchive'));
    expect(rows()[0]).toMatchObject({ fn: 'recorder', cmd: 'start' });
    expect(new Set(rows().map((r) => r.pid))).toEqual(new Set([process.pid]));
    expect(rows().find((r) => r.caller?.fn === 'saveTheArchive')).toMatchObject({ fn: 'fs', cmd: 'EvolutionArchive.write', caller: { file: 'timed-sync-log.test.ts' } });
    expect(fs.readFileSync(file(), 'utf-8')).not.toContain(dir);
  });

  it('the switch leaves no file', async () => {
    rec = installSyncCallRecorder(setting({ enabled: false }));
    expect(rec).toBeNull();
    timedSync('X.y', () => 1);
    await new Promise((r) => setTimeout(r, 100));
    expect(fs.existsSync(file())).toBe(false);
  });

  it('a log that cannot be written warns once and never touches the call; it is written again when it can be', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    tmp();
    fs.writeFileSync(path.join(dir, 'logs'), 'in the way'); // a file where the directory must be
    rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0 }).install(undefined, NO_FILES);
    rec.writeStart();
    for (let i = 0; i < 3; i++) expect(timedSync('X.y', () => i)).toBe(i);
    await until(() => rec!.stats().faults === 4); // the start line and three calls
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('[sync-call-recorder]'))).toHaveLength(1);
    SafeFsExecutor.safeRmSync(path.join(dir, 'logs'), { force: true, operation: 'timed-sync-log blocked-directory case' });
    timedSync('X.y', () => 9);
    await until(() => rows().length === 1);
    expect(rows()[0]).toMatchObject({ cmd: 'X.y', faults: 4, dropped: 4 });
  });

  it('a hung append holds at most maxPending lines, across rate windows, and counts the rest', async () => {
    tmp();
    let now = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const real = fs.promises.appendFile.bind(fs.promises);
    vi.spyOn(fs.promises, 'appendFile').mockImplementation((async (...a: Parameters<typeof real>) => { await gate; return real(...a); }) as never);
    rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxPending: 5, now: () => now }).install(undefined, NO_FILES);
    for (let minute = 0; minute < 10; minute++) { now += 60_001; for (let i = 0; i < 20; i++) timedSync('X.y', () => 1); }
    expect(rec.stats().dropped).toBe(195);
    release();
    await until(() => rows().length === 5);
    timedSync('X.y', () => 1);
    await until(() => rows().length === 6);
    expect(rows()[5]!.dropped).toBe(195);
  });

  it('a console that throws never breaks the write chain', async () => {
    tmp();
    const rejected: unknown[] = [];
    const onRejection = (e: unknown) => { rejected.push(e); };
    process.on('unhandledRejection', onRejection);
    try {
      vi.spyOn(console, 'warn').mockImplementation(() => { throw new Error('console'); });
      vi.spyOn(fs.promises, 'appendFile').mockRejectedValueOnce(Object.assign(new Error('full'), { code: 'ENOSPC' }));
      rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0 }).install(undefined, NO_FILES);
      timedSync('X.a', () => 1);
      await until(() => rec!.stats().faults === 1);
      await new Promise((r) => setTimeout(r, 50));
      expect(rejected).toEqual([]);
      timedSync('X.b', () => 1);
      await until(() => rows().some((r) => r.cmd === 'X.b'));
    } finally { process.off('unhandledRejection', onRejection); }
  });

  it('a stalled append filled by one kind, over several windows, leaves the other kind its places', async () => {
    for (const first of ['timed', 'child'] as const) {
      tmp();
      let now = 0;
      let release: () => void = () => {};
      const gate = new Promise<void>((r) => { release = r; });
      const real = fs.promises.appendFile.bind(fs.promises);
      const spy = vi.spyOn(fs.promises, 'appendFile').mockImplementation((async (...a: Parameters<typeof real>) => { await gate; return real(...a); }) as never);
      const cp: Record<string, unknown> = { execFileSync: () => 'x' };
      const r = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxPending: 5, maxRecordsPerMinute: 2, now: () => now }).install(cp);
      const slot = Symbol.for('instar.syncCallRecorder.instance');
      (globalThis as unknown as Record<symbol, unknown>)[slot] = r;
      try {
        const timed = () => timedSync('X.y', () => 1);
        const child = () => (cp.execFileSync as (p: string) => unknown)('ps');
        for (let minute = 0; minute < 6; minute++) { now += 60_001; for (let i = 0; i < 2; i++) (first === 'timed' ? timed : child)(); }
        expect(r.stats().dropped).toBe(7);
        (first === 'timed' ? child : timed)();
        expect(r.stats().dropped).toBe(7);
        release();
        const calls = () => rows().filter((r) => r.fn !== 'sum'); // these minutes hold one five-minute summary too
        await until(() => calls().length === 6);
        expect(calls().at(-1)).toMatchObject({ cmd: first === 'timed' ? 'ps' : 'X.y', dropped: 7 });
      } finally { release(); spy.mockRestore(); r.uninstall(); delete (globalThis as unknown as Record<symbol, unknown>)[slot]; }
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'timed-sync-log stalled-kind case' });
    }
  });

  it('a stack formatter that reaches a labelled place cannot pass the waiting ceiling', async () => {
    tmp();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const real = fs.promises.appendFile.bind(fs.promises);
    vi.spyOn(fs.promises, 'appendFile').mockImplementation((async (...a: Parameters<typeof real>) => { await gate; return real(...a); }) as never);
    rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxPending: 1 }).install(undefined, NO_FILES);
    const prev = Error.prepareStackTrace;
    let depth = 0;
    Error.prepareStackTrace = (e) => { depth += 1; if (depth < 20) timedSync('X.inner', () => 1); return String(e); };
    try { expect(timedSync('X.outer', () => 7)).toBe(7); } finally { Error.prepareStackTrace = prev; }
    expect(depth).toBe(1); // the inner call found the one place taken, and formatted nothing
    expect(rec.stats().dropped).toBe(1);
    release();
    await until(() => rows().length === 1 && rec!.stats().pending === 0); // the bytes are readable before the write settles and frees the place
    timedSync('X.after', () => 1); // and the place is given back
    await until(() => rows().some((r) => r.cmd === 'X.after'));
    expect(rows().map((r) => r.cmd)).toEqual(['X.outer', 'X.after']);
  });

  it('a burst rotates by size, holds two bounded files in order, and reads nothing back', async () => {
    tmp();
    const read = vi.spyOn(fs.promises, 'readFile');
    rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxBytes: 2_000, maxPending: 200, maxRecordsPerMinute: 200 }).install(undefined, NO_FILES);
    for (let i = 0; i < 100; i++) timedSync(`X.y${i}`, () => 1); // all queued before the chain runs
    await until(() => rows().some((r) => r.cmd === 'X.y99'));
    const previous = fs.readFileSync(`${file()}.1`, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as SyncCallRecord);
    const kept = [...previous, ...rows()].map((r) => r.cmd);
    expect(kept).toEqual(Array.from({ length: 100 }, (_, i) => `X.y${i}`).slice(-kept.length));
    for (const f of [file(), `${file()}.1`]) expect(fs.statSync(f).size).toBeLessThanOrEqual(2_000);
    expect(read).not.toHaveBeenCalled();
    expect(fs.readdirSync(path.join(dir, 'logs')).sort()).toEqual(['sync-calls.jsonl', 'sync-calls.jsonl.1']);
  });

  it('a log that cannot be rotated is not appended to: bounded, counted, said once, and a write failure is still said', async () => {
    tmp();
    fs.mkdirSync(path.join(dir, 'logs'));
    fs.writeFileSync(file(), `${JSON.stringify({ n: 0, pad: 'x'.repeat(1_000) })}\n`);
    const full = fs.statSync(file()).size;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rename = vi.spyOn(fs.promises, 'rename').mockRejectedValue(Object.assign(new Error('no'), { code: 'EACCES' }));
    rec = new SyncCallRecorder({ projectDir: dir, thresholdMs: 0, maxBytes: 1_000, maxRecordsPerMinute: 100 }).install(undefined, NO_FILES);
    for (let i = 0; i < 50; i++) timedSync('X.a', () => 1);
    await until(() => rec!.stats().faults === 50);
    expect(fs.statSync(file()).size).toBe(full);
    expect(rename).toHaveBeenCalledTimes(50); // one attempt a line, nothing read or rewritten
    expect(rec.stats().dropped).toBe(50);
    expect(warn.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('cannot rotate'))).toHaveLength(1);
    for (let i = 0; i < 3; i++) { timedSync('X.a', () => 1); await until(() => rec!.stats().faults === 51 + i); } // one at a time: no count is lost
    expect(rec.stats().dropped).toBe(53);
    rename.mockRestore();
    vi.spyOn(fs.promises, 'appendFile').mockRejectedValueOnce(Object.assign(new Error('full'), { code: 'ENOSPC' }));
    timedSync('X.b', () => 1);
    await until(() => warn.mock.calls.some((c) => String(c[0]).includes('cannot write')));
    timedSync('X.c', () => 1);
    await until(() => rows().some((r) => r.cmd === 'X.c'));
    expect(rows().at(-1)).toMatchObject({ cmd: 'X.c', faults: 54, dropped: 54 }); // the failed append lost a line too
  });
});
