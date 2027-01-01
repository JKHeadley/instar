/**
 * Tier-2 integration: trust-journey stage 0 part B over the real HTTP pipeline. The agent opens a
 * request; the server sends the acceptance statement and the card to the owner's private chat; only
 * a lifeline-verified private-chat reply `approve <code>` to that card raises the setting. The
 * agent's token, the server's own re-forward, a group chat and a replayed update approve nothing.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER, LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF } from '../../src/core/LifelineIngressSecret.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { createTrustJourneyRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';

const AUTH = 'test-auth-trust-account-path';
const VERSION = '1.3.500';
const OWNER = 777001;

let tmp: string;
let stateDir: string;
let trust: AdaptiveTrust;
let sent: Array<{ text: string; replyTo?: number; messageId: number }>;
let app: express.Express;
let nextId: number;
let holder = true;
let runtime: ReturnType<typeof createTrustJourneyRuntime>;
let sessions: Array<{ id: string; tmuxSession: string }>;

function boot() {
  const runtime = createTrustJourneyRuntime({
    stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: {}, installationId: 'test-project',
    adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
    telegram: {
      getOwnerUserId: () => OWNER,
      sendOwnerDirect: async (text: string, replyTo?: number) => { const messageId = nextId++; sent.push({ text, replyTo, messageId }); return { messageId }; },
    },
    slack: null, slackOwnerUserId: () => null, holdsLease: () => holder,
  });
  const ctx = {
    config: { projectName: 'test-project', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => sessions, liveSessionHasId: async (tmux: string, id: string) => sessions.some((s) => s.tmuxSession === tmux && s.id === id) }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    telegram: {
      isPolling: false, onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false,
      isAuthorizedSender: () => true, sendToTopic: async () => ({}), getOwnerUserId: () => OWNER, getChatId: () => '-100', getLifelineTopicId: () => 3,
      getTopicForSession: (name: string) => name === 'session-a' || name === 'session-a-new' ? 42 : name === 'session-b' ? 43 : null,
      getSessionForTopic: (topic: number) => sessions.find((s) => (s.tmuxSession === 'session-a' || s.tmuxSession === 'session-a-new') && topic === 42)?.tmuxSession
        ?? sessions.find((s) => s.tmuxSession === 'session-b' && topic === 43)?.tmuxSession ?? null,
    },
    adaptiveTrust: trust, trustAccountPath: runtime, startTime: new Date(),
  } as unknown as RouteContext;
  app = express();
  app.use(express.json());
  app.use(authMiddleware(AUTH)); // marks a full-key call, as in the real server; without it no caller has a conversation
  app.use('/', createRoutes(ctx));
  return runtime;
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trust-account-path-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  trust = new AdaptiveTrust({ stateDir });
  sent = [];
  nextId = 500;
  holder = true;
  sessions = [{ id: 'id-a', tmuxSession: 'session-a' }, { id: 'id-b', tmuxSession: 'session-b' }];
  ProcessIntegrity.reset();
  ProcessIntegrity.initialize(VERSION, null);
  runtime = boot();
});
afterEach(() => {
  ProcessIntegrity.reset();
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/trust-account-path-routes.test.ts' });
});

const secret = () => ensureLifelineIngressSecret(stateDir);
let updateId = 1;
function forward(text: string, o: { secret?: boolean; serverSelf?: boolean; chatType?: string; chatId?: number; replyTo?: number; updateId?: number; viaBot?: boolean } = {}) {
  let r = request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${AUTH}`);
  if (o.secret !== false) r = r.set(LIFELINE_SECRET_HEADER, secret());
  if (o.serverSelf) r = r.set(LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF);
  return r.send({
    topicId: 1, text, fromUserId: OWNER, fromFirstName: 'Owner', messageId: 9000 + updateId, updateId: o.updateId ?? updateId++,
    sourceChatType: o.chatType ?? 'private', sourceChatId: o.chatId ?? OWNER, senderIsBot: false,
    ...(o.viaBot ? { viaBot: true } : {}),
    ...(o.replyTo !== undefined ? { replyToMessageId: o.replyTo } : {}), lifelineVersion: VERSION,
  });
}

const statement = acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'test-project' });
const change = { kind: 'trust-grant', service: 'gmail', operation: 'write', level: 'autonomous' };
const sessionHeaders = (id: string, name: string) => ({ 'X-Instar-Session-Id': id, 'X-Session-Name': name });

async function openAndAccept(): Promise<{ code: string; cardId: number }> {
  const r = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change });
  expect(r.status).toBe(202);
  expect(r.body.status).toBe('awaiting-acceptance');
  expect(sent[0].text).toContain(statement);
  const a = await forward(statement);
  expect(a.body.trustAccountPath).toBe('acceptance-recorded');
  const card = sent.find((m) => m.text.includes('reply to this message with: approve'))!;
  expect(card).toBeTruthy();
  // The code is on the person's card only; the agent's response never carries it.
  expect(r.body.code).toBeUndefined();
  const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
  return { code, cardId: card.messageId };
}

describe('trust account path over HTTP', () => {
  it('binds creation and withdrawal to the asking conversation through the real routes', async () => {
    const first = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).set(sessionHeaders('id-a', 'session-a')).send({ change });
    expect(first.status).toBe(202);
    await forward(statement);
    const card = sent.find((m) => m.text.includes('reply to this message with: approve'))!;
    const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
    const second = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).set(sessionHeaders('id-b', 'session-b')).send({ change });
    expect(second.status).toBe(202);
    expect(second.body.deduped).toBe(true);
    const refused = await request(app).delete(`/trust/requests/${first.body.requestId}`).set('Authorization', `Bearer ${AUTH}`).set(sessionHeaders('id-b', 'session-b'));
    expect(refused.status).toBe(409);
    expect(refused.body.message).toContain('conversation that raised');
    const approved = await forward(`approve ${code}`, { replyTo: card.messageId });
    expect(approved.body.trustAccountPath).toBe('approved');
  });

  it('checks message origin for account acceptance and approval', async () => {
    const r = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change });
    expect(r.status).toBe(202);
    expect((await forward(statement, { viaBot: true })).body.trustAccountPath).toBeUndefined();
    expect((await forward(statement)).body.trustAccountPath).toBe('acceptance-recorded');
    const card = sent.find((m) => m.text.includes('reply to this message with: approve'))!;
    const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
    expect((await forward(`approve ${code}`, { replyTo: card.messageId, viaBot: true })).body.trustAccountPath).toBeUndefined();
    expect((await forward(`approve ${code}`, { replyTo: card.messageId })).body.trustAccountPath).toBe('approved');
  });

  it('allows a restarted session in the same topic and refuses calls without a conversation', async () => {
    const first = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).set(sessionHeaders('id-a', 'session-a')).send({ change: { ...change, operation: 'delete' } });
    expect(first.status).toBe(202);
    sessions = [{ id: 'id-a-new', tmuxSession: 'session-a-new' }, { id: 'id-b', tmuxSession: 'session-b' }];
    const restarted = await request(app).delete(`/trust/requests/${first.body.requestId}`).set('Authorization', `Bearer ${AUTH}`).set(sessionHeaders('id-a-new', 'session-a-new'));
    expect(restarted.status).toBe(200);
    const noConversation = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change: { ...change, operation: 'modify' } });
    expect(noConversation.status).toBe(202);
    const refused = await request(app).delete(`/trust/requests/${noConversation.body.requestId}`).set('Authorization', `Bearer ${AUTH}`);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toContain('conversation that raised');
    expect((await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`)).body.requests.find((r: { requestId: string }) => r.requestId === noConversation.body.requestId).status).toBe('open');
  });

  it('the token alone cannot raise; the request lands as a card; approve <code> from the owner\'s private chat raises', async () => {
    const direct = await request(app).post('/trust/grant').set('Authorization', `Bearer ${AUTH}`).send({ ...change, statement: 'self' });
    expect(direct.status).toBe(403);
    expect(direct.body.message).toContain('POST /trust/requests');
    const { code, cardId } = await openAndAccept();
    const ok = await forward(`approve ${code}`, { replyTo: cardId });
    expect(ok.body.trustAccountPath).toBe('approved');
    expect(trust.getTrustLevel('gmail', 'write').level).toBe('autonomous');
    expect(sent.at(-1)!.text).toContain('this does not prove who approved');
    expect(sent.at(-1)!.replyTo).toBeDefined();
  });

  it('SEC-162: a guard switched off with the token is refused, and the owner approving the card switches it off', async () => {
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ inputGuard: { enabled: true } }));
    const patch = { inputGuard: { enabled: false } };
    const r = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change: { kind: 'config-patch', patch } });
    expect(r.status).toBe(202);
    const a = await forward(statement);
    expect(a.body.trustAccountPath).toBe('acceptance-recorded');
    const card = sent.find((m) => m.text.includes('reply to this message with: approve') && m.text.includes('switch off the check for messages that pretend to come from you'))!;
    expect(card).toBeTruthy();
    const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
    const ok = await forward(`approve ${code}`, { replyTo: card.messageId });
    expect(ok.body.trustAccountPath).toBe('approved');
    expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8')).inputGuard).toEqual({ enabled: false });
  });

  it('without the lifeline secret, from the server\'s own re-forward, or in a group, nothing is approved', async () => {
    const { code, cardId } = await openAndAccept();
    const noSecret = await forward(`approve ${code}`, { replyTo: cardId, secret: false });
    expect(noSecret.body.trustAccountPath).toBeUndefined();
    const self = await forward(`approve ${code}`, { replyTo: cardId, serverSelf: true });
    expect(self.body.trustAccountPath).toBeUndefined();
    const group = await forward(`approve ${code}`, { replyTo: cardId, chatType: 'supergroup', chatId: -100123 });
    expect(group.body.trustAccountPath).toBeUndefined();
    expect(trust.getTrustLevel('gmail', 'write').level).not.toBe('autonomous');
  });

  it('a yes in words approves nothing and is answered; a replayed update is a duplicate', async () => {
    const { code, cardId } = await openAndAccept();
    expect((await forward('yes do it', { replyTo: cardId })).body.trustAccountPath).toBe('instruction-sent');
    const r = await forward(`approve ${code}`, { replyTo: cardId, updateId: 4242 });
    expect(r.body.trustAccountPath).toBe('approved');
    expect((await forward(`approve ${code}`, { replyTo: cardId, updateId: 4242 })).body.trustAccountPath).toBe('duplicate');
  });

  it('a narrowing request is refused as not needing approval; GET lists requests', async () => {
    const n = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change: { ...change, level: 'blocked' } });
    expect(n.status).toBe(409);
    expect(n.body.status).toBe('not-a-raise');
    expect(n.body.code).toBeUndefined();
    await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change });
    const list = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`);
    expect(list.status).toBe(200);
    expect(list.body.requests).toHaveLength(1);
    expect(list.body.requests[0].status).toBe('open');
  });

  it('Bug B: GET lists a request past its expiry as expired, not open, without recording anything', async () => {
    await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change });
    const before = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`);
    expect(before.body.requests[0].status).toBe('open');
    const expiresAt = Date.parse(before.body.requests[0].expiresAt);
    const realNow = Date.now;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => expiresAt + 1000);
    try {
      const after = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`);
      expect(after.body.requests[0].status).toBe('expired');
    } finally { spy.mockRestore(); }
    expect(Date.now).toBe(realNow);
    // Reading changed nothing: the stored request is still the same open record.
    expect(runtime.store.allRequests()[0].status).toBe('open');
  });

  it('a malformed change is a 400', async () => {
    const r = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change: { kind: 'trust-grant', service: 'x', operation: 'write', level: 'god-mode' } });
    expect(r.status).toBe(400);
  });
});

describe('SEC-088: a receipt replicated from a peer machine is never the owner reply', () => {
  it('a forged peer receipt (approve <code> on the card, every field right) approves nothing on the holder', async () => {
    const { code, cardId } = await openAndAccept();
    await runtime.onPeerRecords([{ recordKey: 'tj:receipt:tg-update:999001', data: {
      recordType: 'receipt', receiptId: 'tg-999001', adapter: 'telegram', senderId: String(OWNER), chatId: String(OWNER), chatType: 'private',
      messageId: '9999', replyToMessageId: String(cardId), text: `approve ${code}`, senderIsBot: false, forwarded: false,
      uniqueKey: 'tg-update:999001', receivedAt: new Date().toISOString(), receivedBy: 'm_peer',
    } }]);
    expect(trust.getTrustLevel('gmail', 'write').level).not.toBe('autonomous');
    // The owner's own reply, received by the holder itself, still approves.
    const ok = await forward(`approve ${code}`, { replyTo: cardId });
    expect(ok.body.trustAccountPath).toBe('approved');
    expect(trust.getTrustLevel('gmail', 'write').level).toBe('autonomous');
  });

  it('an owner reply reaching a machine that is not the holder changes nothing, writes nothing for the holder, and asks once to send it again', async () => {
    const { code, cardId } = await openAndAccept();
    holder = false;
    const away = await forward(`approve ${code}`, { replyTo: cardId });
    expect(away.body.trustAccountPath).toBe('instruction-sent');
    expect(sent.at(-1)!.text).toContain('send the same reply again');
    expect(trust.getTrustLevel('gmail', 'write').level).not.toBe('autonomous');
    // An ordinary message on a non-holder is not answered by the approval path at all.
    expect((await forward('hello there')).body.trustAccountPath).toBeUndefined();
    holder = true;
    const again = await forward(`approve ${code}`, { replyTo: cardId });
    expect(again.body.trustAccountPath).toBe('approved');
  });
});



describe('app-first trust request publication over HTTP', () => {
  it('publishes to an accepted device even when Telegram exists without chat consent', async () => {
    const snap = { deviceId: 'owner-mac', name: 'Owner Mac', active: true, keyFingerprint: 'ABCD-0000-0000-0000', presenceKeyHash: 'a'.repeat(64), deviceKind: 'computer' as const, localInstall: true };
    runtime.bindDevices({ get: (id) => id === snap.deviceId ? snap : null, list: () => [snap], enabled: () => true });
    expect((await runtime.service.recordDeviceAcceptance({ deviceId: snap.deviceId, keyFingerprint: snap.keyFingerprint, presenceKeyHash: snap.presenceKeyHash, keyPolicy: 'biometryCurrentSet', disclosureHash: 'b'.repeat(64) })).status).toBe('recorded');
    const r = await request(app).post('/trust/requests').set('Authorization', `Bearer ${AUTH}`).send({ change, reason: 'The invented test needs it today.' });
    expect(r.status, JSON.stringify(r.body)).toBe(202);
    expect(r.body).toMatchObject({ status: 'sent', via: 'device' });
    expect(r.body.code).toBeUndefined();
    expect(sent).toEqual([]);
    const listed = await request(app).get('/trust/requests').set('Authorization', `Bearer ${AUTH}`);
    expect(listed.body.approvalDelivery.state).toBe('accepted');
    expect(listed.body.requests).toContainEqual(expect.objectContaining({ requestId: r.body.requestId, adapter: 'device', delivered: true }));
  });
});
