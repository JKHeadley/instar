/** A notice that must be seen goes where the owner wrote last, not into a conversation nobody has written in. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';

const roots: string[] = [];
afterEach(() => { for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: 'tests/unit/telegram-newest-owner-topic.test.ts' }); });

const OWNER = 42;
const row = (topicId: number | null, over: Record<string, unknown> = {}) =>
  ({ messageId: 1, topicId, text: 'hello', fromUser: true, telegramUserId: OWNER, timestamp: '2026-12-24T12:00:00.000Z', sessionName: null, ...over });

function newest(rows: object[], authorizedUserIds: number[] = [OWNER], verdicts: object[] = []): number | undefined {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'owner-topic-')));
  roots.push(root);
  const adapter = new TelegramAdapter({ token: 'test', chatId: '-1234', authorizedUserIds } as never, root);
  fs.mkdirSync(path.dirname(adapter.getLogPath()), { recursive: true });
  fs.writeFileSync(adapter.getLogPath(), rows.map((r) => JSON.stringify(r) + '\n').join(''));
  fs.writeFileSync(path.join(path.dirname(adapter.getLogPath()), 'asp-classifications.jsonl'), verdicts.map((v) => JSON.stringify(v) + '\n').join(''));
  return adapter.newestOwnerTopicId();
}

describe('newestOwnerTopicId', () => {
  it('is the conversation of the newest message the owner wrote, however much was sent since', () => {
    const sentSince = Array.from({ length: 600 }, () => row(9, { fromUser: false, telegramUserId: undefined }));
    expect(newest([row(7), row(8), ...sentSince])).toBe(8);
  });

  it('counts no other person, no forwarded text and no message without a conversation', () => {
    expect(newest([row(7), row(8, { telegramUserId: 1234 }), row(9, { forwarded: true }), row(null)])).toBe(7);
  });

  it('counts what the owner wrote in the app', () => {
    expect(newest([row(7), row(8, { telegramUserId: undefined, via: 'mobile-device', senderRole: 'owner' })])).toBe(8);
  });

  it.each(['agent-verified', 'rejected'])('does not count an agent that wrote through the account of the owner (%s)', (classification) => {
    const bodyHash = createHash('sha256').update('hello', 'utf8').digest('hex');
    expect(newest([row(7), row(8, { messageId: 2 })], [OWNER], [{ messageId: 2, topicId: 8, classification, bodyHash }])).toBe(7);
  });

  it('counts the app also when no Telegram owner is known', () => {
    expect(newest([row(7), row(8, { telegramUserId: undefined, via: 'mobile-device' })], [OWNER, 1234])).toBe(8);
  });

  it('stops after the newest part of a long log', () => {
    const long = row(9, { fromUser: false, telegramUserId: undefined, text: 'x'.repeat(1024 * 1024) });
    const rows = (n: number) => [row(7), ...Array.from({ length: n }, () => long)];
    expect(newest(rows(2))).toBe(7);
    expect(newest(rows(TelegramAdapter.SEARCH_TEXT_BYTE_CAP / (1024 * 1024) + 2))).toBeUndefined();
  });

  it('is unknown when the owner never wrote, or when nobody can say who the owner is', () => {
    expect(newest([row(9, { fromUser: false })])).toBeUndefined();
    expect(newest([row(7)], [OWNER, 1234])).toBeUndefined();
  });
});
