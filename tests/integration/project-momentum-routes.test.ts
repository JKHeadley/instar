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

function app(opts: { enabled: boolean; read: MomentumUnionRead; syncOn?: boolean; dashboard?: boolean; waitCheck?: unknown; proof?: string; phone?: boolean }) {
  const a = express();
  if (opts.dashboard) a.use((_req, res, next) => { res.locals.dashboardScopedSession = true; next(); });
  if (opts.phone) a.use((req, _res, next) => { Object.assign(req, { instarPrincipal: { kind: 'device' }, instarDevicePerson: { ok: true, role: 'owner' } }); next(); });
  const router = express.Router();
  mountProjectMomentumRoutes(router, {
    ownerScreen: (req) => !!opts.proof && req.header('x-instar-operator-session') === opts.proof,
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
    body: { conversationKey: KEY, nodeId: 'a', parentId: null, title: 'Root goal', result: 'done thing', doneItemId: 'hull', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-29T19:00:00Z', forecast: 'soon', status: 'active', confidence: 'high', dependsOn: [] },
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
    expect(res.body.momentum.nodes[0]).not.toHaveProperty('doneItemId');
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
    expect(res.body.momentum.nodes[0].doneItemId).toBe('hull');
    expect(res.body.momentum.nodes[0].title).toBe('Root goal');
  });

  it('the PIN proof beside the bearer opens the full owner view; an empty, foreign or missing proof keeps the neutral one', async () => {
    const a = app({ enabled: true, proof: 'proof-1', read: { complete: true, entries: [node] } });
    const get = (headers: Record<string, string>) => request(a).get(`/work/projects/${KEY}/momentum`).set(headers);
    const bearer = { Authorization: `Bearer ${TOKEN}` };
    const full = await get({ ...bearer, 'X-Instar-Operator-Session': 'proof-1' });
    expect([full.status, full.body.view, full.headers['cache-control']]).toEqual([200, 'full', 'no-store']);
    expect(full.body.momentum.nodes[0]).toMatchObject({ title: 'Root goal', result: 'done thing', forecast: node.data.body.forecast, check: { type: 'pr-merged', spec: '1' } });
    for (const h of [bearer, { ...bearer, 'X-Instar-Operator-Session': '' }, { ...bearer, 'X-Instar-Operator-Session': 'proof-2' }]) {
      const r = await get(h);
      expect([r.status, r.body.view]).toEqual([200, 'neutral']);
      expect(Object.keys(r.body.momentum.nodes[0]).filter((k) => ['title', 'result', 'forecast', 'check'].includes(k))).toEqual([]);
    }
    // The owner's paired phone reads the forecast as before, with no proof of this kind.
    const phone = await request(app({ enabled: true, phone: true, proof: 'proof-1', read: { complete: true, entries: [node] } })).get(`/work/projects/${KEY}/momentum`);
    expect([phone.body.view, phone.body.momentum.nodes[0].forecast]).toEqual(['full', node.data.body.forecast]);
    // The proof alone is no way in.
    expect((await get({ 'X-Instar-Operator-Session': 'proof-1' })).status).toBe(403);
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
