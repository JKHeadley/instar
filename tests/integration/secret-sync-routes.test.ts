/**
 * Integration ("feature-alive") tests for the cross-machine secret-sync routes
 * (Multi-Machine Session Pool, spec Phase 4):
 *   GET  /secrets/sync-status  — which secret key-paths this machine holds (NAMES only)
 *                                + the online peers it would sync to. Never a value.
 *   POST /secrets/sync-now     — deterministic push-on-provision lever.
 *
 * Wires the routes with a REAL handle built the same way server.ts builds it: a real
 * SecretStore on disk + a real SecretProvisioner with real X25519 crypto, where the
 * injected `send` is the receiving peer (it decrypts with its own private key and writes
 * into a separate peer vault). So this drives the genuine encrypt→ship→decrypt→store path
 * over HTTP — not a hollow mock — and asserts no secret value ever leaks into a response.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SecretShareHandler, SecretProvisioner, secretKeyPaths, type SecretSyncHandle } from '../../src/core/SecretSync.js';
import { generateEncryptionKeyPair } from '../../src/core/MachineIdentity.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface Server { url: string; close: () => Promise<void>; }
async function listen(app: express.Express): Promise<Server> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

const SECRET_TOKEN = 'bot-SUPER-SECRET-9f3a';
const SECRET_GH = 'ghp_neverleakthis';

describe('Secret-sync routes (cross-machine secret distribution)', () => {
  let dir: string;
  let localStore: SecretStore; // this machine's vault
  let peerStore: SecretStore;  // the receiving peer's vault
  let peerPriv: crypto.KeyObject;
  let peerPubB64: string;
  let server: Server;

  function buildHandle(enabled: boolean, pushEnabled = true): SecretSyncHandle {
    const provisioner = new SecretProvisioner({
      secretsToSync: () => localStore.read(),
      listPeers: () => [{ machineId: 'm_peer', encryptionPublicKey: peerPubB64 }],
      // The injected send IS the peer: decrypt with the peer's private key + store.
      send: async (_machineId, command) => {
        new SecretShareHandler({ ownEncryptionPrivateKey: () => peerPriv, store: peerStore })
          .handle(command, 'local');
        return { ok: true };
      },
    });
    return {
      enabled,
      pushEnabled,
      // Mirror server.ts: a receive-only handle's provisionAll is a no-op.
      provisionAll: (fill = false) => (pushEnabled || fill ? provisioner.provisionAll(fill) : Promise.resolve([])),
      localKeyPaths: () => secretKeyPaths(localStore.read()),
      syncTargets: () => [{ machineId: 'm_peer', nickname: 'Laptop' }],
    };
  }

  function mount(handle: SecretSyncHandle | null) {
    const ctx: any = {
      config: { authToken: 'test', stateDir: dir, port: 0 },
      stateDir: dir,
      secretSync: handle,
    };
    const app = express();
    app.use(express.json());
    app.use(createRoutes(ctx));
    return app;
  }

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-sync-'));
    localStore = new SecretStore({ stateDir: path.join(dir, 'local') });
    peerStore = new SecretStore({ stateDir: path.join(dir, 'peer') });
    localStore.write({ telegram: { token: SECRET_TOKEN }, github: SECRET_GH });
    const kp = generateEncryptionKeyPair();
    peerPubB64 = crypto.createPublicKey(kp.publicKey).export({ type: 'spki', format: 'der' }).toString('base64');
    peerPriv = crypto.createPrivateKey(kp.privateKey);
    server = await listen(mount(buildHandle(true)));
  });
  afterEach(async () => {
    await server.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/secret-sync-routes.test.ts' });
  });

  async function api(p: string, init?: RequestInit) {
    const res = await fetch(server.url + p, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    return { status: res.status, raw: await res.text() };
  }

  it('GET /secrets/sync-status returns key-path NAMES + targets, never a secret value', async () => {
    const r = await api('/secrets/sync-status');
    expect(r.status).toBe(200);
    const body = JSON.parse(r.raw);
    expect(body.enabled).toBe(true);
    expect(body.localKeyPaths.sort()).toEqual(['github', 'telegram.token']);
    expect(body.syncTargets).toEqual([{ machineId: 'm_peer', nickname: 'Laptop' }]);
    // The crux: no secret VALUE ever appears in the response body.
    expect(r.raw).not.toContain(SECRET_TOKEN);
    expect(r.raw).not.toContain(SECRET_GH);
  });

  it('POST /secrets/sync-now encrypts→ships→decrypts into the peer vault, leaks no value', async () => {
    // Peer vault starts empty.
    expect(peerStore.read()).toEqual({});
    const r = await api('/secrets/sync-now', { method: 'POST' });
    expect(r.status).toBe(200);
    const body = JSON.parse(r.raw);
    expect(body.ok).toBe(true);
    expect(body.pushed).toBe(1);
    expect(body.results[0]).toMatchObject({ machineId: 'm_peer', ok: true });
    // The peer now holds the DECRYPTED secrets — proving the real round-trip.
    expect(peerStore.get('telegram.token')).toBe(SECRET_TOKEN);
    expect(peerStore.get('github')).toBe(SECRET_GH);
    // The HTTP response itself never carried a value.
    expect(r.raw).not.toContain(SECRET_TOKEN);
    expect(r.raw).not.toContain(SECRET_GH);
  });

  it('both routes 503 when secret-sync is disabled (dark / single-machine)', async () => {
    await server.close();
    server = await listen(mount(buildHandle(false)));
    expect((await api('/secrets/sync-status')).status).toBe(503);
    expect((await api('/secrets/sync-now', { method: 'POST' })).status).toBe(503);
  });

  it('both routes 503 when the handle is entirely absent', async () => {
    await server.close();
    server = await listen(mount(null));
    expect((await api('/secrets/sync-status')).status).toBe(503);
    expect((await api('/secrets/sync-now', { method: 'POST' })).status).toBe(503);
  });

  // SAFETY GUARD: receive-only (enabled but pushEnabled=false) must NOT push — it refuses
  // sync-now with 409 and never touches a peer's store. This is what prevents a machine with
  // a stale/divergent store from clobbering peers.
  it('receive-only (pushEnabled=false): sync-status reports the mode; sync-now 409s and pushes NOTHING', async () => {
    await server.close();
    server = await listen(mount(buildHandle(true, /*pushEnabled*/ false)));
    const status = await api('/secrets/sync-status');
    expect(status.status).toBe(200);
    const sbody = JSON.parse(status.raw);
    expect(sbody.enabled).toBe(true);
    expect(sbody.pushEnabled).toBe(false);
    expect(sbody.mode).toBe('receive-only');
    // peer vault is empty; a refused push must leave it empty
    expect(peerStore.read()).toEqual({});
    const push = await api('/secrets/sync-now', { method: 'POST' });
    expect(push.status).toBe(409);
    expect(JSON.parse(push.raw).mode).toBe('receive-only');
    expect(peerStore.read()).toEqual({}); // nothing pushed — the whole point
  });

  it('manual fill preserves every local leaf, even when group shapes conflict, and leaves rotation disabled', async () => {
    await server.close();
    server = await listen(mount(buildHandle(true, false)));
    const held = { telegram: { token: 'new', keep: false }, github: { key: 'kept' }, flat: null, list: [1] };
    peerStore.write(held);
    localStore.write({ telegram: { token: 'old', keep: true, extra: 'added' }, github: 'old',
      flat: { key: 'old' }, list: { key: 1 }, 'telegram.token': 'stale', fresh: 'here' });
    const fill = () => api('/secrets/sync-now', { method: 'POST', body: JSON.stringify({ missingOnly: true }) });
    expect((await fill()).status).toBe(200);
    expect((await fill()).status).toBe(200);
    expect((await api('/secrets/sync-now', { method: 'POST' })).status).toBe(409);
    expect(peerStore.read()).toEqual({ ...held, telegram: { ...held.telegram, extra: 'added' }, fresh: 'here' });
  });

  it('carries the marks of the owner\'s own entries along, only adds them, and names them nowhere', async () => {
    localStore.set('owner_only', { 'lamp-shop': { password: { github: true } } });
    peerStore.write({ owner_only: { 'boat-club': { password: { boat: true } } } });
    expect((await api('/secrets/sync-now', { method: 'POST' })).status).toBe(200);
    expect(peerStore.get('owner_only')).toEqual({ 'boat-club': { password: { boat: true } }, 'lamp-shop': { password: { github: true } } });
    expect((await api('/secrets/sync-status')).raw).not.toContain('owner_only');
  });

  it.each([false, true])('keeps the owner\'s marks when one arrives spelled out as a path (missing only: %s)', async (missingOnly) => {
    const marks = { 'boat-club': { password: { boat: true } } };
    peerStore.write({ boat: 'invented-one', owner_only: marks });
    localStore.write({ fresh: 'here', 'owner_only.boat-club.password.boat': false, 'owner_only.boat-club.factor.boat': false });
    expect((await api('/secrets/sync-now', { method: 'POST', body: JSON.stringify({ missingOnly }) })).status).toBe(200);
    expect(peerStore.read()).toEqual({ boat: 'invented-one', owner_only: marks, fresh: 'here' });
  });

  it.each([false, true])('adds only true marks, so a later true one still arrives (missing only: %s)', async (missingOnly) => {
    const send = async () => expect((await api('/secrets/sync-now', { method: 'POST', body: JSON.stringify({ missingOnly }) })).status).toBe(200);
    peerStore.write({ boat: 'invented-one', owner_only: { 'boat-club': { password: { boat: true } } } });
    localStore.write({ fresh: false, owner_only: { 'boat-club': { password: { boat: false, oar: true } }, 'lamp-shop': { password: { lamp: false, list: [true] } }, 'tea-house': false } });
    await send();
    expect(peerStore.read()).toEqual({ boat: 'invented-one', fresh: false, owner_only: { 'boat-club': { password: { boat: true, oar: true } } } });
    localStore.write({ owner_only: { 'lamp-shop': { password: { lamp: true } }, 'tea-house': { password: { tea: true } } } });
    await send();
    expect(peerStore.get('owner_only')).toEqual({ 'boat-club': { password: { boat: true, oar: true } }, 'lamp-shop': { password: { lamp: true } }, 'tea-house': { password: { tea: true } } });
  });

  it('answers only a proven session about the owner\'s message', async () => {
    const bind = createConversationBindAuth(dir);
    const asked: unknown[] = [];
    const ownerRelease = { ask: async (body: { purpose: string }, session: string) => { asked.push([body.purpose, session]);
      return body.purpose ? { allowed: asked.length === 2, ...(asked.length === 2 ? {} : { reason: 'already-used' }) } : { allowed: false, reason: 'invalid' }; } };
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 'test', stateDir: dir, port: 0 }, stateDir: dir, conversationBindAuth: bind, ownerRelease,
      sessionManager: { listRunningSessions: () => [{ tmuxSession: 'desk', startedAt: new Date().toISOString() }] } } as any));
    const own = await listen(app);
    const ask = async (headers: Record<string, string>, over = {}) => {
      const res = await fetch(own.url + '/secrets/owner-release', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ entry: 'github', account: 'lamp-shop', part: 'password', conversation: 'telegram:12', message: '340', purpose: 'Order the lamp', ...over }) });
      return { status: res.status, body: await res.json() };
    };
    try {
      const request = { 'X-Instar-Request': '1' };
      const token = { ...request, 'X-Instar-Bind-Token': bind.mint('desk', [12]) };
      expect(await ask(request)).toEqual({ status: 403, body: { allowed: false, reason: 'session-not-proven' } });
      expect(await ask({ ...request, 'X-Instar-Bind-Token': bind.mint('attic', [12]) })).toMatchObject({ status: 403 });
      expect(await ask({ 'X-Instar-Bind-Token': token['X-Instar-Bind-Token'] })).toMatchObject({ status: 403 });
      expect(await ask(token, { purpose: '' })).toEqual({ status: 400, body: { allowed: false, reason: 'invalid' } });
      expect(await ask(token)).toEqual({ status: 200, body: { allowed: true } });
      expect(await ask(token)).toEqual({ status: 403, body: { allowed: false, reason: 'already-used' } });
      expect(asked).toEqual([['', 'desk'], ['Order the lamp', 'desk'], ['Order the lamp', 'desk']]);
    } finally { await own.close(); }
  });
});
