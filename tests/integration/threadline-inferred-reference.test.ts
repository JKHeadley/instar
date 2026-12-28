import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { MemoryPrivacy } from '../../src/users/MemoryPrivacy.js';
import { ThreadResumeMap } from '../../src/threadline/ThreadResumeMap.js';
import { ListenerSessionManager } from '../../src/threadline/ListenerSessionManager.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { makeLocalEnvelope } from '../helpers/localEnvelope.js';
import { useHermeticHome } from '../setup/hermetic-home.js';

useHermeticHome();
const PEER = 'a'.repeat(32), AUTH = 'fictional-owner', WARM = 'fictional-warm';
let dir: string, stateDir: string, agent: AgentServer, server: Server;
let listener: ListenerSessionManager, threads: ThreadResumeMap, store: MessageStore, router: MessageRouter;
let token: string, sends: Array<{ threadId: string; inReplyTo?: string }> = [];
let count = 0;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inferred-reference-'));
  stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  const config = { projectName: 'fictional-server', projectDir: dir, stateDir, port: 0, authToken: AUTH,
    requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 2, defaultMaxDurationMinutes: 30, protectedSessions: [] },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {} };
  const privacy = new MemoryPrivacy({ stateDir, instarRoot: dir, agentId: 'fictional-server', config: () => ({ enabled: true }), users: () => [],
    reachable: () => ({ slackAuthorizedIds: ['U1', 'U2'], slackBotUserId: 'BOT' }) });
  token = privacy.issueSessionToken('place-session', { kind: 'place', placeKey: `agent:${PEER}` }, `agent:${PEER}`);
  listener = new ListenerSessionManager(stateDir, AUTH);
  threads = new ThreadResumeMap(stateDir, dir);
  store = new MessageStore(path.join(stateDir, 'messages')); await store.initialize();
  const delivery = new MessageDelivery(new MessageFormatter(), {
    getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
    sendKeys: () => true,
  });
  router = new MessageRouter(store, delivery, { localAgent: 'fictional-server', localMachine: 'fictional-machine', serverUrl: 'http://localhost:0' });
  const relay = { connectionState: 'connected', banSuspected: false, resolveAgent: async () => PEER,
    sendAutoWithThread: (_peer: string, _text: string, threadId: string, _id?: string, _resend?: boolean, inReplyTo?: string) => {
      sends.push({ threadId, ...(inReplyTo !== undefined ? { inReplyTo } : {}) }); return { messageId: `sent-${++count}`, threadId };
    }, awaitRelayAck: async () => ({ status: 'delivered' }), noteUnconfirmedSettled() {}, on: () => {} };
  agent = new AgentServer({ config, state: new StateManager(stateDir), memoryPrivacy: privacy,
    threadResumeMap: threads, listenerManager: listener, messageRouter: router, threadlineRelayClient: relay,
    sessionManager: { listRunningSessions: () => [{ id: 'place-session', tmuxSession: WARM, name: WARM }], getSession: () => null,
      memoryPrivacyStatus: () => ({ enabled: true, multiPerson: true, ownerUserId: null, sandboxReady: true, blocker: null, fix: null, agentSessions: 'own-place' }),
      memoryAudienceKind: () => 'place', isMultiPersonAgent: () => true, linkedPeerReplies: () => 'deliver' },
  } as never);
  await new Promise<void>(resolve => { server = agent.getApp().listen(0, '127.0.0.1', () => resolve()); });
  config.port = (server.address() as { port: number }).port;
});
afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  await agent.stop(); await store.destroy();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'inferred-reference-cleanup' });
});
beforeEach(() => { vi.restoreAllMocks(); sends = []; });
async function incoming(threadId: string, id: string, warm = true, canonical = true) {
  const envelope = makeLocalEnvelope('fictional-peer', 'fictional-server', { threadId, id, body: 'fictional question' });
  await store.save(envelope as never);
  const now = new Date().toISOString();
  await store.saveThread({ id: threadId, subject: 'fictional', participants: [], createdAt: now, lastMessageAt: now,
    messageCount: 1, status: 'active', messageIds: [id] });
  threads.claimOwner(threadId, PEER, { hasStoredMessages: false });
  if (warm) threads.save(threadId, { uuid: '', sessionName: WARM, createdAt: now, savedAt: now, lastAccessedAt: now,
    remoteAgent: PEER, subject: 'fictional', state: 'active', pinned: true, messageCount: 1 });
  if (canonical) listener.appendCanonicalInboxEntry({ from: PEER, senderName: 'Fictional Peer', trustLevel: 'trusted',
    threadId, text: 'fictional question', messageId: id, senderAuthenticated: true });
}
const reply = (threadId: string, extra: Record<string, unknown> = {}) => request(agent.getApp()).post('/threadline/session-reply')
  .set('Authorization', `Bearer ${token}`).send({ threadId, text: 'fictional answer', ...extra });

