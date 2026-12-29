/**
 * Project Momentum stopgap routes over real HTTP (docs/specs/project-momentum-registry-additions.md §5.3, §7):
 * the enrolled list, coverage, and the wake request. Bearer-only; off ⇒ an empty list / 503 for the wake request.
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mountProjectMomentumStopgapRoutes } from '../../src/server/projectMomentumStopgapRoutes.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { WakeRequestPlan } from '../../src/core/MomentumStopgapBridge.js';
import express2 from 'express';
import { mountProjectMomentumStopgapRoutes as mount2 } from '../../src/server/projectMomentumStopgapRoutes.js';

const KEY = 'telegram:150870';
const TOKEN = 'test-token';
const MIN = 60_000;
const NOW = 1_800_000_000_000;

const node: MomentumUnionEntry = { origin: 'm1', data: { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'n', op: 'put', hlc: { physical: NOW - 30 * MIN, logical: 0, node: 'm1' }, body: { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'high', dependsOn: [] } } };
const fresh = (verdict: string): MomentumUnionEntry => ({ origin: 'm1', data: { recordType: 'momentum-freshness', writerRole: 'server', conversationKey: KEY, recordKey: 'f', op: 'put', hlc: { physical: NOW - 5 * MIN, logical: 0, node: 'm1' }, body: { conversationKey: KEY, at: NOW - 5 * MIN, lastTurnEndAt: NOW - 20 * MIN, verdict, stalledNodes: ['n1'], nextAssessmentAt: NOW - MIN } } });
const heartbeat: MomentumUnionEntry = { origin: 'm1', data: { recordType: 'momentum-state', writerRole: 'server', conversationKey: 'momentum:agent', recordKey: 'h', op: 'put', hlc: { physical: NOW - 2 * MIN, logical: 0, node: 'm1' }, body: { kind: 'heartbeat', at: new Date(NOW - 2 * MIN).toISOString(), passComplete: true } } };

function app(opts: { watch?: import('../../src/server/projectMomentumStopgapRoutes.js').StopgapRouteDeps['watch']; enabled?: boolean; ready?: boolean; entries?: MomentumUnionEntry[]; complete?: boolean; turnState?: 'running' | 'idle' | 'unknown'; applied?: WakeRequestPlan[]; applyOutcome?: string; paused?: boolean | 'throws' }) {
  const a = express();
  a.use(express.json());
  const router = express.Router();
  mountProjectMomentumStopgapRoutes(router, {
    watch: opts.watch,
    enabled: () => opts.enabled ?? true,
    ready: () => opts.ready ?? true,
    bearerOk: (req) => req.header('authorization') === `Bearer ${TOKEN}`,
    readUnion: () => ({ complete: opts.complete ?? true, entries: opts.entries ?? [] }),
    intervalMs: 3 * MIN,
    turnState: async () => opts.turnState ?? 'idle',
    isOwnerPaused: () => { if (opts.paused === 'throws') throw new Error('x'); return opts.paused === true; },
    apply: (_k, plan) => { opts.applied?.push(plan); return { outcome: opts.applyOutcome ?? 'emitted' }; },
    now: () => NOW,
  });
  a.use(router);
  return a;
}
const auth = { Authorization: `Bearer ${TOKEN}` };

describe('stopgap routes', () => {
  it('refuse a caller without the bearer token', async () => {
    expect((await request(app({})).get('/work/projects/momentum/enrolled')).status).toBe(401);
    expect((await request(app({})).post(`/work/projects/${KEY}/momentum/wake-request`).send({ idleStartMs: NOW })).status).toBe(401);
  });

  it('off: an empty enrolled list, and the wake request answers 503 so the stopgap wakes directly', async () => {
    const off = app({ enabled: false, entries: [node] });
    expect((await request(off).get('/work/projects/momentum/enrolled').set(auth)).body).toEqual({ enabled: false, keys: [] });
    expect((await request(off).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN })).status).toBe(503);
  });

  it('lists enrolled projects and server-computed coverage', async () => {
    const a = app({ entries: [node, fresh('stalled'), heartbeat] });
    expect((await request(a).get('/work/projects/momentum/enrolled').set(auth)).body).toEqual({ enabled: true, keys: [KEY] });
    const c = (await request(a).get('/work/projects/momentum/coverage').set(auth)).body;
    expect(c).toMatchObject({ enabled: true, heartbeatAgeMs: 2 * MIN, projects: [{ key: KEY, overdueMs: MIN }] });
  });

  it('an incomplete union is 503, never an empty “nothing enrolled”', async () => {
    expect((await request(app({ entries: [node], complete: false })).get('/work/projects/momentum/enrolled').set(auth)).status).toBe(503);
  });

  it('a wake request opens an episode only when the stall rule holds', async () => {
    const applied: WakeRequestPlan[] = [];
    const ok = await request(app({ entries: [node, fresh('stalled')], applied })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN });
    expect(ok.status).toBe(200);
    expect(ok.body.action).toBe('open-episode');
    expect(applied).toHaveLength(1);
    expect((await request(app({ entries: [node, fresh('progress')] })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN })).status).toBe(409);
    expect((await request(app({ entries: [node, fresh('stalled')], turnState: 'running' })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN })).body).toEqual({ error: 'turn-running' });
    expect((await request(app({ entries: [fresh('stalled')] })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN })).body).toEqual({ error: 'not-enrolled' });
  });

  it('an unknown turn state (another machine) refuses; already-sent is 409 so the stopgap never wakes twice', async () => {
    expect((await request(app({ entries: [node, fresh('stalled')], turnState: 'unknown' })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN })).body).toEqual({ error: 'turn-state-unknown' });
    const r = await request(app({ entries: [node, fresh('stalled')], applyOutcome: 'already-sent' })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN, alreadyWoken: true });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('already-sent');
  });

  it('an owner-paused (or unreadable-pause) project answers owner-paused before any other refusal, and nothing is applied', async () => {
    for (const paused of [true, 'throws'] as const) {
      const applied: WakeRequestPlan[] = [];
      const r = await request(app({ entries: [node, fresh('stalled')], turnState: 'unknown', paused, applied })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN, alreadyWoken: true });
      expect(r.status).toBe(409);
      expect(r.body.error).toBe('owner-paused');
      expect(applied).toHaveLength(0);
    }
    // Even when Momentum can't answer (union incomplete, or not running here): a 503 would make the stopgap wake directly.
    for (const o of [{ complete: false }, { ready: false }]) {
      const r = await request(app({ entries: [node, fresh('stalled')], paused: true, ...o })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: NOW - 20 * MIN });
      expect(r.status).toBe(409);
      expect(r.body.error).toBe('owner-paused');
    }
  });

  it('flag on but Momentum not running here is 503 (unknown), never "off"', async () => {
    expect((await request(app({ entries: [node], ready: false })).get('/work/projects/momentum/enrolled').set(auth)).status).toBe(503);
  });

  it('refuses a malformed key or request', async () => {
    expect((await request(app({ entries: [node] })).post('/work/projects/bogus/momentum/wake-request').set(auth).send({ idleStartMs: NOW })).status).toBe(400);
    expect((await request(app({ entries: [node] })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: 'soon' })).status).toBe(400);
  });
});

describe('priority register route', () => {
  function regApp(opts: { available: boolean; throws?: boolean; review?: boolean }) {
    const a = express2(); const router = express2.Router();
    mount2(router, {
      enabled: () => true, ready: () => true, bearerOk: (req) => req.header('authorization') === `Bearer ${TOKEN}`,
      readUnion: () => ({ complete: true, entries: [] }), intervalMs: 3 * MIN, turnState: async () => 'idle', apply: () => ({ outcome: 'noop' }),
      priorities: () => { if (opts.throws) throw new Error('x'); return { available: opts.available, priorities: new Map([['telegram:1', { conversationKey: 'telegram:1', priority: 'high', confirmedAt: '2026-11-28T10:00:00.000Z' }]]), projects: [{ conversationKey: 'telegram:1', title: 'A' }, { conversationKey: 'telegram:2', title: 'B' }] }; },
      purposeReview: () => (opts.review ? { folder: 'alignment-20261128', reviewedAt: NOW, results: new Map([['telegram:2', { conversationKey: 'telegram:2', id: 'b', rating: 'drifting', verdict: 'partly', nextDeliverable: null, source: 'alignment-20261128/b.json', reviewedAt: NOW }]]) } : null),
      now: () => NOW,
    });
    a.use(router); return a;
  }
  it('lists each project with its priority and latest purpose-review rating', async () => {
    const r = await request(regApp({ available: true, review: true })).get('/work/projects/momentum/priorities').set(auth);
    expect(r.status).toBe(200);
    expect(r.body.rows.map((x: { label: string }) => x.label)).toEqual(['High (set 2026-11-28)', 'Normal (not set)']);
    expect(r.body.rows[1].purposeReview).toMatchObject({ rating: 'drifting', source: 'alignment-20261128/b.json' });
  });
  it('before PR 3678 every row says not available yet; an unreadable register is 503', async () => {
    expect((await request(regApp({ available: false })).get('/work/projects/momentum/priorities').set(auth)).body.rows[0].label).toBe('priority not available yet');
    expect((await request(regApp({ available: true, throws: true })).get('/work/projects/momentum/priorities').set(auth)).status).toBe(503);
    expect((await request(regApp({ available: true })).get('/work/projects/momentum/priorities')).status).toBe(401);
  });
});


it('protects coverage and prefers the active node without enrolling or waking shared projects', async () => {
  const shared = 'telegram:711';
  const topic = (conversationKey: string) => ({ conversationKey, title: 'Garden' });
  const entry = { goal: 'Harvest', goalOrigin: 'proposed-by-us', origin: 'yours', steps: [{ words: 'Pick', due: null }] };
  let reads = 0;
  const applied: WakeRequestPlan[] = [];
  const a = app({ entries: [node, fresh('stalled'), heartbeat], applied, watch: {
    visible: id => id !== 719,
    registry: () => ({ topics: [topic(KEY), topic(shared), topic('telegram:719')], couldNotCheck: [] }),
    milestones: async () => {
      reads++;
      return { schemaVersion: 1, projects: { [KEY]: entry, [shared]: entry, 'telegram:719': { ...entry, goal: 'Hidden' } } };
    },
    measurement: () => undefined,
  } });
  const url = '/work/projects/momentum/coverage';
  expect((await request(a).get(url)).status).toBe(401);
  expect(reads).toBe(0);
  const c = (await request(a).get(url).set(auth)).body;
  expect(c.watch).toMatchObject({ watched: 2, missing: 0, projects: [
    { key: KEY, source: 'native', step: { nodeId: 'n1' }, lastAssessmentAt: NOW - 5 * MIN },
    { key: shared, source: 'shared', step: { words: 'Pick', origin: 'yours' } },
  ] });
  expect(c.watch.projects[0].step).not.toHaveProperty('origin');
  expect(JSON.stringify(c)).not.toMatch(/Hidden|telegram:719/);
  expect(c.projects).toEqual([{ key: KEY, nextAssessmentAt: NOW - MIN, overdueMs: MIN }]);
  expect(c.heartbeatAgeMs).toBe(2 * MIN);
  expect((await request(a).get('/work/projects/momentum/enrolled').set(auth)).body.keys).toEqual([KEY]);
  expect(reads).toBe(1);
  expect(applied).toEqual([]);
});

it('retains native coverage when shared milestones cannot be read', async () => {
  const a = app({ entries: [node], watch: {
    visible: id => id !== 719,
    registry: () => ({ topics: [KEY, 'telegram:716'].map(conversationKey => ({ conversationKey, title: null })), couldNotCheck: [] }),
    milestones: async () => { throw Error('file unavailable'); }, measurement: () => undefined,
  } });
  const c = (await request(a).get('/work/projects/momentum/coverage').set(auth)).body;
  expect(c.watch).toMatchObject({ watched: 1, missing: null, couldNotCheck: ['the shared milestones'],
    projects: [{ source: 'native' }, { source: 'unreadable' }] });
});

it('keeps an earlier native assessment off the shared step after the last node finishes', async () => {
  const { acceptanceHash, validateNodeRevision } = await import('../../src/core/ProjectMomentumRecords.js');
  const done = { origin: node.origin, data: { ...node.data, recordType: 'done-judgment', writerRole: 'judge', recordKey: 'finished',
    body: { nodeId: 'n1', kind: 'done', verdict: 'done', acceptanceHash: acceptanceHash(validateNodeRevision(node.data.body)) } } };
  const a = app({ entries: [node, fresh('stalled'), done], watch: {
    visible: () => true,
    registry: () => ({ topics: [{ conversationKey: KEY, title: null }], couldNotCheck: [] }),
    milestones: async () => ({ schemaVersion: 1, projects: { [KEY]: { origin: 'yours', steps: [{ words: 'Pick' }] } } }),
    measurement: () => undefined,
  } });
  const c = (await request(a).get('/work/projects/momentum/coverage').set(auth)).body;
  expect(c.watch).toHaveProperty('projects');
  expect(c.watch.projects[0]).toMatchObject({ source: 'shared', lastAssessmentAt: null });
  expect(c.projects[0].nextAssessmentAt).toBe(NOW - MIN);
});

it('only folds earlier topics into visible active homes and preserves pending decisions', async () => {
  const topic = (id: number) => ({ conversationKey: 'telegram:' + id, title: null });
  const a = app({ watch: {
    registry: () => ({ topics: [...[721, 722, 723, 724, 725, 728].map(topic), { ...topic(727), paused: { at: null } }], couldNotCheck: [],
      partOf: new Map([['telegram:721', 'telegram:722'], ['telegram:723', 'telegram:724'], ['telegram:725', 'telegram:727'], ['telegram:728', 'telegram:722']]) }),
    tracked: () => [],
    boardFor: () => ({ status: 200, body: { lanes: [{ lane: 'waiting-on-you', cards: [{ id: 'harvest', projectKey: 'telegram:728' }] }] } }),
    visible: id => id !== 724, milestones: async () => ({ schemaVersion: 1, projects: {} }), measurement: () => undefined,
  } });
  const c = (await request(a).get('/work/projects/momentum/coverage').set(auth)).body;
  expect(c.watch).toHaveProperty('projects');
  expect(c.watch.projects.map((p: { key: string }) => p.key)).toEqual(['telegram:722', 'telegram:723', 'telegram:725', 'telegram:728']);
  expect(c.watch.missing).toBe(4);
  expect(c.watch.couldNotCheck).toEqual([]);
});

it('withholds the entire watch when the audience cannot be established', async () => {
  for (const visible of [undefined, () => undefined, () => { throw Error('unavailable'); }]) {
    const a = app({ watch: {
      registry: () => ({ topics: [{ conversationKey: KEY, title: null }], couldNotCheck: [] }),
      visible: visible!, milestones: async () => ({ schemaVersion: 1, projects: {} }), measurement: () => undefined,
    } });
    const c = (await request(a).get('/work/projects/momentum/coverage').set(auth)).body;
    expect(c.watch).toEqual({ watched: null, missing: null, projects: [], couldNotCheck: ['who can see the projects'] });
  }
});
