import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createTempProject, createMockSessionManager, createSampleJobsFile } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { JobDefinition } from '../../src/core/types.js';

describe('JobScheduler retry on skip', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let scheduler: JobScheduler;
  let jobsFile: string;

  beforeEach(() => {
    // A fixed day: no test here may wind its clock past the start time of a yearly job.
    vi.useFakeTimers({ now: new Date(2026, 5, 10, 1, 0) });
    project = createTempProject();
    mockSM = createMockSessionManager();
  });

  afterEach(() => {
    scheduler?.stop();
    project.cleanup();
    vi.useRealTimers();
  });

  function makeScheduler(jobs: JobDefinition[]): JobScheduler {
    jobsFile = createSampleJobsFile(project.stateDir, jobs);

    // Pre-seed lastRun so checkMissedJobs doesn't fire
    for (const job of jobs) {
      if (job.enabled) {
        project.state.saveJobState({
          slug: job.slug,
          lastRun: new Date().toISOString(),
          lastResult: 'success',
          consecutiveFailures: 0,
        });
      }
    }

    return restartScheduler();
  }

  function restartScheduler(): JobScheduler {
    scheduler = new JobScheduler(
      {
        jobsFile,
        enabled: true,
        maxParallelJobs: 2,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      mockSM as any,
      project.state,
      project.stateDir,
    );
    return scheduler;
  }

  it('schedules a retry after gate failure', async () => {
    const jobs: JobDefinition[] = [{
      slug: 'gated-job',
      name: 'Gated Job',
      description: 'Has a gate',
      schedule: '0 */4 * * *',
      priority: 'high',
      expectedDurationMinutes: 30,
      model: 'haiku',
      enabled: true,
      execute: { type: 'skill', value: 'test' },
      gate: 'exit 1', // Always fails
    }];

    const s = makeScheduler(jobs);
    s.start();

    // Mock runGateAsync to avoid real child process + fake timer deadlock
    (s as any).runGateAsync = vi.fn().mockResolvedValue(false);

    // Trigger the job — gate fails, should be skipped
    const result = await s.triggerJob('gated-job', 'test');
    expect(result).toBe('skipped');

    // No session spawned yet
    expect(mockSM._spawnCount).toBe(0);

    // Advance past the first retry delay (1min)
    // The retry should re-attempt (and fail the gate again)
    await vi.advanceTimersByTimeAsync(61_000);

    // Still no session — gate still fails — but a second retry is scheduled
    expect(mockSM._spawnCount).toBe(0);
  });

  it('succeeds on retry after transient gate failure', async () => {
    let gateCallCount = 0;
    const jobs: JobDefinition[] = [{
      slug: 'retry-success',
      name: 'Retry Success',
      description: 'Gate fails once then succeeds',
      schedule: '0 */4 * * *',
      priority: 'high',
      expectedDurationMinutes: 30,
      model: 'haiku',
      enabled: true,
      execute: { type: 'skill', value: 'test' },
      // Gate command: fail on first call, succeed on second
      gate: `test $(($(date +%s) % 2)) -eq 0`,
    }];

    // Instead of relying on shell timing, we test the mechanism directly
    const s = makeScheduler(jobs);
    s.start();

    // Mock runGateAsync to avoid real child process + fake timer deadlock
    // First call: gate passes (but quota blocks). Second call (retry): gate passes.
    (s as any).runGateAsync = vi.fn().mockResolvedValue(true);

    // First trigger — will skip (quota blocked, gate never reached due to ordering)
    s.canRunJob = () => false;
    const result = await s.triggerJob('retry-success', 'scheduled');
    expect(result).toBe('skipped');
    expect(mockSM._spawnCount).toBe(0);

    // Fix the quota issue
    s.canRunJob = () => true;

    // Advance past first retry delay (1min) — use async to flush promises from async triggerJob
    await vi.advanceTimersByTimeAsync(61_000);

    // Now the retry should succeed (quota is available, gate passes)
    expect(mockSM._spawnCount).toBe(1);
  });

  it('stops retrying after MAX_RETRIES', async () => {
    const jobs: JobDefinition[] = [{
      slug: 'max-retry',
      name: 'Max Retry',
      description: 'Never succeeds',
      schedule: '0 */4 * * *',
      priority: 'high',
      expectedDurationMinutes: 30,
      model: 'haiku',
      enabled: true,
      execute: { type: 'skill', value: 'test' },
    }];

    const s = makeScheduler(jobs);
    s.start();

    // Block quota permanently
    s.canRunJob = () => false;

    // Trigger initial + 6 retries (1m, 5m, 15m, 30m, 1h, 2h)
    await s.triggerJob('max-retry', 'scheduled');

    // Advance through all retry windows with generous margins
    const delays = [61_000, 301_000, 901_000, 1_801_000, 3_601_000, 7_201_000];
    for (const delay of delays) {
      await vi.advanceTimersByTimeAsync(delay);
    }

    // Should never have spawned
    expect(mockSM._spawnCount).toBe(0);

    // No more retries scheduled — the job gave up
    // Verify by advancing another 3 hours — nothing happens
    await vi.advanceTimersByTimeAsync(10_800_000);
    expect(mockSM._spawnCount).toBe(0);
  });

  it('bounds a persistently failing script job within one retry episode', async () => {
    const jobs: JobDefinition[] = [{
      slug: 'failing-script',
      name: 'Failing Script',
      description: 'Fails every direct execution',
      // The next start is months away from the fixed day of this file.
      schedule: '0 0 1 1 *',
      priority: 'medium',
      expectedDurationMinutes: 30,
      model: 'haiku',
      enabled: true,
      execute: { type: 'script', value: 'exit 1' },
    }];

    const s = makeScheduler(jobs);
    s.start();

    // Keep the test deterministic: model a script completion failure at the
    // runScriptJob seam. The production method reaches this same scheduleRetry
    // call from its rejected subprocess promise.
    (s as any).runScriptJob = vi.fn(() => {
      (s as any).scheduleRetry('failing-script', 'error');
    });

    await s.triggerJob('failing-script', 'scheduled');
    expect((s as any).retryState.get('failing-script').retries).toBe(1);

    const delays = [61_000, 301_000, 901_000, 1_801_000, 3_601_000, 7_201_000];
    for (let index = 0; index < delays.length; index++) {
      await vi.advanceTimersByTimeAsync(delays[index]);
      expect((s as any).retryState.get('failing-script').retries).toBe(index + 2 > 6 ? 6 : index + 2);
    }

    expect((s as any).runScriptJob).toHaveBeenCalledTimes(7); // initial + six retries
    await vi.advanceTimersByTimeAsync(10_800_000);
    expect((s as any).runScriptJob).toHaveBeenCalledTimes(7);
  });

  it.each(['before', 'after'])('restores the sixth retry once when restarting %s its deadline', async when => {
    vi.setSystemTime(new Date(2026, 11, 1, 1, 0));
    const slug = 'daily-retry';
    const first = makeScheduler([{
      slug, name: 'Daily retry', description: 'Daily script', schedule: '0 0 * * *',
      priority: 'medium', model: 'haiku', enabled: true, expectedDurationMinutes: 30, catchUpPolicy: 'ask',
      execute: { type: 'script', value: 'exit 1' },
    }]);
    const fail = () => {
      project.state.saveJobState({ slug, lastRun: new Date().toISOString(), lastResult: 'failure', consecutiveFailures: 1 });
      (scheduler as any).scheduleRetry(slug, 'error');
    };
    first.start();
    (first as any).runScriptJob = vi.fn(fail);
    await first.triggerJob(slug, 'scheduled');
    await vi.advanceTimersByTimeAsync((1 + 5 + 15 + 30 + 60) * 60_000);
    expect((first as any).retryState.get(slug).retries).toBe(6);
    first.stop();
    await vi.advanceTimersByTimeAsync((when === 'before' ? 3 : 121) * 60_000);

    const second = restartScheduler();
    const run = vi.fn(() => {
      const pending = project.state.getJobState(slug)?.pendingRetry;
      fail();
      return pending;
    });
    (second as any).runScriptJob = run;
    second.start();
    const wait = when === 'before' ? 117 * 60_000 : 5000;
    await vi.advanceTimersByTimeAsync(wait - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.results[0].value).toBeUndefined(); // consumed before dispatch
    expect(run.mock.calls[0]).toEqual([expect.objectContaining({ slug }), 'retry:error']);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(run).toHaveBeenCalledTimes(1);
    second.stop();

    const third = restartScheduler();
    (third as any).runScriptJob = run;
    third.start();
    await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('clears retry state on stop', async () => {
    const jobs: JobDefinition[] = [{
      slug: 'cleanup-test',
      name: 'Cleanup Test',
      description: 'Test cleanup',
      schedule: '0 */4 * * *',
      priority: 'high',
      expectedDurationMinutes: 30,
      model: 'haiku',
      enabled: true,
      execute: { type: 'skill', value: 'test' },
    }];

    const s = makeScheduler(jobs);
    s.start();

    s.canRunJob = () => false;
    await s.triggerJob('cleanup-test', 'scheduled');

    // Stop should clear timers without errors
    s.stop();

    // Advance time — no retry should fire
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mockSM._spawnCount).toBe(0);
  });
});
