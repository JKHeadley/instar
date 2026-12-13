# Side effects: model registry freshness never turns main red on a date

Red-main repair ordered by the Chief (f2a13bb8). Failing file: `scripts/lint-model-registry-freshness.mjs`. This is the second time this 45-day check has stopped every commit: on 2026-10-25 it did the same, and the fix then was a review plus a date bump (see the manifest lastReviewNote), which set up today's repeat on 2026-12-10 00:00Z. This change is the class fix that was missing then; do not turn the warning back into a gating finding. Reproduced on main 91a55da3 with an injected clock: at 2026-12-09T23:59Z it passes (45 days since `lastReviewedAt` 2026-10-25); at 2026-12-10T00:01Z it fails "STALENESS ... (46d ago) exceeds the 45d window" under `enforcement: "strict"`. No code change caused it; the calendar did, and it stopped every merge from about 16:00 PT.

## Summary
An expired review date becomes a warning, not a gating finding. A new warning starts seven days before the window lapses. A missing or unparseable date, an invalid window, pin drift and flagged-stale rows are unchanged.

## Over-block
None.

## Under-block
An overdue review no longer stops merges. It still prints on every lint run, now a week ahead as well. The review itself (bumping `lastReviewedAt` after checking each pin against the current frontier) is a human judgment and is not faked here: the date is left as it is.

## Fit
One constant and one branch in the staleness check; one test changed, one added.

## Signal and authority
A clock is a signal, not evidence of a defect, so it no longer holds authority over the build. Drift, which is evidence, keeps it.

## Data and state
None.

## Rollback
Revert this commit.

## Screen

Mini focused screen mredfix run-419 (Turns c98af996) on the same file contents: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc rc=0, full lint rc=0. Re-based onto main 2cbdf10d (#4506 manifest review) with these files byte-identical; supersedes #4505.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message ce1dd5e0, harm-only, one round: "CONCUR. The source pin is still checked against its declared frontier set, and drift, missing or invalid review dates, and flagged-stale rows remain gating. An expired review is still printed as a warning, with an earlier warning before expiry. I found no evidence here of a currently wrong pin or another named real harm that should hold the red-main repair."
