# A refusal of the older sign-in is written down, not alarmed, while signed reads work

## What Changed

The agent no longer raises an alert when another of its computers refuses only the older sign-in while signed reads work. It writes that to its log.

## What to Tell Your User

Your agent no longer repeats the same notice about one of your other computers after each restart when it can still read that computer. If it really cannot read that computer, it still tells you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted in the server log of 27 December 2026: 13 alerts of the milder form, 4 of the full one. The adapted cases fail without the repair.
