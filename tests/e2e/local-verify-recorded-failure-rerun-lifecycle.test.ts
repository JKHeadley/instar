// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 lifecycle: the service built through buildLocalVerifyService and wireLocalVerifySwitches
 * (the functions server.ts calls), booted, served through the real routes. A recorded failure is
 * answered with its reference; the explicit rerun route is alive (202, not 404/503), runs one full
 * verify on the same head, links the result to the failure, and a restart keeps both the spend and
 * the original failure line. Only gh, git and the run child are stand-ins (patched on the built seams).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildLocalVerifyService, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyService, LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import type { LocalVerifyRecord } from '../../src/localVerify/record.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { waitFor } from '../helpers/setup.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const A = 'a'.repeat(40); const B = 'b'.repeat(40);
const dirs: string[] = [];
const services: LocalVerifyService[] = [];
afterEach(() => {
  for (const s of services.splice(0)) { try { s.shutdown(); } catch { /* already stopped */ } }
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-recorded-failure-rerun-lifecycle.test.ts' });
});

function home(): string {
  const h = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrerunlife-')));
  dirs.push(h);
  fs.mkdirSync(path.join(h, '.git'));
  fs.mkdirSync(path.join(h, 'scripts'));
  fs.writeFileSync(path.join(h, 'scripts', 'safe-merge.mjs'), '// stand-in\n');
  fs.mkdirSync(path.join(h, '.instar'));
  return h;
}

function production(h: string) {
  const stateDir = path.join(h, '.instar');
  const built = buildLocalVerifyService({
    config: { enabled: true, operatorGhLogin: 'JKHeadley' }, expectedGhLogin: 'EchoOfDawn',
    repo: 'JKHeadley/instar', repoPath: h, stateDir, agentHome: h, machineId: 'm_e2e', mainEntry: DIST_ENTRY,
  });
  expect(built.reason).toBeNull();
  const svc = built.service!;
  services.push(svc);
  wireLocalVerifySwitches(svc, { get: <T,>(k: string, fb: T): T => (k === 'monitoring.localVerify.queueControls' ? (true as T) : fb) });
  const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
  const internals = svc as unknown as { cfg: { verifierVersion: string; nodeVersion: string }; policyHash: string };
  const runs: Array<{ resultPath: string; done: () => void }> = [];
  seams.prView = async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/pr-1', headRefOid: A, baseRefName: 'main', baseRefOid: B });
  seams.baseHead = async () => B;
  seams.isPrOpen = async () => true;
  seams.listOpenPrs = async () => new Set([1]);
  seams.foreignSuiteHolders = () => [];
  seams.spawnRun = (a) => {
    let done!: () => void;
    const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { done = () => r({ status: 0, signal: null }); });
    runs.push({ resultPath: a.args[a.args.indexOf('--result') + 1], done });
    return { pid: 9600 + runs.length, exited };
  };
  seams.isGroupAlive = () => false;
  seams.killGroup = () => {};
  const finish = async (i: number, outcome: 'success' | 'failure') => {
    const record: LocalVerifyRecord = {
      repo: 'JKHeadley/instar', pr: 1, headSha: A, baseSha: B, baseRefName: 'main', mergeTree: 'd'.repeat(40),
      lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: outcome === 'success' ? 3 : 2, failed: outcome === 'success' ? 0 : 1, skipped: 0, todo: 0, seconds: 1 }],
      nodeVersion: internals.cfg.nodeVersion, machineId: 'm_e2e', startedAt: `2026-12-13T0${i + 1}:00:00.000Z`, finishedAt: `2026-12-13T0${i + 1}:40:00.000Z`,
      outcome, harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
      verifierVersion: internals.cfg.verifierVersion, policyHash: internals.policyHash,
    };
    fs.writeFileSync(runs[i].resultPath, JSON.stringify({ kind: 'record', record, reasons: [], overlaps: [], keptWorktree: null }));
    runs[i].done();
    await waitFor(() => svc.snapshot().inFlight === null);
  };
  const ctx = {
    config: { projectName: 'echo', projectDir: h, stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify: svc, localVerifyStatus: null, startTime: new Date(),
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  return { svc, a, runs, finish, stateDir };
}

describe('recorded-failure rerun (production wiring)', () => {
  it('recorded answer → one explicit rerun on the same head → linked result; a restart keeps the spend and the first failure', async () => {
    const h = home();
    const p = production(h);
    await p.svc.boot();
    expect((await request(p.a).post('/local-verify').send({ pr: 1 })).status).toBe(202);
    await waitFor(() => p.runs.length === 1);
    await p.finish(0, 'failure');
    const recorded = await request(p.a).post('/local-verify').send({ pr: 1 });
    expect(recorded.body).toMatchObject({ status: 'recorded', failureRerun: 'not-spent' });
    const ref = recorded.body.failureRef as string;

    const body = { pr: 1, headSha: A, failureRef: ref, by: 'echo-increasing-throughput', reason: 'lifecycle',
      readers: [{ name: 'decision-card', verdict: 'unrelated', rationale: 'r1' }, { name: 'echo-turns', verdict: 'unrelated', rationale: 'r2' }] };
    const r = await request(p.a).post('/local-verify/queue/rerun-failure').send(body);
    expect(r.status).toBe(202);
    expect(r.body).toMatchObject({ ok: true, status: 'admitted' });
    await waitFor(() => p.runs.length === 2);
    await p.finish(1, 'success');
    const info = (await request(p.a).get('/local-verify')).body.failureReruns as Array<{ result?: { outcome: string } }>;
    expect(info[0].result?.outcome).toBe('success');
    p.svc.shutdown();

    const again = production(h);
    await again.svc.boot();
    const journal = fs.readFileSync(path.join(again.stateDir, 'state', 'local-verify', 'journal.jsonl'), 'utf-8').split('\n').filter(Boolean)
      .map((l) => (JSON.parse(l) as { record: LocalVerifyRecord }).record.outcome);
    expect(journal).toEqual(['failure', 'success']);
    const spent = await request(again.a).post('/local-verify/queue/rerun-failure').send(body);
    expect(spent.status).toBe(409);
    expect(spent.body).toMatchObject({ code: 'rerun-spent' });
    expect(again.runs).toHaveLength(0);
  });
});
