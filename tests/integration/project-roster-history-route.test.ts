/**
 * GET /projects/roster-inventory/history through the production route table with real auth and a daily-record file
 * written by the real ProjectRosterJournal from a stub registry and roster (docs/specs/project-roster-shadow-inventory.md, "Daily record").
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProjectRosterJournal } from '../../src/core/projectRosterJournal.js';
import { readLocalRosterInventory } from '../../src/core/projectRosterLocal.js';

const dirs: string[] = [];
const headers = { Authorization: 'Bearer fixture-bearer', 'X-Instar-Request': '1' };
const endpoint = '/projects/roster-inventory/history';
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'project-roster-history-route-test' }); });

function fixture(opts: { days?: string[]; peers?: () => unknown[]; authToken?: string; capacities?: Array<{ machineId: string; online: boolean }> } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roster-history-route-'));
  dirs.push(dir);
  let now = new Date('2026-11-27T08:00:00Z');
  let projects = [{ id: 'a', kind: 'project', status: 'active', telegramTopicId: '1', version: 1, title: 'A' }];
  const journal = new ProjectRosterJournal({
    stateDir: dir, enabled: () => true, machineId: () => 'm_self', epoch: () => 2, now: () => now,
    read: () => readLocalRosterInventory({
      tracker: { list: () => projects, readStatus: () => ({ store: 'json', loadError: null, dropped: 0 }) },
      loop: { rosterBindingsComplete: () => [] }, selfId: 'm_self', holder: 'm_self', epoch: 2, holdsHere: true, now: () => now,
    }),
  });
  for (const [i, day] of (opts.days ?? []).entries()) {
    now = new Date(`${day}T08:00:00Z`);
    if (i === (opts.days ?? []).length - 1) projects = []; // the registry-only discrepancy stops being seen on the last day
    journal.record();
  }
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => opts.authToken ?? 'fixture-bearer', 'echo'));
  app.use(createRoutes({
    config: { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, sessions: {}, scheduler: {}, authToken: opts.authToken ?? 'fixture-bearer' },
    startTime: new Date(), scheduler: null, coordinator: { enabled: false }, meshSelfId: 'm_self',
    resolvePeerUrls: opts.peers ?? (() => []),
    machinePoolRegistry: opts.capacities ? { getCapacities: () => opts.capacities, getCapacity: (id: string) => opts.capacities!.find((c) => c.machineId === id) ?? null } : undefined,
    sessionManager: { listRunningSessions: () => [] },
    state: { get: () => undefined, getCoherenceJournal: () => undefined },
  } as unknown as RouteContext));
  return app;
}

describe('GET /projects/roster-inventory/history', () => {
  it('reads this machine\'s file and reports what appeared, persisted and stopped being seen', async () => {
    const app = fixture({ days: ['2026-11-27', '2026-11-28', '2026-11-29'] });
    const r = await request(app).get(`${endpoint}?scope=local`).set(headers);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ authority: 'none', scope: 'local', machineId: 'm_self', runs: 3, ineligible: 0, malformedLines: 0, unreadableFiles: 0, rotating: false, complete: true });
    const [m] = r.body.machines;
    expect(m.registryMachine).toBe('m_self');
    expect(m.runs.map((x: { appeared: string[]; persisted: string[]; stopped: unknown[] }) => [x.appeared.length, x.persisted.length, x.stopped.length])).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  });

  it('a machine with no history answers with an empty, honest result', async () => {
    const r = await request(fixture()).get(`${endpoint}?scope=local`).set(headers);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ runs: 0, machines: [] });
  });

  it('the pool read names a machine that did not answer, and is then incomplete', async () => {
    const app = fixture({ days: ['2026-11-29'], peers: () => [{ machineId: 'm_gone', url: 'http://127.0.0.1:9', kind: 'lan' }] });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.status).toBe(200);
    expect(r.body.scope).toBe('pool');
    expect(r.body.complete).toBe(false);
    expect(r.body.coverage.unavailable).toEqual([expect.objectContaining({ machineId: 'm_gone' })]);
    expect(r.body.machines[0].machineId).toBe('m_self');
  });

  it('a machine with no recent heartbeat is still asked, and a failure is named offline without counting as complete', async () => {
    const app = fixture({
      days: ['2026-11-29'],
      peers: () => [{ machineId: 'm_asleep', url: 'http://127.0.0.1:9', kind: 'lan' }],
      capacities: [{ machineId: 'm_asleep', online: false }, { machineId: 'm_retired', online: false }],
    });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ scope: 'pool', complete: false, completeExceptOffline: true });
    expect([...r.body.coverage.unavailable].sort((x: { machineId: string }, y: { machineId: string }) => x.machineId.localeCompare(y.machineId)))
      .toEqual([{ machineId: 'm_asleep', reason: 'offline' }, { machineId: 'm_retired', reason: 'offline-no-address' }]);
  });

  it('a machine that answers with an error is up, so it is never excused as offline', async () => {
    const peer = express();
    peer.get('/projects/roster-inventory/history', (_req, res) => { res.status(404).json({ error: 'no such route' }); });
    const server = await new Promise<import('node:http').Server>((resolve) => { const s = peer.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      const port = (server.address() as { port: number }).port;
      const app = fixture({ days: ['2026-11-29'], peers: () => [{ machineId: 'm_old', url: `http://127.0.0.1:${port}`, kind: 'lan' }], capacities: [{ machineId: 'm_old', online: false }] });
      const r = await request(app).get(endpoint).set(headers);
      expect(r.body).toMatchObject({ complete: false, completeExceptOffline: false, coverage: { unavailable: [{ machineId: 'm_old', reason: 'http-404' }] } });
    } finally { await new Promise((resolve) => server.close(resolve)); }
  });

  it('a machine that answers 200 with a body that is not JSON is malformed, never offline', async () => {
    const peer = express();
    peer.get('/projects/roster-inventory/history', (_req, res) => { res.status(200).type('text/plain').send('<html>proxy</html>'); });
    const server = await new Promise<import('node:http').Server>((resolve) => { const s = peer.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      const port = (server.address() as { port: number }).port;
      const app = fixture({ days: ['2026-11-29'], peers: () => [{ machineId: 'm_proxy', url: `http://127.0.0.1:${port}`, kind: 'lan' }], capacities: [{ machineId: 'm_proxy', online: false }] });
      const r = await request(app).get(endpoint).set(headers);
      expect(r.body).toMatchObject({ complete: false, completeExceptOffline: false, coverage: { unavailable: [{ machineId: 'm_proxy', reason: 'malformed' }] } });
    } finally { await new Promise((resolve) => server.close(resolve)); }
  });

  it('a Cloudflare tunnel\'s own 530 page is the tunnel answering, so a machine with no heartbeat counts as offline', async () => {
    const edge = express();
    edge.get('/projects/roster-inventory/history', (_req, res) => { res.status(530).send('origin unreachable'); });
    const server = await new Promise<import('node:http').Server>((resolve) => { const s = edge.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      const port = (server.address() as { port: number }).port;
      const app = fixture({ days: ['2026-11-29'], peers: () => [{ machineId: 'm_tunnel', url: `http://127.0.0.1:${port}`, kind: 'cloudflare' }], capacities: [{ machineId: 'm_tunnel', online: false }] });
      const r = await request(app).get(endpoint).set(headers);
      expect(r.body).toMatchObject({ complete: false, completeExceptOffline: true, coverage: { unavailable: [{ machineId: 'm_tunnel', reason: 'offline' }] } });
    } finally { await new Promise((resolve) => server.close(resolve)); }
  });

  it('the master bearer is never sent to an address the credential guard refuses', async () => {
    const app = fixture({ days: ['2026-11-29'], peers: () => [{ machineId: 'm_far', url: 'http://example.com', kind: 'lan' }], capacities: [{ machineId: 'm_far', online: false }] });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body).toMatchObject({ complete: false, completeExceptOffline: false, coverage: { unavailable: [{ machineId: 'm_far', reason: 'url-refused' }] } });
  });

  it('a known machine that is online but has no address is not excused as offline', async () => {
    const app = fixture({ days: ['2026-11-29'], capacities: [{ machineId: 'm_lost', online: true }, { machineId: 'm_retired', online: false }] });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body).toMatchObject({ complete: false, completeExceptOffline: false });
    expect(r.body.coverage.unavailable).toContainEqual({ machineId: 'm_lost', reason: 'no-address' });
  });

  it('with no other machine, the pool read is complete', async () => {
    const r = await request(fixture({ days: ['2026-11-29'] })).get(endpoint).set(headers);
    expect(r.body).toMatchObject({ scope: 'pool', complete: true, completeExceptOffline: true, coverage: { unavailable: [] } });
  });

  it('refuses anything but the master bearer, and fails closed with no token configured', async () => {
    const app = fixture();
    expect((await request(app).get(endpoint)).status).toBe(401);
    expect((await request(app).get(endpoint).set({ ...headers, Authorization: 'Bearer wrong' })).status).not.toBe(200);
    const open = fixture({ authToken: '' });
    const r = await request(open).get(endpoint).set({ 'X-Instar-Request': '1' });
    expect(r.status).toBe(403);
  });
});
