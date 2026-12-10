# Side-Effects Review — a wait with no test timeout says null, so the smoke runner's timeout cannot shorten it

**Version / slug:** `test-wait-load-scale-null`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper waitfor)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (8510881d)

## Summary of the change

A fix on top of the committed shared-wait load scale (commit fa4311ea). `waitDeadlineMs(requestedMs, testTimeoutMs = currentTestTimeoutMs(), env)` treated `undefined` as "no test timeout", but an omitted or `undefined` argument takes the default, which reads the running worker's timeout. The unit test passed `undefined` to mean "no cap" and so got the runner's timeout instead: under the pre-push smoke runner (10 s test timeout) the expected 15 000 ms became 8 000 ms and the Laptop smoke tier failed (ODC f4f6ef85). `waitDeadlineMs` now also accepts `null` to mean "no test timeout", and the test passes `null`. Tests only; no product code.

## Decision-point inventory

None in product code. The helper's "no cap" input gains an explicit `null` spelling.

## 1. Over-block

None: nothing blocks.

## 2. Under-block

None new: `undefined` behaves exactly as before; `null` is a new way to ask for the uncapped wait.

## 3. Level-of-abstraction fit

The fix is in the helper's signature and the one test that meant "no cap", where the fault was.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

The shared `waitFor` calls `waitDeadlineMs` without the second argument, so its behaviour is unchanged. Only the unit test's expectation now holds under every runner timeout.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test code only.

## 8. Rollback cost

Revert the commit. No state.

## Screen

mwait2 GREEN, 645/645.

## Class-Closure Declaration

The class is "a test meant 'no limit' by passing undefined to a parameter whose default reads the live runner, so the result depended on which runner ran it". The one known member is the `waitDeadlineMs(5000, undefined, {})` assertion in `tests/unit/test-load-scale.test.ts`; it now passes `null`, and the helper documents that an omitted argument reads the running worker's timeout. No other caller passes `undefined` explicitly.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 8510881d, harm-only, one round: "explicit null correctly means no Vitest timeout, while omitted/undefined consults the active worker timeout; the regression test now exercises the intended no-cap case."
