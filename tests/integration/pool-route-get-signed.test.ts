/**
 * pool-route-get between two real HTTP servers whose API tokens differ (15 Dec 2026: every pool read
 * sent the asking machine's own token and got 403 from every other machine). Through poolPeerFetch,
 * the shared helper the pool fan-outs call, and a real MeshRpcDispatcher / MeshRpcClient pair.
 *
 * Both ways: an allowed read succeeds signed where the bearer read is refused, and sends no token; a
 * path off the allowlist, a machine without the verb and a stranger's signature all fail with no token
 * sent and no route run.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcDispatcher, type MeshCommand } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { installPoolRouteGet, poolPeerFetch } from '../../src/server/poolPeerFetch.js';
import { applyDiskStewardAck, applyDiskStewardPrune, type DiskStewardRouteDeps } from '../../src/server/diskStewardRoutes.js';
import { DiskSteward } from '../../src/monitoring/DiskSteward.js';
import { createDiskSteward } from '../../src/monitoring/diskSteward/wiring.js';
import { redactForDevice } from '../../src/server/mobileSessionTerminalRoutes.js';

const ASKER = 'm_asker';
const SERVER = 'm_server';
const STRANGER = 'm_stranger';
const SERVER_TOKEN = 'server-token-secret-value';
const keys = Object.fromEntries([ASKER, SERVER, STRANGER].map((id) => {
  const kp = generateSigningKeyPair();
  return [id, { priv: kp.privateKey, pub: kp.publicKey }];
}));
const base = () => (process.env.TMPDIR && !process.env.TMPDIR.includes('/.') ? process.env.TMPDIR : os.tmpdir());

type Srv = { url: string; close: () => Promise<void> };
const open: Srv[] = [];
afterEach(async () => {
  installPoolRouteGet(null);
  while (open.length) await open.pop()!.close();
});

/** The serving machine: only its own token opens its routes; /mesh/rpc is signed instead. */
async function servingMachine(opts: { verb: boolean; topics?: () => unknown[]; steward?: DiskSteward; prune?: DiskStewardRouteDeps }) {
  const dir = fs.mkdtempSync(path.join(base(), 'prg-s-'));
  const hits: string[] = [];
  const asks: unknown[] = [];
  let selfUrl = '';
  const handlers: Partial<Record<MeshCommand['type'], (c: MeshCommand) => unknown>> = {};
  if (opts.verb) {
    const routeGet = (target: unknown, have: unknown) => createPoolRouteGetHandler({
      baseUrl: selfUrl, token: SERVER_TOKEN, clean: (t) => redactForDevice(t, [SERVER_TOKEN]),
    })(target, ASKER, have);
    handlers['pool-route-get'] = (c) => { const { path: p, have } = c as { path?: unknown; have?: unknown }; asks.push(have); return routeGet(p, have); };
  }
  if (opts.prune) handlers['disk-steward-prune'] = c => applyDiskStewardPrune(opts.prune, c);
  if (opts.steward) handlers['disk-steward-ack'] = (c) => ({ ok: applyDiskStewardAck(opts.steward, c) });
  const seen = new Set<string>();
  const dispatcher = new MeshRpcDispatcher({
    verify: {
      selfMachineId: SERVER,
      verify: (c, s, sender) => !!keys[sender] && verify(c, s, keys[sender].pub),
      isRegisteredPeer: (s) => s === ASKER,
      seenNonce: (s, n) => seen.has(`${s}:${n}`),
      now: () => Date.now(),
    },
    rbac: { routerHolder: () => SERVER, ownerOf: () => null, placementTargetOf: () => null },
    recordNonce: (s, n) => seen.add(`${s}:${n}`),
    handlers,
  });
  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use((req, res, next) => {
    if (req.path === '/mesh/rpc') { next(); return; }
    hits.push(`${req.method} ${req.originalUrl}`);
    if (req.headers.authorization !== `Bearer ${SERVER_TOKEN}`) { res.status(403).json({ error: 'token refused' }); return; }
    next();
  });
  app.get('/notifications/quiet', (_req, res) => { res.json({ unread: 1 }); });
  app.get('/jobs', (_req, res) => { res.json({ jobs: [{ slug: 'nightly', note: `carries ${SERVER_TOKEN}` }] }); });
  app.get('/repos', (_req, res) => { res.redirect(302, '/jobs'); });
  app.get('/telegram/topics', (_req, res) => { res.json({ topics: opts.topics?.() ?? [] }); });
  app.get('/config', (_req, res) => { res.json({ secret: true }); });
  app.post('/jobs', (_req, res) => { res.json({ wrote: true }); });
  app.use(createRoutes({ config: { authToken: SERVER_TOKEN, stateDir: dir, port: 0, projectDir: dir }, stateDir: dir, meshRpcDispatcher: dispatcher, meshSelfId: SERVER,
    diskSteward: () => (opts.steward ? { steward: opts.steward, peers: () => [], machineId: SERVER, authToken: SERVER_TOKEN } : null) } as never));
  const srv = await new Promise<Srv>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => {
      selfUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
      const out = { url: selfUrl, close: () => new Promise<void>((r) => s.close(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-route-get-signed.test.ts:close' }); r(); })) };
      open.push(out);
      resolve(out);
    });
  });
  return { srv, hits, asks };
}

