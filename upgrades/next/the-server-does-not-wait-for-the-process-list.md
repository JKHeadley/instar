# The server no longer stands still while it waits for the process list

## What Changed

The two regular checks of running sessions read the list of programs without blocking the server.

## What to Tell Your User

Your agent answers more smoothly on a busy computer. Before, it could pause for a few seconds while it looked after its running sessions.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted in the record of blocking calls of 27 December 2026, 13:23 to 18:40: 48 calls of 250 ms or more, 36.6 seconds. Four cases fail without the repair.
