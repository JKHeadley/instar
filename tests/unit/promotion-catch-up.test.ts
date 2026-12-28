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

  it('asks by default, skips explicit skip, and requests explicit run-once once', async () => {
    const jobs = [job('ask-default'), job('skip-explicit', 'skip'), job('run-once-explicit', 'run-once')];
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    const config: JobSchedulerConfig = { jobsFile, enabled: true, startupGraceMs: 60_000,
      maxParallelJobs: 1, gateRetries: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } };
    await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, true);
    scheduler = new JobScheduler(config, mockSM as any, project.state, project.stateDir);
    scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: 3,
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', holdsLease: true, runOnceWitness: true }));
    startWithoutTimers();
    for (const row of jobs) project.state.saveJobState({ slug: row.slug, consecutiveFailures: 0,
      firstSeenAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    const trigger = vi.spyOn(scheduler, 'triggerJob').mockResolvedValue('triggered');
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger.mock.calls.map(call => call[0])).toEqual(['run-once-explicit']);
    expect(trigger.mock.calls[0][1]).toBe('promotion-catch-up');
    await (scheduler as any).checkMissedJobs(jobs);
    expect(trigger).toHaveBeenCalledTimes(1);
    const promotionId = JSON.parse(await (await import('node:fs/promises')).readFile(
      `${project.stateDir}/state/role-restart.json`, 'utf8')).promotionId as string;
    const store = new PromotionCatchUpStore(project.stateDir);
    expect(store.get(promotionId, 'ask-default')?.status).toBe('ask');
    expect(store.get(promotionId, 'skip-explicit')?.status).toBe('skip');
    expect(store.get(promotionId, 'run-once-explicit')?.status).toBe('triggered');
  });

  describe('a run-once job bound to this machine alone', () => {
    const here = 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const minutes = (n: number) => vi.advanceTimersByTimeAsync(n * 60_000);
    const bound = (slug: string, machines = [here]): JobDefinition => ({ ...job(slug, 'run-once'), schedule: '0 7 * * *', machines });
    let runs: string[];
    let epoch: number;
    beforeEach(() => { vi.useFakeTimers({ now: Date.parse('2031-03-04T12:20:00Z') }); runs = []; epoch = 3; });
    afterEach(() => { scheduler?.stop(); vi.useRealTimers(); });
    const takeover = async (jobs: JobDefinition[], onRun: (slug: string) => void) => {
      scheduler?.stop();
      const jobsFile = createSampleJobsFile(project.stateDir, jobs);
      await requestRoleRestart({ stateDir: project.stateDir, leaseEpoch: epoch, machineId: here }, true);
      scheduler = new JobScheduler({ jobsFile, enabled: true, startupGraceMs: 1000, maxParallelJobs: 1, gateRetries: 1,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } }, mockSM as any, project.state, project.stateDir);
      scheduler.setMachineIdentity(here, 'this-machine');
      scheduler.setPromotionLeaseProvider(() => ({ leaseEpoch: epoch, machineId: here, holdsLease: true, runOnceWitness: false }));
      vi.spyOn(scheduler, 'triggerJob').mockImplementation(async slug => { runs.push(slug); onRun(slug); return 'triggered'; });
      scheduler.start();
    };
    const ranAt = (slug: string, lastRun: number, lastResult: 'success' | 'pending' = 'success') =>
      project.state.saveJobState({ slug, consecutiveFailures: 0, lastRun: new Date(lastRun).toISOString(), lastResult });

    it('runs its missed time once, written down first, after the takeover has settled', async () => {
      const jobs = [bound('first'), bound('second'), bound('two-machines', [here, 'm_cccccccccccccccccccccccccccccccc'])];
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
      machineId: 'm_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', holdsLease: true, runOnceWitness: false }));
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
    expect(clear).toHaveBeenCalledWith({ conditionKey: 'promotion-catch-up-needs-review' }, 'Job completed successfully');
    expect(clear).toHaveBeenCalledWith({ conditionKey: 'promotion-catch-up-promotion-two-needs-review' }, 'Job completed successfully');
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
    const jobs = [job('needs-review')];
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
