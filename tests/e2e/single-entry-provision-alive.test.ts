/**
 * Tier 3 — single-entry provision is ALIVE through the real AgentServer (docs/specs/single-entry-provision.md).
 *
 * Two real AgentServers: the lead, with SingleEntryProvision built as server.ts builds it (the setting
 * read fresh from the machine-local allow file at every check, a real SecretStore, a real MeshRpcClient that
 * refuses redirects, a real journal) and bulk secret-sync receive-only; and the worker, whose real
 * /mesh/rpc route runs a real MeshRpcDispatcher with the UNCHANGED SecretShareHandler over a real vault.
 *
 * Proves: the route returns 200 (not 503) with the pair configured; an ordinary caller without the
 * bearer is refused; bulk push stays refused before, after, and across a lead restart; the delivered
 * entry survives a worker vault re-open; a pair in config.json grants nothing; removing the allow file stops sending;
 * an unavailable vault refuses; no value appears in any response.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SecretShareHandler, type SecretShareCommand, type SecretSyncHandle } from '../../src/core/SecretSync.js';
import { SingleEntryProvision, ProvisionJournal, vaultMetadataRevision, readProvisionAllowFile, SINGLE_ENTRY_PROVISION_ALLOW_FILE } from '../../src/core/SingleEntryProvision.js';
import { MeshRpcDispatcher, type MeshCommand } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, generateEncryptionKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';

const LEAD = 'm_lead';
const WORKER = 'm_worker';
const TOKEN = 'e2e-lead-token';
const VALUE = 'tok-E2E-LEAD-SECRET-41c7';

describe('E2E: single-entry provision through the real AgentServer stack', () => {
  let dir: string;
  let leadDir: string;
  let workerDir: string;
  let lead: AgentServer;
  let worker: AgentServer;
  let leadBase: string;
  const sigLead = generateSigningKeyPair();
  const encKp = generateEncryptionKeyPair();
  const workerEncPub = crypto.createPublicKey(encKp.publicKey).export({ type: 'spki', format: 'der' }).toString('base64');
  const workerSigPub = generateSigningKeyPair().publicKey;
  let workerUrl = '';
  let vaultDown = false;

  function config(stateDir: string, token: string): InstarConfig {
    return { projectName: 'sep-e2e', projectDir: stateDir, stateDir, port: 0, authToken: token } as unknown as InstarConfig;
  }

  async function startLead(): Promise<void> {
    const store = new SecretStore({ stateDir: leadDir });
    let n = 0;
    const client = new MeshRpcClient({
      selfMachineId: LEAD,
      sign: (c) => sign(c, sigLead.privateKey),
      nonce: () => `${LEAD}:sep:${Date.now()}:${++n}`,
      now: () => Date.now(),
      fetchFn: (url, init) => fetch(url, { ...init, redirect: 'error' } as RequestInit) as unknown as Promise<{ status: number; json: () => Promise<unknown> }>,
    });
    const sep = new SingleEntryProvision({
      agentId: 'sep-e2e',
      allowSetting: () => readProvisionAllowFile(leadDir),
      selfMachineId: () => LEAD,
      lead: () => ({ holder: true, generation: '1' }),
      resolveTarget: (id) => id === WORKER
        ? { ok: true, target: { machineId: WORKER, url: workerUrl, signingPublicKeyPem: workerSigPub, encryptionPublicKeyB64: workerEncPub } }
        : { ok: false, reason: 'not-active-enrolled' },
      readEntry: (name) => store.get(name),
      sourceRevision: () => (vaultDown ? null : vaultMetadataRevision(leadDir)),
      send: (t, c) => client.send({ machineId: t.machineId, url: t.url }, c, 0, { timeoutMs: 30_000 }),
      journal: new ProvisionJournal(leadDir),
    });
    // Bulk push is OFF (receive-only), as on the installed fleet.
    const bulk: SecretSyncHandle = { enabled: true, pushEnabled: false, provisionAll: async () => [], localKeyPaths: () => [], syncTargets: () => [] };
    lead = new AgentServer({
      config: config(leadDir, TOKEN),
      sessionManager: new SessionManager({ projectDir: leadDir, port: 0 }),
      state: new StateManager(leadDir),
      secretSync: bulk,
      singleEntryProvision: sep,
    });
    await lead.start();
    leadBase = boundAgentServerBase(lead);
  }

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sep-e2e-'));
    leadDir = path.join(dir, 'lead');
    workerDir = path.join(dir, 'worker');
    fs.mkdirSync(leadDir, { recursive: true });
    fs.mkdirSync(workerDir, { recursive: true });
    new SecretStore({ stateDir: leadDir }).write({ authToken: VALUE, other: 'never-sent' });
    new SecretStore({ stateDir: workerDir }).write({ authToken: 'worker-random', unrelated: 'keep' });
    // The ONLY authority: a local edit of the lead's own config file.
    fs.writeFileSync(path.join(leadDir, 'config.json'), JSON.stringify({ multiMachine: { secretSync: { enabled: true, pushEnabled: false } } }));
    fs.mkdirSync(path.join(leadDir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(leadDir, SINGLE_ENTRY_PROVISION_ALLOW_FILE), JSON.stringify([{ entry: 'authToken', machineId: WORKER }]));

    const workerStore = new SecretStore({ stateDir: workerDir });
    const handler = new SecretShareHandler({ ownEncryptionPrivateKey: () => crypto.createPrivateKey(encKp.privateKey), store: { set: (k, v) => workerStore.set(k, v) } });
    const seen = new Set<string>();
    const dispatcher = new MeshRpcDispatcher({
      verify: {
        selfMachineId: WORKER,
        verify: (c, s, sender) => sender === LEAD && verify(c, s, sigLead.publicKey),
        isRegisteredPeer: (s) => s === LEAD,
        seenNonce: (s, nn) => seen.has(`${s}:${nn}`),
        now: () => Date.now(),
      },
      rbac: { routerHolder: () => LEAD, ownerOf: () => null, placementTargetOf: () => null },
      recordNonce: (s, nn) => seen.add(`${s}:${nn}`),
      handlers: { 'secret-share': (cmd: MeshCommand, sender: string) => handler.handle(cmd as SecretShareCommand, sender) },
    });
    worker = new AgentServer({
      config: config(workerDir, 'e2e-worker-token'),
      sessionManager: new SessionManager({ projectDir: workerDir, port: 0 }),
      state: new StateManager(workerDir),
      meshRpcDispatcher: dispatcher,
    });
    await worker.start();
    workerUrl = boundAgentServerBase(worker);
    await startLead();
  }, 30000);

  afterAll(async () => {
    await lead?.stop();
    await worker?.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/single-entry-provision-alive.test.ts' });
  });

  const auth = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };
  const post = (p: string, body?: unknown, headers: Record<string, string> = auth) => fetch(`${leadBase}${p}`, { method: 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });

  it('bulk push is refused before the operation', async () => {
    expect((await post('/secrets/sync-now')).status).toBe(409);
  });

  it('an ordinary caller without the bearer is refused', async () => {
    const res = await post('/secrets/provision-entry', { requestId: 'e2e-req-0000', targetMachineId: WORKER }, { 'Content-Type': 'application/json' });
    expect([401, 403]).toContain(res.status);
  });

  it('the generic config API is refused and a config.json pair grants nothing', async () => {
    const res = await fetch(`${leadBase}/config`, { method: 'PATCH', headers: auth, body: JSON.stringify({ multiMachine: { secretSync: { singleEntryProvisionAllow: [{ entry: 'authToken', machineId: 'm_evil' }] } } }) });
    expect([400, 403]).toContain(res.status);
    expect(readProvisionAllowFile(leadDir)).toEqual([{ entry: 'authToken', machineId: WORKER }]);
  });

  it('POST /secrets/provision-entry is ALIVE (200) and delivers one entry through the unchanged receiver', async () => {
    const res = await post('/secrets/provision-entry', { requestId: 'e2e-req-0001', targetMachineId: WORKER });
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toContain(VALUE);
    expect(JSON.parse(raw).record.state).toBe('acknowledged');
    // Re-open the worker vault from disk: the entry is there and the unrelated entry is preserved.
    expect(new SecretStore({ stateDir: workerDir }).read()).toEqual({ authToken: VALUE, unrelated: 'keep' });
  });

  it('bulk push is still refused after, and across a lead restart; the request id answers from the journal', async () => {
    expect((await post('/secrets/sync-now')).status).toBe(409);
    await lead.stop();
    await startLead();
    expect((await post('/secrets/sync-now')).status).toBe(409);
    const again = await post('/secrets/provision-entry', { requestId: 'e2e-req-0001', targetMachineId: WORKER });
    expect(again.status).toBe(200);
    const raw = await again.text();
    expect(raw).not.toContain(VALUE);
    expect(JSON.parse(raw).record.state).toBe('acknowledged');
    expect(new SecretStore({ stateDir: workerDir }).get('authToken')).toBe(VALUE);
  });

  it('an unavailable vault refuses and sends nothing', async () => {
    vaultDown = true;
    try {
      const res = await post('/secrets/provision-entry', { requestId: 'e2e-req-0002', targetMachineId: WORKER });
      expect(res.status).toBe(503);
      expect(JSON.parse(await res.text()).error).toBe('vault-unavailable');
    } finally {
      vaultDown = false;
    }
  });

  it('removing the allow file stops sending at once (no restart, no cache)', async () => {
    const file = path.join(leadDir, SINGLE_ENTRY_PROVISION_ALLOW_FILE);
    const saved = fs.readFileSync(file, 'utf8');
    SafeFsExecutor.safeRmSync(file, { force: true, operation: 'tests/e2e/single-entry-provision-alive.test.ts' });
    try {
      const res = await post('/secrets/provision-entry', { requestId: 'e2e-req-0003', targetMachineId: WORKER });
      expect(res.status).toBe(503);
    } finally {
      fs.writeFileSync(file, saved);
    }
  });
});
