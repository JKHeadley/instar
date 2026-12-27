# One backup a night goes to another computer of the same agent

## What Changed

An agent that runs on two computers now sends one backup a night from each computer to the other. The receiving computer checks every file before it counts the copy, and keeps the newest three. If one computer is lost, the agent on the other can restore from the copy.

## What to Tell Your User

If your agent runs on two computers, nothing to do. With one computer there is no second copy; GitHub stays the recommended way there.

## Summary of New Capabilities

`GET /backups` has `secondCopy`: when the last copy arrived, why the last one was refused, and which copies are kept here. `POST /backups/copies/MACHINE/SNAPSHOT/open` puts a copy among the own backups, from where the ordinary restore works.

## Evidence

Tried with invented agents: a snapshot was packed, sealed, fetched in pieces, checked, opened and restored, and every file was the same. A changed byte was found and the older copies stayed. The cases use two or three invented agents in temporary folders and the real seal: the whole way there and back; a damaged piece and a changed file; a line that breaks and goes on; the fourth copy; a machine that tests, has no room, has no key or keeps no backups; two offers at once; a sender without room; a store of secret names that refuses; hooks beside job programs at the size limit. On the state before, the new files do not load and two cases of older tests fail.
