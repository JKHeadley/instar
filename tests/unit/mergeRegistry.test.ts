import { describe, it, expect } from 'vitest';
import { mergeRegistry } from '../../src/core/mergeRegistry.js';
import type { MachineRegistry, MachineRegistryEntry, LeaseRecord } from '../../src/core/types.js';

function entry(over: Partial<MachineRegistryEntry> & { lastSeen: string }): MachineRegistryEntry {
  return {
    name: 'm', status: 'active', role: 'standby',
    pairedAt: '2026-05-27T00:00:00.000Z',
    ...over,
  } as MachineRegistryEntry;
}

function lease(over: Partial<LeaseRecord> & { epoch: number }): LeaseRecord {
  return {
    holder: 'mA', acquiredAt: '2026-05-28T00:00:00.000Z',
    expiresAt: '2026-05-28T00:01:00.000Z', signature: 'sigA', nonce: 1,
    ...over,
  } as LeaseRecord;
}

describe('mergeRegistry', () => {
  it('reproduces + resolves the 2026-05-27 divergence: concurrent lease-bump + join', () => {
    // OURS (workstation): only machine A, but a HIGHER lease epoch (it bumped).
    const ours: MachineRegistry = {
      version: 1,
      machines: { mA: entry({ name: 'workstation', role: 'awake', lastSeen: '2026-05-28T04:02:00.000Z' }) },
      lease: lease({ holder: 'mA', epoch: 11 }),
    };
    // THEIRS (mini): BOTH machines (it joined), but a STALE lease epoch.
    const theirs: MachineRegistry = {
      version: 1,
      machines: {
        mA: entry({ name: 'workstation', role: 'awake', lastSeen: '2026-05-28T03:53:00.000Z' }),
        mB: entry({ name: 'mini', role: 'awake', lastSeen: '2026-05-28T04:01:00.000Z' }),
      },
      lease: lease({ holder: 'mA', epoch: 5 }),
    };

    const merged = mergeRegistry(ours, theirs);

    // Both machines survive (no loss — the whole point).
    expect(Object.keys(merged.machines).sort()).toEqual(['mA', 'mB']);
    // mA keeps the FRESHER view (ours, lastSeen 04:02 > 03:53).
    expect(merged.machines.mA.lastSeen).toBe('2026-05-28T04:02:00.000Z');
    // mB (only on theirs) is preserved.
    expect(merged.machines.mB.name).toBe('mini');
    // The higher lease epoch wins (11 > 5).
    expect(merged.lease?.epoch).toBe(11);
  });

  it('is order-independent (machines union + lease winner identical either way)', () => {
    const a: MachineRegistry = {
      version: 2,
      machines: { mA: entry({ lastSeen: '2026-05-28T01:00:00.000Z' }) },
      lease: lease({ epoch: 7 }),
    };
    const b: MachineRegistry = {
      version: 1,
      machines: { mB: entry({ lastSeen: '2026-05-28T02:00:00.000Z' }) },
      lease: lease({ epoch: 9, signature: 'sigB' }),
    };
    const ab = mergeRegistry(a, b);
    const ba = mergeRegistry(b, a);
    expect(Object.keys(ab.machines).sort()).toEqual(Object.keys(ba.machines).sort());
    expect(ab.lease?.epoch).toBe(ba.lease?.epoch);
    expect(ab.lease?.epoch).toBe(9);
    expect(ab.version).toBe(2); // max
  });

  it('same holder, same epoch, same nonce: signature bytes break the tie deterministically', () => {
    const a: MachineRegistry = { version: 1, machines: {}, lease: lease({ epoch: 4, signature: 'aaa' }) };
    const b: MachineRegistry = { version: 1, machines: {}, lease: lease({ epoch: 4, signature: 'zzz' }) };
    expect(mergeRegistry(a, b).lease?.signature).toBe('zzz');
    expect(mergeRegistry(b, a).lease?.signature).toBe('zzz'); // identical regardless of order
  });

  it('same holder, same epoch: the higher nonce (latest re-sign) wins even when the older record has the larger signature', () => {
    const older = lease({ epoch: 4, nonce: 100, signature: 'zzz-older', expiresAt: '2026-05-28T04:00:00.000Z' });
    const newer = lease({ epoch: 4, nonce: 200, signature: 'aaa-newer', expiresAt: '2026-05-28T00:01:00.000Z' });
    const a: MachineRegistry = { version: 1, machines: {}, lease: older };
    const b: MachineRegistry = { version: 1, machines: {}, lease: newer };
    // A shortened planned-restart window (newer, earlier expiry) beats the long window it replaced.
    expect(mergeRegistry(a, b).lease?.signature).toBe('aaa-newer');
    expect(mergeRegistry(b, a).lease?.signature).toBe('aaa-newer');
  });

  it('a tombstone (expiresAt = now, higher nonce) beats the lease it superseded', () => {
    const live = lease({ epoch: 6, nonce: 10, signature: 'zz-live', expiresAt: '2026-05-28T02:00:00.000Z' });
    const tomb = lease({ epoch: 6, nonce: 11, signature: 'aa-tomb', expiresAt: '2026-05-28T00:00:00.000Z' });
    const r = mergeRegistry({ version: 1, machines: {}, lease: live }, { version: 1, machines: {}, lease: tomb });
    expect(r.lease?.signature).toBe('aa-tomb');
  });

  it('three same-epoch records merged in every order give one winner (total order)', () => {
    const a1 = lease({ epoch: 5, holder: 'mA', nonce: 1, signature: 'z1' });
    const a2 = lease({ epoch: 5, holder: 'mA', nonce: 2, signature: 'a2' });
    const b1 = lease({ epoch: 5, holder: 'mB', nonce: 1, signature: 'm1' });
    const recs = [a1, a2, b1];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const winners = new Set<string | undefined>();
    for (const [i, j, k] of orders) {
      const r1 = mergeRegistry({ version: 1, machines: {}, lease: recs[i] }, { version: 1, machines: {}, lease: recs[j] });
      const r2 = mergeRegistry(r1, { version: 1, machines: {}, lease: recs[k] });
      winners.add(r2.lease?.signature);
    }
    expect([...winners]).toEqual(['m1']); // mB > mA lexically at the same epoch
  });

  it('a higher epoch still wins regardless of holder, nonce or signature', () => {
    const low = lease({ epoch: 3, holder: 'mZ', nonce: 999, signature: 'zzz' });
    const high = lease({ epoch: 4, holder: 'mA', nonce: 1, signature: 'aaa' });
    expect(mergeRegistry({ version: 1, machines: {}, lease: low }, { version: 1, machines: {}, lease: high }).lease?.epoch).toBe(4);
  });

  it('revocation is sticky — a stale active entry cannot resurrect a revoked machine', () => {
    const revoked: MachineRegistry = {
      version: 1,
      machines: { mX: entry({ status: 'revoked', revokedAt: '2026-05-28T01:00:00.000Z', lastSeen: '2026-05-28T01:00:00.000Z' }) },
    };
    const staleActive: MachineRegistry = {
      version: 1,
      machines: { mX: entry({ status: 'active', lastSeen: '2026-05-28T05:00:00.000Z' }) }, // newer lastSeen!
    };
    // Even though staleActive has a LATER lastSeen, the revocation wins.
    expect(mergeRegistry(staleActive, revoked).machines.mX.status).toBe('revoked');
    expect(mergeRegistry(revoked, staleActive).machines.mX.status).toBe('revoked');
  });

  it('handles a missing lease on one or both sides', () => {
    const withLease: MachineRegistry = { version: 1, machines: {}, lease: lease({ epoch: 3 }) };
    const noLease: MachineRegistry = { version: 1, machines: {} };
    expect(mergeRegistry(withLease, noLease).lease?.epoch).toBe(3);
    expect(mergeRegistry(noLease, withLease).lease?.epoch).toBe(3);
    expect(mergeRegistry(noLease, noLease).lease).toBeUndefined();
  });

  it('same-id, no lastSeen difference → higher syncSequence wins', () => {
    const a: MachineRegistry = { version: 1, machines: { mA: entry({ lastSeen: '2026-05-28T01:00:00.000Z', syncSequence: 5 }) } };
    const b: MachineRegistry = { version: 1, machines: { mA: entry({ lastSeen: '2026-05-28T01:00:00.000Z', syncSequence: 9 }) } };
    expect(mergeRegistry(a, b).machines.mA.syncSequence).toBe(9);
  });
});
