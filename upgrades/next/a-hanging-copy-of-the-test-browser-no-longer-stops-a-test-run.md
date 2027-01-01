# A copy of the test browser that hangs no longer stops a whole test run

## What Changed

A copy of the test browser that hangs no longer stops a whole test run.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a Mac, joined with the newest main version, the browser files of the change pass: 48 unit, 44 integration and 8 end-to-end cases, 0 red, 3 skipped. With the new tests on the old setup exactly two cases fail: one on its assertion, the other because the old setup leaves the copy running and gives no answer in time. The files near the change and the fast tests over whole folders run beside the seal; their result stands in the hand-off.
