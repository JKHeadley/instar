# Side-Effects Review — The mobile Slack holder proxy test's holder limit stretches with test load

**Version / slug:** `slack-holder-proxy-test-load`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: the mobile Slack holder proxy test answered 504 instead of 403 on main 77e6f2ff under test-line load because its holder limit was a fixed 1.5 s — surface: tests/integration/mobile-slack-holder-proxy.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

In tests/integration/mobile-slack-holder-proxy.test.ts the fixture's `buildSlackHolderRead` limit changes from a literal 1_500 ms to `HOLDER_TIMEOUT_MS = scaled(1_500)` from tests/helpers/loadScale.ts (4_500 ms at the default scale of 3). The timeout test's bound on total time changes from 5_000 ms to `HOLDER_TIMEOUT_MS + 3_500`, keeping the same 3.5 s margin over the limit.

## Decision-point inventory

- None in product code. The tests still assert 403 when access changes during the wait, 504 holder-timeout for a holder that never answers, and a responsive server (worst health check under 500 ms) during that wait.

## 1. Over-block

None.

## 2. Under-block

The timeout test still proves the read gives up on a silent holder; it takes about 4.5 s instead of 1.5 s at the default scale.

## 3. Level-of-abstraction fit

Uses the shared load-scale helper the other test waits use, rather than a new constant.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The file runs about 3 s longer at the default scale (the one timeout test waits out the longer limit).

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The holder tests stop failing on a busy test machine; what they prove is unchanged.

## Screen

run-572 (Mini, Turns 0bd2ace6) on 2c7fa05b: green, tsc 0, lint 0; tests/integration/mobile-slack-holder-proxy.test.ts 10x on the Mini, 10 of 10 exit 0 (16 of 16 tests each).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 9dae35a6-1a37-4967-8ecc-563f5a19e3d8, harm-only, one round: "CONCUR on exact tree 2c7fa05bb57bb50a9dbc6a3b339b7b666c08bcba. The timeout test still requires a silent holder to return 504/holder-timeout, and its elapsed-time bound tracks the scaled timeout with the same 3.5-second margin. The access-revocation tests still require 403 and no private body after the held response is released. The under-500-ms health assertion remains unchanged, and there is no product-code change. I found no concrete harm. Static review only; I did not run tests."
