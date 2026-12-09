/**
 * threadline-machine-local-pairing-policy, enforcement item 6:
 *
 * - The single downgrade guard became a CHAIN: `addDowngradeGuard` / `addBeforeDowngrade` append;
 *   `setDowngradeGuard` / `setBeforeDowngrade` each manage ONE compatibility slot of their own and
 *   never touch the added entries. Any guard's refusal refuses, in either registration order.
 * - The policy check inside `applySelectedUpdate` (beside `belowFence`) and in `rollback()`: on a
 *   RESTRICTED host the exact candidate about to be promoted must declare the
 *   `machine-local-pairing-policy` capability in its package.json `instar.capabilities`, whatever
 *   its version. Unmeasurable = lacking. The refusal is typed (403 `machine-pairing-policy-refuses`).
 *   An unrestricted host behaves exactly as before; forward updates of capable builds keep flowing.
 *
 * Hosts are made restricted with REAL host files in a temp state dir (the policy module's
 * `isHostRestricted` is not mocked). Only npm is faked; candidate validation runs for real.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  UpdateChecker,
  MACHINE_PAIRING_POLICY_REFUSAL,
  installRefusalOf,
  buildDeclaresPolicyCapability,
} from '../../src/core/UpdateChecker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CAP = 'machine-local-pairing-policy';
const CURRENT = '1.3.2300';
const OLDER = '1.3.2200';
const NEWER = '1.3.2400';

let dir: string;

function restrictHost(stateDir: string): void {
  const machine = path.join(stateDir, 'machine');
  fs.mkdirSync(machine, { recursive: true });
  fs.writeFileSync(path.join(machine, 'threadline-pairing-policy.json'), JSON.stringify({
    schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 't', setAt: new Date().toISOString(),
  }));
}

/** A runnable install whose instar package declares (or not) the policy capability. */
function seedInstall(root: string, version: string, capability: 'capable' | 'lacking' | 'malformed'): void {
  const instar = path.join(root, 'node_modules', 'instar');
  const native = path.join(root, 'node_modules', 'better-sqlite3');
  fs.mkdirSync(path.join(instar, 'dist'), { recursive: true });
  fs.mkdirSync(native, { recursive: true });
  const pkg: Record<string, unknown> = { name: 'instar', version };
  if (capability === 'capable') pkg.instar = { capabilities: [CAP] };
  if (capability === 'malformed') pkg.instar = { capabilities: CAP }; // a string, not a list
  fs.writeFileSync(path.join(instar, 'package.json'), JSON.stringify(pkg));
  fs.writeFileSync(path.join(instar, 'dist', 'cli.js'), `console.log('${version}');`);
  fs.writeFileSync(path.join(native, 'package.json'), JSON.stringify({ name: 'better-sqlite3', main: 'index.js' }));
  fs.writeFileSync(path.join(native, 'index.js'),
    'module.exports = class Database { prepare() { return { get() { return { value: 1 }; } }; } close() {} };');
}

function newChecker(): UpdateChecker {
  const uc = new UpdateChecker(dir);
  vi.spyOn(uc, 'getInstalledVersion').mockReturnValue(CURRENT);
  vi.spyOn(uc as unknown as { stripCandidateXattrs(): Promise<void> }, 'stripCandidateXattrs').mockResolvedValue();
  return uc;
}

/** Fake npm only: `install` seeds the candidate with `version` and the given capability. */
function fakeNpm(uc: UpdateChecker, version: string, capability: 'capable' | 'lacking' | 'malformed') {
  return vi.spyOn(uc as unknown as { npmExec(args: string[]): Promise<string> }, 'npmExec').mockImplementation(async (args: string[]) => {
    if (args[0] === 'install') seedInstall(args[args.indexOf('--prefix') + 1], version, capability);
    return '';
  });
}

function pendingCandidates(): string[] {
  return fs.readdirSync(dir).filter((n) => n.startsWith('shadow-install.pending-'));
}

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'uc-downgrade-chain-')));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/UpdateChecker-downgrade-chain.test.ts:cleanup' });
});

