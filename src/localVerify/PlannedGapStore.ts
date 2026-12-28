/**
 * Governed by: Structure > Willpower; Signal vs. Authority; Never Silently Cut the Data a Decision Depends On.
 *
 * Planned gaps: a declared window on one test machine during which Local Verify admits no new
 * verify run, so a booked job (a fixture window, an archive recheck) can have the machine.
 *
 * Why a record: automatic verifier admission leaves no gap of its own. A main going healthy is
 * followed by the next PR run within about a second, so a booking written as "at main terminal"
 * cannot land. The record states the window ahead of time and the dispatcher honours it.
 *
 * Files (machine-local, one writer: the session that books machine turns, through one helper):
 *   `<stateDir>/state/local-verify/planned-gaps.json`       `{ "gaps": [ ... ] }`, written atomically
 *   `<stateDir>/state/local-verify/planned-gaps.log.jsonl`  every change, appended
 *
 * The parts here:
 *   - Record: `book` refuses an overlapping window on the same machine and stores how the window
 *     was sized (`durationMinutes`, `durationSource`, `marginMinutes`) and the drain basis.
 *   - Expiry: a gap stops binding at `endAt` with no action; `release` ends it earlier at its
 *     `releasedAt` (never later than `endAt`); `prune` drops rows ended more than 7 days ago.
 *   - Approval: a gap binds only when its approval message resolves, was delivered, came from the
 *     configured booking session (and machine, when one is configured), its first line is exactly
 *     `BOOK <id>`, it names the exact gap id, machine, window and drain start, and the window is
 *     still the size it was booked at. `holdsMain: true` additionally needs a separate basis message
 *     from the configured Chief session (never the booking session) whose first line is
 *     `HOLD-MAIN <id>`. Overlapping or duplicate rows bind neither. Anything else is ignored and logged, so a
 *     hand-written gap that nobody booked never holds the queue.
 *   - Decision: `decideAdmission` is the pure function the dispatcher calls at each admission
 *     decision; `PlannedGapStore.isAdmissionBlocked` feeds it the binding gaps read fresh from disk.
 *   - Daily alarm: more than 240 minutes of gaps on one machine in one day is REPORTED
 *     (`alarm: true`), never refused.
 *   - Size and spacing: a window is at most 30 minutes (a longer one is refused at booking and
 *     does not bind if written by hand), and one booker's gap may not start within 10 minutes of
 *     the end of that booker's previous gap on the same machine unless the later gap carries the
 *     Chief's basis message (the same check `holdsMain` uses). Both keep a booker from turning a
 *     test machine into a standing hold that starves the queue.
 *
 * The dispatcher's own part (LocalVerifyService: rechecking before a local start and before a
 * peer reservation, writing one `planned-gap-deferred` audit row per gap, PR and head) lives with
 * the dispatcher; this module only reads those rows back for the visibility route
 * (`readPlannedGapDeferrals`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { isSafeFileId } from '../core/safeFileId.js';
import { maybeRotateJsonlSegment } from '../utils/jsonl-rotation.js';

// ── Constants ─────────────────────────────────────────────────────────────

export const PLANNED_GAP_LIMITS = Object.freeze({
  /** Rows whose effective end is older than this are pruned. */
  pruneAfterMs: 7 * 24 * 60 * 60_000,
  /** A machine with more than this many gap minutes in one day raises the reported alarm. */
  dailyAlarmMinutes: 240,
  /** Expected run length used when the caller gives none (the design's 60-minute default). */
  defaultExpectedRunMs: 60 * 60_000,
  /** Drain lead used when the booking names no drain start. */
  defaultDrainLeadMs: 60 * 60_000,
  /** At most this many rows in the file; a booking past it is refused. */
  maxGaps: 500,
  /** Longest window one booking may hold (duration plus margin); a longer one is refused and never binds. */
  maxWindowMs: 30 * 60_000,
  /**
   * One booker's next gap on a machine may not start sooner than this after the end of its
   * previous gap there, unless the later gap carries the Chief's basis message.
   */
  minGapBetweenOwnBookingsMs: 10 * 60_000,
  /** Text longer than this is refused at booking, never cut. */
  purposeChars: 300,
  labelChars: 200,
  /** A write lock older than this was left by a crashed helper call and is cleared once. */
  lockStaleMs: 5 * 60_000,
  /** Fields echoed back from a malformed row are cut to this length in the view. */
  ignoredEchoChars: 100,
  /** The change log rotates at this size; this many old segments are kept. */
  logMaxBytes: 1024 * 1024,
  logKeepSegments: 3,
  /** How much of the Local Verify audit log's tail the deferral reader scans. */
  deferralTailBytes: 512 * 1024,
  maxDeferralRows: 200,
});

/** The audit event the dispatcher writes when a gap holds back a PR run (one row per gap, PR and head). */
export const PLANNED_GAP_DEFERRED_EVENT = 'planned-gap-deferred';

export const PLANNED_GAP_ID_RE = /^PG-[A-Za-z0-9._-]{1,80}$/;
const MACHINE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

// ── Types ─────────────────────────────────────────────────────────────────

export interface PlannedGap {
  id: string;
  machine: string;
  /** ISO times. The window is [startAt, endAt); the drain is [drainFrom, startAt). */
  startAt: string;
  endAt: string;
  drainFrom: string;
  /** False by default: main stays eligible during the drain and the window. */
  holdsMain: boolean;
  purpose: string;
  bookedBy: string;
  approvalMessageId: string;
  /** Required when `holdsMain` is true: the Chief's basis message naming this exact record. */
  chiefBasisMessageId: string | null;
  /** The booked job's duration in minutes, and where that number came from (measured or declared). */
  durationMinutes: number;
  durationSource: string;
  /** The stated margin added to the duration; `endAt - startAt = durationMinutes + marginMinutes`. */
  marginMinutes: number;
  /** Where `drainFrom` came from (for example the measured run times of the PRs queued at booking). */
  drainBasis: string;
  createdAt: string;
  releasedAt: string | null;
}

/** What the approval resolver returns for a message id, or null when it does not resolve. */
export interface ResolvedApproval {
  delivered: boolean;
  fromSession: string | null;
  fromMachine: string | null;
  body: string;
}
export type ApprovalResolver = (messageId: string) => ResolvedApproval | null;

/**
 * Who may approve. `bookerSession` absent ⇒ no gap binds (fail closed). `bookerMachine` and
 * `chiefSession`, when set, must match the approving message's machine and the basis message's
 * sender session.
 */
export interface PlannedGapPolicy {
  bookerSession: string | null;
  bookerMachine?: string | null;
  chiefSession?: string | null;
}

