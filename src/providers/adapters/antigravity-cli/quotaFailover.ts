/**
 * Quota-aware placement for antigravity-cli work, with failover to Claude/Codex
 * (antigravity parity; spec docs/specs/antigravity-ai-pro-lane.md §6.4, round-6
 * decisions D3, D6, D7, D9, D10, S9; round-7 D26, D37, D40, D41, D45, D46, D47, D58, P9).
 *
 * - Reading: the freshest reading of the account, whichever of the agent's machines
 *   measured it (the local pool row, plus peer machines' readings), from the usage page
 *   or a CLI `/usage` panel, for the group the run's model draws on.
 * - Reserve, then admit: every admitted run writes a reservation (its estimated cost)
 *   to the account's `<slot>/quota-state.json`; outstanding reservations count against
 *   the reading so several callers on one snapshot cannot all pass at the threshold.
 *   A finished run's reservation is released by a reading measured at least
 *   10 minutes after the run finished (D10: the page lags), or expires at its deadline.
 *   A session's reservation covers one hour and is renewed hourly while its pane is
 *   alive (`renewAgyReservation`); a session that stops renewing expires on its own.
 * - Same account on several machines (D3, D26): best-effort, no lock and no shared store.
 *   The overlap bound: each machine can admit at most one reservation per successful pull
 *   interval that its peers have not yet seen. A peer whose state is older than two pull
 *   intervals adds its lane seed to the local estimate as a margin (until fresh or 24 h).
 *   Each machine
 *   publishes its own walls and outstanding reservations on
 *   GET /subscription-pool/antigravity/quota; the 10-minute peer pull brings them here
 *   (matched by framework + email, never row id). The wall in force is the later of
 *   the local one and every peer's; peers' outstanding reservations count against the
 *   headroom like local ones.
 * - Suspect readings (D6, D45): an exhaustion arriving within 90 minutes of a reading that
 *   showed room above the thresholds makes that account's page readings `suspect`
 *   (treated as unknown). So does any page reading taken after a wall, before its reset,
 *   that still shows room. A suspicion clears ONLY when the reset passes or a CLI /usage
 *   reading taken after it agrees within one point; it asks for that cross-check
 *   (`onSuspect`). A wall lifts early only on a non-suspect reading taken after it, and
 *   only this machine's own wall: a peer's wall lifts under its setter's rules.
 *   Only early lifts count toward the flapping brake.
 * - Flapping brake (D9): three walls set and lifted early on one account within 24 h
 *   ⇒ no early lifts for that account's next walls (they hold to their reset), and one
 *   repair-queue record (`onFlapping`).
 * - Thresholds (D7): config `antigravity.admission.{minFiveHourPct,minWeeklyPct}`,
 *   defaults 20 % five-hour and 15 % weekly, applied to lanes `job` and `reviewer` only.
 *   Lane `session` (an interactive conversation; on the owner's account always the
 *   owner's own, T3) is admitted below the reserve, down to the exhaustion wall. A job or
 *   review below the reserve fails over to an explicitly enabled fallback, or with none is
 *   admitted down to the wall too (D8). Ranking uses the same configured values.
 *   D41: the job/review reserve scales with the share of the window still to elapse
 *   (threshold × time to reset / window length; unknown reset → full threshold).
 *   D66 (replaces D58): the reserve is ONE agent-wide replicated value (agentReserve.ts),
 *   clamped at 50 %. P9: 500 live reservations is a corruption guard: admission refuses.
 *   D79: between pulls a job/review is admitted only against this machine's share of the
 *   headroom: (remaining − reserve − peer sums) / machines holding the account.
 * - Walls (D71): a wall ends at the exhausted window's trusted reset (≥ 5 min ahead, from a
 *   reading after the last reset), else the hint, else 5 h; a re-wall within 15 min of a
 *   reset lift counts toward the flapping brake. P10: a CLI /usage lift needs its identity
 *   check and room in the walled group; six refused renewals raise a signal-only alert.
 * - Credit drops (D64): `judgeCreditChange` pauses only when an agent run on the account
 *   (any machine, from peers' published runs) overlapped the gap; otherwise the drop is
 *   booked as unattributed account activity and the account stays open.
 * - Estimates (D40): the lane seed until five isolated samples exist (a run with no other
 *   reservation overlapping it between two readings), then their 75th percentile.
 * - Owner use: the account-wide drop in readings minus Instar's booked usage over the
 *   same span (`ownerUse`), shown on the weekly line and used to tune the reserve.
 * - Framework safety: only `antigravity-cli` accounts are ever returned.
 *
 * Memory (S9): each account's state is served from memory and re-read from disk only
 * when the file's mtime or size changed. Every read-modify-write is synchronous, so
 * within one server process it cannot interleave.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AccountQuotaSnapshot, QuotaGroupWindow, SubscriptionAccount } from '../../../core/SubscriptionPool.js';
import { isLocallyExecutable } from '../../../core/SubscriptionPool.js';
import {
  ANTIGRAVITY_SEED_ESTIMATES,
  decideAntigravityAdmission,
  laneEstimate,
  quotaGroupForModel,
  runAgySpawnGates,
  type AgyWorkOrigin,
  type AntigravityAdmission,
  type AntigravityAdmissionInput,
  type AntigravityLane,
  type AntigravityQuotaGroup,
  type QuotaCost,
} from './admission.js';

export const AGY_POOL_FRAMEWORK = 'antigravity-cli' as const;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
/**
 * P9: a corruption guard, not a working size (expected live entries < 50). At the cap of
 * LIVE reservations admission refuses with a reason instead of growing the file.
 */
export const ANTIGRAVITY_RESERVATION_CAP = 500;
/** Snapshot sources that count as an Antigravity reading (§6.2 page, §6.5 CLI panel). */
export const ANTIGRAVITY_READING_SOURCES: readonly string[] = ['antigravity-usage-page', 'antigravity-cli-usage'];
export const ANTIGRAVITY_GROUPS: readonly AntigravityQuotaGroup[] = ['gemini', 'claude-gpt'];

/**
 * D7 defaults. Basis: a reserve for the owner's own Antigravity use, which shares these
 * windows. Configurable (`antigravity.admission`); the agent may tune with a logged reason.
 */
export const ANTIGRAVITY_THRESHOLD_DEFAULTS = Object.freeze({ minFiveHourPct: 20, minWeeklyPct: 15, maxReadingAgeMs: 90 * MINUTE_MS });
/** D10: a reading releases a finished run's reservation only when measured this long after the finish. */
export const ANTIGRAVITY_RELEASE_AFTER_FINISH_MS = 10 * MINUTE_MS;
/** D10: a session reservation covers one hour; renewed hourly, it lapses 15 minutes after a missed renewal. */
export const ANTIGRAVITY_SESSION_RESERVATION_MS = 75 * MINUTE_MS;
/** D6: an exhaustion within this long of an above-threshold reading makes the page suspect. */
export const ANTIGRAVITY_SUSPECT_WINDOW_MS = 90 * MINUTE_MS;
/** D9: the flapping brake — this many early wall lifts on one account within the window. */
export const ANTIGRAVITY_FLAP_LIFTS = 3;
/** D71: a resetsAt less than this far ahead is not trusted for a wall's end. */
export const ANTIGRAVITY_MIN_RESET_LEAD_MS = 5 * 60_000;
/** D71: a new wall this soon after a reset lift counts toward the flapping brake. */
export const ANTIGRAVITY_RESET_REWALL_MS = 15 * 60_000;
/** Clamp: an agent reserve above this is clamped (and logged). */
export const ANTIGRAVITY_RESERVE_MAX_PCT = 50;
/** Clamp: a peer's reservation sum is capped at this many of the largest lane seed. */
export const ANTIGRAVITY_PEER_SUM_CAP_SEEDS = 500;
/** P10: consecutive refused renewals of one session before a signal-only over-reserve alert. */
export const ANTIGRAVITY_RENEW_REFUSALS_ALERT = 6;
/** P10: a sample whose drop exceeds this many times what its tokens imply (plus 1 point) is discarded. */
export const ANTIGRAVITY_SAMPLE_TOKEN_SLACK = 3;
export const ANTIGRAVITY_FLAP_WINDOW_MS = 24 * HOUR_MS;
/** D7: the measured median replaces the seed after this many isolated samples. */
export const ANTIGRAVITY_MEDIAN_MIN_SAMPLES = 5;
const SAMPLES_PER_ACCOUNT_CAP = 60;
const MEDIAN_RECENT_SAMPLES = 20;
/** The peer pull interval (peerReadings.ts runs every 10 minutes). */
export const ANTIGRAVITY_PEER_PULL_INTERVAL_MS = 10 * MINUTE_MS;
/**
 * D26: a peer's state is fresh for two pull intervals. Older (failed pulls), its
 * outstanding reservations are no longer trusted; instead it adds its lane seed to the
 * local estimate as a margin, until it is fresh again or for 24 hours.
 */
export const ANTIGRAVITY_PEER_STATE_MAX_AGE_MS = 2 * ANTIGRAVITY_PEER_PULL_INTERVAL_MS;
/**
 * D81: how long an ended run stays on the quota route as a run interval: at least the
 * longest gap between two balance reads plus two pull intervals (~40 min), then pruned
 * from what is served.
 */
export const ANTIGRAVITY_RUN_INTERVAL_KEEP_MS = 40 * 60_000;
/**
 * D105: ended runs are kept (and served) back to the OLDEST holder's last successful
 * balance read — a credit drop can only be judged against runs since that read — capped
 * at 7 days. ANTIGRAVITY_RUN_INTERVAL_KEEP_MS is the floor. Unknown read time ⇒ the cap.
 */
export const ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS = 7 * 24 * HOUR_MS;
/** D110: a peer's run intervals are padded by its measured clock skew, at least this much. */
export const ANTIGRAVITY_PEER_RUN_PAD_MIN_MS = 2 * 60_000;
export const ANTIGRAVITY_STALE_PEER_MARGIN_MAX_MS = 24 * HOUR_MS;
/** D45: a CLI /usage reading "agrees" with a page reading within this many points. */
export const ANTIGRAVITY_CLI_AGREE_POINTS = 1;
/** D41: the window lengths the reserve is scaled against. */
export const ANTIGRAVITY_FIVE_HOUR_WINDOW_MS = 5 * HOUR_MS;
export const ANTIGRAVITY_WEEKLY_WINDOW_MS = 7 * 24 * HOUR_MS;
/** D40: the percentile of isolated samples that governs once five exist. */
export const ANTIGRAVITY_SAMPLE_PERCENTILE = 0.75;
const OWNER_USE_KEEP_MS = 8 * 24 * HOUR_MS;
const OWNER_USE_LOG_CAP = 400;

/** D45: two readings agree when every window both know is within one point (and at least one is). */
export function agyReadingsAgree(a: AgyGroupReadingLike | null, b: AgyGroupReadingLike | null, points = ANTIGRAVITY_CLI_AGREE_POINTS): boolean {
  if (!a || !b) return false;
  const pairs: Array<[number, number]> = [];
  if (a.fiveHourRemainingPct !== null && b.fiveHourRemainingPct !== null) pairs.push([a.fiveHourRemainingPct, b.fiveHourRemainingPct]);
  if (a.weeklyRemainingPct !== null && b.weeklyRemainingPct !== null) pairs.push([a.weeklyRemainingPct, b.weeklyRemainingPct]);
  return pairs.length > 0 && pairs.every(([x, y]) => Math.abs(x - y) <= points);
}
type AgyGroupReadingLike = { fiveHourRemainingPct: number | null; weeklyRemainingPct: number | null };

/**
 * D41: the reserve a job or review must leave, scaled by the share of the window still to
 * elapse: required = threshold × (time to reset / window length). Unknown reset → the full
 * threshold. The wall (a tiny positive floor) is always the floor.
 */
export function agyScaledReserve(thresholdPct: number, resetsAtMs: number | null, windowMs: number, nowMs: number): number {
  if (resetsAtMs === null || !Number.isFinite(resetsAtMs)) return thresholdPct;
  const share = Math.max(0, Math.min(1, (resetsAtMs - nowMs) / windowMs));
  return Math.max(UNTIL_WALL_MIN_PCT, thresholdPct * share);
}

/** The p-th percentile (nearest-rank on the sorted values). */
export function agyPercentile(xs: readonly number[], p: number): number {
  const v = [...xs].sort((a, b) => a - b);
  if (v.length === 0) return 0;
  const idx = Math.min(v.length - 1, Math.max(0, Math.ceil(p * v.length) - 1));
  return v[idx];
}

