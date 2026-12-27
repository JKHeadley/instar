/**
 * A job that is switched on again gets the next regular time; it did not miss the runs it was off for.
 * Only a change seen by the running scheduler counts: a restart proves nothing and keeps the old time.
 * Real scheduler, real job file, made-up jobs.
 */
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import type { JobDefinition, JobState } from '../../src/core/types.js';
import { createMockSessionManager, createSampleJobsFile, createTempProject, type TempProject } from '../helpers/setup.js';

const OLD = '2020-01-01T04:00:00.000Z';
const SLUG = 'made-up-report';

describe('the saved next time when a job is switched on again', () => {
  let project: TempProject;
  let scheduler: JobScheduler;
  let jobsFile: string;
  let saved: JobState;

  const job = (over: Partial<JobDefinition> = {}): JobDefinition => ({
    slug: SLUG, name: 'Made-up report', description: 'Writes a report', schedule: '0 4 1 1 *', priority: 'medium',
    expectedDurationMinutes: 1, model: 'haiku', enabled: true, execute: { type: 'skill', value: 'test' }, ...over,
  });
  const write = (...jobs: JobDefinition[]) => { fs.writeFileSync(jobsFile, JSON.stringify(jobs)); };
  const start = (...jobs: JobDefinition[]) => {
    scheduler?.stop();
    write(...jobs);
    scheduler = new JobScheduler({
      jobsFile, enabled: true, maxParallelJobs: 1,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
    }, createMockSessionManager() as never, project.state, project.stateDir);
    scheduler.start();
  };
  const now = () => project.state.getJobState(SLUG)!;
  const regular = () => scheduler.getNextRunTimes()[SLUG]!;

  beforeEach(() => {
    project = createTempProject();
    jobsFile = createSampleJobsFile(project.stateDir, []);
    saved = {
      slug: SLUG, firstSeenAt: OLD, lastRun: new Date().toISOString(), lastResult: 'failure', lastError: 'made-up error',
      lastHandoff: 'made-up note', nextScheduled: OLD, consecutiveFailures: 2,
    };
    project.state.saveJobState(saved);
  });
  afterEach(() => {
    scheduler?.stop();
    project.cleanup();
    vi.restoreAllMocks();
  });

  it('off, then on: the next regular time is written and nothing else', () => {
    start(job({ enabled: false }));
    expect(now()).toEqual(saved);
    write(job());
    expect(scheduler.refreshJobs()).toBe(true);
    expect(Date.parse(regular())).toBeGreaterThan(Date.now());
    expect(now()).toEqual({ ...saved, nextScheduled: regular() });
  });

  it('on, off, a restart, then on: the same', () => {
    start(job());
    write(job({ enabled: false }));
    scheduler.refreshJobs();
    expect(now()).toEqual(saved);
    start(job({ enabled: false }));
    write(job());
    scheduler.refreshJobs();
    expect(now()).toEqual({ ...saved, nextScheduled: regular() });
  });

  it('a restart of a job that is on keeps the old time, so a missed run still shows', () => {
    start(job());
    start(job());
    expect(now()).toEqual(saved);
  });

  it('switched on while the scheduler was not running: nothing is proven, the old time stays', () => {
    start(job({ enabled: false }));
    start(job());
    expect(now()).toEqual(saved);
  });

  it('a job that stays on keeps the old time while another one is switched on or its own entry changes', () => {
    const other = { slug: 'made-up-other', name: 'Other' };
    start(job(), job({ ...other, enabled: false }));
    write(job({ description: 'Writes another report' }), job(other));
    expect(scheduler.refreshJobs()).toBe(true);
    expect(now()).toEqual(saved);
  });

  it('a job switched on for another machine keeps the old time here', () => {
    start(job({ enabled: false }));
    scheduler.setMachineIdentity('made-up-id', 'made-up-here');
    write(job({ machines: ['made-up-machine'] }));
    scheduler.refreshJobs();
    expect(now()).toEqual(saved);
  });

  it('a job that never ran here gets no saved time, so it cannot turn late from it', () => {
    start(job({ enabled: false }));
    const { nextScheduled: _none, ...neverRan } = saved;
    project.state.saveJobState(neverRan);
    write(job());
    scheduler.refreshJobs();
    expect(now()).toEqual(neverRan);
  });

  it('a machine that may not write leaves the record alone', () => {
    start(job({ enabled: false }));
    write(job());
    project.state.setReadOnly(true);
    scheduler.refreshJobs();
    project.state.setReadOnly(false);
    expect(now()).toEqual(saved);
  });

  it('a record that cannot be saved does not stop the job from being switched on', () => {
    start(job({ enabled: false }));
    write(job());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(project.state, 'saveJobState').mockImplementation(() => { throw new Error('made-up disk error'); });
    expect(scheduler.refreshJobs()).toBe(true);
    expect(scheduler.getJobs()[0].enabled).toBe(true);
  });
});
