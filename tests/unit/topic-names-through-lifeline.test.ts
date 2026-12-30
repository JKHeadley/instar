/**
 * Topic names reach the server on agents whose lifeline owns polling
 * (2026-11-02): topics the operator created in Telegram showed as
 * "Conversation name unavailable" because the lifeline dropped the
 * text-less topic-created service message and never passed the name on.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { INVITE_PREFIX } from '../../src/threadline/PairingInvite.js';

describe('TelegramAdapter.captureTopicName', () => {
  let dir: string; let adapter: TelegramAdapter;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-')); adapter = new TelegramAdapter({ token: 't', chatId: '-100123' } as never, dir, { suppressLifelineAutoCreate: true }); });
  afterEach(async () => { await adapter.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'topic-names test cleanup' }); });

  it('names an unnamed topic; a creation name never overwrites a known one; a rename does and fires the handler', () => {
    const renamed = vi.fn();
    adapter.setTopicRenamedHandler(renamed);
    adapter.captureTopicName(135187, 'Max credits', false);
    expect(adapter.getTopicName(135187)).toBe('Max credits');
    adapter.captureTopicName(135187, 'Some older name', false);
    expect(adapter.getTopicName(135187)).toBe('Max credits');
    expect(renamed).not.toHaveBeenCalled();
    adapter.captureTopicName(135187, 'Claude credits', true);
    expect(adapter.getTopicName(135187)).toBe('Claude credits');
    expect(renamed).toHaveBeenCalledWith(135187, 'Claude credits');
  });
  it('learns an unknown name from a message it sent into the topic (rebuilt machine, 2026-11-20)', () => {
    const learn = (r: unknown) => (adapter as unknown as { learnTopicNameFromSent(r: unknown): void }).learnTopicNameFromSent(r);
    const sent = (thread: number, name: unknown, extra: Record<string, unknown> = {}) => ({ message_id: 1, chat: { id: -100123 }, message_thread_id: thread, is_topic_message: true,
      reply_to_message: { message_id: thread, forum_topic_created: { name } }, ...extra });
    learn(sent(127504, 'Instar dashboard makeover'));
    expect(adapter.getTopicName(127504)).toBe('Instar dashboard makeover');
    // A known name (perhaps renamed since creation) is never replaced by the creation name.
    adapter.captureTopicName(128732, 'Feature maturation', true);
    learn(sent(128732, 'Old creation name'));
    expect(adapter.getTopicName(128732)).toBe('Feature maturation');
    // Not a topic message, no name, or no answer: nothing is learned and nothing throws.
    learn(sent(9210, 'x', { is_topic_message: false }));
    learn(sent(9211, 42));
    learn(null); learn('nope');
    expect(adapter.getTopicName(9210)).toBeNull();
    expect(adapter.getTopicName(9211)).toBeNull();
  });
  it('every successful sendMessage answer is read for the name (wiring)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/messaging/TelegramAdapter.ts'), 'utf8');
    expect(src).toMatch(/if \(method === 'sendMessage'\) this\.learnTopicNameFromSent\(data\.result\);\s*return data\.result;/);
  });
  it('ignores an empty name and clamps a long one', () => {
    adapter.captureTopicName(5, '   ', false);
    expect(adapter.getTopicName(5)).toBeNull();
    adapter.captureTopicName(6, 'x'.repeat(500), false);
    expect(adapter.getTopicName(6)?.length).toBe(128);
  });
});

describe('a topic a person makes in Telegram itself', () => {
  type Proc = { processUpdate(u: unknown): Promise<void> };
  let dir: string; let adapter: TelegramAdapter; let order: string[];
  const chat = { id: -100123 }; const from = { id: 4242, first_name: 'Ada' };
  const feed = (message: Record<string, unknown>) => (adapter as unknown as Proc).processUpdate({ update_id: order.length + 1, message: { message_id: 700, from, chat, date: 1, message_thread_id: 700, ...message } });
  beforeEach(() => {
    order = [];
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-made-'));
    adapter = new TelegramAdapter({ token: '', chatId: '-100123', authorizedUserIds: [4242] } as never, dir, { suppressLifelineAutoCreate: true });
    adapter.onTopicCreatedByPerson = async (id) => { await Promise.resolve(); await Promise.resolve(); order.push(`settings ${id}`); return true; };
    adapter.onMessage(async (m) => { order.push(`message ${m.content}`); });
  });
  afterEach(async () => { await adapter.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'topic-names made-topic cleanup' }); });

  it('gets its start settings before the next update is handled', async () => {
    await feed({ forum_topic_created: { name: 'Garden' } });
    expect(order).toEqual(['settings 700']);
    await feed({ message_id: 701, text: 'hello', reply_to_message: { message_id: 700, forum_topic_created: { name: 'Garden' } } });
    expect(order).toEqual(['settings 700', 'message hello']);
  });
  it('a rename, a stranger and a message quoting a creation set nothing', async () => {
    await feed({ forum_topic_edited: { name: 'Garden 2' } });
    await feed({ from: { id: 9, first_name: 'X' }, forum_topic_created: { name: 'Other' } });
    await feed({ message_id: 702, text: 'hi', reply_to_message: { message_id: 700, forum_topic_created: { name: 'Garden' } } });
    expect(order).toEqual(['message hi']);
  });
});

describe('the lifeline passes topic names on', () => {
  let dir: string; let savedHome: string | undefined; let fetchSpy: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-tn-'));
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({
      agentName: 'test', port: 4999, authToken: 'tok', stateDir: path.join(dir, '.instar', 'state'),
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:test-token', chatId: '-100123' } }],
    }));
    const cliDir = path.join(dir, 'home', '.claude', 'local');
    fs.mkdirSync(cliDir, { recursive: true });
    fs.writeFileSync(path.join(cliDir, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    savedHome = process.env['HOME']; process.env['HOME'] = path.join(dir, 'home');
    fetchSpy = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (savedHome === undefined) delete process.env['HOME']; else process.env['HOME'] = savedHome;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'topic-names lifeline test cleanup' });
  });
  async function lifeline() {
    const { _resetFrameworkBinaryCache } = await import('../../src/core/Config.js');
    _resetFrameworkBinaryCache();
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const ll = new TelegramLifeline(dir) as unknown as { processUpdate(u: unknown): Promise<void>; supervisor: { healthy: boolean } };
    Object.defineProperty(ll.supervisor, 'healthy', { get: () => true, configurable: true });
    return ll;
  }
  const forwards = () => fetchSpy.mock.calls
    .filter((c) => String(c[0]).includes('/internal/telegram-forward'))
    .map((c) => JSON.parse((c[1] as { body: string }).body));

  it('keeps anonymous posts out of forwarding, with a quiet pin and one reply in the same topic', async () => {
    const ll = await lifeline();
    const notice = vi.fn(async () => {});
    Object.assign(ll, { sendFixedNotice: notice });
    const chat = { id: -100123, type: 'supergroup' };
    const message = { from: { id: 1087968824, first_name: 'Group' }, chat, date: 1, message_thread_id: 77 };
    await ll.processUpdate({ update_id: 1, message: { ...message, message_id: 1, pinned_message: { message_id: 12 } } });
    await ll.processUpdate({ update_id: 4, message: { ...message, message_id: 4, forum_topic_created: { name: 'News' } } });
    expect(notice).not.toHaveBeenCalled();
    await ll.processUpdate({ update_id: 2, message: { ...message, message_id: 2, text: 'Hello' } });
    await ll.processUpdate({ update_id: 3, message: { ...message, message_id: 3, from: { id: 42 }, sender_chat: chat, text: 'Hello' } });
    expect(forwards()).toEqual([
      expect.objectContaining({ topicId: 77, pinOnly: true, pinnedMessageId: 12 }),
      expect.objectContaining({ topicId: 77, nameOnly: true, topicName: 'News' }),
    ]);
    expect(notice).toHaveBeenCalledTimes(1);
    expect(notice).toHaveBeenCalledWith(77, 'Telegram shows me the group name instead of yours. To talk to me here, send the message again as yourself.');
  });

  it('a topic-created service message (no text) is forwarded as a name-only update', async () => {
    const ll = await lifeline();
    await ll.processUpdate({ update_id: 1, message: { message_id: 135187, from: { id: 1, first_name: 'J' }, chat: { id: -100123 }, date: 1, message_thread_id: 135187, forum_topic_created: { name: 'Max credits' } } });
    expect(forwards()).toEqual([expect.objectContaining({ topicId: 135187, text: '', topicName: 'Max credits', topicRenamed: false, nameOnly: true })]);
  });
  it('says who made a topic, and says it for nothing else', async () => {
    const ll = await lifeline();
    const base = { from: { id: 4242, first_name: 'Ada' }, chat: { id: -100123 }, date: 1, message_thread_id: 700 };
    await ll.processUpdate({ update_id: 1, message: { ...base, message_id: 700, forum_topic_created: { name: 'Garden' } } });
    await ll.processUpdate({ update_id: 2, message: { ...base, message_id: 701, forum_topic_edited: { name: 'Garden 2' } } });
    await ll.processUpdate({ update_id: 3, message: { ...base, message_id: 702, text: 'hi', reply_to_message: { message_id: 700, forum_topic_created: { name: 'Garden' } } } });
    expect(forwards().map((f) => f.createdByUserId)).toEqual([4242, undefined, undefined]);
  });
  it("forwards a quote when the person replies to the agent's own message", async () => {
    const ll = await lifeline();
    await ll.processUpdate({ update_id: 3, message: {
      message_id: 10, from: { id: 1, first_name: 'J' }, chat: { id: -100123 }, date: 1,
      message_thread_id: 135187, text: 'yes',
      reply_to_message: { message_id: 7, from: { id: 123, is_bot: true }, text: 'Earlier agent answer' },
    } });
    expect(forwards()[0]).toMatchObject({ replyToMessageId: 7, replyToText: 'Earlier agent answer' });
  });

  it("does not forward a quote from another person's message", async () => {
    const ll = await lifeline();
    await ll.processUpdate({ update_id: 4, message: {
      message_id: 11, from: { id: 1, first_name: 'J' }, chat: { id: -100123 }, date: 1,
      message_thread_id: 135187, text: 'yes',
      reply_to_message: { message_id: 8, from: { id: 2, is_bot: false }, text: 'Someone else' },
    } });
    expect(forwards()[0]).toMatchObject({ replyToMessageId: 8 });
    expect(forwards()[0].replyToText).toBeUndefined();
  });

  it('does not forward reply metadata when there is no reply', async () => {
    const ll = await lifeline();
    await ll.processUpdate({ update_id: 5, message: {
      message_id: 12, from: { id: 1, first_name: 'J' }, chat: { id: -100123 }, date: 1,
      message_thread_id: 135187, text: 'hello',
    } });
    expect(forwards()[0].replyToMessageId).toBeUndefined();
    expect(forwards()[0].replyToText).toBeUndefined();
  });

  it('a rename is forwarded as a rename', async () => {
    const ll = await lifeline();
    await ll.processUpdate({ update_id: 2, message: { message_id: 9, from: { id: 1, first_name: 'J' }, chat: { id: -100123 }, date: 1, message_thread_id: 135187, forum_topic_edited: { name: 'Claude credits' } } });
    expect(forwards()[0]).toMatchObject({ topicName: 'Claude credits', topicRenamed: true, nameOnly: true });
  });

  // While the server restarts, what the reader takes in waits on disk (lifeline-queue.json).
  type Reader = { processUpdate(u: unknown): Promise<void>; replayQueue(): Promise<void>; supervisor: { healthy: boolean } };
  let up = true;
  /** The real reader on the same home: a second call is what a restart of the reader leaves. */
  async function reader(notices: string[] = []): Promise<Reader> {
    const ll = await lifeline() as unknown as Reader;
    Object.defineProperty(ll.supervisor, 'healthy', { get: () => up, configurable: true });
    Object.assign(ll, { sendFixedNotice: async (_topic: number, text: string) => { notices.push(text); } });
    return ll;
  }
  const person = { from: { id: 4242, first_name: 'Ada' }, chat: { id: -100123 }, date: Math.floor(Date.now() / 1000), message_thread_id: 700 };
  const made = { update_id: 1, message: { ...person, message_id: 700, forum_topic_created: { name: 'Garden' } } };
  const hello = { update_id: 2, message: { ...person, message_id: 701, text: 'hello' } };
  const yes = { update_id: 3, message: { ...person, message_id: 702, text: 'yes', reply_to_message: { message_id: 7, from: { id: 123, is_bot: true }, text: 'Shall I water the garden?' } } };

  it('a yes given while the server is away still names its question, after two restarts and only once', async () => {
    up = false;
    await (await reader()).processUpdate(yes);
    await reader();
    const again = await reader();
    expect(forwards()).toEqual([]);
    up = true;
    await again.replayQueue();
    await again.replayQueue();
    expect(forwards()).toEqual([expect.objectContaining({ topicId: 700, text: 'yes', messageId: 702, fromUserId: 4242, replyToMessageId: 7, replyToText: 'Shall I water the garden?' })]);
  });

  it('a topic made while the server is away is announced with its maker before its first message, once', async () => {
    const notices: string[] = [];
    up = false;
    const first = await reader(notices);
    await first.processUpdate(made);
    await first.processUpdate(hello);
    expect(notices.join(' ')).not.toContain('2 message');
    up = true;
    const again = await reader();
    await again.replayQueue();
    await again.replayQueue();
    expect(forwards()).toEqual([
      expect.objectContaining({ topicId: 700, nameOnly: true, topicName: 'Garden', createdByUserId: 4242 }),
      expect.objectContaining({ topicId: 700, text: 'hello', messageId: 701 }),
    ]);
  });

  it('a notice the starting server could not take goes ahead of the next message of its topic; an older server is asked once', async () => {
    up = true;
    const ll = await reader();
    const answer = (status: number) => async () => new Response(JSON.stringify({ ok: status === 200 }), { status, headers: { 'Content-Type': 'application/json' } });
    fetchSpy.mockImplementation(answer(503));
    await ll.processUpdate(made);
    fetchSpy.mockClear();
    fetchSpy.mockImplementation(answer(200));
    await ll.processUpdate(hello);
    expect(forwards().map((f) => f.createdByUserId ?? f.text)).toEqual([4242, 'hello']);

    fetchSpy.mockClear();
    fetchSpy.mockImplementation(answer(400));
    await ll.processUpdate({ update_id: 4, message: { ...made.message, message_id: 800, message_thread_id: 800 } });
    await ll.replayQueue();
    expect(forwards()).toHaveLength(1);
  });

  it('an entry written before this change is delivered without a reply number', async () => {
    fs.mkdirSync(path.join(dir, '.instar', 'state'), { recursive: true });
    const old = JSON.stringify([{ id: 'tg-9', topicId: 700, text: 'hello', fromUserId: 4242, fromFirstName: 'Ada', timestamp: new Date().toISOString() }]);
    for (const home of [path.join(dir, '.instar'), path.join(dir, '.instar', 'state')]) fs.writeFileSync(path.join(home, 'lifeline-queue.json'), old);
    up = true;
    await (await reader()).replayQueue();
    expect(forwards()).toHaveLength(1);
    expect(forwards()[0]).toMatchObject({ text: 'hello', messageId: 9 });
    expect(forwards()[0].replyToMessageId).toBeUndefined();
  });

  it('a waiting notice is no stuck message: only a message counts for the reader restarting itself', async () => {
    up = false;
    const ll = await reader();
    const oldest = () => (ll as unknown as { oldestQueueItemEnqueuedAt(): number | undefined }).oldestQueueItemEnqueuedAt();
    const date = Math.floor(Date.now() / 1000) - 11 * 60;
    await ll.processUpdate({ ...made, message: { ...made.message, date } });
    expect(oldest()).toBeUndefined();
    await ll.processUpdate({ ...hello, message: { ...hello.message, date } });
    expect(oldest()).toBe(date * 1000);
  });

  it('a plain message in an issues-group topic waits without an answer number, and an invite in our quoted message never reaches the disk', async () => {
    up = false;
    const ll = await reader();
    Object.assign((ll as unknown as { config: object }).config, { issuesChatId: '-100999' }); // there the topic's number is not the number of its creation
    await ll.processUpdate({ ...hello, message: { ...hello.message, chat: { id: -100999 }, message_thread_id: 55, reply_to_message: { message_id: 55, forum_topic_created: { name: 'Garden' } } } });
    await ll.processUpdate({ ...yes, message: { ...yes.message, reply_to_message: { ...yes.message.reply_to_message, text: `Pass this on: ${INVITE_PREFIX}invented` } } });
    const waiting = (ll as unknown as { queue: { peek(): Array<Record<string, unknown>> } }).queue.peek();
    expect(waiting.map((m) => m.replyTo)).toEqual([undefined, { messageId: 7 }]);
    up = true;
    await ll.replayQueue();
    expect(forwards().map((f) => (f as { replyToMessageId?: number }).replyToMessageId)).toEqual([undefined, 7]);
  });
});
