/**
 * Integration — GET /subscription-pool/internal-login over the real HTTP pipeline
 * (docs/specs/internal-call-pool-login.md §4). A real readback store fed by real records; the
 * route reports per-kind counts and sources, never a config home, answers enabled:false when
 * unwired, and the pool scope merges a peer by shape and names one it cannot read as unknown.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { InternalCallLoginReadback } from '../../src/core/internalCallLogin.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface TestServer { url: string; close: () => Promise<void>; }
async function listen(app: express.Express): Promise<TestServer> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

describe('GET /subscription-pool/internal-login (integration)', () => {
  const servers: TestServer[] = [];
  const dirs: string[] = [];
  afterEach(async () => {
    while (servers.length) await servers.pop()!.close();
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/internal-call-login-route.test.ts:cleanup' });
  });

  async function boot(opts: { wired?: boolean; enabled?: boolean; named?: string | null; peers?: Array<{ machineId: string; url: string }>; meshSelfId?: string } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'internal-login-route-'));
    dirs.push(dir);
    const readback = new InternalCallLoginReadback(path.join(dir, 'internal-call-login.json'));
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(() => 't', 'test'));
    const ctx: any = {
      config: { authToken: 't', stateDir: dir, port: 0 },
      startTime: new Date(),
      meshSelfId: opts.meshSelfId,
      resolvePeerUrls: opts.peers ? () => opts.peers : undefined,
      internalCallLogin: opts.wired === false ? undefined : { enabled: () => opts.enabled ?? true, namedAccountId: () => opts.named ?? null, readback },
    };
    app.use(createRoutes(ctx));
    const server = await listen(app);
    servers.push(server);
    const get = async (q = '') => { const r = await fetch(`${server.url}/subscription-pool/internal-login${q}`, { headers: { Authorization: 'Bearer t' } }); return { status: r.status, body: await r.json() as any }; };
    return { readback, get, url: server.url };
  }

  it('reports per-kind counts, sources, the last attempt and unresolved failures; never a config home', async () => {
    const b = await boot({ named: 'acct-b' });
    b.readback.record({ kind: 'audit', source: 'pool', accountId: 'acct-a', outcome: 'ok', skippedReason: null, refusedReason: null });
    b.readback.record({ kind: 'probe', source: 'pool', accountId: 'acct-a', outcome: 'rejected', skippedReason: 'named-not-local', refusedReason: null });
    b.readback.record({ kind: 'grade', source: 'none', accountId: null, outcome: null, skippedReason: null, refusedReason: 'all-cooling-down' });
    const r = await b.get();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      enabled: true, namedAccountId: 'acct-b', lockdown: 'always',
      counts: { audit: { pool: 1 }, probe: { pool: 1 }, grade: { none: 1 } },
      successes: { audit: { pool: 1 } },
      unresolved: { probe: { 'acct-a': expect.any(String) } },
    });
    expect(r.body.last.grade.refusedReason).toBe('all-cooling-down');
    expect(r.body.last.probe.skippedReason).toBe('named-not-local');
    expect(typeof r.body.windowStart).toBe('string');
    expect(JSON.stringify(r.body)).not.toMatch(/configHome|\/pool\//);
  });

  it('answers enabled:false, not-wired (never 503) when unwired, and enabled:false when the switch is off', async () => {
    const un = await boot({ wired: false });
    expect(await un.get()).toEqual({ status: 200, body: { enabled: false, reason: 'not-wired' } });
    const off = await boot({ enabled: false });
    expect((await off.get()).body).toMatchObject({ enabled: false, lockdown: 'always' });
  });

  it('pool scope: merges a peer answer by shape and lists an unreachable peer as unknown', async () => {
    const peer = await boot({ meshSelfId: 'm-peer' });
    peer.readback.record({ kind: 'audit', source: 'named', accountId: 'acct-z', outcome: 'ok', skippedReason: null, refusedReason: null });
    const self = await boot({ meshSelfId: 'm-self', peers: [{ machineId: 'm-peer', url: peer.url }, { machineId: 'm-dead', url: 'http://127.0.0.1:9' }] });
    const r = await self.get('?scope=pool');
    expect(r.status).toBe(200);
    expect(r.body.scope).toBe('pool');
    expect(r.body.machines.find((m: any) => m.self)).toMatchObject({ machineId: 'm-self', enabled: true });
    expect(r.body.machines.find((m: any) => m.machineId === 'm-peer')).toMatchObject({ enabled: true, counts: { audit: { named: 1 } } });
    expect(r.body.unknown).toEqual([{ machineId: 'm-dead', reason: expect.stringMatching(/unreachable|timeout|http-/) }]);
  });

  it('pool scope: a peer on a version without the route is not-supported, and concurrent callers share one in-flight read per peer', async () => {
    let hits = 0;
    const slow = express();
    slow.get('/subscription-pool/internal-login', (_req, res) => { hits++; setTimeout(() => res.json({ enabled: false, lockdown: 'always' }), 300); });
    const slowSrv = await listen(slow); servers.push(slowSrv);
    const old = express(); old.use((_req, res) => res.status(404).end());
    const oldSrv = await listen(old); servers.push(oldSrv);
    const self = await boot({ meshSelfId: 'm-self', peers: [{ machineId: 'm-slow', url: slowSrv.url }, { machineId: 'm-old', url: oldSrv.url }] });
    const [a, b, c] = await Promise.all([self.get('?scope=pool'), self.get('?scope=pool'), self.get('?scope=pool')]);
    for (const r of [a, b, c]) {
      expect(r.status).toBe(200);
      expect(r.body.machines.find((m: any) => m.machineId === 'm-slow')).toMatchObject({ enabled: false });
      expect(r.body.unknown).toEqual([{ machineId: 'm-old', reason: 'not-supported' }]);
    }
    expect(hits).toBe(1);
  });

  it('refuses without the bearer token', async () => {
    const b = await boot();
    const r = await fetch(`${b.url}/subscription-pool/internal-login`);
    expect(r.status).toBe(401);
  });
});