export type GapValidation = { binding: true } | { binding: false; reason: string };

/** The policy from a `monitoring.localVerify.plannedGaps` config value (anything else ⇒ no gap binds). */
export function parsePlannedGapPolicy(raw: unknown): PlannedGapPolicy {
  const pg = raw && typeof raw === 'object' ? raw as { bookerSession?: unknown; bookerMachine?: unknown; chiefSession?: unknown } : undefined;
  const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
  return { bookerSession: str(pg?.bookerSession), bookerMachine: str(pg?.bookerMachine), chiefSession: str(pg?.chiefSession) };
}

export interface BookInput {
  id: string;
  machine: string;
  startAt: string | number;
  /** Optional: when given it must equal startAt + durationMinutes + marginMinutes. */
  endAt?: string | number;
  /** Optional: defaults to startAt minus 60 minutes (basis `default-60-minutes`). */
  drainFrom?: string | number;
  drainBasis?: string;
  holdsMain?: boolean;
  purpose: string;
  bookedBy: string;
  approvalMessageId: string;
  chiefBasisMessageId?: string | null;
  durationMinutes: number;
  durationSource: string;
  marginMinutes: number;
}

export type BookResult =
  | { ok: true; gap: PlannedGap; binding: GapValidation; daily: DailyGapMinutes }
  | { ok: false; reason: string; detail?: string; conflictWith?: string };

export type ReleaseResult =
  | { ok: true; gap: PlannedGap; clamped: boolean }
  | { ok: false; reason: string };

export interface AdmissionQuery {
  machine: string;
  /** Milliseconds since the epoch. */
  now: number;
  /** When the candidate run is expected to finish (ms). Absent ⇒ now + 60 minutes. */
  expectedFinishAt?: number;
  /** A `main` verify: never blocked by a gap unless that gap holds main. */
  isMain?: boolean;
  /**
   * Held only during the window, never by the drain before it: a ladder car (the highest PR label
   * level) is never held longer than the gap itself.
   */
  windowOnly?: boolean;
}

export type AdmissionDecision =
  | { blocked: false; recordError?: string }
  | { blocked: true; gapId: string; phase: 'window' | 'drain'; startAt: string; endAt: string; purpose: string };

export interface DailyGapMinutes {
  machine: string;
  day: string;
  minutes: number;
  /** Reported, never refused: more than 240 minutes in the day. */
  alarm: boolean;
  gapIds: string[];
}

export type GapState = 'live' | 'draining' | 'upcoming' | 'ended';

export interface ListedGap extends PlannedGap {
  state: GapState;
  /** min(endAt, releasedAt), the moment the gap stops binding. */
  effectiveEndAt: string;
}

export interface GapList {
  /** Binding gaps that are live, draining or upcoming. */
  gaps: ListedGap[];
  /** Rows that would be live or upcoming but do not bind, with the reason. */
  ignored: Array<{ id: string; machine: string; startAt: string; endAt: string; purpose: string; reason: string }>;
  /** Set when the record file cannot be read or parsed: nothing in it binds, and that is shown. */
  recordError: string | null;
}

export interface PlannedGapDeferral {
  ts: string | null;
  gapId: string;
  pr: number | null;
  head: string | null;
}

// ── Pure helpers ──────────────────────────────────────────────────────────

function ms(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || v.length === 0 || v.length > 64) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

/** An ISO time with a `Z` or a numeric offset; the only time form a stored row may carry. */
const ISO_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/** A stored time: an ISO string only (no numbers, no local-time forms). */
function isoMs(v: unknown): number | null {
  if (typeof v !== 'string' || !ISO_TIME_RE.test(v)) return null;
  return ms(v);
}

/** A booking input time: a millisecond number, or an ISO string with `Z` or an offset (never a local-time form). */
function inputMs(v: unknown): number | null {
  return typeof v === 'number' ? ms(v) : isoMs(v);
}

/** Booking text: refused when longer than `max` (after trimming), never silently cut. */
function tooLong(raw: unknown, max: number): boolean {
  return typeof raw === 'string' && raw.trim().length > max;
}

function iso(t: number): string {
  return new Date(t).toISOString();
}

function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Is this row well formed (every field the decision reads parses)? */
export function isWellFormedGap(g: unknown): g is PlannedGap {
  if (!g || typeof g !== 'object' || Array.isArray(g)) return false;
  const r = g as Record<string, unknown>;
  if (typeof r.id !== 'string' || !PLANNED_GAP_ID_RE.test(r.id)) return false;
  if (typeof r.machine !== 'string' || !MACHINE_RE.test(r.machine)) return false;
  const s = isoMs(r.startAt);
  const e = isoMs(r.endAt);
  const d = isoMs(r.drainFrom);
  if (s === null || e === null || d === null || e <= s || d > s) return false;
  if (typeof r.holdsMain !== 'boolean') return false;
  if (typeof r.purpose !== 'string') return false;
  if (r.releasedAt !== null && isoMs(r.releasedAt) === null) return false;
  return true;
}

/** The moment a gap stops binding: endAt, or its release time when that is earlier. */
export function effectiveEndMs(g: PlannedGap): number {
  const end = ms(g.endAt)!;
  const rel = g.releasedAt === null ? null : ms(g.releasedAt);
  return rel === null ? end : Math.min(rel, end);
}

