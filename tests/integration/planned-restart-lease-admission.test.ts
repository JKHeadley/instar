import { readFileSync } from 'node:fs';
import { markRestartAdmissionTimeout, retireTimedOutRestartRequest } from '../../src/core/plannedRestartAdmissionTimeout.js';
import { requestSelfHealRestart } from '../../src/feedback-factory/drain/FeedbackFactoryDefaultsSelfHeal.js';
import { publishRestartRequestFile } from '../../src/core/restartRequestFile.js';
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { ForegroundRestartWatcher } from '../../src/core/ForegroundRestartWatcher.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { readPlannedRestartVerifyState } from '../../src/core/PlannedRestartVerifyGuard.js';
import { ServerSupervisor } from '../../src/lifeline/ServerSupervisor.js';

it('retains a planned request until its exact current lease window is admitted', async () => {
  const stateDir = mkdtempSync(join(tmpdir(), 'restart-lease-admission-'));
  const flag = join(stateDir, 'state', 'restart-requested.json');
  const earlier = new Date(Date.now() - 1000).toISOString();
  const later = new Date().toISOString();
  const latest = new Date(Date.parse(later) + 1).toISOString();
  let confirmed = '';
  const checkAdmission = vi.fn(({ requestedAt }) => requestedAt === confirmed ? 'ready' as const : 'wait' as const);
  const supervisor = new ServerSupervisor({
    projectDir: stateDir, stateDir, projectName: 'fixture', port: 59998, plannedLeaseAdmission: checkAdmission,
  });
  const foregroundShutdown = vi.fn();
  const watcher = new ForegroundRestartWatcher({
    stateDir, plannedLeaseAdmission: checkAdmission, exitOnRestart: false,
    onRestartDetected: foregroundShutdown,
  });
  const checkWatcher = () => (watcher as unknown as { check(): Promise<void> }).check();
  const restart = vi.spyOn(supervisor, 'performGracefulRestart').mockResolvedValue(true);
  const check = () => (supervisor as unknown as { checkRestartRequest(): Promise<void> }).checkRestartRequest();
  const write = (requestedAt: string, requestedBy = 'fixture-supervisor') =>
    publishRestartRequestFile(flag, JSON.stringify({ requestedAt, requestedBy, plannedRestart: true }));
  const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
  try {
    mkdirSync(join(stateDir, 'state'));
    write(earlier);
    await check();
    await checkWatcher();
    expect(foregroundShutdown).not.toHaveBeenCalled();
    expect(existsSync(flag)).toBe(true);
    expect(restart).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    checkAdmission.mockImplementation(() => { throw new Error('fixture admission failure'); });
    try {
      await check();
      await check();
      await checkWatcher();
      await checkWatcher();
      expect(warn.mock.calls.filter(([message]) => String(message).includes('Could not check planned restart admission'))).toHaveLength(2);
      expect(existsSync(flag)).toBe(true);
      expect(restart).not.toHaveBeenCalled();
      expect(foregroundShutdown).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      checkAdmission.mockImplementation(({ requestedAt }) => requestedAt === confirmed ? 'ready' : 'wait');
    }
    confirmed = earlier;
    write(later);
    await check();
    expect(existsSync(flag)).toBe(true);
    expect(restart).not.toHaveBeenCalled();
    confirmed = later;
    let settle!: (value: 'ready') => void;
    checkAdmission.mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }) as never);
    const inFlight = check();
    expect(write(latest)).toBe(true);
    settle('ready');
    await inFlight;
    expect(restart).not.toHaveBeenCalled();
    expect(existsSync(flag)).toBe(true);
    confirmed = latest;
    await check();
    expect(restart).toHaveBeenCalledOnce();
    expect(existsSync(flag)).toBe(false);

    checkAdmission.mockClear();
    write(later, 'role-change');
    await check();
    expect(checkAdmission).not.toHaveBeenCalled();
    expect(restart).toHaveBeenCalledTimes(2);


    const expired = new Date(Date.now() - 16 * 60_000).toISOString();
    const clock = vi.spyOn(Date, 'now');
    const now = Date.now();
    try {
      // Pin the clock before the first deferral is stamped, so the jump below is exactly
      // 15 min + 1 s past that stamp however long write + check take on a loaded host.
      clock.mockReturnValue(now);
      write(expired);
      await check();
      expect(readPlannedRestartVerifyState(stateDir).pending).toBe(true);
      clock.mockReturnValue(now + 15 * 60_000 + 1_000);
      await check();
    } finally {
      clock.mockRestore();
    }
    expect(existsSync(flag)).toBe(true);
    expect(readPlannedRestartVerifyState(stateDir).pending).toBe(false);
    await checkWatcher();
    await checkWatcher();
    expect(report).toHaveBeenCalledOnce();
    expect(existsSync(flag)).toBe(false);
    expect(readdirSync(join(stateDir, 'state')).some(name => name.startsWith('restart-requested.json.admission-'))).toBe(false);
    expect(foregroundShutdown).not.toHaveBeenCalled();
    confirmed = later;
    write(later);
    await checkWatcher();
    expect(foregroundShutdown).toHaveBeenCalledOnce();
    expect(existsSync(flag)).toBe(false);
    expect(restart).toHaveBeenCalledTimes(2);
  } finally {
    report.mockRestore();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'planned-restart-lease-admission:cleanup' });
  }
});

it('clears obsolete admission markers when self-heal replaces a retired request', () => {
  const stateDir = mkdtempSync(join(tmpdir(), 'restart-lease-retirement-'));
  const state = join(stateDir, 'state');
  const flag = join(state, 'restart-requested.json');
  try {
    mkdirSync(state);
    const now = Date.now();
    const stale = JSON.stringify({ requestedAt: new Date(now - 60 * 60_000).toISOString(), requestId: 'old' });
    publishRestartRequestFile(flag, stale);
    expect(requestSelfHealRestart(stateDir, 'repair')).toBe(false);
    expect(markRestartAdmissionTimeout(flag, stale, now - 15 * 60_000)).toBe(false);
    expect(markRestartAdmissionTimeout(flag, stale, now)).toBe(true);
    expect(requestSelfHealRestart(stateDir, 'repair')).toBe(true);
    retireTimedOutRestartRequest(flag, stale);
    expect(JSON.parse(readFileSync(flag, 'utf8')).requestId).toBe('repair');
    expect(readdirSync(state).some(name => name.startsWith('restart-requested.json.admission-'))).toBe(false);
  } finally {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'restart-lease-retirement:cleanup' });
  }
});
