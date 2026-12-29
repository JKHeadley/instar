/**
 * Tier-2: /internal/telegram-forward tells the lifeline when the inbound gate refuses a message,
 * so it never sends "✓ Delivered" for it (Echo Bugs topic 10000002533). The message is still handed
 * to onTopicMessage so the gate logs it and tells the sender it was not delivered.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { chiefOfStaffRefusesInbound } from '../../src/core/chiefOfStaffOwner.js';
import { telegramInboundStatusNotice } from '../../src/messaging/userNotices.js';

const COS = 4242;
// Its own state folder: the reply route remembers there for 15 minutes what it sent, so in a shared folder
// a second run of this file within that time answers 200 without sending.
let stateDir: string;

function mount(telegram: unknown, extra: Partial<RouteContext> = {}): express.Express {
  const ctx = {
    config: { projectName: 't', projectDir: '/tmp', stateDir, port: 0, authToken: '' } as any,
    sessionManager: { listRunningSessions: () => [], isSessionAlive: () => false } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null, startTime: new Date(),
    mentorRunner: null, currentInboundByTopic: new Map(), ...extra,
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

beforeEach(() => {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'telegram-refused-inbound-'));
  ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.49', null);
});
afterEach(() => {
  ProcessIntegrity.reset();
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/integration/telegram-forward-refused-inbound.test.ts:cleanup' });
});

function adapter(owner: number | undefined) {
  const seen: Array<{ topicId: number; senderId: number }> = [];
  let onTopicCalls = 0;
  return {
    seen, calls: () => onTopicCalls,
    a: {
      onTopicMessage: () => { onTopicCalls++; },
      logInboundMessage: () => undefined,
      dispatchAgentMessageHook: async () => false,
      // The production verdict (server.ts wires telegram.isInboundRefused to this rule).
      isInboundRefused: (topicId: number, senderId: number) => { seen.push({ topicId, senderId }); return chiefOfStaffRefusesInbound({ topicId, cosTopicId: COS, senderId, owner }); },
    },
  };
}

describe('/internal/telegram-forward reports an inbound-gate refusal', () => {
  it('keeps only short decimal album marks on forwarded history rows', async () => {
    const logInboundMessage = vi.fn();
    const app = mount({ ...adapter(777).a, logInboundMessage });
    const marks = ['0042', 42, '4x', '1'.repeat(33)];
    for (const [i, albumId] of marks.entries()) {
      await request(app).post('/internal/telegram-forward').set('Authorization', 'Bearer test')
        .send({ topicId: COS, text: '[photo]', fromUserId: 777, messageId: 20 + i, forwarded: true, albumId }).expect(200);
    }
    expect(logInboundMessage.mock.calls.map(([row]) => row.albumId)).toEqual(['0042', undefined, undefined, undefined]);
  });

  it('the incident: Chief of Staff with no owner → refused:true, still handed to the gate', async () => {
    const t = adapter(undefined);
    const res = await request(mount(t.a)).post('/internal/telegram-forward').set('Authorization', 'Bearer test')
      .send({ topicId: COS, text: 'checking in', fromUserId: 777, messageId: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, forwarded: true, refused: true });
    expect(t.calls()).toBe(1);
    expect(t.seen[0].topicId).toBe(COS);
  });
  it('a refusal check gets 0 (unverified) when the sender id is not a usable number', async () => {
    const t = adapter(777);
    const res = await request(mount(t.a)).post('/internal/telegram-forward').set('Authorization', 'Bearer test')
      .send({ topicId: COS, text: 'hi', fromUserId: 'abc', messageId: 2 });
    expect(res.body.refused).toBe(true);
    expect(t.seen[0].senderId).toBe(0);
  });
  it('another conversation is not refused and carries no refused field', async () => {
    const t = adapter(undefined);
    const res = await request(mount(t.a)).post('/internal/telegram-forward').set('Authorization', 'Bearer test')
      .send({ topicId: 555, text: 'hello', fromUserId: 777, messageId: 3 });
    expect(res.status).toBe(200);
    expect(res.body.refused).toBeUndefined();
    expect(t.calls()).toBe(1);
  });
  it('an adapter without the check (older wiring) keeps the old reply', async () => {
    let calls = 0;
    const res = await request(mount({ onTopicMessage: () => { calls++; }, logInboundMessage: () => undefined, dispatchAgentMessageHook: async () => false }))
      .post('/internal/telegram-forward').set('Authorization', 'Bearer test').send({ topicId: COS, text: 'x', fromUserId: 777, messageId: 4 });
    expect(res.body).toEqual(expect.objectContaining({ ok: true, forwarded: true }));
    expect(res.body.refused).toBeUndefined();
    expect(calls).toBe(1);
  });
});


describe('Telegram custody notices on the holder reply route', () => {
  it('leaves a newer inbound message unanswered after an older status is sent', async () => {
    const pending = new Map([['555', 'newer-inbound']]);
    const clearInjectionTracker = vi.fn();
    const sendToTopic = vi.fn().mockResolvedValue({ messageId: 41, timestamp: new Date().toISOString() });
    const app = mount({ sendToTopic }, {
      sessionManager: { clearInjectionTracker } as unknown as RouteContext['sessionManager'],
      messageLedger: {} as RouteContext['messageLedger'],
      currentInboundByTopic: pending,
    });
    const notice = telegramInboundStatusNotice('expired', 12);
    const res = await request(app).post('/telegram/reply/555').set('Authorization', 'Bearer test')
      .send({ text: notice, metadata: { messageKind: 'automated', provenance: 'automation' } });
    expect(res.status).toBe(200);
    expect(sendToTopic).toHaveBeenCalledWith(555, notice, expect.objectContaining({ skipStallClear: true }));
    // A client-supplied automation claim cannot mint an anchored server notice.
    const { envelope } = sendToTopic.mock.calls[0][2];
    expect(envelope.category).not.toBe('telegram-inbound-status');
    expect(envelope.inboundMessageId).toBeUndefined();
    expect(clearInjectionTracker).not.toHaveBeenCalled();
    expect(pending.get('555')).toBe('newer-inbound');
  });
});
