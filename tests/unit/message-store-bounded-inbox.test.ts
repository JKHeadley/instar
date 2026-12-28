/**
 * A limited inbox query must not read the whole message store. GET /messages/inbox
 * read and parsed every envelope (about 20,000 files on a busy agent) before it
 * filtered and paged, so it timed out at 30 s. A limited query now goes through the
 * index and opens the messages of its page only. The page it returns must be the
 * same one a full read gives, as far back as the index reaches.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import type { MessageEnvelope, MessageFilter } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const BASE = Date.parse('2026-12-01T00:00:00Z');
const MIN = 60_000;

function makeEnvelope(id: string, toAgent: string, createdAtMs: number, extra?: { fromAgent?: string; read?: boolean }): MessageEnvelope {
  const createdAt = Number.isFinite(createdAtMs) ? new Date(createdAtMs).toISOString() : 'not-a-date';
  return {
    schemaVersion: 1,
    message: {
      id,
      from: { agent: extra?.fromAgent ?? 'sender', session: 's', machine: 'm' },
      to: { agent: toAgent, session: 'best', machine: 'local' },
      type: 'info',
      priority: 'medium',
      subject: id,
      body: 'Hello',
      createdAt,
      ttlMinutes: 30,
    },
    transport: { relayChain: [], originServer: 'http://localhost:3000', nonce: id, timestamp: createdAt },
    delivery: {
      phase: extra?.read ? 'read' : 'sent',
      transitions: [],
      attempts: 1,
    },
  } as MessageEnvelope;
}

describe('MessageStore bounded inbox read', () => {
  let tmpDir: string;
  let store: MessageStore;

  function put(env: MessageEnvelope, mtimeMs: number): void {
    const file = path.join(tmpDir, 'store', `${env.message.id}.json`);
    const isNew = !fs.existsSync(file);
    fs.writeFileSync(file, JSON.stringify(env));
    fs.utimesSync(file, mtimeMs / 1000, mtimeMs / 1000);
    const { id, from, to, type, priority, createdAt } = env.message;
    if (isNew) fs.appendFileSync(path.join(tmpDir, 'index', 'inbox.jsonl'), JSON.stringify({ id, from: from.agent, to: to.agent, type, priority, phase: 'sent', createdAt }) + '\n');
  }

  /** 400 messages one minute apart; every fourth to another agent, every tenth a broadcast. */
  function fillStore(): void {
    for (let i = 0; i < 400; i++) {
      const to = i % 4 === 3 ? 'other-agent' : i % 10 === 0 ? '*' : 'my-agent';
      const t = BASE + i * MIN;
      put(makeEnvelope(`m-${String(i).padStart(3, '0')}`, to, t, { fromAgent: i % 2 ? 'odd' : 'even', read: i % 3 === 0 }), t + 500);
    }
  }

  async function fullPage(filter: MessageFilter): Promise<string[]> {
    const { limit, offset, ...rest } = filter;
    const all = await store.queryInbox('my-agent', rest);
    return all.slice(offset ?? 0, (offset ?? 0) + (limit ?? all.length)).map(e => e.message.id);
  }

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-msgstore-bounded-'));
    store = new MessageStore(tmpDir);
    await store.initialize();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/message-store-bounded-inbox.test.ts' });
  });

  it.each<MessageFilter>([
    { limit: 10 },
    { limit: 25, offset: 30 },
    { limit: 5, unread: true },
    { limit: 7, fromAgent: 'odd' },
    { limit: 200 },
    { limit: 50, offset: 380 },
  ])('returns the same page as a full read for %o', async (filter) => {
    fillStore();
    const bounded = (await store.queryInbox('my-agent', filter)).map(e => e.message.id);
    expect(bounded).toEqual(await fullPage(filter));
  });

  it('opens the messages of the page and never lists the store, for both lists and the numbers', async () => {
    fillStore();
    fs.writeFileSync(path.join(tmpDir, 'threads', 'one.json'), JSON.stringify({ id: 'one', status: 'active', lastMessageAt: '' }));
    const readFile = vi.spyOn(fs.promises, 'readFile'), listed = vi.spyOn(fs.promises, 'readdir');
    const blocking = [vi.spyOn(fs, 'readdirSync'), vi.spyOn(fs, 'readFileSync')];
    const page = await store.queryInbox('my-agent', { limit: 10 });
    expect(page.map(e => e.message.id)[0]).toBe('m-398');
    expect(await store.queryOutbox('odd', { limit: 10 })).toHaveLength(10);
    const stats = await store.getStats();
    expect([stats.volume.sent.total, stats.threads.active]).toEqual([400, 1]);
    expect(readFile.mock.calls.length).toBeLessThan(40);
    expect(listed.mock.calls.map(([folder]) => path.basename(String(folder)))).toEqual(['dead-letter', 'threads']);
    for (const call of blocking) expect(call).not.toHaveBeenCalled();
  });

  it('still places an old message whose file was rewritten recently by its createdAt', async () => {
    fillStore();
    // A delivery update rewrites m-001 now: newest file time, oldest createdAt.
    put(makeEnvelope('m-001', 'my-agent', BASE + MIN), BASE + 500 * MIN);
    const filter = { limit: 10 };
    const bounded = (await store.queryInbox('my-agent', filter)).map(e => e.message.id);
    expect(bounded).not.toContain('m-001');
    expect(bounded).toEqual(await fullPage(filter));
  });

  it('keeps a message whose sender clock ran ahead of its file time', async () => {
    // A sparse store: 40 messages to my-agent ten minutes apart, file time equal to createdAt.
    for (let i = 0; i < 40; i++) put(makeEnvelope(`s-${String(i).padStart(2, '0')}`, 'my-agent', BASE + i * 10 * MIN), BASE + i * 10 * MIN);
    // Written at minute 226 but stamped 59 minutes later by a fast sender clock.
    put(makeEnvelope('ahead', 'my-agent', BASE + 285 * MIN), BASE + 226 * MIN);
    const page = (await store.queryInbox('my-agent', { limit: 12 })).map(e => e.message.id);
    expect(page).toContain('ahead');
    expect(page).toEqual(await fullPage({ limit: 12 }));
  });

  it('ranks an unreadable createdAt oldest, as the full read does, and still stops early', async () => {
    fillStore();
    put(makeEnvelope('bad-date', 'my-agent', Number.NaN), BASE + 450 * MIN);
    const readFile = vi.spyOn(fs.promises, 'readFile');
    const bounded = (await store.queryInbox('my-agent', { limit: 10 })).map(e => e.message.id);
    expect(readFile.mock.calls.length).toBeLessThan(120);
    readFile.mockRestore();
    expect(bounded).not.toContain('bad-date');
    expect(bounded).toEqual(await fullPage({ limit: 10 }));
    const all = await store.queryInbox('my-agent');
    expect(all.at(-1)?.message.id).toBe('bad-date');
  });

  it('orders messages with the same createdAt by id, whatever order the files were read in', async () => {
    const t = BASE + 5 * MIN;
    put(makeEnvelope('tie-b', 'my-agent', t), t + 3000);
    put(makeEnvelope('tie-a', 'my-agent', t), t + 1000);
    put(makeEnvelope('tie-c', 'my-agent', t), t + 2000);
    expect((await store.queryInbox('my-agent', { limit: 2 })).map(e => e.message.id)).toEqual(['tie-a', 'tie-b']);
    expect((await store.queryInbox('my-agent')).map(e => e.message.id)).toEqual(['tie-a', 'tie-b', 'tie-c']);
  });

  it.each<MessageFilter>([
    { limit: 50, offset: -5 },
    { limit: -3, offset: 10 },
  ])('reads the whole store for a negative limit or offset (%o), as before', async (filter) => {
    fillStore();
    const readFile = vi.spyOn(fs.promises, 'readFile');
    const page = (await store.queryInbox('my-agent', filter)).map(e => e.message.id);
    expect(readFile.mock.calls.length).toBe(400);
    readFile.mockRestore();
    const all = (await store.queryInbox('my-agent', { ...filter, limit: undefined, offset: undefined }));
    let expected = all;
    if (filter.offset) expected = expected.slice(filter.offset);
    if (filter.limit) expected = expected.slice(0, filter.limit);
    expect(page).toEqual(expected.map(e => e.message.id));
  });

  it('ends where the index ends, says since when it reaches, and passes over a broken line', async () => {
    fillStore();
    const file = path.join(tmpDir, 'index', 'inbox.jsonl');
    fs.writeFileSync(file, ['{"id":"m-3', ...fs.readFileSync(file, 'utf8').split('\n').slice(380)].join('\n'));
    const since = new Date(BASE + 380 * MIN).toISOString();
    expect([await store.indexedSince(), (await store.getStats()).since]).toEqual([since, since]);
    const page = (await store.queryInbox('my-agent', { limit: 50 })).map(e => e.message.id);
    expect([page.length, page[0], page.at(-1)]).toEqual([15, 'm-398', 'm-380']);
  });

  it('opens at most a thousand messages that do not fit, and says how far back it looked', async () => {
    for (let i = 0; i < 1100; i++) put(makeEnvelope(`m-${String(i).padStart(4, '0')}`, 'my-agent', BASE + i * MIN, { read: true }), BASE + i * MIN);
    const readFile = vi.spyOn(fs.promises, 'readFile'), lookedBackTo = vi.fn();
    expect(await store.queryInbox('my-agent', { limit: 10, unread: true, lookedBackTo })).toEqual([]);
    const opened = readFile.mock.calls.length - 1;
    expect(opened).toBeLessThanOrEqual(1000);
    expect(lookedBackTo.mock.calls).toEqual([[new Date(BASE + (1100 - opened) * MIN).toISOString()]]);
  });

  it('a file of the index that cannot be read is an error, not an empty list', async () => {
    fs.mkdirSync(path.join(tmpDir, 'index', 'inbox.jsonl'));
    await expect(store.queryInbox('my-agent', { limit: 10 })).rejects.toThrow('EISDIR');
  });

  it('returns an empty page for an empty or missing store', async () => {
    expect(await store.queryInbox('my-agent', { limit: 10 })).toEqual([]);
    SafeFsExecutor.safeRmSync(path.join(tmpDir, 'store'), { recursive: true, force: true, operation: 'tests/unit/message-store-bounded-inbox.test.ts' });
    expect(await store.queryInbox('my-agent', { limit: 10 })).toEqual([]);
  });

  it('uses newest-first bounded reads for outbox pages and honors offset', async () => {
    for (let i = 0; i < 5; i++) {
      const t = BASE + i * MIN;
      put(makeEnvelope(`out-${i}`, 'receiver', t, { fromAgent: 'my-agent' }), t + 500);
    }
    // Folder order is deliberately unrelated to message age.
    const newest = (await store.queryOutbox('my-agent', { limit: 2 })).map(e => e.message.id);
    expect(newest).toEqual(['out-4', 'out-3']);
    expect((await store.queryOutbox('my-agent', { limit: 2, offset: 2 })).map(e => e.message.id))
      .toEqual(['out-2', 'out-1']);
  });

  it('finds an old unread message behind newer read messages', async () => {
    for (let i = 0; i < 205; i++) {
      const t = BASE + i * MIN;
      put(makeEnvelope(`read-${i}`, 'my-agent', t, { read: true }), t + 500);
    }
    put(makeEnvelope('old-unread', 'my-agent', BASE - MIN, { read: false }), BASE - MIN + 500);
    const page = await store.queryInbox('my-agent', { limit: 1, unread: true });
    expect(page.map(e => e.message.id)).toEqual(['old-unread']);
  });

  it('keeps unlimited inner inbox queries complete', async () => {
    fillStore();
    expect((await store.queryInbox('my-agent')).length).toBe(300);
  });
});