/**
 * Owner-use estimate (round-7 precision): the account-wide drop in the reading minus
 * Instar's own booked usage over the same span, per window. Computed over consecutive
 * readings so a window reset in between (the reading rises) drops only that pair; each
 * pair is floored at 0. Fewer than two readings, or a window never known on both sides of
 * any pair → null (unknown).
 */
export function agyOwnerUseEstimate(
  readings: readonly AntigravityReadingLogEntry[],
  booked: ReadonlyArray<{ atMs: number; five: number; week: number }>,
): { fiveHourPct: number | null; weeklyPct: number | null; fromMs: number | null; toMs: number | null } {
  const r = [...readings].sort((a, b) => a.atMs - b.atMs);
  if (r.length < 2) return { fiveHourPct: null, weeklyPct: null, fromMs: null, toMs: null };
  const sumWindow = (pick: (e: AntigravityReadingLogEntry) => number | null, cost: (b: { five: number; week: number }) => number): number | null => {
    let total = 0;
    let known = false;
    for (let i = 1; i < r.length; i++) {
      const a = pick(r[i - 1]);
      const b = pick(r[i]);
      if (a === null || b === null) continue;
      const drop = a - b;
      if (drop < 0) continue; // the window reset in between: not a measurement
      known = true;
      const ours = booked.filter((x) => x.atMs > r[i - 1].atMs && x.atMs <= r[i].atMs).reduce((n, x) => n + cost(x), 0);
      total += Math.max(0, drop - ours);
    }
    return known ? Math.round(total * 100) / 100 : null;
  };
  return {
    fiveHourPct: sumWindow((e) => e.five, (b) => b.five),
    weeklyPct: sumWindow((e) => e.week, (b) => b.week),
    fromMs: r[0].atMs,
    toMs: r[r.length - 1].atMs,
  };
}

/** The weekly line's owner-use sentence (§6.5), in plain words. */
export function agyOwnerUseLine(email: string, group: AntigravityQuotaGroup, est: ReturnType<typeof agyOwnerUseEstimate>): string {
  const label = group === 'gemini' ? 'Gemini models' : 'Claude and GPT models';
  if (est.weeklyPct === null) return `${email} (${label}): your own use this week is unknown (not enough readings yet).`;
  return `${email} (${label}): about ${est.weeklyPct}% of the weekly allowance went to your own use outside Instar this week.`;
}
/**
 * D8 "admit up to the wall": with no fallback the thresholds give way; only an empty
 * known window (or a wall) refuses.
 */
const UNTIL_WALL_MIN_PCT = 1e-9;

export type AgyGeminiReading = NonNullable<AntigravityAdmissionInput['reading']>;
export type AgyGroupReading = AgyGeminiReading;

function windowRemaining(w: QuotaGroupWindow | undefined, nowMs: number): number | null {
  if (!w || 'unknown' in w) return null;
  // A window whose reset has passed since the reading is fresh capacity again.
  if (w.resetsAt) {
    const t = Date.parse(w.resetsAt);
    if (Number.isFinite(t) && t <= nowMs) return 100;
  }
  return Math.max(0, Math.min(100, 100 - w.utilizationPct));
}

function windowResetMs(w: QuotaGroupWindow | undefined): number | null {
  if (!w || 'unknown' in w || !w.resetsAt) return null;
  const t = Date.parse(w.resetsAt);
  return Number.isFinite(t) ? t : null;
}

/**
 * One group's reading from an account snapshot. Null when the snapshot is not an
 * Antigravity reading (never guessed from a Claude/Codex shape) or has no time.
 */
export function groupReadingFromSnapshot(
  snap: AccountQuotaSnapshot | null | undefined,
  nowMs: number,
  group: AntigravityQuotaGroup = 'gemini',
): AgyGroupReading | null {
  if (!snap || !snap.source || !ANTIGRAVITY_READING_SOURCES.includes(snap.source) || !snap.groups) return null;
  const measuredAtMs = Date.parse(snap.measuredAt ?? '');
  if (!Number.isFinite(measuredAtMs)) return null;
  const g = snap.groups[group];
  return {
    fiveHourRemainingPct: windowRemaining(g?.fiveHour, nowMs),
    weeklyRemainingPct: windowRemaining(g?.sevenDay, nowMs),
    measuredAtMs,
  };
}

/** The Gemini group's reading (kept for callers written against slice 1). */
export function geminiReadingFromSnapshot(snap: AccountQuotaSnapshot | null | undefined, nowMs: number): AgyGeminiReading | null {
  return groupReadingFromSnapshot(snap, nowMs, 'gemini');
}

/** The earliest future reset among a group's known windows, or null. */
export function groupEarliestResetMs(snap: AccountQuotaSnapshot | null | undefined, group: AntigravityQuotaGroup, nowMs: number): number | null {
  const g = snap?.groups?.[group];
  const resets = [windowResetMs(g?.fiveHour), windowResetMs(g?.sevenDay)].filter((t): t is number => t !== null && t > nowMs);
  return resets.length ? Math.min(...resets) : null;
}

/** The freshest Antigravity snapshot among the local row's and any peer readings. */
export function freshestSnapshot(
  candidates: ReadonlyArray<AccountQuotaSnapshot | null | undefined>,
): AccountQuotaSnapshot | null {
  let best: AccountQuotaSnapshot | null = null;
  let bestMs = -Infinity;
  for (const s of candidates) {
    if (!s || !s.source || !ANTIGRAVITY_READING_SOURCES.includes(s.source)) continue;
    const t = Date.parse(s.measuredAt ?? '');
    if (Number.isFinite(t) && t > bestMs) { best = s; bestMs = t; }
  }
  return best;
}

// ── Per-account quota state (walls + reservations) ───────────────────

export interface AntigravityWall {
  untilMs: number;
  setAtMs: number;
  /** Set when the wall was raised under the flapping brake (D9): it holds to its reset. */
  noEarlyLift?: boolean;
  /** D45: the machine that set the wall (a peer's wall lifts only under its setter's rules). */
  setBy?: string | null;
  /**
   * D116: may peers see this wall? False for a wall read only from a session's own log
   * without pid + CLI corroboration (D91): it holds locally, and the quota route never
   * serves it, so no pull cycle spreads it. Absent = publishable (older state files).
   */
  publishable?: boolean;
}

/** The remaining percentages a run was admitted against (for the isolated-sample median). */
export interface AntigravityReservationBaseline {
  fiveHourRemainingPct: number | null;
  weeklyRemainingPct: number | null;
  measuredAtMs: number;
}

export interface AntigravityReservation {
  id: string;
  lane: AntigravityLane;
  group: AntigravityQuotaGroup;
  fiveHourPct: number;
  weeklyPct: number;
  /** Admission time; for a renewed session, the start of its current hour. */
  admittedAtMs: number;
  expiresAtMs: number;
  /** Set when the run ended; a reading measured ≥ 10 min after it releases the reservation. */
  finishedAtMs?: number;
  /** Set when released (by a later reading, or explicitly). */
  releasedAtMs?: number;
  /** Last hourly renewal of a session reservation. */
  renewedAtMs?: number;
  /** P9: the last hourly re-admission that refused (the pane kept running). */
  lastRenewRefusal?: { atMs: number; reason: string };
  /** P10: consecutive refused renewals (an alert at 6; reset by an admitted renewal). */
  renewRefusals?: number;
  /** P10: the run's token count (reported at finish), for the sample sanity check. */
  tokens?: number;
  /** D64: when the run first started (never moved by a session's renewal). */
  startedAtMs?: number;
  baseline?: AntigravityReservationBaseline | null;
}

/** D6: the page reading an exhaustion contradicted. */
export interface AntigravitySuspect {
  setAtMs: number;
  fiveHourRemainingPct: number | null;
  weeklyRemainingPct: number | null;
  /** The window reset that clears the suspicion on its own (null = none known). */
  resetsAtMs: number | null;
  /** D6 'pre-exhaustion' (a reading an exhaustion contradicted) or D45 'post-wall'. */
  kind?: 'pre-exhaustion' | 'post-wall';
}

/** D45 / owner-use: one reading of a group, kept per account for the weekly owner-use estimate. */
export interface AntigravityReadingLogEntry { atMs: number; five: number | null; week: number | null }
/** Instar's own booked usage on a group (each admission, and each renewed session hour). */
export interface AntigravityBookedEntry { atMs: number; group: AntigravityQuotaGroup; five: number; week: number }

/** One isolated run's measured cost (per hour for a session). */
export interface AntigravityUsageSample {
  lane: AntigravityLane;
  group: AntigravityQuotaGroup;
  fiveHourPct: number;
  weeklyPct: number;
  atMs: number;
  /** P10: the run's tokens, when known (pct-per-token calibrates the sanity check). */
  tokens?: number;
}

export interface AntigravityQuotaStateFile {
  version: 1;
  walls: Partial<Record<AntigravityQuotaGroup, AntigravityWall>>;
  reservations: AntigravityReservation[];
  suspect?: Partial<Record<AntigravityQuotaGroup, AntigravitySuspect>>;
  /** Early wall lifts (D9), one per distinct wall. */
  earlyLifts?: Array<{ atMs: number; key: string }>;
  /** When the flapping brake last booked its repair-queue record. */
  flapReportedAtMs?: number;
  /** D71: per group, when the last wall ended at its reset (a re-wall soon after counts as a flap). */
  resetLiftAtMs?: Partial<Record<AntigravityQuotaGroup, number>>;
  /** Owner-use estimate inputs: recent readings per group and Instar's booked usage (8 days). */
  readingLog?: Partial<Record<AntigravityQuotaGroup, AntigravityReadingLogEntry[]>>;
  booked?: AntigravityBookedEntry[];
  samples?: AntigravityUsageSample[];
  /** D64: credit-balance judgements (newest last, capped at 50). */
  creditEvents?: AntigravityCreditEvent[];
  /** D105: the latest end time of an ended run the reservation cap pruned (history starts after it). */
  prunedThroughMs?: number;
}

/** Prune and remember how far back history is no longer complete (D105). */
function pruneInto(s: { reservations: AntigravityReservation[]; prunedThroughMs?: number }, list: AntigravityReservation[], nowMs: number): void {
  const kept = pruneReservations(list, nowMs);
  if (kept.length < list.length) {
    const ids = new Set(kept.map((r) => r.id));
    for (const r of list) {
      if (ids.has(r.id)) continue;
      const end = r.finishedAtMs ?? r.releasedAtMs ?? r.expiresAtMs;
      s.prunedThroughMs = Math.max(s.prunedThroughMs ?? 0, end);
    }
  }
  s.reservations = kept;
}

/**
 * D64: what a credit-balance change between two reads means.
 *  - `precautionary-pause`: it dropped and an agent run on this account (any machine)
 *    overlapped the gap — the account pauses until verified (helper C's procedure);
 *  - `unattributed-account-activity`: it dropped and no agent run overlapped — booked,
 *    the account stays open;
 *  - `new-baseline`: it rose (never evidence of no spend); `unchanged`.
 */
export type AntigravityCreditVerdict = 'precautionary-pause' | 'unattributed-account-activity' | 'new-baseline' | 'unchanged';
export interface AntigravityCreditEvent { atMs: number; fromMs: number; toMs: number; before: number; after: number; verdict: AntigravityCreditVerdict; overlapBy: string[]; detail?: string }

/** D64: the verdict from the two balances and whether an agent run overlapped the gap. */
export function agyCreditVerdict(before: number, after: number, overlapped: boolean): AntigravityCreditVerdict {
  if (after > before) return 'new-baseline';
  if (after === before) return 'unchanged';
  return overlapped ? 'precautionary-pause' : 'unattributed-account-activity';
}

const emptyState = (): AntigravityQuotaStateFile => ({ version: 1, walls: {}, reservations: [] });

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (num(v) ? v : null);

