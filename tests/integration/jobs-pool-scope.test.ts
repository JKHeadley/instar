/**
 * GET /jobs?scope=pool — pool-wide jobs aggregation (WS4.3,
 * MULTI-MACHINE-SEAMLESSNESS-SPEC §WS4.3). READ-SIDE contract, both sides of
 * every boundary:
 *   - plain GET /jobs stays back-compatible ({ jobs, queue }), self-tagging
 *     machine identity only via scope=pool and exposing rejections separately;
 *   - scope=pool merges every reachable peer's jobs behind a REAL second HTTP
 *     server, tagging each with the peer's identity, local jobs tagged self;
 *   - a known-offline peer is skipped to a pool.failed entry WITHOUT waiting;
 *   - an unreachable peer degrades to a pool.failed entry — never a 500, local
 *     jobs still answer;
 *   - no-peers → local-only, enabled:true;
 *   - the F8 job-placement divergence detector flags an online peer that
 *     declares jobs but runs 0 locally (and a peer that returns 0 jobs).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { PoolPollCache } from '../../src/server/PoolPollCache.js';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { generateAgentToken, deleteAgentToken } from '../../src/messaging/AgentTokenManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PROJECT_NAME = 'jobs-pool-scope-test';
let AUTH = '';

interface JobSpec {
  slug: string;
  local?: boolean; // runsOnThisMachine
}

interface CtxOpts {
  jobs?: JobSpec[];
  schedulerless?: boolean;
  rejectedJobs?: unknown;
  meshSelfId?: string | null;
  capacities?: Record<string, { nickname?: string; online?: boolean }>;
  peers?: Array<{ machineId: string; url: string }>;
  pool?: boolean;
}

function buildScheduler(jobs: JobSpec[], rejectedJobs?: unknown): unknown {
  const localSet = new Set(jobs.filter((j) => j.local !== false).map((j) => j.slug));
  return {
    getJobs: () => jobs.map((j) => ({ slug: j.slug, cron: '0 * * * *', tags: [] })),
    getNextRunTimes: () => Object.fromEntries(jobs.map((j) => [j.slug, '2026-06-14T00:00:00Z'])),
    isJobLocal: (slug: string) => localSet.has(slug),
    getQueue: () => [],
    ...(rejectedJobs === undefined ? {} : { getRejectedJobs: () => rejectedJobs }),
  };
}

function buildCtx(tmpDir: string, opts: CtxOpts = {}): RouteContext {
  return {
    config: { projectName: PROJECT_NAME, projectDir: tmpDir, stateDir: path.join(tmpDir, '.instar'), port: 0, authToken: AUTH } as never,
    scheduler: opts.schedulerless ? null : (buildScheduler(opts.jobs ?? [], opts.rejectedJobs) as never),
    meshSelfId: opts.meshSelfId ?? null,
    machinePoolRegistry: (opts.pool ?? true)
      ? ({ getCapacity: (id: string) => opts.capacities?.[id] ?? null, getCapacities: () => [] } as never)
      : null,
    resolvePeerUrls: opts.peers ? () => opts.peers! : null,
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] } as never,
    sessionManager: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null, startTime: new Date(),
    mentorRunner: null, currentInboundByTopic: new Map(),
  } as unknown as RouteContext;
}

function mount(tmpDir: string, opts: CtxOpts = {}): express.Express {
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(buildCtx(tmpDir, opts)));
  return app;
}

const auth = () => ({ Authorization: `Bearer ${AUTH}` });

describe('GET /jobs — pool-wide aggregation (WS4.3)', () => {
  let tmpDir: string;
  let peerServer: http.Server | null = null;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-jobs-pool-'));
    AUTH = generateAgentToken(PROJECT_NAME);
  });
  afterEach(async () => {
    deleteAgentToken(PROJECT_NAME);
    if (peerServer) { await new Promise((r) => peerServer!.close(r)); peerServer = null; }
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'test-cleanup' });
  });

  async function listenPeer(jobs: JobSpec[], meshSelfId: string, rejectedJobs?: unknown): Promise<string> {
    const app = mount(tmpDir, { jobs, meshSelfId, rejectedJobs, capacities: { [meshSelfId]: { nickname: 'Mac Mini', online: true } } });
    peerServer = app.listen(0);
    await new Promise((r) => peerServer!.once('listening', r));
    const addr = peerServer!.address() as { port: number };
    return `http://127.0.0.1:${addr.port}`;
  }

  async function actionFixture(endpointOnly = false) {
    const calls: string[] = [];
    let silent = false;
    let refuse = false;
    const peer = express();
    peer.use(express.json());
    peer.get('/jobs', (_req, res) => {
      if (!silent) res.json({ jobs: [{ slug: 'sample', enabled: true }], rejectedJobs: [] });
    });
    peer.patch('/jobs/sample', (req, res) => {
      calls.push(String(req.body.enabled));
      if (refuse) res.status(409).json({ error: 'refused' });
      else res.json({ slug: 'sample', enabled: req.body.enabled });
    });
    peer.post('/jobs/sample/run', (_req, res) => {
      calls.push('run');
      if (refuse) {
        if (calls.length === 1) res.status(409).json({ error: 'Job is already running', internal: true });
        else res.status(429).json({ error: 'Too soon', retryAfterSeconds: 90, internal: true });
        return;
      }
      res.status(202).json({ status: 'accepted', result: 'queued' });
    });
    peerServer = peer.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => { peerServer!.once('listening', resolve); });
    const url = `http://127.0.0.1:${(peerServer.address() as { port: number }).port}`;
    const ctx = buildCtx(tmpDir, { meshSelfId: 'here', peers: [{ machineId: 'there', url }] });
    ctx.listPoolMachines = () => [{ machineId: 'there', lastKnownUrl: endpointOnly ? null : url }];
    if (endpointOnly) ctx.resolvePeerUrls = () => [{ machineId: 'there', url, kind: 'lan' }];
    ctx.poolPollCache = new PoolPollCache({ ttlMs: 60000 });
    const app = express();
    app.use(express.json(), createRoutes(ctx));
    const read = () => request(app).get('/jobs?scope=pool').set(auth()).expect(200);
    const act = (action: string, machineId = 'there') => request(app).post('/jobs/sample/remote-action').set(auth()).send({ machineId, action });
    return { app, calls, read, act, hang: () => { silent = true; }, refuse: () => { refuse = true; } };
  }

  it('requires owner approval before a job action on an endpoint-only machine', async () => {
    const f = await actionFixture(true);
    await request(f.app).post('/jobs/sample/remote-action').send({ machineId: 'there', action: 'disable' }).expect(403);
    expect(f.calls).toEqual([]);
    expect((await f.act('disable')).body).toMatchObject({ enabled: false });
    expect(f.calls).toEqual(['false']);
  });

  it('drops both job caches on a delivered switch before the machine goes silent', async () => {
    const f = await actionFixture();
    try {
      expect((await f.read()).body.jobs).toHaveLength(1);
      expect((await f.act('disable')).body).toMatchObject({ enabled: false, machineId: 'there' });
      f.hang();
      // The other computer stays silent for good; only the wait for its answer is shorter than the program's five seconds.
      const limit = AbortSignal.timeout.bind(AbortSignal);
      const waits = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => limit(ms === 5_000 ? 300 : ms));
      const { body } = await f.read();
      expect(waits).toHaveBeenCalledWith(5_000);
      expect(body.jobs).toEqual([]);
      expect(body.pool.failed).toMatchObject([{ machineId: 'there' }]);
      expect(f.calls).toEqual(['false']);
    } finally { vi.restoreAllMocks(); peerServer?.closeAllConnections(); }
  }, 15000);

  it('names a refused switch and keeps the previous job setting', async () => {
    const f = await actionFixture();
    await f.read();
    f.refuse();
    const answer = await f.act('disable');
    expect(answer.status).toBe(409);
    expect(answer.body.error).toContain('previous setting');
    expect((await f.read()).body.jobs).toMatchObject([{ enabled: true }]);
    expect(f.calls).toEqual(['false']);
  });

  it('reports a running job and the delay before another manual run without unrelated peer data', async () => {
    const f = await actionFixture();
    f.refuse();
    const busy = await f.act('run').expect(409);
    const early = await f.act('run').expect(429);
    expect(busy.body).toEqual({ machineId: 'there', error: 'Job is already running' });
    expect(early.body).toEqual({ machineId: 'there', error: 'Too soon', retryAfterSeconds: 90 });
    const { runStartWords } = await import('../../dashboard/console/schedule-model.js');
    expect(runStartWords(busy.status, busy.body).text).toBe('Already running.');
    expect(runStartWords(early.status, early.body).text).toContain('try again in');
  });

  it('admits only the owner and selected peer and never repeats a queued run', async () => {
    const f = await actionFixture();
    await request(f.app).post('/jobs/sample/remote-action').send({ machineId: 'there', action: 'run' }).expect(403);
    await f.act('delete').expect(400);
    await f.act('run', 'here').expect(400);
    await f.act('run', 'unknown').expect(404);
    expect((await f.act('enable').expect(200)).body.enabled).toBe(true);
    expect((await f.act('run').expect(202)).body.result).toBe('queued');
    expect(f.calls).toEqual(['true', 'run']);
  });

  it('uses the same runner in the category report and counts only runnable, enabled jobs as healthy', async () => {
    const jobs = [
      { slug: 'script-job-supervisor', enabled: true },
      { slug: 'active', enabled: true },
      { slug: 'rollback', enabled: true },
      { slug: 'disabled', enabled: false },
      { slug: 'ordinary', enabled: true },
      { slug: 'unavailable', enabled: true },
    ].map(job => ({ ...job, tags: ['cat:guardian'] }));
    const ctx = buildCtx(tmpDir, { jobs });
    Object.assign(ctx.scheduler!, {
      getJobs: () => jobs,
      isScriptRunnerJob: (job: JobSpec) => job.slug !== 'ordinary',
      scriptRunnersActiveFor: (slug: string) => slug === 'active' || slug === 'disabled',
      scriptRunnerConfiguredFor: (slug: string) => slug === 'unavailable' || slug === 'active' || slug === 'disabled',
      scriptCensusUnavailable: () => true,
      recentScriptOutputs: () => [],
      getRunHistory: () => ({ stats: () => null, getLastHandoff: () => null, query: () => ({ runs: [] }) }),
      getSkipLedger: () => ({ getSkipSummary: () => ({}), getWorkloadTrend: () => null }),
    });
    const app = express();
    app.use('/', createRoutes(ctx));
    const list = await request(app).get('/jobs').set(auth()).expect(200);
    const report = await request(app).get('/jobs/category-report/guardian').set(auth()).expect(200);
    expect(report.body.summary).toMatchObject({ totalJobs: 6, healthy: 3, disabled: 1, failing: 0 });
    const runners = (rows: { runner: string }[]) => rows.map(row => row.runner);
    expect(runners(report.body.jobs)).toEqual(['inactive', 'script', 'session-rollback', 'script', 'session', 'census-unavailable']);
    expect(runners(report.body.jobs)).toEqual(runners(list.body.jobs));

    // A previous failure stays visible in history, but cannot settle an unknown runner's health.
    Object.assign(ctx.state, {
      getJobState: (slug: string) => ['active', 'unavailable'].includes(slug) ? { consecutiveFailures: 2 } : null,
    });
    const later = await request(app).get('/jobs/category-report/guardian').set(auth()).expect(200);
    expect(later.body.summary).toMatchObject({ healthy: 2, failing: 1 });
    expect(later.body.jobs).toContainEqual(expect.objectContaining({
      slug: 'unavailable', runner: 'census-unavailable', state: expect.objectContaining({ consecutiveFailures: 2 }),
    }));
  });

  it('separates local and remote rejections from jobs and strips unexpected peer fields', async () => {
    const row = { index: 108, slug: 'signin-check', reason: 'invalid-required-paths' };
    const url = await listenPeer([], 'm_b', [
      { ...row, detail: '/private/path' },
      { index: 109, slug: '../bad', reason: '/private/reason' },
    ]);
    const app = mount(tmpDir, { meshSelfId: 'm_a', rejectedJobs: [], peers: [{ machineId: 'm_b', url }] });
    const res = await request(app).get('/jobs?scope=pool').set(auth()).expect(200);
    expect(res.body.jobs).toEqual([]);
    expect(res.body.count).toBe(0);
    expect(res.body.pool.rejectedJobsByMachine).toEqual({
      m_a: [], m_b: [row, { index: 109, reason: 'invalid-definition' }],
    });
  });

  it('keeps an indexless invalid-job-file row alongside indexed peer rows', async () => {
    const url = await listenPeer([], 'm_b', [
      { index: 3, slug: 'old-entry', reason: 'invalid-definition' },
      { slug: 'broken-manifest', reason: 'invalid-job-file' },
    ]);
    const app = mount(tmpDir, { meshSelfId: 'm_a', rejectedJobs: [], peers: [{ machineId: 'm_b', url }] });
    const res = await request(app).get('/jobs?scope=pool').set(auth()).expect(200);
    expect(res.body.pool.rejectedJobsByMachine.m_b).toEqual([
      { index: 3, slug: 'old-entry', reason: 'invalid-definition' },
      { slug: 'broken-manifest', reason: 'invalid-job-file' },
    ]);
  });

  it('marks a peer list unknown when an indexless row has another reason', async () => {
    const url = await listenPeer([], 'm_b', [{ slug: 'broken-manifest', reason: 'invalid-definition' }]);
    const app = mount(tmpDir, { meshSelfId: 'm_a', rejectedJobs: [], peers: [{ machineId: 'm_b', url }] });
    const res = await request(app).get('/jobs?scope=pool').set(auth()).expect(200);
    expect(res.body.pool.rejectedJobsByMachine.m_b).toBeNull();
  });

  it('does not count missing diagnostics from an older peer or an absent scheduler as clean', async () => {
    const url = await listenPeer([], 'm_old');
    const app = mount(tmpDir, { schedulerless: true, meshSelfId: 'm_a', peers: [{ machineId: 'm_old', url }] });
    const local = await request(app).get('/jobs').set(auth()).expect(200);
    expect(local.body.rejectedJobs).toBeNull();
    const pool = await request(app).get('/jobs?scope=pool').set(auth()).expect(200);
    expect(pool.body.pool.rejectedJobsByMachine).toEqual({ m_a: null, m_old: null });
  });

  it('plain GET /jobs stays { jobs, queue } and does NOT add the pool object', async () => {
    const app = mount(tmpDir, { jobs: [{ slug: 'j1' }], meshSelfId: 'm_a', capacities: { m_a: { nickname: 'Laptop', online: true } } });
    const res = await request(app).get('/jobs').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.jobs).toHaveLength(1);
    expect(res.body.jobs[0].slug).toBe('j1');
    expect(res.body.jobs[0].runsOnThisMachine).toBe(true);
    expect(res.body).toHaveProperty('queue');
    expect(res.body).not.toHaveProperty('pool');
  });

  it('scope=pool self-tags local jobs with this machine identity when wired', async () => {
    const app = mount(tmpDir, { jobs: [{ slug: 'j1' }], meshSelfId: 'm_a', capacities: { m_a: { nickname: 'Laptop', online: true } } });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.jobs[0].machineId).toBe('m_a');
    expect(res.body.jobs[0].machineNickname).toBe('Laptop');
    // Pre-change code had no scope=pool branch — plain GET ignored scope and
    // returned { jobs, queue } with NO machine tags / NO pool object.
    expect(res.body.pool).toMatchObject({ enabled: true, selfMachineId: 'm_a', peersQueried: 0, peersOk: 0 });
  });

  it('scope=pool merges a REAL peer\'s jobs, each tagged with the peer identity', async () => {
    const peerUrl = await listenPeer([{ slug: 'peer-job' }], 'm_b');
    const app = mount(tmpDir, {
      jobs: [{ slug: 'local-job' }],
      meshSelfId: 'm_a', capacities: { m_a: { nickname: 'Laptop', online: true }, m_b: { nickname: 'Mac Mini', online: true } },
      peers: [{ machineId: 'm_b', url: peerUrl }],
    });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.pool).toMatchObject({ enabled: true, selfMachineId: 'm_a', peersQueried: 1, peersOk: 1, failed: [] });
    const slugs = res.body.jobs.map((j: { slug: string }) => j.slug).sort();
    expect(slugs).toEqual(['local-job', 'peer-job']);
    const remote = res.body.jobs.find((j: { slug: string }) => j.slug === 'peer-job');
    expect(remote.machineId).toBe('m_b');
    expect(remote.machineNickname).toBe('Mac Mini');
    expect(remote.remote).toBe(true);
    // Both machines run their jobs locally → no divergence.
    expect(res.body.pool.divergences).toEqual([]);
  });

  it('an OFFLINE peer is skipped to a pool.failed entry without waiting (never a 500)', async () => {
    const app = mount(tmpDir, {
      jobs: [{ slug: 'l' }], meshSelfId: 'm_a',
      capacities: { m_a: { online: true }, m_off: { online: false } },
      peers: [{ machineId: 'm_off', url: 'http://127.0.0.1:1' }],
    });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.jobs).toHaveLength(1);
    expect(res.body.pool.peersOk).toBe(0);
    expect(res.body.pool.rejectedJobsByMachine.m_off).toBeNull();
    expect(res.body.pool.failed[0]).toMatchObject({ machineId: 'm_off', error: 'offline' });
  });

  it('an unreachable (unknown-state) peer degrades to failed, local jobs still answer', async () => {
    const app = mount(tmpDir, {
      jobs: [{ slug: 'l' }], meshSelfId: 'm_a', capacities: { m_a: { online: true } },
      peers: [{ machineId: 'm_dead', url: 'http://127.0.0.1:1' }],
    });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.jobs).toHaveLength(1);
    expect(res.body.pool.peersOk).toBe(0);
    expect(res.body.pool.failed[0].machineId).toBe('m_dead');
  });

  it('scope=pool with no peers answers local-only, enabled true', async () => {
    const app = mount(tmpDir, { jobs: [{ slug: 'l' }], meshSelfId: 'm_a', capacities: { m_a: { online: true } } });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.jobs).toHaveLength(1);
    expect(res.body.pool).toMatchObject({ enabled: true, peersQueried: 0, peersOk: 0 });
  });

  it('F8: flags an online peer that DECLARES jobs but runs 0 locally', async () => {
    // Peer returns jobs, but each has runsOnThisMachine:false (declared, not run here).
    const peerUrl = await listenPeer([{ slug: 'd1', local: false }, { slug: 'd2', local: false }], 'm_b');
    const app = mount(tmpDir, {
      jobs: [{ slug: 'l' }], meshSelfId: 'm_a',
      capacities: { m_a: { nickname: 'Laptop', online: true }, m_b: { nickname: 'Mac Mini', online: true } },
      peers: [{ machineId: 'm_b', url: peerUrl }],
    });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    const div = res.body.pool.divergences.find((d: { machineId: string }) => d.machineId === 'm_b');
    expect(div).toMatchObject({ machineId: 'm_b', machineNickname: 'Mac Mini', declared: 2, running: 0 });
    expect(div.reason).toContain('declares 2 jobs, running 0');
  });

  it('F8: a peer that returns ZERO jobs is NOT a divergence (no scheduler / no jobs is legitimate, not self-noise)', async () => {
    const peerUrl = await listenPeer([], 'm_b');
    const app = mount(tmpDir, {
      jobs: [{ slug: 'l' }], meshSelfId: 'm_a',
      capacities: { m_a: { nickname: 'Laptop', online: true }, m_b: { nickname: 'Mac Mini', online: true } },
      peers: [{ machineId: 'm_b', url: peerUrl }],
    });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    // m_b declares 0 jobs — legitimate (scheduler-less / none configured), NOT flagged.
    const div = res.body.pool.divergences.find((d: { machineId: string }) => d.machineId === 'm_b');
    expect(div).toBeUndefined();
  });

  it('scheduler-less self still answers a coherent scope=pool view (local empty)', async () => {
    const app = mount(tmpDir, { schedulerless: true, meshSelfId: 'm_a', capacities: { m_a: { online: true } } });
    const res = await request(app).get('/jobs').query({ scope: 'pool' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.jobs).toEqual([]);
    expect(res.body.pool).toMatchObject({ enabled: true, selfMachineId: 'm_a' });
  });
});
