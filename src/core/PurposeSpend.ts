/**
 * Project Momentum S11: the purpose review's spend (docs/specs/project-momentum-s11-purpose-review.md §12, F7).
 *
 * The four purpose components use the parent's `momentum-spend` blocks (10-cent fenced blocks under the agent-wide spend
 * key), counted apart from the judge and wait-check. One rule is added so a successor always sees every call a holder
 * made:
 * - Calls run one at a time, each under a per-call ceiling (30 cents); a larger call is refused so the caller splits it.
 * - Before each call the holder writes reservations for that ceiling. On a pool of several the call is submitted only
 *   after every other paired machine without a `machine-away` record acknowledges holding them in its committed replica
 *   (`purposeSpendHeld`). If the acknowledgements do not all arrive within 60 seconds the call is not submitted, the pass
 *   makes no further calls, and the reservation stays counted as spent. A pool of one needs only local durability.
 * - After the call, the reservation is settled with the real cost: a settled cost can lower a reservation, never raise
 *   it, and a charge above the reservation is returned as an overrun for the slot record.
 * - Today's spend is seeded from the complete union: an unsettled reservation counts as spent in full (takeover).
 *
 * The total cap is a hard ceiling; a component never spends another component's share.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { MOMENTUM_SPEND_KEY } from './ProjectMomentumRecords.js';
import { PURPOSE_COMPONENTS, PER_CALL_CEILING_CENTS, type PurposeComponent } from './PurposeReviewRecords.js';

export const PURPOSE_BLOCK_CENTS = 10;
/** How long the holder waits for every peer's acknowledgement (a starting value, Fixed limits). */
export const SPEND_ACK_TIMEOUT_MS = 60_000;

export interface PurposeSpendBlock {
  day: string; blockId: string; holder: string; component: PurposeComponent;
  reservedCents: number; usedCents: number | null; settled: boolean;
}

export interface PurposeSpendDeps {
  holder: string;
  emit: (recordKey: string, body: PurposeSpendBlock) => { outcome: string };
  readUnion: () => MomentumUnionRead;
  /** Each component's cap in cents (from the config split, already clamped within the total). */
  capCents: (c: PurposeComponent) => number;
  /** The total daily ceiling (projectMomentum.purposeReview.llm.maxDailyCents). */
  totalCapCents: () => number;
  /** Every other PAIRED machine (from the registry) without a machine-away record. Empty on a pool of one. */
  peersToAck: () => string[];
  /** Ask one peer whether its committed replica holds these blocks (the `purposeSpendHeld` mesh command). */
  askPeerHeld: (machineId: string, args: { day: string; blockIds: string[] }) => Promise<boolean>;
  now?: () => number;
  ackTimeoutMs?: number;
  perCallCeilingCents?: number;
  /** Day boundary for the spend count; default the UTC date, as the parent ledger. */
  dayOf?: (ms: number) => string;
}

export type SpendCallResult<T> =
  | { kind: 'ran'; result: T; costCents: number | null; overrunCents: number }
  | { kind: 'refused'; reason: 'budget' | 'spend-unknown' | 'over-ceiling' | 'spend-not-replicated' | 'stopped' | 'write-failed' };

export function purposeSpendKey(day: string, blockId: string): string { return `momentum-spend:${day}:${blockId}`; }
const isPurpose = (c: unknown): c is PurposeComponent => typeof c === 'string' && (PURPOSE_COMPONENTS as ReadonlyArray<string>).includes(c);

/** Today's purpose spend per component from a union read: an unsettled block counts in full. Null when incomplete. */
export function purposeSpendFromUnion(read: MomentumUnionRead, day: string): Map<PurposeComponent, number> | null {
  if (!read.complete) return null;
  const latest = new Map<string, { body: PurposeSpendBlock; ord: number }>();
  for (const e of read.entries) {
    const d = e.data as { recordType?: string; recordKey?: string; conversationKey?: string; body?: Partial<PurposeSpendBlock>; hlc?: { physical?: number; logical?: number } };
    if (d.recordType !== 'momentum-spend' || d.conversationKey !== MOMENTUM_SPEND_KEY || typeof d.recordKey !== 'string') continue;
    const b = d.body;
    if (!b || b.day !== day || !isPurpose(b.component) || typeof b.reservedCents !== 'number') continue;
    const ord = (d.hlc?.physical ?? 0) * 1_000 + (d.hlc?.logical ?? 0);
    const prev = latest.get(d.recordKey);
    if (!prev || ord >= prev.ord) latest.set(d.recordKey, { body: b as PurposeSpendBlock, ord });
  }
  const out = new Map<PurposeComponent, number>();
  for (const { body } of latest.values()) {
    const cost = body.settled && typeof body.usedCents === 'number' ? Math.min(body.usedCents, body.reservedCents) : body.reservedCents;
    out.set(body.component, (out.get(body.component) ?? 0) + Math.max(0, cost));
  }
  return out;
}

