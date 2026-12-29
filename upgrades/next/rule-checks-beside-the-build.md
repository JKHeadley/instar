<!-- bump: patch -->
## What Changed

A full test run starts its rule checks beside the build instead of behind it. If the list of build steps or checks is not the reviewed one, the order is the old one.

## What to Tell Your User

Nothing. Only the order of steps inside a full test run changed.

## Summary of New Capabilities

None; a full run of the test line ends sooner.

## Evidence

- The change: 2,399 of 2,399 cases pass in 47 files, 0 skipped.
- The change: 374 of 374 cases pass in 7 files, 0 skipped.
- The change: 6,510 of 6,537 cases pass in 250 files, 27 skipped.
- The change: 856 of 859 cases pass in 26 files, 3 skipped.
- The change: 310 of 312 cases pass in 3 files, 2 skipped.
- Damaged on purpose (the old order: every check behind the build): 283 of 288 cases pass, exactly 5 fail.
