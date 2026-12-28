/**
 * startup-death-restart: a topic-bound session that stops on its own while
 * starting up is restarted at most twice (30 s, then 120 s); a third startup
 * death raises ONE attention item. Studio, 11 Dec 2026: "Disk Steward" sat dead
 * 43 minutes after an account-swap resume because nothing restarted it.
 */
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STARTUP_DEATH_REASON,
  STARTUP_DEATH_RETRY_DELAYS_MS,
  STARTUP_DEATH_STREAK_RESET_MS,
  STARTUP_DEATH_SURVIVAL_MS,
  StartupDeathRetryBudget,
  wireStartupDeathRestart,
  type StartupDeathRestartDeps,
} from '../../src/core/startupDeathRestart.js';

describe('StartupDeathRetryBudget', () => {
  it('first death retries after 30 s, second after 120 s, third reports once and stops', () => {
    const b = new StartupDeathRetryBudget();
    expect(b.recordStartupDeath(7, 0)).toEqual({ kind: 'retry', attempt: 1, delayMs: 30_000 });
    expect(b.recordStartupDeath(7, 60_000)).toEqual({ kind: 'retry', attempt: 2, delayMs: 120_000 });
    expect(b.recordStartupDeath(7, 200_000)).toEqual({ kind: 'exhausted', firstTime: true });
    expect(b.recordStartupDeath(7, 300_000)).toEqual({ kind: 'exhausted', firstTime: false });
  });

  it('counts each topic separately', () => {
    const b = new StartupDeathRetryBudget();
    b.recordStartupDeath(1, 0);
    b.recordStartupDeath(1, 1);
    expect(b.recordStartupDeath(2, 2)).toMatchObject({ kind: 'retry', attempt: 1 });
  });

  it('a start that survives the startup window resets the count', () => {
    const b = new StartupDeathRetryBudget();
    b.recordStartupDeath(7, 0);
    b.recordStartupDeath(7, 1_000);
    b.recordStartSucceeded(7, 10_000);
    expect(b.recordStartupDeath(7, 10_000 + STARTUP_DEATH_SURVIVAL_MS)).toMatchObject({ kind: 'retry', attempt: 1 });
  });

  it('a start that dies inside the startup window does not reset the count (no success-death loop)', () => {
    const b = new StartupDeathRetryBudget();
    b.recordStartupDeath(7, 0);
    b.recordStartSucceeded(7, 30_000);
    expect(b.recordStartupDeath(7, 45_000)).toMatchObject({ kind: 'retry', attempt: 2 });
    b.recordStartSucceeded(7, 160_000);
    expect(b.recordStartupDeath(7, 175_000)).toEqual({ kind: 'exhausted', firstTime: true });
  });

  it('a streak older than the reset window is forgotten', () => {
    const b = new StartupDeathRetryBudget();
    b.recordStartupDeath(7, 0);
    b.recordStartupDeath(7, 1);
    b.recordStartupDeath(7, 2);
    expect(b.recordStartupDeath(7, 2 + STARTUP_DEATH_STREAK_RESET_MS)).toMatchObject({ kind: 'retry', attempt: 1 });
  });
});

