/**
 * Antigravity slot folder (spec §3.1) and follow-me (§3.3/§10), plus the downgrade hook
 * in UpdateChecker that runs the §6.3 move-aside before an install to an older release.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import {
  agySlotFolderForHome,
  ensureAgySlotFolder,
  ensureSlotBackupExclusion,
  withUmask077,
} from '../../src/providers/adapters/antigravity-cli/slotFolder.js';
import {
  AGY_FOLLOW_ME_SLOT_PREFIX,
  agyFollowMeEnrolmentPlan,
  followMeNeverCopiesCredential,
} from '../../src/providers/adapters/antigravity-cli/followMe.js';
import { resolveAgyHome } from '../../src/providers/adapters/antigravity-cli/config.js';
import { quotaStatePathForHome } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/antigravity-slot-and-followme.test.ts' });
});
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-slot-')); dirs.push(d); return d; };

describe('slot folder (§3.1)', () => {
  it('is the parent of the agy home and is created/tightened to 0700', () => {
    const root = tmp();
    const slot = path.join(root, 'antigravity-cli-1');
    expect(agySlotFolderForHome(path.join(slot, 'toolless'))).toBe(slot);
    fs.mkdirSync(slot, { mode: 0o755 });
    fs.chmodSync(slot, 0o755);
    ensureAgySlotFolder(slot);
    expect(fs.statSync(slot).mode & 0o777).toBe(0o700);
  });

  it('files created under withUmask077 are private, and the umask is restored after', () => {
    const root = tmp();
    const before = process.umask();
    process.umask(before);
    withUmask077(() => fs.writeFileSync(path.join(root, 'run.log'), 'x'));
    expect(fs.statSync(path.join(root, 'run.log')).mode & 0o077).toBe(0);
    const after = process.umask();
    process.umask(after);
    expect(after).toBe(before);
  });

  it('lives outside the agent home, so Instar sync, backup and replication never see it', () => {
    const home = resolveAgyHome('echo', 1);
    const agentHome = path.join(os.homedir(), '.instar', 'agents', 'echo');
    expect(home.startsWith(agentHome + path.sep)).toBe(false);
    expect(home).toBe(path.join(os.homedir(), '.instar', 'accounts', 'echo', 'antigravity-cli-1', 'tools'));
    // Its quota state sits inside the slot folder, not in the agent's state.
    expect(quotaStatePathForHome(home)).toBe(path.join(os.homedir(), '.instar', 'accounts', 'echo', 'antigravity-cli-1', 'quota-state.json'));
  });
});

describe('Time Machine exclusion of the whole slot folder', () => {
  const fake = (states: string[], addCode = 0) => {
    const calls: string[][] = [];
    let i = 0;
    const exec = async (file: string, args: string[]) => {
      calls.push([path.basename(file), ...args]);
      if (args[0] === 'addexclusion') return { code: addCode, stdout: '', stderr: addCode ? 'denied' : '' };
      return { code: 0, stdout: `[${states[Math.min(i++, states.length - 1)]}]    /slot`, stderr: '' };
    };
    return { exec, calls };
  };

  it('already excluded: nothing else is done', async () => {
    const f = fake(['Excluded']);
    expect(await ensureSlotBackupExclusion('/slot', { exec: f.exec, platform: 'darwin' })).toEqual({ state: 'excluded' });
    expect(f.calls).toEqual([['tmutil', 'isexcluded', '/slot']]);
  });

  it('not excluded: the exclusion is re-added and checked, with no Attention', async () => {
    const f = fake(['Included', 'Excluded']);
    const onFailure = vi.fn();
    expect(await ensureSlotBackupExclusion('/slot', { exec: f.exec, platform: 'darwin', onFailure })).toEqual({ state: 're-excluded' });
    expect(f.calls.map((c) => c[1])).toEqual(['isexcluded', 'addexclusion', 'isexcluded']);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('raises Attention only when re-adding fails', async () => {
    const f = fake(['Included'], 1);
    const onFailure = vi.fn();
    const r = await ensureSlotBackupExclusion('/slot', { exec: f.exec, platform: 'darwin', onFailure });
    expect(r.state).toBe('failed');
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it('is not applicable off macOS', async () => {
    expect((await ensureSlotBackupExclusion('/slot', { platform: 'linux' })).state).toBe('not-applicable');
  });
});

describe('follow-me for an Antigravity account (§3.3, §10)', () => {
  it('always plans a fresh sign-in in its own slot folder, never a credential copy', () => {
    const plan = agyFollowMeEnrolmentPlan('antigravity-cli', 'antigravity-cli-2', '/Users/someone');
    expect(plan).toEqual({
      method: 'sign-in',
      slotFolder: `/Users/someone/${AGY_FOLLOW_ME_SLOT_PREFIX}antigravity-cli-2`,
      configHome: `/Users/someone/${AGY_FOLLOW_ME_SLOT_PREFIX}antigravity-cli-2/toolless`,
      reviewHome: `/Users/someone/${AGY_FOLLOW_ME_SLOT_PREFIX}antigravity-cli-2/toolless`,
      workHome: `/Users/someone/${AGY_FOLLOW_ME_SLOT_PREFIX}antigravity-cli-2/tools`,
    });
    expect(followMeNeverCopiesCredential('antigravity-cli')).toBe(true);
    // The quota state of a follow-me slot stays inside its slot folder.
    expect(quotaStatePathForHome(plan!.configHome)).toBe(`/Users/someone/${AGY_FOLLOW_ME_SLOT_PREFIX}antigravity-cli-2/quota-state.json`);
  });

  it('other frameworks keep their existing follow-me path', () => {
    expect(agyFollowMeEnrolmentPlan('claude-code', 'claude-1', '/Users/someone')).toBeNull();
    expect(followMeNeverCopiesCredential('claude-code')).toBe(false);
  });

  it('the follow-me route drives the enrollment wizard (a sign-in) for an Antigravity row and schedules no copy', () => {
    const routes = fs.readFileSync(path.resolve(__dirname, '../../src/server/routes.ts'), 'utf8');
    const start = routes.indexOf('async function driveFollowMeLogin(');
    expect(start).toBeGreaterThan(0);
    const body = routes.slice(start, routes.indexOf('\n  }\n', start));
    expect(body).toContain('agyFollowMeEnrolmentPlan(');
    expect(body).toContain('ctx.enrollmentWizard!.start(');
    expect(body).not.toMatch(/copyFile|cpSync|credentials\/swap|secret-sync|CredentialSwap/i);
  });
});

describe('UpdateChecker runs the move-aside before an install to an older release', () => {
  it('calls the hook for a downgrade and refuses the install when it throws', async () => {
    const dir = tmp();
    const uc = new UpdateChecker(dir);
    vi.spyOn(uc, 'getInstalledVersion').mockReturnValue('1.3.2300');
    const apply = vi.spyOn(uc as unknown as { applySelectedUpdate: () => Promise<unknown> }, 'applySelectedUpdate')
      .mockResolvedValue({ success: true } as never);
    const seen: string[] = [];
    uc.setBeforeDowngrade((target) => { seen.push(target); throw new Error('disk full'); });
    const r = await uc.installExactVersion('1.3.2200');
    expect(seen).toEqual(['1.3.2200']);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/could not be set aside/);
    expect(apply).not.toHaveBeenCalled();
  });

  it('a successful hook lets the downgrade proceed; an upgrade never calls it', async () => {
    const dir = tmp();
    const uc = new UpdateChecker(dir);
    vi.spyOn(uc, 'getInstalledVersion').mockReturnValue('1.3.2300');
    const apply = vi.spyOn(uc as unknown as { applySelectedUpdate: () => Promise<unknown> }, 'applySelectedUpdate')
      .mockResolvedValue({ success: true } as never);
    const seen: string[] = [];
    uc.setBeforeDowngrade((target) => { seen.push(target); });
    await uc.installExactVersion('1.3.2200');
    await uc.installExactVersion('1.3.2400');
    expect(seen).toEqual(['1.3.2200']);
    expect(apply).toHaveBeenCalledTimes(2);
  });
});
