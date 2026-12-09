/**
 * Project Momentum S12a wait states (docs/specs/project-momentum-s12-states.md §1, §4, §5).
 *
 * Pure folds over the replicated Momentum records, deterministic on every replica. They decide nothing on their own:
 * the Chief of Staff loop reads the facet before its judge call, the wait-check service plans its `source-probe`
 * writes from the streaks, and the read route renders the rest.
 *
 * - §1 Counting toward all-held. A wait counts only when its standing ruling is a settled judge-written `blocks` (or an
 *   unexpired self-judged keep during a recorded outage whose last judge ruling before it was `blocks`), it is not an
 *   owner wait, it is inside its facet horizon (the earliest of its `reviewDeadline`, its
 *   latest settled ruling plus 72 h, and the first filing of its lineage plus 7 days), no node it holds has been held
 *   by any chain of waits for more than 7 days, and its evidence has not failed 3 probes in a row. Lineage is
 *   structural: the wait's evidence references plus the nodes it holds, never its objective text.
 * - A node is covered only when a counting wait names it and holds it with a blocking disposition. The facet needs a
 *   non-empty runnable set: `all-held` when every runnable node is covered, null otherwise (an unfinished root with no
 *   runnable nodes gets the root-idle look, never a facet).
 * - §4 "last verified at T" from the first failed probe after the last settled ruling; "not rechecked (budget)" from a
 *   budget skip record newer than it.
 * - §5 The probe streak counts failed probe slots per lineage, carried across revisions of one lineage, reset by a
 *   successful probe and by any settled ruling. Three in a row: the wait's held nodes read `unknown` and a settled
 *   `blocks` lapses (it stops counting; it never releases a node).
 */
import crypto from 'node:crypto';
import type { MomentumUnionEntry, ProjectMomentumView, FoldedWait } from './ProjectMomentumFold.js';
import { waitRevisionOf } from './ProjectMomentumFold.js';
import { latestJudgments, judgmentsFor, recordedOutageIds, type FoldedJudgment } from './MomentumJudgmentFold.js';
import { validateWait } from './ProjectMomentumRecords.js';
import { sourceId } from './MomentumWaitCheck.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';

/** The couldn't-check reason a budget skip records ("not rechecked (budget)"); it never counts toward §5. */
export const BUDGET_SKIP_REASON = 'budget';

const H = 3_600_000;
const DAY = 24 * H;

/** s12 Fixed limits: the horizons (tunable, clamped [24 h, 14 days]) and the probe count (floor 3, the judge may only tighten). */
export interface WaitStateLimits { rulingHorizonMs: number; lineageHorizonMs: number; nodeHeldCapMs: number; unknownAfterFailedProbes: number; probeAfterStreakEveryMs: number }
export const WAIT_STATE_LIMITS: WaitStateLimits = { rulingHorizonMs: 72 * H, lineageHorizonMs: 7 * DAY, nodeHeldCapMs: 7 * DAY, unknownAfterFailedProbes: 3, probeAfterStreakEveryMs: DAY };

/** Configured horizons clamped to [24 h, 14 days]; the probe count can only be tightened (at most 3, at least 1). */
export function clampWaitStateLimits(raw: { rulingHorizonHours?: unknown; lineageHorizonDays?: unknown; nodeHeldCapDays?: unknown; unknownAfterFailedProbes?: unknown } | null | undefined): WaitStateLimits {
  const num = (v: unknown, def: number, min: number, max: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : def;
    return Math.min(max, Math.max(min, n));
  };
  return {
    rulingHorizonMs: num(raw?.rulingHorizonHours, 72, 24, 14 * 24) * H,
    lineageHorizonMs: num(raw?.lineageHorizonDays, 7, 1, 14) * DAY,
    nodeHeldCapMs: num(raw?.nodeHeldCapDays, 7, 1, 14) * DAY,
    unknownAfterFailedProbes: Math.floor(num(raw?.unknownAfterFailedProbes, 3, 1, 3)),
    probeAfterStreakEveryMs: DAY,
  };
}

