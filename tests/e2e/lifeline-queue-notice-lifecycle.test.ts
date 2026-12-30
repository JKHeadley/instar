import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MessageQueue } from '../../src/lifeline/MessageQueue.js';
import { buildQueueDeliveryNotices } from '../../src/lifeline/queueDeliveryNotice.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, {
      recursive: true,
      force: true,
      operation: 'tests/e2e/lifeline-queue-notice-lifecycle.test.ts',
    });
  }
});

describe('lifeline queued-message notice lifecycle', () => {
  it('replays the original photo and file sender evidence after restart without upgrading an older entry', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'media-queue-'));
    dirs.push(stateDir);
    const queue = new MessageQueue(stateDir);
    const offline = Object.assign(Object.create(TelegramLifeline.prototype), {
      queue, supervisor: { healthy: false }, shouldSendQueueAck: () => false,
      restartTopics: new Map(), notificationInbound: new Map(), saveRateLimitState: () => {}, sendFixedNotice: async () => {},
      downloadPhoto: async () => '/fixture/sail.jpg', downloadDocument: async () => '/fixture/sail.txt',
    });
    const msg = { message_thread_id: 7, from: { id: 4, first_name: 'Sailor' }, chat: { id: -8, type: 'supergroup' },
      date: Math.floor(Date.now() / 1000), caption: 'Break that off right away.' };
    await offline.handlePhotoMessage({ ...msg, message_id: 12, photo: [{ file_id: 'photo' }] });
    await offline.handleDocumentMessage({ ...msg, message_id: 13, document: { file_id: 'file' }, forward_origin: {}, via_bot: {} });
    queue.enqueue({ id: 'tg-14', topicId: 7, fromUserId: 4, fromFirstName: 'Sailor', text: 'Older entry', timestamp: new Date().toISOString() });
    const restored = new MessageQueue(stateDir);
    const online = Object.assign(Object.create(TelegramLifeline.prototype), {
      queue: restored, config: { chatId: '-9', token: '' }, projectConfig: { stateDir, port: 0 },
      secretRefusedLastAt: 0, addIngressSecretHeader: () => {}, sendFixedNotice: async () => {},
    });
    const sent: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, forwarded: true }));
    });
    try { await online.replayQueue(); } finally { vi.unstubAllGlobals(); }
    expect(restored.peek()).toHaveLength(0);
    expect(sent.map(row => [row.messageId, row.sourceChatId, row.stopProofVersion, row.forwarded, row.viaBot])).toEqual([
      [12, -8, 1, undefined, undefined], [13, -8, 1, true, true], [14, -9, undefined, undefined, undefined],
    ]);
  });

  it('persists queue causes and emits truthful replay notices after restart', () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-queue-notice-'));
    dirs.push(stateDir);
    const queue = new MessageQueue(stateDir);
    const base = { topicId: 42, text: 'hello', fromUserId: 7, fromFirstName: 'Justin', timestamp: new Date().toISOString() };
    queue.enqueue({ ...base, id: 'tg-1', queueReason: 'healthy-forward-failed' });
    queue.enqueue({ ...base, id: 'tg-2', queueReason: 'server-unhealthy' });

    const restored = new MessageQueue(stateDir).peek();
    expect(restored.map(message => message.queueReason)).toEqual(['healthy-forward-failed', 'server-unhealthy']);

    const counts = restored.reduce((value, message) => {
      if (message.queueReason === 'server-unhealthy') value.outage++;
      else if (message.queueReason === 'healthy-forward-failed') value.delayedHandoff++;
      else if (message.queueReason === undefined) value.legacyUnknown++;
      return value;
    }, { outage: 0, delayedHandoff: 0, legacyUnknown: 0 });
    expect(buildQueueDeliveryNotices(counts)).toEqual([
      'Server recovered. Instar received your queued message.',
      'Instar received your delayed message.',
    ]);
  });
});
