/**
 * The pool views that only show something (decisions, pairings, stand-downs, ended sessions and more), between two machines whose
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
import { installPoolRouteGet, poolPeerFetch, signedPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';
import { UsageLedger } from '../../src/monitoring/UsageLedger.js';
import { UsagePoolPuller } from '../../src/monitoring/UsagePoolPuller.js';
import { peerAuthRefusals } from '../../src/core/peerAuthRefusals.js';
import { PeerFanout } from '../../src/core/attribution/peerFanout.js';
import { poolFanOut } from '../../src/server/poolFanOut.js';
import { buildPeerLedgerReader, buildPeerOrderReader } from '../../src/orders/orderWiring.js';

const ASKER = 'm_asker';
const PEER = 'm_peer';
const ASKER_TOKEN = 'asker-token-value';
const PEER_TOKEN = 'peer-token-value';
const key = generateSigningKeyPair();
const cleanup: Array<() => void | Promise<void>> = [];
let peerUsage: UsageLedger | null = null;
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
async function peerMachine(standDownOff = false, dir = tempDir()) {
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
      'pool-route-get': (c, sender) => createPoolRouteGetHandler({ baseUrl: url, token: PEER_TOKEN, clean: (t) => t })((c as { path?: unknown }).path, sender),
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
  app.get('/attribution/trace', (_req, res) => { res.json({ rows: [] }); });
  app.get('/orders', (req, res) => { res.json(typeof req.query.after === 'string' ? { schemaVersion: 1, orders: [], more: false } : {}); });
  app.get('/follow-through/sent', (_req, res) => { res.json({ schemaVersion: 1, rows: [{ key: 'seen-on-peer' }] }); });
  app.get('/quota-pacing', (_req, res) => { res.json({ logins: [] }); });
  app.get('/passkeys/pool-state', (req, res) => { res.json({ asker: req.headers['x-instar-machine-id'] ?? null }); });
  app.get('/usage/rollup', (req, res) => { res.json(peerUsage!.exportPage(Number(req.query.after))); });
  for (const v of SHOW_ONLY) app.get(v.sent.split('?')[0], (_req, res) => { res.json(v.body); });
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
function askingMachine(peerUrl: string, signedMesh: boolean, listedUrl = peerUrl, dir = tempDir()) {
  if (signedMesh) {
    let nonce = 0;
    const client = new MeshRpcClient({ selfMachineId: ASKER, sign: (c) => sign(c, key.privateKey), nonce: () => `n${++nonce}`, now: () => Date.now() });
    installPoolRouteGet((machineId, p, timeoutMs) => client.send({ machineId, url: peerUrl }, { type: 'pool-route-get', path: p }, 0, { timeoutMs }));
  }
  const ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
  cleanup.push(() => ledger.close());
  const app = express();
  app.use(express.json());
  app.use(createRoutes({
    config: { authToken: ASKER_TOKEN, stateDir: dir, port: 0, projectDir: dir, projectName: 'test', developmentAgent: true, threadline: { verifiedPairing: { enabled: true } } },
    stateDir: dir,
    meshSelfId: ASKER,
    resolvePeerUrls: () => [{ machineId: PEER, url: listedUrl, kind: 'lan' }],
    featureMetricsLedger: ledger,
    judgmentProvenance: { readRedacted: async () => [], status: () => ({}) },
    standDownRegistry: { list: () => [], latches: () => [], config: {}, degradedBoot: { degraded: false } },
    completionClaimVerifier: { readPoolPage: () => ({ records: [] }) },
    unifiedTrust: { trustManager: { listProfiles: () => [] } },
    sessionManager: { listRunningSessions: () => [] },
    sessionReaper: { snapshot: () => ({ sessions: [] }) },
    reapLog: { read: () => [], readPage: () => ({ entries: [], truncated: false }) },
    agentIdentity: { selfMachineId: ASKER, audit: { read: () => [] }, adoptionStatus: () => ({}), notProvisioned: () => false, resolvePeerUrls: () => [{ machineId: PEER, url: listedUrl }] },
    evolution: { getRetentionReport: () => ({}) },
  } as never));
  return async (p: string) => (await request(app).get(p).set('Authorization', `Bearer ${ASKER_TOKEN}`)).body;
}

const ENTRY_PAGE = { entries: [{ ts: '2026-12-24T07:00:00.000Z', session: 'seen-on-peer' }], page: { returned: 1, truncated: false } };
const DELIVERY = { peerFp: 'seen-on-peer', stale: false };
/** Views that only show something: what is asked here, what the other machine is sent, and its answer. */
const SHOW_ONLY = [
  { ask: '/sessions/reaper?scope=pool', sent: '/sessions/reaper', body: { enabled: true, dryRun: false, autoDisabled: false, lastTickAt: 1, pressure: { tier: 'normal' }, activeThresholdMinutes: null, reapsLastHour: 0, sessions: [{ name: 'seen-on-peer', sessionId: 's1', verdict: 'keep', keptBy: 'active', confidence: 'high', consecutive: 0, idleMs: 0, reapPending: false }] } },
  { ask: '/sessions/reap-log?scope=pool&limit=5', sent: '/sessions/reap-log?limit=5&includePage=1', body: ENTRY_PAGE },
  { ask: '/sessions/reaper/audit?scope=pool&limit=5', sent: '/sessions/reaper/audit?limit=5&includePage=1', body: ENTRY_PAGE },
  { ask: '/subscription-pool/internal-login?scope=pool', sent: '/subscription-pool/internal-login', body: { enabled: true, namedAccountId: 'seen-on-peer' } },
  { ask: '/agent-identity/audit?scope=pool&limit=5&since=2026-12-01T00:00:00.000Z', sent: '/agent-identity/audit?limit=5&since=2026-12-01T00%3A00%3A00.000Z', body: { rows: [{ ts: '2026-12-24T07:00:00.000Z', event: 'seen-on-peer' }] } },
  { ask: '/machine-maintenance?scope=pool', sent: '/machine-maintenance', body: { mode: 'seen-on-peer' } },
  { ask: '/machine-maintenance/lock-state?scope=pool', sent: '/machine-maintenance/lock-state', body: { verdict: 'seen-on-peer' } },
  { ask: '/threadline/peers/health?scope=pool&staleAfterMs=60000', sent: '/threadline/peers/health?staleAfterMs=60000', body: { peers: [DELIVERY], count: 1 } },
  { ask: '/threadline/peers/0a1b2c/health?scope=pool', sent: '/threadline/peers/0a1b2c/health', body: DELIVERY },
  { ask: '/a2a/inbound-ids?scope=pool&id=msg-1', sent: '/a2a/inbound-ids?id=msg-1', body: { rows: [{ id: 'msg-1', disposition: 'seen-on-peer' }] } },
  { ask: '/projects/roster-inventory/history?scope=pool', sent: '/projects/roster-inventory/history?scope=local', body: { authority: 'none', scope: 'local', machines: [{ machineId: PEER, note: 'seen-on-peer' }] } },
  { ask: '/evolution/retention', sent: '/evolution/retention?scope=local', body: { machineId: PEER, stores: { archive: 'seen-on-peer' } } },
];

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

  it('the orders of another machine and what it already reminded of are read signed, with no token sent', async () => {
    const peer = await peerMachine();
    askingMachine(peer.url, true);
    const deps = {
      peers: () => [{ machineId: PEER, url: peer.url }],
      fetchPeer: (p: { machineId: string; url: string }, route: string) => poolPeerFetch(undefined, { ...p, kind: 'lan' }, route, { headers: { Authorization: `Bearer ${ASKER_TOKEN}` } }),
    };
    expect(await buildPeerOrderReader(deps)({})).toEqual({ copies: [], unreadable: [] });
    expect(await buildPeerOrderReader(deps)({ ref: 'PR 12' })).toEqual({ copies: [], unreadable: [] });
    expect(await buildPeerLedgerReader(deps)()).toEqual([{ key: 'seen-on-peer' }]);
    expect(peer.hits).toEqual(['own /orders?scope=local&after=', 'own /orders?scope=local&after=&ref=PR%2012', 'own /follow-through/sent?scope=local']);
  });

  it.each(SHOW_ONLY)('$ask shows the other machine, read signed, with no token sent', async (v) => {
    const peer = await peerMachine();
    const body = await askingMachine(peer.url, true)(v.ask);
    expect(peer.hits).toEqual([`own ${v.sent}`]);
    expect(JSON.stringify(body)).toContain('seen-on-peer');
  });

  it.each(SHOW_ONLY)('CONTROL: $ask without the signed mesh is refused by the other machine', async (v) => {
    const peer = await peerMachine();
    const body = await askingMachine(peer.url, false)(v.ask);
    expect(peer.hits).toEqual([`foreign ${v.sent}`]);
    expect(JSON.stringify(body)).not.toContain('seen-on-peer');
  });

  it.each(VIEWS)('$ask lists a machine whose address may not receive a token, and sends it none', async (v) => {
    const peer = await peerMachine();
    const refused = 'http://not-allowed.example:4042';
    const body = await askingMachine(peer.url, true, refused)(v.ask);
    expect(body.pool.failed).toEqual([]);
    expect(body[v.rows]).toEqual([expect.objectContaining({ ...v.row, machineId: PEER })]);
    expect(peer.hits).toEqual([`own ${v.sent}`]);
  });

  it.each(SHOW_ONLY)('$ask reads a machine whose address may not receive a token, and sends it none', async (v) => {
    const peer = await peerMachine();
    const refused = 'http://not-allowed.example:4042';
    expect(JSON.stringify(await askingMachine(peer.url, true, refused)(v.ask))).toContain('seen-on-peer');
    expect(peer.hits).toEqual([`own ${v.sent}`]);
  });

  it.each([
    ['without the signed read', { ok: false, status: 403, reason: 'claim-unauthorized' }],
    ['without this path', { ok: true, status: 200, result: { ok: false, reason: 'path-not-allowed' } }],
  ])('an older machine %s is shown as unauthorized, not as unreachable', async (_name, answer) => {
    const ask = askingMachine('http://127.0.0.1:9', false);
    installPoolRouteGet(async () => answer);
    expect((await ask('/sessions/reap-log?scope=pool')).pool.failed).toEqual([{ machineId: PEER, error: 'unauthorized' }]);
    expect((await ask('/subscription-pool/internal-login?scope=pool')).unknown).toEqual([{ machineId: PEER, reason: 'unauthorized' }]);
    expect((await ask('/agent-identity/audit?scope=pool')).pool.failed).toEqual([{ machineId: PEER, reason: 'unauthorized' }]);
    expect((await ask('/machine-maintenance?scope=pool')).pool.failed).toContainEqual(expect.objectContaining({ machineId: PEER, reason: 'unauthorized' }));
  });

  it('a machine with stand-down switched off still answers 503 signed, which the muzzle check reads as "off there"', async () => {
    const peer = await peerMachine(true);
    askingMachine(peer.url, true);
    expect((await signedPoolRouteGet(PEER, '/standdown'))?.status).toBe(503);
    expect(peer.hits).toEqual(['own /standdown']);
  });

  it('the usage pull reads the other machine signed: its numbers arrive and nobody reports broken credentials', async () => {
    const usage = (machineId: string) => {
      const l = new UsageLedger({ dbPath: ':memory:', machineId, agentId: 'echo', agentHomes: ['/nonexistent-home'] });
      cleanup.push(() => l.close());
      return l;
    };
    peerUsage = usage(PEER);
    peerUsage.enqueueInvocation({ feature: 'ToneGate', framework: 'claude-code', model: 'm', startedAt: Date.now() - 1000, endedAt: Date.now(), outcome: 'ok', jobSlug: null, runId: null, usage: { input: 42, cacheRead: 0, cacheWrite: 0, output: 0 } });
    peerUsage.flushInvocations();
    const peer = await peerMachine();
    const holder = usage(ASKER);
    // As AgentServer builds it: the pull goes through poolPeerFetch with this machine's own token.
    const pull = async () => {
      const puller = new UsagePoolPuller({
        ledger: holder, peers: () => [{ machineId: PEER }], isHolder: () => true,
        fetchPeer: async (machineId, route) => {
          const r = await poolPeerFetch(undefined, { machineId, url: peer.url, kind: 'lan' }, route, { headers: { Authorization: `Bearer ${ASKER_TOKEN}` } });
          if (r.status !== 200) throw new Error(`the machine answered HTTP ${r.status}`);
          return r.json();
        },
      });
      await puller.pullPeer(PEER);
      return puller.peerStatus()[0];
    };
    askingMachine(peer.url, false);
    expect(await pull()).toMatchObject({ lastError: 'the machine answered HTTP 403' }); // CONTROL: without the signed mesh
    expect(peerAuthRefusals.get(PEER)).not.toBeNull();
    peerAuthRefusals.recordAccepted(PEER);
    askingMachine(peer.url, true);
    expect(await pull()).toMatchObject({ state: 'ok', lastError: null });
    expect(holder.peerCursors()).toEqual([expect.objectContaining({ machineId: PEER, lastSeq: peerUsage.exportPage(0).lastSeq })]);
    expect(peerAuthRefusals.get(PEER)).toBeNull();
    expect(peer.hits).toEqual(['foreign /usage/rollup?after=0', 'own /usage/rollup?after=0']);
  });

  it('the openings of the old dashboard are added up over a machine that takes no token, and a machine that cannot answer leaves no partial sum', async () => {
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
    const [first, whole] = [day(3), day(1)];
    const kept = (count: number) => { // the first day is a partial one and never counts
      const dir = tempDir();
      fs.mkdirSync(path.join(dir, 'local'));
      fs.writeFileSync(path.join(dir, 'local', 'legacy-dashboard-days.json'), JSON.stringify({ [first]: 9, [whole]: count }));
      return dir;
    };
    const peer = await peerMachine(false, kept(4));
    const noToken = 'http://100.64.0.9:4042'; // no token is ever sent to plain http in this range
    const ask = askingMachine(peer.url, true, noToken, kept(2));
    const all = await ask('/pool?legacyDays=1&scope=pool');
    expect(all.missing).toEqual([]);
    expect(all.days[whole]).toBe(6);
    expect(all.days).not.toHaveProperty(first);
    // Days and counts only; the general machine view stays with the token.
    const answer = await (await signedPoolRouteGet(PEER, '/pool?legacyDays=1'))!.json();
    expect(Object.keys(answer)).toEqual(['days']);
    expect(peer.hits).toEqual(['own /pool?legacyDays=1', 'own /pool?legacyDays=1']);
    const plain = await poolPeerFetch(undefined, { machineId: PEER, url: peer.url, kind: 'lan' }, '/pool', { headers: { Authorization: `Bearer ${ASKER_TOKEN}` } });
    expect(plain.status).toBe(403);
    expect(peer.hits.at(-1)).toBe('foreign /pool');

    // A machine that does not take this question yet: no sum, its name, and no second try with the token.
    peer.hits.length = 0;
    const older = askingMachine(peer.url, true, peer.url, kept(2));
    installPoolRouteGet(async () => ({ ok: true, status: 200, result: { ok: false, reason: 'path-not-allowed' } }));
    expect(await older('/pool?legacyDays=1&scope=pool')).toEqual({ days: null, missing: [PEER] });
    expect(peer.hits).toEqual([]);

    // No signed way on this machine: the question is not sent at all, though the token may go to this address.
    installPoolRouteGet(null);
    expect(await older('/pool?legacyDays=1&scope=pool')).toEqual({ days: null, missing: [PEER] });
    expect(peer.hits).toEqual([]);
    await older('/sessions/reaper?scope=pool'); // any other view goes with the token as before
    expect(peer.hits).toEqual(['foreign /sessions/reaper']);
  });

  it('the reads a machine makes by itself (who said it, quota, passkeys) are answered signed, also at an address the token may not go to', async () => {
    const peer = await peerMachine();
    let listed = peer.url;
    const target = () => ({ machineId: PEER, url: listed, kind: 'tailscale' as const });
    const said = () => new PeerFanout({ peers: () => [target()], authToken: () => ASKER_TOKEN }).getAll('/attribution/trace?scope=local&q=x');
    const quota = async () => {
      const got: Array<[boolean, string | undefined]> = [];
      await poolFanOut({ config: { authToken: ASKER_TOKEN }, resolvePeerUrls: () => [target()] } as never,
        { path: '/quota-pacing?scope=local', peerTimeoutMs: 4000, fanOutDeadlineMs: 6000, maxBytes: 10_000, accept: () => null, onResult: (_p, ok, reason) => { got.push([ok, reason]); } });
      return got;
    };
    // CONTROL: without the signed mesh every one of them is refused with the wrong token.
    askingMachine(peer.url, false);
    expect(await said()).toEqual([{ machine: PEER, answered: false }]);
    expect(await quota()).toEqual([[false, 'http-error']]);
    expect(peerAuthRefusals.get(PEER)).not.toBeNull();
    peerAuthRefusals.recordAccepted(PEER);
    peer.hits.length = 0;

    listed = 'http://100.64.0.9:4042'; // no token is ever sent to plain http in this range
    askingMachine(peer.url, true);
    expect(await said()).toEqual([{ machine: PEER, answered: true, json: { rows: [] } }]);
    expect(await quota()).toEqual([[true, undefined]]);
    expect(await (await signedPoolRouteGet(PEER, '/passkeys/pool-state'))!.json()).toEqual({ asker: ASKER });
    expect(peerAuthRefusals.get(PEER)).toBeNull();
    expect(peer.hits).toEqual(['own /attribution/trace?scope=local&q=x', 'own /quota-pacing?scope=local', 'own /passkeys/pool-state']);
  });

  it('server.ts hands the verified sender on, and the passkey state is asked signed before any read with the token', () => {
    const read = (f: string) => fs.readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
    expect(read('commands/server.ts')).toContain("'pool-route-get': (cmd, sender) => _servePoolReads().routeGet((cmd as { path?: unknown }).path, sender, (cmd as { have?: unknown }).have)");
    const signedFirst = "(await signedPoolRouteGet(peer.machineId, '/passkeys/pool-state', signal)) ?? await ";
    expect(read('server/routes.ts')).toContain(signedFirst + "requestPeer(target, '/passkeys/pool-state', {");
    expect(read('commands/server.ts')).toContain(signedFirst + "fetchPoolAddress(_recordRopeResult, target, '/passkeys/pool-state', {");
  });

  it('the muzzle check in server.ts reads the other machine signed, before any read with its own token', () => {
    const source = fs.readFileSync(new URL('../../src/commands/server.ts', import.meta.url), 'utf8');
    const check = source.slice(source.indexOf('everyLiveCopyMuzzled: async'), source.indexOf('claimStandDownNotice:'));
    expect(check).toContain("(await signedPoolRouteGet(p.machineId, '/standdown', signal)) ?? await fetch(");
  });
});
