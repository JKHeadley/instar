// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 lifecycle test for the stale merge preview proof (docs/specs/local-verify-stale-preview-proof.md).
 * The service is built through buildLocalVerifyService (what server.ts calls) and its switches through
 * wireLocalVerifySwitches (what server.ts calls next), on an agent home whose verify root holds a
 * REAL Git fixture of #4656. Proves: the Git seam is wired to the real isolated calculation (not a
 * no-op); the read surface is alive (200) and follows the live switch; and a durable provisional
 * green restored at boot is promoted through the real Git calculation while GitHub's preview is
 * stale, once, with the stale and fresh evidence recorded separately and nothing left behind.
 * GitHub reads are stand-ins; the Git work is real and needs no network (the verifier clone is complete).
 */

import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { buildLocalVerifyService, wireLocalVerifySwitches } from '../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../src/localVerify/record.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { buildStalePreviewFixture, cleanupStalePreviewFixtures, type StalePreviewGitFixture } from '../helpers/stalePreviewGitFixture.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const REPO = 'JKHeadley/instar';
const BASE_PR = 4655;
const DEP_PR = 4656;

afterEach(() => cleanupStalePreviewFixtures());

function ctx(stateDir: string, localVerify: RouteContext['localVerify']): RouteContext {
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, localVerify, localVerifyStatus: null,
    startTime: new Date(),
  } as never;
}
function serve(c: RouteContext) {
  const a = express();
  a.use(express.json());
  a.use(createRoutes(c));
  return a;
}

