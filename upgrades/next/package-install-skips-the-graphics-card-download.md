# The package installation on GitHub skips graphics-card files that nobody uses

## What Changed

The checks of Instar on GitHub no longer download files for graphics cards that nothing uses. Your agent works as before.

## What to Tell Your User

Nothing to do. This concerns only how new versions are checked before you get them.

## Summary of New Capabilities

None. This is a correction.

## Evidence

All six job logs from 22 to 24 December 2026 end with ETIMEDOUT in this download. The package's own installation script, run as Linux x64 with every network call caught, calls nuget.org without the switch and calls nothing with it. The new test case is red on the old workflow and names the six jobs.
