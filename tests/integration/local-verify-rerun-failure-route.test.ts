// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2: POST /local-verify/queue/rerun-failure through the real router behind the real Bearer
 * middleware (createRoutes + a real LocalVerifyService on a temp state dir; only the run child
 * and gh are fakes). The recorded answer of POST /local-verify carries the failure's reference;
 * the rerun route uses the existing queue-control authority (Bearer, the switch, the lease).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalVerifyService } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../src/localVerify/record.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { waitFor } from '../helpers/setup.js';

const AUTH = 'rerun-route-test-token';
const bearer = { Authorization: `Bearer ${AUTH}` };
const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
const services: LocalVerifyService[] = [];
afterEach(() => {
  for (const s of services.splice(0)) { try { s.shutdown(); } catch { /* already stopped */ } }
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-rerun-failure-route.test.ts' });
});

const READERS = [
  { name: 'decision-card', verdict: 'unrelated', rationale: 'diagnostic framing lines only' },
  { name: 'echo-turns', verdict: 'unrelated', rationale: 'the failing file does not import the change' },
];

function setup(opts: { controls?: boolean } = {}) {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrerunroute-')));
  dirs.push(stateDir);
  const lvDir = path.join(stateDir, 'state', 'local-verify');
  fs.mkdirSync(lvDir, { recursive: true });
  fs.writeFileSync(path.join(lvDir, 'main-health.json'), JSON.stringify({ v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-12-12T00:00:00.000Z' }));
  let head = sha('a');
  const children: Array<{ resultPath: string; resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const svc = new LocalVerifyService({
    repo: 'JKHeadley/instar', stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, {
    prView: async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: head, baseRefName: 'main', baseRefOid: sha('b') }),
    isPrOpen: async () => true, baseHead: async () => sha('b'),
    spawnRun: (a) => {
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      children.push({ resultPath: a.args[a.args.indexOf('--result') + 1], resolve });
      return { pid: 92_000 + children.length, exited };
    },
    isGroupAlive: () => false,
    killGroup: () => {},
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    setTimer: () => {},
  });
  services.push(svc);
  svc.setQueueControlsEnabled(() => opts.controls ?? true);
  const ctx = {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify: svc, startTime: new Date(),
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(authMiddleware(AUTH));
  a.use(createRoutes(ctx));
  const finishFailure = async (i: number) => {
    const record: LocalVerifyRecord = {
      repo: 'JKHeadley/instar', pr: 1, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
      lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 2, failed: 1, skipped: 0, todo: 0, seconds: 1 }],
      nodeVersion: 'v24', machineId: 'm1', startedAt: `2026-12-13T0${i}:00:00.000Z`, finishedAt: `2026-12-13T0${i}:30:00.000Z`,
      outcome: 'failure', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
      verifierVersion: '1.0.0', policyHash: computePolicyHash(),
    };
    fs.writeFileSync(children[i].resultPath, JSON.stringify({ kind: 'record', record, reasons: [], overlaps: [], keptWorktree: null }));
    children[i].resolve({ status: 0, signal: null });
    await waitFor(() => svc.snapshot().inFlight === null);
  };
  return { svc, a, children, finishFailure, setHead: (h: string) => { head = h; } };
}

const rerun = (a: express.Express, body: unknown, auth = true) => {
  const r = request(a).post('/local-verify/queue/rerun-failure');
  return (auth ? r.set(bearer) : r).send(body as object);
};

describe('POST /local-verify/queue/rerun-failure (the real router)', () => {
  it('the recorded answer names the failure; the rerun is admitted once (202), a repeat returns the admission, a second red closes it', async () => {
    const s = setup();
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).status).toBe(202);
    await waitFor(() => s.children.length === 1);
    await s.finishFailure(0);
    const recorded = await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 });
    expect(recorded.status).toBe(200);
    expect(recorded.body).toMatchObject({ ok: true, status: 'recorded', failureRerun: 'not-spent', record: { outcome: 'failure' } });
    const ref = recorded.body.failureRef as string;
    expect(ref).toMatch(/^[0-9a-f]{16}$/);
    expect(s.children).toHaveLength(1); // the recorded answer runs nothing

    const body = { pr: 1, headSha: sha('a'), failureRef: ref, by: 'echo-increasing-throughput', reason: 'two readers: unrelated', readers: READERS };
    const first = await rerun(s.a, body);
    expect(first.status).toBe(202);
    expect(first.body).toMatchObject({ ok: true, status: 'admitted', failureRef: ref, admission: { counts: 'first-pass-rerun' } });
    expect((await rerun(s.a, body)).body).toMatchObject({ ok: true, status: 'already-admitted' });
    await waitFor(() => s.children.length === 2);
    const list = (await request(s.a).get('/local-verify').set(bearer)).body.failureReruns as Array<Record<string, unknown>>;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ pr: 1, failureRef: ref, by: 'echo-increasing-throughput' });

    await s.finishFailure(1);
    const spent = await rerun(s.a, body);
    expect(spent.status).toBe(409);
    expect(spent.body).toMatchObject({ ok: false, code: 'rerun-spent' });
    expect((await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).body).toMatchObject({ status: 'recorded', failureRerun: 'spent' });
    expect(s.children).toHaveLength(2);
  });

  it('authorization: no Bearer is 401, controls off is 404, a bad body or the force flag is 400, a moved head is 409', async () => {
    const s = setup();
    await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 });
    await waitFor(() => s.children.length === 1);
    await s.finishFailure(0);
    const ref = (await request(s.a).post('/local-verify').set(bearer).send({ pr: 1 })).body.failureRef as string;
    const body = { pr: 1, headSha: sha('a'), failureRef: ref, by: 'echo-increasing-throughput', reason: 'r', readers: READERS };
    expect((await rerun(s.a, body, false)).status).toBe(401);
    expect((await rerun(s.a, { ...body, force: true })).status).toBe(400);
    expect((await rerun(s.a, { ...body, readers: [READERS[0]] })).status).toBe(400);
    s.setHead(sha('e'));
    const moved = await rerun(s.a, body);
    expect(moved.status).toBe(409);
    expect(moved.body).toMatchObject({ code: 'head-moved' });
    expect(s.children).toHaveLength(1);
    const off = setup({ controls: false });
    expect((await rerun(off.a, body)).status).toBe(404);
  });
});
