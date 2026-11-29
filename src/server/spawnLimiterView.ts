/**
 * Governed by: Bounded Blast Radius; Verify the State, Not Its Symbol.
 *
 * The lock-free `/spawn-limiter` body (docs/specs/host-wide-spawn-cap.md D1.3 / D3), shared by
 * the route and the `/capabilities` spawn section so the two never drift. Every read is lock-free
 * (`listHolders()` + `peek()` + the cached caps view): a polled page can never push `acquire()`
 * past its lock deadline. Strings from the files are clamped before they leave the process.
 */
import os from 'node:os';

import { activeSpawnPollers } from '../core/SpawnCapIntelligenceProvider.js';
import { capacityHoldNotices } from './capacityHoldCarriers.js';
import {
  configuredSpawnAcquireMs, configuredSpawnWaitersMax, getHostSpawnSemaphore,
} from '../core/hostSpawnSemaphore.js';

/** Clamp a file-sourced string to a safe, bounded display form. */
export function clampDisplayField(s: unknown): string {
  return String(s ?? '').replace(/[^a-zA-Z0-9._:\-/ ]/g, '').slice(0, 128);
}

export function spawnLimiterView(extras: { capacityHolds?: unknown } = {}): Record<string, unknown> {
  const sem = getHostSpawnSemaphore();
  const holders = sem.listHolders();
  const peek = sem.peek();
  const shared = sem.sharedView();
  const liveInteractive = holders.filter((h) => h.lane === 'interactive').length;
  const hostname = os.hostname();
  const localHolders = holders.filter((h) => h.hostname === hostname).length;
  const cap = peek.cap;
  const ceilingFile = sem.operatorCeiling();
  return {
    cap,
    liveHolders: holders.length,
    localHolders,
    foreignHolders: holders.length - localHolders,
    available: Math.max(0, cap - holders.length),
    saturated: peek.holdersUnreadable === true || holders.length >= cap,
    waiters: activeSpawnPollers(),
    acquireMs: configuredSpawnAcquireMs(),
    waitersMax: configuredSpawnWaitersMax(),
    holdersPath: sem.getHoldersPath(),
    // F5 interactive-priority reservation (Registry First: read it, never guess).
    interactivePriority: shared
      ? { enabled: shared.ri > 0 || shared.rb > 0, ri: shared.ri, rb: shared.rb }
      : sem.status().interactivePriority,
    liveInteractive,
    liveBackground: holders.length - liveInteractive,
    // D2: capacity-hold notices this process sent (by channel and outcome) and the dedupe keys it holds.
    capacityHoldNotices: capacityHoldNotices().view(),
    // D2: replies retained on a capacity refusal and replayed by the origin recovery pass (Telegram today).
    capacityHolds: extras.capacityHolds ?? null,
    ...(peek.holdersUnreadable ? { holdersUnreadable: true } : {}),
    // D1: the host view. `ownCap` is what this process resolved; `effectiveCap` is what it enforces.
    ...(shared ? {
      effectiveCap: shared.effectiveCap,
      effectiveCapSource: shared.effectiveCapSource,
      ownCap: shared.ownCap,
      ceiling: shared.ceiling,
      hostCeiling: shared.hostCeiling,
      ceilingSource: shared.ceilingSource,
      ceilingScope: 'per-user-home',
      operatorCeiling: ceilingFile
        ? { value: ceilingFile.operatorCeiling, by: ceilingFile.by, agentId: clampDisplayField(ceilingFile.agentId), at: ceilingFile.at, ...(ceilingFile.unreadable ? { unreadable: true } : {}) }
        : null,
      // D1.2: the ceiling file is present but unreadable; the value above is the last known one (or the floor), never "no override".
      ...(shared.ceilingUnreadable ? { ceilingUnreadable: true } : {}),
      pressure: shared.pressureTier,
      // D3: refusals since this process started, by `${lane}:${reason}` (audit rows are debounced per key).
      refused: sem.refusedCounts(),
      // D1.4 / D2: `partial` whenever a live holder is undeclared, excluded or self-enforcing.
      reservation: { ri: shared.ri, rb: shared.rb, state: shared.reservationState },
      certified: shared.certification.certified,
      undeclaredHolderPids: shared.certification.undeclaredHolderPids,
      excludedHolderPids: shared.certification.excludedHolderPids,
      ownEnforcerPids: shared.certification.ownEnforcerPids,
      declarations: shared.declarations,
      foreignDeclarations: shared.foreignDeclarations,
      staleLiveDeclarations: shared.staleLiveDeclarations,
      declarationsIgnored: shared.declarationsIgnored,
      setBy: shared.setBy ? { agentId: clampDisplayField(shared.setBy.agentId), pid: shared.setBy.pid } : null,
      aboveCeiling: shared.aboveCeiling.slice(0, 16),
    } : {}),
  };
}

/**
 * The `/capabilities` spawn section: the same numbers an agent needs to answer "what limit is this
 * machine really running at?" without a second route. Lock-free, bounded, never throws.
 */
export function spawnLimiterCapabilitySummary(): Record<string, unknown> {
  try {
    const v = spawnLimiterView();
    return {
      configured: true,
      endpoints: ['GET /spawn-limiter', 'PATCH /spawn-limiter'],
      cap: v.cap,
      liveHolders: v.liveHolders,
      ...(v.effectiveCap !== undefined ? {
        effectiveCap: v.effectiveCap,
        effectiveCapSource: v.effectiveCapSource,
        ownCap: v.ownCap,
        ceiling: v.ceiling,
        certified: v.certified,
        reservation: v.reservation,
        undeclaredHolders: (v.undeclaredHolderPids as number[]).length,
        pressure: v.pressure,
        setBy: v.setBy,
      } : {}),
    };
  } catch {
    // @silent-fallback-ok: /capabilities is a read surface; a semaphore read error shows the endpoints alone rather than failing the whole capability matrix
    return { configured: true, endpoints: ['GET /spawn-limiter', 'PATCH /spawn-limiter'], readError: true };
  }
}

/**
 * The machine-care row part (D3): the number this machine runs at and whether it is certified.
 * Built independently of the maintenance (drain-rehearsal) feature, so the fleet sees it even where
 * machine maintenance is dark. Lock-free; null when the shared cap is off in this process.
 */
export function spawnCapCareSummary(): { effectiveCap: number; effectiveCapSource: string; ownCap: number; ceiling: number; certified: boolean; reservationState: 'full' | 'partial'; undeclaredHolders: number } | null {
  try {
    const v = getHostSpawnSemaphore().sharedView();
    if (!v) return null;
    return {
      effectiveCap: v.effectiveCap, effectiveCapSource: v.effectiveCapSource, ownCap: v.ownCap, ceiling: v.ceiling,
      certified: v.certification.certified, reservationState: v.reservationState,
      undeclaredHolders: v.certification.undeclaredHolderPids.length,
    };
  } catch {
    // @silent-fallback-ok: a care-page read never fails the row; the part is simply absent
    return null;
  }
}
