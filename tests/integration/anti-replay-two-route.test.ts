/**
 * anti-replay-sender-retry §3 "Two routes, integration" (Chief of Staff f72179a2).
 *
 * A real receiver (machineAuthMiddleware on two real HTTP listeners) and one sender
 * with two routes to it. Request A (lower sequence) is held on route 1 while request
 * B (higher sequence) completes on route 2: the out-of-order arrival behind the
 * Laptop refusals of 2026-11-29 14:18. When A is released the receiver refuses it,
 * signed. Through signedMachineFetch, A is retried, accepted, and its handler runs
 * exactly once. On the old path A fails. A replay of A's original bytes is refused
 * as a reused nonce.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { MachineIdentityManager, generateSigningKeyPair, generateMachineId, pemToBase64 } from '../../src/core/MachineIdentity.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { SecurityLog } from '../../src/core/SecurityLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  machineAuthMiddleware, signedMachineFetch, signRequestFor, __resetPeerFloors, configureMachineAuthRetryRecorder,
} from '../../src/server/machineAuth.js';
import type { MachineIdentity } from '../../src/core/types.js';

function identity(name: string) {
  const keys = generateSigningKeyPair();
  const id: MachineIdentity = {
    machineId: generateMachineId(), signingPublicKey: pemToBase64(keys.publicKey), encryptionPublicKey: 'unused',
    name, platform: 'test', createdAt: new Date().toISOString(), capabilities: ['sessions'],
  };
  return { keys, id };
}

describe('anti-replay: out-of-order arrival over two routes against a real receiver', () => {
  let dir: string;
  let servers: Server[];
  let routes: string[];
  let handled: Array<{ marker: string; sequence: number }>;
  let receiver: ReturnType<typeof identity>;
  let sender: ReturnType<typeof identity>;
  let records: Array<Record<string, unknown>>;

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-anti-replay-two-route-'));
    receiver = identity('receiver'); sender = identity('sender');
    fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify(receiver.id));
    const idm = new MachineIdentityManager(dir);
    idm.registerMachine(receiver.id, 'awake');
    idm.registerMachine(sender.id, 'standby');
    idm.storeRemoteIdentity(sender.id);
    // Past the signed-refusal startup grace (§2.4), which needs BOTH 60 s of monotonic uptime
    // and the wall clock 60 s past the store's start: move both 120 s on after construction.
    // (Request freshness uses the real clock, not this store clock.)
    let mono = 0; let wallSkew = 0;
    const nonceStore = new NonceStore(path.join(dir, 'nonces'), { monoClock: () => mono, wallClock: () => Date.now() + wallSkew });
    mono = 120_000; wallSkew = 120_000;
    const securityLog = new SecurityLog(dir); securityLog.initialize();
    const app = express();
    app.use(express.json());
    handled = [];
    app.post('/api/work', machineAuthMiddleware({
      identityManager: idm, nonceStore, securityLog, localMachineId: receiver.id.machineId, localSigningKeyPem: receiver.keys.privateKey,
    }), (req, res) => {
      handled.push({ marker: String((req.body as { marker?: unknown }).marker), sequence: (req as unknown as { machineAuth: { sequence: number } }).machineAuth.sequence });
      res.json({ ok: true });
    });
    servers = [app.listen(0, '127.0.0.1'), app.listen(0, '127.0.0.1')];
    await Promise.all(servers.map((s) => new Promise<void>((r) => s.once('listening', () => r()))));
    routes = servers.map((s) => `http://127.0.0.1:${(s.address() as AddressInfo).port}/api/work`);
    __resetPeerFloors();
    records = []; configureMachineAuthRetryRecorder((r) => records.push(r));
  });

  afterEach(async () => {
    configureMachineAuthRetryRecorder(() => {});
    await Promise.all(servers.map((s) => new Promise<void>((r) => s.close(() => r()))));
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/anti-replay-two-route.test.ts' });
  });

  const expectedPeer = () => ({ machineId: receiver.id.machineId, publicKeyPem: receiver.keys.publicKey });

  it('A held on route 1 behind B on route 2: A is retried, accepted, and handled exactly once', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let firstAttemptOfA: { url: string; init: RequestInit } | null = null;
    const aDone = signedMachineFetch({
      url: routes[0], selfMachineId: sender.id.machineId, signingKeyPem: sender.keys.privateKey, expectedPeer: expectedPeer(),
      build: () => ({ body: { marker: 'A' } }),
      fetchImpl: async (url, init) => {
        if (!firstAttemptOfA) { firstAttemptOfA = { url, init }; await gate; }
        return fetch(url, init);
      },
    });
    const b = await signedMachineFetch({
      url: routes[1], selfMachineId: sender.id.machineId, signingKeyPem: sender.keys.privateKey, expectedPeer: expectedPeer(),
      build: () => ({ body: { marker: 'B' } }),
    });
    expect(b.response.status).toBe(200);
    release();
    const a = await aDone;
    expect(a.retried).toBe(true);
    expect(a.response.status).toBe(200);
    expect(handled.map((h) => h.marker)).toEqual(['B', 'A']);
    expect(handled.filter((h) => h.marker === 'A')).toHaveLength(1);
    // Both servers share this process's recorder: the receiver's signed refusal, then the sender's three rows.
    expect(records.map((r) => r.event)).toEqual(['sequence-refusal-signed', 'refusal-verified', 'retried', 'retry-accepted']);

    // A replay of A's original, refused bytes is refused as a reused nonce, and never handled.
    const replay = await fetch(firstAttemptOfA!.url, firstAttemptOfA!.init);
    expect(replay.status).toBe(403);
    expect(await replay.text()).toMatch(/Nonce already seen/i);
    expect(handled.filter((h) => h.marker === 'A')).toHaveLength(1);
  });

  it('the old path (one signed attempt, no retry) fails A in the same race', async () => {
    const aBody = JSON.stringify({ marker: 'A' });
    const aHeaders = signRequestFor(sender.id.machineId, sender.keys.privateKey, receiver.id.machineId, aBody);
    const bBody = JSON.stringify({ marker: 'B' });
    const bHeaders = signRequestFor(sender.id.machineId, sender.keys.privateKey, receiver.id.machineId, bBody);
    expect(Number(aHeaders['X-Sequence'])).toBeLessThan(Number(bHeaders['X-Sequence']));
    const b = await fetch(routes[1], { method: 'POST', headers: { 'Content-Type': 'application/json', ...bHeaders }, body: bBody });
    expect(b.status).toBe(200);
    const a = await fetch(routes[0], { method: 'POST', headers: { 'Content-Type': 'application/json', ...aHeaders }, body: aBody });
    expect(a.status).toBe(403);
    expect(handled.map((h) => h.marker)).toEqual(['B']);
  });
});
