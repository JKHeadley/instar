# Side-Effects Review — Time limit headroom for the two-page historical context test

**Version / slug:** `graph-contexts-test-headroom`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a correct 112-row historical context test times out at 180 s on a busy verifier and turns main red — surface: one test case time limit in tests/integration/conversation-graph-replication-contexts.test.ts`

Tier 1, test-only, reversible. One file changed. Not run by the author; the coordinator owns the test slots.

## Summary of the change

The case 'repairs a real >128KiB two-page historical context across restart through the signed-peer ceremony' keeps its 112 rows, its wide identifiers, and every assertion. Its per-case limit moves from 180000 ms to 360000 ms, with a comment giving the measured basis. Measured unloaded on the Studio: 87.091 s and 109.570 s (history 39.2 s, erasure and staging 12.1 s, boot, import and per-record verification 39.5 s, restart repair 18.4 s). Loaded: timeouts at 183.8 s and 188.9 s on 2026-11-15, and four timeouts at 180 s on 2026-12-10 that each passed when run alone.

## Decision-point inventory

- Test case time limit — modify — 180000 ms to 360000 ms for this one case only.

## 1. Over-block

None. No production code or gate changes.

## 2. Under-block

A real hang in this case now takes up to 360 s to report instead of 180 s. A pass is unchanged in duration, and a loaded slow pass no longer costs a failed run plus a retry.

## 3. Level-of-abstraction fit

The row count is set by the production page size: 112 rows with the longest accepted ids is about the fewest that still cross 128 KiB (manifest measured 130352 bytes). Cutting rows or the per-record checks would weaken the proof, so the limit is the right lever.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only change; no signal or authority is added.

## 4b. Judgment-point check

None.

## 5. Interactions

The integration lane runs files one at a time. A passing run takes the same time as before. The worst added time is 180 s on a hung run, well inside the lane deadline.

## 6. External surfaces

None.

## 7. Multi-machine posture

Test-only; no runtime state.

## 8. Rollback cost

Revert the one-line limit change.

## Conclusion

One test case gets a 360 s limit with a measured basis; no assertion, size or row count changes.

## Screen

Mini screen to be run by Turns on this exact code tree (first in line per Chief cde12bd4); one test file changed.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 81390409-95c0-4de6-a554-f5e89be33513, harm-only, one round: "The extra 180 seconds applies only if this one test truly hangs and remains within the existing integration and total-run limits. It costs test-line time, but I found no named machine-down, data/state-loss, owner-property/credential, wrong-message, or money harm."
