/**
 * The first history read of a topic outside the tail cache asked the log for 1,000 rows. A new or
 * quiet topic has fewer, so the read ran to the start of a 36 MB log on the server's main thread
 * (0.3 to 1.5 s per topic). With per-topic row counts built, the read stops at the topic's oldest
 * row, and a topic with no rows is not read at all.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const T0 = 1_700_000_000_000;
const PAD = 'x'.repeat(1000);
const entry = (id: number, topic: number, text = PAD) =>
  ({ messageId: id, topicId: topic, text, fromUser: true, timestamp: new Date(T0 + id * 1000).toISOString(), sessionName: null });

describe('first history read of a cold topic', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;
  let logPath: string;
  const log = (e: ReturnType<typeof entry>) => (adapter as unknown as { appendToLog(e: unknown): void }).appendToLog(e);

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-rowcounts-'));
    adapter = new TelegramAdapter({ token: 'test-token', chatId: '-100123' }, tmpDir);
    logPath = adapter.getLogStats().logPath;
    // About 3 MB of topic 9, then two rows of topic 7 at the very end. Topic 5 has no rows.
    const rows: string[] = [];
    for (let id = 1; id <= 3000; id++) rows.push(JSON.stringify(entry(id, 9)));
    rows.push(JSON.stringify(entry(3001, 7, 'seven a')), JSON.stringify(entry(3002, 7, 'seven b')));
    fs.writeFileSync(logPath, rows.join('\n') + '\n');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await adapter.buildLatestEntryIndex(); // let a build started by getTopicHistory finish before the directory goes
    await adapter.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter-coldTopicRowCounts.test.ts' });
  });

  it('with the counts built: no read for a topic with no rows, one chunk for a topic with two', async () => {
    await adapter.buildLatestEntryIndex();
    adapter.getTopicHistory(9, 1); // the one-time boot seed reads the whole log; keep it out of the counts below
    const read = vi.spyOn(fs, 'readSync');
    const open = vi.spyOn(fs, 'openSync');

    expect(adapter.getTopicHistory(5, 20)).toEqual([]);
    expect(read).not.toHaveBeenCalled();
    expect(open.mock.calls.some(([p]) => p === logPath)).toBe(false);

    expect(adapter.getTopicHistory(7, 20).map((e) => e.text)).toEqual(['seven a', 'seven b']);
    expect(read).toHaveBeenCalledTimes(1); // the newest 1 MB only, not the 3 MB before it

    // A busy topic still gets its newest 1,000 rows.
    const nine = adapter.getTopicHistory(9, 1000);
    expect(nine.length).toBe(1000);
    expect(nine[0]!.messageId).toBe(2001);
  });

  it('returns a row logged after the empty answer, and counts rows logged after the build', async () => {
    await adapter.buildLatestEntryIndex();
    expect(adapter.getTopicHistory(5, 20)).toEqual([]);
    log(entry(4001, 5, 'five a'));
    expect(adapter.getTopicHistory(5, 20).map((e) => e.text)).toEqual(['five a']);

    // Topic 6 is logged before its first read: the count must include every row logged since the build.
    log(entry(4002, 6, 'six a'));
    log(entry(4003, 6, 'six b'));
    expect(adapter.getTopicHistory(6, 20).map((e) => e.text)).toEqual(['six a', 'six b']);
  });

  it('counts a row logged while the build runs', async () => {
    const build = adapter.buildLatestEntryIndex();
    log(entry(4001, 7, 'seven c'));
    await build;
    expect(adapter.getTopicHistory(7, 20).map((e) => e.text)).toEqual(['seven a', 'seven b', 'seven c']);
  });

  it('with the counts not built yet the log is still scanned, as before', () => {
    const read = vi.spyOn(fs, 'readSync');
    expect(adapter.getTopicHistory(5, 20)).toEqual([]);
    expect(read.mock.calls.length).toBeGreaterThanOrEqual(3); // read to the start of the 3 MB log
    expect(adapter.getTopicHistory(7, 20).map((e) => e.text)).toEqual(['seven a', 'seven b']);
  });

  it('the first logged message after a history read does not read the whole log again', () => {
    const whole = vi.spyOn(fs, 'readFileSync');
    const wholeReads = () => whole.mock.calls.filter(([p]) => p === logPath).length;
    adapter.getTopicHistory(7, 20);
    expect(wholeReads()).toBe(1);

    const sizeBefore = fs.statSync(logPath).size;
    log(entry(3002, 7, 'replayed')); // already in the log: the dedupe keys seeded by the history read drop it
    expect(fs.statSync(logPath).size).toBe(sizeBefore);
    log(entry(4001, 7, 'seven c'));
    expect(fs.statSync(logPath).size).toBeGreaterThan(sizeBefore);
    expect(wholeReads()).toBe(1);
    expect(adapter.getTopicHistory(7, 20).map((e) => e.text)).toEqual(['seven a', 'seven b', 'seven c']);
  });
});
