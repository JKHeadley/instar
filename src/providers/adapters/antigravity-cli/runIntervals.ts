/**
 * P23 (round 11): adjacent run intervals are merged before the quota route serves them, so a
 * burst of short runs on one account reads as one span and the served list stays well under
 * the reservation cap. Merging only ever WIDENS coverage (a peer judging a credit drop sees at
 * least every instant a run was live), so it can only make a precautionary pause more likely,
 * never hide a run.
 *
 * Rule: per lane, intervals are sorted by start; one that starts at most `gapMs` after the
 * previous one ended (or overlaps it) joins it. A live interval (`toMs: null`) absorbs every
 * later one of its lane.
 */

export interface AgyRunInterval<L extends string = string> {
  fromMs: number;
  toMs: number | null;
  lane: L;
}

/** Two runs closer than this are one span (a replay stagger or back-to-back jobs). */
export const AGY_RUN_MERGE_GAP_MS = 60_000;

export function mergeAgyRunIntervals<L extends string>(runs: ReadonlyArray<AgyRunInterval<L>>, gapMs: number = AGY_RUN_MERGE_GAP_MS): Array<AgyRunInterval<L>> {
  const byLane = new Map<L, Array<AgyRunInterval<L>>>();
  for (const r of runs) {
    if (!Number.isFinite(r.fromMs) || (r.toMs !== null && !Number.isFinite(r.toMs))) continue;
    const list = byLane.get(r.lane) ?? [];
    list.push({ fromMs: r.fromMs, toMs: r.toMs !== null && r.toMs < r.fromMs ? r.fromMs : r.toMs, lane: r.lane });
    byLane.set(r.lane, list);
  }
  const out: Array<AgyRunInterval<L>> = [];
  for (const list of byLane.values()) {
    list.sort((a, b) => a.fromMs - b.fromMs);
    let cur: AgyRunInterval<L> | null = null;
    for (const r of list) {
      if (cur && (cur.toMs === null || r.fromMs <= cur.toMs + gapMs)) {
        cur.toMs = cur.toMs === null || r.toMs === null ? null : Math.max(cur.toMs, r.toMs);
        continue;
      }
      if (cur) out.push(cur);
      cur = { ...r };
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.fromMs - b.fromMs || (a.lane < b.lane ? -1 : a.lane > b.lane ? 1 : 0));
}
