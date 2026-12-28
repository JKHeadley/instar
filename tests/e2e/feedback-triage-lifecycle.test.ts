// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Feedback triage — production construction path, end to end
 * (docs/specs/feedback-triage-and-execution.md, Phase 1).
 *
 * ingest (signed receiver → blob inbox → InboxDrainer) → drain readiness → Initiative →
 * triage authority approved with the operator PIN → triage tick → (work → class-review done,
 * ranked queue) and (ignore → shadow hold → Initiative paused). The routes answer 200 when the
 * feature is live and 503 when it is dark. Only the model and external I/O are scripted.
 */
import { agreeToStore, reportNumber } from '../fixtures/agreedReports.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createHmac } from 'node:crypto';
import { promoteConsumerFromProposal } from '../helpers/feedbackConsumerPromotion.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig, IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';
import type { SubscriptionAccount, SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import type { FeedbackDrainStore } from '../../src/feedback-factory/drain/FeedbackDrainStore.js';
import { JsonlFeedbackStore } from '../../src/feedback-factory/store/JsonlFeedbackStore.js';
import { handleFeedbackSubmit } from '../../src/feedback-factory/receiver/handlers.js';
import { BlobInboxStore } from '../../src/feedback-factory/receiver/BlobInboxStore.js';
import { BlobInboxClient } from '../../src/feedback-factory/inbox/BlobInboxClient.js';
import { RateLimiter, RATE_LIMITS } from '../../src/feedback-factory/receiver/defense.js';
import { FakeBlobServer } from '../fixtures/FakeBlobServer.js';
import { FEEDBACK_TRIAGE_DECISION_POINT, FEEDBACK_TRIAGE_PROMPT_ID, FEEDBACK_TRIAGE_SCHEMA_ID } from '../../src/feedback-factory/triage/FeedbackTriageArbiter.js';
import { decisionRow, packetsFrom } from '../fixtures/feedbackTriageHarness.js';
import { summarizeInboxStatus } from '../helpers/inboxDrainDiagnostics.js';

const AUTH = 'feedback-triage-e2e-auth';
const PIN = '161803';
const INBOX_SECRET = 'feedback-triage-e2e-inbox-secret';
const TOKEN_ENV = 'FEEDBACK_TRIAGE_E2E_BLOB_TOKEN';
const H = { Authorization: `Bearer ${AUTH}` };
const HX = { ...H, 'X-Instar-Request': '1' };
const baseConfig = (root: string, stateDir: string, extra: Record<string, unknown>) => ({
  projectName: 'e2e', projectDir: root, stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, requestTimeoutMs: 30_000, version: '0.0.0',
  sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
  scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {}, ...extra,
}) as unknown as InstarConfig;
const noSessions = { listRunningSessions: () => [], getSession: () => null, getRunningSessionPanePids: () => [], on: () => undefined } as never;

function prepare(prefix: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const stateDir = path.join(root, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'feedback-factory', 'store'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'e2e', authToken: AUTH, dashboardPin: PIN }));
  return { root, stateDir };
}

/**
 * The drain and triage ticks answer 202 and run in the background; neither exposes a completion
 * promise to the HTTP caller, so the test waits on the observable result. A fixed 200 x 10 ms loop
 * (about 2 s) failed main on a loaded Studio (2026-11-27, e2e shard at 1332 s): wait on the same
 * condition up to a deadline instead, and say what was last seen if it is not reached. The lifecycle
 * assertions that follow are unchanged.
 */
const BACKGROUND_TICK_DEADLINE_MS = 30_000;
async function waitForBackground<T>(label: string, probe: () => Promise<T> | T, done: (value: T) => boolean, describeLast: (value: T) => Promise<string> | string): Promise<T> {
  const startedAt = Date.now();
  let last = await probe();
  while (!done(last) && Date.now() - startedAt < BACKGROUND_TICK_DEADLINE_MS) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    last = await probe();
  }
  if (!done(last)) throw new Error(`${label} not reached within ${BACKGROUND_TICK_DEADLINE_MS} ms; last seen: ${await describeLast(last)}`);
  return last;
}

