import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { StateManager } from '../../src/core/StateManager.js';
import { MIN_FREE_BYTES } from '../../src/commands/install.js';

vi.mock('../../src/core/GlobalInstallCleanup.js', () => ({
  cleanupGlobalInstalls: () => ({ found: [], removed: [], failed: [] }),
}));

describe('room for an update', () => {
  let stateDir: string;
  let room: number;
  const freeBytes = vi.fn((_dir: string) => room);
  let checker: UpdateChecker;
  let updater: AutoUpdater;
  const npm = vi.fn(async (args: string[]) => {
    if (args[0] === 'install') {
      const pkg = path.join(args[args.indexOf('--prefix') + 1], 'node_modules', 'instar');
      fs.mkdirSync(pkg, { recursive: true });
      fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ version: '2.0.1' }));
    }
    return '';
  });
  const notify = vi.fn(async () => {});
  const tick = () => (updater as unknown as { tick(): Promise<void> }).tick();

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'update-space-'));
    fs.mkdirSync(path.join(stateDir, 'state'));
    room = MIN_FREE_BYTES - 1;
    const options = { stateDir, freeBytes };
    checker = new UpdateChecker(options);
    vi.spyOn(checker, 'getInstalledVersion').mockReturnValue('2.0.0');
    vi.spyOn(checker, 'check').mockResolvedValue({
      currentVersion: '2.0.0', latestVersion: '2.0.1', updateAvailable: true, checkedAt: new Date().toISOString(),
    });
    // Keep candidate creation, validation and promotion real. Stub processes and cache maintenance.
    Object.assign(checker, {
      npmExec: npm, execAsync: async () => '2.0.1', stripCandidateXattrs: async () => {},
      dropOldCachedReleases: async () => {},
    });
    updater = new AutoUpdater(checker, {} as StateManager, stateDir, { autoApply: true, applyDelayMinutes: 0 });
    Object.assign(updater, { notify, gatedRestart: async () => {} });
  });

  afterEach(() => {
    updater.stop();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/update-disk-space.test.ts' });
  });

  it('does not start npm or create a candidate one byte below the install minimum', async () => {
    const mkdir = vi.spyOn(fs, 'mkdirSync');
    const result = await checker.applyUpdate();
    expect(npm).not.toHaveBeenCalled();
    expect(freeBytes).toHaveBeenCalledWith(stateDir);
    expect(mkdir.mock.calls.some(([dir]) => String(dir).includes('shadow-install.pending-'))).toBe(false);
    expect(fs.readdirSync(stateDir).some(name => name.startsWith('shadow-install.pending-'))).toBe(false);
    expect(result).toMatchObject({
      success: false, previousVersion: '2.0.0', newVersion: '2.0.0', restartNeeded: false,
      message: expect.stringMatching(/1[.]49 GB free.*1[.]5 GB/),
    });
  });

  it('puts an interrupted promotion back before it waits for room', async () => {
    const pkg = path.join(stateDir, 'shadow-install.previous', 'node_modules', 'instar');
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ version: '2.0.0' }));
    expect((await checker.applyUpdate()).success).toBe(false);
    expect(npm).not.toHaveBeenCalled();
    expect(checker.getShadowInstalledVersion()).toBe('2.0.0');
  });

  it('waits quietly across repeated checks and installs on the first check with room', async () => {
    await tick();
    await tick();
    expect(updater.getStatus()).toMatchObject({
      consecutiveFailedApplies: 0, pendingUpdate: '2.0.1', lastAppliedVersion: null,
      lastError: expect.stringContaining('GB free'), updateActivationPendingSince: null,
    });
    expect(notify).not.toHaveBeenCalled();
    expect(npm).not.toHaveBeenCalled();
    room = MIN_FREE_BYTES;
    await tick();
    expect(checker.getShadowInstalledVersion()).toBe('2.0.1');
    expect(updater.getStatus()).toMatchObject({ lastError: null, pendingUpdate: null, lastAppliedVersion: '2.0.1' });
  });

  it('does not announce a disk refusal as a broken release', async () => {
    vi.spyOn(checker, 'applyUpdate').mockResolvedValue({
      success: false, previousVersion: '2.0.0', newVersion: '2.0.0', restartNeeded: false,
      message: 'There is too little space.', refusal: { code: 'low-disk-space', httpStatus: 409 },
    });
    await tick();
    expect(notify).not.toHaveBeenCalled();
    expect(updater.getStatus()).toMatchObject({ lastError: 'There is too little space.', consecutiveFailedApplies: 0 });
  });

  it('returns a temporary hold for an exact release without charging an install failure', async () => {
    room = 0;
    expect(await updater.applyExactVersion('2.0.1', { reason: 'updates-apply' })).toMatchObject({
      ok: false, reason: 'low-disk-space', detail: expect.stringContaining('GB free'),
    });
    expect(updater.getStatus().consecutiveFailedApplies).toBe(0);
    expect(npm).not.toHaveBeenCalled();
  });

  it('accepts exactly the minimum used for a first install', async () => {
    room = MIN_FREE_BYTES;
    expect((await checker.applyUpdate()).success).toBe(true);
    expect(npm).toHaveBeenCalled();
  });

  it('still installs when the volume cannot report free space', async () => {
    freeBytes.mockImplementationOnce(() => { throw new Error('unavailable'); });
    expect((await checker.applyUpdate()).success).toBe(true);
    expect(npm).toHaveBeenCalled();
  });
});
