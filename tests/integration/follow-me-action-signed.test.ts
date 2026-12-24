/**
 * An account sign-in on another machine, driven from the owner's one dashboard, between two machines whose
 * API tokens differ: start, see the waiting link, send the code, read the completion, cancel. The asking
 * machine runs its real routes; the other machine opens its routes to its own token only and takes the
 * signed commands through a real MeshRpcDispatcher. The same steps without the signed connection are the
 * control: every one is refused.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { EnrollmentWizard } from '../../src/core/EnrollmentWizard.js';
import { PendingLoginStore } from '../../src/core/PendingLoginStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { postFollowMeAction } from '../../src/core/followMeAction.js';
import { fetchPeerSubscriptionViews } from '../../src/core/fetchPeerSubscriptionViews.js';
import { installPoolRouteGet } from '../../src/server/poolPeerFetch.js';

const ASKER = 'm_asker';
const PEER = 'm_peer';
const ASKER_TOKEN = 'asker-token-value';
const PEER_TOKEN = 'peer-token-value';
const PIN = '123456';
const LINK = 'https://claude.com/oauth';
const key = generateSigningKeyPair();
const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  installPoolRouteGet(null);
  while (cleanup.length) await cleanup.pop()!();
});

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fma-'));
  cleanup.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/follow-me-action-signed.test.ts' }));
  return dir;
}

async function listen(app: express.Express): Promise<string> {
  return new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => {
      cleanup.push(() => new Promise<void>((r) => { s.close(() => r()); s.closeAllConnections(); }));
      resolve(`http://127.0.0.1:${(s.address() as AddressInfo).port}`);
    });
  });
}

function signInContext(dir: string, token: string, machineId: string, holdsAccount = true) {
  const subscriptionPool = new SubscriptionPool({ stateDir: dir });
  if (holdsAccount) subscriptionPool.addFixture({ id: 'a1', nickname: 'main', provider: 'anthropic', framework: 'claude-code', configHome: '/x/a1', email: 'approved@x.com' });
  const enrollmentWizard = new EnrollmentWizard({
    store: new PendingLoginStore({ stateDir: dir }),
    driveLogin: async () => ({ verificationUrl: LINK, userCode: 'WXYZ-1234', ttlMs: 15 * 60_000 }),
    ensureReady: () => ({ patched: false, reason: 'ready' }),
  });
  let seq = 0;
  return {
    config: {
      authToken: token, stateDir: dir, host: '127.0.0.1', port: 0, projectDir: dir, projectName: 'echo',
      developmentAgent: true, dashboardPin: PIN, multiMachine: { accountFollowMe: {} },
    },
    startTime: new Date(),
    stateDir: dir,
    meshSelfId: machineId,
    subscriptionPool,
    enrollmentWizard,
    coordination: {
      store: { issue: (input: object) => ({ id: `mandate-${++seq}`, ...input }), list: () => [] },
      gate: { evaluate: () => ({ decision: 'allow', reason: 'mandate ok' }) },
    },
    accountFollowMePeerViews: async (): Promise<Awaited<ReturnType<typeof fetchPeerSubscriptionViews>>> => [],
  };
}

/** The other machine: its real start, waiting-link and completion routes; the code and cancel routes record what arrives. */
async function peerMachine(gateOpen: boolean, askersList?: 'signed' | 'token') {
  const hits: string[] = [];
  let url = '';
  const seen = new Set<string>();
  const dispatcher = new MeshRpcDispatcher({
    verify: {
      selfMachineId: PEER,
      verify: (c, s, sender) => sender === ASKER && verify(c, s, key.publicKey),
      isRegisteredPeer: (s) => s === ASKER,
      seenNonce: (s, n) => seen.has(`${s}:${n}`),
      now: () => Date.now(),
    },
    rbac: { routerHolder: () => PEER, ownerOf: () => null, placementTargetOf: () => null, authorizeMandateDeliver: () => gateOpen },
    recordNonce: (s, n) => seen.add(`${s}:${n}`),
    handlers: {
      'pool-route-get': (c) => createPoolRouteGetHandler({ baseUrl: url, token: PEER_TOKEN, clean: (t) => t })((c as { path?: unknown }).path),
      'follow-me-action': (c) => postFollowMeAction({ baseUrl: url, token: PEER_TOKEN, timeoutMs: 10_000 }, c),
    },
  });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.path === '/mesh/rpc') { next(); return; }
    const own = req.headers.authorization === `Bearer ${PEER_TOKEN}`;
    hits.push(`${own ? 'own' : 'foreign'} ${req.method} ${req.originalUrl} ${JSON.stringify(req.body ?? {})}`);
    if (!own) { res.status(403).json({ error: 'Invalid auth token' }); return; }
    next();
  });
  app.post('/subscription-pool/follow-me/enroll/:id/submit-code', (_req, res) => { res.status(409).json({ error: 'wrong account' }); });
  app.post('/subscription-pool/follow-me/enroll/:id/cancel', (_req, res) => { res.json({ ok: true, cancelled: true }); });
  const context = signInContext(tempDir(), PEER_TOKEN, PEER, !askersList);
  // A machine that does not hold the account learns its email from the machine that does.
  if (askersList) {
    const pool = { accounts: [{ id: 'a1', email: 'approved@x.com', provider: 'anthropic', framework: 'claude-code' }] };
    context.accountFollowMePeerViews = () => fetchPeerSubscriptionViews({
      peers: () => [{ machineId: ASKER, nickname: 'Studio', url: 'http://asker.invalid' }],
      fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }),
      authToken: PEER_TOKEN,
      signed: askersList === 'signed' ? async () => ({ ok: true, status: 200, result: { ok: true, pool } }) : null,
    });
  }
  app.use(createRoutes({ ...context, meshRpcDispatcher: dispatcher } as never));
  url = await listen(app);
  return { url, hits };
}

