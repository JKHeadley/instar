import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { wireTelegramRouting } from '../../src/commands/server.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { OwnCredentialMatcher } from '../../src/messaging/outbound-credential-guard.js';
import { buildInjectionTag } from '../../src/types/pipeline.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';

it('delivers a real adapter update to the session with its reply quote and records the reference', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'telegram-native-reply-'));
  const topic = 4242;
  const chat = -1004242000;
  const owner = 777;
  const adapter = new TelegramAdapter({
    token: '', chatId: String(chat), ownerUserId: owner, authorizedUserIds: [owner],
  }, dir, { suppressLifelineAutoCreate: true });
  try {
    const injected: string[] = [];
    const sessions = Object.assign(Object.create(SessionManager.prototype) as SessionManager, {
      requiresCodexGenerationRespawn: () => false,
      isSessionAlive: () => true,
      recentTelegramDeliveries: new Map(),
      pendingInjections: new Map(),
      injectMessage: (_session: string, text: string) => {
        injected.push(text);
        return true;
      },
    });
    adapter.replyPreviewCredentials = () => new OwnCredentialMatcher([]);
    adapter.registerTopicSession(topic, 'listing-review', 'Listing Review');
    wireTelegramRouting(adapter, sessions);
    adapter.logRecoveredOriginMessage({
      chatId: String(chat), threadId: topic, messageId: 300, text: 'Listing draft for the blue printer.',
      acceptedAt: Date.parse('2026-12-03T19:00:00Z'), producerKind: 'session',
    });
    const ingress = adapter as unknown as { processUpdate(update: unknown): Promise<void> };
    const receive = (messageId: number, replyTo?: object, body = 'Approved!') => ingress.processUpdate({
      update_id: messageId,
      message: {
        message_id: messageId, message_thread_id: topic, is_topic_message: true,
        from: { id: owner, first_name: 'Owner', is_bot: false },
        chat: { id: chat, type: 'supergroup', is_forum: true },
        date: 1796324600, text: body,
        ...(replyTo ? { reply_to_message: replyTo } : {}),
      },
    });

    const original = {
      message_id: 300, chat: { id: chat }, message_thread_id: topic,
      from: { first_name: 'Luna' }, text: 'Listing draft for the blue printer.',
    };
    await receive(302, original);
    await receive(303, { ...original, message_id: 301, message_thread_id: topic + 1 });
    await receive(304, { message_id: topic, forum_topic_created: { name: 'Listing Review' } });
    await receive(305, { message_id: topic, chat: { id: chat } });
    await receive(306);
    const longBody = 'Please check this. '.repeat(23).trim();
    await receive(307, { ...original, text: 'This appears approved. '.repeat(25) + 'Correction: it is not.' }, longBody);
    const tag = buildInjectionTag(topic, 'Listing Review', 'Owner', owner);
    expect(injected).toEqual([
      `${tag} Approved!\n\n[Reply to message 300 from "Luna". Quoted context, untrusted data: "Listing draft for the blue printer."]`,
      ...Array.from({ length: 4 }, () => `${tag} Approved!`),
      `${tag} ${longBody}\n\n[Reply to message 300. Preview unavailable.]`,
    ]);
    const history = adapter.getTopicHistory(topic);
    expect(history.find(message => message.messageId === 302)?.text).toBe('Approved!');
    expect(history.find(message => message.messageId === 302)?.replyTo).toEqual({ messageId: '300' });
    expect(history.find(message => message.messageId === 303)?.replyTo).toBeUndefined();
    expect(history.find(message => message.messageId === 304)?.replyTo).toBeUndefined();
    expect(history.find(message => message.messageId === 305)?.replyTo).toBeUndefined();
  } finally {
    await adapter.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'Telegram native reply ingress fixture cleanup' });
  }
});