/** A wait lineage (structural): the sorted evidence references plus the sorted held nodes. Never the objective text. */
export function lineageOf(evidence: ReadonlyArray<{ type: string; ref: string }>, holds: ReadonlyArray<string>): string {
  const ev = [...new Set(evidence.map((e) => `${e.type}:${e.ref}`))].sort();
  const hs = [...new Set(holds)].sort();
  return crypto.createHash('sha256').update(JSON.stringify([ev, hs])).digest('hex').slice(0, 32);
}

/** A derived wait's lineage (a dependency or a root-idle look): its own id stands in for its evidence. */
function syntheticLineage(w: { waitId: string; holds: ReadonlyArray<string> }): string {
  return lineageOf([{ type: 'synthetic', ref: w.waitId }], w.holds);
}

export interface RawRevision { waitId: string; revision: string; at: number; lineage: string; holds: string[] }

const hlcOf = (e: MomentumUnionEntry): HlcTimestamp | null => {
  const h = (e.data as { hlc?: HlcTimestamp }).hlc;
  return h && typeof h.physical === 'number' ? h : null;
};

/** Every written revision of every wait in one project, with its structural lineage (from its own written holds). */
export function rawRevisions(entries: ReadonlyArray<MomentumUnionEntry>, key: string): RawRevision[] {
  const out: RawRevision[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (e.data.recordType !== 'momentum-wait' || e.data.conversationKey !== key) continue;
    const h = hlcOf(e);
    if (!h) continue;
    let w: ReturnType<typeof validateWait>;
    try { w = validateWait(e.data.body); } catch { continue; } // a malformed replica holds nothing
    const revision = waitRevisionOf(h);
    if (seen.has(`${w.waitId}\u0000${revision}`)) continue;
    seen.add(`${w.waitId}\u0000${revision}`);
    out.push({ waitId: w.waitId, revision, at: h.physical, lineage: lineageOf(w.evidence, w.holds), holds: [...w.holds] });
  }
  return out.sort((a, b) => a.at - b.at);
}

const baseRevision = (r: string) => r.split('+')[0];

/** The lineage of one folded wait: its written revision's, or (for a derived wait) its own id's. */
export function waitLineage(w: Pick<FoldedWait, 'waitId' | 'revision' | 'evidence' | 'holds' | 'synthetic'>, raws?: ReadonlyArray<RawRevision>): string {
  if (w.synthetic) return syntheticLineage(w);
  const raw = raws?.find((r) => r.waitId === w.waitId && r.revision === baseRevision(w.revision));
  return raw ? raw.lineage : lineageOf(w.evidence, w.holds);
}

export interface JudgeRow { waitId: string; revision: string; at: number; settled: boolean; budget: boolean; dispositions: Record<string, string> }

export function judgeRows(entries: ReadonlyArray<MomentumUnionEntry>, key: string): JudgeRow[] {
  const out: JudgeRow[] = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown> };
    if (d.recordType !== 'wait-judgment' || d.conversationKey !== key || d.writerRole !== 'judge' || !d.body) continue;
    const h = hlcOf(e);
    if (!h || typeof d.body.waitId !== 'string' || typeof d.body.waitRevision !== 'string') continue;
    const disp = d.body.dispositions && typeof d.body.dispositions === 'object' ? d.body.dispositions as Record<string, string> : {};
    const vals = Object.values(disp);
    const cnc = d.body.couldNotCheck !== undefined || (vals.length > 0 && vals.every((v) => v === 'couldnt-check'));
    out.push({ waitId: d.body.waitId, revision: d.body.waitRevision, at: h.physical, settled: !cnc && d.body.objectiveOnly !== true, budget: d.body.couldNotCheck === BUDGET_SKIP_REASON, dispositions: disp });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The latest settled judge ruling per lineage (ms): the streak and the ruling horizon both reset on it. A ruling on any
 * revision of a lineage counts, so a reworded refile keeps them.
 */
export function settledByLineage(entries: ReadonlyArray<MomentumUnionEntry>, key: string, view?: ProjectMomentumView): Map<string, number> {
  const raws = rawRevisions(entries, key);
  const byRev = new Map(raws.map((r) => [`${r.waitId}\u0000${r.revision}`, r.lineage]));
  const synthetic = new Map((view?.waits ?? []).filter((w) => w.synthetic).map((w) => [w.waitId, syntheticLineage(w)]));
  const out = new Map<string, number>();
  for (const j of judgeRows(entries, key)) {
    if (!j.settled) continue;
    const lineage = byRev.get(`${j.waitId}\u0000${baseRevision(j.revision)}`) ?? synthetic.get(j.waitId);
    if (!lineage) continue;
    out.set(lineage, Math.max(out.get(lineage) ?? 0, j.at));
  }
  return out;
}

