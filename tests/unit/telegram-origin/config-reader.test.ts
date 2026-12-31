import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OriginConfigReader } from '../../../src/messaging/telegram-origin/OriginConfigReader.js';
import { migrateSecrets } from '../../../src/core/SecretMigrator.js';
import { compileOriginConfigWorker, temporaryState } from '../../helpers/telegramOriginStore.js';

const control = vi.hoisted(() => ({ path: '', release: null as (() => void) | null, blocked: null as (() => void) | null, started: 0, reads: 0, threads: { started: 0, ended: 0 } }));
vi.mock('node:fs/promises', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, readFile: vi.fn(async (...args: Parameters<typeof readFile>) => {
    if (String(args[0]) === control.path) control.reads++;
    return (actual.readFile as any)(...args);
  }), stat: vi.fn(async (...args: Parameters<typeof stat>) => {
    if (String(args[0]) === control.path) {
      control.started++;
      if (control.started === 1) await new Promise<void>(resolve => { control.release = resolve; control.blocked?.(); });
    }
    return (actual.stat as any)(...args);
  }) };
});
vi.mock('node:worker_threads', async importOriginal => {
  const actual = await importOriginal<typeof import('node:worker_threads')>();
  return { ...actual, Worker: class extends actual.Worker {
    // A thread counts for the case that started it: one closed after a case may end only during the next.
    constructor(...args: ConstructorParameters<typeof actual.Worker>) { const mine = control.threads; mine.started++; super(...args); const c = control as any, tell = () => { mine.ended++; }, standIn = String(args[0]).startsWith('data:'), first = standIn && !c.first; if (standIn) c.first = true;
      this.once('exit', () => { if (first && !c.next) { c.late = tell; return; } tell(); if (standIn && !first) { c.next = true; c.late?.(); c.late = null; } }); }
  } };
});
let worker: URL;
beforeAll(async () => { worker = await compileOriginConfigWorker(); });
// The timed-out reads below are forced by the blocked stat, not by the clock, so the budget only
// needs to be long enough for a read that should succeed, worker start included, on a loaded host.
// 2 s was not: reads that must succeed ran out of it under a full parallel run (2026-11-07..18).
const BUDGET_MS = 5_000;
// The reader frees its one source slot only when the source work has really settled (the late stat
// returned, the worker terminated). Until then read() hands back the previous attempt's promise,
// timeout included. Wait for that, bounded, instead of a fixed 30 ms guess.
const settled = (reader: OriginConfigReader) =>
  vi.waitFor(() => expect(reader.getHealth().busy).toBe(false), { timeout: 10_000, interval: 5 });
const readers: OriginConfigReader[] = [];
// The two reads that must time out are held by the blocked stat; their budget used to run out in
// real time (5 s each). The clock is faked but still follows real time (shouldAdvanceTime), so the
// reads that must succeed keep a real 5 s budget, and only the timed-out ones are moved past it.
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { control.blocked = null; control.release?.(); for (const reader of readers.splice(0)) reader.close(); control.path = ''; vi.useRealTimers(); });
// Once the blocked stat has started (signalled by the stat mock itself, with no fake time passing,
// so the running source poller gets no extra turn: Jobs' read), move the fake clock past the read
// budget. The expectation is attached first, so the rejection is never unhandled while it moves.
// The signal is installed before the read starts: the stat runs synchronously inside read() (Jobs' read).
const timesOut = async <T,>(start: () => Promise<T>): Promise<{ pending: Promise<T> }> => {
  const blocked = new Promise<void>(resolve => { control.blocked = resolve; });
  const pending = start();
  const rejected = expect(pending).rejects.toThrow('origin-config-reader-timeout');
  await blocked;
  expect(control.started).toBe(1);
  await vi.advanceTimersByTimeAsync(BUDGET_MS);
  await rejected;
  return { pending }; // wrapped: an async function returning the promise itself would adopt its rejection
};
describe('config reader owns actual source work beyond caller timeout', () => {
  it('fences a late stat, starts no late vault worker, and admits a fresh read only after that source settles', async () => {
    const stateDir = temporaryState(); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const filename = path.join(stateDir, 'config.json');
    await writeFile(filename, JSON.stringify({ messaging: [{ type: 'telegram', enabled: true,
      config: { token: '123:fixture', chatId: '-100123' } }] }));
    migrateSecrets(filename, stateDir);
    control.path = filename; control.started = 0; control.reads = 0; control.threads = { started: 0, ended: 0 };
    const reader = new OriginConfigReader(stateDir, worker, BUDGET_MS); readers.push(reader);
    const { pending: first } = await timesOut(() => reader.read());
    const retryWhileBlocked = reader.read(); expect(retryWhileBlocked).toBe(first);
    await expect(retryWhileBlocked).rejects.toThrow('origin-config-reader-timeout');
    expect(control.started).toBe(1); expect(control.threads.started).toBe(0);
    control.release!();
    await settled(reader);
    expect(control.threads.started).toBe(0);
    const next = await reader.read();
    expect(next.config.messaging[0].config.chatId).toBe('-100123');
    // The source poller also stats config.json on its own cadence, so stat
    // counts vary with host scheduling. A single byte read proves one fresh
    // source attempt made it past the cancelled stat.
    expect(control.reads).toBe(1); expect(control.threads.started).toBe(1);
  }, 40_000);
  it('gives a read 25 seconds by default, so a saturated host is not read as a config failure', () => {
    const reader = new OriginConfigReader(temporaryState(), worker); readers.push(reader);
    expect(reader.readBudgetMs).toBe(25_000);
  });
  it('keeps the revision through a timed-out read and revokes on a real refusal', async () => {
    const stateDir = temporaryState(); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const filename = path.join(stateDir, 'config.json');
    await writeFile(filename, JSON.stringify({ messaging: [] }));
    const reader = new OriginConfigReader(stateDir, worker, BUDGET_MS); readers.push(reader);
    const invalidated = vi.fn(); reader.onInvalidated(invalidated);
    const good = await reader.read();
    await settled(reader);
    // The read stalls past its budget: nothing was learned about the source.
    control.path = filename; control.started = 0;
    await timesOut(() => reader.read());
    expect(reader.revision).toBe(good.revision);
    expect(invalidated).not.toHaveBeenCalled();
    control.release!(); control.path = '';
    await settled(reader);
    expect((await reader.read()).config.messaging).toEqual([]);
    await settled(reader);
    // A source that cannot be parsed is a real refusal and revokes at once.
    await writeFile(filename, '{ not json');
    await expect(reader.read()).rejects.toThrow();
    expect(reader.revision).toBeGreaterThan(good.revision);
    expect(invalidated).toHaveBeenCalled();
  }, 40_000);
});

