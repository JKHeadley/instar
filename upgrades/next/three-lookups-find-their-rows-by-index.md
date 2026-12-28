# Three lookups of the agent server find their rows by an index

## What Changed

Three lookups of the agent server, the log file of a Codex session and the tidying of the usage ledger and of the maturation records, use an index instead of reading the whole table.

## What to Tell Your User

Your agent answers more evenly while Codex sessions are running, because three lookups that could hold it up for seconds are now quick.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The record of slow calls of the agent server from 27 December 2026, 20:29, to 28 December, 02:57: 136 waits of a quarter of a second or more in the first lookup, 102 seconds, 40 of them over one second; five waits with 9.6 seconds in the tidying of the usage ledger and 33 with 21.9 seconds in that of the maturation records. The same answers in 136 of 136 comparisons. Three cases fail without the change.
