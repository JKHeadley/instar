# The watchdog sees that a program is at work through its children

## What Changed

A program in the background could be stopped as stuck although a part of it was working. This happened when another part had just finished. It now counts as working.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two interruptions in the report of 23 December 2026, after about 200 seconds each. Their exact cause is not proven. A test lets one of two busy helpers finish between two looks. While the other one works, neither the program nor the step above it is questioned. If the other one stands still, or after six hours, or for an idle neighbour, the watchdog asks as before.
