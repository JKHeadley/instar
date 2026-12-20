# Side-Effects Review — Six Quarantined Telegram Origin Tests Run Again

**Version / slug:** telegram-origin-quarantined-tests-back-on
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, six existing tests that were switched off run again

## Summary of the change

Removes `it.skip` and the two-line quarantine comment from six tests: five in tests/integration/telegram-origin-routes.test.ts and one in tests/unit/telegram-origin/origin-service.test.ts. One test body changes; no helper or src file does.

**The one changed body:** the update notice case sent made-up author claims to `/updates/apply` and expected 200. Since #2502 (31 October 2026, after the skip) that route refuses any field it does not know with 400, so the first focused run failed there and the other five passed. The case now expects the claim to be refused by name with nothing sent or recorded, and then a plain request to send one notice under the updater's own name. Every earlier expectation about that notice stays.

**Why now:** the tracked defect (#2088, opened 28 September 2026) says the six flip under disk load because the service's recording deadlines (250 ms to the store, 500 ms to the spool, 1000 ms to admit) are fixed, and names the repair: make the tests independent of disk latency without weakening the production deadlines. #3153 and #3157, both 13 November 2026, did that. tests/vitest-setup.ts sets 20 s for all five recording stages and for a store request, and the unit, integration, e2e and push configurations all load that file. tests/unit/telegram-origin/origin-stage-deadlines.test.ts and origin-store-request-default.test.ts pin that src never calls those setters. The six skips were not removed then.

**Not proven:** the defect record calls its cause likely, not proven. The bodies had not run since September, and one had aged (above). Read against current source, the four refusal names they expect (send-policy-unavailable, standing-down, logical-send-content-conflict, partial-platform-receipt) still exist, and a failed update still sends its notice. The other five passed in the first focused run.

## Decision-point inventory

None in the product.

## 1. Over-block

A test that still flips would fail changes that have nothing to do with it. If one does, its own evidence decides what follows; it is not a disk deadline under 20 s.

## 2. Under-block

Less than before: six behaviours are checked again.

## 3. Level-of-abstraction fit

The repair is already in the suite-wide setup. Nothing is added per file.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The test-fixed-deadline baseline counts patterns in these files; no such line is added or removed.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the defect record, and the history of the recording deadline module.
- **Found:** #3153 and #3157.
- **Differs:** they lifted the deadlines for the whole suite and left the skips in place.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
