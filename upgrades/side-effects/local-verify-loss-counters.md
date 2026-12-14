# Side-Effects Review — Test-line loss counters, read from the Local Verify log

**Version / slug:** `local-verify-loss-counters`

**Change class:** no-behaviour-change — a new read-only route that counts lines already in the Local Verify audit log; no run, admission, merge or setting changes

## Summary of the change

The new route is GET /local-verify/losses?day=YYYY-MM-DD, and the day defaults to today in Pacific time. It reports four counters for that day:
- **A1:** minutes from each result on the faster machine to that machine's next admission. A pass is timed from when it lands; a failure is timed from its result.
- **A3:** main-line checks, split into those owed by the refresh timer and those caused by an audits change.
- **A4:** passing runs that did not merge within 10 minutes.
- **A5:** passes that were repeated because main moved.

Until now the Ladder Compass counted these with its own script, once per review, up to two hours late. The counting lives in a pure module, `src/localVerify/lossCounters.ts`. The route sits in `src/localVerify/lossCountersRoutes.ts` and is registered from `registerPlannedGapRoutes`, which already reads the same log. `routes.ts` and `server.ts` are not touched.

## Decision points

- A day is a Pacific calendar day, found with Intl, so daylight saving is handled.
- The log is read oldest first: the rotated files (.N down to .1), then the live file, at most four rotated files. The walk stops at the first rotated file last written before the day starts.
- `coverage.complete` is false whenever the oldest line read is later than the day's start, or a file fails to read. A partial count is never shown as a full one.
- A3 cannot tell whether a check was planned, because the log does not record that. The planned count stays with the Compass's page.

## Over-block

None. Nothing is refused, gated or held. The route only reads.

## Under-block

None. No guard is weakened.

## Signal vs authority

All of it is signal. No decision reads these counters.

## Self-action

None. The route runs only when asked; there is no timer and no job.

## Multi-machine posture

Machine-local. Each machine answers from its own audit log, as `/local-verify/planned-gaps` does. The counters belong to the coordinating Studio, where the log holds both machines' lines.

## Rollback cost

Revert the commit. There is no state, migration or setting to undo.

## Seen before

Searched: "loss counter", "/local-verify/losses", "passes not merged", "hand-off gap" (upgrades/side-effects, docs/specs, src/localVerify; 13 Dec 2026), and main-local-corroboration readers in src.
Found: 2026-12-13, none as a route. The same rules exist only in the Ladder Compass's page script (.instar/state/handoffs/ladder-compass/progress/build-progress.py, A1/A3/A5 rows; A4 entered by hand). local-verify-next-slot-priority mentions a hand-off gap but changes admission, not a count.
Differs: the counts move into the product as a read-only route, with the Compass's rules unchanged, so they can be read the moment an event happens.

## Verification and review

- **Unit tests** (tests/unit/lossCounters.test.ts) cover:
  - the Pacific-day cut and daylight saving;
  - A1 for a pass, a failure, an open gap, and lines that are not hand-offs;
  - A3 distinct heads by cause, and the day boundary;
  - A4 at 10 minutes and at 11, a refused hand-off, and a pending pass;
  - A5 for a moved base against another cause or a single pass;
  - the coverage flag.
- **Route tests** (tests/integration/local-verify-losses-route.test.ts) go through createRoutes. They cover a rotated file plus the live file, a line written after the routes were built, a bad day (400), and no log (zeros with coverage incomplete).
- **Live proof:** the module run on the Studio's own log for 2026-12-13 at 16:59 PT returned A1 last closed gap 5.4 minutes (#4685), A3 6 (4 timer, 2 audits), A4 1 (#4661), and A5 0, with coverage complete. These equal the Compass's page (A1 last 5.4, A3 six, A4 one, A5 zero).

## Next note (from the review)
Each request reads the log synchronously on the server's event loop. It reads the live file plus only the rotated files that reach into the day; the walk stops at the first rotated file last written before the day starts. On the Studio that is about 4 to 9 MB a request, and at most about 25 MB. That cost is fine for a page read every two hours. If the route is ever polled, a follow-up should cache per day or stream the read. On a busy day, four rotated files may not reach the day's start; `coverage.complete` then says false.

## Second-pass review

**Reviewer:** One Decision Card, 13 Dec 2026 17:10 PT: CONCUR on the loss counters (GET /local-verify/losses?day=, read-only, behind the bearer gate, registered from registerPlannedGapRoutes so routes.ts and server.ts are untouched): A1, A3, A4 and A5 computed from the local-verify audit log with the Compass rules; a bad day is a 400; coverage.complete is false whenever the log (live plus up to 4 rotated files) does not reach the day's start or a file cannot be read, so a short log is reported, never read as zero losses.
