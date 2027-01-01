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
    vi.unstubAllGlobals();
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
      port: 4321, jobsFile: createSampleJobsFile(project.stateDir, [job]), enabled: true, maxParallelJobs: 1, gateRetries: 1, gateRetryDelayMs: 0,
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

  const local = 'http://localhost:4321/pond';
  it.each([
    ['unauthorized', local, 401], ['forbidden', local, 403], ['absent', local, 404],
    ['internal error', local, 500], ['recovered', local, 200], ['starting', local, 503], ['busy', local, 503],
    ['not JSON', local, 503], ['no reply', local, 0], ['timeout', local, -1],
    ['health', 'http://localhost:4321/health?full=1', 503],
    ['two addresses', local + ' ' + local, 503], ['another server', 'http://example.invalid/pond', 503],
    ['another port', 'http://localhost:4322/pond', 503],
  ])('a broken check still counts toward an alarm for %s', async (fault, address, status) => {
    const probe = vi.fn(async () => {
      if (Number(status) <= 0) throw new Error(String(fault));
      const headers = new Headers({ 'content-type': 'application/json' });
      if (fault === 'busy') headers.set('Retry-After', '10');
      if (fault === 'starting') headers.set('x-instar-boot-state', 'starting');
      return new Response(fault === 'not JSON' ? 'unavailable' : '{}', { status: Number(status), headers });
    });
    const saved = start(`: ${address}; exit 22`);
    vi.stubGlobal('fetch', probe);
    const alarm = vi.spyOn(scheduler as any, 'raiseContinuityAlert').mockImplementation(() => {});
    project.state.set('job-silence-' + SLUG, { count: 2 });
    await runCheck();
    expect(alarm).toHaveBeenCalledOnce();
    expect(now()).toEqual(saved);
    expect(project.state.get('job-silence-' + SLUG)).toMatchObject({ count: 3 });
    if (address !== local) expect(probe).not.toHaveBeenCalled();
  }, 20_000);

  it('records a switched-off part once after the last gate attempt', async () => {
    const saved = start(': http://127.0.0.1:$INSTAR_PORT/pond; echo busy >&2; exit 22', {
      lastResult: 'failure', consecutiveFailures: 1, lastError: 'Earlier problem',
    });
    const probe = vi.fn(async () => Response.json({ error: 'off' }, { status: 503 }));
    vi.stubGlobal('fetch', probe);
    project.state.set('job-silence-' + SLUG, { count: 2 });
    await scheduler.triggerJob(SLUG, 'test');
    expect(probe).toHaveBeenCalledOnce();
    expect(project.state.get('job-silence-' + SLUG)).toBeFalsy();
    expect(now()).toEqual({ ...saved, nextScheduled: regular() });
    expect(now().pendingRetry).toBeUndefined();
    expect(scheduler.getSkipLedger().getSkips({ slug: SLUG })).toMatchObject([{ reason: 'part-off', noWork: true }]);
    scheduler.getJobs()[0].gate = 'exit 1';
    await runCheck();
    expect(now()).toEqual({ ...saved, nextScheduled: regular() });
  }, 20_000);

  it('does not invent a time or a result when the part is off before the first run', async () => {
    start(': http://localhost:4321/pond; exit 22', {
      firstSeenAt: new Date().toISOString(), lastRun: undefined, lastResult: undefined, nextScheduled: undefined, lastHandoff: undefined,
    });
    const before = now();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({}, { status: 503 })));
    await runCheck();
    expect(now()).toEqual(before);
    expect(now().nextScheduled).toBeUndefined();
  }, 20_000);
});
