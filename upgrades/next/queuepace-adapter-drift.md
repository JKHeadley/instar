<!-- bump: patch -->

## What Changed

Queue pace now reads three kinds of change correctly. Before, each one turned an hour into "count drift" (the pile then showed as unknown), or showed finished work as abandoned:

- An improvement item opened and archived between two hourly reads is now counted as both an arrival and an exit. The evolution adapter reads `createdAt` from archived actions too.
- An archived improvement item whose status is `completed` now counts as completed at its `completedAt`. Before, every archive exit was recorded as `exitedOther: auto-expired`. A cancelled item is now labelled `cancelled`.
- In a queue that declares untimestamped returns (`snapshotDerivedArrivals`, for example feedback triage), a completion of an item that was not open counts as an implied return followed by the completion. The row is marked `turnover: 'incomplete'` and it is no longer drift.

No verdict rule, switch, threshold, route or message changes.

## What to Tell Your User

When I tell you whether my work piles are keeping up, finished improvement items now count as done rather than abandoned, and short-lived items no longer make a pile read "unknown" for no reason.

## Summary of New Capabilities

None. This corrects the queue pace measurement (`GET /queue-pace`, the Pace card).

## Evidence

Every count-drift row on Echo in the 14 days to 2026-12-18 was traced item by item, read-only: 7 evolution rows (12 actions created and archived inside one read window) and 9 feedback-triage rows (an item decided twice with an untimestamped return in between). Over the same 14 days the evolution rows summed to 501 entered, 0 completed and 2 exitedOther, although actions had been completed and archived. Record: `docs/specs/reports/queuepace-fleet-graduation-evidence.md` on the queuepace-fleet branch. New unit tests cover each case and confirm that an orphan `exitedOther`, and any completion without the declaration, still count as drift.
