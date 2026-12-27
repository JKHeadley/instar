/**
 * Open correction cases of a machine with another API token: the pool list, one case, and the claim of the
 * repair job. Two real HTTP servers, a real MeshRpcDispatcher and MeshRpcClient.
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { installPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { CorrectionLedger } from '../../src/monitoring/CorrectionLedger.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcDispatcher, type MeshCommand } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { createCorrectionWriteHandler } from '../../src/core/correctionWrite.js';

const TOKEN = { reader: 'reader-token-value', origin: 'origin-token-value' };
const keys = { reader: generateSigningKeyPair(), origin: generateSigningKeyPair() };
const LIST = '/corrections?scope=pool&severity=failure-callout&unresolved=true&investigable=true&reservations=true&limit=1000';
const roots: string[] = [], ledgers: CorrectionLedger[] = [], servers: Server[] = [];
let nonce = 0;

function machine(id: 'reader' | 'origin') {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'corr-signed-'))); roots.push(root);
  const ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: id }); ledgers.push(ledger);
  const ctx = {
    config: { projectName: 'corr-signed', projectDir: root, stateDir: root, port: 0, authToken: TOKEN[id],
      monitoring: { failureCallouts: { enabled: true }, correctionLearning: { enabled: false } }, sessions: {}, scheduler: {} },
    meshSelfId: id, correctionLedger: ledger,
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null },
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null, publisher: null,
    viewer: null, tunnel: null, evolution: null, watchdog: null, triageNurse: null, topicMemory: null,
    feedbackAnomalyDetector: null, discoveryEvaluator: null, startTime: new Date(),
  } as unknown as RouteContext;
  const hits: string[] = [];
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { if (req.path !== '/mesh/rpc') hits.push(`${req.method} ${req.path} ${req.headers.authorization}`); next(); });
  app.use((req, res, next) => (req.path === '/mesh/rpc' ? next() : authMiddleware(TOKEN[id])(req, res, next)));
  return { ctx, app, ledger, hits, mount: () => app.use(createRoutes(ctx)) };
}
async function listen(app: express.Express) {
  const server = app.listen(0, '127.0.0.1'); servers.push(server);
  await new Promise<void>(resolve => server.once('listening', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** A reader and an origin with their own tokens; `writes: false` is an origin that does not know the command yet. */
async function pair(opts: { writes?: boolean; peerUrl?: string } = {}) {
  const origin = machine('origin'), reader = machine('reader');
  let self = '';
  const clean = (t: string) => t;
  const seen = new Set<string>();
  origin.ctx.meshRpcDispatcher = new MeshRpcDispatcher({
    verify: { selfMachineId: 'origin', verify: (c, s, sender) => sender === 'reader' && verify(c, s, keys.reader.publicKey),
      isRegisteredPeer: s => s === 'reader', seenNonce: (s, n) => seen.has(`${s}:${n}`), now: () => Date.now() },
    rbac: { routerHolder: () => 'origin', ownerOf: () => null, placementTargetOf: () => null },
    recordNonce: (s, n) => seen.add(`${s}:${n}`),
    handlers: {
      'pool-route-get': (c: MeshCommand) => createPoolRouteGetHandler({ baseUrl: self, token: TOKEN.origin, clean })((c as { path?: unknown }).path),
      ...(opts.writes === false ? {} : { 'correction-write': (c: MeshCommand) => createCorrectionWriteHandler({ baseUrl: self, token: TOKEN.origin, agentId: 'corr-signed', clean })(c) }),
    },
  });
  origin.mount(); self = await listen(origin.app);
  const client = new MeshRpcClient({ selfMachineId: 'reader', sign: c => sign(c, keys.reader.privateKey), nonce: () => `n${++nonce}`, now: () => Date.now() });
  reader.ctx.meshSignedRead = (machineId, command, timeoutMs) => client.send({ machineId, url: self }, command, 0, { timeoutMs });
  installPoolRouteGet((machineId, p, timeoutMs) => reader.ctx.meshSignedRead!(machineId, { type: 'pool-route-get', path: p }, timeoutMs));
  reader.ctx.resolvePeerUrls = () => [{ machineId: 'origin', url: opts.peerUrl ?? self, kind: 'last-known-url' }];
  reader.mount();
  const open = origin.ledger.record({ kind: 'infra-gap', severity: 'failure-callout', learning: 'Agent owns setup', scrubbedSummary: 'setup', deterministicWeight: 3,
    failureContext: { turns: [{ text: 'handed back', fromUser: false, at: 1 }], instructions: [], decisions: [], sourceRefs: ['message:2'], missing: [] } })!;
  const as = { Authorization: `Bearer ${TOKEN.reader}` };
  const write = (method: 'post' | 'patch', action: string, body: object) =>
    request(reader.app)[method](`/corrections/${open.id}/${action}?machineId=origin`).set(as).set('X-Instar-Request', '1').send(body);
  return { origin, reader, open, as, write };
}

afterEach(async () => {
  installPoolRouteGet(null);
  for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
  for (const ledger of ledgers.splice(0)) ledger.close();
  for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'corrections-signed-pool' });
});

