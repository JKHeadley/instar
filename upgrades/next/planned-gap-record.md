# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Local Verify gains a record of planned gaps: booked windows on one test machine during which no new verify run should start, so a booked job (a fixture window, an archive recheck) gets the machine on time instead of losing it to the next PR run, which today starts within a second of a slot freeing. The record lives at `state/local-verify/planned-gaps.json` and is written only through `PlannedGapStore` (`src/localVerify/PlannedGapStore.ts`), under an exclusive lock file, atomically, with every change logged to `planned-gaps.log.jsonl`. A booking is sized from the job's measured or declared duration plus a stated margin (at most 24 hours), carries a drain start (60 minutes before the window when none is measured), refuses overlaps on the same machine, and ends by itself at its end time or earlier when released. Rows older than 7 days after their end are pruned.

A row binds only when its approval message, in this machine's message store, was delivered from the configured booking session (`monitoring.localVerify.plannedGaps.bookerSession`, read live), opens with the line `BOOK <id>`, and names the exact id, machine, window and drain start. Holding the `main` verify also needs a separate `HOLD-MAIN <id>` message from the configured Chief session. Nothing binds until a booking session is configured.

The pure function `decideAdmission` (and `PlannedGapStore.isAdmissionBlocked`) answers whether a run may start on a machine now. The dispatcher calling it is a separate change, so this release changes no admission behaviour on its own. The new read-only route `GET /local-verify/planned-gaps` lists live, draining and upcoming gaps, the rows that do not bind and why, the PR runs held back so far, gap minutes per machine and day with a reported alarm above four hours, and `recordError` when the record cannot be read (admission then continues and says so).

## What to Tell Your User

Nothing changes in how your checks run today. Your agent can now see booked windows on its test machines, and when someone asks why a check is waiting or whether a machine is booked, it can answer with the booking's purpose and end time.

## Summary of New Capabilities

- `GET /local-verify/planned-gaps`: booked windows on test machines, rows that do not count and why, held-back PR runs, daily booked minutes with a four-hour alarm, and any record read error.
- `PlannedGapStore` (`book`, `release`, `prune`, `list`, `snapshot`, `isAdmissionBlocked`) and the pure `decideAdmission`, for the scheduling session and the dispatcher.
- Optional configuration block `monitoring.localVerify.plannedGaps` (`bookerSession`, `bookerMachine`, `chiefSession`); absent means no gap binds.

## Evidence

Spec: `docs/specs/planned-gap-record.md`, converged with internal and cross-model review (report: `docs/specs/reports/planned-gap-record-convergence.md`). Tests: `tests/unit/localVerify/PlannedGapStore.test.ts` (booking, sizing and refusal boundaries, approval checks including the action line, drain start and Chief rules, expiry and prune boundaries, admission boundaries, lock and changed-file refusals, daily figures across midnight), `tests/integration/local-verify-planned-gaps-route.test.ts` (route shape, live configuration, unreadable record), `tests/e2e/local-verify-planned-gaps-alive.test.ts` (real server: 200 with the token and 401 without, book, admission answer, early release).