/** The forms of an ISO time a message body may use to name it (with or without milliseconds). */
function timeForms(v: string): string[] {
  const t = ms(v);
  if (t === null) return [v];
  const full = iso(t);
  const forms = new Set([v, full]);
  if (full.endsWith('.000Z')) forms.add(`${full.slice(0, -5)}Z`);
  return [...forms];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Does `body` name `token` as a whole token? Not preceded by a token character (letters, digits,
 * `_ . : -`; so `rack:peer1` does not name `peer1`), and not followed
 * by one: `PG-a` is not found in `PG-ab`, nor `m_peer1` in `m_peer10`. A `.` or `:` right after
 * the token counts as a boundary only when no token character follows it, so a sentence may end
 * with the token ("on m_peer1.") but `PG-a.b` does not name `PG-a`.
 */
export function bodyHasToken(body: string, token: string): boolean {
  if (!token) return false;
  const re = new RegExp(`(?<![A-Za-z0-9_.:-])${escapeRe(token)}(?=$|[^A-Za-z0-9_.:-]|[.:](?![A-Za-z0-9_-]))`);
  return re.test(body);
}

/**
 * The approval's decision, stated as the message's first line and nothing else: `BOOK <id>` for a booking,
 * `HOLD-MAIN <id>` for the Chief's basis to hold `main`. A message that only mentions the gap (a
 * question, a refusal, a cancellation, a conditional "BOOK <id> only if ...") does not count.
 */
export type ApprovalAction = 'BOOK' | 'HOLD-MAIN';

export function bodyHasActionLine(body: string, action: ApprovalAction, id: string): boolean {
  if (typeof body !== 'string' || !id) return false;
  // Only the first non-empty line decides, so a reply that quotes an earlier decision further down
  // (a refusal, a cancellation) never counts.
  const first = body.split('\n').find((l) => l.trim().length > 0) ?? '';
  return new RegExp(`^[ \t]*${action}[ \t]+${escapeRe(id)}[ \t\r]*$`).test(first);
}

/** Does this body decide (first line) and name the exact gap id, machine, window and drain start? */
export function bodyNamesGap(body: string, g: Pick<PlannedGap, 'id' | 'machine' | 'startAt' | 'endAt' | 'drainFrom'>, action: ApprovalAction = 'BOOK'): boolean {
  if (typeof body !== 'string' || body.length === 0) return false;
  if (!bodyHasActionLine(body, action, g.id)) return false;
  if (!bodyHasToken(body, g.id) || !bodyHasToken(body, g.machine)) return false;
  // The window and the drain start: the drain is when the hold begins, so the approval covers it too.
  if (![g.startAt, g.endAt, g.drainFrom].every((t) => timeForms(t).some((f) => body.includes(f)))) return false;
  // Every time the message names must be one of the row's three: a row edited so that two of its
  // times coincide (for example the drain start moved onto the window start) leaves the message's
  // original time unaccounted for, and does not bind.
  const allowed = new Set([g.startAt, g.endAt, g.drainFrom].map((t) => ms(t)));
  const named = body.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})/g) ?? [];
  return named.every((t) => allowed.has(ms(t)));
}

function safeResolve(resolver: ApprovalResolver, id: string): ResolvedApproval | null {
  try {
    const r = resolver(id);
    if (!r || typeof r !== 'object') return null;
    return r;
  } catch {
    return null; // @silent-fallback-ok — an approval that cannot be read is an unresolved approval: the gap does not bind
  }
}

/**
 * Does this gap bind? Pure over the resolver. The approval must resolve, be delivered, come from
 * the booking session (and machine, when configured), and name the exact gap id, machine, drain start and
 * window. `holdsMain: true` also needs the Chief's basis message, under the same checks.
 */
export function validateGap(g: unknown, resolver: ApprovalResolver, policy: PlannedGapPolicy): GapValidation {
  if (!isWellFormedGap(g)) return { binding: false, reason: 'malformed' };
  if (!policy.bookerSession) return { binding: false, reason: 'no-booking-session-configured' };
  // The window must still be the size it was booked at: an edited start or end does not bind.
  const sized = typeof g.durationMinutes === 'number' && typeof g.marginMinutes === 'number'
    ? Math.round((g.durationMinutes + g.marginMinutes) * 60_000) : NaN;
  if (ms(g.endAt)! - ms(g.startAt)! !== sized) return { binding: false, reason: 'window-size-mismatch' };
  // A window longer than the limit (a row written by hand, or booked before the limit) never binds.
  if (sized > PLANNED_GAP_LIMITS.maxWindowMs) return { binding: false, reason: 'window-too-long' };
  if (typeof g.approvalMessageId !== 'string' || !isSafeFileId(g.approvalMessageId)) return { binding: false, reason: 'no-approval-id' };
  const a = safeResolve(resolver, g.approvalMessageId);
  if (!a) return { binding: false, reason: 'approval-unresolved' };
  if (a.delivered !== true) return { binding: false, reason: 'approval-not-delivered' };
  if (a.fromSession !== policy.bookerSession) return { binding: false, reason: 'approval-wrong-sender' };
  if (policy.bookerMachine && a.fromMachine !== policy.bookerMachine) return { binding: false, reason: 'approval-wrong-machine' };
  if (!bodyNamesGap(a.body, g)) return { binding: false, reason: 'approval-body-mismatch' };
  if (g.holdsMain) {
    const why = chiefBasisRefusal(g, resolver, policy);
    if (why) return { binding: false, reason: why };
  }
  return { binding: true };
}

/**
 * The Chief's basis check, shared by `holdsMain` and the spacing exception: null when the gap's
 * `chiefBasisMessageId` resolves, was delivered from the configured Chief session (never the
 * booking session), and its first line is `HOLD-MAIN <id>` naming the gap's machine and times.
 */
export function chiefBasisRefusal(g: PlannedGap, resolver: ApprovalResolver, policy: PlannedGapPolicy): string | null {
  // The Chief of Staff's decision alone: with no Chief session configured, nobody can approve it,
  // and the booking message can never stand in for the Chief's basis.
  if (!policy.chiefSession) return 'chief-not-configured';
  if (policy.chiefSession === policy.bookerSession) return 'chief-same-as-booker';
  const basisId = g.chiefBasisMessageId;
  if (typeof basisId !== 'string' || !isSafeFileId(basisId)) return 'chief-basis-missing';
  if (basisId === g.approvalMessageId) return 'chief-basis-same-as-approval';
  const c = safeResolve(resolver, basisId);
  if (!c || c.delivered !== true) return 'chief-basis-unresolved';
  if (c.fromSession !== policy.chiefSession) return 'chief-basis-wrong-sender';
  if (!bodyNamesGap(c.body, g, 'HOLD-MAIN')) return 'chief-basis-body-mismatch';
  return null;
}

/**
 * Is `later` too close after `earlier`? Same machine, same booker, both open, and `later` starts
 * at or after `earlier`'s effective end but less than `minGapBetweenOwnBookingsMs` after it.
 */
export function tooSoonAfterOwnGap(earlier: { machine: string; bookedBy: unknown; end: number; start: number }, later: { machine: string; bookedBy: unknown; start: number }): boolean {
  if (earlier.machine !== later.machine) return false;
  if (typeof earlier.bookedBy !== 'string' || earlier.bookedBy !== later.bookedBy) return false;
  if (earlier.end <= earlier.start) return false; // released at or before its start: it never opened
  const spacing = later.start - earlier.end;
  return spacing >= 0 && spacing < PLANNED_GAP_LIMITS.minGapBetweenOwnBookingsMs;
}

/**
 * The admission decision, pure. `gaps` must already be the BINDING gaps (see validateGap).
 *  - During [startAt, effectiveEnd): blocked.
 *  - During [drainFrom, startAt): blocked unless expectedFinishAt <= startAt (60 minutes assumed
 *    when the caller gives no estimate).
 *  - Before drainFrom: blocked only when the caller's own estimate runs past startAt.
 *  - At or after effectiveEnd (endAt, or an earlier releasedAt): not blocked.
 *  - A gap released at or before its startAt never opens: no window and no drain.
 *  - A `main` verify is never blocked unless the gap holds main.
 *  - `windowOnly` (a ladder car): only the window blocks, never the drain.
 * With several gaps, the first blocking one in start order is named.
 */
