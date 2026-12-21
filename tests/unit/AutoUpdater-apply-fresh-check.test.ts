/**
 * POST /updates/apply after a publish.
 *
 * applyPendingUpdate acted only on pendingUpdate, which only tick() sets on its polling schedule. Between a publish
 * and the next tick it logged "No pending update to apply" and the route answered a bare 200: it looked like success
 * and installed nothing. Now an apply with nothing pending checks once itself, and an apply that installs nothing says
 * why in getStatus().lastApplyOutcome.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import type { UpdateChecker } from '../../src/core/UpdateChecker.js';
import type { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function checker(info: { currentVersion: string; latestVersion: string; updateAvailable: boolean } | Error, shadowVersion = '1.3.2215'): UpdateChecker {
  return {
    check: info instanceof Error ? vi.fn().mockRejectedValue(info) : vi.fn().mockResolvedValue({ ...info, checkedAt: new Date().toISOString() }),
    applyUpdate: vi.fn().mockResolvedValue({
      success: true, previousVersion: '1.3.2215', newVersion: '1.3.2216', message: 'Updated', restartNeeded: false, healthCheck: 'skipped',
    }),
    getInstalledVersion: vi.fn().mockReturnValue('1.3.2215'),
    getShadowInstalledVersion: vi.fn().mockReturnValue(shadowVersion),
    getLastCheck: vi.fn().mockReturnValue(null),
    rollback: vi.fn(),
    canRollback: vi.fn().mockReturnValue(false),
    getRollbackInfo: vi.fn().mockReturnValue(null),
    fetchChangelog: vi.fn().mockResolvedValue(undefined),
  } as unknown as UpdateChecker;
}

function state(): StateManager {
  return {
    get: vi.fn().mockReturnValue(0), set: vi.fn(), getSession: vi.fn().mockReturnValue(null),
    saveSession: vi.fn(), listSessions: vi.fn().mockReturnValue([]), deleteSession: vi.fn(),
  } as unknown as StateManager;
}

describe('AutoUpdater: an apply with nothing pending checks once and says what it did', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-updater-fresh-check-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/AutoUpdater-apply-fresh-check.test.ts' });
  });

  it('a release published since the last tick is found and installed by the apply itself', async () => {
    const c = checker({ currentVersion: '1.3.2215', latestVersion: '1.3.2216', updateAvailable: true });
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    expect(updater.getStatus().pendingUpdate).toBeNull();
    // A successful apply pauses two seconds before its silent restart; advance through it.
    await Promise.all([updater.applyPendingUpdate({ bypassWindow: true }), vi.advanceTimersByTimeAsync(2_000)]);
    expect(c.check).toHaveBeenCalledTimes(1);
    expect(c.applyUpdate).toHaveBeenCalledTimes(1);
    const outcome = updater.getStatus().lastApplyOutcome;
    expect(outcome).toMatchObject({ applied: true, reason: 'started', version: '1.3.2216' });
  });

  it('when the running build is the latest, nothing is installed and the answer says up-to-date', async () => {
    const c = checker({ currentVersion: '1.3.2216', latestVersion: '1.3.2216', updateAvailable: false });
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(c.applyUpdate).not.toHaveBeenCalled();
    expect(updater.getStatus().lastApplyOutcome).toMatchObject({ applied: false, reason: 'up-to-date', version: '1.3.2216' });
    expect(updater.getStatus().lastCheck).not.toBeNull();
  });

  it('when the latest is already installed and waits for a restart, it is not downloaded again', async () => {
    fs.writeFileSync(path.join(tmpDir, 'state', 'auto-updater.json'), JSON.stringify({ lastAppliedVersion: '1.3.2216', pendingUpdate: null }));
    // The shadow install on disk holds the applied version: a real wait for a restart, not a strand.
    const c = checker({ currentVersion: '1.3.2215', latestVersion: '1.3.2216', updateAvailable: true }, '1.3.2216');
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(c.applyUpdate).not.toHaveBeenCalled();
    expect(updater.getStatus().pendingUpdate).toBeNull();
    expect(updater.getStatus().lastApplyOutcome).toMatchObject({ applied: false, reason: 'already-installed-awaiting-restart', version: '1.3.2216' });
  });

  it('a STRAND (recorded as applied, but the shadow install holds an older version) is re-applied, as its notice promises', async () => {
    fs.writeFileSync(path.join(tmpDir, 'state', 'auto-updater.json'), JSON.stringify({ lastAppliedVersion: '1.3.2216', pendingUpdate: null }));
    const c = checker({ currentVersion: '1.3.2215', latestVersion: '1.3.2216', updateAvailable: true }, '1.3.2215');
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    await Promise.all([updater.applyPendingUpdate({ bypassWindow: true }), vi.advanceTimersByTimeAsync(2_000)]);
    expect(c.applyUpdate).toHaveBeenCalledTimes(1);
    expect(updater.getStatus().lastApplyOutcome).toMatchObject({ applied: true, reason: 'started', version: '1.3.2216' });
  });

  it('an install that starts while the check is in flight is not run a second time', async () => {
    const c = checker({ currentVersion: '1.3.2215', latestVersion: '1.3.2216', updateAvailable: true });
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    // The timed apply sets isApplying while this call awaits the registry.
    (c.check as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      (updater as unknown as { isApplying: boolean }).isApplying = true;
      return { currentVersion: '1.3.2215', latestVersion: '1.3.2216', updateAvailable: true, checkedAt: new Date().toISOString() };
    });
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(c.applyUpdate).not.toHaveBeenCalled();
    expect(updater.getStatus().pendingUpdate).toBeNull();
  });

  it('a failed check installs nothing and reports check-failed instead of throwing', async () => {
    const c = checker(new Error('registry unreachable'));
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    await expect(updater.applyPendingUpdate({ bypassWindow: true })).resolves.toBeUndefined();
    expect(c.applyUpdate).not.toHaveBeenCalled();
    expect(updater.getStatus().lastApplyOutcome).toMatchObject({ applied: false, reason: 'check-failed', detail: 'registry unreachable' });
  });

  it('an update tick already found is applied without a second check', async () => {
    const c = checker({ currentVersion: '1.3.2215', latestVersion: '1.3.2216', updateAvailable: true });
    fs.writeFileSync(path.join(tmpDir, 'state', 'auto-updater.json'), JSON.stringify({ pendingUpdate: '1.3.2216', pendingUpdateDetectedAt: '2026-12-15T22:14:00.000Z' }));
    const updater = new AutoUpdater(c, state(), tmpDir, { autoApply: false });
    await Promise.all([updater.applyPendingUpdate({ bypassWindow: true }), vi.advanceTimersByTimeAsync(2_000)]);
    expect(c.check).not.toHaveBeenCalled();
    expect(c.applyUpdate).toHaveBeenCalledTimes(1);
  });
});
