# Side-Effects Review — Telegram Lease Retry Clock

**Version / slug:** telegram-lease-retry-clock
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only tests advance the lease retry clock. Real delivery rules and timers are unchanged.

## Summary of the change

Three waits of 2.2 seconds each slowed the tests and never checked what happened just before a message became eligible. The test uses the existing shared clock in the storage worker. It reads the recorded deadline and checks that the worker excludes the message one millisecond earlier and selects it at the deadline.

## Decision-point inventory

tests/unit/telegram-origin/lease-freshness-lapse.test.ts is the only code file. The recovery pass still waits for lease ownership. The test checks that the network sees no premature request and sees exactly one successful send after recovery.

## 1. Over-block

An incorrect test clock can fail the test early. It cannot block a user action.

## 2. Under-block

Advancing to any recorded deadline could hide a bad delay. The test bounds the two-second retry against the refusal interval and checks the stored recovery deadline. Automatic timer cases keep real time.

## 3. Level-of-abstraction fit

The fixture controls time at the point where the behavior is observed.

## 4. Signal vs authority compliance

The clock changes when the test observes a decision. The production rules still decide the outcome.

## 4b. Judgment-point check

The test advances time in fixed, bounded steps.

## 5. Interactions

Each fixture has a separate clock. Teardown resets it, closes the runtime and removes temporary state. The outer finally block restores mocks and globals even on failure.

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

- **Searched:** The history of tests/unit/telegram-origin/lease-freshness-lapse.test.ts and earlier test clocks.
- **Found:** 2026-12-14 tests/helpers/clockedOriginWorker.ts in #4702 and 2026-12-12 lease test changes in #4648.
- **Differs:** The worker clock already existed. This applies it to the two manual lease recovery cases and checks both sides of the deadline.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
