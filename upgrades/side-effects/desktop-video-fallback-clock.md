# Side-Effects Review — Desktop Video Fallback Clock

**Version / slug:** desktop-video-fallback-clock
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only a test controls the startup timer. The desktop viewer is unchanged.

## Summary of the change

The test waited 2.6 seconds and could miss a switch that happened too soon. The simulated browser uses a test clock for the startup timer. The test checks video at 2,499 milliseconds, fallback at 2,500 and the final state at 2,600.

## Decision-point inventory

tests/unit/desktop-video-viewer.test.ts is the only code file. The viewer receives a key frame. Its own timeout closes the decoder once and requests the fallback once.

## 1. Over-block

An incorrect test clock can fail the test early. It cannot block a user action.

## 2. Under-block

A timer running on a separate clock could hide a late callback. Both timeout functions in the browser use the same clock and the test checks the original observation point too.

## 3. Level-of-abstraction fit

The fixture controls time at the point where the behavior is observed.

## 4. Signal vs authority compliance

The clock changes when the test observes a decision. The production rules still decide the outcome.

## 4b. Judgment-point check

The test advances time in fixed, bounded steps.

## 5. Interactions

The test restores the decoder spy, browser timeout functions and real timers and closes the window even if an assertion fails.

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

- **Searched:** The history of tests/unit/desktop-video-viewer.test.ts and earlier test clocks.
- **Found:** 2026-11-29 desktop key frame work in #4040 and 2026-12-14 dialog timer tests in #4711.
- **Differs:** This covers a decoder that accepts video but never presents a frame.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
