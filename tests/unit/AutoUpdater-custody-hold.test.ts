/**
 * A custody hold on the previous install (docs/specs/rollback-keeps-previous.md) is a deliberate
 * refusal, not a failed update: the user hears about it once per hold, not on every cycle.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import type { UpdateChecker } from '../../src/core/UpdateChecker.js';
import type { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const held = {
  success: false,
  previousVersion: '1.3.1386',
  newVersion: '1.3.1386',
  message: 'Update refused: the previous install is under custody (owner: stewardship). It stays in place until its custody owner removes the custody record beside it.',
  restartNeeded: false,
  healthCheck: 'skipped',
  refused: 'custody',
};

function checker(applyUpdate: ReturnType<typeof vi.fn>): UpdateChecker {
  return {
    check: vi.fn(),
    applyUpdate,
    getInstalledVersion: vi.fn().mockReturnValue('1.3.1386'),
    getShadowInstalledVersion: vi.fn().mockReturnValue('1.3.1386'),
    getLastCheck: vi.fn().mockReturnValue(null),
    rollback: vi.fn(),
    canRollback: vi.fn().mockReturnValue(false),
    getRollbackInfo: vi.fn().mockReturnValue(null),
    fetchChangelog: vi.fn().mockResolvedValue(undefined),
  } as unknown as UpdateChecker;
}

const state = () => ({
  get: vi.fn().mockReturnValue(0), set: vi.fn(), getSession: vi.fn().mockReturnValue(null),
  saveSession: vi.fn(), listSessions: vi.fn().mockReturnValue([]), deleteSession: vi.fn(),
} as unknown as StateManager);

describe('AutoUpdater custody hold', () => {
  let tmpDir: string;
  let stateFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-updater-custody-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    stateFile = path.join(tmpDir, 'state', 'auto-updater.json');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/AutoUpdater-custody-hold.test.ts' });
  });

  it('announces a custody hold once, not on every cycle, and never as a failed update', async () => {
    fs.writeFileSync(stateFile, JSON.stringify({ pendingUpdate: '1.3.1387' }));
    const updater = new AutoUpdater(checker(vi.fn().mockResolvedValue(held)), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify = vi.spyOn(updater as unknown as { notify(m: string): Promise<void> }, 'notify').mockResolvedValue(undefined);

    await updater.applyPendingUpdate({ bypassWindow: true });
    await updater.applyPendingUpdate({ bypassWindow: true });
    await updater.applyPendingUpdate({ bypassWindow: true });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).toContain('holding updates on this machine');
    expect(notify.mock.calls[0][0]).not.toContain("didn't work out");
  });

  it('the announced hold survives a restart: a new process on the same state does not announce it again', async () => {
    fs.writeFileSync(stateFile, JSON.stringify({ pendingUpdate: '1.3.1387' }));
    const first = new AutoUpdater(checker(vi.fn().mockResolvedValue(held)), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notifyFirst = vi.spyOn(first as unknown as { notify(m: string): Promise<void> }, 'notify').mockResolvedValue(undefined);
    await first.applyPendingUpdate({ bypassWindow: true });
    expect(notifyFirst).toHaveBeenCalledTimes(1);

    const second = new AutoUpdater(checker(vi.fn().mockResolvedValue(held)), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notifySecond = vi.spyOn(second as unknown as { notify(m: string): Promise<void> }, 'notify').mockResolvedValue(undefined);
    await second.applyPendingUpdate({ bypassWindow: true });
    expect(notifySecond).not.toHaveBeenCalled();
  });

  it('an exact-version install under custody reports custody-hold, not install-failed', async () => {
    const installExactVersion = vi.fn().mockResolvedValue(held);
    const updater = new AutoUpdater({ ...checker(vi.fn()), installExactVersion } as unknown as UpdateChecker, state(), tmpDir, { autoApply: true, autoRestart: false });
    const r = await updater.applyExactVersion('1.3.1387', { reason: 'line-steward' } as never);
    expect(r).toMatchObject({ ok: false, reason: 'custody-hold' });
  });

  it('an ordinary failure after a hold is still announced as a failure', async () => {
    fs.writeFileSync(stateFile, JSON.stringify({ pendingUpdate: '1.3.1387' }));
    const apply = vi.fn()
      .mockResolvedValueOnce(held)
      .mockResolvedValueOnce({ ...held, refused: undefined, message: 'Update failed after 3 attempts: registry down' });
    const updater = new AutoUpdater(checker(apply), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify = vi.spyOn(updater as unknown as { notify(m: string): Promise<void> }, 'notify').mockResolvedValue(undefined);

    await updater.applyPendingUpdate({ bypassWindow: true });
    await updater.applyPendingUpdate({ bypassWindow: true });

    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify.mock.calls[1][0]).toContain("didn't work out");
  });
});
