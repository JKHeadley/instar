# A Test Survives a File Deleted While It Copies

**Change class:** correction — corrects: observed: one full run failed because a file was deleted while the graph live fixture copied the built program — surface: the fixture retries its copy and names the file when a built file disappears after it was listed

## What this is

One test copies the whole built program before it starts a real server from that copy. Other tests run at the same time, and some put small helper programs in the same folder and delete them again.

If one was deleted at the wrong moment, the copy stopped with "file not found" and did not say which file. That happened once on 20 December and cost a full run.

## What changes

If a file disappears during the copy, it starts again, a limited number of times, and writes down which file it was.

## What stays the same

The copy is checked as strictly as before. A folder or module the test needs and cannot find still fails it. The agent itself does not change.

## What we do not know

Which file disappeared on 20 December.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of conversation-graph-frozen-dist.mjs and the recorded full runs since 2026-12-01
- **Found:** 2026-11-10, temporary native helpers were left out of the copy; 2026-11-29, a build that changes during the copy is retried
- **Differs:** the first removed the names only after each file had been read, and the second did not cover a file that is gone, so a deletion after the listing still stopped the fixture

## What to decide

No action is needed from the owner.
