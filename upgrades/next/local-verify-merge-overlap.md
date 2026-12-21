## What Changed

Local Verify records when another check starts while a merge is underway, so operators can investigate repeated work.

## What to Tell Your User

Local Verify records when another check starts while a merge is underway, so operators can investigate repeated work.

## Summary of New Capabilities

The coordinator records a merge attempt and its result. For the first 45 seconds it also records ordinary local starts and peer reservations that could overlap that merge. A verified main revision takes precedence over pull request metadata. Missing or conflicting metadata stays visible for later investigation.

## Evidence

The checks cover both merge paths, local starts, peer reservations, lease changes, the 45-second boundary and failures while writing the log. A peer reservation alone does not establish that a test ran.
