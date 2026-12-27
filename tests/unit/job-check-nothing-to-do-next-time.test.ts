/**
 * The check before a job answers "nothing to do": the saved next time moves on, and only that.
 * A check that broke, or that wrote an error text, keeps the old time, so the job still shows as late.
 * Real scheduler, real small shell checks, made-up jobs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import type { JobDefinition, JobState } from '../../src/core/types.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject, type TempProject } from '../helpers/setup.js';

const OLD = '2020-01-01T04:00:00.000Z';
const SLUG = 'made-up-poller';

describe('the saved next time after the check before a job', () => {
  let project: TempProject;
  let scheduler: JobScheduler;

  beforeEach(() => { project = createTempProject(); });
  afterEach(() => {
    scheduler?.stop();
    project.cleanup();
    vi.restoreAllMocks();
  });

  /** One job with this check, started, with a saved state whose next time is long past. */
  const start = (gate: string, over: Partial<JobState> = {}): JobState => {
    const job: JobDefinition = {
      slug: SLUG, name: 'Made-up poller', description: 'Looks for work', schedule: '0 4 1 1 *', priority: 'medium',
      expectedDurationMinutes: 1, model: 'haiku', enabled: true, execute: { type: 'skill', value: 'test' }, gate,
    };
    const saved: JobState = {
      slug: SLUG, firstSeenAt: OLD, lastRun: new Date().toISOString(), lastResult: 'success', lastHandoff: 'made-up note',
      nextScheduled: OLD, consecutiveFailures: 0, ...over,
    };
    project.state.saveJobState(saved);
    scheduler = new JobScheduler({
      jobsFile: createSampleJobsFile(project.stateDir, [job]), enabled: true, maxParallelJobs: 1, gateRetries: 1, gateRetryDelayMs: 0,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
    }, createMockSessionManager() as never, project.state, project.stateDir);
    scheduler.start();
    return saved;
  };
  const now = () => project.state.getJobState(SLUG)!;
  const regular = () => scheduler.getNextRunTimes()[SLUG]!;
  const runCheck = () => (scheduler as unknown as { runGateAsync(job: JobDefinition, onHint: () => void): Promise<boolean> })
    .runGateAsync(scheduler.getJobs()[0], () => {});

  it('a silent "nothing to do" writes the next regular time and nothing else', async () => {
    const saved = start('exit 1');
    expect(await scheduler.triggerJob(SLUG, 'test')).toBe('skipped');
    const { pendingRetry, ...rest } = now();
    expect(Date.parse(regular())).toBeGreaterThan(Date.now());
    expect(rest).toEqual({ ...saved, nextScheduled: regular() });
    expect(pendingRetry).toMatchObject({ attempt: 1, reason: 'gate' });
  }, 20_000);

  it('a job that failed keeps its failures and its error after a silent "nothing to do"', async () => {
    const saved = start('exit 1', { lastResult: 'failure', lastError: 'made-up error', consecutiveFailures: 3 });
    expect(await runCheck()).toBe(false);
    expect(now()).toEqual({ ...saved, nextScheduled: regular() });
  }, 20_000);

  it.each([
    ['ends with 1 and an error text', 'echo "made-up source not reachable" >&2; exit 1'],
    ['ends with another code', 'exit 7'],
    ['is ended from outside, as at its time limit', 'kill -TERM $$'],
  ])('a check that %s keeps the old time', async (_name, gate) => {
    const saved = start(gate);
    expect(await runCheck()).toBe(false);
    expect(now()).toEqual(saved);
  }, 20_000);

  it('a silent "nothing to do" keeps every field of a run that started meanwhile', async () => {
    start('exit 1');
    const check = runCheck();
    const active: JobState = { slug: SLUG, lastRun: new Date().toISOString(), lastResult: 'pending', nextScheduled: OLD, consecutiveFailures: 2 };
    project.state.saveJobState(active);
    expect(await check).toBe(false);
    expect(now()).toEqual({ ...active, nextScheduled: regular() });
  }, 20_000);

  it('a machine that may not write leaves the state alone', async () => {
    const saved = start('exit 1');
    const check = runCheck();
    project.state.setReadOnly(true);
    expect(await check).toBe(false);
    project.state.setReadOnly(false);
    expect(now()).toEqual(saved);
  }, 20_000);

  it('a state that cannot be saved does not turn the skip into an error', async () => {
    start('exit 1');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(project.state, 'saveJobState').mockImplementation(() => { throw new Error('made-up disk error'); });
    expect(await scheduler.triggerJob(SLUG, 'test')).toBe('skipped');
  }, 20_000);
});
