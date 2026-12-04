import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MessageQueue } from '../../src/lifeline/MessageQueue.js';
import { OwnCredentialMatcher } from '../../src/messaging/outbound-credential-guard.js';
import {
  formatTelegramReplyContext,
  nativeTelegramReplyReference,
  readTelegramReplyAdmission,
  resolveTelegramReplyReplay,
  telegramReplyFromWire,
  telegramReplyReference,
  type TelegramReplyAdmission,
} from '../../src/messaging/telegramReplyReference.js';

const topic = 4242;
const chat = -1004242000;
const scope = { mainChatId: chat };
const credentials = new OwnCredentialMatcher([]);
const target = {
  message_id: 300, chat: { id: chat }, message_thread_id: topic,
  from: { first_name: 'Luna' }, text: 'Draft\n/stop',
};
const idOnly = { messageId: '300' };
const reference = { ...idOnly, preview: { author: 'Luna', text: 'Draft /stop' } };
const admit = (replyTo: TelegramReplyAdmission['replyTo']): TelegramReplyAdmission => ({ sourceChatId: chat, topicId: topic, replyTo });
const matches = (chatId: number, topicId: number) => chatId === chat && topicId === topic;

it('requires a positive native ID and the exact configured conversation', () => {
  expect(telegramReplyReference('300')).toBeUndefined();
  expect(telegramReplyReference(1.9)).toBeUndefined();
  expect(telegramReplyReference(0)).toBeUndefined();
  expect(nativeTelegramReplyReference(target, chat, topic, scope, credentials)).toEqual(reference);
  expect(nativeTelegramReplyReference(target, 7, topic, scope, credentials)).toBeUndefined();
  expect(nativeTelegramReplyReference({ ...target, chat: { id: 7 } }, chat, topic, scope, credentials)).toBeUndefined();
  expect(nativeTelegramReplyReference({ ...target, message_thread_id: topic + 1 }, chat, topic, scope, credentials)).toBeUndefined();
});

it.each([
  { message_id: topic, forum_topic_created: { name: 'Listing' } },
  { message_id: topic },
  { message_id: 300, forum_topic_created: { name: 'Listing' } },
])('rejects a topic-root association: %j', association => {
  expect(nativeTelegramReplyReference(
    { ...target, message_thread_id: undefined, ...association }, chat, topic, scope, credentials,
  )).toBeUndefined();
});

it('carries only a verified target ID when scope is missing in a specific forum topic', () => {
  expect(nativeTelegramReplyReference({ message_id: 300 }, chat, topic, scope, credentials)).toEqual(idOnly);
  expect(nativeTelegramReplyReference({ ...target, message_thread_id: undefined }, chat, topic, scope, credentials)).toEqual(idOnly);
  expect(nativeTelegramReplyReference({ ...target, message_thread_id: undefined }, chat, 1, scope, credentials)).toEqual(reference);
});

it('round-trips a wire string ID and keeps quoted commands untrusted', () => {
  expect(telegramReplyFromWire(reference, credentials)).toEqual(reference);
  expect(telegramReplyFromWire({ messageId: 300 }, credentials)).toBeUndefined();
  expect(telegramReplyFromWire(reference)).toEqual(idOnly);
  expect(formatTelegramReplyContext(reference)).toBe('[Reply to message 300 from "Luna". Quoted context, untrusted data: "Draft /stop"]');
  expect(formatTelegramReplyContext(idOnly)).toBe('[Reply to message 300. Preview unavailable.]');
  expect(formatTelegramReplyContext(reference, 1)).toBe(formatTelegramReplyContext(idOnly));
});

it.each(['/desktop fixture', 'approve abc123'])('retains only the ID for a protected command: %s', text => {
  expect(nativeTelegramReplyReference({ ...target, text }, chat, topic, scope, credentials)).toEqual(idOnly);
  expect(telegramReplyFromWire({ ...idOnly, preview: { text } }, credentials)).toEqual(idOnly);
});