let nonce = 0;
function asker(server: Srv, signer = ASKER) {
  const client = new MeshRpcClient({ selfMachineId: signer, sign: (c) => sign(c, keys[signer].priv), nonce: () => `n${++nonce}`, now: () => Date.now() });
  installPoolRouteGet((machineId, p, timeoutMs, have) => client.send({ machineId, url: server.url }, { type: 'pool-route-get', path: p, ...(have ? { have } : {}) }, 0, { timeoutMs }));
  const bearerCalls: string[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => { bearerCalls.push(url); return fetch(url, init); }) as unknown as typeof fetch;
  const read = (p: string) => poolPeerFetch(undefined, { machineId: SERVER, url: server.url }, p, { headers: { Authorization: 'Bearer asker-token' } }, fetchImpl);
  return { client, bearerCalls, read };
}

describe('pool-route-get between machines with different tokens', () => {
  it('CONTROL: the bearer read with the asking machine\'s token is refused', async () => {
    const { srv } = await servingMachine({ verb: true });
    const r = await fetch(`${srv.url}/jobs`, { headers: { Authorization: 'Bearer asker-token' } });
    expect(r.status).toBe(403);
  });

  it('an unchanged list is answered by its mark over the signed way, a changed one whole, and a restart on either side asks anew', async () => {
    let topics = Array.from({ length: 60 }, (_, i) => ({ id: i, name: `garden ${i}` }));
    const first = await servingMachine({ verb: true, topics: () => topics });
    const a = asker(first.srv);
    const list = async (r = a) => (await (await r.read('/telegram/topics')).json()).topics;
    expect(await list()).toEqual(topics);
    expect(await list()).toEqual(topics);
    expect(first.asks[0]).toBeUndefined();
    expect(first.asks[1]).toMatch(/^[0-9a-f]{64}$/);
    topics = [...topics, { id: 60, name: 'garden 60' }];
    expect(await list()).toHaveLength(61);
    expect(a.bearerCalls).toEqual([]);
    // The answering machine starts again: it keeps nothing, so the mark still holds.
    await open.pop()!.close();
    const again = await servingMachine({ verb: true, topics: () => topics });
    installPoolRouteGet(null);
    const b = asker(again.srv); // and the asking one: nothing held, the whole list comes
    expect(await list(b)).toHaveLength(61);
    expect(again.asks).toEqual([undefined]);
  });

  it('the signed peer accepts a silent preview and a live cache cleanup only for itself', async () => {
    const calls: unknown[] = [];
    const GiB = 1024 ** 3;
    const dir = fs.mkdtempSync(path.join(base(), 'prg-disk-'));
    const low = new DiskSteward({
      machineId: SERVER, machineName: () => 'Server', agentHome: dir, stateFile: path.join(dir, 'server.json'), now: () => Date.now(),
      statfs: () => ({ free: 80 * GiB, total: 926 * GiB }), isHolder: () => false,
      runner: { start: (req: { dryRun: boolean }) => {
        calls.push(req);
        const result = { runId: 'preview', dryRun: req.dryRun, categories: [], bytesFreed: 0, startedAt: 1, finishedAt: 2, trigger: 'manual' };
        return { record: result, done: Promise.resolve(result) };
      }, running: () => null } as never,
      pruneEnabled: () => false, pruneDryRun: () => false, reaperArmed: () => null, pruneMinIntervalMs: () => 6 * 3_600_000,
      thresholds: () => ({ warnPercent: 15, warnMinGiB: 100, escalatePercent: 10, escalateMinGiB: 60, forecastEscalateDays: 3 }),
      peers: async () => [], send: async () => 'posted', log: () => {}, degrade: () => {},
    });
    const prune = { machineId: SERVER, steward: low, runner: { running: () => ({ runId: 'preview' }) } } as unknown as DiskStewardRouteDeps;
    const { srv, hits } = await servingMachine({ verb: true, prune });
    const cmd = { type: 'disk-steward-prune', machineId: SERVER, dryRun: true, post: false, requestedBy: { topicId: 7 } } as const;
    const target = { machineId: SERVER, url: srv.url };
    const client = new MeshRpcClient({ selfMachineId: ASKER, sign: c => sign(c, keys[ASKER].priv), nonce: () => 'one-preview' });
    expect(await client.send(target, cmd, 0)).toMatchObject({ ok: true, result: { status: 202, body: { runId: 'preview', dryRun: true } } });
    expect(await client.send(target, cmd, 0)).toMatchObject({ ok: false, reason: 'replayed-nonce' });
    expect((await asker(srv, STRANGER).client.send(target, cmd, 0)).ok).toBe(false);
    for (const change of [{ machineId: ASKER }, { post: 1 }, { dryRun: false }, { post: undefined },
      { requestedBy: { sessionId: 'x'.repeat(121) } }]) {
      const r = await asker(srv).client.send(target, { ...cmd, ...change } as MeshCommand, 0);
      expect(r.result).toMatchObject({ status: expect.any(Number) });
      expect((r.result as { status: number }).status).toBeGreaterThanOrEqual(400);
    }
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ dryRun: true, cachesOnly: true, requestedBy: { topicId: 7 } });
    expect(low.status().duePost).toBeNull();
    const live = await asker(srv).client.send(target, { ...cmd, dryRun: false, post: true }, 0);
    expect(live.result).toMatchObject({ status: 202, body: { dryRun: false } });
    expect(calls[1]).toMatchObject({ dryRun: false, cachesOnly: true, requestedBy: { topicId: 7 } });
    expect(low.status().duePost?.kind).toBe('manual');
    const { MESH_VERB_FENCE_CLASS } = await import('../../src/core/meshVerbFenceClass.js');
    expect(MESH_VERB_FENCE_CLASS[cmd.type].cls).toBe('authority');
    expect(hits).toEqual([]);
  });

  it('reads a quiet page with the signed transport only', async () => {
    const { srv } = await servingMachine({ verb: true });
    const a = asker(srv);
    const r = await a.read('/notifications/quiet?limit=50&unread=true');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ unread: 1 });
    await expect(a.read('/notifications/quiet?limit=50&scope=pool')).rejects.toThrow(/query shape/);
    expect(a.bearerCalls).toEqual([]);
  });

  it('an allowed read succeeds signed, redacted, and no token is sent', async () => {
    const { srv, hits } = await servingMachine({ verb: true });
    const a = asker(srv);
    const r = await a.read('/jobs');
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(JSON.parse(text).jobs[0].slug).toBe('nightly');
    expect(text).not.toContain(SERVER_TOKEN);
    expect(a.bearerCalls).toEqual([]);
    // The serving machine read its own route once, with its own token, as a GET.
    expect(hits).toEqual(['GET /jobs']);
  });

  it('a path off the allowlist keeps the old bearer read, which the serving machine refuses', async () => {
    const { srv } = await servingMachine({ verb: true });
    const a = asker(srv);
    const r = await a.read('/config');
    expect(r.status).toBe(403);
    expect(a.bearerCalls).toEqual([`${srv.url}/config`]);
  });

  it('a managed route with a query no caller sends fails with no bearer read (the full profile listing)', async () => {
    const { srv, hits } = await servingMachine({ verb: true });
    const a = asker(srv);
    for (const p of ['/playwright-profiles', '/maturation/board', '/jobs?scope=pool', '/subscription-relogin/./events', '/subscription-relogin/../events', '/jobs/../config', '/subscription-relogin/a%20b/events', `/subscription-relogin/${'a'.repeat(129)}/events`]) {
      await expect(a.read(p)).rejects.toThrow(/query shape not allowed/);
    }
    expect(a.bearerCalls).toEqual([]);
    expect(hits).toEqual([]);
  });

  it('the serving machine refuses an off-list path sent signed, without reading anything', async () => {
    const { srv, hits } = await servingMachine({ verb: true });
    const a = asker(srv);
    for (const p of ['/config', '/jobs?scope=pool', '/jobs/../config', '/playwright-profiles', '/maturation/board', '/playwright-profiles?view=']) {
      const res = await a.client.send({ machineId: SERVER, url: srv.url }, { type: 'pool-route-get', path: p }, 0, { timeoutMs: 5000 });
      expect(res.ok).toBe(true);
      expect(res.result).toEqual({ ok: false, reason: 'path-not-allowed' });
    }
    expect(hits).toEqual([]);
  });

  it('a redirect on the serving machine is not followed', async () => {
    const { srv, hits } = await servingMachine({ verb: true });
    const a = asker(srv);
    await expect(a.read('/repos')).rejects.toThrow(/local-read-failed/);
    expect(hits).toEqual(['GET /repos']);
    expect(a.bearerCalls).toEqual([]);
  });

  it('a machine without the verb is that machine\'s failure: no bearer fallback, no token sent', async () => {
    const { srv, hits } = await servingMachine({ verb: false });
    const a = asker(srv);
    await expect(a.read('/jobs')).rejects.toThrow(/signed pool read refused/);
    expect(a.bearerCalls).toEqual([]);
    expect(hits).toEqual([]);
  });

  it('a signature from a machine that is not a registered peer is refused', async () => {
    const { srv, hits } = await servingMachine({ verb: true });
    const a = asker(srv, STRANGER);
    await expect(a.read('/jobs')).rejects.toThrow(/signed pool read refused/);
    expect(a.bearerCalls).toEqual([]);
    expect(hits).toEqual([]);
  });

  it('with no signed mesh installed the read is the bearer read it always was', async () => {
    const { srv } = await servingMachine({ verb: true });
    const bearerCalls: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => { bearerCalls.push(url); return fetch(url, init); }) as unknown as typeof fetch;
    const r = await poolPeerFetch(undefined, { machineId: SERVER, url: srv.url }, '/jobs', { headers: { Authorization: `Bearer ${SERVER_TOKEN}` } }, fetchImpl);
    expect(r.status).toBe(200);
    expect(bearerCalls).toEqual([`${srv.url}/jobs`]);
  });
});

