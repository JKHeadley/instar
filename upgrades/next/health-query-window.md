<!-- bump: patch -->
## What Changed

The server's health check counts how often its AI helpers failed in the last 24 hours. To do that, the database walked through every row ever recorded, every 15 seconds, while everything else in the server waited. It now reads only the rows of the last 24 hours. The answer is the same.

## What to Tell Your User

If I have been running for a long time, I should stand still less often. There is nothing to set.

## Summary of New Capabilities

None. An existing count reads less.

## Evidence

On a database with 1.15 million rows, 49,384 of them from the last 24 hours, the count touched 1,384 pages instead of 12,241 and took 10 instead of 66 milliseconds (median of 15 runs each, file already in memory). Both gave the same rows. A test pins that only the window is read.
