/**
 * Integration — mesh-endpoint-http-propagation receiver path.
 *
 * Drives the REAL /api/lease + /api/lease/pull routes through the HTTP pipeline with a
 * REAL PeerEndpointRecorder wired to a REAL MachineIdentityManager registry, and verifies:
 *   - POST /api/lease records the authenticated SENDER's endpoints into that peer's entry;
 *   - POST /api/lease/pull records the authenticated PULLER's endpoints AND serves this
 *     machine's own endpoints back in the RESPONSE (the live-bug fix direction);
 *   - meshTransport OFF ⇒ records nothing (strict no-op);
 *   - an absent endpoints field ⇒ no-op (un-upgraded peer, no corruption).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { MachineIdentityManager, generateSigningKeyPair, generateMachineId, pemToBase64, type MachineIdentity } from '../../src/core/MachineIdentity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SecurityLog } from '../../src/core/SecurityLog.js';
import { HeartbeatManager } from '../../src/core/HeartbeatManager.js';
import { createMachineRoutes } from '../../src/server/machineRoutes.js';
import { PeerEndpointRecorder } from '../../src/core/PeerEndpointRecorder.js';
import { signRequest, newReqNonce } from '../../src/server/machineAuth.js';
import type { MachineAuthDeps } from '../../src/server/machineAuth.js';
import { FencedLease } from '../../src/core/FencedLease.js';
import { HttpLeaseTransport } from '../../src/core/HttpLeaseTransport.js';
import { LeaseCoordinator } from '../../src/core/LeaseCoordinator.js';
import { LocalLeaseStore } from '../../src/core/LocalLeaseStore.js';
import type { LeaseRecord, MeshEndpoint } from '../../src/core/types.js';

const PEER_TS: MeshEndpoint = { kind: 'tailscale', url: 'http://100.64.0.9:4042' };
const PEER_LAN: MeshEndpoint = { kind: 'lan', url: 'http://192.168.87.61:4042' };
const SELF_TS: MeshEndpoint = { kind: 'tailscale', url: 'http://100.64.165.27:4042' };
const SELF_LAN: MeshEndpoint = { kind: 'lan', url: 'http://192.168.87.60:4042' };

describe('mesh-endpoint-http-propagation receiver (integration)', () => {
  let tmpDir: string;
  let identityManager: MachineIdentityManager;
  let receiverId: string;
  let callerId: string;
  let callerSigning: { publicKey: string; privateKey: string };
  let meshOn: boolean;
  /** The holder this machine recognizes itself (the verified lease). */
  let recognizedHolder: string | null;
  /** Invariant 2b evidence the app-under-test reads — `${machineId}:${kind}` ⇒ alive? */
  let aliveEvidence: Record<string, boolean>;

  function buildApp(lease: { onLeaseReceived?: (lease: unknown) => number | undefined; currentLeaseHolder?: () => string | null } = {}): express.Express {
    const aSigning = generateSigningKeyPair();
    const nonceStore = new NonceStore(path.join(tmpDir, 'nonces'));
    const securityLog = new SecurityLog(tmpDir);
    securityLog.initialize();
    const heartbeatManager = new HeartbeatManager(tmpDir, receiverId);
    const authDeps: MachineAuthDeps = { identityManager, nonceStore, securityLog, localMachineId: receiverId };

    const recorder = new PeerEndpointRecorder({
      getPeerEndpoints: (id) => identityManager.getMachineEndpoints(id),
      updateMachineEndpoints: (id, eps) => identityManager.updateMachineEndpoints(id, eps),
      meshTransportEnabled: () => meshOn,
      isEndpointAlive: (id, kind) => aliveEvidence[`${id}:${kind}`],
    });

    const routes = createMachineRoutes({
      identityManager,
      heartbeatManager,
      securityLog,
      authDeps,
      localMachineId: receiverId,
      localSigningKeyPem: aSigning.privateKey,
      onLeaseReceived: () => 11,
      currentLeaseHolder: () => recognizedHolder,
      ...lease,
      onLeasePullRequest: () => ({ holder: receiverId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 3 }),
      peerEndpointRecorder: recorder,
      getSelfMeshEndpoints: () => identityManager.getMachineEndpoints(receiverId),
    });
    const app = express();
    app.use(express.json());
    app.use(routes);
    return app;
  }

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mesh-prop-'));
    identityManager = new MachineIdentityManager(tmpDir);
    meshOn = true;
    aliveEvidence = {};

    const aSigning = generateSigningKeyPair();
    receiverId = generateMachineId();
    const aIdentity: MachineIdentity = {
      machineId: receiverId,
      signingPublicKey: pemToBase64(aSigning.publicKey),
      encryptionPublicKey: 'unused',
      name: 'receiver',
      platform: 'test',
      createdAt: new Date().toISOString(),
      capabilities: ['sessions'],
    };

    callerSigning = generateSigningKeyPair();
    callerId = generateMachineId();
    recognizedHolder = callerId;
    const bIdentity: MachineIdentity = {
      machineId: callerId,
      signingPublicKey: pemToBase64(callerSigning.publicKey),
      encryptionPublicKey: 'unused',
      name: 'caller',
      platform: 'test',
      createdAt: new Date().toISOString(),
      capabilities: ['sessions'],
    };

    fs.mkdirSync(path.join(tmpDir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'machine', 'identity.json'), JSON.stringify(aIdentity));
    identityManager.registerMachine(aIdentity, 'awake');
    identityManager.registerMachine(bIdentity, 'standby');
    identityManager.storeRemoteIdentity(bIdentity);
    // The receiver advertises its OWN endpoints (served back on pull).
    identityManager.updateMachineEndpoints(receiverId, [SELF_TS, SELF_LAN]);
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/mesh-endpoint-propagation.test.ts:afterEach' });
  });

  it('a DEGRADED advertisement over the real route keeps a rope this machine sees working', async () => {
    // The 2026-08-29 regression, end-to-end: the peer previously advertised tailscale+lan;
    // its agent then lost sight of its own tailscale address (an agent inside a NAT'd VM)
    // and re-advertised lan ALONE — while this machine's rope health still showed the
    // tailscale rope carrying traffic. It must not be replaced away.
    identityManager.updateMachineEndpoints(callerId, [PEER_TS, PEER_LAN]);
    aliveEvidence[`${callerId}:tailscale`] = true;
    const app = buildApp();
    const lease = { holder: callerId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 5 };
    const body = { lease, reqNonce: newReqNonce(), endpoints: [PEER_LAN] };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    expect((await request(app).post('/api/lease').set(headers).send(body)).status).toBe(200);

    const stored = identityManager.getMachineEndpoints(callerId) ?? [];
    expect(stored.map((e) => e.kind).sort()).toEqual(['lan', 'tailscale']);
    expect(stored.find((e) => e.kind === 'tailscale')).toEqual(PEER_TS);
  });

  it('a DEGRADED advertisement DOES drop a rope this machine sees as dead', async () => {
    identityManager.updateMachineEndpoints(callerId, [PEER_TS, PEER_LAN]);
    aliveEvidence[`${callerId}:tailscale`] = false;
    const app = buildApp();
    const lease = { holder: callerId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 5 };
    const body = { lease, reqNonce: newReqNonce(), endpoints: [PEER_LAN] };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    expect((await request(app).post('/api/lease').set(headers).send(body)).status).toBe(200);

    expect((identityManager.getMachineEndpoints(callerId) ?? []).map((e) => e.kind)).toEqual(['lan']);
  });

  it('POST /api/lease records the authenticated sender\'s endpoints for that peer', async () => {
    const app = buildApp();
    const reqNonce = newReqNonce();
    const lease = { holder: callerId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 5 };
    const body = { lease, reqNonce, endpoints: [PEER_TS, PEER_LAN] };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    const res = await request(app).post('/api/lease').set(headers).send(body);
    expect(res.status).toBe(200);
    expect(identityManager.getMachineEndpoints(callerId)).toEqual([PEER_TS, PEER_LAN]);
  });

  it('POST /api/lease with meshTransport OFF records nothing (strict no-op)', async () => {
    meshOn = false;
    const app = buildApp();
    const reqNonce = newReqNonce();
    const lease = { holder: callerId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 5 };
    const body = { lease, reqNonce, endpoints: [PEER_TS, PEER_LAN] };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    const res = await request(app).post('/api/lease').set(headers).send(body);
    expect(res.status).toBe(200);
    expect(identityManager.getMachineEndpoints(callerId)).toBeUndefined();
  });

  it('POST /api/lease with NO endpoints field leaves the peer entry untouched (un-upgraded sender)', async () => {
    identityManager.updateMachineEndpoints(callerId, [PEER_TS]); // a prior set
    const app = buildApp();
    const reqNonce = newReqNonce();
    const lease = { holder: callerId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 5 };
    const body = { lease, reqNonce };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    const res = await request(app).post('/api/lease').set(headers).send(body);
    expect(res.status).toBe(200);
    expect(identityManager.getMachineEndpoints(callerId)).toEqual([PEER_TS]); // intact, never wiped
  });

  it('POST /api/lease/pull records the puller\'s endpoints AND serves our own back in the response', async () => {
    const app = buildApp();
    const reqNonce = newReqNonce();
    const body = { reqNonce, endpoints: [PEER_TS, PEER_LAN] };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    const res = await request(app).post('/api/lease/pull').set(headers).send(body);
    expect(res.status).toBe(200);
    // request direction: the puller's endpoints recorded
    expect(identityManager.getMachineEndpoints(callerId)).toEqual([PEER_TS, PEER_LAN]);
    // response direction: our own endpoints served back (the live-bug fix)
    expect(res.body.endpoints).toEqual([SELF_TS, SELF_LAN]);
    // and the existing ack semantics still hold
    expect(res.body.ack).toBeDefined();
    expect(res.body.lease?.epoch).toBe(11);
  });

  it('an over-cap / partly-invalid sender set is sanitized at ingest (valid subset only)', async () => {
    const app = buildApp();
    const reqNonce = newReqNonce();
    const dirty = [PEER_TS, { kind: 'lan', url: 'http://8.8.8.8:4042' }, PEER_LAN];
    const lease = { holder: callerId, epoch: 11, acquiredAt: 'x', expiresAt: 'y', nonce: 5 };
    const body = { lease, reqNonce, endpoints: dirty };
    const headers = signRequest(callerId, callerSigning.privateKey, body, 0);
    await request(app).post('/api/lease').set(headers).send(body);
    expect(identityManager.getMachineEndpoints(callerId)).toEqual([PEER_TS, PEER_LAN]);
  });

  describe('the machines the lease holder knows', () => {
    const entry = (name: string, extra: Partial<MachineIdentity> = {}): MachineIdentity => ({
      machineId: generateMachineId(), signingPublicKey: pemToBase64(generateSigningKeyPair().publicKey), encryptionPublicKey: `enc-${name}`,
      name, platform: 'test', createdAt: '2026-12-01T00:00:00.000Z', capabilities: ['sessions'], ...extra,
    });
    const send = (machines: unknown, epoch = 11) => {
      const body = { lease: { holder: callerId, epoch, acquiredAt: 'x', expiresAt: 'y', nonce: 5 }, reqNonce: newReqNonce(), machines };
      return request(buildApp()).post('/api/lease').set(signRequest(callerId, callerSigning.privateKey, body, 0)).send(body);
    };

    it('takes the lease with the list in it exactly as without it', async () => {
      const res = await send([{ identity: entry('third') }]);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ ok: true, ack: { machineId: receiverId, observedEpoch: 11 } });
      expect(typeof res.body.sig).toBe('string');
    });

    it('adds a machine paired elsewhere, with its keys and addresses, and passes it on itself', async () => {
      const third = entry('third', { recoveryPublicKey: 'cmVjb3Zlcnk=', recoveryEpoch: 1, recoveryAnchorProvenance: 'first-hand' });
      await send([{ identity: third, endpoints: [PEER_TS] }]);
      expect(identityManager.isMachineActive(third.machineId)).toBe(true);
      expect(identityManager.loadRegistry().machines[third.machineId]).toMatchObject({ role: 'standby', learnedFrom: callerId });
      expect(identityManager.loadRemoteIdentity(third.machineId)).toMatchObject({
        signingPublicKey: third.signingPublicKey, encryptionPublicKey: 'enc-third', recoveryAnchorProvenance: 'replicated',
      });
      expect(identityManager.getMachineEndpoints(third.machineId)).toEqual([PEER_TS]);
      expect(identityManager.knownMachines().map((m) => m.identity.machineId).sort()).toEqual([callerId, third.machineId].sort());
    });

    it('changes nothing about a machine it already knows, a removed one or itself', async () => {
      const known = entry('known'), removed = entry('removed');
      for (const machine of [known, removed]) { identityManager.storeRemoteIdentity(machine); identityManager.registerMachine(machine, 'standby'); }
      identityManager.revokeMachine(removed.machineId, 'test', 'replaced');
      const before = JSON.stringify(identityManager.loadRegistry().machines);
      const own = identityManager.loadIdentity();
      await send([{ identity: { ...known, signingPublicKey: 'b3RoZXI=' } }, { identity: removed }, { identity: { ...own, name: 'renamed' } }]);
      expect(JSON.parse(JSON.stringify(identityManager.loadRegistry().machines))).toMatchObject({
        [known.machineId]: { status: 'active' }, [removed.machineId]: { status: 'revoked' }, [receiverId]: { name: 'receiver' },
      });
      expect(Object.keys(identityManager.loadRegistry().machines)).toEqual(Object.keys(JSON.parse(before)));
      expect(identityManager.loadRemoteIdentity(known.machineId)?.signingPublicKey).toBe(known.signingPublicKey);
      expect(identityManager.knownMachines().map((m) => m.identity.machineId)).not.toContain(removed.machineId);
    });

    it('adds nothing from a lease that is no longer the current one', async () => {
      const third = entry('third');
      expect((await send([{ identity: third }], 10)).status).toBe(200);
      expect(identityManager.loadRegistry().machines[third.machineId]).toBeUndefined();
    });

    it('adds nothing from a machine that names itself the holder but is not the one this machine recognizes', async () => {
      const third = entry('third');
      for (const holder of [receiverId, 'm_other', null]) {
        recognizedHolder = holder;
        expect((await send([{ identity: third }])).status).toBe(200);
        expect(identityManager.loadRegistry().machines[third.machineId]).toBeUndefined();
      }
    });

    it('with the real lease check: a claim without a signature adds nothing, the holder adds, also after a change of holder', async () => {
      const holderKeys = generateSigningKeyPair(), holderId = generateMachineId();
      const holder = { ...entry('holder'), machineId: holderId, signingPublicKey: pemToBase64(holderKeys.publicKey) };
      identityManager.storeRemoteIdentity(holder);
      identityManager.registerMachine(holder, 'awake');
      const keys: Record<string, { publicKey: string; privateKey: string }> = { [holderId]: holderKeys, [callerId]: callerSigning };
      const lease = new FencedLease({
        selfMachineId: receiverId,
        sign: () => { throw new Error('the receiver issues no lease here'); },
        verify: (text, signature, id) => !!keys[id] && crypto.verify(null, Buffer.from(text), keys[id].publicKey, Buffer.from(signature ?? '', 'base64')),
      }, { leaseTtlMs: 60_000, failoverThresholdMs: 900_000 });
      const transport = new HttpLeaseTransport({
        selfMachineId: receiverId, signingKeyPem: callerSigning.privateKey, peers: () => [], nextSequence: () => 1, reachabilityWindowMs: 60_000,
      });
      const coordinator = new LeaseCoordinator({
        lease, store: new LocalLeaseStore({ filePath: path.join(tmpDir, 'lease.json') }), tunnel: transport, presumedDeadHolders: () => new Set(),
      });
      const app = buildApp({
        onLeaseReceived: (record) => transport.recordObserved(record as LeaseRecord),
        currentLeaseHolder: () => coordinator.currentHolder(),
      });
      let sequence = 0;
      const sendAs = async (id: string, epoch: number, signed: boolean, name: string) => {
        const record = {
          holder: id, epoch, nonce: epoch, signature: '',
          acquiredAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(),
        };
        if (signed) record.signature = crypto.sign(null, Buffer.from(FencedLease.canonicalize(record)), keys[id].privateKey).toString('base64');
        const machine = entry(name);
        const body = { lease: record, machines: [{ identity: machine }] };
        const res = await request(app).post('/api/lease').set(signRequest(id, keys[id].privateKey, body, sequence++)).send(body);
        expect(res.status).toBe(200);
        return machine.machineId in identityManager.loadRegistry().machines;
      };
      expect(await sendAs(holderId, 11, true, 'from-the-holder')).toBe(true);
      expect(await sendAs(callerId, 11, false, 'claim-same-epoch')).toBe(false);
      expect(await sendAs(callerId, 12, false, 'claim-higher-epoch')).toBe(false);
      expect(await sendAs(callerId, 13, true, 'from-the-new-holder')).toBe(true);
      expect(await sendAs(holderId, 11, true, 'from-the-former-holder')).toBe(false);
    });

    it('skips unusable entries and a second entry for one machine, and still adds the good one', async () => {
      const third = entry('third');
      expect((await send([null, 7, {}, { identity: { ...entry('bad'), machineId: '../x' } }, { identity: { machineId: 'm_x' } }, { identity: third }, { identity: { ...third, name: 'again', platform: 'other' } }])).status).toBe(200);
      expect(identityManager.loadRemoteIdentity(third.machineId)?.name).toBe('third');
      expect(Object.keys(identityManager.loadRegistry().machines).sort()).toEqual([receiverId, callerId, third.machineId].sort());
    });
  });
});
