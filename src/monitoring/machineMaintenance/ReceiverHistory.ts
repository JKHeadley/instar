/**
 * Which machine received the owner's Telegram messages when (docs/specs/machine-self-maintenance.md,
 * Part C). A message stands only in the log of the machine that received it, so a machine that
 * does not answer may hold a word nobody read, but only if it led since its log was last read.
 *
 * The lead moves by exactly one epoch at a time, so a handover this machine slept through shows
 * as a missing number. The other machines' records fill such holes; one that stays open counts
 * as "it may have led".
 */

import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from '../../core/hostSemaphoreCore.js';

/** One stretch of epochs without a hole under one holder, and when it was seen first and last. */
export interface LeadStretch { holder: string; epochFrom: number; epochTo: number; from: number; to: number }

const MAX_STRETCHES = 1_500;
const SAVE_EVERY_MS = 5 * 60_000;

export function observeLead(rows: LeadStretch[], epoch: number, holder: string, now: number): LeadStretch[] {
  const last = rows.at(-1);
  if (last && epoch < last.epochTo) return rows; // an older view; the lead never goes back
  if (last && last.holder === holder && epoch <= last.epochTo + 1) return [...rows.slice(0, -1), { ...last, epochTo: epoch, to: now }];
  return [...rows, { holder, epochFrom: epoch, epochTo: epoch, from: now, to: now }].slice(-MAX_STRETCHES);
}

/**
 * False when nothing speaks for `machine` having led between `since` and `until`: no record names
 * it, and no number is missing there. That nobody kept a record before the first one is no sign
 * against a machine; that the first holder may have led before is.
 */
export function mayHaveLed(machine: string, since: number, until: number, rows: readonly LeadStretch[]): boolean {
  if (!rows.length) return true;
  const meets = (from: number, to: number) => from < until && to > since;
  const seenBefore = (epoch: number) => Math.max(-Infinity, ...rows.filter((r) => r.epochTo < epoch).map((r) => r.to));
  const seenAfter = (epoch: number) => Math.min(Infinity, ...rows.filter((r) => r.epochFrom > epoch).map((r) => r.from));
  let reached = Infinity;
  for (const r of [...rows].sort((a, b) => a.epochFrom - b.epochFrom)) {
    if (r.epochFrom > reached + 1 && meets(seenBefore(r.epochFrom), seenAfter(r.epochFrom - 1))) return true;
    reached = reached === Infinity ? r.epochTo : Math.max(reached, r.epochTo);
  }
  // It may have led from when the one before was last seen until somebody saw the next one lead.
  return rows.some((r) => r.holder === machine && meets(seenBefore(r.epochFrom), seenAfter(r.epochTo)));
}

/** One machine and how much of it was read just now. */
export interface ReadMachine {
  id: string;
  /** Where its message log begins; null without one. Left out: no answer, or not all of it. */
  from?: number | null;
}

export function parseStretches(v: unknown): LeadStretch[] {
  if (!Array.isArray(v)) return [];
  return v.filter((r): r is LeadStretch => !!r && typeof r === 'object' && typeof (r as LeadStretch).holder === 'string'
    && [(r as LeadStretch).epochFrom, (r as LeadStretch).epochTo, (r as LeadStretch).from, (r as LeadStretch).to].every((n) => Number.isFinite(n)));
}

interface Kept { lead: LeadStretch[]; /** Per yes: until when each machine's words were read in full and allowed it. */ read: { grantId: string; until: Record<string, number> } | null }

/** This agent's own record on this machine. */
export class ReceiverHistory {
  private kept: Kept;
  private savedAt = 0;

  constructor(private readonly file: string, private readonly lead: () => { epoch: number; holder: string | null }, private readonly now: () => number = Date.now) {
    let raw: Partial<Kept> = {};
    try { raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as Partial<Kept>; } catch { /* @silent-fallback-ok — nothing kept yet, or damaged: then nothing is known, and a silent machine blocks */ }
    this.kept = { lead: parseStretches(raw?.lead), read: raw?.read && typeof raw.read.grantId === 'string' && raw.read.until ? raw.read : null };
  }

  /** On every change of the lead, and once a minute. */
  observe(): void {
    const { epoch, holder } = this.lead();
    if (!holder || !Number.isFinite(epoch) || epoch <= 0) return;
    const before = this.kept.lead;
    this.kept.lead = observeLead(before, epoch, holder, this.now());
    const last = before.at(-1);
    if (!last || last.epochTo !== epoch || last.holder !== holder || this.now() - this.savedAt >= SAVE_EVERY_MS) this.save();
  }

  stretches(): LeadStretch[] { return this.kept.lead; }

  /** After a check that ended in yes: these machines' words up to `at` are read. */
  noteRead(grantId: string, machines: string[], at: number): void {
    const until = this.kept.read?.grantId === grantId ? { ...this.kept.read.until } : {};
    for (const m of machines) until[m] = Math.max(until[m] ?? 0, at);
    this.kept.read = { grantId, until };
    this.save();
  }

  /**
   * Which machines may hold a word of the owner since `since` that nobody read, and which are read
   * in full. A machine counts as read from where its log begins (or from where it was read before);
   * for the rest nothing may speak for its having led. `untracked`: not read in full, and part of
   * the time lies before anybody kept a record. That stops nothing; it is written down.
   */
  coverage(machines: ReadMachine[], since: number, grant: { grantId: string; recordedAt: number }, others: LeadStretch[][]): { open: string[]; full: string[]; untracked: string[] } {
    this.observe();
    const rows = [...this.kept.lead, ...others.flat()];
    // The record of who led is older than any yes; one that starts later has lost something.
    const first = Math.min(Infinity, ...rows.map((r) => r.from));
    const lost = first > grant.recordedAt;
    const until = this.kept.read?.grantId === grant.grantId ? this.kept.read.until : {};
    const open: string[] = [];
    const full: string[] = [];
    const untracked: string[] = [];
    // One that led and was taken out of the group received his messages too.
    const gone = [...new Set(rows.map((r) => r.holder))].filter((h) => !machines.some((m) => m.id === h)).map((id): ReadMachine => ({ id }));
    for (const m of [...machines, ...gone]) {
      const base = Math.max(since, until[m.id] ?? -Infinity);
      if (m.from !== undefined && m.from !== null && m.from <= base) full.push(m.id);
      else if (lost || mayHaveLed(m.id, base, m.from ?? Infinity, rows)) open.push(m.id);
      else if (base < first) untracked.push(m.id);
    }
    return { open, full, untracked };
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      atomicWriteFileSync(this.file, JSON.stringify(this.kept), { mode: 0o600, operation: 'ReceiverHistory.save' });
      this.savedAt = this.now();
    } catch { /* @silent-fallback-ok — tried again within minutes; what was not kept shows as a hole, which blocks */ }
  }
}
