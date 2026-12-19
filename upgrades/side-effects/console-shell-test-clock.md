# Side-Effects Review — Console Shell Test Clock

**Version / slug:** console-shell-test-clock
**Date:** 2026-12-19
**Author:** Echo, Increasing Throughput
**Second-pass reviewer:** Ladder Operations
**Change class:** no-behaviour-change — only console tests use simulated timers. The dashboard and sign-in behavior are unchanged.

## Summary of the change

Repeated 30 millisecond waits added several seconds to a file that uses local responses. The browser fixture waits for imports and advances its own timer clock through the same observation windows. It checks for the expected shell and for each navigation event.

## Decision-point inventory

tests/unit/console-dom.test.ts is the only code file. The existing layout, retry, sign-in and stale content checks still run against the real console code.

## 1. Over-block

An incorrect test clock can fail the test early. It cannot block a user action.

## 2. Under-block

A page left over from the last visit might satisfy a negative layout check. The test listens for each route change before navigating and checks that the event arrived.

## 3. Level-of-abstraction fit

The fixture controls time at the point where the behavior is observed.

## 4. Signal vs authority compliance

The clock changes when the test observes a decision. The production rules still decide the outcome.

## 4b. Judgment-point check

The test advances time in fixed, bounded steps.

## 5. Interactions

Each test closes the simulated browser window and restores real timers even if closing fails.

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

- **Searched:** The history of tests/unit/console-dom.test.ts and earlier test clocks.
- **Found:** 2026-12-02 console shell tests in #4178 and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** These tests cover rendering and route changes. They use a local clock and observe each navigation directly.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.
