# Side-Effects Review — Group: a failed rule-book read is named as one and read again

**Version / slug:** `group-failed-rule-book-read-named`

**Change class:** correction — corrects: observed: one timed-out GitHub read during the rule-book check was reported as a missing counterpart line, and the next look at a passed change was set at least 15 minutes later — surface: a failed read in the merge step's rule-book check has its own result name, is read again after 5 and 10 seconds, and keeps the passed result for the existing hand-off retry

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| scripts/safe-merge.mjs, src/localVerify/handoffReadRetry.ts and three test files | failed-rule-book-read-named.md | through Turns; receipt named in the description |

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

- **Searched:** the merge journal of this machine since 2026-11-20 for failed reads and for this refusal, and the history of safe-merge.mjs and handoffReadRetry.ts
- **Found:** 2026-12-14, #4707: two other reads of the merge step failed (`refused:contexts-unverifiable`, `error:pr-unreadable`). Both got a short second read and a place in the hand-off retry afterwards
- **Differs:** the rule-book check is a third read. It was missed because its failure came out under the name of a refusal

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
