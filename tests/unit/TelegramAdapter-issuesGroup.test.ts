/**
 * Issues group ("<agent> Bugs"): topics in a second forum chat get internal ids in a
 * disjoint range and are translated only at the Telegram edge.
 * Spec: docs/specs/telegram-issues-group.md
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ISSUES_TOPIC_OFFSET } from '../../src/messaging/telegramTopicSpace.js';

const MAIN = '-100123456';
const ISSUES = '-100999888';

function okFetch(result: unknown = { message_id: 1 }) {
  return vi.fn().mockImplementation(async (url: string) => ({
    ok: true,
    json: async () => ({ ok: true, result: url.includes('getUpdates') ? [] : result }),
  }));
}

function bodies(mock: ReturnType<typeof vi.fn>, method: string): Array<Record<string, unknown>> {
  return mock.mock.calls
    .filter(([url]) => String(url).endsWith(`/${method}`))
    .map(([, opts]) => JSON.parse((opts as { body: string }).body));
}

describe('TelegramAdapter — issues group', () => {
  let tmpDir: string;
  let adapter: TelegramAdapter;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-issues-'));
    adapter = new TelegramAdapter({ token: 'test-token-123', chatId: MAIN, issuesChatId: ISSUES, pollIntervalMs: 100 }, tmpDir);
  });

  afterEach(async () => {
    await adapter.stop();
    vi.unstubAllGlobals();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter-issuesGroup.test.ts' });
  });

  it('marks exact-forum ingress as reader evidence without marking the same sender’s direct message', async () => {
    const received: unknown[] = [];
    adapter.onTopicMessage = async message => { received.push(message.metadata?.verifiedTelegramForumChatId); };
    const internal = adapter as unknown as { processUpdate(update: unknown): Promise<void> };
    for (const [i, chat] of [
      { id: Number(MAIN), type: 'supergroup' },
      { id: 9, type: 'private' },
    ].entries()) {
      await internal.processUpdate({ update_id: i + 100, message: {
        message_id: i + 100, from: { id: 9, first_name: 'Reader', is_bot: false },
        chat, text: 'Group privacy fixture', date: Math.floor(Date.now() / 1_000),
      } });
    }
    expect(received).toEqual([Number(MAIN), undefined]);
  });

  it('asks for all administrator bots and deducts only its own verified bots in the exact forum', async () => {
    const ownAdapter = new TelegramAdapter({
      token: '41:fixture-token', chatId: MAIN, issuesChatId: ISSUES, privacyBotIds: () => ['42'],
    }, tmpDir);
    const request = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => ({ ok: true, result: url.endsWith('/getChatMemberCount') ? 5 : [
        { user: { id: 41, is_bot: true } }, { user: { id: 41, is_bot: true } },
        { user: { id: 42, is_bot: true } }, { user: { id: 43, is_bot: true } },
        { user: { id: 8, is_bot: false } },
      ] }),
    }));
    vi.stubGlobal('fetch', request);
    try {
      expect(await ownAdapter.memoryGroupReaderCount(ISSUES_TOPIC_OFFSET + 7)).toBe(3);
      expect(bodies(request, 'getChatAdministrators')).toEqual([{ chat_id: ISSUES, return_bots: true }]);
      expect(bodies(request, 'getChatMemberCount')).toEqual([{ chat_id: ISSUES }]);
    } finally {
      await ownAdapter.stop();
    }
  });

  it('subtracts the serving bot when Telegram verifies its non-admin membership', async () => {
    const adapterWithBotId = new TelegramAdapter({ token: '41:fixture-token', chatId: MAIN }, tmpDir);
    const results = new Map<string, unknown>([
      ['getChatMemberCount', 2],
      ['getChatAdministrators', [{ user: { id: 8, is_bot: false } }]],
      ['getChatMember', { status: 'member', user: { id: 41, is_bot: true } }],
    ]);
    const request = vi.fn().mockImplementation(async (url: string) => ({
      ok: true, json: async () => ({ ok: true, result: results.get(url.split('/').at(-1) ?? '') }),
    }));
    vi.stubGlobal('fetch', request);
    try {
      expect(await adapterWithBotId.memoryGroupReaderCount(7)).toBe(1);
      expect(bodies(request, 'getChatMember')).toEqual([{ chat_id: MAIN, user_id: 41 }]);
      results.set('getChatMember', { status: 'left', user: { id: 41, is_bot: true } });
      expect(await adapterWithBotId.memoryGroupReaderCount(7)).toBe(2);
    } finally {
      await adapterWithBotId.stop();
    }
  });

  it('rejects a non-numeric issuesChatId', () => {
    expect(() => new TelegramAdapter({ token: 't', chatId: MAIN, issuesChatId: 'echo-bugs' }, tmpDir)).toThrow(/issuesChatId/);
  });

  it('creates an issue topic in the issues chat and returns an offset id', async () => {
    const f = okFetch({ message_thread_id: 7, name: 'Bug: X' });
    vi.stubGlobal('fetch', f);
    const t = await adapter.createForumTopic('Bug: X', undefined, { origin: 'user', space: 'issues' });
    expect(t.topicId).toBe(ISSUES_TOPIC_OFFSET + 7);
    expect(bodies(f, 'createForumTopic')[0].chat_id).toBe(ISSUES);
  });

  it('creates a normal topic in the main chat by default', async () => {
    const f = okFetch({ message_thread_id: 7, name: 'Chat' });
    vi.stubGlobal('fetch', f);
    const t = await adapter.createForumTopic('Chat', undefined, { origin: 'user' });
    expect(t.topicId).toBe(7);
    expect(bodies(f, 'createForumTopic')[0].chat_id).toBe(MAIN);
  });

  it('findOrCreate only reuses a name inside the same group', async () => {
    const f = okFetch({ message_thread_id: 7, name: 'Same' });
    vi.stubGlobal('fetch', f);
    await adapter.createForumTopic('Same', undefined, { origin: 'user' }); // main topic 7
    const issue = await adapter.findOrCreateForumTopic('Same', undefined, { origin: 'user', space: 'issues' });
    expect(issue.reused).toBe(false);
    expect(issue.topicId).toBe(ISSUES_TOPIC_OFFSET + 7);
    const again = await adapter.findOrCreateForumTopic('Same', undefined, { origin: 'user', space: 'issues' });
    expect(again.reused).toBe(true);
    expect(again.topicId).toBe(ISSUES_TOPIC_OFFSET + 7);
  });

  it('sends to an issues topic in the issues chat with the real thread id', async () => {
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    await adapter.send({ userId: 'u', content: 'hello bugs', channel: { type: 'telegram', identifier: String(ISSUES_TOPIC_OFFSET + 7) } });
    const b = bodies(f, 'sendMessage')[0];
    expect(b.chat_id).toBe(ISSUES);
    expect(b.message_thread_id).toBe(7);
  });

  it('leaves main-group sends unchanged', async () => {
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    await adapter.send({ userId: 'u', content: 'hi', channel: { type: 'telegram', identifier: '42' } });
    const b = bodies(f, 'sendMessage')[0];
    expect(b.chat_id).toBe(MAIN);
    expect(b.message_thread_id).toBe(42);
  });

  it('gives an inbound issues-group message its internal topic id', async () => {
    const received: Array<{ channel: { identifier: string } }> = [];
    adapter.onMessage(async (m) => { received.push(m as never); });
    let polled = 0;
    const f = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('getUpdates') && ++polled === 1) {
        return { ok: true, json: async () => ({ ok: true, result: [{
          update_id: 1,
          message: { message_id: 5, from: { id: 12345, first_name: 'J' }, chat: { id: Number(ISSUES) },
            message_thread_id: 7, text: 'bug report', date: Math.floor(Date.now() / 1000) },
        }] }) };
      }
      return { ok: true, json: async () => ({ ok: true, result: [] }) };
    });
    vi.stubGlobal('fetch', f);
    vi.spyOn(adapter, 'ensureLifelineTopic').mockResolvedValue(null);
    await adapter.start();
    await new Promise(r => setTimeout(r, 300));
    await adapter.stop();
    expect(received).toHaveLength(1);
    expect(received[0].channel.identifier).toBe(String(ISSUES_TOPIC_OFFSET + 7));
  });

  it('without an issues chat, refuses to send an issues-range id to the main group', async () => {
    const plain = new TelegramAdapter({ token: 'test-token-123', chatId: MAIN }, tmpDir);
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    await expect(plain.send({ userId: 'u', content: 'x', channel: { type: 'telegram', identifier: String(ISSUES_TOPIC_OFFSET + 7) } }))
      .rejects.toThrow(/issues-chat-not-configured/);
    expect(bodies(f, 'sendMessage')).toHaveLength(0);
    await plain.stop();
  });
});
