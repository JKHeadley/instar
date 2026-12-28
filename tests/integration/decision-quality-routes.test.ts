import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';
import { JobSupervisionStore } from '../../src/scheduler/JobSupervisionStore.js';
import { JobRunHistory } from '../../src/scheduler/JobRunHistory.js';
import {
  ExternalHogDecisionStore,
  HOG_SUSTAINED_RIGHT_RULE_ID,
  type HogEvidenceScanView,
} from '../../src/monitoring/ExternalHogDecisionStore.js';
import type { HogDecisionSeed } from '../../src/monitoring/ExternalHogScanTick.js';
import { DECISION_POINT_ALIASES, DP_EXTERNAL_HOG_KILL_LEAVE, DP_MESSAGING_TONE_GATE } from '../../src/data/provenanceCoverage.js';
import {
  DecisionQualityRecorderImpl,
  installDecisionQualityRecorder,
} from '../../src/core/DecisionQualityRecorderImpl.js';
import { _resetDecisionQualityForTest } from '../../src/core/decisionQualityTypes.js';

/**
 * Integration tests for GET /decision-quality + POST /decision-quality/grade-pass
 * (llm-decision-quality-meter §5.5) behind the REAL Express routes + authMiddleware.
 * Covers: 200-with-data, 503-when-dark, Bearer required, ?scope=pool field
 * allowlist (a hostile peer row's extras — incl. contextFull — are stripped),
 * and grade-pass idempotency (re-run converges, never multiplies).
 */

const AUTH = 'test-decision-quality';
const HOUR = 60 * 60 * 1000;
let ledger: FeatureMetricsLedger | null = null;
let tmpDir: string | null = null;

function ctxWith(opts: {
  ledger: FeatureMetricsLedger | null;
  developmentAgent?: boolean;
  peers?: Array<{ machineId: string; url: string }>;
  hogStore?: ExternalHogDecisionStore | null;
  supervisionStore?: JobSupervisionStore;
  runHistory?: JobRunHistory;
}): RouteContext {
  return {
    config: {
      projectName: 'test', projectDir: '/tmp', stateDir: tmpDir ?? '/tmp/.instar', port: 0, authToken: AUTH,
      developmentAgent: opts.developmentAgent ?? false,
      provenance: { uniformSeam: { dryRun: false } },
      sessions: {} as any, scheduler: {} as any,
    } as any,
    sessionManager: { listRunningSessions: () => [] } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    featureMetricsLedger: opts.ledger,
    scheduler: opts.supervisionStore ? ({ isReadOnlyStandby: () => false,
      getJobSupervisionStore: () => opts.supervisionStore,
      getRunHistory: () => opts.runHistory } as any) : null,
    externalHogSentinel: opts.hogStore ? ({ decisionStoreRef: () => opts.hogStore } as any) : undefined,
    resolvePeerUrls: opts.peers ? () => opts.peers! : undefined,
    startTime: new Date(),
  } as unknown as RouteContext;
}

function appWith(ctx: RouteContext): express.Express {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => AUTH, 'test'));
  app.use('/', createRoutes(ctx));
  return app;
}

function killSeed(over: Partial<HogDecisionSeed> = {}): HogDecisionSeed {
  return {
    ledgerKey: 'vscode-exthost:hashA', classId: 'vscode-exthost', commandHash: 'hashA',
    verdict: 'kill', enacted: 'killed', correlationId: 'd-kill-1',
    targetTuple: { pid: 900, startTimeMs: Date.now() - 10 * HOUR }, ownerTuple: { parentPid: 400 },
    floorPermitted: true, ...over,
  };
}
const emptyView = (): HogEvidenceScanView => ({ candidates: [], aliveStartTimeMs: () => undefined });

