/**
 * graph-owner-groups-recreate §2.5 step 3 over the real machine routes: HTTP → machineAuth → the one-shot plan intake.
 * The named source machine's sealed plan is accepted once and unseals to the hash it was sent with; an unsigned
 * request, another registered machine, a second plan and an oversized body are refused.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { MachineIdentityManager, generateSigningKeyPair, generateMachineId, pemToBase64 } from '../../src/core/MachineIdentity.js';
import { HeartbeatManager } from '../../src/core/HeartbeatManager.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SecurityLog } from '../../src/core/SecurityLog.js';
import { signRequest } from '../../src/server/machineAuth.js';
import { createMachineRoutes } from '../../src/server/machineRoutes.js';
import { encryptForSync } from '../../src/core/SecretStore.js';
import { canonicalHash } from '../../src/core/GraphWitnessTypes.js';
import { prepStatusOf } from '../../src/core/GraphOwnerRecreateStayDown.js';
import { openPlanIntake, receivePlan } from '../../src/server/GraphOwnerRecreatePlanIntake.js';
import type { MachineIdentity } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const entries = [{ oldGroupId: 'g1', title: 'Group one', conversation: { platform: 'telegram', chatId: '-1003742343280', topicId: 101, name: 'Topic one' } }];

function identity(name: string) {
  const signing = generateSigningKeyPair();
  const id: MachineIdentity = { machineId: generateMachineId(), signingPublicKey: pemToBase64(signing.publicKey), encryptionPublicKey: 'unused', name, platform: 'test', createdAt: new Date().toISOString(), capabilities: ['sessions'] };
  return { id, signing };
}

describe('graph-owner-groups-recreate plan route (machine-authenticated, one shot)', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recreate-plan-route-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/graph-owner-recreate-plan-route.test.ts' }); });

  function env() {
    const holder = identity('holder'), m5 = identity('m5'), other = identity('other');
    const enc = crypto.generateKeyPairSync('x25519'), der = enc.publicKey.export({ type: 'spki', format: 'der' });
    const holderEncPub = der.subarray(der.length - 32).toString('base64');
    const im = new MachineIdentityManager(dir);
    fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify(holder.id));
    im.registerMachine(holder.id, 'awake');
    for (const m of [m5, other]) { im.registerMachine(m.id, 'standby'); im.storeRemoteIdentity(m.id); }
    const nonceStore = new NonceStore(path.join(dir, 'nonces')), securityLog = new SecurityLog(dir); securityLog.initialize();
    const authDeps = { identityManager: im, nonceStore, securityLog, localMachineId: holder.id.machineId };
    const logs: string[] = [];
    const routes = createMachineRoutes({
      identityManager: im, heartbeatManager: new HeartbeatManager(dir, holder.id.machineId), securityLog, authDeps,
      localMachineId: holder.id.machineId, localSigningKeyPem: holder.signing.privateKey,
      graphRecreatePrepStatus: () => prepStatusOf(dir),
      graphRecreatePlan: (body, bytes, sender) => receivePlan(body, bytes, sender, { stateDir: dir, ownEncryptionPrivateKey: enc.privateKey, isRevoked: () => false, log: (e) => logs.push(e) }),
    } as never);
    const app = express(); app.use(express.json({ limit: '1mb' })); app.use(routes);
    openPlanIntake(dir, 'run-1', m5.id.machineId);
    const send = (from: { id: MachineIdentity; signing: { privateKey: string } }, body: unknown) =>
      request(app).post('/api/graph-owner-recreate/plan').set(signRequest(from.id.machineId, from.signing.privateKey, body) as never).send(body as object);
    return { app, m5, other, holderEncPub, send, logs };
  }

  it('accepts the named machine\'s sealed plan once; it unseals to the sent entries\' hash', async () => {
    const e = env();
    const body = { runId: 'run-1', sealed: encryptForSync({ entries, sourceHash: 'b'.repeat(64) } as Record<string, unknown>, e.holderEncPub) };
    const r = await e.send(e.m5, body);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({ accepted: true, planHash: canonicalHash(entries) });
    const again = await e.send(e.m5, { runId: 'run-1', sealed: encryptForSync({ entries, sourceHash: 'b'.repeat(64) } as Record<string, unknown>, e.holderEncPub) });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'plan-already-received' });
  });

  it('refuses an unsigned request, another registered machine, and an oversized body', async () => {
    const e = env();
    expect((await request(e.app).post('/api/graph-owner-recreate/plan').send({ runId: 'run-1' })).status).toBe(401);
    const fromOther = await e.send(e.other, { runId: 'run-1', sealed: encryptForSync({ entries, sourceHash: 'b'.repeat(64) } as Record<string, unknown>, e.holderEncPub) });
    expect(fromOther.status).toBe(403);
    expect(fromOther.body).toEqual({ error: 'plan-sender-not-allowed' });
    const big = await e.send(e.m5, { runId: 'run-1', sealed: { pad: 'x'.repeat(300 * 1024) } });
    expect(big.status).toBe(413);
  });

  it('answers this machine\'s preparation state to a signed machine only', async () => {
    const e = env();
    expect((await request(e.app).post('/api/graph-owner-recreate/prep-status').send({})).status).toBe(401);
    const r = await request(e.app).post('/api/graph-owner-recreate/prep-status').set(signRequest(e.m5.id.machineId, e.m5.signing.privateKey, {}) as never).send({});
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ runId: null, phase: null, decision: null, undone: false });
  });
});
