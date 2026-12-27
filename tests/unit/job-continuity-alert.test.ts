import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject } from '../helpers/setup.js';
import type { JobDefinition } from '../../src/core/types.js';
import type { TempProject } from '../helpers/setup.js';

const schedulerConfig = {
  enabled: true, maxParallelJobs: 1, startupGraceMs: 60_000,
  quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
};

const job: JobDefinition = {
  slug: 'gci-review', name: 'GCI review', description: 'Review client work',
  schedule: '* * * * *', enabled: true, priority: 'medium', model: 'sonnet', expectedDurationMinutes: 8,
  execute: { type: 'prompt', value: 'review' },
};

describe('job continuity alerts', () => {
  let project: TempProject;
  let scheduler: JobScheduler;
  let raise: ReturnType<typeof vi.fn>;
  let clear: ReturnType<typeof vi.fn>;
  let timedStart: { mockRestore(): void };

  beforeEach(() => {
    project = createTempProject();
    raise = vi.fn().mockResolvedValue({});
    clear = vi.fn();
    project.state.set('agent-attention-topic', 42);
    const jobsFile = createSampleJobsFile(project.stateDir, [job]);
    scheduler = new JobScheduler({ jobsFile, ...schedulerConfig },
      createMockSessionManager() as any, project.state, project.stateDir);
    scheduler.setTelegram({ sendToTopic: raise, clearAttentionCondition: clear } as any);
    // The job is due every minute and start() sets a real timer: a full minute inside a case must not run it.
    timedStart = vi.spyOn(JobScheduler.prototype, 'triggerJob').mockResolvedValue('skipped');
  });

  afterEach(() => { scheduler.stop(); timedStart.mockRestore(); project.cleanup(); });

  it('keeps a quiet result separate from notified and observes its daily cadence', async () => {
    raise.mockResolvedValue({ delivered: false, recorded: true, quietId: 'continuity-q' });
    (scheduler as any).raiseContinuityAlert(job, 'fixture', 'job-silence-gci-review');
    await vi.waitFor(() => expect(project.state.get<any>('job-silence-gci-review')?.recordedAt).toBeDefined());
    expect(project.state.get<any>('job-silence-gci-review')?.lastNotified).toBeUndefined();
    expect(project.state.queryEvents({ type: 'job_alert_delivered' })).toHaveLength(0);
    (scheduler as any).raiseContinuityAlert(job, 'fixture', 'job-silence-gci-review'); expect(raise).toHaveBeenCalledOnce();
  });
  it('uses newer quiet recording time even when an older delivered timestamp exists', async () => {
    project.state.set('job-silence-gci-review', { count: 3, lastSkip: new Date().toISOString(), lastNotified: new Date(Date.now() - 2 * 86400000).toISOString(), recordedAt: new Date(Date.now() - 60000).toISOString() });
    (scheduler as any).raiseContinuityAlert(job, 'fixture', 'job-silence-gci-review');
    await Promise.resolve(); expect(raise).not.toHaveBeenCalled();
  });

  it('alerts after three gate skips and clears only after completed success', async () => {
    scheduler.start();
    for (let i = 0; i < 3; i++) scheduler.getSkipLedger().recordSkip(job.slug, 'gate');
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    expect(raise.mock.calls[0][0]).toBe(42);
    expect(raise.mock.calls[0][1]).toContain('GCI review');
    expect(project.state.get<{ count: number }>('job-silence-gci-review')?.count).toBe(3);
    (scheduler as any).noteContinuitySuccess(job.slug);
    expect(project.state.get('job-silence-gci-review')).toBeNull();
    expect(clear).not.toHaveBeenCalled();
  });

  it('allows six-minute runs every ten minutes, then warns once when a run exceeds eight minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const first = new Date(2026, 11, 21, 10, 0).getTime();
      vi.setSystemTime(first);
      scheduler.start();
      const clock = scheduler as any;
      clock.jobs = [{ ...job, schedule: '*/10 * * * *' }];
      clock.noteContinuitySuccess(job.slug);
      for (let slot = 1; slot <= 13; slot++) {
        const start = first + slot * 10 * 60_000;
        project.state.saveJobState({ slug: job.slug, lastRun: new Date(start).toISOString(), lastResult: 'pending', consecutiveFailures: 0 });
        vi.setSystemTime(start + 5 * 60_000 + 1000);
        clock.checkSilentJobs();
        await Promise.resolve();
        expect(raise).not.toHaveBeenCalled();
        if (slot <= 12) {
          vi.setSystemTime(start + 6 * 60_000);
          clock.noteContinuitySuccess(job.slug);
        }
      }
      vi.setSystemTime(first + 138 * 60_000 + 1000);
      clock.checkSilentJobs();
      await vi.waitFor(() => expect(project.state.get<any>('job-silence-gci-review')?.lastNotified).toBeTruthy());
      clock.checkSilentJobs();
      await Promise.resolve();
      expect(raise).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
  });

  // A server that was off at one scheduled minute: minutes are counted from that scheduled time.
  // `notice` is the first five-minute check after the start that reports the job if it never runs again.
  const first = new Date(2026, 11, 21, 10, 0).getTime();
  it.each([
    { name: 'waits for the next own time after one time lost to the restart', schedule: '*/10 * * * *', last: -10, start: 0, notice: 15 },
    { name: 'waits too when the start falls inside the grace time', schedule: '*/10 * * * *', last: -10, start: 4, notice: 19 },
    { name: 'waits for an hourly job whose next time is within the hour', schedule: '0 * * * *', last: -60, start: 5, notice: 90 },
    { name: 'reports as before when the deadline had run out before the start', schedule: '*/10 * * * *', last: -10, start: 6, notice: 11 },
    { name: 'reports as before after two lost times', schedule: '*/10 * * * *', last: -20, start: 1, notice: 6 },
    { name: 'gives a daily job no further day', schedule: '0 10 * * *', last: -1440, start: 3, notice: 63 },
    { name: 'reports as before without a restart near the scheduled time', schedule: '*/10 * * * *', last: -10, start: -9, notice: 6 },
  ])('$name', async ({ schedule, last, start, notice }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const at = (minute: number) => first + minute * 60_000;
      vi.setSystemTime(at(start));
      scheduler.start();
      const clock = scheduler as any;
      clock.jobs = [{ ...job, schedule }];
      project.state.set('job-last-success-gci-review', new Date(at(last)).toISOString());
      project.state.saveJobState({ slug: job.slug, lastRun: new Date(at(last)).toISOString(), lastResult: 'success', consecutiveFailures: 0 });
      const reported: number[] = [];
      clock.raiseContinuityAlert = () => { reported.push(Math.floor((Date.now() - first) / 60_000)); };
      for (let minute = start + 5; minute <= notice; minute += 5) {
        vi.setSystemTime(at(minute) + 1000);
        clock.checkSilentJobs();
      }
      expect(reported).toEqual([notice]);
    } finally { vi.useRealTimers(); }
  });

  it('reports nothing when the job runs at its next own time after the restart', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const at = (minute: number) => first + minute * 60_000;
      vi.setSystemTime(at(0));
      scheduler.start();
      const clock = scheduler as any;
      clock.jobs = [{ ...job, schedule: '*/10 * * * *' }];
      clock.raiseContinuityAlert = raise;
      project.state.set('job-last-success-gci-review', new Date(at(-10)).toISOString());
      vi.setSystemTime(at(5) + 1000);
      clock.checkSilentJobs();
      vi.setSystemTime(at(11));
      clock.noteContinuitySuccess(job.slug);
      vi.setSystemTime(at(15) + 1000);
      clock.checkSilentJobs();
      expect(raise).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it('still names a job pinned to another machine right after a restart', () => {
    scheduler.start();
    const clock = scheduler as any;
    clock.jobs = [{ ...job, machines: ['another-machine'] }];
    clock.isJobScopedToThisMachine = () => false;
    clock.raiseContinuityAlert = raise;
    clock.checkSilentJobs();
    expect(raise).toHaveBeenCalledOnce();
  });

  it.each(['missing duration', 'invalid start', 'future start'])('still warns for an overdue pending run with %s', async kind => {
    scheduler.start();
    const current = { ...job };
    if (kind === 'missing duration') Reflect.deleteProperty(current, 'expectedDurationMinutes');
    (scheduler as any).jobs = [current];
    const lastRun = kind === 'invalid start' ? 'invalid' : new Date(Date.now() + (kind === 'future start' ? 60_000 : -60_000)).toISOString();
    project.state.set('job-last-success-gci-review', new Date(Date.now() - 10 * 60_000).toISOString());
    project.state.saveJobState({ slug: job.slug, lastRun, lastResult: 'pending', consecutiveFailures: 0 });
    (scheduler as any).checkSilentJobs();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledOnce());
  });

  it('alerts for an enabled job with no completed run beyond its interval', async () => {
    project.state.saveJobState({ slug: job.slug, firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString(), consecutiveFailures: 0 });
    scheduler.start();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
  });

  it('does not let a recent skipped attempt hide an old absence of success', async () => {
    project.state.saveJobState({ slug: job.slug, lastRun: new Date().toISOString(), lastResult: 'skipped', consecutiveFailures: 0 });
    project.state.set(`job-continuity-first-seen-${job.slug}`, new Date(Date.now() - 10 * 60_000).toISOString());
    scheduler.start();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
  });

  it('stays quiet for the script supervisor only while configuration switches it off', async () => {
    scheduler.start();
    const script = { ...job, name: 'Script Job Supervisor', slug: 'script-job-supervisor', origin: 'instar', runner: 'script',
      execute: { type: 'script', value: 'script-job-supervisor.mjs' } } as JobDefinition;
    const overdue = new Date(Date.now() - 10 * 60_000).toISOString();
    project.state.set('job-last-success-script-job-supervisor', overdue);
    project.state.set('job-last-success-health-check', overdue);
    const check = (current: JobDefinition) => { (scheduler as any).jobs = [current]; (scheduler as any).checkSilentJobs(); };

    scheduler.setConfigReader(() => ({ jobs: { scriptRunners: { enabled: false } } }));
    check(script);
    await Promise.resolve();
    expect(raise).not.toHaveBeenCalled();

    // Another job with script runners off runs as a session instead, so its silence is still a fault.
    check({ ...script, slug: 'health-check', name: 'Health Check' });
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    expect(raise.mock.calls[0][1]).toContain('Health Check');

    // Configured on, but not running (a safety hold, a full machine): the alarm must come.
    vi.spyOn(scheduler, 'scriptRunnerConfiguredFor').mockReturnValue(true);
    expect(scheduler.scriptRunnersActiveFor('script-job-supervisor')).toBe(false);
    check(script);
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(2));
    expect(raise.mock.calls[1][1]).toContain('Script Job Supervisor');
  });

  it('retries a rejected operator send instead of marking it delivered', async () => {
    project.state.saveJobState({ slug: job.slug, firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString(), consecutiveFailures: 0 });
    raise.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce({ messageId: 1 });
    scheduler.start();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    expect(project.state.get<{ lastNotified?: string }>('job-silence-gci-review')?.lastNotified).toBeUndefined();
    await vi.waitFor(() => expect((scheduler as any).silenceAlertsInFlight.size).toBe(0));
    const episode = project.state.get<Record<string, unknown>>('job-silence-gci-review')!;
    project.state.set('job-silence-gci-review', { ...episode, lastAttemptAt: new Date(Date.now() - 61 * 60_000).toISOString() });
    (scheduler as any).checkSilentJobs();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(project.state.get<{ lastNotified?: string }>('job-silence-gci-review')?.lastNotified).toBeTruthy());
  });

  it('alerts when the serving machine cannot run a pinned job', async () => {
    const jobsFile = createSampleJobsFile(project.stateDir, [{ ...job, machines: ['other-machine'] }]);
    scheduler.stop();
    scheduler = new JobScheduler({ jobsFile, ...schedulerConfig },
      createMockSessionManager() as any, project.state, project.stateDir);
    scheduler.setTelegram({ sendToTopic: raise } as any);
    scheduler.setMachineIdentity('this-machine', 'This Machine');
    scheduler.start();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    expect(raise.mock.calls[0][1]).toContain('set to run only on another machine');
    // The notice names where the job is pinned, this machine, and how to fix it.
    expect(raise.mock.calls[0][1]).toContain('another machine (other-machine)');
    expect(raise.mock.calls[0][1]).toContain('this machine (This Machine)');
    expect(raise.mock.calls[0][1]).toContain('"machines" list');
  });

  it('does not send a queued alert after demotion', async () => {
    scheduler.start();
    for (let i = 0; i < 3; i++) scheduler.getSkipLedger().recordSkip(job.slug, 'gate');
    project.state.setReadOnly(true);
    await Promise.resolve();
    expect(raise).not.toHaveBeenCalled();
    project.state.setReadOnly(false);
  });

  it('does not write or alert after demotion to read-only standby', () => {
    scheduler.start();
    project.state.setReadOnly(true);
    for (let i = 0; i < 3; i++) scheduler.getSkipLedger().recordSkip(job.slug, 'gate');
    expect(raise).not.toHaveBeenCalled();
    project.state.setReadOnly(false);
  });

  it('treats a gate that answers "nothing to do" (exit 1) as a healthy check, not lost coverage', async () => {
    (scheduler as any).config.gateRetries = 1;
    scheduler.start();
    const polling: JobDefinition = { ...job, gate: 'exit 1' };
    for (let i = 0; i < 4; i++) await (scheduler as any).runGateAsync(polling);
    expect(raise).not.toHaveBeenCalled();
    expect(project.state.get('job-silence-gci-review')).toBeNull();
    expect(project.state.get('job-last-success-gci-review')).toBeTruthy();
    expect(scheduler.getSkipLedger().getSkips({ slug: job.slug }).map((s) => [s.reason, s.noWork])).toEqual(Array(4).fill(['gate', true]));
  }, 60_000);

  it('still warns when the gate itself is broken, in plain words with a direct link to the job', async () => {
    scheduler.setOperatorLinkOrigin(() => 'https://agent.example.dev');
    (scheduler as any).config.gateRetries = 1;
    project.state.set('job-last-success-gci-review', new Date().toISOString());
    scheduler.start();
    const broken: JobDefinition = { ...job, gate: 'exit 127' };
    for (let i = 0; i < 3; i++) await (scheduler as any).runGateAsync(broken);
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    const text = String(raise.mock.calls[0][1]);
    expect(text).toContain('"GCI review" is not running');
    expect(text).toContain('has failed 3 times in a row');
    expect(text).toContain('https://agent.example.dev/dashboard/console/#/work/schedule?job=gci-review');
    expect(text).not.toContain('Check its gate');
    expect(scheduler.getSkipLedger().getSkips({ slug: job.slug }).map((s) => [s.reason, s.noWork])).toEqual(Array(3).fill(['gate', false]));
  }, 60_000);

  it('waits for the public link instead of sending a warning with no link', async () => {
    scheduler.setOperatorLinkOrigin(() => null);
    (scheduler as any).raiseContinuityAlert(job, 'fixture', 'job-silence-gci-review');
    await Promise.resolve();
    expect(raise).not.toHaveBeenCalled();
  });

  describe('a job that runs but skipped its work', () => {
    const tenMinutesAgo = () => new Date(Date.now() - 10 * 60_000).toISOString();
    const keepsSkipping = (tags?: string[], lastRunAt = Date.now()) => {
      scheduler.start();
      (scheduler as any).jobs = [{ ...job, ...(tags ? { tags } : {}) }];
      project.state.set('job-last-success-gci-review', tenMinutesAgo());
      project.state.saveJobState({ slug: job.slug, lastRun: new Date(lastRunAt).toISOString(), lastResult: 'skipped', lastSkipReason: 'garden closed.', consecutiveFailures: 0 });
      (scheduler as any).checkSilentJobs();
    };

    it('is named to the session that owns it, with the reason, and not to the person', async () => {
      const send = vi.fn().mockResolvedValue(true);
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send });
      keepsSkipping(['owner:example-owner']);
      await vi.waitFor(() => expect(project.state.get<any>('job-silence-gci-review')?.lastNotified).toBeDefined());
      const [session, subject, body] = send.mock.calls[0];
      expect(session).toBe('example-owner');
      expect(subject).toBe('Scheduled job has not done its work: gci-review');
      expect(body).toMatch(/^Scheduled job "GCI review" has not done its work since .+; its last run skipped it\. Reason: garden closed\.$/);
      expect(raise).not.toHaveBeenCalled();
      (scheduler as any).checkSilentJobs();
      await Promise.resolve();
      expect(send).toHaveBeenCalledOnce();
    });

    it('goes to the fallback session when its owner cannot be reached', async () => {
      const send = vi.fn(async (session: string) => session === 'example-fallback');
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send });
      keepsSkipping(['owner:example-owner']);
      await vi.waitFor(() => expect(project.state.get<any>('job-silence-gci-review')?.lastNotified).toBeDefined());
      expect(send.mock.calls.map(([session]) => session)).toEqual(['example-owner', 'example-fallback']);
      expect(raise).not.toHaveBeenCalled();
    });

    it.each(['answers that it was not delivered', 'throws'])('is told to the person once a day, without hourly copies, when every session %s', async how => {
      const send = vi.fn(async (): Promise<boolean> => { if (how === 'throws') throw new Error('no such session'); return false; });
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send });
      const start = Date.now();
      vi.useFakeTimers({ toFake: ['Date'], now: start });
      try {
        for (let hour = 0; hour <= 25; hour++) {
          vi.setSystemTime(start + hour * 3_600_000);
          if (hour === 0) keepsSkipping(['owner:example-owner']);
          else {
            project.state.saveJobState({ slug: job.slug, lastRun: new Date().toISOString(), lastResult: 'skipped', lastSkipReason: 'garden closed', consecutiveFailures: 0 });
            (scheduler as any).checkSilentJobs();
          }
          while ((scheduler as any).silenceAlertsInFlight.size > 0) await new Promise(resolve => setImmediate(resolve));
          if (hour === 23) {
            expect(raise).toHaveBeenCalledOnce();
            expect(send).toHaveBeenCalledTimes(2);
          }
        }
      } finally { vi.useRealTimers(); }
      expect(raise).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenCalledTimes(4);
      expect(raise.mock.calls[0][1]).toContain('has not done its work since');
    });

    it('is reported as not running, to the person, once its last skip is itself overdue', async () => {
      const send = vi.fn().mockResolvedValue(true);
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send });
      keepsSkipping(['owner:example-owner'], Date.now() - 3 * 86_400_000);
      await vi.waitFor(() => expect(raise).toHaveBeenCalledOnce());
      expect(raise.mock.calls[0][1]).toContain('is not running: it has not finished a run since');
      expect(send).not.toHaveBeenCalled();
    });

    it('one skip is no news; the second time without work is', async () => {
      const send = vi.fn().mockResolvedValue(true);
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send });
      const day = new Date(2026, 11, 21).getTime();
      const at = (hour: number, minute: number) => day + (hour * 60 + minute) * 60_000;
      vi.useFakeTimers({ toFake: ['Date'], now: at(0, 1) });
      try {
        scheduler.start();
        (scheduler as any).jobs = [{ ...job, schedule: '0 * * * *' }];
        project.state.set('job-last-success-gci-review', new Date(at(0, 0) + 2000).toISOString());
        const skipThenCheck = (hour: number) => {
          project.state.saveJobState({ slug: job.slug, lastRun: new Date(at(hour, 0) + 1000).toISOString(), lastResult: 'skipped', lastSkipReason: 'garden closed', consecutiveFailures: 0 });
          vi.setSystemTime(at(hour, 45));
          (scheduler as any).checkSilentJobs();
        };
        skipThenCheck(1);
        expect(send).not.toHaveBeenCalled();
        skipThenCheck(2);
        await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      } finally { vi.useRealTimers(); }
      expect(raise).not.toHaveBeenCalled();
    });

    it('after failures: no more failure reminders while it skips, and the skip notice comes instead', async () => {
      const send = vi.fn().mockResolvedValue(true);
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send });
      const episode = { version: 1, lastObservedFailures: 3, lastError: 'exit 1', deliveryAttempts: 1, deliveredCount: 1, nextEligibleAt: new Date(0).toISOString() };
      const again = vi.spyOn(scheduler as any, 'alertOnConsecutiveFailures').mockResolvedValue(undefined);
      scheduler.start();
      (scheduler as any).failureAlertDeliveryActive = true;
      project.state.set('job-failure-alert-gci-review', episode);
      project.state.saveJobState({ slug: job.slug, lastRun: new Date().toISOString(), lastResult: 'failure', consecutiveFailures: 3 });
      (scheduler as any).scheduleFailureAlert(job, episode);
      await vi.waitFor(() => expect(again).toHaveBeenCalledOnce()); // a failing job is reminded
      keepsSkipping();
      (scheduler as any).scheduleFailureAlert(job, episode);
      await (scheduler as any).cronTasks.get(job.slug).trigger(); // a full minute passes here
      await vi.waitFor(() => expect((scheduler as any).failureAlertTimers.has(job.slug)).toBe(false));
      expect(again).toHaveBeenCalledOnce();
      expect(project.state.get('job-failure-alert-gci-review')).toMatchObject({ lastObservedFailures: 3 }); // still open
      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
      expect(send.mock.calls[0][2]).toContain('its last run skipped it');
    });

    it('tells the person only where no session is named at all, and says what is true', async () => {
      keepsSkipping();
      await vi.waitFor(() => expect(raise).toHaveBeenCalledOnce());
      expect(raise.mock.calls[0][1]).toContain('its last run skipped it');
      expect(raise.mock.calls[0][1]).not.toContain('is not running');
    });
  });
});
