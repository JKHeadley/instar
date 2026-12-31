/**
 * A person sends two iMessages one after the other, and the first one starts the session.
 * The second must reach that session too. Real message reader, adapter and routing on a
 * temporary database with the Messages schema; only the session itself is a stand-in.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { wireIMessageRouting } from '../../src/commands/server.js';
import { IMessageAdapter } from '../../src/messaging/imessage/IMessageAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PERSON = '+14085550123';
const OTHER = '+14085550177';

describe('a second iMessage while the session is starting', () => {
  let root: string;
  let db: Database.Database;
  let adapters: IMessageAdapter[];
  let started: Array<{ text: string; done: (name: string) => void; failed: (err: Error) => void }>;
  let typed: string[];
  let rows = 0;
  let firstPending = false;

  const write = (text: string, person = 1) => {
    const date = (Math.floor(Date.now() / 1000) - 978_307_200 + rows++) * 1_000_000_000;
    const row = db.prepare("INSERT INTO message (guid, text, handle_id, date, is_from_me, service) VALUES (?, ?, ?, ?, 0, 'iMessage')").run(`g-${rows}`, text, person, date);
    db.prepare('INSERT INTO chat_message_join (chat_id, message_id) VALUES (?, ?)').run(person, row.lastInsertRowid);
  };
  const sessions = {
    isSessionAlive: (name: string) => name.startsWith('im-session'),
    isFirstMessagePending: () => firstPending,
    spawnInteractiveSession: (text: string) => new Promise<string>((done, failed) => { started.push({ text, done, failed }); }),
    injectIMessageMessage: (session: string, _sender: string, text: string) => { if (text === 'This one cannot be typed.') throw new Error('disk full'); typed.push(session === 'im-session' ? text : `${session}: ${text}`); },
  };
  const connect = async () => {
    const adapter = new IMessageAdapter({ dbPath: path.join(root, 'chat.db'), authorizedContacts: [PERSON, OTHER], triggerMode: 'all', pollIntervalMs: 3_600_000 }, root);
    wireIMessageRouting(adapter, sessions as never);
    await adapter.start();
    adapters.push(adapter);
    return adapter;
  };
  const look = async (adapter: IMessageAdapter) => {
    (adapter as unknown as { backend: { _poll(): void } }).backend._poll();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 5));
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'imessage-second-'));
    db = new Database(path.join(root, 'chat.db'));
    db.exec(`
      CREATE TABLE handle (ROWID INTEGER PRIMARY KEY, id TEXT NOT NULL, service TEXT DEFAULT 'iMessage');
      CREATE TABLE chat (ROWID INTEGER PRIMARY KEY, chat_identifier TEXT NOT NULL, display_name TEXT, service_name TEXT DEFAULT 'iMessage', guid TEXT, is_archived INTEGER DEFAULT 0);
      CREATE TABLE message (ROWID INTEGER PRIMARY KEY, guid TEXT NOT NULL, text TEXT, handle_id INTEGER, date INTEGER NOT NULL, is_from_me INTEGER DEFAULT 0, service TEXT DEFAULT 'iMessage', associated_message_type INTEGER DEFAULT 0);
      CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER);
      CREATE TABLE attachment (ROWID INTEGER PRIMARY KEY, filename TEXT, mime_type TEXT, transfer_name TEXT, total_bytes INTEGER);
      CREATE TABLE message_attachment_join (message_id INTEGER, attachment_id INTEGER);
    `);
    for (const p of [PERSON, OTHER]) {
      db.prepare('INSERT INTO handle (id) VALUES (?)').run(p);
      db.prepare('INSERT INTO chat (chat_identifier, guid) VALUES (?, ?)').run(p, `iMessage;-;${p}`);
    }
    adapters = []; started = []; typed = []; firstPending = false;
  });
  afterEach(async () => {
    for (const adapter of adapters) await adapter.stop();
    db.close();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/imessage-second-message-during-start.test.ts:cleanup' });
  });

  /** Everything the new session is given at its start: a long text stands in a file it is told to read. */
  const startText = (n = 0) => started[n].text.replace(/(\/\S+?)(?=[\s\])]|$)/g, (p) => (fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, 'utf8') : p));

  it('written before the start: stands in the text the session starts with, and is not typed again', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    write('And the lemon tree too.');
    await look(adapter);
    expect(started).toHaveLength(1);
    expect(startText()).toContain('Please water the ferns.');
    expect(startText()).toContain('And the lemon tree too.');
    started[0].done('im-session');
    await look(adapter);
    expect(typed).toEqual([]);
  });

  it('written while the session starts: reaches it after the start, once', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    await look(adapter);
    write('And the lemon tree too.');
    await look(adapter);
    expect(started).toHaveLength(1);
    expect(startText()).not.toContain('And the lemon tree too.');
    started[0].done('im-session');
    await look(adapter);
    await look(adapter);
    expect(typed).toEqual(['And the lemon tree too.']);
  });

  it('several of them arrive in order, and only once the first message is in', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    await look(adapter);
    write('And the lemon tree too.');
    await look(adapter);
    firstPending = true;
    started[0].done('im-session');
    await look(adapter);
    write('Not the cactus.');
    await look(adapter);
    expect(typed).toEqual([]);
    firstPending = false;
    await vi.waitFor(() => expect(typed).toEqual(['And the lemon tree too.', 'Not the cactus.']), { timeout: 10_000 });
    expect(started).toHaveLength(1);
  });

  it('a message the reader sees twice arrives once', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    await look(adapter);
    write('And the lemon tree too.');
    await look(adapter);
    (adapter as unknown as { backend: { lastRowId: number } }).backend.lastRowId = 1;
    await look(adapter);
    started[0].done('im-session');
    await look(adapter);
    expect(typed).toEqual(['And the lemon tree too.']);
  });

  it('the start fails: what came since starts the session anew', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    await look(adapter);
    write('And the lemon tree too.');
    write('Not the cactus.');
    await look(adapter);
    started[0].failed(new Error('no room'));
    await look(adapter);
    expect(started).toHaveLength(2);
    expect(startText(1)).toContain('Please water the ferns.'); // the recent conversation still holds the first one
    expect(startText(1)).toContain('And the lemon tree too.');
    expect(startText(1)).toContain('Not the cactus.');
    write('Thank you.');
    await look(adapter);
    started[1].done('im-session');
    await look(adapter);
    expect(typed).toEqual(['Thank you.']);
  });

  it('one that cannot be handed over does not hold back the ones behind it', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    await look(adapter);
    write('This one cannot be typed.');
    write('And the lemon tree too.');
    await look(adapter);
    started[0].done('im-session');
    await look(adapter);
    expect(typed).toEqual(['And the lemon tree too.']);
  });

  it('two people at once: each message goes to its own session', async () => {
    const adapter = await connect();
    write('Please water the ferns.', 1);
    write('Is the shop open?', 2);
    await look(adapter);
    write('And the lemon tree too.', 1);
    write('And tomorrow?', 2);
    await look(adapter);
    expect(started).toHaveLength(2);
    started[1].done('im-session-b');
    await look(adapter);
    expect(typed).toEqual(['im-session-b: And tomorrow?']);
    started[0].done('im-session');
    await look(adapter);
    expect(typed).toEqual(['im-session-b: And tomorrow?', 'And the lemon tree too.']);
  });

  it('a message after the start arrives as always', async () => {
    const adapter = await connect();
    write('Please water the ferns.');
    await look(adapter);
    started[0].done('im-session');
    await look(adapter);
    write('Thank you.');
    await look(adapter);
    expect(typed).toEqual(['Thank you.']);
  });
});
