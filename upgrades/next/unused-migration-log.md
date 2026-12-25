<!-- bump: patch -->
## What Changed

The unused file `MigrationProvenance` is removed with its tests. No part of the program ever used it. Updates work as before.

## What to Tell Your User

Nothing changes for you. I removed an unused part and its tests.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A search of the whole history of main found no program file that imports `MigrationProvenance`. Only three test files did.
