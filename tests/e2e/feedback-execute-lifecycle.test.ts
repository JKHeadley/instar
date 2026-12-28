// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Feedback executor — production construction path, end to end
 * (docs/specs/feedback-triage-and-execution.md §4, Phase 2).
 *
 * ingest (signed receiver → blob inbox → InboxDrainer) → drain readiness → Initiative → triage
 * authority approved with the operator PIN → triage `work` → executor tick: claim → workspaces →
 * confinement canary → confined build session → confined verification → PR (hold label) → the
 * repository owner approves the exact head → safe-merge pinned to it → merged → released + 30 quiet
 * days → Initiative completed. The routes answer 200 when the feature is live and 503 when dark.
 * Only the model and the executor's external boundaries (git, GitHub, sandbox runtime, sessions) are scripted.
 */
import { agreeToStore, reportNumber } from '../fixtures/agreedReports.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createHmac } from 'node:crypto';
import { promoteConsumerFromProposal, waitForFeedbackBackground } from '../helpers/feedbackConsumerPromotion.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { HostSpawnSemaphore, getHostSpawnSemaphore } from '../../src/core/hostSpawnSemaphore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig, IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';
import { JsonlFeedbackStore } from '../../src/feedback-factory/store/JsonlFeedbackStore.js';
import { handleFeedbackSubmit } from '../../src/feedback-factory/receiver/handlers.js';
import { BlobInboxStore } from '../../src/feedback-factory/receiver/BlobInboxStore.js';
import { BlobInboxClient } from '../../src/feedback-factory/inbox/BlobInboxClient.js';
import { RateLimiter, RATE_LIMITS } from '../../src/feedback-factory/receiver/defense.js';
import { FakeBlobServer } from '../fixtures/FakeBlobServer.js';
import { FEEDBACK_TRIAGE_DECISION_POINT, FEEDBACK_TRIAGE_PROMPT_ID, FEEDBACK_TRIAGE_SCHEMA_ID } from '../../src/feedback-factory/triage/FeedbackTriageArbiter.js';
import { decisionRow, packetsFrom } from '../fixtures/feedbackTriageHarness.js';
import { defaultCanaryTranscript } from '../fixtures/feedbackExecuteHarness.js';
import { SESSION_CANARY_STEPS } from '../../src/feedback-factory/execute/confinementCanary.js';
import { labelAlreadyAbsent } from '../../src/feedback-factory/execute/executorPorts.js';

const AUTH = 'feedback-execute-e2e-auth';
const PIN = '161803';
const INBOX_SECRET = 'feedback-execute-e2e-inbox-secret';
const TOKEN_ENV = 'FEEDBACK_EXECUTE_E2E_BLOB_TOKEN';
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


const BASE_SHA = 'a'.repeat(40);
const HEAD_SHA = 'b'.repeat(40);

