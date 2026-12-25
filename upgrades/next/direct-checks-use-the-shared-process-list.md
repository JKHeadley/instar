# The direct checks of a session use the process list that was just read

## What Changed

The server asks the operating system for the list of all running programs in two ways: once in the background, shared by several checks, and once directly, where it stands still until the list is there. Both ask for the same list, but the direct way did not know about the list the background way had just read. It now takes that list when it is less than two seconds old, the age it already accepts for its own.

## What to Tell Your User

Nothing changes in how you use me. I stand still a little less often when many sessions are open.

## Summary of New Capabilities

None. This is a correction of an existing memory.

## Evidence

On 24 December 2026, from 09:00 to 16:49 PT, one agent's server with about 25 sessions waited 15 times for a quarter of a second or longer for this list: 12.3 seconds in all, 4.3 seconds the longest.
