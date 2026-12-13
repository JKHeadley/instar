# Side effects: red-main recovery lifts on the landed repair

Ordered by the Chief (b9a0d6c3) from Scaling's measured list (rung3-list-20261209-1956). On 9 Dec 2026 main was red about three hours; one of them came after the repair merged.

## Summary
(a) Harm tonight: after the repair #4506 merged, every held PR waited about 50 minutes for a full main verify although the merged tree had already passed every gating lane as that PR's verify. Now `onRedMainHead` reads the new head's commit (existing `commitInfo`, `squashLanding`/`mergedPr` seams, the same ones the equal-tree credit uses), and when the head's first parent is the red head and its tree equals the `mergeTree` of a successful PR record with complete green gating lanes and no flaky retries, it sets `recoveryLift`. `decideMainRedHold` returns `repair-landed` for that red head while main is still exactly that verified head, and the PR-admission gates (`lineHealthy`) admit work; once main moves past it, the hold applies again until main is green. Main health itself is unchanged: the full main verify still runs; if it fails, the red head moves and the lift no longer applies.
(b) Harm tonight: the move to green re-queued #4478, #4480 and #4488 whatever their cause. `rerunFailures(redHead)` now takes only each PR's latest record, re-runs it only when its base was the red head or a descendant of it (`isAncestor`; an unknown answer re-runs), audits the rest as `rerun-after-green-skipped`, and runs once per red episode.
(c) Harm tonight: #4505's green record was on base 91a55da3 while main had moved to 2cbdf10d, so it sat at `repair-only` and a plain re-request returned the old record. On each new main head while red, each remembered repair candidate not queued or running is requested with `staleRepair`, which bypasses the recorded answer only when the green record's base differs from the current base.

## Over-block
None added. The hold now lifts earlier, never later.

## Under-block
A lift trusts a PR verify of the identical tree, as the existing equal-tree credit does; if the main verify of that head later fails, held work admitted meanwhile may have run against a red main, and (b) re-runs those failures on the next green.

## Fit
Two files of logic (LocalVerifyService.ts, mainRedHold.ts), one new test file, one existing test updated for the new `rerunFailures` argument.

## Self-action
Bounded: (a) one hold-lift decision per red head; (b) at most one re-run per failed PR per red episode, under the queue cap as before; (c) at most one verify request per remembered repair candidate per new main head while red, skipped when the candidate is already queued or running. No kill, no session spawn, no notify.

## Signal and authority
Admission only; main health, statuses and the merge path keep their existing checks (a PR still needs a record on the current main head to pass the repair exception).

## Data and state
Two in-memory fields (`recoveryLift`, `rerunDoneFor`); nothing new on disk. A restart forgets a lift, which only means the old wait for the full main verify.

## Rollback
Revert this commit.

## Self-action

unbounded-self-action: n/a. one hold-lift per red head; at most one re-run per failed PR per red episode under the queue cap; at most one verify request per remembered repair candidate per new main head while red, skipped when queued or running

## Screen

Mini focused screen mredrec2 run-434 (Turns ca337316): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message dd7c81db, harm-only, one round: "CONCUR at exact tree 0dd8c906116d0d30397d3b6f4e3a167709a4ada5. The lift now requires both the same red head and the exact current main head, so a later unverified head restores the hold. Unknown or failed ancestry now reruns rather than permanently skipping a red-episode failure. I found no remaining named harm in the reviewed delta."
