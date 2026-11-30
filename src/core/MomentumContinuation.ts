/**
 * Project Momentum S10: the continuation's pure rules (docs/specs/project-momentum-s10-continuation.md §5, §7).
 *
 * - the S10 config, clamped (`ownerTurnHoldMinutes`, `chainedWakesPerDay`, the chain skew tolerance ε);
 * - the background hold and the owner-turn hold, computed at capture on the owning machine (§5);
 * - the chain window's ordered evidence (§7.2: a change against the delivery-time baseline whose own event time falls
 *   strictly inside (`delivering` + ε, `turnEndAt` − ε), or for a queued receipt (`max(delivering, markerAt)` + ε, …));
 * - the stall-to-next-step measure (§7.4): answered latencies, open-stall ages and the unanswered fraction at 30 minutes.
 *
 * Every function here is pure; the capture and wake services act on the results.
 */
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { HoldReason } from './ProjectMomentumRecords.js';

/** The S10 limits (Fixed limits). Each value is clamped; a missing or non-numeric value takes its default. */
export interface S10Config { ownerTurnHoldMinutes: number; chainedWakesPerDay: number; chainSkewMs: number }
export const S10_DEFAULTS: S10Config = { ownerTurnHoldMinutes: 5, chainedWakesPerDay: 24, chainSkewMs: 30_000 };

export function clampS10Config(raw: { ownerTurnHoldMinutes?: unknown; chainedWakesPerDay?: unknown; chainSkewSeconds?: unknown } | null | undefined): S10Config {
  const num = (v: unknown, def: number, min: number, max: number) => Math.min(max, Math.max(min, typeof v === 'number' && Number.isFinite(v) ? v : def));
  return {
    ownerTurnHoldMinutes: num(raw?.ownerTurnHoldMinutes, S10_DEFAULTS.ownerTurnHoldMinutes, 0, 30),
    chainedWakesPerDay: Math.floor(num(raw?.chainedWakesPerDay, S10_DEFAULTS.chainedWakesPerDay, 0, 48)),
    chainSkewMs: num(typeof raw?.chainSkewSeconds === 'number' ? raw.chainSkewSeconds * 1000 : undefined, S10_DEFAULTS.chainSkewMs, 5_000, 10 * 60_000),
  };
}

/** `WORKING_HOLD_MAX_MS` (1 hour): the background hold's bound. */
export const BACKGROUND_HOLD_MAX_MS = 60 * 60_000;

/**
 * §5 background hold (internal N1, D1, P6). Only a live subagent, or a background task started since the previous turn
 * end, holds; a task that has already outlasted one full hold never holds again. The hold lasts at most an hour from the
 * Stop. `heldBefore` are task keys that already held once.
 */
export function computeBackgroundHold(a: {
  stopAt: number;
  prevTurnEndAt: number | null;
  liveSubagents: ReadonlyArray<{ agentId: string; startedAt: number }>;
  openTasks: ReadonlyArray<{ taskKey: string; startedAt: number | null }>;
  heldBefore: ReadonlySet<string>;
}): { kind: 'subagent' | 'background-task'; startedAt: number; untilMs: number; taskKey: string } | null {
  const since = a.prevTurnEndAt ?? -Infinity;
  const pick = (kind: 'subagent' | 'background-task', key: string, startedAt: number | null) => {
    if (a.heldBefore.has(key)) return null;
    if (kind === 'background-task' && (startedAt === null || startedAt < since)) return null;
    const s = startedAt ?? a.stopAt;
    return { kind, startedAt: s, untilMs: a.stopAt + BACKGROUND_HOLD_MAX_MS, taskKey: key };
  };
  for (const s of a.liveSubagents) { const h = pick('subagent', `subagent:${s.agentId}`, s.startedAt); if (h) return h; }
  for (const t of a.openTasks) { const h = pick('background-task', `task:${t.taskKey}`, t.startedAt); if (h) return h; }
  return null;
}

/** §5 owner-turn hold: after a turn the owner's own message opened, the wake is held this long from the Stop. */
export function ownerTurnHoldUntil(ownerOpened: boolean, stopAt: number, cfg: S10Config): number | null {
  return ownerOpened && cfg.ownerTurnHoldMinutes > 0 ? stopAt + cfg.ownerTurnHoldMinutes * 60_000 : null;
}

/**
 * §7.2 the chain window's ordered evidence. `changed` are the linked sources whose current fingerprint differs from the
 * delivery-time `baseline`, each with its own event time (null = the source gives none).
 * - no baseline (the read failed, timed out, or the delivery was adopted after a takeover) → `chain-order-unknown`;
 * - no change against the baseline → `no-change` (a change already in the baseline never counts);
 * - a change whose event time is missing, or not strictly inside (lower + ε, turnEndAt − ε) → `chain-order-unknown`;
 * - otherwise → `chain`.
 */
