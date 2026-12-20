# Side-Effects Review — a failed rule-book read is named as one and read again

**Version / slug:** `failed-rule-book-read-named`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: one timed-out GitHub read during the rule-book check was reported as a missing counterpart line, and the next look at a passed change was set at least 15 minutes later — surface: a failed read in the merge step's rule-book check has its own result name, is read again after 5 and 10 seconds, and keeps the passed result for the existing hand-off retry
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: a revert undoes it, there is no new setting, and nothing stored changes shape.

On 2026-12-20 #4840 passed its full run at 02:59:38. The merge step could not read GitHub (network timeout after 10.8 s) and reported `refused:constitution-counterpart`, the code for a missing line in the description. The change touches no rule book and owed no line. That refusal set the next look at least 15 minutes later.

Three things change. The rule-book check reads again after 5 and then 10 seconds, with the function the opening read already uses: no wait and no repeated read starts at or after the deadline. A read that is already running may cross it, as before. A read that still fails ends as `error:counterpart-unreadable`, with a message that asks for a retry and not for a line. That name joins the list of failed reads for which the server keeps a passed result and offers it again, at most three times per head together with the other causes.

The rule itself is unchanged: `scripts/check-constitution-pairing.mjs` is not touched.

**Not measured:** how often this happens. The journal holds four of these refusals since 28 November, and only the one of 20 December carries a category that shows the cause.

## Decision-point inventory

One refusal is split in two. `refused:constitution-counterpart` stays for a missing, malformed or wrong line and for a definite answer from GitHub. `error:counterpart-unreadable` is new, for a read that failed. Neither merges.

## 1. Over-block

Less than before: one failed read no longer sets the next look 15 minutes later.

## 2. Under-block

None found. A failed read never counts as a pass: the script ends before any merge call, and a later offer runs every check again. A test with a fake GitHub asserts that no merge call is made.

## 3. Level-of-abstraction fit

The second read sits in the merge script, next to the opening read's. The server's retry list only learns one more name.

## 4. Signal vs authority compliance

No authority added. The rule keeps its verdict; only a missing verdict gets its own name.

## 5. Interactions

- **A definite answer** (a 4xx other than 408, 425 and 429, such as a counterpart that does not exist, or a 403, also one for a rate limit) stays a refusal and is read once. This goes by the code in the first 300 characters of gh's error; an error without a visible code counts as a failed read. The merger keeps its 15 minutes for it.
- **The merger's own back-off** for an `error:` result starts at 30 seconds and counts one attempt, as for the opening read. Before, this case counted no attempt.
- **Time:** at most 15 seconds of waiting plus the reads. Nothing new starts at or after the deadline.
- **The landing preflight** calls the rule directly and already tells a failed read apart.

## 6. External surfaces

One new result name in the merge journal and in `mergeLine.lastOutcome`. Exit code 2 instead of 1 for this case, as for the opening read.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, as before: the merge step runs on the machine that holds the lease, and a kept result stays in that server's memory.

## Self-action

bounded: two more reads in the script, then the existing retry with its limit of three offers per head. No new controller or timer.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the merge journal of this machine since 2026-11-20 for failed reads and for this refusal, and the history of safe-merge.mjs and handoffReadRetry.ts
- **Found:** 2026-12-14, #4707: two other reads of the merge step failed (`refused:contexts-unverifiable`, `error:pr-unreadable`). Both got a short second read and a place in the hand-off retry afterwards
- **Differs:** the rule-book check is a third read. It was missed because its failure came out under the name of a refusal

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
