/**
 * Additional edge case tests for the JobScheduler.
 *
 * Covers: prompt building, queue priority ordering,
 * missed job detection, failure tracking persistence.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createTempProject, createMockSessionManager, waitFor } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { JobSchedulerConfig, JobDefinition } from '../../src/core/types.js';
import fs from 'node:fs';
import path from 'node:path';

describe('JobScheduler edge cases', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let scheduler: JobScheduler;

  beforeEach(() => {
    project = createTempProject();
    mockSM = createMockSessionManager();
  });

  afterEach(() => {
    scheduler?.stop();
    project.cleanup();
  });

  function createJobsFile(jobs: any[]): string {
    const jobsFile = path.join(project.stateDir, 'test-jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs));
    return jobsFile;
  }

  function createScheduler(jobs: any[], configOverrides?: Partial<JobSchedulerConfig>): JobScheduler {
    const jobsFile = createJobsFile(jobs);
    scheduler = new JobScheduler(
      {
        jobsFile,
        enabled: true,
        maxParallelJobs: 3,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
        ...configOverrides,
      },
      mockSM as any,
      project.state,
      project.stateDir,
    );
    return scheduler;
  }

  const makeJob = (slug: string, overrides?: Partial<JobDefinition>) => ({
    slug,
    name: slug,
    description: `Test job: ${slug}`,
    schedule: '0 * * * *',
    priority: 'medium',
    expectedDurationMinutes: 5,
    model: 'sonnet',
    enabled: true,
    execute: { type: 'prompt', value: 'do something' },
    ...overrides,
  });

  describe('prompt building', () => {
    it('builds prompt for "prompt" type job', async () => {
      createScheduler([
        makeJob('test', { execute: { type: 'prompt', value: 'Check the weather' } }),
      ]);
      scheduler.start();
      await scheduler.triggerJob('test', 'manual');
      await waitFor(() => mockSM._lastSpawnArgs?.prompt?.includes('Check the weather') === true, 3000);

      expect(mockSM._lastSpawnArgs?.prompt).toContain('Check the weather');
    });

    it('builds prompt for "skill" type job', async () => {
      createScheduler([
        makeJob('test', { execute: { type: 'skill', value: 'scan' } }),
      ]);
      scheduler.start();
      await scheduler.triggerJob('test', 'manual');
      await waitFor(() => mockSM._lastSpawnArgs?.prompt?.includes('/scan') === true, 3000);

      expect(mockSM._lastSpawnArgs?.prompt).toContain('/scan');
    });

    it('builds prompt for "skill" type with args', async () => {
      createScheduler([
        makeJob('test', { execute: { type: 'skill', value: 'scan', args: '--deep' } }),
      ]);
      scheduler.start();
      await scheduler.triggerJob('test', 'manual');
      await waitFor(() => mockSM._lastSpawnArgs?.prompt?.includes('/scan --deep') === true, 3000);

      expect(mockSM._lastSpawnArgs?.prompt).toContain('/scan --deep');
    });

    it('runs a "script" type job directly WITHOUT spawning a model session', async () => {
      // F005: script jobs are zero-token shell work — they run directly in a
      // bounded subprocess, never via a spawned "Run this script: ..." session.
      createScheduler([
        makeJob('test', { execute: { type: 'script', value: './check.sh' } }),
      ]);
      scheduler.start();
      const result = await scheduler.triggerJob('test', 'manual');
      await new Promise(r => setTimeout(r, 50)); // fixed-wait-ok: observe that script execution does not spawn a model session

      expect(result).toBe('triggered');
      expect(mockSM._spawnCount).toBe(0);
      expect(mockSM._lastSpawnArgs).toBeNull();
    });

    it('passes model tier to session', async () => {
      createScheduler([
        makeJob('test', { model: 'haiku' }),
      ]);
      scheduler.start();
      await scheduler.triggerJob('test', 'manual');
      await waitFor(() => mockSM._lastSpawnArgs?.model === 'haiku', 3000);

      expect(mockSM._lastSpawnArgs?.model).toBe('haiku');
    });

    it('passes job slug to session', async () => {
      createScheduler([
        makeJob('my-job'),
      ]);
      scheduler.start();
      await scheduler.triggerJob('my-job', 'manual');
      await waitFor(() => mockSM._lastSpawnArgs?.jobSlug === 'my-job', 3000);

      expect(mockSM._lastSpawnArgs?.jobSlug).toBe('my-job');
    });
  });

  describe('queue priority ordering', () => {
    it('sorts queued jobs by priority (critical first)', async () => {
      createScheduler([
        makeJob('low-job', { priority: 'low' }),
        makeJob('critical-job', { priority: 'critical' }),
        makeJob('high-job', { priority: 'high' }),
      ], { maxParallelJobs: 0 }); // Slots full immediately
      scheduler.start();

      // Queue all three (maxParallelJobs = 0 means all get queued)
      await scheduler.triggerJob('low-job', 'test');
      await scheduler.triggerJob('critical-job', 'test');
      await scheduler.triggerJob('high-job', 'test');

      const queue = scheduler.getQueue();
      expect(queue).toHaveLength(3);
      expect(queue[0].slug).toBe('critical-job');
      expect(queue[1].slug).toBe('high-job');
      expect(queue[2].slug).toBe('low-job');
    });
  });

  describe('disabled jobs', () => {
    it('does not create cron tasks for disabled jobs', () => {
      createScheduler([
        makeJob('enabled-job', { enabled: true }),
        makeJob('disabled-job', { enabled: false }),
      ]);
      scheduler.start();

      const status = scheduler.getStatus();
      expect(status.jobCount).toBe(2);
      expect(status.enabledJobs).toBe(1);
    });
  });

  describe('quota gating', () => {
    it('emits job_skipped event when quota fails', async () => {
      createScheduler([makeJob('test')]);
      scheduler.start();
      scheduler.canRunJob = () => false;

      await scheduler.triggerJob('test', 'test');

      const events = project.state.queryEvents({ type: 'job_skipped' });
      expect(events).toHaveLength(1);
      expect(events[0].summary).toContain('quota');
    });

    it('records the actual gate reason when canRunJob returns a rich result (memory pressure)', async () => {
      createScheduler([makeJob('mem-test')]);
      scheduler.start();
      scheduler.canRunJob = () => ({
        allowed: false,
        reason: 'memory-pressure',
        detail: 'memory pressure elevated (79.9%)',
      });

      await scheduler.triggerJob('mem-test', 'test');

      const events = project.state.queryEvents({ type: 'job_skipped' });
      expect(events).toHaveLength(1);
      expect(events[0].summary).toContain('memory-pressure');
      expect(events[0].summary).toContain('79.9%');
      expect((events[0].metadata as any)?.gateReason).toBe('memory-pressure');
    });
  });

  describe('queue re-add on quota failure', () => {
    it('re-adds job to queue when quota check fails during processQueue', async () => {
      createScheduler([
        makeJob('queued-job'),
      ], { maxParallelJobs: 1 });
      scheduler.start();

      // Fill the slot with a dummy session
      mockSM._sessions.push({
        id: 's-0', name: 'dummy', status: 'running',
        tmuxSession: 'tmux-dummy', startedAt: new Date().toISOString(),
        jobSlug: 'other',
      } as any);
      mockSM._aliveSet.add('tmux-dummy');

      // Queue a job (slot is full)
      const result = await scheduler.triggerJob('queued-job', 'test');
      expect(result).toBe('queued');
      expect(scheduler.getQueue()).toHaveLength(1);

      // Clear the slot
      mockSM._sessions[0].status = 'completed';
      mockSM._aliveSet.delete('tmux-dummy');

      // But block on quota
      scheduler.canRunJob = () => false;
      scheduler.processQueue();

      // Job should still be in queue (not silently dropped)
      expect(scheduler.getQueue()).toHaveLength(1);
      expect(scheduler.getQueue()[0].slug).toBe('queued-job');
    });
  });

  describe('missed job detection', () => {
    it('triggers a never-run job that has genuinely outlived its interval', async () => {
      // The concern this test was written for is real: a job added while the
      // server was down must not be silently skipped forever because
      // checkMissedJobs keys on lastRun.
      //
      // It previously asserted that ANY never-run job fires at startup, which
      // was the over-correction — a job whose first window is months away then
      // discharges itself on the next boot (ACT-724 defect (a)). The intent is
      // preserved here by representing the actual scenario: a job that has
      // EXISTED for longer than its own interval without ever running. That
      // one really did miss a window, and still catches up.
      createScheduler([makeJob('never-ran', { schedule: '0 */4 * * *' })], { startupGraceMs: 0 });
      project.state.saveJobState({
        slug: 'never-ran',
        firstSeenAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // a day ago
        consecutiveFailures: 0,
      } as any);
      scheduler.start();
      await waitFor(() => mockSM._spawnCount === 1, 3000);

      // The job should have been triggered as a "missed" job
      expect(mockSM._spawnCount).toBe(1);
      expect(mockSM._lastSpawnArgs?.name).toContain('never-ran');
    });

    it('does NOT trigger a never-run job whose first window has not arrived', async () => {
      // The other side of the boundary, which nothing asserted before: a job
      // registered moments ago waits for its schedule instead of firing now.
      createScheduler([makeJob('brand-new', { schedule: '0 */4 * * *' })], { startupGraceMs: 0 });
      scheduler.start();
      await new Promise(r => setTimeout(r, 50)); // fixed-wait-ok: observe no missed-job spawn for a brand-new job

      expect(mockSM._spawnCount).toBe(0);
    });

    describe('after an earlier run', () => {
      // Two runs a day, 09:30 and 17:30: an 8 h gap by day and a 16 h gap by night.
      const twiceDaily = '30 9,17 * * *';

      afterEach(() => { vi.useRealTimers(); });

      async function startAt(now: Date, lastRun: Date, schedule: string): Promise<void> {
        vi.useFakeTimers({ toFake: ['Date'], now });
        createScheduler([makeJob('ran-before', { schedule })], { startupGraceMs: 0 });
        project.state.saveJobState({
          slug: 'ran-before', lastRun: lastRun.toISOString(), lastResult: 'success', consecutiveFailures: 0,
        });
        scheduler.start();
      }

      it('does NOT run a job again when no scheduled time has passed since its last run', async () => {
        // 12 h 46 min is more than 1.5 times the 8 h day gap, but 09:30 is still ahead.
        await startAt(new Date(2026, 11, 23, 6, 18), new Date(2026, 11, 22, 17, 32), twiceDaily);
        await new Promise(r => setTimeout(r, 50)); // fixed-wait-ok: observe no missed-job spawn between two scheduled times

        expect(mockSM._spawnCount).toBe(0);
      });

      it('runs the same job once when scheduled times did pass', async () => {
        // The server was down for a whole day, so 09:30 and 17:30 both passed.
        await startAt(new Date(2026, 11, 24, 6, 18), new Date(2026, 11, 22, 17, 32), twiceDaily);
        // vi.waitFor, not the shared helper: that one reads Date, which is set here.
        await vi.waitFor(() => expect(mockSM._spawnCount).toBe(1), { timeout: 3000 });

        expect(mockSM._lastSpawnArgs?.name).toContain('ran-before');
      });

      it('runs a daily job at once when a restart took its scheduled time, not a day later', async () => {
        // Ran yesterday at 09:30; the server was restarting at 09:30 today and is back at 09:50.
        await startAt(new Date(2026, 11, 23, 9, 50), new Date(2026, 11, 22, 9, 30, 5), '30 9 * * *');
        await vi.waitFor(() => expect(mockSM._spawnCount).toBe(1), { timeout: 3000 });
      });

      it('does NOT run a daily job twice when it did run at its scheduled time', async () => {
        await startAt(new Date(2026, 11, 23, 9, 50), new Date(2026, 11, 23, 9, 30, 5), '30 9 * * *');
        await new Promise(r => setTimeout(r, 50)); // fixed-wait-ok: observe no second spawn on the same day

        expect(mockSM._spawnCount).toBe(0);
      });

      it('leaves a frequent job to its next time, so a restart does not start them all together', async () => {
        await startAt(new Date(2026, 11, 23, 9, 32), new Date(2026, 11, 23, 9, 0, 5), '0,30 * * * *');
        await new Promise(r => setTimeout(r, 50)); // fixed-wait-ok: observe no missed-job spawn for a half-hourly job

        expect(mockSM._spawnCount).toBe(0);
      });

      it('does NOT run a one-day job again after its day is over', async () => {
        await startAt(new Date(2026, 11, 14, 22, 2), new Date(2026, 11, 5, 12, 15), '10,15 10,12 5 12 *');
        await new Promise(r => setTimeout(r, 50)); // fixed-wait-ok: observe no missed-job spawn for a finished one-day job

        expect(mockSM._spawnCount).toBe(0);
      });
    });
  });

  describe('consecutive failure tracking', () => {
    it('tracks multiple consecutive failures', async () => {
      createScheduler([makeJob('fail-job')]);
      scheduler.start();

      mockSM.spawnSession = async () => { throw new Error('boom'); };

      await scheduler.triggerJob('fail-job', 'test-1');
      await waitFor(() => project.state.getJobState('fail-job')?.consecutiveFailures === 1, 3000);
      expect(project.state.getJobState('fail-job')?.consecutiveFailures).toBe(1);

      await scheduler.triggerJob('fail-job', 'test-2');
      await waitFor(() => project.state.getJobState('fail-job')?.consecutiveFailures === 2, 3000);
      expect(project.state.getJobState('fail-job')?.consecutiveFailures).toBe(2);
    });

    it('resets consecutive failures on success', async () => {
      createScheduler([makeJob('recover-job')]);
      scheduler.start();

      // Fail first
      mockSM.spawnSession = async () => { throw new Error('boom'); };
      await scheduler.triggerJob('recover-job', 'test-1');
      await waitFor(() => project.state.getJobState('recover-job')?.consecutiveFailures === 1, 3000);
      expect(project.state.getJobState('recover-job')?.consecutiveFailures).toBe(1);

      // Then succeed
      mockSM.spawnSession = async (args: any) => {
        mockSM._spawnCount++;
        const session = { id: `s-${mockSM._spawnCount}`, name: args.name, status: 'running', tmuxSession: `tmux-${mockSM._spawnCount}`, startedAt: new Date().toISOString(), jobSlug: args.jobSlug };
        mockSM._sessions.push(session as any);
        mockSM._aliveSet.add(session.tmuxSession);
        return session;
      };
      await scheduler.triggerJob('recover-job', 'test-2');
      await waitFor(() => project.state.getJobState('recover-job')?.consecutiveFailures === 0, 3000);
      expect(project.state.getJobState('recover-job')?.consecutiveFailures).toBe(0);
    });
  });
});
