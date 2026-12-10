# Side effects: after a red main turns green, confirmed red-caused failures re-run first

Builds on #4525 (red-main alert and recovery), from a review of its tree 0dd8c906 (b33d7358, 10 Dec 2026). When main goes from red to green, `rerunFailures` re-runs the PR verifies that failed against the red main, oldest first, up to the queue cap. A failure whose ancestry cannot be read (the git ancestry check fails) is treated as red-caused, which is right; but because the list was oldest-first, such old and possibly unrelated failures could fill the cap before the confirmed descendants of the red head, which were then left failed for the episode.

## Summary
`rerunFailures` now splits the latest failures into three groups: confirmed on the red main (base is the red head, or ancestry reads true), known not on it (skipped and audited as before), and unknown. It re-runs the confirmed group first, then the unknown group, each oldest first, under the same cap and the same once-per-episode rule. Nothing else changes.

## Over-block
None.

## Under-block
None: the same failures re-run as before; only the order changes when the cap is reached.

## Fit
One method in LocalVerifyService.ts and one new case in red-main-recovery.test.ts.

## Self-action
Unchanged: at most one re-run request per failed PR per red episode, under the queue cap.

## Signal and authority
Unchanged.

## Data and state
None.

## Rollback
Revert this commit.

## Screen

Mini run-462 (Turns a982e5d4): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message aed82a05-e6fc-424c-9514-4129d48c248d, harm-only, one round: "CONCUR. Confirmed failures against the red head are prioritized under the same cap; known-other bases remain skipped, unknown ancestry remains eligible, and the once-per-episode rule is unchanged. I see no named real harm."
