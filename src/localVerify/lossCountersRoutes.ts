/**
 * Governed by: Observable Intelligence; Signal vs. Authority.
 *
 *   GET /local-verify/losses?day=YYYY-MM-DD   the test-line loss counters (A1 hand-off gaps, A3 main
 *                                             checks by cause, A4 passes not merged within 10 minutes,
 *                                             A5 passes repeated because main moved) for one Pacific
 *                                             day; default today. See lossCounters.ts for each rule.
 *
 * Read-only, behind the ordinary bearer gate, not lease-gated: each machine answers from its own
 * audit log. `coverage.complete: false` means the log no longer reaches the start of that day.
 */
import type { Router, Request, Response } from 'express';
import { computeLossCounters, pacificDay, pacificDayStartMs, readLossLines } from './lossCounters.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function registerLossCounterRoutes(router: Router, d: { stateDir: string; now?: () => number }): void {
  router.get('/local-verify/losses', (req: Request, res: Response) => {
    if (!d.stateDir) { res.status(503).json({ error: 'loss-counters-unavailable' }); return; }
    const now = (d.now ?? Date.now)();
    const day = req.query.day === undefined ? pacificDay(now) : String(req.query.day);
    if (!DAY_RE.test(day) || !Number.isFinite(Date.parse(`${day}T12:00:00Z`))) {
      res.status(400).json({ error: 'day must be YYYY-MM-DD' });
      return;
    }
    const r = readLossLines(d.stateDir, pacificDayStartMs(day));
    res.json(computeLossCounters(r.lines, day, now, r.oldestLine, r.readError));
  });
}
