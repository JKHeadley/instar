/**
 * Tier-3 "feature is alive" E2E for the cross-machine secret-sync routes
 * (Multi-Machine Session Pool, spec Phase 4). Per CLAUDE.md the Tier-3 test is "the
 * single most important test for any feature with API routes": it proves the routes are
 * reachable through the REAL AgentServer stack (auth middleware, error handling) and
 * return 200 — not 503 because a dep wasn't wired.
 *
 * Spins up one real AgentServer with the secretSync handle wired (built exactly as
 * server.ts builds it: a real SecretStore + a real SecretProvisioner over real X25519
 * crypto, where the injected `send` is the receiving peer). Drives GET /secrets/sync-status
 * + POST /secrets/sync-now over HTTP with Bearer auth, asserts the real encrypt→decrypt
 * round-trip lands in the peer vault, and that NO secret value ever appears in a response.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SecretShareHandler, SecretProvisioner, secretKeyPaths, type SecretSyncHandle } from '../../src/core/SecretSync.js';
import { generateEncryptionKeyPair } from '../../src/core/MachineIdentity.js';
import type { InstarConfig } from '../../src/core/types.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';

describe('E2E: secret-sync routes are ALIVE through the real AgentServer', () => {
  const TOKEN = 'e2e-secret-token';
  const SECRET = 'bot-LIVE-SECRET-7c21';
  let dir: string;
  let server: AgentServer;
  let peerStore: SecretStore;
  let base: string;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-sync-e2e-'));
    const localStore = new SecretStore({ stateDir: path.join(dir, 'local') });
    peerStore = new SecretStore({ stateDir: path.join(dir, 'peer') });
    localStore.write({ telegram: { token: SECRET } });

    const kp = generateEncryptionKeyPair();
    const peerPubB64 = crypto.createPublicKey(kp.publicKey).export({ type: 'spki', format: 'der' }).toString('base64');
    const peerPriv = crypto.createPrivateKey(kp.privateKey);

    const provisioner = new SecretProvisioner({
      secretsToSync: () => localStore.read(),
      listPeers: () => [{ machineId: 'm_peer', encryptionPublicKey: peerPubB64 }],
      send: async (_machineId, command) => {
        new SecretShareHandler({ ownEncryptionPrivateKey: () => peerPriv, store: peerStore })
          .handle(command, 'local');
        return { ok: true };
      },
    });
    const handle: SecretSyncHandle = {
      enabled: true,
      pushEnabled: true, // this e2e exercises the full (push-enabled) path
      provisionAll: (fill) => provisioner.provisionAll(fill),
      localKeyPaths: () => secretKeyPaths(localStore.read()),
      syncTargets: () => [{ machineId: 'm_peer', nickname: 'Laptop' }],
    };

    const config = {
      projectName: 'secret-sync-e2e',
      projectDir: dir,
      stateDir: dir,
      port: 0,
      authToken: TOKEN,
    } as unknown as InstarConfig;

    const sessionManager = new SessionManager({ projectDir: dir, port: 0 });
    sessionManager.listRunningSessions = () => [{ id: 's1', name: 'desk', status: 'running', tmuxSession: 'desk', startedAt: new Date().toISOString() }];
    server = new AgentServer({
      config,
      sessionManager,
      conversationBindAuth: createConversationBindAuth(dir),
      telegram: new TelegramAdapter({ token: '123:fixture', chatId: '-100123', pollIntervalMs: 60_000, authorizedUserIds: [71] } as never, dir, { suppressLifelineAutoCreate: true }),
      state: new StateManager(dir),
      secretSync: handle,
    });
    await server.start();
    base = boundAgentServerBase(server);
  }, 20000);

  afterAll(async () => {
    await server?.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/secret-sync-alive.test.ts' });
  });

  const auth = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

  it('GET /secrets/sync-status is ALIVE (200, not 503) and leaks no value', async () => {
    const res = await fetch(`${base}/secrets/sync-status`, { headers: auth });
    expect(res.status).toBe(200);
    const raw = await res.text();
    const body = JSON.parse(raw);
    expect(body.enabled).toBe(true);
    expect(body.localKeyPaths).toContain('telegram.token');
    expect(raw).not.toContain(SECRET);
  });

  it('POST /secrets/sync-now is ALIVE (200) and completes the real round-trip into the peer vault', async () => {
    expect(peerStore.read()).toEqual({});
    const res = await fetch(`${base}/secrets/sync-now`, { method: 'POST', headers: auth });
    expect(res.status).toBe(200);
    const raw = await res.text();
    const body = JSON.parse(raw);
    expect(body.ok).toBe(true);
    expect(body.pushed).toBe(1);
    expect(peerStore.get('telegram.token')).toBe(SECRET); // decrypted on the peer side
    expect(raw).not.toContain(SECRET); // never in the HTTP response
  });

  it('routes sit behind auth (401/403 without a Bearer token) — proves the real middleware stack', async () => {
    const res = await fetch(`${base}/secrets/sync-status`);
    expect([401, 403]).toContain(res.status);
  });

  it('a manual fill preserves the peer login and ordinary sync still rotates it', async () => {
    peerStore.set('telegram.token', 'newer');
    const res = await fetch(base + '/secrets/sync-now', { method: 'POST', headers: auth, body: '{"missingOnly":true}' });
    expect(res.status).toBe(200);
    expect(peerStore.get('telegram.token')).toBe('newer');
    expect((await fetch(base + '/secrets/sync-now', { method: 'POST', headers: auth })).status).toBe(200);
    expect(peerStore.get('telegram.token')).toBe(SECRET);
  });

  it('hands out a marked sign-in through the helper only with the owner\'s own recorded message, and once', async () => {
    const home = path.join(dir, 'home');
    fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
    fs.symlinkSync(path.resolve('dist'), path.join(home, 'dist'));
    fs.writeFileSync(path.join(home, '.instar', 'config.json'), JSON.stringify({ port: Number(new URL(base).port) }));
    new SecretStore({ stateDir: path.join(home, '.instar') }).write({ lamp_shop: 'invented-login' });
    const at = new Date().toISOString();
    for (const [messageId, telegramUserId] of [[340, 71], [341, 72]]) {
      fs.appendFileSync(path.join(dir, 'telegram-messages.jsonl'), JSON.stringify({ messageId, topicId: 12, text: 'Yes', fromUser: true, timestamp: at, telegramUserId, forwarded: false, provenance: 'user' }) + '\n');
      fs.appendFileSync(path.join(dir, 'asp-classifications.jsonl'), JSON.stringify({ ts: at, topicId: 12, messageId, classification: 'human', bodyHash: crypto.createHash('sha256').update('Yes').digest('hex') }) + '\n');
    }
    const script = (name: string, args: string[], bind = createConversationBindAuth(dir).mint('desk', [12])) => new Promise<{ status: number | null; value: string; err: string }>((done) => {
      const child = spawn(process.execPath, [path.resolve('src/templates/scripts', name), ...args], { cwd: home, stdio: ['ignore', 'pipe', 'pipe', 'pipe'], env: { ...process.env, VITEST: '1', INSTAR_AUTH_TOKEN: TOKEN, INSTAR_BIND_TOKEN: bind } });
      let value = '', err = '';
      child.stdio[3]!.on('data', d => { value += d; });
      child.stderr!.on('data', d => { err += d; });
      child.on('close', status => done({ status, value, err }));
    });
    const get = (message: string, bind?: string) => script('secret-get.mjs', ['lamp_shop', '--owner-message', `telegram:12/${message}`, '--purpose', 'Order the lamp', '--pipe-fd3'], bind);
    expect((await script('secret-set.mjs', ['--owner-only', 'lamp-shop', 'password', 'lamp_shop'])).status).toBe(0);
    expect(await script('secret-get.mjs', ['lamp_shop', '--pipe-fd3'])).toMatchObject({ status: 3, value: '' });
    expect(await get('341')).toMatchObject({ status: 3, value: '' });
    expect(await get('340', 'not-a-token')).toMatchObject({ status: 3, value: '' });
    expect(await get('340')).toEqual({ status: 0, value: 'invented-login', err: '' });
    expect(await get('340')).toMatchObject({ status: 3, value: '' });
    const record = fs.readFileSync(path.join(dir, 'state', 'owner-releases.jsonl'), 'utf-8');
    expect(record).toContain('"session":"desk"');
    expect(record).not.toContain('invented-login');
  }, 60_000);
});