describe('wireStartupDeathRestart', () => {
  let emitter: EventEmitter;
  let deps: StartupDeathRestartDeps & { respawn: ReturnType<typeof vi.fn>; raiseExhausted: ReturnType<typeof vi.fn> };
  let live: boolean;
  let stopped: boolean;
  let standingDown: boolean;
  let handle: ReturnType<typeof wireStartupDeathRestart>;
  const quiet = { log: () => {}, warn: () => {} };

  const die = (reason = STARTUP_DEATH_REASON, extra: Record<string, unknown> = {}) =>
    emitter.emit('sessionExited', {
      session: { name: '💽 Disk Steward', tmuxSession: 'echo-disk-steward', startedAt: new Date(Date.now() - 20_000).toISOString(), ...extra },
      reason,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    emitter = new EventEmitter();
    live = false; stopped = false; standingDown = false;
    deps = {
      topicForSession: (name) => (name === 'echo-disk-steward' ? 155 : null),
      hasLiveSessionForTopic: () => live,
      operatorStoppedSince: () => stopped,
      isStandingDown: () => standingDown,
      respawn: vi.fn(async () => {}),
      raiseExhausted: vi.fn(),
      log: quiet,
    };
    handle = wireStartupDeathRestart(emitter, deps);
  });
  afterEach(() => { handle.dispose(); vi.useRealTimers(); });

  it('restarts after 30 s, then 120 s, then raises one attention item and restarts no more', async () => {
    die();
    await vi.advanceTimersByTimeAsync(STARTUP_DEATH_RETRY_DELAYS_MS[0] - 1);
    expect(deps.respawn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(deps.respawn).toHaveBeenCalledWith('echo-disk-steward', 155);

    die();
    await vi.advanceTimersByTimeAsync(STARTUP_DEATH_RETRY_DELAYS_MS[1]);
    expect(deps.respawn).toHaveBeenCalledTimes(2);

    die();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(deps.respawn).toHaveBeenCalledTimes(2);
    expect(deps.raiseExhausted).toHaveBeenCalledTimes(1);
    expect(deps.raiseExhausted).toHaveBeenCalledWith({ topicId: 155, sessionName: '💽 Disk Steward' });

    die();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(deps.raiseExhausted).toHaveBeenCalledTimes(1);
  });

  it('says that a restart is under way while it waits and while it runs, and not afterwards', async () => {
    let done = (): void => {};
    deps.respawn.mockImplementation(() => new Promise<void>((r) => { done = r; }));
    expect(handle.isUnderWay(155)).toBe(false);
    die();
    expect([handle.isUnderWay(155), handle.isUnderWay(156)]).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(STARTUP_DEATH_RETRY_DELAYS_MS[0]);
    expect(deps.respawn).toHaveBeenCalledTimes(1);
    expect(handle.isUnderWay(155)).toBe(true);
    done();
    await vi.advanceTimersByTimeAsync(0);
    expect(handle.isUnderWay(155)).toBe(false);
  });

  it('a start that outlives the startup window resets the count', async () => {
    die();
    await vi.advanceTimersByTimeAsync(30_000);
    die();
    await vi.advanceTimersByTimeAsync(120_000);
    emitter.emit('sessionStartSucceeded', { tmuxSession: 'echo-disk-steward' });
    await vi.advanceTimersByTimeAsync(STARTUP_DEATH_SURVIVAL_MS);
    die();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(deps.respawn).toHaveBeenCalledTimes(3);
    expect(deps.raiseExhausted).not.toHaveBeenCalled();
  });

  it('does not restart when the topic already has a running session', async () => {
    die();
    live = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(deps.respawn).not.toHaveBeenCalled();
  });

  it('does not restart after an operator stop or a stand-down', async () => {
    stopped = true;
    die();
    await vi.advanceTimersByTimeAsync(30_000);
    stopped = false; standingDown = true;
    die();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(deps.respawn).not.toHaveBeenCalled();
  });

  it('does not restart once the server is shutting down', async () => {
    die();
    handle.dispose();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(deps.respawn).not.toHaveBeenCalled();
  });

  it('ignores a death that is not during startup, a job session, and an unbound session', async () => {
    die('process-exited');
    die(STARTUP_DEATH_REASON, { jobSlug: 'disk-steward' });
    die(STARTUP_DEATH_REASON, { tmuxSession: 'unbound' });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(deps.respawn).not.toHaveBeenCalled();
    expect(deps.raiseExhausted).not.toHaveBeenCalled();
  });

  it('uses the session topic field when the binding lookup has none', async () => {
    die(STARTUP_DEATH_REASON, { tmuxSession: 'unbound', telegramTopicId: 42 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(deps.respawn).toHaveBeenCalledWith('unbound', 42);
  });

  it('a failed restart is logged, never thrown into the monitor loop', async () => {
    deps.respawn.mockRejectedValueOnce(new Error('spawn failed'));
    die();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(deps.respawn).toHaveBeenCalledTimes(1);
  });
});
