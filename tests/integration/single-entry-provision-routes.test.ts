/**
 * Tier 2 — POST /secrets/provision-entry over the real signed mesh (docs/specs/single-entry-provision.md).
 *
 * Three HTTP services built with createRoutes: the lead (sender) and two registered recipients, each
 * recipient serving the REAL /mesh/rpc route over a real MeshRpcDispatcher whose `secret-share` handler
 * is the UNCHANGED SecretShareHandler writing a real SecretStore (as server.ts wires it). The lead uses
 * the real MeshRpcClient. Proves: one signed share for the named target only, the non-target untouched,
 * unrelated entries preserved, no delivery on refusal, no disclosure, lost reply = unknown with no
 * replay, a repeat request id after a restart answers from the journal, and the bulk push refusal
 * unchanged before and after.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcDispatcher, type MeshCommand } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, generateEncryptionKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SecretShareHandler, type SecretShareCommand, type SecretSyncHandle } from '../../src/core/SecretSync.js';
import { SingleEntryProvision, ProvisionJournal, vaultMetadataRevision } from '../../src/core/SingleEntryProvision.js';

const LEAD = 'm_lead';
const TARGET = 'm_worker';
const OTHER = 'm_bystander';
const VALUE = 'tok-INTEGRATION-LEAD-8e3b';
const TOKEN = 'lead-bearer';

interface Svc { url: string; close: () => Promise<void> }
function listen(app: express.Express): Promise<Svc> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => resolve({ url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, close: () => new Promise<void>((r) => srv.close(() => r())) }));
  });
}

const sig = Object.fromEntries([LEAD, TARGET, OTHER].map((id) => { const kp = generateSigningKeyPair(); return [id, { priv: kp.privateKey, pub: kp.publicKey }]; }));
const enc = Object.fromEntries([TARGET, OTHER].map((id) => {
  const kp = generateEncryptionKeyPair();
  return [id, { pub: crypto.createPublicKey(kp.publicKey).export({ type: 'spki', format: 'der' }).toString('base64'), priv: crypto.createPrivateKey(kp.privateKey) }];
}));

describe('single-entry provision: lead + two registered recipients over the signed mesh', () => {
  let dir: string;
  let stores: Record<string, SecretStore>;
  let received: Record<string, number>;
  let recipients: Record<string, Svc>;
  let lead: Svc | null;
  let allow: unknown;
  let dropReply: boolean;

  async function recipient(id: string): Promise<Svc> {
    const seen = new Set<string>();
    const handler = new SecretShareHandler({ ownEncryptionPrivateKey: () => enc[id].priv, store: { set: (k, v) => stores[id].set(k, v) } });
    const dispatcher = new MeshRpcDispatcher({
      verify: {
        selfMachineId: id,
        verify: (c, s, sender) => !!sig[sender] && verify(c, s, sig[sender].pub),
        isRegisteredPeer: (s) => [LEAD, TARGET, OTHER].includes(s) && s !== id,
        seenNonce: (s, n) => seen.has(`${s}:${n}`),
        now: () => Date.now(),
      },
      rbac: { routerHolder: () => LEAD, ownerOf: () => null, placementTargetOf: () => null },
      recordNonce: (s, n) => seen.add(`${s}:${n}`),
      handlers: { 'secret-share': (cmd: MeshCommand, sender: string) => { received[id] += 1; return handler.handle(cmd as SecretShareCommand, sender); } },
    });
    const stateDir = path.join(dir, id);
    const app = express();
    app.use(express.json({ limit: '12mb' }));
    // A lost reply: the handler runs (the write lands), then the connection is cut before any answer.
    app.use((req, res, next) => { if (dropReply && req.path === '/mesh/rpc') { void dispatcher.dispatch(req.body).then(() => res.socket?.destroy()); return; } next(); });
    app.use(createRoutes({ config: { authToken: `${id}-bearer`, stateDir, port: 0 }, stateDir, meshRpcDispatcher: dispatcher } as never));
    return listen(app);
  }

  function leadSep(): SingleEntryProvision {
    let n = 0;
    const client = new MeshRpcClient({ selfMachineId: LEAD, sign: (c) => sign(c, sig[LEAD].priv), nonce: () => `sep:${++n}:${Date.now()}`, now: () => Date.now(), timeoutMs: 3000 });
    const leadDir = path.join(dir, LEAD);
    return new SingleEntryProvision({
      agentId: 'agent-int',
      allowSetting: () => allow,
      selfMachineId: () => LEAD,
      lead: () => ({ holder: true, generation: '3' }),
      resolveTarget: (id) => recipients[id]
        ? { ok: true, target: { machineId: id, url: recipients[id].url, signingPublicKeyPem: sig[id].pub, encryptionPublicKeyB64: enc[id].pub } }
        : { ok: false, reason: 'not-active-enrolled' },
      readEntry: (name) => stores[LEAD].get(name),
      sourceRevision: () => vaultMetadataRevision(leadDir),
      send: (t, c) => client.send({ machineId: t.machineId, url: t.url }, c, 0, { timeoutMs: 3000 }),
      journal: new ProvisionJournal(leadDir),
    });
  }

  async function startLead(): Promise<Svc> {
    const leadDir = path.join(dir, LEAD);
    // Bulk secret-sync on the lead is receive-only, exactly as today: sync-now must keep refusing.
    const bulk: SecretSyncHandle = { enabled: true, pushEnabled: false, provisionAll: async () => [], localKeyPaths: () => [], syncTargets: () => [] };
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: TOKEN, stateDir: leadDir, port: 0 }, stateDir: leadDir, secretSync: bulk, singleEntryProvision: leadSep() } as never));
    return listen(app);
  }

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sep-int-'));
    stores = Object.fromEntries([LEAD, TARGET, OTHER].map((id) => [id, new SecretStore({ stateDir: path.join(dir, id) })]));
    stores[LEAD].write({ authToken: VALUE, telegram: { token: 'lead-telegram-never-sent' }, github: 'lead-gh-never-sent' });
    stores[TARGET].write({ authToken: 'worker-own-random', unrelated: 'keep-me' });
    stores[OTHER].write({ authToken: 'bystander-own', unrelated: 'bystander-keep' });
    received = { [TARGET]: 0, [OTHER]: 0 };
    dropReply = false;
    allow = [{ entry: 'authToken', machineId: TARGET }];
    recipients = { [TARGET]: await recipient(TARGET), [OTHER]: await recipient(OTHER) };
    lead = await startLead();
  });
  afterEach(async () => {
    await lead?.close();
    for (const r of Object.values(recipients)) await r.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/single-entry-provision-routes.test.ts' });
  });

  const call = async (p: string, init?: RequestInit) => {
    const res = await fetch(lead!.url + p, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    return { status: res.status, raw: await res.text() };
  };
  const provision = (body: unknown) => call('/secrets/provision-entry', { method: 'POST', body: JSON.stringify(body) });
  const noLeak = (raw: string) => {
    expect(raw).not.toContain(VALUE);
    expect(raw).not.toContain(crypto.createHash('sha256').update(VALUE).digest('hex').slice(0, 16));
  };

  it('delivers ONE signed share to the named target only; the bystander and unrelated entries are untouched', async () => {
    const before = await call('/secrets/sync-now', { method: 'POST' });
    expect(before.status).toBe(409); // bulk push still refused
    const r = await provision({ requestId: 'int-req-0001', targetMachineId: TARGET });
    expect(r.status).toBe(200);
    noLeak(r.raw);
    const body = JSON.parse(r.raw);
    expect(body.record.state).toBe('acknowledged');
    expect(body.notice).toContain('whole service interface');
    expect(received).toEqual({ [TARGET]: 1, [OTHER]: 0 });
    expect(stores[TARGET].read()).toEqual({ authToken: VALUE, unrelated: 'keep-me' });
    expect(stores[OTHER].read()).toEqual({ authToken: 'bystander-own', unrelated: 'bystander-keep' });
    const after = await call('/secrets/sync-now', { method: 'POST' });
    expect(after.status).toBe(409); // and still refused after
  });

  it('refuses a recipient that is not an allowed pair, with no delivery anywhere', async () => {
    const r = await provision({ requestId: 'int-req-0002', targetMachineId: OTHER });
    expect(r.status).toBe(403);
    noLeak(r.raw);
    expect(received).toEqual({ [TARGET]: 0, [OTHER]: 0 });
  });

  it('is 503 without the setting (absent = off) and refuses caller-supplied addresses or keys', async () => {
    allow = undefined;
    expect((await provision({ requestId: 'int-req-0003', targetMachineId: TARGET })).status).toBe(503);
    allow = [{ entry: 'authToken', machineId: TARGET }];
    const r = await provision({ requestId: 'int-req-0004', targetMachineId: TARGET, url: 'https://elsewhere', encryptionPublicKey: enc[OTHER].pub });
    expect(r.status).toBe(400);
    expect(received).toEqual({ [TARGET]: 0, [OTHER]: 0 });
  });

  it('a lost reply is UNKNOWN, never replayed; after a lead restart the same request id answers from the journal', async () => {
    dropReply = true;
    const r = await provision({ requestId: 'int-req-0005', targetMachineId: TARGET });
    expect(r.status).toBe(202);
    noLeak(r.raw);
    expect(JSON.parse(r.raw).record.state).toBe('unknown');
    await vi.waitFor(() => expect(received[TARGET]).toBe(1), { timeout: 5000 });
    dropReply = false;
    // Restart the lead: a new service over the same state directory.
    await lead!.close();
    lead = await startLead();
    const again = await provision({ requestId: 'int-req-0005', targetMachineId: TARGET });
    expect(JSON.parse(again.raw).record.state).toBe('unknown');
    const blocked = await provision({ requestId: 'int-req-0006', targetMachineId: TARGET });
    expect(blocked.status).toBe(409);
    expect(received[TARGET]).toBe(1); // never resent
    const read = await call('/secrets/provision-entry/int-req-0005');
    expect(read.status).toBe(200);
    noLeak(read.raw);
  });

  it('a pre-existing name on the destination is reported only as the peer naming the entry, never as proof of change or use', async () => {
    const r = await provision({ requestId: 'int-req-0007', targetMachineId: TARGET });
    const rec = JSON.parse(r.raw).record;
    expect(rec.delivery).toEqual({ status: 200, storedNames: ['authToken'] });
    expect(rec).not.toHaveProperty('serviceUse');
  });
});
