# A Test No Longer Waits Five Real Seconds

**Change class:** correction — corrects: observed: the presence watcher's recheck of a dead session waits five real seconds in tests although every tier mark beside it follows the test multiplier — surface: the recheck follows the same multiplier, and stays exactly five seconds when none is set

## What this is

The agent watches whether a working session is still running. If a session looks stopped, it waits five seconds and looks again before it acts, because a session can look stopped for a moment.

## What went wrong

The tests run this watcher about a hundred times faster than in real use. This one wait was left out, so the tests sat through the full five seconds each time.

## What changes

In tests the wait is now shortened like the others. In real use it stays exactly five seconds, and a new test checks that.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of PresenceProxy.ts and of its end-to-end tests, and every place that sets `__dev_timerMultiplier`
- **Found:** 2026-12-11, #4603, which moved the three tests that wait out this recheck to a file of their own and said the recheck does not follow the multiplier
- **Differs:** that change moved the wait to another part of the run; this one removes it from the tests

## What to decide

No action is needed from the owner.
