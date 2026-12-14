/**
 * Governed by: Observable Intelligence; Signal vs. Authority.
 *
 * Read-only visibility for planned gaps (see PlannedGapStore.ts).
 *
 *   GET /local-verify/planned-gaps   live, draining and upcoming gaps with their purpose, the rows
 *                                    ignored (and why), the PRs held back so far by a gap
 *                                    (`heldBack`: the dispatcher's rows from the Local Verify audit
 *                                    log, with `heldBackTruncated` when the read may have missed some
 *                                    and `heldBackError` when the log exists but cannot be read),
 *                                    the gap minutes per machine and day with the 4-hour alarm, and
 *                                    `recordError` when the record file cannot be read.
 *
 * Behind the ordinary bearer gate (no route-specific auth). Not lease-gated: the record is
 * machine-local, so each machine answers for its own file. Nothing here writes the record.
 */
import type { Router, Request, Response } from 'express';
import { computeDailyGapMinutes, daysOverlapped, readPlannedGapDeferralsWithMeta, type PlannedGapStore } from './PlannedGapStore.js';
import { registerLossCounterRoutes } from './lossCountersRoutes.js';

export interface PlannedGapRouteDeps {
  /** null ⇒ 503 (no state directory). */
  store: () => PlannedGapStore | null;
  stateDir: string;
  /** This machine's id, when known. */
  selfMachineId: () => string | null;
  now?: () => number;
}

export function registerPlannedGapRoutes(router: Router, d: PlannedGapRouteDeps): void {
  // The test-line loss counters read the same audit log; registered here so routes.ts is not touched.
  registerLossCounterRoutes(router, { stateDir: d.stateDir, now: d.now });
  router.get('/local-verify/planned-gaps', (_req: Request, res: Response) => {
    const store = d.store();
    if (!store) { res.status(503).json({ error: 'planned-gaps-unavailable' }); return; }
    const now = (d.now ?? Date.now)();
    try {
      // One read and one classification of the record for the whole answer.
      const { list: { gaps, ignored, recordError }, binding } = store.snapshot(now);
      const ids = new Set(binding.map((g) => g.id));
      const { rows: heldBack, truncated: heldBackTruncated, readError: heldBackError } = readPlannedGapDeferralsWithMeta(d.stateDir, { gapIds: ids });
      // One row per machine and each UTC day a binding gap overlaps, ended gaps included (kept up to
      // 7 days), so a day's alarm stays visible after its last window ends; a gap crossing midnight
      // counts on both days; `alarm` is reported, never refused.
      const pairs = [...new Set(binding.flatMap((g) => daysOverlapped(g).map((day) => `${g.machine}|${day}`)))].sort();
      const daily = pairs.map((p) => { const [m, day] = p.split('|'); return computeDailyGapMinutes(binding, m, day); });
      res.json({
        machineId: d.selfMachineId(),
        now: new Date(now).toISOString(),
        // Set when the record file cannot be read: nothing in it binds (admission continues), shown here.
        recordError,
        gaps: gaps.map((g) => ({
          id: g.id,
          machine: g.machine,
          state: g.state,
          purpose: g.purpose,
          startAt: g.startAt,
          endAt: g.endAt,
          effectiveEndAt: g.effectiveEndAt,
          drainFrom: g.drainFrom,
          drainBasis: g.drainBasis,
          holdsMain: g.holdsMain,
          bookedBy: g.bookedBy,
          durationMinutes: g.durationMinutes,
          durationSource: g.durationSource,
          marginMinutes: g.marginMinutes,
          releasedAt: g.releasedAt,
          heldBackPrs: heldBack.filter((r) => r.gapId === g.id).length,
        })),
        ignored,
        heldBack,
        // True when the audit log is longer than the tail read or the row limit was reached:
        // the held-back counts are then a floor, not a total.
        heldBackTruncated,
        // Set when the audit log exists but could not be read: the held-back list is then unknown, not empty.
        heldBackError,
        daily,
      });
    } catch (err) {
      res.status(500).json({ error: 'planned-gaps-read-failed', detail: err instanceof Error ? err.constructor.name : 'Error' });
    }
  });
}