afterEach(() => {
  ledger?.close();
  ledger = null;
  installDecisionQualityRecorder(null);
  _resetDecisionQualityForTest();
  vi.unstubAllGlobals();
  if (tmpDir) { SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/decision-quality-routes.test.ts' }); tmpDir = null; }
});

describe('GET /decision-quality (integration)', () => {
  it('shows direct job calls separately and strips hostile peer detail', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'decision-quality-direct-'));
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const store = new JobSupervisionStore(tmpDir);
    try {
      const history = new JobRunHistory(tmpDir);
      const runId = history.recordStart({ slug: 'health-check', sessionId: 'script',
        trigger: 'scheduled', runner: 'script' });
      const id = store.register({ runId, fireId: 'fire-1', slug: 'health-check',
        decisionEligible: true, evidencePolicy: 'structured-v1' });
      store.recordResult(id, { result: 'success', completedAt: new Date().toISOString(), evidenceHash: 'hash' });
      expect(store.beginCall({ attemptId: id, provider: 'jev', decisionPoint: 'job-result-supervision-v2',
        promptHash: 'prompt-v1', evidencePolicyHash: 'policy-v1', evidenceHash: 'hash',
        intendedModel: 'jev-1.13.0', leaseMs: 1000 })).not.toBeNull();
      vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ points: [],
        directJobSupervision: { source: 'job-supervision-store', routerEnrollment: 'pending',
          available: true, denominator: 3, missingRecords: 0, orphanAttempts: 0,
          coverageIncomplete: false, callCount: 3, costUnknownCalls: 0,
          gradeDistribution: { correct: 2, incorrect: 1, unknown: 0 },
          callAudit: [{ slug: 'peer-job', calls: 3, contextFull: 'SECRET-PEER-CONTENT' }],
          callDetails: [{ evidenceText: 'SECRET-PEER-CONTENT' }],
          evidenceText: 'SECRET-PEER-CONTENT' } }) }));
      const res = await request(appWith(ctxWith({ ledger, developmentAgent: true,
        supervisionStore: store, runHistory: history,
        peers: [{ machineId: 'peer-1', url: 'http://127.0.0.1:9099' }] })))
        .get('/decision-quality?scope=pool').set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(200);
      expect(res.body.directJobSupervision).toMatchObject({ source: 'job-supervision-store',
        routerEnrollment: 'pending', denominator: 1, callCount: 1 });
      expect(res.body.directJobSupervision.callDetails[0]).toMatchObject({ attemptId: id, epoch: 1 });
      expect(res.body.points).not.toContainEqual(expect.objectContaining({ decisionPoint: 'job-result-session-v2' }));
      expect(res.body.remoteDirectJobSupervision).toHaveLength(1);
      expect(res.body.remoteDirectJobSupervision[0]).toMatchObject({ machineId: 'peer-1', denominator: 3 });
      expect(JSON.stringify(res.body.remoteDirectJobSupervision)).not.toContain('SECRET-PEER-CONTENT');
    } finally { store.close(); }
  });

  it('marks an incomplete peer audit as missing instead of reporting complete coverage', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const base = { source: 'job-supervision-store', routerEnrollment: 'pending',
      available: true, coverageIncomplete: false, denominator: 3, missingRecords: 0,
      orphanAttempts: 0, callCount: 3, costUnknownCalls: 0,
      gradeDistribution: { correct: 3, incorrect: 0, unknown: 0 } };
    for (const invalid of [
      { ...base, denominator: undefined },
      { ...base, denominator: 3.5 },
      { ...base, gradeDistribution: { correct: 0, incorrect: 0, unknown: 0 } },
      { ...base, available: false },
    ]) {
      vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ points: [], directJobSupervision: invalid }) }));
      const res = await request(appWith(ctxWith({ ledger, developmentAgent: true,
        peers: [{ machineId: 'peer-1', url: 'http://127.0.0.1:9099' }] })))
        .get('/decision-quality?scope=pool').set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(200);
      expect(res.body.remoteDirectJobSupervision).toEqual([]);
      expect(res.body.directJobSupervisionMissing).toEqual(['peer-1']);
      expect(res.body.directJobSupervisionCoverageIncomplete).toBe(true);
    }
  });

  it('flags silent and exempt points by their call count without building the full feature overview', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const db = ledger;
    const call = (feature: string, times: number, ageHours: number, kind: 'llm' | 'event' = 'llm') => {
      for (let i = 0; i < times; i++) db.record({ feature, kind, outcome: 'noop', ts: Date.now() - ageHours * HOUR });
    };
    // Default limit for a silent wired point: 20 calls. One of these is two days old.
    call('CompletionEvaluator', 19, 1);
    call('CompletionEvaluator', 1, 48);
    call('ExternalHogClassifier', 19, 1);
    call('ExternalHogClassifier', 5, 1, 'event');
    call('InputDetector', 1, 1);
    call('AutoApprover', 3, 1, 'event');
    const overview = vi.spyOn(db, 'byFeature');
    const app = appWith(ctxWith({ ledger, developmentAgent: true }));
    const flagsOf = async (query: string) => {
      const res = await request(app).get(`/decision-quality${query}`).set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(200);
      const points = res.body.points as Array<{ decisionPoint: string; flags: Record<string, boolean> }>;
      return Object.fromEntries(points.map((p) => [p.decisionPoint, p.flags]));
    };

    const all = await flagsOf('');
    expect(all['completion-evaluate']).toEqual({ wiredButSilent: true, exemptButActive: false });
    expect(all[DP_EXTERNAL_HOG_KILL_LEAVE]).toEqual({ wiredButSilent: false, exemptButActive: false });
    expect(all['input-detector-alias']).toEqual({ wiredButSilent: false, exemptButActive: true });
    expect(all['auto-approve-injection']).toBeUndefined();

    const day = await flagsOf('?sinceHours=24');
    expect(day['completion-evaluate'].wiredButSilent).toBe(false);

    expect(overview).not.toHaveBeenCalled();
  });

  it('returns 401 without a bearer token', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const res = await request(appWith(ctxWith({ ledger, developmentAgent: true }))).get('/decision-quality');
    expect(res.status).toBe(401);
  });

  it('returns 503 when the seam is dark (not a development agent, no explicit enable)', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const res = await request(appWith(ctxWith({ ledger, developmentAgent: false })))
      .get('/decision-quality').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/seam is off/i);
  });

  it('returns 200 with per-point grade distribution + census debt + rejection counters', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const now = Date.now();
    ledger.recordDecision({ correlationId: 'd-1', decisionPoint: DP_EXTERNAL_HOG_KILL_LEAVE, feature: 'ExternalHogClassifier', ts: now - 1000, model: 'gpt-5.5', framework: 'codex-cli', promptId: 'hog-v1' });
    ledger.upsertOutcome({
      correlationId: 'd-1', gradedBy: 'DecisionGrading', ruleId: HOG_SUSTAINED_RIGHT_RULE_ID,
      rung: 'deterministic-ground-truth', evidenceStrength: 'negative-evidence', grade: 'right', ts: now,
    });

    const res = await request(appWith(ctxWith({ ledger, developmentAgent: true })))
      .get('/decision-quality?sinceHours=24').set('Authorization', `Bearer ${AUTH}`);

    expect(res.status).toBe(200);
    expect(res.body.gate.enabled).toBe(true);
    const point = (res.body.points as Array<any>).find((p) => p.decisionPoint === DP_EXTERNAL_HOG_KILL_LEAVE);
    expect(point).toBeTruthy();
    expect(point.decisions).toBe(1);
    expect(point.gradeDistribution.right).toBe(1);
    expect(point.outcomesKnownRatio).toBe(1);
    expect(point.unknownShare).toBe(0);
    expect(point.gradeDistribution.selfReportShare).toBe(0);
    // Strength-first aggregate is present and segments proof-like vs heuristic.
    expect(point.byStrength['negative-evidence'].right).toBe(1);
    expect(point.byRule[HOG_SUSTAINED_RIGHT_RULE_ID].right).toBe(1);
    expect(point.attribution.models).toContain('gpt-5.5');
    expect(point.insufficientEvidence).toBe(true); // 1 < minSampleForRates(20)
    expect(res.body.censusDebt.wired).toBeGreaterThanOrEqual(3);
    expect(res.body.rejections).toEqual({ enumInvalid: 0, rungMismatch: 0, ownerMismatch: 0, unknownDecisionPoint: 0 });
    // evidence_note is NEVER served by this route.
    expect(JSON.stringify(res.body)).not.toMatch(/evidence_note|evidenceNote/);
  });

  it('keeps empty per-point ratios unmeasured while preserving their denominators', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const res = await request(appWith(ctxWith({ ledger, developmentAgent: true })))
      .get('/decision-quality?sinceHours=24').set('Authorization', `Bearer ${AUTH}`);

    expect(res.status).toBe(200);
    const point = (res.body.points as Array<any>).find((p) => p.decisionPoint === DP_MESSAGING_TONE_GATE);
    expect(point).toBeTruthy();
    expect(point.decisions).toBe(0);
    expect(point.outcomesKnown).toBe(0);
    expect(point.settledGrades).toBe(0);
    expect(point.outcomesKnownRatio).toBeNull();
    expect(point.unknownShare).toBeNull();
    expect(point.gradeDistribution.selfReportShare).toBeNull();
    expect(point.insufficientEvidence).toBe(true);
  });

  it('a 100%-UNKNOWN stream is insufficientEvidence:true — unknown grades are not evidence', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const now = Date.now();
    // 25 decisions, every one graded `unknown`. 25 > minSampleForRates(20), so a
    // row-counting flag would call this SUFFICIENT. Nothing here is settled.
    for (let i = 0; i < 25; i += 1) {
      const correlationId = `unk-${i}`;
      ledger.recordDecision({
        correlationId, decisionPoint: DP_EXTERNAL_HOG_KILL_LEAVE,
        feature: 'ExternalHogClassifier', ts: now - 1000, model: 'gpt-5.5',
        framework: 'codex-cli', promptId: 'hog-v1',
      });
      ledger.upsertOutcome({
        correlationId, gradedBy: 'DecisionGrading', ruleId: HOG_SUSTAINED_RIGHT_RULE_ID,
        rung: 'deterministic-ground-truth', evidenceStrength: 'negative-evidence',
        grade: 'unknown', ts: now,
      });
    }

    const res = await request(appWith(ctxWith({ ledger, developmentAgent: true })))
      .get('/decision-quality?sinceHours=24').set('Authorization', `Bearer ${AUTH}`);

    expect(res.status).toBe(200);
    const point = (res.body.points as Array<any>).find((p) => p.decisionPoint === DP_EXTERNAL_HOG_KILL_LEAVE);
    expect(point.decisions).toBe(25);
    expect(point.gradeDistribution.unknown).toBe(25);
    expect(point.gradeDistribution.right).toBe(0);
    expect(point.gradeDistribution.wrong).toBe(0);

    // The row count is still published and still 25 — it answers a different question.
    expect(point.outcomesKnown).toBe(25);
    // The evidence count is zero, and the flag follows the evidence, not the rows.
    expect(point.settledGrades).toBe(0);
    expect(point.unknownShare).toBe(1);
    expect(point.gradeDistribution.selfReportShare).toBeNull();
    expect(point.insufficientEvidence).toBe(true);
  });

  it('settled grades above the floor DO clear insufficientEvidence (the flag is not stuck true)', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const now = Date.now();
    for (let i = 0; i < 25; i += 1) {
      const correlationId = `set-${i}`;
      ledger.recordDecision({
        correlationId, decisionPoint: DP_EXTERNAL_HOG_KILL_LEAVE,
        feature: 'ExternalHogClassifier', ts: now - 1000, model: 'gpt-5.5',
        framework: 'codex-cli', promptId: 'hog-v1',
      });
      ledger.upsertOutcome({
        correlationId, gradedBy: 'DecisionGrading', ruleId: HOG_SUSTAINED_RIGHT_RULE_ID,
        rung: 'deterministic-ground-truth', evidenceStrength: 'negative-evidence',
        grade: 'right', ts: now,
      });
    }

    const res = await request(appWith(ctxWith({ ledger, developmentAgent: true })))
      .get('/decision-quality?sinceHours=24').set('Authorization', `Bearer ${AUTH}`);

    const point = (res.body.points as Array<any>).find((p) => p.decisionPoint === DP_EXTERNAL_HOG_KILL_LEAVE);
    expect(point.settledGrades).toBe(25);
    expect(point.unknownShare).toBe(0);
    expect(point.insufficientEvidence).toBe(false);
  });

  it('?scope=pool strips a hostile peer row down to the FIELD ALLOWLIST (contextFull + extras removed)', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => ({
        points: [{
          decisionPoint: 'external-hog-kill-leave',
          decisions: 3,
          gradeDistribution: { right: 2, wrong: 0, unknown: 1, expired: 0 },
          // hostile extras a peer must NOT be able to smuggle back through the merge:
          contextFull: 'SECRET-TRANSCRIPT-BODY',
          evilField: 'should-be-stripped',
          __proto__pollution: true,
        }],
      }),
    }));
    const res = await request(appWith(ctxWith({
      ledger, developmentAgent: true,
      peers: [{ machineId: 'peer-1', url: 'http://127.0.0.1:9099' }],
    }))).get('/decision-quality?scope=pool').set('Authorization', `Bearer ${AUTH}`);

    expect(res.status).toBe(200);
    expect(res.body.scope).toBe('pool');
    expect(res.body.pool.peersQueried).toBe(1);
    const remote = res.body.remotePoints as Array<any>;
    expect(remote).toHaveLength(1);
    expect(remote[0].decisionPoint).toBe('external-hog-kill-leave');
    expect(remote[0].decisions).toBe(3);
    expect(remote[0].machineId).toBe('peer-1');
    expect(remote[0].remote).toBe(true);
    // The allowlist stripped every non-allowlisted field.
    expect(remote[0].contextFull).toBeUndefined();
    expect(remote[0].evilField).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET-TRANSCRIPT-BODY|should-be-stripped/);
  });

  it('?scope=pool records a non-allowlisted peer URL as pool.failed (Bearer never travels there)', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => ({ points: [] }) }));
    vi.stubGlobal('fetch', fetchSpy);
    const res = await request(appWith(ctxWith({
      ledger, developmentAgent: true,
      peers: [{ machineId: 'peer-evil', url: 'http://evil.example.com/x' }], // public host over http → rejected
    }))).get('/decision-quality?scope=pool').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    expect(res.body.pool.failed).toEqual([{ machineId: 'peer-evil', error: 'url-rejected' }]);
    expect(fetchSpy).not.toHaveBeenCalled(); // no outbound request to a non-allowlisted URL
  });
});