export function decideAdmission(gaps: readonly PlannedGap[], q: AdmissionQuery): AdmissionDecision {
  const known = typeof q.expectedFinishAt === 'number' && Number.isFinite(q.expectedFinishAt) ? q.expectedFinishAt : null;
  const expected = known ?? q.now + PLANNED_GAP_LIMITS.defaultExpectedRunMs;
  const ordered = gaps
    .filter((g) => isWellFormedGap(g) && g.machine === q.machine)
    .sort((a, b) => ms(a.startAt)! - ms(b.startAt)!);
  for (const g of ordered) {
    if (q.isMain === true && g.holdsMain !== true) continue;
    const start = ms(g.startAt)!;
    const drain = ms(g.drainFrom)!;
    const end = effectiveEndMs(g);
    if (q.now >= end) continue;
    // Released at or before its start: the window never opens, so there is no drain either.
    if (end <= start) continue;
    const blocked = { blocked: true as const, gapId: g.id, startAt: g.startAt, endAt: iso(end), purpose: g.purpose };
    if (q.now >= start) return { ...blocked, phase: 'window' as const };
    if (q.windowOnly === true) continue;
    if (q.now >= drain && expected > start) return { ...blocked, phase: 'drain' as const };
    // Before the drain, a run the caller knows will cross into the window is held too.
    if (known !== null && known > start) return { ...blocked, phase: 'drain' as const };
  }
  return { blocked: false };
}

/** Minutes of gap time on one machine within one day. `day` is `YYYY-MM-DD` at the given UTC offset. */
export function computeDailyGapMinutes(gaps: readonly PlannedGap[], machine: string, day: string, utcOffsetMinutes = 0): DailyGapMinutes {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const empty: DailyGapMinutes = { machine, day, minutes: 0, alarm: false, gapIds: [] };
  if (!m) return empty;
  const dayStart = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - utcOffsetMinutes * 60_000;
  if (!Number.isFinite(dayStart)) return empty;
  const dayEnd = dayStart + 24 * 60 * 60_000;
  let total = 0;
  const ids: string[] = [];
  for (const g of gaps) {
    if (!isWellFormedGap(g) || g.machine !== machine) continue;
    const s = Math.max(ms(g.startAt)!, dayStart);
    const e = Math.min(effectiveEndMs(g), dayEnd);
    if (e > s) { total += e - s; ids.push(g.id); }
  }
  // Compare the exact time against the threshold; round only for display.
  const minutes = Math.round(total / 60_000);
  return { machine, day, minutes, alarm: total > PLANNED_GAP_LIMITS.dailyAlarmMinutes * 60_000, gapIds: ids };
}

/** Every `YYYY-MM-DD` (UTC) day the gap's [startAt, effective end) overlaps, at most 32. */
export function daysOverlapped(g: PlannedGap): string[] {
  const start = ms(g.startAt)!;
  const end = effectiveEndMs(g);
  if (end <= start) return [];
  const days: string[] = [];
  const dayMs = 24 * 60 * 60_000;
  for (let t = Math.floor(start / dayMs) * dayMs; t < end && days.length < 32; t += dayMs) days.push(dayOf(t));
  return days;
}

/** The `YYYY-MM-DD` day of a moment at a UTC offset. */
export function dayOf(t: number, utcOffsetMinutes = 0): string {
  return new Date(t + utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

// ── Message-store approval resolver ───────────────────────────────────────

/**
 * The production resolver: reads an agent message by id from `<stateDir>/messages/store/` (then
 * its subfolder there, where old read messages move, then `archive/`, where ended ones move). Delivered means the phase reached `delivered` or `read`.
 */
export function messageStoreApprovalResolver(stateDir: string): ApprovalResolver {
  return (messageId: string) => {
    if (!isSafeFileId(messageId)) return null;
    for (const sub of ['store', path.join('store', messageId.slice(0, 2)), 'archive']) {
      const file = path.join(stateDir, 'messages', sub, `${messageId}.json`);
      let raw: string;
      try { raw = fs.readFileSync(file, 'utf-8'); } catch { continue; } // @silent-fallback-ok — absent here; try the archive, then report unresolved
      try {
        const env = JSON.parse(raw) as { message?: { id?: unknown; from?: { session?: unknown; machine?: unknown; requested?: unknown }; subject?: unknown; body?: unknown }; delivery?: { phase?: unknown } };
        const msg = env.message;
        if (!msg || msg.id !== messageId) return null;
        const phase = env.delivery?.phase;
        const subject = typeof msg.subject === 'string' ? msg.subject : '';
        const body = typeof msg.body === 'string' ? msg.body : '';
        // `from.requested` is set when the router overrode a caller's claimed agent or machine:
        // such a message did not come from a session of this agent here, so it names no sender.
        const rewritten = msg.from?.requested !== undefined && msg.from?.requested !== null;
        return {
          delivered: phase === 'delivered' || phase === 'read',
          fromSession: !rewritten && typeof msg.from?.session === 'string' ? msg.from.session : null,
          fromMachine: typeof msg.from?.machine === 'string' ? msg.from.machine : null,
          // The message body first (its first line carries the decision), the subject after it.
          body: subject ? `${body}\n${subject}` : body,
        };
      } catch {
        return null; // @silent-fallback-ok — an unparseable message is an unresolved approval: the gap does not bind
      }
    }
    return null;
  };
}

// ── Deferral rows (written by the dispatcher into the Local Verify audit log) ──

/**
 * Read `planned-gap-deferred` rows from the tail of `<stateDir>/logs/local-verify.jsonl`. Row
 * contract: `{ ts, event: 'planned-gap-deferred', gapId, pr, head }`. A missing log is an empty list.
 * Reads only the tail (the log is a rotating stream), newest rows last, at most 200.
 */
export function readPlannedGapDeferrals(stateDir: string, opts: { gapIds?: ReadonlySet<string>; tailBytes?: number; limit?: number } = {}): PlannedGapDeferral[] {
  return readPlannedGapDeferralsWithMeta(stateDir, opts).rows;
}

/**
 * The same read, also saying whether it may have missed rows: `truncated` is true when the log is
 * larger than the tail scanned or the row limit was reached, so a count built from it is a floor.
 */
export function readPlannedGapDeferralsWithMeta(stateDir: string, opts: { gapIds?: ReadonlySet<string>; tailBytes?: number; limit?: number } = {}): { rows: PlannedGapDeferral[]; truncated: boolean; readError: string | null } {
  const file = path.join(stateDir, 'logs', 'local-verify.jsonl');
  const tail = opts.tailBytes ?? PLANNED_GAP_LIMITS.deferralTailBytes;
  const limit = opts.limit ?? PLANNED_GAP_LIMITS.maxDeferralRows;
  let text = '';
  let cut = false;
  try {
    const size = fs.statSync(file).size;
    cut = size > tail;
    const fd = fs.openSync(file, 'r');
    try {
      const len = Math.min(size, tail);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      text = buf.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch (err) {
    // No audit log yet means no rows so far; any other failure is reported, never read as zero.
    const code = (err as NodeJS.ErrnoException)?.code;
    return { rows: [], truncated: false, readError: code === 'ENOENT' ? null : 'audit-log-unreadable' };
  }
  const out: PlannedGapDeferral[] = [];
  for (const line of text.split('\n')) {
    if (!line.includes(PLANNED_GAP_DEFERRED_EVENT)) continue;
    let o: Record<string, unknown>;
    try { o = JSON.parse(line) as Record<string, unknown>; } catch { continue; } // @silent-fallback-ok — a torn first line from the tail cut
    if (o.event !== PLANNED_GAP_DEFERRED_EVENT) continue;
    const gapId = typeof o.gapId === 'string' ? o.gapId : '';
    if (!gapId) continue;
    if (opts.gapIds && !opts.gapIds.has(gapId)) continue;
    out.push({
      ts: typeof o.ts === 'string' ? o.ts : null,
      gapId,
      pr: typeof o.pr === 'number' && Number.isSafeInteger(o.pr) ? o.pr : null,
      head: typeof o.head === 'string' ? o.head : null,
    });
  }
  return { rows: out.slice(-limit), truncated: cut || out.length > limit, readError: null };
}

// ── Atomic write ──────────────────────────────────────────────────────────

/** Write a file atomically: temp file in the same folder, fsync, rename, then fsync the folder. */
export function writeFileAtomicFsync(filePath: string, body: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
  try {
    const fd = fs.openSync(tmp, 'wx', 0o600);
    try {
      fs.writeSync(fd, body);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, filePath); // atomic on the same filesystem
  } catch (err) {
    try { SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'src/localVerify/PlannedGapStore.ts:cleanup-tmp' }); } catch { /* @silent-fallback-ok: best-effort tmp cleanup — the original error is rethrown */ }
    throw err;
  }
  try {
    const dfd = fs.openSync(dir, 'r');
    try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); }
  } catch { /* @silent-fallback-ok: a folder fsync is not supported everywhere; the rename already happened */ }
}

