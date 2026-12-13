/**
 * Topic history scans skip other topics' lines before JSON.parse. A topic with
 * fewer entries than its page reads the log to its start; parsing every other
 * topic's line on the way held the server's main thread for about a second on
 * a 36 MB log.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const T0 = 1_700_000_000_000;
const row = (id: number, key: 'topicId' | 'channelId', topic: number, text = `m${id}`): string =>
  JSON.stringify({ messageId: id, [key]: topic, text, timestamp: new Date(T0 + id * 1000).toISOString() });

describe('TelegramAdapter.topicLineTest', () => {
  const is7 = TelegramAdapter.topicLineTest(7);

  it('passes the topic under either key, with or without spaces after the colon', () => {
    expect(is7(row(1, 'topicId', 7))).toBe(true);
    expect(is7(row(1, 'channelId', 7))).toBe(true);
    expect(is7('{"messageId": 1, "topicId": 7, "text": "spaced"}')).toBe(true);
    expect(is7('{"messageId":1,"text":"last key","topicId":7}')).toBe(true);
  });

  it('rejects other topics, longer numbers that start the same, and the id quoted inside message text', () => {
    expect(is7(row(1, 'topicId', 8))).toBe(false);
    expect(is7(row(1, 'topicId', 71))).toBe(false);
    expect(is7(row(1, 'topicId', 17))).toBe(false);
    expect(is7(row(1, 'topicId', 9, 'he wrote "topicId":7 in chat'))).toBe(false);
  });

  it('handles a negative id', () => {
    const neg = TelegramAdapter.topicLineTest(-5);
    expect(neg(row(1, 'topicId', -5))).toBe(true);
    expect(neg(row(1, 'topicId', 5))).toBe(false);
  });
});

describe('scroll-back on a quiet topic', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-prefilter-'));
    adapter = new TelegramAdapter({ token: 'test-token', chatId: '-100123' }, tmpDir);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await adapter.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter-topicScanPrefilter.test.ts' });
  });

  it('returns the same entries and parses only that topic\'s lines', () => {
    const rows: string[] = [];
    for (let id = 1; id <= 2000; id++) rows.push(row(id, 'topicId', id % 500 === 0 ? 7 : 9));
    rows.push(row(2001, 'channelId', 7));
    fs.writeFileSync(adapter.getLogStats().logPath, rows.join('\n') + '\n');

    const parse = vi.spyOn(JSON, 'parse');
    const got = adapter.getTopicHistoryBefore(7, T0 + 10_000_000, 20);
    const parsed = parse.mock.calls.length;
    parse.mockRestore();

    expect(got.map((e) => e.messageId)).toEqual([500, 1000, 1500, 2000, 2001]);
    expect(parsed).toBeLessThan(50);
  });
});
