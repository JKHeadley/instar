<!-- bump: patch -->
## What Changed

`monitoring.localVerify.routineMainDispatch.secondLaneOutsidePeer` (absent by default, the machine id of a configured peer) lets that peer lead a second test run outside while this machine tests a change, as long as the preferred peer rests and `secondLaneOutside` names a program. The peer is offered only the change asked for with `stackOnPr` on the change being tested here. That second change can land only behind the first one.

## What to Tell Your User

Nothing. This concerns only machines that test and land changes to Instar, and it is off by default.

## Summary of New Capabilities

`monitoring.localVerify.routineMainDispatch.secondLaneOutsidePeer`: a second machine leads one more test run on rented computers beside the run of the first machine. Off by default.

## Evidence

- The change: 19 of 19 cases pass in 1 files, 0 skipped.
- The change: 19 of 19 cases pass in 1 files, 0 skipped.
- The change: 19 of 19 cases pass in 1 files, 0 skipped.
- The change: 9,184 of 9,189 cases pass in 302 files, 5 skipped.
- The change: 19,531 of 19,535 cases pass in 135 files, 4 skipped.
- The change: 692 of 692 cases pass in 5 files, 0 skipped.
- Damaged on purpose (the new cases on the old program): 7 of 19 cases pass, exactly 12 fail.
