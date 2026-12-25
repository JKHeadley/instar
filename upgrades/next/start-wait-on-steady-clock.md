# A clock set back does not hold the first replies after a start

## What Changed

After a server start, the first Telegram messages are no longer held when the computer sets its clock back during the short start wait.

## What to Tell Your User

Nothing to do. The first replies after a restart come on time, also when the computer has just corrected its clock.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The clock step was read from the time log of the machine: 64 ms back at 13:26:11.51, inside the failing case. The refusal was reproduced with the real permission class: granted without a step, refused as not ready with 64 ms back. The failing test was run with a clock step of half a second on purpose: it fails on the old code with word for word the message of the lost run, and passes with this change.

Live test: none, and the reason is this. It would mean setting back the clock of a shared machine during a real server start. Instead the failing test drives the real start and the real reply route; only Telegram itself is replaced.