describe('feedback triage — production lifecycle (live on a development agent)', () => {
  let root: string;
  let stateDir: string;
  let server: AgentServer;
  let tracker: InitiativeTracker;
  let blob: FakeBlobServer;

  beforeAll(async () => {
    ({ root, stateDir } = prepare('feedback-triage-e2e-'));
    blob = new FakeBlobServer();
    await blob.start();
    process.env[TOKEN_ENV] = 'feedback-triage-e2e-blob-token';
    // Existing local text still drives the repair workflow. Incoming counts must not join it.
    const localReports = new JsonlFeedbackStore(path.join(stateDir, 'state', 'feedback-factory', 'store'));
    const inboxClient = new BlobInboxClient({ token: process.env[TOKEN_ENV]!, apiBase: blob.baseUrl });
    const submissions = [
      ...Array.from({ length: 3 }, (_, i) => ({ feedbackId: `fb-crash-${i}`, title: 'Scheduler crashes on resume', description: 'untrusted raw detail about the crash', type: 'bug' })),
      { feedbackId: 'fb-color-0', title: 'Tooltip colour slightly too pale', description: 'cosmetic only', type: 'feature' },
    ];
    for (const [index, body] of submissions.entries()) {
      localReports.addFeedback({ ...body, feedbackId: reportNumber('local-' + index),
        receivedAt: new Date().toISOString(), verified: true });
      const timestamp = String(Date.now() + index);
      const signature = createHmac('sha256', INBOX_SECRET).update(`${timestamp}.${JSON.stringify(body)}`).digest('hex');
      const received = await handleFeedbackSubmit({ headers: { 'user-agent': 'instar/1.3.0', 'x-instar-signature': signature, 'x-instar-timestamp': timestamp }, body },
        { store: new BlobInboxStore(inboxClient), rateLimiter: new RateLimiter(RATE_LIMITS), secret: INBOX_SECRET, now: Number(timestamp) });
      expect(received.status).toBe(200);
    }
    agreeToStore(stateDir);
    tracker = new InitiativeTracker(stateDir);
    const intelligence: IntelligenceProvider = {
      evaluate: async (prompt: string, options?: IntelligenceOptions) => {
        if (prompt.includes('registered Feedback Factory triage authority')) {
          options?.onModel?.({ model: 'gpt-6-astra', framework: 'codex-cli' });
          return JSON.stringify({ decisions: packetsFrom(prompt).map((p) => decisionRow(p.clusterId, /pale/i.test(p.title)
            ? { disposition: 'ignore', reason: 'low-value', severity: 'low', priority: 10 }
            : { severity: 'high', priority: 85 })) });
        }
        options?.onModel?.({ model: 'claude-fable-5', framework: 'claude-code' });
        const ids = [...prompt.matchAll(/"clusterId"\s*:\s*"([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== '...');
        return JSON.stringify({ decisions: [...new Set(ids)].map((clusterId) => ({ clusterId, outcome: 'ready', confidence: 0.97, reasonCodes: ['coherent-recurrence'], evidenceIds: [`cluster:${clusterId}`] })) });
      },
    };
    const config = baseConfig(root, stateDir, {
      developmentAgent: true,
      feedbackFactory: {
        receiverPersistence: { enabled: true, blobTokenEnv: TOKEN_ENV, blobApiBase: blob.baseUrl, pollIntervalMs: 60_000 },
        processing: {}, drain: {}, consumer: { dryRun: false }, triage: {},
      },
    });
    server = new AgentServer({
      config, state: new StateManager(stateDir), initiativeTracker: tracker, intelligence, sessionManager: noSessions,
      feedbackTriageDeps: { quotaUsedPercent: async () => 5, listMergedPrs: async () => [], secondOpinion: () => null },
    });
    await server.start();
    const app = server.getApp();
    // The drainer primes one pass at start and its next poll is a minute away, so a loaded machine can
    // still be mid-pass here. A fixed 100 x 20 ms loop fell through silently and the drain tick then saw
    // fewer reports than were submitted (main 95305b7e, 2026-11-28 19:05Z). Wait to the same deadline as
    // the background ticks, and fail here, naming the inbox status, if the drain never completes.
    await waitForBackground('inbox drain: every submitted report ingested', async () => (await request(app).get('/feedback-inbox/status').set(H)).body,
      (inbox) => inbox?.drained >= submissions.length, (inbox) => summarizeInboxStatus(inbox));
  });

  afterAll(async () => {
    await server.stop();
    await blob.stop();
    delete process.env[TOKEN_ENV];
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'feedback-triage-lifecycle.test.ts' });
  });

  it('ingest → readiness → Initiative → approved triage → work is queued, ignore is shadow-held and paused', async () => {
    const app = server.getApp();
    // The triage routes are alive (200, not 503) and wait for the operator.
    const waiting = await request(app).get('/feedback-factory/triage/summary').set(H);
    expect(waiting.status).toBe(200);
    expect(waiting.body.authority).toBe('awaiting-approval');

    // Drain: readiness authority + consumer promotion (operator PIN), then one tick creates the Initiatives.
    expect((await request(app).post('/feedback-factory/readiness-authorities').set(HX).send({
      pin: PIN, action: 'create', operatorDecisionRef: 'operator-readiness', authorityId: 'feedback-readiness-default', agentId: 'e2e', ownerMachineId: 'e2e', ownerEpoch: 1,
      provider: 'claude-code', modelFamily: 'fable-5', promptVersion: 'feedback-readiness-v1', schemaVersion: 'feedback-readiness-decision-v1',
      decisionPointId: 'feedback-cluster-readiness', maxBatch: 50, maxTokens: 900, maxDailySpendUsd: 5,
    })).status).toBe(200);
    const { promote } = await promoteConsumerFromProposal(app, { auth: AUTH, pin: PIN, agentId: 'e2e', operatorDecisionId: 'operator-promote', noncePrefix: 'feedback-triage-sim' });
    expect(promote.status, JSON.stringify(promote.body)).toBe(200);
    const drainTick = await request(app).post('/feedback-factory/drain/tick')
      .set({ ...HX, 'X-Instar-AgentId': 'e2e', 'X-Instar-Request-Nonce': 'feedback-triage-e2e-0001' });
    expect(drainTick.status).toBe(202);
    await waitForBackground('drain tick: two feedback initiatives', () => tracker.list().filter((i) => i.feedbackWorkKey).length, (count) => count >= 2,
      async (count) => `${count} initiative(s); drain status ${JSON.stringify((await request(app).get('/feedback-factory/drain/status').set(H)).body).slice(0, 600)}`);
    const initiatives = tracker.list().filter((i) => i.feedbackWorkKey);
    const drainStatus = await request(app).get('/feedback-factory/drain/status').set(H);
    expect(initiatives, JSON.stringify(drainStatus.body)).toHaveLength(2);

    // Triage authority: the agent's Bearer cannot approve; the operator's PIN does.
    const triageAuthority = {
      action: 'create', operatorDecisionRef: 'operator-triage', agentId: 'e2e', ownerMachineId: 'e2e', ownerEpoch: 1,
      provider: 'codex-cli', modelFamily: 'gpt-6-astra', maxBatch: 20, maxTokens: 8000, maxDailySpendUsd: 5,
    };
    expect((await request(app).post('/feedback-factory/triage/authority').set(HX).send(triageAuthority)).status).toBe(403);
    const approved = await request(app).post('/feedback-factory/triage/authority').set(HX).send({ ...triageAuthority, pin: PIN });
    expect(approved.status).toBe(200);

    const tick = await request(app).post('/feedback-factory/triage/tick').set(HX);
    expect(tick.status).toBe(202);
    const summary = await waitForBackground('triage tick: summary reports this run', () => request(app).get('/feedback-factory/triage/summary').set(H),
      (response) => response.body.lastTick?.runId === tick.body.runId, (response) => JSON.stringify(response.body).slice(0, 600));
    expect(summary.body).toMatchObject({ authority: 'active', counts: { work: 1, hold: 1 }, byReason: { 'hold:ignore-shadow': 1 }, ignoreLive: false });

    const queue = await request(app).get('/feedback-factory/triage/queue').set(H);
    expect(queue.status).toBe(200);
    expect(queue.body.items).toHaveLength(1);
    expect(queue.body.items[0]).toMatchObject({ severity: 'high', priority: 85, executionState: 'queued' });
    const work = tracker.get(queue.body.items[0].initiativeId)!;
    expect(work.status).toBe('active');
    expect(work.phases.find((p) => p.id === 'class-review')!.status).toBe('done');
    const ignored = initiatives.find((i) => i.id !== work.id)!;
    expect(tracker.get(ignored.id)!.status).toBe('paused');

    // Triage never wrote Cluster.status or report statuses.
    const clusters = fs.readFileSync(path.join(stateDir, 'state', 'feedback-factory', 'store', 'clusters.jsonl'), 'utf8');
    expect(clusters).not.toMatch(/"status":"(resolved|wontfix|ignored|held)"/);
    // The audit log names the decisions without report text.
    const log = fs.readFileSync(path.join(stateDir, 'logs', 'feedback-triage.jsonl'), 'utf8');
    expect(log).toContain('"event":"decision"');
    expect(log).not.toContain('untrusted raw detail');
    // The digest shows one feedback summary line instead of per-item flags.
    const digest = tracker.digest(new Date(Date.now() + 8 * 24 * 60 * 60_000));
    expect(digest.items.filter((i) => i.reason === 'feedback-summary')).toHaveLength(1);
    expect(digest.items.filter((i) => initiatives.some((x) => x.id === i.initiativeId))).toHaveLength(0);

    // Finished work leaves the queue and its count on both routes; reopened, it is back.
    const both = async () => [(await request(app).get('/feedback-factory/triage/queue').set(H)).body.items.length, (await request(app).get('/feedback-factory/triage/summary').set(H)).body];
    await tracker.update(work.id, { status: 'completed' });
    expect(await both()).toMatchObject([0, { queueDepth: 0, closedWork: 1, counts: { work: 0, hold: 1 } }]);
    await tracker.update(work.id, { status: 'active' });
    expect(await both()).toMatchObject([1, { queueDepth: 1, closedWork: 0, counts: { work: 1, hold: 1 } }]);
  });
});

