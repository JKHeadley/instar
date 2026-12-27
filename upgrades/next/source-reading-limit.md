<!-- bump: patch -->
## What Changed

The standards audit, the class-closure check and the standards coverage report read up to 256 MiB of source instead of 64, and print one warning when they stop before the end.

## What to Tell Your User

Nothing. This concerns the checks that developers of Instar run.

## Summary of New Capabilities

None.

## Evidence

Measured on 26 December 2026 on commit de8f365b: 62.65 MiB of TypeScript in src/; a week before, on 4c59dd98, 60.95 MiB. The new test on the old readers: 17 of 18 cases pass, the one new case fails.
