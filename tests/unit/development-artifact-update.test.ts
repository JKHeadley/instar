import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { olderBuild } from '../../src/core/poolSignedReads.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { vi.restoreAllMocks(); for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'development-artifact-test:cleanup' }); });
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'development-update-test-'));
  dirs.push(dir);
  const artifact = path.join(dir, 'artifact.tgz');
  fs.writeFileSync(artifact, 'trusted package bytes');
  const version = '1.3.1719-dev.1794096000.123456789abc';
  const sha512 = createHash('sha512').update(fs.readFileSync(artifact)).digest('hex');
  const checker = new UpdateChecker(dir);
  vi.spyOn(checker, 'getInstalledVersion').mockReturnValue('1.3.1719');
  return { dir, artifact, version, sha512, checker };
}

describe('explicit development artifact installs', () => {
  it('rejects corrupt bytes before npm or the active install is touched', async () => {
    const f = fixture();
    const check = vi.spyOn(f.checker, 'check');
    await expect(f.checker.applyDevelopmentArtifact({ path: f.artifact, version: f.version, sha512: '0'.repeat(128) }))
      .rejects.toThrow('checksum mismatch');
    expect(check).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(f.dir, 'shadow-install'))).toBe(false);
  });

  it('rejects a stable version masquerading as a development artifact', async () => {
    const f = fixture();
    await expect(f.checker.applyDevelopmentArtifact({ path: f.artifact, version: '9.0.0', sha512: f.sha512 }))
      .rejects.toThrow('development artifact version');
  });

  it('installs a verified snapshot and executes the real validation and promotion pipeline', async () => {
    const f = fixture();
    const oldPkg = path.join(f.dir, 'shadow-install/node_modules/instar');
    fs.mkdirSync(path.join(oldPkg, 'dist'), { recursive: true });
    const oldVersion = '1.3.1710-dev.1794000000.abcdef123456';
    fs.writeFileSync(path.join(oldPkg, 'package.json'), JSON.stringify({ version: oldVersion }));
    fs.writeFileSync(path.join(oldPkg, 'dist/cli.js'), '// prior install');
    const check = vi.spyOn(f.checker, 'check');
    let snapshot = '';
    const calls: string[][] = [];
    const seam = f.checker as unknown as { execAsync(cmd: string, args: string[]): Promise<string>; stripCandidateXattrs(): Promise<void> };
    vi.spyOn(seam, 'stripCandidateXattrs').mockResolvedValue();
    // npm runs under the runtime node with its bundled npm-cli.js first in args (npmExec), while the
    // node probes arrive as plain exec calls; view every call from its npm subcommand onward.
    const npmView = (args: string[]) => (args[0]?.endsWith('npm-cli.js') ? args.slice(1) : args);
    vi.spyOn(seam, 'execAsync').mockImplementation(async (_cmd, rawArgs) => {
      const args = npmView(rawArgs);
      calls.push(args);
      if (args[0] === 'install') {
        snapshot = args[1];
        expect(snapshot).not.toBe(f.artifact);
        fs.writeFileSync(f.artifact, 'changed after verification');
        expect(fs.readFileSync(snapshot, 'utf8')).toBe('trusted package bytes');
        const prefix = args[args.indexOf('--prefix') + 1];
        const pkgDir = path.join(prefix, 'node_modules/instar');
        fs.mkdirSync(path.join(pkgDir, 'dist'), { recursive: true });
        fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ version: f.version }));
        fs.writeFileSync(path.join(pkgDir, 'dist/cli.js'), '// runnable fixture');
      }
      return args.includes('--version') ? f.version : '';
    });
    const result = await f.checker.applyDevelopmentArtifact({ path: f.artifact, version: f.version, sha512: f.sha512 });
    expect(result.success).toBe(true);
    expect(result.previousVersion).toBe(oldVersion);
    expect(result.restartNeeded).toBe(true);
    expect(check).not.toHaveBeenCalled();
    expect(calls.some(args => args[0] === 'rebuild' && args[1] === 'better-sqlite3')).toBe(true);
    expect(calls.some(args => args[0] === '-e' && args[1].includes('SELECT 1'))).toBe(true);
    expect(f.checker.getShadowInstalledVersion()).toBe(f.version);
    expect(fs.existsSync(snapshot)).toBe(false);
    expect(fs.existsSync(path.join(f.dir, 'state/update-rollback.json'))).toBe(true);
    expect(f.checker.getRollbackInfo()?.previousVersion).toBe('1.3.1710');
  });

  it('installs a release from its proven file, and refuses it when the bytes changed since', async () => {
    const f = fixture();
    const pipeline = vi.spyOn(f.checker as unknown as { applySelectedUpdate(info: unknown, file?: string): Promise<unknown> }, 'applySelectedUpdate')
      .mockImplementation(async (_info, file) => ({ success: true, bytes: file && fs.readFileSync(file, 'utf8'), own: file !== f.artifact }));
    const file = { path: f.artifact, sha512: f.sha512 };
    expect(await f.checker.installExactVersion('1.3.1720', { file })).toMatchObject({ bytes: 'trusted package bytes', own: true });
    fs.writeFileSync(f.artifact, 'changed');
    await expect(f.checker.installExactVersion('1.3.1720', { file })).rejects.toThrow('checksum mismatch');
    expect(pipeline).toHaveBeenCalledTimes(1);
  });

  it('returns to the stable channel when a later patch appears', async () => {
    const f = fixture();
    vi.mocked(f.checker.getInstalledVersion).mockReturnValue(f.version);
    const seam = f.checker as unknown as { execAsync(cmd: string, args: string[]): Promise<string> };
    vi.spyOn(seam, 'execAsync').mockResolvedValue('1.3.1720');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false } as Response);
    expect((await f.checker.check()).updateAvailable).toBe(true);
  });
});