export class PurposeSpendLedger {
  private day: string | null = null;
  private spent = new Map<PurposeComponent, number>();
  private chain: Promise<unknown> = Promise.resolve();
  /** Set when a reservation could not be made visible: the pass makes no further calls. */
  stopped = false;

  constructor(private readonly d: PurposeSpendDeps) {}

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }
  private dayOf(ms: number): string { return this.d.dayOf ? this.d.dayOf(ms) : new Date(ms).toISOString().slice(0, 10); }

  private ensureDay(): boolean {
    const day = this.dayOf(this.now());
    if (this.day === day) return true;
    const seeded = purposeSpendFromUnion(this.d.readUnion(), day);
    if (!seeded) return false;
    this.spent = seeded; this.day = day;
    return true;
  }

  spentToday(c: PurposeComponent): number | null { return this.ensureDay() ? (this.spent.get(c) ?? 0) : null; }
  totalToday(): number | null { return this.ensureDay() ? [...this.spent.values()].reduce((a, b) => a + b, 0) : null; }

  /** A new pass: clear the stop (called at the start of each slot's pass). Today's spend is re-seeded on the next use. */
  beginPass(): void { this.stopped = false; this.day = null; }

  /** Run one model call under a reservation. Calls are serialized: never two in flight. */
  runCall<T>(component: PurposeComponent, call: () => Promise<{ result: T; costCents: number | null }>, ceilingCents?: number): Promise<SpendCallResult<T>> {
    const next = this.chain.then(() => this.runOne(component, call, ceilingCents));
    this.chain = next.catch(() => undefined); // @silent-fallback-ok: the chain only orders calls; each call's own result carries its failure
    return next;
  }

  private async runOne<T>(component: PurposeComponent, call: () => Promise<{ result: T; costCents: number | null }>, ceilingCents?: number): Promise<SpendCallResult<T>> {
    if (this.stopped) return { kind: 'refused', reason: 'stopped' };
    const ceiling = this.d.perCallCeilingCents ?? PER_CALL_CEILING_CENTS;
    const want = ceilingCents ?? ceiling;
    if (!(want > 0) || want > ceiling) return { kind: 'refused', reason: 'over-ceiling' };
    if (!this.ensureDay()) return { kind: 'refused', reason: 'spend-unknown' };
    const blocks = Math.ceil(want / PURPOSE_BLOCK_CENTS);
    const reserve = blocks * PURPOSE_BLOCK_CENTS;
    const spentC = this.spent.get(component) ?? 0;
    const total = [...this.spent.values()].reduce((a, b) => a + b, 0);
    if (spentC + reserve > this.d.capCents(component) || total + reserve > this.d.totalCapCents()) return { kind: 'refused', reason: 'budget' };
    const day = this.day as string;
    const written: PurposeSpendBlock[] = [];
    for (let i = 0; i < blocks; i++) {
      const body: PurposeSpendBlock = { day, blockId: crypto.randomUUID(), holder: this.d.holder, component, reservedCents: PURPOSE_BLOCK_CENTS, usedCents: null, settled: false };
      let outcome = 'error';
      try { outcome = this.d.emit(purposeSpendKey(day, body.blockId), body).outcome; } catch (err) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.spend.reserve', primary: 'Write a purpose-review spend reservation', fallback: 'Refuse the call', reason: `reservation write threw: ${safeFailureClass(err)}`, impact: 'This purpose-review model call is not made; its project reads as couldn\'t check.' });
        outcome = 'error';
      }
      if (outcome !== 'emitted') {
        // Whatever was written stays counted (the safe side); nothing is submitted.
        this.spent.set(component, (this.spent.get(component) ?? 0) + written.length * PURPOSE_BLOCK_CENTS);
        return { kind: 'refused', reason: 'write-failed' };
      }
      written.push(body);
    }
    this.spent.set(component, spentC + reserve);
    // Pool of several: every possible successor must already hold the reservation before the call is submitted.
    const peers = this.d.peersToAck();
    if (peers.length > 0) {
      const ids = written.map((b) => b.blockId);
      const ok = await this.allAck(peers, { day, blockIds: ids });
      if (!ok) {
        this.stopped = true;
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.spend.ack', primary: 'Every paired machine acknowledges a spend reservation before the call', fallback: 'Make no further calls this pass; keep the reservation counted as spent', reason: `not every peer acknowledged within ${(this.d.ackTimeoutMs ?? SPEND_ACK_TIMEOUT_MS) / 1000}s`, impact: 'The remaining projects in this review pass read as couldn\'t check (spend not replicated).' }, 'ack');
        return { kind: 'refused', reason: 'spend-not-replicated' };
      }
    }
    // A call that throws leaves its blocks unsettled: the provider may have charged, so they count in full (the safe side).
    const res = await call();
    const cost = typeof res.costCents === 'number' && Number.isFinite(res.costCents) && res.costCents >= 0 ? res.costCents : null;
    const overrun = cost !== null && cost > reserve ? cost - reserve : 0;
    this.settle(component, written, cost);
    return { kind: 'ran', result: res.result, costCents: cost, overrunCents: overrun };
  }

  private async allAck(peers: string[], args: { day: string; blockIds: string[] }): Promise<boolean> {
    const timeout = this.d.ackTimeoutMs ?? SPEND_ACK_TIMEOUT_MS;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const deadline = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), timeout); (timer as { unref?: () => void }).unref?.(); });
    const asks = Promise.all(peers.map((m) => this.d.askPeerHeld(m, args).then((v) => v === true, () => false))).then((all) => all.every(Boolean));
    try { return await Promise.race([asks, deadline]); } finally { if (timer) clearTimeout(timer); }
  }

  /** Spread the real cost over the call's blocks: a block's used amount never exceeds its reservation. Unknown cost keeps it in full. */
  private settle(component: PurposeComponent, blocks: PurposeSpendBlock[], cost: number | null): void {
    if (cost === null) return; // unknown cost: leave the blocks unsettled, so they count in full everywhere
    let left = cost;
    for (const b of blocks) {
      const used = Math.min(b.reservedCents, Math.max(0, left));
      left -= used;
      const body: PurposeSpendBlock = { ...b, usedCents: used, settled: true };
      let outcome = 'error';
      try { outcome = this.d.emit(purposeSpendKey(b.day, b.blockId), body).outcome; } catch (err) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.spend.settle', primary: 'Write a settled purpose-review spend block', fallback: 'Keep the block counted in full', reason: `settlement write threw: ${safeFailureClass(err)}`, impact: 'Unused reservation stays counted as spent, so the daily cap is reached sooner (the safe side).' });
        outcome = 'error';
      }
      if (outcome === 'emitted' && this.day === b.day) this.spent.set(component, Math.max(0, (this.spent.get(component) ?? 0) - (b.reservedCents - used)));
    }
  }
}

/**
 * The receiving side of `purposeSpendHeld`: answer from this machine's own committed replica whether every named block
 * is held. No model, no write. A read failure answers not-held, so the holder makes no unseen call.
 */
export function purposeSpendHeldHandler(readUnion: () => MomentumUnionRead): (cmd: unknown) => { held: boolean; missing: string[] } {
  return (cmd) => {
    const c = (cmd ?? {}) as { day?: unknown; blockIds?: unknown };
    const ids = Array.isArray(c.blockIds) ? c.blockIds.filter((x): x is string => typeof x === 'string').slice(0, 64) : [];
    if (typeof c.day !== 'string' || ids.length === 0) return { held: false, missing: ids };
    const read = readUnion();
    const have = new Set<string>();
    for (const e of read.entries) {
      const d = e.data as { recordType?: string; conversationKey?: string; body?: { day?: unknown; blockId?: unknown } };
      if (d.recordType === 'momentum-spend' && d.conversationKey === MOMENTUM_SPEND_KEY && d.body?.day === c.day && typeof d.body.blockId === 'string') have.add(d.body.blockId);
    }
    const missing = ids.filter((id) => !have.has(id));
    return { held: missing.length === 0, missing };
  };
}
