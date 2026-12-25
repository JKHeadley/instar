import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createTempProject, createMockSessionManager, createSampleJobsFile } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { JobSchedulerConfig } from '../../src/core/types.js';

describe('JobScheduler.reapStuckRuns', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let scheduler: JobScheduler;
  let jobsFile: string;
  let runsFile: string;

  beforeEach(() => {
    project = createTempProject();
    mockSM = createMockSessionManager();
    jobsFile = createSampleJobsFile(project.stateDir);
    runsFile = path.join(project.stateDir, 'ledger', 'job-runs.jsonl');
    fs.mkdirSync(path.dirname(runsFile), { recursive: true });
  });

  afterEach(() => {
    scheduler?.stop();
    project.cleanup();
  });

  function makeConfig(overrides?: Partial<JobSchedulerConfig>): JobSchedulerConfig {
    return {
      jobsFile,
      enabled: true,
      maxParallelJobs: 2,
      quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      ...overrides,
    };
  }

  function createScheduler(configOverrides?: Partial<JobSchedulerConfig>): JobScheduler {
    scheduler = new JobScheduler(
      makeConfig(configOverrides),
      mockSM as any,
      project.state,
      project.stateDir,
    );
    scheduler.start();
    return scheduler;
  }

  // Inject a synthetic pending run into both the active-run map and the on-disk
  // ledger. Mirrors what `spawnJobSession` does end-to-end without actually
  // spawning a tmux session.
  function seedPendingRun(opts: {
    slug: string;
    runId: string;
    sessionName: string;
    startedAt: string;
  }): void {
    fs.appendFileSync(runsFile, JSON.stringify({
      runId: opts.runId,
      slug: opts.slug,
      sessionId: opts.sessionName,
      trigger: 'scheduled',
      startedAt: opts.startedAt,
      result: 'pending',
      model: 'haiku',
    }) + '\n');
    // Wire up the active-run map without going through spawnJobSession
    (scheduler as any).activeRunIds.set(opts.sessionName, opts.runId);
  }

  function readLedgerLines(): any[] {
    return fs.readFileSync(runsFile, 'utf-8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(l => JSON.parse(l));
  }

  it('frees a confirmed dead job with an empty queue while keeping live and uncertain sessions', async () => {
    const manager = new SessionManager({
      projectName: 'test', tmuxPath: 'tmux', claudePath: 'claude', projectDir: project.dir, maxSessions: 5,
      protectedSessions: [], completionPatterns: [], framework: 'claude-code',
    }, project.state, { tmuxAsyncEnabled: true });
    const probeAll = vi.fn(async () => new Map(['dead', 'alive', 'indeterminate'].map(liveness => [liveness, { liveness }])));
    manager.setLivenessOracle({ probeAll } as any);
    // An existing session has a live pane. A vanished session has no pane to clean up.
    vi.spyOn(manager as any, 'tmuxExecAsync').mockResolvedValue({ state: 'success', stdout: '0' });
    Object.assign(mockSM, {
      listRunningSessions: manager.listRunningSessions.bind(manager),
      reconcileDeadJobSlots: manager.reconcileDeadJobSlots.bind(manager),
    });
    createScheduler({ maxParallelJobs: 3 });
    const sweep = () => (scheduler as any).checkQueueProgress();
    await sweep();
    expect(probeAll).not.toHaveBeenCalled();
    for (const id of ['dead', 'alive', 'indeterminate']) {
      project.state.saveSession({
        id, name: id, tmuxSession: id, status: 'running', jobSlug: id === 'dead' ? 'health-check' : id,
        startedAt: new Date(Date.now() - 60_000).toISOString(),
      });
    }
    expect(await scheduler.triggerJob('health-check', 'scheduled')).toBe('skipped');
    expect(scheduler.getStatus().queueLength).toBe(0);
    manager.setAwakeChecker(() => false);
    await sweep();
    manager.setAwakeChecker(() => true);
    project.state.setReadOnly(true);
    try { await sweep(); } finally { project.state.setReadOnly(false); }
    expect(probeAll).not.toHaveBeenCalled();

    await sweep();
    expect(project.state.getSession('dead')?.status).toBe('completed');
    expect(project.state.getSession('alive')?.status).toBe('running');
    expect(project.state.getSession('indeterminate')?.status).toBe('running');
    expect(await scheduler.triggerJob('health-check', 'scheduled')).toBe('triggered');
    await vi.waitFor(() => expect(mockSM._spawnCount).toBe(1));
  });

  it('rechecks a blocked queue and records one stall after the longest job timeout', async () => {
    createScheduler({ maxParallelJobs: 0 });
    const reconcile = vi.fn().mockResolvedValue(undefined);
    Object.assign(mockSM, { reconcileDeadJobSlots: reconcile });
    const queue = scheduler as unknown as {
      enqueue(slug: string, reason: string): void;
      checkQueueProgress(): Promise<void>;
    };
    const start = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      queue.enqueue('health-check', 'scheduled');
      await queue.checkQueueProgress();
      expect(project.state.queryEvents({ type: 'job_queue_stalled' })).toHaveLength(0);
      now.mockReturnValue(start + 24 * 60 * 60_000);
      await queue.checkQueueProgress();
      await queue.checkQueueProgress();
      expect(reconcile).toHaveBeenCalledTimes(3);
      expect(project.state.queryEvents({ type: 'job_queue_stalled' })).toHaveLength(1);
    } finally {
      now.mockRestore();
    }
  });

  it('its own five-minute timer starts a job held back by memory once memory is free, and only once', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      createScheduler({ maxParallelJobs: 1 });
      const reconcile = vi.fn().mockResolvedValue(undefined);
      Object.assign(mockSM, { reconcileDeadJobSlots: reconcile });
      const fiveMinutes = () => vi.advanceTimersByTimeAsync(5 * 60_000);
      await scheduler.triggerJob('health-check', 'test');
      await scheduler.triggerJob('email-check', 'test');
      // A start looks at the queue once more when it settles; that look must not fall into the counting below.
      await vi.waitFor(() => expect((scheduler as any).activeSessionSpawns.size).toBe(0));
      expect(scheduler.getStatus().queueLength).toBe(1);
      // The running job ends while memory is short: the waiting one stays, and no session is left to end.
      mockSM._sessions[0].status = 'completed';
      mockSM._aliveSet.delete(mockSM._sessions[0].tmuxSession);
      const memory = vi.fn().mockReturnValue({ allowed: false, reason: 'memory-pressure' });
      scheduler.canRunJob = memory;
      scheduler.processQueue();
      memory.mockClear();
      for (let i = 0; i < 3; i++) await fiveMinutes();
      // Still short: one question per check, nothing started, the job keeps its place.
      expect(reconcile).toHaveBeenCalledTimes(3);
      expect(memory).toHaveBeenCalledTimes(3);
      expect(scheduler.getStatus().queueLength).toBe(1);
      expect(mockSM._spawnCount).toBe(1);

      memory.mockReturnValue({ allowed: true });
      await fiveMinutes();
      await vi.waitFor(() => expect(mockSM._spawnCount).toBe(2));
      expect(scheduler.getStatus().queueLength).toBe(0);
      await fiveMinutes();
      expect(mockSM._spawnCount).toBe(2);
    } finally {
      scheduler.stop();
      vi.useRealTimers();
    }
  });

  it('does nothing when sleep is shorter than the minimum threshold', async () => {
    createScheduler();
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-1',
      sessionName: 'job-health-check-1',
      startedAt: fourHoursAgo,
    });

    const result = await scheduler.reapStuckRuns({ sleepDurationSeconds: 30 });

    expect(result.reaped).toEqual([]);
    expect(result.skipped).toBe(0);
    expect((scheduler as any).activeRunIds.size).toBe(1);
  });

  it('skips a pending run whose elapsed time is under the 2× threshold', async () => {
    createScheduler();
    // health-check has expectedDurationMinutes: 2 — threshold is 4 minutes.
    // Started 1 minute ago → still well within budget.
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-2',
      sessionName: 'job-health-check-2',
      startedAt: oneMinuteAgo,
    });

    const result = await scheduler.reapStuckRuns({ sleepDurationSeconds: 600 });

    expect(result.reaped).toEqual([]);
    expect(result.skipped).toBe(1);
    expect((scheduler as any).activeRunIds.size).toBe(1);
    // Ledger should still show only the original pending entry.
    const lines = readLedgerLines();
    expect(lines).toHaveLength(1);
    expect(lines[0].result).toBe('pending');
  });

  it('reaps a pending run whose elapsed time exceeds the 2× threshold', async () => {
    createScheduler();
    // health-check has expectedDurationMinutes: 2 — threshold is 4 minutes.
    // Started 4 hours ago — well past it.
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-3',
      sessionName: 'job-health-check-3',
      startedAt: fourHoursAgo,
    });

    const result = await scheduler.reapStuckRuns({ sleepDurationSeconds: 14400 });

    expect(result.reaped).toEqual(['health-check']);
    expect(result.skipped).toBe(0);
    expect((scheduler as any).activeRunIds.size).toBe(0);

    const lines = readLedgerLines();
    expect(lines).toHaveLength(2);
    const completion = lines[1];
    expect(completion.result).toBe('timeout');
    expect(completion.runId).toBe('health-check-test-3');
    expect(completion.error).toContain('Reaped on wake');
    // §P0 #9 / SE-8 error contract: the message names the effective-elapsed
    // (wall-clock minus cumulative sleep) and the threshold, not the single
    // last sleep duration.
    expect(completion.error).toMatch(/effective elapsed/);
    expect(completion.error).toMatch(/cumulative sleep/);
    expect(completion.error).toMatch(/threshold/);
  });

  it('is idempotent — a second invocation finds nothing to reap', async () => {
    createScheduler();
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-4',
      sessionName: 'job-health-check-4',
      startedAt: fourHoursAgo,
    });

    const first = await scheduler.reapStuckRuns({ sleepDurationSeconds: 14400 });
    expect(first.reaped).toEqual(['health-check']);

    const linesAfterFirst = readLedgerLines();
    const second = await scheduler.reapStuckRuns({ sleepDurationSeconds: 14400 });

    expect(second.reaped).toEqual([]);
    expect(second.skipped).toBe(0);
    // No additional ledger entries.
    expect(readLedgerLines()).toHaveLength(linesAfterFirst.length);
  });

  it('handles multiple stuck runs in one pass', async () => {
    createScheduler();
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-5',
      sessionName: 'job-health-check-5',
      startedAt: fourHoursAgo,
    });
    seedPendingRun({
      slug: 'email-check',
      runId: 'email-check-test-5',
      sessionName: 'job-email-check-5',
      startedAt: fourHoursAgo,
    });

    const result = await scheduler.reapStuckRuns({ sleepDurationSeconds: 14400 });

    expect(result.reaped.sort()).toEqual(['email-check', 'health-check']);
    expect(result.skipped).toBe(0);
    expect((scheduler as any).activeRunIds.size).toBe(0);
  });

  it('honors a custom thresholdMultiplier', async () => {
    createScheduler({ wakeReaper: { thresholdMultiplier: 100 } });
    // 4 hours past start, but with multiplier 100 the threshold is 200 minutes
    // → 4h elapsed (240min) > 200min, so still reapable.
    // Use a tighter window to confirm the multiplier actually changes behavior:
    // health-check exp=2min, multiplier 100 → threshold 200min. 1h elapsed = 60min, under threshold.
    const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-6',
      sessionName: 'job-health-check-6',
      startedAt: oneHourAgo,
    });

    const result = await scheduler.reapStuckRuns({ sleepDurationSeconds: 7200 });

    expect(result.reaped).toEqual([]);
    expect(result.skipped).toBe(1);
  });

  it('honors a custom minSleepSeconds', async () => {
    createScheduler({ wakeReaper: { minSleepSeconds: 1 } });
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60_000).toISOString();
    seedPendingRun({
      slug: 'health-check',
      runId: 'health-check-test-7',
      sessionName: 'job-health-check-7',
      startedAt: fourHoursAgo,
    });

    // 5s sleep — under default 60s, but allowed by override.
    const result = await scheduler.reapStuckRuns({ sleepDurationSeconds: 5 });

    expect(result.reaped).toEqual(['health-check']);
  });
});
