# One look decides which safety checks a command needs, instead of starting all of them each time

## What Changed

Agents start a safety check before a command only when that check can be concerned, instead of starting all of them each time.

## What to Tell Your User

Nothing to do. Every safety check still works as before; your agent only stops starting the ones a command cannot concern, so commands begin sooner. Sessions that are already running change over when they start again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on one machine on 26 December 2026. 63,692 different real tool calls given to the old and the new way: no check missed, no answer different, and 86 percent of the starts of the eleven checks fell away. On twenty harmless commands the processor time for these checks fell from 0.262 to 0.028 seconds each.
