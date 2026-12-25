# A finished job no longer blocks its next runs

## What Changed

A scheduled job could stand still for hours because its last run was still noted as running although it was long over. Such an entry is now found within about five minutes, and the job runs again.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two jobs on 22 December 2026: 247 and 253 skipped runs in about 19 hours. A test puts three jobs that are noted as running before an empty queue: one is gone, one runs, one cannot be determined. After the check only the first is freed, and its next run starts. On a standby machine nothing is looked at.
