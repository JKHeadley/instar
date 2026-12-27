// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * When a person replies to a message, the number of the answered message stands in the message log
 * and in the conversation history. A short "yes" can then be read with its question. It is a hint
 * for reading only: old rows and plain messages stay without a number, nothing is guessed.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SHARED_INFRA_FLAGS } from '../../src/messaging/shared/FeatureFlags.js';
import { TopicMemory, type TopicMessage } from '../../src/memory/TopicMemory.js';
import { parseCarriedRowBody } from '../../src/memory/topicRowCarrier.js';
import { sanitizePeerHit } from '../../src/server/mobileConversationSearchRoutes.js';
import { conversationSearchGuide } from '../../src/scaffold/conversationSearchGuidance.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const THREAD = 42;
type WithNumber = { replyToMessageId?: number };
const numberOf = (v: unknown): number | undefined => (v as WithNumber | null | undefined)?.replyToMessageId;

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'answered-number-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/answered-message-number.test.ts' }); });

const message = (messageId: number, extra: Record<string, unknown> = {}): TopicMessage => ({
  messageId, topicId: THREAD, text: `plain words ${messageId}`, fromUser: true,
  timestamp: new Date(Date.UTC(2026, 10, 9, 10, 0, messageId % 60)).toISOString(), sessionName: null, ...extra,
} as unknown as TopicMessage);

async function open(): Promise<TopicMemory> { const tm = new TopicMemory(dir); await tm.open(); return tm; }
const stored = (tm: TopicMemory) => Object.fromEntries(tm.getRecentMessages(THREAD, 50).map((m) => [m.messageId, numberOf(m)]));

