/**
 * Tier-3 "feature is alive" E2E for the placement-observability + deterministic-
 * transfer routes (multi-machine robustness, 2026-06-04). Per CLAUDE.md the Tier-3
 * test is "the single most important test for any feature with API routes": it
 * proves the routes are reachable through the REAL AgentServer stack (auth
 * middleware, error handling) and return 200 — not 503 because a dep wasn't wired.
 *
 * Spins up one real AgentServer with the pool deps wired (machinePoolRegistry,
 * sessionOwnershipRegistry, topicPinStore, meshSelfId, resolveRouterUrl) and drives
 * GET /pool/placement + POST /pool/transfer over HTTP with Bearer auth.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MachinePoolRegistry, captureHardware } from '../../src/core/MachinePoolRegistry.js';
import { SessionOwnershipRegistry, InMemorySessionOwnershipStore } from '../../src/core/SessionOwnershipRegistry.js';
import { TopicPlacementPinStore } from '../../src/core/TopicPlacementPinStore.js';
import type { InstarConfig, MachineIdentity } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { installPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';

function identity(machineId: string, name: string): MachineIdentity {
  return { machineId, signingPublicKey: 'sk', encryptionPublicKey: 'ek', name, platform: 'darwin-arm64', createdAt: new Date().toISOString(), capabilities: ['sessions'] };
}

describe('E2E: pool placement + transfer routes are ALIVE through the real AgentServer', () => {
  const SELF = 'm_a';
  const PEER = 'm_b';
  const TOKEN = 'e2e-token';
  let dir: string;
  let server: AgentServer;
  let pinStore: TopicPlacementPinStore;
  let ownReg: SessionOwnershipRegistry;
  let base: string;
  let peer: http.Server;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-alive-e2e-'));
    const idMgr = new MachineIdentityManager(path.join(dir, '.instar'));
    idMgr.registerMachine(identity(SELF, 'mac-mini'), 'awake');
    idMgr.registerMachine(identity(PEER, 'laptop'), 'standby');
    idMgr.recordSelfHardware(SELF, captureHardware('1.3.75'));

    const registry = new MachinePoolRegistry({
      listMachines: () => idMgr.getActiveMachines().map(({ machineId, entry }) => ({ machineId, nickname: entry.nickname, hardware: entry.hardware })),
      clockSkewToleranceMs: 300_000,
      failoverThresholdMs: 60_000,
    });
    registry.recordHeartbeat({ machineId: SELF, selfReportedLastSeen: new Date().toISOString(), loadAvg: 1 });
    registry.recordHeartbeat({ machineId: PEER, selfReportedLastSeen: new Date().toISOString(), loadAvg: 1 });

    const seen = new Set<string>();
    ownReg = new SessionOwnershipRegistry({
      store: new InMemorySessionOwnershipStore(),
      seenNonce: (k) => seen.has(k),
      recordNonce: (k) => seen.add(k),
    });
    // Own topic 500 on the peer so placement has a concrete answer.
    ownReg.cas({ type: 'place', machineId: PEER }, { sessionKey: '500', sender: 'ROUTER', nonce: 'p500' });
    ownReg.cas({ type: 'claim', machineId: PEER }, { sessionKey: '500', sender: PEER, nonce: 'c500' });
    pinStore = new TopicPlacementPinStore({ filePath: path.join(dir, 'topic-pins.json') });

    // The other machine refuses a token that is not its own, as every paired machine does.
    peer = http.createServer((_req, res) => { res.writeHead(403).end('{}'); });
    await new Promise<void>((r) => peer.listen(0, '127.0.0.1', r));

    const config = {
      projectName: 'pool-alive-e2e',
      projectDir: dir,
      stateDir: dir,
      port: 0,
      authToken: TOKEN,
    } as unknown as InstarConfig;

    server = new AgentServer({
      config,
      sessionManager: new SessionManager({ projectDir: dir, port: 0 }),
      state: new StateManager(dir),
      machinePoolRegistry: registry,
      sessionOwnershipRegistry: ownReg,
      topicPinStore: pinStore,
      meshSelfId: SELF,
      meshRpcDispatcher: new MeshRpcDispatcher({
        verify: {
          selfMachineId: SELF, now: Date.now, seenNonce: () => false,
          verify: (bytes, signature) => signature === 'fixture:' + bytes,
          isRegisteredPeer: id => id === PEER,
        },
        rbac: { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null },
        handlers: {}, recordNonce: () => {},
      }),
      resolveRouterUrl: () => null, // single node acting as holder
      resolvePeerUrls: () => [{ machineId: PEER, url: `http://127.0.0.1:${(peer.address() as AddressInfo).port}`, kind: 'lan' }],
    });
    await server.start();
    base = boundAgentServerBase(server);
  }, 20000);

  afterAll(async () => {
    installPoolRouteGet(null);
    await server?.stop();
    await new Promise((r) => peer.close(r));
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/pool-placement-transfer-alive.test.ts' });
  });

  const auth = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

  it('GET /pool/placement is ALIVE (200, not 503) through the real stack', async () => {
    const res = await fetch(`${base}/pool/placement?topic=500`, { headers: auth });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.reason).toBe('placed');
    expect(body.owner).toBe(PEER);
    expect(body.ownerNickname).toBe('Laptop');
  });

  it('POST /pool/transfer is ALIVE (200, not 503) and pins the topic', async () => {
    const res = await fetch(`${base}/pool/transfer`, { method: 'POST', headers: auth, body: JSON.stringify({ topic: 501, to: 'Laptop' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.targetMachine).toBe(PEER);
    // Observable: the pin the transfer set is now reported by the placement route.
    const after = await fetch(`${base}/pool/placement?topic=501`, { headers: auth });
    expect((await after.json()).reason).toBe('pinned');
  });

  // The live-caught self-nickname bug: a machine must resolve its OWN nickname.
  // SELF here is "Mac Mini" — transferring to "Mac Mini" exercises self-resolution
  // through the real stack (this 404'd as "unknown machine" before the fix).
  it('POST /pool/transfer resolves THIS machine\'s OWN nickname (self-nickname fix)', async () => {
    const res = await fetch(`${base}/pool/transfer`, { method: 'POST', headers: auth, body: JSON.stringify({ topic: 502, to: 'Mac Mini' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.targetMachine).toBe(SELF);
    expect(body.targetNickname).toBe('Mac Mini');
  });

  it('a topic comes back from another machine without a question about work that is not there', async () => {
    let sessions: unknown = [{ topic: '503', active: true, paused: false, goal: 'paint the shed', startedAt: null, durationSeconds: null }];
    installPoolRouteGet(async (_machine, route) => ({ ok: true, status: 200, result: { ok: true, status: 200, body: JSON.stringify(route === '/autonomous/sessions' ? { sessions } : {}) } }));
    const back = (topic: number) => fetch(`${base}/pool/transfer`, { method: 'POST', headers: auth, body: JSON.stringify({ topic, to: 'Mac Mini' }) });
    for (const id of ['503', '504', '505', '506']) {
      ownReg.cas({ type: 'place', machineId: PEER }, { sessionKey: id, sender: 'ROUTER', nonce: `p${id}` });
      ownReg.cas({ type: 'claim', machineId: PEER }, { sessionKey: id, sender: PEER, nonce: `c${id}` });
    }
    const busy = await back(503);
    expect(busy.status).toBe(409);
    expect((await busy.json()).prompt).toContain('paint the shed');
    // A number that was cleaned on its way, and an answer without a list, say nothing: the person is asked.
    for (const [topic, answer] of [[505, [{ topic: '5[redacted]', active: true, paused: false }]], [506, undefined]] as const) {
      sessions = answer;
      const unclear = await back(topic);
      expect(unclear.status).toBe(409);
      expect((await unclear.json()).detail).toBe('run-state-unknown');
    }
    sessions = [];
    expect((await back(504)).status).toBe(200);
  });

  it('a signed move without a current leader stops at the receiving server', async () => {
    const client = new MeshRpcClient({ selfMachineId: PEER, sign: bytes => 'fixture:' + bytes, nonce: () => 'once' });
    const reply = await client.send({ machineId: SELF, url: base }, {
      type: 'holder-request', request: { operation: 'transfer', topic: '503', to: 'Laptop', confirm: false },
    }, 0);
    expect(reply).toMatchObject({ ok: true, result: { status: 409, body: { error: 'not-lease-holder' } } });
    const denied = await fetch(base + '/pool/transfer', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: 503, to: 'Laptop' }),
    });
    expect([401, 403]).toContain(denied.status);
    expect(pinStore.get('503')).toBeFalsy();
  });

  it('routes sit behind auth (401/403 without a Bearer token) — proves the real middleware stack', async () => {
    const res = await fetch(`${base}/pool/placement?topic=500`);
    expect([401, 403]).toContain(res.status);
  });
});
