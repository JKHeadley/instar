/**
 * Threadline machine-local pairing policy (item 6): a release the restricted host refuses because
 * it lacks the policy capability is a deliberate, final refusal for that release. The user hears
 * about it once, the release is not downloaded and rebuilt again every cycle while the host stays
 * restricted, and a newer release or an unrestricted host tries again. The apply call returns its
 * own refusal, so a call that found another apply running reports nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const restricted = { value: true, reads: 0, throws: false };
vi.mock('../../src/threadline/MachineLocalPairingPolicy.js', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/threadline/MachineLocalPairingPolicy.js')>();
  return {
    ...orig,
    isHostRestricted: () => {
      restricted.reads += 1;
      if (restricted.throws) throw new Error('policy state unreadable');
      return restricted.value;
    },
  };
});

const { AutoUpdater } = await import('../../src/core/AutoUpdater.js');
import type { UpdateChecker } from '../../src/core/UpdateChecker.js';
import type { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const REFUSAL = { code: 'machine-pairing-policy-refuses', httpStatus: 403 };
const refused = {
  success: false, previousVersion: '1.3.2400', newVersion: '1.3.2400',
  message: "Install refused: this machine's Threadline pairing policy is in force, and v1.3.2401 does not carry the machine-local pairing policy, so it would ignore that policy.",
  restartNeeded: false, healthCheck: 'skipped', refusal: REFUSAL,
};

function checker(applyUpdate: ReturnType<typeof vi.fn>): UpdateChecker {
  return {
    check: vi.fn(), applyUpdate,
    getInstalledVersion: vi.fn().mockReturnValue('1.3.2400'),
    getShadowInstalledVersion: vi.fn().mockReturnValue('1.3.2400'),
    getLastCheck: vi.fn().mockReturnValue(null),
    rollback: vi.fn(), canRollback: vi.fn().mockReturnValue(false), getRollbackInfo: vi.fn().mockReturnValue(null),
    fetchChangelog: vi.fn().mockResolvedValue(undefined),
  } as unknown as UpdateChecker;
}
const state = () => ({
  get: vi.fn().mockReturnValue(0), set: vi.fn(), getSession: vi.fn().mockReturnValue(null),
  saveSession: vi.fn(), listSessions: vi.fn().mockReturnValue([]), deleteSession: vi.fn(),
} as unknown as StateManager);
type Notifier = { notify(m: string): Promise<void> };

describe('AutoUpdater: a release the pairing policy refuses', () => {
  let tmpDir: string;
  let stateFile: string;

  beforeEach(() => {
    restricted.value = true;
    restricted.reads = 0;
    restricted.throws = false;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-updater-policy-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    stateFile = path.join(tmpDir, 'state', 'auto-updater.json');
    fs.writeFileSync(stateFile, JSON.stringify({ pendingUpdate: '1.3.2401' }));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/AutoUpdater-policy-refusal.test.ts' });
  });

  it('installs and announces it once while the host stays restricted, never as a failed update; each call returns the refusal', async () => {
    const apply = vi.fn().mockResolvedValue(refused);
    const updater = new AutoUpdater(checker(apply), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify = vi.spyOn(updater as unknown as Notifier, 'notify').mockResolvedValue(undefined);

    const results = [];
    for (let i = 0; i < 3; i++) results.push(await updater.applyPendingUpdate({ bypassWindow: true }));

    expect(apply).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).toContain("agent-network policy");
    expect(notify.mock.calls[0][0]).not.toContain("didn't work out");
    expect(notify.mock.calls[0][0]).not.toContain('try again next cycle');
    expect(results).toEqual([REFUSAL, REFUSAL, REFUSAL]);
  });

  it('the refusal record survives a restart: a new process does not download or announce the same release again', async () => {
    const first = new AutoUpdater(checker(vi.fn().mockResolvedValue(refused)), state(), tmpDir, { autoApply: true, autoRestart: false });
    vi.spyOn(first as unknown as Notifier, 'notify').mockResolvedValue(undefined);
    await first.applyPendingUpdate({ bypassWindow: true });

    const apply2 = vi.fn().mockResolvedValue(refused);
    const second = new AutoUpdater(checker(apply2), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify2 = vi.spyOn(second as unknown as Notifier, 'notify').mockResolvedValue(undefined);
    expect(await second.applyPendingUpdate({ bypassWindow: true })).toEqual(REFUSAL);
    expect(apply2).not.toHaveBeenCalled();
    expect(notify2).not.toHaveBeenCalled();
  });

  it('an unrestricted host tries the same release again', async () => {
    const apply = vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce({ ...refused, refusal: undefined, message: 'Update failed after 3 attempts: registry down' });
    const updater = new AutoUpdater(checker(apply), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify = vi.spyOn(updater as unknown as Notifier, 'notify').mockResolvedValue(undefined);
    await updater.applyPendingUpdate({ bypassWindow: true });
    restricted.value = false;
    expect(await updater.applyPendingUpdate({ bypassWindow: true })).toBeUndefined();
    expect(apply).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify.mock.calls[1][0]).toContain("didn't work out");
  });

  it('a newer release is tried, and refused once more is announced once more', async () => {
    const apply = vi.fn().mockResolvedValue(refused);
    const updater = new AutoUpdater(checker(apply), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify = vi.spyOn(updater as unknown as Notifier, 'notify').mockResolvedValue(undefined);
    await updater.applyPendingUpdate({ bypassWindow: true });
    (updater as unknown as { pendingUpdate: string }).pendingUpdate = '1.3.2402';
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(apply).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('a call that finds another apply running returns no refusal (it did nothing)', async () => {
    let release: (v: unknown) => void = () => {};
    const apply = vi.fn().mockReturnValue(new Promise((r) => { release = r; }));
    const updater = new AutoUpdater(checker(apply), state(), tmpDir, { autoApply: true, autoRestart: false });
    vi.spyOn(updater as unknown as Notifier, 'notify').mockResolvedValue(undefined);
    const running = updater.applyPendingUpdate({ bypassWindow: true });
    await Promise.resolve();
    expect(await updater.applyPendingUpdate({ bypassWindow: true })).toBeUndefined();
    release(refused);
    expect(await running).toEqual(REFUSAL);
  });

  // CMT-3136 / CMT-3137 follow-ups. Each guards against a repeated download or a repeated notice to the person.
  const saved = () => JSON.parse(fs.readFileSync(stateFile, 'utf-8'));
  const make = (apply: ReturnType<typeof vi.fn>) => {
    const updater = new AutoUpdater(checker(apply), state(), tmpDir, { autoApply: true, autoRestart: false });
    const notify = vi.spyOn(updater as unknown as Notifier, 'notify').mockResolvedValue(undefined);
    return { updater, notify };
  };
  const setPending = (u: unknown, v: string) => { (u as { pendingUpdate: string }).pendingUpdate = v; };

  it('records the release the install refused when the registry moved past the pending one, and names it in the notice', async () => {
    const apply = vi.fn().mockResolvedValue({ ...refused, refusedVersion: '1.3.2402' });
    const { updater, notify } = make(apply);
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(saved().policyRefusedVersion).toBe('1.3.2402');
    expect(notify.mock.calls[0][0]).toContain('v1.3.2402');
    // The next check makes 1.3.2402 the pending release: skipped, not installed or announced again.
    setPending(updater, '1.3.2402');
    expect(await updater.applyPendingUpdate({ bypassWindow: true })).toEqual(REFUSAL);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('reads the restriction only when the pending release is the refused one', async () => {
    const apply = vi.fn().mockResolvedValue({ ...refused, refusal: undefined, success: true, newVersion: '1.3.2401', restartNeeded: false });
    const { updater } = make(apply);
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(restricted.reads).toBe(0);
  });

  it('keeps the refusal reason in the status on later cycles, after a check cleared it', async () => {
    const { updater } = make(vi.fn().mockResolvedValue(refused));
    await updater.applyPendingUpdate({ bypassWindow: true });
    (updater as unknown as { lastError: string | null }).lastError = null; // what a later check does
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(updater.getStatus().lastError).toContain('pairing policy');
  });

  it('a successful update clears the record in memory and in the state file', async () => {
    const ok = { ...refused, refusal: undefined, success: true, newVersion: '1.3.2402', restartNeeded: false };
    const apply = vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce(ok);
    const { updater } = make(apply);
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(saved().policyRefusedVersion).toBe('1.3.2401');
    setPending(updater, '1.3.2402');
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect((updater as unknown as { policyRefusedVersion: string | null }).policyRefusedVersion).toBeNull();
    expect(saved().policyRefusedVersion).toBeNull();
  });

  it.each([
    ['an older state file with no record', JSON.stringify({ pendingUpdate: '1.3.2401' })],
    ['a non-string record', JSON.stringify({ pendingUpdate: '1.3.2401', policyRefusedVersion: 2401 })],
  ])('%s: the release is tried once and announced once', async (_label, body) => {
    fs.writeFileSync(stateFile, body);
    const apply = vi.fn().mockResolvedValue(refused);
    const { updater, notify } = make(apply);
    await updater.applyPendingUpdate({ bypassWindow: true });
    await updater.applyPendingUpdate({ bypassWindow: true });
    expect(apply).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('a corrupt state file does not stop the updater from starting', () => {
    fs.writeFileSync(stateFile, '{ not json');
    expect(() => make(vi.fn())).not.toThrow();
  });

  it('an unreadable policy state counts as restricted: the refused release is not installed again', async () => {
    const apply = vi.fn().mockResolvedValue(refused);
    const { updater, notify } = make(apply);
    await updater.applyPendingUpdate({ bypassWindow: true });
    restricted.throws = true;
    expect(await updater.applyPendingUpdate({ bypassWindow: true })).toEqual(REFUSAL);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('restricted, then unrestricted (a custody hold), then restricted again: the same release is never announced twice', async () => {
    const custody = { success: false, previousVersion: '1.3.2400', newVersion: '1.3.2400', message: 'custody hold', restartNeeded: false, healthCheck: 'skipped', refused: 'custody' };
    const apply = vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce(custody).mockResolvedValue(refused);
    const { updater, notify } = make(apply);
    await updater.applyPendingUpdate({ bypassWindow: true });
    restricted.value = false;
    await updater.applyPendingUpdate({ bypassWindow: true }); // custody hold: announced once as a hold
    restricted.value = true;
    expect(await updater.applyPendingUpdate({ bypassWindow: true })).toEqual(REFUSAL);
    expect(apply).toHaveBeenCalledTimes(2);
    const policyNotices = notify.mock.calls.filter(([m]) => String(m).includes('agent-network policy'));
    expect(policyNotices).toHaveLength(1);
  });
});
