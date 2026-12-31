/**
 * E2E tests for multi-machine HTTP communication.
 *
 * Spins up two actual AgentServer instances and tests:
 * - Machine-to-machine authentication (Ed25519 signed requests)
 * - Heartbeat exchange between machines
 * - Full challenge-response handoff flow
 * - Pairing endpoint (unauthenticated)
 * - State sync endpoint
 *
 * These tests exercise the real HTTP stack, middleware, and crypto.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { AgentServer } from '../../src/server/AgentServer.js';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { MachineIdentityManager, generateMachineId, generateSigningKeyPair, generateEncryptionKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { HandoffWireTransport } from '../../src/core/HandoffWireTransport.js';
import type { HandoffAck } from '../../src/core/HandoffSentinel.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { signRequest, machineAuthV2Message, machineAuthRejectMessage, v2SignatureHash } from '../../src/server/machineAuth.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-http-e2e-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/multi-machine-http.test.ts:33' });
}

/**
 * Create a fully initialized machine environment with identity, keys, and config.
 */
function createMachineEnv(name: string, port: number, role: 'awake' | 'standby' = 'awake') {
  const stateDir = createTempDir();
  const projectDir = stateDir; // For simplicity, state dir IS project dir

  const mgr = new MachineIdentityManager(stateDir);
  const machineId = generateMachineId();
  const signingKeys = generateSigningKeyPair();
  const encryptionKeys = generateEncryptionKeyPair();

  // Build identity — store full SPKI DER base64 (matches pemToBase64 behavior)
  const signingPubBase64 = signingKeys.publicKey
    .replace(/-----[A-Z ]+-----/g, '')
    .replace(/\s/g, '');
  const encryptionPubBase64 = encryptionKeys.publicKey
    .replace(/-----[A-Z ]+-----/g, '')
    .replace(/\s/g, '');

  const identity = {
    machineId,
    signingPublicKey: signingPubBase64,
    encryptionPublicKey: encryptionPubBase64,
    name,
    platform: `${os.platform()}-${os.arch()}`,
    createdAt: new Date().toISOString(),
    capabilities: ['sessions'] as string[],
  };

  // Write identity and keys to disk
  const machineDir = path.join(stateDir, 'machine');
  fs.mkdirSync(machineDir, { recursive: true });
  fs.writeFileSync(path.join(machineDir, 'identity.json'), JSON.stringify(identity, null, 2));
  fs.writeFileSync(path.join(machineDir, 'signing-private.pem'), signingKeys.privateKey, { mode: 0o600 });
  fs.writeFileSync(path.join(machineDir, 'encryption-private.pem'), encryptionKeys.privateKey, { mode: 0o600 });

  // Register self in registry
  mgr.registerMachine(identity as any, role);

  // Create minimal config
  const config: InstarConfig = {
    projectName: `test-${name}`,
    projectDir,
    stateDir,
    port,
    host: '127.0.0.1',
    authToken: `test-auth-${name}`,
    claudePath: 'claude',
    tmuxPath: 'tmux',
    scheduler: { enabled: false, timezone: 'UTC' },
    messaging: [],
    monitoring: {},
    requestTimeoutMs: 30000,
  } as InstarConfig;

  return {
    stateDir,
    projectDir,
    mgr,
    identity,
    machineId,
    signingKeys,
    encryptionKeys,
    config,
  };
}

/**
 * Cross-register two machines: each machine knows about the other.
 */
function crossRegister(
  envA: ReturnType<typeof createMachineEnv>,
  envB: ReturnType<typeof createMachineEnv>,
) {
  // A knows about B
  envA.mgr.registerMachine(envB.identity as any, 'standby');
  envA.mgr.storeRemoteIdentity(envB.identity as any);

  // B knows about A
  envB.mgr.registerMachine(envA.identity as any, 'awake');
  envB.mgr.storeRemoteIdentity(envA.identity as any);
}