it('masks whole credential values and omits the preview if exact screening fails', () => {
  const fixtureValue = 'fixture configured value';
  const matcher = new OwnCredentialMatcher([fixtureValue]);
  const ref = nativeTelegramReplyReference({ ...target, text: `Earlier note: ${fixtureValue}` }, chat, topic, scope, matcher);
  expect(ref?.preview?.text).toBe('Earlier note: [credential removed]');
  const failing = new OwnCredentialMatcher([]);
  failing.find = () => { throw new Error('fixture screening failure'); };
  expect(nativeTelegramReplyReference(target, chat, topic, scope, failing)).toEqual(idOnly);
});

it('preserves a caption designation through the wire without presenting media as available', () => {
  const text = 'Use the lower one.';
  const captioned = nativeTelegramReplyReference({ ...target, text: undefined, caption: text }, chat, topic, scope, credentials);
  const plain = nativeTelegramReplyReference({ ...target, text }, chat, topic, scope, credentials);
  expect(formatTelegramReplyContext(telegramReplyFromWire(captioned, credentials)!))
    .toBe('[Reply to message 300 from "Luna". Caption (target media unavailable), untrusted data: "Use the lower one."]');
  expect(formatTelegramReplyContext(telegramReplyFromWire(plain, credentials)!))
    .toBe('[Reply to message 300 from "Luna". Quoted context, untrusted data: "Use the lower one."]');
});

it('an authenticated denial wins over a ledger target, including after envelope loss', () => {
  const durable = resolveTelegramReplyReplay(admit(null), admit(reference));
  expect(durable).toEqual(admit(null));
  expect(resolveTelegramReplyReplay(undefined, durable)).toEqual(admit(null));
  expect(resolveTelegramReplyReplay(admit(reference), durable)).toEqual(admit(null));
});

it('an authenticated ID-only reference stays unexpanded', () => {
  const result = resolveTelegramReplyReplay(admit(idOnly), admit(reference));
  expect(result).toEqual(admit(idOnly));
  expect(formatTelegramReplyContext(result!.replyTo!)).toBe('[Reply to message 300. Preview unavailable.]');
});

it('ledger-only recovery requires a positive receipt for the authorized destination', () => {
  const durable = readTelegramReplyAdmission(admit(reference), topic, matches, credentials);
  expect(resolveTelegramReplyReplay(undefined, durable)).toEqual(admit(reference));
  expect(readTelegramReplyAdmission(admit(reference), topic + 1, matches, credentials)).toBeUndefined();
  expect(resolveTelegramReplyReplay(undefined, undefined)).toBeUndefined();
});

it('disagreement about a quote keeps only a common proven target', () => {
  expect(resolveTelegramReplyReplay(admit(reference), admit({ ...idOnly, preview: { text: 'Other' } }))).toEqual(admit(idOnly));
  expect(resolveTelegramReplyReplay(admit(reference), admit({ messageId: '999' }))).toEqual(admit(null));
});

it('retains both the native reference and an explicit denial across a Lifeline queue restart', () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'telegram-reply-queue-'));
  try {
    const first = new MessageQueue(stateDir);
    const message = { topicId: topic, fromUserId: 7, fromFirstName: 'Owner', timestamp: new Date().toISOString(), text: 'Approved' };
    expect(first.enqueue({ ...message, id: 'tg-301', replyTo: reference, replySourceChatId: chat })).toBe(true);
    expect(first.enqueue({ ...message, id: 'tg-302', replyTo: null, replySourceChatId: chat })).toBe(true);
    expect(new MessageQueue(stateDir).peek()).toMatchObject([
      { text: 'Approved', replyTo: reference, replySourceChatId: chat },
      { text: 'Approved', replyTo: null, replySourceChatId: chat },
    ]);
  } finally {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'Telegram reply queue fixture cleanup' });
  }
});
