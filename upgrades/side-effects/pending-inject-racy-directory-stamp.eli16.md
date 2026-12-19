# A Folder Time Too Recent to Trust Is Not Trusted

**Change class:** capability — ladder: not applicable: no config flag, the change only makes the existing per-file check run when a directory time is too recent to prove nothing changed

## What this is

The server keeps a small file for each recent message delivery. To save work, it skips rereading those files when the folder's times show nothing changed. On Linux those times only advance about every 4 milliseconds, so a change made in the same instant could look like no change, and the file was never reread.

## What changes

If the folder's time is less than 2 seconds old, the server checks each file's own status instead of trusting the folder. Older folder times keep the fast path.

## Why it matters

Two tests failed on the Linux test machine for this reason, and the same miss could leave a delivery record out of date on a real Linux server.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier reviews of the delivery-record store.
- **Found:** 2026-06-05 (pending-inject-durability, #887) and 2026-12-04 (limit-pending-inject-file-reads, #4238).
- **Differs:** Those built the store and its fast path. This one closes the fast path's same-instant gap.

## What to decide

No action is needed from the owner.
