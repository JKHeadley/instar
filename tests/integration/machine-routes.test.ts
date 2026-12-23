/**
 * Integration tests for multi-machine API routes.
 *
 * Tests the full stack: HTTP request → machineAuth → route handler → response.
 * Simulates two machines communicating via their API endpoints.
 *
 * Tests:
 * - Heartbeat exchange between machines
 * - Heartbeat split-brain detection
 * - Handoff challenge-response flow
 * - Unauthenticated requests rejected
 * - State sync acknowledgment
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { verify as verifyReply } from 'node:crypto';
import { createServer as createListener } from 'node:net';
import { requestDigest } from '../../src/localVerify/peerResultSignature.js';
import { unixSocketPath } from '../../src/core/unixSocketPath.js';
import { credentialAwareJsonParser } from '../../src/server/bodyBudget.js';
import { rentalRoute } from '../../src/server/rentalController.js';
import express from 'express';
import request from 'supertest';
import { MachineIdentityManager, generateSigningKeyPair, generateMachineId, pemToBase64, sign } from '../../src/core/MachineIdentity.js';
import { HeartbeatManager } from '../../src/core/HeartbeatManager.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SecurityLog } from '../../src/core/SecurityLog.js';
import { signRequest } from '../../src/server/machineAuth.js';
import { createMachineRoutes, type MachineRouteContext } from '../../src/server/machineRoutes.js';
import type { MachineAuthDeps } from '../../src/server/machineAuth.js';
import type { MachineIdentity } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-routes-test-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/machine-routes.test.ts:36' });
}

/**
 * Create a full test environment simulating Machine A (the server) receiving
 * requests from Machine B (the client).
 */
function createTestEnv(tmpDir: string, desktop?: Pick<MachineRouteContext,
  'onDesktopOperatorBegin' | 'onDesktopOperatorCommand' | 'onDesktopAvailability'>) {
  const identityManager = new MachineIdentityManager(tmpDir);

  // Machine A (local — the server)
  const aSigning = generateSigningKeyPair();
  const aId = generateMachineId();
  const aIdentity: MachineIdentity = {
    machineId: aId,
    signingPublicKey: pemToBase64(aSigning.publicKey),
    encryptionPublicKey: 'unused',
    name: 'machine-a',
    platform: 'test',
    createdAt: new Date().toISOString(),
    capabilities: ['sessions'],
  };

  // Machine B (remote — the client)
  const bSigning = generateSigningKeyPair();
  const bId = generateMachineId();
  const bIdentity: MachineIdentity = {
    machineId: bId,
    signingPublicKey: pemToBase64(bSigning.publicKey),
    encryptionPublicKey: 'unused',
    name: 'machine-b',
    platform: 'test',
    createdAt: new Date().toISOString(),
    capabilities: ['sessions'],
  };

  // Set up local identity
  fs.mkdirSync(path.join(tmpDir, 'machine'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'machine', 'identity.json'), JSON.stringify(aIdentity));

  // Register both machines
  identityManager.registerMachine(aIdentity, 'awake');
  identityManager.registerMachine(bIdentity, 'standby');
  identityManager.storeRemoteIdentity(bIdentity);

  const nonceStore = new NonceStore(path.join(tmpDir, 'nonces'));
  const securityLog = new SecurityLog(tmpDir);
  securityLog.initialize();

  const heartbeatManager = new HeartbeatManager(tmpDir, aId);

  const authDeps: MachineAuthDeps = {
    identityManager,
    nonceStore,
    securityLog,
    localMachineId: aId,
  };

  let demoteCalled = false;
  let promoteCalled = false;
  let handoffAck: { ack: unknown; from: string } | null = null;
  let handoffYieldFrom: string | null = null;
  let handoffBegin: { manifest: unknown; from: string } | null = null;
  let leaseToServe: unknown | null = null;

  const routes = createMachineRoutes({
    stateDir: tmpDir,
    identityManager,
    heartbeatManager,
    securityLog,
    authDeps,
    localMachineId: aId,
    localSigningKeyPem: aSigning.privateKey,
    ...desktop,
    onDemote: () => { demoteCalled = true; },
    onPromote: () => { promoteCalled = true; },
    onHandoffRequest: async () => ({ ready: true, state: { jobs: [], sessions: [] } }),
    onHandoffAck: (ack, from) => { handoffAck = { ack, from }; },
    onHandoffYield: (from) => { handoffYieldFrom = from; },
    onHandoffBegin: (manifest, from) => { handoffBegin = { manifest, from }; },
    onLeasePullRequest: () => leaseToServe,
  });

  const app = express();
  app.post(rentalRoute, credentialAwareJsonParser({
    authToken: () => 'fixture-token',
    activeMachine: id => id === bId,
    selfMachineId: () => aId,
  }));
  app.use(express.json());
  app.use(routes);

  return {
    app,
    aId, aSigning, aIdentity,
    bId, bSigning, bIdentity,
    identityManager,
    heartbeatManager,
    nonceStore,
    securityLog,
    getDemoteCalled: () => demoteCalled,
    getPromoteCalled: () => promoteCalled,
    getHandoffAck: () => handoffAck,
    getHandoffYieldFrom: () => handoffYieldFrom,
    getHandoffBegin: () => handoffBegin,
    setLeaseToServe: (l: unknown | null) => { leaseToServe = l; },
  };
}