function parseState(raw: unknown): AntigravityQuotaStateFile {
  if (!raw || typeof raw !== 'object') return emptyState();
  const o = raw as Record<string, unknown>;
  const walls: AntigravityQuotaStateFile['walls'] = {};
  const w = o.walls && typeof o.walls === 'object' ? o.walls as Record<string, unknown> : {};
  for (const g of ANTIGRAVITY_GROUPS) {
    const v = w[g] as { untilMs?: unknown; setAtMs?: unknown; noEarlyLift?: unknown; setBy?: unknown } | undefined;
    if (v && num(v.untilMs) && num(v.setAtMs)) {
      walls[g] = {
        untilMs: v.untilMs, setAtMs: v.setAtMs,
        ...(v.noEarlyLift === true ? { noEarlyLift: true } : {}),
        ...(typeof v.setBy === 'string' ? { setBy: v.setBy } : {}),
      };
    }
  }
  const reservations = Array.isArray(o.reservations)
    ? (o.reservations as AntigravityReservation[]).filter((r) =>
      r && typeof r.id === 'string' && num(r.fiveHourPct) && num(r.weeklyPct)
      && num(r.admittedAtMs) && num(r.expiresAtMs))
    : [];
  const out: AntigravityQuotaStateFile = { version: 1, walls, reservations };
  if (o.suspect && typeof o.suspect === 'object') {
    const s = o.suspect as Record<string, unknown>;
    const suspect: NonNullable<AntigravityQuotaStateFile['suspect']> = {};
    for (const g of ANTIGRAVITY_GROUPS) {
      const v = s[g] as Record<string, unknown> | undefined;
      if (v && num(v.setAtMs)) {
        suspect[g] = {
          setAtMs: v.setAtMs,
          fiveHourRemainingPct: numOrNull(v.fiveHourRemainingPct),
          weeklyRemainingPct: numOrNull(v.weeklyRemainingPct),
          resetsAtMs: numOrNull(v.resetsAtMs),
          ...(v.kind === 'post-wall' || v.kind === 'pre-exhaustion' ? { kind: v.kind } : {}),
        };
      }
    }
    if (Object.keys(suspect).length) out.suspect = suspect;
  }
  if (Array.isArray(o.earlyLifts)) {
    out.earlyLifts = (o.earlyLifts as Array<{ atMs?: unknown; key?: unknown }>)
      .filter((l) => l && num(l.atMs) && typeof l.key === 'string') as Array<{ atMs: number; key: string }>;
  }
  if (num(o.flapReportedAtMs)) out.flapReportedAtMs = o.flapReportedAtMs;
  if (o.resetLiftAtMs && typeof o.resetLiftAtMs === 'object') {
    const r: Partial<Record<AntigravityQuotaGroup, number>> = {};
    for (const g of ANTIGRAVITY_GROUPS) { const v = (o.resetLiftAtMs as Record<string, unknown>)[g]; if (num(v)) r[g] = v; }
    if (Object.keys(r).length) out.resetLiftAtMs = r;
  }
  if (Array.isArray(o.samples)) {
    out.samples = (o.samples as AntigravityUsageSample[]).filter((x) =>
      x && typeof x.lane === 'string' && typeof x.group === 'string' && num(x.fiveHourPct) && num(x.weeklyPct) && num(x.atMs));
  }
  if (o.readingLog && typeof o.readingLog === 'object') {
    const rl = o.readingLog as Record<string, unknown>;
    const log: NonNullable<AntigravityQuotaStateFile['readingLog']> = {};
    for (const g of ANTIGRAVITY_GROUPS) {
      if (!Array.isArray(rl[g])) continue;
      log[g] = (rl[g] as Array<Record<string, unknown>>).filter((e) => e && num(e.atMs))
        .map((e) => ({ atMs: e.atMs as number, five: numOrNull(e.five), week: numOrNull(e.week) }));
    }
    out.readingLog = log;
  }
  if (Array.isArray(o.creditEvents)) {
    out.creditEvents = (o.creditEvents as AntigravityCreditEvent[]).filter((e) => e && num(e.atMs) && num(e.fromMs) && num(e.toMs)).slice(-50);
  }
  if (Array.isArray(o.booked)) {
    out.booked = (o.booked as AntigravityBookedEntry[]).filter((b) =>
      b && num(b.atMs) && (b.group === 'gemini' || b.group === 'claude-gpt') && num(b.five) && num(b.week));
  }
  return out;
}

/**
 * Prune: drop released or expired entries only when over the cap, oldest first. Never
 * drop an outstanding one.
 */
export function pruneReservations(list: readonly AntigravityReservation[], nowMs: number, cap = ANTIGRAVITY_RESERVATION_CAP): AntigravityReservation[] {
  const done = (r: AntigravityReservation) => r.releasedAtMs !== undefined || r.expiresAtMs <= nowMs;
  const kept = [...list];
  if (kept.length <= cap) return kept;
  const removable = kept.filter(done).sort((a, b) => (a.releasedAtMs ?? a.expiresAtMs) - (b.releasedAtMs ?? b.expiresAtMs));
  const drop = new Set<string>();
  for (const r of removable) {
    if (kept.length - drop.size <= cap) break;
    drop.add(r.id);
  }
  return kept.filter((r) => !drop.has(r.id));
}

/**
 * Where an account's quota state lives: `<slot folder>/quota-state.json`. The pool row's
 * configHome is either an agy home inside the slot (`toolless/` or `tools/`, D1) or the
 * slot folder itself; both resolve to the same slot.
 */
export function quotaStatePathForHome(configHome: string): string {
  const base = path.basename(configHome);
  const slot = base === 'toolless' || base === 'tools' ? path.dirname(configHome) : configHome;
  return path.join(slot, 'quota-state.json');
}

/**
 * One peer machine's view of an account (D3), as published on its
 * GET /subscription-pool/antigravity/quota and brought here by the 10-minute pull.
 * `walls` and `outstanding` are the PEER's own (never what it learned from others).
 */
export interface AgyPeerAccountState {
  machineId: string;
  /** When this machine fetched it. */
  fetchedAtMs: number;
  snapshot: AccountQuotaSnapshot | null;
  walls?: Partial<Record<AntigravityQuotaGroup, { untilMs: number; setAtMs: number; setBy?: string }>>;
  outstanding?: Partial<Record<AntigravityQuotaGroup, QuotaCost>>;
  /** The peer holds this account's browser profile (it can read the usage page). */
  holdsProfile?: boolean;
  /** D45: the peer judges its reading of a group suspect. */
  suspect?: Partial<Record<AntigravityQuotaGroup, boolean>>;
  /** D58: the reserve the peer is configured with (the strictest live one governs). */
  reserve?: { minFiveHourPct: number; minWeeklyPct: number };
  /** D35: the peer runs the quota reader (only such machines take part in the reader election). */
  readerEnabled?: boolean;
  /** D59: the peer's work home for this account is signed in. */
  workSignedIn?: boolean;
  /** D64/D81: the peer's recent agent runs on this account (toMs null = still running). */
  runs?: Array<{ fromMs: number; toMs: number | null; lane?: AntigravityLane }>;
  /** D98: the span the peer's served run history is complete for (from its route). */
  historyComplete?: { fromMs: number; throughMs: number };
  /** D63: the peer's latest CLI /usage reading (identity-stamped), for the suspect cross-check. */
  cliSnapshot?: AccountQuotaSnapshot | null;
  /** D105: when the peer last read the account's credit balance (null = never/unknown). */
  lastBalanceReadAtMs?: number | null;
}

export interface AntigravityQuotaGateOptions {
  thresholds?: AntigravityAdmissionInput['thresholds'];
  /** The state file for an account, or null to keep its state in memory only. */
  stateFileFor?: (accountId: string) => string | null;
  /** Peer machines' readings of an account (legacy, by row id; the freshest wins). */
  peerReadings?: (accountId: string) => ReadonlyArray<AccountQuotaSnapshot | null | undefined>;
  /**
   * D82: machine ids with antigravity-cli enabled and this account signed in, from
   * /capability-registry; null = no registry answer (the peers' published state decides).
   */
  agyReadyMachines?: (account: SubscriptionAccount) => readonly string[] | null;
  /** Peer machines' state of an account, matched by framework + email (D3). */
  peerStates?: (account: SubscriptionAccount) => ReadonlyArray<AgyPeerAccountState>;
  /** Override for the lane's measured median cost; absent ⇒ the gate's own isolated samples. */
  measuredMedian?: (lane: AntigravityLane) => Partial<QuotaCost> | null;
  /** D9: the flapping brake engaged on an account (one repair-queue record per 24 h). */
  onFlapping?: (accountId: string, detail: string) => void;
  /** D37: a wall was set locally — push it to peers holding the same account (best effort). */
  /**
   * D37/D91: a wall was set. `pushable` is false for a wall read from a session's own log
   * that is not yet corroborated (pid match AND an agreeing CLI /usage reading): the
   * caller pushes only pushable walls; peers still see every wall on their next pull.
   */
  onWallSet?: (accountId: string, group: AntigravityQuotaGroup, wall: AntigravityWall, info: { pushable: boolean }) => void;
  /**
   * D92: a wall lifted before its reset because a trusted reading showed room (early lift).
   * The server replays held conversations; reset-time lifts are replayed by SessionManager's
   * own tick, and peer lifts by the peer pull's `onPeerWallLifted`.
   */
  onWallLifted?: (accountId: string, group: AntigravityQuotaGroup, how: 'early-lift') => void;
  /**
   * D88: the account's AI-credit balance as last read (helper C's /credits read), or null
   * when unknown. While it is above 0, jobs and reviews need one lane seed of room above
   * the wall.
   */
  creditBalance?: (account: SubscriptionAccount) => number | null;
  /**
   * D105: the OLDEST last-successful balance-read time among the machines holding the
   * account (this machine and peers), or null when unknown (⇒ keep the 7-day cap).
   */
  oldestBalanceReadMs?: (accountId: string) => number | null;
  /** P9 / D47: a live session's hourly re-admission was refused; the pane keeps running, booked over-reserve. */
  onRenewRefused?: (accountId: string, reservationId: string, reason: string) => void;
  /** D45: a page reading is suspect — run a CLI /usage cross-check for this account (deduped, 10 min). */
  onSuspect?: (accountId: string, group: AntigravityQuotaGroup) => void;
  /** D45: this machine's id, stamped on the walls it sets. */
  selfMachineId?: string | null | (() => string | null);
  /**
   * D66: the ONE agent-wide reserve (replicated, set with a logged reason). When it returns
   * values they replace the configured percentages; null ⇒ the configured/default reserve.
   */
  agentReserve?: () => { minFiveHourPct: number; minWeeklyPct: number } | null;
  /** Clamps and guards that fired (reserve above 50 %, an oversized peer reservation sum): a repair record. */
  onRepair?: (kind: 'reserve-clamped' | 'peer-reservation-sum-capped', detail: string) => void;
  /** P10: a session's renewal was refused 6 times in a row (signal only; the pane keeps running). */
  onOverReserveAlert?: (accountId: string, reservationId: string, refusals: number) => void;
}

/** The gate's admission: the shared decision, plus the P9 corruption-guard refusal. */
export type AntigravityGateAdmission = AntigravityAdmission | { admit: false; reason: 'reservation-cap' };

export interface AntigravityRunSpec {
  lane: AntigravityLane;
  /** The run's model; picks the quota group (a Claude/GPT model uses `claude-gpt`). */
  model?: string | null;
  /** The run's deadline (job/review timeout); a session defaults to one renewable hour. */
  deadlineMs?: number;
  /** For a session: its expected hours (the seed is per hour). */
  sessionHours?: number;
  /** Where the work came from (T3 owner-work gate); default by lane. */
  work?: AgyWorkOrigin;
}

export interface AntigravityPeekOptions {
  /**
   * D8: no fallback exists — the thresholds give way, only a wall (or an empty window)
   * refuses. Always in force for lane `session` (the reserve applies to `job` and
   * `reviewer` only; spec §6.4).
   */
  untilWall?: boolean;
  /**
   * D89: the review lane's NEXT reviewer door is metered (pay per use), so for the reserve the
   * review lane counts as having no fallback: admitted down to the wall (D88 still applies).
   */
  nextReviewerDoorMetered?: boolean;
  /** Display only: no settlement, lift bookkeeping or suspect clearing is written. */
  dryRun?: boolean;
  /** Round 2: screening only — the spawn gates emit no repair or owner-verification event. */
  silent?: boolean;
}

/** What GET /subscription-pool/antigravity/quota publishes per account and group (D3). */
export interface AntigravityGroupState {
  /** `setBy`: the machine that set it (D45). */
  wall: { untilMs: number; setAtMs: number; setBy: string | null } | null;
  outstanding: QuotaCost;
  suspect: boolean;
  /** D45: when the suspicion clears on its own (the reset), null = none / unknown. */
  suspectUntilMs: number | null;
  /** Owner-use estimate over the last 7 days (null windows = unknown). */
  ownerUse: ReturnType<typeof agyOwnerUseEstimate>;
}

