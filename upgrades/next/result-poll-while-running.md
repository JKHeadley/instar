<!-- bump: patch -->
## What Changed

When another machine runs a Local Verify test for this one, the finished result is fetched sooner. The coordinating machine used to ask at most once a minute. It now asks on its next 30 second round as long as the last answer was "still running". After a failed or unknown answer, and for a run past its time limit, it still waits a full minute.

## What to Tell Your User

If you use a second machine to test your changes, I pick up its finished results a little sooner. There is nothing to set.

## Summary of New Capabilities

None. An existing check happens more often while a test is running.