describe('Machine Routes Integration', () => {
  let tmpDir: string;
  let env: ReturnType<typeof createTestEnv>;

  beforeEach(() => {
    tmpDir = createTempDir();
    env = createTestEnv(tmpDir);
  });

  afterEach(() => {
    env.nonceStore.destroy();
    cleanup(tmpDir);
  });

  it('accepts desktop admission only from an authenticated mesh machine', async () => {
    env.nonceStore.destroy(); cleanup(tmpDir);
    tmpDir = createTempDir();
    const callers: string[] = [];
    env = createTestEnv(tmpDir, {
      onDesktopOperatorBegin: async (_body, frontId) => {
        callers.push(frontId);
        return { requestId: '12345678-1234-1234-1234-123456789abc', targetSessionToken: 'T'.repeat(43) };
      },
      onDesktopOperatorCommand: async (_body, frontId) => { callers.push(frontId); return { status: 'approved' }; },
      onDesktopAvailability: async () => ({ machineId: env.aId, label: 'Mac A', ready: true }),
    });
    const body = { assertion: { targetMachineId: env.aId }, browserPublicKey: 'browser-key' };
    expect((await request(env.app).post('/api/desktop/operator-begin').send(body)).status).toBe(401);
    expect(callers).toEqual([]);
    const admitted = await request(env.app).post('/api/desktop/operator-begin')
      .set(signRequest(env.bId, env.bSigning.privateKey, body)).send(body);
    expect(admitted.status).toBe(201);
    expect(admitted.body.requestId).toBe('12345678-1234-1234-1234-123456789abc');
    expect(callers).toEqual([env.bId]);
    const command = { operation: 'status', requestId: admitted.body.requestId, targetSessionToken: admitted.body.targetSessionToken };
    const answered = await request(env.app).post('/api/desktop/operator-command')
      .set(signRequest(env.bId, env.bSigning.privateKey, command)).send(command);
    expect(answered.status).toBe(200);
    expect(answered.body.status).toBe('approved');
    expect(callers).toEqual([env.bId, env.bId]);
  });

  // ── Heartbeat ──────────────────────────────────────────────────

  describe('POST /api/heartbeat', () => {
    it('accepts valid heartbeat from standby machine', async () => {
      const heartbeat = {
        holder: env.bId,
        role: 'awake',
        timestamp: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      };
      const headers = signRequest(env.bId, env.bSigning.privateKey, heartbeat, 0);

      const res = await request(env.app)
        .post('/api/heartbeat')
        .set(headers)
        .set('Connection', 'close')
        .send(heartbeat);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('acknowledged');
    });

    it('triggers demote when incoming heartbeat is newer', async () => {
      // Machine A writes its own heartbeat first
      env.heartbeatManager.writeHeartbeat();

      // Machine B sends a newer heartbeat
      const heartbeat = {
        holder: env.bId,
        role: 'awake',
        timestamp: new Date(Date.now() + 5000).toISOString(),
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      };
      const headers = signRequest(env.bId, env.bSigning.privateKey, heartbeat, 0);

      const res = await request(env.app)
        .post('/api/heartbeat')
        .set(headers)
        .set('Connection', 'close')
        .send(heartbeat);

      expect(res.status).toBe(200);
      expect(res.body.action).toBe('we-demoted');
      expect(env.getDemoteCalled()).toBe(true);
    });

    it('tells sender to demote when our heartbeat is newer', async () => {
      // Machine A has a fresh heartbeat
      env.heartbeatManager.writeHeartbeat();

      // Machine B sends an older heartbeat
      const heartbeat = {
        holder: env.bId,
        role: 'awake',
        timestamp: new Date(Date.now() - 10_000).toISOString(),
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      };
      const headers = signRequest(env.bId, env.bSigning.privateKey, heartbeat, 0);

      const res = await request(env.app)
        .post('/api/heartbeat')
        .set(headers)
        .set('Connection', 'close')
        .send(heartbeat);

      expect(res.status).toBe(200);
      expect(res.body.action).toBe('you-should-demote');
    });

    it('rejects heartbeat with mismatched holder', async () => {
      const heartbeat = {
        holder: 'm_some_other_machine',
        role: 'awake',
        timestamp: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      };
      const headers = signRequest(env.bId, env.bSigning.privateKey, heartbeat, 0);

      const res = await request(env.app)
        .post('/api/heartbeat')
        .set(headers)
        .set('Connection', 'close')
        .send(heartbeat);

      expect(res.status).toBe(403);
      expect(res.body.error).toContain('does not match');
    });

    it('rejects unauthenticated heartbeat', async () => {
      const res = await request(env.app)
        .post('/api/heartbeat')
        .set('Connection', 'close')
        .send({ holder: env.bId, role: 'awake', timestamp: new Date().toISOString(), expiresAt: new Date(Date.now() + 900_000).toISOString() });

      expect(res.status).toBe(401);
    });
  });

  // ── Active PULL (Cross-Machine Coherence) ──────────────────────

  describe('POST /api/lease/pull', () => {
    it('serves the responder\'s current lease to an authenticated puller (signed empty body)', async () => {
      const served = {
        holder: env.aId, epoch: 4,
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        signature: 'sig', nonce: 11,
      };
      env.setLeaseToServe(served);
      // machine-auth signs SHA256(body); the pull body is {} so the signature is
      // over the empty object — exactly what HttpLeaseTransport.pullPeer sends.
      const body = {};
      const headers = signRequest(env.bId, env.bSigning.privateKey, body, 0);
      const res = await request(env.app)
        .post('/api/lease/pull')
        .set(headers)
        .set('Connection', 'close')
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body.lease.holder).toBe(env.aId);
      expect(res.body.lease.epoch).toBe(4);
    });

    it('returns {lease:null} when the responder has no lease', async () => {
      env.setLeaseToServe(null);
      const body = {};
      const headers = signRequest(env.bId, env.bSigning.privateKey, body, 1);
      const res = await request(env.app)
        .post('/api/lease/pull')
        .set(headers)
        .set('Connection', 'close')
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body.lease).toBeNull();
    });

    it('rejects an unauthenticated pull', async () => {
      const res = await request(env.app)
        .post('/api/lease/pull')
        .set('Connection', 'close')
        .send({});

      expect(res.status).toBe(401);
    });
  });

  // ── Pairing ────────────────────────────────────────────────────

  describe('POST /api/pair', () => {
    it('reaches the handler without auth but rejects when there is no active pairing session (403)', async () => {
      // /api/pair is intentionally unauthenticated (it is the bootstrap), but it
      // is now code-authenticated: without an active pairing session written by
      // `instar pair`, a well-formed join request is rejected (not silently
      // accepted as the old signal-only handler did).
      const res = await request(env.app)
        .post('/api/pair')
        .set('Connection', 'close')
        .send({
          pairingCode: 'test-code',
          machineIdentity: {
            machineId: 'm_new',
            name: 'new-machine',
            signingPublicKey: 'c2lnbg==',
            encryptionPublicKey: 'ZW5j',
          },
          ephemeralPublicKey: 'base64-key-data',
        });

      expect(res.status).toBe(403);
    });

    it('rejects incomplete pairing request', async () => {
      const res = await request(env.app)
        .post('/api/pair')
        .set('Connection', 'close')
        .send({ pairingCode: 'test' });

      expect(res.status).toBe(400);
    });
  });

  // ── Handoff Challenge ──────────────────────────────────────────

  describe('POST /api/handoff/challenge + /api/handoff/request', () => {
    it('generates a challenge', async () => {
      const body = {};
      const headers = signRequest(env.bId, env.bSigning.privateKey, body, 0);

      const res = await request(env.app)
        .post('/api/handoff/challenge')
        .set(headers)
        .set('Connection', 'close')
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body.challenge).toBeTruthy();
      expect(res.body.challenge).toHaveLength(64); // 32 bytes hex
      expect(res.body.expiresAt).toBeGreaterThan(Date.now());
    });

    it('completes full handoff with challenge-response', async () => {
      // Step 1: Get a challenge
      const challengeBody = {};
      const challengeHeaders = signRequest(env.bId, env.bSigning.privateKey, challengeBody, 0);

      const challengeRes = await request(env.app)
        .post('/api/handoff/challenge')
        .set(challengeHeaders)
        .set('Connection', 'close')
        .send(challengeBody);

      expect(challengeRes.status).toBe(200);
      const challenge = challengeRes.body.challenge;

      // Step 2: Sign the challenge and make handoff request
      const requestBody: Record<string, unknown> = { reason: 'wakeup' };
      const bodyHash = require('crypto').createHash('sha256')
        .update(JSON.stringify(requestBody))
        .digest('hex');
      const challengeMessage = `${challenge}|${env.bId}|${env.aId}|${bodyHash}`;
      const challengeSignature = sign(challengeMessage, env.bSigning.privateKey);

      const handoffBody = {
        ...requestBody,
        challenge,
        challengeSignature,
      };
      const handoffHeaders = signRequest(env.bId, env.bSigning.privateKey, handoffBody, 1);

      const handoffRes = await request(env.app)
        .post('/api/handoff/request')
        .set(handoffHeaders)
        .set('Connection', 'close')
        .send(handoffBody);

      expect(handoffRes.status).toBe(200);
      expect(handoffRes.body.status).toBe('handed-off');
      expect(handoffRes.body.state).toBeTruthy();

      // Verify Machine A demoted itself
      expect(env.getDemoteCalled()).toBe(true);

      // Verify registry updated
      const registry = env.identityManager.loadRegistry();
      expect(registry.machines[env.aId].role).toBe('standby');
      expect(registry.machines[env.bId].role).toBe('awake');
    });

    it('rejects handoff with wrong challenge signature', async () => {
      // Get a challenge
      const challengeBody = {};
      const challengeHeaders = signRequest(env.bId, env.bSigning.privateKey, challengeBody, 0);
      const challengeRes = await request(env.app)
        .post('/api/handoff/challenge')
        .set(challengeHeaders)
        .set('Connection', 'close')
        .send(challengeBody);

      const challenge = challengeRes.body.challenge;

      // Sign with wrong key
      const wrongKey = generateSigningKeyPair();
      const challengeMessage = `${challenge}|${env.bId}|${env.aId}|hash`;
      const badSignature = sign(challengeMessage, wrongKey.privateKey);

      const handoffBody = {
        reason: 'wakeup',
        challenge,
        challengeSignature: badSignature,
      };
      const handoffHeaders = signRequest(env.bId, env.bSigning.privateKey, handoffBody, 1);

      const res = await request(env.app)
        .post('/api/handoff/request')
        .set(handoffHeaders)
        .set('Connection', 'close')
        .send(handoffBody);

      expect(res.status).toBe(403);
    });

    it('rejects handoff with already-consumed challenge', async () => {
      // Get a challenge
      const challengeBody = {};
      const challengeHeaders = signRequest(env.bId, env.bSigning.privateKey, challengeBody, 0);
      const challengeRes = await request(env.app)
        .post('/api/handoff/challenge')
        .set(challengeHeaders)
        .set('Connection', 'close')
        .send(challengeBody);

      const challenge = challengeRes.body.challenge;
      const requestBody: Record<string, unknown> = { reason: 'wakeup' };
      const bodyHash = require('crypto').createHash('sha256')
        .update(JSON.stringify(requestBody))
        .digest('hex');
      const challengeMessage = `${challenge}|${env.bId}|${env.aId}|${bodyHash}`;
      const challengeSignature = sign(challengeMessage, env.bSigning.privateKey);

      // First request with this challenge succeeds
      const handoffBody1 = { ...requestBody, challenge, challengeSignature };
      const headers1 = signRequest(env.bId, env.bSigning.privateKey, handoffBody1, 1);
      await request(env.app).post('/api/handoff/request').set(headers1).set('Connection', 'close').send(handoffBody1).expect(200);

      // Second request with same challenge fails
      const handoffBody2 = { ...requestBody, challenge, challengeSignature };
      const headers2 = signRequest(env.bId, env.bSigning.privateKey, handoffBody2, 2);
      const res = await request(env.app)
        .post('/api/handoff/request')
        .set(headers2)
        .set('Connection', 'close')
        .send(handoffBody2);

      expect(res.status).toBe(403);
      expect(res.body.error).toContain('already-used');
    });
  });

  // ── Handoff ack / yield (planned-handoff wire, spec §8 G3d/G3e) ──

  describe('POST /api/handoff/ack + /api/handoff/yield', () => {
    const validAck = {
      ack: { tailSeq: 5, ingressPosition: { offset: 100 }, threadHistoryHash: 'abc123def' },
    };
    const validBegin = {
      manifest: {
        tailSeq: 5,
        ingressPosition: { platform: 'telegram', cursor: 100, capturedAt: new Date().toISOString() },
        threadHistoryHash: 'abc123def',
        topic: 42,
      },
    };

    it('delivers a valid begin manifest to onHandoffBegin with the machine id', async () => {
      const headers = signRequest(env.bId, env.bSigning.privateKey, validBegin, 0);
      const res = await request(env.app)
        .post('/api/handoff/begin')
        .set(headers)
        .set('Connection', 'close')
        .send(validBegin);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      const captured = env.getHandoffBegin();
      expect(captured).toBeTruthy();
      expect(captured!.from).toBe(env.bId);
      expect((captured!.manifest as { tailSeq: number }).tailSeq).toBe(5);
    });

    it('rejects a begin with a missing/invalid manifest (400)', async () => {
      const bad = { manifest: { tailSeq: 5 } }; // missing ingressPosition + threadHistoryHash
      const headers = signRequest(env.bId, env.bSigning.privateKey, bad, 0);
      const res = await request(env.app)
        .post('/api/handoff/begin')
        .set(headers)
        .set('Connection', 'close')
        .send(bad);

      expect(res.status).toBe(400);
      expect(env.getHandoffBegin()).toBeNull();
    });

    it('rejects an unauthenticated begin (401)', async () => {
      const res = await request(env.app)
        .post('/api/handoff/begin')
        .set('Connection', 'close')
        .send(validBegin);

      expect(res.status).toBe(401);
    });

    it('delivers a valid ack to onHandoffAck with the authenticated machine id', async () => {
      const headers = signRequest(env.bId, env.bSigning.privateKey, validAck, 0);
      const res = await request(env.app)
        .post('/api/handoff/ack')
        .set(headers)
        .set('Connection', 'close')
        .send(validAck);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      const captured = env.getHandoffAck();
      expect(captured).toBeTruthy();
      expect(captured!.from).toBe(env.bId);
      expect((captured!.ack as { tailSeq: number }).tailSeq).toBe(5);
    });

    it('rejects an ack with a missing/invalid echo shape (400)', async () => {
      const bad = { ack: { tailSeq: 5 } }; // missing ingressPosition + threadHistoryHash
      const headers = signRequest(env.bId, env.bSigning.privateKey, bad, 0);
      const res = await request(env.app)
        .post('/api/handoff/ack')
        .set(headers)
        .set('Connection', 'close')
        .send(bad);

      expect(res.status).toBe(400);
      expect(env.getHandoffAck()).toBeNull();
    });

    it('rejects an unauthenticated ack (401)', async () => {
      const res = await request(env.app)
        .post('/api/handoff/ack')
        .set('Connection', 'close')
        .send(validAck);

      expect(res.status).toBe(401);
    });

    it('delivers a yield to onHandoffYield with the authenticated machine id', async () => {
      const body = { yield: true, from: env.bId };
      const headers = signRequest(env.bId, env.bSigning.privateKey, body, 0);
      const res = await request(env.app)
        .post('/api/handoff/yield')
        .set(headers)
        .set('Connection', 'close')
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(env.getHandoffYieldFrom()).toBe(env.bId);
    });

    it('rejects an unauthenticated yield (401)', async () => {
      const res = await request(env.app)
        .post('/api/handoff/yield')
        .set('Connection', 'close')
        .send({ yield: true });

      expect(res.status).toBe(401);
    });

    it('returns 503 (never a silent ok) when the ack/yield callbacks are unwired', async () => {
      // A route set built WITHOUT onHandoffAck/onHandoffYield — the honest
      // "not available yet" state, consistent with the live-tail receiver.
      const bareDeps: MachineAuthDeps = {
        identityManager: env.identityManager,
        nonceStore: env.nonceStore,
        securityLog: env.securityLog,
        localMachineId: env.aId,
      };
      const bareRoutes = createMachineRoutes({
        identityManager: env.identityManager,
        heartbeatManager: env.heartbeatManager,
        securityLog: env.securityLog,
        authDeps: bareDeps,
        localMachineId: env.aId,
        localSigningKeyPem: env.aSigning.privateKey,
        onDemote: () => {},
        onPromote: () => {},
        onHandoffRequest: async () => ({ ready: true, state: { jobs: [], sessions: [] } }),
        // onHandoffAck / onHandoffYield intentionally omitted
      });
      const bareApp = express();
      bareApp.use(express.json());
      bareApp.use(bareRoutes);

      const ackHeaders = signRequest(env.bId, env.bSigning.privateKey, validAck, 0);
      const ackRes = await request(bareApp)
        .post('/api/handoff/ack')
        .set(ackHeaders)
        .set('Connection', 'close')
        .send(validAck);
      expect(ackRes.status).toBe(503);

      const yieldBody = { yield: true, from: env.bId };
      const yieldHeaders = signRequest(env.bId, env.bSigning.privateKey, yieldBody, 1);
      const yieldRes = await request(bareApp)
        .post('/api/handoff/yield')
        .set(yieldHeaders)
        .set('Connection', 'close')
        .send(yieldBody);
      expect(yieldRes.status).toBe(503);

      const beginBody = {
        manifest: {
          tailSeq: 1,
          ingressPosition: { platform: 'telegram', cursor: 1, capturedAt: new Date().toISOString() },
          threadHistoryHash: 'x',
          topic: 1,
        },
      };
      const beginHeaders = signRequest(env.bId, env.bSigning.privateKey, beginBody, 2);
      const beginRes = await request(bareApp)
        .post('/api/handoff/begin')
        .set(beginHeaders)
        .set('Connection', 'close')
        .send(beginBody);
      expect(beginRes.status).toBe(503);
    });
  });

  // ── State Sync ─────────────────────────────────────────────────

  describe('POST /api/sync/state', () => {
    it('accepts valid state sync', async () => {
      const body = {
        type: 'jobs',
        data: [{ slug: 'test-job', lastRun: new Date().toISOString() }],
        timestamp: new Date().toISOString(),
      };
      const headers = signRequest(env.bId, env.bSigning.privateKey, body, 0);

      const res = await request(env.app)
        .post('/api/sync/state')
        .set(headers)
        .set('Connection', 'close')
        .send(body);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('received');
      expect(res.body.type).toBe('jobs');
    });

    it('rejects invalid sync type', async () => {
      const body = { type: 'invalid', data: {} };
      const headers = signRequest(env.bId, env.bSigning.privateKey, body, 0);

      const res = await request(env.app)
        .post('/api/sync/state')
        .set(headers)
        .set('Connection', 'close')
        .send(body);

      expect(res.status).toBe(400);
    });
  });

  // ── Security Log ───────────────────────────────────────────────

  describe('security logging', () => {
    it('logs heartbeat events', async () => {
      const heartbeat = {
        holder: env.bId,
        role: 'awake',
        timestamp: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      };
      const headers = signRequest(env.bId, env.bSigning.privateKey, heartbeat, 0);

      await request(env.app)
        .post('/api/heartbeat')
        .set(headers)
        .set('Connection', 'close')
        .send(heartbeat);

      const events = env.securityLog.readAll();
      const heartbeatEvents = events.filter(e => e.event === 'heartbeat_received');
      expect(heartbeatEvents.length).toBeGreaterThanOrEqual(1);
    });
  });
});

