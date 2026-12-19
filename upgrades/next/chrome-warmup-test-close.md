<!-- bump: patch -->
## What Changed

A browser test no longer leaves a headless Chrome running when its launch times out. The relogin browser's plain warm-up test now closes its browser in a finally block, as every other Chrome test in that file already does. A new unit test proves that close() after a timed-out launch stops the Chrome process it started. Test files only; no product behavior, time limit or browser coverage changed.

## What to Tell Your User

Nothing. This is an internal test cleanup.

## Summary of New Capabilities

None.
