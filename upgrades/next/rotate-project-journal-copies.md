# A long project journal stays readable on another computer

## What Changed

Computers receiving project history now divide a growing copy into smaller files and resume at the last confirmed row after a restart.

## What to Tell Your User

Update every computer that receives project history. The agent handles a copy that is already too large to read.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The reproduction writes 1,081 numbered rows to a disposable copy totalling more than 64 MiB. It checks every sequence number and both ends of the history. A separate case starts with a single older file above 8 MiB. It checks that one archive and the new current file contain rows 1 through 138 exactly once.
