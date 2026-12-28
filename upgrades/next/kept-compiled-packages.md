<!-- bump: patch -->
## What Changed

`monitoring.localVerify.laneShards.keepCode: true` lets the test runs of this machine keep the compiled form of installed packages in one store beside the runs (`NODE_COMPILE_CACHE`). It is off by default. A store over one gigabyte is thrown away and starts empty.

## What to Tell Your User

Nothing. This concerns only machines that test changes to Instar.

## Summary of New Capabilities

With `monitoring.localVerify.laneShards.keepCode` set to `true`, test runs on this machine reuse compiled packages. Off by default.

## Evidence

- The change: 4,316 of 4,316 cases pass in 180 files, 0 skipped.
- The change: 689 of 689 cases pass in 19 files, 0 skipped.
- Damaged on purpose (each run keeps a folder of its own instead of the shared store): 0 of 1 cases pass, exactly 1 fail.