describe.each([['its own log writer', false], ['the shared log writer', true]])('the message log, through %s', (_name, shared) => {
  const before = SHARED_INFRA_FLAGS.useSharedMessageLogger;
  beforeEach(() => { SHARED_INFRA_FLAGS.useSharedMessageLogger = shared; });
  afterEach(() => { SHARED_INFRA_FLAGS.useSharedMessageLogger = before; });

  async function logged(reply: Record<string, unknown> | undefined): Promise<Record<string, unknown>> {
    const adapter = new TelegramAdapter({
      token: '123456:fixture', chatId: '-1001234567890', pollIntervalMs: 60_000, authorizedUserIds: [777],
    } as never, dir, { suppressLifelineAutoCreate: true });
    adapter.onTopicMessage = async () => undefined;
    const seen: unknown[] = [];
    adapter.onMessageLogged = (entry) => { seen.push(entry); };
    await (adapter as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({ update_id: 1, message: {
      message_id: 502, message_thread_id: THREAD, date: 1_800_000_000, from: { id: 777, first_name: 'Fixture' },
      chat: { id: -1001234567890, type: 'supergroup' }, text: 'yes', ...(reply ? { reply_to_message: reply } : {}),
    } });
    await adapter.stop();
    const rows = fs.readFileSync(path.join(dir, 'telegram-messages.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    const row = rows.find((r) => r.messageId === 502)!;
    expect(row.text).toBe('yes');
    expect(numberOf(seen[0])).toBe(numberOf(row));
    return row;
  }

  it('names the answered message', async () => {
    expect(numberOf(await logged({ message_id: 490 }))).toBe(490);
  });

  it('names nothing for a plain message', async () => {
    expect(await logged(undefined)).not.toHaveProperty('replyToMessageId');
  });

  it('does not take the message that created the topic for a question', async () => {
    expect(await logged({ message_id: 41, forum_topic_created: { name: 'Fixture topic' } })).not.toHaveProperty('replyToMessageId');
  });

  it('nor when only its number shows that it is the start of the topic', async () => {
    expect(await logged({ message_id: THREAD })).not.toHaveProperty('replyToMessageId');
  });

  it('ignores a number that cannot be a message', async () => {
    expect(await logged({ message_id: -3 })).not.toHaveProperty('replyToMessageId');
  });
});

describe('the conversation history', () => {
  it('keeps the number over a restart and finds it with the search', async () => {
    let tm = await open();
    tm.insertMessage(message(501, { replyToMessageId: 490 }));
    tm.insertMessages([message(502, { replyToMessageId: 491 }), message(503)]);
    expect(tm.insertKeyedMessage({ ...message(504, { replyToMessageId: 492 }), channelMessageId: '504' }).outcome).toBe('inserted');
    tm.close();
    tm = await open();
    expect(stored(tm)).toEqual({ 501: 490, 502: 491, 503: undefined, 504: 492 });
    const hits = tm.searchKeyword('"plain"*', [THREAD], 10, '[', ']')!;
    expect(Object.fromEntries(hits.map((h) => [h.messageId, numberOf(h)]))).toEqual({ 501: 490, 502: 491, 503: undefined, 504: 492 });
    tm.close();
  });

  it('reads it from the log again, and takes nothing that is not a message number', async () => {
    const log = path.join(dir, 'telegram-messages.jsonl');
    const line = (id: number, extra: Record<string, unknown> = {}) => JSON.stringify({ ...message(id), provenance: 'user', ...extra });
    fs.writeFileSync(log, `${[line(1), line(2, { replyToMessageId: 1 }), line(3, { replyToMessageId: '1' }), line(4, { replyToMessageId: -1 }), line(5, { replyToMessageId: 1.5 })].join('\n')}\n`);
    const tm = await open();
    await tm.importFromJsonl(log);
    expect(stored(tm)).toEqual({ 1: undefined, 2: 1, 3: undefined, 4: undefined, 5: undefined });
    tm.close();
  });

  it('keeps it when recovered messages are sorted in, and takes it over with the live copy', async () => {
    const tm = await open();
    tm.insertMessage(message(20, { replyToMessageId: 19 }));
    tm.mergeTopicHistory(THREAD, [message(10, { origin: 'imported', channelMessageId: '10' })]);
    expect(stored(tm)).toEqual({ 10: undefined, 20: 19 });
    expect(tm.supersedeImportedRow(message(10, { replyToMessageId: 9 }))).toBe(true);
    expect(stored(tm)).toEqual({ 10: 9, 20: 19 });
    tm.close();
  });

  it('adds the column to an older history once, keeps its rows, and an older program goes on writing', async () => {
    let tm = await open();
    tm.insertMessage(message(1));
    tm.close();
    const file = path.join(dir, 'topic-memory.db');
    const columns = () => {
      const db = new Database(file, { readonly: true });
      try { return (db.prepare('PRAGMA table_info(messages)').all() as Array<{ name: string }>).filter((c) => c.name === 'reply_to_message_id').length; } finally { db.close(); }
    };
    let db = new Database(file);
    if (columns() === 1) db.exec('ALTER TABLE messages DROP COLUMN reply_to_message_id');
    db.prepare("UPDATE meta SET value = '6' WHERE key = 'schema_version'").run();
    db.close();
    for (let round = 0; round < 2; round++) {
      tm = await open();
      tm.close();
      expect(columns()).toBe(1);
      // The older program knows neither the column nor the version: it names its own columns and writes its own version back.
      db = new Database(file);
      db.prepare("INSERT INTO messages (message_id, topic_id, text, from_user, timestamp, origin) VALUES (?, ?, 'older program', 1, '2026-11-09T10:00:30.000Z', NULL)").run(100 + round, THREAD);
      db.prepare("UPDATE meta SET value = '6' WHERE key = 'schema_version'").run();
      db.close();
    }
    tm = await open();
    expect(stored(tm)).toEqual({ 1: undefined, 100: undefined, 101: undefined });
    tm.close();
  });
});

describe('between machines', () => {
  const row = { channel: 'telegram', channelMessageId: '502', text: 'yes', fromUser: true, timestamp: '2026-11-09T10:00:00.000Z', sessionName: null };
  it('a carried row keeps the number; a row without one, or with a broken one, is still taken', () => {
    expect(numberOf(parseCarriedRowBody({ ...row, replyToMessageId: 490 }))).toBe(490);
    for (const bad of [undefined, '490', 0, -1, 1.5, null]) {
      const parsed = parseCarriedRowBody({ ...row, replyToMessageId: bad });
      expect(parsed).toMatchObject({ text: 'yes' });
      expect(parsed).not.toHaveProperty('replyToMessageId');
    }
  });

  it('a search hit from another machine keeps the number', () => {
    const hit = { ref: `telegram:${THREAD}`, platform: 'telegram', title: null, messageId: 'in:502', at: '2026-11-09T10:00:00.000Z', fromUser: true, snippet: 'yes', marks: [], rank: 1 };
    expect(numberOf(sanitizePeerHit({ ...hit, replyToMessageId: 490 }, 'm_other'))).toBe(490);
    expect(sanitizePeerHit({ ...hit, replyToMessageId: 'x' }, 'm_other')).toMatchObject({ messageId: 'in:502' });
    expect(sanitizePeerHit({ ...hit, replyToMessageId: 'x' }, 'm_other')).not.toHaveProperty('replyToMessageId');
  });
});

it('the guide for agents says what the number is, and that it permits nothing', () => {
  const line = conversationSearchGuide(4042).split('\n').find((l) => l.includes('replyToMessageId'));
  expect(line).toContain('never a permission');
});

describe('every way in', () => {
  const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8');
  it('text, both voice entries, photo and document name the answered message', () => {
    expect(read('src/messaging/TelegramAdapter.ts').split('...answeredMessage(msg.reply_to_message?.message_id').length - 1).toBe(5);
  });
  it('the server hands the number from the log to the history', () => {
    const server = read('src/commands/server.ts');
    const from = server.indexOf('// Wire dual-write: every message logged to JSONL also goes to SQLite.');
    expect(from).toBeGreaterThan(-1);
    expect(server.slice(from, server.indexOf('writeTelegramLogRow(topicRowWriter', from))).toContain('replyToMessageId: entry.replyToMessageId');
  });
});
