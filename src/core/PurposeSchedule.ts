/**
 * Project Momentum S11: the purpose review's slots (docs/specs/project-momentum-s11-purpose-review.md §1, §2, F1).
 *
 * Pure and model-free. The review adds no scheduler: these functions say which slots are due for the lease holder's
 * Momentum pass to run. Times are computed in the frozen zone (the `purpose-timezone` entry on `momentum-state`), so a
 * change to `config.timezone` takes effect only at the next daily boundary as computed in the old zone, and every
 * machine names folders the same way.
 */
import type { SlotKind } from './PurposeReviewRecords.js';

export const DEFAULT_ZONE = 'America/Los_Angeles';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The local calendar parts of an instant in a zone. Falls back to the default zone for an unknown zone name. */
export function localParts(ms: number, zone: string): { y: number; m: number; d: number; hh: number; mm: number } {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  } catch {
    // @silent-fallback-ok: an unknown zone name reads as the shared default zone (S8 uses the same default)
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  }
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), hh: Number(p.hour) % 24, mm: Number(p.minute) };
}

/** `YYYYMMDD` for an instant's local date. */
export function localDate8(ms: number, zone: string): string {
  const p = localParts(ms, zone);
  return `${p.y}${String(p.m).padStart(2, '0')}${String(p.d).padStart(2, '0')}`;
}

/** The instant of a local wall-clock time (`HH:MM`) on a local date (y, m, d) in a zone. DST gaps resolve forward. */
export function zonedInstant(y: number, m: number, d: number, hhmm: string, zone: string): number {
  const [hh, mm] = hhmm.split(':').map(Number);
  let guess = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 3; i++) {
    const p = localParts(guess, zone);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm);
    const want = Date.UTC(y, m - 1, d, hh, mm);
    if (asUtc === want) return guess;
    guess += want - asUtc;
  }
  return guess;
}

/** The most recent scheduled instant of a local time at or before `now`. */
export function lastOccurrence(now: number, hhmm: string, zone: string): number {
  for (let back = 0; back < 3; back++) {
    const p = localParts(now - back * DAY, zone);
    const t = zonedInstant(p.y, p.m, p.d, hhmm, zone);
    if (t <= now) return t;
  }
  return now - DAY;
}

/** The next scheduled instant of a local time strictly after `now`. */
export function nextOccurrence(now: number, hhmm: string, zone: string): number {
  for (let fwd = 0; fwd < 3; fwd++) {
    const p = localParts(now + fwd * DAY, zone);
    const t = zonedInstant(p.y, p.m, p.d, hhmm, zone);
    if (t > now) return t;
  }
  return now + DAY;
}

export interface TimezoneEntry { zone: string; effectiveFrom: number }

/**
 * The zone in force at `at` (§1 Time zone). Entries are the frozen `purpose-timezone` records; the newest entry whose
 * effectiveFrom is at or before `at` wins. With none, the configured zone (or the default).
 */
export function zoneAt(at: number, entries: ReadonlyArray<TimezoneEntry>, configured: string | null | undefined): string {
  const live = entries.filter((e) => e.effectiveFrom <= at).sort((a, b) => b.effectiveFrom - a.effectiveFrom);
  return live[0]?.zone ?? (configured || DEFAULT_ZONE);
}

/**
 * When `config.timezone` differs from the frozen zone, the entry to record: the new zone, effective from the next daily
 * boundary as computed in the OLD zone, so no day is split across two zones. Null when nothing changed or a change is
 * already recorded.
 */
export function plannedZoneChange(now: number, entries: ReadonlyArray<TimezoneEntry>, configured: string | null | undefined, dailyAt: string): TimezoneEntry | null {
  const want = configured || DEFAULT_ZONE;
  const newest = [...entries].sort((a, b) => b.effectiveFrom - a.effectiveFrom)[0];
  if (newest && newest.zone === want) return null;
  const current = zoneAt(now, entries, newest ? newest.zone : want);
  if (!newest && current === want) return { zone: want, effectiveFrom: 0 }; // first freeze: the configured zone, from always
  if (current === want) return null;
  return { zone: want, effectiveFrom: nextOccurrence(now, dailyAt, current) };
}

export interface SlotPlan {
  slotId: string;
  kind: SlotKind;
  scheduledAt: number;
  windowStart: number;
  windowEnd: number;
  timezone: string;
  /** The daily folder's date (`YYYYMMDD`): the scheduled slot's local date in the frozen zone (§7). */
  folderDate?: string;
  /** Missed slots coalesced into this one, or a repeated date after a zone change. */
  coalesced?: 'missed-slots' | 'date-collision';
  collidingDate?: string;
  coalescedSlotIds?: string[];
}

