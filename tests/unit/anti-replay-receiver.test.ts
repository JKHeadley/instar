/**
 * anti-replay-sender-retry §3, receiver side (review 1 finding 10): the signed refusal
 * header appears ONLY on the sequence branch, never on the timestamp, nonce or other
 * 403 branches; a failed durable write sends the refusal unsigned; the refusal is
 * signed only after the durable write returned; the startup grace keeps it unsigned.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { MachineIdentityManager, generateSigningKeyPair, generateMachineId, pemToBase64, sign } from '../../src/core/MachineIdentity.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SecurityLog } from '../../src/core/SecurityLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  machineAuthMiddleware, signRequestFor, verifySequenceRefusal,
  MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, MACHINE_AUTH_LAST_SEEN_HEADER,
} from '../../src/server/machineAuth.js';
import type { MachineIdentity } from '../../src/core/types.js';

const HDR = MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER.toLowerCase();

function ident(name: string) {
  const keys = generateSigningKeyPair();
  const id: MachineIdentity = { machineId: generateMachineId(), signingPublicKey: pemToBase64(keys.publicKey), encryptionPublicKey: 'unused',
    name, platform: 'test', createdAt: new Date().toISOString(), capabilities: ['sessions'] };
  return { keys, id };
}

describe('receiver: the signed refusal is only for a sequence refusal', () => {
  let dir: string;
  let recv: ReturnType<typeof ident>;
  let send: ReturnType<typeof ident>;
  let order: string[];
  let failWrite: boolean;
  let graceOver: boolean;

  function app() {
    const idm = new MachineIdentityManager(dir);
    idm.registerMachine(recv.id, 'awake'); idm.registerMachine(send.id, 'standby'); idm.storeRemoteIdentity(send.id);
    let mono = 0; let skew = 0;
    const store = new NonceStore(path.join(dir, 'nonces'), {
      monoClock: () => mono, wallClock: () => Date.now() + skew,
      writeDurably: (file, line) => { order.push('durable-write'); if (failWrite) throw new Error('disk'); fs.appendFileSync(file, line); },
    });
    if (graceOver) { mono = 120_000; skew = 120_000; }
    const log = new SecurityLog(dir); log.initialize();
    const a = express(); a.use(express.json());
    a.post('/t', machineAuthMiddleware({ identityManager: idm, nonceStore: store, securityLog: log, localMachineId: recv.id.machineId, localSigningKeyPem: recv.keys.privateKey }),
      (_req, res) => res.json({ ok: true }));
    return a;
  }
  const signed = (body: unknown) => { const b = JSON.stringify(body); return { b, h: signRequestFor(send.id.machineId, send.keys.privateKey, recv.id.machineId, b) }; };
  const post = (a: express.Express, r: { b: string; h: Record<string, string> }) =>
    request(a).post('/t').set({ ...r.h, 'Content-Type': 'application/json' }).send(r.b);

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-anti-replay-receiver-'));
    recv = ident('recv'); send = ident('send');
    fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify(recv.id));
    order = []; failWrite = false; graceOver = true;
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/anti-replay-receiver.test.ts' }));

  async function outOfOrder(a: express.Express) {
    const first = signed({ n: 1 }); const second = signed({ n: 2 });
    expect((await post(a, second)).status).toBe(200);
    return { first, res: await post(a, first) };
  }

  it('a below-floor sequence gets a signed refusal that verifies for this attempt', async () => {
    const a = app();
    const { first, res } = await outOfOrder(a);
    expect(res.status).toBe(403);
    expect(res.headers[HDR]).toBeTruthy();
    const v = verifySequenceRefusal((n) => res.headers[n.toLowerCase()] as string | undefined, { machineId: recv.id.machineId, publicKeyPem: recv.keys.publicKey }, {
      selfMachineId: send.id.machineId, nonce: first.h['X-Nonce'], bodyHash: crypto.createHash('sha256').update(first.b).digest('hex'), sequence: Number(first.h['X-Sequence']),
    });
    expect(v.ok).toBe(true);
    expect(order).toEqual(['durable-write']);
  });

  it('a reused nonce gets no signed header', async () => {
    const a = app();
    const r = signed({ n: 1 });
    expect((await post(a, r)).status).toBe(200);
    const again = await post(a, r);
    expect(again.status).toBe(403);
    expect(again.headers[HDR]).toBeUndefined();
  });

  it('a stale timestamp gets no signed header', async () => {
    const a = app();
    const b = JSON.stringify({ n: 1 });
    const ts = String(Math.floor(Date.now() / 1000) - 600);
    const nonce = crypto.randomBytes(16).toString('hex'); const seq = String(Date.now());
    const bodyHash = crypto.createHash('sha256').update(b).digest('hex');
    const h = { 'X-Machine-Id': send.id.machineId, 'X-Timestamp': ts, 'X-Nonce': nonce, 'X-Sequence': seq,
      'X-Signature': sign(`${send.id.machineId}|${ts}|${nonce}|${seq}|${bodyHash}`, send.keys.privateKey) };
    const res = await post(a, { b, h });
    expect(res.status).toBe(403);
    expect(res.headers[HDR]).toBeUndefined();
  });

  it('a bad signature gets no signed header', async () => {
    const a = app();
    const r = signed({ n: 1 });
    const res = await post(a, { b: r.b, h: { ...r.h, 'X-Signature': sign('other', send.keys.privateKey) } });
    expect(res.status).toBe(403);
    expect(res.headers[HDR]).toBeUndefined();
  });

  it('a failed durable write sends the sequence refusal unsigned', async () => {
    failWrite = true;
    const a = app();
    const { res } = await outOfOrder(a);
    expect(res.status).toBe(403);
    expect(res.headers[HDR]).toBeUndefined();
    expect(res.headers[MACHINE_AUTH_LAST_SEEN_HEADER.toLowerCase()]).toBeUndefined();
  });

  it('inside the startup grace the sequence refusal is unsigned and nothing is written', async () => {
    graceOver = false;
    const a = app();
    const { res } = await outOfOrder(a);
    expect(res.status).toBe(403);
    expect(res.headers[HDR]).toBeUndefined();
    expect(order).toEqual([]);
  });
});