describe('feedback triage — dark on the fleet', () => {
  let root: string;
  let server: AgentServer;

  beforeAll(async () => {
    let stateDir: string;
    ({ root, stateDir } = prepare('feedback-triage-dark-'));
    const config = baseConfig(root, stateDir, {
      developmentAgent: false,
      feedbackFactory: { processing: { enabled: true }, drain: { enabled: true }, consumer: { dryRun: true } },
    });
    server = new AgentServer({ config, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), sessionManager: noSessions });
    await server.start();
  });
  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'feedback-triage-lifecycle.test.ts' });
  });

  it('every triage route answers 503 while the drain itself is live', async () => {
    const app = server.getApp();
    expect((await request(app).get('/feedback-factory/drain/status').set(H)).status).toBe(200);
    for (const route of ['/feedback-factory/triage/summary', '/feedback-factory/triage/queue', '/feedback-factory/triage/authority/proposal']) {
      expect((await request(app).get(route).set(H)).status).toBe(503);
    }
    expect((await request(app).post('/feedback-factory/triage/tick').set(HX)).status).toBe(503);
    expect((await request(app).post('/feedback-factory/triage/plan').set(HX).send({ action: 'ignore-live' })).status).toBe(503);
  });
});

// Keep the registry constants referenced so a rename breaks this lifecycle test loudly.
void [FEEDBACK_TRIAGE_DECISION_POINT, FEEDBACK_TRIAGE_PROMPT_ID, FEEDBACK_TRIAGE_SCHEMA_ID];

