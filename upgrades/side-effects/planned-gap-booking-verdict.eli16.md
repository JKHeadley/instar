# Know Whether a Window Will Be Honored

**Version / slug:** planned-gap-booking-verdict
**Date:** 2026-12-19
**Change class:** correction — corrects: observed: on 2026-12-19 the helper reported PG-studio-cov4794-0855 as binding while the dispatcher ignored it for spacing — surface: scripts/local-verify-book-gap.mjs book

## What this is

The booking command now tells operators when a saved maintenance window will be ignored and gives the reason.

## What changes

The command checks the schedule after saving. If the window starts too soon after another one, the command reports that and exits with a failure.

## Why it matters

Operators can tell whether a machine can still take work during the window.

## How to undo it

Revert the command and use the list to check each booking.

## Seen before

- **Searched:** The booking command, the planned gap store and the dispatch tests.
- **Found:** 2026-12-12 change #4616 introduced the spacing check in the dispatcher.
- **Differs:** The command now checks the result across all bookings after the write.
