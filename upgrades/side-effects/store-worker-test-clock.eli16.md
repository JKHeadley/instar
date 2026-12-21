# A Recovery Test Sets Its Own Clock

**Change class:** correction — corrects: observed: tests/unit/telegram-origin/store-worker-recovery.test.ts failed four times in full runs from 2026-12-17 to 2026-12-20, in four different cases, and passed when run again; its limits of 1 to 5 real seconds also covered the healthy work of a real worker thread — surface: the clock and the waits of that one test file

## What this is

Every message the agent sends is first written down by a small helper. If that helper gets stuck, it is replaced by itself. One test file checks that this works.

## What went wrong

The test gave the helper only a second or so for each answer. On a busy machine even a healthy helper can need longer. The test then said "stuck" about a helper that was only slow, and a full test run had to try it again.

## What changes

The test now has its own clock for those limits and moves it by hand. Time runs out only when the test wants to see what happens then. For real work it simply waits until the work is done. It checks the same rules as before.

## How to undo it

Revert the change. The agent itself is not touched.

## Seen before

- **Searched:** the history of the test
- **Found:** #3482 gave it more time
- **Differs:** this change takes the limits off real time

## What to decide

No action is needed from the owner.
