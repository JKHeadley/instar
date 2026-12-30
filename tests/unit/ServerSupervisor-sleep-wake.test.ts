/**
 * Unit tests — ServerSupervisor agent hard-sleep mechanism (Stage B slice 2).
 *
 * The handshake mirrors restart-requested.json: a sleep-request stops the server
 * and enters `slept` (the health loop then suppresses auto-respawn); a wake-request
 * respawns it. THE safety-critical invariant: a slept server is NOT treated as
 * crashed (no auto-respawn), and a genuine crash while NOT slept still recovers.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as childProcess from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

vi.mock('node:child_process', async () => {
  const actual = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  return { ...actual, spawnSync: vi.fn(() => ({ stdout: '', stderr: '', status: 0, signal: null, pid: 0, output: [] })), execFileSync: vi.fn(() => '') };
});
vi.mock('../../src/core/Config.js', () => ({ detectTmuxPath: () => '/usr/bin/tmux' }));
vi.mock('../../src/core/SleepWakeDetector.js', () => ({
  SleepWakeDetector: vi.fn().mockImplementation(() => ({ start: vi.fn(), stop: vi.fn(), on: vi.fn() })),
}));

import { SleepController, sleepRequestWriter } from '../../src/monitoring/SleepController.js';
import { ServerSupervisor } from '../../src/lifeline/ServerSupervisor.js';

function tmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'supervisor-sleep-'));
  fs.mkdirSync(path.join(dir, '.instar', 'state'), { recursive: true });
  return dir;
}

describe('ServerSupervisor — agent hard-sleep', () => {
  let dir: string;
  let stateDir: string;
  let sup: ServerSupervisor;

  beforeEach(() => {
    dir = tmp();
    stateDir = path.join(dir, '.instar');
    sup = new ServerSupervisor({ projectDir: dir, projectName: 'test-agent', port: 0, stateDir });
    (childProcess.execFileSync as unknown as ReturnType<typeof vi.fn>).mockClear();
  });
  afterEach(() => {
    if (fs.existsSync(dir)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ServerSupervisor-sleep-wake.test.ts' });
  });

  const flag = (name: string, body: object = {}) =>
    fs.writeFileSync(path.join(stateDir, 'state', name), JSON.stringify(body));
  const exists = (name: string) => fs.existsSync(path.join(stateDir, 'state', name));

  it('wakes once before the scheduled job, even across a supervisor restart', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
    const wakeAt = Date.now() + 600_000;
    const wakeLeadMs = 90_000;
    const spawn = vi.spyOn(sup as any, 'spawnServer').mockReturnValue(true);
    vi.spyOn(sup as any, 'isServerSessionAlive').mockReturnValue(false);
    try {
      new SleepController({
        sample: () => ({
          now: Date.now(), lastActivityAt: Date.now() - 1_800_000, lastInboundAt: null,
          runningSessions: 0, holdsLease: false, leaseActive: false, inflightWork: false, nextScheduledJobAt: wakeAt,
        }),
        requestSleep: sleepRequestWriter(stateDir),
      }, { enabled: true, dryRun: false, thresholds: { wakeLeadMs } }).tick();
      const read = (name: string) => JSON.parse(fs.readFileSync(path.join(stateDir, 'state', name), 'utf8'));
      expect(read('sleep-requested.json')).toMatchObject({ wakeAt, wakeLeadMs });
      (sup as any).checkSleepRequest();
      expect(read('slept-marker.json')).toMatchObject({ wakeAt, wakeLeadMs });
      const rebooted = new ServerSupervisor({ projectDir: dir, projectName: 'test-agent', port: 0, stateDir });
      vi.spyOn(rebooted as any, 'isServerSessionAlive').mockReturnValue(false);
      const restart = vi.spyOn(rebooted as any, 'spawnServer').mockReturnValue(true);
      try {
        await rebooted.start();
        await vi.advanceTimersByTimeAsync(510_000 - 1);
        expect(restart).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(restart).toHaveBeenCalledTimes(1);
        expect(Date.now()).toBe(wakeAt - wakeLeadMs);
        expect(exists('slept-marker.json')).toBe(false);
        (rebooted as any).checkWakeRequest();
        expect(restart).toHaveBeenCalledTimes(1);
      } finally { (rebooted as any).stopHealthChecks(); }
      expect(spawn).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it.each([1, 3])('cancels pending sleep before handing off %i messages beginning 5 ms after the request', async count => {
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const { MessageQueue } = await import('../../src/lifeline/MessageQueue.js');
    const queue = new MessageQueue(stateDir);
    const notice = vi.fn(async () => {});
    const delivered: string[] = [];
    const stopped = vi.fn();
    sup.on('serverSlept', stopped);
    const lifeline = Object.assign(Object.create(TelegramLifeline.prototype), {
      config: { chatId: '42' }, projectConfig: { stateDir }, supervisor: sup, queue,
      secretRefusedLastAt: 0, shouldSendQueueAck: () => false, sendFixedNotice: notice,
      forwardToServerClassified: async (_topic: number, text: string) => {
        delivered.push(text);
        return 'ok';
      },
    });
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
    try {
      Object.assign(sup, { isRunning: true, lastHealthy: Date.now() });
      flag('sleep-requested.json', { requestedAt: new Date().toISOString() });
      vi.advanceTimersByTime(5);
      const expected = Array.from({ length: count }, (_, i) => 'message ' + i);
      for (const [i, text] of expected.entries()) {
        await lifeline.processUpdateAdmitted({ update_id: i + 1, message: {
          message_id: i + 7, message_thread_id: 9, date: Math.floor(Date.now() / 1000),
          from: { id: 8, first_name: 'Test' }, chat: { id: 42, type: 'supergroup' }, text,
        } });
      }
      vi.advanceTimersByTime(2800);
      (sup as any).checkSleepRequest();
      expect(stopped).not.toHaveBeenCalled();
      expect(sup.healthy).toBe(true);
      expect(exists('sleep-requested.json')).toBe(false);
      expect(exists('slept-marker.json')).toBe(false);
      expect(exists('wake-requested.json')).toBe(false);
      expect(delivered).toEqual(expected);
      expect(queue.length).toBe(0);
      expect(notice).toHaveBeenCalledTimes(count);
      // A replacement supervisor must not inherit the cancelled request.
      const next = new ServerSupervisor({ projectDir: dir, projectName: 'test-agent', port: 0, stateDir });
      (next as any).checkSleepRequest();
      expect(exists('slept-marker.json')).toBe(false);
      // A later, independent idle decision can still sleep normally.
      flag('sleep-requested.json', { requestedAt: new Date().toISOString() });
      (next as any).checkSleepRequest();
      expect(exists('slept-marker.json')).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('wakes once for an admitted message and acknowledges its replay once', async () => {
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const { MessageQueue } = await import('../../src/lifeline/MessageQueue.js');
    const spawn = vi.spyOn(sup as any, 'spawnServer').mockReturnValue(true);
    const queue = new MessageQueue(stateDir);
    const forward = vi.fn(async () => 'ok');
    const notice = vi.fn(async () => {});
    // Use the real intake, durable queue and replay. No network, bot or real server.
    const lifeline = Object.assign(Object.create(TelegramLifeline.prototype), {
      config: { chatId: '42' }, projectConfig: { stateDir }, supervisor: sup, queue,
      secretRefusedLastAt: 0, shouldSendQueueAck: () => false,
      forwardToServerClassified: forward, sendFixedNotice: notice,
    });
    flag('sleep-requested.json');
    (sup as any).checkSleepRequest();
    expect(exists('slept-marker.json')).toBe(true);
    await lifeline.processUpdateAdmitted({ update_id: 5, message: {
      message_id: 7, message_thread_id: 9, date: Math.floor(Date.now() / 1000),
      from: { id: 8, first_name: 'Test' }, chat: { id: 42, type: 'supergroup' }, text: 'Wake test',
    } });
    expect(exists('wake-requested.json')).toBe(true);
    expect(queue.length).toBe(1);
    (sup as any).checkWakeRequest();
    (sup as any).checkWakeRequest();
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(exists('slept-marker.json')).toBe(false);
    await lifeline.replayQueue();
    await lifeline.replayQueue();
    expect(forward).toHaveBeenCalledTimes(1);
    expect(forward.mock.calls[0].slice(0, 2)).toEqual([9, 'Wake test']);
    expect(queue.length).toBe(0);
    expect(notice).toHaveBeenCalledTimes(1);
    expect(notice).toHaveBeenCalledWith(9, expect.stringContaining('received your queued message'));
  });

  it('consumes a simultaneous message and timer in a single wake', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
    try {
      const spawn = vi.spyOn(sup as any, 'spawnServer').mockReturnValue(true);
      flag('sleep-requested.json', { wakeAt: Date.now() + 180_000, wakeLeadMs: 120_000 });
      (sup as any).checkSleepRequest();
      vi.advanceTimersByTime(60_000);
      flag('wake-requested.json');
      (sup as any).checkWakeRequest();
      (sup as any).checkWakeRequest();
      expect(exists('wake-requested.json')).toBe(false);
      expect(spawn).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('checkSleepRequest stops the server + enters slept + writes the slept-marker', () => {
    flag('sleep-requested.json', { reason: 'deep-idle 30m', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    (sup as any).checkSleepRequest();
    expect((sup as any).slept).toBe(true);
    expect(exists('slept-marker.json')).toBe(true);
    expect(exists('sleep-requested.json')).toBe(false); // consumed
    // killed the tmux server session
    const calls = (childProcess.execFileSync as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls.some((c) => Array.isArray(c[1]) && c[1][0] === 'kill-session')).toBe(true);
  });

  it('no sleep-request → no-op (server NOT slept, no marker)', () => {
    (sup as any).checkSleepRequest();
    expect((sup as any).slept).toBe(false);
    expect(exists('slept-marker.json')).toBe(false);
  });

  it('an EXPIRED sleep-request is ignored (consumed, but does not sleep)', () => {
    flag('sleep-requested.json', { reason: 'stale', expiresAt: new Date(Date.now() - 1000).toISOString() });
    (sup as any).checkSleepRequest();
    expect((sup as any).slept).toBe(false);
    expect(exists('slept-marker.json')).toBe(false);
    expect(exists('sleep-requested.json')).toBe(false); // still consumed
  });

  it('checkWakeRequest (while slept) respawns the server + clears slept + marker', () => {
    const spawnSpy = vi.spyOn(sup as any, 'spawnServer').mockReturnValue(true);
    // put it to sleep first
    flag('sleep-requested.json', {});
    (sup as any).checkSleepRequest();
    expect((sup as any).slept).toBe(true);
    // now wake
    flag('wake-requested.json', {});
    (sup as any).checkWakeRequest();
    expect(spawnSpy).toHaveBeenCalledTimes(1);
    expect((sup as any).slept).toBe(false);
    expect(exists('slept-marker.json')).toBe(false);
    expect(exists('wake-requested.json')).toBe(false); // consumed
  });

  it('checkWakeRequest is a no-op when NOT slept (never spuriously respawns)', () => {
    const spawnSpy = vi.spyOn(sup as any, 'spawnServer').mockReturnValue(true);
    flag('wake-requested.json', {});
    (sup as any).checkWakeRequest();
    expect(spawnSpy).not.toHaveBeenCalled();
    expect((sup as any).slept).toBe(false);
  });

  it('sleeping is idempotent: a second checkSleepRequest while already slept is a no-op', () => {
    flag('sleep-requested.json', {});
    (sup as any).checkSleepRequest();
    const killCountAfterFirst = (childProcess.execFileSync as unknown as ReturnType<typeof vi.fn>).mock.calls.length;
    flag('sleep-requested.json', {});
    (sup as any).checkSleepRequest(); // slept===true → early return, flag untouched by this method
    expect((childProcess.execFileSync as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(killCountAfterFirst);
  });

  it('sleptMarkerPresent reflects the marker on disk (boot-time stay-asleep signal)', () => {
    expect((sup as any).sleptMarkerPresent()).toBe(false);
    flag('slept-marker.json', { sleptAt: new Date().toISOString() });
    expect((sup as any).sleptMarkerPresent()).toBe(true);
  });

  it('wakeFromSleep clears slept + marker (operator escape hatch — /lifeline restart)', () => {
    flag('sleep-requested.json', {});
    (sup as any).checkSleepRequest();
    expect((sup as any).slept).toBe(true);
    expect(exists('slept-marker.json')).toBe(true);
    // an explicit operator restart must clear the state so the server actually comes up
    sup.wakeFromSleep();
    expect((sup as any).slept).toBe(false);
    expect(exists('slept-marker.json')).toBe(false);
  });

  it('wakeFromSleep also clears a marker present without in-memory slept (post-reboot)', () => {
    flag('slept-marker.json', { sleptAt: new Date().toISOString() });
    expect((sup as any).slept).toBe(false); // fresh instance, not yet booted into slept
    sup.wakeFromSleep();
    expect(exists('slept-marker.json')).toBe(false);
  });
});

describe('ServerSupervisor live-server miss limit', () => {
  function supervisor(liveServerMissLimit?: number, marker = false) {
    const instance = new ServerSupervisor({
      projectDir: os.tmpdir(), projectName: 'miss-limit-test', port: 0,
      liveServerMissLimit, loadRatioProvider: () => 0,
      inflightDeferEnabled: marker,
      inflightMarkerProvider: () => ({ inFlight: true, ageMs: 1, stale: false }),
    });
    const internal = instance as any;
    const alive = vi.spyOn(internal, 'isServerSessionAlive').mockReturnValue(true);
    const restart = vi.spyOn(internal, 'handleUnhealthy').mockImplementation(() => {});
    const miss = () => {
      internal.consecutiveFailures += 1;
      if (internal.consecutiveFailures >= 2) internal.evaluateUnhealthyServer();
    };
    return { internal, alive, restart, miss };
  }

  it.each([false, true])('waits for 18 misses with wake transition %s', (wake) => {
    const { internal, restart, miss } = supervisor(18);
    if (wake) internal.wakeTransitionUntil = Date.now() + 60_000;
    for (let i = 0; i < 17; i += 1) miss();
    expect(restart).not.toHaveBeenCalled();
    miss();
    expect(restart).toHaveBeenCalledOnce();
  });

  it('keeps the marker deferral through 29 misses and restarts at 30', () => {
    const { restart, miss } = supervisor(18, true);
    for (let i = 0; i < 29; i += 1) miss();
    expect(restart).not.toHaveBeenCalled();
    miss();
    expect(restart).toHaveBeenCalledOnce();
  });

  it('takes the dead-session recovery path without waiting for misses', () => {
    const { internal, alive, restart } = supervisor(18, true);
    alive.mockReturnValue(false);
    internal.evaluateUnhealthyServer();
    expect(restart).toHaveBeenCalledOnce();
  });

  it.each([undefined, 18.5, 30])('keeps legacy ordinary and wake limits for %s', (limit) => {
    const { restart, miss } = supervisor(limit);
    for (let i = 0; i < 5; i += 1) miss();
    expect(restart).not.toHaveBeenCalled();
    miss();
    expect(restart).toHaveBeenCalledOnce();

    const wake = supervisor(limit);
    wake.internal.wakeTransitionUntil = Date.now() + 60_000;
    wake.miss();
    expect(wake.restart).not.toHaveBeenCalled();
    wake.miss();
    expect(wake.restart).toHaveBeenCalledOnce();
    expect(wake.internal.consecutiveFailures).toBe(0);
  });
});
