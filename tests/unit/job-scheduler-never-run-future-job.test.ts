/**
 * A never-run job scheduled for the FUTURE must not fire at startup.
 *
 * THE DEFECT (ACT-724 motivating defect (a), observed 2026-07-17 on the
 * hand-built benchmark-checkin-reminder): the startup missed-job sweep treats
 * *every* job with no `lastRun` as missed —
 *
 *     if (!jobState?.lastRun) {
 *       missedJobs.push({ job, overdueRatio: 1.5 });
 *       continue;
 *     }
 *
 * — so a brand-new job whose first scheduled window is months away is triggered
 * immediately on the next boot. A reminder set for December fires today.
 *
 * The comment directly above that branch says the intended rule out loud:
 * "trigger on startup IF THEIR FIRST EXPECTED RUN TIME HAS ALREADY PASSED."
 * The code never checks that condition. The prose is right and the structure
 * does not implement it.
 *
 * Corroboration that this is real and long-known: tests/unit/JobScheduler.test.ts
 * pre-seeds `lastRun` in `beforeEach` with the comment "so checkMissedJobs
 * doesn't trigger jobs at startup" — the suite works around the behaviour as a
 * fixture quirk rather than reporting it as a bug.
 *
 * This matters beyond the annoyance: ACT-724 requires date-bearing commitments
 * to materialize a one-shot reminder on the scheduler. A reminder that fires at
 * boot instead of on its date is worse than no reminder, because it looks
 * delivered.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createTempProject, createMockSessionManager, createSampleJobsFile } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { JobSchedulerConfig } from '../../src/core/types.js';

describe('startup missed-job sweep — never-run jobs', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let scheduler: JobScheduler | undefined;
  let jobsFile: string;

  /** A jobs file with one job on the given cron, deliberately never run. */
  function writeJobsFile(slug: string, schedule: string): string {
    return createSampleJobsFile(project.stateDir, [
      {
        slug,
        name: slug,
        description: `test job ${slug}`,
        schedule,
        priority: 'medium',
        expectedDurationMinutes: 1,
        model: 'haiku',
        enabled: true,
        execute: { type: 'prompt', value: 'noop' },
      },
    ] as any);
  }

  beforeEach(() => {
    project = createTempProject();
    mockSM = createMockSessionManager();
    // NOTE: deliberately NO lastRun pre-seeding — that workaround is what has
    // been hiding this behaviour.
  });

  afterEach(() => {
    scheduler?.stop();
    scheduler = undefined;
    project.cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setClock(iso: string): void {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });
  }

  function makeConfig(over?: Partial<JobSchedulerConfig>): JobSchedulerConfig {
    return {
      jobsFile,
      enabled: true,
      maxParallelJobs: 2,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      startupGraceMs: 0,
      ...over,
    } as JobSchedulerConfig;
  }

  async function startAndSettle(): Promise<string[]> {
    scheduler = new JobScheduler(makeConfig(), mockSM as any, project.state, project.stateDir);
    const triggered: string[] = [];
    const orig = (scheduler as any).triggerJob.bind(scheduler);
    vi.spyOn(scheduler as any, 'triggerJob').mockImplementation(async (slug: string, reason: string) => {
      triggered.push(`${slug}:${reason}`);
      return undefined; // do not actually spawn anything
    });
    void orig;
    await scheduler.start();
    // The startup sweep is fired without await inside start(); let it drain.
    await new Promise((r) => setTimeout(r, 250));
    return triggered;
  }

  it('does NOT fire a never-run ANNUAL job whose next window is months away', async () => {
    // 03:00 on 1 December — for most of the year this is far in the future.
    jobsFile = writeJobsFile('year-away-reminder', '0 3 1 12 *');
    const triggered = await startAndSettle();
    expect(
      triggered,
      'a brand-new future-dated job must wait for its date, not fire at the next boot',
    ).toEqual([]);
  });

  it('does NOT fire a never-run DAILY job that was only just registered', async () => {
    jobsFile = writeJobsFile('fresh-daily', '0 4 * * *');
    const triggered = await startAndSettle();
    expect(triggered).toEqual([]);
  });

  it('DOES still fire a never-run job that has genuinely outlived a full interval', async () => {
    // The catch-up behaviour the branch exists for must survive: a job that has
    // been registered for longer than its own interval without ever running has
    // really missed a window. Seed firstSeenAt far in the past to represent it.
    jobsFile = writeJobsFile('long-overdue', '*/5 * * * *'); // every 5 minutes
    project.state.saveJobState({
      slug: 'long-overdue',
      firstSeenAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(), // 6h ago
      runCount: 0,
      consecutiveFailures: 0,
    } as any);
    const triggered = await startAndSettle();
    expect(
      triggered.some((t) => t.startsWith('long-overdue:')),
      'a job registered 6h ago on a 5-minute cron that has never run HAS missed windows',
    ).toBe(true);
  });

  it('does NOT fire a never-run January window whose first date is still ahead', async () => {
    setClock('2026-12-25T15:00:00-08:00');
    jobsFile = writeJobsFile('january-window', '0 10 2-8 1 *');
    project.state.saveJobState({
      slug: 'january-window', firstSeenAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      runCount: 0, consecutiveFailures: 0,
    } as any);
    const triggered = await startAndSettle();
    expect(triggered, 'a January job must wait for its first calendar date').toEqual([]);
  });

  it('does catch up a never-run daily job after its first due time', async () => {
    setClock('2026-12-25T15:00:00-08:00');
    jobsFile = writeJobsFile('daily-overdue', '0 10 * * *');
    project.state.saveJobState({
      slug: 'daily-overdue', firstSeenAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      runCount: 0, consecutiveFailures: 0,
    } as any);
    const triggered = await startAndSettle();
    expect(triggered.some((t) => t.startsWith('daily-overdue:'))).toBe(true);
  });

  it('does catch up a January window after its first date has passed', async () => {
    setClock('2027-01-02T15:00:00-08:00');
    jobsFile = writeJobsFile('january-overdue', '0 10 2-8 1 *');
    project.state.saveJobState({
      slug: 'january-overdue', firstSeenAt: '2026-12-25T15:00:00-08:00',
      runCount: 0, consecutiveFailures: 0,
    } as any);
    const triggered = await startAndSettle();
    expect(triggered.some((t) => t.startsWith('january-overdue:'))).toBe(true);
  });

  // An appointment with one date: 09:45 on 28 December, looked at after a start at 10:03.
  it.each([
    { what: 'its time passed without a run', state: { firstSeenAt: '2026-12-27T20:00:00Z' }, now: '2026-12-28T18:03:00Z', fires: true },
    { what: 'an earlier trial run does not count for it', state: { firstSeenAt: '2026-12-27T20:00:00Z', lastRun: '2026-12-27T21:00:00Z' }, now: '2026-12-28T18:03:00Z', fires: true },
    { what: 'it ran at its time', state: { firstSeenAt: '2026-12-27T20:00:00Z', lastRun: '2026-12-28T17:45:02Z' }, now: '2026-12-28T18:03:00Z', fires: false },
    { what: 'its time is still ahead', state: { firstSeenAt: '2026-12-27T20:00:00Z' }, now: '2026-12-28T17:40:00Z', fires: false },
    { what: 'it was entered after its time', state: { firstSeenAt: '2026-12-28T17:50:00Z' }, now: '2026-12-28T18:03:00Z', fires: false },
    { what: 'the computer was off for days', state: { firstSeenAt: '2026-12-27T20:00:00Z' }, now: '2026-12-31T18:00:00Z', fires: true },
  ])('an appointment with one date: $what -> fires after the start: $fires', async ({ state, now, fires }) => {
    setClock(now);
    jobsFile = writeJobsFile('one-date', '2026-12-28T17:45:00Z');
    project.state.saveJobState({ slug: 'one-date', consecutiveFailures: 0, ...state } as any);
    expect(await startAndSettle()).toEqual(fires ? ['one-date:missed'] : []);
  });

  it.each([
    ['2026-12-28T17:45:00Z', 'You are 18 minutes late; look first whether this has already been done or is no longer right.'],
    ['2026-12-28T18:02:00Z', null],
    ['*/5 * * * *', null],
  ])('a job for %s that starts at 18:03 begins with: %s', async (schedule, sentence) => {
    setClock('2026-12-28T18:03:00Z');
    jobsFile = writeJobsFile('late-text', schedule);
    scheduler = new JobScheduler(makeConfig(), mockSM as any, project.state, project.stateDir);
    await scheduler.start();
    await scheduler.triggerJob('late-text', 'scheduled');
    const text = () => String((mockSM._lastSpawnArgs as { prompt?: string } | null)?.prompt);
    await vi.waitFor(() => expect(text()).toContain('noop'));
    expect(/^You are \d+ minutes late;[^\n]*/.exec(text())?.[0] ?? null).toBe(sentence);
  });
});