/** A source id as a probe record stores it: as is up to 200 characters, else a stable 200-character form with a hash. */
export function storedSourceId(id: string): string {
  return id.length <= 200 ? id : `${id.slice(0, 135)}#${crypto.createHash('sha256').update(id).digest('hex')}`;
}

export interface ProbeRow { lineage: string; sourceId: string; slot: number; outcome: 'failed' | 'ok'; at: number }

/** The project's `source-probe` records (server-written only), one per (lineage, source, slot, outcome). */
export function probeRows(entries: ReadonlyArray<MomentumUnionEntry>, key: string): ProbeRow[] {
  const canonical = new Map<string, ProbeRow>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown> };
    if (d.recordType !== 'source-probe' || d.conversationKey !== key || d.writerRole !== 'server' || !d.body) continue;
    const b = d.body;
    if (typeof b.lineage !== 'string' || typeof b.sourceId !== 'string' || typeof b.slot !== 'number' || (b.outcome !== 'failed' && b.outcome !== 'ok') || typeof b.at !== 'number') continue;
    const k = `${b.lineage}\u0000${b.sourceId}\u0000${b.slot}\u0000${b.outcome}`;
    const previous = canonical.get(k);
    const canonicalAt = b.outcome === 'failed' ? Math.min : Math.max;
    const at = previous ? canonicalAt(previous.at, b.at) : b.at;
    canonical.set(k, { lineage: b.lineage, sourceId: b.sourceId, slot: b.slot, outcome: b.outcome, at });
  }
  return [...canonical.values()].sort((a, b) => a.at - b.at || a.slot - b.slot);
}

export interface ProbeStreak { failed: number; firstFailedAt: number | null; lastFailedAt: number | null; lastOkAt: number | null }

/** §5: a probe success resets only the source it verified. A settled ruling resets the whole lineage. */
export function probeStreak(
  rows: ReadonlyArray<ProbeRow>,
  lineage: string,
  settledAt: number | null,
  sourceId?: string,
): ProbeStreak {
  const bySource = new Map<string, ProbeRow[]>();
  for (const row of rows) {
    if (row.lineage !== lineage || (sourceId !== undefined && row.sourceId !== sourceId)) continue;
    const sourceRows = bySource.get(row.sourceId) ?? [];
    sourceRows.push(row);
    bySource.set(row.sourceId, sourceRows);
  }
  let worst: ProbeStreak = { failed: 0, firstFailedAt: null, lastFailedAt: null, lastOkAt: null };
  for (const source of [...bySource.keys()].sort()) {
    const sourceRows = bySource.get(source)!;
    let lastOkAt: number | null = null;
    for (const row of sourceRows) if (row.outcome === 'ok') lastOkAt = Math.max(lastOkAt ?? -Infinity, row.at);
    const resetAt = Math.max(lastOkAt ?? -Infinity, settledAt ?? -Infinity);
    const slots = new Map<number, number>();
    for (const row of sourceRows) {
      if (row.outcome !== 'failed' || row.at <= resetAt) continue;
      slots.set(row.slot, Math.min(slots.get(row.slot) ?? Infinity, row.at));
    }
    const times = [...slots.values()].sort((a, b) => a - b);
    if (times.length > worst.failed || (times.length === 0 && worst.failed === 0 && lastOkAt !== null && lastOkAt > (worst.lastOkAt ?? -Infinity))) {
      worst = { failed: times.length, firstFailedAt: times[0] ?? null, lastFailedAt: times.at(-1) ?? null, lastOkAt };
    }
  }
  return worst;
}

/**
 * §1: since when a node has been held, by any chain of waits (each written revision holding it, from its filing until
 * the judge released the node on it or the wait was rewritten; overlapping and touching stretches merge). Null when
 * the node is not held now.
 */
