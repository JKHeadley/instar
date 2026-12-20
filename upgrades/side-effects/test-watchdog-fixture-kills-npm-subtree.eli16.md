# A Watchdog Test Stops Every Program It Started

**Change class:** capability — ladder: not applicable: no config flag, the watchdog progress e2e gives its npm fixture's burner its own stop on owner loss and a pid record, and checks no fixture process outlives the file

## What this is

One end-to-end test checks that the watchdog spares a real test run that is still working. To make one, it starts npm, which starts a small program that keeps the processor busy for two and a half minutes. At the end, the test stopped npm but not that busy program, which kept running on its own for up to two and a half minutes after the test finished. On the M5 this showed up as a leftover after a run, and the test line counts such leftovers against a run.

## What changes

The busy program now refuses to start if the program that started it is already gone, and stops by itself when that program goes away later. It also writes down its own process number. At the end, the test stops npm, everything npm started, and that recorded program. It finishes every clean-up step before reporting problems, and fails if anything is still running five seconds later. Two new checks show the busy program stopping by itself when its starter exits first, and refusing to start when it is already alone. What the test checks about the watchdog is the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the same test file.
- **Found:** it already lists the programs npm started, to show them to the watchdog.
- **Differs:** the end of the test now uses that list to stop them.

## What to decide

No action is needed from the owner.
