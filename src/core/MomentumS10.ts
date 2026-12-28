/**
 * Project Momentum S10: the capture and wake steps for an S10 binding (docs/specs/project-momentum-s10-continuation.md
 * §3, §4.1, §5, §7). MomentumCaptureService and MomentumWakeService call these only when their `s10` dependency is
 * wired and the binding is in S10 (or draining) mode; with it absent every path is exactly S7's.
 *
 * Receipt-first ordering (the Jobs and Projects requirement, F5):
 *   1. the matcher result is already in the queue line (the tailer wrote it before its cursor committed);
 *   2. the `wake-receipt` is written and must return `emitted` (a `gated:*` outcome is not a refusal: S7's way);
 *   3. the turn's `momentum-freshness` and `stop-record` are written (by the capture service);
 *   4. the queue cursor advances (the queue, once the capture returns ok).
 */
import crypto from 'node:crypto';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { TurnEndEvent } from './MomentumTurnEndQueue.js';
import { resolveReceipt, s10EpisodeKey, type ReceiptResult, type TurnScan } from './MomentumWakeReceipt.js';
import { MomentumDeliveryLedger, type Reservation } from './MomentumDeliveryReservation.js';
import { chainEvidence, ownerTurnHoldUntil, type S10Config } from './MomentumContinuation.js';
import type { BindingMode, HoldReason } from './ProjectMomentumRecords.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { ChainLinkRecord } from './ChiefOfStaffStore.js';

export interface S10CaptureDeps {
  /** `projectMomentum.enabled` and the S10 gate, both read live. */
  gateOpen: () => boolean;
  machineId: string;
  ledger: MomentumDeliveryLedger;
  config: () => S10Config;
  /**
   * The binding's mode on this (owning, capturing) machine, decided at an episode boundary (§2): the gate, the flag and
   * the evidence (a verified rollout and cursor for Codex, a derived transcript binding for Claude).
   */
  decideMode: (conversationKey: string, e: TurnEndEvent | null, atEpisodeBoundary: boolean) => BindingMode;
  /** Write the replicated read model of the binding's reservation (gated). */
  publishReservation: (conversationKey: string) => void;
  /** §7.2 event times of the linked sources' current states (null: the source gives none). */
  eventTimes?: (sourceIds: string[]) => Promise<Map<string, number | null>>;
  /** §7.2: write a chain link into the Chief of Staff journal; `emitted` (or `disabled` / `no-project`) or the turn retries. */
  recordChainLink?: (conversationKey: string, link: ChainLinkRecord) => { outcome: string };
  /** §5: write `background-live` (or its void) for an attempt into the Chief of Staff journal. */
  recordBackgroundLive?: (conversationKey: string, attemptKey: string, isVoid: boolean) => { outcome: string };
  /** §5 owner-turn hold: was this turn opened by the owner's own message (matched against intake rows)? */
  ownerOpened?: (conversationKey: string, scan: TurnScan) => boolean;
  /** The turn-end trigger (§5): tickOne here when this machine holds the lease, else a rate-limited mesh nudge. */
  trigger?: (conversationKey: string) => void;
  /** Send-log attribution and the transcript prefix audit for a captured turn (evidence only). */
  auditSends?: (conversationKey: string, e: TurnEndEvent, scan: TurnScan) => void;
}

/** One evidence row for Momentum's feature ladder (a signal only). */
export function s10Evidence(reason: string, subject: string, context: Record<string, unknown> = {}, kind: 'held' | 'fired' = 'held'): void {
  // Evidence context carries scalars only: anything else is dropped, never stringified into the log.
  const scalars: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(context)) if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') scalars[k] = v;
  try { featureEvidence.record('projectMomentum', { kind, reason, subject, context: scalars }); } catch { /* @silent-fallback-ok: evidence is a signal; the records are the authority */ }
}

/** The binding identity a receipt carries (§3). */
export function receiptBinding(e: TurnEndEvent): { kind: 'codex-rollout'; rolloutSha: string } | { kind: 'claude-session'; claudeSessionId: string } | null {
  if (e.rolloutPath) return { kind: 'codex-rollout', rolloutSha: crypto.createHash('sha256').update(e.rolloutPath).digest('hex') };
  if (e.claudeSessionId) return { kind: 'claude-session', claudeSessionId: e.claudeSessionId };
  return null;
}

