# Side-Effects Review — Console Navigation Test Clock

**Version / slug:** console-lifecycle-timeouts
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only the console test clock changes. Navigation and refresh behavior in the product are unchanged.

## Summary of the change

The tests repeatedly slept for 30 milliseconds while opening pages, switching views and handling sign-out. The browser fixture waits for imports, advances short timeouts by 240 milliseconds at startup and 120 milliseconds per visit, and checks that the main page mounted.

## Decision-point inventory

tests/unit/console-lifecycle.test.ts is the only code file. Real interval handles stay visible to the duplicate timer checks. The existing assertions still check navigation, sign-out, removal of private text and page cleanup.

## 1. Over-block

An incorrect test clock can fail the test early. It cannot block a user action.

## 2. Under-block

A simulated clock could conceal a leaked refresh interval. Only setTimeout and clearTimeout are simulated. A missing shell now fails directly.

## 3. Level-of-abstraction fit

The fixture controls time at the point where the behavior is observed.

## 4. Signal vs authority compliance

The clock changes when the test observes a decision. The production rules still decide the outcome.

## 4b. Judgment-point check

The test advances time in fixed, bounded steps.

## 5. Interactions

The clock applies only to the browser tests. Each case restores real timers and the existing cleanup clears the tracked intervals and closes the window.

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

- **Searched:** The history of tests/unit/console-lifecycle.test.ts and earlier test clocks.
- **Found:** 2026-11-26 console lifecycle tests in #3722 and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** This change advances only short timeout callbacks in the console tests and keeps the refresh intervals real.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