// ── The store ─────────────────────────────────────────────────────────────

export interface PlannedGapStoreDeps {
  stateDir: string;
  resolveApproval: ApprovalResolver;
  /** Read at every validation, so a config change applies at once. */
  policy: () => PlannedGapPolicy;
  now?: () => number;
}

/** `raw` is the file's text as read (null when the file does not exist), for the changed-file check on write. */
type ReadResult = { ok: true; gaps: unknown[]; raw: string | null } | { ok: false; reason: string };

function rowId(g: unknown): string {
  return g && typeof g === 'object' && typeof (g as { id?: unknown }).id === 'string' ? (g as { id: string }).id : '(no id)';
}

/** One writer by design (the booking session's helper); writes still run under `withLock`, backed by the changed-file check. */
export class PlannedGapStore {
  readonly filePath: string;
  readonly logPath: string;
  private readonly now: () => number;
  /** Ignored rows are logged once per id and reason for this store's life. */
  private readonly loggedIgnored = new Set<string>();

  constructor(private readonly d: PlannedGapStoreDeps) {
    const dir = path.join(d.stateDir, 'state', 'local-verify');
    this.filePath = path.join(dir, 'planned-gaps.json');
    this.logPath = path.join(dir, 'planned-gaps.log.jsonl');
    this.now = d.now ?? Date.now;
  }

  // ── reading ──

