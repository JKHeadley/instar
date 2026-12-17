// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2: POST /local-verify/queue/cancel-run through the real router (createRoutes + a real
 * LocalVerifyService on a temp state dir; only the run child and gh are fakes). The owner's
 * verified console session is required: the Bearer-trusted `by` label alone is refused.
 */

import { failedMainLookup } from '../helpers/mainCommitFixture.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalVerifyService } from '../../src/localVerify/LocalVerifyService.js';
import { parseCancelRunBody } from '../../src/localVerify/localVerifyRoutes.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const sha = (c: string) => c.repeat(40);
const SESSION = 'owner-session-value';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-cancel-run-route.test.ts' }); });

function setup(opts: { controls?: boolean; session?: boolean; lookup?: ReturnType<typeof failedMainLookup> } = {}) {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvcancel-')));
  dirs.push(stateDir);
  const lvDir = path.join(stateDir, 'state', 'local-verify');
  fs.mkdirSync(lvDir, { recursive: true });
  fs.writeFileSync(path.join(lvDir, 'main-health.json'), JSON.stringify({ v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-11-18T00:00:00.000Z' }));
  const kills: Array<{ pgid: number; signal: string }> = [];
  const children: Array<{ resolve: (x: { status: number | null; signal: string | null }) => void }> = [];
  const svc = new LocalVerifyService({
    repo: 'JKHeadley/instar', stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/instar/dist/localVerify/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false,
  }, {
    prView: async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/x', headRefOid: sha('a'), baseRefName: 'main', baseRefOid: sha('b') }),
    commitInfo: opts.lookup?.commitInfo ?? (async (c) => ({ subject: 'chore: release v1.2.3 [skip ci]', parents: [sha('b')], tree: c,
      files: [{ filename: 'package-lock.json' }], releaseDelta: '1'.repeat(64) })),
    isPrOpen: async () => true, baseHead: async () => sha('b'),
    spawnRun: () => {
      let resolve!: (x: { status: number | null; signal: string | null }) => void;
      const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { resolve = r; });
      children.push({ resolve });
      return { pid: 91_000 + children.length, exited };
    },
    isGroupAlive: () => false,
    killGroup: (g, s) => { kills.push({ pgid: g, signal: s }); },
    readProcessArgs: async () => null,
    foreignSuiteHolders: () => [],
    suiteCapacity: () => 1,
    setTimer: () => {},
  });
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
    ...(opts.session === false ? {} : { verifyDashboardOperatorSession: (t: string | undefined) => t === SESSION }),
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  const audits = () => fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown> & { event: string });
  return { svc, a, kills, audits };
}

const cancel = (a: express.Express, body: unknown, session?: string) => {
  const r = request(a).post('/local-verify/queue/cancel-run');
  return (session ? r.set('X-Instar-Operator-Session', session) : r).send(body as object);
};

describe('POST /local-verify/queue/cancel-run (the real router)', () => {
  it('the owner session cancels the exact running attempt; the attemptRef comes from GET /local-verify', async () => {
    const s = setup();
    expect((await request(s.a).post('/local-verify').send({ pr: 1 })).status).toBe(202);
    const ref = (await request(s.a).get('/local-verify')).body.inFlight.attemptRef as string;
    expect(ref).toMatch(/^[0-9a-f]{16}$/);
    const r = await cancel(s.a, { pr: 1, attemptRef: ref, by: 'echo-turns', reason: 'stale base' }, SESSION);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, pr: 1, headSha: sha('a'), attemptRef: ref, cancelled: true });
    expect(s.kills).toEqual([{ pgid: 91_001, signal: 'SIGTERM' }]);
    expect(s.audits().find((x) => x.event === 'operator-cancel')).toMatchObject({ actor: 'owner', by: 'echo-turns', pr: 1, attemptRef: ref });
    // A second cancel of the same (now stale) attempt: 409.
    expect((await cancel(s.a, { pr: 1, attemptRef: ref, by: 'echo-turns', reason: 'again' }, SESSION)).body).toEqual({ ok: false, code: 'stale-attempt' });
  });

  it('the Bearer-trusted `by` label alone is refused (401); a wrong session too; no session seam is 503', async () => {
    const s = setup();
    await request(s.a).post('/local-verify').send({ pr: 1 });
    const ref = (await request(s.a).get('/local-verify')).body.inFlight.attemptRef as string;
    expect((await cancel(s.a, { pr: 1, attemptRef: ref, by: 'owner', reason: 'r' })).status).toBe(401);
    expect((await cancel(s.a, { pr: 1, attemptRef: ref, by: 'owner', reason: 'r' }, 'forged')).status).toBe(401);
    expect(s.kills).toEqual([]);
    const n = setup({ session: false });
    expect((await cancel(n.a, { pr: 1, attemptRef: ref, by: 'owner', reason: 'r' }, SESSION)).status).toBe(503);
  });

  it('a stale reference is 409, a bad body 400, and queue controls off 404', async () => {
    const s = setup();
    await request(s.a).post('/local-verify').send({ pr: 1 });
    expect((await cancel(s.a, { pr: 1, attemptRef: 'f'.repeat(16), by: 'x', reason: 'r' }, SESSION)).status).toBe(409);
    expect((await cancel(s.a, { pr: 1, attemptRef: 'TOKEN', by: 'x', reason: 'r' }, SESSION)).status).toBe(400);
    expect((await cancel(s.a, { pr: 1, attemptRef: 'f'.repeat(16), by: 'x', reason: 'r', force: true }, SESSION)).status).toBe(400);
    expect(s.kills).toEqual([]);
    const off = setup({ controls: false });
    expect((await cancel(off.a, { pr: 1, attemptRef: 'f'.repeat(16), by: 'x', reason: 'r' }, SESSION)).status).toBe(404);
  });

  it('parseCancelRunBody bounds every field', () => {
    expect(parseCancelRunBody({ pr: 1, attemptRef: 'a'.repeat(16), by: 'x', reason: 'r' })).toEqual({ ok: true, pr: 1, attemptRef: 'a'.repeat(16), by: 'x', reason: 'r' });
    expect(parseCancelRunBody({ pr: 0, attemptRef: 'a'.repeat(16), by: 'x', reason: 'r' }).ok).toBe(false);
    expect(parseCancelRunBody({ pr: 1, attemptRef: 'a'.repeat(16), by: 'x' }).ok).toBe(false);
    expect(parseCancelRunBody({ pr: 1, attemptRef: 'a'.repeat(16), by: 'x', reason: 'r'.repeat(501) }).ok).toBe(false);
  });
});

