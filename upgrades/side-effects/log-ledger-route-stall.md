# Side effects: message log, ledger and route stall fixes (stall car 12)

Stall audit patches 04, 43, 06, 07, 10 and 11 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`). Reviews: REVIEW-41-04-06 (04 land as is; 06 land after fix, test cleanup through SafeFsExecutor, checked in the patch), REVIEW-43-07-11-13 (43, 07, 11 land as is), REVIEW-16-12-10 (10 land after fix, the memo field is optional rather than `= null`, checked in the patch).

## Summary
04 + 43: a history read for a topic with fewer entries than the page read the 36 MB message log to byte 0 and parsed every line (0.3-1.5 s per cold topic); it now stops early. 06: the ownership applier's every-15-s tick re-read and re-sorted all placement files once per page; the page is reused within one tick. 07: every recorded claim rewrote the whole claim corpus (up to 500 MB); compaction now runs once a day. 10: the parallel-activity index did 2-3 sync file reads per topic per call; it keeps them 30 s (the route passes `fresh: true`). 11: Echo's POST guard read two files on every POST before checking the path; it checks the path first.

## Over-block
None.

## Under-block
10: the three server.ts callers that own a separate index get rows up to 30 s old; the route and the sentinel's warnings are unaffected (REVIEW-16-12-10). 07: the corpus can hold up to one day of rows past its cap before compaction.

## Fit
Each change stays in its module: TelegramAdapter, CoherenceJournalReader, ClaimObservation, ParallelActivityIndex, the routes guard.

## Signal and authority
No new authority or config. 11 changes the guard's order only; guarded paths are checked exactly as before.

## Data and state
07 compacts the same file on a daily cadence instead of per claim. Nothing else written or deleted.

## Rollback
Revert this commit.

## Screen

Mini focused screen mstall12 run-411 (Turns 189cf40e): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none', tsc 0, lint 0.

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 570bb145, harm-only, one round: "Car 12: CONCUR. The Telegram prefilter still parses and verifies candidate rows, and its row count is built from the log plus appends during the build, so the early stop does not omit history. Claim compaction keeps the append-only corpus between runs, writes through temp plus rename, and applies the same retention when it runs; a crash between daily compactions does not lose claims. Placement and activity caches are bounded; the guard changes order only. I found no lost history/claims or wrong-place routing harm."
