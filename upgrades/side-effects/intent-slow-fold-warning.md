# Side-Effects Review — slow request-ledger fold warning

**Version / slug:** `intent-slow-fold-warning`
**Date:** `2026-12-08`
**Author:** `Echo`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (6346c3be)

## Summary of the change

CMT-2921 repaired the request-tracking fold (`IntentStore.fold`, `src/intentAlignment/IntentStore.ts`), which had blocked the server thread for up to about half a second. Chief condition 3 for CMT-3248 asks that a regression of that repair shows up on its own. `fold()` now reads a monotonic clock (`performance.now`, injectable as `clock`) before and after the real fold work (merging records and `foldLedger`). Over `SLOW_FOLD_MS` (50 ms) it increments `stats.slowFolds`, sets `stats.lastSlowFoldMs`, and writes one `console.warn` line (injectable as `warn`) inside a try/catch. A cache hit returns before the clock is read. `stats` is already served by the intent status route, so no new store or route is added.

## Decision-point inventory

None. The change only observes; it changes no decision, return value or cache behaviour.

## 1. Over-block

Nothing is blocked. The fold returns the same object as before.

## 2. Under-block

A slow peer-journal read inside `fold(true)` happens before the timer starts, so it is not counted. That read is cached by file stamp and is not the work the CMT-2921 repair removed; the timer covers the merge and the fold, which is what the repair made fast.

## 3. Level-of-abstraction fit

The fold is timed in the one method that performs it, so every caller (intake, review, catch-up, budget) is covered without touching them.

## 4. Signal vs authority compliance

Pure signal: a counter and a log line. No authority.

## 4b. Judgment-point check

No competing signals. A fixed threshold on a measured duration.

## 5. Interactions

- The status route already returns `store.stats`; it gains two numeric fields. No test asserts the exact shape of `store.stats`.
- A fold slower than 50 ms on every change would log once per real fold. Real folds happen only when the ledger changes (cached otherwise), so the log rate is bounded by the write rate, and each line marks a real problem.

## 6. External surfaces

Two new numeric fields in the ledger status and one possible server log line. No config, no route, no message to any person.

## 7. Multi-machine posture

Machine-local by design: each machine times its own folds, which run on its own server thread.

## 8. Rollback cost

Revert the commit; no state or migration.

## Conclusion

Smallest change that makes the repair's return visible: two clock reads per real fold, an existing stats object, the existing server log.

## Evidence pointers

- `tests/unit/intent-alignment-fold-cost.test.ts`, describe "IntentStore slow-fold warning": under/at 50 ms records nothing; 75.4 ms records once with its duration and cached repeats add nothing; a throwing log writer does not break the fold.

## Second-pass review

**Reviewer:** Scaling the Test Line (CONCUR, message 6346c3be, 22:19 8 Dec, harm-only, one round). It checked that the warning runs after the fold inside try/catch, so a throwing logger cannot replace the result.
