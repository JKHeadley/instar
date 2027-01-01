/**
 * Who closed a Needs You item, over the verified Lifeline path: the forward route, the shared
 * message handler and the real adapter. Only the owner's own direct command is credited to the owner.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { wireTelegramRouting } from '../../src/commands/server.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import { MessageProcessingLedger } from '../../src/messaging/MessageProcessingLedger.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { createRoutes } from '../../src/server/routes.js';

const TOPIC = 37;
const OWNER = 42;
const authToken = 'synthetic-test-key';
let stateDir: string;
let telegram: TelegramAdapter;
let ledger: MessageProcessingLedger;

beforeEach(() => {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attention-closer-'));
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  const now = new Date().toISOString();
  fs.writeFileSync(path.join(stateDir, 'state', 'attention-items.json'), JSON.stringify({ items: [{
    id: 'invented', title: 'An invented notice', summary: 'Nothing to do.', category: 'example', priority: 'NORMAL',
    status: 'OPEN', createdAt: now, updatedAt: now, topicId: TOPIC,
  }] }));
  ledger = MessageProcessingLedger.openMemory();
  ProcessIntegrity.reset();
  ProcessIntegrity.initialize('1.2.36', null);
});
afterEach(async () => {
  await telegram?.stop();
  vi.restoreAllMocks();
  ProcessIntegrity.reset();
  ledger.close();
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/integration/attention-closer-lifeline.test.ts' });
});

describe('closing a Needs You item through the Lifeline', () => {
  it('credits the owner for a direct command and the agent for one sent through a bot', async () => {
    telegram = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: OWNER } as never, stateDir, { suppressLifelineAutoCreate: true });
    vi.spyOn(telegram as unknown as { apiCall: () => Promise<unknown> }, 'apiCall').mockResolvedValue({ ok: true, message_id: 1 });
    const manager = { listRunningSessions: () => [], isSessionAlive: () => false };
    wireTelegramRouting(telegram, manager as unknown as SessionManager);
    const secret = ensureLifelineIngressSecret(stateDir);
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectName: 'test', projectDir: stateDir, stateDir, port: 0, authToken, multiMachine: { maxProcessingMs: 300_000 } },
      sessionManager: manager, telegram, messageLedger: ledger, currentInboundByTopic: new Map(),
      state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] }, startTime: new Date(),
    } as never));
    let messageId = 100;
    const command = async (text: string, extra: Record<string, unknown> = {}) => {
      const res = await request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${authToken}`)
        .set(LIFELINE_SECRET_HEADER, secret)
        .send({ topicId: TOPIC, text, fromUserId: OWNER, messageId: ++messageId, sourceChatId: -1001, sourceChatType: 'supergroup',
          stopProofVersion: 1, timestamp: new Date().toISOString(), ...extra });
      expect(res.status).toBe(200);
    };
    const item = () => telegram.getAttentionItem('invented');

    await command('/done');
    await vi.waitFor(() => expect(item()).toMatchObject({ status: 'DONE', closedBy: 'operator', closedVia: 'chat' }));
    await command('/reopen');
    await vi.waitFor(() => expect(item()?.status).toBe('OPEN'));
    await command('/done', { viaBot: true });
    await vi.waitFor(() => expect(item()).toMatchObject({ status: 'DONE', closedBy: 'agent' }));
    expect(item()).not.toHaveProperty('closedVia');
  });
});