export interface ReceiptStepResult {
  ok: boolean;
  /** The freshness record's S10 fields. */
  freshness: Record<string, unknown>;
  receipt: ReceiptResult | null;
  /** The reservation this turn consumed (null: none). */
  consumed: Reservation | null;
  /** The S10 gate refused the receipt write: the S7 way for this turn (a draining binding still consumes locally). */
  gated: boolean;
}

/**
 * Steps 1-2 of the ordering, plus the local consumption: resolve the turn's scan against this machine's delivery rows,
 * write the receipt (when a backed marker landed, or the binding holds a reservation), record the `local-receipt` row,
 * and consume the reservation a clean receipt lists. Idempotent for a retried turn end (the receipt key is per turn).
 */
export function receiptStep(d: S10CaptureDeps, key: string, e: TurnEndEvent, write: (r: { type: 'wake-receipt'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => { outcome: string }, linkedProgress: boolean, now: number): ReceiptStepResult {
  const scan = e.receipt;
  const base = { turnRef: e.turnId ?? null, ...(typeof e.turnSeq === 'number' ? { turnSeq: e.turnSeq } : {}), captureMachineId: d.machineId };
  if (!scan) return { ok: true, freshness: { ...base, receiptScan: 'unknown' }, receipt: null, consumed: null, gated: false };
  const r = resolveReceipt(scan, (id) => {
    const row = d.ledger.rowFor(id);
    return row && row.bindingKey === key ? { reservationId: row.reservationId, deliveringAt: row.deliveringAt, source: row.source, adopted: row.adopted, ...(row.fencedAt !== null ? { fencedAt: row.fencedAt } : {}) } : null;
  });
  if (e.bindingMismatch) s10Evidence('binding-mismatch', key);
  r.unbacked.forEach(() => s10Evidence('unbacked-marker', key));
  if (r.episodeKeys.length && r.deliveries.length === 0) s10Evidence('episode-receipt', key);
  if (r.doubleNudge) s10Evidence('double-nudge', key, { deliveries: r.deliveries.length });
  if (r.result === 'unknown') s10Evidence('scan-unknown', key, { reason: r.unknownReason ?? 'unknown' });
  const held = d.ledger.held(key);
  const needed = r.deliveries.length > 0 || !!held;
  let gated = false;
  let open = false;
  try { open = d.gateOpen() === true; } catch { open = false; } // @silent-fallback-ok: an unreadable gate is closed: no gated wake-receipt row (the local matcher still runs)
  if (needed && !open) gated = true;
  if (needed && open) {
    const bnd = receiptBinding(e);
    if (bnd) {
      const w = write({
        type: 'wake-receipt', conversationKey: key, keyParts: ['receipt', crypto.createHash('sha256').update(`${JSON.stringify(bnd)}\u0000${scan.turnId}`).digest('hex').slice(0, 32)],
        body: {
          conversationKey: key, framework: e.framework, binding: bnd, captureMachineId: d.machineId, instarSessionId: e.instarSessionId ?? e.tmuxSession,
          turnId: scan.turnId.slice(0, 120), turnSeq: scan.turnSeq, turnOpenedAt: scan.turnOpenedAt, turnEndAt: e.at, turnEndEventId: e.id,
          deliveries: r.deliveries, episodeKeys: r.episodeKeys, linkedProgress, scan: r.result === 'unknown' ? 'unknown' : 'complete',
          ...(r.unknownReason ? { unknownReason: r.unknownReason.slice(0, 60) } : {}), at: now,
        },
      });
      if (w.outcome.startsWith('gated:')) gated = true;
      else if (w.outcome !== 'emitted') return { ok: false, freshness: base, receipt: r, consumed: null, gated: false }; // the cursor waits (R64)
    } else gated = false;
  }
  // A retried turn end: this machine already recorded this turn (its first try consumed what it listed).
  const retried = d.ledger.snapshot(key).localReceipts.some((x) => x.turnId === scan.turnId && x.captureMachineId === d.machineId);
  // The local matcher keeps running for a draining binding even with the gate closed (§4.3): local-receipt rows.
  if (held || r.deliveries.length > 0) {
    d.ledger.recordLocalReceipt(key, { turnId: scan.turnId, turnSeq: scan.turnSeq, captureMachineId: d.machineId, scan: r.result === 'unknown' ? 'unknown' : 'complete', deliveries: r.deliveries.map((x) => x.id), turnEndAt: e.at, at: now, turnOpenedAt: scan.turnOpenedAt, ...(scan.userHeads ? { userHeads: scan.userHeads.slice(0, 16) } : {}) });
  }
  let consumed: Reservation | null = null;
  if (r.result === 'received') {
    consumed = d.ledger.consume(key, r.deliveries.map((x) => x.id));
    if (!consumed && retried) {
      // A retried turn end: the reservation was consumed on the first try. Recover it for the steps that follow (a later
      // turn that merely quotes a consumed marker is not this, R70).
      const snap = d.ledger.snapshot(key).current;
      if (snap && snap.state === 'consumed' && r.deliveries.some((x) => x.id === snap.deliveryId)) consumed = snap;
    } else if (consumed) { s10Evidence('wake-receipted', key, { source: consumed.source }, 'fired'); d.publishReservation(key); }
  }
  return { ok: true, freshness: { ...base, receiptScan: needed && !gated ? (r.result === 'unknown' ? 'unknown' : 'written') : 'not-needed' }, receipt: r, consumed, gated };
}

/**
 * §7.2: write the chain link for a consumed Momentum wake whose turn made an ordered linked change. Returns false when the
 * write must be retried (the turn end then waits), true otherwise.
 */
export async function chainStep(d: S10CaptureDeps, key: string, consumed: Reservation, receipt: ReceiptResult, scan: TurnScan, e: TurnEndEvent, progressed: ReadonlyMap<string, string>, current: ReadonlyMap<string, string | null>, changeKey: string | null): Promise<boolean> {
  if (consumed.source !== 'momentum' || !d.recordChainLink || !changeKey || progressed.size === 0) return true;
  const attemptKey = consumed.aliases.find((a) => a.includes(':')) ?? null; // the Chief of Staff executor's K (an intent key)
  if (!attemptKey) return true;
  const delivered = receipt.deliveries.find((x) => x.id === consumed.deliveryId);
  if (!delivered || consumed.deliveringAt === null) return true;
  let times = new Map<string, number | null>();
  if (d.eventTimes) { try { times = await d.eventTimes([...progressed.keys()]); } catch { times = new Map(); } } // @silent-fallback-ok: no event time is chain-order-unknown (ordinary pacing), never a sooner wake
  const verdict = chainEvidence({ baseline: consumed.baseline?.fingerprints ?? null, current, eventAt: times, deliveringAt: consumed.deliveringAt, markerAt: delivered.markerAt, kind: delivered.kind, turnEndAt: e.at, skewMs: d.config().chainSkewMs });
  if (verdict !== 'chain') { if (verdict === 'chain-order-unknown') s10Evidence('chain-order-unknown', key); return true; }
  const w = d.recordChainLink(key, { attemptKey, changeKey, turnOpenedAt: scan.turnOpenedAt !== null ? new Date(scan.turnOpenedAt).toISOString() : null, turnEndAt: new Date(e.at).toISOString() });
  if (w.outcome === 'emitted') { s10Evidence('chain-link', key, {}, 'fired'); return true; }
  return w.outcome === 'disabled' || w.outcome === 'no-project';
}

/** The previous open stall's close, given this turn end (§7.4). */
export function closeStallFor(prev: Record<string, unknown> | null, turn: { at: number; consumed: Reservation | null; receipt: ReceiptResult | null; ownerOpened: boolean; holdReason: HoldReason | null }): Record<string, unknown> | null {
  const st = prev?.stall as Record<string, unknown> | undefined;
  if (!st || st.state !== 'open' || typeof st.turnEndAt !== 'number') return null;
  if (turn.consumed && turn.receipt) {
    const d = turn.receipt.deliveries.find((x) => x.id === turn.consumed!.deliveryId);
    if (d) return { ...st, state: 'answered', closedAt: d.markerAt, latencyMs: Math.max(0, d.markerAt - (st.turnEndAt as number)), kind: d.kind, holdReason: turn.holdReason ?? 'none', source: turn.consumed.source };
  }
  if (turn.ownerOpened) return { ...st, state: 'owner-resumed', closedAt: turn.at };
  return { ...st, state: 'resolved', closedAt: turn.at };
}

/** The S10 episode key for a turn end (F7). */
export function episodeKeyForTurn(key: string, e: TurnEndEvent): string {
  // A scan without an open turn reports "unknown". The queue id survives replay and restart.
  const id = e.turnId;
  return s10EpisodeKey(key, typeof id === 'string' && id.trim() && id !== 'unknown' ? id : e.id);
}

/** §5 owner-turn hold for a captured turn (null: none). */
export function ownerHoldFor(d: S10CaptureDeps, key: string, scan: TurnScan | undefined, stopAt: number): { ownerOpened: boolean; until: number | null } {
  let ownerOpened = false;
  if (scan && d.ownerOpened) { try { ownerOpened = d.ownerOpened(key, scan) === true; } catch { ownerOpened = false; } } // @silent-fallback-ok: an unreadable intake row is not owner-opened (no hold; the wake goes out as before)
  return { ownerOpened, until: ownerTurnHoldUntil(ownerOpened, stopAt, d.config()) };
}

/** The latest wake intent for a delivery id across a project's episodes (S10 settles intents of closed episodes too). */
export function wakeIntentById(entries: ReadonlyArray<MomentumUnionEntry>, key: string, id: string): Record<string, unknown> | null {
  let best: { hlc: { physical: number; logical: number }; b: Record<string, unknown> } | null = null;
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical: number; logical: number } };
    if (d.recordType !== 'wake-intent' || d.conversationKey !== key || d.writerRole !== 'server' || !d.body || d.body.id !== id || !d.hlc) continue;
    if (!best || d.hlc.physical > best.hlc.physical || (d.hlc.physical === best.hlc.physical && d.hlc.logical > best.hlc.logical)) best = { hlc: d.hlc, b: d.body };
  }
  return best?.b ?? null;
}

