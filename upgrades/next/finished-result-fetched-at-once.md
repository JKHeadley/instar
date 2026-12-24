<!-- bump: patch -->
# A finished test result is fetched within seconds

## What Changed

When another machine runs a Local Verify test for this one, the finished result is fetched within about 5 seconds. Before, the coordinating machine asked only on its 30 second round. After a failed or unknown answer, and for a run past its time limit, it still waits a full minute.

## What to Tell Your User

If you use a second machine to test your changes, I pick up its finished results within seconds. There is nothing to set.

## Summary of New Capabilities

None. An existing check happens more often while a test is running.

## Evidence

On 24 December 2026 finished results waited 23 seconds on average over 14 runs. Tests show the question every 5 seconds without a read of GitHub, a finished result taken over at once, and the next change started after a passed and after a failed one.
