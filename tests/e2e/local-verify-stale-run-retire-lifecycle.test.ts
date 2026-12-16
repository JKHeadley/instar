// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 lifecycle: the service built through buildLocalVerifyService and wireLocalVerifySwitches
 * (the functions server.ts calls), booted, served through the real routes. A PR run whose
 * protected-main base tree moved is retired and replaced on the new base; the owner's cancel
 * route is alive (200, not 503/404) with a verified session. Only gh, git trees and the run
 * child are stand-ins (patched on the built seams).
 */

import { failedMainLookup } from '../helpers/mainCommitFixture.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildLocalVerifyService, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyService, LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { waitFor } from '../helpers/setup.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const SESSION = 'owner-session-value';
const B = 'b'.repeat(40); const C = 'c'.repeat(40);
const dirs: string[] = [];
const services: LocalVerifyService[] = [];
afterEach(() => {
  for (const s of services.splice(0)) { try { s.shutdown(); } catch { /* already stopped */ } }
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-stale-run-retire-lifecycle.test.ts' });
});

function production() {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvretirelife-')));
  dirs.push(home);
  fs.mkdirSync(path.join(home, '.git'));
  fs.mkdirSync(path.join(home, 'scripts'));
  fs.writeFileSync(path.join(home, 'scripts', 'safe-merge.mjs'), '// stand-in\n');
  const stateDir = path.join(home, '.instar');
  fs.mkdirSync(stateDir);
  const built = buildLocalVerifyService({
    config: { enabled: true, operatorGhLogin: 'JKHeadley' }, expectedGhLogin: 'EchoOfDawn',
    repo: 'JKHeadley/instar', repoPath: home, stateDir, agentHome: home, machineId: 'm_e2e', mainEntry: DIST_ENTRY,
  });
  expect(built.reason).toBeNull();
  const svc = built.service!;
  services.push(svc);
  wireLocalVerifySwitches(svc, { get: <T,>(k: string, fb: T): T => (k === 'monitoring.localVerify.queueControls' ? (true as T) : fb) });
  const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
  let main = B;
  const bases: string[] = [];
  const kills: Array<{ pgid: number; signal: string }> = [];
  const exits: Array<() => void> = [];
  seams.prView = async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/pr-1', headRefOid: 'a'.repeat(40), baseRefName: 'main', baseRefOid: main });
  seams.baseHead = async () => main;
  seams.isPrOpen = async () => true;
  seams.commitInfo = async (c) => ({ tree: c === B ? '1'.repeat(40) : '2'.repeat(40) } as never);
  seams.foreignSuiteHolders = () => [];
  seams.spawnRun = (a) => {
    bases.push((JSON.parse(fs.readFileSync(a.args[a.args.indexOf('--input') + 1], 'utf-8')) as { baseSha: string }).baseSha);
    let done!: () => void;
    const exited = new Promise<{ status: number | null; signal: string | null }>((r) => { done = () => r({ status: null, signal: 'SIGTERM' }); });
    exits.push(done);
    return { pid: 9500 + bases.length, exited };
  };
  seams.isGroupAlive = () => false;
  seams.killGroup = (g, s) => { kills.push({ pgid: g, signal: s }); };
  const ctx = {
    config: { projectName: 'echo', projectDir: home, stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify: svc, localVerifyStatus: null, startTime: new Date(),
    verifyDashboardOperatorSession: (t: string | undefined) => t === SESSION,
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  return { svc, a, seams, bases, kills, exits, stateDir, setMain: (m: string) => { main = m; } };
}

describe('local-verify stale-run retirement and owner cancel (production wiring)', () => {
  it('a moved main with a different tree retires the run and the replacement runs on the new base', async () => {
    const p = production();
    await p.svc.boot();
    expect((await request(p.a).post('/local-verify').send({ pr: 1 })).status).toBe(202);
    await waitFor(() => p.bases.length === 1);
    expect(p.bases).toEqual([B]);
    p.setMain(C);
    p.svc.noteMainHead(C, false);
    await p.svc.settle();
    expect(p.kills.filter((k) => k.signal === 'SIGTERM')).toHaveLength(1);
    expect(p.bases).toHaveLength(1); // not before the old child exits
    p.exits[0]();
    await waitFor(() => p.bases.length === 2);
    expect(p.bases).toEqual([B, C]);
  });

  it('the owner cancel route is alive with a verified session (200) and refuses the Bearer alone (401)', async () => {
    const p = production();
    await p.svc.boot();
    await request(p.a).post('/local-verify').send({ pr: 1 });
    await waitFor(() => p.bases.length === 1);
    const ref = (await request(p.a).get('/local-verify')).body.inFlight.attemptRef as string;
    const body = { pr: 1, attemptRef: ref, by: 'echo-turns', reason: 'lifecycle' };
    expect((await request(p.a).post('/local-verify/queue/cancel-run').send(body)).status).toBe(401);
    const r = await request(p.a).post('/local-verify/queue/cancel-run').set('X-Instar-Operator-Session', SESSION).send(body);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, cancelled: true, attemptRef: ref });
    p.exits[0]();
    await waitFor(() => p.svc.snapshot().inFlight === null);
    await p.svc.settle();
    expect(p.svc.snapshot().queue).toEqual([]);
    expect(p.bases).toHaveLength(1); // not run again by itself
  });
});

it('the production service keeps a release-only move but retires on the next code change', async () => {
  const p = production();
  await p.svc.boot();
  p.seams.commitInfo = async c => c === C ? { tree: C, subject: 'chore: release v1.2.3 [skip ci]',
    parents: [B], releaseDelta: '1'.repeat(64), files: [{ filename: 'package-lock.json' }] }
    : { tree: c, subject: 'ordinary', parents: [] };
  expect((await request(p.a).post('/local-verify').send({ pr: 1 })).status).toBe(202);
  await waitFor(() => p.bases.length === 1);
  p.setMain(C);
  p.svc.noteMainHead(C, false);
  await p.svc.settle();
  expect(p.kills).toHaveLength(0);
  const next = 'd'.repeat(40);
  p.setMain(next);
  p.svc.noteMainHead(next, false);
  await p.svc.settle();
  expect(p.kills.filter(k => k.signal === 'SIGTERM')).toHaveLength(1);
  p.exits[0]();
  await waitFor(() => p.bases.length === 2);
  expect(p.bases).toEqual([B, next]);
});

it('boots, exhausts one metadata retry and starts exactly one ordinary full check', async () => {
  const p = production();
  const lookup = failedMainLookup(p.stateDir, true);
  p.seams.commitInfo = lookup.commitInfo;
  p.seams.readMainForDispatch = async () => B;
  await p.svc.boot();
  p.svc.noteMainHead(B);
  await p.svc.settle();
  await waitFor(() => p.bases.length === 1);
  expect(p.bases).toEqual([B]);
  expect(lookup.calls()).toBe(2);
  const status = await request(p.a).get('/local-verify');
  expect(status.status).toBe(200);
  const audit = fs.readFileSync(path.join(p.stateDir, 'logs', 'local-verify.jsonl'), 'utf8');
  expect(audit).toContain('main-queued');
  expect(audit).not.toContain('main-release-credit');
  expect(audit + JSON.stringify(status.body)).not.toContain('PRIVATE_');
  expect(p.kills).toEqual([]);
});
