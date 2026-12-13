<!-- bump: patch -->

## What Changed

Local Verify can wait briefly for a nominated ready group before starting a routine main check on the coordinator. The setting is off by default and can be switched off while the server runs.

## What to Tell Your User

The coordinator can give a screened group a short opportunity to use its test lane while main is healthy. Required main checks still take their usual turns.

## Evidence

Dispatch tests cover a group admitted during grace, the late group cutoff, head movement and health bypasses.
