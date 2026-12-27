/**
 * Regression (Codey gap-run F005): `script`-type jobs were dispatched by spawning
 * a model session with a "Run this script: ..." prompt. Two such jobs hung for ~9h
 * and ~16h holding live session slots with run-history stuck at `pending`. Script
 * jobs are zero-token shell work and must run directly in a bounded subprocess,
 * never a model session — and they must not consume session-capacity gating.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { JobDefinition, JobSchedulerConfig } from '../../src/core/types.js';

function config(jobsFile: string): JobSchedulerConfig {
  return {
    jobsFile,
    enabled: true,
    maxParallelJobs: 2,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  };
}

/**
 * True once the script's marker file holds `expected`. Waiting only for the file to EXIST
 * races the shell: `> file` creates it empty before the command writes, and on a loaded
 * machine a read lands in that gap (Local Verify, 2026-11-13: expected '' to be 'token=...').
 */
function markerHolds(file: string, expected: string): boolean {
  try { return fs.readFileSync(file, 'utf-8').trim() === expected; } catch { return false; }
}

async function waitFor(predicate: () => boolean, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error('waitFor: condition not met within timeout');
}

describe('JobScheduler — script jobs run directly (no model session)', () => {
  let scheduler: JobScheduler | undefined;
  let project: TempProject | undefined;

  afterEach(() => {
    scheduler?.stop();
    project?.cleanup();
  });

  it('triggers a script job WITHOUT spawning a session, runs it, and records success', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const markerPath = path.join(project.stateDir, 'script-ran.txt');
    const jobs: JobDefinition[] = [{
      slug: 'script-job',
      name: 'Script Job',
      description: 'runs a shell script directly',
      schedule: '0 0 * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'script', value: `echo ran > "${markerPath}"` },
    }];
    const jobsFile = path.join(project.stateDir, 'script-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));

    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    scheduler.start();

    const result = await scheduler.triggerJob('script-job', 'test');
    expect(result).toBe('triggered');

    // The core fix: a script job NEVER spawns a model session.
    expect(mockSM._spawnCount).toBe(0);

    // It actually executed directly in a subprocess.
    await waitFor(() => markerHolds(markerPath, 'ran'));
    expect(fs.readFileSync(markerPath, 'utf-8').trim()).toBe('ran');

    // And run-history / job-state is recorded as success (not left pending).
    await waitFor(() => project!.state.getJobState('script-job')?.lastResult === 'success');
    expect(project.state.getJobState('script-job')?.lastResult).toBe('success');
  });

  it('closes only its capacity episode when a queued script starts and keeps other waits across restart', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const jobs: JobDefinition[] = [
      {
        slug: 'queued-script', name: 'Queued Script', description: 'script', schedule: '0 0 * * *',
        priority: 'low', expectedDurationMinutes: 1, model: 'haiku', enabled: true,
        execute: { type: 'script', value: 'echo queued' },
      },
      {
        slug: 'blocked-job', name: 'Blocked Job', description: 'blocked', schedule: '0 0 * * *',
        priority: 'low', expectedDurationMinutes: 1, model: 'haiku', enabled: true,
        execute: { type: 'prompt', value: 'blocked' },
      },
    ];
    const jobsFile = path.join(project.stateDir, 'queued-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs));
    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    (scheduler as any).runScriptJob = vi.fn();
    project.state.set('job-capacity-episode', {
      version: 1,
      firstBlockedAt: new Date().toISOString(),
      jobs: ['queued-script', 'blocked-job'],
      blockedAtByJob: { 'queued-script': new Date().toISOString(), 'blocked-job': new Date().toISOString() },
    });
    scheduler.start();

    expect(await scheduler.triggerJob('queued-script', 'queued:capacity-recovery')).toBe('triggered');
    expect((scheduler as any).runScriptJob).toHaveBeenCalledOnce();
    expect(project.state.get('job-capacity-episode')?.jobs).toEqual(['blocked-job']);
    expect(scheduler.getQueue().map((entry) => entry.slug)).toContain('blocked-job');

    scheduler.stop();
    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    scheduler.start();
    expect(scheduler.getQueue().map((entry) => entry.slug)).toEqual(['blocked-job']);
    expect(project.state.get('job-capacity-episode')?.jobs).toEqual(['blocked-job']);
  });

  it('a script job does not count against session capacity (runs even at the parallel cap)', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    // Saturate the session cap with non-script "running" sessions.
    mockSM.listRunningSessions = () => ([
      { tmuxSession: 'a', jobSlug: 'x' },
      { tmuxSession: 'b', jobSlug: 'y' },
    ]) as any;
    const markerPath = path.join(project.stateDir, 'cap-script-ran.txt');
    const jobs: JobDefinition[] = [{
      slug: 'cap-script',
      name: 'Cap Script',
      description: 'runs even at capacity',
      schedule: '0 0 * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'script', value: `echo ok > "${markerPath}"` },
    }];
    const jobsFile = path.join(project.stateDir, 'cap-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));

    scheduler = new JobScheduler({ ...config(jobsFile), maxParallelJobs: 2 }, mockSM as any, project.state, project.stateDir);
    scheduler.start();

    const result = await scheduler.triggerJob('cap-script', 'test');
    // Not queued/skipped despite the cap — script jobs bypass session capacity.
    expect(result).toBe('triggered');
    expect(mockSM._spawnCount).toBe(0);
    await waitFor(() => fs.existsSync(markerPath));
  });

  it('exposes authToken and projectName to script job shell', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const markerPath = path.join(project.stateDir, 'script-auth-env.txt');
    const jobs: JobDefinition[] = [{
      slug: 'script-auth-env',
      name: 'Script Auth Env',
      description: 'captures scheduler auth env',
      schedule: '0 0 * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'script', value: `printf 'token=%s agent=%s' "$INSTAR_AUTH_TOKEN" "$INSTAR_AGENT_ID" > "${markerPath}"` },
    }];
    const jobsFile = path.join(project.stateDir, 'script-auth-env-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));

    scheduler = new JobScheduler(
      { ...config(jobsFile), authToken: 'script-token', projectName: 'script-agent' },
      mockSM as any,
      project.state,
      project.stateDir,
    );
    scheduler.start();

    const result = await scheduler.triggerJob('script-auth-env', 'test');
    expect(result).toBe('triggered');
    await waitFor(() => markerHolds(markerPath, 'token=script-token agent=script-agent'));
    expect(fs.readFileSync(markerPath, 'utf-8')).toBe('token=script-token agent=script-agent');
  });

  it('preserves a source-reported assessment without guessing from exit status', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const assessment = {
      status: 'unassessable',
      verdict: 'none',
      reason: 'the only peer was unavailable',
      populationSize: 1,
      sampleSize: 0,
      excludedSampleSize: 1,
      exclusions: { unavailable: 1 },
      sampleCoverage: 0,
    };
    const jobs: JobDefinition[] = [{
      slug: 'instrument-script',
      name: 'Instrument Script',
      description: 'reports its measurement state',
      schedule: '0 0 * * *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: {
        type: 'script',
        value: `printf '%s\\n' 'INSTAR_INSTRUMENT_ASSESSMENT=${JSON.stringify(assessment)}'`,
      },
    }];
    const jobsFile = path.join(project.stateDir, 'instrument-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));

    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    scheduler.start();
    expect(await scheduler.triggerJob('instrument-script', 'test')).toBe('triggered');

    await waitFor(() => project!.state.getJobState('instrument-script')?.lastResult === 'success');
    const state = project.state.getJobState('instrument-script');
    expect(state?.lastResult).toBe('success');
    expect(state?.lastAssessment).toEqual(assessment);
    expect(state?.lastAssessment?.status).toBe('unassessable');
  });

  it('preserves the durable failure streak until a script actually succeeds', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const jobs: JobDefinition[] = [{
      slug: 'persistent-script-failure',
      name: 'Persistent Script Failure',
      description: 'fails repeatedly',
      schedule: '0 0 1 1 *',
      priority: 'low',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'script', value: 'exit 1' },
    }];
    const jobsFile = path.join(project.stateDir, 'persistent-script-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));

    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    scheduler.start();

    expect(await scheduler.triggerJob('persistent-script-failure', 'test')).toBe('triggered');
    await waitFor(() => project!.state.getJobState('persistent-script-failure')?.lastResult === 'failure');
    expect(project.state.getJobState('persistent-script-failure')?.consecutiveFailures).toBe(1);

    expect(await scheduler.triggerJob('persistent-script-failure', 'test')).toBe('triggered');
    await waitFor(() => (
      project!.state.getJobState('persistent-script-failure')?.lastResult === 'failure' &&
      project!.state.getJobState('persistent-script-failure')?.consecutiveFailures === 2
    ));
    expect(project.state.getJobState('persistent-script-failure')?.consecutiveFailures).toBe(2);
  });

  it('does not turn AUTH in a failed script command into a sign-in notice', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const messenger = { send: vi.fn().mockResolvedValue(undefined) };
    const jobs: JobDefinition[] = [{
      slug: 'auth-word-script', name: 'Auth Word Script', description: 'fails with an unrelated AUTH token word',
      schedule: '0 0 1 1 *', priority: 'low', expectedDurationMinutes: 1, model: 'haiku', enabled: true,
      execute: { type: 'script', value: 'printf AUTH_TOKEN; exit 1' },
    }];
    const jobsFile = path.join(project.stateDir, 'auth-word-script-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));
    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    scheduler.setMessenger(messenger as any);
    scheduler.start();
    for (let i = 0; i < 3; i++) {
      expect(await scheduler.triggerJob('auth-word-script', 'test')).toBe('triggered');
      await waitFor(() => project!.state.getJobState('auth-word-script')?.consecutiveFailures === i + 1);
    }
    await waitFor(() => messenger.send.mock.calls.length > 0);
    expect(messenger.send.mock.calls[0][0].content).not.toContain('signed in again');
    expect(messenger.send.mock.calls[0][0].content).toContain('could not start or finish');
  });

  it('classifies script output facts without treating ordinary words as causes', async () => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    const messenger = { send: vi.fn().mockResolvedValue(undefined) };
    const jobs: JobDefinition[] = [
      { slug: 'restarted-script', name: 'Restarted Script', description: 'fails with an ordinary word', schedule: '0 0 1 1 *', priority: 'high', expectedDurationMinutes: 1, model: 'haiku', enabled: true, execute: { type: 'script', value: 'echo restarted; exit 1' } },
      { slug: 'signin-script', name: 'Sign In Script', description: 'fails with an explicit auth error', schedule: '0 0 1 1 *', priority: 'high', expectedDurationMinutes: 1, model: 'haiku', enabled: true, execute: { type: 'script', value: 'echo "authentication failed"; exit 1' } },
    ];
    const jobsFile = path.join(project.stateDir, 'script-cause-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));
    scheduler = new JobScheduler(config(jobsFile), mockSM as any, project.state, project.stateDir);
    scheduler.setMessenger(messenger as any);
    scheduler.start();
    for (const job of jobs) {
      for (let attempt = 0; attempt < 2; attempt++) {
        expect(await scheduler.triggerJob(job.slug, 'test')).toBe('triggered');
        await waitFor(() => project!.state.getJobState(job.slug)?.consecutiveFailures === attempt + 1);
      }
    }
    await waitFor(() => messenger.send.mock.calls.length >= 2);
    const notices = messenger.send.mock.calls.map((call) => call[0].content as string);
    expect(notices.find((text) => text.startsWith('Restarted Script'))).toContain('could not start or finish');
    expect(notices.find((text) => text.startsWith('Sign In Script'))).toContain('signed in again');
  });

  /** One run of a script of the agent's own, from its trigger to its stored result. */
  async function runOwnScript(value: string, before: { consecutiveFailures?: number; lastError?: string } = {}) {
    project = createTempProject();
    const messenger = { send: vi.fn().mockResolvedValue(undefined) };
    const slug = 'garden-watch';
    const jobsFile = path.join(project.stateDir, 'own-script-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify([{
      slug, name: 'Garden Watch', description: 'looks at the garden', schedule: '0 0 1 1 *', priority: 'high',
      expectedDurationMinutes: 1, model: 'haiku', enabled: true, execute: { type: 'script', value },
    }]));
    project.state.saveJobState({ slug, consecutiveFailures: 0, ...before });
    scheduler = new JobScheduler(config(jobsFile), createMockSessionManager() as any, project.state, project.stateDir);
    scheduler.setMessenger(messenger as any);
    scheduler.start();
    expect(await scheduler.triggerJob(slug, 'test')).toBe('triggered');
    await waitFor(() => {
      const run = scheduler!.getRunHistory().query({ slug }).runs[0];
      return !!run && run.result !== 'pending';
    });
    return {
      state: project.state.getJobState(slug)!, run: scheduler.getRunHistory().query({ slug }).runs[0],
      lastSuccess: project.state.get<string>(`job-last-success-${slug}`), messenger,
    };
  }

  it('a script that says it skipped its work is stored as skipped with its reason, not as a success', async () => {
    const { state, run, lastSuccess } = await runOwnScript('echo looking; echo "JOB_RESULT skipped garden-closed"');
    expect(state).toMatchObject({ lastResult: 'skipped', lastSkipReason: 'garden-closed', consecutiveFailures: 0 });
    expect(run).toMatchObject({ result: 'skipped', error: 'garden-closed' });
    expect(lastSuccess).toBeFalsy();
  });

  it.each([
    ['of 200 characters is kept whole', 'g'.repeat(200), 'g'.repeat(200)],
    ['of 201 characters shows that it was cut', 'g'.repeat(201), `${'g'.repeat(199)}…`],
    ['cut in the middle of an emoji loses all of it', `${'g'.repeat(198)}🌱${'g'.repeat(9)}`, `${'g'.repeat(198)}…`],
  ])('a skip reason %s', async (_name, reason, stored) => {
    const { state } = await runOwnScript(`echo "JOB_RESULT skipped ${reason}"`);
    expect(state).toMatchObject({ lastResult: 'skipped', lastSkipReason: stored });
  });

  it('a skip neither raises nor clears a failure streak, keeps its last error and sends no failure notice', async () => {
    const { state, messenger } = await runOwnScript('echo "JOB_RESULT skipped garden-closed"', { consecutiveFailures: 2, lastError: 'gate stuck' });
    expect(state).toMatchObject({ lastResult: 'skipped', consecutiveFailures: 2, lastError: 'gate stuck' });
    expect(messenger.send).not.toHaveBeenCalled();
  });

  it.each([
    ['no output at all', 'true'],
    ['ordinary output', 'echo watered'],
    ['the words inside a sentence', 'echo "yesterday it said JOB_RESULT skipped garden-closed"'],
    ['two result lines', 'echo "JOB_RESULT skipped garden-closed"; echo "JOB_RESULT ok watered"'],
  ])('with %s and exit 0 it stays a success', async (_name, value) => {
    const { state, run, lastSuccess } = await runOwnScript(value, { consecutiveFailures: 2, lastError: 'gate stuck' });
    expect(state).toMatchObject({ lastResult: 'success', consecutiveFailures: 0 });
    expect(state.lastSkipReason).toBeUndefined();
    expect(state.lastError).toBeUndefined();
    expect(run.result).toBe('success');
    expect(lastSuccess).toBeTruthy();
  });

  it('an exit other than 0 is a failure even when the script says that it skipped', async () => {
    const { state, run } = await runOwnScript('echo "JOB_RESULT skipped garden-closed"; exit 1');
    expect(state).toMatchObject({ lastResult: 'failure', consecutiveFailures: 1 });
    expect(run.result).toBe('failure');
  });
});
