# Side effects: compaction canary and Chief of Staff tick stall fixes (stall car 11)

Stall audit patches 37 and 39 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`). Reviews: REVIEW-36-35-37 (37 land after fix; the fix, heal and press skip while a yielding scan is in flight via `scanInFlight()`, is in the patch, checked), REVIEW-40-38-39 (39 land as is). Requires car 2 (39 sits on patch 31).

## Summary
37: every 5 minutes the canary read every transcript's new bytes in one synchronous loop (50-300 ms steady; several seconds when offsets reset, up to 40 x 32 MB); it now yields between transcripts. 39: the 15-minute CoS tick read the union twice and folded every project twice; it now reads once and folds once (uses 31's `projectCheckFolds`).

## Over-block
37: while a scan is in flight, that tick's heal and press steps skip for that canary; they run on the next tick.

## Under-block
None beyond the one-tick delay above.

## Fit
compactionCanary + ContextBudgetSentinel step wiring; ChiefOfStaffLoop tick.

## Signal and authority
No new authority or config.

## Data and state
Reads only; the canary ledger is saved as before at scan end.

## Rollback
Revert this commit.

## Screen

Mini focused screen mstall11b run-415 (Turns 8a775c8f): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none', tsc 0, lint 0.

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 570bb145, harm-only, one round: "Car 11: CONCUR. If the yielding canary scan is still in flight after its step timeout, healing and synthetic-press handling wait for the next tick; the live ledger prevents concurrent updates from being overwritten. The CoS tick uses one fresh union; an unreadable union records an error and skips the tick rather than deriving incorrect state. I found no missed-recovery or wrong-CoS-state harm. (Reviewed as efd8ac24; restacked since with identical car content.)"
