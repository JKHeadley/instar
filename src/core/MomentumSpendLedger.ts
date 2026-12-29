/**
 * Project Momentum spend blocks (docs/specs/project-momentum-registry-additions.md §1 `momentum-spend`, §4.2).
 *
 * Spend is reserved in fenced blocks of up to 10 cents before the calls that use it:
 * - A block is written as a `momentum-spend` record, and a call may use it only once the write
 *   is accepted by the journal (`emitted`). Any other outcome means no spend.
 * - A block is settled (its used amount written) when it runs out, or at the end of the pass.
 * - Today's spend is seeded from the complete momentum union before the first call: an open
 *   block, including one a previous lease holder left open, counts as fully spent. So neither a
 *   restart nor a lease move resets the day's spend. If the union can't be read completely, the
 *   ledger refuses to spend (the complete-read gate).
 * - A holder that crashed before its block replicated can lose at most one 10-cent block.
 *
 * Per-component caps are applied here, on top of Momentum's own LlmQueue caps.
 */
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { MOMENTUM_SPEND_KEY } from './ProjectMomentumRecords.js';

export type MomentumSpendComponent = 'momentum-wait-check' | 'momentum-judge';

export { MOMENTUM_SPEND_KEY };

export interface SpendBlockBody {
  day: string;
  blockId: string;
  holder: string;
  component: MomentumSpendComponent;
  reservedCents: number;
  usedCents: number | null;
  settled: boolean;
}

export interface MomentumSpendLedgerDeps {
  holder: string;
  /** Write one spend record (latest per recordKey wins). Only `emitted` counts as durable. */
  emit: (recordKey: string, body: SpendBlockBody) => { outcome: string };
  readUnion: () => MomentumUnionRead;
  capCents: (component: MomentumSpendComponent) => number;
  now?: () => number;
  blockCents?: number;
}

interface OpenBlock { body: SpendBlockBody; remaining: number }

export function spendDay(ms: number): string { return new Date(ms).toISOString().slice(0, 10); }

export function spendRecordKey(day: string, blockId: string): string { return `momentum-spend:${day}:${blockId}`; }

export class MomentumSpendLedger {
  private day: string | null = null;
  private spent = new Map<MomentumSpendComponent, number>();
  private open = new Map<MomentumSpendComponent, OpenBlock>();
  private readonly blockCents: number;

  constructor(private readonly d: MomentumSpendLedgerDeps) { this.blockCents = d.blockCents ?? 10; }

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  /** Seed today's spend from the complete union. False when the union can't be read completely. */
  private seed(day: string): boolean {
    const read = this.d.readUnion();
    if (!read.complete) return false;
    const latest = new Map<string, { body: SpendBlockBody; ord: number }>();
    for (const e of read.entries) {
      const data = e.data as { recordType?: string; recordKey?: string; body?: unknown; hlc?: { physical?: number; logical?: number } };
      if (data.recordType !== 'momentum-spend' || typeof data.recordKey !== 'string') continue;
      const b = data.body as Partial<SpendBlockBody> | undefined;
      if (!b || b.day !== day || (b.component !== 'momentum-wait-check' && b.component !== 'momentum-judge') || typeof b.reservedCents !== 'number') continue;
      const ord = (data.hlc?.physical ?? 0) * 1_000 + (data.hlc?.logical ?? 0);
      const prev = latest.get(data.recordKey);
      if (!prev || ord > prev.ord) latest.set(data.recordKey, { body: b as SpendBlockBody, ord });
    }
    this.spent = new Map();
    this.open = new Map();
    for (const { body } of latest.values()) {
      // An open block (ours from before a restart, or another holder's) counts as fully spent.
      const cost = body.settled && typeof body.usedCents === 'number' ? Math.min(body.usedCents, body.reservedCents) : body.reservedCents;
      this.spent.set(body.component, (this.spent.get(body.component) ?? 0) + Math.max(0, cost));
    }
    this.day = day;
    return true;
  }

  private ensureDay(): boolean {
    const day = spendDay(this.now());
    if (this.day === day) return true;
    return this.seed(day);
  }

