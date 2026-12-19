# Side-Effects Review — Telegram Grant Test Clock

**Version / slug:** telegram-grant-test-clock
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only the Telegram delivery tests simulate elapsed time. The production clock, worker and delivery rules are unchanged.

## Summary of the change

Three cases in tests/unit/telegram-origin/late-capacity.test.ts each slept for 300 ms. After the awaited operation returns, the test now advances Date.now by the grant lifetime plus one millisecond. The worker, its startup delay and all timers remain real.

## Decision-point inventory

The two store cases advance time after claim or dispatch marking and expect one successful send. The expiry case advances time only after successful consumption and verifies that success outside the refusal handler. It expects no network call and no charge to the child.

## 1. Over-block

A leaked clock could make another case expire early. Cleanup restores the spies and globals in a finally block even if closing fails.

## 2. Under-block

A rejected grant could otherwise look like an expired response. The test checks that consumption resolved true in the expiry case.

## 3. Level-of-abstraction fit

The caller reads the clock at the network boundary. The test changes only that process's clock after the relevant reply.

## 4. Signal vs authority compliance

The real capacity check still makes the decision. The test uses its existing network substitute.

## 4b. Judgment-point check

The step is deterministic and bounded by the grant lifetime plus one millisecond.

## 5. Interactions

The clock also affects other Date.now reads during that case. The storage worker has its own clock. The grant checks and the delivery assertions remain in place.

## 6. External surfaces

No external message, configuration or API changes.

## 6b. Operator-surface quality

No operator action or new alert.

## 7. Multi-machine posture

Each test process resets its own clock. No paired installation is required.

## 8. Rollback cost

Reverting this change restores three real waits. No stored state needs repair.

## Migration parity

There is no installed behavior to migrate.

## Unverified, stated plainly

A shorter individual test does not establish a shorter full verification run.

## Seen before

- **Searched:** The Telegram delivery test history and earlier clock changes in upgrades/side-effects.
- **Found:** 2026-11-18 telegram-late-capacity and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** The first established when permission to send expires. The second replaced polling delays in account tests. Here three delivery cases advance the caller clock after real replies.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The reviewer verified that the three checks retain the real results and that cleanup restores the clock even if closing the worker fails.