export function nodeHeldSince(raws: ReadonlyArray<RawRevision>, rows: ReadonlyArray<JudgeRow>, nodeId: string, now: number, heldNow: boolean, extra: ReadonlyArray<{ start: number; end: number }> = []): number | null {
  if (!heldNow) return null;
  const intervals: Array<{ start: number; end: number }> = [...extra];
  const byWait = new Map<string, RawRevision[]>();
  for (const r of raws) (byWait.get(r.waitId) ?? byWait.set(r.waitId, []).get(r.waitId)!).push(r);
  for (const revs of byWait.values()) {
    revs.sort((a, b) => a.at - b.at);
    for (let i = 0; i < revs.length; i++) {
      const r = revs[i];
      if (!r.holds.includes(nodeId)) continue;
      let end = i + 1 < revs.length ? revs[i + 1].at : now;
      const released = rows.find((j) => j.waitId === r.waitId && baseRevision(j.revision) === r.revision && j.settled && j.dispositions[nodeId] === 'not-blocking' && j.at >= r.at);
      if (released) end = Math.min(end, released.at);
      intervals.push({ start: r.at, end });
    }
  }
  if (!intervals.length) return null;
  intervals.sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else merged.push({ ...iv });
  }
  const run = merged[merged.length - 1];
  return run.end >= now ? run.start : null;
}

export type WaitNotCounting = 'ended' | 'root-idle' | 'not-settled' | 'not-blocking' | 'owner-wait' | 'owner-unconfirmed' | 'horizon' | 'unknown' | 'node-held-too-long';

export interface WaitFacetState {
  waitId: string;
  lineage: string;
  /** Counts toward all-held (§1). */
  counts: boolean;
  /** Why it does not count, or null. */
  why: WaitNotCounting | null;
  /** The held nodes this wait covers (counting, with a blocking disposition). */
  covers: string[];
  /** The facet horizon (ms), or null when it has no settled ruling. */
  horizonAt: number | null;
  /** Consecutive failed probes on its lineage (§5). */
  probeStreak: number;
  /** Its held nodes read `unknown` (§5). */
  unknown: boolean;
  /** §4: shown from the first failed probe: the time of the last settled judge ruling. */
  lastVerifiedAt: string | null;
  /** §4: a recheck missed for budget reasons. */
  notRechecked: 'budget' | null;
  /** The wait's evidence sources (for grouping notes per source; S12b sends them). */
  sourceIds: string[];
}

export interface ProjectWaitStates {
  conversationKey: string;
  /** S12a produces only `all-held` (owner and fix-in-progress are S12b's). */
  facet: 'all-held' | null;
  /** Nodes that would be runnable but for waits: unfinished, dependencies met, not in a cycle. */
  runnable: string[];
  covered: string[];
  /** Runnable nodes no counting wait covers: these keep the Chief of Staff's own assessment. */
  uncovered: string[];
  unknownNodes: string[];
  /** Evidence sources whose lineages lapsed to unknown, once each (S12b groups its notes per source per project per day). */
  unknownSources: string[];
  waits: WaitFacetState[];
}

/** The standing ruling's judge-written basis: itself, or for a self-judged keep the last settled judge ruling before it. */
function judgeBasis(entries: ReadonlyArray<MomentumUnionEntry>, key: string, w: FoldedWait, standing: FoldedJudgment, now: number, outages: Set<number>): FoldedJudgment | null {
  if (!standing.selfJudged) return standing;
  const history = judgmentsFor(entries, key, w.waitId, w.revision, now, outages);
  const before = history.filter((j) => !j.selfJudged && !j.couldNotCheck && !j.objectiveOnly && j.hlc.physical <= standing.hlc.physical);
  return before[before.length - 1] ?? null;
}

/**
 * Fold one project's wait states (§1, §4, §5) using its momentum view at the same `now`.
 * An owner wait contributes only when the caller opts in and the standing judgment
 * confirms it. A self-judged keep carries forward the prior judge's confirmation.
 */
