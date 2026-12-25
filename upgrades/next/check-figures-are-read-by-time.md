# The figures of the background checks are read by time, not through the whole table

## What Changed

The Costs page holds your agent up for a shorter time when it reads the figures of the background checks.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured read-only on one installation on 25 December 2026, middle of three runs, before and after. Kinds of error: 65 to 7 ms for a day, 234 to 32 ms for a week, 616 to 115 ms for thirty days. Durations: 69 to 18, 207 to 171 and 642 to 549 ms. The two other queries take as long as before, so the stop gets shorter and does not go away. Two new cases with a real database in memory. One asks the database how it will run the two queries: by the time index, where without the change it walks through all records. The other compares the answer: durations and kinds of error stay separate for each check, a missing kind is counted as unrecorded, and a record exactly at the edge of the window belongs to it while one just outside does not. This one passes before and after.