export interface PriorSlots {
  /** The previous daily full review's evidence window end (published or finalized), or null on the first run. */
  lastDailyWindowEnd: number | null;
  /** The previous window check's (or daily review's) window end, or null. */
  lastWindowEnd: number | null;
  lastSelfCheckAt: number | null;
  /** Slot ids already run (claimed, complete, skipped or coalesced): never run twice for the same window (§2). */
  ranSlotIds: ReadonlySet<string>;
  /** Folder dates already finalized: a slot falling on one publishes no folder of its own (§1 A date that repeats). */
  finalizedDates: ReadonlySet<string>;
}

export interface ScheduleConfig { dailyAt: string; windowsAt: ReadonlyArray<string>; selfCheckHours: number }

const hhmmId = (ms: number, zone: string) => { const p = localParts(ms, zone); return `${String(p.hh).padStart(2, '0')}${String(p.mm).padStart(2, '0')}`; };

/** Slot ids are stable across lease moves: the kind and the scheduled local date and time in the frozen zone. */
export function slotIdFor(kind: SlotKind, scheduledAt: number, zone: string): string {
  if (kind === 'daily') return `daily-${localDate8(scheduledAt, zone)}`;
  if (kind === 'window') return `window-${localDate8(scheduledAt, zone)}-${hhmmId(scheduledAt, zone)}`;
  return `self-${localDate8(scheduledAt, zone)}-${hhmmId(scheduledAt, zone)}`;
}

/**
 * The daily slot due now, or null. Missed daily slots are coalesced into one visible window (never replayed one by
 * one); the window is the whole period since the previous full review's window end (§2). A scheduled date whose folder
 * is already finalized publishes nothing of its own and is coalesced into the next daily slot (§1, case 100).
 */
export function dueDailySlot(now: number, prior: PriorSlots, cfg: ScheduleConfig, zone: string): SlotPlan | null {
  const scheduledAt = lastOccurrence(now, cfg.dailyAt, zone);
  const slotId = slotIdFor('daily', scheduledAt, zone);
  if (prior.ranSlotIds.has(slotId)) return null;
  const folderDate = localDate8(scheduledAt, zone);
  const windowStart = prior.lastDailyWindowEnd ?? scheduledAt - DAY;
  const plan: SlotPlan = { slotId, kind: 'daily', scheduledAt, windowStart, windowEnd: scheduledAt, timezone: zone, folderDate };
  if (prior.finalizedDates.has(folderDate)) {
    // The date repeats (a zone change): no second folder under that name. Its window rolls into the next daily slot.
    return { ...plan, coalesced: 'date-collision', collidingDate: folderDate, folderDate: undefined };
  }
  // More than one daily boundary passed since the last full review: one coalesced window, visibly.
  if (prior.lastDailyWindowEnd !== null && scheduledAt - prior.lastDailyWindowEnd > DAY + HOUR) {
    const missed: string[] = [];
    for (let t = scheduledAt - DAY; t > prior.lastDailyWindowEnd + HOUR; t -= DAY) missed.push(slotIdFor('daily', lastOccurrence(t, cfg.dailyAt, zone), zone));
    return { ...plan, coalesced: 'missed-slots', coalescedSlotIds: missed.slice(0, 31) };
  }
  return plan;
}

/** The window check due now, or null (§2). A window judges only what changed since the previous check or review. */
export function dueWindowSlot(now: number, prior: PriorSlots, cfg: ScheduleConfig, zone: string): SlotPlan | null {
  const candidates = cfg.windowsAt.map((w) => lastOccurrence(now, w, zone)).filter((t) => now - t < DAY).sort((a, b) => b - a);
  const scheduledAt = candidates[0];
  if (scheduledAt === undefined) return null;
  const daily = lastOccurrence(now, cfg.dailyAt, zone);
  if (daily > scheduledAt) return null; // the evening's full review is the newer slot
  const slotId = slotIdFor('window', scheduledAt, zone);
  if (prior.ranSlotIds.has(slotId)) return null;
  const start = Math.max(prior.lastWindowEnd ?? 0, prior.lastDailyWindowEnd ?? 0) || scheduledAt - 4 * HOUR;
  const skipped = candidates.slice(1).filter((t) => t > start && !prior.ranSlotIds.has(slotIdFor('window', t, zone)));
  return {
    slotId, kind: 'window', scheduledAt, windowStart: start, windowEnd: scheduledAt, timezone: zone,
    ...(skipped.length ? { coalesced: 'missed-slots' as const, coalescedSlotIds: skipped.map((t) => slotIdFor('window', t, zone)) } : {}),
  };
}

/** The model-free self-check due now, every `selfCheckHours` (§9). */
export function dueSelfCheck(now: number, prior: PriorSlots, cfg: ScheduleConfig, zone: string): SlotPlan | null {
  const every = cfg.selfCheckHours * HOUR;
  const scheduledAt = Math.floor(now / every) * every;
  const slotId = slotIdFor('self-check', scheduledAt, zone);
  if (prior.ranSlotIds.has(slotId)) return null;
  if (prior.lastSelfCheckAt !== null && scheduledAt <= prior.lastSelfCheckAt) return null;
  return { slotId, kind: 'self-check', scheduledAt, windowStart: prior.lastSelfCheckAt ?? scheduledAt - every, windowEnd: scheduledAt, timezone: zone };
}

