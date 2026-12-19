# Side-Effects Review — Desktop Gesture Test Clock

**Version / slug:** desktop-gesture-test-clock
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only tests control gesture timing. The viewer and its input rules are unchanged.

## Summary of the change

The gesture tests waited a total of 1.65 seconds and checked the long press only after its deadline. The browser uses the same clock for dates and timeouts. The test checks the instant before the long press and the instant it fires, then advances time again after release.

## Decision-point inventory

tests/unit/desktop-anydesk-gestures.test.ts is the only code file. The tests dispatch pointer events through the viewer and check the commands it sends for taps, drags and scrolling.

## 1. Over-block

An incorrect test clock can fail the test early. It cannot block a user action.

## 2. Under-block

Stopping the clock too soon could hide a delayed extra click. The tests advance beyond the gesture window and check the actions again.

## 3. Level-of-abstraction fit

The fixture controls time at the point where the behavior is observed.

## 4. Signal vs authority compliance

The clock changes when the test observes a decision. The production rules still decide the outcome.

## 4b. Judgment-point check

The test advances time in fixed, bounded steps.

## 5. Interactions

After each case the test closes the browser window and restores real timers even if cleanup throws.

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

- **Searched:** The history of tests/unit/desktop-anydesk-gestures.test.ts and earlier test clocks.
- **Found:** 2026-11-18 desktop gesture work in #3479 and 2026-12-14 dialog timer tests in #4711.
- **Differs:** This covers timed pointer gestures in the desktop viewer and checks for delayed actions.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
