import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { requestRoleRestart } from '../../src/core/roleFollowRestart.js';
import { PromotionCatchUpStore } from '../../src/scheduler/PromotionCatchUpStore.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject } from '../helpers/setup.js';
import type { JobDefinition, JobSchedulerConfig } from '../../src/core/types.js';
import type { MockSessionManager, TempProject } from '../helpers/setup.js';

function job(slug: string, catchUpPolicy?: JobDefinition['catchUpPolicy']): JobDefinition {
  return { slug, name: slug, description: slug, schedule: '* * * * *', priority: 'medium',
    expectedDurationMinutes: 5, model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'work' },
    catchUpPolicy };
}

describe('promotion catch-up policy', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let scheduler: JobScheduler;
  beforeEach(() => { project = createTempProject(); mockSM = createMockSessionManager(); });
  afterEach(() => { scheduler?.stop(); project.cleanup(); });
  /** The jobs are due every minute: a full minute inside a case must not start one. A paused timer still names its next time. */
  const startWithoutTimers = () => { scheduler.start(); for (const task of (scheduler as any).cronTasks.values()) task.pause(); };

  it('keeps a written ask and skip, and leaves a job alone that comes again within the hour', async () => {
    const jobs = [job('ask-explicit', 'ask'), job('skip-explicit', 'skip'), job('every-minute')];
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    const config: JobSchedulerConfig = { jobsFile, enabled: true, startupGraceMs: 60_000,
      maxParallelJobs: 1, gateRetries: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } };
    await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, true);
    scheduler = new JobScheduler(config, mockSM as any, project.state, project.stateDir);
    scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', holdsLease: true }));
    startWithoutTimers();
    for (const row of jobs) project.state.saveJobState({ slug: row.slug, consecutiveFailures: 0,
      firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    const trigger = vi.spyOn(scheduler, 'triggerJob').mockResolvedValue('triggered');
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger).not.toHaveBeenCalled();
    const promotionId = JSON.parse(await (await import('node:fs/promises')).readFile(
      `${project.stateDir}/state/role-restart.json`, 'utf8')).promotionId as string;
    const store = new PromotionCatchUpStore(project.stateDir);
    expect(store.get(promotionId, 'ask-explicit')?.status).toBe('ask');
    expect(store.get(promotionId, 'skip-explicit')?.status).toBe('skip');
    expect(store.get(promotionId, 'every-minute')).toBeUndefined();
  });

  describe('a daily job whose time fell into a takeover', () => {
    const here = 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const there = 'm_cccccccccccccccccccccccccccccccc';
    const third = 'm_dddddddddddddddddddddddddddddddd';
    /** What the other machines answer, by machine; one that is missing here does not answer. */
    let answers: Record<string, Record<string, string | null>>;
    let asked: string[];
    let notices: string[];
    let closed: string[];
    const minutes = (n: number) => vi.advanceTimersByTimeAsync(n * 60_000);
    const bound = (slug: string, machines = [here]): JobDefinition => ({ ...job(slug, 'run-once'), schedule: '0 7 * * *', machines });
    let runs: string[];
    let epoch: number;
    beforeEach(() => { vi.useFakeTimers({ now: Date.parse('2031-03-04T12:20:00Z') }); runs = []; epoch = 3; answers = {}; asked = []; notices = []; closed = []; });
    afterEach(() => { scheduler?.stop(); vi.useRealTimers(); });
    const takeover = async (jobs: JobDefinition[], onRun: (slug: string) => void, previousLead?: { holder: string; since: number }) => {
      scheduler?.stop();
      const jobsFile = createSampleJobsFile(project.stateDir, jobs);
      await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: epoch, machineId: here, previousLead }, true);
      scheduler = new JobScheduler({ jobsFile, enabled: true, startupGraceMs: 1000, maxParallelJobs: 1, gateRetries: 1,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } }, mockSM as any, project.state, project.stateDir);
      scheduler.setMachineIdentity(here, 'this-machine');
      scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: epoch, machineId: here, holdsLease: true }));
      scheduler.setKnownMachinesProvider(() => [here, there, third].map(machineId => ({ machineId, name: machineId })));
      scheduler.setOtherMachineRunsProvider?.(async id => { asked.push(id); return answers[id] ?? null; });
      scheduler.setTelegram({ createAttentionItemConfirmed: async (item: { title: string }) => { notices.push(item.title); return {}; },
        clearAttentionCondition: (condition: { conditionKey: string }) => { closed.push(condition.conditionKey); } } as any);
      vi.spyOn(scheduler, 'triggerJob').mockImplementation(async slug => { runs.push(slug); onRun(slug); return 'triggered'; });
      scheduler.start();
    };
    const ranAt = (slug: string, lastRun: number, lastResult: 'success' | 'pending' = 'success') =>
      project.state.saveJobState({ slug, consecutiveFailures: 0, lastRun: new Date(lastRun).toISOString(), lastResult });

    it('runs its missed time once, written down first, after the takeover has settled', async () => {
      const jobs = [bound('first'), { ...bound('second'), catchUpPolicy: undefined }];
      for (const row of jobs) ranAt(row.slug, Date.now() - 40 * 3_600_000);
      const written: Array<string | undefined> = [];
      const onRun = (slug: string) => {
        written.push(new PromotionCatchUpStore(project.stateDir).latestBlocked(slug)?.status);
        ranAt(slug, Date.now(), 'pending');
      };
      await takeover(jobs, onRun);
      await minutes(4);
      expect(runs).toEqual([]);
      await minutes(4);
      expect(runs).toEqual(['first']); // the second one waits while the first is still running
      ranAt('first', Date.now());
      await minutes(1);
      expect(runs).toEqual(['first', 'second']);
      expect(written).toEqual(['requested', 'requested']);
      ranAt('second', Date.now());
      vi.setSystemTime(Date.now() + 16 * 60_000);
      epoch = 4;
      await takeover(jobs, onRun);
      await minutes(8);
      expect(runs).toEqual(['first', 'second']);
    });

    const free = (slug: string): JobDefinition => ({ ...job(slug), schedule: '0 7 * * *' });
    const status = (slug: string) => new PromotionCatchUpStore(project.stateDir).latestBlocked(slug)?.status;
    /** Noon UTC in the zone the tests run in: a schedule is read in local time. */
    const atNoonUtc = () => { const at = new Date('2031-03-04T12:00:00Z'); return `${at.getMinutes()} ${at.getHours()} * * *`; };
    const yesterday = () => Date.now() - 29 * 3_600_000;

    it('runs one that names no value and no machine once every other machine says it did not run there', async () => {
      const jobs = [free('daily'), free('ran-there')];
      for (const row of jobs) ranAt(row.slug, yesterday());
      const today = new Date(Date.now() - 60_000).toISOString();
      answers = { [there]: { daily: new Date(yesterday()).toISOString(), 'ran-there': null }, [third]: { 'ran-there': today } };
      await takeover(jobs, slug => ranAt(slug, Date.now()));
      await minutes(1);
      expect(runs).toEqual([]);
      expect(status('daily')).toBe('ask'); // a restart before the answer leaves the question, not a second run
      await minutes(8);
      expect(runs).toEqual(['daily']);
      expect(status('ran-there')).toBe('skip');
      expect(notices).toEqual([]);
      vi.setSystemTime(Date.now() + 16 * 60_000);
      epoch = 4;
      await takeover(jobs, slug => ranAt(slug, Date.now()));
      await minutes(8);
      expect(runs).toEqual(['daily']);
    });

    it('asks a machine that does not answer again for half an hour, then a person', async () => {
      ranAt('daily', yesterday());
      answers = { [there]: {} };
      await takeover([free('daily')], () => undefined);
      await minutes(30);
      expect(notices).toEqual([]);
      await minutes(10);
      expect(runs).toEqual([]);
      expect(notices).toEqual(['Review missed job: daily']);
    });

    it('needs only the word of the machine that led at the missed time', async () => {
      ranAt('daily', yesterday());
      answers = { [there]: {} };
      const since = Date.now() - 30 * 3_600_000;
      await takeover([free('daily')], slug => ranAt(slug, Date.now()), { holder: there, since });
      await minutes(8);
      expect(new Set(asked)).toEqual(new Set([there]));
      expect(runs).toEqual(['daily']);
    });

    it('asks every machine when the one before took the lead only after the missed time', async () => {
      ranAt('daily', yesterday());
      answers = { [there]: {} };
      await takeover([free('daily')], () => undefined, { holder: there, since: Date.now() - 60_000 });
      await minutes(8);
      expect(new Set(asked)).toEqual(new Set([there, third]));
      expect(runs).toEqual([]);
    });

    it('asks every machine when the one before took the lead within a minute of the missed time', async () => {
      ranAt('daily', yesterday());
      answers = { [there]: {}, [third]: { daily: '2031-03-04T12:00:00.000Z' } };
      await takeover([{ ...free('daily'), schedule: atNoonUtc() }], () => undefined, { holder: there, since: Date.parse('2031-03-04T11:59:30Z') });
      await minutes(8);
      expect(new Set(asked)).toEqual(new Set([there, third]));
      expect(runs).toEqual([]);
    });

    it('asks every machine when the lead moved away and back before its turn', async () => {
      ranAt('daily', yesterday());
      answers = { [there]: {}, [third]: { daily: new Date().toISOString() } };
      await takeover([free('daily')], () => undefined, { holder: there, since: Date.now() - 30 * 3_600_000 });
      await minutes(2);
      epoch = 5; // the third machine led with 4 and made the job up
      await minutes(8);
      expect(asked).toContain(third);
      expect(runs).toEqual([]);
      expect(status('daily')).toBe('skip');
    });

    it('asks again when the lead moved away and back while it was asking', async () => {
      ranAt('daily', yesterday());
      const elsewhere = { daily: new Date().toISOString() };
      answers = { [there]: {}, [third]: elsewhere };
      await takeover([free('daily')], () => undefined, { holder: there, since: Date.now() - 30 * 3_600_000 });
      scheduler.setOtherMachineRunsProvider?.(async id => { asked.push(id); epoch = 5; return answers[id] ?? null; });
      await minutes(8);
      expect(new Set(asked)).toEqual(new Set([there, third]));
      expect(runs).toEqual([]);
      expect(status('daily')).toBe('skip');
    });

    it('makes up the next day after a restart, though the day before ran on another machine', async () => {
      ranAt('daily', yesterday());
      answers = { [there]: { daily: new Date().toISOString() } };
      await takeover([free('daily')], slug => ranAt(slug, Date.now()), { holder: there, since: Date.now() - 30 * 3_600_000 });
      await minutes(8);
      expect([runs, status('daily')]).toEqual([[], 'skip']);
      await (scheduler as any).checkMissedJobs([free('daily')]); // a restart the same day
      expect(runs).toEqual([]);
      vi.setSystemTime(Date.now() + 24 * 3_600_000);
      (scheduler as any).startedAtMs = Date.now(); // the restart of the next day
      await (scheduler as any).checkMissedJobs([free('daily')]);
      expect(runs).toEqual(['daily']);
    });

    it('owes nothing when the check of the job itself found nothing to do at that time', async () => {
      const jobs = [free('nothing-to-do'), bound('nothing-to-do-here')];
      for (const row of jobs) {
        ranAt(row.slug, yesterday());
        project.state.set(`job-last-success-${row.slug}`, new Date(Date.now() - 60_000).toISOString());
      }
      await takeover(jobs, () => undefined);
      await minutes(40);
      expect([runs, asked, notices, jobs.map(row => status(row.slug))]).toEqual([[], [], [], [undefined, undefined]]);
    });

    it('closes the question when the check of the job itself finds nothing to do', async () => {
      ranAt('daily', yesterday());
      await takeover([free('daily')], () => undefined);
      await minutes(40);
      expect(notices).toHaveLength(1);
      (scheduler as any).observeContinuitySkip('daily', 'gate', true);
      await minutes(6);
      expect(closed).toContain('promotion-catch-up-daily');
    });

    it('is not started again by a later takeover when the first start may have been cut off', async () => {
      const jobs = [bound('cut-off')];
      ranAt('cut-off', Date.now() - 40 * 3_600_000);
      await takeover(jobs, () => undefined); // it ends before the run is booked
      await minutes(7);
      expect(runs).toEqual(['cut-off']);
      for (epoch = 4; epoch < 6; epoch++) {
        vi.setSystemTime(Date.now() + 16 * 60_000);
        await takeover(jobs, () => undefined);
        await minutes(7);
      }
      expect(runs).toEqual(['cut-off']);
      expect(new PromotionCatchUpStore(project.stateDir).latestBlocked('cut-off')?.status).toBe('uncertain');
    });
  });

  it('asks for run-once when another holder could have launched the job', async () => {
    const jobs = [job('run-once-explicit', 'run-once')];
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, true);
    scheduler = new JobScheduler({ jobsFile, enabled: true, startupGraceMs: 60_000,
      maxParallelJobs: 1, gateRetries: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir);
    scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', holdsLease: true }));
    startWithoutTimers();
    project.state.saveJobState({ slug: jobs[0].slug, consecutiveFailures: 0,
      firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    const trigger = vi.spyOn(scheduler, 'triggerJob').mockResolvedValue('triggered');
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger).not.toHaveBeenCalled();
  });

  it.each([
    ['attention-hub-filter-held', 24],
    ['transport: attention-hub-filter-held', 1],
  ] as const)('retries %s after %i hours without claiming delivery', async (message, hours) => {
    const jobsFile = createSampleJobsFile(project.stateDir, [job('needs-review')]);
    scheduler = new JobScheduler({ jobsFile, enabled: true, maxParallelJobs: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir);
    scheduler.refreshJobs();
    const send = vi.fn().mockRejectedValue(new Error(message));
    scheduler.setTelegram({ createAttentionItemConfirmed: send } as any);
    (scheduler as any).promotionCatchUpStore.record('promotion', 'needs-review', 'ask');
    const start = Date.now();
    const tick = async (elapsed: number) => {
      vi.setSystemTime(start + elapsed);
      (scheduler as any).noticeMissedPromotionJob('needs-review', 'promotion');
      await new Promise(resolve => setImmediate(resolve));
    };
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await tick(0);
      const state = project.state.get<{ deliveredAt?: number; recordedAt?: number }>('promotion-catch-up-alert-needs-review');
      expect(state?.deliveredAt).toBeUndefined();
      expect(state?.recordedAt).toBe(hours === 24 ? start : undefined);
      await tick(hours * 3_600_000 - 1);
      expect(send).toHaveBeenCalledTimes(1);
      await tick(hours * 3_600_000);
      expect(send).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });

  it('refreshes one review item for repeated takeovers of the same job', async () => {
    const jobsFile = createSampleJobsFile(project.stateDir, [job('needs-review')]);
    scheduler = new JobScheduler({ jobsFile, enabled: true, maxParallelJobs: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir);
    scheduler.refreshJobs();
    const send = vi.fn().mockResolvedValue(undefined);
    scheduler.setTelegram({ createAttentionItemConfirmed: send } as any);

    (scheduler as any).noticeMissedPromotionJob('needs-review', 'promotion-one');
    await new Promise(resolve => setImmediate(resolve));
    (scheduler as any).noticeMissedPromotionJob('needs-review', 'promotion-two');
    await new Promise(resolve => setImmediate(resolve));

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toMatchObject({ id: 'promotion-catch-up-needs-review', conditionKey: 'promotion-catch-up-needs-review' });
    expect(send.mock.calls[1][0]).toMatchObject({ id: 'promotion-catch-up-needs-review', conditionKey: 'promotion-catch-up-needs-review' });
    expect(project.state.get<{ promotionId: string }>('promotion-catch-up-alert-needs-review')?.promotionId).toBe('promotion-two');
  });

  it('clears both the stable and legacy review condition after success', async () => {
    const jobsFile = createSampleJobsFile(project.stateDir, [job('needs-review')]);
    scheduler = new JobScheduler({ jobsFile, enabled: true, maxParallelJobs: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir);
    startWithoutTimers();
    const clear = vi.fn();
    scheduler.setTelegram({ clearAttentionCondition: clear } as any);
    const now = new Date();
    (scheduler as any).promotionCatchUpStore.record('promotion-two', 'needs-review', 'ask');
    project.state.saveJobState({ slug: 'needs-review', consecutiveFailures: 0, lastResult: 'success', lastRun: new Date(now.getTime() + 1000).toISOString() });

    (scheduler as any).retryUnresolvedCatchUpNotices();
    expect(clear).toHaveBeenCalledWith({ conditionKey: 'promotion-catch-up-needs-review' }, 'Job completed or had nothing to do');
    expect(clear).toHaveBeenCalledWith({ conditionKey: 'promotion-catch-up-promotion-two-needs-review' }, 'Job completed or had nothing to do');
  });

  it('closes the notice of a switched-off job and asks again only once the job is on', async () => {
    const jobs = [{ ...job('resting'), enabled: false }];
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    scheduler = new JobScheduler({ jobsFile, enabled: true, maxParallelJobs: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir);
    startWithoutTimers();
    const send = vi.fn().mockResolvedValue(undefined);
    const clear = vi.fn();
    scheduler.setTelegram({ createAttentionItemConfirmed: send, clearAttentionCondition: clear } as any);
    (scheduler as any).promotionCatchUpStore.record('promotion-one', 'resting', 'ask');
    project.state.set('promotion-catch-up-alert-resting', { promotionId: 'promotion-one', attemptAt: 0 });

    (scheduler as any).retryUnresolvedCatchUpNotices();
    await new Promise(resolve => setImmediate(resolve));
    expect(send).not.toHaveBeenCalled();
    expect(clear).toHaveBeenCalledWith({ conditionKey: 'promotion-catch-up-resting' }, 'Job is switched off');
    expect(clear).toHaveBeenCalledWith({ conditionKey: 'promotion-catch-up-promotion-one-resting' }, 'Job is switched off');
    expect(project.state.get('promotion-catch-up-alert-resting')).toBeNull();

    (scheduler as any).jobs.find((row: JobDefinition) => row.slug === 'resting').enabled = true;
    (scheduler as any).retryUnresolvedCatchUpNotices();
    await new Promise(resolve => setImmediate(resolve));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('retries an undelivered ask and keeps it from auto-running on a later normal boot', async () => {
    const jobs = [job('needs-review', 'ask')];
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, true);
    const config: JobSchedulerConfig = { jobsFile, enabled: true, startupGraceMs: 60_000,
      maxParallelJobs: 1, gateRetries: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } };
    scheduler = new JobScheduler(config, mockSM as any, project.state, project.stateDir);
    scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', holdsLease: true }));
    startWithoutTimers();
    project.state.saveJobState({ slug: jobs[0].slug, consecutiveFailures: 0,
      firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    const trigger = vi.spyOn(scheduler, 'triggerJob').mockResolvedValue('triggered');
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger).not.toHaveBeenCalled();
    const { readRecentPromotion } = await import('../../src/core/roleFollowRestart.js');
    expect(readRecentPromotion(project.stateDir)).toBeNull();
    const send = vi.fn().mockResolvedValue(undefined);
    scheduler.setMessenger({ send } as any);
    (scheduler as any).retryUnresolvedCatchUpNotices();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger).not.toHaveBeenCalled();
  });

  it('degrades run-once to ask when the live lease epoch cannot verify the stamp', async () => {
    const jobs = [job('run-once-explicit', 'run-once')];
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, true);
    scheduler = new JobScheduler({ jobsFile, enabled: true, startupGraceMs: 60_000,
      maxParallelJobs: 1, gateRetries: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir);
    scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: 4,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', holdsLease: true }));
    startWithoutTimers();
    project.state.saveJobState({ slug: jobs[0].slug, consecutiveFailures: 0,
      firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    const trigger = vi.spyOn(scheduler, 'triggerJob').mockResolvedValue('triggered');
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger).not.toHaveBeenCalled();
  });
});