describe('a disk notice of a machine with another token', () => {
  it('is read, posted once by the lead and acknowledged, and no token is sent', async () => {
    const GiB = 1024 ** 3;
    const dir = fs.mkdtempSync(path.join(base(), 'prg-disk-'));
    const low = new DiskSteward({
      machineId: SERVER, machineName: () => 'Server', agentHome: dir, stateFile: path.join(dir, 'server.json'), now: () => Date.now(),
      statfs: () => ({ free: 80 * GiB, total: 926 * GiB }), isHolder: () => false,
      runner: { start: () => null, running: () => null } as never,
      pruneEnabled: () => false, pruneDryRun: () => false, reaperArmed: () => null, pruneMinIntervalMs: () => 6 * 3_600_000,
      thresholds: () => ({ warnPercent: 15, warnMinGiB: 100, escalatePercent: 10, escalateMinGiB: 60, forecastEscalateDays: 3 }),
      peers: async () => [], send: async () => 'posted', log: () => {}, degrade: () => {},
    });
    const { srv, hits } = await servingMachine({ verb: true, steward: low });
    const a = asker(srv);
    const sent: string[] = [];
    const lead = createDiskSteward({
      readConfig: () => ({ diskSteward: { prune: { enabled: false } }, developmentAgent: false }),
      stateDir: path.join(dir, 'lead', '.instar'), agentHome: dir, agentName: 'lead', machineId: ASKER, machineName: () => 'Lead',
      isHolder: () => true, authToken: 'asker-token',
      peers: () => [{ machineId: SERVER, url: srv.url, kind: 'lan', allowed: true }],
      signedAck: (machineId, postId, outcome) => a.client.send({ machineId, url: srv.url }, { type: 'disk-steward-ack', postId, outcome }, 0, { timeoutMs: 5000 }),
      getTopicId: () => 7, setTopicId: () => {}, canCreateTopic: () => false,
      sendToTopic: async (_topic, text) => { sent.push(text); return {}; },
    });
    try {
      await low.tick(); await low.settle();
      expect(low.status().duePost?.machineId).toBe(SERVER);
      await lead.steward.tick();
      const ofServer = () => sent.filter((t) => t.includes('Server')).length;
      expect(ofServer()).toBe(1);
      expect(low.status().duePost).toBeNull();
      await lead.steward.tick();
      expect(ofServer()).toBe(1);
      // Only the server's own reads of its route, with its own token; nothing was posted by bearer.
      expect(new Set(hits)).toEqual(new Set(['GET /disk-steward']));
      const wrong = await a.client.send({ machineId: SERVER, url: srv.url }, { type: 'disk-steward-ack', postId: 'another', outcome: 'posted' }, 0, { timeoutMs: 5000 });
      expect(wrong.result).toEqual({ ok: false });
    } finally {
      lead.steward.stop(); low.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/pool-route-get-signed.test.ts:disk' });
    }
  });
});
