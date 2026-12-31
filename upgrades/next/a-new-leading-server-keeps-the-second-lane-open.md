# A new leading server keeps the second test lane open

## What Changed

When another computer takes over the test line, the second test lane stays open unless a check of the main version has failed.

## What to Tell Your User

Nothing changes for you. Updates that are ready no longer wait for the second test lane only because another of the computers took over the test line.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change the case with the new leader fails on its assertion: the lane takes no change. With it the lane takes the change and hands it outside. The two cases with a red check are closed with and without the change.