export function chainEvidence(a: {
  baseline: Record<string, string> | null;
  current: ReadonlyMap<string, string | null>;
  eventAt: ReadonlyMap<string, number | null>;
  deliveringAt: number;
  markerAt: number;
  kind: 'new-turn' | 'queued-mid-turn';
  turnEndAt: number;
  skewMs: number;
}): 'chain' | 'chain-order-unknown' | 'no-change' {
  if (!a.baseline) return 'chain-order-unknown';
  const changed = [...a.current].filter(([id, fp]) => !!fp && a.baseline![id] !== undefined && a.baseline![id] !== fp).map(([id]) => id);
  if (changed.length === 0) return 'no-change';
  const lower = (a.kind === 'queued-mid-turn' ? Math.max(a.deliveringAt, a.markerAt) : a.deliveringAt) + a.skewMs;
  const upper = a.turnEndAt - a.skewMs;
  for (const id of changed) {
    const t = a.eventAt.get(id) ?? null;
    if (t !== null && t > lower && t < upper) return 'chain';
  }
  return 'chain-order-unknown';
}

// ── the stall-to-next-step measure (§7.4) ─────────────────────────────────────────────────────────────────────

export interface StallEntry {
  episodeKey: string;
  turnEndAt: number;
  state: 'open' | 'answered' | 'resolved' | 'owner-resumed';
  closedAt?: number;
  latencyMs?: number;
  kind?: 'new-turn' | 'queued-mid-turn';
  holdReason?: HoldReason;
  source?: 'momentum' | 'stopgap' | 'cos' | 'dispatch';
  outcomeUnknown?: boolean;
}

/** The eligible stalls a project's stop-records carry (the newest revision of each episode). */
export function stallEntries(entries: ReadonlyArray<MomentumUnionEntry>, key: string): StallEntry[] {
  const latest = new Map<string, { hlc: { physical: number; logical: number }; s: StallEntry }>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical: number; logical: number } };
    if (d.recordType !== 'stop-record' || d.conversationKey !== key || d.writerRole !== 'server' || !d.body || !d.hlc) continue;
    const st = d.body.stall as Record<string, unknown> | undefined;
    if (!st || typeof st.turnEndAt !== 'number' || typeof d.body.episodeKey !== 'string') continue;
    const prev = latest.get(d.body.episodeKey);
    if (prev && (prev.hlc.physical > d.hlc.physical || (prev.hlc.physical === d.hlc.physical && prev.hlc.logical >= d.hlc.logical))) continue;
    latest.set(d.body.episodeKey, { hlc: d.hlc, s: { episodeKey: d.body.episodeKey, ...(st as unknown as Omit<StallEntry, 'episodeKey'>) } });
  }
  return [...latest.values()].map((v) => v.s).sort((a, b) => a.turnEndAt - b.turnEndAt);
}

export interface StallMeasure {
  answered: Array<{ latencyMs: number; kind: 'new-turn' | 'queued-mid-turn'; holdReason: HoldReason; source: string }>;
  open: Array<{ episodeKey: string; ageMs: number; holdReason: string }>;
  /** Of the eligible stalls older than 30 minutes, the share with no consumed delivery and not resolved within 30 minutes. */
  unansweredAt30: { eligible: number; unanswered: number; fraction: number | null };
  outcomeUnknown: number;
}

const THIRTY_MIN = 30 * 60_000;

export function stallMeasure(stalls: ReadonlyArray<StallEntry>, now: number, holdReasonOf: (episodeKey: string) => string = () => 'none'): StallMeasure {
  const answered: StallMeasure['answered'] = [];
  const open: StallMeasure['open'] = [];
  let eligible = 0; let unanswered = 0; let outcomeUnknown = 0;
  for (const s of stalls) {
    if (s.outcomeUnknown) outcomeUnknown++;
    if (s.state === 'answered' && typeof s.latencyMs === 'number') answered.push({ latencyMs: s.latencyMs, kind: s.kind ?? 'new-turn', holdReason: s.holdReason ?? 'none', source: s.source ?? 'momentum' });
    if (s.state === 'open') open.push({ episodeKey: s.episodeKey, ageMs: Math.max(0, now - s.turnEndAt), holdReason: holdReasonOf(s.episodeKey) });
    if (now - s.turnEndAt <= THIRTY_MIN) continue;
    eligible++;
    const within = typeof s.closedAt === 'number' && s.closedAt - s.turnEndAt <= THIRTY_MIN;
    const ok = !s.outcomeUnknown && ((s.state === 'answered' && typeof s.latencyMs === 'number' && s.latencyMs <= THIRTY_MIN) || (s.state === 'resolved' && within));
    if (!ok) unanswered++;
  }
  return { answered, open, unansweredAt30: { eligible, unanswered, fraction: eligible ? unanswered / eligible : null }, outcomeUnknown };
}
