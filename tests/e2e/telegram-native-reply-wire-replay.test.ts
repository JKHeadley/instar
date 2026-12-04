import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { _resetFrameworkBinaryCache } from '../../src/core/Config.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { OwnCredentialMatcher } from '../../src/messaging/outbound-credential-guard.js';

// Telegram Bot API Message schema. The two message IDs are the native reply
// pair in the signed profile-confirmation-batch-live report. Other values are
// fixtures. This replays the sender step without using Telegram or a bot token.
const fixture = new URL('../fixtures/telegram/native-reply-schema-replay.json', import.meta.url);

it('replays the native reply shape through polling and the durable Lifeline forward', async () => {
  const source = JSON.parse(fs.readFileSync(fixture, 'utf8'));
  const message = source.message;
  const chat = -1004242000;
  const topic = 4242;
  const expected = { messageId: '358', preview: { author: 'Fixture Author', text: 'Fixture original message.' } };
  expect(message).toMatchObject({
    chat: { id: chat }, message_thread_id: topic, text: 'Fixture reply.',
    reply_to_message: { message_id: 358, chat: { id: chat }, text: expected.preview.text },
  });

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'telegram-reply-wire-'));
  const state = path.join(root, '.instar', 'state');
  fs.mkdirSync(state, { recursive: true });
  fs.writeFileSync(path.join(root, '.instar', 'config.json'), JSON.stringify({
    agentName: 'fixture', port: 4999, authToken: 'fixture-local-auth', stateDir: state,
    messaging: [{ type: 'telegram', enabled: true, config: { token: '', chatId: String(chat) } }],
  }));
  const localHome = path.join(root, 'home');
  const cliDir = path.join(localHome, '.claude', 'local');
  fs.mkdirSync(cliDir, { recursive: true });
  fs.writeFileSync(path.join(cliDir, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  vi.stubEnv('HOME', localHome);
  const adapter = new TelegramAdapter({ token: '', chatId: String(chat) }, state, { suppressLifelineAutoCreate: true });
  try {
    const inbound = vi.fn();
    adapter.replyPreviewCredentials = () => new OwnCredentialMatcher([]);
    adapter.onTopicMessage = inbound;
    const poll = adapter as unknown as { processUpdate(update: unknown): Promise<void> };
    await poll.processUpdate(structuredClone(source));
    expect(inbound.mock.calls[0][0]).toMatchObject({ content: message.text, replyTo: expected });
    expect(adapter.getTopicHistory(topic).at(-1)?.replyTo).toEqual({ messageId: '358' });

    const forwarded: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (!url.startsWith('http://localhost:4999/') && !url.startsWith('http://127.0.0.1:4999/')) {
        throw new Error('Unexpected network call in offline native reply proof');
      }
      if (url.includes('/internal/telegram-forward')) forwarded.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    _resetFrameworkBinaryCache();
    const lifecycle = () => new TelegramLifeline(root) as unknown as {
      processUpdate(update: unknown): Promise<void>;
      replayQueue(): Promise<void>;
      supervisor: { healthy: boolean };
      sendFixedNotice(): Promise<void>;
    };
    const first = lifecycle();
    let healthy = true;
    Object.defineProperty(first.supervisor, 'healthy', { get: () => healthy });
    first.sendFixedNotice = async () => {};
    await first.processUpdate(structuredClone(source));
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0]).toMatchObject({ text: message.text, sourceChatId: chat, updateId: source.update_id, replyToMessageId: 358, replyTo: expected });

    healthy = false;
    const delayed = structuredClone(source);
    delayed.update_id++;
    delayed.message.message_id = 370;
    delayed.message.reply_to_message.message_id = 359;
    await first.processUpdate(delayed);
    expect(forwarded).toHaveLength(1);
    const recovered = lifecycle();
    Object.defineProperty(recovered.supervisor, 'healthy', { get: () => true });
    recovered.sendFixedNotice = async () => {};
    await recovered.replayQueue();
    expect(forwarded).toHaveLength(2);
    expect(forwarded[1]).toMatchObject({
      messageId: delayed.message.message_id, text: message.text, sourceChatId: chat,
      updateId: delayed.update_id,
      replyTo: { ...expected, messageId: '359' },
    });
    expect(forwarded[1]).not.toHaveProperty('replyToMessageId');

    healthy = true;
    const rootAssociation = structuredClone(source);
    rootAssociation.update_id += 2;
    rootAssociation.message.message_id = 371;
    rootAssociation.message.reply_to_message = { message_id: topic, forum_topic_created: { name: 'Fixture Topic' } };
    await first.processUpdate(rootAssociation);
    expect(forwarded[2]).toMatchObject({ text: message.text, replyTo: null });
    const rootWithoutFlag = structuredClone(rootAssociation);
    rootWithoutFlag.update_id++;
    rootWithoutFlag.message.message_id++;
    rootWithoutFlag.message.reply_to_message = { message_id: topic };
    await first.processUpdate(rootWithoutFlag);
    expect(forwarded[3]).toMatchObject({ text: message.text, replyTo: null });

  } finally {
    await adapter.stop();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    _resetFrameworkBinaryCache();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'Telegram native wire replay cleanup' });
  }
});
