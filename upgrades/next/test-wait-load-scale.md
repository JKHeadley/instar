<!-- bump: patch -->

## What Changed

Test-only change. The shared test helper that waits for a condition gave up after a fixed 5 seconds, so on a busy machine a condition that would have come true a little later failed the test, and one such red cost a whole full test run. Its wait now stretches by one setting, INSTAR_TEST_LOAD_SCALE (default 3), for both the default and any wait length a test passes. The stretched wait stays below the test runner's own time limit, so a wait that truly fails still says so in its own words, and it is never shorter than the test asked for.

## What to Tell Your User

Nothing changes for users. This makes the project's own test runs fail less often for no real reason.

## Summary of New Capabilities

None for agents or users. Test authors get one setting that stretches every shared test wait.

## Evidence

New unit tests in tests/unit/test-load-scale.test.ts cover the multiplier, the default, bad values, the cap below the test timeout, the never-shorter rule, a condition that comes true at 6 seconds passing under the default, and the default and an explicit wait each failing just after their stretched deadline.
