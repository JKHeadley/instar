# The watcher for lost connections no longer holds up the server

## What Changed

Every fifteen seconds the watcher for lost connections read the screen of every open session, one after the other, and the server stood still for each of them. It now reads them without blocking, as the two watchers beside it already do. What counts as a lost connection, the attempts to repair it and the messages are the same.

## What to Tell Your User

I answer a little more evenly when many of my sessions are open.

## Summary of New Capabilities

None. The same watcher no longer holds up the rest.

## Evidence

On 24 December 2026 one machine read a session's screen 1,450 times in five minutes with the blocking call, 8.5 seconds in which the server did nothing else. About 800 of them fit this watcher: about 40 sessions, 20 rounds.