/**
 * §5.6 census debt — pending-tracker adjudication over the REAL census.
 *
 * The real census now carries the fleet-stable `backlog:` kind, so this block
 * asserts THAT kind against the live constant. The ACT-kind semantics from the
 * 2026-07-23 false-alarm fix moved to
 * tests/integration/decision-quality-act-tracker-routes.test.ts, where the
 * census is INJECTED — those tests used to ride on the real census happening to
 * cite ACT-1193, which made three of them break and two pass VACUOUSLY the
 * moment the entries were repointed (census-tracker-ref-kinds, 2026-07-25).
 */
describe('GET /decision-quality censusDebt — pending-tracker adjudication', () => {
  function writeQueue(actions: Array<{ id: string; status: string }>): void {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-census-'));
    const dir = path.join(tmpDir, 'state', 'evolution');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'action-queue.json'), JSON.stringify({ actions }));
  }

  async function censusDebt(): Promise<Record<string, any>> {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const res = await request(appWith(ctxWith({ ledger, developmentAgent: true })))
      .get('/decision-quality').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    return res.body.censusDebt;
  }

  it('the backlog is non-empty — every assertion below has a real subject', async () => {
    // Guards against the vacuity that broke this block's predecessor: if the
    // pending set ever empties, "no flags" would become trivially true.
    writeQueue([{ id: 'ACT-1119', status: 'pending' }]);
    const debt = await censusDebt();
    expect(debt.pending).toBeGreaterThan(0);
  });

  it('a fleet-stable ref resolves regardless of what the local action queue holds', async () => {
    // The defect this replaced: the verdict depended on a MACHINE-LOCAL queue.
    // Three very different queues, one answer.
    for (const queue of [
      [{ id: 'ACT-1119', status: 'pending' }],
      [{ id: 'ACT-1211', status: 'pending' }],
      [{ id: 'ACT-0001', status: 'completed' }],
    ]) {
      writeQueue(queue);
      const debt = await censusDebt();
      expect(debt.pendingRefDead, JSON.stringify(debt.pendingRefDead)).toEqual([]);
      expect(debt.pendingRefUnverifiable, JSON.stringify(debt.pendingRefUnverifiable)).toEqual([]);
      expect(debt.pending).toBeGreaterThan(0);
    }
  });

  it('an ABSENT queue resolves identically — the fleet install, which could not answer before', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-census-noqueue-'));
    const debt = await censusDebt();
    expect(debt.pending).toBeGreaterThan(0);
    expect(debt.pendingRefDead).toEqual([]);
    expect(debt.pendingRefUnverifiable).toEqual([]);
  });
});