it('keeps the exact running attempt visible across a proven release', async () => {
  const s = setup();
  expect((await request(s.a).post('/local-verify').send({ pr: 1 })).status).toBe(202);
  const ref = (await request(s.a).get('/local-verify')).body.inFlight.attemptRef;
  expect(ref).toMatch(/^[a-f0-9]{16}$/);
  s.svc.noteMainHead(sha('c'), false);
  await s.svc.settle();
  expect((await request(s.a).get('/local-verify')).body.inFlight.attemptRef).toBe(ref);
  expect(s.audits().some(row => row.event === 'stale-base-kept' && row.reason === 'release-only')).toBe(true);
  expect(s.kills).toEqual([]);
});

it.each([true, false])('retains the full check and only categorical audit rows (persistent gateway=%s)', async persistent => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'main-read-'));
  dirs.push(dir);
  const lookup = failedMainLookup(dir, persistent);
  const s = setup({ lookup });
  await s.svc.boot();
  s.svc.noteMainHead(sha('b'));
  await s.svc.settle();
  const status = await request(s.a).get('/local-verify');
  expect(status.status).toBe(200);
  expect(lookup.calls()).toBe(persistent ? 2 : 1);
  const rows = s.audits();
  expect(rows.filter(r => r.event === 'main-commit-read').map(r => r.category))
    .toEqual(persistent ? ['gateway', 'gateway'] : ['cli']);
  expect(rows.some(r => r.event === 'main-queued' && r.headSha === sha('b'))).toBe(true);
  expect(JSON.stringify([status.body, rows])).not.toContain('PRIVATE_');
  expect(s.kills).toEqual([]);
  s.svc.shutdown();
});
