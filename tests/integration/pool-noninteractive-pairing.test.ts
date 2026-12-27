/**
 * Integration test for the non-interactive, code-authenticated pool join
 * (operator's "Proceed with A" trust model).
 *
 * Before: /api/pair was "signal-only" — it never validated the code or
 * registered the joiner; pairing completed only via interactive SAS, so a
 * headless join left the awake machine NOT knowing the joiner (one-directional).
 *
 * After: /api/pair validates the persisted pairing code (single-use,
 * attempt-capped, TTL'd) and, on success, registers the joiner as STANDBY,
 * stores its public keys, records its advertised URL, and burns the code.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import express from 'express';
import request from 'supertest';
import {
  MachineIdentityManager, generateSigningKeyPair, generateEncryptionKeyPair,
  generateMachineId, pemToBase64,
} from '../../src/core/MachineIdentity.js';
import { HeartbeatManager } from '../../src/core/HeartbeatManager.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SecurityLog } from '../../src/core/SecurityLog.js';
import { createMachineRoutes } from '../../src/server/machineRoutes.js';
import { PairingSessionStore } from '../../src/core/PairingSessionStore.js';
import { createPairingSession } from '../../src/core/PairingProtocol.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MachineIdentity } from '../../src/core/types.js';
import type { MachineAuthDeps } from '../../src/server/machineAuth.js';

function makeIdentity(name: string): MachineIdentity {
  return {
    machineId: generateMachineId(),
    signingPublicKey: pemToBase64(generateSigningKeyPair().publicKey),
    encryptionPublicKey: pemToBase64(generateEncryptionKeyPair().publicKey),
    name,
    platform: 'test',
    createdAt: new Date().toISOString(),
    capabilities: ['sessions'],
  };
}

function makeApp(tmpDir: string, leads = true) {
  const identityManager = new MachineIdentityManager(tmpDir);
  const awake = makeIdentity('awake-machine');
  fs.mkdirSync(path.join(tmpDir, 'machine'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'machine', 'identity.json'), JSON.stringify(awake));
  identityManager.registerMachine(awake, 'awake');

  const securityLog = new SecurityLog(tmpDir);
  securityLog.initialize();
  const authDeps: MachineAuthDeps = {
    identityManager,
    nonceStore: new NonceStore(path.join(tmpDir, 'nonces')),
    securityLog,
    localMachineId: awake.machineId,
  };
  const routes = createMachineRoutes({
    identityManager,
    heartbeatManager: new HeartbeatManager(tmpDir, awake.machineId),
    securityLog,
    authDeps,
    localMachineId: awake.machineId,
    localSigningKeyPem: '',
    stateDir: tmpDir,
    currentLeaseHolder: () => (leads ? awake.machineId : 'm_leader'),
  });
  const app = express();
  app.use(express.json());
  app.use(routes);
  return { app, identityManager, awake, pairingStore: new PairingSessionStore(tmpDir) };
}

describe('non-interactive code-authenticated pool join (POST /api/pair)', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-pair-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-noninteractive-pairing.test.ts:afterEach' }); });

  it('registers the joiner as STANDBY on a valid code + records its URL + returns the awake identity', async () => {
    const { app, identityManager, awake, pairingStore } = makeApp(dir);
    pairingStore.save(createPairingSession({ code: 'VIPER-PLAIN-3738', expiryMs: 600000 }));
    const joiner = makeIdentity('mac-mini');

    const res = await request(app).post('/api/pair').send({
      pairingCode: 'VIPER-PLAIN-3738',
      machineIdentity: joiner,
      ephemeralPublicKey: joiner.encryptionPublicKey,
      advertisedUrl: 'https://echo-mini.dawn-tunnel.dev',
    });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('paired');
    expect(res.body.machineIdentity.machineId).toBe(awake.machineId); // joiner learns the awake identity

    // The awake machine now KNOWS the joiner (the one-directional gap is closed).
    const reg = identityManager.loadRegistry().machines[joiner.machineId];
    expect(reg).toBeTruthy();
    expect(reg.role).toBe('standby'); // a joiner can never claim awake here
    expect(identityManager.getMachineUrl(joiner.machineId)).toBe('https://echo-mini.dawn-tunnel.dev');
    // Its public keys are persisted so MeshRpc can verify its signatures.
    expect(identityManager.loadRemoteIdentity(joiner.machineId)?.signingPublicKey).toBe(joiner.signingPublicKey);
    // Single-use: the code is now consumed.
    expect(pairingStore.load()!.consumed).toBe(true);
  });

  describe('a new machine that replaces an old one', () => {
    const setUp = (leads = true, ledThen = leads) => {
      const old = makeIdentity('old-studio');
      const made = makeApp(dir, leads);
      made.identityManager.storeRemoteIdentity(old);
      made.identityManager.registerMachine(old, 'standby');
      made.pairingStore.save(createPairingSession({ code: 'SWAP-CODE-0001', expiryMs: 600000, replaces: {
        machineId: old.machineId, signingPublicKey: old.signingPublicKey, at: new Date(Date.now() + 1000).toISOString(), passOn: ledThen,
      } }));
      const join = (joiner: MachineIdentity, pairingCode = 'SWAP-CODE-0001') => request(made.app).post('/api/pair')
        .send({ pairingCode, machineIdentity: joiner, ephemeralPublicKey: joiner.encryptionPublicKey });
      return { ...made, old, join };
    };

    it('removes the old one only once the new one is in, and the leader notes it for the others', async () => {
      const { identityManager, old, join } = setUp();
      const joiner = makeIdentity('new-studio');
      expect((await join(joiner, 'WRONG-CODE-0001')).status).toBe(403);
      expect(identityManager.isMachineActive(old.machineId)).toBe(true);
      expect((await join(joiner)).body.replaced).toEqual({ machineId: old.machineId, name: 'old-studio', removed: true });
      expect(identityManager.isMachineActive(old.machineId)).toBe(false);
      expect(identityManager.isMachineActive(joiner.machineId)).toBe(true);
      expect(identityManager.knownMachines().find((m) => m.identity.machineId === joiner.machineId)?.replaces)
        .toMatchObject({ machineId: old.machineId, signingPublicKey: old.signingPublicKey });
    });

    it.each([
      ['neither when the code was made nor when it is used', false, false],
      ['only when the code is used', true, false],
      ['only when the code was made', false, true],
    ])('is not passed on when this machine leads %s', async (_when, leads, ledThen) => {
      const { identityManager, old, join } = setUp(leads, ledThen);
      const joiner = makeIdentity('new-studio');
      expect((await join(joiner)).body.replaced?.removed).toBe(true);
      expect(identityManager.isMachineActive(old.machineId)).toBe(false);
      expect(identityManager.knownMachines().some((m) => m.replaces)).toBe(false);
    });

    it('stays when it was paired again, or has a new key, after the code was made', async () => {
      const first = setUp();
      const stored = first.pairingStore.load()!;
      first.pairingStore.save({ ...stored, replaces: { ...stored.replaces!, at: '2026-12-01T00:00:00.000Z' } });
      first.identityManager.registerMachine(first.old, 'standby');
      const joiner = makeIdentity('new-studio');
      const res = await first.join(joiner);
      expect(res.status).toBe(200);
      expect(res.body.replaced).toMatchObject({ name: 'old-studio', removed: false });
      expect(first.identityManager.isMachineActive(first.old.machineId)).toBe(true);
      expect(first.identityManager.isMachineActive(joiner.machineId)).toBe(true);
      expect(first.identityManager.knownMachines().some((m) => m.replaces)).toBe(false);

      first.pairingStore.save(createPairingSession({ code: 'SWAP-CODE-0002', expiryMs: 600000, replaces: {
        machineId: first.old.machineId, signingPublicKey: 'b2xkZXI=', at: new Date(Date.now() + 1000).toISOString(), passOn: true,
      } }));
      expect((await first.join(makeIdentity('third'), 'SWAP-CODE-0002')).body.replaced?.removed).toBe(false);
      expect(first.identityManager.isMachineActive(first.old.machineId)).toBe(true);

      // No key at either moment is no match.
      const keyless = makeIdentity('keyless'), fourth = makeIdentity('fourth');
      first.identityManager.registerMachine(keyless, 'standby');
      first.pairingStore.save(createPairingSession({ code: 'SWAP-CODE-0003', expiryMs: 600000, replaces: {
        machineId: keyless.machineId, signingPublicKey: '', at: new Date(Date.now() + 1000).toISOString(), passOn: true,
      } }));
      expect((await first.join(fourth, 'SWAP-CODE-0003')).body.replaced?.removed).toBe(false);
      expect([keyless, fourth].map((m) => first.identityManager.isMachineActive(m.machineId))).toEqual([true, true]);
    });

    it('never removes the machine that is joining', async () => {
      const { identityManager, old, join } = setUp();
      const res = await join(old);
      expect(res.status).toBe(200);
      expect(res.body.replaced).toBeUndefined();
      expect(identityManager.isMachineActive(old.machineId)).toBe(true);
    });
  });

  it('rejects a wrong code (403) and increments the persisted failed-attempt count', async () => {
    const { app, identityManager, pairingStore } = makeApp(dir);
    pairingStore.save(createPairingSession({ code: 'RIGHT-CODE-0001', expiryMs: 600000 }));
    const joiner = makeIdentity('intruder');

    const res = await request(app).post('/api/pair').send({
      pairingCode: 'WRONG-CODE-9999', machineIdentity: joiner, ephemeralPublicKey: joiner.encryptionPublicKey,
    });
    expect(res.status).toBe(403);
    expect(pairingStore.load()!.failedAttempts).toBe(1);
    expect(identityManager.loadRegistry().machines[joiner.machineId]).toBeUndefined(); // NOT registered
  });

  it('locks out after maxAttempts wrong codes (brute-force cap)', async () => {
    const { app, pairingStore } = makeApp(dir);
    pairingStore.save(createPairingSession({ code: 'SECRET-CODE-1234', maxAttempts: 3, expiryMs: 600000 }));
    const joiner = makeIdentity('brute');
    for (let i = 0; i < 3; i++) {
      await request(app).post('/api/pair').send({ pairingCode: 'NOPE-NOPE-0000', machineIdentity: joiner, ephemeralPublicKey: 'x' });
    }
    // Even the CORRECT code is now rejected — the session is locked.
    const res = await request(app).post('/api/pair').send({ pairingCode: 'SECRET-CODE-1234', machineIdentity: joiner, ephemeralPublicKey: 'x' });
    expect(res.status).toBe(403);
  });

  it('rejects when there is no active pairing session (403)', async () => {
    const { app } = makeApp(dir);
    const joiner = makeIdentity('uninvited');
    const res = await request(app).post('/api/pair').send({
      pairingCode: 'ANY-CODE-0000', machineIdentity: joiner, ephemeralPublicKey: joiner.encryptionPublicKey,
    });
    expect(res.status).toBe(403);
  });

  it('rejects a consumed (already-used) code (403)', async () => {
    const { app, pairingStore } = makeApp(dir);
    const session = createPairingSession({ code: 'ONCE-ONLY-0001', expiryMs: 600000 });
    session.consumed = true;
    pairingStore.save(session);
    const joiner = makeIdentity('replay');
    const res = await request(app).post('/api/pair').send({ pairingCode: 'ONCE-ONLY-0001', machineIdentity: joiner, ephemeralPublicKey: 'x' });
    expect(res.status).toBe(403);
  });

  it('refuses a joiner presenting the awake machine\'s own id (409) without spending a code attempt (ACT-1302)', async () => {
    // A copied/cloned agent home carries the inviter's identity.json; the
    // sagemind Studio booted as the laptop this way.
    const { app, identityManager, awake, pairingStore } = makeApp(dir);
    pairingStore.save(createPairingSession({ code: 'CLONE-CHECK-0001', expiryMs: 600000 }));
    const before = identityManager.loadRegistry().machines[awake.machineId];
    const res = await request(app).post('/api/pair').send({
      pairingCode: 'CLONE-CHECK-0001', machineIdentity: awake, ephemeralPublicKey: awake.encryptionPublicKey,
    });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('joiner-identity-is-inviter');
    const session = pairingStore.load()!;
    expect(session.failedAttempts ?? 0).toBe(0);
    expect(session.consumed).toBeFalsy();
    expect(identityManager.loadRegistry().machines[awake.machineId]).toEqual(before);
  });

  it('rejects a malformed machineIdentity (400) before persisting anything', async () => {
    const { app, pairingStore } = makeApp(dir);
    pairingStore.save(createPairingSession({ code: 'GOOD-CODE-0001', expiryMs: 600000 }));
    const res = await request(app).post('/api/pair').send({
      pairingCode: 'GOOD-CODE-0001', machineIdentity: { machineId: 'm_x' }, ephemeralPublicKey: 'x',
    });
    expect(res.status).toBe(400);
  });

  it('requires fresh keys for a revoked same-principal re-pair and derives exact next epochs server-side', async () => {
    const { app, identityManager, awake, pairingStore } = makeApp(dir);
    const original = {
      ...makeIdentity('returning-machine'),
      keyEpoch: 0,
      recoveryPublicKey: pemToBase64(generateSigningKeyPair().publicKey),
      recoveryEpoch: 1,
      recoveryAnchorProvenance: 'first-hand' as const,
    };
    pairingStore.save(createPairingSession({ code: 'FIRST-PAIR-0001', expiryMs: 600000 }));
    await request(app).post('/api/pair').send({
      pairingCode: 'FIRST-PAIR-0001', machineIdentity: original, ephemeralPublicKey: original.encryptionPublicKey,
    }).expect(200);
    identityManager.revokeMachine(original.machineId, awake.machineId, 'operator test revoke');

    pairingStore.save(createPairingSession({ code: 'FRESH-PAIR-0002', expiryMs: 600000 }));
    const stale = await request(app).post('/api/pair').send({
      pairingCode: 'FRESH-PAIR-0002', machineIdentity: original, ephemeralPublicKey: original.encryptionPublicKey,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe('fresh-pairing-identity-required');
    expect(pairingStore.load()!.consumed).toBe(false);

    const fresh = {
      ...original,
      signingPublicKey: pemToBase64(generateSigningKeyPair().publicKey),
      encryptionPublicKey: pemToBase64(generateEncryptionKeyPair().publicKey),
      recoveryPublicKey: pemToBase64(generateSigningKeyPair().publicKey),
      // Deliberately hostile claimant epochs: receiver derives its own +1.
      keyEpoch: 999,
      recoveryEpoch: 999,
    };
    await request(app).post('/api/pair').send({
      pairingCode: 'FRESH-PAIR-0002', machineIdentity: fresh, ephemeralPublicKey: fresh.encryptionPublicKey,
    }).expect(200);
    expect(identityManager.loadRemoteIdentity(original.machineId)).toMatchObject({
      signingPublicKey: fresh.signingPublicKey,
      recoveryPublicKey: fresh.recoveryPublicKey,
      keyEpoch: 1,
      recoveryEpoch: 2,
    });
    expect(identityManager.loadRegistry().machines[original.machineId]).toMatchObject({ status: 'active' });
    expect(pairingStore.load()!.consumed).toBe(true);
  });
});
