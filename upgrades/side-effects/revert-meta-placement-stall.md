# Side effects: revert detector, account-meta and placement stall fixes (stall car 10)

Stall audit patches 40, 41 and 38 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`). Reviews: REVIEW-40-38-39 (40 land after fix; the silent-fallback marker is on the new catch line in the patch, checked; 38 land as is), REVIEW-41-04-06 (41 land as is). Requires car 4 (patch 00, `SafeGitExecutor.read`).

## Summary
40: RevertDetector ran up to about 400 sync git calls per pass at every start and every 6 h; it now awaits them. 41: the account-meta store (132.5 MB on the Studio) received a row on every pool mutation, changed or not; it now emits only when the row's content changes. 38: the 15-minute placement refresh on every machine re-read the whole CoS journal and peer streams even when the version was unchanged; it now skips that read.

## Over-block
None.

## Under-block
41: rows that differ only in the quota reading's `measuredAt` are no longer written; no code on main reads these rows. Existing rows on disk are not trimmed (that needs the journal compactor, the Chief's decision 4 in the audit README).

## Fit
Each change stays in its module: RevertDetector, the account-meta emit adapter and store, CreationPlacementSnapshot.

## Signal and authority
No new authority or config.

## Data and state
41 writes fewer journal rows. Nothing deleted.

## Rollback
Revert this commit.

## Screen

Mini focused screen mstall10b run-414 (Turns eeabe199): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none', tsc 0, lint 0.

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 570bb145, harm-only, one round: "Car 10: CONCUR. The RevertDetector changes are awaited inside the existing failure handling, the account-meta key omits only the timestamp-only quota measurement and still retries non-emitted writes, and the placement snapshot reuses only a view for the same version. I found no data-loss harm. (Reviewed as f2efc3b2; restacked since with identical car content.)"