// ── The chain ────────────────────────────────────────────────────────────────

describe('downgrade guard chain', () => {
  function chainChecker() {
    const uc = newChecker();
    const apply = vi.spyOn(uc as unknown as { applySelectedUpdate: () => Promise<unknown> }, 'applySelectedUpdate')
      .mockResolvedValue({ success: true, previousVersion: CURRENT, newVersion: OLDER, message: 'ok', restartNeeded: true } as never);
    return { uc, apply };
  }

  it('an added guard refuses even when a compatibility guard is set AFTER it', async () => {
    const { uc, apply } = chainChecker();
    uc.addDowngradeGuard(() => 'policy says no');
    uc.setDowngradeGuard(() => null);
    const r = await uc.installExactVersion(OLDER);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/refused: policy says no/);
    expect(apply).not.toHaveBeenCalled();
  });

  it('an added guard refuses even when a compatibility guard is set BEFORE it', async () => {
    const { uc, apply } = chainChecker();
    uc.setDowngradeGuard(() => null);
    uc.addDowngradeGuard(() => 'policy says no');
    const r = await uc.installExactVersion(OLDER);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/refused: policy says no/);
    expect(apply).not.toHaveBeenCalled();
  });

  it('two added guards (policy and antigravity) in either order: each one\'s refusal still fires', async () => {
    for (const order of [['policy', 'agy'], ['agy', 'policy']] as const) {
      for (const refusing of ['policy', 'agy'] as const) {
        const { uc, apply } = chainChecker();
        for (const name of order) uc.addDowngradeGuard(() => (name === refusing ? `${name} refuses` : null));
        const r = await uc.installExactVersion(OLDER);
        expect(r.success).toBe(false);
        expect(r.message).toContain(`${refusing} refuses`);
        expect(apply).not.toHaveBeenCalled();
      }
    }
  });

  it('setDowngradeGuard replaces only its own slot; added guards stay in the chain', async () => {
    const { uc } = chainChecker();
    const first = vi.fn(() => null);
    const added = vi.fn(() => null);
    const second = vi.fn(() => null);
    uc.setDowngradeGuard(first);
    uc.addDowngradeGuard(added);
    uc.setDowngradeGuard(second);
    await uc.installExactVersion(OLDER);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(added).toHaveBeenCalledTimes(1);
  });

  it('setDowngradeGuard(null) clears only the compatibility slot; an added refusal still refuses', async () => {
    const { uc, apply } = chainChecker();
    uc.addDowngradeGuard(() => 'still here');
    uc.setDowngradeGuard(() => null);
    uc.setDowngradeGuard(null);
    const r = await uc.installExactVersion(OLDER);
    expect(r.success).toBe(false);
    expect(r.message).toContain('still here');
    expect(apply).not.toHaveBeenCalled();
  });

  it('setBeforeDowngrade manages one slot and never clobbers hooks added with addBeforeDowngrade', async () => {
    const { uc } = chainChecker();
    const order: string[] = [];
    uc.addBeforeDowngrade(() => { order.push('added-1'); });
    uc.setBeforeDowngrade(() => { order.push('compat-old'); });
    uc.addBeforeDowngrade(() => { order.push('added-2'); });
    uc.setBeforeDowngrade(() => { order.push('compat-new'); }); // replaced in place
    await uc.installExactVersion(OLDER);
    expect(order).toEqual(['added-1', 'compat-new', 'added-2']);
    order.length = 0;
    uc.setBeforeDowngrade(null);
    await uc.installExactVersion(OLDER);
    expect(order).toEqual(['added-1', 'added-2']);
  });

  it('a before-downgrade hook that throws refuses whatever its registration route', async () => {
    for (const route of ['set-then-add', 'add-then-set'] as const) {
      const { uc, apply } = chainChecker();
      const undo = vi.fn();
      if (route === 'set-then-add') {
        uc.setBeforeDowngrade(() => undo);
        uc.addBeforeDowngrade(() => { throw new Error('disk full'); });
      } else {
        uc.addBeforeDowngrade(() => undo);
        uc.setBeforeDowngrade(() => { throw new Error('disk full'); });
      }
      const r = await uc.installExactVersion(OLDER);
      expect(r.success).toBe(false);
      expect(r.message).toMatch(/could not be set aside/);
      expect(undo).toHaveBeenCalledTimes(1);
      expect(apply).not.toHaveBeenCalled();
    }
  });

  it('the first refusal stops the chain: later guards and every hook are not run', async () => {
    const { uc } = chainChecker();
    const later = vi.fn(() => null);
    const hook = vi.fn();
    uc.addDowngradeGuard(() => 'no');
    uc.addDowngradeGuard(later);
    uc.addBeforeDowngrade(hook);
    await uc.installExactVersion(OLDER);
    expect(later).not.toHaveBeenCalled();
    expect(hook).not.toHaveBeenCalled();
  });

  it('a guard that throws refuses', async () => {
    const { uc, apply } = chainChecker();
    uc.addDowngradeGuard(() => { throw new Error('unreadable'); });
    const r = await uc.installExactVersion(OLDER);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/could not decide \(unreadable\)/);
    expect(apply).not.toHaveBeenCalled();
  });

  it('a typed guard refusal carries its code to the install result', async () => {
    const { uc } = chainChecker();
    uc.addDowngradeGuard(() => ({ message: 'below the policy minimum', refusal: { code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 } }));
    const r = await uc.installExactVersion(OLDER);
    expect(r.success).toBe(false);
    expect(r.message).toContain('below the policy minimum');
    expect(installRefusalOf(r)).toEqual({ code: 'machine-pairing-policy-refuses', httpStatus: 403 });
  });

  it('an upgrade never consults the chain', async () => {
    const { uc, apply } = chainChecker();
    const guard = vi.fn(() => 'no');
    uc.addDowngradeGuard(guard);
    await uc.installExactVersion(NEWER);
    expect(guard).not.toHaveBeenCalled();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('rollback() goes through the chain: a typed refusal stops it before npm runs', async () => {
    const uc = newChecker();
    seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
    (uc as unknown as { saveRollbackInfo(a: string, b: string): void }).saveRollbackInfo(OLDER, CURRENT);
    const npm = fakeNpm(uc, OLDER, 'capable');
    const reasons: string[] = [];
    uc.setDowngradeGuard((_t, _c, reason) => { reasons.push(reason); return null; });
    uc.addDowngradeGuard(() => ({ message: 'enrolled host', refusal: { code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 } }));
    const r = await uc.rollback({ reason: 'crash' });
    expect(r.success).toBe(false);
    expect(r.message).toContain('enrolled host');
    expect(installRefusalOf(r)).toEqual({ code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 });
    expect(reasons).toEqual(['crash']);
    expect(npm).not.toHaveBeenCalled();
    expect(uc.getShadowInstalledVersion()).toBe(CURRENT);
  });
});

