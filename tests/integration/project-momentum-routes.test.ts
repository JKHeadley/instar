/**
 * Project Momentum read route over real HTTP (docs/specs/project-momentum-registry-additions.md §7).
 * Off ⇒ 503; bearer ⇒ the owner view; an incomplete union ⇒ couldNotCheck, never an empty "fine".
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readListMomentum, withProjectListHistory } from '../../src/server/projectListMomentum.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';
import { foldProjectMomentum } from '../../src/core/ProjectMomentumFold.js';
import { ProjectMetricsService } from '../../src/server/ProjectMetricsService.js';
import { mountProjectMetricsRoutes } from '../../src/server/projectMetricsRoutes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { MomentumOwnerFixService } from '../../src/core/MomentumOwnerFixService.js';
import { foldCosRequests } from '../../src/core/MomentumOwnerFix.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mountProjectMomentumStopgapRoutes } from '../../src/server/projectMomentumStopgapRoutes.js';
import { mountProjectMomentumRoutes } from '../../src/server/projectMomentumRoutes.js';
import type { MomentumUnionRead } from '../../src/core/ProjectMomentumUnion.js';

const KEY = 'telegram:150870';
const TOKEN = 'test-token';

function app(opts: { enabled: boolean; read: MomentumUnionRead; syncOn?: boolean; dashboard?: boolean; waitCheck?: unknown; skips?: Array<{ what: string; why: string; nextLookAt?: string }>; proof?: string; phone?: boolean }) {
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
    lastJudgmentSkips: () => opts.skips ?? [],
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
  it('returns only the visible review to a scoped owner and no words to a neutral reader', async () => {
    const a = express();
    const visible = 'telegram:71', hidden = 'telegram:72';
    let broken = false;
    a.use((req, res, next) => {
      res.locals.dashboardScopedSession = req.header('screen') === 'owner';
      if (req.header('screen') === 'member') Object.assign(req, { instarPrincipal: { kind: 'device' },
        instarDevicePerson: { ok: true, role: 'team', tier: 'member' } });
      next();
    });
    const deps = { enabled: () => true, readUnion: () => ({ complete: true, entries: [] }),
      bearerOk: (req: express.Request) => req.header('authorization') === 'Bearer ' + TOKEN };
    const router = express.Router();
    mountProjectMomentumStopgapRoutes(router, {
      ...deps, ready: () => true, intervalMs: 1000, turnState: async () => 'idle',
      isOwnerPaused: () => false, apply: () => ({ outcome: 'disabled' }),
      watch: {
        visible: id => id !== 72,
        registry: () => ({ topics: [visible, hidden].map(conversationKey => ({ conversationKey, title: 'Garden' })),
          couldNotCheck: broken ? ['records'] : [] }),
        measurement: () => undefined,
        milestones: async () => ({ schemaVersion: 1, projects: {
          [visible]: { origin: 'yours', steps: [{ words: 'Plant pears' }] },
          [hidden]: { origin: 'yours', steps: [{ words: 'Private orchard' }] },
        } }),
      },
    });
    mountProjectMomentumRoutes(router, { ...deps, syncOn: () => true });
    a.use(router);
    const get = (key: string) => request(a).get('/work/projects/' + key + '/momentum?review=1');
    expect((await get(visible).set('screen', 'owner')).body).toEqual({ source: 'shared', words: 'Plant pears', lastAssessmentAt: null });
    expect((await get(hidden).set('screen', 'owner')).body).toEqual({});
    expect((await get(visible).set('Authorization', 'Bearer ' + TOKEN)).body).toEqual({});
    expect((await get(visible).set('screen', 'member')).status).toBe(403);
    broken = true;
    expect((await get(visible).set('screen', 'owner')).body).toEqual({ source: 'unreadable' });
  });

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
    expect(res.body.unreadableAssessments).toBeNull();
  });

  it('says couldNotCheck when the union read is incomplete, rather than reporting nothing', async () => {
    const res = await request(app({ enabled: true, read: { complete: false, entries: [], reason: 'peer-stream-incomplete' } })).get(`/work/projects/${KEY}/momentum`).set('Authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.complete).toBe(false);
    expect(res.body.couldNotCheck).toEqual(['peer-stream-incomplete']);
    expect(res.body.unreadableAssessments).toBeNull();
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

it('an authenticated acknowledgment does not close an alarm or send another alert after a restart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-ack-'));
  try {
    const auth = createConversationBindAuth(dir);
    const token = auth.mint('chief', [703]);
    const entries: MomentumUnionEntry[] = [];
    const readUnion = () => ({ complete: true as const, entries });
    const append = (type: string, body: Record<string, unknown>) => entries.push({ origin: 'm', data: {
      recordType: type, writerRole: 'server', conversationKey: KEY, op: 'put', recordKey: type + entries.length,
      hlc: { physical: Date.now(), logical: entries.length, node: 'm' }, body: { conversationKey: KEY, at: Date.now(), ...body },
    } });
    const recipient = { session: 'chief', machineId: 'm', conversationKey: 'telegram:703' };
    let sent = 0;
    const service = () => new MomentumOwnerFixService({
      enabled: () => true, holdsLease: () => true, leaseEpoch: () => 1, gateOpen: () => true, readUnion,
      write: r => { append(r.type, r.body); return { outcome: 'emitted' }; }, resourcesConfig: () => [],
      resolveChiefOfStaff: async () => recipient, resolveAlarm: async () => recipient, resolveConversation: async () => null,
      sendRequest: async () => { sent++; return { delivered: true }; }, wake: async () => ({ sent: false }),
      isOwnerPaused: () => false, isParked: () => false,
    });
    const alarm = (requestId: string) => append('cos-request', { requestId, kind: 'escalation', cause: 'delivery-stuck',
      subCause: 'input-present', step: 'clear', deliveryId: 'delivery-1', lineage: 'a'.repeat(32), sendAttempts: 0, state: 'pending' });
    alarm('first');
    const svc = service();
    await svc.tick();
    const router = express.Router();
    mountProjectMomentumRoutes(router, { enabled: () => true, syncOn: () => true, readUnion, bearerOk: req => req.method === 'GET', s12bGateOpen: () => true,
      ownerFix: () => svc, bindLookups: { verifyBindToken: t => auth.verify(t), conversationKeyForId: id => 'telegram:' + id,
        runningSession: () => ({ startedAt: new Date(Date.now() - 60_000).toISOString() }) },
    });
    await request(express().use(router)).post('/work/projects/momentum/requests/first/ack')
      .set('X-Instar-Bind-Token', token).expect(200);
    alarm('again');
    await service().tick();
    expect(sent).toBe(1);
    const view = await request(express().use(router)).get('/work/projects/' + encodeURIComponent(KEY) + '/momentum').expect(200);
    expect(view.body.alarmCauses).toContainEqual({ cause: 'delivery-stuck', state: 'pending' });
    expect(foldCosRequests(entries).get('again')?.fields.alarmId).toBe('first');
  } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/project-momentum-routes.test.ts' }); }
});

it('shows when the daily allowance returns without treating journal failures as exhaustion', async () => {
  const nextLookAt = '2026-11-30T00:00:00.000Z';
  const api = app({ enabled: true, read: { complete: true, entries: [] }, waitCheck: { lastPassAt: null },
    skips: [{ what: 'wait project/a', why: 'no-spend-block', nextLookAt }, { what: 'wait project/b', why: 'no-spend-block' }] });
  const r = await request(api).get('/work/projects/momentum/wait-check').set('Authorization', `Bearer ${TOKEN}`);
  expect(r.status).toBe(200);
  expect(r.body.allowanceWaits).toEqual([{ wait: 'project/a', reason: 'The daily allowance cannot cover this check.', nextLookAt }]);
});

it('reads archived deadlines inside the local metrics HTTP list and withholds them after archive loss', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-view-'));
  try {
    const root = path.join(dir, 'state', 'coherence-journal');
    fs.mkdirSync(root, { recursive: true });
    const closed = path.join(root, 'm1.project-momentum-record.1.jsonl');
    const key = 'telegram:42';
    const data = { ...node.data, conversationKey: key, origin: 'm1',
      body: { ...node.data.body, conversationKey: key, target: '2035-01-01T00:00:00Z' } };
    fs.writeFileSync(closed, JSON.stringify({ seq: 1, kind: 'project-momentum-record', data }) + '\n');
    const journal = new CoherenceJournal({ stateDir: dir, machineId: 'm1' });
    const union = withProjectListHistory(createMomentumUnionReader({ journal, peers: null, selfMachineId: 'm1' }),
      dir, 'm1', () => journal.flush({ wait: false }));
    const metric = { name: 'Beds', unit: 'beds', better: 'up', target: 9, freshForMinutes: 60, minCases: 1, reader: null };
    fs.mkdirSync(path.join(dir, 'project-metrics'));
    fs.writeFileSync(path.join(dir, 'project-metrics', 'telegram-42.json'), JSON.stringify({
      conversationKey: key, picture: 'stairs', metrics: [
        { ...metric, id: 'beds', role: 'result', kind: 'climb', steps: { a: 9 } },
        { ...metric, id: 'late', role: 'counter', kind: 'hold', better: 'down', target: 1, steps: {} },
      ],
    }));
    const service = new ProjectMetricsService({
      stateDir: dir, projectDir: dir, projects: () => [{ key, title: 'Garden' }],
      milestones: ck => foldProjectMomentum(ck, readListMomentum(union).entries).nodes,
      run: async () => { throw new Error('Lists must never run a measurement'); },
    });
    const server = express();
    const router = express.Router();
    mountProjectMetricsRoutes(router, { service: () => service, ownerOk: req => req.header('authorization') === 'Bearer ' + TOKEN });
    server.use(router);
    const list = async () => (await request(server).get('/work/projects/metrics?scope=local')
      .set('Authorization', 'Bearer ' + TOKEN).expect(200)).body.projects[0].metrics[0].due;
    expect(await list()).toBe(Date.parse(data.body.target));
    expect(fs.existsSync(path.join(dir, 'cache', 'project-history', 'm1.snapshot'))).toBe(true);
    fs.renameSync(closed, closed + '.missing');
    expect(await list()).toBeNull();
    expect(union().complete).toBe(true);
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/project-momentum-routes.test.ts' });
  }
});
