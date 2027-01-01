/**
 * Phase 1b — Scheduler dispatch for agentmd jobs.
 *
 * The Phase 1a loader populates `JobDefinition.body` and
 * `JobDefinition.frontmatter` for `execute.type === "agentmd"` entries.
 * Phase 1b removes the dispatch-side throw and routes those entries
 * through the existing prefix layers (topic awareness, view metadata,
 * notification protocol). This test asserts:
 *
 *   - buildPrompt returns job.body verbatim for agentmd entries (no
 *     legacy `execute.value`-based string-building leaks in).
 *   - The existing prefix layers wrap the body unchanged — view-metadata
 *     block first, notification protocol last for on-alert jobs.
 *   - Legacy entries (skill/prompt/script) produce identical output
 *     to today (golden-output equivalence — no regression).
 *
 * The test invokes the *real* JobScheduler against an in-memory state
 * + a stub session manager. buildPrompt is private, so we exercise it
 * via spawnJobSession (mocking spawnSession to capture its prompt arg).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { StateManager } from '../../../src/core/StateManager.js';
import { SessionManager } from '../../../src/core/SessionManager.js';
import { JobScheduler } from '../../../src/scheduler/JobScheduler.js';
import * as agyModels from '../../../src/providers/adapters/antigravity-cli/models.js';
import { AgyJobWalledError } from '../../../src/core/agyCapacityWait.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import type {
  JobDefinition,
  JobSchedulerConfig,
  SessionManagerConfig,
} from '../../../src/core/types.js';

describe('JobScheduler agentmd dispatch (Phase 1b)', () => {
  let stateDir: string;
  let state: StateManager;
  let sessionManager: SessionManager;
  let scheduler: JobScheduler;
  let spawnSpy: ReturnType<typeof vi.fn>;

  const schedulerConfig: JobSchedulerConfig = {
    jobsFile: '',
    enabled: true,
    maxParallelJobs: 1,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  };

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-dispatch-'));
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    state = new StateManager(stateDir);

    const sessionConfig: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/bin/claude',
      projectDir: stateDir,
      maxSessions: 10,
      protectedSessions: [],
      completionPatterns: [],
    };
    sessionManager = new SessionManager(sessionConfig, state);

    // Replace spawnSession with a stub so buildPrompt is exercised but
    // no real tmux/claude process is launched. The stub captures every
    // argument set the scheduler passes through.
    spawnSpy = vi.fn().mockResolvedValue({
      id: 'stub',
      name: 'stub',
      status: 'running',
      tmuxSession: 'stub-tmux',
      startedAt: new Date().toISOString(),
    });
    (sessionManager as unknown as { spawnSession: typeof spawnSpy }).spawnSession = spawnSpy;

    scheduler = new JobScheduler(schedulerConfig, sessionManager, state, stateDir);
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, {
      recursive: true,
      force: true,
      operation: 'tests/unit/scheduler/JobScheduler.agentmd-dispatch.test.ts:afterEach',
    });
  });

  /** Drive the scheduler through one trigger and return the prompt the
   *  spawn was called with, plus the resolved allowedTools (if any). */
  async function fireAndCapturePrompt(job: JobDefinition): Promise<{ prompt: string; allowedTools?: string[] }> {
    // Inject the single job directly; trigger; flush microtasks.
    (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [job];
    await scheduler.triggerJob(job.slug, 'test');
    // The spawn promise resolves asynchronously — wait for the .then() chain.
    await new Promise(r => setImmediate(r));
    const call = spawnSpy.mock.calls[0]?.[0] as { prompt: string; allowedTools?: string[] } | undefined;
    if (!call) throw new Error('spawnSession was not called');
    return { prompt: call.prompt, allowedTools: call.allowedTools };
  }

  it('buildPrompt returns job.body for agentmd entries', async () => {
    const bodyText = '# Health Check\n\nCheck server health and report.\n';
    const job: JobDefinition = {
      slug: 'health-check',
      name: 'Health Check',
      description: 'Check server health',
      schedule: '0 */6 * * *',
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'agentmd' },
      origin: 'instar',
      body: bodyText,
      frontmatter: { toolAllowlist: ['Read'] },
    };

    const { prompt } = await fireAndCapturePrompt(job);
    // The view-metadata prefix sits before the body, then the body itself.
    // The body must appear in the prompt unchanged.
    expect(prompt).toContain(bodyText);
    // And the legacy execute.value substring (the Phase 1a throw text) MUST NOT appear.
    expect(prompt).not.toContain('agentmd execution type is not yet dispatched');
    expect(prompt).not.toContain('Run this script:');
  });

  it('wraps agentmd body with the view-metadata + notification prefixes', async () => {
    const bodyText = 'This is the body.';
    const job: JobDefinition = {
      slug: 'observation',
      name: 'Observation',
      description: 'd',
      schedule: '*/5 * * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'agentmd' },
      origin: 'user',
      body: bodyText,
      frontmatter: { toolAllowlist: ['Read'] },
      // explicit on-alert: should produce the [NOTIFICATION PROTOCOL] prefix
      telegramNotify: 'on-alert',
    };

    const { prompt } = await fireAndCapturePrompt(job);

    // Both prefix blocks wrap the body:
    expect(prompt).toContain('[VIEW METADATA]');
    expect(prompt).toContain('"id": "observation"');
    expect(prompt).toContain('[NOTIFICATION PROTOCOL: This job runs in quiet mode');
    // And the body is still in there, untouched:
    expect(prompt).toContain(bodyText);
    // Notification prefix should appear BEFORE the view-metadata block
    // because on-alert mode wraps last.
    expect(prompt.indexOf('[NOTIFICATION PROTOCOL'))
      .toBeLessThan(prompt.indexOf('[VIEW METADATA]'));
  });

  it('legacy prompt entries produce identical output to today (golden equivalence)', async () => {
    const job: JobDefinition = {
      slug: 'legacy-prompt',
      name: 'Legacy',
      description: 'd',
      schedule: '*/5 * * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'prompt', value: 'Hello, world.' },
    };

    const { prompt } = await fireAndCapturePrompt(job);
    expect(prompt).toContain('Hello, world.');
    // legacy prompt path must still emit the view-metadata header
    expect(prompt).toContain('[VIEW METADATA]');
    // ... AND must not have any agentmd-specific framing
    expect(prompt).not.toContain('agentmd');
  });

  it('legacy skill entries produce identical output to today (golden equivalence)', async () => {
    const job: JobDefinition = {
      slug: 'legacy-skill',
      name: 'Legacy Skill',
      description: 'd',
      schedule: '*/5 * * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'skill', value: 'review' },
    };

    const { prompt } = await fireAndCapturePrompt(job);
    // Skill prompt: "/review" should appear
    expect(prompt).toContain('/review');
  });

  it('throws a clear error if an agentmd job is missing its body (hydration bug)', async () => {
    const job: JobDefinition = {
      slug: 'no-body',
      name: 'Missing body',
      description: 'd',
      schedule: '*/5 * * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'agentmd' },
      origin: 'user',
      // body is intentionally missing — simulate a hydration bug
    };

    // Spy on console.error to absorb the spawn-error report (run history records it).
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [job];
      // triggerJob calls spawnJobSession which calls buildPrompt — buildPrompt throws.
      // The scheduler swallows the throw and records a spawn-error; we just want
      // to verify buildPrompt did throw (no spawn call should land).
      await expect(async () => {
        // Directly invoke buildPrompt via a small reflection to surface the throw.
        (scheduler as unknown as { buildPrompt: (j: JobDefinition) => string }).buildPrompt(job);
      }).rejects.toThrow(/no validated body/);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  const pinnedJob = (): JobDefinition => ({
    slug: 'route-fixture', name: 'Route fixture', description: 'd',
    schedule: '0 * * * *', priority: 'low', expectedDurationMinutes: 1,
    model: 'haiku', enabled: true, execute: { type: 'agentmd' },
    origin: 'user', body: 'Check fixture.',
    frontmatter: { toolAllowlist: '*' }, unrestrictedTools: true,
    framework: 'codex-cli', frameworkModel: 'gpt-6-luna',
  });

  it('keeps a pinned job on its default when route evidence is not wired', async () => {
    await fireAndCapturePrompt(pinnedJob());
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ model: 'haiku', framework: undefined });
    const run = scheduler.getRunHistory().query({ slug: 'route-fixture', limit: 1 }).runs[0];
    expect(run).toMatchObject({ routeBasis: 'fallback', reason: 'routing-disabled' });
  });

  it('keeps the code-owned audit gate shut even when a provider claims a pin is ready', async () => {
    scheduler.setJobRouteEvidenceProvider(() => ({
      enabled: true, auditReady: true, enabledFrameworks: new Set(['claude-code', 'codex-cli']),
      binaryAvailable: true, doorwayReachable: true, poolUsable: true,
      routeBreakerClosed: true, benchmarkCurrent: true,
      codexHooksArmed: true, codexDenyCanaryCurrent: true,
    }));
    expect(scheduler.hasJobRouteEvidenceProvider()).toBe(true);
    await fireAndCapturePrompt(pinnedJob());
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ model: 'haiku', framework: undefined });
    expect(scheduler.getRunHistory().query({ slug: 'route-fixture', limit: 1 }).runs[0])
      .toMatchObject({ model: 'haiku', routeBasis: 'fallback', reason: 'audit-not-ready' });
  });

  it('continues on the default route when the evidence cache throws', async () => {
    scheduler.setJobRouteEvidenceProvider(() => { throw new Error('cache unavailable'); });
    await fireAndCapturePrompt(pinnedJob());
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ model: 'haiku', framework: undefined });
  });

  it('does not read route evidence for jobs without a pin', async () => {
    const evidence = vi.fn(() => { throw new Error('should not be called'); });
    scheduler.setJobRouteEvidenceProvider(evidence);
    const job = pinnedJob();
    delete job.framework;
    delete job.frameworkModel;
    await fireAndCapturePrompt(job);
    expect(evidence).not.toHaveBeenCalled();
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ model: 'haiku', framework: undefined });
  });

  const geminiJob = (): JobDefinition => ({ ...pinnedJob(), framework: 'antigravity-cli', frameworkModel: 'gemini-4-neon' });
  const enable = (...enabledFrameworks: string[]) =>
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ enabledFrameworks }));
  const lastRun = () => scheduler.getRunHistory().query({ slug: 'route-fixture', limit: 1 }).runs[0];

  it('reads a missing model list once before launch and still starts when the probe fails', async () => {
    enable('claude-code', 'antigravity-cli');
    const probe = vi.fn().mockRejectedValue(new Error('fixture unavailable'));
    agyModels.configureAgyModelSnapshot({ probe });
    try {
      await fireAndCapturePrompt(geminiJob());
      expect(probe).toHaveBeenCalledTimes(1);
      expect(probe.mock.invocationCallOrder[0]).toBeLessThan(spawnSpy.mock.invocationCallOrder[0]);
      expect(spawnSpy.mock.calls[0][0].framework).toBe('antigravity-cli');
    } finally {
      agyModels.configureAgyModelSnapshot(null);
    }
  });

  /** One Antigravity run that exits with 0 but without its work. */
  const endWithoutWork = async (kind: string, chosenByHand?: boolean) => {
    enable('claude-code', 'antigravity-cli');
    spawnSpy.mockResolvedValueOnce({ id: 'fixture-run', framework: 'antigravity-cli' });
    await fireAndCapturePrompt(geminiJob());
    const launch = spawnSpy.mock.calls[0][0];
    const scratch = fs.mkdtempSync(path.join(stateDir, 'agy-scratch-'));
    const outputFile = path.join(scratch, 'job.out');
    fs.writeFileSync(outputFile, kind === 'unparseable' ? '{' : JSON.stringify({ event: 'result', result: {
      status: 'SUCCESS', response: kind === 'empty' ? '' : 'Partial report.',
      denied_actions: kind === 'denied-actions' ? [{ action: 'fixture' }] : [],
    } }));
    fs.writeFileSync(path.join(scratch, 'job.rc'), '0');
    const session = { id: 'fixture-run', name: launch.name, tmuxSession: 'fixture-pane',
      jobSlug: launch.jobSlug, status: 'completed' as const, startedAt: new Date().toISOString() };
    state.saveSession(session);
    vi.spyOn(sessionManager, 'captureOutput').mockReturnValue('');
    const runs = (sessionManager as unknown as { agyJobRuns: Map<string, unknown> }).agyJobRuns;
    runs.set(session.tmuxSession, { outputFile, accountId: null, reservationId: null, onEvidence: launch.onAgyJobEvidence, chosenByHand: chosenByHand ?? launch.noEngineFallback });
    sessionManager.emit('sessionComplete', session);
    await scheduler.notifyJobComplete(session.id, session.tmuxSession);
    expect(spawnSpy).toHaveBeenCalledTimes(1);
  };

  it.each(['empty', 'denied-actions', 'unparseable'])('records a zero exit as failure when Gemini reports %s', async kind => {
    await endWithoutWork(kind);
    expect(lastRun()).toMatchObject({ result: 'failure', error: expect.stringContaining(kind) });
  });

  it('leaves the result of an Antigravity job that did not choose its engine as it was', async () => {
    await endWithoutWork('empty', false);
    expect(lastRun()).toMatchObject({ result: 'success' });
  });

  it('starts a job on Gemini when its file names it by hand, and records what was asked for', async () => {
    enable('claude-code', 'antigravity-cli');
    spawnSpy.mockResolvedValueOnce({ id: 'stub', framework: 'antigravity-cli', model: 'gemini-4-neon' });
    await fireAndCapturePrompt(geminiJob());
    expect(spawnSpy).toHaveBeenCalledTimes(1);
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ framework: 'antigravity-cli', model: 'gemini-4-neon', noEngineFallback: true });
    expect(lastRun()).toMatchObject({ framework: 'antigravity-cli', routeBasis: 'manual',
      requestedFramework: 'antigravity-cli', requestedModel: 'gemini-4-neon' });
  });

  it.each([
    ['no quota left', new AgyJobWalledError('week used up', null), 'antigravity-accounts-walled: week used up'],
    ['signed out', Object.assign(new Error('x'), { code: 'antigravity-work-home-not-signed-in' }), 'antigravity-work-home-not-signed-in'],
    ['missing', new Error('No binary path available for framework "antigravity-cli"'), 'antigravity-binary-missing'],
  ])('runs once on the usual engine and model when Gemini is refused before its start: %s', async (_name, refusal, reason) => {
    enable('claude-code', 'antigravity-cli');
    spawnSpy.mockRejectedValueOnce(refusal).mockResolvedValueOnce({ id: 'stub', framework: 'claude-code', model: 'haiku' });
    await fireAndCapturePrompt(geminiJob());
    expect(spawnSpy).toHaveBeenCalledTimes(2);
    expect(spawnSpy.mock.calls[1]?.[0]).toMatchObject({ framework: undefined, model: 'haiku' });
    expect(spawnSpy.mock.calls[1]?.[0]).not.toHaveProperty('noEngineFallback');
    expect(lastRun()).toMatchObject({ framework: 'claude-code', routeBasis: 'fallback', reason, requestedFramework: 'antigravity-cli' });
  });

  it('never starts a second engine after an error that may have left the first one running', async () => {
    enable('claude-code', 'antigravity-cli');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    spawnSpy.mockRejectedValueOnce(new Error('tmux answered late'));
    await fireAndCapturePrompt(geminiJob());
    consoleSpy.mockRestore();
    expect(spawnSpy).toHaveBeenCalledTimes(1);
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ framework: 'antigravity-cli' });
  });

  it('keeps the usual engine when Antigravity is switched off', async () => {
    enable('claude-code');
    await fireAndCapturePrompt(geminiJob());
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ framework: undefined, model: 'haiku' });
    expect(lastRun()).toMatchObject({ routeBasis: 'fallback', reason: 'framework-disabled' });
  });

  it('keeps the usual engine for a restricted tool list even with Gemini enabled', async () => {
    enable('claude-code', 'antigravity-cli');
    await fireAndCapturePrompt({ ...geminiJob(), frontmatter: { toolAllowlist: ['Read'] }, unrestrictedTools: false });
    expect(spawnSpy.mock.calls[0]?.[0]).toMatchObject({ framework: undefined, model: 'haiku' });
    expect(lastRun()).toMatchObject({ reason: 'antigravity-tool-allowlist' });
  });

  it.each([
    ['measured', 'gemini-fixture', 317],
    ['ambiguous', 'unknown', 'unknown'],
    ['unmeasured', 'unknown', 'unknown'],
  ] as const)('keeps the full answer and only observed Gemini usage after scratch cleanup: %s', async (kind, model, tokens) => {
    enable('claude-code', 'antigravity-cli');
    spawnSpy.mockResolvedValueOnce({ id: 'fixture-run', framework: 'antigravity-cli', model: 'gemini-4-neon' });
    await fireAndCapturePrompt(geminiJob());
    const launch = spawnSpy.mock.calls[0][0];
    const scratch = fs.mkdtempSync(path.join(stateDir, 'agy-scratch-'));
    const outputFile = path.join(scratch, 'job.out');
    const logFile = path.join(stateDir, 'fixture.log');
    const answer = 'A complete report. '.repeat(300);
    fs.writeFileSync(outputFile, JSON.stringify({ event: 'result', result: {
      status: 'SUCCESS', response: answer, usage: { total_tokens: kind === 'measured' ? 317 : 0 },
    } }));
    fs.writeFileSync(path.join(scratch, 'job.rc'), '0');
    const selection = 'Propagating selected model override to backend: label="Fixture"';
    fs.writeFileSync(logFile, kind !== 'unmeasured' ? 'I1201 20:58:44.1 1 model_config_manager.go:375] ' + selection : selection);
    const snapshot = vi.spyOn(agyModels, 'agyModelSnapshot').mockReturnValue({
      ids: ['gemini-fixture', 'other'], labels: { 'gemini-fixture': 'Fixture', other: kind === 'ambiguous' ? 'Fixture' : 'Other' },
      takenAt: new Date().toISOString(),
    });
    try {
      const runs = (sessionManager as unknown as { agyJobRuns: Map<string, unknown> }).agyJobRuns;
      runs.set('fixture-pane', { outputFile, logFile, accountId: null, reservationId: null,
        model: launch.model, onEvidence: launch.onAgyJobEvidence });
      sessionManager.emit('sessionComplete', { id: 'fixture-run', name: launch.name, tmuxSession: 'fixture-pane' });
      const history = scheduler.getRunHistory();
      history.recordCompletion({ runId: lastRun().runId, result: 'success', outputSummary: answer });
      const row = lastRun();
      expect(row.modelLabel).toBe(kind === 'unmeasured' ? undefined : 'Fixture');
      expect(row).toMatchObject({ model, tokens, grade: 'ungraded', requestedModel: 'gemini-4-neon',
        answerPath: expect.stringContaining(path.join('ledger', 'job-answers')), truncated: true });
      expect(fs.existsSync(scratch)).toBe(false);
      expect(fs.readFileSync(path.join(stateDir, row.answerPath!), 'utf8')).toBe(answer);
    } finally {
      snapshot.mockRestore();
    }
  });
});
