import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';

describe('SessionWatchdog targeted interruption lifecycle', () => {
  afterEach(() => vi.useRealTimers());

  it('spares a pattern reader until its writer disappears and rechecks before escalation', async () => {
    vi.useFakeTimers();
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-continuation-e2e', sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, { listRunningSessions: () => [], captureOutput: () => '', isSessionAlive: () => true } as any, {} as any) as any;
    wd.getClaudePid = async () => 20;
    wd.getChildProcesses = async () => [
      { pid: 900001, parentPid: 20, command: 'grep sample', elapsedMs: 1_800_000 },
    ];
    const evaluate = vi.fn(async () => 'stuck');
    wd.intelligence = { evaluate };
    wd.isProcessAlive = () => true;
    let live = true;
    wd.pipeDescriptors = async (fd: number) => fd === 0
      ? 'p900001\nf0\na \ntPIPE\nd0x123\nn->0x456\n'
      : live ? 'p900002\nf1\na \ntPIPE\nd0x456\nn->0x123\n' : '';
    wd.signalIfIdentityMatches = vi.fn(async () => true);
    for (let round = 0; round < 6; round++) await wd.checkSession('reader');
    expect(wd.signalIfIdentityMatches).not.toHaveBeenCalled();
    expect(evaluate).toHaveBeenCalledTimes(1);
    live = false;
    vi.advanceTimersByTime(600_000);
    await wd.checkSession('reader');
    expect(evaluate).toHaveBeenCalledTimes(2);
    expect(wd.signalIfIdentityMatches).toHaveBeenCalledWith(expect.objectContaining({ pid: 900001 }), 'SIGINT');
    live = true;
    vi.advanceTimersByTime(120_000);
    await wd.checkSession('reader');
    expect(wd.signalIfIdentityMatches).toHaveBeenCalledTimes(1);
    expect(wd.escalationState.has('reader')).toBe(false);
    wd.isProcessAlive = () => false;
    wd.getChildProcesses = async () => [];
    await wd.checkSession('reader');
    expect(wd.pipelineReaders.has(900001)).toBe(false);
    wd.stop();
  });

  it('attributes its targeted SIGINT without creating an independent continuation writer', async () => {
    vi.useFakeTimers();
    const sm = {
      captureOutput: vi.fn(() => 'hung without progress'),
      sendKey: vi.fn(() => true),
      sendInput: vi.fn(() => true),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-continuation-e2e',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, sm as any, {} as any);
    (wd as any).getClaudePid = vi.fn(async () => 20);
    (wd as any).getChildProcesses = vi.fn(async () => [{ pid: 21, parentPid: 20, command: 'node hung.mjs', elapsedMs: 200_000 }]);
    (wd as any).hasActivePipelineSibling = vi.fn(async () => false);
    const targetedSignal = vi.fn(async () => true);
    (wd as any).signalIfIdentityMatches = targetedSignal;
    wd.intelligence = { evaluate: vi.fn(async () => 'stuck') } as any;
    const interventions: any[] = [];
    wd.on('intervention', event => interventions.push(event));

    await (wd as any).checkSession('topic-59199');
    expect(targetedSignal).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600_000);
    await (wd as any).checkSession('topic-59199');
    await vi.advanceTimersByTimeAsync(1_500);

    expect(targetedSignal).toHaveBeenCalledWith(expect.objectContaining({ pid: 21 }), 'SIGINT');
    expect(sm.sendKey).not.toHaveBeenCalled();
    expect(sm.sendInput).not.toHaveBeenCalled();
    expect(interventions).toEqual([expect.objectContaining({
      principal: 'session-watchdog',
      reason: 'stuck-command-judge',
      operatorInitiated: false,
      stuckParentPid: 20,
      processRole: 'user-command',
      effectScope: 'target-process',
    })]);
  });

  it('does not record an intervention or inject input when the target identity fence fails', async () => {
    vi.useFakeTimers();
    const sm = {
      captureOutput: vi.fn(() => 'hung without progress'),
      sendKey: vi.fn(() => false),
      sendInput: vi.fn(() => true),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-continuation-failed-e2e',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, sm as any, {} as any);
    (wd as any).getClaudePid = vi.fn(async () => 20);
    (wd as any).getChildProcesses = vi.fn(async () => [{ pid: 21, parentPid: 20, command: 'node hung.mjs', elapsedMs: 200_000 }]);
    (wd as any).hasActivePipelineSibling = vi.fn(async () => false);
    (wd as any).signalIfIdentityMatches = vi.fn(async () => false);
    wd.intelligence = { evaluate: vi.fn(async () => 'stuck') } as any;
    const interventions: any[] = [];
    wd.on('intervention', event => interventions.push(event));

    await (wd as any).checkSession('topic-59199');
    expect((wd as any).signalIfIdentityMatches).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600_000);
    await (wd as any).checkSession('topic-59199');
    await vi.advanceTimersByTimeAsync(1_500);

    expect(interventions).toEqual([]);
    expect(sm.sendInput).not.toHaveBeenCalled();
  });

  it('discards escalation inherited by a replacement session with the same tmux name', async () => {
    const sm = {
      listRunningSessions: vi.fn(() => [{
        id: 'replacement', tmuxSession: 'topic-59199', startedAt: '2026-09-04T20:00:00.000Z',
      }]),
      captureOutput: vi.fn(() => ''),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-incarnation-e2e',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, sm as any, {} as any);
    (wd as any).escalationState.set('topic-59199', {
      level: 1,
      levelEnteredAt: Date.now() - 60_000,
      stuckChildPid: 21,
      stuckChildParentPid: 20,
      stuckCommand: 'node hung.mjs',
      sessionId: 'original',
      sessionStartedAt: '2026-09-04T19:00:00.000Z',
      retryCount: 0,
    });
    const handle = vi.spyOn(wd as any, 'handleEscalation');

    await (wd as any).checkSession('topic-59199');

    expect(handle).not.toHaveBeenCalled();
    expect((wd as any).escalationState.has('topic-59199')).toBe(false);
  });
});
