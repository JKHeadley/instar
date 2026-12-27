# A run of main on another machine goes on when the leading server restarts

## What Changed

A restart of the leading server no longer cancels a run of main on another machine; its result is taken in afterwards.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The saved log holds 18 runs of main on another machine and nine runs of a change that were kept over a restart. The new checks run the real service with a made-up second machine, clock and restart: the run of main goes on, nothing is cancelled, its result counts once and empties the saved list of landings that were not tested together; a second restart after the result starts no other run. This is checked with main unmoved and with main moved on meanwhile. A run of main and a run of a change are never taken for each other. If main moved on during the run, the result counts for the commit it ran on, as without a restart. Two values that are held only in memory are unknown after a restart; then less is counted as checked, never more.
