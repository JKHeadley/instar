# A helper program counts as idle only from the moment it was first seen idle

## What Changed

With a limit of 30 minutes a helper is busy or unknown at minute 0 and idle at minutes 31, 60 and 61. It is picked at minute 61 and not before. A helper that is idle from the start is picked at the first look after the limit, as before.

## What to Tell Your User

A helper program that was in use until a moment ago is no longer taken for one that has been idle for a long time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The server can end large helper programs that nobody has used for a while. For each one it kept how long it had been idle and when it was last looked at. When a helper was busy, or its state unknown, at one look and idle at the next, the whole time between the two looks was counted as idle. With a limit of half an hour a helper could be picked at its very first idle look, although it had been in use shortly before. One case, once for a busy and once for an unknown first look, finds the helper picked only after the full limit. On the release this change is built on, joined with the main line of that evening, 79 test files ran on Linux: 1125 cases, none failed. Three of these files need a Mac to run in full; they ran there too, 40 cases, none failed. The changed test file and its neighbours, 4 files with 1148 cases, passed on Linux in a run before that. Without the change exactly the two new cases fail and the other 9 of the file pass. Types of the whole program are green. The helpers, the clock and the act of ending are stand-ins; no real program is ended.
