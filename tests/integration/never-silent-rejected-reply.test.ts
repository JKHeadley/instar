import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';
import { setNeverSilentInstance } from '../../src/server/neverSilentRoutes.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

afterEach(() => setNeverSilentInstance(null));

function harness(native = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-reject-http-'));
  const store = new NeverSilentStore(dir);
  store.accept({ platform: 'telegram', conversationKey: '42', inboundMessageId: '123', text: 'Please check', deadlineMs: 100 });
  store.recordReply('telegram', '42');
  setNeverSilentInstance({ store, enabled: () => true, noticeAfterMs: () => 100 });
  let policy: any;
  const ctx: any = {
    config: { authToken: 'test', stateDir: dir, port: 0, projectName: 'echo', messaging: [{ type: 'telegram', config: { chatId: '-1001', issuesChatId: '-1002' } }] },
    messagingToneGate: new MessagingToneGate({ evaluate: async () => JSON.stringify({ pass: false, rule: 'B21_USER_TASK_SUBSTITUTION', issue: 'The answer hands work back.', suggestion: 'Complete the task.' }) } as unknown as IntelligenceProvider),
    telegram: { sendToTopic: async () => { throw new Error('rejected text must never send'); } },
    sessionManager: { clearInjectionTracker: () => {} },
    ...(native ? { telegramOrigin: { service: { notificationJobSession: () => false }, options: { bot: { chatId: '-1001' } }, attachSendPolicy: (p: any) => { policy = p; } } } : {}),
  };
  const app = express(); app.use(express.json()); app.use(createRoutes(ctx));
  return { app, store, policy };
}

describe('rejected answer observation at the outbound HTTP boundary', () => {
  it('a default conversational reply rejection reopens the real waiting record', async () => {
    const h = harness();
    const r = await request(h.app).post('/telegram/reply/42').send({ text: 'Please open the portal and complete the payment.' });
    expect(r.status).toBe(422);
    expect(h.store.openFor('telegram', '42')[0]).toMatchObject({ inboundMessageId: '123', state: 'pending', text: null });
    expect(h.store.openFor('telegram', '42')[0]!.replyRejectedAt).toBeTypeOf('number');
  });
  it('an automated announcement does not resurrect an old user request', async () => {
    const h = harness();
    const r = await request(h.app).post('/telegram/reply/42').send({ text: 'Please open the portal and complete the payment.', metadata: { messageKind: 'automated' } });
    expect(r.status).toBe(422);
    expect(h.store.openFor('telegram', '42')).toHaveLength(0);
  });
  it('an attested native scheduled announcement does not reopen an old request', async () => {
    const h = harness(true);
    const r = await h.policy.review({ producerKind: 'session', sessionId: 'scheduled', notification: { origin: 'automated', category: 'job-status' }, destination: { topicId: '42', chatId: '-1001' } }, { text: 'Please open the portal and complete the payment.', reaction: {} });
    expect(r.ok).toBe(false);
    expect(h.store.openFor('telegram', '42')).toHaveLength(0);
  });
  it('the native origin authority observes attested session replies, including the issues chat', async () => {
    const h = harness(true);
    h.store.accept({ platform: 'telegram', conversationKey: '10000000042', inboundMessageId: '222', text: 'Please check', deadlineMs: 100 });
    h.store.recordReply('telegram', '10000000042');
    const r = await h.policy.review({ producerKind: 'session', destination: { topicId: '42', chatId: '-1002' } }, { text: 'Please open the portal and complete the payment.', reaction: {} });
    expect(r.ok).toBe(false);
    expect(h.store.openFor('telegram', '10000000042')).toHaveLength(1);
    expect(h.store.openFor('telegram', '42')).toHaveLength(0);
  });
});
