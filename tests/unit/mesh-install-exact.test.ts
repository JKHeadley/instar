import { describe, expect, it, vi } from 'vitest';
import * as mesh from '../../src/core/MeshRpc.js';
import { MESH_VERB_FENCE_CLASS } from '../../src/core/meshVerbFenceClass.js';

const order = (version = '1.10.0') => ({ type: 'install-exact', version }) as const;
const authority = { routerHolder: () => 'lead', ownerOf: () => null, placementTargetOf: () => null };

describe('a signed order to match the leading computer', () => {
  it('requires the locally recognised leader even when the sender is registered', () => {
    expect(mesh.checkCommandRBAC(order(), 'lead', authority).ok).toBe(true);
    expect(mesh.checkCommandRBAC(order(), 'peer', authority).ok).toBe(false);
    expect(mesh.checkCommandRBAC(order(), 'lead', { ...authority, routerHolder: () => null }).ok).toBe(false);
    expect(MESH_VERB_FENCE_CLASS['install-exact'].cls).toBe('authority');
  });

  it('requires a recent direct version report even without automatic repair', () => {
    expect('observedRelease' in mesh).toBe(true);
    const now = Date.now();
    const cap = { online: true, coherenceAdvert: { instarVersion: '1.10.0' },
      coherenceAdvertReceivedAt: new Date(now).toISOString() } as import('../../src/core/types.js').MachineCapacity;
    expect(mesh.observedRelease(cap, now)).toBe('1.10.0');
    expect(mesh.observedRelease(cap, now + 180001)).toBeNull();
    expect(mesh.observedRelease({ ...cap, online: false }, now)).toBeNull();
    expect(mesh.observedRelease({ ...cap, coherenceAdvertReceivedAt: undefined }, now)).toBeNull();
    expect(mesh.observedRelease(null, now)).toBeNull();
  });

  it('checks the observed release, holds, numeric order and a repeat before installation', async () => {
    expect('createExactInstallHandler' in mesh).toBe(true);
    let installed = '1.9.9', leader = 'lead', advertised = '1.10.0', held = false;
    const audit = vi.fn();
    const apply = vi.fn(async (version: string) => {
      installed = version;
      return { ok: true as const, restartRequested: false };
    });
    const receive = mesh.createExactInstallHandler({
      holder: () => leader, advertised: () => advertised, installed: () => installed,
      blocked: () => held ? 'verification-active' : null, apply, audit,
    });
    for (const value of ['1.10.0\n', '1.10.0-rc', '1.010.0', 'latest', '1.10.0 extra', 42, ['1.10.0']]) {
      expect(await receive(order(value as string), 'lead')).toMatchObject({ ok: false, reason: 'bad-version' });
    }
    expect(await receive(order('1.11.0'), 'lead')).toMatchObject({ reason: 'version-mismatch' });
    leader = 'other';
    expect(await receive(order(), 'lead')).toMatchObject({ reason: 'not-router' });
    leader = 'lead';
    held = true;
    expect(await receive(order(), 'lead')).toMatchObject({ reason: 'verification-active' });
    held = false;
    expect(apply).not.toHaveBeenCalled();
    expect(await receive(order(), 'lead')).toMatchObject({ ok: true, restartRequested: false });
    expect(await receive(order(), 'lead')).toMatchObject({ ok: true, unchanged: true });
    advertised = '1.9.9';
    expect(await receive(order(advertised), 'lead')).toMatchObject({ reason: 'older-version' });
    expect(apply).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledTimes(13);
  });
});
