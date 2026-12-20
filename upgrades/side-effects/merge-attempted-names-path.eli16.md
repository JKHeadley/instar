# The Merge Log Now Says Which Route Merged Each Change

**Change class:** capability — ladder: not applicable: no config flag, the merger's merge-attempted audit line also records the path, floor, check rollup and any hand-off proof

## What this is

Changes reach main in two ways. The merger checks the open changes every few minutes, and Local Verify can also hand it a change that has just passed its tests. The merger writes a log line each time it tries to merge, but the line did not say which of the two routes it came from.

On 19 Dec, change #4809 merged while Local Verify was holding it back. Finding out how took reading the code and noticing that no hand-off had happened, because the log line itself did not say.

## What changes

- The merge attempt line now records the route (the regular check or a hand-off), the merge floor, the change's overall check result, and the details of a hand-off when there is one.
- Nothing about when or whether a change merges is different.

## How to undo it

Revert the change.

## Seen before

- **Searched:** everything that reads this log line.
- **Found:** one test counts the lines; nothing reads their contents.
- **Differs:** the line now names its route.
