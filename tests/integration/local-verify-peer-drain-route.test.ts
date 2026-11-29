// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2 integration tests for the Local Verify peer drain over the real HTTP pipeline (supertest +
 * createRoutes + a real LocalVerifyService on a temp state dir; gh and the child process are fakes).
 * Spec docs/specs/local-verify-peer-drain.md D3: set (timed / no end), lift, the answer's fields
 * (holdsRun, localBusy, busyReasons, windowOpen), the persisted record, 400s, the 403 through the
 * tunnel, the peer status showing the drain, and the route working with the peer role off.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, type PrView } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import { peerDrainPath } from '../../src/localVerify/peerDrain.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-peer-drain-route.test.ts' }); });

function baseCtx(stateDir: string, over: Partial<RouteContext>): RouteContext {
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null,
    startTime: new Date(),
    ...over,
  } as never;
}

function view(): PrView {
  return { author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b') };
}

function setup(opts: { peerRole?: boolean } = {}) {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvdrain-int-')));
  dirs.push(stateDir);
  const lvDir = path.join(stateDir, 'state', 'local-verify');
  fs.mkdirSync(lvDir, { recursive: true });
  fs.writeFileSync(path.join(lvDir, 'main-health.json'), JSON.stringify({
    v: 1, machineId: 'peer1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-11-29T00:00:00.000Z',
  }));
  const svc = new LocalVerifyService({
    repo: 'JKHeadley/instar', stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'peer1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, {
    prView: async () => view(), isPrOpen: async () => true, baseHead: async () => sha('b'),
    spawnRun: () => ({ pid: 91_001, exited: new Promise(() => {}) }),
    isGroupAlive: () => false, killGroup: () => {}, readProcessArgs: async () => null,
    foreignSuiteHolders: () => [], signal: () => {}, clearSignal: () => {},
    selfMemoryPressure: () => null, reapLeftovers: async () => ({ matched: 0, killed: 0, sample: [] }),
    tempRoot: () => '/private/tmp', setTimer: () => {},
  });
  if (opts.peerRole !== false) svc.setPeerWiring({ peerRoleEnabled: () => true });
  const audits = () => {
    try { return fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { event: string }); }
    catch { return []; }
  };
  return { stateDir, svc, audits };
}

function app(ctx: RouteContext): express.Express {
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  return a;
}

const body = { minutes: 30, reason: 'exclusive window for a hand-run test', requestedBy: 'echo-machine-stewardship' };

describe('POST/GET /local-verify/peer-drain (integration, the real router)', () => {
  it('sets a timed drain, persists it, answers with the window fields, shows it in peer-status, and lifts it', async () => {
    const s = setup();
    const a = app(baseCtx(s.stateDir, { localVerify: s.svc }));
    const set = await request(a).post('/local-verify/peer-drain').send(body);
    expect(set.status).toBe(200);
    expect(set.body.draining).toMatchObject({ reason: body.reason, setBy: 'echo-machine-stewardship' });
    expect(typeof set.body.draining.until).toBe('string');
    expect(set.body).toMatchObject({ holdsRun: null, localBusy: false, busyReasons: [], windowOpen: true, isLeaseHolder: false });
    expect(JSON.parse(fs.readFileSync(peerDrainPath(s.stateDir), 'utf-8'))).toMatchObject({ v: 1, reason: body.reason, setBy: 'echo-machine-stewardship' });
    const ps = await request(a).get('/local-verify/peer-status');
    expect(ps.status).toBe(200);
    expect(ps.body.slotBusy).toBe(true);
    expect(ps.body.draining).toMatchObject({ reason: body.reason });
    const got = await request(a).get('/local-verify/peer-drain');
    expect(got.body.windowOpen).toBe(true);
    const lift = await request(a).post('/local-verify/peer-drain').send({ lift: true });
    expect(lift.status).toBe(200);
    expect(lift.body.draining).toBeNull();
    expect(lift.body.windowOpen).toBe(false);
    expect(fs.existsSync(peerDrainPath(s.stateDir))).toBe(false);
    const events = s.audits().map((e) => e.event);
    expect(events).toContain('peer-drain-set');
    expect(events).toContain('peer-drain-lifted');
    const after = await request(a).get('/local-verify/peer-status');
    expect(after.body.slotBusy).toBe(false);
    expect('draining' in after.body).toBe(false);
  });

  it('a drain with no end, then a run offered to the drained peer is refused peer-busy', async () => {
    const s = setup();
    const a = app(baseCtx(s.stateDir, { localVerify: s.svc }));
    const set = await request(a).post('/local-verify/peer-drain').send({ reason: 'until lifted', requestedBy: 'stewardship' });
    expect(set.status).toBe(200);
    expect(set.body.draining.until).toBeNull();
    const ans = await s.svc.peerRun({ attemptId: 'a'.repeat(32), pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: computePolicyHash(), coordinatorMachineId: 'coord', leaseEpoch: 7 }, { holdsLease: false, holderMachineId: 'coord' });
    expect(ans).toEqual({ ok: false, reason: 'peer-busy' });
  });

  it('a run already held shows in holdsRun and keeps the window closed', async () => {
    const s = setup();
    const a = app(baseCtx(s.stateDir, { localVerify: s.svc }));
    const ok = await s.svc.peerRun({ attemptId: 'c'.repeat(32), pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', verifierVersion: '1.0.0', policyHash: computePolicyHash(), coordinatorMachineId: 'coord', leaseEpoch: 7 }, { holdsLease: false, holderMachineId: 'coord' });
    expect(ok).toEqual({ ok: true, attemptId: 'c'.repeat(32) });
    const set = await request(a).post('/local-verify/peer-drain').send(body);
    expect(set.body.holdsRun).toEqual({ attemptId: 'c'.repeat(32), pr: 1 });
    expect(set.body.windowOpen).toBe(false);
  });

  it('counts a running or queued borrowed-helper slice as the machine in use', async () => {
    const s = setup();
    const a = app(baseCtx(s.stateDir, { localVerify: s.svc, localVerifyHelper: { get: () => ({ busyNow: () => true }) } as never }));
    const set = await request(a).post('/local-verify/peer-drain').send(body);
    expect(set.body.busyReasons).toContain('helper-slice');
    expect(set.body.windowOpen).toBe(false);
  });

  it('refuses a malformed body (400), a call through the tunnel (403), and works with the peer role off', async () => {
    const s = setup({ peerRole: false });
    const a = app(baseCtx(s.stateDir, { localVerify: s.svc }));
    expect((await request(a).post('/local-verify/peer-drain').send({ minutes: 5 })).status).toBe(400);
    expect((await request(a).post('/local-verify/peer-drain').send({ ...body, minutes: 99999 })).status).toBe(400);
    expect((await request(a).post('/local-verify/peer-drain').set('cf-connecting-ip', '203.0.113.9').send(body)).status).toBe(403);
    expect(fs.existsSync(peerDrainPath(s.stateDir))).toBe(false);
    expect((await request(a).post('/local-verify/peer-drain').send(body)).status).toBe(200);
  });

  it('answers 503 without a Local Verify service', async () => {
    const s = setup();
    const a = app(baseCtx(s.stateDir, {}));
    expect((await request(a).post('/local-verify/peer-drain').send(body)).status).toBe(503);
  });
});
