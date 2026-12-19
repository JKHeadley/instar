import { describe, expect, it } from 'vitest';
import { availablePeerSlot, slotCapacity, pairMemoryFloor, peerAttemptExited } from '../../../src/localVerify/peerSlots.js';
import type { PeerStatus } from '../../../src/localVerify/peer.js';
import type { MachineLoadReport } from '../../../src/core/machineLoadReport.js';

describe('peer slot reservations', () => {
  const target = { machineId: 'm_peer', slots: 2 } as const;
  const remote = { machineId: target.machineId, slotId: 0, attemptId: 'a'.repeat(32), state: 'accepted' } as const;
  const first = { attemptId: remote.attemptId, pr: 3 };
  const live: PeerStatus = { inFlight: first, verifierVersion: 'v', policyHash: 'p', slotBusy: true,
    slots: [{ slotId: 0, busy: true, inFlight: first }, { slotId: 1, busy: false, inFlight: null }] };
  it('admits only the other slot for a matching live attempt', () => {
    expect(availablePeerSlot(target, live, [{ remote }])).toBe(1);
    expect(availablePeerSlot(target, live, [{ remote }, { remote: { ...remote, slotId: 1 } }])).toBeNull();
    expect(availablePeerSlot(target, live, [{ remote: { ...remote, state: 'sending' } }])).toBeNull();
    expect(availablePeerSlot(target, live, [{ remote: { ...remote, attemptId: 'b'.repeat(32) } }])).toBeNull();
    expect(availablePeerSlot(target, live, [])).toBeNull();
  });
  it('requires two-sided opt-in and refuses a fenced or incomplete report', () => {
    const old = { ...live, slots: undefined, slotBusy: false, inFlight: null };
    expect(availablePeerSlot({ machineId: target.machineId }, old, [])).toBe('legacy');
    expect(availablePeerSlot(target, old, [])).toBeNull();
    expect(availablePeerSlot(target, { ...live, enabled: false }, [{ remote }])).toBeNull();
    expect(availablePeerSlot(target, { ...live, slots: live.slots!.slice(0, 1) }, [{ remote }])).toBeNull();
  });
  it('requires positive exit on the addressed slot, regardless of sibling load', () => {
    const child = { slotId: 1, attemptId: 'b'.repeat(32) } as const;
    const status: PeerStatus = { ...live, slots: [live.slots![0], {slotId: 1, busy: true, vacant: true, inFlight: null}] };
    expect(peerAttemptExited(status, child)).toBe(true);
    expect(peerAttemptExited(status, remote)).toBe(false);
    expect(peerAttemptExited(live, child)).toBe(false);
    expect(peerAttemptExited(status, { ...child, attemptId: remote.attemptId })).toBe(false);
    expect(peerAttemptExited({ ...status, slots: undefined }, child)).toBe(false);
  });
  it('reserves the outstanding first budget and always protects the 4 GiB reserve', () => {
    const GiB = 1024 ** 3;
    expect(pairMemoryFloor(undefined, 20 * GiB)).toBe(28 * GiB);
    expect(pairMemoryFloor(30 * GiB, 31 * GiB)).toBe(28 * GiB);
    expect(pairMemoryFloor(30 * GiB, 22 * GiB)).toBe(20 * GiB);
    expect(pairMemoryFloor(30 * GiB, 16 * GiB)).toBe(16 * GiB);
    expect(pairMemoryFloor(30 * GiB, 16 * GiB - 1)).toBe(16 * GiB);
  });
  it('refuses stale, pressured and unmeasured starts and budgets both disk reservations', () => {
    const GiB = 1024 ** 3;
    const host = { sampleAgeMs: 0, verdict: 'ok', cores: 18, totalMemBytes: 48 * GiB,
      memAvailablePct: 80, memPressureNative: 'normal', memoryPressured: false, swapActive: false,
      swapUsedBytes: 0, loadPerCore: 0.5, cpuIdlePctWindow: 52, testRunnerSaturated: false } as MachineLoadReport;
    expect(slotCapacity(host, 32 * GiB, 0)).toBe(true);
    expect(slotCapacity(host, 64 * GiB - 1, 1)).toBe(false);
    expect(slotCapacity(host, 64 * GiB, 1)).toBe(true);
    expect(slotCapacity({ ...host, totalMemBytes: 28 * GiB }, 64 * GiB, 1)).toBe(true);
    expect(slotCapacity({ ...host, totalMemBytes: 28 * GiB - 1 }, 64 * GiB, 1)).toBe(false);
    for (const reading of [null, { ...host, sampleAgeMs: 61000 }, { ...host, memoryPressured: true },
      { ...host, cpuIdlePctWindow: null }, { ...host, swapActive: true }, { ...host, memAvailablePct: -1 }]) {
      expect(slotCapacity(reading, 64 * GiB, 1)).toBe(false);
    }
  });
});
