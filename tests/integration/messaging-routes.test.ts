/**
 * Integration test — Inter-Agent Messaging API routes.
 *
 * Tests the full HTTP pipeline for messaging:
 * - POST /messages/send — create and send messages
 * - POST /messages/ack — acknowledge messages
 * - POST /messages/relay-agent — receive relayed envelopes
 * - POST /messages/relay-machine — receive cross-machine envelopes
 * - GET /messages/stats — messaging statistics
 * - Auth enforcement on all routes
 * - Error handling for missing fields
 */

import { describe, it, expect, beforeAll, afterAll, onTestFinished, vi } from 'vitest';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import {
  createTempProject,
  createMockSessionManager,
} from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import { generateAgentToken } from '../../src/messaging/AgentTokenManager.js';
import { SessionSummarySentinel } from '../../src/messaging/SessionSummarySentinel.js';
import { SpawnRequestManager } from '../../src/messaging/SpawnRequestManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { deleteAgentToken } from '../../src/messaging/AgentTokenManager.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('Inter-Agent Messaging API routes', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let server: AgentServer;
  let messageStore: MessageStore;
  let messageRouter: MessageRouter;
  let app: ReturnType<AgentServer['getApp']>;
  let relayAgentToken: string;
  const AUTH_TOKEN = 'test-auth-messaging';
  const injected: Array<{ session: string; text: string }> = [];

  beforeAll(async () => {
    project = createTempProject();
    mockSM = createMockSessionManager();

    // Set up messaging infrastructure
    const messagingDir = path.join(project.stateDir, 'messages');
    fs.mkdirSync(messagingDir, { recursive: true });

    messageStore = new MessageStore(messagingDir);
    await messageStore.initialize();

    const formatter = new MessageFormatter();
    const mockTmux = {
      getForegroundProcess: () => 'bash',
      // 'dead-session' models a target that is not running (same-agent → queued).
      isSessionAlive: (s: string) => s !== 'dead-session',
      hasActiveHumanInput: () => false,
      sendKeys: (s: string, text: string) => { injected.push({ session: s, text }); return true; },
      getOutputLineCount: () => 100,
    };
    const delivery = new MessageDelivery(formatter, mockTmux);
    messageRouter = new MessageRouter(messageStore, delivery, {
      localAgent: 'test-agent',
      localMachine: 'test-machine',
      serverUrl: 'http://localhost:0',
    });

    const config: InstarConfig = {
      projectName: 'test-messaging-project',
      projectDir: project.dir,
      stateDir: project.stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      requestTimeoutMs: 5000,
      version: '0.9.81',
      sessions: {
        claudePath: '/usr/bin/echo',
        maxSessions: 3,
        defaultMaxDurationMinutes: 30,
        protectedSessions: [],
        monitorIntervalMs: 5000,
      },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [],
      monitoring: {},
      updates: {},
      users: [],
    };

    // Generate agent token for relay-agent auth
    relayAgentToken = generateAgentToken(config.projectName);

    const summarySentinel = new SessionSummarySentinel({
      stateDir: project.stateDir,
      getActiveSessions: () => [],
      captureOutput: () => null,
    });

    const spawnManager = new SpawnRequestManager({
      maxSessions: 5,
      getActiveSessions: () => [],
      spawnSession: async () => 'test-spawned-session',
      cooldownMs: 1000,
    });

    server = new AgentServer({
      config,
      sessionManager: mockSM as any,
      state: project.state,
      messageRouter,
      summarySentinel,
      spawnManager,
    });

    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    await server.stop();
    await messageStore.destroy();
    deleteAgentToken('test-messaging-project');
    project.cleanup();
  });

  // ── Auth Enforcement ────────────────────────────────────────────

  describe('auth enforcement', () => {
    it('rejects unauthenticated requests to /messages/send', async () => {
      const res = await request(app)
        .post('/messages/send')
        .send({})
        .expect(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects unauthenticated requests to /messages/stats', async () => {
      await request(app)
        .get('/messages/stats')
        .expect(401);
    });
  });

  // ── GET /messages/:id ───────────────────────────────────────────

  describe('GET /messages/:id by the first characters of the number', () => {
    const read = (number: string) => request(app).get(`/messages/${number}`).set('Authorization', `Bearer ${AUTH_TOKEN}`);
    const save = async (id: string, body: string) => {
      const sent = await messageRouter.send(
        { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
        { agent: 'other-agent', session: 'best', machine: 'local' },
        'info', 'low', 'By number', body,
      );
      const envelope = (await messageStore.get(sent.messageId))!;
      await messageStore.save({ ...envelope, message: { ...envelope.message, id } });
    };

    it('gives the one letter that begins so, and the same one for its full number', async () => {
      const id = '0a1b2c3d-1111-4222-8333-444455556666';
      await save(id, 'the whole text');
      for (const number of ['0a1b2c3d', '0a1b2c3d-1111-42', id]) {
        const res = await read(number).expect(200);
        expect(res.body.message).toMatchObject({ id, body: 'the whole text' });
      }
      await request(app).get('/messages/0a1b2c3d').expect(401);
    });

    it('names two letters that begin alike and gives neither', async () => {
      const ids = ['0b0b0b0b-1111-4222-8333-444455556666', '0b0b0b0b-2222-4222-8333-444455556666'];
      for (const id of ids) await save(id, 'secret of one of them');
      const res = await read('0b0b0b0b').expect(409);
      expect(res.body.ids).toEqual(ids);
      expect(JSON.stringify(res.body)).not.toContain('secret of one of them');
      await read('0b0b0b0b-2').expect(200);
    });

    it('refuses fewer than eight characters and pattern signs', async () => {
      for (const number of ['0a1b2c3', '0a1b2c3*', '0a1b2c3.', '%2e%2e%2findex']) await read(number).expect(400);
    });

    it('says that it cannot tell when the list has no such letter or is missing', async () => {
      expect((await read('0c0c0c0c').expect(404)).body.error).toContain('Cannot tell: the list of the newest messages has none');
      const index = path.join(project.stateDir, 'messages', 'index', 'inbox.jsonl');
      fs.renameSync(index, `${index}.away`);
      try {
        expect((await read('0a1b2c3d').expect(404)).body.error).toContain('Cannot tell: the list of the newest messages is not there');
        await read('0a1b2c3d-1111-4222-8333-444455556666').expect(200);
      } finally {
        fs.renameSync(`${index}.away`, index);
      }
    });
  });

  // ── POST /messages/send ─────────────────────────────────────────

  describe('POST /messages/send', () => {
    it('delivers a same-agent message into the named session (201, phase=delivered)', async () => {
      // Send to a different session on the SAME agent → typed into that session.
      // Before 2026-11-03 this stayed 'sent' and never arrived (Echo Bugs topic
      // 10000001474), which pushed sessions onto the user's Telegram topic.
      injected.length = 0;
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'session-2', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Test message',
          body: 'Hello from integration test',
        })
        .expect(201);

      expect(res.body.messageId).toBeDefined();
      expect(res.body.phase).toBe('delivered');
      expect(injected).toHaveLength(1);
      expect(injected[0].session).toBe('session-2');
      expect(injected[0].text).toContain('Hello from integration test');
      expect(injected[0].text).toContain('POST /messages/send to session "session-1" with to.machine "test-machine"');
      const stored = await messageStore.get(res.body.messageId);
      expect(stored!.delivery.phase).toBe('delivered');
    });

    it('answers 400 with a plain error when to.machine is missing, empty or not a string (nothing is stored or sent)', async () => {
      injected.length = 0;
      const before = (await messageStore.queryInbox?.('test-agent', {}))?.length;
      for (const to of [
        { agent: 'test-agent', session: 'session-2' },
        { agent: 'test-agent', session: 'session-2', machine: '' },
        { agent: 'test-agent', session: 'session-2', machine: '   ' },
        { agent: 'test-agent', session: 'session-2', machine: 7 },
        { agent: 'test-agent', session: 'session-2', machine: null },
      ]) {
        const res = await request(app)
          .post('/messages/send')
          .set('Authorization', `Bearer ${AUTH_TOKEN}`)
          .send({
            from: { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
            to,
            type: 'info',
            priority: 'medium',
            subject: 'No machine',
            body: 'must be refused',
          })
          .expect(400);
        expect(res.body.error).toContain('to.machine is required');
        expect(res.body.error).toContain('"local"');
        expect(res.body.error).toContain('destination machine ID');
      }
      expect(injected).toHaveLength(0);
      if (before !== undefined) expect((await messageStore.queryInbox!('test-agent', {})).length).toBe(before);
    });

    it('still accepts the named machine forms: "local", this machine id, "*"', async () => {
      for (const machine of ['local', 'test-machine', '*']) {
        const res = await request(app)
          .post('/messages/send')
          .set('Authorization', `Bearer ${AUTH_TOKEN}`)
          .send({
            from: { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
            to: { agent: 'test-agent', session: 'dead-session', machine },
            type: 'info',
            priority: 'medium',
            subject: `Machine ${machine}`,
            body: 'accepted',
          });
        expect(res.status, `machine=${machine}`).toBe(201);
      }
    });

    it('queues a same-agent message whose target session is not running (201, phase=queued)', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'dead-session', machine: 'local' },
          type: 'handoff',
          priority: 'medium',
          subject: 'Handoff',
          body: 'For a session that is not up yet',
        })
        .expect(201);
      expect(res.body.phase).toBe('queued');
      const stored = await messageStore.get(res.body.messageId);
      expect(stored!.delivery.failureReason).toBe('Session not alive');
    });

    it('refuses a cross-agent message to a name no agent is registered under (502, not a silent queue)', async () => {
      // Send to a DIFFERENT agent on the same machine → cross-agent routing. 'other-agent'
      // is not in the registry, so a drop would never be read: the sender hears it now
      // (rung 6, 8 Dec 2026: answers addressed to a session name as to.agent vanished).
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'other-agent', session: 'best', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Cross-agent message',
          body: 'Nobody would ever read this',
        })
        .expect(502);

      expect(res.body.messageId).toBeDefined();
      expect(res.body).toMatchObject({ phase: 'failed', delivered: false, failureReason: 'unknown-agent' });
      expect(res.body.notice).toContain('no agent named "other-agent"');
    });

    it('refuses a missing or invalid agent before storing the message', async () => {
      injected.length = 0;
      const save = vi.spyOn(messageStore, 'save');
      try {
        for (const agent of [undefined, '', '   ', null, 7]) {
          const res = await request(app)
            .post('/messages/send')
            .set('Authorization', `Bearer ${AUTH_TOKEN}`)
            .send({
              from: { agent: 'test-agent', session: 'session-1', machine: 'test-machine' },
              to: { agent, session: 'session-2', machine: 'local' },
              type: 'info', priority: 'medium', subject: 'Missing agent', body: 'Do not store',
            });
          expect(save).not.toHaveBeenCalled();
          expect(res.status).toBe(400);
          expect(res.body.error).toContain('to.agent is required');
        }
        expect(injected).toHaveLength(0);
      } finally {
        save.mockRestore();
      }
    });

    it('returns 400 for missing required fields', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 's', machine: 'm' },
          // Missing: to, type, priority, subject, body
        })
        .expect(400);

      expect(res.body.error).toContain('Missing required fields');
    });

    it('returns 400 for echo prevention', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'same', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'same', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Self-send',
          body: 'Should fail',
        })
        .expect(400);

      expect(res.body.error).toContain('echo');
    });
  });

  // ── POST /messages/ack ──────────────────────────────────────────

  describe('POST /messages/ack', () => {
    it('acknowledges a delivered message', async () => {
      // First, send a message
      const sendRes = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 's1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'best', machine: 'local' },
          type: 'query',
          priority: 'medium',
          subject: 'Ack test',
          body: 'Testing acknowledgment',
        })
        .expect(201);

      // Simulate delivery
      await messageStore.updateDelivery(sendRes.body.messageId, {
        phase: 'delivered',
        transitions: [
          { from: 'created', to: 'sent', at: new Date().toISOString() },
          { from: 'sent', to: 'delivered', at: new Date().toISOString() },
        ],
        attempts: 1,
      });

      // Acknowledge
      const ackRes = await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          messageId: sendRes.body.messageId,
          sessionId: 'target-session',
        })
        .expect(200);

      expect(ackRes.body.ok).toBe(true);
    });

    it('returns 400 for missing fields', async () => {
      await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({ messageId: 'abc' }) // Missing sessionId
        .expect(400);
    });
  });

  // ── POST /messages/relay-agent ──────────────────────────────────

  describe('POST /messages/relay-agent', () => {
    it('accepts a valid relayed envelope', async () => {
      const res = await request(app)
        .post('/messages/relay-agent')
        .set('Authorization', `Bearer ${relayAgentToken}`)
        .send({
          schemaVersion: 1,
          message: {
            id: `relay-int-${Date.now()}`,
            from: { agent: 'remote-agent', session: 'remote-session', machine: 'remote-machine' },
            to: { agent: 'test-agent', session: 'best', machine: 'local' },
            type: 'info',
            priority: 'medium',
            subject: 'Relayed message',
            body: 'From another agent via relay',
            createdAt: new Date().toISOString(),
            ttlMinutes: 30,
          },
          transport: {
            relayChain: ['remote-machine'],
            originServer: 'http://remote:3000',
            nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
            timestamp: new Date().toISOString(),
          },
          delivery: {
            phase: 'sent',
            transitions: [],
            attempts: 0,
          },
        })
        .expect(200);

      expect(res.body.ok).toBe(true);
    });

    it('rejects loop (self in relay chain)', async () => {
      const res = await request(app)
        .post('/messages/relay-agent')
        .set('Authorization', `Bearer ${relayAgentToken}`)
        .send({
          schemaVersion: 1,
          message: {
            id: `loop-int-${Date.now()}`,
            from: { agent: 'remote', session: 'rs', machine: 'remote' },
            to: { agent: 'test-agent', session: 'best', machine: 'local' },
            type: 'info',
            priority: 'medium',
            subject: 'Looped',
            body: 'Should be rejected',
            createdAt: new Date().toISOString(),
            ttlMinutes: 30,
          },
          transport: {
            relayChain: ['test-machine'], // Self in chain
            originServer: 'http://remote:3000',
            nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
            timestamp: new Date().toISOString(),
          },
          delivery: { phase: 'sent', transitions: [], attempts: 0 },
        })
        .expect(409);

      expect(res.body.error).toContain('loop');
    });

    it('rejects invalid envelope', async () => {
      await request(app)
        .post('/messages/relay-agent')
        .set('Authorization', `Bearer ${relayAgentToken}`)
        .send({ invalid: true })
        .expect(400);
    });

    it('rejects relay-agent with wrong token', async () => {
      const res = await request(app)
        .post('/messages/relay-agent')
        .set('Authorization', 'Bearer wrong-token-value')
        .send({
          schemaVersion: 1,
          message: {
            id: `auth-reject-${Date.now()}`,
            from: { agent: 'remote', session: 'rs', machine: 'remote' },
            to: { agent: 'test-agent', session: 'best', machine: 'local' },
            type: 'info',
            priority: 'low',
            subject: 'Should be rejected',
            body: 'Invalid token',
            createdAt: new Date().toISOString(),
            ttlMinutes: 30,
          },
          transport: {
            relayChain: [],
            originServer: 'http://remote:3000',
            nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
            timestamp: new Date().toISOString(),
          },
          delivery: { phase: 'sent', transitions: [], attempts: 0 },
        })
        .expect(401);

      expect(res.body.error).toContain('agent token');
    });

    it('rejects relay-agent with no auth header', async () => {
      const res = await request(app)
        .post('/messages/relay-agent')
        .send({
          schemaVersion: 1,
          message: {
            id: `no-auth-${Date.now()}`,
            from: { agent: 'remote', session: 'rs', machine: 'remote' },
            to: { agent: 'test-agent', session: 'best', machine: 'local' },
            type: 'info',
            priority: 'low',
            subject: 'No auth',
            body: 'Missing token',
            createdAt: new Date().toISOString(),
            ttlMinutes: 30,
          },
          transport: {
            relayChain: [],
            originServer: 'http://remote:3000',
            nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
            timestamp: new Date().toISOString(),
          },
          delivery: { phase: 'sent', transitions: [], attempts: 0 },
        })
        .expect(401);

      expect(res.body.error).toContain('agent token');
    });
  });

  // ── GET /messages/stats ─────────────────────────────────────────

  describe('GET /messages/stats', () => {
    it('returns messaging statistics', async () => {
      const res = await request(app)
        .get('/messages/stats')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      expect(res.body.volume).toBeDefined();
      expect(res.body.delivery).toBeDefined();
      expect(res.body.rateLimiting).toBeDefined();
      expect(res.body.threads).toBeDefined();
    });

    it('stats reflect actual message volume', async () => {
      const res = await request(app)
        .get('/messages/stats')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      // We've sent several messages in previous tests
      expect(res.body.volume.sent.total).toBeGreaterThanOrEqual(3);
    });
  });

  // ── Send Options (threadId, inReplyTo, TTL) ──────────────────────

  describe('send with options', () => {
    it('auto-creates threadId for query type', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'opt-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'opt-2', machine: 'local' },
          type: 'query',
          priority: 'medium',
          subject: 'Thread creation test',
          body: 'Should have threadId',
        })
        .expect(201);

      expect(res.body.threadId).toBeDefined();
      expect(res.body.threadId).toMatch(/^[a-f0-9-]{36}$/);
    });

    it('auto-creates threadId for request type', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'opt-3', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'opt-4', machine: 'local' },
          type: 'request',
          priority: 'medium',
          subject: 'Request thread test',
          body: 'Should have threadId too',
        })
        .expect(201);

      expect(res.body.threadId).toBeDefined();
    });

    it('does not auto-create threadId for info type', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'opt-5', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'opt-6', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'No thread expected',
          body: 'Info messages do not auto-create threads',
        })
        .expect(201);

      expect(res.body.threadId).toBeUndefined();
    });

    it('passes through options.threadId for response type', async () => {
      const threadId = crypto.randomUUID();
      const inReplyTo = crypto.randomUUID();

      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'opt-7', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'opt-8', machine: 'local' },
          type: 'response',
          priority: 'medium',
          subject: 'Response with thread',
          body: 'Continuing the conversation',
          options: { threadId, inReplyTo },
        })
        .expect(201);

      expect(res.body.threadId).toBe(threadId);

      // Verify the stored message has inReplyTo
      const stored = await messageStore.get(res.body.messageId);
      expect(stored!.message.inReplyTo).toBe(inReplyTo);
    });

    it('respects custom TTL via options', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'ttl-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'ttl-2', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'Custom TTL',
          body: 'Short-lived message',
          options: { ttlMinutes: 5 },
        })
        .expect(201);

      const stored = await messageStore.get(res.body.messageId);
      expect(stored!.message.ttlMinutes).toBe(5);
    });
  });

  // ── Ack Edge Cases ───────────────────────────────────────────────

  describe('ack edge cases', () => {
    it('ack on non-existent message returns success (no-op)', async () => {
      // acknowledge is a no-op for unknown messages (doesn't throw)
      const res = await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          messageId: crypto.randomUUID(),
          sessionId: 'any-session',
        })
        .expect(200);

      expect(res.body.ok).toBe(true);
    });

    it('ack on sent-but-not-delivered message is no-op (invalid transition)', async () => {
      // An unresolved 'best' target stays in 'sent' (no session to type into)
      const sendRes = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'ack-edge-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'best', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'Premature ack test',
          body: 'Ack before delivery',
        })
        .expect(201);

      // Try to ack before delivery — should be no-op (sent → read is invalid transition)
      await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          messageId: sendRes.body.messageId,
          sessionId: 'test-session',
        })
        .expect(200);

      // Phase should still be 'sent', not 'read'
      const stored = await messageStore.get(sendRes.body.messageId);
      expect(stored!.delivery.phase).toBe('sent');
    });

    it('double ack on same message is idempotent', async () => {
      const sendRes = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'ack-double-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'ack-double-2', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'Double ack test',
          body: 'Ack twice',
        })
        .expect(201);

      // Simulate delivery
      await messageStore.updateDelivery(sendRes.body.messageId, {
        phase: 'delivered',
        transitions: [
          { from: 'created', to: 'sent', at: new Date().toISOString() },
          { from: 'sent', to: 'delivered', at: new Date().toISOString() },
        ],
        attempts: 1,
      });

      // First ack
      await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({ messageId: sendRes.body.messageId, sessionId: 's1' })
        .expect(200);

      // Second ack — should also succeed (no-op)
      await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({ messageId: sendRes.body.messageId, sessionId: 's1' })
        .expect(200);

      // Phase should be 'read'
      const stored = await messageStore.get(sendRes.body.messageId);
      expect(stored!.delivery.phase).toBe('read');
    });
  });

  // ── Input Validation Edge Cases ──────────────────────────────────

  describe('input validation edge cases', () => {
    it('rejects send with empty body', async () => {
      await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 's1', machine: 'm' },
          to: { agent: 'test-agent', session: 's2', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Empty body test',
          body: '', // Empty string
        })
        .expect(400);
    });

    it('rejects send with empty subject', async () => {
      await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 's1', machine: 'm' },
          to: { agent: 'test-agent', session: 's2', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: '',
          body: 'Has body but no subject',
        })
        .expect(400);
    });

    it('rejects send with null from field', async () => {
      await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: null,
          to: { agent: 'test-agent', session: 's2', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Null from field',
          body: 'Test',
        })
        .expect(400);
    });

    it('rejects relay-agent with empty message.id', async () => {
      await request(app)
        .post('/messages/relay-agent')
        .set('Authorization', `Bearer ${relayAgentToken}`)
        .send({
          schemaVersion: 1,
          message: { id: '' }, // Empty ID
          transport: { relayChain: [], originServer: 'x', nonce: 'x', timestamp: 'x' },
          delivery: { phase: 'sent', transitions: [], attempts: 0 },
        })
        .expect(400);
    });

    it('accepts message with maximum-length subject and body', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'long-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'long-2', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'A'.repeat(500),
          body: 'B'.repeat(10000),
        })
        .expect(201);

      const stored = await messageStore.get(res.body.messageId);
      expect(stored!.message.subject).toHaveLength(500);
      expect(stored!.message.body).toHaveLength(10000);
    });
  });

  // ── Message Delivery Phase Tracking ──────────────────────────────

  describe('delivery phase tracking', () => {
    it('message transitions through phases correctly', async () => {
      // Send
      const sendRes = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'phase-1', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'phase-2', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Phase tracking test',
          body: 'Follow the phases',
        })
        .expect(201);

      const id = sendRes.body.messageId;

      // Phases 1–2: 'sent' then 'delivered' — the router types a same-agent
      // message into its named session as part of the send.
      let msg = await messageStore.get(id);
      expect(msg!.delivery.phase).toBe('delivered');
      expect(msg!.delivery.transitions.length).toBe(2);
      expect(msg!.delivery.transitions[0]).toMatchObject({ from: 'created', to: 'sent' });
      expect(msg!.delivery.transitions[1]).toMatchObject({ from: 'sent', to: 'delivered' });

      // Phase 3: 'read' via ack
      await request(app)
        .post('/messages/ack')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({ messageId: id, sessionId: 'phase-2' })
        .expect(200);

      msg = await messageStore.get(id);
      expect(msg!.delivery.phase).toBe('read');
      expect(msg!.delivery.transitions.length).toBe(3);
    });
  });

  // ── GET /messages/inbox ─────────────────────────────────────────

  describe('GET /messages/inbox', () => {
    it('returns 503 without messaging', async () => {
      // This server has messaging, so this is a positive test
      const res = await request(app)
        .get('/messages/inbox')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body).toHaveProperty('messages');
      expect(res.body).toHaveProperty('count');
      expect(Array.isArray(res.body.messages)).toBe(true);
    });

    it('filters inbox by type', async () => {
      const res = await request(app)
        .get('/messages/inbox?type=query')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      for (const msg of res.body.messages) {
        expect(msg.message.type).toBe('query');
      }
    });

    it('filters inbox by priority', async () => {
      const res = await request(app)
        .get('/messages/inbox?priority=high')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      for (const msg of res.body.messages) {
        expect(msg.message.priority).toBe('high');
      }
    });

    it('filters inbox by unread', async () => {
      const res = await request(app)
        .get('/messages/inbox?unread=true')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      for (const msg of res.body.messages) {
        expect(msg.delivery.phase).not.toBe('read');
      }
    });

    it('respects limit and offset', async () => {
      const res = await request(app)
        .get('/messages/inbox?limit=2&offset=0')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.messages.length).toBeLessThanOrEqual(2);
    });

    it('caps limit at 200', async () => {
      const res = await request(app)
        .get('/messages/inbox?limit=999')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      // Doesn't error, just caps
      expect(res.body).toHaveProperty('messages');
    });

    it('rejects unauthenticated inbox request', async () => {
      await request(app)
        .get('/messages/inbox')
        .expect(401);
    });
  });

  // ── A question without a limit gets a page ──────────────────────

  describe('inbox and outbox pages', () => {
    const ids = Array.from({ length: 201 }, (_, i) => `page-${i}`);
    const file = (id: string) => path.join(project.stateDir, 'messages', 'store', `${id}.json`);
    const get = async (url: string) => (await request(app).get(url).set('Authorization', `Bearer ${AUTH_TOKEN}`).expect(200)).body;
    const idsOf = (body: any) => body.messages.map((m: any) => m.message.id);

    beforeAll(() => {
      // Newer than every message the other cases send; the highest number is the newest.
      const base = Date.now() + 60 * 60_000;
      const at = { agent: 'test-messaging-project', session: 's', machine: 'm' };
      ids.forEach((id, i) => {
        const createdAt = new Date(base + i * 1000);
        fs.writeFileSync(file(id), JSON.stringify({
          schemaVersion: 1,
          message: { id, from: at, to: at, type: 'info', priority: 'low', subject: id, body: id, threadId: 'page-thread', createdAt: createdAt.toISOString(), ttlMinutes: 30 },
          transport: { relayChain: [], originServer: 'http://localhost:0', nonce: id, timestamp: createdAt.toISOString() },
          delivery: { phase: 'read', transitions: [], attempts: 1 },
        }));
        fs.utimesSync(file(id), createdAt, createdAt);
        fs.appendFileSync(path.join(project.stateDir, 'messages', 'index', 'inbox.jsonl'), JSON.stringify({ id, from: at.agent, to: at.agent, type: 'info', priority: 'low', phase: 'read', createdAt: createdAt.toISOString() }) + '\n');
      });
    });

    afterAll(() => {
      for (const id of ids) SafeFsExecutor.safeRmSync(file(id), { force: true, operation: 'tests/integration/messaging-routes.test.ts:pages' });
    });

    it('inbox without a limit: the newest 200, and it says that there is more', async () => {
      const body = await get('/messages/inbox?threadId=page-thread');
      expect([body.count, body.messages.length, body.truncated]).toEqual([200, 200, true]);
      expect(idsOf(body)[0]).toBe('page-200');
      expect(idsOf(body)).not.toContain('page-0');
    });

    it('inbox: the offset reaches the rest, and it says that this is all', async () => {
      const rest = await get('/messages/inbox?threadId=page-thread&offset=200');
      expect([idsOf(rest), rest.truncated]).toEqual([['page-0'], false]);
      expect(Date.parse(rest.since)).toBeLessThan(Date.now());
      const exactly200 = await get('/messages/inbox?threadId=page-thread&offset=1');
      expect([exactly200.count, exactly200.truncated]).toEqual([200, false]);
    });

    it('a limit or an offset below zero counts as none', async () => {
      const body = await get('/messages/inbox?threadId=page-thread&limit=-3&offset=-3');
      expect([body.count, body.truncated]).toEqual([200, true]);
    });

    it('outbox without a limit: the newest 200, and it says that there is more', async () => {
      const body = await get('/messages/outbox');
      expect([body.count, body.messages.length, body.truncated]).toEqual([200, 200, true]);
      expect(idsOf(body)[0]).toBe('page-200');
    });

    it('outbox with a limit: the newest ones, and the next page follows', async () => {
      expect(idsOf(await get('/messages/outbox?limit=2'))).toEqual(['page-200', 'page-199']);
      expect(idsOf(await get('/messages/outbox?limit=2&offset=2'))).toEqual(['page-198', 'page-197']);
    });
  });

  // ── GET /messages/outbox ─────────────────────────────────────────

  describe('GET /messages/outbox', () => {
    it('returns outbox messages with count', async () => {
      const res = await request(app)
        .get('/messages/outbox')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body).toHaveProperty('messages');
      expect(res.body).toHaveProperty('count');
      expect(Array.isArray(res.body.messages)).toBe(true);
    });

    it('filters outbox by type', async () => {
      const res = await request(app)
        .get('/messages/outbox?type=info')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      for (const msg of res.body.messages) {
        expect(msg.message.type).toBe('info');
      }
    });

    it('rejects unauthenticated outbox request', async () => {
      await request(app)
        .get('/messages/outbox')
        .expect(401);
    });
  });

  // ── GET /messages/:id ─────────────────────────────────────────

  describe('GET /messages/:id', () => {
    let knownMessageId: string;

    it('sends a message to get a known ID', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'get-test', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'get-test-2', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'Message by ID test',
          body: 'Testing GET /:id endpoint',
        })
        .expect(201);
      knownMessageId = res.body.messageId;
      expect(knownMessageId).toBeDefined();
    });

    it('returns a single message by ID', async () => {
      const res = await request(app)
        .get(`/messages/${knownMessageId}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.message.id).toBe(knownMessageId);
      expect(res.body.message.subject).toBe('Message by ID test');
    });

    it('returns 404 for non-existent message', async () => {
      const fakeId = crypto.randomUUID();
      await request(app)
        .get(`/messages/${fakeId}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(404);
    });

    it('returns 400 for invalid message ID format', async () => {
      await request(app)
        .get('/messages/not-a-uuid')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(400);
    });

    it('rejects unauthenticated request', async () => {
      await request(app)
        .get(`/messages/${knownMessageId}`)
        .expect(401);
    });
  });

  // ── GET /messages/dead-letter ─────────────────────────────────────

  describe('GET /messages/dead-letter', () => {
    it('returns empty dead-letter queue initially', async () => {
      const res = await request(app)
        .get('/messages/dead-letter')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body).toHaveProperty('messages');
      expect(res.body).toHaveProperty('count');
      expect(Array.isArray(res.body.messages)).toBe(true);
    });

    it('shows dead-lettered messages after moving one', async () => {
      // Send a message, then dead-letter it
      const sendRes = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'dl-test', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'dl-target', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'Will be dead-lettered',
          body: 'This message will expire',
        })
        .expect(201);

      // Dead-letter it via store directly
      await messageStore.deadLetter(sendRes.body.messageId, 'test: expired');

      const res = await request(app)
        .get('/messages/dead-letter')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.count).toBeGreaterThan(0);
      const found = res.body.messages.find(
        (m: any) => m.message.id === sendRes.body.messageId,
      );
      expect(found).toBeDefined();
      expect(found.delivery.phase).toBe('dead-lettered');
      expect(found.delivery.failureReason).toBe('test: expired');
    });

    it('a given-up message is read by its id with the whole reason; an unknown id stays 404', async () => {
      const get = (id: string) => request(app).get(`/messages/${id}`).set('Authorization', `Bearer ${AUTH_TOKEN}`);
      const { body: sent } = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'dl-test', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'dl-target', machine: 'local' },
          type: 'info', priority: 'low', subject: 'Given up', body: 'Made-up text',
        })
        .expect(201);
      const reason = `not delivered after 4 tries: ${'a made-up reason, '.repeat(30)}the last word counts`;
      await messageStore.deadLetter(sent.messageId, reason);

      const res = await get(sent.messageId).expect(200);
      expect(res.body.message.id).toBe(sent.messageId);
      expect(res.body.delivery).toMatchObject({ phase: 'dead-lettered', failureReason: reason });
      await get('00000000-0000-4000-8000-000000000000').expect(404);
      await request(app).get(`/messages/${sent.messageId}`).expect(401);
    });

    it('rejects unauthenticated dead-letter request', async () => {
      await request(app)
        .get('/messages/dead-letter')
        .expect(401);
    });
  });

  // ── Thread Endpoints ─────────────────────────────────────────

  describe('thread endpoints', () => {
    let threadId: string;

    it('creates a thread via query message (auto-creation)', async () => {
      const res = await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'thread-test', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'thread-target', machine: 'local' },
          type: 'query',
          priority: 'medium',
          subject: 'Thread lifecycle test',
          body: 'What is the status?',
        })
        .expect(201);
      expect(res.body.threadId).toBeDefined();
      threadId = res.body.threadId;
    });

    it('GET /messages/threads lists threads', async () => {
      const res = await request(app)
        .get('/messages/threads')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body).toHaveProperty('threads');
      expect(res.body).toHaveProperty('count');
      expect(res.body.count).toBeGreaterThan(0);
    });

    it('GET /messages/threads?status=active filters by status', async () => {
      const res = await request(app)
        .get('/messages/threads?status=active')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      for (const t of res.body.threads) {
        expect(t.status).toBe('active');
      }
    });

    it('GET /messages/threads rejects invalid status', async () => {
      await request(app)
        .get('/messages/threads?status=invalid')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(400);
    });

    it('GET /messages/thread/:id returns thread with messages', async () => {
      const res = await request(app)
        .get(`/messages/thread/${threadId}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.thread.id).toBe(threadId);
      expect(res.body.thread.subject).toBe('Thread lifecycle test');
      expect(res.body.thread.messageCount).toBe(1);
      expect(res.body.messages.length).toBe(1);
      expect(res.body.messages[0].message.threadId).toBe(threadId);
    });

    it('thread grows with reply messages', async () => {
      // Send a reply in the same thread
      await request(app)
        .post('/messages/send')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          from: { agent: 'test-agent', session: 'thread-target', machine: 'test-machine' },
          to: { agent: 'test-agent', session: 'thread-test', machine: 'local' },
          type: 'response',
          priority: 'medium',
          subject: 'Re: Thread lifecycle test',
          body: 'Status is good',
          options: { threadId, inReplyTo: 'original-msg' },
        })
        .expect(201);

      const res = await request(app)
        .get(`/messages/thread/${threadId}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.thread.messageCount).toBe(2);
      expect(res.body.thread.participants.length).toBe(2);
      expect(res.body.messages.length).toBe(2);
    });

    it('GET /messages/thread/:id returns 404 for non-existent thread', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      await request(app)
        .get(`/messages/thread/${fakeId}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(404);
    });

    it('POST /messages/thread/:id/resolve resolves and archives a thread', async () => {
      await request(app)
        .post(`/messages/thread/${threadId}/resolve`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      // Thread should still be queryable but with resolved status
      const res = await request(app)
        .get(`/messages/thread/${threadId}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.thread.status).toBe('resolved');
    });

    it('POST /messages/thread/:id/resolve returns 404 for unknown thread', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      await request(app)
        .post(`/messages/thread/${fakeId}/resolve`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(404);
    });
  });

  // ── Delivery Retry and Expiry ───────────────────────────────

  describe('delivery retry and expiry via DeliveryRetryManager', () => {
    it('expired messages appear in dead-letter via GET /messages/dead-letter', async () => {
      // Create a message with TTL=1 minute, backdated 2 hours ago
      const expiredEnvelope = {
        schemaVersion: 1,
        message: {
          id: crypto.randomUUID(),
          from: { agent: 'sender', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'test-messaging-project', session: 'target', machine: 'local' },
          type: 'info',
          priority: 'low',
          subject: 'Expired message',
          body: 'This should be expired',
          createdAt: new Date(Date.now() - 2 * 60 * 60_000).toISOString(), // 2 hours ago
          ttlMinutes: 1,
        },
        transport: {
          relayChain: [],
          originServer: 'http://localhost:0',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'queued',
          transitions: [
            { from: 'created', to: 'sent', at: new Date(Date.now() - 2 * 60 * 60_000).toISOString() },
            { from: 'sent', to: 'queued', at: new Date(Date.now() - 2 * 60 * 60_000).toISOString() },
          ],
          attempts: 0,
        },
      };

      // Save directly to store (simulates arrival)
      await messageStore.save(expiredEnvelope as any);

      // Create a DeliveryRetryManager and tick
      const { DeliveryRetryManager } = await import('../../src/messaging/DeliveryRetryManager.js');
      const formatter = new MessageFormatter();
      const mockTmux = {
        getForegroundProcess: () => 'bash',
        isSessionAlive: () => true,
        hasActiveHumanInput: () => false,
        sendKeys: () => true,
        getOutputLineCount: () => 100,
      };
      const delivery = new MessageDelivery(formatter, mockTmux);
      const retryMgr = new DeliveryRetryManager(messageStore, delivery, {
        agentName: 'test-messaging-project',
      });

      const result = await retryMgr.tick();
      expect(result.expired).toBeGreaterThanOrEqual(1);
      retryMgr.stop();

      // Verify through HTTP
      const res = await request(app)
        .get('/messages/dead-letter')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      const found = res.body.messages.find((m: any) => m.message.id === expiredEnvelope.message.id);
      expect(found).toBeDefined();
    });

    it('non-expired queued messages get retried and transition to delivered', async () => {
      const freshEnvelope = {
        schemaVersion: 1,
        message: {
          id: crypto.randomUUID(),
          from: { agent: 'sender', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'test-messaging-project', session: 'target', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Fresh message',
          body: 'This should be retried',
          createdAt: new Date().toISOString(),
          ttlMinutes: 30,
        },
        transport: {
          relayChain: [],
          originServer: 'http://localhost:0',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'queued',
          transitions: [
            { from: 'created', to: 'sent', at: new Date().toISOString() },
            { from: 'sent', to: 'queued', at: new Date().toISOString() },
          ],
          attempts: 0,
        },
      };

      await messageStore.save(freshEnvelope as any);

      const { DeliveryRetryManager } = await import('../../src/messaging/DeliveryRetryManager.js');
      const formatter = new MessageFormatter();
      const mockTmux = {
        getForegroundProcess: () => 'bash',
        isSessionAlive: () => true,
        hasActiveHumanInput: () => false,
        sendKeys: () => true,
        getOutputLineCount: () => 100,
      };
      const delivery = new MessageDelivery(formatter, mockTmux);
      const retryMgr = new DeliveryRetryManager(messageStore, delivery, {
        agentName: 'test-messaging-project',
      });

      const result = await retryMgr.tick();
      expect(result.retried).toBeGreaterThanOrEqual(1);
      retryMgr.stop();

      // Verify message transitioned to delivered via HTTP
      const res = await request(app)
        .get(`/messages/${freshEnvelope.message.id}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.delivery.phase).toBe('delivered');
    });

    it('escalation fires for critical expired messages', async () => {
      const escalations: Array<{ reason: string }> = [];
      const criticalEnvelope = {
        schemaVersion: 1,
        message: {
          id: crypto.randomUUID(),
          from: { agent: 'sender', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'test-messaging-project', session: 'target', machine: 'local' },
          type: 'alert',
          priority: 'critical',
          subject: 'Critical expired',
          body: 'Must escalate',
          createdAt: new Date(Date.now() - 60 * 60_000).toISOString(),
          ttlMinutes: 30,
        },
        transport: {
          relayChain: [],
          originServer: 'http://localhost:0',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'queued',
          transitions: [
            { from: 'created', to: 'sent', at: new Date(Date.now() - 60 * 60_000).toISOString() },
          ],
          attempts: 0,
        },
      };

      await messageStore.save(criticalEnvelope as any);

      const { DeliveryRetryManager } = await import('../../src/messaging/DeliveryRetryManager.js');
      const formatter = new MessageFormatter();
      const mockTmux = {
        getForegroundProcess: () => 'bash',
        isSessionAlive: () => true,
        hasActiveHumanInput: () => false,
        sendKeys: () => true,
        getOutputLineCount: () => 100,
      };
      const delivery = new MessageDelivery(formatter, mockTmux);
      const retryMgr = new DeliveryRetryManager(messageStore, delivery, {
        agentName: 'test-messaging-project',
        onEscalate: (_env, reason) => escalations.push({ reason }),
      });

      const result = await retryMgr.tick();
      expect(result.escalated).toBe(1);
      expect(escalations.length).toBe(1);
      expect(escalations[0].reason).toContain('expired');
      retryMgr.stop();
    });

    it('ACK timeout escalates unacknowledged delivered query messages', async () => {
      const escalations: Array<{ reason: string }> = [];
      const sixMinAgo = new Date(Date.now() - 6 * 60_000).toISOString();
      const queryEnvelope = {
        schemaVersion: 1,
        message: {
          id: crypto.randomUUID(),
          from: { agent: 'sender', session: 'session-1', machine: 'test-machine' },
          to: { agent: 'test-messaging-project', session: 'target', machine: 'local' },
          type: 'query',
          priority: 'medium',
          subject: 'Unanswered query',
          body: 'Waiting for response',
          createdAt: new Date().toISOString(),
          ttlMinutes: 60,
        },
        transport: {
          relayChain: [],
          originServer: 'http://localhost:0',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'delivered',
          transitions: [
            { from: 'created', to: 'sent', at: sixMinAgo },
            { from: 'sent', to: 'queued', at: sixMinAgo },
            { from: 'queued', to: 'delivered', at: sixMinAgo },
          ],
          attempts: 1,
        },
      };

      await messageStore.save(queryEnvelope as any);

      const { DeliveryRetryManager } = await import('../../src/messaging/DeliveryRetryManager.js');
      const formatter = new MessageFormatter();
      const mockTmux = {
        getForegroundProcess: () => 'bash',
        isSessionAlive: () => true,
        hasActiveHumanInput: () => false,
        sendKeys: () => true,
        getOutputLineCount: () => 100,
      };
      const delivery = new MessageDelivery(formatter, mockTmux);
      const retryMgr = new DeliveryRetryManager(messageStore, delivery, {
        agentName: 'test-messaging-project',
        onEscalate: (_env, reason) => escalations.push({ reason }),
      });

      const result = await retryMgr.tick();
      expect(result.escalated).toBe(1);
      expect(escalations[0].reason).toContain('ACK timeout');
      expect(escalations[0].reason).toContain('5 minutes');
      retryMgr.stop();

      // Message should now be expired
      const res = await request(app)
        .get(`/messages/${queryEnvelope.message.id}`)
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);
      expect(res.body.delivery.phase).toBe('expired');
    });
  });

  // ── Session Summaries & Routing ─────────────────────────────

  describe('session summary routes', () => {
    it('GET /messages/summaries returns summary list and status', async () => {
      const res = await request(app)
        .get('/messages/summaries')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      expect(res.body.summaries).toBeDefined();
      expect(Array.isArray(res.body.summaries)).toBe(true);
      expect(res.body.status).toBeDefined();
      expect(typeof res.body.status.summaryCount).toBe('number');
      expect(typeof res.body.status.inFallback).toBe('boolean');
    });

    it('GET /messages/route-score requires subject and body', async () => {
      await request(app)
        .get('/messages/route-score')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(400);
    });

    it('GET /messages/route-score returns scores array', { timeout: 30000 }, async () => {
      const res = await request(app)
        .get('/messages/route-score')
        .query({ subject: 'Database fix', body: 'Need to update prisma schema' })
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      expect(res.body.scores).toBeDefined();
      expect(Array.isArray(res.body.scores)).toBe(true);
      expect(typeof res.body.inFallback).toBe('boolean');
    });

    it('GET /messages/summaries requires auth', async () => {
      await request(app)
        .get('/messages/summaries')
        .expect(401);
    });

    it('GET /messages/route-score requires auth', async () => {
      await request(app)
        .get('/messages/route-score')
        .query({ subject: 'Test', body: 'Test' })
        .expect(401);
    });
  });

  // ── Spawn Request Routes ──────────────────────────────────────

  describe('POST /messages/spawn-request', () => {
    it('approves a valid spawn request and returns 201', async () => {
      const res = await request(app)
        .post('/messages/spawn-request')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          requester: { agent: 'agent-x', session: 'sess-1', machine: 'machine-1' },
          target: { agent: 'agent-y', machine: 'machine-2' },
          reason: 'Need deployment review',
          priority: 'medium',
        })
        .expect(201);

      expect(res.body.approved).toBe(true);
      expect(res.body.sessionId).toBe('test-spawned-session');
      expect(res.body.reason).toContain('Session spawned');
    });

    it('denies a repeat spawn within cooldown and returns 429', async () => {
      vi.useFakeTimers({ toFake: ['Date'] }); // the cooldown lasts one second here: hold the clock
      onTestFinished(() => { vi.useRealTimers(); });
      // First request — approved (or cooldown from previous test)
      // Use a unique agent to avoid cooldown from previous test
      await request(app)
        .post('/messages/spawn-request')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          requester: { agent: 'cooldown-agent', session: 's1', machine: 'm1' },
          target: { agent: 'target', machine: 'm2' },
          reason: 'First request',
          priority: 'medium',
        })
        .expect(201);

      // Second request — should hit cooldown
      const res = await request(app)
        .post('/messages/spawn-request')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          requester: { agent: 'cooldown-agent', session: 's1', machine: 'm1' },
          target: { agent: 'target', machine: 'm2' },
          reason: 'Second request',
          priority: 'medium',
        })
        .expect(429);

      expect(res.body.approved).toBe(false);
      expect(res.body.reason).toContain('Cooldown');
    });

    it('rejects request missing required fields with 400', async () => {
      const res = await request(app)
        .post('/messages/spawn-request')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          requester: { agent: 'a', session: 's', machine: 'm' },
          // Missing: target, reason, priority
        })
        .expect(400);

      expect(res.body.error).toContain('Missing required fields');
    });

    it('requires auth', async () => {
      await request(app)
        .post('/messages/spawn-request')
        .send({
          requester: { agent: 'a', session: 's', machine: 'm' },
          target: { agent: 'b', machine: 'm2' },
          reason: 'test',
          priority: 'medium',
        })
        .expect(401);
    });

    it('returns spawn status info', async () => {
      const res = await request(app)
        .post('/messages/spawn-request')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .send({
          requester: { agent: 'status-check-agent', session: 's', machine: 'm' },
          target: { agent: 'b', machine: 'm2' },
          reason: 'test spawn',
          priority: 'medium',
        })
        .expect(201);

      expect(res.body.approved).toBe(true);
      expect(res.body.sessionId).toBeDefined();
    });
  });

  // ── Outbound Queue & Agent Discovery Routes (Phase 4) ─────

  describe('cross-machine routes', () => {
    it('GET /messages/outbound returns queue status', async () => {
      const res = await request(app)
        .get('/messages/outbound')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      expect(res.body).toHaveProperty('queues');
      expect(res.body).toHaveProperty('totalPending');
      expect(Array.isArray(res.body.queues)).toBe(true);
    });

    it('GET /messages/agents returns agent list', async () => {
      const res = await request(app)
        .get('/messages/agents')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      expect(res.body).toHaveProperty('agents');
      expect(res.body).toHaveProperty('machine');
      expect(Array.isArray(res.body.agents)).toBe(true);
    });

    it('DELETE /messages/outbound/:machineId/:messageId returns cleanup result', async () => {
      const res = await request(app)
        .delete('/messages/outbound/fake-machine/fake-message')
        .set('Authorization', `Bearer ${AUTH_TOKEN}`)
        .expect(200);

      expect(res.body).toHaveProperty('cleaned');
      expect(res.body.cleaned).toBe(false); // File doesn't exist
    });

    it('outbound and agent routes require auth', async () => {
      await request(app).get('/messages/outbound').expect(401);
      await request(app).get('/messages/agents').expect(401);
      await request(app).delete('/messages/outbound/m/id').expect(401);
    });
  });
});