/** The asking machine: its real routes, with one peer and, if asked, the signed connection. */
async function askingMachine(peerUrl: string, signedMesh: boolean) {
  let nonce = 0;
  const client = new MeshRpcClient({ selfMachineId: ASKER, sign: (c) => sign(c, key.privateKey), nonce: () => `n${++nonce}`, now: () => Date.now() });
  const send = (machineId: string, command: Parameters<MeshRpcClient['send']>[1], timeoutMs: number) => client.send({ machineId, url: peerUrl }, command, 0, { timeoutMs });
  if (signedMesh) installPoolRouteGet((machineId, p, timeoutMs) => send(machineId, { type: 'pool-route-get', path: p }, timeoutMs));
  const app = express();
  app.use(express.json());
  app.use(createRoutes({
    ...signInContext(tempDir(), ASKER_TOKEN, ASKER),
    resolvePeerUrls: () => [{ machineId: PEER, url: peerUrl, kind: 'lan' }],
    meshSignedRead: signedMesh ? send : null,
    packageMandateForDelivery: (mandate: unknown) => ({ mandate }),
    deliverMandateToMachine: async () => ({ ok: true }),
  } as never));
  const url = await listen(app);
  return async (method: 'GET' | 'POST', p: string, body?: object) => {
    const r = await fetch(url + p, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: await r.json() };
  };
}

const ROOT = '/subscription-pool/follow-me';
const ENROLL = `${ROOT}/enroll`;
const startCell = { accountId: 'a1', machineId: PEER, pin: PIN };

describe('an account sign-in on another machine with its own token', () => {
  it('start, waiting link, code, completion and cancel all reach it signed, with no token sent', async () => {
    const peer = await peerMachine(true);
    const ask = await askingMachine(peer.url, true);

    const started = await ask('POST', '/subscription-pool/matrix/start-cell', startCell);
    expect(started).toMatchObject({ status: 201, body: { verificationUrl: LINK, loginId: 'a1', machineId: PEER, expectedEmail: 'approved@x.com' } });

    const waiting = await ask('GET', '/subscription-pool/pending-logins?scope=pool');
    expect(waiting.body.pool.failed).toEqual([]);
    expect(waiting.body.logins).toEqual([expect.objectContaining({ id: 'a1', machineId: PEER, remote: true, verificationUrl: LINK })]);

    // The other machine's own answer comes back, its status included.
    const code = await ask('POST', `${ROOT}/submit-code`, { machineId: PEER, id: 'a1', code: 'one-time-code' });
    expect(code).toEqual({ status: 409, body: { error: 'wrong account' } });

    const completion = await ask('GET', `${ROOT}/completion?machineId=${PEER}&id=a1`);
    expect(completion.status).toBe(200);
    expect(completion.body.enabled).toBe(true);

    const cancelled = await ask('POST', `${ROOT}/cancel`, { machineId: PEER, id: 'a1' });
    expect(cancelled).toEqual({ status: 200, body: { ok: true, cancelled: true } });

    expect(peer.hits).toEqual([
      `own POST ${ENROLL}/start {"mandateId":"mandate-1","accountId":"a1"}`,
      'own GET /subscription-pool/pending-logins {}',
      `own POST ${ENROLL}/a1/submit-code {"code":"one-time-code"}`,
      `own GET ${ENROLL}/a1/completion {}`,
      `own POST ${ENROLL}/a1/cancel {}`,
    ]);
  });

  it('starts for an account the other machine does not hold: it reads this machine\'s list signed', async () => {
    const started = await (await askingMachine((await peerMachine(true, 'signed')).url, true))('POST', '/subscription-pool/matrix/start-cell', startCell);
    expect(started).toMatchObject({ status: 201, body: { verificationUrl: LINK, expectedEmail: 'approved@x.com' } });
    // CONTROL: the same read with a token is refused, so the account stays unknown there and nothing starts.
    const refused = await (await askingMachine((await peerMachine(true, 'token')).url, true))('POST', '/subscription-pool/matrix/start-cell', startCell);
    expect(refused).toMatchObject({ status: 502, body: { error: 'This subscription account is no longer registered.' } });
  });

  it('CONTROL: without the signed connection the other machine refuses every one of them', async () => {
    const peer = await peerMachine(true);
    const ask = await askingMachine(peer.url, false);
    expect((await ask('POST', '/subscription-pool/matrix/start-cell', startCell)).status).toBe(502);
    expect((await ask('GET', '/subscription-pool/pending-logins?scope=pool')).body.pool.failed).toEqual([{ machineId: PEER, error: 'HTTP 403' }]);
    expect((await ask('POST', `${ROOT}/submit-code`, { machineId: PEER, id: 'a1', code: 'c' })).status).toBe(403);
    expect((await ask('GET', `${ROOT}/completion?machineId=${PEER}&id=a1`)).status).toBe(403);
    expect((await ask('POST', `${ROOT}/cancel`, { machineId: PEER, id: 'a1' })).status).toBe(403);
    expect(peer.hits).toHaveLength(5);
    expect(peer.hits.every((h) => h.startsWith('foreign '))).toBe(true);
  });

  it('a closed gate on the other machine is an honest 502; the step is not tried with the token', async () => {
    const peer = await peerMachine(false);
    const ask = await askingMachine(peer.url, true);
    const r = await ask('POST', `${ROOT}/submit-code`, { machineId: PEER, id: 'a1', code: 'c' });
    expect(r.status).toBe(502);
    expect(r.body.error).toMatch(/did not take this step/);
    expect(peer.hits).toEqual([]);
  });
});
