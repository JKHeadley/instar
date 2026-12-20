import { mkdtempSync } from 'node:fs';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NotificationSelectivityGate, type SelectivityConfig } from '../../src/messaging/NotificationSelectivityGate.js';
import { describe, expect, it } from 'vitest';
import { TelegramInboundHandoff } from '../../src/core/TelegramInboundHandoff.js';
import { isSystemOrProxyMessage } from '../../src/messaging/shared/isSystemOrProxyMessage.js';
import { parseTelegramInboundStatusNotice, INBOUND_RECEIVED_NOTICE, telegramInboundStatusNotice } from '../../src/messaging/userNotices.js';

describe('Telegram inbound handoff receipts', () => {
  it('requires transcript evidence for the exact journal row and reports it once', () => {
    const handoffs = new TelegramInboundHandoff();
    const message = { topicId: 8, messageId: 34 };
    handoffs.track(message, '8', 'current-row', 100);
    const states = new Map([['8:other-row', 'consumed'], ['8:current-row', 'unseen']]);
    const read = (conversationId: string, deliveryId: string) => ({
      transcriptState: states.get(`${conversationId}:${deliveryId}`) ?? 'unseen',
    });

    expect(handoffs.takeConfirmed(read, 200)).toEqual([]);
    states.set('8:current-row', 'consumed');
    expect(handoffs.takeConfirmed(read, 300)).toEqual([message]);
    expect(handoffs.takeConfirmed(read, 400)).toEqual([]);
  });

  it('leaves missing, unknown or expired evidence without a delivered notice', () => {
    const handoffs = new TelegramInboundHandoff();
    handoffs.track({ topicId: 8, messageId: 34 }, '8', 'first', 100);
    expect(handoffs.takeConfirmed(() => null, 200)).toEqual([]);
    expect(handoffs.takeConfirmed(() => ({ transcriptState: 'unknown' }), 300)).toEqual([]);
    expect(handoffs.takeConfirmed(() => ({ transcriptState: 'responded' }), 100 + 24 * 60 * 60_000)).toEqual([]);
  });

  it('keeps each custody label out of substantive replies', () => {
    expect(isSystemOrProxyMessage(INBOUND_RECEIVED_NOTICE)).toBe(true);
    expect(isSystemOrProxyMessage('Instar received your queued message.')).toBe(true);
    expect(isSystemOrProxyMessage('Instar received your queued message. Here is my answer.')).toBe(false);
    for (const status of ['waiting', 'delivered', 'expired'] as const) {
      expect(isSystemOrProxyMessage(telegramInboundStatusNotice(status, 34))).toBe(true);
    }
  });
  it('separates unanchored receipts from complete positive message IDs', () => {
    for (const receipt of [INBOUND_RECEIVED_NOTICE, 'Server recovered. Instar received 2 queued messages.',
      'Instar received your delayed message.', 'Instar received 34 queued messages.']) {
      expect(parseTelegramInboundStatusNotice(receipt)).toEqual({});
    }
    for (const status of ['waiting', 'delivered', 'expired'] as const) {
      expect(parseTelegramInboundStatusNotice(telegramInboundStatusNotice(status, 34))).toEqual({ messageId: '34' });
    }
    for (const other of ['Delivered to the session. Telegram message #034.',
      'Delivered to the session. Telegram message #0.', telegramInboundStatusNotice('delivered', Number.MAX_SAFE_INTEGER + 1),
      'Wrong label. Telegram message #34.', 'Waiting for the session. Telegram message #34. Extra',
      'Instar received 0 delayed messages.', 'Instar received your queued message. Extra']) {
      expect(parseTelegramInboundStatusNotice(other)).toBeNull();
    }
  });
});

describe('optional Telegram delivery updates', () => {
  it.each([{ enabled: false, dryRun: false }, { enabled: true, dryRun: true }, { enabled: true, dryRun: false }])(
    'requires explicit permission in mode %o and keeps the original destination', async mode => {
      const root = mkdtempSync(join(tmpdir(), 'inbound-status-'));
      const settings: SelectivityConfig = { ...mode };
      const gate = new NotificationSelectivityGate(root, 'test', () => settings);
      const envelope = { origin: 'automated', category: 'telegram-inbound-status',
        sourceContext: 'telegram-inbound-status', inboundMessageId: '34' } as const;
      try {
        gate.pushDestination = () => ({ chatId: 'another', topicId: 99 });
        expect(gate.telegramInboundStatusEnabled()).toBe(false);
        expect(gate.decide(8, envelope)).toMatchObject({ decision: 'record', dryRun: false });
        settings.push = { categories: { 'telegram-inbound-status': true } };
        expect(gate.telegramInboundStatusEnabled()).toBe(true);
        expect(gate.destination(envelope, 8)).toBeNull();
        expect(gate.decide(8, { ...envelope, inboundMessageId: '0' }).decision).toBe('record');
        expect(gate.decide(8, { ...envelope, sourceContext: 'other' }).decision).toBe('record');
        for (let i = 0; i < 12; i++) expect(gate.decide(8, envelope).decision).toBe('deliver');
        expect(gate.decide(8, envelope)).toMatchObject({ decision: 'record', dryRun: false });
        expect(gate.decide(9, envelope).decision).toBe('deliver');
        settings.push = { categories: { 'telegram-inbound-status': false } };
        expect(gate.decide(9, envelope)).toMatchObject({ decision: 'record', dryRun: false });
      } finally {
        try {
          await gate.close();
        } finally {
          SafeFsExecutor.safeRmSync(root, {
            recursive: true, force: true, operation: 'tests/unit/TelegramInboundHandoff.test.ts',
          });
        }
      }
    });
});
