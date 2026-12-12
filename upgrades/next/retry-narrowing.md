<!-- bump: patch -->

## What Changed

When a change lands on main while the full check of the commit before it is still running, Local Verify can skip a second full check for that change once the first one turns green, provided the change was already proven on the exact landed tree. Until now it refused whenever the first check had re-run any test, even a test that was re-run for the first time with a known retry history. It now refuses only in the two cases where that first check could not be trusted as a baseline anyway: the re-run test was already re-run in the last 24 hours, or retry history is unknown (for example after a restart). The change itself still has to pass every existing proof check.

A refused credit with the reason "independent-baseline-missing" now also says why the baseline is missing: what last cleared it (service start, lease change, a repeat retry, or a failed retry-history write), whether a saved receipt was refused at startup and why, and which checks the last green main run failed to become the baseline.

When that credit is given, the queued full check for the change is dropped as before, unless it is a check Local Verify asked for on purpose (a rerun, or a check queued because main looks broken). Such a check is now kept and runs.

## What to Tell Your User

Nothing to do. Merges that land back to back should need one fewer full test run in a narrow case, and when a run is repeated the log now says why.

## Summary of New Capabilities

- Parent-green credit follows the baseline retry rule: a known first retry on the parent no longer forces a full main run for a proven child.
- The decline reasons `parent-retry-history-unknown` and `parent-repeat-retry` replace `parent-had-flaky-retry` and carry the retried files.
- `independent-baseline-missing` declines carry a `diagnostic` object with the cause.
- A must-run main check survives a parent-green credit of the same head (audit row `main-equal-tree-queued-verify-kept`).

## Evidence

Unit tests in `tests/unit/localVerify/LocalVerifyService.test.ts` cover a known first parent retry (child credited, queued full run dropped), unknown retry history (refused, full run starts), a repeat retry (refused, baseline cleared, full run starts), a child whose own proof fails after a known first parent retry (refused by the child's own check), the diagnostic on a missing baseline, and a must-run check of the child that is kept and runs (asked for before the parent turns green, and during the child's proof). Not run on the build machine by instruction; the screen runs them.
