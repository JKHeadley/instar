import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import type { JobDefinition, MessagingAdapter, Session, SessionManagerConfig } from '../../src/core/types.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { loadJobs } from '../../src/scheduler/JobLoader.js';
import { LocalAttentionItems } from '../../src/core/LocalAttentionItems.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { jobDeclaredSkipPath } from '../../src/scheduler/jobDeclaredFailure.js';

vi.mock('node:child_process', () => ({
  execFileSync: vi.fn().mockReturnValue(''),
  execFile: vi.fn(),
}));

vi.mock('croner', () => ({
  Cron: class {
    stop = vi.fn();
    nextRun = vi.fn().mockReturnValue(new Date('2026-08-03T17:00:00.000Z'));
    nextRuns = vi.fn().mockReturnValue([
      new Date('2026-08-03T17:00:00.000Z'),
      new Date('2026-08-03T17:05:00.000Z'),
    ]);
  },
}));

vi.mock('../../src/scheduler/JobLoader.js', () => {
  const loadJobs = vi.fn().mockReturnValue([]);
  return {
    loadJobs,
    // The scheduler's trigger-boundary reload uses the detailed loader; keep
    // the mock derived from `loadJobs` so `vi.mocked(loadJobs).mockReturnValue`
    // still steers what the scheduler sees.
    loadJobsDetailed: vi.fn((jobsFile: string) => ({
      jobs: loadJobs(jobsFile), problems: [], bodyFailures: [], diagnostics: [],
    })),
    formatLoadProblem: vi.fn((p: { message: string }) => p.message),
  };
});

interface AlertState {
  lastObservedFailures: number;
  deliveryAttempts: number;
  deliveredCount: number;
  nextEligibleAt: string;
}

