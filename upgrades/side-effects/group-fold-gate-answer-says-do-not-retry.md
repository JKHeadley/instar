# Side-Effects Review — Group: the fold isolation test no longer waits for retries

**Version / slug:** `group-fold-gate-answer-says-do-not-retry`

**Change class:** correction — corrects: observed: the isolation test of the fold calls waits for the Claude program's time limit, because the test's own server refuses each call in a way the program keeps retrying — surface: the test server's refusal says not to retry, so each launch ends by itself

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| the shared helper of the three fold-call isolation tests | fold-gate-answer-says-do-not-retry.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of foldCallIsolationGateHarness.ts and of the three test files that use it
- **Found:** 2026-12-03 (the test was added), 2026-12-11 #4606 (split over three files), 2026-12-13 #4673 and #4682 (launches judged only by a marker file stop once the marker exists)
- **Differs:** those changes split the waiting or stopped some launches early; this one removes the reason the other launches wait

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