describe('development artifacts and the Codex lifecycle downgrade floor', () => {
  // fixture() offers 1.3.1719-dev.1794096000.123456789abc.
  const NEWER_INSTALLED = '1.3.1719-dev.1794099999.abcdef123456';
  const OLDER_INSTALLED = '1.3.1719-dev.1794000000.abcdef123456';
  const passed = { success: true, previousVersion: 'x', newVersion: 'y', message: 'pipeline reached', restartNeeded: true };
  function floorOn(dir: string) {
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'state', 'codex-lifecycle-downgrade-floor.json'), JSON.stringify({ schemaVersion: 1, liveEvidence: 1, projectedAt: 1 }));
  }
  function installed(dir: string, version: string) {
    const pkg = path.join(dir, 'shadow-install/node_modules/instar');
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ version }));
  }
  const pipeline = (checker: UpdateChecker) =>
    vi.spyOn(checker as unknown as { applySelectedUpdate(): Promise<unknown> }, 'applySelectedUpdate').mockResolvedValue(passed);

  it('refuses an older build while the floor file is present, before any install work', async () => {
    const f = fixture();
    floorOn(f.dir); installed(f.dir, NEWER_INSTALLED);
    const reached = pipeline(f.checker);
    const r = await f.checker.applyDevelopmentArtifact({ path: f.artifact, version: f.version, sha512: f.sha512 });
    expect(r.success).toBe(false);
    expect(r.message).toContain('older than the installed');
    expect(r.newVersion).toBe(NEWER_INSTALLED);
    expect(reached).not.toHaveBeenCalled();
  });

  it('lets a newer build through with the floor present, and an older build through without it', async () => {
    const forward = fixture();
    floorOn(forward.dir); installed(forward.dir, OLDER_INSTALLED);
    const reachedForward = pipeline(forward.checker);
    expect((await forward.checker.applyDevelopmentArtifact({ path: forward.artifact, version: forward.version, sha512: forward.sha512 })).message).toBe('pipeline reached');
    expect(reachedForward).toHaveBeenCalledTimes(1);

    const noFloor = fixture();
    installed(noFloor.dir, NEWER_INSTALLED);
    const reachedNoFloor = pipeline(noFloor.checker);
    expect((await noFloor.checker.applyDevelopmentArtifact({ path: noFloor.artifact, version: noFloor.version, sha512: noFloor.sha512 })).message).toBe('pipeline reached');
    expect(reachedNoFloor).toHaveBeenCalledTimes(1);
  });

  it('olderBuild orders by release first, then by development timestamp; a release is never newer than its own development build', () => {
    expect(olderBuild('1.3.1718-dev.1794099999.abcdef123456', '1.3.1719')).toBe(true);
    expect(olderBuild('1.3.1720', NEWER_INSTALLED)).toBe(false);
    expect(olderBuild(OLDER_INSTALLED, NEWER_INSTALLED)).toBe(true);
    expect(olderBuild(NEWER_INSTALLED, OLDER_INSTALLED)).toBe(false);
    expect(olderBuild('1.3.1719', OLDER_INSTALLED)).toBe(true);
    expect(olderBuild(OLDER_INSTALLED, '1.3.1719')).toBe(false);
    expect(olderBuild(OLDER_INSTALLED, OLDER_INSTALLED)).toBe(false);
  });
});