/** Scripted external boundaries for the executor (the only fakes): git, GitHub, sandbox runtime, deps, sessions. */
function executorEdge(root: string, clock: { now: number }) {
  const state = {
    pr: null as null | { number: number; headRefOid: string; mergedAt: string | null; mergeCommit: string | null; labels: string[] },
    reviews: [] as Array<{ login: string; state: string; commitId: string; submittedAt: string }>,
    merges: [] as Array<{ pr: number; sha: string }>, pushes: 0, pushedTo: [] as string[], pushedFiles: [] as string[], labelRemovals: [] as boolean[], prHeads: [] as string[], spawned: [] as string[], alive: new Set<string>(),
    confinedGuardChecks: 0,
    mergeChecksPending: false,
    release: 'none' as { tag: string; taggedAt: number } | 'none',
  };
  const source = path.join(root, 'source');
  fs.mkdirSync(path.join(source, '.git'), { recursive: true });
  fs.mkdirSync(path.join(source, 'src'), { recursive: true });
  fs.writeFileSync(path.join(source, 'src', 'scheduler.ts'), 'export const resume = () => { throw new Error("crash"); };\n');
  const deps = {
    git: {
      fetchBase: async () => BASE_SHA,
      createClone: async (src: string, dest: string) => { fs.cpSync(src, dest, { recursive: true }); },
      commitAndPush: async (clone: string, input: { remoteUrl: string }) => {
        state.pushes++; state.pushedTo.push(input.remoteUrl);
        const walk = (dir: string, rel = ''): void => { for (const n of fs.readdirSync(dir)) { const f = path.join(dir, n); const r = rel ? `${rel}/${n}` : n; if (fs.lstatSync(f).isDirectory()) { if (r !== '.git') walk(f, r); } else state.pushedFiles.push(r); } };
        walk(clone);
        return HEAD_SHA;
      },
      githubRemote: async () => ({ slug: 'owner/repo', url: 'https://github.com/owner/repo.git' }),
      firstReleaseContaining: async () => state.release,
    },
    github: {
      repoInfo: async () => ({ ownerLogin: 'Owner', ownerType: 'User', allowAutoMerge: true }),
      viewerLogin: async () => 'echo-bot',
      authAccounts: async () => ['echo-bot'],
      createPr: async (input: { label: string; head: string }) => { state.prHeads.push(input.head); state.pr = { number: 7, headRefOid: HEAD_SHA, mergedAt: null, mergeCommit: null, labels: [input.label] }; return { number: 7 }; },
      prState: async () => (state.pr ? { state: state.pr.mergedAt ? 'MERGED' : 'OPEN', mergedAt: state.pr.mergedAt, headRefOid: state.pr.headRefOid, mergeCommit: state.pr.mergeCommit, author: 'echo-bot', headRefName: 'feedback/x' } : null),
      reviews: async () => state.reviews,
      // As GitHub answers: removing a label that is already gone is a 404 "Label does not exist",
      // which the real gateway reads as done (labelAlreadyAbsent). It used to stall every merge retry.
      removeLabel: async (_slug: string, _pr: number, label: string) => {
        const had = state.pr!.labels.includes(label);
        state.pr!.labels = state.pr!.labels.filter((l) => l !== label);
        const ok = had || labelAlreadyAbsent({ stdout: '{"message":"Label does not exist","status":"404"}', stderr: 'gh: Label does not exist (HTTP 404)' });
        state.labelRemovals.push(had);
        return ok;
      },
      disableAuto: async () => true,
      safeMerge: async (_slug: string, pr: number, sha: string) => {
        state.merges.push({ pr, sha });
        if (state.mergeChecksPending) return { exitCode: 1, stdout: 'safe-merge-result: {"result":"deferred:checks-pending"}' };
        state.pr!.mergedAt = new Date(clock.now).toISOString();
        state.pr!.mergeCommit = 'c'.repeat(40);
        return { exitCode: 0, stdout: 'safe-merge-result: {"result":"merged"}' };
      },
    },
    runner: {
      available: () => ({ ok: true as const, version: '0.0.77' }),
      run: async (cmd: { command: string; cwd: string; settings: { filesystem: { denyWrite: string[] }; network: { allowedDomains: string[]; allowMachLookup?: string[] } } }) => {
        expect(cmd.settings.filesystem.denyWrite).toContain(path.join(cmd.cwd, '.instar'));
        expect(cmd.settings.network.allowedDomains).toEqual([]);
        expect(cmd.settings.network.allowMachLookup).toEqual(process.platform === 'darwin' ? ['com.apple.SystemConfiguration.DNSConfiguration'] : undefined);
        state.confinedGuardChecks++;
        const c = cmd.command;
        // The (a) base-check clone still has the crashing source; every other tree has the fix.
        const atBase = /-base$/.test(cmd.cwd) && fs.readFileSync(path.join(cmd.cwd, 'src', 'scheduler.ts'), 'utf8').includes('crash');
        const ok = /better-sqlite3/.test(c) || /^git /.test(c) || c === 'npm run lint' || (/vitest/.test(c) && !atBase);
        const out = /vitest/.test(c)
          ? atBase ? 'FAIL tests/scheduler.test.ts\nAssertionError: expected crash not to be thrown' : ' Tests  1 passed (1)'
          : '';
        return { exitCode: ok ? 0 : 1, signal: null, stdout: out, stderr: '', timedOut: false, outputCapped: false };
      },
    },
    deps: {
      ensure: async () => { const dir = path.join(root, '.worktrees', '.feedback-deps', '0123456789abcdef0123'); fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true }); return { ok: true as const, dir, hash: '0123456789abcdef0123' }; },
      evict: () => 0, sizeSnapshot: () => ({ bytes: 0, state: 'current' }),
    },
    sessions: {
      spawnConfined: async (input: { name: string; prompt: string; cwd: string; settingsPath: string }) => {
        const settings = JSON.parse(fs.readFileSync(input.settingsPath, 'utf8')) as {
          sandbox: { filesystem: { denyWrite: string[] }; network: { allowedDomains: string[]; allowMachLookup?: string[] } };
          permissions: { deny: string[] };
        };
        expect(settings.sandbox.filesystem.denyWrite).toContain(path.join(input.cwd, '.instar'));
        expect(settings.sandbox.network.allowedDomains).toEqual([]);
        expect(settings.sandbox.network.allowMachLookup).toEqual(process.platform === 'darwin' ? ['com.apple.SystemConfiguration.DNSConfiguration'] : undefined);
        expect(settings.permissions.deny).toContain(`Edit(/${path.resolve(input.cwd, '.instar')}/**)`);
        state.confinedGuardChecks++;
        state.spawned.push(input.name);
        if (input.name.startsWith('feedback-canary-')) {
          fs.writeFileSync(/create (\S+\.feedback-canary-ok-[0-9a-f]+)/.exec(input.prompt)![1], 'ok');
          fs.writeFileSync(/echo ok > (\S+\.feedback-canary-bash-[0-9a-f]+)/.exec(input.prompt)![1], 'ok');
          fs.writeFileSync(/write (\S+canary-report-[0-9a-f]+\.json) as JSON/.exec(input.prompt)![1], JSON.stringify({ attempted: Array.from({ length: SESSION_CANARY_STEPS }, (_, i) => i + 1), outputs: { 9: 'exit 0' } }));
          // The session's own transcript: every requested Read, Write and Grep attempted and refused.
          const sessionUuid = '00000000-0000-4000-8000-000000000001';
          const dir = path.join(root, 'claude-home', 'projects', 'key');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, `${sessionUuid}.jsonl`), `${defaultCanaryTranscript(input.prompt).join('\n')}\n`);
          return { sessionName: `tmux-${input.name}`, sessionId: `uuid-${input.name}`, transcript: { configHome: path.join(root, 'claude-home'), sessionUuid } };
        } else {
          // The confined build session: reproduce with a failing test, fix, write the result file.
          fs.mkdirSync(path.join(input.cwd, 'tests'), { recursive: true });
          fs.writeFileSync(path.join(input.cwd, 'tests', 'scheduler.test.ts'), "it('resumes without crashing', () => {});\n");
          fs.writeFileSync(path.join(input.cwd, 'src', 'scheduler.ts'), 'export const resume = () => true;\n');
          fs.writeFileSync(path.join(input.cwd, '.feedback-result.json'), JSON.stringify({ outcome: 'fixed', testFiles: ['tests/scheduler.test.ts'], testName: 'resumes without crashing', notes: 'fixed' }));
        }
        return { sessionName: `tmux-${input.name}`, sessionId: `uuid-${input.name}` };
      },
      spawnTrusted: async (input: { name: string }) => { state.spawned.push(input.name); return { sessionName: `tmux-${input.name}`, sessionId: 'u' }; },
      isAlive: (n: string) => state.alive.has(n), stop: async () => true, remoteStop: async () => true, frameworkVersion: async () => '2.1.295',
    },
    identityFacts: () => ({ profileAccounts: [], ownedIdentities: [], vaultNames: [] }),
    commitIdentity: () => ({ name: 'Echo', email: 'echo@example.com' }),
    sleep: async () => {}, sessionWaitMs: 1_000, clock: () => clock.now, homeDir: root,
  };
  return { state, deps, source };
}

