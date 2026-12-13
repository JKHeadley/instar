# Side-Effects Review — manual account moves write a swap-ledger row

**Version / slug:** `manual-swap-ledger`
**Date:** `2026-12-11`
**Author:** `Echo (helper)`
**Second-pass reviewer:** fresh non-author reviewer helper of Echo Bugs, CONCUR 01:20 PT 11 Dec 2026

## Summary of the change

`POST /subscription-pool/swap` (`src/server/routes.ts`) called `QuotaAwareScheduler.onQuotaPressure` or `ManualQuotaBalance.balance` and wrote nothing to `state/swap-ledger.jsonl`. The scheduler only reports to the anti-thrash engine for plain reactive calls (`!isProactive && !isManual && !isRepair`), so targeted moves (`targetAccountId`) and balance moves left no trace. On 11 December a manual move of `echo-disk-steward` on the Studio stopped the session with no row, and so did a manual move on the M5 on 8 December.

Fix:
1. `SwapLedger.ts`: `SwapKind` gains `'manual'`; the row gains an optional `resultReason` (the swap result's reason as returned, kept out of the `SwapReason` enum so enum readers are unaffected). New `manualSwapRow()` builds the row: `swapped` when the result swapped; `refused` when the reason is one returned before any session is stopped (`MANUAL_SWAP_REFUSAL_REASONS`); `failed` for every other reason and for a thrown swap (class name only).
2. `routes.ts`: the route builds a `SwapLedger` on the same file and appends one row after each attempted move (balance path, scheduler path, thrown path). Shape errors (400/404/409) and an unwired scheduler write nothing, because nothing was attempted.
3. `SwapAntiThrash.ts`: `hydrate()` skips `manual` rows when priming the execution index, alongside the existing `interactive` skip.

`QuotaAwareScheduler.ts` is not touched, so this merges cleanly with the sibling change to its swap path; new reasons it adds land as `failed` with their reason string.

## Decision-point inventory

- No new decision that changes behaviour. The only classification is which `decision` label a manual row gets, and it is audit-only.

## 1. Over-block

None. The route's answers and status codes are unchanged; the append is wrapped so a ledger failure can never change the response.

## 2. Under-block

A plain manual call (no target, no balance) on a production server with the anti-thrash engine wired also gets the scheduler's `reactive` row, so that move has two rows (one `reactive`, one `manual`). This is not a double count in the brakes (they ignore `manual`). An audit that counts kills should count `manual` rows and treat a `reactive` row with the same session within a second as the same move. Removing the duplicate would mean changing `QuotaAwareScheduler`, which the sibling change owns.

An unknown non-swapped reason is labelled `failed`, never `refused`. This can over-count failures; it cannot hide a kill, which is the harm being fixed.

## 3. Level-of-abstraction fit

The route is the one place that knows a move was manual. The row goes through the existing single writer module (`SwapLedger.append`), so rotation, outage counting and the line format stay the same.

## 4. Signal vs authority compliance

Signal only. The row is written after the result is known and gates nothing.

## 4b. Judgment-point check

None.

## 5. Interactions

- `SwapAntiThrashEngine.hydrate()` is the only reader of the file. `manual` swapped rows are skipped when building dwell, reversal and frequency state, so a manual move starts no dwell. That is how it behaved before the row existed. `failed` rows only count for `proactive`/`reactive`, so `manual` failures start no failure streak. `refused` rows feed no counter at hydrate. A test covers this.
- The route's `SwapLedger` instance and the engine's both append whole lines to the same file with `appendFileSync`, and both run the same size-based rotation. They do not share in-memory outage counters; if the route's append fails it logs a `[SwapLedger] append FAILED` warning and loses only that row (counted in `rowsLostWhileDown` on its own instance); the swap itself is unaffected.
- `GET /subscription-pool/proactive-swap` reads engine counters, not the file, so it is unchanged.

## 6. External surfaces

A new row kind (`manual`) and a new optional field (`resultReason`) in `state/swap-ledger.jsonl`. No route, config or message changes.

## 7. Multi-machine posture

Machine-local, like the ledger. Rows carry `machineId` when the mesh id is known.

## 8. Rollback cost

Revert the commit. Leftover `manual` rows are skipped by the reverted hydrate only if the skip stays; without it, a `manual` swapped row would start dwell for its session for up to the retention window, which is harmless and expires on its own.

## Conclusion

Smallest change that makes manual moves visible in the ledger without changing any swap behaviour.

## Second-pass review

**Reviewer:** fresh non-author reviewer helper of Echo Bugs, briefed without secrets, read-only — CONCUR, no named harm (01:20 PT Fri 11 Dec 2026). Checked: anti-thrash hydrate skips manual rows for dwell, reversal and frequency, and failure streaks count only proactive/reactive rows; no other reader of the ledger file; both writers are in one process with synchronous appends and shared rotation, so lines stay whole; a ledger write failure cannot change the route answer; rows hold ids, reason and error class only. Notes, none holding: a later recovered append writes an outage-summary row with machineId local (under-primed warning only); a repair-target-is-source row has to equal from; a plain manual call writes a reactive and a manual row.

## Class-Closure Declaration

- Defect class: `unbounded-self-action`
- Closure: `n/a`
- Reason: Adds no action: the manual swap route now appends one ledger row describing a move an operator or agent asked for. The detector matched the words swap and failed in the row fields. The anti-thrash engine skips manual rows, so the record cannot trigger or feed any self-action.

This mirrors the machine-readable declaration in this change's trace.
