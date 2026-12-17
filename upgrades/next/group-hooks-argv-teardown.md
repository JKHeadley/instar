<!-- bump: patch -->
## What Changed

Two session hook tests failed while removing temporary log folders. The test harness now waits for the hook to exit, the completion pipe to close and the hook's output to drain before reading results. Cleanup waits up to 30 seconds for the writers to close the pipe. If that times out, the test fails and keeps the folder. This changes only the tests.

## What to Tell Your User

Nothing. This is internal test reliability.

## Summary of New Capabilities

None.

## Evidence

Both failures were ENOTEMPTY while removing a temporary log folder; neither log names a process that was still writing, so a late writer is the suspected cause, not a proven one. The changed test passed its Mini focused screen on main 1af84d0e: 30 hook cases plus 10 companion checks, 0 failed, including the two cases that had failed.