describe('Multi-Machine HTTP E2E', () => {
  let baseA: string;
  let baseB: string;

  let envA: ReturnType<typeof createMachineEnv>;
  let envB: ReturnType<typeof createMachineEnv>;
  let serverA: AgentServer;
  let serverB: AgentServer;
  let coordA: MultiMachineCoordinator;
  let coordB: MultiMachineCoordinator;
  // Outgoing-side handoff wire bolted into server A — the same transport
  // server.ts wires in production. Lets the e2e prove the ack/yield routes are
  // ALIVE through the real booted server, not silently 503.
  let handoffWireA: HandoffWireTransport;
  // Incoming-side begin capture for server A (proves /api/handoff/begin is alive).
  let beginCapture: { manifest: unknown; from: string } | null = null;

  beforeAll(async () => {
    // Create machine environments
    envA = createMachineEnv('machine-a', 0, 'awake');
    envB = createMachineEnv('machine-b', 0, 'standby');
    crossRegister(envA, envB);

    // Create coordinators — A must start first and write heartbeat before B starts
    const stateA = new StateManager(envA.stateDir);
    coordA = new MultiMachineCoordinator(stateA, { stateDir: envA.stateDir });
    coordA.start(); // This writes a heartbeat as the awake machine

    // Copy A's heartbeat to B's state dir so B sees A is alive
    const heartbeatSrc = path.join(envA.stateDir, 'state', 'heartbeat.json');
    const heartbeatDst = path.join(envB.stateDir, 'state', 'heartbeat.json');
    fs.mkdirSync(path.dirname(heartbeatDst), { recursive: true });
    if (fs.existsSync(heartbeatSrc)) {
      fs.copyFileSync(heartbeatSrc, heartbeatDst);
    }

    const stateB = new StateManager(envB.stateDir);
    coordB = new MultiMachineCoordinator(stateB, { stateDir: envB.stateDir });
    coordB.start(); // Should stay standby because A's heartbeat is fresh

    // Create session managers (minimal — just need them for AgentServer constructor)
    const sessA = new SessionManager({
      stateDir: envA.stateDir,
      claudePath: 'claude',
      tmuxPath: 'tmux',
      projectDir: envA.projectDir,
      port: 0,
    });
    const sessB = new SessionManager({
      stateDir: envB.stateDir,
      claudePath: 'claude',
      tmuxPath: 'tmux',
      projectDir: envB.projectDir,
      port: 0,
    });

    // Outgoing-side handoff wire for server A. peer() is unused here (these
    // tests drive the RECEIVE side: B → A's /api/handoff/{ack,yield}); recordAck
    // / recordYield are local operations the routes invoke.
    handoffWireA = new HandoffWireTransport({
      selfMachineId: envA.machineId,
      signingKeyPem: envA.signingKeys.privateKey,
      peer: () => null,
      nextSequence: () => Date.now(),
    });

    // Create and start servers
    serverA = new AgentServer({
      config: envA.config,
      sessionManager: sessA,
      state: stateA,
      coordinator: coordA,
      localSigningKeyPem: envA.signingKeys.privateKey,
      handoffWireTransport: handoffWireA,
      onHandoffBegin: (manifest, from) => { beginCapture = { manifest, from }; },
    });

    serverB = new AgentServer({
      config: envB.config,
      sessionManager: sessB,
      state: stateB,
      coordinator: coordB,
      localSigningKeyPem: envB.signingKeys.privateKey,
    });

    await serverA.start();
    baseA = boundAgentServerBase(serverA);
    await serverB.start();
    baseB = boundAgentServerBase(serverB);
  }, 15000);

  afterAll(async () => {
    await serverA?.stop();
    await serverB?.stop();
    coordA?.stop();
    coordB?.stop();
    cleanup(envA.stateDir);
    cleanup(envB.stateDir);
  }, 10000);

  it('compares public identities over the signed machine channel without a recovery bearer', async () => {
    const body = { nonce: crypto.randomBytes(32).toString('hex') };
    const res = await fetch(baseB + '/api/identity/projections', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...signRequest(envA.machineId, envA.signingKeys.privateKey, body) },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(200);
    const wire = await res.json() as { nonce: string; projections: { machineId: string }[] };
    expect(wire.nonce).toBe(body.nonce);
    expect(wire.projections.map(row => row.machineId)).toContain(envB.machineId);
  });

  // ── Health Check ────────────────────────────────────────────────

  it('both servers are listening and respond', async () => {
    // Health endpoint may error due to tmux not being available in test env,
    // but the server itself should be responding (not connection refused)
    const respA = await fetch(`${baseA}/health`);
    // Any HTTP response means the server is up — status may be 500 if tmux is unavailable
    expect(respA.status).toBeGreaterThan(0);

    const respB = await fetch(`${baseB}/health`);
    expect(respB.status).toBeGreaterThan(0);
  });

  // ── Machine Auth ────────────────────────────────────────────────

  it('rejects unsigned requests to machine endpoints', async () => {
    const resp = await fetch(`${baseA}/api/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ holder: 'fake', timestamp: new Date().toISOString(), expiresAt: new Date().toISOString() }),
    });
    // Should be 401 or 403 (no auth headers)
    expect(resp.ok).toBe(false);
    expect(resp.status).toBeGreaterThanOrEqual(400);
  });


  it('records an unavailable rental listener locally without exposing the request', async () => {
    const dir = path.join(envA.stateDir, 'state', 'local-verify');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const route = '/local-verify/rental/v1';
    const body = { route, studio: envA.machineId, message: { op: 'prepare', detail: 'private fixture' } };
    const response = await fetch(baseA + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...signRequest(envB.machineId, envB.signingKeys.privateKey, body) },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(409);
    expect(await response.text()).toBe('Conflict');
    const row = fs.readFileSync(path.join(dir, 'rental-diagnostics.jsonl'), 'utf8').trim().split('\n').at(-1)!;
    expect(JSON.parse(row)).toEqual({ at: expect.any(String), elapsedMs: expect.any(Number),
      op: 'prepare', stage: 'listener', status: 409, reason: 'failed' });
  });

  it('team access rows go only to an authenticated machine', async () => {
    const body = { have: { 'x/y': 3 } };
    const refused = await fetch(`${baseA}/api/team-access/rows`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect(refused.ok).toBe(false);
    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, body, 77);
    const ok = await fetch(`${baseA}/api/team-access/rows`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    expect(ok.ok).toBe(true);
    const page = await ok.json() as { rows: unknown[]; vector: Record<string, number>; starts?: Record<string, number>; standing?: Record<string, unknown> };
    // Two real servers: a new agent's log is empty. The page also carries this machine's standing and stream starts.
    expect(page.rows).toEqual([]);
    expect(page.vector).toEqual({});
    expect(page.starts).toEqual({});
    expect(page.standing).toEqual(expect.objectContaining({ enforcement: expect.any(Number) }));
  });

  it('rows can be pushed only by an authenticated machine, and only as a list', async () => {
    const body = { rows: 'not-a-list' };
    const refused = await fetch(`${baseA}/api/team-access/push`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect(refused.ok).toBe(false);
    expect(refused.status).not.toBe(400);
    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, body, 78);
    const bad = await fetch(`${baseA}/api/team-access/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    expect(bad.status).toBe(400);
  });

  it('accepts properly signed requests', async () => {
    const heartbeat = {
      holder: envB.machineId,
      role: 'standby',
      timestamp: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    };

    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, heartbeat, 1);

    const resp = await fetch(`${baseA}/api/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(heartbeat),
    });

    expect(resp.ok).toBe(true);
    const body = await resp.json() as { status: string };
    expect(body.status).toBe('acknowledged');
  });

  it('passes a signed full rental list to the unbooked controller and rejects its unsigned length before upload', async () => {
    const route = '/local-verify/rental/v1';
    const assignments = Array.from({ length: 6855 }, (_, i) =>
      'tests/integration/local-verify/rental-assignment-' + i + '.test.ts');
    const prepare = { route, studio: envA.machineId, message: { op: 'prepare', assignments } };
    const body = JSON.stringify(prepare);
    expect(Buffer.byteLength(body)).toBeGreaterThan(336_496);
    const headers = { 'Content-Type': 'application/json' };
    const signed = await fetch(baseA + route, {
      method: 'POST', headers: { ...headers, ...signRequest(envB.machineId, envB.signingKeys.privateKey, prepare) }, body,
    });
    // No booking exists in this server. Only the controller can return this conflict.
    expect(signed.status).toBe(409);
    expect(await signed.text()).toBe('Conflict');

    // The parser rejects the declared length before reading. Uploading while it closes can mask the 413 with EPIPE.
    const unsigned = await new Promise<{ status?: number; text: string }>((resolve, reject) => {
      const req = http.request(baseA + route, {
        method: 'POST', agent: false, headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
      }, res => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { text += chunk; });
        res.once('error', reject);
        res.once('end', () => { resolve({ status: res.statusCode, text }); req.destroy(); });
      });
      req.once('error', reject);
      req.setTimeout(5000, () => req.destroy(new Error('No response to unsigned rental headers')));
      req.flushHeaders();
    });
    expect(unsigned.status).toBe(413);
    expect(JSON.parse(unsigned.text)).toEqual({ error: 'body-too-large' });
  });

  // SEC-147 stage 1: a binding signature names the route and the receiving machine.
  function withBinding(body: unknown, method: string, p: string, recipient: string) {
    const h = signRequest(envB.machineId, envB.signingKeys.privateKey, body) as unknown as Record<string, string>;
    const bodyHash = crypto.createHash('sha256').update(JSON.stringify(body) || '').digest('hex');
    return { ...h, 'X-Signature-V2': sign(machineAuthV2Message({
      machineId: h['X-Machine-Id'], timestamp: h['X-Timestamp'], nonce: h['X-Nonce'], sequence: h['X-Sequence'],
      bodyHash, method, path: p, recipientMachineId: recipient,
    }), envB.signingKeys.privateKey) };
  }

  it('accepts a binding signature for this route and this machine (SEC-147 stage 1)', async () => {
    const heartbeat = { holder: envB.machineId, role: 'standby', timestamp: new Date().toISOString(), expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
    const resp = await fetch(`${baseA}/api/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...withBinding(heartbeat, 'POST', '/api/heartbeat', envA.machineId) },
      body: JSON.stringify(heartbeat),
    });
    expect(resp.ok).toBe(true);
  });

  it('refuses a binding signed for another route, with a rejection the receiver signs (SEC-147 stage 1)', async () => {
    const heartbeat = { holder: envB.machineId, role: 'standby', timestamp: new Date().toISOString(), expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
    const headers = withBinding(heartbeat, 'POST', '/api/handoff/yield', envA.machineId);
    const resp = await fetch(`${baseA}/api/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(heartbeat),
    });
    expect(resp.status).toBe(403);
    expect(((await resp.json()) as { error: string }).error).toBe('binding-mismatch');
    const raw = resp.headers.get('x-machine-auth-reject') ?? '';
    const dot = raw.indexOf('.');
    expect(raw.slice(0, dot)).toBe(envA.machineId);
    const bodyHash = crypto.createHash('sha256').update(JSON.stringify(heartbeat)).digest('hex');
    expect(verify(machineAuthRejectMessage(envA.machineId, headers['X-Nonce'], bodyHash, v2SignatureHash(headers['X-Signature-V2'])), raw.slice(dot + 1), envA.signingKeys.publicKey)).toBe(true);
  });

  // ── Pairing ─────────────────────────────────────────────────────

  it('pairing endpoint works without machine auth (code-authenticated, non-interactive)', async () => {
    // Seed an active pairing session on A, as `instar pair` would. /api/pair is
    // still reachable without machine auth (it is the bootstrap), but it now
    // validates the code against this session and auto-registers the joiner
    // instead of being signal-only.
    const { PairingSessionStore } = await import('../../src/core/PairingSessionStore.js');
    const { createPairingSession } = await import('../../src/core/PairingProtocol.js');
    new PairingSessionStore(envA.stateDir).save(
      createPairingSession({ code: 'TEST-CODE-1234', expiryMs: 600_000 }),
    );

    const resp = await fetch(`${baseA}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pairingCode: 'TEST-CODE-1234',
        machineIdentity: envB.identity,
        ephemeralPublicKey: 'test-ephemeral-key',
        advertisedUrl: 'https://machine-b.example.dev',
      }),
    });

    expect(resp.ok).toBe(true);
    const body = await resp.json() as { status: string; machineIdentity: any };
    expect(body.status).toBe('paired');
    expect(body.machineIdentity.machineId).toBe(envA.machineId);
    // A now knows B's reachable URL (closes the one-directional gap).
    expect(envA.mgr.getMachineUrl(envB.machineId)).toBe('https://machine-b.example.dev');
  });

  it('pairing refuses a joiner that presents the inviter\'s own identity, without spending the code (ACT-1302)', async () => {
    // A copied agent home carries the inviter's identity.json; `instar join`
    // on such a home used to pair "as" the inviter (sagemind Studio booted as
    // the laptop). The real server path must refuse before validating the code.
    const { PairingSessionStore } = await import('../../src/core/PairingSessionStore.js');
    const { createPairingSession } = await import('../../src/core/PairingProtocol.js');
    const store = new PairingSessionStore(envA.stateDir);
    store.save(createPairingSession({ code: 'CLONE-CODE-0002', expiryMs: 600_000 }));

    const resp = await fetch(`${baseA}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pairingCode: 'CLONE-CODE-0002',
        machineIdentity: envA.identity,
        ephemeralPublicKey: 'test-ephemeral-key',
      }),
    });

    expect(resp.status).toBe(409);
    const body = await resp.json() as { error: string };
    expect(body.error).toBe('joiner-identity-is-inviter');
    const session = store.load()!;
    expect(session.consumed).toBeFalsy();
    expect(session.failedAttempts ?? 0).toBe(0);
  });

  // ── Full Handoff Flow ──────────────────────────────────────────

  it('full challenge-response handoff: B takes over from A', async () => {
    const baseUrl = baseA;

    // Step 1: B requests a challenge from A
    const challengeHeaders = signRequest(envB.machineId, envB.signingKeys.privateKey, {}, 10);
    const challengeResp = await fetch(`${baseUrl}/api/handoff/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...challengeHeaders },
      body: JSON.stringify({}),
    });

    expect(challengeResp.ok).toBe(true);
    const { challenge, expiresAt } = await challengeResp.json() as { challenge: string; expiresAt: string };
    expect(challenge).toBeTruthy();
    expect(expiresAt).toBeTruthy();

    // Step 2: B signs the challenge
    // The server expects: challenge|sender_machine_id|receiver_machine_id|bodyHash
    const bodyForHash = {}; // empty because we only send challenge + signature
    const bodyHash = crypto.createHash('sha256')
      .update(JSON.stringify(bodyForHash))
      .digest('hex');
    const challengeMessage = `${challenge}|${envB.machineId}|${envA.machineId}|${bodyHash}`;
    const challengeSignature = sign(challengeMessage, envB.signingKeys.privateKey);

    // Step 3: B sends the handoff request with signed challenge
    const handoffBody = { challenge, challengeSignature };
    const handoffHeaders = signRequest(envB.machineId, envB.signingKeys.privateKey, handoffBody, 11);

    const handoffResp = await fetch(`${baseUrl}/api/handoff/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...handoffHeaders },
      body: JSON.stringify(handoffBody),
    });

    expect(handoffResp.ok).toBe(true);
    const result = await handoffResp.json() as { status: string; message?: string; state?: unknown };
    expect(result.status).toBe('handed-off');
    expect(result.message).toContain('Handoff complete');

    // Step 4: Verify role changes in A's registry
    const registryA = envA.mgr.loadRegistry();
    expect(registryA.machines[envA.machineId].role).toBe('standby');
    expect(registryA.machines[envB.machineId].role).toBe('awake');

    // Step 5: Verify coordinator state on A
    expect(coordA.isAwake).toBe(false);
  });

  it('rejects handoff with wrong challenge signature', async () => {
    // Re-register A as awake for this test (it was demoted in the previous test)
    envA.mgr.updateRole(envA.machineId, 'awake');
    envA.mgr.updateRole(envB.machineId, 'standby');
    coordA.promoteToAwake('test re-promotion');

    const baseUrl = baseA;

    // Get a challenge
    const challengeHeaders = signRequest(envB.machineId, envB.signingKeys.privateKey, {}, 20);
    const challengeResp = await fetch(`${baseUrl}/api/handoff/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...challengeHeaders },
      body: JSON.stringify({}),
    });
    const { challenge } = await challengeResp.json() as { challenge: string };

    // Sign with wrong message (tamper with the challenge)
    const wrongSignature = sign('wrong-data', envB.signingKeys.privateKey);

    const handoffBody = { challenge, challengeSignature: wrongSignature };
    const handoffHeaders = signRequest(envB.machineId, envB.signingKeys.privateKey, handoffBody, 21);

    const handoffResp = await fetch(`${baseUrl}/api/handoff/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...handoffHeaders },
      body: JSON.stringify(handoffBody),
    });

    expect(handoffResp.ok).toBe(false);
    expect(handoffResp.status).toBe(403);
    const body = await handoffResp.json() as { error: string };
    expect(body.error.toLowerCase()).toContain('signature');
  });

  it('rejects replayed challenge', async () => {
    const baseUrl = baseA;

    // Get a challenge
    const challengeHeaders = signRequest(envB.machineId, envB.signingKeys.privateKey, {}, 30);
    const challengeResp = await fetch(`${baseUrl}/api/handoff/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...challengeHeaders },
      body: JSON.stringify({}),
    });
    const { challenge } = await challengeResp.json() as { challenge: string };

    // Build a valid signature
    const bodyHash = crypto.createHash('sha256').update(JSON.stringify({})).digest('hex');
    const challengeMessage = `${challenge}|${envB.machineId}|${envA.machineId}|${bodyHash}`;
    const challengeSignature = sign(challengeMessage, envB.signingKeys.privateKey);

    // First use: valid
    const handoffBody = { challenge, challengeSignature };
    const headers1 = signRequest(envB.machineId, envB.signingKeys.privateKey, handoffBody, 31);
    const resp1 = await fetch(`${baseUrl}/api/handoff/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers1 },
      body: JSON.stringify(handoffBody),
    });
    expect(resp1.ok).toBe(true);

    // Second use: rejected (challenge consumed)
    const headers2 = signRequest(envB.machineId, envB.signingKeys.privateKey, handoffBody, 32);
    const resp2 = await fetch(`${baseUrl}/api/handoff/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers2 },
      body: JSON.stringify(handoffBody),
    });
    expect(resp2.ok).toBe(false);
    expect(resp2.status).toBe(403);
  });

  // ── Planned-handoff ack / yield wire (spec §8 G3d/G3e) ─────────
  // These prove the routes are ALIVE through the real booted server: a signed
  // ack delivered over HTTP resolves the outgoing transport's pending awaitAck,
  // and a signed yield fires the registered yield handler. The contrast with the
  // 503-when-unwired integration test is what "feature is alive" means here.

  it('planned-handoff begin: B\'s signed manifest reaches A\'s onHandoffBegin', async () => {
    const baseUrl = baseA;
    const body = {
      manifest: {
        tailSeq: 7,
        ingressPosition: { platform: 'telegram', cursor: 555, capturedAt: new Date().toISOString() },
        threadHistoryHash: 'feedface',
        topic: 99,
      },
    };
    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, body, 35);
    const resp = await fetch(`${baseUrl}/api/handoff/begin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    expect(resp.status).toBe(200);
    expect(beginCapture).not.toBeNull();
    expect(beginCapture!.from).toBe(envB.machineId);
    expect((beginCapture!.manifest as { tailSeq: number }).tailSeq).toBe(7);
  });

  it('planned-handoff ack: B\'s signed echo resolves A\'s pending awaitAck', async () => {
    const baseUrl = baseA;
    const ackEcho: HandoffAck = {
      tailSeq: 42,
      ingressPosition: { platform: 'telegram', cursor: 1234, capturedAt: new Date().toISOString() },
      threadHistoryHash: 'deadbeefcafe',
    };
    // A's outgoing transport begins waiting for the incoming's ack.
    const pending = handoffWireA.awaitAck(3000);

    const body = { ack: ackEcho };
    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, body, 36);
    const resp = await fetch(`${baseUrl}/api/handoff/ack`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    expect(resp.status).toBe(200);

    const resolved = await pending;
    expect(resolved).not.toBeNull();
    expect(resolved!.tailSeq).toBe(42);
    expect(resolved!.threadHistoryHash).toBe('deadbeefcafe');
  });

  it('planned-handoff yield: B\'s signed yield fires A\'s registered handler', async () => {
    const baseUrl = baseA;
    let fired = false;
    handoffWireA.onYield(() => { fired = true; });

    const body = { yield: true, from: envB.machineId };
    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, body, 37);
    const resp = await fetch(`${baseUrl}/api/handoff/yield`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    expect(resp.status).toBe(200);
    expect(fired).toBe(true);
  });

  it('rejects an unsigned ack (401) and a malformed echo (400)', async () => {
    const baseUrl = baseA;
    // Unsigned → machine auth rejects before the handler.
    const unsigned = await fetch(`${baseUrl}/api/handoff/ack`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ack: { tailSeq: 1, ingressPosition: { offset: 0 }, threadHistoryHash: 'x' } }),
    });
    expect(unsigned.status).toBe(401);

    // Signed but malformed echo (missing ingressPosition + threadHistoryHash) → 400.
    const bad = { ack: { tailSeq: 1 } };
    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, bad, 38);
    const resp = await fetch(`${baseUrl}/api/handoff/ack`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(bad),
    });
    expect(resp.status).toBe(400);
  });

  // ── State Sync ─────────────────────────────────────────────────

  it('accepts authenticated state sync', async () => {
    // Re-promote A for this test
    envA.mgr.updateRole(envA.machineId, 'awake');
    coordA.promoteToAwake('test re-promotion for sync');

    const syncBody = {
      type: 'jobs',
      data: { jobs: [{ slug: 'health-check', lastRun: new Date().toISOString() }] },
      timestamp: new Date().toISOString(),
    };

    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, syncBody, 40);
    const resp = await fetch(`${baseA}/api/sync/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(syncBody),
    });

    expect(resp.ok).toBe(true);
    const body = await resp.json() as { status: string; type: string };
    expect(body.status).toBe('received');
    expect(body.type).toBe('jobs');
  });

  it('rejects invalid sync type', async () => {
    const syncBody = {
      type: 'invalid',
      data: {},
      timestamp: new Date().toISOString(),
    };

    const headers = signRequest(envB.machineId, envB.signingKeys.privateKey, syncBody, 41);
    const resp = await fetch(`${baseA}/api/sync/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(syncBody),
    });

    expect(resp.ok).toBe(false);
    expect(resp.status).toBe(400);
  });
});
