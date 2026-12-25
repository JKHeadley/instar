# The server no longer waits minutes at its start for the file sync

## What Changed

After some updates your agent took several minutes until its scheduled jobs ran again. That step now takes well under a second.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In an empty trial store with 5,000 removed files: 50.6 seconds with one call for each file, 0.35 seconds with one call for all. Both ways gave exactly the same result. Tests: 5,000 removed files and one changed file go in one call with exactly the chosen names, also with spaces and line breaks; a file that must stay local is not in it; if git refuses the one call, each file is tried as before; if one file cannot be read, the others are still taken and nothing half finished is saved.
