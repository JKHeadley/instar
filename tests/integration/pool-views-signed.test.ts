/**
 * The pool views of decision quality, decision records, agent pairings, stand-downs and the claim audit, between two machines whose
 * API tokens differ. The asking machine runs its real routes with ?scope=pool; the other machine opens
 * its routes to its own token only and answers signed reads through a real MeshRpcDispatcher.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { installPoolRouteGet, signedPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';

const ASKER = 'm_asker';
const PEER = 'm_peer';
const ASKER_TOKEN = 'asker-token-value';
const PEER_TOKEN = 'peer-token-value';
const key = generateSigningKeyPair();
const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  installPoolRouteGet(null);
  while (cleanup.length) await cleanup.pop()!();
});

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvs-'));
  cleanup.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-views-signed.test.ts' }));
  return dir;
}

/** The other machine: 403 for any token but its own; /mesh/rpc is signed instead. `hits` = route reads and the token used. */
async function peerMachine(standDownOff = false) {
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
    rbac: { routerHolder: () => PEER, ownerOf: () => null, placementTargetOf: () => null },
    recordNonce: (s, n) => seen.add(`${s}:${n}`),
    handlers: {
      'pool-route-get': (c) => createPoolRouteGetHandler({ baseUrl: url, token: PEER_TOKEN, clean: (t) => t })((c as { path?: unknown }).path),
    },
  });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.path === '/mesh/rpc') { next(); return; }
    const own = req.headers.authorization === `Bearer ${PEER_TOKEN}`;
    hits.push(`${own ? 'own' : 'foreign'} ${req.originalUrl}`);
    if (!own) { res.status(403).json({ error: 'Invalid auth token' }); return; }
    next();
  });
  app.get('/decision-quality', (_req, res) => { res.json({ points: [{ decisionPoint: 'peer-point', decisions: 7, contextFull: 'never crosses' }] }); });
  app.get('/judgment-provenance', (_req, res) => { res.json({ rows: [{ id: 'row-1', contextFull: 'never crosses' }] }); });
  app.get('/threadline/pairing', (_req, res) => { res.json({ pairings: [{ peerFp: 'fp-1', peerName: 'friend', state: 'mutual-verified' }] }); });
  app.get('/standdown', (_req, res) => {
    if (standDownOff) { res.status(503).json({ error: 'duplicate-session stand-down is not enabled on this agent' }); return; }
    res.json({ entries: [{ sessionName: 'peer-session', topicId: 7, state: 'quiescing' }], liveTopics: [7] });
  });
  app.get('/completion-claim/audit', (_req, res) => { res.json({ records: [{ day: '2026-12-24', claimShapeId: 'shape-1', count: 3, message: 'never crosses' }] }); });
  const dir = tempDir();
  app.use(createRoutes({ config: { authToken: PEER_TOKEN, stateDir: dir, port: 0, projectDir: dir }, stateDir: dir, meshRpcDispatcher: dispatcher, meshSelfId: PEER } as never));
  await new Promise<void>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => {
      url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
      cleanup.push(() => new Promise<void>((r) => { s.close(() => r()); s.closeAllConnections(); }));
      resolve();
    });
  });
  return { url, hits };
}

/** The asking machine: its real routes, with one peer. */
function askingMachine(peerUrl: string, signedMesh: boolean) {
  if (signedMesh) {
    let nonce = 0;
    const client = new MeshRpcClient({ selfMachineId: ASKER, sign: (c) => sign(c, key.privateKey), nonce: () => `n${++nonce}`, now: () => Date.now() });
    installPoolRouteGet((machineId, p, timeoutMs) => client.send({ machineId, url: peerUrl }, { type: 'pool-route-get', path: p }, 0, { timeoutMs }));
  }
  const dir = tempDir();
  const ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
  cleanup.push(() => ledger.close());
  const app = express();
  app.use(express.json());
  app.use(createRoutes({
    config: { authToken: ASKER_TOKEN, stateDir: dir, port: 0, projectDir: dir, projectName: 'test', developmentAgent: true, threadline: { verifiedPairing: { enabled: true } } },
    stateDir: dir,
    meshSelfId: ASKER,
    resolvePeerUrls: () => [{ machineId: PEER, url: peerUrl, kind: 'lan' }],
    featureMetricsLedger: ledger,
    judgmentProvenance: { readRedacted: async () => [], status: () => ({}) },
    standDownRegistry: { list: () => [], latches: () => [], config: {}, degradedBoot: { degraded: false } },
    completionClaimVerifier: { readPoolPage: () => ({ records: [] }) },
    unifiedTrust: { trustManager: { listProfiles: () => [] } },
    sessionManager: { listRunningSessions: () => [] },
  } as never));
  return async (p: string) => (await request(app).get(p).set('Authorization', `Bearer ${ASKER_TOKEN}`)).body;
}

const VIEWS = [
  { ask: '/decision-quality?scope=pool&sinceHours=0.5', sent: '/decision-quality?sinceHours=0.5', rows: 'remotePoints', row: { decisionPoint: 'peer-point', decisions: 7 } },
  { ask: '/judgment-provenance?scope=pool&limit=5&sinceHours=24', sent: '/judgment-provenance?limit=5&sinceHours=24', rows: 'rows', row: { id: 'row-1' } },
  { ask: '/threadline/pairing?scope=pool', sent: '/threadline/pairing', rows: 'pairings', row: { peerFp: 'fp-1', state: 'mutual-verified' } },
  { ask: '/standdown?scope=pool', sent: '/standdown', rows: 'entries', row: { sessionName: 'peer-session', topicId: 7 } },
  { ask: '/completion-claim/audit?scope=pool&limit=50', sent: '/completion-claim/audit?limit=50&projection=pool', rows: 'records', row: { claimShapeId: 'shape-1', count: 3 } },
];

describe('pool views between machines with different tokens', () => {
  it.each(VIEWS)('$ask shows the other machine, read signed, with no token sent', async (v) => {
    const peer = await peerMachine();
    const body = await askingMachine(peer.url, true)(v.ask);
    expect(body.pool.failed).toEqual([]);
    expect(body[v.rows]).toEqual([expect.objectContaining({ ...v.row, machineId: PEER })]);
    expect(JSON.stringify(body)).not.toContain('never crosses');
    // One read, by the other machine itself with its own token; the asking machine's token never arrived.
    expect(peer.hits).toEqual([`own ${v.sent}`]);
  });

  it.each(VIEWS)('CONTROL: $ask without the signed mesh is refused by the other machine', async (v) => {
    const peer = await peerMachine();
    const body = await askingMachine(peer.url, false)(v.ask);
    expect(body.pool.failed).toEqual([{ machineId: PEER, error: 'HTTP 403' }]);
    expect(peer.hits).toEqual([`foreign ${v.sent}`]);
  });

  it('a machine with stand-down switched off still answers 503 signed, which the muzzle check reads as "off there"', async () => {
    const peer = await peerMachine(true);
    askingMachine(peer.url, true);
    expect((await signedPoolRouteGet(PEER, '/standdown'))?.status).toBe(503);
    expect(peer.hits).toEqual(['own /standdown']);
  });

  it('the muzzle check in server.ts reads the other machine signed, before any read with its own token', () => {
    const source = fs.readFileSync(new URL('../../src/commands/server.ts', import.meta.url), 'utf8');
    const check = source.slice(source.indexOf('everyLiveCopyMuzzled: async'), source.indexOf('claimStandDownNotice:'));
    expect(check).toContain("(await signedPoolRouteGet(p.machineId, '/standdown', signal)) ?? await fetch(");
  });
});
