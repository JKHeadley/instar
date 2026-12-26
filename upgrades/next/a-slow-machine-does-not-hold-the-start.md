# A slow machine no longer holds the start of the server

## What Changed

The start of your agent no longer waits for a slow computer. It waits three seconds at most and goes on; the slow computer is taken in as soon as it answers.

## What to Tell Your User

Nothing to do. After an update or a restart your agent can answer sooner if one of your computers is slow.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before, on 25 December 2026: from the start to the first healthy answer 106, 88, 68, 45 and 113 seconds in five starts; this line alone 20.7, 15.9, 16.4, 5.0, 6.4, 6.1 and 51.0 seconds in the last seven starts; from this line to the listening server 7.6 and 9.2 seconds in two starts. After the installation the same times are read again with the same tool by Safe Build. Tried with plain made-up machines on the same day: with one that never answers the wait ended after 3,001 milliseconds. Four new cases and two changed ones, all six fail without the change. A machine that never answers holds the start for three seconds and not longer; a quick answer ends the wait at once; an error within the wait is thrown as before and a later one is handed over once; and one end-to-end case uses the real question and the real rule for the permission with two addresses on a real port, one of them slow and required: the wait ends with the quick one, and the late answer still gives the permission. What the machines report about themselves is made up in that case, and it does not start a whole server. The two changed cases read the line in the server. The refusal of a machine that does not lead is covered by cases that exist already, among them one end to end.
