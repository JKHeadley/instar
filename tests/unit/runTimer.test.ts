/**
 * An error in the work of a timer ends that one run, never the server.
 * The cases start the REAL timers; the fault is a folder that cannot be written.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OrgPackUpdater } from '../../src/core/OrgPackUpdater.js';
import { EmailService } from '../../src/email/EmailService.js';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { GoalRealignmentCoordinator } from '../../src/monitoring/GoalRealignment.js';
import { LocalVerifyService } from '../../src/localVerify/LocalVerifyService.js';
import * as memory from '../../src/localVerify/smallPeerMemory.js';

// The counterexample revision has no helper module. Keep the actual timer
// wiring cases runnable there too.
async function timerHelper() {
  const file = '../../src/core/runTimer.js';
  const mod = await import(file).catch(() => null);
  expect(mod?.runTimer).toBeTypeOf('function');
  return mod.runTimer as (name: string, task: () => unknown, after?: () => unknown) => void;
}
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import { AutoDispatcher } from '../../src/core/AutoDispatcher.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('the work of a timer', () => {
  let dir: string;
  let lines: string[];
  let lost: unknown[];
  const onLost = (err: unknown) => { lost.push(err); };
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await new Promise<void>((r) => { setImmediate(r); }); };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-timer-'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] });
    lines = []; lost = [];
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { lines.push(String(a[0])); });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    process.on('unhandledRejection', onLost); // what would end the server
  });
  afterEach(() => {
    process.off('unhandledRejection', onLost);
    vi.useRealTimers();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/runTimer.test.ts' });
  });

  it('says a failure once, then only counts it; another failure is said again', async () => {
    const runTimer = await timerHelper();
    const fail = (what: string) => async () => { throw new Error(what); };
    for (let i = 0; i < 12; i++) runTimer('invented', fail('the shelf is full'));
    runTimer('invented', () => { throw new Error('the door is shut'); });
    await settle();
    expect(lost).toEqual([]);
    expect([...lines].sort()).toEqual([
      '[timer] invented failed: the door is shut',
      '[timer] invented failed: the shelf is full',
      '[timer] invented has failed 10 times the same way: the shelf is full',
    ]);
  });

  it('runs the step after a failure only then, and takes a failure of that step too', async () => {
    const runTimer = await timerHelper();
    const after = vi.fn(() => { throw new Error('nor this'); });
    runTimer('invented-after', async () => 'fine', after);
    await settle();
    expect(after).not.toHaveBeenCalled();
    runTimer('invented-after', async () => { throw new Error('not this'); }, after);
    await settle();
    expect(after).toHaveBeenCalledTimes(1);
    expect(lines).toContain('[timer] invented-after (after a failure) failed: nor this');
    expect(lost).toEqual([]);
  });

  it('a dispatcher that cannot write its file goes on with the next round', async () => {
    const check = vi.fn(async () => ({ newCount: 0, dispatches: [] }));
    const d = new AutoDispatcher({ canPoll: () => true, check, checkAndAutoApply: check, pending: () => [], context: () => '' } as never, {} as never, {} as never, dir, { pollIntervalMinutes: 5 });
    fs.writeFileSync(path.join(dir, 'state'), 'a file where the folder should be');
    d.start();
    vi.advanceTimersByTime(15_000); await settle();
    vi.advanceTimersByTime(5 * 60_000); await settle();
    d.stop();
    expect(lost).toEqual([]);
    expect(check).toHaveBeenCalledTimes(2);
    expect(lines.filter((l) => l.startsWith('[timer] AutoDispatcher.tick failed'))).toHaveLength(1);
  });

  it('an installed update whose restart failed gets another attempt', async () => {
    const checker = { getInstalledVersion: () => '0.9.8', check: vi.fn(async () => { throw new Error('unused'); }), applyUpdate: vi.fn(), getLastCheck: () => null };
    const u = new AutoUpdater(checker as never, { get: () => 997, set: () => {} } as never, dir, { preRestartDelaySecs: 0 });
    const inner = u as unknown as { lastAppliedVersion: string; tick(): Promise<void>; gatedRestart(v: string): Promise<void>; stop(): void; start(): void };
    inner.lastAppliedVersion = '0.9.9'; // on disk, nobody has started it
    inner.tick = async () => { throw new Error('no space left'); };
    const restart = vi.fn(async (_version: string) => {});
    inner.gatedRestart = restart;
    inner.start();
    vi.advanceTimersByTime(10_000); await settle();
    expect(lost).toEqual([]);
    expect(restart).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5 * 60_000); await settle();
    expect(restart.mock.calls[0]?.[0]).toBe('0.9.9');
    inner.stop();
  });

  it('publishes the restart after the save failed before any deferral existed', async () => {
    const checker = { getInstalledVersion: () => '0.9.8', getShadowInstalledVersion: () => '0.9.9' };
    const updater = new AutoUpdater(checker as never, { get: () => 997, set: () => {} } as never, dir, {});
    const inner = updater as unknown as {
      scheduleDeferredRestartRetry(version: string, delay: number, reason: string): void;
      retryDeferredRestart(version: string, generation: number): Promise<void>;
      restartRequestInFlightUntil: number;
      lastRestartRequestedVersion: string | null;
    };
    const retry = vi.spyOn(inner, 'retryDeferredRestart');
    const state = path.join(dir, 'state');
    const request = path.join(state, 'restart-requested.json');
    const moved = path.join(dir, 'obstruction');
    fs.writeFileSync(state, 'folder unavailable');
    inner.scheduleDeferredRestartRetry('0.9.9', 10, 'trial');
    vi.advanceTimersByTime(10); await settle();
    expect(fs.existsSync(request)).toBe(false);
    expect(inner.lastRestartRequestedVersion).toBeNull();
    expect(inner.restartRequestInFlightUntil).toBe(0);
    fs.renameSync(state, moved);
    vi.advanceTimersByTime(5 * 60_000 - 1); await settle();
    expect(retry).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1); await settle();
    expect(retry).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(2_000);
    await retry.mock.results[1].value;
    expect(JSON.parse(fs.readFileSync(request, 'utf8')).targetVersion).toBe('0.9.9');
    vi.advanceTimersByTime(5 * 60_000); await settle();
    expect(retry).toHaveBeenCalledTimes(2);
    expect(lost).toEqual([]);
    updater.stop();
  });

  it('keeps each monitor scheduled and records just one line per kind of error', async () => {
    const fail = vi.fn(async () => { throw new Error('first\nsecond'); });
    const watchdog = Object.assign(Object.create(SessionWatchdog.prototype), {
      poll: fail, pollIntervalMs: 60_000, frameworkProvenance: { runCanary: () => ({ alert: false }) },
    });
    const tracker = Object.assign(Object.create(CommitmentTracker.prototype), {
      onDisk: { appended: 0 }, config: { readPrState: vi.fn() }, getActive: () => [], verify: vi.fn(),
      resolveAutoExpiryConfig: () => ({ enabled: false }), closeMergedPrPromises: fail,
    });
    const goals = Object.assign(Object.create(GoalRealignmentCoordinator.prototype), {
      cadenceMs: 60_000, reconcileHistory: async () => {}, tick: fail,
    });
    const pack = Object.assign(Object.create(OrgPackUpdater.prototype), { tick: fail });
    for (const service of [pack, tracker, watchdog, goals]) service.start();
    await settle();
    vi.advanceTimersByTime(20 * 60_000);
    await settle();
    for (const service of [pack, tracker, watchdog, goals]) service.stop();
    for (const name of ['OrgPackUpdater.tick', 'SessionWatchdog.poll', 'CommitmentTracker.closeMergedPrPromises', 'GoalRealignment.tick']) {
      expect(lines.filter(line => line === '[timer] ' + name + ' failed: first second')).toHaveLength(1);
    }
    expect(lost).toEqual([]);
  });

  function mail(now: () => number = Date.now) {
    const row = { id: 'example', status: 'falling-back', topicText: 'Example report', cause: 'unknown' };
    const get = vi.fn(() => row);
    const update = vi.fn((_id: string, patch: object) => Object.assign(row, patch));
    const deliver = vi.fn(async () => ({ ok: true, messageId: 42 }));
    const service = new EmailService({
      stateDir: dir, now, outbox: { get, update }, holdsLease: () => true, deliverToTopic: deliver,
    } as never);
    const inner = service as unknown as { scheduleFallback(id: string, delay: number): void; noteLine(value: unknown): void };
    inner.scheduleFallback(row.id, 10);
    return { service, inner, row, get, update, deliver };
  }

  it('gives a rejected mail task one delayed retry and stops on shutdown', async () => {
    const { service } = mail();
    const task = vi.spyOn(service, 'fallBack').mockImplementation(async () => { throw new Error('outbox unavailable'); });
    vi.advanceTimersByTime(10); await settle();
    vi.advanceTimersByTime(15 * 60_000); await settle();
    service.stop();
    vi.advanceTimersByTime(15 * 60_000); await settle();
    expect(task).toHaveBeenCalledTimes(2);
    expect(lines.filter(l => l.startsWith('[timer] EmailService.fallBack'))).toHaveLength(1);
    expect(lost).toEqual([]);
  });

  it('stops repeated outbox exceptions after a day and allows a fresh resume', async () => {
    let now = 0;
    const { inner, get, deliver, row } = mail(() => now);
    get.mockImplementation(() => { throw new Error('storage unavailable'); });
    vi.advanceTimersByTime(10); await settle();
    const interval = 15 * 60_000;
    for (let step = 1; step <= 96; step++) {
      now += interval;
      vi.advanceTimersByTime(interval); await settle();
    }
    expect(get).toHaveBeenCalledTimes(97);
    vi.advanceTimersByTime(interval); await settle();
    expect(get).toHaveBeenCalledTimes(97);
    expect(deliver).not.toHaveBeenCalled();
    get.mockReturnValue(row);
    inner.scheduleFallback(row.id, 0);
    vi.advanceTimersByTime(0); await settle();
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(lost).toEqual([]);
  });

  it('sends the report after a failed outbox read without a resume event', async () => {
    const { get, deliver, row } = mail();
    get.mockImplementationOnce(() => { throw new Error('read failed'); });
    vi.advanceTimersByTime(10); await settle();
    vi.advanceTimersByTime(15 * 60_000 - 1); await settle();
    expect(deliver).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); await settle();
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(row.status).toBe('fallen-back');
    expect(lost).toEqual([]);
  });

  it('retries after the relay gives up before its receipt could be saved', async () => {
    const row = { id: 'garden', status: 'falling-back', topicText: 'Garden report', cause: 'unknown' };
    const update = vi.fn((_id: string, patch: object) => Object.assign(row, patch));
    update.mockImplementationOnce(() => { throw new Error('relay receipt failed'); });
    const deliver = vi.fn(async () => ({ ok: true })).mockResolvedValueOnce({ ok: false });
    const enqueue = vi.fn(() => true);
    const service = new EmailService({
      stateDir: dir, outbox: { get: () => row, update, liveRows: () => [row] },
      holdsLease: () => true, deliverToTopic: deliver, relayEnqueue: enqueue,
    } as never);
    const inner = service as unknown as { scheduleFallback(id: string, delay: number): void };
    inner.scheduleFallback(row.id, 10);
    vi.advanceTimersByTime(10); await settle();
    expect(enqueue).toHaveBeenCalledWith(row, 'garden-r1', expect.any(String));
    expect(row.status).toBe('falling-back');
    service.relayFailed('garden-r1');
    vi.advanceTimersByTime(59_999); await settle();
    expect(deliver).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1); await settle();
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(row).toMatchObject({ status: 'fallen-back', relayTries: 1 });
    vi.advanceTimersByTime(15 * 60_000); await settle();
    expect(row.status).toBe('fallen-back');
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(lost).toEqual([]);
  });

  it('retries only the outbox receipt after the topic acknowledged the report', async () => {
    const { update, deliver, row } = mail();
    update.mockImplementationOnce(() => { throw new Error('receipt failed'); });
    vi.advanceTimersByTime(10); await settle();
    vi.advanceTimersByTime(15 * 60_000); await settle();
    expect(update).toHaveBeenCalledTimes(2);
    expect(row).toMatchObject({ status: 'fallen-back', messageId: '42' });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(lost).toEqual([]);
  });

  it('retries a failed explanation note without another copy', async () => {
    const { inner, row, deliver, update } = mail();
    const note = vi.spyOn(inner, 'noteLine').mockImplementationOnce(() => { throw new Error('note failed'); });
    vi.advanceTimersByTime(10); await settle();
    vi.advanceTimersByTime(15 * 60_000); await settle();
    expect(note).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledTimes(1);
    expect(row.status).toBe('fallen-back');
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(lost).toEqual([]);
  });

  it('restarts the healthy interval after a failed memory sample and stops when asked', async () => {
    const read = vi.spyOn(memory, 'readSmallPeerMemory').mockResolvedValue(null);
    fs.mkdirSync(path.join(dir, 'state', 'local-verify'), { recursive: true });
    const service = Object.assign(Object.create(LocalVerifyService.prototype), { cfg: { stateDir: dir }, stopped: false });
    service.beginTrialRecovery({ floorBytes: 1, recoveryMs: 60_000 }, false);
    await settle();
    service.trialHealthySince = 1;
    read.mockRejectedValueOnce(new Error('sample unavailable'));
    vi.advanceTimersByTime(1000); await settle();
    expect(service.trialHealthySince).toBeNull();
    vi.advanceTimersByTime(1000); await settle();
    expect(read).toHaveBeenCalledTimes(3);
    service.stopped = true;
    vi.advanceTimersByTime(1000); await settle();
    expect(read).toHaveBeenCalledTimes(3);
  });
});