describe('JobScheduler bounded failure escalation', () => {
  let tmpDir: string;
  let stateDir: string;
  let state: StateManager;
  let sessions: SessionManager;
  let scheduler: JobScheduler;

  const job: JobDefinition = {
    slug: 'health-check',
    name: 'Health Check',
    description: 'health',
    schedule: '*/5 * * * *',
    enabled: true,
    priority: 'critical',
    model: 'haiku',
    execute: { type: 'prompt', value: 'health' },
  };

  const alert = async (target: JobScheduler, failures: number): Promise<void> => {
    await (target as unknown as {
      alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void>;
    }).alertOnConsecutiveFailures(job, failures, 'spawn refused');
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-03T16:45:00.000Z'));
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-job-alert-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    const jobsFile = path.join(tmpDir, 'jobs.json');
    fs.writeFileSync(jobsFile, '[]');
    state = new StateManager(stateDir);
    const sessionConfig: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 5,
      protectedSessions: [],
      completionPatterns: [],
    };
    sessions = new SessionManager(sessionConfig, state);
    vi.spyOn(sessions, 'captureOutput').mockReturnValue('healthy');
    vi.mocked(loadJobs).mockReturnValue([job]);
    scheduler = new JobScheduler({ jobsFile, projectDir: tmpDir, startupGraceMs: 0 }, sessions, state, stateDir);
    scheduler.start();
    scheduler.activateFailureAlertDelivery();
  });

  afterEach(() => {
    scheduler.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/job-failure-alert-escalation.test.ts' });
  });

  it('records a quiet failure alert without delivery flags or transport retry', async () => {
    const send = vi.fn().mockResolvedValue({ delivered: false, recorded: true, quietId: 'job-q' });
    scheduler.setMessenger({ send } as unknown as MessagingAdapter);
    await alert(scheduler, 3);
    const row = state.get<any>('job-failure-alert-health-check');
    expect(row.recordedAt).toBeDefined(); expect(row.quietId).toBe('job-q'); expect(row.deliveredCount).toBe(0); expect(row.lastDeliveredAt).toBeUndefined();
    expect(state.queryEvents({ type: 'job_alert_delivered' })).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(60 * 60_000); expect(send).toHaveBeenCalledOnce();
  });

  describe('the session that can repair the job', () => {
    const owned: JobDefinition = { ...job, priority: 'medium', tags: ['cat:x', 'owner:echo-momentum'] };
    const fail = (target: JobScheduler, n: number, j: JobDefinition = owned) => (target as unknown as {
      alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void>;
    }).alertOnConsecutiveFailures(j, n, 'script failed');
    const recover = (target: JobScheduler) =>
      (target as unknown as { clearFailureAlertState(slug: string): void }).clearFailureAlertState(job.slug);
    const running = (tmuxSession: string, extra = {}) => ({
      id: tmuxSession, name: tmuxSession, status: 'running' as const, tmuxSession, startedAt: new Date().toISOString(), ...extra,
    });
    const wire = (send: (...a: [string, string, string]) => Promise<boolean>, fallback: string | null = 'echo-fallback') => {
      scheduler.setMessenger({ send: vi.fn().mockResolvedValue({ delivered: false, recorded: true, quietId: 'q' }) } as unknown as MessagingAdapter);
      vi.spyOn(sessions, 'listRunningSessions').mockReturnValue([running('echo-momentum'), running('echo-fallback')]);
      scheduler.setFailureOwnerNotifier({ fallbackSession: () => fallback, send });
      (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [owned]; // a reminder reads the loaded job
    };

    it('gets one message at the third failure, even when the notice for the person is filed quietly', async () => {
      const send = vi.fn().mockResolvedValue(true);
      wire(send);
      await fail(scheduler, 2);
      expect(send).not.toHaveBeenCalled();
      for (const n of [3, 4, 28]) await fail(scheduler, n);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][0]).toBe('echo-momentum');
      expect(send.mock.calls[0][2]).toContain('failed 3 times in a row. You are named as its owner.');
      expect(scheduler.failureOwnerTold(job.slug)).toBe(true);
    });

    it('is told again only for a new outage', async () => {
      const send = vi.fn().mockResolvedValue(true);
      wire(send);
      await fail(scheduler, 3);
      recover(scheduler);
      expect(scheduler.failureOwnerTold(job.slug)).toBe(false);
      await fail(scheduler, 3);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('is the fallback when no owner is named or the owner cannot be reached', async () => {
      const send = vi.fn(async (session: string) => session === 'echo-fallback');
      wire(send);
      await fail(scheduler, 3);
      expect(send.mock.calls.map((c) => c[0])).toEqual(['echo-momentum', 'echo-fallback']);
      expect(send.mock.calls[1][2]).toContain('Its owner echo-momentum could not be reached');
      recover(scheduler);
      send.mockClear();
      await fail(scheduler, 3, { ...owned, tags: undefined });
      expect(send.mock.calls.map((c) => c[0])).toEqual(['echo-fallback']);
      expect(send.mock.calls[0][2]).toContain('It names no owner');
    });

    it('nobody reached is never counted as told, and is tried again with the next notice, not on each failure', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const send = vi.fn().mockRejectedValue(new Error('no such session'));
      wire(send, null);
      await fail(scheduler, 3);
      await fail(scheduler, 4);
      expect(send).toHaveBeenCalledTimes(1);
      expect(scheduler.failureOwnerTold(job.slug)).toBe(false);
      send.mockResolvedValue(true);
      await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
      expect(send).toHaveBeenCalledTimes(2);
      expect(scheduler.failureOwnerTold(job.slug)).toBe(true);
      await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('gives an unassigned outage to one running repair session and remembers delivery after restart', async () => {
      const send = vi.fn().mockResolvedValue(true);
      wire(send, null);
      const unassigned = { ...owned, tags: [] };
      vi.mocked(sessions.listRunningSessions).mockReturnValue([
        running('a-job', { jobSlug: 'daily' }), running('b-private', { memoryAudience: 'person:guest' }),
        running('c-shared', { memoryAudience: 'place:group' }), running('d-worker', { launchLane: 'headless' }),
        running('a-channel', { slackChannelId: 'general' }), running('e-old', { startedAt: '2025-01-01T00:00:00Z' }), running('repair'),
      ]);
      for (const n of [1, 2, 3, 4]) await fail(scheduler, n, unassigned);
      expect(send.mock.calls.map(c => c[0])).toEqual(['repair']);
      expect(send.mock.calls[0][2]).toContain('Do not send them a failure report');
      const again = new JobScheduler({ jobsFile: path.join(tmpDir, 'jobs.json'), projectDir: tmpDir, startupGraceMs: 0 } as never, sessions, state, stateDir);
      again.setFailureOwnerNotifier({ fallbackSession: () => null, send });
      try { await fail(again, 5, unassigned); } finally { again.stop(); }
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('honors an explicitly named running session even when it would be excluded from automatic selection', async () => {
      const send = vi.fn().mockResolvedValue(true);
      wire(send);
      vi.mocked(sessions.listRunningSessions).mockReturnValue([
        running('echo-momentum', { jobSlug: 'repair' }), running('echo-fallback', { confinedTools: ['Read'] }), running('another'),
      ]);
      await fail(scheduler, 3);
      recover(scheduler);
      await fail(scheduler, 3, { ...owned, tags: [] });
      expect(send.mock.calls.map(c => c[0])).toEqual(['echo-momentum', 'echo-fallback']);
    });

    it('skips a stopped owner and uses the configured session before any other running session', async () => {
      const send = vi.fn().mockResolvedValue(true);
      wire(send);
      vi.mocked(sessions.listRunningSessions).mockReturnValue([running('another'), running('echo-fallback')]);
      await fail(scheduler, 3);
      expect(send.mock.calls.map(c => c[0])).toEqual(['echo-fallback']);
      recover(scheduler);
      vi.mocked(sessions.listRunningSessions).mockReturnValue([running('another')]);
      await fail(scheduler, 3);
      expect(send.mock.calls.map(c => c[0])).toEqual(['echo-fallback', 'another']);
    });

    it('logs one missed notice when no session runs and tries again at the next notice', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const send = vi.fn().mockResolvedValue(true);
      wire(send, null);
      vi.mocked(sessions.listRunningSessions).mockReturnValue([]);
      const unassigned = { ...owned, tags: [] };
      (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [unassigned];
      await fail(scheduler, 3, unassigned);
      await fail(scheduler, 4, unassigned);
      expect(send).not.toHaveBeenCalled();
      expect(warn.mock.calls.filter(c => String(c[0]).includes('No running session'))).toHaveLength(1);
      expect(state.get<any>('job-failure-alert-health-check').quietId).toBe('q');
      vi.mocked(sessions.listRunningSessions).mockReturnValue([running('repair')]);
      await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
      expect(send.mock.calls.map(c => c[0])).toEqual(['repair']);
    });

    it('a restart remembers that the owner was told; a recovery during the send leaves no outage behind', async () => {
      wire(vi.fn().mockResolvedValue(true));
      await fail(scheduler, 3);
      const again = new JobScheduler({ jobsFile: path.join(tmpDir, 'jobs.json'), projectDir: tmpDir, startupGraceMs: 0 } as never, sessions, state, stateDir);
      try {
        again.start();
        again.activateFailureAlertDelivery();
        expect(again.failureOwnerTold(job.slug)).toBe(true);
      } finally { again.stop(); }
      recover(scheduler);
      wire(async () => { recover(scheduler); return true; });
      await fail(scheduler, 3);
      expect(state.get('job-failure-alert-health-check')).toBeFalsy();
      expect(scheduler.failureOwnerTold(job.slug)).toBe(false);
    });
  });

  it('repairs a historically missed alert when the count is already past threshold', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    scheduler.setMessenger({ send } as MessagingAdapter);

    await alert(scheduler, 253);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].content).toContain('failed 253 times in a row');
  });

  it('records a missing sink durably and retries on 5m, 15m, then 1h-capped backoff', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.mkdirSync(path.join(stateDir, 'state', 'local-attention-items.json'), { recursive: true });
    await alert(scheduler, 2);

    expect(error).toHaveBeenCalled();
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);
    const persisted = state.get<AlertState>('job-failure-alert-health-check');
    expect(persisted?.deliveryAttempts).toBe(1);
    expect(persisted?.nextEligibleAt).toBe('2026-08-03T16:50:00.000Z');

    await vi.advanceTimersByTimeAsync(4 * 60_000 + 59_999);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(state.get<AlertState>('job-failure-alert-health-check')?.nextEligibleAt)
      .toBe('2026-08-03T17:05:00.000Z');

    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expect(state.get<AlertState>('job-failure-alert-health-check')?.nextEligibleAt)
      .toBe('2026-08-03T18:05:00.000Z');

    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(state.get<AlertState>('job-failure-alert-health-check')?.nextEligibleAt)
      .toBe('2026-08-03T19:05:00.000Z');

    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(4);
  });

  it('keeps one local attention item when no delivery sink exists', async () => {
    await alert(scheduler, 2);
    const store = new LocalAttentionItems(stateDir);
    expect(store.list('OPEN')).toHaveLength(1);
    expect(store.get('job-failure:health-check')).toMatchObject({ raisedCount: 1, status: 'OPEN', surface: 'local' });

    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(store.list('OPEN')).toHaveLength(1);
    expect(store.get('job-failure:health-check')?.raisedCount).toBe(2);
  });

  it('does not write a local attention item when Telegram is attached', async () => {
    const sendToTopic = vi.fn().mockResolvedValue(undefined);
    scheduler.setTelegram({ sendToTopic } as unknown as import('../../src/messaging/TelegramAdapter.js').TelegramAdapter);
    await (scheduler as unknown as {
      alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void>;
    }).alertOnConsecutiveFailures({ ...job, topicId: 88 }, 2, 'spawn refused');
    expect(sendToTopic).toHaveBeenCalledTimes(1);
    expect(new LocalAttentionItems(stateDir).list()).toEqual([]);
  });

  it('waits for startup to settle before it uses the local list', async () => {
    const starting = new JobScheduler({ jobsFile: path.join(tmpDir, 'jobs.json'), startupGraceMs: 0 } as never, sessions, state, stateDir);
    await alert(starting, 2);
    expect(new LocalAttentionItems(stateDir).list()).toEqual([]);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);
  });

  it('closes the local attention item when the job recovers', async () => {
    await alert(scheduler, 2);
    expect(new LocalAttentionItems(stateDir).get('job-failure:health-check')?.status).toBe('OPEN');
    // The owner has seen it; the recovery still closes it.
    new LocalAttentionItems(stateDir).setStatus('job-failure:health-check', 'ACKNOWLEDGED');
    (scheduler as unknown as { clearFailureAlertState(slug: string): void }).clearFailureAlertState('health-check');
    expect(new LocalAttentionItems(stateDir).get('job-failure:health-check')?.status).toBe('DONE');

    // Later good runs leave the closed entry alone.
    const file = path.join(stateDir, 'state', 'local-attention-items.json');
    const before = fs.readFileSync(file, 'utf8');
    await vi.advanceTimersByTimeAsync(1000);
    (scheduler as unknown as { clearFailureAlertState(slug: string): void }).clearFailureAlertState('health-check');
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
  });

  it('widens successful reminder cadence instead of alerting every run', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    scheduler.setMessenger({ send } as MessagingAdapter);

    await alert(scheduler, 2);
    expect(send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60 * 60_000 - 1);
    expect(send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(6 * 60 * 60_000 - 1);
    expect(send).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 - 1);
    expect(send).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(4);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
    expect(send).toHaveBeenCalledTimes(5);
  });

  it('persists cadence across scheduler reconstruction', async () => {
    const firstSend = vi.fn().mockResolvedValue(undefined);
    scheduler.setMessenger({ send: firstSend } as MessagingAdapter);
    await alert(scheduler, 2);

    const jobsFile = path.join(tmpDir, 'jobs.json');
    scheduler.stop();
    const reconstructed = new JobScheduler({ jobsFile, projectDir: tmpDir, startupGraceMs: 0 }, sessions, state, stateDir);
    const secondSend = vi.fn().mockResolvedValue(undefined);
    reconstructed.setMessenger({ send: secondSend } as MessagingAdapter);
    reconstructed.start();

    await vi.advanceTimersByTimeAsync(60 * 60_000 - 1);
    expect(secondSend).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(secondSend).toHaveBeenCalledTimes(1);
    expect(firstSend).toHaveBeenCalledTimes(1);
    reconstructed.stop();
  });

  it('rehydrates a missing-sink retry after scheduler reconstruction', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.mkdirSync(path.join(stateDir, 'state', 'local-attention-items.json'), { recursive: true }); // the local list cannot be written either
    await alert(scheduler, 2);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);
    expect(state.get<AlertState>('job-failure-alert-health-check')?.nextEligibleAt)
      .toBe('2026-08-03T16:50:00.000Z');

    const jobsFile = path.join(tmpDir, 'jobs.json');
    scheduler.stop();
    const reconstructed = new JobScheduler({ jobsFile, projectDir: tmpDir, startupGraceMs: 0 }, sessions, state, stateDir);
    reconstructed.start();
    reconstructed.activateFailureAlertDelivery();

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(2);
    expect(state.get<AlertState>('job-failure-alert-health-check')?.nextEligibleAt)
      .toBe('2026-08-03T17:05:00.000Z');
    reconstructed.stop();
  });

  it('does not wake a persisted episode before startup composition is finalized', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.mkdirSync(path.join(stateDir, 'state', 'local-attention-items.json'), { recursive: true }); // the local list cannot be written either
    await alert(scheduler, 2);

    const jobsFile = path.join(tmpDir, 'jobs.json');
    scheduler.stop();
    const reconstructed = new JobScheduler({ jobsFile, projectDir: tmpDir, startupGraceMs: 0 }, sessions, state, stateDir);
    reconstructed.start();
    reconstructed.pause();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    reconstructed.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);

    reconstructed.activateFailureAlertDelivery();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(2);
    reconstructed.stop();
  });

  it('re-arms an overdue alert when the scheduler resumes from pause', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    scheduler.setMessenger({ send } as MessagingAdapter);
    await alert(scheduler, 2);

    scheduler.pause();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(send).toHaveBeenCalledTimes(1);

    scheduler.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('re-arms an overdue missing-sink retry when the scheduler resumes from pause', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.mkdirSync(path.join(stateDir, 'state', 'local-attention-items.json'), { recursive: true }); // the local list cannot be written either
    await alert(scheduler, 2);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);

    scheduler.pause();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);

    scheduler.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(2);
    expect(state.get<AlertState>('job-failure-alert-health-check')?.nextEligibleAt)
      .toBe('2026-08-03T17:05:00.000Z');
  });

  it('records a Telegram hold once without scheduling a duplicate alert', async () => {
    const sendToTopic = vi.fn().mockRejectedValue(new TelegramOriginHoldError('credential-capacity-unavailable', 'operation-1', 'held'));
    (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [{ ...job, topicId: 88 }]; // a retry reads the loaded job
    scheduler.setTelegram({ sendToTopic } as unknown as import('../../src/messaging/TelegramAdapter.js').TelegramAdapter);

    await (scheduler as unknown as { alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void> })
      .alertOnConsecutiveFailures({ ...job, topicId: 88 }, 2, 'spawn refused');
    expect(sendToTopic).toHaveBeenCalledTimes(1);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(0);
    expect(state.queryEvents({ type: 'job_alert_recorded' })).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(sendToTopic).toHaveBeenCalledTimes(1);
  });

  it('retries held errors without an operation or retried-hold reason', async () => {
    const sendToTopic = vi.fn()
      .mockRejectedValueOnce(new TelegramOriginHoldError('credential-capacity-unavailable', null, 'held'))
      .mockRejectedValue(new TelegramOriginHoldError('unregistered-producer', 'operation-2', 'held'));
    (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [{ ...job, topicId: 88 }]; // a retry reads the loaded job
    scheduler.setTelegram({ sendToTopic } as unknown as import('../../src/messaging/TelegramAdapter.js').TelegramAdapter);

    await (scheduler as unknown as { alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void> })
      .alertOnConsecutiveFailures({ ...job, topicId: 88 }, 2, 'spawn refused');
    expect(sendToTopic).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sendToTopic).toHaveBeenCalledTimes(2);
  });

  it('records an accepted-unrecorded Telegram alert once', async () => {
    const sendToTopic = vi.fn().mockRejectedValue(new TelegramOriginHoldError(
      'receipt-write-failed', 'operation-3', 'accepted-unrecorded',
      { messageId: '77', topicId: '88', fallbackRecorded: true },
    ));
    (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [{ ...job, topicId: 88 }]; // a retry reads the loaded job
    scheduler.setTelegram({ sendToTopic } as unknown as import('../../src/messaging/TelegramAdapter.js').TelegramAdapter);

    await (scheduler as unknown as { alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void> })
      .alertOnConsecutiveFailures({ ...job, topicId: 88 }, 2, 'spawn refused');
    expect(sendToTopic).toHaveBeenCalledTimes(1);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(sendToTopic).toHaveBeenCalledTimes(1);
  });

  it('retries a Telegram error when custody is not confirmed', async () => {
    const sendToTopic = vi.fn().mockRejectedValue(new Error('network down'));
    (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [{ ...job, topicId: 88 }]; // a retry reads the loaded job
    scheduler.setTelegram({ sendToTopic } as unknown as import('../../src/messaging/TelegramAdapter.js').TelegramAdapter);

    await (scheduler as unknown as { alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void> })
      .alertOnConsecutiveFailures({ ...job, topicId: 88 }, 2, 'spawn refused');
    expect(sendToTopic).toHaveBeenCalledTimes(1);
    expect(state.queryEvents({ type: 'job_alert_delivery_failed' })).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sendToTopic).toHaveBeenCalledTimes(2);
  });

  it('uses exactly one sink when Telegram and messenger are both present', async () => {
    const topicSend = vi.fn().mockResolvedValue(undefined);
    const genericSend = vi.fn().mockResolvedValue(undefined);
    scheduler.setTelegram({ sendToTopic: topicSend } as unknown as import('../../src/messaging/TelegramAdapter.js').TelegramAdapter);
    scheduler.setMessenger({ send: genericSend });

    await (scheduler as unknown as {
      alertOnConsecutiveFailures(j: JobDefinition, n: number, error: string): Promise<void>;
    }).alertOnConsecutiveFailures({ ...job, topicId: 88 }, 2, 'spawn refused');

    expect(topicSend).toHaveBeenCalledTimes(1);
    expect(genericSend).not.toHaveBeenCalled();
  });

  it('coalesces overlapping callbacks into one delivery', async () => {
    let releaseSend!: () => void;
    const send = vi.fn().mockImplementation(() => new Promise<void>((resolve) => {
      releaseSend = resolve;
    }));
    scheduler.setMessenger({ send } as MessagingAdapter);

    const first = alert(scheduler, 2);
    expect(send).toHaveBeenCalledTimes(1);
    const overlapping = alert(scheduler, 3);
    expect(send).toHaveBeenCalledTimes(1);

    releaseSend();
    await Promise.all([first, overlapping]);
    expect(state.queryEvents({ type: 'job_alert_delivered' })).toHaveLength(1);
  });

  it('does not resurrect a reminder when recovery races a pending send', async () => {
    let releaseSend!: () => void;
    const send = vi.fn().mockImplementation(() => new Promise<void>((resolve) => {
      releaseSend = resolve;
    }));
    scheduler.setMessenger({ send } as MessagingAdapter);

    const pendingAlert = alert(scheduler, 2);
    const session: Session = {
      id: 'health-race-recovery',
      name: 'health-race-recovery',
      tmuxSession: 'health-race-recovery',
      status: 'completed',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      jobSlug: job.slug,
    };
    state.saveSession(session);
    await scheduler.notifyJobComplete(session.id, session.tmuxSession);

    releaseSend();
    await pendingAlert;
    expect(state.get('job-failure-alert-health-check')).toBeNull();

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
    // A separate silence alert may become due after a full day without another
    // success; recovery must not revive the failure episode itself.
    expect(send.mock.calls.filter(([message]) => !String(message.content).includes('" is not running: '))).toHaveLength(1);
  });

  it('clears the durable episode on recovery', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    scheduler.setMessenger({ send });
    await alert(scheduler, 2);
    expect(state.get('job-failure-alert-health-check')).not.toBeNull();

    (scheduler as unknown as { jobs: JobDefinition[] }).jobs = [job];
    const session: Session = {
      id: 'health-success',
      name: 'health-success',
      tmuxSession: 'health-success',
      status: 'completed',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      jobSlug: job.slug,
    };
    state.saveSession(session);
    await scheduler.notifyJobComplete(session.id, session.tmuxSession);

    expect(state.get('job-failure-alert-health-check')).toBeNull();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
    // A separate silence alert may become due after a full day without another
    // success; recovery must not revive the failure episode itself.
    expect(send.mock.calls.filter(([message]) => !String(message.content).includes('" is not running: '))).toHaveLength(1);
  });

  describe('the health report after an alert that could not be delivered', () => {
    const FEATURE = 'JobScheduler.health-check.delivery-sink';
    const scriptJob: JobDefinition = { ...job, execute: { type: 'script', value: 'true' } };
    const inner = () => scheduler as unknown as {
      jobs: JobDefinition[];
      runScriptJob(j: JobDefinition, reason: string): void;
      untrustedParse(reason: string): Record<string, unknown>;
      finishScriptRun(j: JobDefinition, runId: string, supervisionId: string, parsed: unknown, text: string, startedAt: string, supervised: boolean): void;
      recordCapacityWait(slug: string): void;
      observeContinuitySkip(slug: string, reason: string, noWork?: boolean): void;
    };
    /** What /health counts for this job, and everything that is kept about it. */
    const open = () => DegradationReporter.getInstance().getRecentEvents().filter((e) => e.feature === FEATURE);
    const kept = () => DegradationReporter.getInstance().getEvents().filter((e) => e.feature === FEATURE);
    const lastResult = () => state.getJobState(job.slug)?.lastResult;

    const finishSession = async (slug: string, declaredSkip?: string): Promise<void> => {
      const session: Session = {
        id: `done-${slug}`, name: `done-${slug}`, tmuxSession: `done-${slug}`, status: 'completed',
        startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), jobSlug: slug,
      };
      state.saveSession(session);
      if (declaredSkip) {
        const file = jobDeclaredSkipPath(stateDir, session.tmuxSession);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, declaredSkip);
      }
      await scheduler.notifyJobComplete(session.id, session.tmuxSession);
    };
    /** A script job, through its own subprocess call (a stand-in that ends well). */
    const runScript = async (): Promise<void> => {
      vi.mocked(execFile).mockImplementation(((...args: unknown[]) => {
        (args.at(-1) as (error: null, value: unknown) => void)(null, { stdout: 'done', stderr: '' });
        return {};
      }) as never);
      inner().runScriptJob(scriptJob, 'test');
      await vi.advanceTimersByTimeAsync(10);
    };
    /** The script runner's own end of a run; without a started run its history cannot be written. */
    const finishRunner = (result: 'success' | 'skipped', started = true): void => {
      const runId = started ? scheduler.getRunHistory().recordStart({ slug: job.slug, sessionId: 'made-up', trigger: 'test', runner: 'script' }) : 'no-such-run';
      inner().finishScriptRun(job, runId, 'made-up', { ...inner().untrustedParse(''), result, reason: '', reasonCode: '' }, 'done', new Date().toISOString(), false);
    };

    beforeEach(async () => {
      DegradationReporter.resetForTesting();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      inner().jobs = [job, { ...job, slug: 'other-job', name: 'Other Job' }];
      scheduler.setMessenger({ send: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined) } as unknown as MessagingAdapter);
      await alert(scheduler, 2);
      expect(open()).toHaveLength(1);
    });

    afterEach(() => {
      vi.mocked(execFile).mockReset();
      DegradationReporter.resetForTesting();
    });

    it.each([
      ['a finished session', () => finishSession(job.slug)],
      ['a finished script job', runScript],
      ['a finished run of the script runner', async () => finishRunner('success')],
    ])('%s closes it', async (_name, succeed) => {
      await succeed();
      expect(lastResult()).toBe('success');
      expect(open()).toHaveLength(0);
      expect(kept().map((e) => typeof e.resolvedAt)).toEqual(['string']);
    });

    it('the success of another job leaves it open; its own closes it and the history keeps it', async () => {
      await finishSession('other-job');
      expect(open()).toHaveLength(1);
      await finishSession(job.slug);
      expect(open()).toHaveLength(0);
      expect(kept()).toHaveLength(1);
    });

    it('an error while closing it does not turn a finished job into a failed one', async () => {
      const close = vi.spyOn(DegradationReporter.getInstance(), 'resolveFeature').mockImplementation(() => { throw new Error('made-up'); });
      await runScript();
      expect(close).toHaveBeenCalledWith(FEATURE);
      expect(lastResult()).toBe('success');
    });

    it.each([
      ['a declared skip', () => finishSession(job.slug, 'server busy'), 'skipped'],
      ['a skip of the script runner', async () => finishRunner('skipped'), 'skipped'],
      ['a script success whose history could not be written', async () => finishRunner('success', false), 'failure'],
      ['a start whose result is pending', async () => {
        vi.spyOn(sessions, 'spawnSession').mockImplementation(async (opts) => ({
          id: 'started', name: opts.name, tmuxSession: opts.name, status: 'running', startedAt: new Date().toISOString(), jobSlug: opts.jobSlug,
        }));
        await scheduler.triggerJob(job.slug, 'test');
        await vi.advanceTimersByTimeAsync(10);
      }, 'pending'],
      ['a wait for a free place', async () => inner().recordCapacityWait(job.slug), undefined],
      ['a check that found no work', async () => {
        inner().observeContinuitySkip(job.slug, 'gate', true);
      }, undefined],
    ] as const)('%s is no recovery and leaves it open', async (_name, happen, result) => {
      await happen();
      expect(lastResult()).toBe(result);
      expect(open()).toHaveLength(1);
      expect(kept()[0].resolvedAt).toBeUndefined();
    });
  });

  it('an attempt that fails only after the recovery opens nothing in the health report', async () => {
    DegradationReporter.resetForTesting();
    let failSend!: (error: Error) => void;
    scheduler.setMessenger({ send: vi.fn().mockImplementation(() => new Promise<void>((_resolve, reject) => { failSend = reject; })) } as unknown as MessagingAdapter);
    const pending = alert(scheduler, 2);
    const session: Session = {
      id: 'late', name: 'late', tmuxSession: 'late', status: 'completed',
      startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), jobSlug: job.slug,
    };
    state.saveSession(session);
    await scheduler.notifyJobComplete(session.id, session.tmuxSession);
    failSend(new Error('offline'));
    await pending;
    expect(DegradationReporter.getInstance().getEvents().filter((e) => e.feature.endsWith('.delivery-sink'))).toEqual([]);
    DegradationReporter.resetForTesting();
  });
});
