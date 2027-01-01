// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" lifecycle test for the LLM-Decision Quality
 * Meter read + grade surfaces (llm-decision-quality-meter §5.5): GET
 * /decision-quality and POST /decision-quality/grade-pass.
 *
 * Per TESTING-INTEGRITY-SPEC: the single most important test for a feature with
 * API routes — is it ALIVE on the production init path (200, not 404/503)? This
 * boots the REAL AgentServer (same path server.ts uses) on a SINGLE-MACHINE
 * config with `developmentAgent: true` so the seam gate resolves LIVE — proving
 * AgentServer self-constructs the FeatureMetricsLedger quality substrate and
 * the routes answer 200, NOT a 503-stub. (This is exactly the tier where the
 * mesh-block substrate-construction bug FD9 fixes would have surfaced.)
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DP_COMPLETION_EVALUATE, DP_EXTERNAL_HOG_KILL_LEAVE } from '../../src/data/provenanceCoverage.js';
import { getDecisionQualityRecorder } from '../../src/core/decisionQualityTypes.js';
import type { DecisionQualityRecorderImpl } from '../../src/core/DecisionQualityRecorderImpl.js';
import { AutonomousRunStore } from '../../src/core/AutonomousRunStore.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { buildCommitmentJevFirst } from '../../src/core/JevFirstCommitment.js';
import { buildPromptJevFirst, promptDetectState } from '../../src/core/JevFirstPrompt.js';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import { InputDetector } from '../../src/monitoring/PromptGate.js';
import { buildStopCheckJevFirst, observeStopCheckShadow } from '../../src/core/JevFirstStopCheck.js';
import { CommitmentSentinel } from '../../src/monitoring/CommitmentSentinel.js';
import { JudgmentProvenanceLog } from '../../src/core/JudgmentProvenanceLog.js';
import { getFeatureMetricsRecorder } from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';

function createMockSessionManager() {
  return { listRunningSessions: () => [], getSession: () => null };
}

