/**
 * Project Momentum S11 §5, case 95 and case 125: each of the three instrumented reply paths stamps `purposeReplyOf`
 * server-side, after the send, through the hub's reply-link seam.
 *
 * The three routes (`POST /telegram/reply/:topicId`, `POST /app/session-reply`, `POST /messages/send`) live inside
 * createRoutes, whose context is the whole server; mounting them here would test the server, not the stamp. So this file
 * drives the exact call each route makes (`stampPurposeReply(path, conversationKey, session, outgoingId, candidate)`)
 * against the real tracker registered in the real hub, and pins by source that each route makes that call after its
 * send succeeded and before it answers.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { purposeReviewHub } from '../../src/server/purposeReviewRuntime.js';
import { stampPurposeReply } from '../../src/server/purposeReplyStamp.js';
import { PurposeReplyLinkTracker } from '../../src/core/PurposeReplyLink.js';
import request from 'supertest';
import type express from 'express';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const ROUTES = fs.readFileSync(path.join(__dirname, '../../src/server/routes.ts'), 'utf8');
let dir: string;
let gate = true;
let tracker: PurposeReplyLinkTracker;
const logs: string[] = [];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-paths-'));
  gate = true; logs.length = 0;
  tracker = new PurposeReplyLinkTracker({ stateDir: dir, gateOpen: () => gate, log: (m) => logs.push(m) });
  purposeReviewHub.register({ replyLink: tracker });
});
afterEach(() => purposeReviewHub.resetForTests());

const PATHS = [
  { path: 'telegram-reply' as const, key: 'telegram:42', session: 'echo-proj', outgoing: '5001' },
  { path: 'app-reply' as const, key: 'app:7f0c5a8e-0000-4000-8000-000000000001', session: 'echo-app-proj', outgoing: 'am-xyz' },
  { path: 'messages-send' as const, key: null, session: 'echo-peer', outgoing: 'msg-uuid-1' },
];

describe('S11 case 95: each instrumented reply path stamps purposeReplyOf', () => {
  for (const p of PATHS) {
    it(`${p.path}: the delivered request's id is stamped on the stored reply`, () => {
      tracker.delivered({ sessionName: p.session, messageId: 'req-msg-1', conversationKey: p.key, fromOwner: p.path !== 'messages-send' });
      expect(stampPurposeReply(p.path, p.key, p.session, p.outgoing, undefined)).toBe('req-msg-1');
      expect(tracker.stamps().find((s) => s.outgoingMessageId === p.outgoing)).toMatchObject({ purposeReplyOf: 'req-msg-1', path: p.path });
    });

    it(`${p.path}: a caller candidate never delivered in the turn gives no link, and the candidate is logged`, () => {
      tracker.delivered({ sessionName: p.session, messageId: 'req-msg-1', conversationKey: p.key, fromOwner: false });
      expect(stampPurposeReply(p.path, p.key, p.session, p.outgoing, 'not-delivered')).toBeNull();
      expect(tracker.stamps()).toEqual([]);
      expect(logs.some((l) => l.includes('not-delivered'))).toBe(true);
    });

    it(`${p.path}: a reply outside any delivered turn carries none`, () => {
      expect(stampPurposeReply(p.path, p.key, p.session, p.outgoing, undefined)).toBeNull();
    });
  }
});

describe('S11 case 125: purposeReplyOf never blocks a reply', () => {
  it('with the seam unset (S11 not running) nothing is read or stamped', () => {
    purposeReviewHub.resetForTests();
    expect(stampPurposeReply('telegram-reply', 'telegram:1', 's', '1', 'x')).toBeNull();
  });
  it('with the gate closed nothing is stamped', () => {
    tracker.delivered({ sessionName: 's', messageId: 'a', conversationKey: 'telegram:1', fromOwner: true });
    gate = false;
    expect(stampPurposeReply('telegram-reply', 'telegram:1', 's', '1', 'a')).toBeNull();
  });
  it('a seam that throws is swallowed: the stamp returns null and the caller carries on', () => {
    purposeReviewHub.register({ replyLink: { delivered() {}, turnEnded() {}, stampFor() { throw new Error('boom'); } } });
    expect(() => stampPurposeReply('app-reply', 'app:x', 's', '1', 'a')).not.toThrow();
    expect(stampPurposeReply('app-reply', 'app:x', 's', '1', 'a')).toBeNull();
  });
});

describe('the three routes call the stamp after their send succeeded (source pin)', () => {
  it('telegram reply route stamps after the send and before its success answer', () => {
    const i = ROUTES.indexOf("stampPurposeReply('telegram-reply'");
    expect(i).toBeGreaterThan(ROUTES.indexOf("router.post('/telegram/reply/:topicId'"));
    expect(ROUTES.indexOf('res.json({ ok: true, topicId, messageId: sendResult?.messageId', i)).toBeGreaterThan(i);
  });
  it('app session-reply route stamps after the append and reads the candidate from metadata only', () => {
    const i = ROUTES.indexOf("stampPurposeReply('app-reply'");
    expect(i).toBeGreaterThan(ROUTES.indexOf('app.onAgentReplyAppended(key, messageId);'));
    expect(ROUTES.slice(i, i + 200)).toContain('replyMetadata?.purposeReplyOf');
  });
  it('/messages/send stamps only after a non-failed send', () => {
    const route = ROUTES.indexOf("router.post('/messages/send'");
    const i = ROUTES.indexOf("stampPurposeReply('messages-send'", route);
    expect(i).toBeGreaterThan(ROUTES.indexOf("res.status(502).json({ ...result, error: result.failureReason", route));
  });
});


describe('S11 case 95 through the real POST /messages/send route', () => {
  it('a reply to the one message delivered this turn is stamped on its stored record; a send is never refused over it', async () => {
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const config = { projectName: 'purpose-send', projectDir: dir, stateDir, port: 0, authToken: 't', sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 }, scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {} } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any;
    sessionManager.on = () => undefined;
    const sent: unknown[] = [];
    const messageRouter = {
      forceLocalSender: (f: unknown) => f,
      send: async (...args: unknown[]) => { sent.push(args); return { messageId: 'out-1', phase: 'delivered', delivered: true }; },
    };
    const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), messageRouter } as never);
    const app = server.getApp() as express.Express;
    tracker.delivered({ sessionName: 'echo-a', messageId: 'in-7', conversationKey: 'telegram:1', fromOwner: false, requestId: 'cos-k7' });
    const body = { from: { agent: 'echo', session: 'echo-a', machine: 'm' }, to: { agent: 'echo', session: 'echo-b', machine: 'm' }, type: 'info', priority: 'medium', subject: 's', body: 'b' };
    const r = await request(app).post('/messages/send').set('Authorization', 'Bearer t').send(body);
    expect(r.status).toBe(201);
    expect(sent).toHaveLength(1);
    expect(tracker.stamps().map((x) => ({ out: x.outgoingMessageId, of: x.purposeReplyOf, req: x.requestId, path: x.path }))).toEqual([{ out: 'out-1', of: 'in-7', req: 'cos-k7', path: 'messages-send' }]);
    // A caller naming an id never delivered this turn is sent unchanged, with no link.
    const r2 = await request(app).post('/messages/send').set('Authorization', 'Bearer t').send({ ...body, purposeReplyOf: 'never-delivered' });
    expect(r2.status).toBe(201);
    expect(sent).toHaveLength(2);
    expect(tracker.stamps()).toHaveLength(1);
    await server.stop();
  });
});