interface CachedState { state: AntigravityQuotaStateFile; mtimeMs: number; size: number }

const zeroCost = (): QuotaCost => ({ fiveHourPct: 0, weeklyPct: 0 });

/** A reading shows room when every window it knows has something left (and it knows one). */
function showsRoom(r: AgyGroupReadingLike): boolean {
  const known = [r.fiveHourRemainingPct, r.weeklyRemainingPct].filter((v): v is number => v !== null);
  return known.length > 0 && known.every((v) => v > UNTIL_WALL_MIN_PCT);
}

/**
 * Per-account admission state: walls, reservations, suspect readings, lift history and
 * usage samples, persisted to the account's `quota-state.json` when a state file is known
 * (machine-local, never synced).
 */
export class AntigravityQuotaGate {
  private readonly memory = new Map<string, AntigravityQuotaStateFile>();
  private readonly cache = new Map<string, CachedState>();
  /** The last reading each account/group was judged on (for the D6 suspect rule). */
  private readonly lastSeen = new Map<string, { reading: AgyGroupReading; resetsAtMs: number | null; aboveThreshold: boolean }>();
  private readonly opts: AntigravityQuotaGateOptions;

  constructor(opts: AntigravityQuotaGateOptions = {}) {
    this.opts = opts;
  }

  private selfId(): string | null {
    const v = this.opts.selfMachineId;
    try { return (typeof v === 'function' ? v() : v) ?? null; } catch { return null; /* @silent-fallback-ok — unstamped wall */ }
  }

  /** The configured thresholds (D7), filled with the defaults. */
  thresholds(): { minFiveHourPct: number; minWeeklyPct: number; maxReadingAgeMs: number } {
    const t = this.opts.thresholds ?? {};
    let agent: { minFiveHourPct: number; minWeeklyPct: number } | null = null;
    try { agent = this.opts.agentReserve?.() ?? null; } catch { agent = null; /* @silent-fallback-ok — the configured reserve applies */ }
    const five = agent && num(agent.minFiveHourPct) ? agent.minFiveHourPct
      : num(t.minFiveHourPct) ? t.minFiveHourPct : ANTIGRAVITY_THRESHOLD_DEFAULTS.minFiveHourPct;
    const week = agent && num(agent.minWeeklyPct) ? agent.minWeeklyPct
      : num(t.minWeeklyPct) ? t.minWeeklyPct : ANTIGRAVITY_THRESHOLD_DEFAULTS.minWeeklyPct;
    return {
      minFiveHourPct: this.clampReserve('5-hour', five),
      minWeeklyPct: this.clampReserve('weekly', week),
      maxReadingAgeMs: num(t.maxReadingAgeMs) ? t.maxReadingAgeMs : ANTIGRAVITY_THRESHOLD_DEFAULTS.maxReadingAgeMs,
    };
  }

  private clampLogged = new Set<string>();
  /** Clamp: a reserve above 50 % is clamped to 50 and logged once per value. */
  private clampReserve(label: string, v: number): number {
    const x = Math.max(0, v);
    if (x <= ANTIGRAVITY_RESERVE_MAX_PCT) return x;
    const key = `${label}:${x}`;
    if (!this.clampLogged.has(key)) {
      this.clampLogged.add(key);
      try { this.opts.onRepair?.('reserve-clamped', `the ${label} reserve of ${x}% is above ${ANTIGRAVITY_RESERVE_MAX_PCT}%; ${ANTIGRAVITY_RESERVE_MAX_PCT}% is used`); } catch { /* @silent-fallback-ok — the clamp holds */ }
    }
    return ANTIGRAVITY_RESERVE_MAX_PCT;
  }

  private file(accountId: string): string | null {
    try { return this.opts.stateFileFor?.(accountId) ?? null; } catch { return null; /* @silent-fallback-ok — in-memory state */ }
  }

  /** The account's state: from memory, re-read from disk only when the file changed (S9). */
  load(accountId: string): AntigravityQuotaStateFile {
    const file = this.file(accountId);
    if (!file) {
      let s = this.memory.get(accountId);
      if (!s) { s = emptyState(); this.memory.set(accountId, s); }
      return s;
    }
    let st: fs.Stats;
    try {
      st = fs.statSync(file);
    } catch {
      // @silent-fallback-ok — spec §3.1: a missing state file starts empty; the next reading or exhaustion rebuilds it.
      const cached = this.cache.get(accountId);
      if (cached) return cached.state;
      let s = this.memory.get(accountId);
      if (!s) { s = emptyState(); this.memory.set(accountId, s); }
      return s;
    }
    const cached = this.cache.get(accountId);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) return cached.state;
    let state: AntigravityQuotaStateFile;
    try {
      state = parseState(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      // @silent-fallback-ok — spec §3.1: a corrupt state file starts empty; the next reading or exhaustion rebuilds it.
      state = emptyState();
    }
    this.cache.set(accountId, { state, mtimeMs: st.mtimeMs, size: st.size });
    return state;
  }