/** The newest replicated read model of a binding's reservation (other machines read this; the owner's ledger decides). */
export function replicatedReservation(entries: ReadonlyArray<MomentumUnionEntry>, key: string): Record<string, unknown> | null {
  let best: { hlc: { physical: number; logical: number }; b: Record<string, unknown> } | null = null;
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical: number; logical: number } };
    if (d.recordType !== 'delivery-reservation' || d.conversationKey !== key || d.writerRole !== 'server' || !d.body || !d.hlc) continue;
    if (!best || d.hlc.physical > best.hlc.physical || (d.hlc.physical === best.hlc.physical && d.hlc.logical > best.hlc.logical)) best = { hlc: d.hlc, b: d.body };
  }
  return best?.b ?? null;
}

/** Every receipt for a project listing a delivery id (the lease holder's view; replicated). */
export function receiptsListing(entries: ReadonlyArray<MomentumUnionEntry>, key: string, id: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown> };
    if (d.recordType !== 'wake-receipt' || d.conversationKey !== key || !d.body) continue;
    // Only a complete scan is a receipt: an unknown scan lists what it saw but proves nothing (R79), never consumed.
    if (d.body.scan !== 'complete') continue;
    const ds = d.body.deliveries as Array<{ id?: unknown }> | undefined;
    if (Array.isArray(ds) && ds.some((x) => x.id === id)) out.push(d.body);
  }
  return out;
}

/** A binding's mode as the replicated read model shows it to the lease holder (`s7` when none: S10 needs the record). */
export function replicatedMode(entries: ReadonlyArray<MomentumUnionEntry>, key: string): BindingMode {
  const r = replicatedReservation(entries, key);
  return r && (r.mode === 's10' || r.mode === 'draining') ? r.mode : 's7';
}
