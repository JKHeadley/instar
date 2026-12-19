import type { PeerStatus, PeerTarget, RemoteMarker } from './peer.js';
import { LOAD_REPORT_MAX_AGE_MS, LOAD_THRESHOLDS, memoryPressureReason, type MachineLoadReport } from '../core/machineLoadReport.js';

export type PeerSlotChoice = 0 | 1 | 'legacy' | null;

type Reservation = Pick<RemoteMarker, 'slotId' | 'attemptId' | 'machineId' | 'state'>;

/** A sending marker may already own a child. Never infer a free slot from a lost response. */
export function availablePeerSlot(peer: Pick<PeerTarget, 'slots' | 'machineId'>, status: PeerStatus,
  queue: readonly { remote?: Reservation }[]): PeerSlotChoice {
  const ours = queue.flatMap(e => e.remote?.machineId === peer.machineId ? [e.remote] : []);
  if (status.enabled === false || status.draining) return null;
  if (peer.slots !== 2) return ours.length || status.inFlight || status.slotBusy ? null : 'legacy';
  const slots = status.slots;
  if (!slots || slots.length !== 2 || status.smallPeerTrial || ours.length >= 2) return null;
  if (ours.some(m => m.slotId === undefined || m.state !== 'accepted')) return null;
  let free: 0 | 1 | null = null;
  for (const id of [0, 1] as const) {
    const slot = slots.find(s => s.slotId === id);
    if (!slot) return null;
    const m = ours.find(r => r.slotId === id);
    if (m) {
      if (!slot.busy || slot.inFlight?.attemptId !== m.attemptId) return null;
    } else if (slot.inFlight) return null;
    else if (!slot.busy && !slot.draining && free === null) free = id;
  }
  if (status.inFlight && !ours.some(m => m.attemptId === status.inFlight?.attemptId)) return null;
  if (status.slotBusy && !ours.length) return null;
  return free;
}

/** Reserve the measured per-run disk floor and check physical memory before either child starts.
 * Fresh available bytes are checked separately on each offer. */
export function slotCapacity(r: MachineLoadReport | null, diskBytes: number, occupied: 0 | 1): boolean {
  const GiB = 1024 ** 3;
  if (!r || !Number.isFinite(r.sampleAgeMs) || r.sampleAgeMs < 0 || r.sampleAgeMs > LOAD_REPORT_MAX_AGE_MS
    || (r.verdict !== 'ok' && r.verdict !== 'elevated') || r.testRunnerSaturated !== false
    || r.heavyWork === 'deny' || r.acceptingWork === false || r.memoryPressured !== false
    || r.swapActive !== false || r.memPressureNative !== 'normal' || memoryPressureReason(r) !== null) return false;
  const { totalMemBytes: total, memAvailablePct: pct, cores, loadPerCore: load, cpuIdlePctWindow: idle } = r;
  if (!total || !Number.isSafeInteger(total) || pct == null || !Number.isFinite(pct) || pct < 0 || pct > 100
    || !cores || !Number.isSafeInteger(cores) || cores < 2
    || load == null || !Number.isFinite(load) || load < 0 || load >= LOAD_THRESHOLDS.saturatedLoadPerCore
    || idle == null || !Number.isFinite(idle) || idle < LOAD_THRESHOLDS.saturatedCpuIdlePct || idle > 100) return false;
  return Number.isSafeInteger(diskBytes) && diskBytes >= (occupied + 1) * 32 * GiB && total >= 28 * GiB;
}

/** The same available-byte measure as runLoadSample. Do not charge resident
 * applications twice. Only account for observed draw after a sibling acquired
 * its suite lease. A concurrent or unobserved start reserves both budgets. */
export function pairMemoryFloor(baseline: number | undefined, available: number): number {
  const GiB = 1024 ** 3;
  const charged = baseline !== undefined && Number.isSafeInteger(baseline) && baseline >= 28 * GiB
    ? Math.max(0, Math.min(12 * GiB, baseline - available)) : 0;
  return 28 * GiB - charged;
}

/** Only the worker can attest to exit. Do not mistake an idle sibling for the target. */
export function peerAttemptExited(status: PeerStatus, m: Pick<RemoteMarker, 'slotId' | 'attemptId'>): boolean {
  if (m.slotId === undefined) return status.inFlight === null && status.slotBusy === false;
  if (status.enabled === false || status.slots?.length !== 2 || status.inFlight?.attemptId === m.attemptId) return false;
  const own = status.slots.find(s => s.slotId === m.slotId);
  const other = status.slots.find(s => s.slotId === (m.slotId === 0 ? 1 : 0));
  return !!own && !!other && own.vacant === true && own.inFlight === null && other.inFlight?.attemptId !== m.attemptId;
}