// ── The policy check on every activation path ────────────────────────────────

describe('restricted-host capability check (applySelectedUpdate and rollback)', () => {
  function updateTo(uc: UpdateChecker, version: string) {
    vi.spyOn(uc, 'check').mockResolvedValue({ currentVersion: CURRENT, latestVersion: version, updateAvailable: true, checkedAt: new Date().toISOString() });
  }

  it('applyUpdate on a restricted host refuses a target without the capability (403), installing nothing', async () => {
    restrictHost(dir);
    const uc = newChecker();
    seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
    updateTo(uc, NEWER); // a HIGHER version: the number alone is not proof
    fakeNpm(uc, NEWER, 'lacking');
    const r = await uc.applyUpdate();
    expect(r.success).toBe(false);
    expect(r.restartNeeded).toBe(false);
    expect(installRefusalOf(r)).toEqual({ code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 });
    expect(r.message).toMatch(/pairing policy/);
    expect(uc.getShadowInstalledVersion()).toBe(CURRENT);
    expect(pendingCandidates()).toEqual([]);
    expect(uc.getRollbackInfo()).toBeNull();
  });

  it('applyUpdate on a restricted host refuses a target whose capability list is unmeasurable', async () => {
    restrictHost(dir);
    const uc = newChecker();
    seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
    updateTo(uc, NEWER);
    fakeNpm(uc, NEWER, 'malformed');
    const r = await uc.applyUpdate();
    expect(r.success).toBe(false);
    expect(installRefusalOf(r)?.code).toBe(MACHINE_PAIRING_POLICY_REFUSAL);
    expect(uc.getShadowInstalledVersion()).toBe(CURRENT);
  });

  it('a forward update to a capable build is allowed on a restricted host', async () => {
    restrictHost(dir);
    const uc = newChecker();
    seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
    updateTo(uc, NEWER);
    fakeNpm(uc, NEWER, 'capable');
    const r = await uc.applyUpdate();
    expect(r.success).toBe(true);
    expect(installRefusalOf(r)).toBeNull();
    expect(uc.getShadowInstalledVersion()).toBe(NEWER);
  });

  it('an unrestricted (never-enrolled) host installs a build without the capability exactly as before', async () => {
    const uc = newChecker();
    seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'lacking');
    updateTo(uc, NEWER);
    fakeNpm(uc, NEWER, 'lacking');
    const r = await uc.applyUpdate();
    expect(r.success).toBe(true);
    expect(uc.getShadowInstalledVersion()).toBe(NEWER);
    expect(fs.existsSync(path.join(dir, 'machine'))).toBe(false);
  });

  describe('applyDevelopmentArtifact', () => {
    const DEV = '1.3.2500-dev.1794096000.123456789abc'; // higher than CURRENT

    function artifact() {
      const p = path.join(dir, 'artifact.tgz');
      fs.writeFileSync(p, 'trusted package bytes');
      return { path: p, version: DEV, sha512: createHash('sha512').update(fs.readFileSync(p)).digest('hex') };
    }

    it('refuses a higher-version artifact without the capability on a restricted host', async () => {
      restrictHost(dir);
      const uc = newChecker();
      seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
      fakeNpm(uc, DEV, 'lacking');
      const r = await uc.applyDevelopmentArtifact(artifact());
      expect(r.success).toBe(false);
      expect(installRefusalOf(r)).toEqual({ code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 });
      expect(uc.getShadowInstalledVersion()).toBe(CURRENT);
      expect(pendingCandidates()).toEqual([]);
    });

    it('installs an artifact that carries the capability on a restricted host', async () => {
      restrictHost(dir);
      const uc = newChecker();
      seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
      fakeNpm(uc, DEV, 'capable');
      const r = await uc.applyDevelopmentArtifact(artifact());
      expect(r.success).toBe(true);
      expect(uc.getShadowInstalledVersion()).toBe(DEV);
    });

    it('installs an artifact without the capability on an unrestricted host', async () => {
      const uc = newChecker();
      seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
      fakeNpm(uc, DEV, 'lacking');
      const r = await uc.applyDevelopmentArtifact(artifact());
      expect(r.success).toBe(true);
      expect(uc.getShadowInstalledVersion()).toBe(DEV);
    });
  });

  describe('rollback', () => {
    function rollbackChecker(capability: 'capable' | 'lacking') {
      const uc = newChecker();
      seedInstall(path.join(dir, 'shadow-install'), CURRENT, 'capable');
      (uc as unknown as { saveRollbackInfo(a: string, b: string): void }).saveRollbackInfo(OLDER, CURRENT);
      fakeNpm(uc, OLDER, capability);
      return uc;
    }

    it('refuses an older build without the capability on a restricted host and puts set-aside state back', async () => {
      restrictHost(dir);
      const uc = rollbackChecker('lacking');
      const undo = vi.fn();
      uc.addBeforeDowngrade(() => undo);
      const r = await uc.rollback();
      expect(r.success).toBe(false);
      expect(installRefusalOf(r)).toEqual({ code: MACHINE_PAIRING_POLICY_REFUSAL, httpStatus: 403 });
      expect(r.restoredVersion).toBe(CURRENT);
      expect(undo).toHaveBeenCalledTimes(1);
      expect(uc.getShadowInstalledVersion()).toBe(CURRENT);
      expect(uc.canRollback()).toBe(true);
      expect(pendingCandidates()).toEqual([]);
    });

    it('rolls back to an older build that carries the capability on a restricted host', async () => {
      restrictHost(dir);
      const uc = rollbackChecker('capable');
      const r = await uc.rollback();
      expect(r.success).toBe(true);
      expect(uc.getShadowInstalledVersion()).toBe(OLDER);
    });

    it('rolls back to a build without the capability on an unrestricted host, as today', async () => {
      const uc = rollbackChecker('lacking');
      const r = await uc.rollback();
      expect(r.success).toBe(true);
      expect(installRefusalOf(r)).toBeNull();
      expect(uc.getShadowInstalledVersion()).toBe(OLDER);
    });
  });

  describe('interrupted-promotion recovery inside an install', () => {
    it('a restricted host never moves an incapable shadow-install.previous back; a capable candidate fills the empty slot', async () => {
      restrictHost(dir);
      const uc = newChecker();
      const previous = path.join(dir, 'shadow-install.previous');
      seedInstall(previous, OLDER, 'lacking'); // active slot empty
      updateTo(uc, NEWER);
      const renames: Array<[string, string]> = [];
      const realRename = fs.renameSync.bind(fs);
      vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => { renames.push([String(from), String(to)]); return realRename(from, to); });
      fakeNpm(uc, NEWER, 'capable');
      const r = await uc.applyUpdate();
      expect(renames.some(([from]) => from === previous)).toBe(false);
      expect(r.success).toBe(true);
      expect(uc.getShadowInstalledVersion()).toBe(NEWER);
    });

    it('a restricted host with an incapable predecessor and an incapable candidate leaves the slot empty', async () => {
      restrictHost(dir);
      const uc = newChecker();
      const previous = path.join(dir, 'shadow-install.previous');
      seedInstall(previous, OLDER, 'lacking');
      updateTo(uc, NEWER);
      fakeNpm(uc, NEWER, 'lacking');
      const r = await uc.applyUpdate();
      expect(r.success).toBe(false);
      expect(installRefusalOf(r)?.code).toBe(MACHINE_PAIRING_POLICY_REFUSAL);
      expect(fs.existsSync(path.join(dir, 'shadow-install'))).toBe(false);
      expect(fs.existsSync(path.join(previous, 'node_modules', 'instar', 'package.json'))).toBe(true);
      expect(pendingCandidates()).toEqual([]);
    });

    it('an unrestricted host restores the predecessor as today', async () => {
      const uc = newChecker();
      const previous = path.join(dir, 'shadow-install.previous');
      seedInstall(previous, OLDER, 'lacking');
      updateTo(uc, NEWER);
      vi.spyOn(uc as unknown as { npmExec(): Promise<string> }, 'npmExec').mockRejectedValue(new Error('registry down'));
      vi.useFakeTimers();
      try {
        const pending = uc.applyUpdate();
        await vi.runAllTimersAsync();
        expect((await pending).success).toBe(false);
      } finally {
        vi.useRealTimers();
      }
      expect(uc.getShadowInstalledVersion()).toBe(OLDER);
      expect(fs.existsSync(previous)).toBe(false);
    });
  });
});

describe('the capability marker', () => {
  it('this repository\'s package.json declares machine-local-pairing-policy', () => {
    expect(buildDeclaresPolicyCapability(path.join(__dirname, '..', '..', 'package.json'))).toBe(true);
  });

  it('missing, unparseable and malformed package.json files count as lacking', () => {
    const p = path.join(dir, 'package.json');
    expect(buildDeclaresPolicyCapability(p)).toBe(false);
    fs.writeFileSync(p, '{not json');
    expect(buildDeclaresPolicyCapability(p)).toBe(false);
    fs.writeFileSync(p, JSON.stringify({ instar: { capabilities: CAP } }));
    expect(buildDeclaresPolicyCapability(p)).toBe(false);
    fs.writeFileSync(p, JSON.stringify({ instar: { capabilities: [CAP] } }));
    expect(buildDeclaresPolicyCapability(p)).toBe(true);
  });
});