it('binds a booked controller reply to the paired Mini, request, nonce and Studio', async () => {
  const root = fs.mkdtempSync('/tmp/instar-booked-');
  const env = createTestEnv(root);
  const dir = path.join(root, 'state', 'local-verify');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const socket = unixSocketPath(dir, 'rental.sock');
  const file = path.join(dir, 'rental-controller.json');
  const seen: unknown[] = [];
  const server = createListener(client => {
    let line = '';
    client.setEncoding('utf8');
    client.on('data', chunk => {
      line += chunk;
      if (!line.endsWith('\n')) return;
      seen.push(JSON.parse(line));
      client.end(JSON.stringify({ pending: true }) + '\n');
    });
  });
  try {
    await new Promise<void>((resolve, reject) => server.once('error', reject).listen(socket, resolve));
    fs.chmodSync(socket, 0o600);
    const body = { route: rentalRoute, studio: env.aId, message: { op: 'status', generation: 5 } };
    const post = () => request(env.app).post(rentalRoute);
    await post().send(body).expect(401);
    fs.writeFileSync(file, JSON.stringify({ v: 1, mini: 'other' }), { mode: 0o600 });
    await post().set(signRequest(env.bId, env.bSigning.privateKey, body)).send(body).expect(409);
    expect(seen).toEqual([]);
    fs.writeFileSync(file, JSON.stringify({ v: 1, mini: env.bId }));
    const headers = signRequest(env.bId, env.bSigning.privateKey, body);
    const { body: { result, signature } } = await post().set(headers).send(body).expect(200);
    expect(seen).toEqual([body.message]);
    expect(result).toEqual({ pending: true });
    const valid = (nonce: string) => verifyReply(null, Buffer.from('rental-controller-v1\n' +
      requestDigest({ mini: env.bId, studio: env.aId, nonce, body, result })), env.aSigning.publicKey, Buffer.from(signature, 'base64'));
    expect(valid(headers['X-Nonce'])).toBe(true);
    expect(valid('other')).toBe(false);

    const assignments = Array.from({ length: 6855 }, (_, i) =>
      'tests/integration/local-verify/rental-assignment-' + i + '.test.ts');
    const prepare = { route: rentalRoute, studio: env.aId, message: { op: 'prepare', assignments } };
    expect(Buffer.byteLength(JSON.stringify(prepare))).toBeGreaterThan(336_496);
    await post().set(signRequest(env.bId, env.bSigning.privateKey, prepare)).send(prepare).expect(200);
    expect(seen).toEqual([body.message, prepare.message]);
  } finally {
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    env.nonceStore.destroy();
    cleanup(root);
  }
});

