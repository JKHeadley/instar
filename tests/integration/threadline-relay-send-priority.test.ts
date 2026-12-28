/**
 * Integration test — /threadline/relay-send accepts caller-supplied priority.
 *
 * REGRESSION: prior to this fix, the route hardcoded `priority: 'medium'`
 * in the local-delivery envelope regardless of caller intent. Critical
 * coordination traffic was indistinguishable from routine sends on the
 * recipient side, which starved spawn-cap override policies and caused
 * urgent cross-agent messages to be denied at the session cap.
 *
 * Fix: the route now accepts a `priority` field on the request body,
 * validates it against MessagePriority ('critical' | 'high' | 'medium' |
 * 'low'), defaults to 'medium' when omitted, and rejects invalid values
 * with 400.
 *
 * canonical-migration-validator: threadline-inbound-canonical-store@10
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { agentRegistryDir } from '../../src/core/AgentRegistryPaths.js';
import { createRoutes } from '../../src/server/routes.js';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { vi } from 'vitest';

let projectDir: string;
let stateDir: string;
let server: Server;
let baseUrl: string;
let fakeTargetServer: Server;
let fakeTargetPort: number;
let capturedEnvelopes: Array<unknown>;
let tokenFilePath: string;
const MODERN_THREAD = 'cfe01486-a896-4357-88a8-0251aacd2979';
const MODERN_INBOUND = 'msg-modern-inbound';
const WARM_THREAD = 'thread-warm-local';
const PEER = 'aabbccddeeff00112233445566778899';
const exactOriginal = { threadId: 'question-thread', from: PEER, id: 'exact-original', timestamp: '2030-01-01T00:00:00.000Z', senderAuthenticated: true };
const foreignOriginal = { ...exactOriginal, id: 'foreign-original', from: 'b'.repeat(32) };
const legacy = { threadId: WARM_THREAD, from: PEER, id: 'msg-legacy', timestamp: '2026-12-25T09:30:00.000Z' };
const warmBinding = { sessionName: 'warm-session', remoteAgent: PEER };
const activeReplyClaims = new Set<string>();
const tryClaimReply = vi.fn((messageId: string) => {
  if (activeReplyClaims.has(messageId)) return false;
  activeReplyClaims.add(messageId);
  return true;
});
const releaseReplyClaim = vi.fn((messageId: string) => activeReplyClaims.delete(messageId));
const TEST_TARGET_NAME = `priority-test-target-${randomBytes(3).toString('hex')}`;

describe('/threadline/relay-send caller-supplied priority', () => {
  it('carries a same-thread combined reply list in the actual local envelope', async () => {
    const response = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: TEST_TARGET_NAME, message: 'fictional combined answer',
        threadId: MODERN_THREAD, inReplyTo: MODERN_INBOUND, inReplyToIds: [MODERN_INBOUND, 'msg-local-newer'], waitForReply: false }),
    });
    expect(response.status).toBe(200);
    expect((capturedEnvelopes.at(-1) as { message: unknown }).message)
      .toMatchObject({ inReplyTo: MODERN_INBOUND, inReplyToIds: [MODERN_INBOUND, 'msg-local-newer'] });
  });

  it('a reply-list item from another thread is refused before local transport', async () => {
    const before = capturedEnvelopes.length;
    const response = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: TEST_TARGET_NAME, message: 'fictional answer',
        threadId: MODERN_THREAD, inReplyTo: MODERN_INBOUND, inReplyToIds: [MODERN_INBOUND, exactOriginal.id], waitForReply: false }),
    });
    expect(response.status).toBe(400);
    expect(capturedEnvelopes).toHaveLength(before);
  });

  beforeAll(async () => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-relay-priority-'));
    stateDir = path.join(projectDir, '.instar');

    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'config.json'),
      JSON.stringify({ projectName: 'echo-priority-test' }),
    );

    // ── Fake local target server ─────────────────────────────────────
    // Returns 200 on /threadline/health (alive); captures envelopes
    // POSTed to /messages/relay-agent so we can assert their priority.
    capturedEnvelopes = [];
    const targetApp = express();
    targetApp.use(express.json({ limit: '128kb' }));
    targetApp.get('/threadline/health', (_req, res) => res.json({ ok: true }));
    targetApp.post('/messages/relay-agent', (req, res) => {
      capturedEnvelopes.push(req.body);
      res.json({ ok: true, threadline: { handled: true, gateDecision: 'allow' } });
    });
    await new Promise<void>((resolve) => {
      fakeTargetServer = targetApp.listen(0, '127.0.0.1', () => {
        fakeTargetPort = (fakeTargetServer.address() as { port: number }).port;
        resolve();
      });
    });

    // ── known-agents.json points at the fake target ──────────────────
    fs.writeFileSync(
      path.join(stateDir, 'threadline', 'known-agents.json'),
      JSON.stringify({
        agents: [
          {
            name: TEST_TARGET_NAME,
            port: fakeTargetPort,
            fingerprint: PEER,
            publicKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
          },
          { name: 'other-agent', fingerprint: 'bb'.repeat(16) },
          { name: 'shared-name', fingerprint: PEER },
          { name: 'shared-name', fingerprint: 'bb'.repeat(16) },
        ],
      }),
      'utf-8',
    );

    // ── Agent token (so the route's getAgentToken returns non-null) ──
    const tokenDir = path.join(agentRegistryDir(), 'agent-tokens');
    fs.mkdirSync(tokenDir, { recursive: true });
    tokenFilePath = path.join(tokenDir, `${TEST_TARGET_NAME}.token`);
    fs.writeFileSync(tokenFilePath, randomBytes(32).toString('hex'), 'utf-8');

    const config = {
      projectDir,
      stateDir,
      projectName: 'echo-priority-test',
      port: 4042,
    } as InstarConfig;

    const state = new StateManager(stateDir);

    // The route's local-delivery branch is what we're exercising; the
    // remote relay client isn't reached, so a minimal stub suffices.
    const stubRelayClient = {
      connectionState: 'connected',
      resolveAgent: async () => null,
      sendAutoWithThread(r: string, m: string, t?: string) { return { messageId: (this as any).sendAuto(r, m, t), threadId: t ?? 'thread-stub' }; }, awaitRelayAck: async (_id: string, _ms: number) => null, banSuspected: false, noteUnconfirmedSettled() {}, sendAuto: () => 'msg-stub',
    };

    const app = express();
    app.use(express.json());

    // Local relay-agent deliveries enter the thread log without advancing the relay inbox.
    const threadLog = new ThreadLog(stateDir);
    for (const [threadId, messageId, peerFingerprint] of [
      [MODERN_THREAD, MODERN_INBOUND, PEER],
      [MODERN_THREAD, 'msg-local-newer', PEER],
      [WARM_THREAD, 'msg-older', PEER],
      [WARM_THREAD, 'msg-current', TEST_TARGET_NAME],
      [WARM_THREAD, 'msg-foreign', 'bb'.repeat(16)],
      [WARM_THREAD, 'msg-other-name', 'other-agent'],
      [WARM_THREAD, 'msg-ambiguous', 'shared-name'],
      [WARM_THREAD, 'msg-unknown', 'unknown-agent'],
      ['thread-other', 'msg-other-thread', PEER],
    ]) {
      threadLog.append({ threadId, messageId, direction: 'inbound', peerFingerprint,
        author: { agentFingerprint: peerFingerprint }, textRef: { kind: 'inline', text: messageId },
        contentDigest: randomBytes(32).toString('hex'), createdAt: legacy.timestamp, at: messageId === 'msg-other-name' ? '2026-12-25T09:33:00.000Z' : '2026-12-25T09:31:00.000Z' });
    }
    const router = createRoutes({
      config,
      state,
      sessionManager: null as any,
      scheduler: null,
      telegram: null,
      relationships: null,
      feedback: null,
      dispatches: null,
      updateChecker: null,
      autoUpdater: null,
      autoDispatcher: null,
      quotaTracker: null,
      publisher: null,
      viewer: null,
      tunnel: null,
      evolution: null,
      watchdog: null,
      triageNurse: null,
      topicMemory: null,
      feedbackAnomalyDetector: null,
      projectMapper: null,
      coherenceGate: null,
      contextHierarchy: null,
      canonicalState: null,
      operationGate: null,
      sentinel: null,
      adaptiveTrust: null,
      memoryMonitor: null,
      orphanReaper: null,
      coherenceMonitor: null,
      commitmentTracker: null,
      semanticMemory: null,
      activitySentinel: null,
      messageRouter: null,
      summarySentinel: null,
      spawnManager: null,
      workingMemory: null,
      quotaManager: null,
      systemReviewer: null,
      capabilityMapper: null,
      selfKnowledgeTree: null,
      coverageAuditor: null,
      topicResumeMap: null,
      autonomyManager: null,
      trustElevationTracker: null,
      autonomousEvolution: null,
      whatsapp: null,
      messageBridge: null,
      hookEventReceiver: null,
      worktreeMonitor: null,
      subagentTracker: null,
      instructionsVerifier: null,
      threadlineRouter: null,
      handshakeManager: null,
      threadlineRelayClient: stubRelayClient as any,
      listenerManager: {
        readCanonicalInboxEntry: (id: string) => id === legacy.id ? legacy : id === exactOriginal.id ? exactOriginal : id === foreignOriginal.id ? foreignOriginal : null,
        readLatestCanonicalInboxForThread: (id: string) => id === WARM_THREAD ? legacy : null,
        tryClaimReply,
        releaseReplyClaim,
        retainReplyClaimFailure: vi.fn(),
        appendCanonicalOutboxEntry: vi.fn(),
      },
      threadLog,
      threadResumeMap: {
        get: (id: string) => id === WARM_THREAD || id === MODERN_THREAD
          ? warmBinding : null,
        markOwnerless: vi.fn(), claimOwner: vi.fn(),
      },
      responseReviewGate: null,
      telemetryHeartbeat: null,
      pasteManager: null,
      wsManager: null,
      discoveryEvaluator: null,
      startTime: new Date(),
    } as any);

    app.use(router);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (fakeTargetServer) await new Promise<void>((resolve) => fakeTargetServer.close(() => resolve()));
    SafeFsExecutor.safeRmSync(tokenFilePath, {
      force: true,
      operation: 'tests/integration/threadline-relay-send-priority.test.ts:cleanup-token',
    });
    SafeFsExecutor.safeRmSync(projectDir, {
      recursive: true,
      force: true,
      operation: 'tests/integration/threadline-relay-send-priority.test.ts:cleanup',
    });
  });

  it('propagates priority="critical" through the local-delivery envelope', async () => {
    capturedEnvelopes.length = 0;
    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'urgent cross-agent coordination',
        priority: 'critical',
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, deliveryPath: 'local' });
    expect(capturedEnvelopes).toHaveLength(1);
    const envelope = capturedEnvelopes[0] as { message: { priority: string } };
    expect(envelope.message.priority).toBe('critical');
  });

  it('propagates priority="high" through the local-delivery envelope', async () => {
    capturedEnvelopes.length = 0;
    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'high-priority message',
        priority: 'high',
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(200);
    expect(capturedEnvelopes).toHaveLength(1);
    const envelope = capturedEnvelopes[0] as { message: { priority: string } };
    expect(envelope.message.priority).toBe('high');
  });

  it('propagates priority="low" through the local-delivery envelope', async () => {
    capturedEnvelopes.length = 0;
    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'low-priority message',
        priority: 'low',
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(200);
    expect(capturedEnvelopes).toHaveLength(1);
    const envelope = capturedEnvelopes[0] as { message: { priority: string } };
    expect(envelope.message.priority).toBe('low');
  });

  it('defaults priority to "medium" when caller omits the field', async () => {
    capturedEnvelopes.length = 0;
    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'no priority specified',
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(200);
    expect(capturedEnvelopes).toHaveLength(1);
    const envelope = capturedEnvelopes[0] as { message: { priority: string } };
    expect(envelope.message.priority).toBe('medium');
  });

  it('rejects unknown priority values with 400', async () => {
    capturedEnvelopes.length = 0;
    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'this should be rejected',
        priority: 'urgent', // not in the enum
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: expect.stringMatching(/Invalid priority/i) });
    expect(capturedEnvelopes).toHaveLength(0);
  });

  it('rejects non-string priority values with 400', async () => {
    capturedEnvelopes.length = 0;
    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'this should be rejected',
        priority: 5, // wrong type
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: expect.stringMatching(/Invalid priority/i) });
    expect(capturedEnvelopes).toHaveLength(0);
  });

  it('preserves an explicit reference on an independently authorized cross-thread local send', async () => {
    capturedEnvelopes.length = 0;
    const response = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: TEST_TARGET_NAME, message: 'fictional cross-thread answer',
        threadId: 'answer-thread', inReplyTo: exactOriginal.id, waitForReply: false }),
    });
    expect(response.status).toBe(200);
    expect(capturedEnvelopes).toHaveLength(1);
    expect((capturedEnvelopes[0] as { message: { inReplyTo: string; threadId: string } }).message)
      .toMatchObject({ inReplyTo: exactOriginal.id, threadId: 'answer-thread' });
  });

  it.each(['missing-canonical-row', foreignOriginal.id])('a missing or wrong-peer canonical reference grants no cross-thread send (%s)', async reference => {
    capturedEnvelopes.length = 0;
    const response = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: TEST_TARGET_NAME, message: 'fictional refused answer',
        threadId: 'answer-thread', inReplyTo: reference, waitForReply: false }),
    });
    expect(response.status).toBe(400);
    expect(capturedEnvelopes).toHaveLength(0);
  });

  it('a mixed cross-thread reference cannot replace the current warm inbound', async () => {
    capturedEnvelopes.length = 0;
    const response = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: TEST_TARGET_NAME, message: 'fictional refused warm answer',
        threadId: WARM_THREAD, originSessionName: 'warm-session', inReplyTo: exactOriginal.id }),
    });
    expect(response.status).toBe(400);
    expect(capturedEnvelopes).toHaveLength(0);
  });

  function warmReply(inReplyTo?: string, threadId = WARM_THREAD) {
    return fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent: TEST_TARGET_NAME, message: 'warm reply', threadId,
        originSessionName: 'warm-session', inReplyTo, waitForReply: false }),
    });
  }

  it('allows a follow-up without an ID or a reply to an earlier ID on a bound log-only thread', async () => {
    capturedEnvelopes.length = 0;
    expect((await warmReply(undefined, MODERN_THREAD)).status).toBe(200);
    expect((await warmReply(MODERN_INBOUND, MODERN_THREAD)).status).toBe(200);
    expect(capturedEnvelopes).toHaveLength(2);
  });

  it('accepts a uniquely resolved local name for a fingerprint binding and refuses the stale inbox ID', async () => {
    capturedEnvelopes.length = 0;
    expect((await warmReply(legacy.id)).status).toBe(400);
    const res = await warmReply('msg-current');
    expect(res.status).toBe(200);
    expect(tryClaimReply).toHaveBeenCalledWith('msg-current', 'warm-session');
    expect(capturedEnvelopes).toHaveLength(1);
  });

  it.each([legacy.id, 'msg-older', 'msg-foreign', 'msg-other-name', 'msg-ambiguous', 'msg-unknown', 'msg-other-thread', undefined])(
    'refuses stale, foreign or missing warm reply ID %s before claiming', async id => {
      tryClaimReply.mockClear();
      capturedEnvelopes.length = 0;
      const res = await warmReply(id);
      expect(res.status).toBe(400);
      expect(tryClaimReply).not.toHaveBeenCalled();
      expect(capturedEnvelopes).toHaveLength(0);
    });

  it('accepts the newer inbox ID for a name-only binding and uses log order on a timestamp tie', async () => {
    const original = legacy.timestamp;
    warmBinding.remoteAgent = TEST_TARGET_NAME;
    try {
      expect((await warmReply('msg-current')).status).toBe(200);
      legacy.timestamp = '2026-12-25T09:32:00.000Z';
      expect((await warmReply('msg-current')).status).toBe(400);
      expect((await warmReply(legacy.id)).status).toBe(200);
      legacy.timestamp = '2026-12-25T09:31:00.000Z';
      expect((await warmReply('msg-current')).status).toBe(200);
      expect((await warmReply('msg-older')).status).toBe(400);
    } finally {
      warmBinding.remoteAgent = PEER;
      legacy.timestamp = original;
    }
  });

  it('accepts modern-only inbound evidence, claims it, and releases after delivery', async () => {
    activeReplyClaims.clear();
    tryClaimReply.mockClear();
    releaseReplyClaim.mockClear();

    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'canonical modern reply',
        threadId: MODERN_THREAD,
        inReplyTo: MODERN_INBOUND,
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(200);
    expect(tryClaimReply).toHaveBeenCalledWith(MODERN_INBOUND, expect.any(String));
    expect(releaseReplyClaim).toHaveBeenCalledWith(MODERN_INBOUND, expect.any(String));
    expect(activeReplyClaims.has(MODERN_INBOUND)).toBe(false);
  });

  it('returns 409 when the modern inbound already has an active reply claim', async () => {
    activeReplyClaims.add(MODERN_INBOUND);
    capturedEnvelopes.length = 0;

    const res = await fetch(`${baseUrl}/threadline/relay-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetAgent: TEST_TARGET_NAME,
        message: 'duplicate canonical modern reply',
        threadId: MODERN_THREAD,
        inReplyTo: MODERN_INBOUND,
        waitForReply: false,
      }),
    });

    expect(res.status).toBe(409);
    expect(capturedEnvelopes).toHaveLength(0);
    activeReplyClaims.clear();
  });
});
