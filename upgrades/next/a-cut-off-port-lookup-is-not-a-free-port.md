# A port lookup that was cut off does not count as a free port

## What Changed

Setup no longer takes a port when the lookup for it was cut off before it answered.

## What to Tell Your User

A new agent no longer gets a port that is already in use when the machine is busy during setup.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The second try in a full test run on 27 December 2026 at 22:41. By hand: with a lookup that is ended before it answers, the old code gives the port away and the new code does not; a free port, a port in use, a broken and a missing lookup program behave as before.