it('keeps a listener timeout private and returns the same conflict', async () => {
  const root = fs.mkdtempSync('/tmp/instar-timeout-');
  const env = createTestEnv(root);
  const dir = path.join(root, 'state', 'local-verify');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const socket = unixSocketPath(dir, 'rental.sock');
  const server = createListener(client => {
    client.once('data', () => vi.advanceTimersByTime(55_000));
  });
  try {
    await new Promise<void>((resolve, reject) => server.once('error', reject).listen(socket, resolve));
    fs.chmodSync(socket, 0o600);
    fs.writeFileSync(path.join(dir, 'rental-controller.json'), JSON.stringify({ v: 1, mini: env.bId }), { mode: 0o600 });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const body = { route: rentalRoute, studio: env.aId, message: { op: 'status', detail: 'never log me' } };
    await request(env.app).post(rentalRoute).set(signRequest(env.bId, env.bSigning.privateKey, body))
      .send(body).expect(409, 'Conflict');
    const log = path.join(dir, 'rental-diagnostics.jsonl');
    expect(fs.statSync(log).mode & 0o077).toBe(0);
    expect(JSON.parse(fs.readFileSync(log, 'utf8'))).toEqual({
      at: expect.any(String), elapsedMs: expect.any(Number), op: 'status', status: 409, stage: 'exchange', reason: 'timeout',
    });
  } finally {
    vi.useRealTimers();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    env.nonceStore.destroy();
    cleanup(root);
  }
});
