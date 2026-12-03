/**
 * Integration — GET /scope-coherence?scope=pool (docs/specs/scope-coherence-per-session.md,
 * Multi-machine posture "The remote read"). Route-to-route over real HTTP between
 * createRoutes() instances; no agent, session or external service.
 *
 * Each case must show a peer as unknown, or keep peers separate, never merge a
 * failure as zero sessions:
 * - an unreachable peer -> unknown
 * - an old-version or invalid answer -> unknown
 * - two peers returning the same session key -> kept separate under their machine ids
 * - a pool read right after a reset on a peer -> validates (the reset sets lastActivity)
 * - a peer reporting resolver identity-unreadable -> unknown with that reason
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { Server } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';

const AUTH = 'scope-pool-test-token';
const headers = { Authorization: `Bearer ${AUTH}` };
const roots: string[] = [];
const servers: Server[] = [];
const stops: Array<() => void> = [];

function fixture(machineId: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-pool-'));
  roots.push(root);
  const ctx = {
    config: { projectName: 'scope-pool', projectDir: root, stateDir: root, port: 0, authToken: AUTH, monitoring: {}, sessions: {}, scheduler: {} },
    meshSelfId: machineId,
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, get: () => null },
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null, publisher: null,
    viewer: null, tunnel: null, evolution: null, watchdog: null, triageNurse: null, topicMemory: null,
    feedbackAnomalyDetector: null, discoveryEvaluator: null, startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(AUTH));
  app.use(createRoutes(ctx));
  const stop = (ctx as unknown as { scopeCoherenceStop?: () => void }).scopeCoherenceStop;
  if (stop) stops.push(stop);
  return { ctx, app, root };
}

async function serve(app: express.Express): Promise<string> {
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

afterEach(async () => {
  for (const stop of stops.splice(0)) stop();
  for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); }
  for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/scope-coherence-pool.test.ts' });
});

async function record(app: express.Express, sessionId: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    const r = await request(app).post('/scope-coherence/record').set(headers).send({ sessionId, toolName: 'Edit', toolInput: { file_path: `src/f${i}.ts` } });
    expect(r.status).toBe(200);
  }
}

const poolRead = (app: express.Express) => request(app).get('/scope-coherence?scope=pool').set(headers);

describe('GET /scope-coherence?scope=pool', () => {
  it('an unreachable peer shows as unknown, never as zero sessions', async () => {
    const reader = fixture('m_reader');
    reader.ctx.resolvePeerUrls = () => [{ machineId: 'm_gone', url: 'http://127.0.0.1:1', kind: 'lan' }];
    const res = await poolRead(reader.app);
    expect(res.status).toBe(200);
    expect(res.body.pool.machines).toEqual([]);
    expect(res.body.pool.unknown).toEqual([expect.objectContaining({ machineId: 'm_gone', status: 'unknown' })]);
  });

  it('an old-version or invalid answer shows as unknown (older-version-or-invalid)', async () => {
    const reader = fixture('m_reader');
    const old = express();
    // The pre-change single shared record: no version, no scope, no sessions list.
    old.get('/scope-coherence', (_req, res) => res.json({ implementationDepth: 0, sessionDocsRead: [], checkpointsDismissed: 0 }));
    const bad = express();
    bad.get('/scope-coherence', (_req, res) => res.json({ version: 2, scope: 'machine', resolver: 'ok', sessions: [{ key: 'not-hex', implementationDepth: 'x' }] }));
    const oldUrl = await serve(old);
    const badUrl = await serve(bad);
    reader.ctx.resolvePeerUrls = () => [
      { machineId: 'm_old', url: oldUrl, kind: 'lan' },
      { machineId: 'm_bad', url: badUrl, kind: 'lan' },
    ];
    const res = await poolRead(reader.app);
    expect(res.body.pool.machines).toEqual([]);
    expect(res.body.pool.unknown).toEqual(expect.arrayContaining([
      { machineId: 'm_old', status: 'unknown', reason: 'older-version-or-invalid' },
      { machineId: 'm_bad', status: 'unknown', reason: 'older-version-or-invalid' },
    ]));
  });

  it('two peers returning the same session key are kept separate under their machine ids', async () => {
    const reader = fixture('m_reader');
    const p1 = fixture('m_one');
    const p2 = fixture('m_two');
    await record(p1.app, 'same-session', 3);
    await record(p2.app, 'same-session', 5);
    const u1 = await serve(p1.app);
    const u2 = await serve(p2.app);
    reader.ctx.resolvePeerUrls = () => [
      { machineId: 'm_one', url: u1, kind: 'lan' },
      { machineId: 'm_two', url: u2, kind: 'lan' },
    ];
    const res = await poolRead(reader.app);
    const key = sessionKey('same-session');
    const byMachine = Object.fromEntries(res.body.pool.machines.map((m: { machineId: string; sessions: Array<{ key: string; implementationDepth: number }> }) =>
      [m.machineId, m.sessions.find((s) => s.key === key)?.implementationDepth]));
    expect(byMachine).toEqual({ m_one: 3, m_two: 5 });
    expect(res.body.pool.unknown).toEqual([]);
  });

  it('a pool read right after a reset on a peer validates and shows the reset session at zero', async () => {
    const reader = fixture('m_reader');
    const peer = fixture('m_peer');
    await record(peer.app, 'reset-me', 4);
    await record(peer.app, 'keep-me', 2);
    expect((await request(peer.app).post('/scope-coherence/reset').set(headers).send({ sessionId: 'reset-me' })).status).toBe(200);
    const url = await serve(peer.app);
    reader.ctx.resolvePeerUrls = () => [{ machineId: 'm_peer', url, kind: 'lan' }];
    const res = await poolRead(reader.app);
    expect(res.body.pool.unknown).toEqual([]);
    const m = res.body.pool.machines.find((x: { machineId: string }) => x.machineId === 'm_peer');
    expect(m.status).toBe('ok');
    const depth = (sid: string) => m.sessions.find((s: { key: string }) => s.key === sessionKey(sid))?.implementationDepth;
    expect(depth('reset-me')).toBe(0);
    expect(depth('keep-me')).toBe(2);
  });

  it('a reachable peer reporting resolver identity-unreadable shows as unknown with that reason, beside a healthy empty peer', async () => {
    const reader = fixture('m_reader');
    const broken = fixture('m_broken');
    fs.mkdirSync(path.join(broken.root, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(broken.root, 'machine', 'identity.json'), '{not json');
    const empty = fixture('m_empty');
    const ub = await serve(broken.app);
    const ue = await serve(empty.app);
    reader.ctx.resolvePeerUrls = () => [
      { machineId: 'm_broken', url: ub, kind: 'lan' },
      { machineId: 'm_empty', url: ue, kind: 'lan' },
    ];
    const res = await poolRead(reader.app);
    const broke = res.body.pool.machines.find((x: { machineId: string }) => x.machineId === 'm_broken');
    const healthy = res.body.pool.machines.find((x: { machineId: string }) => x.machineId === 'm_empty');
    expect(broke).toMatchObject({ status: 'unknown', reason: 'identity-unreadable' });
    expect(broke.sessions).toBeUndefined();
    expect(healthy).toMatchObject({ status: 'ok', resolver: 'local', sessions: [] });
  });

  it('groups by the contacted peer: a machine id inside a peer body is ignored', async () => {
    const reader = fixture('m_reader');
    const liar = express();
    liar.get('/scope-coherence', (_req, res) => res.json({ version: 2, scope: 'machine', resolver: 'ok', truncated: false, machineId: 'm_someone_else', counters: {}, sessions: [] }));
    const url = await serve(liar);
    reader.ctx.resolvePeerUrls = () => [{ machineId: 'm_contacted', url, kind: 'lan' }];
    const res = await poolRead(reader.app);
    expect(res.body.pool.machines.map((m: { machineId: string }) => m.machineId)).toEqual(['m_contacted']);
  });
});
