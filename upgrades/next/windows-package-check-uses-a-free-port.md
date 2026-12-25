# The Windows package check on GitHub uses a free port and accepts a late first answer

## What Changed

One of the checks of Instar on GitHub, the one for the Windows helper, no longer fails by chance as it did four times in four days. Your agent works as before.

## What to Tell Your User

Nothing to do. This concerns only how new versions are checked before you get them.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The logs of all four failed jobs from 21 to 24 December 2026 were read. The real script was run with a stand-in for PowerShell: after a missing and a late answer it asks a third time and passes, and it stops after five. The likely cause, a reserved port, has not been shown on a Windows machine.