  private read(): ReadResult {
    let raw: string;
    try { raw = fs.readFileSync(this.filePath, 'utf-8'); } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { ok: true, gaps: [], raw: null };
      return { ok: false, reason: 'file-unreadable' };
    }
    try {
      const o = JSON.parse(raw) as { gaps?: unknown };
      if (!o || typeof o !== 'object' || !Array.isArray(o.gaps)) return { ok: false, reason: 'file-malformed' };
      return { ok: true, gaps: o.gaps, raw };
    } catch {
      return { ok: false, reason: 'file-malformed' }; // @silent-fallback-ok — reported to the caller; a booking refuses rather than overwrite
    }
  }

  /** Every row in the file, as stored (well formed or not), and the read failure if there is one. */
  readRows(): { rows: unknown[]; recordError: string | null } {
    const r = this.read();
    if (!r.ok) { this.logIgnoredOnce('file', r.reason); return { rows: [], recordError: r.reason }; }
    return { rows: r.gaps, recordError: null };
  }

  /** Every row in the file. An unreadable file reads as empty here; `readRows`/`list` say why. */
  rows(): unknown[] {
    return this.readRows().rows;
  }

  /** Validate one row, logging (once) a row that does not bind. */
  validate(g: unknown): GapValidation {
    const v = validateGap(g, this.d.resolveApproval, this.d.policy());
    if (!v.binding) this.logIgnoredOnce(rowId(g), v.reason);
    return v;
  }

  /**
   * Classify rows: each well-formed row either binds or is ignored with a reason. Two rows with the
   * same id are both ignored (`duplicate-id`): which one was approved cannot be told apart. Two
   * rows whose windows overlap on one machine are both ignored (`overlapping-rows`): booking refuses
   * that, so it means the file was edited or restored, and neither can be shown to be current.
   */
  private classify(rows: readonly unknown[], relevant: (g: PlannedGap) => boolean = () => true): Array<{ row: unknown; gap: PlannedGap | null; v: GapValidation }> {
    const counts = new Map<string, number>();
    for (const g of rows) { const id = rowId(g); counts.set(id, (counts.get(id) ?? 0) + 1); }
    // Parse each open window once, then compare pairs on the same machine.
    const open = rows
      .filter((g): g is PlannedGap => isWellFormedGap(g))
      .map((g) => ({ g, s: ms(g.startAt)!, e: effectiveEndMs(g) }))
      .filter((w) => w.e > w.s);
    const overlapping = new Set<unknown>();
    for (let i = 0; i < open.length; i++) {
      for (let j = i + 1; j < open.length; j++) {
        const a = open[i];
        const b = open[j];
        if (a.g.machine !== b.g.machine) continue;
        if (a.s < b.e && b.s < a.e) { overlapping.add(a.g); overlapping.add(b.g); }
      }
    }
    // Spacing: a gap that starts too soon after its own booker's previous gap on the machine.
    const tooSoon = new Set<unknown>();
    for (const a of open) {
      for (const b of open) {
        if (a !== b && tooSoonAfterOwnGap({ machine: a.g.machine, bookedBy: a.g.bookedBy, start: a.s, end: a.e }, { machine: b.g.machine, bookedBy: b.g.bookedBy, start: b.s })) tooSoon.add(b.g);
      }
    }
    return rows.map((g) => {
      if (!isWellFormedGap(g)) return { row: g, gap: null, v: { binding: false, reason: 'malformed' } };
      if ((counts.get(g.id) ?? 0) > 1) {
        this.logIgnoredOnce(g.id, 'duplicate-id');
        return { row: g, gap: g, v: { binding: false, reason: 'duplicate-id' } };
      }
      if (overlapping.has(g)) {
        this.logIgnoredOnce(g.id, 'overlapping-rows');
        return { row: g, gap: g, v: { binding: false, reason: 'overlapping-rows' } };
      }
      // Rows the caller cannot use (ended, or for another machine) skip the message reads.
      if (!relevant(g)) return { row: g, gap: g, v: { binding: false, reason: 'not-relevant' } };
      const v = this.validate(g);
      if (v.binding && tooSoon.has(g) && chiefBasisRefusal(g, this.d.resolveApproval, this.d.policy()) !== null) {
        this.logIgnoredOnce(g.id, 'too-soon-after-own-gap');
        return { row: g, gap: g, v: { binding: false, reason: 'too-soon-after-own-gap' } };
      }
      return { row: g, gap: g, v };
    });
  }

  /** The binding gaps, read fresh from disk. */
  bindingGaps(): PlannedGap[] {
    return this.classify(this.rows()).filter((c) => c.gap && c.v.binding).map((c) => c.gap!);
  }

  /**
   * The admission decision for the dispatcher, on the binding gaps read now. An unreadable record
   * admits (a broken file must not hold the queue) but the decision names `recordError`.
   */
  isAdmissionBlocked(q: AdmissionQuery): AdmissionDecision {
    const { rows, recordError } = this.readRows();
    const relevant = (g: PlannedGap) => g.machine === q.machine && effectiveEndMs(g) > q.now;
    const binding = this.classify(rows, relevant).filter((c) => c.gap && c.v.binding).map((c) => c.gap!);
    const d = decideAdmission(binding, q);
    return !d.blocked && recordError ? { blocked: false, recordError } : d;
  }

  /** Live, draining and upcoming gaps (binding), the rows ignored and why, and any read failure. */
  list(now: number = this.now()): GapList {
    return this.snapshot(now).list;
  }

  /**
   * One read and one classification of the record: the view (`list`) and every binding gap (for
   * daily figures), so a request never re-reads the file or the messages per machine and day.
   */
  snapshot(now: number = this.now()): { list: GapList; binding: PlannedGap[] } {
    const { rows, recordError } = this.readRows();
    const gaps: ListedGap[] = [];
    const ignored: GapList['ignored'] = [];
    const binding: PlannedGap[] = [];
    const echo = (v: unknown) => cleanText(typeof v === 'string' ? v : String(v ?? ''), PLANNED_GAP_LIMITS.ignoredEchoChars);
    for (const { row, gap: g, v } of this.classify(rows)) {
      if (!g) {
        const r = (row ?? {}) as Record<string, unknown>;
        ignored.push({ id: echo(r.id), machine: echo(r.machine), startAt: echo(r.startAt), endAt: echo(r.endAt), purpose: cleanText(r.purpose, PLANNED_GAP_LIMITS.purposeChars), reason: 'malformed' });
        continue;
      }
      if (v.binding) binding.push(g);
      const start = ms(g.startAt)!;
      const end = effectiveEndMs(g);
      // Ended, or released at or before its start (it never opens, so it never drains).
      if (now >= end || end <= start) continue;
      if (!v.binding) {
        ignored.push({ id: g.id, machine: g.machine, startAt: g.startAt, endAt: g.endAt, purpose: g.purpose, reason: v.reason });
        continue;
      }
      const state: GapState = now >= start ? 'live' : now >= ms(g.drainFrom)! ? 'draining' : 'upcoming';
      gaps.push({ ...g, state, effectiveEndAt: iso(end) });
    }
    gaps.sort((a, b) => ms(a.startAt)! - ms(b.startAt)!);
    return { list: { gaps, ignored, recordError }, binding };
  }

  /** Gap minutes on one machine in one day, binding (approved) gaps only, with the reported alarm. */
  dailyGapMinutes(machine: string, day: string, utcOffsetMinutes = 0): DailyGapMinutes {
    return computeDailyGapMinutes(this.bindingGaps(), machine, day, utcOffsetMinutes);
  }

  // ── writing ──

  /** Book a gap. Refuses an overlapping window on the same machine; stores the sizing fields. */
  book(input: BookInput): BookResult {
    return this.withLock(() => this.bookUnlocked(input), () => {
      this.log({ event: 'book-refused', id: typeof input?.id === 'string' ? input.id : null, reason: 'record-busy' });
      return { ok: false, reason: 'record-busy' };
    });
  }

  private bookUnlocked(input: BookInput): BookResult {
    const now = this.now();
    const refuse = (reason: string, extra: { detail?: string; conflictWith?: string } = {}): BookResult => {
      this.log({ event: 'book-refused', id: typeof input?.id === 'string' ? input.id : null, reason, ...extra });
      return { ok: false, reason, ...extra };
    };
    if (!input || typeof input !== 'object') return refuse('bad-input');
    if (typeof input.id !== 'string' || !PLANNED_GAP_ID_RE.test(input.id)) return refuse('bad-id', { detail: 'id must match PG-[A-Za-z0-9._-]{1,80}' });
    if (typeof input.machine !== 'string' || !MACHINE_RE.test(input.machine)) return refuse('bad-machine');
    const start = inputMs(input.startAt);
    if (start === null) return refuse('bad-start');
    if (typeof input.durationMinutes !== 'number' || !Number.isFinite(input.durationMinutes) || input.durationMinutes <= 0) return refuse('bad-duration', { detail: 'durationMinutes must be a positive number' });
    if (typeof input.marginMinutes !== 'number' || !Number.isFinite(input.marginMinutes) || input.marginMinutes < 0) return refuse('bad-margin', { detail: 'marginMinutes must be zero or more' });
    const durationSource = cleanText(input.durationSource, PLANNED_GAP_LIMITS.labelChars);
    if (!durationSource) return refuse('bad-duration-source', { detail: 'durationSource must say where the duration came from (measured or declared)' });
    const sizedEnd = start + Math.round((input.durationMinutes + input.marginMinutes) * 60_000);
    if (sizedEnd - start > PLANNED_GAP_LIMITS.maxWindowMs) return refuse('window-too-long', { detail: `durationMinutes + marginMinutes may not exceed ${PLANNED_GAP_LIMITS.maxWindowMs / 60_000} minutes; a longer gap would not bind` });
    for (const [field, raw, max] of [
      ['purpose', input.purpose, PLANNED_GAP_LIMITS.purposeChars],
      ['bookedBy', input.bookedBy, PLANNED_GAP_LIMITS.labelChars],
      ['durationSource', input.durationSource, PLANNED_GAP_LIMITS.labelChars],
      ['drainBasis', input.drainBasis, PLANNED_GAP_LIMITS.labelChars],
    ] as const) {
      if (tooLong(raw, max)) return refuse('text-too-long', { detail: `${field} is longer than ${max} characters` });
    }
    if (input.endAt !== undefined) {
      const end = inputMs(input.endAt);
      if (end === null) return refuse('bad-end');
      if (end !== sizedEnd) return refuse('window-size-mismatch', { detail: `endAt must equal startAt + durationMinutes + marginMinutes (${iso(sizedEnd)})` });
    }
    let drain: number;
    let drainBasis: string;
    if (input.drainFrom !== undefined) {
      const d = inputMs(input.drainFrom);
      if (d === null) return refuse('bad-drain');
      if (d > start) return refuse('drain-after-start');
      drain = d;
      drainBasis = cleanText(input.drainBasis, PLANNED_GAP_LIMITS.labelChars);
      if (!drainBasis) return refuse('bad-drain-basis', { detail: 'drainBasis must say where drainFrom came from' });
    } else {
      drain = start - PLANNED_GAP_LIMITS.defaultDrainLeadMs;
      drainBasis = 'default-60-minutes';
    }
    if (sizedEnd <= now) return refuse('window-in-the-past');
    const purpose = cleanText(input.purpose, PLANNED_GAP_LIMITS.purposeChars);
    if (!purpose) return refuse('bad-purpose');
    const bookedBy = cleanText(input.bookedBy, PLANNED_GAP_LIMITS.labelChars);
    if (!bookedBy) return refuse('bad-booked-by');
    if (typeof input.approvalMessageId !== 'string' || !isSafeFileId(input.approvalMessageId)) return refuse('bad-approval-id');
    const holdsMain = input.holdsMain === true;
    const chiefBasisMessageId = typeof input.chiefBasisMessageId === 'string' && input.chiefBasisMessageId ? input.chiefBasisMessageId : null;
    if (holdsMain && (!chiefBasisMessageId || !isSafeFileId(chiefBasisMessageId))) return refuse('holds-main-needs-chief-basis');
    if (holdsMain && chiefBasisMessageId === input.approvalMessageId) return refuse('chief-basis-same-as-approval');

    const r = this.read();
    if (!r.ok) return refuse(r.reason, { detail: 'the record file cannot be read; refusing rather than overwrite it' });
    const { kept, removed } = this.pruneRows(r.gaps, now);
    if (kept.some((g) => (g as { id?: unknown })?.id === input.id)) return refuse('duplicate-id');
    for (const g of kept) {
      if (!isWellFormedGap(g) || g.machine !== input.machine) continue;
      const gs = ms(g.startAt)!;
      const ge = effectiveEndMs(g);
      if (ge <= gs) continue; // released at or before its start: it never opens, so it holds no time
      if (start < ge && gs < sizedEnd) return refuse('overlap', { conflictWith: g.id });
    }
    // Spacing, in both directions: the later of two of this booker's gaps needs the Chief's basis id
    // (whether it binds is then the Chief basis check at validation).
    const spacingMin = PLANNED_GAP_LIMITS.minGapBetweenOwnBookingsMs / 60_000;
    for (const g of kept) {
      if (!isWellFormedGap(g) || g.machine !== input.machine) continue;
      const gs = ms(g.startAt)!;
      const ge = effectiveEndMs(g);
      if (!chiefBasisMessageId && tooSoonAfterOwnGap({ machine: g.machine, bookedBy: g.bookedBy, start: gs, end: ge }, { machine: input.machine, bookedBy, start })) {
        return refuse('too-soon-after-own-gap', { conflictWith: g.id, detail: `a gap may not start within ${spacingMin} minutes of the end of the same booker's previous gap on this machine (${g.id} ends ${iso(ge)}) without the Chief's basis message` });
      }
      if (!g.chiefBasisMessageId && tooSoonAfterOwnGap({ machine: input.machine, bookedBy, start, end: sizedEnd }, { machine: g.machine, bookedBy: g.bookedBy, start: gs })) {
        return refuse('too-soon-after-own-gap', { conflictWith: g.id, detail: `${g.id} would start within ${spacingMin} minutes of this gap's end; the later gap needs the Chief's basis message` });
      }
    }
    if (kept.length >= PLANNED_GAP_LIMITS.maxGaps) return refuse('too-many-gaps');

    const gap: PlannedGap = {
      id: input.id,
      machine: input.machine,
      startAt: iso(start),
      endAt: iso(sizedEnd),
      drainFrom: iso(drain),
      holdsMain,
      purpose,
      bookedBy,
      approvalMessageId: input.approvalMessageId,
      chiefBasisMessageId,
      durationMinutes: input.durationMinutes,
      durationSource,
      marginMinutes: input.marginMinutes,
      drainBasis,
      createdAt: iso(now),
      releasedAt: null,
    };
    const next = [...kept, gap];
    if (!this.writeRows(next, r.raw)) return refuse('record-changed', { detail: 'the record changed while booking; read it again and retry' });
    if (removed.length > 0) this.log({ event: 'pruned', removed });
    const binding = validateGap(gap, this.d.resolveApproval, this.d.policy());
    const daily = computeDailyGapMinutes(this.classify(next).filter((c) => c.gap && c.v.binding).map((c) => c.gap!), gap.machine, dayOf(start));
    this.log({ event: 'booked', gap, binding: binding.binding, bindingReason: binding.binding ? null : binding.reason, dailyMinutes: daily.minutes, dailyAlarm: daily.alarm });
    return { ok: true, gap, binding, daily };
  }

  /** End a gap early. Takes effect at `releasedAt`, clamped to never later than `endAt`. */
  release(id: string, releasedAt: string | number): ReleaseResult {
    return this.withLock(() => this.releaseUnlocked(id, releasedAt), () => {
      this.log({ event: 'release-refused', id: typeof id === 'string' ? id : null, reason: 'record-busy' });
      return { ok: false, reason: 'record-busy' };
    });
  }

  private releaseUnlocked(id: string, releasedAt: string | number): ReleaseResult {
    const refuse = (reason: string): ReleaseResult => {
      this.log({ event: 'release-refused', id: typeof id === 'string' ? id : null, reason });
      return { ok: false, reason };
    };
    const at = inputMs(releasedAt);
    if (at === null) return refuse('bad-released-at');
    const r = this.read();
    if (!r.ok) return refuse(r.reason);
    const idx = r.gaps.findIndex((g) => (g as { id?: unknown })?.id === id);
    if (idx < 0) return refuse('not-found');
    const g = r.gaps[idx];
    if (!isWellFormedGap(g)) return refuse('malformed');
    if (g.releasedAt !== null) return refuse('already-released');
    const end = ms(g.endAt)!;
    const clamped = at > end;
    const updated: PlannedGap = { ...g, releasedAt: iso(Math.min(at, end)) };
    const next = [...r.gaps];
    next[idx] = updated;
    if (!this.writeRows(next, r.raw)) return refuse('record-changed');
    this.log({ event: 'released', id, releasedAt: updated.releasedAt, requestedReleasedAt: iso(at), clamped });
    return { ok: true, gap: updated, clamped };
  }

  /** Drop rows whose effective end is more than 7 days before `now` (and malformed rows that old). */
  prune(now: number = this.now()): { removed: string[] } {
    return this.withLock(() => this.pruneUnlocked(now), () => {
      this.log({ event: 'prune-skipped', reason: 'record-busy' });
      return { removed: [] };
    });
  }

  private pruneUnlocked(now: number): { removed: string[] } {
    const r = this.read();
    if (!r.ok) return { removed: [] };
    const { kept, removed } = this.pruneRows(r.gaps, now);
    if (removed.length > 0) {
      if (!this.writeRows(kept, r.raw)) {
        this.log({ event: 'prune-skipped', reason: 'record-changed' });
        return { removed: [] };
      }
      this.log({ event: 'pruned', removed });
    }
    return { removed };
  }

  private pruneRows(rows: unknown[], now: number): { kept: unknown[]; removed: string[] } {
    const cutoff = now - PLANNED_GAP_LIMITS.pruneAfterMs;
    const kept: unknown[] = [];
    const removed: string[] = [];
    for (const g of rows) {
      let endMs: number | null = null;
      if (isWellFormedGap(g)) endMs = effectiveEndMs(g);
      else {
        const r = (g ?? {}) as Record<string, unknown>;
        endMs = ms(r.endAt) ?? ms(r.createdAt);
      }
      if (endMs !== null && endMs < cutoff) removed.push(String((g as { id?: unknown })?.id ?? '(no id)'));
      else kept.push(g);
    }
    return { kept, removed };
  }

  /**
   * Run one read-validate-write under an exclusive lock file beside the record, so two helper
   * processes cannot interleave. A lock older than `lockStaleMs` (wall clock) was left by a crashed
   * call and is cleared once; otherwise the caller is refused (`record-busy`) and may retry. The lock
   * holds a unique token, and a call removes the lock only while it still holds its own token, so a
   * call that stalled past the stale age never removes a lock another call has since taken.
   */
  private withLock<T>(fn: () => T, busy: () => T): T {
    const lock = `${this.filePath}.lock`;
    try { fs.mkdirSync(path.dirname(lock), { recursive: true }); } catch { return busy(); } // @silent-fallback-ok — reported to the caller as record-busy
    let fd: number | null = null;
    for (let attempt = 0; attempt < 2 && fd === null; attempt++) {
      try {
        fd = fs.openSync(lock, 'wx');
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST' || attempt > 0) return busy();
        let age: number;
        try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch { continue; } // @silent-fallback-ok — the lock went away between calls; try again
        if (age < PLANNED_GAP_LIMITS.lockStaleMs) return busy();
        try { SafeFsExecutor.safeUnlinkSync(lock, { operation: 'src/localVerify/PlannedGapStore.ts:stale-lock' }); } catch { return busy(); } // @silent-fallback-ok — reported to the caller as record-busy
        this.log({ event: 'stale-lock-cleared', ageMs: age });
      }
    }
    if (fd === null) return busy();
    const token = `${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    try {
      fs.writeSync(fd, token);
      return fn();
    } finally {
      try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: closing an already-closed lock fd */ }
      let mine = false;
      try { mine = fs.readFileSync(lock, 'utf-8') === token; } catch { /* @silent-fallback-ok: the lock is already gone */ }
      if (mine) {
        try { SafeFsExecutor.safeUnlinkSync(lock, { operation: 'src/localVerify/PlannedGapStore.ts:release-lock' }); } catch { /* @silent-fallback-ok: a lock left behind is cleared as stale after lockStaleMs */ }
      }
    }
  }

  /**
   * Write the rows only if the file still holds the text this change was based on (`expectedRaw`,
   * null for no file). One writer by design, so this rarely fires; when two short-lived helper calls
   * overlap, the later one is refused (`record-changed`) instead of silently replacing the earlier.
   * This backs up `withLock` for a writer that bypasses or loses the lock (for example two calls
   * clearing the same stale lock at once).
   */
  private writeRows(gaps: unknown[], expectedRaw: string | null): boolean {
    let current: string | null;
    try { current = fs.readFileSync(this.filePath, 'utf-8'); } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') return false;
      current = null;
    }
    if (current !== expectedRaw) return false;
    writeFileAtomicFsync(this.filePath, JSON.stringify({ gaps }, null, 2) + '\n'); /* state-registry: local-verify-planned-gaps */
    return true;
  }

  private logIgnoredOnce(id: string, reason: string): void {
    const key = `${id}\u0000${reason}`;
    if (this.loggedIgnored.has(key)) return;
    this.loggedIgnored.add(key);
    this.log({ event: 'gap-ignored', id, reason });
  }

  private log(row: Record<string, unknown>): void {
    try {
      fs.mkdirSync(path.dirname(this.logPath), { recursive: true });
      maybeRotateJsonlSegment(this.logPath, { maxBytes: PLANNED_GAP_LIMITS.logMaxBytes, keepSegments: PLANNED_GAP_LIMITS.logKeepSegments });
      fs.appendFileSync(this.logPath, JSON.stringify({ ts: iso(this.now()), ...row }) + '\n'); /* state-registry: local-verify-planned-gaps-log */
    } catch { /* @silent-fallback-ok: the change log never breaks a booking or an admission decision */ }
  }
}
