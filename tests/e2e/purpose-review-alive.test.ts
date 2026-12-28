/**
 * Production-path proof for Project Momentum S11 (docs/specs/project-momentum-s11-purpose-review.md): AgentServer mounts
 * the purpose routes from the same options server.ts passes, and the S11 runtime (started the way
 * startProjectMomentumRuntime starts it) fills the hub. With the gate closed the routes answer 503 / `enabled: false`;
 * with it open the coverage route answers 200 from the running review, a bound session records a pull request link
 * through the real bind-token route, and the purpose-pr-link record carries this machine's id from the route, never the
 * body. The priority register keeps serving with S11 on. No network call runs.
 */
import { describe, it, expect, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type express from 'express';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { startPurposeReviewRuntime } from '../../src/server/purposeReviewServiceRuntime.js';
import { purposeReviewHub } from '../../src/server/purposeReviewRuntime.js';
import { PURPOSE_REVIEW_CAPABILITY, purposeGateOpen } from '../../src/core/PurposeReviewRecords.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const KEY = 'telegram:150870';
const servers: AgentServer[] = [];
const dirs: string[] = [];
const stops: Array<() => void> = [];
const auth = { Authorization: 'Bearer e2e-token' };

type BootOpts = {
  /** The commitment reader startProjectMomentumRuntime passes (CommitmentTracker); absent keeps the default boot. */
  commitments?: Parameters<typeof startPurposeReviewRuntime>[0]['commitments'];
  /** Projects the Chief of Staff registry lists, so a review pass has something to judge. */
  projects?: Array<{ conversationKey: string; title: string }>;
};

function boot(gateOpen: boolean, opts: BootOpts = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'purpose-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  const config = {
    projectName: 'purpose-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
    projectMomentum: { enabled: true, purposeReview: { builtin: { enabled: true, mode: 'observe' } } },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  sessionManager.listRunningSessions = () => [{ id: 'inc-1', tmuxSession: 'echo-project-momentum', telegramTopicId: 150870, framework: 'claude-code', startedAt: new Date(0).toISOString() }];
  const entries: MomentumUnionEntry[] = [];
  const union = () => ({ complete: true, entries });
  let seq = 0;
  const emitter = { emit: (_store: string, _rk: string, build: (h: unknown, origin: string) => Record<string, unknown> | null) => {
    const data = build({ physical: Date.now() + ++seq, logical: 0, node: 'm-studio' }, 'm-studio');
    if (!data) return { outcome: 'dropped:invalid' };
    entries.push({ origin: 'm-studio', data } as MomentumUnionEntry);
    return { outcome: 'emitted', seq };
  } };
  // The S11 runtime, started as startProjectMomentumRuntime starts it (Momentum on, the capability advertised or not).
  const rt = startPurposeReviewRuntime({
    union, stateDir, projectDir: dir, selfMachineId: 'm-studio', repo: 'o/r', config, liveConfig: { get: <T,>(_p: string, f: T) => f },
    momentumEnabled: () => true, holdsLease: () => true, emitter: emitter as never,
    poolAdverts: () => ({ machines: [{ machineId: 'm-studio', stateSyncReceive: { [PURPOSE_REVIEW_CAPABILITY]: gateOpen } }], selfAdvertises: gateOpen }),
    // The same composition startProjectMomentumRuntime uses: Momentum on, the switch on, every pool machine advertising.
    gateFor: (ad) => purposeGateOpen({ momentumEnabled: true, builtinEnabled: true }, ad.machines, { machineId: 'm-studio', advertises: ad.selfAdvertises }), model: null, gh: null, cosLoop: () => (opts.projects ? { projectsSummary: () => opts.projects } : null), topicMemory: undefined, subscribeStop: null,
    stallStanding: () => false, scrub: (t) => t,
    ...(opts.commitments ? { commitments: opts.commitments } : {}),
  });
  stops.push(rt.stop);
  const bindAuth = createConversationBindAuth(stateDir);
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir),
    projectMomentumUnion: union, conversationBindAuth: bindAuth, meshSelfId: 'm-studio',
    chiefOfStaffLoop: { bindingSummary: (k: string) => (k === KEY ? { closed: false } : null), priorityRegister: () => ({ available: true, priorities: new Map(), projects: [] }), projectsSummary: () => [], isOwnerPaused: () => false, on: () => undefined } as never,
    replicatedRecordEmitter: emitter as never } as never);
  servers.push(server);
  return { app: server.getApp() as express.Express, entries, rt, stateDir, bindToken: bindAuth.mint('echo-project-momentum', [150870]) };
}

