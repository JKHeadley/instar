/**
 * Integration test — scheduler with real cron timing.
 *
 * Uses a fast cron (every second) and mock claude to verify
 * the scheduler triggers jobs and tracks state.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { detectTmuxPath } from '../../src/core/Config.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import {
  createTempProject,
  createMockClaude,
  processGroupExists,
  waitFor,
} from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { JobDefinition } from '../../src/core/types.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { usePrivateTmuxServer } from '../helpers/privateTmuxServer.js';

const TMUX_PREFIX = 'akit-sched-';

const tmuxPath = detectTmuxPath();
usePrivateTmuxServer(tmuxPath, 'tests/integration/scheduler-basic.test.ts');
const describeMaybe = tmuxPath ? describe : describe.skip;

describeMaybe('JobScheduler (integration)', () => {
  let project: TempProject;
  let mockClaudePath: string;
  let sm: SessionManager;
  let scheduler: JobScheduler;
  const inFlight = new Set<Promise<unknown>>();

  beforeAll(() => {
    project = createTempProject();
    mockClaudePath = createMockClaude(project.dir);

    sm = new SessionManager(
      {
        tmuxPath: tmuxPath!,
        claudePath: mockClaudePath,
        projectDir: project.dir,
        maxSessions: 5,
        protectedSessions: [],
        completionPatterns: ['Session ended'],
      },
      project.state,
    );
    // The every-second cron can have spawns in flight when the scheduler stops;
    // one that lands after project.cleanup() leaks an
    // `instar-test-*-job-fast-test-*` session (dead pane, temp dir gone). Track
    // them so teardown waits for every spawn to settle before cleaning up.
    const spawn = sm.spawnSession.bind(sm);
    sm.spawnSession = (opts) => {
      const p = spawn(opts);
      inFlight.add(p);
      p.catch(() => {}).finally(() => inFlight.delete(p));
      return p;
    };
  });

  afterAll(async () => {
    try {
      scheduler?.stop();
      await Promise.allSettled([...inFlight]);
      sm.stopMonitoring();
    } finally {
      project.cleanup();
    }
  });

  it('triggers a job via cron and spawns a session', async () => {
    // Create a jobs file with a fast-firing cron (every second)
    const fastJob: JobDefinition = {
      slug: 'fast-test',
      name: 'Fast Test',
      description: 'Triggers every second for testing',
      schedule: '* * * * * *', // Every second (croner supports seconds)
      priority: 'medium',
      expectedDurationMinutes: 1,
      model: 'haiku',
      enabled: true,
      execute: { type: 'prompt', value: 'Quick test' },
    };

    const jobsFile = path.join(project.stateDir, 'jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify([fastJob]));

    scheduler = new JobScheduler(
      {
        jobsFile,
        enabled: true,
        maxParallelJobs: 3,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      sm,
      project.state,
      project.stateDir,
    );

    scheduler.start();

    // Wait for cron to fire and a session to be spawned
    await waitFor(
      () => {
        const events = project.state.queryEvents({ type: 'job_triggered' });
        return events.length > 0;
      },
      5000,
    );

    scheduler.stop();

    // Verify a job_triggered event was recorded
    const events = project.state.queryEvents({ type: 'job_triggered' });
    expect(events.length).toBeGreaterThan(0);
    expect(events[0].summary).toContain('fast-test');

    // Verify job state was saved
    const jobState = project.state.getJobState('fast-test');
    expect(jobState).not.toBeNull();
    expect(jobState!.lastRun).toBeTruthy();
  });
});

describeMaybe('temp project cleanup', () => {
  it('returns only after the programs in its tmux sessions have ended', async () => {
    const project = createTempProject();
    const ready = path.join(project.dir, 'ready');
    const session = `${path.basename(project.dir)}-slow-exit`;
    // Takes half a second to end after tmux kills its session; ends by itself after ten.
    const script = `trap 'sleep 0.5; exit' HUP; touch '${ready}'; for i in {1..200}; do sleep 0.05; done`;
    let pid = 0;
    try {
      execFileSync(tmuxPath!, ['new-session', '-d', '-s', session, '/bin/bash', '-c', script]);
      pid = Number(execFileSync(tmuxPath!, ['list-panes', '-t', `=${session}:`, '-F', '#{pane_pid}'], { encoding: 'utf-8' }));
      await waitFor(() => fs.existsSync(ready));
    } finally {
      project.cleanup();
    }

    expect(pid).toBeGreaterThan(0);
    expect(processGroupExists(pid)).toBe(false);
    expect(fs.existsSync(project.dir)).toBe(false);
  });
});
