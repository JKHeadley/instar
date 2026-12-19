# Side-Effects Review — The Snapshot-Replay Test Waits for Its First Row

**Version / slug:** usage-ledger-async-scan-first-replay-wait
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only lets one unit test wait for the first replayed row instead of assuming the first scan tick reaches it

## Summary of the change

Tier 1, test only. In tests/unit/UsageLedger.asyncScan.test.ts, the test "replays snapshot detail in bounded passes and keeps the persisted offset across reopen" ran one scanTickAsync and then required the target file's first replayed row. The replay walks every eligible checkpoint in path order under one 250 ms budget per tick (src/monitoring/UsageLedger.ts, FILE_TIME_PER_TICK_MS and rescanSnapshotDetailsAsync). This fixture's s1 transcripts sort before the target. So on a loaded machine the first tick can end before it reaches the target. On 2026-12-19 the Studio's eight-worker unit run observed no row after the first tick: "expected [] to deeply equal [ Array(1) ]" at line 205. The cause remains unconfirmed.

The test now ticks until the target's first row appears, at most 10 passes, and then requires exactly one replay row at byte 0, as before. The second-row loop, the second offset, the totals, the persisted checkpoint and the reopen checks are unchanged. Product code is untouched.

## Decision-point inventory

None in product code. One test changes how many ticks it allows before its first exact check.

## 1. Over-block

None.

## 2. Under-block

The first check is as strict as before: the first nonempty result must be exactly one replay row at byte 0, so duplicates, or both rows arriving together, still fail. A replay that never reaches the target within 10 passes still fails.

## 3. Level-of-abstraction fit

The fix is in the test that assumed one tick reaches a file the budget may not reach. The 250 ms budget in the product is intended behaviour.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

Deterministic: a fixed pass bound.

## 5. Interactions

On an unloaded machine the loop runs once, exactly as the old single tick did.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Test only. This is not a verifier change.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

The mechanism is read from the code and fits the failure, but it was not reproduced. Whether the first tick ended on the earlier files in the failed run is not recorded anywhere.

## Seen before

- **Searched:** upgrades/side-effects for usage-ledger reviews; tests/flaky-list.json for this file.
- **Found:** 2026-11-13 (usage-ledger-async-scan, #3136) and 2026-11-27 (bounded transcript batches, #3999, which added this test). The flaky list has no entry for this file.
- **Differs:** Those built the async scan and the bounded replay. This one only stops the test from assuming that the first tick reaches the target.
