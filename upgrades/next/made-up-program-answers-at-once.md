# A made-up program in one test answers at once instead of after 70 seconds

## What Changed

Test files only. Nothing in the program changes.

## What to Tell Your User

Nothing. Only our own test changed.

## Summary of New Capabilities

None. Only one of our own tests changed.

## Evidence

On the small Mac the file took 71.4 to 72.0 seconds in four runs before, 70.2 of them in one case. With the change it takes 1.5 seconds, and its slowest case half a second. All seven cases pass. With the repair that this test guards taken out again, its three cases still fail, one for each program. So the test notices the same fault as before.
