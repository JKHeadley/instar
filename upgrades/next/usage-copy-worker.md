# The hourly copy of the usage record no longer stops the server

## What Changed

Once an hour the server writes a small backup copy of its usage record. It did this on its main thread and answered nothing meanwhile; on a busy machine that took more than four seconds. The copy now runs in a worker with its own read-only connection, as the record's design already asked. The file, what it holds and the hourly rhythm are the same.

## What to Tell Your User

Once an hour I could be silent for a few seconds while I copied my usage record. The copy is now made in the background.

## Summary of New Capabilities

None. An existing backup copy is made in the background.

## Evidence

Observed: two consecutive hourly copies held the server for 4.5 and 4.0 seconds. The same data copied with the old and the new code on a quiet machine: the longest pause of the main thread went from 990 to 4 milliseconds, and both copies held every row and passed SQLite's own check. Tests: the copy begins while the calling thread is held, a failed copy leaves the last good one in place and says so, and no second copy starts beside a running one.