describe('feedback triage — production account-selection wiring', () => {
  it('initializes the live route and makes one decision through a verified spare Codex account', async () => {
    const { root, stateDir } = prepare('feedback-triage-account-e2e-');
    const now = Date.UTC(2026, 9, 31, 6, 0);
    const homes = ['ambient', 'spare'].map((id): SubscriptionAccount => {
      const configHome = path.join(root, id);
      fs.mkdirSync(configHome, { recursive: true });
      const email = `${id}@example.test`;
      const idToken = `x.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.x`;
      fs.writeFileSync(path.join(configHome, 'auth.json'), JSON.stringify({ tokens: { id_token: idToken, account_id: id } }));
      return { id, nickname: id, email, provider: 'openai', framework: 'codex-cli', configHome,
        status: 'active', enrolledAt: new Date(now).toISOString(), version: 1 } as SubscriptionAccount;
    });
    const modelAccounts: string[] = [];
    const intelligence: IntelligenceProvider = {
      frameworkId: 'codex-cli',
      evaluate: async (prompt, options) => {
        if (options?.launchGuard && !options.launchGuard()) throw new Error('launch guard refused');
        modelAccounts.push(options?.accountOverride?.accountId ?? 'unbound');
        options?.onModel?.({ model: 'gpt-6-astra', framework: 'codex-cli' });
        return JSON.stringify({ decisions: packetsFrom(prompt).map((packet) => decisionRow(packet.clusterId)) });
      },
    };
    const window = (usedPercent: number) => ({ usedPercent, remainingPercent: 100 - usedPercent,
      windowMinutes: 10080, resetsAt: 1795000000, resetsAtIso: null, resetsInSeconds: null });
    const config = baseConfig(root, stateDir, { developmentAgent: true,
      feedbackFactory: { processing: {}, drain: {}, consumer: { dryRun: true }, triage: { accountSelectionMode: 'on' } },
    });
    const tracker = new InitiativeTracker(stateDir);
    const server = new AgentServer({ config, state: new StateManager(stateDir), initiativeTracker: tracker,
      intelligence, sessionManager: noSessions,
      subscriptionPool: { list: () => homes, get: (id: string) => homes.find((account) => account.id === id) } as unknown as SubscriptionPool,
      codexLiveUsageReader: async ({ codexHome } = {}) => ({ source: 'codex-app-server', rolloutPath: '', threadId: null,
        capturedAt: new Date(now).toISOString(), model: null, planType: 'pro', rateLimitReachedType: null,
        primary: window(codexHome === homes[0].configHome ? 96 : 10), secondary: null }),
      feedbackTriageDeps: { listMergedPrs: async () => [], secondOpinion: () => null, clock: () => now },
    });
    try {
      await server.start();
      const app = server.getApp();
      const drain = (server as unknown as { feedbackDrain: { store: FeedbackDrainStore; authorityBinding: () => { ownerMachineId: string | null; ownerEpoch: number } } }).feedbackDrain;
      const binding = drain.authorityBinding();
      drain.store.startRun({ ownerHost: binding.ownerMachineId!, ownerEpoch: binding.ownerEpoch, leaseMs: 60_000 });
      const waiting = await request(app).get('/feedback-factory/triage/summary').set(H);
      expect(waiting.status).toBe(200);
      const approved = await request(app).post('/feedback-factory/triage/authority').set(HX)
        .send({ action: 'create', pin: PIN, operatorDecisionRef: 'account-e2e-owner-pin',
          agentId: 'e2e', ownerMachineId: binding.ownerMachineId, ownerEpoch: binding.ownerEpoch,
          provider: 'codex-cli', modelFamily: 'gpt-6-astra', maxBatch: 20, maxTokens: 8000, maxDailySpendUsd: 5 });
      expect(approved.status, JSON.stringify(approved.body)).toBe(200);
      const canonical = path.join(stateDir, 'state', 'feedback-factory', 'store');
      fs.writeFileSync(path.join(canonical, 'clusters.jsonl'), `${JSON.stringify({ clusterId: 'spare-e2e', title: 'Jobs page crashes', type: 'bug', reportCount: 2,
        createdAt: new Date(now - 86_400_000).toISOString(), updatedAt: new Date(now).toISOString() })}\n`);
      fs.writeFileSync(path.join(canonical, 'feedback.jsonl'), `${JSON.stringify({ feedbackId: reportNumber('spare'), title: 'Jobs page crashes',
        description: 'Opening jobs crashes', type: 'bug', clusterId: 'spare-e2e', receivedAt: new Date(now).toISOString() })}\n`);
      agreeToStore(stateDir);
      await tracker.create({ id: 'feedback-spare-e2e', kind: 'task', pipelineStage: 'outline', feedbackWorkKey: 'feedback-work:spare-e2e:1',
        title: 'Jobs page crashes', description: 'd', phases: [{ id: 'class-review', name: 'Class review' }],
        links: [{ type: 'other', label: 'Feedback cluster', ref: 'spare-e2e' }] });
      const tick = await request(app).post('/feedback-factory/triage/tick').set(HX);
      expect(tick.status).toBe(202);
      const summary = await waitForBackground('spare-account triage tick: summary reports this run', () => request(app).get('/feedback-factory/triage/summary').set(H),
        (response) => response.body.lastTick?.runId === tick.body.runId, (response) => JSON.stringify(response.body).slice(0, 600));
      expect(summary.body.lastTick).toMatchObject({ result: 'succeeded', calls: 1, decided: 1 });
      expect(modelAccounts).toEqual(['spare']);
    } finally {
      await server.stop();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'feedback-triage-lifecycle.test.ts' });
    }
  });
});