describe('POST /decision-quality/grade-pass (integration)', () => {
  it('writes a server receipt for a registered script run before reporting success', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-grade-pass-receipt-'));
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    installDecisionQualityRecorder(new DecisionQualityRecorderImpl({
      ledger, config: { developmentAgent: true, provenance: { uniformSeam: { enabled: true, dryRun: false } } },
    }));
    const supervisionStore = new JobSupervisionStore(tmpDir);
    try {
      const token = 'a'.repeat(64);
      supervisionStore.register({ runId: 'grade-run', fireId: 'fire-1', slug: 'llm-decision-grading',
        evidencePolicy: 'job-result-structured-v2',
        receiptTokenHash: crypto.createHash('sha256').update(token).digest('hex') });
      const app = appWith(ctxWith({ ledger, developmentAgent: true, supervisionStore }));
      const forged = await request(app).post('/decision-quality/grade-pass')
        .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Job-Run-Id', 'unknown-run')
        .set('X-Instar-Job-Receipt-Token', token).send({});
      expect(forged.status).toBe(409);
      const wrongToken = await request(app).post('/decision-quality/grade-pass')
        .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Job-Run-Id', 'grade-run')
        .set('X-Instar-Job-Receipt-Token', 'b'.repeat(64)).send({});
      expect(wrongToken.status).toBe(409);
      const response = await request(app).post('/decision-quality/grade-pass')
        .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Job-Run-Id', 'grade-run')
        .set('X-Instar-Job-Receipt-Token', token).send({});
      expect(response.status).toBe(200);
      expect(supervisionStore.gradePassIdleProof('grade-run')?.ruleId).toBe('grade-pass-idle-effects-v1');
      expect(supervisionStore.gradePassSignal('grade-run',
        `graded=${response.body.graded} decision-points=${Object.keys(response.body.cursors).length}`))
        .toMatchObject({ status: 'healthy' });
      expect(supervisionStore.gradePassSignal('grade-run', 'graded=99 decision-points=99')).toBeNull();
    } finally { supervisionStore.close(); }
  });

  it('does not mint an idle proof when the recording seam is missing', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-grade-pass-no-recorder-'));
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const supervisionStore = new JobSupervisionStore(tmpDir);
    try {
      const token = 'd'.repeat(64);
      supervisionStore.register({ runId: 'no-recorder-run', fireId: 'fire-3', slug: 'llm-decision-grading',
        evidencePolicy: 'job-result-structured-v2',
        receiptTokenHash: crypto.createHash('sha256').update(token).digest('hex') });
      const app = appWith(ctxWith({ ledger, developmentAgent: true, supervisionStore }));
      const response = await request(app).post('/decision-quality/grade-pass')
        .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Job-Run-Id', 'no-recorder-run')
        .set('X-Instar-Job-Receipt-Token', token).send({});
      expect(response.status).toBe(200);
      expect(supervisionStore.gradePassSignal('no-recorder-run', 'graded=0 decision-points=6')).not.toBeNull();
      expect(supervisionStore.gradePassIdleProof('no-recorder-run')).toBeNull();
    } finally { supervisionStore.close(); }
  });

  it('does not mint an idle proof from a recorder wired to a different ledger', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-grade-pass-wrong-ledger-'));
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const otherLedger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    installDecisionQualityRecorder(new DecisionQualityRecorderImpl({
      ledger: otherLedger,
      config: { developmentAgent: true, provenance: { uniformSeam: { enabled: true, dryRun: false } } },
    }));
    const supervisionStore = new JobSupervisionStore(tmpDir);
    try {
      const token = 'e'.repeat(64);
      supervisionStore.register({ runId: 'wrong-ledger-run', fireId: 'fire-4', slug: 'llm-decision-grading',
        evidencePolicy: 'job-result-structured-v2',
        receiptTokenHash: crypto.createHash('sha256').update(token).digest('hex') });
      const response = await request(appWith(ctxWith({ ledger, developmentAgent: true, supervisionStore })))
        .post('/decision-quality/grade-pass').set('Authorization', `Bearer ${AUTH}`)
        .set('X-Instar-Job-Run-Id', 'wrong-ledger-run')
        .set('X-Instar-Job-Receipt-Token', token).send({});
      expect(response.status).toBe(200);
      expect(supervisionStore.gradePassIdleProof('wrong-ledger-run')).toBeNull();
    } finally { supervisionStore.close(); otherLedger.close(); }
  });

  it('keeps a scheduled nonempty grade pass ungraded even if its response count is zero', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-grade-pass-nonempty-'));
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    ledger.recordDecision({ correlationId: 'pending-now', decisionPoint: DP_MESSAGING_TONE_GATE,
      feature: 'MessagingToneGate', ts: Date.now() });
    const supervisionStore = new JobSupervisionStore(tmpDir);
    try {
      const token = 'c'.repeat(64);
      supervisionStore.register({ runId: 'nonempty-run', fireId: 'fire-2', slug: 'llm-decision-grading',
        evidencePolicy: 'job-result-structured-v2',
        receiptTokenHash: crypto.createHash('sha256').update(token).digest('hex') });
      const app = appWith(ctxWith({ ledger, developmentAgent: true, supervisionStore }));
      const response = await request(app).post('/decision-quality/grade-pass')
        .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Job-Run-Id', 'nonempty-run')
        .set('X-Instar-Job-Receipt-Token', token).send({});
      expect(response.status).toBe(200);
      expect(response.body.graded).toBe(0);
      expect(supervisionStore.gradePassIdleProof('nonempty-run')).toBeNull();
    } finally { supervisionStore.close(); }
  });

  it('turns a matured Phase B backlog row into one visible known outcome through the real routes', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    installDecisionQualityRecorder(new DecisionQualityRecorderImpl({
      ledger, config: { developmentAgent: true, provenance: { uniformSeam: { enabled: true, dryRun: false } } },
    }));
    ledger.recordDecision({ correlationId: 'd-tone-backlog', decisionPoint: DP_MESSAGING_TONE_GATE,
      feature: 'MessagingToneGate', ts: Date.now() - 8 * HOUR });
    const app = appWith(ctxWith({ ledger, developmentAgent: true, hogStore: null }));

    const before = await request(app).get('/decision-quality?sinceHours=24').set('Authorization', `Bearer ${AUTH}`);
    const beforePoint = before.body.points.find((point: { decisionPoint: string }) => point.decisionPoint === DP_MESSAGING_TONE_GATE);
    expect(beforePoint).toMatchObject({ outcomesKnown: 0, gradeDistribution: { unknown: 0, expired: 1 } });

    const graded = await request(app).post('/decision-quality/grade-pass').set('Authorization', `Bearer ${AUTH}`).send({});
    expect(graded.status).toBe(200);
    expect(graded.body).toMatchObject({ graded: 1, byRule: { 'tone-window-unknown-v1': 1 } });

    const after = await request(app).get('/decision-quality?sinceHours=24').set('Authorization', `Bearer ${AUTH}`);
    const afterPoint = after.body.points.find((point: { decisionPoint: string }) => point.decisionPoint === DP_MESSAGING_TONE_GATE);
    expect(afterPoint).toMatchObject({ outcomesKnown: 1, gradeDistribution: { unknown: 1, expired: 0 } });
  });

  it('returns 503 when the seam is dark', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const res = await request(appWith(ctxWith({ ledger, developmentAgent: false })))
      .post('/decision-quality/grade-pass').set('Authorization', `Bearer ${AUTH}`).send({});
    expect(res.status).toBe(503);
  });

  it('grades a matured kill and CONVERGES on re-run (idempotent — never multiplies)', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dq-grade-pass-int-'));
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    // Live recorder wired to the SAME ledger so the route's annotate chokepoint writes durably.
    installDecisionQualityRecorder(new DecisionQualityRecorderImpl({
      ledger, config: { developmentAgent: true, provenance: { uniformSeam: { enabled: true, dryRun: false } } },
    }));
    // A hog kill whose window has already closed relative to real Date.now().
    const past = Date.now() - 8 * HOUR;
    const store = new ExternalHogDecisionStore({
      stateDir: tmpDir,
      config: { provenance: { quality: { evidenceWindowHours: 6, gradingSlackHours: 2 } } },
      killLedgerBreakerWindowMs: HOUR,
      nowMs: () => past,
    });
    store.record(killSeed({ correlationId: 'd-kill-int', ledgerKey: 'k1', commandHash: 'h1' }), emptyView());
    ledger.recordDecision({ correlationId: 'd-kill-int', decisionPoint: DP_EXTERNAL_HOG_KILL_LEAVE, ts: past });

    const ctx = ctxWith({ ledger, developmentAgent: true, hogStore: store });
    const app = appWith(ctx);

    const r1 = await request(app).post('/decision-quality/grade-pass').set('Authorization', `Bearer ${AUTH}`).send({});
    expect(r1.status).toBe(200);
    expect(r1.body.graded).toBe(1);
    expect(r1.body.byRule[HOG_SUSTAINED_RIGHT_RULE_ID]).toBe(1);
    expect(r1.body.cursors[DP_EXTERNAL_HOG_KILL_LEAVE]).toBeTruthy();

    const r2 = await request(app).post('/decision-quality/grade-pass').set('Authorization', `Bearer ${AUTH}`).send({});
    expect(r2.status).toBe(200);
    expect(r2.body.graded).toBe(0); // converged — the cursor advanced past the graded row

    // The decision reads as exactly one `right` grade — never multiplied.
    expect(ledger.getWinningGrades(['d-kill-int'])[0]?.grade).toBe('right');
  });
});

