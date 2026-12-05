/**
 * Round-9 D87: the provisional slot is handed over by an atomic same-volume
 * rename; across volumes it refuses (sign in again); after the rename the pool
 * row, the Time Machine exclusion, the 0700 mode and the manifest are re-checked.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handOverProvisionalSlot, AGY_SLOT_DIRNAME } from '../../src/commands/setup-wizard/agySlotHandover.js';
import { provisionalGoogleProfileDir, provisionalGoogleProfileId } from '../../src/commands/setup-wizard/agyPreWizard.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-handover-'));
  const accountsRoot = path.join(base, 'accounts');
  const stateDir = path.join(base, 'agent', '.instar');
  const prov = 'setup-abc123def456';
  const slot = path.join(accountsRoot, prov, AGY_SLOT_DIRNAME);
  fs.mkdirSync(path.join(slot, 'tools', '.gemini'), { recursive: true });
  fs.mkdirSync(path.join(slot, 'toolless'), { recursive: true });
  fs.writeFileSync(path.join(slot, 'tools', '.gemini', 'marker'), 'signed-in');
  fs.chmodSync(slot, 0o755);
  const profile = provisionalGoogleProfileDir(stateDir, provisionalGoogleProfileId(prov));
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'Local State'), '{}');
  const ports = {
    accountsRoot,
    updatePoolRow: vi.fn(),
    recheckManifest: vi.fn(() => true),
    ensureExcluded: vi.fn(async () => ({ state: 'excluded' as const })),
    rename: vi.fn((a: string, b: string) => fs.renameSync(a, b)),
  };
  return { base, accountsRoot, stateDir, prov, slot, profile, ports };
}

describe('D87 — provisional slot hand-over', () => {
  it('renames the slot and the browser profile, then re-checks pool row, 0700, exclusion and manifest', async () => {
    const s = setup();
    const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir }, s.ports);
    const to = path.join(s.accountsRoot, 'luna', AGY_SLOT_DIRNAME);
    expect(r).toMatchObject({ ok: true, slotDir: to, manifestOk: true });
    expect(fs.readFileSync(path.join(to, 'tools', '.gemini', 'marker'), 'utf8')).toBe('signed-in'); // moved, same inode tree
    expect(fs.existsSync(s.slot)).toBe(false);
    expect(fs.statSync(to).mode & 0o777).toBe(0o700);
    expect(fs.existsSync(provisionalGoogleProfileDir(s.stateDir, provisionalGoogleProfileId('luna')))).toBe(true);
    expect(fs.existsSync(s.profile)).toBe(false);
    expect(s.ports.rename).toHaveBeenCalledTimes(2); // whole-folder renames only — never a file copy
    expect(s.ports.updatePoolRow).toHaveBeenCalledWith(expect.objectContaining({ from: s.slot, to, realAgentId: 'luna' }));
    expect(s.ports.ensureExcluded).toHaveBeenCalledWith(to);
    expect(s.ports.recheckManifest).toHaveBeenCalledWith(path.join(to, 'toolless'));
  });

  it('across volumes it refuses and nothing moves (sign in again)', async () => {
    const s = setup();
    const realStat = fs.statSync;
    const spy = vi.spyOn(fs, 'statSync').mockImplementation(((p: fs.PathLike, o?: unknown) => {
      const st = realStat(p, o as never) as fs.Stats;
      return String(p).includes(`${path.sep}${s.prov}`) ? Object.assign(Object.create(Object.getPrototypeOf(st)), st, { dev: st.dev + 1 }) : st;
    }) as typeof fs.statSync);
    try {
      const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir }, { ...s.ports });
      expect(r).toMatchObject({ ok: false, reason: 'cross-volume' });
      expect((r as { message: string }).message).toMatch(/Sign Antigravity in again/);
    } finally { spy.mockRestore(); }
    expect(fs.existsSync(s.slot)).toBe(true);
    expect(s.ports.rename).not.toHaveBeenCalled();
    expect(s.ports.updatePoolRow).not.toHaveBeenCalled();
  });

  it('P19: an existing slot is never merged: the hand-over takes the next free slot', async () => {
    const s = setup();
    const taken = path.join(s.accountsRoot, 'luna', AGY_SLOT_DIRNAME);
    fs.mkdirSync(taken, { recursive: true });
    fs.writeFileSync(path.join(taken, 'keep'), 'the agent\'s existing slot');
    const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir }, s.ports);
    const two = path.join(s.accountsRoot, 'luna', 'antigravity-cli-2');
    expect(r).toMatchObject({ ok: true, slotDir: two });
    expect(fs.readFileSync(path.join(taken, 'keep'), 'utf8')).toBe('the agent\'s existing slot');
    expect(fs.existsSync(path.join(taken, 'tools'))).toBe(false);
    expect(s.ports.updatePoolRow).toHaveBeenCalledWith(expect.objectContaining({ to: two }));
  });

  it('P19: a name outside the agent-id grammar moves nothing', async () => {
    for (const bad of ['../escape', 'has space', '', '-leading', 'a/b']) {
      const s = setup();
      const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: bad, stateDir: s.stateDir }, s.ports);
      expect(r).toMatchObject({ ok: false, reason: 'invalid-agent-name' });
      expect(s.ports.rename).not.toHaveBeenCalled();
      expect(fs.existsSync(s.slot)).toBe(true);
    }
  });

  it('P19: the browser profile is closed before the move; a profile still open is refused and nothing moves', async () => {
    const s = setup();
    const closeProfile = vi.fn();
    fs.symlinkSync('host-123', path.join(s.profile, 'SingletonLock'));
    const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir }, { ...s.ports, closeProfile });
    expect(closeProfile).toHaveBeenCalledWith(s.profile);
    expect(r).toMatchObject({ ok: false, reason: 'profile-open' });
    expect(s.ports.rename).not.toHaveBeenCalled();
    const s2 = setup();
    fs.symlinkSync('host-123', path.join(s2.profile, 'SingletonLock'));
    const closing = vi.fn(() => SafeFsExecutor.safeUnlinkSync(path.join(s2.profile, 'SingletonLock'), { operation: 'tests:agy-slot-handover-close-profile' }));
    const r2 = await handOverProvisionalSlot({ provisionalAgentId: s2.prov, realAgentId: 'luna', stateDir: s2.stateDir }, { ...s2.ports, closeProfile: closing });
    expect(r2).toMatchObject({ ok: true });
    expect(closing.mock.invocationCallOrder[0]).toBeLessThan(s2.ports.rename.mock.invocationCallOrder[0]);
  });

  it('a failed Time Machine exclusion is reported, not passed silently', async () => {
    const s = setup();
    const privateDetail = 'tmutil refused SYNTHETIC_PRIVATE_PATH';
    s.ports.ensureExcluded.mockResolvedValueOnce({ state: 'failed', detail: privateDetail } as never);
    const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir }, s.ports);
    expect(r).toMatchObject({ ok: false, reason: 'after-step-failed' });
    expect((r as { message: string }).message).toContain('Time Machine could not exclude the Antigravity slot from backups.');
    expect((r as { message: string }).message).not.toContain('SYNTHETIC_PRIVATE_PATH');
  });

  it('a manifest drift after the move is surfaced for repair', async () => {
    const s = setup();
    s.ports.recheckManifest.mockReturnValueOnce(false);
    const log = vi.fn();
    const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir }, { ...s.ports, log });
    expect(r).toMatchObject({ ok: true, manifestOk: false });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/queued for repair/));
  });

  it('P24: the identity probe is re-run on both moved homes, against the setup account', async () => {
    const s = setup();
    const verifyIdentity = vi.fn(async () => 'match' as const);
    const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir, googleAccount: 'owner@example.com' }, { ...s.ports, verifyIdentity });
    const to = path.join(s.accountsRoot, 'luna', AGY_SLOT_DIRNAME);
    expect(r).toMatchObject({ ok: true, identity: 'match' });
    expect(verifyIdentity.mock.calls).toEqual([[path.join(to, 'tools'), 'owner@example.com'], [path.join(to, 'toolless'), 'owner@example.com']]);
    expect(verifyIdentity.mock.invocationCallOrder[0]).toBeGreaterThan(s.ports.rename.mock.invocationCallOrder[0]);
  });

  it('P24: a mismatched or unverified identity after the move fails the hand-over loudly', async () => {
    for (const v of ['mismatch', 'unverified'] as const) {
      const s = setup();
      const r = await handOverProvisionalSlot({ provisionalAgentId: s.prov, realAgentId: 'luna', stateDir: s.stateDir, googleAccount: 'owner@example.com' }, { ...s.ports, verifyIdentity: async () => v });
      expect(r).toMatchObject({ ok: false, reason: 'after-step-failed' });
      expect((r as { message: string }).message).toMatch(new RegExp(v));
      expect((r as { message: string }).message).not.toContain('owner@example.com');
    }
  });

  it('the hand-over source never reads or copies a credential file', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup-wizard/agySlotHandover.ts'), 'utf8');
    expect(src).not.toMatch(/copyFileSync|cpSync|readFileSync|createReadStream/);
  });
});
