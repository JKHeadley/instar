# Side-Effects Review — Cleanup Worker Ownership Test

**Version / slug:** detector-cleanup-worker-signal
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only a test worker waits for a signal. Production cleanup and deadlines are unchanged.

## Summary of the change

A fixed 1.2 second pause gave the test a chance to observe the worker but could end before a busy parent checked it. A private channel lets the test release the real worker once it has checked that a second request joins the first.

## Decision-point inventory

tests/unit/telegram-origin/detector-canary-cleanup.test.ts is the only code file. The worker removes the temporary files and reports its own completion time. The test still requires one attempt and a verified pass within the original deadline.

## 1. Over-block

An incorrect test clock can fail the test early. It cannot block a user action.

## 2. Under-block

A missed release could stall the worker. It listens before announcing its checks. The parent releases it in a finally block. The five-second deadline stays active.

## 3. Level-of-abstraction fit

The fixture controls time at the point where the behavior is observed.

## 4. Signal vs authority compliance

The clock changes when the test observes a decision. The production rules still decide the outcome.

## 4b. Judgment-point check

The test advances time in fixed, bounded steps.

## 5. Interactions

Each case uses a unique channel. The parent closes its endpoint even if the assertion fails. Separate deadline tests still use real delays.

## 6. External surfaces

Only local fixtures run. No external service or credential is needed.

## 6b. Operator-surface quality

No new operator action, setting or alert.

## 7. Multi-machine posture

The test clock stays within the fixture. No paired installation is needed.

## 8. Rollback cost

Revert the test change to restore the old waits. No stored data needs repair.

## Migration parity

No installed behavior changes.

## Unverified, stated plainly

Individual file timings cannot establish the effect on a full run.

## Seen before

- **Searched:** The history of tests/unit/telegram-origin/detector-canary-cleanup.test.ts and earlier test clocks.
- **Found:** 2026-12-12 cleanup test changes in #4660 and 2026-12-11 detector work in #4578.
- **Differs:** The ownership test now coordinates a single cleanup directly. The separate checks for late or incomplete responses keep their deadlines.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
