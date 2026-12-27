<!-- bump: patch -->
## What Changed

A second lane that has its tests run on borrowed machines (`secondLaneOutside`) can now also have the tests that need a Mac run on another Mac. The new setting `secondLaneOutsideMac` holds the absolute path of the program that does it. It works only together with `secondLaneOutside` and is off until it is set.

## What to Tell Your User

Nothing. This concerns only machines that test changes to Instar.

## Summary of New Capabilities

`monitoring.localVerify.routineMainDispatch.secondLaneOutsideMac`: the absolute path of a program that has the test files that need a Mac run on another Mac. It is read live.

## Evidence

- The change: 2,976 of 2,976 cases pass in 87 files, 0 skipped.
- The change: 1,518 of 1,518 cases pass in 83 files, 0 skipped.
- The change: 1,269 of 1,269 cases pass in 23 files, 0 skipped.
- Damaged on purpose (the other Mac is believed without checks): 528 of 535 cases pass, exactly 7 fail.
