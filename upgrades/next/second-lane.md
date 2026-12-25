<!-- bump: patch -->
## What Changed

`monitoring.localVerify.routineMainDispatch.secondLaneMachineId` lets a second machine test one independent change beside the preferred peer. Its green lands only between two runs of the preferred peer. Off without the setting.

## What to Tell Your User

Nothing changes unless you switch it on. If you run tests on more than one computer, a second one can now help while changes wait in line, and it never costs the first one a finished test.

## Summary of New Capabilities

With the setting on, a second machine can test one independent change beside the first while changes queue. It is off by default.

## Evidence

Measured on 307 landed changes since 20 December 2026: 55 percent of neighbouring changes are independent by the rule, and with six waiting and a free choice a fitting one exists in 78 percent of the cases. The seven landings of this kind so far took 24 to 38 seconds from offer to landing six times and 130 once; the preferred machine waits that long for each. The gain in changes a day is not measured.