// A stand-in for the thread that resolves the secrets: it says how many reads this one thread has answered. What the
// real one remembers between two reads is the key, so a second answer from the same thread is a key not asked for again.
const counting = new URL('data:text/javascript,' + encodeURIComponent(`import { parentPort } from 'node:worker_threads';
  let answered = 0; parentPort.on('message', m => parentPort.postMessage({ id: m.id, config: { ...m.config, answered: ++answered } }));`));
describe('the thread that resolves the secrets', () => {
  const open = async () => {
    const stateDir = temporaryState(); await mkdir(path.join(stateDir, 'secrets'), { recursive: true });
    const filename = path.join(stateDir, 'config.json');
    await writeFile(filename, JSON.stringify({ name: 'first' })); await writeFile(path.join(stateDir, 'secrets/config.secrets.enc'), 'stand-in');
    control.threads = { started: 0, ended: 0 };
    const reader = new OriginConfigReader(stateDir, counting, BUDGET_MS); readers.push(reader);
    const read = async () => { await settled(reader); return (await reader.read()).config; };
    expect((await read()).answered).toBe(1);
    return { reader, read, filename };
  };
  const ended = () => vi.waitFor(() => expect(control.threads.ended).toBe(1), { timeout: 10_000, interval: 5 });
  it('is kept between reads, while the settings are read afresh each time', async () => {
    const holding = () => process.getActiveResourcesInfo().filter(name => name === 'MessagePort').length;
    const before = holding();
    const { reader, read } = await open();
    expect((await read()).answered).toBe(2);
    expect((await read()).answered).toBe(3);
    expect(control.threads.started).toBe(1);
    await settled(reader); expect(holding()).toBe(before); // the idle thread keeps no program from ending
  }, 40_000);
  it('ends when a watched file changes, and the next read sees the new content', async () => {
    const { reader, read, filename } = await open(); await settled(reader);
    const changed = vi.fn(); reader.onInvalidated(changed);
    await writeFile(`${filename}.new`, JSON.stringify({ name: 'the second one' })); await rename(`${filename}.new`, filename);
    await vi.waitFor(() => expect(changed).toHaveBeenCalled(), { timeout: 10_000, interval: 5 }); await ended();
    expect(await read()).toEqual({ name: 'the second one', answered: 1 });
  }, 40_000);
  it('ends when a read runs out of time', async () => {
    const { reader, read, filename } = await open(); await settled(reader);
    control.path = filename; control.started = 0;
    await timesOut(() => reader.read()); await ended();
    control.release!(); control.path = '';
    expect((await read()).answered).toBe(1);
  }, 40_000);
  it('ends by itself half a minute after its start, also when nobody reads', async () => {
    const { reader, read } = await open(); await settled(reader);
    await vi.advanceTimersByTimeAsync(30_000); await ended();
    expect((await read()).answered).toBe(1);
  }, 40_000);
  it('ends with the reader', async () => {
    const { reader } = await open(); await settled(reader);
    reader.close(); await ended();
  }, 40_000);
});