/** Is a local hour inside the waking-hours window (07:00 to 23:00 by default)? */
export function inWakingHours(ms: number, zone: string, w: { start: number; end: number }): boolean {
  const h = localParts(ms, zone).hh;
  return w.start <= w.end ? h >= w.start && h < w.end : h >= w.start || h < w.end;
}

// ── The eligible set (§1 Nothing to review, §2, F1) ──────────────────────────────────────────────────────────────

export interface RegistryProject {
  conversationKey: string;
  title: string;
  lifecycle: 'active' | 'paused' | 'closed' | 'finished' | 'merged';
  priority: 'high' | 'normal' | 'low';
}

export interface EligibleSet {
  projects: string[];
  /** Projects whose evidence could not be read while the set was worked out: they are in the set, as couldn't-check. */
  unreadable: string[];
  /** True only when the set is empty AND every read succeeded: only then is the slot recorded as skipped. */
  skip: boolean;
}

/**
 * The eligible set, model-free (§1): a daily slot takes every active project plus every closed or paused project with
 * trusted evidence of new work since the previous full review; a window check takes projects with new shipped or
 * in-progress evidence, High priority projects and the last review's flagged ones. The standing project is never
 * counted. An evidence reader that fails puts its project in the set (couldn't check) and the slot is not skipped.
 */
export function eligibleSet(
  kind: 'daily' | 'window',
  projects: ReadonlyArray<RegistryProject>,
  hasNewEvidence: (conversationKey: string) => boolean | null,
  opts: { standingKey: string | null; flaggedByLastReview?: ReadonlySet<string> },
): EligibleSet {
  const out: string[] = [];
  const unreadable: string[] = [];
  for (const p of projects) {
    if (opts.standingKey && p.conversationKey === opts.standingKey) continue;
    let ev: boolean | null;
    try { ev = hasNewEvidence(p.conversationKey); } catch { ev = null; } // @silent-fallback-ok: a failed read is recorded as unreadable, which keeps the slot running (couldn't check), never skipped
    const active = p.lifecycle === 'active';
    if (kind === 'daily') {
      if (active) { out.push(p.conversationKey); if (ev === null) unreadable.push(p.conversationKey); continue; }
      if (ev === null) { out.push(p.conversationKey); unreadable.push(p.conversationKey); continue; }
      if (ev) out.push(p.conversationKey);
      continue;
    }
    const flagged = opts.flaggedByLastReview?.has(p.conversationKey) === true;
    if (ev === null) { out.push(p.conversationKey); unreadable.push(p.conversationKey); continue; }
    if (ev || (active && (p.priority === 'high' || flagged))) out.push(p.conversationKey);
  }
  return { projects: out, unreadable, skip: out.length === 0 && unreadable.length === 0 };
}

/**
 * Urgency order (§5 Model calls): owner priority, then the deliverable due soonest, then the previous verdict (drifted
 * and unconfirmed first). The standing project's self-review is ordered first by the caller.
 */
export function byUrgency<T extends { priority: 'high' | 'normal' | 'low'; nextDueAt: number | null; previousVerdict: string | null }>(rows: ReadonlyArray<T>): T[] {
  const pr = { high: 0, normal: 1, low: 2 } as const;
  const prevRank = (v: string | null) => (v === 'drifted' ? 0 : v === 'partly' ? 1 : v === 'couldnt-check' || v === 'unreachable' || v === null ? 2 : v === 'no-delivery-observed' || v === 'not-started' ? 3 : 4);
  return [...rows].sort((a, b) => pr[a.priority] - pr[b.priority]
    || (a.nextDueAt ?? Number.MAX_SAFE_INTEGER) - (b.nextDueAt ?? Number.MAX_SAFE_INTEGER)
    || prevRank(a.previousVerdict) - prevRank(b.previousVerdict));
}

/**
 * Group projects into calls by measured input size (§5): each call stays within the model's input limit and the
 * per-call ceiling. No fixed count per call applies. A project too large on its own gets a call of its own.
 */
export function groupBySize<T>(rows: ReadonlyArray<T>, sizeOf: (r: T) => number, maxInput: number): T[][] {
  const groups: T[][] = [];
  let cur: T[] = []; let curSize = 0;
  for (const r of rows) {
    const s = Math.max(0, sizeOf(r));
    if (cur.length && curSize + s > maxInput) { groups.push(cur); cur = []; curSize = 0; }
    cur.push(r); curSize += s;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/** The overdue measure for the coverage route (§9 Health checks): how long past its scheduled time the next slot is. */
export function overdueMs(now: number, nextSlotAt: number | null): number | null {
  return nextSlotAt === null ? null : Math.max(0, now - nextSlotAt);
}
