# A chat is saved in the browser also when a message overtakes its first read

## What Changed

A chat you have read is also kept for offline reading when a message arrived just as you opened it.

## What to Tell Your User

A chat you have read in the dashboard is now also there offline when a message arrived just as you opened it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A full test run on 27 December 2026 was red: the saved copy of a chat was missing after 10 seconds. In 240 repeats on main it was missing five times, on two Macs and on Linux, each time with the message on the screen and the saved list empty. A new test case forces this order; it fails without the change and passes with it.