/** An agent home that is an instar source checkout, around the fixture's verify root. */
function agentHome(f: StalePreviewGitFixture): string {
  fs.mkdirSync(path.join(f.home, '.git'), { recursive: true });
  fs.mkdirSync(path.join(f.home, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(f.home, 'scripts', 'safe-merge.mjs'), '// stand-in\n');
  const stateDir = path.join(f.home, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({ /* state-registry: local-verify-main-health */
    v: 1, machineId: 'm_e2e', state: 'healthy', redHead: null, lastGreenHead: f.ids.M0, reason: 'green', updatedAt: new Date().toISOString(),
  }));
  return stateDir;
}

function build(f: StalePreviewGitFixture, stateDir: string, live: { on: boolean }) {
  const built = buildLocalVerifyService({
    config: { enabled: true, operatorGhLogin: 'JKHeadley', performanceCores: false }, expectedGhLogin: 'EchoOfDawn',
    repo: REPO, repoPath: f.home, stateDir, agentHome: f.home, machineId: 'm_e2e', mainEntry: DIST_ENTRY,
  });
  expect(built.reason).toBeNull();
  const svc = built.service!;
  wireLocalVerifySwitches(svc, { get: <T,>(key: string, fallback: T): T => (key === 'monitoring.localVerify.stalePreviewProof' ? (live.on as unknown as T) : fallback) });
  return svc;
}

describe('stale preview proof lifecycle (production wiring, real Git)', () => {
  it('wires the real isolated Git calculation and serves the switch live on GET /local-verify', async () => {
    const f = buildStalePreviewFixture({ sourceClone: 'full' });
    const stateDir = agentHome(f);
    const live = { on: false };
    const svc = build(f, stateDir, live);
    try {
      const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      expect(typeof seams.independentMergeTree).toBe('function');
      // Not a no-op: the wired seam computes #4656's tree on this home's verify root.
      const r = await seams.independentMergeTree!({ mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
      expect(r).toMatchObject({ ok: true, tree: f.trees.C, mergeBase: f.ids.M0, childHasBaseHead: true, fetched: false });
      const app = serve(ctx(stateDir, svc));
      const off = await request(app).get('/local-verify');
      expect(off.status).toBe(200);
      expect(off.body.stacked.stalePreview).toMatchObject({ enabled: false, proven: 0 });
      live.on = true;
      expect((await request(app).get('/local-verify')).body.stacked.stalePreview.enabled).toBe(true);
    } finally { svc.shutdown(); }
  });

  it('a provisional green restored at boot is promoted through the real calculation while the preview is stale', async () => {
    const f = buildStalePreviewFixture({ sourceClone: 'full' });
    const stateDir = agentHome(f);
    const live = { on: true };
    const svc = build(f, stateDir, live);
    const verifierVersion = (svc as unknown as { cfg: { verifierVersion: string } }).cfg.verifierVersion;
    const now = Date.now();
    const depRecord: LocalVerifyRecord = {
      repo: REPO, pr: DEP_PR, headSha: f.ids.C, baseSha: f.ids.P, baseRefName: 'main', mergeTree: f.trees.C,
      lanes: [
        { name: 'unit', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
        { name: 'integration', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
        { name: 'e2e', gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 },
      ],
      nodeVersion: process.version, machineId: 'm_e2e', startedAt: new Date(now - 30 * 60_000).toISOString(), finishedAt: new Date(now - 60_000).toISOString(),
      outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
      verifierVersion, policyHash: computePolicyHash(),
    };
    const lv = path.join(stateDir, 'state', 'local-verify');
    fs.writeFileSync(path.join(lv, 'stacked-intents.json'), JSON.stringify({ v: 2, owed: [], intents: [{
      pr: DEP_PR, headSha: f.ids.C, basePr: BASE_PR, baseHeadSha: f.ids.P, observedMainSha: f.ids.M0, at: now - 40 * 60_000,
      baseGreen: { attemptId: null, testedBaseSha: f.ids.M0, mergeTree: f.trees.P, verifierVersion, policyHash: computePolicyHash(), finishedAt: new Date(now - 20 * 60_000).toISOString() },
    }] }));
    fs.writeFileSync(path.join(lv, 'stacked-provisional.json'), JSON.stringify({ v: 1, items: [{ key: `${DEP_PR}:${f.ids.C}`, source: 'run', at: now - 60_000, prospectivePending: 3, record: depRecord }] }));
    // GitHub stand-ins: the parent landed as the squash L; the preview still names M0 first.
    const seams = (svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
    const spawned: string[] = [];
    Object.assign(seams, {
      baseHead: async () => f.ids.L,
      prView: async (pr: number) => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: `b${pr}`,
        headRefOid: pr === DEP_PR ? f.ids.C : f.ids.P, baseRefName: 'main', baseRefOid: f.ids.M0 }),
      isPrOpen: async (pr: number) => pr !== BASE_PR,
      mergedPr: async (pr: number, s: string, head: string) => pr === BASE_PR && s === f.ids.L && head === f.ids.P,
      commitInfo: async (s: string) => (s === f.ids.L ? { subject: 'group (#4655)', parents: [f.ids.M0], tree: f.trees.P } : null),
      prospectiveMergeTree: async (pr: number) => (pr === DEP_PR ? { state: 'OPEN', baseRefName: 'main', baseSha: f.ids.M0, headSha: f.ids.C,
        mergeable: 'MERGEABLE', commitSha: 'e'.repeat(40), parents: [f.ids.M0, f.ids.C], tree: f.trees.C } : null),
      spawnRun: (a: { args: string[] }) => { spawned.push(a.args.join(' ')); return { pid: 999_999, exited: new Promise(() => { /* never */ }) }; },
    });
    try {
      await svc.boot();
      await (svc as unknown as { tickStacked(): Promise<void> }).tickStacked();
      // A tick the boot scheduled may hold the proof; wait for whichever tick proves it.
      for (let i = 0; i < 200 && !svc.getRecord(DEP_PR, f.ids.C, 'main'); i++) await new Promise((r) => setTimeout(r, 50));
      const rec = svc.getRecord(DEP_PR, f.ids.C, 'main');
      expect(rec).toMatchObject({ pr: DEP_PR, headSha: f.ids.C, baseSha: f.ids.P, mergeTree: f.trees.C });
      const log = fs.readFileSync(path.join(stateDir, 'logs', 'local-verify.jsonl'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
      const proven = log.filter((l) => l.event === 'stacked-start-proven');
      expect(proven).toHaveLength(1);
      expect(proven[0]).toMatchObject({ currentMainSha: f.ids.L, stalePreview: {
        stale: { previewFirstParent: f.ids.M0, previewTree: f.trees.C },
        fresh: { liveMain: f.ids.L, computedTree: f.trees.C, mergeBase: f.ids.M0 },
      } });
      expect(spawned.filter((a) => a.includes(String(DEP_PR)))).toEqual([]); // no repeat run
      expect(svc.stackedInfo()).toEqual([]);
      expect(fs.readdirSync(path.join(f.verifyRoot, 'stale-preview'))).toEqual([]); // scratch removed
      const body = (await request(serve(ctx(stateDir, svc))).get('/local-verify')).body;
      expect(body.stacked.stalePreview).toMatchObject({ enabled: true, proven: 1 });
    } finally { svc.shutdown(); }
  });
});
