# A full disk is told at the start, when it gets worse, and at the end, not again and again

## What Changed

When a disk runs low, your agent tells you when it begins, once when it is serious, once when the disk is full, and once when it has been over for a day. It goes on cleaning in between without a notice.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two small fields more in the state file of each machine. No new reading of the disk. The cases drive the disk watcher through days of quarter-hour rounds with an invented disk. One shortage brings four notices: start, serious, full, end. Up and down around the limit for days stays one shortage. Full again after days with more room is told again; a change every twelve hours is not. A forecast alone cleans and is never told. A full disk is told although an earlier notice could not be sent, although the cleaning cannot start, and after a restart in the middle; after that nothing is told twice. A notice that waited while the disk got better is sent with the new figures, or not at all when nothing new is left to tell. At a quarter free the sentence about refused uploads is gone, and below five percent it stands.
