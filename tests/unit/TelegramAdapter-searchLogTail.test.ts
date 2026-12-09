/**
 * Tier-1 tests for the timer-path message-log reads (Chief rung-2 build, 2026-12-08).
 * Before: the user-intent catch-up called getLogStats() every 30 s only to learn the log's
 * path, reading and splitting the whole log (36 MB on the lead machine); the session activity
 * sentinel's searchLog({ topicId, since }) read the whole file too. After: getLogPath() reads
 * nothing, and searchLog reads backwards in 1 MB chunks and stops once its page is full or it has
 * passed `since`.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const T0 = 1_700_000_000_000;
const PAD = 'x'.repeat(900); // ~1 KB per line, so 3,000 lines span about three 1 MB chunks

function line(id: number, topicId: number, text: string): string {
  return JSON.stringify({ messageId: id, topicId, text: `${text} ${PAD}`, timestamp: new Date(T0 + id * 1000).toISOString() });
}

describe('TelegramAdapter timer-path log reads', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-searchlog-'));
    adapter = new TelegramAdapter({ token: 'test-token', chatId: '-100123' }, tmpDir);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await adapter.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter-searchLogTail.test.ts' });
  });

  function writeLog(count: number, topicOf: (id: number) => number = () => 7): void {
    const rows: string[] = [];
    for (let id = 1; id <= count; id++) rows.push(line(id, topicOf(id), `m${id}`));
    fs.writeFileSync(adapter.getLogPath(), rows.join('\n') + '\n');
  }

  it('getLogPath returns the same path as getLogStats without reading the file', () => {
    writeLog(10);
    const expected = adapter.getLogStats().logPath;
    const readFile = vi.spyOn(fs, 'readFileSync');
    const readSync = vi.spyOn(fs, 'readSync');
    expect(adapter.getLogPath()).toBe(expected);
    expect(readFile).not.toHaveBeenCalled();
    expect(readSync).not.toHaveBeenCalled();
  });

  it('with a recent `since`, returns only newer entries in order and reads one chunk, never the whole file', () => {
    writeLog(3000);
    const readFile = vi.spyOn(fs, 'readFileSync');
    const readSync = vi.spyOn(fs, 'readSync');
    const got = adapter.searchLog({ topicId: 7, since: new Date(T0 + 2990 * 1000), limit: 200 });
    expect(got.map((e) => e.messageId)).toEqual([2990, 2991, 2992, 2993, 2994, 2995, 2996, 2997, 2998, 2999, 3000]);
    expect(readFile).not.toHaveBeenCalled();
    expect(readSync).toHaveBeenCalledTimes(1);
  });

  it('with an old `since`, keeps reading across chunk boundaries and returns every newer entry up to the limit', () => {
    writeLog(3000);
    const got = adapter.searchLog({ topicId: 7, since: new Date(T0), limit: 500 });
    expect(got).toHaveLength(500);
    expect(got[0].messageId).toBe(2501);
    expect(got[499].messageId).toBe(3000);
    for (let i = 1; i < got.length; i++) expect(got[i].messageId).toBe(got[i - 1].messageId + 1);
  });

  it('keeps the topic and text filters: other topics and non-matching text are skipped', () => {
    writeLog(3000, (id) => (id % 2 === 0 ? 7 : 8));
    const byTopic = adapter.searchLog({ topicId: 8, since: new Date(T0 + 2990 * 1000), limit: 50 });
    expect(byTopic.map((e) => e.messageId)).toEqual([2991, 2993, 2995, 2997, 2999]);
    // A quiet topic: its last entry is old, so the read still stops at the first chunk.
    const readSync = vi.spyOn(fs, 'readSync');
    expect(adapter.searchLog({ topicId: 99, since: new Date(T0 + 2990 * 1000), limit: 50 })).toEqual([]);
    expect(readSync).toHaveBeenCalledTimes(1);
    const byText = adapter.searchLog({ query: 'm1500 ', limit: 50 });
    expect(byText.map((e) => e.messageId)).toEqual([1500]);
  });

  it('without `since`, returns the newest `limit` entries, and an empty log returns none', () => {
    writeLog(30);
    expect(adapter.searchLog({ limit: 3 }).map((e) => e.messageId)).toEqual([28, 29, 30]);
    fs.writeFileSync(adapter.getLogPath(), '');
    expect(adapter.searchLog({ limit: 3 })).toEqual([]);
  });

  it('multi-byte text in an entry beyond the first chunk still decodes', () => {
    const rows: string[] = [];
    for (let id = 1; id <= 1500; id++) rows.push(line(id, 7, id === 450 ? 'é€😀 boundary' : `m${id}`));
    fs.writeFileSync(adapter.getLogPath(), rows.join('\n') + '\n');
    const got = adapter.searchLog({ query: 'boundary', limit: 5 });
    expect(got.map((e) => e.text.slice(0, 13))).toEqual(['é€😀 boundary']);
  });
});
