/** Said once: marked before it is sent, taken back only when it certainly did not go out. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

// Loaded in the case, so a version without the notice fails its cases and not the whole file.
const load = async () => {
  return await import(/* @vite-ignore */ '../../src/core/reportsStoppedNotice.js').catch(() => ({})) as Partial<typeof import('../../src/core/reportsStoppedNotice.js')>;
};
const HOUR = 60 * 60_000;

describe('the owner is told once that reports are no longer sent', () => {
  let dir = '';
  let clock = Date.parse('2026-01-02T03:04:05.000Z');
  const told = () => fs.existsSync(path.join(dir, 'state', 'reports-stopped-told.json'));
  beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reports-stopped-'))); });
  afterEach(() => { vi.restoreAllMocks(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/reports-stopped-notice.test.ts' }); });

  async function notice(send: (() => Promise<'sent' | 'not-sent'>) | null, over: { sentAndStopped?: () => boolean; stoppedEverywhere?: () => boolean } = {}) {
    const { reportsStoppedNotice } = await load();
    expect(reportsStoppedNotice).toBeTypeOf('function');
    return reportsStoppedNotice!(() => ({ stateDir: dir, sentAndStopped: over.sentAndStopped ?? (() => true), stoppedEverywhere: over.stoppedEverywhere ?? (() => true), send }), () => clock);
  }

  it('is marked before it goes out, and is not said again, also after a restart', async () => {
    const markedFirst: boolean[] = [];
    const send = vi.fn(async () => { markedFirst.push(told()); return 'sent' as const; });
    const first = await notice(send);
    await Promise.all([first(), first()]);
    clock += 2 * HOUR;
    await first();
    await (await notice(send))();
    expect(markedFirst).toEqual([true]);
    // No answer is stored: this mark cannot be read as a yes or a no.
    expect(fs.readdirSync(path.join(dir, 'state'))).toEqual(['reports-stopped-told.json']);
  });

  it('comes again after a clear refusal, an hour later', async () => {
    const send = vi.fn<() => Promise<'sent' | 'not-sent'>>().mockResolvedValueOnce('not-sent').mockResolvedValue('sent');
    const say = await notice(send);
    await say();
    expect(told()).toBe(false);
    await say();
    expect(send).toHaveBeenCalledTimes(1);
    clock += HOUR;
    await say();
    expect(send).toHaveBeenCalledTimes(2);
    expect(told()).toBe(true);
  });

  it('stays marked when it is not known whether it arrived', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => undefined as never);
    const send = vi.fn(async () => { throw new Error('connection lost'); });
    const say = await notice(send);
    await say();
    clock += 2 * HOUR;
    await say();
    expect(send).toHaveBeenCalledTimes(1);
    expect(told()).toBe(true);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('is not sent when it cannot be marked, and the fault is reported', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => undefined as never);
    fs.writeFileSync(path.join(dir, 'state'), 'a file where the folder belongs');
    const send = vi.fn(async () => 'sent' as const);
    const say = await notice(send);
    await say();
    await say();
    expect(send).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('is not said where no report ever left, where another machine still runs an older version, or without an owner conversation', async () => {
    const send = vi.fn(async () => 'sent' as const);
    const read = vi.fn(() => false);
    const never = await notice(send, { sentAndStopped: read });
    await never();
    await never(); // the list is not read again at every answer
    expect(read).toHaveBeenCalledTimes(1);
    clock += HOUR;
    await never();
    expect(read).toHaveBeenCalledTimes(2);
    let everywhere = false;
    const waiting = await notice(send, { stoppedEverywhere: () => everywhere });
    await waiting();
    await (await notice(null))();
    expect(send).not.toHaveBeenCalled();
    expect(told()).toBe(false);
    everywhere = true;
    await waiting(); // the next answer, without an hour in between
    expect(send).toHaveBeenCalledTimes(1);
  });
});
