/** Bound a coordinator's intentional wait for one operator-nominated verification group. */
export const ROUTINE_MAIN_GRACE_MS = 5 * 60_000;
export const PREFERRED_PEER_OFFER_MS = 2_000;
/** How long an unlanded green of the first lane keeps the second waiting, from its run's end or its hand-off's: two rounds of the merge watcher, which may land it without telling the verifier. */
export const FIRST_LANE_GREEN_MS = 20 * 60_000;

// Use a conservative slot estimate for each full run, including isolation retries and finalization.
// This is an admission estimate, not a deadline that cancels a running verifier.
const FULL_RUN_BUDGET_MS = 65 * 60_000;

// Local admission only. The child decides its scope after the start, so even
// a likely short change needs the full budget until its selection is known.
export const LOCAL_MAIN_WINDOW_MS = 45 * 60_000;
export function localMainDue(now: number, oldest: number | null, unknown: boolean, baseline: boolean,
  competing: boolean, graceMs = 0): boolean {
  if (baseline || unknown) return true;
  if (oldest === null) return false;
  if (!Number.isSafeInteger(oldest) || oldest > now) return true;
  return now - oldest + (competing ? FULL_RUN_BUDGET_MS : graceMs) >= LOCAL_MAIN_WINDOW_MS;
}

export interface RoutineMainDispatchPolicy {
  groupPr: number | null;
  preferredPeerMachineId: string | null;
  reserveOrdinaryForPreferredPeer?: boolean;
  allowPeerStackOnLocal: boolean;
  expectedReadyAt: number | null;
  /** The machine that may run one independent change beside the preferred peer's. Absent: one ordinary change at a time. */
  secondLaneMachineId?: string;
  /** The program that has a second change tested on borrowed Linux machines while this machine decides (outsideRun.ts). Goes before `secondLaneMachineId`.
   * Without `reserveOrdinaryForPreferredPeer` (the preferred peer rests) there is no second lane: then a change this machine tests itself has its tests run there. */
  secondLaneOutside?: string;
  /** The program that has the test files that need a Mac run on another Mac. Absent: they run on this machine. */
  secondLaneOutsideMac?: string;
  /** The peer that may have the dependent of a change tested outside while that change is tested here or from here, and the preferred peer rests.
   * It is offered nothing else. Absent: one change at a time. */
  secondLaneOutsidePeer?: string;
  /** So many changes must wait before one of them goes outside, itself included: 2 to 5, 2 when left out. */
  secondLaneOutsideWaiting?: number;
}

export function parseRoutineMainDispatchPolicy(raw: unknown): RoutineMainDispatchPolicy | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as { enabled?: unknown; groupPr?: unknown; expectedReadyAt?: unknown; preferredPeerMachineId?: unknown; reserveOrdinaryForPreferredPeer?: unknown; allowPeerStackOnLocal?: unknown; secondLaneMachineId?: unknown; secondLaneOutside?: unknown; secondLaneOutsideMac?: unknown; secondLaneOutsidePeer?: unknown; secondLaneOutsideWaiting?: unknown };
  if (value.enabled !== true) return null;
  const groupPr = typeof value.groupPr === 'number' && Number.isSafeInteger(value.groupPr) && value.groupPr > 0
    ? value.groupPr : null;
  const preferredPeerMachineId = typeof value.preferredPeerMachineId === 'string'
    && /^[a-zA-Z0-9_-]+$/.test(value.preferredPeerMachineId) ? value.preferredPeerMachineId : null;
  if (!groupPr && !preferredPeerMachineId) return null;
  const reserve = !!preferredPeerMachineId && value.reserveOrdinaryForPreferredPeer === true;
  const second = reserve && typeof value.secondLaneMachineId === 'string' && /^[a-zA-Z0-9_-]+$/.test(value.secondLaneMachineId)
    && value.secondLaneMachineId !== preferredPeerMachineId ? value.secondLaneMachineId : null;
  const outside = preferredPeerMachineId && typeof value.secondLaneOutside === 'string' && /^\/[\w./-]+$/.test(value.secondLaneOutside) ? value.secondLaneOutside : null;
  const outsideMac = outside && typeof value.secondLaneOutsideMac === 'string' && /^\/[\w./-]+$/.test(value.secondLaneOutsideMac) ? value.secondLaneOutsideMac : null;
  const outsidePeer = outside && !reserve && typeof value.secondLaneOutsidePeer === 'string' && /^[a-zA-Z0-9_-]+$/.test(value.secondLaneOutsidePeer)
    && value.secondLaneOutsidePeer !== preferredPeerMachineId ? value.secondLaneOutsidePeer : null;
  const outsideWaiting = value.secondLaneOutsideWaiting;
  const expectedReadyAt = typeof value.expectedReadyAt === 'string' ? Date.parse(value.expectedReadyAt) : NaN;
  return { groupPr, preferredPeerMachineId,
    ...(reserve ? { reserveOrdinaryForPreferredPeer: true } : {}),
    ...(second ? { secondLaneMachineId: second } : {}),
    ...(outside ? { secondLaneOutside: outside } : {}),
    ...(outsideMac ? { secondLaneOutsideMac: outsideMac } : {}),
    ...(outsidePeer ? { secondLaneOutsidePeer: outsidePeer } : {}),
    ...(outside && Number.isInteger(outsideWaiting) && Number(outsideWaiting) >= 2 && Number(outsideWaiting) <= 5 ? { secondLaneOutsideWaiting: Number(outsideWaiting) } : {}),
    allowPeerStackOnLocal: !!preferredPeerMachineId && value.allowPeerStackOnLocal === true,
    expectedReadyAt: Number.isFinite(expectedReadyAt) ? expectedReadyAt : null };
}

export function routineMainGroupLatestStart(oldestUnverifiedAt: number, mainStartLimitMs: number, suspectLimitMs: number): number {
  return oldestUnverifiedAt + Math.min(
    mainStartLimitMs - FULL_RUN_BUDGET_MS,
    suspectLimitMs - 2 * FULL_RUN_BUDGET_MS,
  );
}