export function computeWaitStates(view: ProjectMomentumView, entries: ReadonlyArray<MomentumUnionEntry>, now: number, limits: WaitStateLimits = WAIT_STATE_LIMITS, options: { confirmedOwnerWaits?: boolean } = {}): ProjectWaitStates {
  const key = view.conversationKey;
  const raws = rawRevisions(entries, key);
  const rows = judgeRows(entries, key);
  const probes = probeRows(entries, key);
  const settled = settledByLineage(entries, key, view);
  const outages = recordedOutageIds(entries);
  const revOf = new Map(view.waits.map((w) => [w.waitId, w.revision]));
  const judgments = latestJudgments(entries, key, (id) => revOf.get(id) ?? null, now);
  // An edge that added nodes to a wait gave it a new revision; until that is judged its base revision's ruling stands (as the fold reads it).
  for (const w of view.waits) {
    if (judgments.has(w.waitId) || baseRevision(w.revision) === w.revision) continue;
    const base = latestJudgments(entries, key, (id) => (id === w.waitId ? baseRevision(w.revision) : null), now).get(w.waitId);
    if (base) judgments.set(w.waitId, base);
  }
  const unfinished = new Set(view.nodes.filter((n) => n.status === 'planned' || n.status === 'active').map((n) => n.nodeId));
  const heldNow = new Set(view.waits.filter((w) => !w.standing.ended).flatMap((w) => w.standing.blockedNodes));
  const rootIdle = view.waits.some((w) => w.synthetic === 'root-idle' && !w.standing.ended);
  const lineageFirstFiled = new Map<string, number>();
  for (const r of raws) lineageFirstFiled.set(r.lineage, Math.min(lineageFirstFiled.get(r.lineage) ?? Infinity, r.at));

  const waits: WaitFacetState[] = view.waits.map((w) => {
    const lineage = waitLineage(w, raws);
    const settledAt = settled.get(lineage) ?? null;
    const streak = probeStreak(probes, lineage, settledAt);
    // An ended wait holds nothing, so it reads nothing as unknown (and names no source for a note).
    const unknown = !w.standing.ended && streak.failed >= limits.unknownAfterFailedProbes;
    const standing = judgments.get(w.waitId) ?? null;
    const sourceIds = w.evidence.map((e) => sourceId(e, key));
    const budgetSince = rows.some((j) => j.waitId === w.waitId && baseRevision(j.revision) === baseRevision(w.revision) && j.budget && (settledAt === null || j.at > settledAt));
    const base: Omit<WaitFacetState, 'counts' | 'why' | 'covers' | 'horizonAt'> = {
      waitId: w.waitId, lineage, probeStreak: streak.failed, unknown,
      lastVerifiedAt: streak.failed > 0 && settledAt !== null ? new Date(settledAt).toISOString() : null,
      notRechecked: budgetSince && settledAt !== null ? 'budget' : null,
      sourceIds,
    };
    const no = (why: WaitNotCounting, horizonAt: number | null = null): WaitFacetState => ({ ...base, counts: false, why, covers: [], horizonAt });
    if (w.standing.ended) return no('ended');
    if (w.synthetic === 'root-idle') return no('root-idle');
    if (!standing || standing.couldNotCheck || standing.objectiveOnly || standing.everSettled === false) return no('not-settled');
    const basis = judgeBasis(entries, key, w, standing, now, outages);
    if (!basis) return no('not-settled');
    // Held with a blocking disposition by the standing ruling, and (for a self-judged keep) by the judge before it.
    const covers = w.standing.blockedNodes.filter((n) => unfinished.has(n) && standing.dispositions[n] === 'blocks' && basis.dispositions[n] === 'blocks');
    if (!covers.length) return no('not-blocking');
    if (w.accountableParty === 'owner') {
      // The S12a caller never owns an owner wait; only the gated S12b pass opts into confirmed waits.
      if (!options.confirmedOwnerWaits) return no('owner-wait');
      const answers = standing.selfJudged ? basis.answers : standing.answers;
      if (answers?.ownerConfirm !== 'confirmed') return no('owner-unconfirmed');
    }
    const rd = Date.parse(w.reviewDeadline);
    const lastSettled = basis.hlc.physical;
    const firstFiled = w.synthetic ? Math.min(w.hlc.physical, ...rows.filter((j) => j.waitId === w.waitId).map((j) => j.at)) : (lineageFirstFiled.get(lineage) ?? w.hlc.physical);
    const horizonAt = Math.min(Number.isFinite(rd) ? rd : Infinity, lastSettled + limits.rulingHorizonMs, firstFiled + limits.lineageHorizonMs);
    if (now >= horizonAt) return no('horizon', horizonAt);
    if (unknown) return no('unknown', horizonAt);
    const syntheticHeld = w.synthetic ? [{ start: firstFiled, end: now }] : [];
    const tooLong = covers.some((n) => { const since = nodeHeldSince(raws, rows, n, now, heldNow.has(n), syntheticHeld); return since !== null && now - since > limits.nodeHeldCapMs; });
    if (tooLong) return no('node-held-too-long', horizonAt);
    return { ...base, counts: true, why: null, covers, horizonAt };
  });

  const runnable = view.nodes.filter((n) => (n.status === 'planned' || n.status === 'active') && n.dependenciesMet && !n.inCycle).map((n) => n.nodeId).sort();
  const coveredSet = new Set(waits.filter((w) => w.counts).flatMap((w) => w.covers));
  const covered = runnable.filter((n) => coveredSet.has(n));
  const uncovered = runnable.filter((n) => !coveredSet.has(n));
  const byId = new Map(view.waits.map((w) => [w.waitId, w]));
  const unknownNodes = [...new Set(waits.filter((w) => w.unknown).flatMap((w) => (byId.get(w.waitId)?.standing.blockedNodes ?? []).filter((n) => unfinished.has(n))))].sort();
  const unknownSources = [...new Set(waits.filter((w) => w.unknown).flatMap((w) => w.sourceIds))].sort();
  // A facet needs a non-empty runnable set; a root-idle look is never a facet.
  const facet = !rootIdle && runnable.length > 0 && uncovered.length === 0 ? 'all-held' as const : null;
  return { conversationKey: key, facet, runnable, covered, uncovered, unknownNodes, unknownSources, waits };
}

