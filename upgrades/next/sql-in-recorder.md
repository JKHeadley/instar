# The record of slow calls also shows database calls

## What Changed

The server keeps a record of calls that make it stand still, with the name of the place that made them. It covered files and started programs, but not databases, although these answer in the same thread. Now it covers them too. The record names the kind of call, how long it took and who made it. It never holds the query, a value or the name of the database.

## What to Tell Your User

When I stand still for a moment, I can now see more often whether one of my databases was the reason.

## Summary of New Capabilities

The record of slow calls in `logs/sync-calls.jsonl` has seven new kinds: `sqlRun`, `sqlGet`, `sqlAll`, `sqlPrepare`, `sqlExec`, `sqlPragma` and `sqlClose`.

## Evidence

In one evening, 54 freezes added up to 103 seconds, and only 18 of them lay in a recorded call. In half of the looks during a freeze the main thread was stuck inside the system. Measured in memory over 300,000 calls, recording adds 0.1 to 0.2 microseconds to a database call and 1.3 ms to the start. Whether databases are the cause is not known yet; this change makes most of their calls visible. Opening a database and reading it row by row (`iterate`) are still not covered, so an empty record does not prove that no database was involved.
