import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { INVITE_PREFIX } from '../../src/threadline/PairingInvite.js';
import { wireTelegramRouting } from '../../src/commands/server.js';
import { TopicOperatorStore } from '../../src/users/TopicOperatorStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManager } from '../../src/core/SessionManager.js';

const shared = 1087968824;
const chat = { id: -100123, type: 'supergroup' };
const named = { id: 4242, first_name: 'Alex' };
const explanation = 'Telegram shows me the group name instead of yours. To talk to me here, send the message again as yourself.';
let dir: string;
let adapter: TelegramAdapter;

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anonymous-admin-')); });
afterEach(async () => {
  vi.restoreAllMocks();
  await adapter?.stop();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/telegram-anonymous-admin.test.ts' });
});

function setup(authorizedUserIds?: number[]) {
  adapter = new TelegramAdapter({ token: '', chatId: String(chat.id), issuesChatId: '-100124', authorizedUserIds }, dir, { suppressLifelineAutoCreate: true });
  const send = vi.spyOn(adapter, 'sendToTopic').mockResolvedValue(undefined as never);
  const received = vi.fn();
  adapter.onTopicMessage = received;
  let id = 0;
  const post = (fields: Record<string, unknown> = {}) =>
    (adapter as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
      update_id: ++id, message: { message_id: id, chat, message_thread_id: 77, date: 1,
        from: { id: shared, is_bot: true, first_name: 'Group' }, text: 'Hello', ...fields },
    });
  return { send, received, post };
}

describe('anonymous Telegram group posts', () => {
  it.each(['admin-only', 'open', 'invite-only'])('never registers the shared id under %s', async policy => {
    const { post, send, received } = setup([named.id]);
    adapter.onGetRegistrationPolicy = () => ({ policy });
    const join = adapter.onNotifyAdminJoinRequest = vi.fn(async () => {});
    const start = adapter.onStartMiniOnboarding = vi.fn(async () => {});
    const validate = adapter.onValidateInviteCode = vi.fn(async () => ({ valid: true }));
    await post({ text: 'invite-code' });
    expect(send).toHaveBeenCalledWith(77, explanation);
    for (const fn of [join, start, validate, received]) expect(fn).not.toHaveBeenCalled();
  });

  it('blocks pairing and commands even when listed, with one explanation per group and topic per minute', async () => {
    const { post, send, received } = setup([shared, named.id]);
    const invite = vi.fn(async () => {});
    adapter.setPairingHandler({ onForwardedInvite: invite, onCallback: async () => false });
    const command = vi.spyOn(adapter, 'handleCommand').mockResolvedValue(true);
    const now = vi.spyOn(Date, 'now').mockReturnValue(100000);
    await post({ text: INVITE_PREFIX + 'abc' });
    await post({ text: '/status' });
    await post({ message_thread_id: 78, from: named, sender_chat: chat });
    await post({ chat: { ...chat, id: -100124 } });
    await post({ chat: { ...chat, id: -999 } });
    now.mockReturnValue(160000);
    await post();
    expect(send.mock.calls.map(c => c[0])).toEqual([77, 78, 10000000077, 77]);
    for (const fn of [invite, command, received]) expect(fn).not.toHaveBeenCalled();
  });

  it('does not ask an unlisted administrator to register for creating or renaming a topic', async () => {
    const { post, send, received } = setup([named.id]);
    adapter.onGetRegistrationPolicy = () => ({ policy: 'admin-only' });
    const join = adapter.onNotifyAdminJoinRequest = vi.fn(async () => {});
    await post({ text: undefined, forum_topic_created: { name: 'News' } });
    await post({ text: undefined, forum_topic_edited: { name: 'Updates' } });
    for (const fn of [join, send, received]) expect(fn).not.toHaveBeenCalled();
  });

  it('keeps service updates quiet and leaves other bots and channel posts alone', async () => {
    const { post, send, received } = setup();
    const pin = adapter.onTopicMessagePinned = vi.fn();
    await post({ text: undefined, pinned_message: { message_id: 5 } });
    await post({ text: undefined, forum_topic_created: { name: 'News' } });
    expect(pin).toHaveBeenCalledWith(expect.objectContaining({ topicId: 77, messageId: 5 }));
    expect(adapter.getTopicName(77)).toBe('News');
    expect(send).not.toHaveBeenCalled();
    await post({ from: { ...named, is_bot: true } });
    await post({ sender_chat: { id: -333, type: 'channel' }, from: named });
    expect(received).toHaveBeenCalledTimes(2);
  });

  it('in an open group only a named person reaches the session and binds the topic operator', async () => {
    const { post, send } = setup();
    const store = new TopicOperatorStore(dir);
    const inject = vi.fn(() => true);
    vi.spyOn(adapter, 'getSessionForTopic').mockReturnValue('session');
    vi.spyOn(adapter, 'trackMessageInjection').mockImplementation(() => {});
    wireTelegramRouting(adapter, { isSessionAlive: () => true, requiresCodexGenerationRespawn: () => false,
      injectTelegramMessage: inject } as unknown as SessionManager, undefined, undefined, undefined, undefined, undefined, () => store);
    await post();
    expect(send).toHaveBeenCalledWith(77, explanation);
    expect(store.getOperator(77)).toBeNull();
    await post({ from: named });
    expect(store.getOperator(77)?.uid).toBe(String(named.id));
    await post({ sender_chat: chat });
    expect(store.getOperator(77)?.uid).toBe(String(named.id));
    expect(inject).toHaveBeenCalledTimes(1);
  });
});
