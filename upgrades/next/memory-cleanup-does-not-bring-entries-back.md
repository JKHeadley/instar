# Cleaning up the memory no longer brings the removed entries back

## What Changed

When your agent cleans up its memory, a removed duplicate stays removed.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One counted case on 25 December 2026: an entry came back 53 seconds after it had been removed. A renamed copy in the transcript of the cleanup job makes no entry, at the first attempt and at a second attempt after a restart; the summary is kept. Both cases fail on the code of today. A third case with a job of a similar name still writes its entry; it passes before and after.
