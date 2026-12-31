/**
 * Change B, the Telegram edges: what the adapter sends for a buttoned card, what it hands on for a tap read from its own
 * poll, and what the lifeline forwards. The account path makes every decision; these only carry the platform's facts.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import type { Receipt } from '../../src/core/trustJourney/accountPath.js';

afterEach(() => { vi.unstubAllGlobals(); });

const GROUP = '-100555', ISSUES = '-100777', OFFSET = 10_000_000_000;

function adapter(over: Record<string, unknown> = {}) {
  const a = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
  const calls: Array<{ m: string; p: Record<string, any> }> = [];
  const taps: Array<{ t: Receipt; verified: boolean }> = [];
  Object.assign(a, {
    config: { chatId: GROUP, issuesChatId: ISSUES }, topicSpace: () => ({ mainChatId: GROUP, issuesChatId: ISSUES }),
    apiCall: async (m: string, p: Record<string, unknown>) => { calls.push({ m, p }); return { message_id: 71 }; },
    onTrustAccountPathTap: async (t: Receipt, verified: boolean) => { taps.push({ t, verified }); return 'Approved.'; },
    ...over,
  });
  const poll = (q: unknown) => (a as unknown as { processCallbackQuery(q: unknown): Promise<void> }).processCallbackQuery(q);
  return { a, calls, taps, poll };
}

describe('TelegramAdapter.sendTrustCard', () => {
  const rows = [[{ text: 'Look at the file', url: 'https://example.com/file' }], [{ text: 'Approve', data: 'tj:a:ABC123' }, { text: 'Not now', data: 'tj:n:ABC123' }]];
  const keyboard = [[{ text: 'Look at the file', url: 'https://example.com/file' }], [{ text: 'Approve', callback_data: 'tj:a:ABC123' }, { text: 'Not now', callback_data: 'tj:n:ABC123' }]];
  it('posts plain text with its rows of buttons in the topic and says where it went', async () => {
    const { a, calls } = adapter();
    expect(await a.sendTrustCard(42, 'card', rows)).toEqual({ chatId: GROUP, messageId: 71, topicId: 42 });
    expect(calls[0]).toMatchObject({ m: 'sendMessage', p: { chat_id: GROUP, message_thread_id: 42, _formatMode: 'legacy-passthrough', entities: [{ type: 'bold', offset: 0, length: 4 }], reply_markup: { inline_keyboard: keyboard } } });
    expect(await a.sendTrustCard(OFFSET + 9, 'card', rows)).toMatchObject({ chatId: ISSUES, topicId: OFFSET + 9 });
  });
  it('no topic is the owner\'s private chat, with the same buttons', async () => {
    const { a, calls } = adapter({ config: { chatId: GROUP, ownerUserId: 777 } });
    expect(await a.sendTrustCard(null, 'card', rows)).toEqual({ chatId: '777', messageId: 71 });
    expect(calls[0].p).toMatchObject({ chat_id: 777, entities: [{ type: 'bold', offset: 0, length: 4 }], reply_markup: { inline_keyboard: keyboard } });
  });
  it('a refused send answers null, never a card that is not there', async () => {
    const bad = adapter({ apiCall: async () => { throw new Error('Forbidden'); } });
    expect(await bad.a.sendTrustCard(42, 'card', rows)).toBeNull();
    expect(await bad.a.editTrustCard(GROUP, 71, 'No longer needed.')).toBe(false);
  });
  it('an answered card is replaced in its place and loses its buttons', async () => {
    const { a, calls } = adapter();
    expect(await a.editTrustCard(GROUP, 71, 'No longer needed.')).toBe(true);
    expect(calls[0]).toMatchObject({ m: 'editMessageText', p: { chat_id: GROUP, message_id: 71, text: 'No longer needed.' } });
    expect(calls[0].p.reply_markup).toBeUndefined();
    await a.editTrustCard(GROUP, 71, 'card', rows);
    expect(calls[1].p).toMatchObject({ message_id: 71, entities: [{ type: 'bold', offset: 0, length: 4 }], reply_markup: { inline_keyboard: keyboard } });
  });
  it('the owner reads alone only when Telegram says so: one reader, and that one is the owner', async () => {
    const alone = (readers: number | null, creator: number | false | null) => adapter({ config: { chatId: GROUP, ownerUserId: 777 }, memoryPlaceKeyForTopic: () => 'telegram:group', memoryGroupReaderCount: async () => readers, memoryForumOwnerId: async () => creator }).a.ownerAloneReads(42);
    expect(await alone(1, 777)).toBe(true);
    expect(await Promise.all([alone(2, 777), alone(null, 777), alone(1, false), alone(1, null)])).toEqual([false, false, false, false]);
  });
});

describe('a tap read from the adapter\'s own poll', () => {
  const query = (over: Record<string, unknown> = {}, message: Record<string, unknown> = {}) => ({ id: 'q9', from: { id: 777, first_name: 'J' }, data: 'tj:a:ABC123',
    message: { message_id: 71, chat: { id: Number(GROUP), type: 'supergroup' }, message_thread_id: 42, ...message }, ...over });
  it('hands on every fact as verified and answers with the account path\'s words', async () => {
    const { taps, calls, poll } = adapter();
    await poll(query());
    expect(taps).toHaveLength(1);
    expect(taps[0].verified).toBe(true);
    expect(taps[0].t).toMatchObject({ kind: 'tap', senderId: '777', chatId: GROUP, chatType: 'supergroup', topicId: '42', messageId: '71', text: 'tj:a:ABC123', uniqueKey: 'tg-callback:q9' });
    expect(calls).toEqual([{ m: 'answerCallbackQuery', p: { callback_query_id: 'q9', text: 'Approved.', show_alert: false } }]);
  });
  it('maps the general topic and the issues group to the same ids the card was recorded with', async () => {
    const { taps, poll } = adapter();
    await poll(query({}, { message_thread_id: undefined }));
    await poll(query({}, { chat: { id: Number(ISSUES), type: 'supergroup' }, message_thread_id: 9 }));
    expect(taps.map((x) => x.t.topicId)).toEqual(['1', String(OFFSET + 9)]);
  });
  it('a bot sender is handed on as one', async () => {
    const { taps, poll } = adapter();
    await poll(query({ from: { id: 777, first_name: 'J', is_bot: true } }));
    expect(taps[0].t.senderIsBot).toBe(true);
  });
  it('with no account path wired, says nothing was approved', async () => {
    const { calls, poll } = adapter({ onTrustAccountPathTap: null });
    await poll(query());
    expect(calls[0].p.text).toContain('nothing was approved');
  });
});

describe('the lifeline forward', () => {
  it('carries the chat type and the topic beside the sender, chat and message', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => { bodies.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null } }; });
    const l = Object.create(TelegramLifeline.prototype);
    Object.assign(l, { supervisor: { healthy: true }, projectConfig: { port: 1, authToken: '' }, addIngressSecretHeader: () => {}, observeStaleSecretHint: () => {}, apiCall: async () => ({}) });
    await l.forwardCallbackQuery({ id: 'q9', from: { id: 777, first_name: 'J', is_bot: false }, data: 'tj:a:ABC123', message: { message_id: 71, chat: { id: -100555, type: 'supergroup' }, message_thread_id: 42 } });
    expect(bodies).toEqual([{ callbackQueryId: 'q9', data: 'tj:a:ABC123', fromUserId: 777, messageId: 71, chatId: -100555, fromIsBot: false, chatType: 'supergroup', topicId: 42, card: {} }]);
  });
});
