/**
 * The Line Steward's restart seams on AutoUpdater (spec docs/specs/test-machine-version-self-heal.md B2/B4):
 * a steward-tagged restart keeps holds and the cascade dampener, bypasses the same-version cooldown and the
 * restart window, carries its flag through a durable deferral and its retry, and runs the restart-committed
 * listener immediately before the restart request is published (the fence lift happens inside that step).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import type { RestartHold } from '../../src/core/UpdateGate.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import type { UpdateChecker } from '../../src/core/UpdateChecker.js';
import type { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const checker = () => ({
  getInstalledVersion: vi.fn().mockReturnValue('1.3.2133'),
  check: vi.fn(), applyUpdate: vi.fn(), getLastCheck: vi.fn().mockReturnValue(null),
} as unknown as UpdateChecker);
const state = () => ({ get: vi.fn().mockReturnValue(997), set: vi.fn() } as unknown as StateManager);

describe('AutoUpdater steward restart', () => {
  let tmpDir: string;
  const restartFile = () => path.join(tmpDir, 'state', 'restart-requested.json');

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-updater-steward-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(console, 'log');
  });
  afterEach(() => {
    ProcessIntegrity.reset();
    vi.useRealTimers();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/AutoUpdater-steward-restart.test.ts' });
  });

  function updater(holds: () => RestartHold[] = () => [], extra: Record<string, unknown> = {}) {
    const u = new AutoUpdater(checker(), state(), tmpDir, { preRestartDelaySecs: 0, ...extra });
    u.setSessionDeps({ listRunningSessions: () => [] });
    u.setRestartHold('local-verify', holds);
    return u;
  }
  const gated = (u: AutoUpdater, v: string, bypassWindow = false, bypassHolds = false, steward = false) =>
    (u as unknown as { gatedRestart(v: string, w?: boolean, h?: boolean, s?: boolean): Promise<void> }).gatedRestart(v, bypassWindow, bypassHolds, steward);
  // A restart that goes ahead pauses 2 s before it commits. These timers are fake but follow the
  // real clock (shouldAdvanceTime), so a test awaiting that call directly sat out the 2 s for real
  // (about 8 s for the file). Move the fake clock past the pause instead; 3 s, as elsewhere here.
  const restarted = async <T,>(pending: Promise<T>): Promise<T> => {
    await vi.advanceTimersByTimeAsync(3_000);
    return pending;
  };

  it('the same-version cooldown stops an ordinary re-request but not a steward one', async () => {
    const u = updater();
    await restarted(gated(u, '1.3.2140'));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fs.existsSync(restartFile())).toBe(true);
    SafeFsExecutor.safeUnlinkSync(restartFile(), { operation: 'test' });
    // Ordinary: the same version inside the 30-minute cooldown is dropped.
    await gated(u, '1.3.2140');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fs.existsSync(restartFile())).toBe(false);
    // Steward: the re-request after the lift goes through.
    const r = await restarted(u.requestStewardRestart('1.3.2140', { reason: 'line-steward', episodeId: 'ep-1' }));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(r).toEqual({ requested: true, deferred: false });
    expect(fs.existsSync(restartFile())).toBe(true);
    expect(JSON.parse(fs.readFileSync(restartFile(), 'utf8')).plannedRestart).toBe(true);
    u.stop();
  });

  it('holds still hold a steward restart; the durable deferral carries the steward flag and the retry keeps it', async () => {
    let holds: RestartHold[] = [{ name: 'local-verify:pr-7', until: Date.now() + 40 * 60_000, reason: 'verify running' }];
    const u = updater(() => holds);
    // An earlier ordinary request for the same version puts the cooldown in place.
    (u as unknown as { lastRestartRequestedVersion: string; lastRestartRequestedAt: string }).lastRestartRequestedVersion = '1.3.2133';
    (u as unknown as { lastRestartRequestedVersion: string; lastRestartRequestedAt: string }).lastRestartRequestedAt = new Date(Date.now() - 60_000).toISOString(); // one minute ago: inside the 30-minute cooldown
    const r = await u.requestStewardRestart('1.3.2133', { reason: 'line-steward', episodeId: 'ep-2' });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(r).toEqual({ requested: false, deferred: true });
    expect(fs.existsSync(restartFile())).toBe(false);
    const persisted = JSON.parse(fs.readFileSync(path.join(tmpDir, 'state', 'auto-updater.json'), 'utf8'));
    expect(persisted.restartDeferral).toMatchObject({ active: true, targetVersion: '1.3.2133', stewardRestart: true, currentBlockers: ['local-verify:pr-7'] });
    // The hold ends; the retry re-enters with the steward flag, so the cooldown does not swallow it.
    holds = [];
    await vi.advanceTimersByTimeAsync(5 * 60_000 + 5_000);
    expect(fs.existsSync(restartFile())).toBe(true);
    u.stop();
  });

  it('an active session defers a steward restart too, and that deferral keeps the steward flag', async () => {
    const u = updater();
    u.setSessionDeps({ listRunningSessions: () => [{ name: 'topic-1', tmuxSession: 'instar-topic-1' }] } as never);
    const r = await u.requestStewardRestart('1.3.2140', { reason: 'line-steward', episodeId: 'ep-5' });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(r).toEqual({ requested: false, deferred: true });
    const persisted = JSON.parse(fs.readFileSync(path.join(tmpDir, 'state', 'auto-updater.json'), 'utf8'));
    expect(persisted.restartDeferral).toMatchObject({ active: true, targetVersion: '1.3.2140', stewardRestart: true });
    expect(fs.existsSync(restartFile())).toBe(false);
    u.stop();
  });

  it('the restart-committed listener runs before the request is written; a throwing listener never stops the restart', async () => {
    const u = updater();
    const order: string[] = [];
    u.setRestartCommittedListener((v) => { order.push(`listener:${v}:file=${fs.existsSync(restartFile())}`); throw new Error('lift bookkeeping failed'); });
    const warn = vi.spyOn(console, 'warn');
    const r = await restarted(u.requestStewardRestart('1.3.2140', { reason: 'line-steward', episodeId: 'ep-3' }));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(r.requested).toBe(true);
    expect(order).toEqual(['listener:1.3.2140:file=false']);
    expect(fs.existsSync(restartFile())).toBe(true);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('restart-committed listener failed (restart proceeds)'))).toBe(true);
    u.stop();
  });

  it('applyExactVersion with stewardRestart passes the steward flag (window not bypassed by the manual rule, cooldown skipped)', async () => {
    const u = updater();
    (u as unknown as { lastRestartRequestedVersion: string; lastRestartRequestedAt: string }).lastRestartRequestedVersion = '1.3.2140';
    (u as unknown as { lastRestartRequestedVersion: string; lastRestartRequestedAt: string }).lastRestartRequestedAt = new Date(Date.now() - 60_000).toISOString(); // one minute ago: inside the 30-minute cooldown
    const uc = (u as unknown as { updateChecker: { installExactVersion?: unknown } }).updateChecker;
    uc.installExactVersion = vi.fn().mockResolvedValue({ success: true, previousVersion: '1.3.2133', newVersion: '1.3.2140', message: 'installed' });
    const r = await restarted(u.applyExactVersion('1.3.2140', { reason: 'line-steward', episodeId: 'ep-4', stewardRestart: true }));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(r.ok).toBe(true);
    expect((r as { restartRequested?: boolean }).restartRequested).toBe(true);
    expect(fs.existsSync(restartFile())).toBe(true);
    u.stop();
  });
});
