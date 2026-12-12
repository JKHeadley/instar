<!-- bump: patch -->
## What Changed
When another of the agent's machines sends its journal records, the server appends them to its copy, makes them durable, and then saves a small bookkeeping file about that machine. That save was synchronous, so on a busy disk the whole server waited on it: on 12 December it held the server for 4.5 seconds during a test run. The server now writes that bookkeeping file in the background, in the same format and the same safe way (a temporary file, then a rename). Writes for one machine never overlap, the newest one always lands last, and a planned stop waits up to three seconds for any write still in flight.

## Why
A server that pauses for seconds misses health checks and replies late. The pause was measured twice tonight on the same write.

## What Stays the Same
The journal records themselves are still written and made durable before anything is acknowledged. The bookkeeping file's name, location and contents are unchanged. While the server runs it uses its in-memory copy, as before. Only the server's own long-lived copy writes in the background; every other use keeps the synchronous write.

## What to Tell Your User
Nothing needs telling. This removes a background pause in the server; nothing changes in what the user sees.