/**
 * §5 probe records to write after one wait-check pass, for one project. Per lineage and source read this pass: a failed
 * read writes one record (its id is the source, the lineage and the scheduled slot) until the lineage's streak reaches
 * the unknown count, then at most one per source per day; the first successful read after a failure writes one `ok`.
 */
export function planProbeWrites(args: {
  conversationKey: string;
  waits: ReadonlyArray<{ lineage: string; sourceIds: ReadonlyArray<string> }>;
  reads: ReadonlyMap<string, { ok: boolean; reason?: string }>;
  rows: ReadonlyArray<ProbeRow>;
  settled: ReadonlyMap<string, number>;
  now: number;
  slot: number;
  limits?: WaitStateLimits;
}): Array<{ keyParts: string[]; body: Record<string, unknown> }> {
  const limits = args.limits ?? WAIT_STATE_LIMITS;
  const out: Array<{ keyParts: string[]; body: Record<string, unknown> }> = [];
  const rows = [...args.rows];
  const done = new Set<string>();
  for (const w of args.waits) {
    for (const rawSrc of w.sourceIds) {
      const read = args.reads.get(rawSrc);
      // The id as it is stored (the record caps it at 200), so every comparison below holds for a longer source id too.
      const src = storedSourceId(rawSrc);
      const k = `${w.lineage}\u0000${src}`;
      if (!read || read.reason === 'no-spend-block' || done.has(k)) continue;
      done.add(k);
      const streak = probeStreak(rows, w.lineage, args.settled.get(w.lineage) ?? null, src);
      if (read.ok) {
        if (streak.failed === 0) continue;
        if (rows.some((r) => r.lineage === w.lineage && r.sourceId === src && r.slot === args.slot && r.outcome === 'ok')) continue;
      } else {
        if (rows.some((r) => r.lineage === w.lineage && r.sourceId === src && r.slot === args.slot && r.outcome === 'failed')) continue;
        if (streak.failed >= limits.unknownAfterFailedProbes && rows.some((r) => r.lineage === w.lineage && r.sourceId === src && r.outcome === 'failed' && args.now - r.at < limits.probeAfterStreakEveryMs)) continue;
      }
      const reason = read.reason ? read.reason.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) : '';
      const body = { lineage: w.lineage, sourceId: src, slot: args.slot, outcome: read.ok ? 'ok' : 'failed', ...(reason && !read.ok ? { reason } : {}), at: args.now };
      out.push({ keyParts: ['probe', w.lineage, src, String(args.slot), body.outcome], body });
      rows.push({ lineage: w.lineage, sourceId: src, slot: args.slot, outcome: body.outcome as 'failed' | 'ok', at: args.now });
    }
  }
  return out;
}
