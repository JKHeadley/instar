/**
 * #4163 part B: a machine whose updates keep failing raises one attention item at the
 * third failure in a row, instead of retrying quietly forever.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import type { UpdateChecker } from '../../src/core/UpdateChecker.js';
import type { StateManager } from '../../src/core/StateManager.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const failed = { success: false, previousVersion: '1.3.1386', newVersion: '1.3.1386', message: 'Candidate update validation or native rebuild failed: npm exited 1', restartNeeded: false, healthCheck: 'skipped' };
const custody = { ...failed, message: 'Update refused: custody', refused: 'custody' };
const ok = { success: true, previousVersion: '1.3.1386', newVersion: '1.3.1387', message: 'ok', restartNeeded: true, healthCheck: 'skipped' };

function checker(applyUpdate: ReturnType<typeof vi.fn>, installExactVersion = vi.fn().mockResolvedValue(failed)): UpdateChecker {
  return {
    check: vi.fn(), applyUpdate, installExactVersion,
    getInstalledVersion: vi.fn().mockReturnValue('1.3.1386'),
    getShadowInstalledVersion: vi.fn().mockReturnValue('1.3.1386'),
    getLastCheck: vi.fn().mockReturnValue(null), rollback: vi.fn(),
    canRollback: vi.fn().mockReturnValue(false), getRollbackInfo: vi.fn().mockReturnValue(null),
    fetchChangelog: vi.fn().mockResolvedValue(undefined),
  } as unknown as UpdateChecker;
}
const state = () => ({
  get: vi.fn().mockReturnValue(0), set: vi.fn(), getSession: vi.fn().mockReturnValue(null),
  saveSession: vi.fn(), listSessions: vi.fn().mockReturnValue([]), deleteSession: vi.fn(),
} as unknown as StateManager);
const telegram = () => ({ createAttentionItem: vi.fn().mockResolvedValue({}) });

describe('AutoUpdater repeated failed installs', () => {
  let tmpDir: string;
  let stateFile: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-updater-repeat-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    stateFile = path.join(tmpDir, 'state', 'auto-updater.json');
    fs.writeFileSync(stateFile, JSON.stringify({ pendingUpdate: '1.3.1387' }));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/AutoUpdater-repeated-failure.test.ts' });
  });
  const make = (c: UpdateChecker, tg: ReturnType<typeof telegram>) => {
    const u = new AutoUpdater(c, state(), tmpDir, { autoApply: true, autoRestart: false }, tg as unknown as TelegramAdapter);
    vi.spyOn(u as unknown as { notify(m: string): Promise<void> }, 'notify').mockResolvedValue(undefined);
    vi.spyOn(u as unknown as { gatedRestart(): Promise<void> }, 'gatedRestart').mockResolvedValue(undefined);
    return u;
  };

  it('raises exactly one HIGH attention item at the third failure in a row, not before or after', async () => {
    const tg = telegram();
    const u = make(checker(vi.fn().mockResolvedValue(failed)), tg);
    await u.applyPendingUpdate({ bypassWindow: true });
    await u.applyPendingUpdate({ bypassWindow: true });
    expect(tg.createAttentionItem).not.toHaveBeenCalled();
    await u.applyPendingUpdate({ bypassWindow: true });
    expect(tg.createAttentionItem).toHaveBeenCalledTimes(1);
    expect(tg.createAttentionItem.mock.calls[0][0]).toMatchObject({ priority: 'HIGH', title: 'Updates keep failing on this machine', sourceContext: 'auto-updater' });
    expect(tg.createAttentionItem.mock.calls[0][0].description).not.toContain('npm exited 1');
    expect(JSON.stringify(tg.createAttentionItem.mock.calls[0][0])).not.toContain('npm exited');
    expect(u.getStatus().lastError).toContain('npm exited 1');
    await u.applyPendingUpdate({ bypassWindow: true });
    expect(tg.createAttentionItem).toHaveBeenCalledTimes(1);
    expect(u.getStatus().consecutiveFailedApplies).toBe(4);
  });

  it('the count survives a restart', async () => {
    const first = make(checker(vi.fn().mockResolvedValue(failed)), telegram());
    await first.applyPendingUpdate({ bypassWindow: true });
    await first.applyPendingUpdate({ bypassWindow: true });
    const tg = telegram();
    const second = make(checker(vi.fn().mockResolvedValue(failed)), tg);
    expect(second.getStatus().consecutiveFailedApplies).toBe(2);
    await second.applyPendingUpdate({ bypassWindow: true });
    expect(tg.createAttentionItem).toHaveBeenCalledTimes(1);
  });

  it('a custody hold is not a failure, and a success resets the count', async () => {
    const tg = telegram();
    const exact = vi.fn().mockResolvedValueOnce(custody).mockResolvedValueOnce(custody).mockResolvedValueOnce(failed).mockResolvedValueOnce(ok);
    const u = make(checker(vi.fn().mockResolvedValue(failed), exact), tg);
    await u.applyPendingUpdate({ bypassWindow: true });
    expect((await u.applyExactVersion('1.3.1387', { reason: 'test' })).ok).toBe(false);
    expect((await u.applyExactVersion('1.3.1387', { reason: 'test' })).ok).toBe(false);
    expect(u.getStatus().consecutiveFailedApplies).toBe(1);
    expect((await u.applyExactVersion('1.3.1387', { reason: 'test' })).ok).toBe(false);
    expect(u.getStatus().consecutiveFailedApplies).toBe(2);
    expect((await u.applyExactVersion('1.3.1387', { reason: 'test' })).ok).toBe(true);
    expect(u.getStatus().consecutiveFailedApplies).toBe(0);
    expect(tg.createAttentionItem).not.toHaveBeenCalled();
  });

  it('a successful scheduled update resets the count', async () => {
    const tg = telegram();
    const apply = vi.fn().mockResolvedValueOnce(failed).mockResolvedValueOnce(failed).mockResolvedValueOnce(ok).mockResolvedValue(failed);
    const u = make(checker(apply), tg);
    await u.applyPendingUpdate({ bypassWindow: true });
    await u.applyPendingUpdate({ bypassWindow: true });
    expect(u.getStatus().consecutiveFailedApplies).toBe(2);
    await u.applyPendingUpdate({ bypassWindow: true });
    expect(u.getStatus().consecutiveFailedApplies).toBe(0);
    fs.writeFileSync(stateFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(stateFile, 'utf-8')), pendingUpdate: '1.3.1388' }));
    const again = make(checker(vi.fn().mockResolvedValue(failed)), tg);
    await again.applyPendingUpdate({ bypassWindow: true });
    expect(again.getStatus().consecutiveFailedApplies).toBe(1);
    expect(tg.createAttentionItem).not.toHaveBeenCalled();
  });

  it('without Telegram the count still runs and nothing throws', async () => {
    const u = new AutoUpdater(checker(vi.fn().mockResolvedValue(failed)), state(), tmpDir, { autoApply: true, autoRestart: false });
    vi.spyOn(u as unknown as { notify(m: string): Promise<void> }, 'notify').mockResolvedValue(undefined);
    for (let i = 0; i < 3; i++) await u.applyPendingUpdate({ bypassWindow: true });
    expect(u.getStatus().consecutiveFailedApplies).toBe(3);
  });
});