describe('open correction cases of a machine with another token', () => {
  it('are listed, read, claimed, begun, checked and updated, and the reader token never travels', async () => {
    const { origin, reader, open, as, write } = await pair();
    const queue = await request(reader.app).get(LIST).set(as);
    expect(queue.body.pool.failed).toEqual([]);
    expect(queue.body.records.map((r: { id: string; machineId: string }) => [r.id, r.machineId])).toEqual([[open.id, 'origin']]);
    const detail = await request(reader.app).get(`/corrections/${open.id}?machineId=origin`).set(as);
    expect(detail.status).toBe(200); expect(detail.body.id).toBe(open.id);
    // The other machine cannot check who is reading here: no words and no message numbers, whatever is sent along.
    for (const m of [origin, reader]) m.ctx.verifyDashboardOperatorSession = () => true;
    const asOwner = await request(reader.app).get(`/corrections/${open.id}?machineId=origin`).set(as).set('X-Instar-Operator-Session', 'unlocked');
    expect(asOwner.status).toBe(200); expect(asOwner.body.said).toBeUndefined();
    expect((await request(reader.app).get(`/corrections/${open.id}/failure-episodes?machineId=origin&limit=1`).set(as)).body.episodes).toHaveLength(1);
    const reserved = await write('post', 'failure-investigation/claim', { reserve: true });
    expect(reserved.status).toBe(200); expect(reserved.body.admitted).toBe(true);
    expect((await write('post', 'failure-investigation/check', { token: reserved.body.token })).body).toEqual({ valid: true });
    const begun = await write('post', 'failure-investigation/claim', { begin: reserved.body.token });
    expect(begun.status).toBe(200); expect(begun.body.admission.attempts).toBe(1);
    // The origin's own rules still answer: a second claim and an old version are conflicts there.
    expect((await write('post', 'failure-investigation/claim', { reserve: true })).status).toBe(409);
    expect((await write('patch', 'failure-case', { version: 0, context: open.failureCase!.context })).status).toBe(409);
    expect(reader.ledger.get(open.id)).toBeNull();
    expect(origin.hits.length).toBeGreaterThan(0);
    expect(origin.hits.filter(h => h.includes(TOKEN.reader))).toEqual([]);
  });

  it('are read where the address may not carry a token, because none is sent', async () => {
    const { reader, open, as } = await pair({ peerUrl: 'http://example.com' });
    const queue = await request(reader.app).get(LIST).set(as);
    expect(queue.body.pool.failed).toEqual([]); expect(queue.body.records[0].id).toBe(open.id);
  });

  it('are reported as refused where only a token could ask and the address may not carry one', async () => {
    const { reader, open, as } = await pair({ peerUrl: 'http://example.com' });
    installPoolRouteGet(null); reader.ctx.meshSignedRead = undefined;
    const queue = await request(reader.app).get(LIST).set(as);
    expect(queue.body.pool.failed).toEqual([{ machineId: 'origin', error: 'url-rejected', state: 'unknown' }]);
    const detail = await request(reader.app).get(`/corrections/${open.id}?machineId=origin`).set(as);
    expect([detail.status, detail.body]).toEqual([503, { error: 'url-rejected', machineId: 'origin', state: 'unknown' }]);
  });

  it('count as not claimed when that machine does not know the command yet, and no token is sent instead', async () => {
    const { origin, open, write } = await pair({ writes: false });
    const claim = await write('post', 'failure-investigation/claim', { reserve: true });
    expect(claim.status).toBe(502); expect(claim.body.rereadBeforeRetry).toBe(true);
    expect(origin.hits).toEqual([]);
    expect(origin.ledger.claimFailureInvestigation(open.id, Date.now(), 'reserve').admitted).toBe(true);
  });

  it('pass a list filter with an empty or a typed value on', async () => {
    const { reader, as } = await pair();
    const queue = await request(reader.app).get('/corrections?scope=pool&kind=&status=open&before=2030-01-01T00:00:00%2B01:00').set(as);
    expect(queue.body.pool.failed).toEqual([]);
  });
});

describe('correction-write on the answering machine', () => {
  it('refuses anything but the four writes on one case, before any call', async () => {
    const calls: string[] = [];
    const handle = createCorrectionWriteHandler({ baseUrl: 'http://127.0.0.1:1', token: 't', agentId: 'a', clean: t => t,
      fetchImpl: (async (url: string) => { calls.push(url); return new Response('{}'); }) as unknown as typeof fetch });
    for (const raw of [null, {}, { action: 'delete', id: 'CORR-a-1', body: {} }, { action: 'constructor', id: 'CORR-a-1', body: {} },
      { action: 'claim', id: '../jobs', body: {} }, { action: 'claim', id: 'CORR-a/../../jobs', body: {} }, { action: 'claim', id: 'CORR-a-1', body: 'x' }]) {
      expect(await handle(raw)).toEqual({ ok: false, reason: 'not-a-correction-write' });
    }
    expect(calls).toEqual([]);
    expect(await handle({ action: 'claim', id: 'CORR-a-1', body: {} })).toEqual({ ok: true, status: 200, body: '{}' });
    expect(calls).toEqual(['http://127.0.0.1:1/corrections/CORR-a-1/failure-investigation/claim']);
  });
});