  private save(accountId: string, state: AntigravityQuotaStateFile): void {
    const file = this.file(accountId);
    if (!file) { this.memory.set(accountId, state); return; }
    const prevMask = process.umask(0o077);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, file);
      const st = fs.statSync(file);
      this.cache.set(accountId, { state, mtimeMs: st.mtimeMs, size: st.size });
    } catch (err) {
      // @silent-fallback-ok — the in-memory copy still holds; logged so a persistent fault is seen.
      this.cache.set(accountId, { state, mtimeMs: -1, size: -1 });
      this.memory.set(accountId, state);
      console.warn(`[antigravity-quota] could not write ${file}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      process.umask(prevMask);
    }
  }

  private mutate(accountId: string, fn: (s: AntigravityQuotaStateFile) => void): AntigravityQuotaStateFile {
    const s = this.load(accountId);
    fn(s);
    this.save(accountId, s);
    return s;
  }

  private recentLifts(s: AntigravityQuotaStateFile, nowMs: number): Array<{ atMs: number; key: string }> {
    return (s.earlyLifts ?? []).filter((l) => nowMs - l.atMs <= ANTIGRAVITY_FLAP_WINDOW_MS);
  }

  /** True while the flapping brake holds for this account (D9). */
  isFlapping(accountId: string, nowMs: number): boolean {
    return this.recentLifts(this.load(accountId), nowMs).length >= ANTIGRAVITY_FLAP_LIFTS;
  }

  /**
   * An agy run reported quota exhaustion: wall the account's group until `untilMs`.
   * `snapshot` (optional) is the account's freshest reading; without it the last reading
   * this gate judged the account on is used for the D6 suspect check.
   */
  markWalled(
    accountId: string, untilMs: number, nowMs: number, group: AntigravityQuotaGroup = 'gemini',
    snapshot?: AccountQuotaSnapshot | null, window?: 'fiveHour' | 'sevenDay',
    /** D91: where the wall came from. A session-log wall is pushed only with pid + CLI corroboration. */
    origin?: { source: 'run-error' | 'session-log'; pidMatches?: boolean; cliAgrees?: boolean },
  ): void {
    const seen = this.seenFor(accountId, group, snapshot ?? null, nowMs);
    const pushable = origin?.source !== 'session-log' || (origin.pidMatches === true && origin.cliAgrees === true);
    let flapReport: string | null = null;
    const after = this.mutate(accountId, (s) => {
      const prev = s.walls[group];
      // D71: a wall that ended at its reset is the last reset; a re-wall within 15 min of it
      // counts toward the flapping brake.
      if (prev && prev.untilMs <= nowMs) s.resetLiftAtMs = { ...(s.resetLiftAtMs ?? {}), [group]: prev.untilMs };
      const lastReset = s.resetLiftAtMs?.[group] ?? null;
      if (lastReset !== null && nowMs - lastReset >= 0 && nowMs - lastReset <= ANTIGRAVITY_RESET_REWALL_MS) {
        flapReport = this.bookFlap(s, accountId, `reset:${group}:${lastReset}`, nowMs);
      }
      const flapping = this.recentLifts(s, nowMs).length >= ANTIGRAVITY_FLAP_LIFTS;
      const until = agyWallEndMs({ snapshot: snapshot ?? null, group, nowMs, hintMs: untilMs, lastResetAtMs: lastReset, ...(window ? { window } : {}) });
      s.walls[group] = {
        untilMs: Math.max(until, prev && prev.untilMs > nowMs ? prev.untilMs : 0),
        setAtMs: nowMs,
        setBy: this.selfId(),
        ...(flapping || (prev?.noEarlyLift && prev.untilMs > nowMs) ? { noEarlyLift: true } : {}),
        // D116: an already-live publishable wall stays publishable; a new one is publishable when corroborated.
        publishable: pushable || (!!prev && prev.untilMs > nowMs && prev.publishable !== false),
      };
      // D6: a reading with room above the thresholds, taken shortly before an exhaustion,
      // is not trusted until the page shows less remaining or the window resets.
      if (seen && seen.aboveThreshold && nowMs - seen.reading.measuredAtMs <= ANTIGRAVITY_SUSPECT_WINDOW_MS && seen.reading.measuredAtMs <= nowMs) {
        s.suspect = {
          ...(s.suspect ?? {}),
          [group]: {
            setAtMs: nowMs,
            fiveHourRemainingPct: seen.reading.fiveHourRemainingPct,
            weeklyRemainingPct: seen.reading.weeklyRemainingPct,
            resetsAtMs: seen.resetsAtMs,
            kind: 'pre-exhaustion',
          },
        };
      }
    });
    const wall = after.walls[group];
    if (wall) {
      try { this.opts.onWallSet?.(accountId, group, { ...wall }, { pushable: wall.publishable !== false }); } catch { /* @silent-fallback-ok — peers still see it on their next 10-minute pull */ }
    }
    if (flapReport) {
      try { this.opts.onFlapping?.(accountId, flapReport); } catch { /* @silent-fallback-ok — the brake holds; the record is observability */ }
    }
  }

  /** Book one flap (an early lift, or a re-wall soon after a reset) and say whether to report. */
  private bookFlap(s: AntigravityQuotaStateFile, accountId: string, key: string, nowMs: number): string | null {
    const lifts = this.recentLifts(s, nowMs);
    if (!lifts.some((l) => l.key === key)) lifts.push({ atMs: nowMs, key });
    s.earlyLifts = lifts.slice(-20);
    if (lifts.length >= ANTIGRAVITY_FLAP_LIFTS && (s.flapReportedAtMs === undefined || nowMs - s.flapReportedAtMs > ANTIGRAVITY_FLAP_WINDOW_MS)) {
      s.flapReportedAtMs = nowMs;
      return `The Antigravity account ${accountId} hit its quota wall and showed room again ${lifts.length} times in 24 hours; `
        + 'its usage page is not trusted to lift a wall early until each wall reaches its reset.';
    }
    return null;
  }

  private seenFor(accountId: string, group: AntigravityQuotaGroup, snapshot: AccountQuotaSnapshot | null, nowMs: number) {
    if (snapshot) {
      const reading = groupReadingFromSnapshot(snapshot, nowMs, group);
      if (reading) return { reading, resetsAtMs: groupEarliestResetMs(snapshot, group, reading.measuredAtMs), aboveThreshold: this.aboveThreshold(reading) };
    }
    return this.lastSeen.get(`${accountId}\u0000${group}`) ?? null;
  }

  private aboveThreshold(r: AgyGroupReading): boolean {
    const th = this.thresholds();
    const known = [r.fiveHourRemainingPct !== null, r.weeklyRemainingPct !== null].some(Boolean);
    return known
      && (r.fiveHourRemainingPct === null || r.fiveHourRemainingPct >= th.minFiveHourPct)
      && (r.weeklyRemainingPct === null || r.weeklyRemainingPct >= th.minWeeklyPct);
  }

  /** The active local wall's end, or null. */
  wallUntil(accountId: string, nowMs: number, group: AntigravityQuotaGroup = 'gemini'): number | null {
    const w = this.load(accountId).walls[group]?.untilMs ?? null;
    return w !== null && w > nowMs ? w : null;
  }

  private peers(account: SubscriptionAccount): ReadonlyArray<AgyPeerAccountState> {
    try { return this.opts.peerStates?.(account) ?? []; } catch { return []; /* @silent-fallback-ok — local state only */ }
  }

  /** Every snapshot known for an account: the local row, legacy peer readings, and peer states. */
  private snapshotCandidates(account: SubscriptionAccount): Array<AccountQuotaSnapshot | null | undefined> {
    let legacy: ReadonlyArray<AccountQuotaSnapshot | null | undefined> = [];
    try { legacy = this.opts.peerReadings?.(account.id) ?? []; } catch { legacy = []; /* @silent-fallback-ok — local reading only */ }
    const peers = this.peers(account);
    return [account.lastQuota, ...legacy, ...peers.map((p) => p.snapshot), ...peers.map((p) => p.cliSnapshot)];
  }

  /** The freshest snapshot for an account (local row or a peer machine's reading). */
  snapshotFor(account: SubscriptionAccount): AccountQuotaSnapshot | null {
    return freshestSnapshot(this.snapshotCandidates(account));
  }

  /** D3: the wall in force — the later of the local wall and every peer's. */
  effectiveWall(account: SubscriptionAccount, group: AntigravityQuotaGroup, nowMs: number): (AntigravityWall & { source: string }) | null {
    let best: (AntigravityWall & { source: string }) | null = null;
    const local = this.load(account.id).walls[group];
    if (local && local.untilMs > nowMs) best = { ...local, source: 'local' };
    for (const p of this.peers(account)) {
      const w = p.walls?.[group];
      if (!w || !num(w.untilMs) || !num(w.setAtMs) || w.untilMs <= nowMs) continue;
      if (!best || w.untilMs > best.untilMs) best = { untilMs: w.untilMs, setAtMs: w.setAtMs, setBy: w.setBy ?? p.machineId, source: p.machineId };
    }
    // The flapping brake is this machine's judgement of the account: it holds whichever wall is in force.
    if (best && !best.noEarlyLift && local?.noEarlyLift && local.untilMs > nowMs) best = { ...best, noEarlyLift: true };
    return best;
  }

  /** Outstanding reservations on an account and group, as of a reading measured at `readingAtMs` (local only). */
  outstanding(accountId: string, group: AntigravityQuotaGroup, nowMs: number, readingAtMs: number | null): QuotaCost {
    const sum = zeroCost();
    for (const r of this.load(accountId).reservations) {
      if (r.group !== group || r.releasedAtMs !== undefined || r.expiresAtMs <= nowMs) continue;
      if (r.finishedAtMs !== undefined && readingAtMs !== null && readingAtMs >= r.finishedAtMs + ANTIGRAVITY_RELEASE_AFTER_FINISH_MS) continue;
      sum.fiveHourPct += r.fiveHourPct;
      sum.weeklyPct += r.weeklyPct;
    }
    return sum;
  }

  /** D3: the sum of fresh peers' outstanding reservations on this account and group. */
  peerOutstanding(account: SubscriptionAccount, group: AntigravityQuotaGroup, nowMs: number): QuotaCost {
    const sum = zeroCost();
    for (const p of this.peers(account)) {
      if (!num(p.fetchedAtMs) || nowMs - p.fetchedAtMs > ANTIGRAVITY_PEER_STATE_MAX_AGE_MS) continue;
      const o = p.outstanding?.[group];
      if (!o) continue;
      // Clamp: one peer's sum is capped at 500 × the largest lane seed (a corruption guard).
      const capFive = ANTIGRAVITY_PEER_SUM_CAP_SEEDS * Math.max(...Object.values(ANTIGRAVITY_SEED_ESTIMATES).map((x) => x.fiveHourPct));
      const capWeek = ANTIGRAVITY_PEER_SUM_CAP_SEEDS * Math.max(...Object.values(ANTIGRAVITY_SEED_ESTIMATES).map((x) => x.weeklyPct));
      const five = num(o.fiveHourPct) && o.fiveHourPct > 0 ? o.fiveHourPct : 0;
      const week = num(o.weeklyPct) && o.weeklyPct > 0 ? o.weeklyPct : 0;
      if (five > capFive || week > capWeek) {
        try { this.opts.onRepair?.('peer-reservation-sum-capped', `${p.machineId} published ${five}% / ${week}% outstanding on ${account.id} (${group}); capped`); } catch { /* @silent-fallback-ok — the cap holds */ }
      }
      sum.fiveHourPct += Math.min(five, capFive);
      sum.weeklyPct += Math.min(week, capWeek);
    }
    return sum;
  }

  /** D26: how many peers holding this account are stale (older than two pulls, under 24 h). */
  stalePeerCount(account: SubscriptionAccount, nowMs: number): number {
    let n = 0;
    for (const p of this.peers(account)) {
      if (!num(p.fetchedAtMs)) continue;
      const age = nowMs - p.fetchedAtMs;
      if (age > ANTIGRAVITY_PEER_STATE_MAX_AGE_MS && age <= ANTIGRAVITY_STALE_PEER_MARGIN_MAX_MS) n += 1;
    }
    return n;
  }

  /** The run's estimate plus the D26 margin: one lane seed per stale peer. */
  estimateWithPeerMargin(account: SubscriptionAccount, spec: AntigravityRunSpec, nowMs: number): QuotaCost {
    const base = this.estimate(spec);
    const stale = this.stalePeerCount(account, nowMs);
    if (stale === 0) return base;
    const seed = ANTIGRAVITY_SEED_ESTIMATES[spec.lane];
    return { fiveHourPct: base.fiveHourPct + stale * seed.fiveHourPct, weeklyPct: base.weeklyPct + stale * seed.weeklyPct };
  }

  /**
   * The group's reading for admission (D6, D45): the freshest snapshot, or null (unknown)
   * while it is suspect. A suspicion clears ONLY when its reset passes, or when a CLI
   * /usage reading taken after it agrees with the page within one point. A page reading
   * taken after a wall, before the wall's reset, that still shows room is suspect (it
   * cannot lift the wall alone); a suspicion asks for a CLI cross-check (`onSuspect`).
   */
  readingFor(account: SubscriptionAccount, group: AntigravityQuotaGroup, nowMs: number, dryRun = false): { reading: AgyGroupReading | null; suspect: boolean; snapshot: AccountQuotaSnapshot | null; suspectUntilMs?: number | null } {
    const cands = this.snapshotCandidates(account);
    const snapshot = freshestSnapshot(cands);
    const reading = groupReadingFromSnapshot(snapshot, nowMs, group);
    const bySource = (src: string) => groupReadingFromSnapshot(freshestSnapshot(cands.filter((c) => c?.source === src)), nowMs, group);
    const cli = bySource('antigravity-cli-usage');
    const page = bySource('antigravity-usage-page');
    const stored = this.load(account.id).suspect?.[group];
    if (stored) {
      const resetPassed = stored.resetsAtMs !== null && stored.resetsAtMs <= nowMs;
      const confirmed = cli !== null && cli.measuredAtMs > stored.setAtMs && agyReadingsAgree(page, cli);
      if (resetPassed || confirmed) {
        if (!dryRun) this.mutate(account.id, (s) => { if (s.suspect) delete s.suspect[group]; });
      } else {
        if (!dryRun) this.askCrossCheck(account.id, group, nowMs);
        return { reading: null, suspect: true, snapshot, suspectUntilMs: stored.resetsAtMs };
      }
    }
    // D45: after a wall, a page reading showing room is not believed on its own.
    const wall = this.effectiveWall(account, group, nowMs);
    if (wall && reading && snapshot?.source === 'antigravity-usage-page' && reading.measuredAtMs > wall.setAtMs && showsRoom(reading)) {
      const confirmed = cli !== null && cli.measuredAtMs > wall.setAtMs && agyReadingsAgree(reading, cli);
      if (!confirmed) {
        if (!dryRun) {
          this.mutate(account.id, (s) => {
            s.suspect = {
              ...(s.suspect ?? {}),
              [group]: {
                setAtMs: wall.setAtMs,
                fiveHourRemainingPct: reading.fiveHourRemainingPct,
                weeklyRemainingPct: reading.weeklyRemainingPct,
                resetsAtMs: wall.untilMs,
                kind: 'post-wall',
              },
            };
          });
          this.askCrossCheck(account.id, group, nowMs);
        }
        return { reading: null, suspect: true, snapshot, suspectUntilMs: wall.untilMs };
      }
    }
    if (reading && !dryRun) {
      this.lastSeen.set(`${account.id}\u0000${group}`, {
        reading,
        resetsAtMs: groupEarliestResetMs(snapshot, group, reading.measuredAtMs),
        aboveThreshold: this.aboveThreshold(reading),
      });
      this.logReading(account.id, group, reading, nowMs);
    }
    return { reading, suspect: false, snapshot };
  }

  private readonly crossCheckAt = new Map<string, number>();
  private askCrossCheck(accountId: string, group: AntigravityQuotaGroup, nowMs: number): void {
    // P8/D63: deduped per ACCOUNT (one /usage read covers both groups); the reader then
    // lets only the elected machine run it, once per cadence.
    void group;
    const key = accountId;
    const last = this.crossCheckAt.get(key);
    if (last !== undefined && nowMs - last < 10 * MINUTE_MS) return;
    this.crossCheckAt.set(key, nowMs);
    try { this.opts.onSuspect?.(accountId, group); } catch { /* @silent-fallback-ok — the suspicion holds until its reset */ }
  }

  /** Owner-use input: keep each new reading of a group (8 days, capped). */
  private logReading(accountId: string, group: AntigravityQuotaGroup, r: AgyGroupReading, nowMs: number): void {
    const prev = this.load(accountId).readingLog?.[group] ?? [];
    if (prev.length && prev[prev.length - 1].atMs >= r.measuredAtMs) return;
    this.mutate(accountId, (s) => {
      const log = (s.readingLog?.[group] ?? []).filter((e) => nowMs - e.atMs <= OWNER_USE_KEEP_MS);
      log.push({ atMs: r.measuredAtMs, five: r.fiveHourRemainingPct, week: r.weeklyRemainingPct });
      s.readingLog = { ...(s.readingLog ?? {}), [group]: log.slice(-OWNER_USE_LOG_CAP) };
    });
  }

  private bookUsage(s: AntigravityQuotaStateFile, group: AntigravityQuotaGroup, cost: QuotaCost, nowMs: number): void {
    const list = (s.booked ?? []).filter((b) => nowMs - b.atMs <= OWNER_USE_KEEP_MS);
    list.push({ atMs: nowMs, group, five: cost.fiveHourPct, week: cost.weeklyPct });
    s.booked = list.slice(-OWNER_USE_LOG_CAP);
  }

  /** The owner-use estimate for an account and group over the last 7 days (null windows = unknown). */
  ownerUse(accountId: string, group: AntigravityQuotaGroup, nowMs: number): ReturnType<typeof agyOwnerUseEstimate> {
    const s = this.load(accountId);
    const since = nowMs - ANTIGRAVITY_WEEKLY_WINDOW_MS;
    return agyOwnerUseEstimate(
      (s.readingLog?.[group] ?? []).filter((e) => e.atMs >= since),
      (s.booked ?? []).filter((b) => b.group === group && b.atMs >= since),
    );
  }

  /** True while any group of the account is suspect here (non-readers skip only on a non-suspect reading). */
  hasSuspect(accountId: string): boolean {
    const s = this.load(accountId).suspect;
    return !!s && Object.keys(s).length > 0;
  }

  /**
   * D58: the reserve for an account = the strictest among this machine's configured one and
   * every live peer holding the account (each serves its own on the quota route).
   */
  effectiveThresholds(account: SubscriptionAccount, nowMs: number): { minFiveHourPct: number; minWeeklyPct: number; maxReadingAgeMs: number } {
    // D66 (replaces D58): the reserve is ONE agent-wide replicated value (`agentReserve`);
    // a peer's published reserve no longer tightens it here. "Strictest" only resolves
    // concurrent conflicting writes, inside the replicated store (agentReserve.ts).
    void account; void nowMs;
    return this.thresholds();
  }

  /** Pure-ish decision for one run on one account (bookkeeping only; see AntigravityPeekOptions). */
  /** Live (not released, not expired) reservations on an account. */
  /** D122: agy runs on this account on THIS machine that have not finished (admitted, unfinished, unexpired). */
  liveRunCount(accountId: string, nowMs: number): number {
    return this.load(accountId).reservations.filter((r) => r.finishedAtMs === undefined && r.releasedAtMs === undefined && r.expiresAtMs > nowMs).length;
  }

  liveReservationCount(accountId: string, nowMs: number): number {
    return this.load(accountId).reservations.filter((r) => r.releasedAtMs === undefined && r.expiresAtMs > nowMs).length;
  }

  private readonly lastRefusals = new Map<string, { atMs: number; lane: AntigravityLane; reason: string }>();

  /** The account's last admission refusal on this machine (the Accounts row shows it). */
  lastRefusal(accountId: string): { atMs: number; lane: AntigravityLane; reason: string } | null {
    return this.lastRefusals.get(accountId) ?? null;
  }

  peek(account: SubscriptionAccount, run: AntigravityLane | AntigravityRunSpec, nowMs: number, opts: AntigravityPeekOptions = {}): AntigravityGateAdmission {
    const d = this.peekInner(account, run, nowMs, opts);
    if (!d.admit && !opts.dryRun) {
      this.lastRefusals.set(account.id, { atMs: nowMs, lane: typeof run === 'string' ? run : run.lane, reason: d.reason });
    }
    return d;
  }

  private peekInner(account: SubscriptionAccount, run: AntigravityLane | AntigravityRunSpec, nowMs: number, opts: AntigravityPeekOptions): AntigravityGateAdmission {
    const spec: AntigravityRunSpec = typeof run === 'string' ? { lane: run } : run;
    // D11/D24: the spawn gates (home, identity, config, version, owner work) run first,
    // in every lane; quota is decided only for an account they admit.
    const gates = runAgySpawnGates({
      account: { id: account.id, email: account.email, configHome: account.configHome },
      lane: spec.lane,
      nowMs,
      ...(spec.work ? { work: spec.work } : {}),
      ...(opts.silent ? { silent: true } : {}),
    });
    if (!gates.admit) return { admit: false, reason: gates.reason };
    // P9: the cap is a corruption guard; reaching it refuses with a reason (never grows the file).
    if (this.liveReservationCount(account.id, nowMs) >= ANTIGRAVITY_RESERVATION_CAP) return { admit: false, reason: 'reservation-cap' };
    const group = quotaGroupForModel(spec.model);
    const { reading } = this.readingFor(account, group, nowMs, opts.dryRun);
    if (reading && !opts.dryRun) this.settle(account.id, group, reading, nowMs);
    const wall = this.effectiveWall(account, group, nowMs);
    const th = this.effectiveThresholds(account, nowMs);
    // D41: the job/review reserve scales with the share of each window still to elapse.
    const snap = this.snapshotFor(account);
    const gw = snap?.groups?.[group];
    const scaled = {
      minFiveHourPct: agyScaledReserve(th.minFiveHourPct, windowResetMs(gw?.fiveHour), ANTIGRAVITY_FIVE_HOUR_WINDOW_MS, nowMs),
      minWeeklyPct: agyScaledReserve(th.minWeeklyPct, windowResetMs(gw?.sevenDay), ANTIGRAVITY_WEEKLY_WINDOW_MS, nowMs),
      maxReadingAgeMs: th.maxReadingAgeMs,
    };
    const local = this.outstanding(account.id, group, nowMs, reading?.measuredAtMs ?? null);
    const peer = this.peerOutstanding(account, group, nowMs);
    // The reserve holds back jobs and reviews only. An interactive session (the owner's own
    // conversation on the owner's account, T3) is admitted below it, down to the wall.
    const untilWall = opts.untilWall === true || spec.lane === 'session' || (spec.lane === 'reviewer' && opts.nextReviewerDoorMetered === true);
    const decision = decideAntigravityAdmission({
      lane: spec.lane,
      nowMs,
      reading,
      thresholds: untilWall
        ? { minFiveHourPct: UNTIL_WALL_MIN_PCT, minWeeklyPct: UNTIL_WALL_MIN_PCT, maxReadingAgeMs: th.maxReadingAgeMs }
        : scaled,
      wallUntilMs: wall?.untilMs ?? null,
      // Under the flapping brake no reading lifts the wall early (D9); a peer's wall lifts
      // only under its setter's rules (D45) — it disappears from that peer's published state.
      wallSetAtMs: wall ? (wall.noEarlyLift || wall.source !== 'local' || !this.liftAllowed(account, snap, reading, wall) ? Number.MAX_SAFE_INTEGER : wall.setAtMs) : null,
      outstandingReservations: untilWall ? zeroCost() : {
        fiveHourPct: local.fiveHourPct + peer.fiveHourPct,
        weeklyPct: local.weeklyPct + peer.weeklyPct,
      },
      candidateEstimate: untilWall ? zeroCost() : this.estimateWithPeerMargin(account, spec, nowMs),
    });
    // D79/D100: between pulls each machine admits a job or review only when
    //   est ≤ (remaining − reserve − local outstanding − peer outstanding) / N_active,
    // each term subtracted exactly once; N_active = machines with antigravity-cli enabled
    // and the account signed in (D82; the larger count during churn). Sessions are
    // stated separately: the reserve does not apply to them (down to the wall).
    if (decision.admit && decision.basis === 'reading' && !untilWall && reading) {
      // D115: the share is computed ONCE per pull interval (per account and group) and every
      // local admission debits it, so a burst between pulls cannot re-divide the shrinking rest.
      const est = this.estimateWithPeerMargin(account, spec, nowMs);
      const epoch = Math.floor(nowMs / ANTIGRAVITY_PEER_PULL_INTERVAL_MS);
      const key = `${account.id}\u0000${group}`;
      let sh = this.shares.get(key);
      if (!sh || sh.epoch !== epoch) {
        const machines = this.machinesHolding(account, nowMs);
        // D115/D123: share = (remaining − reserve − ALL outstanding unexpired commitments, local
        // and peer) / N_active, once per interval; local admissions debit it (no recompute).
        // Local outstanding is subtracted too, so a second pull against the same reading does not
        // hand out the room this machine's still-running work already holds.
        const part = (remaining: number | null, reserve: number, out: number): number | null =>
          remaining === null ? null : (remaining - reserve - out) / machines;
        sh = {
          epoch,
          five: part(reading.fiveHourRemainingPct, scaled.minFiveHourPct, local.fiveHourPct + peer.fiveHourPct),
          week: part(reading.weeklyRemainingPct, scaled.minWeeklyPct, local.weeklyPct + peer.weeklyPct),
          debitFive: 0,
          debitWeek: 0,
        };
        this.shares.set(key, sh);
      }
      const over = (share: number | null, debit: number, cost: number) => share !== null && debit + cost > share + 1e-9;
      if (over(sh.five, sh.debitFive, est.fiveHourPct) || over(sh.week, sh.debitWeek, est.weeklyPct)) {
        return { admit: false, reason: 'quota-reserve' };
      }
      if (!opts.dryRun) { sh.debitFive += est.fiveHourPct; sh.debitWeek += est.weeklyPct; }
    }
    // D88: while the AI-credit balance is above 0 a run that reaches the wall could spill into
    // paid credits, so jobs and reviews (even with no fallback, D8/D89) need at least one lane
    // seed of room above the wall, after everything already reserved. No reading ⇒ refused.
    if (decision.admit && spec.lane !== 'session') {
      let balance: number | null = null;
      try { balance = this.opts.creditBalance?.(account) ?? null; } catch { balance = null; /* @silent-fallback-ok — unknown balance: the reserve rules alone apply */ }
      if (balance !== null && balance > 0) {
        const seed = ANTIGRAVITY_SEED_ESTIMATES[spec.lane];
        const room = (remaining: number | null, localOut: number, peerOut: number, need: number) =>
          remaining !== null && remaining - localOut - peerOut >= need - 1e-9;
        if (!reading
          || !room(reading.fiveHourRemainingPct, local.fiveHourPct, peer.fiveHourPct, seed.fiveHourPct)
          || !room(reading.weeklyRemainingPct, local.weeklyPct, peer.weeklyPct, seed.weeklyPct)) {
          return { admit: false, reason: 'quota-reserve' };
        }
      }
    }
    if (decision.admit && wall && wall.untilMs > nowMs && !opts.dryRun) this.noteEarlyLift(account.id, group, wall, nowMs);
    return decision;
  }

  /**
   * D79: live machines holding the account — this one plus every peer seen holding it in
   * the last 24 h (fresh or stale: during churn the larger count is used).
   */
  machinesHolding(account: SubscriptionAccount, nowMs: number): number {
    // D82: only machines with antigravity-cli enabled and this account signed in count.
    // Interim source: peers seen in the last 24 h whose work home is not reported signed out
    // (a peer only publishes when the framework is enabled there).
    const ids = new Set<string>();
    for (const p of this.peers(account)) {
      if (!num(p.fetchedAtMs) || nowMs - p.fetchedAtMs > ANTIGRAVITY_STALE_PEER_MARGIN_MAX_MS) continue;
      if (p.workSignedIn === false) continue;
      ids.add(p.machineId);
    }
    const interim = 1 + ids.size;
    // /capability-registry (when it answers): the larger count wins during churn.
    let registry: readonly string[] | null = null;
    try { registry = this.opts.agyReadyMachines?.(account) ?? null; } catch { registry = null; /* @silent-fallback-ok — interim count */ }
    if (!registry) return interim;
    const self = this.selfId();
    const reg = new Set(registry);
    if (self) reg.add(self);
    return Math.max(interim, Math.max(1, reg.size));
  }

  /**
   * P10: a CLI /usage reading lifts a wall only when it passed its own identity check (the
   * snapshot names this account's email) and shows room in the walled group. A page
   * reading lifts under D45 (readingFor already made a post-wall page reading suspect).
   */
  private liftAllowed(account: SubscriptionAccount, snap: AccountQuotaSnapshot | null, reading: AgyGroupReading | null, wall: AntigravityWall): boolean {
    if (!snap || !reading || reading.measuredAtMs <= wall.setAtMs) return true; // nothing to lift with
    if (snap.source !== 'antigravity-cli-usage') return true;
    const identity = (snap as { identity?: unknown }).identity;
    const email = (account.email ?? '').trim().toLowerCase();
    if (typeof identity !== 'string' || !email || identity.trim().toLowerCase() !== email) return false;
    return showsRoom(reading);
  }

  /** A non-suspect reading taken after a wall showed room: the wall lifts; book it (D9). */
  private noteEarlyLift(accountId: string, group: AntigravityQuotaGroup, wall: AntigravityWall & { source: string }, nowMs: number): void {
    const key = `${wall.source}:${group}:${wall.setAtMs}`;
    let report: string | null = null;
    this.mutate(accountId, (s) => {
      if (wall.source === 'local' && s.walls[group]?.setAtMs === wall.setAtMs) delete s.walls[group];
      report = this.bookFlap(s, accountId, key, nowMs);
    });
    if (report) {
      try { this.opts.onFlapping?.(accountId, report); } catch { /* @silent-fallback-ok — the brake holds; the record is observability */ }
    }
    if (wall.source === 'local') {
      try { this.opts.onWallLifted?.(accountId, group, 'early-lift'); } catch { /* @silent-fallback-ok — SessionManager also replays on its own tick */ }
    }
  }

  /**
   * Release finished reservations a reading now covers (measured ≥ 10 min after the
   * finish, D10), and book an isolated run's measured cost as a sample (D7).
   */
  private settle(accountId: string, group: AntigravityQuotaGroup, reading: AgyGroupReading, nowMs: number): void {
    const s0 = this.load(accountId);
    const due = s0.reservations.filter((r) => r.group === group && r.releasedAtMs === undefined && r.finishedAtMs !== undefined
      && reading.measuredAtMs >= r.finishedAtMs + ANTIGRAVITY_RELEASE_AFTER_FINISH_MS);
    if (due.length === 0) return;
    this.mutate(accountId, (s) => {
      for (const d of due) {
        const r = s.reservations.find((x) => x.id === d.id);
        if (!r || r.releasedAtMs !== undefined) continue;
        r.releasedAtMs = reading.measuredAtMs;
        const sample = isolatedSample(r, s.reservations, reading);
        // P10: discard a sample whose drop is more than its tokens imply (other use crept in).
        if (sample && agySampleConsistentWithTokens(sample, s.samples ?? [])) {
          s.samples = [...(s.samples ?? []), sample].slice(-SAMPLES_PER_ACCOUNT_CAP);
        }
      }
      pruneInto(s, s.reservations, nowMs);
    });
  }

  /**
   * D40: the measured cost of a lane — the 75th percentile of the most recent isolated
   * samples, once there are five; null before (the seed applies).
   */
  measuredCost(lane: AntigravityLane): QuotaCost | null {
    const all: AntigravityUsageSample[] = [];
    const states = new Set<AntigravityQuotaStateFile>([...this.memory.values(), ...[...this.cache.values()].map((c) => c.state)]);
    for (const s of states) for (const x of s.samples ?? []) if (x.lane === lane) all.push(x);
    if (all.length < ANTIGRAVITY_MEDIAN_MIN_SAMPLES) return null;
    const recent = all.sort((a, b) => a.atMs - b.atMs).slice(-MEDIAN_RECENT_SAMPLES);
    return {
      fiveHourPct: agyPercentile(recent.map((x) => x.fiveHourPct), ANTIGRAVITY_SAMPLE_PERCENTILE),
      weeklyPct: agyPercentile(recent.map((x) => x.weeklyPct), ANTIGRAVITY_SAMPLE_PERCENTILE),
    };
  }

  /** @deprecated D40 replaced the median with the 75th percentile; kept as an alias. */
  measuredMedian(lane: AntigravityLane): QuotaCost | null {
    return this.measuredCost(lane);
  }

  /**
   * The run's estimated cost (D40): the lane seed until five isolated samples exist, then
   * the measured 75th percentile (no seed floor — the real floor is the exhaustion wall).
   * A session's cost is per hour.
   */
  estimate(spec: AntigravityRunSpec): QuotaCost {
    let m: Partial<QuotaCost> | null = null;
    try {
      m = this.opts.measuredMedian ? this.opts.measuredMedian(spec.lane) : this.measuredCost(spec.lane);
    } catch { m = null; /* @silent-fallback-ok — the seed applies */ }
    const hours = spec.lane === 'session' ? Math.max(1, spec.sessionHours ?? 1) : 1;
    if (m && num(m.fiveHourPct) && num(m.weeklyPct)) {
      return { fiveHourPct: Math.max(0, m.fiveHourPct) * hours, weeklyPct: Math.max(0, m.weeklyPct) * hours };
    }
    return laneEstimate(spec.lane, null, hours);
  }

  /** Write the reservation for an admitted run; returns its id. */
  reserve(accountId: string, spec: AntigravityRunSpec, nowMs: number, baseline?: AntigravityReservationBaseline | null): string {
    const id = crypto.randomBytes(8).toString('hex');
    const cost = this.estimate({ ...spec, sessionHours: spec.lane === 'session' ? 1 : spec.sessionHours });
    const deadline = spec.deadlineMs ?? (spec.lane === 'session' ? ANTIGRAVITY_SESSION_RESERVATION_MS : HOUR_MS);
    const group = quotaGroupForModel(spec.model);
    const base = baseline ?? this.lastSeen.get(`${accountId}\u0000${group}`)?.reading ?? null;
    this.mutate(accountId, (s) => {
      pruneInto(s, [...s.reservations, {
        id, lane: spec.lane, group,
        fiveHourPct: cost.fiveHourPct, weeklyPct: cost.weeklyPct,
        admittedAtMs: nowMs, startedAtMs: nowMs, expiresAtMs: nowMs + Math.max(MINUTE_MS, deadline),
        ...(base && base.measuredAtMs <= nowMs ? { baseline: { ...base } } : {}),
      }], nowMs);
      this.bookUsage(s, group, cost, nowMs);
    });
    return id;
  }

  /**
   * D10: a session's reservation renews hourly while its pane is alive. The renewal
   * re-bases it: the hour just ended is now in the readings, so the reservation covers
   * the next hour from now (cost per hour) and lapses 75 minutes later unless renewed
   * again. Returns false when there is no such live reservation (the caller re-places).
   *
   * With `account`, the renewal re-admits the session (P9): a refusal (a wall) does NOT
   * stop the pane — the reservation still renews, and the refusal is booked on the
   * reservation and through `onRenewRefused`.
   */
  renewAgyReservation(accountId: string, reservationId: string, nowMs: number, account?: SubscriptionAccount): boolean {
    let renewed = false;
    let alertAt: number | null = null;
    const current = this.load(accountId).reservations.find((x) => x.id === reservationId);
    let refusal: string | null = null;
    if (account && current && current.releasedAtMs === undefined && current.finishedAtMs === undefined) {
      try {
        const d = this.peek(account, { lane: current.lane, model: current.group === 'claude-gpt' ? 'claude' : null }, nowMs, { dryRun: true });
        if (!d.admit) refusal = d.reason;
      } catch { refusal = null; /* @silent-fallback-ok — renewal proceeds; the pane is never stopped here */ }
    }
    this.mutate(accountId, (s) => {
      const r = s.reservations.find((x) => x.id === reservationId);
      if (!r || r.releasedAtMs !== undefined || r.finishedAtMs !== undefined) return;
      const seen = this.lastSeen.get(`${accountId}\u0000${r.group}`)?.reading ?? null;
      const span = r.lane === 'session' ? ANTIGRAVITY_SESSION_RESERVATION_MS : Math.max(MINUTE_MS, r.expiresAtMs - r.admittedAtMs);
      r.admittedAtMs = nowMs;
      r.renewedAtMs = nowMs;
      r.expiresAtMs = nowMs + span;
      if (seen && seen.measuredAtMs <= nowMs) r.baseline = { ...seen }; else delete r.baseline;
      // D47: a refused renewal keeps the pane; it is booked as over-reserve.
      if (refusal) {
        r.lastRenewRefusal = { atMs: nowMs, reason: `over-reserve:${refusal}` };
        r.renewRefusals = (r.renewRefusals ?? 0) + 1;
        if (r.renewRefusals === ANTIGRAVITY_RENEW_REFUSALS_ALERT) alertAt = r.renewRefusals;
      } else {
        delete r.lastRenewRefusal;
        delete r.renewRefusals;
      }
      this.bookUsage(s, r.group, { fiveHourPct: r.fiveHourPct, weeklyPct: r.weeklyPct }, nowMs);
      renewed = true;
    });
    if (renewed && refusal) {
      try { this.opts.onRenewRefused?.(accountId, reservationId, `over-reserve:${refusal}`); } catch { /* @silent-fallback-ok — booked on the reservation */ }
    }
    if (alertAt !== null) {
      try { this.opts.onOverReserveAlert?.(accountId, reservationId, alertAt); } catch { /* @silent-fallback-ok — signal only */ }
    }
    return renewed;
  }

  /** The run ended: a reading measured ≥ 10 minutes after now releases its reservation. */
  finish(accountId: string, reservationId: string, nowMs: number, tokens?: number): void {
    this.mutate(accountId, (s) => {
      const r = s.reservations.find((x) => x.id === reservationId);
      if (r && r.finishedAtMs === undefined) {
        r.finishedAtMs = nowMs;
        if (num(tokens) && tokens > 0) r.tokens = tokens;
      }
    });
  }

  /** Release a reservation now (the run never started, or was refused downstream). */
  release(accountId: string, reservationId: string, nowMs: number): void {
    this.mutate(accountId, (s) => {
      const r = s.reservations.find((x) => x.id === reservationId);
      if (r && r.releasedAtMs === undefined) r.releasedAtMs = nowMs;
      pruneInto(s, s.reservations, nowMs);
    });
  }

  /**
   * When an account could next take work on a group: its wall's end while walled, else
   * the earliest future reset among the group's known windows. Null when unknown.
   */
  nextRoomAtMs(account: SubscriptionAccount, group: AntigravityQuotaGroup, nowMs: number): number | null {
    const wall = this.effectiveWall(account, group, nowMs);
    if (wall) return wall.untilMs;
    return groupEarliestResetMs(this.snapshotFor(account), group, nowMs);
  }

  /**
   * D64/D81: this machine's agent runs on an account (what peers read as `recentRuns`):
   * every live run, and every ended one for ANTIGRAVITY_RUN_INTERVAL_KEEP_MS after it ended.
   */
  /** D105: how long ended runs are kept: back to the oldest holder's last balance read, 40 min to 7 days. */
  runRetentionMs(accountId: string, nowMs: number): number {
    let oldest: number | null = null;
    try { oldest = this.opts.oldestBalanceReadMs?.(accountId) ?? null; } catch { oldest = null; /* @silent-fallback-ok — unknown ⇒ the cap */ }
    if (oldest === null || !Number.isFinite(oldest)) return ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS;
    const want = nowMs - oldest + 2 * ANTIGRAVITY_PEER_PULL_INTERVAL_MS;
    return Math.min(ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS, Math.max(ANTIGRAVITY_RUN_INTERVAL_KEEP_MS, want));
  }

  /** D98/D105: the start of the span this machine's served run history is complete for. */
  historyCompleteFromMs(accountId: string, nowMs: number): number {
    const from = nowMs - this.runRetentionMs(accountId, nowMs);
    const pruned = this.load(accountId).prunedThroughMs;
    return typeof pruned === 'number' && pruned > from ? pruned : from;
  }

  /** D115: this pull interval's per-machine share per (account, group), and what local admissions debited. */
  private readonly shares = new Map<string, { epoch: number; five: number | null; week: number | null; debitFive: number; debitWeek: number }>();

  recentRuns(accountId: string, nowMs: number, keepMs: number = this.runRetentionMs(accountId, nowMs)): Array<{ fromMs: number; toMs: number | null; lane: AntigravityLane }> {
    const out: Array<{ fromMs: number; toMs: number | null; lane: AntigravityLane }> = [];
    for (const r of this.load(accountId).reservations) {
      const end = r.finishedAtMs ?? r.releasedAtMs ?? (r.expiresAtMs <= nowMs ? r.expiresAtMs : null);
      if (end !== null && nowMs - end > keepMs) continue;
      out.push({ fromMs: r.startedAtMs ?? r.admittedAtMs, toMs: end, lane: r.lane });
    }
    return out.slice(-ANTIGRAVITY_RESERVATION_CAP);
  }

  /** P14: did this machine admit agent work on the account within `windowMs`? */
  usedWithin(accountId: string, windowMs: number, nowMs: number): boolean {
    return this.load(accountId).reservations.some((r) => nowMs - (r.renewedAtMs ?? r.admittedAtMs) <= windowMs
      || (r.finishedAtMs !== undefined && nowMs - r.finishedAtMs <= windowMs));
  }

  /**
   * D64: book a credit drop no agent run overlapped ("unattributed account activity"):
   * recorded, no pause, the account stays open. helper C's `noteAgyCredits` calls this
   * through the spawn gates' `bookOwnerCreditUse`.
   */
  bookUnattributedCreditUse(accountId: string, e: { fromMs: number; toMs: number; detail: string; before?: number; after?: number }, nowMs: number): void {
    const ev: AntigravityCreditEvent = {
      atMs: nowMs, fromMs: e.fromMs, toMs: e.toMs, before: e.before ?? Number.NaN, after: e.after ?? Number.NaN,
      verdict: 'unattributed-account-activity', overlapBy: [], detail: e.detail.slice(0, 300),
    };
    this.mutate(accountId, (s) => { s.creditEvents = [...(s.creditEvents ?? []), ev].slice(-50); });
  }

  /**
   * D64: which machines ran agent work on the account during [fromMs, toMs]. A peer whose
   * state is older than two pulls cannot answer and counts as overlapping (the safe side:
   * a precautionary pause), named `<id>?`.
   */
  runsOverlapping(account: SubscriptionAccount, fromMs: number, toMs: number, nowMs: number): string[] {
    const hits: string[] = [];
    const overlaps = (a: number, b: number | null) => a <= toMs && (b === null ? nowMs : b) >= fromMs;
    // Local history: complete back to historyCompleteFromMs (D105); a gap reaching before it
    // cannot be cleared locally and counts as overlap.
    const localRuns = this.recentRuns(account.id, nowMs, ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS);
    if (localRuns.some((r) => overlaps(r.fromMs, r.toMs))) hits.push(this.selfId() ?? 'this-machine');
    else if (this.load(account.id).prunedThroughMs !== undefined && (this.load(account.id).prunedThroughMs as number) >= fromMs) hits.push(`${this.selfId() ?? 'this-machine'}?`);
    for (const p of this.peers(account)) {
      // D81: a peer's view counts only when it is at most two pulls old, was taken after the
      // gap ended, and its served run intervals (kept ANTIGRAVITY_RUN_INTERVAL_KEEP_MS) reach
      // back to the gap's start. Anything else counts AS overlap (a pause, never owner use).
      // D98: the peer states the span its history is complete for; without it, the span is
      // [pull time − the keep period, pull time].
      const from = p.historyComplete?.fromMs ?? (num(p.fetchedAtMs) ? p.fetchedAtMs - ANTIGRAVITY_RUN_INTERVAL_KEEP_MS : Number.POSITIVE_INFINITY);
      const through = p.historyComplete?.throughMs ?? p.fetchedAtMs;
      const covered = num(p.fetchedAtMs)
        && nowMs - p.fetchedAtMs <= ANTIGRAVITY_PEER_STATE_MAX_AGE_MS
        && num(through) && through >= toMs
        && from <= fromMs;
      if (!covered) { hits.push(`${p.machineId}?`); continue; }
      if ((p.runs ?? []).some((r) => overlaps(r.fromMs, r.toMs))) hits.push(p.machineId);
    }
    return hits;
  }

  /**
   * D64: judge a credit-balance change helper C read (before at fromMs, after at toMs) and
   * book it. Returns the verdict; `precautionary-pause` is the caller's (C's) cue to pause
   * the account; `unattributed-account-activity` is booked and the account stays open.
   */
  judgeCreditChange(account: SubscriptionAccount, input: { fromMs: number; toMs: number; before: number; after: number }, nowMs: number): AntigravityCreditEvent {
    const overlapBy = input.after < input.before ? this.runsOverlapping(account, input.fromMs, input.toMs, nowMs) : [];
    const ev: AntigravityCreditEvent = {
      atMs: nowMs, fromMs: input.fromMs, toMs: input.toMs, before: input.before, after: input.after,
      verdict: agyCreditVerdict(input.before, input.after, overlapBy.length > 0), overlapBy,
    };
    this.mutate(account.id, (s) => { s.creditEvents = [...(s.creditEvents ?? []), ev].slice(-50); });
    return ev;
  }

  /** This machine's OWN walls and outstanding reservations, per group (what peers read, D3). */
  publishedState(account: SubscriptionAccount, nowMs: number): Record<AntigravityQuotaGroup, AntigravityGroupState> {
    const s = this.load(account.id);
    const out = {} as Record<AntigravityQuotaGroup, AntigravityGroupState>;
    for (const g of ANTIGRAVITY_GROUPS) {
      const w = s.walls[g];
      const reading = groupReadingFromSnapshot(account.lastQuota, nowMs, g);
      out[g] = {
        // D116: only publishable walls are served to peers.
        wall: w && w.untilMs > nowMs && w.publishable !== false ? { untilMs: w.untilMs, setAtMs: w.setAtMs, setBy: w.setBy ?? this.selfId() } : null,
        outstanding: this.outstanding(account.id, g, nowMs, reading?.measuredAtMs ?? null),
        suspect: Boolean(s.suspect?.[g]),
        suspectUntilMs: s.suspect?.[g]?.resetsAtMs ?? null,
        ownerUse: this.ownerUse(account.id, g, nowMs),
      };
    }
    return out;
  }
}

/** An isolated run's cost: no other reservation overlapped it between its baseline and the reading. */
function isolatedSample(r: AntigravityReservation, all: readonly AntigravityReservation[], reading: AgyGroupReading): AntigravityUsageSample | null {
  const b = r.baseline;
  if (!b || r.finishedAtMs === undefined || b.measuredAtMs > r.admittedAtMs) return null;
  if (b.fiveHourRemainingPct === null || b.weeklyRemainingPct === null) return null;
  if (reading.fiveHourRemainingPct === null || reading.weeklyRemainingPct === null) return null;
  const from = b.measuredAtMs;
  const to = reading.measuredAtMs;
  const overlaps = all.some((o) => o.id !== r.id && o.group === r.group
    && o.admittedAtMs < to && (o.releasedAtMs ?? o.finishedAtMs ?? o.expiresAtMs) > from);
  if (overlaps) return null;
  const d5 = b.fiveHourRemainingPct - reading.fiveHourRemainingPct;
  const dW = b.weeklyRemainingPct - reading.weeklyRemainingPct;
  // A window that reset in between reads higher: not a measurement.
  if (d5 < 0 || dW < 0) return null;
  const hours = r.lane === 'session' ? Math.max(1, (r.finishedAtMs - r.admittedAtMs) / HOUR_MS) : 1;
  return { lane: r.lane, group: r.group, fiveHourPct: d5 / hours, weeklyPct: dW / hours, atMs: to, ...(num(r.tokens) ? { tokens: r.tokens } : {}) };
}

/**
 * P10: a sample is kept unless its five-hour drop is more than its tokens imply: the
 * median percent-per-token of earlier token-carrying samples × tokens × 3, plus one point.
 * Without tokens, or with fewer than 3 calibrating samples, it is kept.
 */
export function agySampleConsistentWithTokens(sample: AntigravityUsageSample, prior: readonly AntigravityUsageSample[]): boolean {
  if (!num(sample.tokens) || sample.tokens <= 0) return true;
  const rates = prior.filter((x) => x.group === sample.group && num(x.tokens) && x.tokens > 0).map((x) => x.fiveHourPct / (x.tokens as number)).sort((a, b) => a - b);
  if (rates.length < 3) return true;
  const median = rates[Math.floor(rates.length / 2)];
  const implied = median * sample.tokens;
  return sample.fiveHourPct <= implied * ANTIGRAVITY_SAMPLE_TOKEN_SLACK + 1;
}

/**
 * D71: when a wall ends. A resetsAt is trusted only when it is at least 5 minutes ahead and
 * came from a reading taken after the last reset; else the reset hint (when ahead), else
 * 5 hours. The exhausted window is the one given, or the one the reading shows empty;
 * with it unknown, the later of the group's trusted resets.
 */
export function agyWallEndMs(input: {
  snapshot: AccountQuotaSnapshot | null;
  group: AntigravityQuotaGroup;
  nowMs: number;
  hintMs?: number | null;
  lastResetAtMs?: number | null;
  window?: 'fiveHour' | 'sevenDay';
}): number {
  const { snapshot, group, nowMs } = input;
  const measuredAt = Date.parse(snapshot?.measuredAt ?? '');
  const preReset = input.lastResetAtMs != null && (!Number.isFinite(measuredAt) || measuredAt < input.lastResetAtMs);
  const trusted = (w: unknown): number | null => {
    if (preReset) return null;
    const t = windowResetMs(w as never);
    return t !== null && t >= nowMs + ANTIGRAVITY_MIN_RESET_LEAD_MS ? t : null;
  };
  const g = snapshot?.groups?.[group];
  // The exhausted window: given, or the one(s) the reading shows empty; else unknown.
  const empty = (w: unknown): boolean => {
    const x = w as { utilizationPct?: unknown } | undefined;
    return !!x && typeof x.utilizationPct === 'number' && 100 - x.utilizationPct <= 1;
  };
  const windows: Array<'fiveHour' | 'sevenDay'> = input.window ? [input.window]
    : (['fiveHour', 'sevenDay'] as const).filter((k) => empty(g?.[k]));
  const resets = (windows.length ? windows : (['fiveHour', 'sevenDay'] as const)).map((k) => trusted(g?.[k]));
  const known = resets.filter((t): t is number => t !== null);
  if (known.length) return Math.max(...known);
  if (num(input.hintMs) && input.hintMs > nowMs) return input.hintMs;
  return nowMs + 5 * HOUR_MS;
}

export type AntigravityPlacement =
  | {
      kind: 'antigravity';
      account: SubscriptionAccount;
      admission: Extract<AntigravityGateAdmission, { admit: true }>;
      /** The reservation written for this run; pass it to gate.finish() when the run ends. */
      reservationId: string;
    }
  | {
      kind: 'fallback';
      reasons: Array<{ accountId: string; reason: string }>;
      /** When the earliest refused account can next take work (wall end or window reset); null = unknown. */
      earliestRoomAtMs: number | null;
    };

const BASIS_RANK: Record<string, number> = { reading: 0, unmeasured: 1 };

/**
 * Choose the Antigravity account for one run, or say it must fail over. Only
 * `antigravity-cli` accounts are candidates. The chosen account gets the run's
 * reservation. `untilWall` (D8): no fallback exists, so the thresholds give way.
 */
export function placeAntigravityWork(
  accounts: readonly SubscriptionAccount[],
  opts: {
    lane: AntigravityLane; nowMs: number; gate: AntigravityQuotaGate; excludeId?: string | null; model?: string | null; deadlineMs?: number; sessionHours?: number; untilWall?: boolean;
    /** D89: the reviewer lane's next door is metered ⇒ admitted down to the wall. */
    nextReviewerDoorMetered?: boolean;
    /** T3: where the work came from (the owner-work spawn gate). */
    work?: AgyWorkOrigin;
    /** Accounts already refused by the chosen-candidate identity check, with the reason. */
    exclude?: ReadonlyMap<string, string>;
  },
): AntigravityPlacement {
  const spec: AntigravityRunSpec = { lane: opts.lane, model: opts.model, deadlineMs: opts.deadlineMs, sessionHours: opts.sessionHours, ...(opts.work ? { work: opts.work } : {}) };
  const group = quotaGroupForModel(opts.model);
  const th = opts.gate.thresholds();
  const reasons: Array<{ accountId: string; reason: string }> = [];
  const roomAt: number[] = [];
  const admitted: Array<{ account: SubscriptionAccount; admission: Extract<AntigravityGateAdmission, { admit: true }>; headroom: number; baseline: AntigravityReservationBaseline | null }> = [];
  for (const account of accounts) {
    if (account.framework !== AGY_POOL_FRAMEWORK) continue;
    if (opts.excludeId && account.id === opts.excludeId) { reasons.push({ accountId: account.id, reason: 'excluded' }); continue; }
    const excluded = opts.exclude?.get(account.id);
    if (excluded) { reasons.push({ accountId: account.id, reason: excluded }); continue; }
    if (!isLocallyExecutable(account)) { reasons.push({ accountId: account.id, reason: `not-usable:${account.status}` }); continue; }
    const d = opts.gate.peek(account, spec, opts.nowMs, {
      ...(opts.untilWall ? { untilWall: true } : {}),
      ...(opts.nextReviewerDoorMetered ? { nextReviewerDoorMetered: true } : {}),
    });
    if (!d.admit) {
      reasons.push({ accountId: account.id, reason: d.reason });
      const at = opts.gate.nextRoomAtMs(account, group, opts.nowMs);
      if (at !== null) roomAt.push(at);
      continue;
    }
    const { reading } = opts.gate.readingFor(account, group, opts.nowMs, true);
    const headroom = Math.min(
      (reading?.fiveHourRemainingPct ?? 0) - th.minFiveHourPct,
      (reading?.weeklyRemainingPct ?? 0) - th.minWeeklyPct,
    );
    admitted.push({ account, admission: d, headroom, baseline: reading });
  }
  if (admitted.length === 0) {
    if (reasons.length === 0) reasons.push({ accountId: '-', reason: 'no-antigravity-account' });
    return { kind: 'fallback', reasons, earliestRoomAtMs: roomAt.length ? Math.min(...roomAt) : null };
  }
  admitted.sort((a, b) =>
    (BASIS_RANK[a.admission.basis] - BASIS_RANK[b.admission.basis])
    || (b.headroom - a.headroom)
    || a.account.id.localeCompare(b.account.id));
  const best = admitted[0];
  const reservationId = opts.gate.reserve(best.account.id, spec, opts.nowMs, best.baseline);
  return { kind: 'antigravity', account: best.account, admission: best.admission, reservationId };
}

let sharedGate: AntigravityQuotaGate | null = null;

/**
 * The process-wide gate: every Antigravity lane shares one wall and one reservation
 * set per account. The server configures it once at boot (configureAntigravityQuotaGate)
 * with the state-file resolver, thresholds and peer states; before that it keeps state in memory.
 */
export function antigravityQuotaGate(): AntigravityQuotaGate {
  if (!sharedGate) sharedGate = new AntigravityQuotaGate();
  return sharedGate;
}

/** Replace the process-wide gate (server boot). */
export function configureAntigravityQuotaGate(opts: AntigravityQuotaGateOptions): AntigravityQuotaGate {
  sharedGate = new AntigravityQuotaGate(opts);
  return sharedGate;
}
