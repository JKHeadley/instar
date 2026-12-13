/**
 * A pool roll installs a development artifact through AutoUpdater.applyExactVersion, so it takes the one
 * installer lock (harm: two installers at once leave a machine without a runnable install).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AutoUpdater } from '../../src/core/AutoUpdater.js';
import type { UpdateChecker } from '../../src/core/UpdateChecker.js';
import type { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const DEV = '1.3.1719-dev.1794096000.123456789abc';
const ARTIFACT = { path: '/tmp/instar-pool-roll-test/instar.tgz', sha512: 'f'.repeat(128) };
const failed = { success: false, previousVersion: '1.3.1719', newVersion: '1.3.1719', message: 'validate failed', restartNeeded: false, healthCheck: 'skipped' };

const state = () => ({
  get: vi.fn().mockReturnValue(0), set: vi.fn(), getSession: vi.fn().mockReturnValue(null),
  saveSession: vi.fn(), listSessions: vi.fn().mockReturnValue([]), deleteSession: vi.fn(),
} as unknown as StateManager);

describe('AutoUpdater.applyExactVersion with a development artifact', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-updater-dev-artifact-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/AutoUpdater-development-artifact.test.ts' });
  });

  function updater(over: Record<string, unknown>): AutoUpdater {
    return new AutoUpdater({
      check: vi.fn(), applyUpdate: vi.fn(),
      getInstalledVersion: vi.fn().mockReturnValue('1.3.1719'),
      getShadowInstalledVersion: vi.fn().mockReturnValue('1.3.1719'),
      getLastCheck: vi.fn().mockReturnValue(null),
      rollback: vi.fn(), canRollback: vi.fn().mockReturnValue(false),
      getRollbackInfo: vi.fn().mockReturnValue(null),
      fetchChangelog: vi.fn().mockResolvedValue(undefined),
      ...over,
    } as unknown as UpdateChecker, state(), tmpDir, { autoApply: true, autoRestart: false });
  }

  it('installs the artifact through applyDevelopmentArtifact, never the registry path', async () => {
    const applyDevelopmentArtifact = vi.fn().mockResolvedValue(failed);
    const installExactVersion = vi.fn();
    const r = await updater({ applyDevelopmentArtifact, installExactVersion }).applyExactVersion(DEV, { reason: 'pool-roll', artifact: ARTIFACT });
    expect(applyDevelopmentArtifact).toHaveBeenCalledWith({ path: ARTIFACT.path, version: DEV, sha512: ARTIFACT.sha512 });
    expect(installExactVersion).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: false, reason: 'install-failed', detail: 'validate failed' });
  });

  it('the version shape must match the source: a release with an artifact and a development build without one are both refused', async () => {
    const applyDevelopmentArtifact = vi.fn();
    const installExactVersion = vi.fn();
    const u = updater({ applyDevelopmentArtifact, installExactVersion });
    expect(await u.applyExactVersion('1.3.1720', { reason: 'pool-roll', artifact: ARTIFACT })).toMatchObject({ ok: false, reason: 'bad-version' });
    expect(await u.applyExactVersion(DEV, { reason: 'line-steward' })).toMatchObject({ ok: false, reason: 'bad-version' });
    expect(applyDevelopmentArtifact).not.toHaveBeenCalled();
    expect(installExactVersion).not.toHaveBeenCalled();
  });

  it('a second installer gets applier-busy while an artifact install is in flight', async () => {
    let finish: (v: unknown) => void = () => {};
    const applyDevelopmentArtifact = vi.fn().mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const u = updater({ applyDevelopmentArtifact });
    const first = u.applyExactVersion(DEV, { reason: 'pool-roll', artifact: ARTIFACT });
    expect(await u.applyExactVersion(DEV, { reason: 'pool-roll', artifact: ARTIFACT })).toMatchObject({ ok: false, reason: 'applier-busy' });
    finish(failed);
    expect(await first).toMatchObject({ ok: false, reason: 'install-failed' });
    expect(applyDevelopmentArtifact).toHaveBeenCalledTimes(1);
  });
});