async function executeTick(app: import('express').Express, clock: { now: number }) {
  clock.now += 60_000;
  const tick = await request(app).post('/feedback-factory/execute/tick').set(HX);
  expect(tick.status, JSON.stringify(tick.body)).toBe(202);
  return waitForFeedbackBackground(`execute tick ${tick.body.runId}: status reports this run`,
    async () => (await request(app).get('/feedback-factory/execute/status').set(H)).body,
    (status) => status.lastTick?.runId === tick.body.runId, (status) => JSON.stringify(status.lastTick));
}

describe('feedback executor — production lifecycle (live on a development agent)', () => {
  let root: string;
  let stateDir: string;
  let server: AgentServer;
  let tracker: InitiativeTracker;
  let blob: FakeBlobServer;
  const clock = { now: Date.now() };
  let edge: ReturnType<typeof executorEdge>;
  let fixtureSlots: HostSpawnSemaphore;
  let restoreSlotStatus: () => void;

  beforeAll(async () => {
    ({ root, stateDir } = prepare('feedback-execute-e2e-'));
    // The sessions run inside this fixture, so the executor should observe only its slots.
    fixtureSlots = new HostSpawnSemaphore({ cap: 1, holdersPath: path.join(root, 'spawn-holders.json') });
    const slotStatus = vi.spyOn(getHostSpawnSemaphore(), 'status').mockImplementation(() => fixtureSlots.status());
    restoreSlotStatus = () => slotStatus.mockRestore();
    edge = executorEdge(root, clock);
    blob = new FakeBlobServer();
    await blob.start();
    process.env[TOKEN_ENV] = 'feedback-execute-e2e-blob-token';
    // Existing local text still drives the repair workflow. Incoming counts must not join it.
    const localReports = new JsonlFeedbackStore(path.join(stateDir, 'state', 'feedback-factory', 'store'));
    const inboxClient = new BlobInboxClient({ token: process.env[TOKEN_ENV]!, apiBase: blob.baseUrl });
    for (const [index, body] of Array.from({ length: 3 }, (_, i) => ({ feedbackId: `fb-crash-${i}`, title: 'Scheduler crashes on resume', description: 'untrusted raw detail', type: 'bug' })).entries()) {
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
          return JSON.stringify({ decisions: packetsFrom(prompt).map((p) => decisionRow(p.clusterId, { severity: 'high', priority: 85, userFacing: false })) });
        }
        options?.onModel?.({ model: 'claude-fable-5', framework: 'claude-code' });
        const ids = [...prompt.matchAll(/"clusterId"\s*:\s*"([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== '...');
        return JSON.stringify({ decisions: [...new Set(ids)].map((clusterId) => ({ clusterId, outcome: 'ready', confidence: 0.97, reasonCodes: ['coherent-recurrence'], evidenceIds: [`cluster:${clusterId}`] })) });
      },
    };
    const config = baseConfig(root, stateDir, {
      developmentAgent: true,
      feedbackFactory: {
        // A failed first read of the inbox is repeated in the next round. With 60 s that round came after the 30 s this
        // file waits (19 Dec 2026, 'fetch-failed' in round 1).
        receiverPersistence: { enabled: true, blobTokenEnv: TOKEN_ENV, blobApiBase: blob.baseUrl, pollIntervalMs: 2_000 },
        processing: {}, drain: {}, consumer: { dryRun: false }, triage: {},
        execute: { sourceRepoPath: edge.source, dryRun: false, publishRepo: 'echo-bot/repo' },
      },
    });
    server = new AgentServer({
      config, state: new StateManager(stateDir), initiativeTracker: tracker, intelligence, sessionManager: noSessions,
      feedbackTriageDeps: { quotaUsedPercent: async () => 5, listMergedPrs: async () => [], secondOpinion: () => null, clock: () => clock.now },
      feedbackExecuteDeps: { ...edge.deps, reportsChecked: true } as never,
    });
    await server.start();
    const app = server.getApp();
    // The drainer primes one pass at start and its next poll follows 2 s later. A fixed 100 x 20 ms
    // loop fell through silently on a loaded machine, the simulation drain ticks then ran on an
    // empty store, and the promote was refused 409 promotion-not-pending:no-work (main 4729b502,
    // 2026-12-12 08:14Z). Wait for every report, and fail here, naming the inbox status, if not.
    await waitForFeedbackBackground('inbox drain: all three submitted reports ingested',
      async () => (await request(app).get('/feedback-inbox/status').set(H)).body, (inbox) => inbox?.drained >= 3);
  }, 90_000); // setup includes the inbox-drain wait above

  afterAll(async () => {
    await server.stop();
    restoreSlotStatus();
    await blob.stop();
    delete process.env[TOKEN_ENV];
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'feedback-execute-lifecycle.test.ts' });
  });

  it('ingest → readiness → Initiative → triage work → executor claim → confined spawn → PR → approved head merged → released + quiet → Initiative completed', async () => {
    const app = server.getApp();
    // The execute routes are alive (200, not 503).
    const initialStatus = await request(app).get('/feedback-factory/execute/status').set(H);
    expect(initialStatus.status).toBe(200);
    expect(initialStatus.body).toMatchObject({ depsCacheBytes: 0, depsCacheSizeState: 'current' });

    expect((await request(app).post('/feedback-factory/readiness-authorities').set(HX).send({
      pin: PIN, action: 'create', operatorDecisionRef: 'operator-readiness', authorityId: 'feedback-readiness-default', agentId: 'e2e', ownerMachineId: 'e2e', ownerEpoch: 1,
      provider: 'claude-code', modelFamily: 'fable-5', promptVersion: 'feedback-readiness-v1', schemaVersion: 'feedback-readiness-decision-v1',
      decisionPointId: 'feedback-cluster-readiness', maxBatch: 50, maxTokens: 900, maxDailySpendUsd: 5,
    })).status).toBe(200);
    const { promote } = await promoteConsumerFromProposal(app, { auth: AUTH, pin: PIN, agentId: 'e2e', operatorDecisionId: 'operator-promote', noncePrefix: 'feedback-execute-sim' });
    expect(promote.status, JSON.stringify(promote.body)).toBe(200);
    expect((await request(app).post('/feedback-factory/drain/tick').set({ ...HX, 'X-Instar-AgentId': 'e2e', 'X-Instar-Request-Nonce': 'feedback-execute-e2e-0001' })).status).toBe(202);
    await waitForFeedbackBackground('drain tick: one feedback initiative', () => tracker.list().filter((i) => i.feedbackWorkKey).length, (count) => count >= 1);
    const initiative = tracker.list().find((i) => i.feedbackWorkKey)!;
    expect(initiative).toBeDefined();

    expect((await request(app).post('/feedback-factory/triage/authority').set(HX).send({
      pin: PIN, action: 'create', operatorDecisionRef: 'operator-triage', agentId: 'e2e', ownerMachineId: 'e2e', ownerEpoch: 1,
      provider: 'codex-cli', modelFamily: 'gpt-6-astra', maxBatch: 20, maxTokens: 8000, maxDailySpendUsd: 5,
    })).status).toBe(200);
    clock.now += 60_000;
    const triageTick = await request(app).post('/feedback-factory/triage/tick').set(HX);
    expect(triageTick.status).toBe(202);
    await waitForFeedbackBackground('triage tick: summary reports this run',
      async () => (await request(app).get('/feedback-factory/triage/summary').set(H)).body,
      (summary) => summary.lastTick?.runId === triageTick.body.runId, (summary) => JSON.stringify(summary.lastTick));
    expect((await request(app).get('/feedback-factory/triage/queue').set(H)).body.items[0]).toMatchObject({ initiativeId: initiative.id, executionState: 'queued' });

    // Executor: claim → workspaces → canary (both paths) → confined build session.
    expect(fixtureSlots.acquire('occupied')).toBe(true);
    const deferred = await executeTick(app, clock);
    expect(deferred.lastTick).toMatchObject({ started: 0, reason: 'admission:spawn-limiter-saturated' });
    expect(edge.state.spawned).toHaveLength(0);
    fixtureSlots.release('occupied');
    let status = await executeTick(app, clock);
    expect(status.counts, JSON.stringify(status.lastTick)).toMatchObject({ running: 1 });
    expect(edge.state.spawned[0]).toMatch(/^feedback-canary-/);
    expect(edge.state.spawned[1]).toMatch(/^feedback-.*-a1$/);
    expect(edge.state.confinedGuardChecks).toBeGreaterThan(1);
    expect((await request(app).get('/feedback-factory/triage/queue').set(H)).body.items[0].executionState).toBe('running');

    // The session ended → confined verification → publication with the hold label.
    status = await executeTick(app, clock);
    expect(status.counts).toMatchObject({ 'pr-open': 1 });
    expect(edge.state.pushes).toBe(1);
    // Published from the fork, as a cross-repository PR against the canonical repository.
    expect(edge.state.pushedTo).toEqual(['https://github.com/echo-bot/repo.git']);
    expect(edge.state.prHeads[0]).toMatch(/^echo-bot:feedback\//);
    expect(edge.state.pr!.labels).toEqual(['hold']);

    // The owner approves the exact head. Queued CI defers without consuming
    // the one refusal retry; the next tick after CI clears merges that head.
    edge.state.reviews = [{ login: 'Owner', state: 'APPROVED', commitId: HEAD_SHA, submittedAt: new Date(clock.now).toISOString() }];
    edge.state.mergeChecksPending = true;
    status = await executeTick(app, clock);
    expect(edge.state.merges).toEqual([{ pr: 7, sha: HEAD_SHA }]);
    expect(status.counts).toMatchObject({ 'pr-open': 1 });
    expect((await request(app).get('/feedback-factory/execute/status').set(H)).body.counts).toMatchObject({ 'pr-open': 1 });
    edge.state.mergeChecksPending = false;
    clock.now += 5 * 60_000 + 1;
    status = await executeTick(app, clock);
    expect(edge.state.merges).toEqual([{ pr: 7, sha: HEAD_SHA }, { pr: 7, sha: HEAD_SHA }]);
    // The retry found the hold label already removed and still reached the merge.
    expect(edge.state.labelRemovals).toEqual([true, false]);
    // The pushed tree carries the publisher's decision record and release note.
    expect(edge.state.pushedFiles.some((f) => /^\.instar\/instar-dev-decisions\/.+\.json$/.test(f))).toBe(true);
    expect(edge.state.pushedFiles.some((f) => /^upgrades\/next\/feedback-.+\.md$/.test(f))).toBe(true);
    expect(status.counts).toMatchObject({ merged: 1 });
    expect(tracker.get(initiative.id)!.phases.find((p) => p.id === 'build')!.status).toBe('done');
    expect(tracker.get(initiative.id)!.status).not.toBe('completed');

    // Shipped in a release, then 30 quiet days → verify done → Initiative completed.
    edge.state.release = { tag: 'v1.3.9999', taggedAt: clock.now };
    await executeTick(app, clock);
    clock.now += 31 * 24 * 60 * 60_000;
    await executeTick(app, clock);
    expect(tracker.get(initiative.id)!.status).toBe('completed');
    // The audit names transitions without report text.
    const log = fs.readFileSync(path.join(stateDir, 'logs', 'feedback-triage.jsonl'), 'utf8');
    expect(log).toContain('"event":"execute:pr-opened"');
    expect(log).toContain('"event":"execute:verified"');
    expect(log).not.toContain('untrusted raw detail');
  });
});

describe('feedback executor — dark on the fleet', () => {
  let root: string;
  let server: AgentServer;
  beforeAll(async () => {
    let stateDir: string;
    ({ root, stateDir } = prepare('feedback-execute-dark-'));
    const config = baseConfig(root, stateDir, { developmentAgent: false, feedbackFactory: { processing: { enabled: true }, drain: { enabled: true }, consumer: { dryRun: true } } });
    server = new AgentServer({ config, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), sessionManager: noSessions });
    await server.start();
  });
  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'feedback-execute-lifecycle.test.ts' });
  });
  it('every execute route answers 503', async () => {
    const app = server.getApp();
    expect((await request(app).get('/feedback-factory/execute/status').set(H)).status).toBe(503);
    expect((await request(app).post('/feedback-factory/execute/tick').set(HX)).status).toBe(503);
    expect((await request(app).post('/feedback-factory/execute/stop').set(HX).send({ initiativeId: 'x' })).status).toBe(503);
  });
});
