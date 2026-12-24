# A process that is already ending is not a surviving worker

## What Changed

After a failed test file is run again by itself, a program that is only just ending no longer counts as left behind, so the result is kept.

## What to Tell Your User

Nothing to do. This is part of how changes to Instar are tested.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on a Mac on 24 December 2026, both readings on the same 800 listings: 18 wrong sightings before, 0 after. The new case of the unit test is red on the old code.
