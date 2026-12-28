<!-- bump: patch -->
## What Changed

`monitoring.localVerify.routineMainDispatch.secondLaneOutside` now also counts while `reserveOrdinaryForPreferredPeer` is `false`, that is while the preferred peer rests. There is no second lane then: each change the coordinator tests itself, whose files need no Mac, has its tests run by that program, once. Without the reservation the coordinator tests one change at a time, as before. Its green lands like any. After a red or no answer the coordinator tests the change in full. With the reservation on, and without the setting, everything works as before.

## What to Tell Your User

Nothing. It is off until both settings are chosen, and it concerns only machines that test and land changes to Instar.

## Summary of New Capabilities

While the fast test machine is away, a borrowed machine can run the tests of each change.

## Evidence

- The change: 4,166 of 4,166 cases pass in 150 files, 0 skipped.
- The change: 671 of 671 cases pass in 16 files, 0 skipped.
- Damaged on purpose (the new cases on the old program): 513 of 515 cases pass, exactly 2 fail (our Linux machine, result rentalone4R).