afterEach(() => { for (const s of stops.splice(0)) s(); purposeReviewHub.resetForTests(); });
afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/purpose-review-alive.test.ts' });
});

describe('Project Momentum S11 — production wiring', () => {
  it('gate open: the coverage route is alive (200) and reports the running review in observe mode', async () => {
    const { app } = boot(true);
    const cov = await request(app).get('/work/projects/momentum/purpose/coverage').set(auth);
    expect(cov.status).toBe(200);
    expect(cov.body).toMatchObject({ enabled: true, configuredMode: 'observe', effectiveMode: 'observe', uninstrumentedReplyPaths: ['threadline'] });
  });

  it('refuses brief intake and reports a fixed reason if the local delivery store cannot open', async () => {
    const { app, entries } = boot(true);
    const marker = 'purpose-intake-private-fixture-marker';
    const ref = 'startup-failure-brief';
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => undefined);
    const makeDirectory = vi.spyOn(fs, 'mkdirSync').mockImplementationOnce(() => {
      throw new Error(`EACCES: ${marker}`);
    });
    try {
      const handleBrief = purposeReviewHub.meshHandlers().purposeBrief!;
      const outcome = await handleBrief({
        type: 'purposeBrief', briefId: ref, slotId: 'startup-failure-slot', epoch: 1,
        destinationSession: 'echo-project-momentum', conversationKey: KEY,
        envelope: '', envelopeHash: '', recordRevision: 1,
        builtFrom: { epoch: 1, ownerMachine: 'm-studio', audienceAccess: 'owner', recordRevision: 1 },
      }, 'm-studio', {} as Parameters<typeof handleBrief>[2]);
      expect(makeDirectory).toHaveBeenCalledWith(path.join(dirs[dirs.length - 1], '.instar'), { recursive: true });
      expect(outcome).toEqual({ outcome: 'refused', briefId: ref, reason: 'purpose-review-off' });
      expect(entries.some((entry) => entry.data.recordType === 'purpose-intake-seen')).toBe(false);
      const event = report.mock.calls.map(([input]) => input)
        .find((input) => input.feature === 'ProjectMomentum.purposeReview.intake');
      expect(event).toMatchObject({
        reason: 'spawn-error',
        fallback: "Refuse every brief on this machine (the sender records couldn't send)",
      });
      expect(JSON.stringify(event)).not.toContain(marker);
    } finally {
      makeDirectory.mockRestore();
      report.mockRestore();
    }
    expect((await request(app).get('/work/projects/momentum/purpose/coverage').set(auth)).status).toBe(200);
  });

  it('gate open: a bound session records a pull request link; the machine id comes from the route, never the body', async () => {
    const { app, entries, bindToken } = boot(true);
    const r = await request(app).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).set(auth).set('X-Instar-Bind-Token', bindToken).send({ pr: 4120, headSha: 'abcdef1234567', machineId: 'm-forged' });
    expect(r.status).toBe(202);
    const rec = entries.find((e) => e.data.recordType === 'purpose-pr-link');
    expect(rec?.data).toMatchObject({ writerRole: 'server', conversationKey: KEY });
    expect((rec!.data.body as { machineId: string; sessionName: string }).machineId).toBe('m-studio');
    expect((rec!.data.body as { sessionName: string }).sessionName).toBe('echo-project-momentum');
  });

  it('gate open: the cutover route refuses until the graduation evidence and the prototype comparison exist (amendment ask 4)', async () => {
    const { app } = boot(true);
    // The prototype's verdict folders sit at the default path with no config set: the comparison is required.
    const proto = path.join(dirs[dirs.length - 1], '.instar/state/handoffs/project-alignment/purpose-check-2026-11-29');
    fs.mkdirSync(proto, { recursive: true });
    fs.writeFileSync(path.join(proto, 'engine-verdict.md'), 'Verdict: on purpose\n');
    const r = await request(app).post('/work/projects/momentum/purpose/cutover').set(auth).send({});
    expect(r.status).toBe(409);
    expect(r.body.ok).toBe(false);
    expect(typeof r.body.reason).toBe('string');
  });

  it('gate closed: the routes answer 503 or enabled:false, and the review pass does nothing', async () => {
    const { app, entries, rt, bindToken } = boot(false);
    expect((await request(app).get('/work/projects/momentum/purpose/coverage').set(auth)).body).toEqual({ enabled: false });
    expect((await request(app).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).set(auth).set('X-Instar-Bind-Token', bindToken).send({ pr: 1, headSha: 'abcdef1' })).status).toBe(503);
    expect(await rt.service.tick()).toBe('off');
    expect(entries).toHaveLength(0);
  });

  it('gate open: a review pass with the commitment tracker unreadable records commitments unknown on the verdict, never drifted (case 140)', async () => {
    // The production reader returns null when the tracker cannot be read, and may throw; both read as unknown.
    for (const commitments of [() => null, () => { throw new Error('tracker file locked'); }]) {
      const { entries, rt } = boot(true, { commitments, projects: [{ conversationKey: KEY, title: 'Project Momentum' }] });
      // One real pass through the running review (the same tick its interval drives).
      const out = await rt.service.tick();
      expect(out).not.toBe('off');
      const verdicts = entries.filter((e) => e.data.recordType === 'purpose-verdict' && e.data.conversationKey === KEY).map((e) => e.data.body as { verdict: string; coverage: { commitments?: { unknown?: string } } });
      expect(verdicts.length).toBeGreaterThan(0);
      for (const v of verdicts) {
        expect(v.verdict).not.toBe('drifted');
        expect(v.coverage.commitments?.unknown).toMatch(/^commitment tracker (unreadable|threw: tracker file locked)/);
      }
      for (const s of stops.splice(0)) s();
      purposeReviewHub.resetForTests();
    }
  });

  it('gate open: a review pass also reads the letters that were moved into the subfolders of the store', async () => {
    const { rt, stateDir } = boot(true, { projects: [{ conversationKey: KEY, title: 'Project Momentum' }] });
    // A damaged letter is named by the reader; the reader can only name what it has found and opened.
    const shelf = path.join(stateDir, 'messages', 'store', 'ab');
    fs.mkdirSync(shelf, { recursive: true });
    fs.writeFileSync(path.join(shelf, 'abcdef01.json'), '{"message":');
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    try {
      expect(await rt.service.tick()).not.toBe('off');
      const said = report.mock.calls.map(([r]) => r).filter((r) => r.feature === 'ProjectMomentum.purposeReview.sessionMessages').map((r) => r.reason);
      expect(said).toEqual(['1 unreadable message file(s): ab/abcdef01.json']);
    } finally { report.mockRestore(); }
  });

  it('the coverage route refuses a caller without the bearer token; the priority register still serves', async () => {
    const { app } = boot(true);
    expect((await request(app).get('/work/projects/momentum/purpose/coverage')).status).toBe(401);
    expect((await request(app).get('/work/projects/momentum/priorities').set(auth)).status).toBe(200);
  });
});
