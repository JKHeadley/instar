/**
 * A2A backup routes — E2E "feature is alive" tier (docs/specs/a2a-backup-routes.md).
 *
 * Production initialization path: two REAL AgentServers on one machine, each
 * with a REAL `bootstrapThreadline` relay client connected to a REAL in-repo
 * RelayServer. The receiver serves its real `/threadline/health` (fingerprint
 * from its canonical identity, relay state from its live client) and its real
 * `/messages/relay-agent` (MessageRouter + agent token). The sender's gate is
 * resolved exactly as in production — `enabled` omitted, `developmentAgent:
 * true` — and read live per send.
 *
 *  - gate on: a fingerprint-addressed send goes local, logs the
 *    `[a2a-backup] … kind=fingerprint-local` line and counts on the authed /health;
 *  - gate off (`threadline.backupRoutes.enabled: false`, read live): the same
 *    send takes today's path — the relay.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { ThreadResumeMap } from '../../../src/threadline/ThreadResumeMap.js';
import { ThreadLog } from '../../../src/threadline/ThreadLog.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { createThreadMessageRecorder } from '../../../src/threadline/createThreadMessageRecorder.js';
import { withNewAgentFeatures } from '../../../src/config/ConfigDefaults.js';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { MessageStore } from '../../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../../src/messaging/MessageRouter.js';
import { generateAgentToken, deleteAgentToken } from '../../../src/messaging/AgentTokenManager.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

// HOME → temp for every test here: bootstrapThreadline() writes the user-scope
// ~/.claude.json, and this file must never touch the operator's real one.
useHermeticHome();

function configFor(project: TempProject, name: string, auth: string): InstarConfig {
  return {
    projectName: name, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: auth,
    requestTimeoutMs: 5000, version: '0.9.81', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [], monitoring: {}, updates: {}, users: [],
    threadline: { relayEnabled: true },
  } as InstarConfig;
}

const portOf = (s: AgentServer) => (s as unknown as { server: { address(): { port: number } } }).server.address().port;

describe('A2A backup routes — production path is alive', () => {
  let relay: RelayServer;
  let relayUrl: string;
  let recvProject: TempProject;
  let sendProject: TempProject;
  let recvBoot: Awaited<ReturnType<typeof bootstrapThreadline>>;
  let sendBoot: Awaited<ReturnType<typeof bootstrapThreadline>>;
  let recvServer: AgentServer;
  let sendServer: AgentServer;
  let messageStore: MessageStore;
  let senderStore: MessageStore;
  let recorder: ReturnType<typeof createThreadMessageRecorder>;
  let conversationStore: ConversationStore;
  let sendConfig: InstarConfig;
  let recvFp: string;
  let sendUrl: string;
  const RECV = `backup-e2e-recv-${process.pid}`;
  const SEND = `backup-e2e-send-${process.pid}`;
  const AUTH = 'backup-e2e-auth';

  beforeAll(async () => {
    relay = new RelayServer({
      port: 0,
      rateLimitConfig: { perAgentPerMinute: 1000, perAgentPerHour: 10000, perIPPerMinute: 10000, globalPerMinute: 50000, discoveryPerMinute: 100, authAttemptsPerMinute: 100 },
      abuseDetectorConfig: { sybilFirstHourLimit: 10000, sybilSecondHourLimit: 10000, spamUniqueRecipientsPerMinute: 10000 },
    });
    await relay.start();
    relayUrl = `ws://127.0.0.1:${relay.address!.port}/v1/connect`;

    // ── receiver ──
    recvProject = createTempProject();
    recvBoot = await bootstrapThreadline({ agentName: RECV, stateDir: recvProject.stateDir, projectDir: recvProject.dir, port: 4040, relayEnabled: true, relayUrl });
    expect(recvBoot.relayClient?.connectionState).toBe('connected');
    recvFp = recvBoot.relayClient!.fingerprint!.toLowerCase();
    const messagingDir = path.join(recvProject.stateDir, 'messages');
    fs.mkdirSync(messagingDir, { recursive: true });
    messageStore = new MessageStore(messagingDir);
    await messageStore.initialize();
    const delivery = new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false, sendKeys: () => true, getOutputLineCount: () => 100,
    });
    const messageRouter = new MessageRouter(messageStore, delivery, { localAgent: RECV, localMachine: 'test-machine', serverUrl: 'http://localhost:0' });
    generateAgentToken(RECV);
    recvServer = new AgentServer({
      config: configFor(recvProject, RECV, 'recv-auth'),
      sessionManager: createMockSessionManager() as never,
      state: recvProject.state,
      messageRouter,
      handshakeManager: new HandshakeManager(recvProject.stateDir, RECV),
      threadlineRouter: { handleInboundMessage: vi.fn(async () => ({ handled: true, accepted: true, delivered: true, spawned: true, threadId: 't', path: 'cold' })) } as never,
      threadlineRelayClient: recvBoot.relayClient!,
    } as never);
    await recvServer.start();
    const recvPort = portOf(recvServer);
    const health = await (await fetch(`http://127.0.0.1:${recvPort}/threadline/health`)).json() as { fingerprint?: string; relay?: { state?: string } };
    expect(health.fingerprint?.toLowerCase()).toBe(recvFp);
    expect(health.relay?.state).toBe('connected');

    // ── sender ──
    sendProject = createTempProject();
    sendBoot = await bootstrapThreadline({ agentName: SEND, stateDir: sendProject.stateDir, projectDir: sendProject.dir, port: 4041, relayEnabled: true, relayUrl });
    expect(sendBoot.relayClient?.connectionState).toBe('connected');
    fs.mkdirSync(path.join(sendProject.stateDir, 'threadline'), { recursive: true });
    fs.writeFileSync(path.join(sendProject.stateDir, 'threadline', 'known-agents.json'), JSON.stringify({
      agents: [{ name: RECV, port: recvPort, fingerprint: recvFp }],
    }));
    sendConfig = withNewAgentFeatures(configFor(sendProject, SEND, AUTH));
    const threadLog = new ThreadLog(sendProject.stateDir);
    conversationStore = new ConversationStore(sendProject.stateDir);
    senderStore = new MessageStore(path.join(sendProject.stateDir, 'messages'));
    await senderStore.initialize();
    recorder = createThreadMessageRecorder({
      config: sendConfig, threadLog, conversationStore, messageStore: senderStore, onContact: vi.fn(),
    });
    sendServer = new AgentServer({
      threadLog, conversationStore, threadMessageRecorder: recorder,
      threadResumeMap: new ThreadResumeMap(sendProject.stateDir, sendProject.dir, undefined, conversationStore),
      config: sendConfig,
      sessionManager: createMockSessionManager() as never,
      state: sendProject.state,
      threadlineRelayClient: sendBoot.relayClient!,
    } as never);
    await sendServer.start();
    sendUrl = `http://127.0.0.1:${portOf(sendServer)}`;
  }, 60_000);

  afterAll(async () => {
    await sendServer?.stop();
    await recvServer?.stop();
    await sendBoot?.shutdown();
    await recvBoot?.shutdown();
    await recorder?.flushPending();
    await senderStore?.destroy();
    await messageStore?.destroy();
    deleteAgentToken(RECV);
    await relay.stop();
    sendProject?.cleanup();
    recvProject?.cleanup();
  });

  const send = async (body: Record<string, unknown>) => {
    const r = await fetch(`${sendUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${AUTH}` },
      body: JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() as Record<string, unknown> };
  };

  it('gate on (dev agent, enabled omitted): a fingerprint-addressed send goes local, is logged and counted', async () => {
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { logs.push(a.map(String).join(' ')); });
    try {
      const r = await send({ targetAgent: recvFp.toUpperCase(), message: 'hello by fingerprint' });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ success: true, deliveryPath: 'local', resolvedAgent: RECV });
      expect(logs.some((l) => l.startsWith(`[a2a-backup] id=${String(r.body.messageId)} peer=${recvFp} kind=fingerprint-local`))).toBe(true);
    } finally {
      spy.mockRestore();
    }
    const authed = await (await fetch(`${sendUrl}/health`, { headers: { Authorization: `Bearer ${AUTH}` } })).json() as { threadline?: { backupRoutes?: Record<string, number> } };
    expect(authed.threadline?.backupRoutes).toMatchObject({ fingerprintLocal: 1 });
  });

  it('gate off (explicit false, read live): the same send takes today\'s path — the relay', async () => {
    (sendConfig.threadline as Record<string, unknown>).backupRoutes = { enabled: false };
    try {
      const r = await send({ targetAgent: recvFp, message: 'hello by fingerprint, gate off' });
      expect(r.body).toMatchObject({ deliveryPath: 'relay' });
      const authed = await (await fetch(`${sendUrl}/health`, { headers: { Authorization: `Bearer ${AUTH}` } })).json() as { threadline?: { backupRoutes?: Record<string, number> } };
      expect(authed.threadline?.backupRoutes).toMatchObject({ fingerprintLocal: 1, fingerprintToRelay: 0 });
    } finally {
      delete (sendConfig.threadline as Record<string, unknown>).backupRoutes;
    }
  });
  it('no known-agents.json: a fingerprint-addressed send takes the relay AND is counted (ACT-064)', async () => {
    const health = async () =>
      ((await (await fetch(`${sendUrl}/health`, { headers: { Authorization: `Bearer ${AUTH}` } })).json()) as {
        threadline?: { backupRoutes?: Record<string, number> };
      }).threadline?.backupRoutes ?? {};
    const known = path.join(sendProject.stateDir, 'threadline', 'known-agents.json');
    const parked = `${known}.parked`;
    fs.renameSync(known, parked);
    try {
      const before = await health();
      const r = await send({ targetAgent: recvFp, message: 'hello by fingerprint, no known-agents file' });
      expect(r.body).toMatchObject({ deliveryPath: 'relay' });
      const after = await health();
      expect(after.fingerprintToRelay).toBe((before.fingerprintToRelay ?? 0) + 1);
      expect(after.fingerprintLocal).toBe(before.fingerprintLocal);
    } finally {
      fs.renameSync(parked, known);
    }
  });

  async function checkTopicSequence(a: number, b: number | undefined, deliveryPath: 'local' | 'relay') {
    const ids: string[] = [];
    for (const originTopicId of [a, b, b, a, b]) {
      const result = await send({ targetAgent: recvFp, message: `Draft ${ids.length}`, originTopicId, report: true });
      expect(result.body).toMatchObject({ success: true, deliveryPath, threadId: expect.any(String) });
      ids.push(String(result.body.threadId));
    }
    expect(ids[1]).not.toBe(ids[0]);
    expect(ids).toEqual([ids[0], ids[1], ids[1], ids[0], ids[1]]);
  }

  it('keeps both local topics on their own threads without a purpose', async () => {
    await checkTopicSequence(11, 22, 'local');
  }, 20_000);

  async function checkSessionSequence(deliveryPath: 'local' | 'relay') {
    const ids: string[] = [];
    for (const originSessionName of ['draft-copper', 'draft-indigo', 'draft-copper', 'draft-indigo']) {
      const result = await send({ targetAgent: recvFp, originSessionName, message: `Draft ${ids.length}`, report: true });
      expect(result.body).toMatchObject({ success: true, deliveryPath, threadId: expect.any(String) });
      ids.push(String(result.body.threadId));
    }
    expect(ids[1]).not.toBe(ids[0]);
    expect(ids).toEqual([ids[0], ids[1], ids[0], ids[1]]);
    return ids;
  }

  it('keeps two named sessions without a topic on separate local threads without a purpose', async () => {
    await checkSessionSequence('local');
  }, 20_000);

  it('keeps two named sessions without a topic on separate relay threads apart from the preceding topic', async () => {
    const settings = sendConfig.threadline!;
    const previous = settings.backupRoutes;
    settings.backupRoutes = { enabled: false };
    try {
      const topic = await send({ targetAgent: recvFp, originTopicId: 44, message: 'Topic draft', report: true });
      expect(topic.body).toMatchObject({ success: true, deliveryPath: 'relay', threadId: expect.any(String) });
      const ids = await checkSessionSequence('relay');
      expect(ids).not.toContain(topic.body.threadId);
    } finally {
      settings.backupRoutes = previous;
    }
  }, 20_000);

  it('keeps relay sends without a topic separate from a topic without a purpose', async () => {
    const settings = sendConfig.threadline!;
    const previous = settings.backupRoutes;
    settings.backupRoutes = { enabled: false };
    try {
      await checkTopicSequence(33, undefined, 'relay');
    } finally {
      settings.backupRoutes = previous;
    }
  }, 20_000);

  it('keeps the first relay thread across a requested fork on an ordinary agent', async () => {
    sendConfig.developmentAgent = false;
    sendConfig.threadline!.backupRoutes = { enabled: false };
    try {
      const post = (message: string, fork = false) => send({ targetAgent: recvFp, purpose: 'sample work', message, fork, report: true });
      const first = await post('First draft');
      const separate = await post('Separate draft', true);
      const next = await post('Revised draft');
      for (const result of [first, separate, next]) {
        expect(result.body).toMatchObject({ success: true, deliveryPath: 'relay', threadId: expect.any(String) });
      }
      expect(conversationStore.resolveCanonicalThread(recvFp, 'sample-work')).toEqual({ kind: 'found', threadId: first.body.threadId });
      expect(separate.body.threadId).not.toBe(first.body.threadId);
      expect(next.body.threadId).toBe(first.body.threadId);
      await conversationStore.mutate(String(first.body.threadId), draft => ({ ...draft, boundTopicId: 42 }));
      const outside = await post('Unlinked draft');
      expect(outside.body).toMatchObject({ success: true, threadId: expect.any(String) });
      expect(outside.body.threadId).not.toBe(first.body.threadId);
    } finally {
      delete sendConfig.threadline!.backupRoutes;
      sendConfig.developmentAgent = true;
    }
  }, 20_000);
});
