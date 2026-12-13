# Side-Effects Review — Two exact-count tests keep watching after the count arrives

**Version / slug:** `exact-count-observation-windows`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: Scaling review d0945c0e on 11 Dec found two exact-count tests that car 42 (#4585) changed to return at the first expected count, so a late extra apply or refresh could escape — surface: tests/e2e/autoapply-off-cancels-queued-update-lifecycle.test.ts, tests/unit/sessions-restart-all-route.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

In autoapply-off-cancels-queued-update-lifecycle, the positive-control branch waits for the first apply and then sleeps one 1.2 s coalescing window before the exact count of one is asserted. In sessions-restart-all-route, the two-session test waits for the second refresh and then one 750 ms stagger step before toHaveBeenCalledTimes(2). Both waits carry the fixed-wait-ok marker, so the fixed-wait ratchet is unchanged.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

This closes the gap: an extra apply or refresh arriving within one more interval of the expected one is counted again, as it was before #4585.

## 3. Level-of-abstraction fit

The smallest change that restores the observation; the rest of #4585's waits are untouched.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

Adds about 2 s of wall time across the two files.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The exact counts are observed for a full interval again.

## Screen

run-583 (Mini, ended 17:09 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0. autoapply-off-cancels-queued-update-lifecycle 4.7 s, sessions-restart-all-route 2.7 s, test-fixed-wait-ratchet 0.4 s (Turns 138627de).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 2812c2f0-6d97-4c6f-8bd9-3587d172ad4c, harm-only, one round: "CONCUR on exact tree 0438d3342823c04e2ce040b290dc5557957ac975. Against stated base f1a45195, the only test changes are the two reviewed observation windows, plus the release and side-effects notes. ... a late duplicate within that interval remains visible."
