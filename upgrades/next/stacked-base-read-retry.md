<!-- bump: patch -->

## What Changed

When a pull request was tested on top of an earlier one that has since landed, a single failed read of main from GitHub at merge time made the verifier throw away the passing result and run the whole test suite again. Now, if main has not actually moved, the passing result is kept and the hand-off is tried once more the next time GitHub answers normally for that pull request. The retry redoes the full check against live main before merging. If main did move, or the one retry was already used, a fresh test run is requested as before.

## What to Tell Your User

Stacked changes no longer lose a passing test run because GitHub failed to answer once. Nothing for you to do.

## Summary of New Capabilities

A stacked merge hand-off that fails only on a read of main gets one retry instead of a full new verification.

## Evidence

New unit tests in the hand-off read retry suite (not yet run: the test runner was unavailable when this was staged) cover a read failure on an unmoved main (kept, re-proved and merged on the next successful status check), a moved main (fresh verification, no retry) and a second failure on the same head (no second retry).