describe('POST /decision-quality/judged (integration)', () => {
  const JUDGE = { id: 'id-judge', tmuxSession: 'judge' };
  const BY_JUDGE = { 'X-Instar-Session-Id': JUDGE.id, 'X-Session-Name': JUDGE.tmuxSession };

  function judgeCtx(over: { ledger?: FeatureMetricsLedger | null; developmentAgent?: boolean } = {}): RouteContext {
    const ctx = ctxWith({ ledger, developmentAgent: true, ...over });
    ctx.sessionManager = { listRunningSessions: () => [JUDGE], liveSessionHasId: async (_t: string, id: string) => id === JUDGE.id } as any;
    ctx.telegram = { getTopicForSession: (t: string) => (t === JUDGE.tmuxSession ? 7 : null), getSessionForTopic: (n: number) => (n === 7 ? JUDGE.tmuxSession : null) } as any;
    return ctx;
  }
  const entry = (id: string, more = {}) => ({ id, verdict: 'right', certain: true, own: false, ...more });
  const post = (app: express.Express, verdicts: unknown[], headers: Record<string, string> = BY_JUDGE, more = {}) =>
    request(app).post('/decision-quality/judged').set('Authorization', `Bearer ${AUTH}`).set(headers)
      .send({ rule: 'sample-reading-v1', verdicts, ...more });
  const sampleOf = async (app: express.Express) => {
    const res = await request(app).get('/decision-quality').set('Authorization', `Bearer ${AUTH}`);
    return (res.body.points as Array<any>).find((p) => p.decisionPoint === 'messaging-tone-gate');
  };

  it('stores verdicts beside the grades and answers an exact repeat, also when two arrive at once', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    ledger.recordDecision({ correlationId: 'd-1', decisionPoint: 'messaging-tone-gate' });
    ledger.recordDecision({ correlationId: 'd-2', decisionPoint: 'messaging-tone-gate', conversation: 'telegram:topic:8' });
    const app = appWith(judgeCtx());
    const before = await sampleOf(app);
    expect(before.judgedSample.stated.right).toBe(0);

    const both = await Promise.all([post(app, [entry('d-1'), entry('d-2')]), post(app, [entry('d-1'), entry('d-2')])]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(both.map((r) => r.body.added).sort()).toEqual([0, 2]);
    expect(both[0].body.judge).toBe('telegram:topic:7');

    const { judgedSample, ...grades } = await sampleOf(app);
    expect(judgedSample.shown).toMatchObject({ right: 1, judges: 1 });
    expect(judgedSample.stated).toMatchObject({ right: 1, judges: 1 });
    const { judgedSample: _none, ...gradesBefore } = before;
    expect(grades).toEqual(gradesBefore);
  });

  it('counts a point under its retired and its current name as one: both decisions, the judge once', async () => {
    const [retired, current] = Object.entries(DECISION_POINT_ALIASES)[0];
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    ledger.recordDecision({ correlationId: 'd-retired', decisionPoint: retired });
    ledger.recordDecision({ correlationId: 'd-current', decisionPoint: current });
    const app = appWith(judgeCtx());
    expect((await post(app, [entry('d-retired'), entry('d-current')])).status).toBe(201);
    const res = await request(app).get('/decision-quality').set('Authorization', `Bearer ${AUTH}`);
    const point = (res.body.points as Array<any>).find((p) => p.decisionPoint === current);
    expect(point.judgedSample.stated).toMatchObject({ right: 2, judges: 1 });
  });

  it('refuses, and stores nothing of, every sample it may not take', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    ledger.recordDecision({ correlationId: 'd-1', decisionPoint: 'messaging-tone-gate' });
    ledger.recordDecision({ correlationId: 'd-own', decisionPoint: 'messaging-tone-gate', conversation: 'telegram:topic:7' });
    const app = appWith(judgeCtx());
    const refusals: Array<[number, Awaited<ReturnType<typeof post>>]> = [
      [404, await post(app, [entry('d-1'), entry('d-missing')])],
      [409, await post(app, [entry('d-1'), entry('d-own')])],
      [400, await post(app, [entry('d-1', { own: true })])],
      [400, await post(app, [entry('d-1', { own: undefined })])],
      [400, await post(app, [entry('d-1', { text: 'words of a message' })])],
      [400, await post(app, [entry('d-1')], BY_JUDGE, { judge: 'somebody else' })],
      [403, await post(app, [entry('d-1')], {})],
      [403, await post(app, [entry('d-1')], { ...BY_JUDGE, 'X-Instar-Session-Id': 'id-of-nobody' })],
    ];
    for (const [status, res] of refusals) expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect(refusals[0][1].body.ids).toEqual(['d-missing']);
    expect(refusals[1][1].body).toEqual({ error: 'own-conversation', ids: ['d-own'] });
    expect(ledger.judgedSampleCounts().size).toBe(0);
  });

  it('refuses a changed verdict with its id, and answers 503 while the record is off', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    ledger.recordDecision({ correlationId: 'd-1', decisionPoint: 'messaging-tone-gate' });
    const app = appWith(judgeCtx());
    expect((await post(app, [entry('d-1')])).status).toBe(201);
    const changed = await post(app, [entry('d-1', { verdict: 'wrong' })]);
    expect(changed.status).toBe(409);
    expect(changed.body).toEqual({ error: 'different-verdict', ids: ['d-1'] });
    expect((await post(appWith(judgeCtx({ developmentAgent: false })), [entry('d-1')])).status).toBe(503);
  });
});