describe('Decision-Quality E2E lifecycle (feature is alive)', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let scheduler: JobScheduler;
  let app: express.Express;
  const AUTH = 'test-e2e-decision-quality';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'decision-quality-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    const jobsFile = path.join(stateDir, 'jobs.json');
    fs.writeFileSync(jobsFile, '[]');

    const config: InstarConfig = {
      projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 10000, version: '0.0.0',
      // developmentAgent: true → resolveDevAgentGate flips the uniformSeam LIVE
      // (dark on the fleet) so the routes are alive on this single-machine boot.
      developmentAgent: true,
      provenance: { uniformSeam: { enabled: true, dryRun: false } },
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile, maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {},
    } as InstarConfig;

    const state = new StateManager(stateDir);
    const sessionManager = createMockSessionManager();
    scheduler = new JobScheduler({ jobsFile, enabled: false, maxParallelJobs: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
    sessionManager as any, state, stateDir);
    server = new AgentServer({ config, sessionManager: sessionManager as any, state, scheduler,
      judgmentProvenance: new JudgmentProvenanceLog({ dir: path.join(stateDir, 'state', 'judgment-provenance') }) });
    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    await server.stop();
    scheduler.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/decision-quality-alive.test.ts' });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH}` });

  it('GET /jev-first/summary is alive on production AgentServer initialization', async () => {
    const res = await request(app).get('/jev-first/summary').set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sinceHours: 168, points: [] });
  });

  it('the running server serves a check with its conversation, and never what was judged or answered', async () => {
    const bootSource = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(bootSource).toMatch(/setJudgedInputCapture\(\(\) => toneGateConfig\(\)\.replayInput\?\.enabled === true\)/);
    expect(bootSource).toMatch(/topicOf: \(tmuxSession\) => telegram\?\.getTopicForSession\(tmuxSession\)/);
    const captureFile = '../../src/core/judgedInputCapture.js';
    const { setJudgedInputCapture } = await import(/* @vite-ignore */ captureFile) as { setJudgedInputCapture(read: () => boolean): void };
    const { IntelligenceRouter } = await import('../../src/core/IntelligenceRouter.js');
    const { AttributionJudge } = await import('../../src/core/attribution/AttributionJudge.js');
    const router = new IntelligenceRouter({ defaultProvider: { evaluate: async () => 'a violet kettle, not json' }, defaultFramework: 'claude-code' as never, resolveConfig: () => undefined, buildProvider: () => null });
    setJudgedInputCapture(() => true);
    try {
      expect(await new AttributionJudge(router).extract('the violet kettle is on the shelf', 'note', undefined, 4711)).toBeNull();
    } finally { setJudgedInputCapture(() => false); }
    await vi.waitFor(async () => {
      const res = await request(app).get('/judgment-provenance?limit=50').set(auth());
      expect(res.status).toBe(200);
      const row = (res.body.rows as Array<Record<string, unknown>>).find((r) => r.decisionPoint === 'attribution-judge');
      expect(String(row?.contextRedacted)).toContain('"topicId":4711');
      expect(JSON.stringify(res.body)).not.toContain('kettle');
    }, { timeout: 5_000 });
  });

  it('the running server shows an older check without the beginning of its answer', async () => {
    const day = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const file = path.join(stateDir, 'state', 'judgment-provenance', `${day.toISOString().slice(0, 10)}.jsonl`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ id: 'jp-older', ts: day.toISOString(), kind: 'decision', decisionPoint: 'messaging-tone-gate',
      contextRedacted: JSON.stringify({ size: 7, rawResponseHead: 'the copper lantern' }) }) + '\n');
    const res = await request(app).get('/judgment-provenance?limit=1000').set(auth());
    expect(res.status).toBe(200);
    expect((res.body.rows as Array<Record<string, unknown>>).find((r) => r.id === 'jp-older')?.contextRedacted).toBe('{"size":7}');
    expect(JSON.stringify(res.body)).not.toContain('copper lantern');
  });

  it('production Jev factory keeps the commitment scan alive with one provider and real metrics wiring', async () => {
    const bootSource = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(bootSource).toMatch(/buildCommitmentJevFirst\(/);
    expect(bootSource).toMatch(/commitmentSentinel = new CommitmentSentinel\([\s\S]*?jevFirst,[\s\S]*?getJevPoint/);
    expect(DEV_GATED_FEATURES.filter((f) => f.configPath === 'intelligence.jevFirstCommitment.enabled')).toHaveLength(1);
    const vendor = vi.fn();
    const provenance = new JudgmentProvenanceLog({ dir: path.join(stateDir, 'jev-first-provenance') });
    const { gateway, getPoint } = buildCommitmentJevFirst({ stateDir, developmentAgent: true,
      readConfig: () => undefined, provenance: () => provenance,
      readKey: () => null, askJev: vendor });
    expect(getPoint().stage).toBe('shadow');
    expect(buildCommitmentJevFirst({ stateDir, developmentAgent: false,
      readConfig: () => undefined, provenance: () => provenance, readKey: () => null, askJev: vendor }).getPoint().stage).toBe('off');
    expect(buildCommitmentJevFirst({ stateDir, developmentAgent: true,
      readConfig: () => ({ enabled: false, stage: 'live' }), provenance: () => provenance,
      readKey: () => null, askJev: vendor }).getPoint().stage).toBe('off');
    expect(buildCommitmentJevFirst({ stateDir, developmentAgent: true,
      readConfig: () => ({ enabled: true, stage: 'live' }), provenance: () => provenance,
      readKey: () => null, askJev: vendor }).getPoint().stage).toBe('shadow');
    expect(getFeatureMetricsRecorder()).not.toBeNull();
    const evaluate = vi.fn(async () => '[{"type":"one-time-action","userRequest":"turn off auto updates","agentResponse":"I will turn off auto updates"}]');
    const record = vi.fn();
    const sentinel = new CommitmentSentinel({ stateDir,
      intelligence: { evaluate } as any,
      commitmentTracker: { getActive: () => [], getAll: () => [], record } as any,
      jevFirst: gateway, getJevPoint: getPoint });
    const timestamp = new Date(Date.now() - 3 * 60 * 60_000).toISOString(); // a conversation is read when it has been quiet for two hours
    fs.writeFileSync(path.join(stateDir, 'telegram-messages.jsonl'), [
      { messageId: 1, topicId: 8123, text: 'Please turn off auto updates.', fromUser: true, timestamp },
      { messageId: 2, topicId: 8123, text: 'I will turn off auto updates.', fromUser: false, timestamp },
    ].map((x) => JSON.stringify(x)).join('\n') + '\n');
    expect(await sentinel.scan()).toBe(1);
    expect(vendor).not.toHaveBeenCalled();
    expect(evaluate).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledOnce();
    const res = await request(app).get('/jev-first/summary').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.points).toEqual([expect.objectContaining({
      id: 'commitment-detect', decisions: 1, jevSettled: 0, incumbentHandled: 1,
    })]);
  });

  it('keeps the watchdog first look off the fleet and honors a live switch without restarting', async () => {
    const { buildTerminalJevGateway } = await import('../../src/core/JevFirstPrompt.js');
    expect(typeof buildTerminalJevGateway).toBe('function');
    const provenance = new JudgmentProvenanceLog({ dir: path.join(stateDir, 'watchdog-decisions') });
    const askJev = vi.fn(async () => ({ model: 'jev-1.16.0', probability: 0, ms: 3, second: 1,
      choice: { label: 'stuck', probabilities: { legitimate: 0, stuck: 1, cannot_tell: 0 } } }));
    const gateway = buildTerminalJevGateway({ stateDir, readKey: () => 'fixture', askJev, provenance: () => provenance });
    const evaluate = vi.fn(async () => 'legitimate');
    let enabled: boolean | undefined;
    const build = (developmentAgent: boolean) => {
      const wd = new SessionWatchdog({ stateDir, monitoring: { watchdog: { enabled: true } }, sessions: {},
        developmentAgent } as InstarConfig, createMockSessionManager() as any, {} as any, {
        jevFirst: gateway, readLiveWatchdogConfig: () => ({ jevFirst: enabled }),
      });
      wd.intelligence = { evaluate } as any;
      return () => (wd as any).isCommandStuck('make atlas', 240_000, 'drawing tiles');
    };
    const dev = build(true);
    await build(false)();
    enabled = false;
    await dev();
    expect(askJev).not.toHaveBeenCalled();
    enabled = undefined;
    expect(await dev()).toBe(false);
    expect(askJev).toHaveBeenCalledOnce();
    expect(evaluate).toHaveBeenCalledTimes(3);
    const res = await request(app).get('/jev-first/summary').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.points).toEqual(expect.arrayContaining([expect.objectContaining({
      id: 'watchdog-legitimate', decisions: 1, incumbentHandled: 1, jevCalls: 1,
    })]));
  });

  it('production prompt-detect factory shadows PromptGate and is alive on /jev-first/summary', async () => {
    const bootSource = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(bootSource).toMatch(/buildPromptJevFirst\(/);
    expect(bootSource).toMatch(/readConfig: \(\) => liveConfig\.get\('intelligence\.jevFirstPrompt'/);
    expect(bootSource).toMatch(/new InputDetector\(\{[\s\S]*?jevFirst: promptJevFirst,[\s\S]*?getJevPoint: getPromptJevPoint,[\s\S]*?jevState: promptDetectState/);
    expect(DEV_GATED_FEATURES.filter((f) => f.configPath === 'intelligence.jevFirstPrompt.enabled')).toHaveLength(1);
    const provenance = new JudgmentProvenanceLog({ dir: path.join(stateDir, 'jev-first-prompt-provenance') });
    const askJev = vi.fn(async () => ({ model: 'jev-1.13.0', probability: 0.02, ms: 7, tokensIn: 40 }));
    const { gateway, getPoint } = buildPromptJevFirst({ stateDir, developmentAgent: true,
      readConfig: () => undefined, provenance: () => provenance, readKey: () => 'test-key', askJev });
    expect(getPoint().stage).toBe('shadow');
    expect(buildPromptJevFirst({ stateDir, developmentAgent: false, readConfig: () => undefined,
      provenance: () => provenance, readKey: () => null, askJev }).getPoint().stage).toBe('off');
    // The incumbent finds a blocking prompt Jev confidently calls "no": PromptGate still relays it.
    const evaluate = vi.fn(async () => '{"type":"selection","summary":"Pick a target","options":[{"key":"1","label":"staging"}]}');
    const detector = new InputDetector({ detectionWindowLines: 50, enabled: true, intelligence: { evaluate } as any,
      jevFirst: gateway, getJevPoint: getPoint, jevState: promptDetectState });
    const emitted: unknown[] = [];
    detector.on('prompt', (p) => emitted.push(p));
    const pane = 'Deploy target picker\n  staging\n  production\nuse arrows then enter\n';
    for (let i = 0; i < 3; i++) detector.onCapture('e2e-session', pane);
    await vi.waitFor(() => expect(askJev).toHaveBeenCalledOnce());
    await detector.lastJevShadow;
    expect(evaluate).toHaveBeenCalledOnce();
    expect(emitted).toHaveLength(1);
    const res = await request(app).get('/jev-first/summary').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.points).toEqual(expect.arrayContaining([expect.objectContaining({
      id: 'prompt-detect', decisions: 1, jevSettled: 0, incumbentHandled: 1, jevCalls: 1,
    })]));
  });

  it('production stop-check factory shadows the stop route and is alive on /jev-first/summary (CMT-2538)', async () => {
    // Built where the route context is assembled (startServer sits at tsc's TS2563 limit).
    const serverSource = fs.readFileSync(path.join(__dirname, '../../src/server/AgentServer.ts'), 'utf8');
    expect(serverSource).toMatch(/stopCheckJevFirst: options\.stopCheckJevFirst \?\? \(options\.unjustifiedStopGate \? stopCheckJevFirstFor\(options\) : null\)/);
    expect(serverSource).toMatch(/readConfig: \(\) => options\.liveConfig\?\.get\?\.\('intelligence\.jevFirstStopCheck'/);
    expect(serverSource).toMatch(/provenance: \(\) => options\.judgmentProvenance \?\? null/);
    const routeSource = fs.readFileSync(path.join(__dirname, '../../src/server/routes.ts'), 'utf8');
    expect(routeSource).toMatch(/observeStopCheckShadow\(\{[\s\S]*?incumbent: evaluation,[\s\S]*?\}\);\s*outcome = await evaluation;/);
    expect(routeSource).toMatch(/observeStopCheckShadow\(\{[\s\S]*?responded: res\.headersSent \? Promise\.resolve\(\) : new Promise<void>\(\(resolve\) => \{ res\.once\('finish', \(\) => resolve\(\)\); res\.once\('close', \(\) => resolve\(\)\); \}\)/);
    expect(DEV_GATED_FEATURES.filter((f) => f.configPath === 'intelligence.jevFirstStopCheck.enabled')).toHaveLength(1);
    const provenance = new JudgmentProvenanceLog({ dir: path.join(stateDir, 'jev-first-stop-provenance') });
    const askJev = vi.fn(async () => ({ model: 'jev-1.13.0', probability: 0.999, ms: 9, tokensIn: 70,
      choice: { label: 'waiting_on_other', probabilities: { finished: 0, waiting_on_other: 0.999, blocked_error: 0, could_continue: 0.001, unclear: 0 } } }));
    const { gateway, getPoint } = buildStopCheckJevFirst({ stateDir, developmentAgent: true,
      readConfig: () => undefined, provenance: () => provenance, readKey: () => 'test-key', askJev });
    expect(getPoint().stage).toBe('shadow');
    expect(buildStopCheckJevFirst({ stateDir, developmentAgent: false, readConfig: () => undefined,
      provenance: () => provenance, readKey: () => null, askJev }).getPoint().stage).toBe('off');
    await observeStopCheckShadow({ jev: { gateway, getPoint }, eventId: 'e2e-stop-1',
      content: { stopReason: 'Waiting on the Chief of Staff to approve the merge.', recentTurns: [] },
      incumbent: Promise.resolve({ ok: true, result: { decision: 'allow', rule: 'U_LEGIT_MISSING_INFO' as never, evidencePointer: {}, rationale: 'waiting', latencyMs: 5 } }) });
    expect(askJev).toHaveBeenCalledTimes(2); // both option orders (2026-12-03)
    const res = await request(app).get('/jev-first/summary').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.points).toEqual(expect.arrayContaining([expect.objectContaining({
      id: 'stop-check', decisions: 1, jevSettled: 0, incumbentHandled: 1, jevCalls: 2, jevTokensIn: 140,
    })]));

    const live = buildStopCheckJevFirst({ stateDir, developmentAgent: true,
      readConfig: () => ({ stage: 'live' }), provenance: () => provenance, readKey: () => 'test-key', askJev });
    const fallback = vi.fn(async () => ({ answer: false, model: 'incumbent' }));
    await live.gateway.decide({
      point: { ...live.getPoint(), auditRate: 0 }, state: 'The synthetic task is complete.', fallback,
    });
    expect(fallback).not.toHaveBeenCalled();
    const updated = await request(app).get('/jev-first/summary').set(auth());
    expect(updated.body.points).toEqual(expect.arrayContaining([expect.objectContaining({
      id: 'stop-check', decisions: 2, jevSettled: 1, incumbentHandled: 1, jevCalls: 4, jevTokensIn: 280,
    })]));
  });

  it('GET /decision-quality is alive (200, not 503) with the real shape', async () => {
    const res = await request(app).get('/decision-quality?sinceHours=24').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.error).toBeUndefined();
    expect(res.body.gate.enabled).toBe(true); // the dev-gate resolved the seam LIVE
    expect(Array.isArray(res.body.points)).toBe(true);
    // Census debt is surfaced even with zero decisions (the backlog is always visible).
    expect(res.body.censusDebt.wired).toBeGreaterThanOrEqual(3);
    expect(res.body.censusDebt.pending).toBeGreaterThan(0);
    expect(res.body.censusDebt.wiredButNoGrader).toEqual([]);
    // Pending-tracker adjudication is alive on the production init path: BOTH
    // buckets are always surfaced (a peer-minted tracker must be separable from a
    // genuinely-deleted one, never collapsed into one false "dead" list).
    expect(Array.isArray(res.body.censusDebt.pendingRefDead)).toBe(true);
    expect(Array.isArray(res.body.censusDebt.pendingRefUnverifiable)).toBe(true);
    // census-tracker-ref-kinds: and on the REAL production init path both are
    // EMPTY. This harness boots a fresh stateDir with no evolution queue — i.e.
    // exactly a fleet install that never minted the old machine-local ACT id.
    // Before the fleet-stable `backlog:` kind, that machine could not resolve a
    // single pending tracker; the debt signal was permanently uninformative.
    // If a future change reintroduces a machine-local or doc-path anchor, these
    // two lines are what catch it — on the boot path, not in a unit mock.
    expect(res.body.censusDebt.pendingRefUnverifiable, 'pending trackers must resolve on a fleet install').toEqual([]);
    expect(res.body.censusDebt.pendingRefDead, 'no pending tracker should read as deleted').toEqual([]);
    expect(res.body.rejections).toEqual({ enumInvalid: 0, rungMismatch: 0, ownerMismatch: 0, unknownDecisionPoint: 0 });
    // The three first-customer WIRED points are present in the census surface.
    const wiredPoints = (res.body.points as Array<any>).map((p) => p.decisionPoint);
    expect(wiredPoints).toContain(DP_EXTERNAL_HOG_KILL_LEAVE);
    expect(res.body.directJobSupervision).toMatchObject({ available: true,
      source: 'job-supervision-store', routerEnrollment: 'pending', denominator: 0 });
  });

  it('POST /decision-quality/grade-pass is alive (200, not 503) and returns the { graded, byRule, cursors } contract', async () => {
    const res = await request(app).post('/decision-quality/grade-pass').set(auth()).send({});
    expect(res.status).toBe(200);
    expect(res.body.error).toBeUndefined();
    expect(typeof res.body.graded).toBe('number');
    expect(res.body.graded).toBe(0); // no evidence yet, but the surface is ALIVE
    expect(typeof res.body.byRule).toBe('object');
    expect(typeof res.body.cursors).toBe('object');
    // The quality substrate DB the routes read was actually created on disk by prod init.
    expect(fs.existsSync(path.join(stateDir, 'server-data', 'feature-metrics.db'))).toBe(true);
  });

  it('POST /decision-quality/judged is alive (403 without a calling session, not 404 or 503) and the read carries both counts', async () => {
    const res = await request(app).post('/decision-quality/judged').set(auth())
      .send({ rule: 'sample-reading-v1', verdicts: [{ id: 'd-1', verdict: 'right', certain: true, own: false }] });
    expect(res.status).toBe(403);
    const none = { right: 0, wrong: 0, unknown: 0, disputed: 0, doubtful: 0, judges: 0 };
    const read = await request(app).get('/decision-quality').set(auth());
    expect(read.body.points[0].judgedSample).toEqual({ shown: none, stated: none });
  });

  it('run-end realcheck binding produces a non-zero graded count on the live read surface', async () => {
    const topicId = '99117';
    const registered = await request(app).post('/autonomous/register').set(auth()).send({
      topicId,
      condition: 'decision-quality live binding',
      workDir: tmpDir,
      startedAt: new Date().toISOString(),
    });
    expect(registered.status).toBe(200);
    const runId = String(registered.body.runId);
    const correlationId = 'd-e2e-realcheck-00000000-0000-4000-8000-000000000117';
    expect(new AutonomousRunStore(stateDir).recordDecisionCorrelation(topicId, runId, 'completion', correlationId)).toBe(true);

    const recorder = getDecisionQualityRecorder() as DecisionQualityRecorderImpl | null;
    expect(recorder).not.toBeNull();
    recorder!.recordSettlement({
      correlationId,
      mintedBy: 'router',
      enrolled: true,
      provenance: {
        decisionPoint: DP_COMPLETION_EVALUATE,
        context: { transcriptHash: 'e2e' },
        optionsPresented: ['met', 'not-met'],
        promptId: 'completion-evaluate-v1',
      },
      settledAttempt: { model: 'gpt-5.5', framework: 'codex-cli', usage: { inputTokens: 4, outputTokens: 1 } },
      verdictClass: 'met',
      mintedAtMs: Date.now() - 10,
      settledAtMs: Date.now(),
    } as never);

    const ended = await request(app).post(`/autonomous/${topicId}/run-end`).set(auth()).send({
      reason: 'met', runId, met: true, realcheck: { configured: true, outcome: 'pass', exitCode: 0 },
    });
    expect(ended.status).toBe(200);
    expect(ended.body.realcheckAnnotation).toBe('annotated-right');

    const conflict = await request(app).post(`/autonomous/${topicId}/run-end`).set(auth()).send({
      reason: 'replayed-opposite', runId, met: true, realcheck: { configured: true, outcome: 'fail', exitCode: 1 },
    });
    expect(conflict.body.realcheckAnnotation).toBe('conflicting-observation');

    const invalid = await request(app).post(`/autonomous/${topicId}/run-end`).set(auth()).send({
      reason: 'replayed-malformed', runId, met: true, realcheck: { configured: true, outcome: 'garbage' },
    });
    expect(invalid.body.realcheckPayloadInvalid).toBe(true);
    expect(invalid.body.realcheckAnnotation).toBe('skipped-terminal-record');

    const failTopicId = '99118';
    const failRegistered = await request(app).post('/autonomous/register').set(auth()).send({
      topicId: failTopicId,
      condition: 'decision-quality live failed-check binding',
      workDir: tmpDir,
      startedAt: new Date().toISOString(),
    });
    const failRunId = String(failRegistered.body.runId);
    const failCorrelationId = 'd-e2e-realcheck-00000000-0000-4000-8000-000000000118';
    expect(new AutonomousRunStore(stateDir).recordDecisionCorrelation(failTopicId, failRunId, 'completion', failCorrelationId)).toBe(true);
    recorder!.recordSettlement({
      correlationId: failCorrelationId,
      mintedBy: 'router',
      enrolled: true,
      provenance: {
        decisionPoint: DP_COMPLETION_EVALUATE,
        context: { transcriptHash: 'e2e-fail' },
        optionsPresented: ['met', 'not-met'],
        promptId: 'completion-evaluate-v1',
      },
      settledAttempt: { model: 'gpt-5.5', framework: 'codex-cli', usage: { inputTokens: 4, outputTokens: 1 } },
      verdictClass: 'met',
      mintedAtMs: Date.now() - 10,
      settledAtMs: Date.now(),
    } as never);
    const failedCheck = await request(app).post(`/autonomous/${failTopicId}/run-end`).set(auth()).send({
      reason: 'realcheck-fail', runId: failRunId, terminal: false, met: true,
      realcheck: { configured: true, outcome: 'fail', exitCode: 1 },
    });
    expect(failedCheck.body).toMatchObject({ terminal: false, realcheckAnnotation: 'annotated-wrong' });
    expect(new AutonomousRunStore(stateDir).getRecord(failTopicId)?.status).toBe('active');

    const view = await request(app).get('/decision-quality?sinceHours=24').set(auth());
    const point = (view.body.points as Array<any>).find((p) => p.decisionPoint === DP_COMPLETION_EVALUATE);
    expect(point.outcomesKnown).toBeGreaterThan(0);
    expect(point.gradeDistribution.right).toBeGreaterThan(0);
    expect(point.gradeDistribution.wrong).toBeGreaterThan(0);
  });

  it('a realcheck receipt write failure is named and cannot prevent terminalization', async () => {
    const topicId = '99119';
    const registered = await request(app).post('/autonomous/register').set(auth()).send({
      topicId, condition: 'receipt failure containment', workDir: tmpDir, startedAt: new Date().toISOString(),
    });
    const runId = String(registered.body.runId);
    const correlationId = 'd-e2e-realcheck-00000000-0000-4000-8000-000000000119';
    expect(new AutonomousRunStore(stateDir).recordDecisionCorrelation(topicId, runId, 'completion', correlationId)).toBe(true);
    const updateSpy = vi.spyOn(AutonomousRunStore.prototype, 'update');
    updateSpy.mockImplementationOnce(() => { throw new Error('disk unavailable'); });
    const ended = await request(app).post(`/autonomous/${topicId}/run-end`).set(auth()).send({
      reason: 'met', runId, met: true, realcheck: { configured: true, outcome: 'pass', exitCode: 0 },
    });
    updateSpy.mockRestore();
    expect(ended.status).toBe(200);
    expect(ended.body.realcheckAnnotation).toBe('observation-persist-error');
    expect(new AutonomousRunStore(stateDir).getRecord(topicId)?.status).toBe('ended');
  });

  it('requires a bearer token (401 without one)', async () => {
    const res = await request(app).get('/decision-quality');
    expect(res.status).toBe(401);
  });
});
