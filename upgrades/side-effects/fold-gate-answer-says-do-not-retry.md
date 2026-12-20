# Side-Effects Review — the fold isolation test no longer waits for retries

**Version / slug:** `fold-gate-answer-says-do-not-retry`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the isolation test of the fold calls waits for the Claude program's time limit, because the test's own server refuses each call in a way the program keeps retrying — surface: the test server's refusal says not to retry, so each launch ends by itself
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one response header in one test helper, undone by a revert.

The test launches the real Claude program and points it at a small local server, which records what the program sends and refuses the call. The program retried that refusal again and again until a 30 s limit stopped it. The server now adds `x-should-retry: false`, and the program ends by itself.

No assertion, input, launch argument or time limit changes.

**Evidence:** The five inputs were run by hand on the Studio against the installed Claude program, with a small stand-in for the test runner. Before: 128.6 s in one run. After: 8.6 s and 6.3 s in two runs. All five passed each time.

**Not run yet:** the three test files in the real test runner. **Not measured:** the time saved in a full run.

## Decision-point inventory

None added or changed.

## 1. Over-block

None.

## 2. Under-block

**A launch that ends sooner could hide a leak that only a later retry shows.** Each input acts before or inside the first call, as the file's header says, and every launch still has to show that its own prompt reached the server where the test requires it. The cases that prove each input can leak still fire.

## 3. Level-of-abstraction fit

The change is in the test's own server, where the retries start.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **Launches judged only by a marker file** still stop early, as before. One of them, apiKeyHelper, is not pointed at the test server and would otherwise run to the limit.
- **A later Claude version that ignores the header** would be slow again, as today. The results would not change.

## 6. External surfaces

None. The server listens only on this machine.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the test proves the program installed on the machine that runs it.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of foldCallIsolationGateHarness.ts and of the three test files that use it
- **Found:** 2026-12-03 (the test was added), 2026-12-11 #4606 (split over three files), 2026-12-13 #4673 and #4682 (launches judged only by a marker file stop once the marker exists)
- **Differs:** those changes split the waiting or stopped some launches early; this one removes the reason the other launches wait

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
