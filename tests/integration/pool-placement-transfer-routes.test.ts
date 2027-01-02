/**
 * Integration ("feature-alive") tests for the topic placement-observability +
 * deterministic-transfer routes (Multi-Machine Session Pool robustness, 2026-06-04):
 *   GET  /pool/placement?topic=N   — which machine + WHY (pinned vs placed) + holder
 *   POST /pool/transfer {topic,to}  — deterministic move via the validated planner
 *
 * Stands up the real router with a minimal RouteContext (machinePoolRegistry +
 * sessionOwnershipRegistry + topicPinStore + a coordinator stub) and drives it over
 * HTTP. The forwarding cases add a second router with its own authentication.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import { generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { MeshRpcDispatcher, type MeshCommand } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { setAppPoolMoves } from '../../src/core/appConversationMove.js';
import { authMiddleware, POOL_TRANSFER_TIMEOUT_MS } from '../../src/server/middleware.js';
import { createRoutes } from '../../src/server/routes.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MachinePoolRegistry, captureHardware } from '../../src/core/MachinePoolRegistry.js';
import { SessionOwnershipRegistry, InMemorySessionOwnershipStore } from '../../src/core/SessionOwnershipRegistry.js';
import { TopicPlacementPinStore } from '../../src/core/TopicPlacementPinStore.js';
import type { MachineIdentity } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function identity(machineId: string, name: string, platform = 'darwin-arm64'): MachineIdentity {
  return { machineId, signingPublicKey: 'sk', encryptionPublicKey: 'ek', name, platform, createdAt: new Date().toISOString(), capabilities: ['sessions'] };
}

interface Server { url: string; close: () => Promise<void>; }
async function listen(app: express.Express): Promise<Server> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

describe('Pool placement + transfer routes (multi-machine robustness)', () => {
  let dir: string;
  let idMgr: MachineIdentityManager;
  let registry: MachinePoolRegistry;
  let ownReg: SessionOwnershipRegistry;
  let pinStore: TopicPlacementPinStore;
  let server: Server;
  let placements: Array<Record<string, unknown>>;
  let sendDrainCalls: Array<{ owner: string; sk: string; target: string; epoch: number }>;
  let sendDrainImpl: (owner: string, sk: string, target: string, epoch: number) => { ok: boolean; status?: string; reason?: string; runSuspended?: boolean; claimLanded?: boolean };
  let remoteAutonomousRun: { goal: string | null; remainingMinutes: number | null } | null;
  let remoteProbeImpl: (() => Promise<{ goal: string | null; remainingMinutes: number | null } | null>) | null;
  let remoteProbeCapabilityPresent: boolean;
  let workingSetKicks: Array<{ machineId: string; topic: number }>;
  let routeCtx: any;
  const SELF = 'm_a'; // "Mac Mini" — the holder answering these requests
  const PEER = 'm_b'; // "Laptop"

  /** Make a session owned (active) by `machineId`. */
  function own(sessionKey: string, machineId: string): void {
    ownReg.cas({ type: 'place', machineId }, { sessionKey, sender: 'ROUTER', nonce: `p:${sessionKey}:${machineId}` });
    ownReg.cas({ type: 'claim', machineId }, { sessionKey, sender: machineId, nonce: `c:${sessionKey}:${machineId}` });
  }

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-pt-'));
    idMgr = new MachineIdentityManager(path.join(dir, '.instar'));
    idMgr.registerMachine(identity(SELF, 'mac-mini'), 'awake'); // → "Mac Mini"
    idMgr.registerMachine(identity(PEER, 'laptop'), 'standby'); // → "Laptop"
    idMgr.recordSelfHardware(SELF, captureHardware('1.3.75'));

    registry = new MachinePoolRegistry({
      listMachines: () =>
        idMgr.getActiveMachines().map(({ machineId, entry }) => ({ machineId, nickname: entry.nickname, hardware: entry.hardware })),
      clockSkewToleranceMs: 300_000,
      failoverThresholdMs: 60_000,
    });
    // Both online (so a transfer to a peer is not gated on confirm).
    registry.recordHeartbeat({ machineId: SELF, selfReportedLastSeen: new Date().toISOString(), loadAvg: 1 });
    registry.recordHeartbeat({ machineId: PEER, selfReportedLastSeen: new Date().toISOString(), loadAvg: 1 });

    const seen = new Set<string>();
    ownReg = new SessionOwnershipRegistry({
      store: new InMemorySessionOwnershipStore(),
      seenNonce: (k) => seen.has(k),
      recordNonce: (k) => seen.add(k),
    });
    pinStore = new TopicPlacementPinStore({ filePath: path.join(dir, 'topic-pins.json') });

    const coordinator: any = {
      currentLeaseHolder: () => SELF,
      getSyncStatus: () => ({ enabled: true, role: 'awake', leaseHolder: SELF, leaseEpoch: 3, holdsLease: true, splitBrainState: 'clear', protocolVersion: 1, awakeMachineCount: 1, awakeMachineCountSource: 'lease-live' }),
      managers: { identityManager: idMgr },
    };
    placements = [];
    sendDrainCalls = [];
    sendDrainImpl = () => ({ ok: true, status: 'drained' });
    remoteAutonomousRun = null;
    remoteProbeImpl = null;
    remoteProbeCapabilityPresent = true;
    workingSetKicks = [];
    routeCtx = {
      config: { authToken: 'test', stateDir: dir, port: 0 },
      stateDir: dir,
      coordinator,
      // WS1.2 drain seam: records every order; per-test impl shapes the outcome.
      sendDrain: (owner: string, sk: string, target: string, epoch: number) => {
        sendDrainCalls.push({ owner, sk, target, epoch });
        return Promise.resolve(sendDrainImpl(owner, sk, target, epoch));
      },
      machinePoolRegistry: registry,
      sessionOwnershipRegistry: ownReg,
      topicPinStore: pinStore,
      meshSelfId: SELF,
      kickWorkingSetOnMachine: (machineId: string, topic: number) => workingSetKicks.push({ machineId, topic }),
      resolveRouterUrl: () => null, // we are the holder → answer locally
      // Coherence journal seam (finding #5): capture every placement entry the
      // transfer handler emits, exactly as the live journal would receive it.
      state: { getCoherenceJournal: () => ({ emitPlacement: (topic: number, data: Record<string, unknown>) => placements.push({ topic, ...data }) }) },
    };
    Object.defineProperty(routeCtx, 'autonomousRunOnMachine', {
      get: () => remoteProbeCapabilityPresent
        ? async () => remoteProbeImpl ? remoteProbeImpl() : remoteAutonomousRun
        : null,
    });
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(routeCtx.config.authToken));
    app.use(createRoutes(routeCtx));
    server = await listen(app);
  });
  afterEach(async () => {
    await server.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-placement-transfer-routes.test.ts' });
  });

  async function api(p: string, init?: RequestInit) {
    const res = await fetch(server.url + p, { ...init, headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  }

  describe('signed holder requests', () => {
    let holder: Server;
    let holding: boolean;
    let active: boolean;
    let loseReply: boolean;
    let bearerCalls: number;
    let sent: number[];
    let requesterKicks: number[];
    let client: MeshRpcClient;

    beforeEach(async () => {
      holding = active = true;
      loseReply = false;
      bearerCalls = 0;
      sent = [];
      requesterKicks = [];
      const keys = generateKeyPairSync('ed25519');
      const used = new Set<string>();
      const dispatcher = new MeshRpcDispatcher({
        verify: {
          selfMachineId: SELF, now: Date.now, seenNonce: (_, n) => used.has(n),
          verify: (bytes, sig) => verify(null, Buffer.from(bytes), keys.publicKey, Buffer.from(sig, 'base64')),
          isRegisteredPeer: id => active && id === PEER,
        },
        recordNonce: (_, n) => used.add(n), handlers: {},
        rbac: { routerHolder: () => holding ? SELF : null, ownerOf: () => null, placementTargetOf: () => null },
      });
      const app = express();
      app.use(express.json());
      app.use((req, _res, next) => { if (req.headers.authorization) bearerCalls++; next(); });
      app.use(authMiddleware('holder-fixture'));
      const holderCtx = {
        ...routeCtx, meshRpcDispatcher: dispatcher, autonomousRunOnMachine: routeCtx.autonomousRunOnMachine,
        config: { ...routeCtx.config, authToken: 'holder-fixture' },
        coordinator: { ...routeCtx.coordinator, holdsLease: () => holding },
        resolveRouterUrl: () => server.url,
      };
      app.use(createRoutes(holderCtx));
      holder = await listen(app);
      client = new MeshRpcClient({
        selfMachineId: PEER, nonce: randomUUID,
        sign: bytes => sign(null, Buffer.from(bytes), keys.privateKey).toString('base64'),
      });
      routeCtx.meshSelfId = PEER;
      routeCtx.resolveRouterUrl = () => holder.url;
      routeCtx.topicPinStore = new TopicPlacementPinStore({ filePath: path.join(dir, 'requester.json') });
      routeCtx.kickWorkingSetOnMachine = (_: string, topic: number) => requesterKicks.push(topic);
      routeCtx.meshSignedRead = async (machineId: string, command: MeshCommand, timeoutMs: number) => {
        sent.push(timeoutMs);
        const result = await client.send({ machineId, url: holder.url }, command, 0, { timeoutMs });
        if (loseReply) throw new Error('reply lost');
        return result;
      };
    });
    afterEach(async () => { setAppPoolMoves(null); await holder?.close(); });

    const post = (op: string, body: object) => api('/pool/' + op, { method: 'POST', body: JSON.stringify(body) });
    const transfer = (extra = {}) => post('transfer', { topic: 42, to: 'Mac Mini', ...extra });

    it('moves only after the current challenge is confirmed across different keys', async () => {
      own('42', PEER);
      registry.recordHeartbeat({ machineId: PEER, selfReportedLastSeen: new Date().toISOString(), loadAvg: 1, seamlessnessFlags: { ws12DrainReceive: true } });
      remoteAutonomousRun = { goal: 'first run', remainingMinutes: 12 };
      const denied = await api('/pool/transfer', {
        method: 'POST', headers: { Authorization: 'Bearer wrong' }, body: JSON.stringify({ topic: 42, to: 'Mac Mini' }),
      });
      expect([401, 403]).toContain(denied.status);
      expect(sent).toHaveLength(0);
      const first = await transfer();
      expect(first.status).toBe(409);
      remoteAutonomousRun = { goal: 'second run', remainingMinutes: 12 };
      const changed = await transfer({ confirm: true, confirmationChallenge: first.body.confirmationChallenge });
      expect(changed.status).toBe(409);
      expect(changed.body.confirmationChallenge).not.toBe(first.body.confirmationChallenge);
      expect(sendDrainCalls).toHaveLength(0);
      expect(requesterKicks).toEqual([]);
      sendDrainImpl = () => ({ ok: true, status: 'drained', claimLanded: true });
      const moved = await transfer({ confirm: true, confirmationChallenge: changed.body.confirmationChallenge });
      expect(moved.body).toMatchObject({ seatMoved: true, targetMachine: SELF });
      expect(sendDrainCalls).toHaveLength(1);
      expect(requesterKicks).toEqual([42]);
      expect(sent).toEqual(Array(3).fill(POOL_TRANSFER_TIMEOUT_MS));
      expect(bearerCalls).toBe(0);
    });

    it('reads the leader placement and clears its pin across different keys', async () => {
      own('42', PEER);
      const placed = await transfer();
      expect(placed.body.seatMoved).toBe(false);
      expect(requesterKicks).toEqual([]);
      const read = await api('/pool/placement?topic=42');
      expect(read.body).toMatchObject({ answeredBy: 'holder-proxy', reason: 'pinned' });
      expect((await post('unpin', { topic: 42 })).body).toMatchObject({ hadPin: true, unpinned: true });
      expect(pinStore.get('42')).toBeFalsy();
      expect(bearerCalls).toBe(0);
    });

    it('asks the first version above the ceiling only with a signature', async () => {
      routeCtx.coordinator = { ...routeCtx.coordinator, currentLeaseHolder: () => SELF };
      routeCtx.machinePoolRegistry = { lastReportedVersion: () => '1.3.3301' };
      expect((await transfer()).body).toMatchObject({ handledBy: 'holder-proxy' });
      expect(sent).toEqual([POOL_TRANSFER_TIMEOUT_MS]);
      expect(bearerCalls).toBe(0);
    });

    it('brings an app conversation back with confirmation across different keys', async () => {
      const key = randomUUID();
      setAppPoolMoves({
        active: () => true, placement: () => ({}), move: async () => { throw new Error('unexpected move'); },
        bringBack: input => ({ status: 200, body: { ...input } }),
      });
      const r = await post('bring-back', { conversation: 'app:' + key, confirm: true });
      expect(r.body).toMatchObject({ confirmed: true, conversationKey: key, handledBy: 'holder-proxy' });
      expect(bearerCalls).toBe(0);
    });

    it('returns the leader rejection and refuses a fifth operation', async () => {
      const rejected = await transfer({ to: 'Absent' });
      expect(rejected).toMatchObject({ status: 404, body: { rejectReason: 'unknown-machine-nickname' } });
      expect(rejected.body.error).toContain('unknown machine "Absent"');
      const other = await client.send({ machineId: SELF, url: holder.url }, {
        type: 'holder-request', request: { operation: 'restart' },
      } as unknown as MeshCommand, 0);
      expect(other.result).toMatchObject({ status: 400 });
      expect(bearerCalls).toBe(0);
    });

    it('never sends a bearer on an unclear reply or a missing signed transport', async () => {
      routeCtx.meshSignedRead = async () => ({ ok: true, status: 200, result: {} });
      expect((await transfer()).status).toBe(502);
      routeCtx.meshSignedRead = null;
      expect((await transfer()).status).toBe(502);
      expect(bearerCalls).toBe(0);
      expect(requesterKicks).toEqual([]);
    });

    it('refuses a local mutation when the pool has no leader or address', async () => {
      routeCtx.resolveRouterUrl = () => null;
      routeCtx.coordinator = { enabled: true, holdsLease: () => false, currentLeaseHolder: () => null };
      expect(await transfer()).toMatchObject({ status: 409, body: { error: 'not-lease-holder' } });
      expect(routeCtx.topicPinStore.get('42')).toBeFalsy();
      expect(sent).toHaveLength(0);
    });

    it('does not repeat a move after the reply is lost', async () => {
      loseReply = true;
      expect((await transfer()).status).toBe(502);
      expect(pinStore.get('42')?.preferredMachine).toBe(SELF);
      expect(sent).toHaveLength(1);
      expect(bearerCalls).toBe(0);
      expect(requesterKicks).toEqual([]);
    });

    it('stops at a changed leader or revoked pairing without credential fallback', async () => {
      holding = false;
      expect(await transfer()).toMatchObject({ status: 409, body: { error: 'not-lease-holder' } });
      holding = true;
      active = false;
      expect((await transfer()).body.error).toBe('unknown-sender');
      expect(sent).toHaveLength(2);
      expect(bearerCalls).toBe(0);
      expect(pinStore.get('42')).toBeFalsy();
    });
  });

  it('kicks the destination carrier after a proxied holder proves the seat moved', async () => {
    const holderApp = express();
    holderApp.use(express.json());
    holderApp.use(authMiddleware('test'));
    holderApp.post('/pool/transfer', (_req, res) => {
      res.json({ ok: true, seatMoved: true, topicId: '3550', targetMachine: SELF });
    });
    const holder = await listen(holderApp);
    routeCtx.coordinator = { currentLeaseHolder: () => PEER };
    routeCtx.machinePoolRegistry = { lastReportedVersion: () => '1.3.3300' };
    routeCtx.resolveRouterUrl = () => holder.url;
    try {
      const r = await api('/pool/transfer', {
        method: 'POST',
        body: JSON.stringify({ topic: 3550, to: 'Mac Mini' }),
      });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ seatMoved: true, handledBy: 'holder-proxy' });
      expect(workingSetKicks).toEqual([{ machineId: SELF, topic: 3550 }]);
    } finally {
      await holder.close();
      routeCtx.resolveRouterUrl = () => null;
    }
  });

  // ── GET /pool/placement ──────────────────────────────────────────────
  it('GET /pool/placement requires a topic (400)', async () => {
    const r = await api('/pool/placement');
    expect(r.status).toBe(400);
  });

  it('reports reason "placed" for an owned-but-unpinned topic (load-balanced, NOT a move)', async () => {
    own('100', PEER);
    const r = await api('/pool/placement?topic=100');
    expect(r.status).toBe(200);
    expect(r.body.reason).toBe('placed');
    expect(r.body.owner).toBe(PEER);
    expect(r.body.ownerNickname).toBe('Laptop');
    expect(r.body.pinnedTo).toBeNull();
    expect(r.body.leaseHolder).toBe(SELF);
    expect(r.body.answeredBy).toBe('local');
  });

  it('reports reason "pinned" with target when the topic is hard-pinned (deliberate move)', async () => {
    own('101', PEER);
    pinStore.set('101', PEER, true);
    const r = await api('/pool/placement?topic=101');
    expect(r.status).toBe(200);
    expect(r.body.reason).toBe('pinned');
    expect(r.body.pinnedTo).toBe(PEER);
    expect(r.body.pinnedToNickname).toBe('Laptop');
  });

  it('reports reason "unowned" for a topic no machine owns', async () => {
    const r = await api('/pool/placement?topic=999');
    expect(r.status).toBe(200);
    expect(r.body.reason).toBe('unowned');
    expect(r.body.owner).toBeNull();
  });

  it('sets isThisMachine when the answering (holder) machine owns the topic', async () => {
    own('102', SELF);
    const r = await api('/pool/placement?topic=102');
    expect(r.body.isThisMachine).toBe(true);
    expect(r.body.thisMachine).toBe(SELF);
  });

  // ── WS1.3: pendingReplacement — pin/owner divergence is a first-class state ──
  it('surfaces pendingReplacement + pendingSince when the pin disagrees with the owner (the 2026-06-12 stuck-divergence)', async () => {
    own('13481', PEER);            // owner says PEER…
    pinStore.set('13481', SELF);   // …but the pin says HERE — mid-reconcile
    const r = await api('/pool/placement?topic=13481');
    expect(r.status).toBe(200);
    expect(r.body.pendingReplacement).toBe(true);
    expect(typeof r.body.pendingSince).toBe('string');
    expect(Number.isFinite(Date.parse(r.body.pendingSince))).toBe(true);
  });

  it('pendingReplacement is false when pin and owner agree (and pendingSince is absent)', async () => {
    own('103', PEER);
    pinStore.set('103', PEER, true);
    const r = await api('/pool/placement?topic=103');
    expect(r.body.pendingReplacement).toBe(false);
    expect(r.body.pendingSince).toBeUndefined();
  });

  // ── POST /pool/transfer ──────────────────────────────────────────────
  it('POST /pool/transfer requires topic and to (400)', async () => {
    const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 13481 }) });
    expect(r.status).toBe(400);
  });

  it('transfers a topic to a machine by nickname: 200, sets the pin, GET reflects "pinned"', async () => {
    own('200', SELF); // owned by the holder → should be released on transfer
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 200, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.ok).toBe(true);
    expect(t.body.targetMachine).toBe(PEER);
    expect(t.body.targetNickname).toBe('Laptop');
    expect(t.body.pinned).toBe(true);
    expect(t.body.releasedLocalOwnership).toBe(true);
    // The pin now drives placement — observable via GET /pool/placement.
    const g = await api('/pool/placement?topic=200');
    expect(g.body.reason).toBe('pinned');
    expect(g.body.pinnedTo).toBe(PEER);
  });

  it('ordinary transfer does not claim operator or agent provenance for the new pin', async () => {
    routeCtx.topicOperatorStore = { getOperator: () => ({ uid: 'operator-1', platform: 'telegram' }) };
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 205, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(pinStore.get('205')).toMatchObject({ preferredMachine: PEER, pinned: true });
    expect(pinStore.get('205')).not.toHaveProperty('pinnedBy');
    const placement = await api('/pool/placement?topic=205');
    expect(placement.body.pinnedTo).toBe(PEER);
    expect(placement.body).not.toHaveProperty('pinnedBy');
  });

  it('forwarded transfer writes an un-attributed pin in the real holder route', async () => {
    const holderPinStore = new TopicPlacementPinStore({ filePath: path.join(dir, 'holder-topic-pins.json') });
    const holderCtx = { ...routeCtx, topicPinStore: holderPinStore, resolveRouterUrl: () => null, topicOperatorStore: { getOperator: () => ({ uid: 'operator-2', platform: 'telegram' }) } };
    const holderApp = express();
    holderApp.use(express.json());
    holderApp.use(authMiddleware('test'));
    holderApp.use(createRoutes(holderCtx));
    const holder = await listen(holderApp);
    routeCtx.coordinator = { currentLeaseHolder: () => PEER };
    routeCtx.machinePoolRegistry = { lastReportedVersion: () => '1.3.3300' };
    routeCtx.resolveRouterUrl = () => holder.url;
    try {
      const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 206, to: 'Laptop' }) });
      expect(t.status).toBe(200);
      expect(holderPinStore.get('206')).toMatchObject({ preferredMachine: PEER, pinned: true });
      expect(holderPinStore.get('206')).not.toHaveProperty('pinnedBy');
    } finally {
      await holder.close();
      routeCtx.resolveRouterUrl = () => null;
    }
  });

  it('emitter failure falls back to the same un-attributed local pin', async () => {
    routeCtx.topicOperatorStore = { getOperator: () => ({ uid: 'operator-1', platform: 'telegram' }) };
    routeCtx.replicatedRecordEmitter = { emit: () => { throw new Error('synthetic emitter failure'); } };
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 207, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(pinStore.get('207')).toMatchObject({ preferredMachine: PEER, pinned: true });
    expect(pinStore.get('207')).not.toHaveProperty('pinnedBy');
  });

  it('transfers by raw machineId too (not only nickname)', async () => {
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 201, to: PEER }) });
    expect(t.status).toBe(200);
    expect(t.body.targetMachine).toBe(PEER);
  });

  // ── Coherence finding #5 (2026-06-06): the transfer's PLACE half ────────
  // A quiet topic transferred via /pool/transfer previously journaled NOTHING
  // (pin is router-local; the release half only fires when the router holds
  // ownership) — so the pinned-to machine could never prove ownership and its
  // working-set fetch reflex stayed refused even after the #926/#930 fallbacks.

  it('finding #5: QUIET topic (never-seen) → place+claim the target, journal the placement', async () => {
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 300, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.placedOwnership).toBe(true);
    expect(t.body.releasedLocalOwnership).toBe(false); // we never held it
    // Ownership landed CONFIRMED (active) — a resting 'placing' record would
    // queue every later message as ownership-contention (the bug-#11 wedge).
    expect(ownReg.ownerOf('300')).toBe(PEER);
    expect(ownReg.read('300')?.status).toBe('active');
    // Both halves journal (§3.3 call-site pairing — like the router's
    // casClaimOwnership/confirmClaim pair); the NEWEST entry is what the
    // target's wsOwnerOf #930 fallback reads after replication.
    expect(placements).toHaveLength(2);
    expect(placements[0]).toMatchObject({ topic: 300, owner: PEER, reason: 'user-move' });
    expect(placements[1]).toMatchObject({ topic: 300, owner: PEER, reason: 'user-move' });
    expect(placements[1].epoch).toBeGreaterThan(placements[0].epoch as number);
  });

  it('finding #5: SELF-owned topic → release half THEN place half; newest journal entry names the target', async () => {
    own('301', SELF);
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 301, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.releasedLocalOwnership).toBe(true);
    expect(t.body.placedOwnership).toBe(true);
    expect(ownReg.ownerOf('301')).toBe(PEER);
    expect(ownReg.read('301')?.status).toBe('active');
    expect(placements).toHaveLength(3); // release half + place half + claim confirm
    expect(placements[2]).toMatchObject({ topic: 301, owner: PEER, reason: 'user-move' });
  });

  it('finding #5: a topic ACTIVELY owned by another machine is never stolen', async () => {
    idMgr.registerMachine(identity('m_c', 'studio'), 'standby');
    registry.recordHeartbeat({ machineId: 'm_c', selfReportedLastSeen: new Date().toISOString(), loadAvg: 1 });
    own('302', 'm_c'); // active on the third machine
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 302, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.placedOwnership).toBe(false);
    expect(ownReg.ownerOf('302')).toBe('m_c'); // untouched — the pin drives re-placement on real traffic
    expect(placements).toHaveLength(0);
  });

  it('finding #5: transfer to the machine that ALREADY actively owns it is a no-op (no extra epoch, no entry)', async () => {
    own('303', PEER);
    const epochBefore = ownReg.read('303')!.ownershipEpoch;
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 303, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.placedOwnership).toBe(false);
    expect(ownReg.read('303')!.ownershipEpoch).toBe(epochBefore);
    expect(placements).toHaveLength(0);
  });

  it('finding #5: a resting "placing" record naming the target is repaired via claim (bug-#11 shape)', async () => {
    // Legacy/raced state: placed but never claimed — would queue every message.
    ownReg.cas({ type: 'place', machineId: PEER }, { sessionKey: '304', sender: 'ROUTER', nonce: 'p:304' });
    expect(ownReg.read('304')?.status).toBe('placing');
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 304, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.placedOwnership).toBe(true);
    expect(ownReg.read('304')?.status).toBe('active'); // repaired
    expect(ownReg.ownerOf('304')).toBe(PEER);
    expect(placements).toHaveLength(1);
    expect(placements[0]).toMatchObject({ topic: 304, owner: PEER, reason: 'user-move' });
  });

  it("finding #5: a 'placing' record naming a DIFFERENT machine is left strictly untouched", async () => {
    ownReg.cas({ type: 'place', machineId: SELF }, { sessionKey: '305', sender: 'ROUTER', nonce: 'p:305' });
    const t = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 305, to: 'Laptop' }) });
    expect(t.status).toBe(200);
    expect(t.body.placedOwnership).toBe(false);
    expect(ownReg.read('305')?.status).toBe('placing'); // someone else's in-flight placement
    expect(ownReg.read('305')?.ownerMachineId).toBe(SELF);
    expect(placements).toHaveLength(0);
  });

  it('rejects an unknown machine with 404', async () => {
    const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 202, to: 'Nonexistent' }) });
    expect(r.status).toBe(404);
    expect(r.body.rejectReason).toBe('unknown-machine-nickname');
  });

  it('rate-limits rapid repeat transfers of the same topic (409)', async () => {
    const first = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 203, to: 'Laptop' }) });
    expect(first.status).toBe(200);
    const second = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 203, to: 'Mac Mini' }) });
    expect(second.status).toBe(409);
    expect(second.body.rejectReason).toBe('rate-limited');
  });

  it('requires confirmation for an OFFLINE target, then proceeds with confirm:true', async () => {
    idMgr.registerMachine(identity('m_c', 'studio'), 'standby'); // registered but NEVER heartbeats → offline
    const noConfirm = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 204, to: 'Studio' }) });
    expect(noConfirm.status).toBe(409);
    expect(noConfirm.body.needsConfirmation).toBe(true);
    const withConfirm = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 204, to: 'Studio', confirm: true, confirmationChallenge: noConfirm.body.confirmationChallenge }) });
    expect(withConfirm.status).toBe(200);
    expect(withConfirm.body.targetMachine).toBe('m_c');
  });

  // ── WS1.2 drain leg (active-conversation transfers COMPLETE) ──────────
  describe('WS1.2 drain leg', () => {
    it('REMOTE owner with a live autonomous run requires confirmation before any drain', async () => {
      own('309', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      remoteAutonomousRun = { goal: 'long-running build', remainingMinutes: 42 };

      const noConfirm = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 309, to: 'Mac Mini' }) });
      expect(noConfirm.status).toBe(409);
      expect(noConfirm.body.needsConfirmation).toBe(true);
      expect(noConfirm.body.detail).toContain('autonomous-run-in-flight');
      expect(sendDrainCalls).toHaveLength(0);

      sendDrainImpl = () => ({ ok: true, status: 'drained', claimLanded: true });
      const confirmed = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 309, to: 'Mac Mini', confirm: true, confirmationChallenge: noConfirm.body.confirmationChallenge }) });
      expect(confirmed.status).toBe(200);
      expect(sendDrainCalls).toHaveLength(1);
      expect(workingSetKicks).toContainEqual({ machineId: SELF, topic: 309 });
    });

    it('REMOTE owner without a preflight capability fails closed behind confirmation', async () => {
      own('310', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      // Exercise an explicitly absent callback, matching a partially wired or
      // version-skewed holder rather than treating absence as "no run".
      remoteProbeCapabilityPresent = false;
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 310, to: 'Mac Mini' }) });
      expect(r.status).toBe(409);
      expect(r.body.needsConfirmation).toBe(true);
      expect(r.body.detail).toBe('run-state-unknown');
      expect(sendDrainCalls).toHaveLength(0);
    });

    it('REMOTE owner that misses the first ask and then reports no run is moved from without a question', async () => {
      own('317', PEER);
      let asks = 0;
      remoteProbeImpl = async () => { if (++asks === 1) throw new Error('no answer'); return null; };
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 317, to: 'Mac Mini' }) });
      expect(r.status).toBe(200);
      expect(asks).toBe(2);
    });

    it('owner/epoch change during remote run probe returns retry-required before drain', async () => {
      own('311', PEER);
      remoteProbeImpl = async () => {
        ownReg.cas({ type: 'transfer', from: PEER, to: SELF }, { sessionKey: '311', sender: 'ROUTER', nonce: 'move-during-probe' });
        return null;
      };
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 311, to: 'Mac Mini' }) });
      expect(r.status).toBe(409);
      expect(r.body.retryRequired).toBe(true);
      expect(sendDrainCalls).toHaveLength(0);
    });

    it('a challenge cannot confirm conditions that changed after the prompt', async () => {
      own('312', PEER);
      remoteAutonomousRun = { goal: 'run A', remainingMinutes: 42 };
      const first = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 312, to: 'Mac Mini' }) });
      expect(first.status).toBe(409);
      remoteAutonomousRun = { goal: 'run B', remainingMinutes: 42 };
      const changed = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 312, to: 'Mac Mini', confirm: true, confirmationChallenge: first.body.confirmationChallenge }) });
      expect(changed.status).toBe(409);
      expect(changed.body.needsConfirmation).toBe(true);
      expect(changed.body.confirmationChallenge).not.toBe(first.body.confirmationChallenge);
      expect(sendDrainCalls).toHaveLength(0);
    });

    it('a challenge cannot confirm a replaced SELF-owned autonomous run', async () => {
      own('313', SELF);
      const autonomousDir = path.join(dir, 'autonomous');
      fs.mkdirSync(autonomousDir, { recursive: true });
      const runFile = path.join(autonomousDir, '313.local.md');
      fs.writeFileSync(runFile, '---\nactive: true\npaused: false\nreport_topic: "313"\ngoal: "local run A"\nstarted_at: "2026-07-17T20:00:00Z"\nduration_seconds: 7200\n---\n');

      const first = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 313, to: 'Laptop' }) });
      expect(first.status).toBe(409);
      fs.writeFileSync(runFile, '---\nactive: true\npaused: false\nreport_topic: "313"\ngoal: "local run B"\nstarted_at: "2026-07-17T20:30:00Z"\nduration_seconds: 7200\n---\n');

      const changed = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 313, to: 'Laptop', confirm: true, confirmationChallenge: first.body.confirmationChallenge }) });
      expect(changed.status).toBe(409);
      expect(changed.body.confirmationChallenge).not.toBe(first.body.confirmationChallenge);
      expect(sendDrainCalls).toHaveLength(0);
    });

    it('a live run on the TARGET machine needs no consent and is never suspended (2026-11-03, topic 136774)', async () => {
      // The 136774 shape: the peer owns the topic (it started a second copy),
      // while THIS machine runs the topic's autonomous build. Moving the topic
      // back here must not ask to pause — or actually pause — that build.
      own('314', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      const autonomousDir = path.join(dir, 'autonomous');
      fs.mkdirSync(autonomousDir, { recursive: true });
      const runFile = path.join(autonomousDir, '314.local.md');
      fs.writeFileSync(runFile, '---\nactive: true\npaused: false\nreport_topic: "314"\ngoal: "build on the target"\nstarted_at: "2026-11-03T18:06:28Z"\nduration_seconds: 7200\n---\n');
      sendDrainImpl = () => ({ ok: true, status: 'drained', claimLanded: true });

      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 314, to: 'Mac Mini' }) });
      expect(r.status).toBe(200);
      expect(r.body.needsConfirmation).toBeUndefined();
      expect(r.body.autonomousRunSuspended).toBe(false);
      // The peer's stray copy is still drained…
      expect(sendDrainCalls).toEqual([expect.objectContaining({ owner: PEER, sk: '314', target: SELF })]);
      // …and the build's state file is untouched (still active, no move marker).
      const after = fs.readFileSync(runFile, 'utf-8');
      expect(after).toContain('active: true');
      expect(after).not.toContain('moved_to');
    });

    it('a live run on the LEAVING machine still requires consent (control for the target-run case)', async () => {
      own('315', SELF);
      const autonomousDir = path.join(dir, 'autonomous');
      fs.mkdirSync(autonomousDir, { recursive: true });
      fs.writeFileSync(path.join(autonomousDir, '315.local.md'), '---\nactive: true\npaused: false\nreport_topic: "315"\ngoal: "build here"\nstarted_at: "2026-11-03T18:06:28Z"\nduration_seconds: 7200\n---\n');
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 315, to: 'Laptop' }) });
      expect(r.status).toBe(409);
      expect(r.body.needsConfirmation).toBe(true);
      expect(r.body.detail).toContain('autonomous-run-in-flight');
    });

    it('SELF-owned topic → drain ordered on the local owner BEFORE the pin, outcome in the response', async () => {
      own('300', SELF);
      const epochBefore = ownReg.read('300')!.ownershipEpoch;
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 300, to: 'Laptop' }) });
      expect(r.status).toBe(200);
      expect(sendDrainCalls).toHaveLength(1);
      expect(sendDrainCalls[0]).toMatchObject({ owner: SELF, sk: '300', target: PEER, epoch: epochBefore });
      expect(r.body.drain).toMatchObject({ attempted: true, ok: true, status: 'drained' });
      expect(pinStore.get('300')?.preferredMachine).toBe(PEER);
      expect(workingSetKicks).toContainEqual({ machineId: PEER, topic: 300 });
    });

    it('REMOTE owner advertising ws12DrainReceive → drain ordered on that peer', async () => {
      own('301', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 301, to: 'Mac Mini' }) });
      expect(r.status).toBe(200);
      expect(sendDrainCalls).toHaveLength(1);
      expect(sendDrainCalls[0].owner).toBe(PEER);
      expect(sendDrainCalls[0].target).toBe(SELF);
    });

    it('REMOTE owner claim proof makes seatMoved true while the router echo is still stale', async () => {
      own('307', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      sendDrainImpl = () => ({ ok: true, status: 'drained', claimLanded: true });
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 307, to: 'Mac Mini' }) });
      expect(r.status).toBe(200);
      expect(r.body.seatMoved).toBe(true);
      expect(r.body.drain).toMatchObject({ attempted: true, ok: true, claimLanded: true });
      // The injected local registry deliberately remains stale at the response
      // boundary; the signed owner-side claim result is the direct proof.
      expect(ownReg.ownerOf('307')).toBe(PEER);
    });

    it('an inconsistent failed drain cannot smuggle claim proof into seatMoved', async () => {
      own('308', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      sendDrainImpl = () => ({ ok: false, status: 'refused-cas-lost', claimLanded: true });
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 308, to: 'Mac Mini' }) });
      expect(r.status).toBe(200);
      expect(r.body.seatMoved).toBe(false);
      expect(r.body.drain).toMatchObject({ attempted: true, ok: false, claimLanded: true });
    });

    it('REMOTE owner WITHOUT the capability flag → no drain order (degrades to today\'s path)', async () => {
      own('302', PEER);
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 302, to: 'Mac Mini' }) });
      expect(r.status).toBe(200);
      expect(sendDrainCalls).toHaveLength(0);
      expect(r.body.drain).toBeUndefined();
      expect(pinStore.get('302')?.preferredMachine).toBe(SELF);
    });

    it('aborted-emergency-stop → 409 failedNeedsRetry, NO pin, ownership untouched', async () => {
      own('303', SELF);
      sendDrainImpl = () => ({ ok: false, status: 'aborted-emergency-stop', reason: 'transfer-aborted-topic-stays' });
      const epochBefore = ownReg.read('303')!.ownershipEpoch;
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 303, to: 'Laptop' }) });
      expect(r.status).toBe(409);
      expect(r.body.failedNeedsRetry).toBe(true);
      expect(pinStore.get('303')).toBeNull();
      expect(ownReg.read('303')!.ownerMachineId).toBe(SELF);
      expect(ownReg.read('303')!.ownershipEpoch).toBe(epochBefore);
    });

    // 2026-10-23: the remote owner could not close its session (lease gate), the
    // claim landed anyway and two sessions served one conversation. The owner now
    // aborts; the route must not set the pin either, or the next message would
    // re-place the topic on the target while the old session is still running.
    it('refused-close-failed (REMOTE owner) → 409 failedNeedsRetry, NO pin, ownership untouched', async () => {
      own('3909', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      sendDrainImpl = () => ({ ok: false, status: 'refused-close-failed', reason: 'close-refused:not-lease-holder', runSuspended: true });
      const epochBefore = ownReg.read('3909')!.ownershipEpoch;
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 3909, to: 'Mac Mini' }) });
      expect(r.status).toBe(409);
      expect(r.body.failedNeedsRetry).toBe(true);
      expect(String(r.body.error)).toContain('could not close its session');
      expect(String(r.body.error)).toContain('close-refused:not-lease-holder');
      expect(r.body.autonomousRunSuspended).toBe(true);
      expect(pinStore.get('3909')).toBeNull();
      expect(ownReg.read('3909')!.ownerMachineId).toBe(PEER);
      expect(ownReg.read('3909')!.ownershipEpoch).toBe(epochBefore);
    });

    // 2026-12-25: a second try seconds after a refused one. The target did not know the new state yet and
    // refused the waiting messages; the seat moved anyway and a waiting message stayed on the old machine.
    it('refused-ledger-transfer (REMOTE owner) → 409 failedNeedsRetry, NO pin, and the next try goes through', async () => {
      own('3910', PEER);
      registry.recordHeartbeat({
        machineId: PEER,
        selfReportedLastSeen: new Date().toISOString(),
        loadAvg: 1,
        seamlessnessFlags: { ws12DrainReceive: true },
      });
      const move = () => api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 3910, to: 'Mac Mini' }) });
      const epochBefore = ownReg.read('3910')!.ownershipEpoch;
      sendDrainImpl = () => ({ ok: false, status: 'refused-ledger-transfer', reason: 'ownership-epoch-mismatch' });
      const r = await move();
      expect(r.status).toBe(409);
      expect(r.body.failedNeedsRetry).toBe(true);
      expect(r.body.seatMoved).toBeUndefined();
      expect(String(r.body.error)).toContain('stays whole on its current machine');
      expect(pinStore.get('3910')).toBeNull();
      expect(ownReg.read('3910')!.ownerMachineId).toBe(PEER);
      expect(ownReg.read('3910')!.ownershipEpoch).toBe(epochBefore);
      sendDrainImpl = () => ({ ok: true, status: 'drained' });
      expect((await move()).status).toBe(200);
      expect(pinStore.get('3910')?.preferredMachine).toBe(SELF);
    });

    it('a drain failure that is NOT an abort degrades to today\'s pin path (recorded, never blocking)', async () => {
      own('304', SELF);
      sendDrainImpl = () => { throw new Error('mesh unreachable'); };
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 304, to: 'Laptop' }) });
      expect(r.status).toBe(200);
      expect(r.body.drain).toMatchObject({ attempted: true, ok: false });
      expect(pinStore.get('304')?.preferredMachine).toBe(PEER);
    });

    it('transfer to the machine that already owns it → no drain order (noop)', async () => {
      own('305', PEER);
      pinStore.set('305', PEER, true);
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 305, to: 'Laptop' }) });
      expect(r.status).toBe(200);
      expect(sendDrainCalls).toHaveLength(0);
    });

    it('drain-reported run suspension surfaces as autonomousRunSuspended', async () => {
      own('306', SELF);
      sendDrainImpl = () => ({ ok: true, status: 'drained', runSuspended: true });
      const r = await api('/pool/transfer', { method: 'POST', body: JSON.stringify({ topic: 306, to: 'Laptop' }) });
      expect(r.status).toBe(200);
      expect(r.body.autonomousRunSuspended).toBe(true);
    });
  });
});
