/** Bound a coordinator's intentional wait for one operator-nominated verification group. */
export const ROUTINE_MAIN_GRACE_MS = 5 * 60_000;
export const PREFERRED_PEER_OFFER_MS = 2_000;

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
}

export function parseRoutineMainDispatchPolicy(raw: unknown): RoutineMainDispatchPolicy | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as { enabled?: unknown; groupPr?: unknown; expectedReadyAt?: unknown; preferredPeerMachineId?: unknown; reserveOrdinaryForPreferredPeer?: unknown; allowPeerStackOnLocal?: unknown };
  if (value.enabled !== true) return null;
  const groupPr = typeof value.groupPr === 'number' && Number.isSafeInteger(value.groupPr) && value.groupPr > 0
    ? value.groupPr : null;
  const preferredPeerMachineId = typeof value.preferredPeerMachineId === 'string'
    && /^[a-zA-Z0-9_-]+$/.test(value.preferredPeerMachineId) ? value.preferredPeerMachineId : null;
  if (!groupPr && !preferredPeerMachineId) return null;
  const expectedReadyAt = typeof value.expectedReadyAt === 'string' ? Date.parse(value.expectedReadyAt) : NaN;
  return { groupPr, preferredPeerMachineId,
    ...(preferredPeerMachineId && value.reserveOrdinaryForPreferredPeer === true ? { reserveOrdinaryForPreferredPeer: true } : {}),
    allowPeerStackOnLocal: !!preferredPeerMachineId && value.allowPeerStackOnLocal === true,
    expectedReadyAt: Number.isFinite(expectedReadyAt) ? expectedReadyAt : null };
}

export function routineMainGroupLatestStart(oldestUnverifiedAt: number, mainStartLimitMs: number, suspectLimitMs: number): number {
  return oldestUnverifiedAt + Math.min(
    mainStartLimitMs - FULL_RUN_BUDGET_MS,
    suspectLimitMs - 2 * FULL_RUN_BUDGET_MS,
  );
}