describe('private inferred authorization through the real reply HTTP route', () => {
  it('reports inferred warm success and retains only local completion after restart', async () => {
    await incoming('warm-success', 'warm-current');
    const res = await reply('warm-success');
    expect(res.status).toBe(200); expect(res.body.sent).toBe(true);
    expect(sends).toEqual([{ threadId: 'warm-success' }]);
    const reopened = new ListenerSessionManager(stateDir, AUTH);
    expect(reopened.hasCanonicalReplyFor('warm-success', 'warm-current')).toBe(true);
    expect(reopened.readCanonicalOutboxEntry(`sent-${count}`)?.inReplyTo).toBeUndefined();
    expect(listener.hasReplyClaim('warm-current')).toBe(false);
  });
  it('a supplied exact reference survives the ordinary HTTP relay send and signed outbox', async () => {
    await incoming('explicit-success', 'exact-current');
    const res = await reply('explicit-success', { inReplyTo: 'exact-current' });
    expect(res.status).toBe(200); expect(res.body.sent).toBe(true);
    expect(sends).toEqual([{ threadId: 'explicit-success', inReplyTo: 'exact-current' }]);
    expect(listener.readCanonicalOutboxEntry(`sent-${count}`)?.inReplyTo).toBe('exact-current');
  });
  it('never strips an explicit stale reference or trusts a caller claim of internal status', async () => {
    await incoming('explicit-stale', 'explicit-current');
    const res = await reply('explicit-stale', { inReplyTo: 'older', authorizationReference: 'explicit-current', replyReferenceInferred: true });
    expect(res.status).toBe(400); expect(res.body.sent).toBe(false); expect(sends).toHaveLength(0);
  });
  it('does not retry an inferred claim conflict', async () => {
    await incoming('claim-work', 'claimed');
    expect(listener.tryClaimReply('claimed', 'another-worker')).toBe(true);
    try {
      const res = await reply('claim-work');
      expect(res.status).toBe(409); expect(sends).toHaveLength(0);
      expect(listener.hasReplyClaim('claimed')).toBe(true);
    } finally { listener.releaseReplyClaim('claimed', 'another-worker'); }
  });
  it('a failed courtesy lookup still permits the ordinary independently authorized route', async () => {
    await incoming('lookup-work', 'lookup-current', false);
    vi.spyOn(router, 'getThread').mockRejectedValue(new Error('fictional lookup unavailable'));
    const res = await reply('lookup-work');
    expect(res.status).toBe(200); expect(res.body.sent).toBe(true);
    expect(sends).toEqual([{ threadId: 'lookup-work' }]);
  });
  it('retries once after a definite missing inferred hint with no exact metadata', async () => {
    await incoming('missing-work', 'missing-canonical', false, false);
    const res = await reply('missing-work');
    expect(res.status).toBe(200); expect(res.body.sent).toBe(true);
    expect(sends).toEqual([{ threadId: 'missing-work' }]);
    expect(listener.readCanonicalOutboxEntry(`sent-${count}`)?.inReplyTo).toBeUndefined();
  });
  it('a stale inferred hint cannot bypass the current warm requirement on retry', async () => {
    await incoming('stale-warm', 'stale-question', true, false);
    listener.appendCanonicalInboxEntry({ from: PEER, senderName: 'Fictional Peer', trustLevel: 'trusted', threadId: 'stale-warm',
      text: 'new fictional question', messageId: 'new-current', senderAuthenticated: true });
    const res = await reply('stale-warm');
    expect(res.status).toBe(400); expect(sends).toHaveLength(0);
  });
});
