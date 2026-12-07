/**
 * Which pool Codex account an INTERNAL call (sentinels, gates, extractors) runs under.
 *
 * The providers are built early in server boot; the subscription pool much later. This
 * module is the late binding between them: providers are handed `resolveInternalCodexAccount`
 * at build time, and the server sets the source once the pool exists. Until then (or with
 * selection switched off) it answers null, which the provider treats as "the ambient
 * login" — the behavior before this existed.
 *
 * One server per process, so one source per process. Reads are per call, never cached,
 * so a wall or a reset is reflected on the next call.
 *
 * fb-feb1652a-948: a walled ambient login stranded every internal check while other
 * enrolled Codex accounts had room.
 */

import type { CodexCallAccount } from './CodexCliIntelligenceProvider.js';

type Source = () => CodexCallAccount | null;

let source: Source | null = null;
let lastPicked: string | null = null;

/** Set (or clear, with null) where internal Codex calls get their account from. */
export function setInternalCodexAccountSource(next: Source | null): void {
  source = next;
  lastPicked = null;
}

/**
 * The account id the most recent internal call was given, or null when it ran ambient.
 *
 * The router's sibling tail only knows the failed account when the CALLER named one; an
 * internal call's account is chosen inside the provider, so without this the tail could
 * offer the very account that just failed (it is, by construction, the one with the most
 * room). Picks are re-read on every call from slow-moving quota readings, so the latest
 * pick is the account a concurrent failure ran on in practice.
 */
export function lastInternalCodexAccountId(): string | null {
  return lastPicked;
}

/** The account for this call, or null for ambient. Never throws. */
export function resolveInternalCodexAccount(): CodexCallAccount | null {
  if (!source) return null;
  try {
    const picked = source() ?? null;
    lastPicked = picked?.accountId ?? null;
    return picked;
  } catch {
    lastPicked = null;
    /* @silent-fallback-ok: ambient is the previous behavior; losing account
       selection for one call is better than failing the call. */
    return null;
  }
}

// ── Which account served the internal calls (fix 2 of the 2026-12-07 gate-timeout report) ──
//
// /metrics/features records each internal call against the COMPONENT that asked, never the
// account that answered, so "how much of Dawn SageMind's 70% is gate calls" could only be
// inferred from the picker's rule (2026-12-07 09:54 PST). The provider's per-call observer
// feeds this tally: per clock hour and account, calls, failures and total latency. At each
// hour change the finished hour is handed to the sink (the server appends it as JSONL rows,
// one per account per hour, so the file grows by ~accounts x 24 rows a day).

export interface InternalCodexCallSample { accountId: string; latencyMs: number; ok: boolean }
export interface InternalCodexHourRow {
  hour: string; // ISO hour start, UTC
  accountId: string;
  calls: number;
  failed: number;
  avgLatencyMs: number;
}
type HourSink = (rows: InternalCodexHourRow[]) => void;

let tallyHour: string | null = null;
let tally = new Map<string, { calls: number; failed: number; latencyMs: number }>();
let hourSink: HourSink | null = null;

function hourOf(ms: number): string {
  return new Date(Math.floor(ms / 3_600_000) * 3_600_000).toISOString();
}

/** Where finished hours go (null: kept in memory only, readable via internalCodexCallTally). */
export function setInternalCodexCallSink(next: HourSink | null): void {
  hourSink = next;
}

/** The current (unfinished) hour's rows. */
export function internalCodexCallTally(): InternalCodexHourRow[] {
  if (!tallyHour) return [];
  const hour = tallyHour;
  return [...tally.entries()].map(([accountId, t]) => ({
    hour,
    accountId,
    calls: t.calls,
    failed: t.failed,
    avgLatencyMs: t.calls > 0 ? Math.round(t.latencyMs / t.calls) : 0,
  }));
}

/** Hand the current hour to the sink and start empty (hour change, shutdown, tests). Never throws. */
export function flushInternalCodexCalls(): void {
  const rows = internalCodexCallTally();
  tallyHour = null;
  tally = new Map();
  if (rows.length === 0 || !hourSink) return;
  try {
    hourSink(rows);
  } catch {
    /* @silent-fallback-ok: the tally is a gauge; a failing sink must never break a call. */
  }
}

/** The provider's onCallObserved for internal Codex calls. Never throws. */
export function recordInternalCodexCall(sample: InternalCodexCallSample, nowMs: number = Date.now()): void {
  if (!sample || typeof sample.accountId !== 'string' || sample.accountId.length === 0) return;
  const hour = hourOf(nowMs);
  if (tallyHour !== null && tallyHour !== hour) flushInternalCodexCalls();
  tallyHour = hour;
  const t = tally.get(sample.accountId) ?? { calls: 0, failed: 0, latencyMs: 0 };
  t.calls += 1;
  if (!sample.ok) t.failed += 1;
  t.latencyMs += Number.isFinite(sample.latencyMs) && sample.latencyMs > 0 ? sample.latencyMs : 0;
  tally.set(sample.accountId, t);
}
