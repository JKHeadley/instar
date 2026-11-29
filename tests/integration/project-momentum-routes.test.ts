/**
 * Project Momentum read route over real HTTP (docs/specs/project-momentum-registry-additions.md §7).
 * Off ⇒ 503; bearer ⇒ the owner view; an incomplete union ⇒ couldNotCheck, never an empty "fine".
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mountProjectMomentumRoutes } from '../../src/server/projectMomentumRoutes.js';
import type { MomentumUnionRead } from '../../src/core/ProjectMomentumUnion.js';

const KEY = 'telegram:150870';
const TOKEN = 'test-token';

function app(opts: { enabled: boolean; read: MomentumUnionRead; syncOn?: boolean; dashboard?: boolean; waitCheck?: unknown }) {
  const a = express();
  if (opts.dashboard) a.use((_req, res, next) => { res.locals.dashboardScopedSession = true; next(); });
  const router = express.Router();
  mountProjectMomentumRoutes(router, {
    enabled: () => opts.enabled,
    syncOn: () => opts.syncOn ?? true,
    readUnion: () => opts.read,
    bearerOk: (req) => req.header('authorization') === `Bearer ${TOKEN}`,
    waitCheckStatus: () => (opts.waitCheck ?? null) as never,
  });
  a.use(router);
  return a;
}

const node = {
  origin: 'm1',
  data: {
    recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'milestone-node:a', op: 'put',
    hlc: { physical: 1, logical: 0, node: 'm1' },
    body: { conversationKey: KEY, nodeId: 'a', parentId: null, title: 'Root goal', result: 'done thing', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-29T19:00:00Z', forecast: 'soon', status: 'active', confidence: 'high', dependsOn: [] },
  },
};

describe('GET /work/projects/:key/momentum', () => {
  it('answers 503 when the feature is off', async () => {
    const res = await request(app({ enabled: false, read: { complete: true, entries: [] } })).get(`/work/projects/${KEY}/momentum`).set('Authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('project-momentum-off');
  });

  it('refuses an invalid conversation key', async () => {
    const res = await request(app({ enabled: true, read: { complete: true, entries: [] } })).get('/work/projects/bogus/momentum').set('Authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(400);
  });

  it('refuses an unknown caller', async () => {
    const res = await request(app({ enabled: true, read: { complete: true, entries: [] } })).get(`/work/projects/${KEY}/momentum`);
    expect(res.status).toBe(403);
  });

  it('gives the bearer caller the neutral view: structure and status, no free text', async () => {
    const res = await request(app({ enabled: true, read: { complete: true, entries: [node] } })).get(`/work/projects/${KEY}/momentum`).set('Authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.view).toBe('neutral');
    expect(res.body.complete).toBe(true);
    expect(res.body.momentum.nodes).toHaveLength(1);
    expect(res.body.momentum.nodes[0].runnable).toBe(true);
    expect(res.body.momentum.nodes[0].checkType).toBe('pr-merged');
    expect(JSON.stringify(res.body)).not.toContain('Root goal');
    expect(JSON.stringify(res.body)).not.toContain('done thing');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('gives the PIN-unlocked dashboard session the full owner view', async () => {
    const res = await request(app({ enabled: true, dashboard: true, read: { complete: true, entries: [node] } })).get(`/work/projects/${KEY}/momentum`);
    expect(res.status).toBe(200);
    expect(res.body.view).toBe('full');
    expect(res.body.momentum.nodes[0].title).toBe('Root goal');
  });

  it('marks the answer incomplete when replication is switched off', async () => {
    const res = await request(app({ enabled: true, syncOn: false, read: { complete: true, entries: [node] } })).get(`/work/projects/${KEY}/momentum`).set('Authorization', `Bearer ${TOKEN}`);
    expect(res.body.complete).toBe(false);
    expect(res.body.couldNotCheck).toEqual(['sync-off']);
  });

  it('says couldNotCheck when the union read is incomplete, rather than reporting nothing', async () => {
    const res = await request(app({ enabled: true, read: { complete: false, entries: [], reason: 'peer-stream-incomplete' } })).get(`/work/projects/${KEY}/momentum`).set('Authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.complete).toBe(false);
    expect(res.body.couldNotCheck).toEqual(['peer-stream-incomplete']);
  });

  it('serves the wait-check status to the owner or bearer, 503 when the service is not running, 403 otherwise', async () => {
    const status = { lastPassAt: Date.parse('2026-11-29T00:30:00Z'), lastPassComplete: true, lastReason: null, outcomes: [], outageNotes: [] };
    const ok = await request(app({ enabled: true, read: { complete: true, entries: [] }, waitCheck: status })).get('/work/projects/momentum/wait-check').set('Authorization', `Bearer ${TOKEN}`);
    expect(ok.status).toBe(200);
    expect(ok.body.lastPassAt).toBe('2026-11-29T00:30:00.000Z');
    expect((await request(app({ enabled: true, read: { complete: true, entries: [] } })).get('/work/projects/momentum/wait-check').set('Authorization', `Bearer ${TOKEN}`)).status).toBe(503);
    expect((await request(app({ enabled: true, read: { complete: true, entries: [] }, waitCheck: status })).get('/work/projects/momentum/wait-check')).status).toBe(403);
    expect((await request(app({ enabled: false, read: { complete: true, entries: [] }, waitCheck: status })).get('/work/projects/momentum/wait-check').set('Authorization', `Bearer ${TOKEN}`)).status).toBe(503);
  });
});
