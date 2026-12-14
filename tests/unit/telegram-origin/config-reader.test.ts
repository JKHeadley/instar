import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OriginConfigReader } from '../../../src/messaging/telegram-origin/OriginConfigReader.js';
import { migrateSecrets } from '../../../src/core/SecretMigrator.js';
import { compileOriginConfigWorker, temporaryState } from '../../helpers/telegramOriginStore.js';

const control = vi.hoisted(() => ({ path: '', release: null as (() => void) | null, blocked: null as (() => void) | null, started: 0, reads: 0, workers: 0 }));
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
    constructor(...args: ConstructorParameters<typeof actual.Worker>) { control.workers++; super(...args); }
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
    control.path = filename; control.started = 0; control.reads = 0; control.workers = 0;
    const reader = new OriginConfigReader(stateDir, worker, BUDGET_MS); readers.push(reader);
    const { pending: first } = await timesOut(() => reader.read());
    const retryWhileBlocked = reader.read(); expect(retryWhileBlocked).toBe(first);
    await expect(retryWhileBlocked).rejects.toThrow('origin-config-reader-timeout');
    expect(control.started).toBe(1); expect(control.workers).toBe(0);
    control.release!();
    await settled(reader);
    expect(control.workers).toBe(0);
    const next = await reader.read();
    expect(next.config.messaging[0].config.chatId).toBe('-100123');
    // The source poller also stats config.json on its own cadence, so stat
    // counts vary with host scheduling. A single byte read proves one fresh
    // source attempt made it past the cancelled stat.
    expect(control.reads).toBe(1); expect(control.workers).toBe(1);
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
