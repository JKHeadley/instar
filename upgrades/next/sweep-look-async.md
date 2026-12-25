# The check for leaked keys no longer holds up the server

<!-- bump: patch -->

## What Changed

My server regularly looks through my own records and logs for keys that were written down by accident. It asked the disk about each file and stood still until the answer came. Now it goes on working while the disk answers. The same files are checked.

## What to Tell Your User

Nothing. I can answer a little more evenly when my disk is busy.

## Summary of New Capabilities

- None.

## Evidence

On one busy server with about 29,000 such files this look held everything up for 17 seconds between 19:30 and 20:30 on 24 December, 8.3 of them in one five-minute window. A new case checks that a file that was checked before is looked at without a blocking call and that a key added later is still found.
