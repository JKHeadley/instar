<!-- bump: patch -->
## What Changed
Two tests no longer write fixed files in the real home folder, where a second test run on the same machine would share them. Each now uses a private home folder for the whole file. This is test-only.

## What to Tell Your User
Nothing visible. Tests no longer leave files in the home folder of the machine they run on.

## Summary of New Capabilities
None.

## Evidence
The two changed unit and integration files pass under a local stand-in run, and the real home's drop folder was left untouched by it. A full audit of shared ports, sockets and paths is in the handoff for this change.