  /** Spent so far today for a component, or null when it can't be known. */
  spentToday(component: MomentumSpendComponent): number | null {
    return this.ensureDay() ? (this.spent.get(component) ?? 0) : null;
  }

  /**
   * May a call costing `cents` run now? Reserves a new block when needed. False means no spend:
   * the day's spend is unknown, the cap would be passed, or the block wasn't durably written.
   */
  reserve(component: MomentumSpendComponent, cents: number): boolean {
    if (!(cents > 0) || cents > this.blockCents) return false;
    if (!this.ensureDay()) return false;
    const cur = this.open.get(component);
    if (cur && cur.remaining >= cents) return true;
    if (cur) this.settle(component);
    const spent = this.spent.get(component) ?? 0;
    const reservedCents = Math.min(this.blockCents, this.d.capCents(component) - spent);
    if (!Number.isFinite(reservedCents) || reservedCents < cents) return false;
    const day = this.day as string;
    const body: SpendBlockBody = { day, blockId: crypto.randomUUID(), holder: this.d.holder, component, reservedCents, usedCents: null, settled: false };
    let outcome = 'error';
    try { outcome = this.d.emit(spendRecordKey(day, body.blockId), body).outcome; } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.spend.reserve', primary: 'Write a spend-block reservation to the momentum journal', fallback: 'Refuse the reservation', reason: `spend-block write threw: ${err instanceof Error ? err.message : String(err)}`, impact: 'The judge call that needed this budget is skipped (no-spend-block) until a reservation can be written.' });
      outcome = 'error';
    }
    if (outcome !== 'emitted') return false;
    this.spent.set(component, spent + reservedCents);
    this.open.set(component, { body, remaining: reservedCents });
    return true;
  }

  /** A failed journal write or incomplete read is not evidence of an exhausted allowance. */
  nextAllowanceAt(component: MomentumSpendComponent, cents: number): string | undefined {
    const now = this.now();
    if (this.day !== spendDay(now) || this.d.capCents(component) - (this.spent.get(component) ?? 0) >= cents) return undefined;
    return new Date(Date.parse(this.day + 'T00:00:00Z') + 86_400_000).toISOString();
  }

  /** Capture this before awaiting the provider. A late answer cannot debit a replacement block. */
  blockId(component: MomentumSpendComponent): string | undefined { return this.open.get(component)?.body.blockId; }

  /** Record a call's cost against the open block. Call only after reserve() returned true. */
  charge(component: MomentumSpendComponent, cents: number, blockId?: string): void {
    const cur = this.open.get(component);
    if (cur && (blockId === undefined || cur.body.blockId === blockId)) cur.remaining = Math.max(0, cur.remaining - Math.max(0, cents));
  }

  /** Settle a component's open block: write what was used, and count only that as spent. */
  settle(component: MomentumSpendComponent, blockId?: string): void {
    const cur = this.open.get(component);
    if (!cur || (blockId !== undefined && cur.body.blockId !== blockId)) return;
    this.open.delete(component);
    const used = cur.body.reservedCents - cur.remaining;
    const body: SpendBlockBody = { ...cur.body, usedCents: used, settled: true };
    let outcome = 'error';
    try { outcome = this.d.emit(spendRecordKey(body.day, body.blockId), body).outcome; } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.spend.settle', primary: 'Write the settled spend block to the momentum journal', fallback: 'Keep the block counted in full', reason: `spend settlement write threw: ${err instanceof Error ? err.message : String(err)}`, impact: 'Unused budget from this block stays counted as spent for the day, so the daily cap is reached sooner (the safe side).' });
      outcome = 'error';
    }
    // Only a durable settlement lowers the count; otherwise the block stays counted in full, the safe side.
    if (outcome === 'emitted' && this.day === body.day) this.spent.set(component, Math.max(0, (this.spent.get(component) ?? 0) - cur.remaining));
  }

  /** End of a pass: settle every open block. */
  settleAll(): void { for (const c of [...this.open.keys()]) this.settle(c); }

  /** Drop in-memory state (on losing the lease); the next use re-seeds from the union. */
  reset(): void { this.day = null; this.spent = new Map(); this.open = new Map(); }
}
