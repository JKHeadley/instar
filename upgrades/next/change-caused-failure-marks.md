<!-- bump: patch -->

## What Changed

Local Verify can now remember, on every machine and across verifier updates, that an exact version of a pull request failed its full run because of its own change, and refuse to run that version again (`change-caused-failure`). The memory is one fixed comment on the pull request, written by the agent's own GitHub account through `POST /local-verify/failure-marks`, and only on pull requests the agent's own publisher opened. New code is never blocked. It ships off (`monitoring.localVerify.changeCausedMarks`).

## What to Tell Your User

Nothing changes for you. When it is switched on, a change that failed because of its own code is not tested again until new code is pushed, which frees test time for other changes.

## Summary of New Capabilities

- `POST /local-verify/failure-marks` writes a change-caused failure mark for an exact head (lease holder only).
- Local Verify refuses a marked head at admission, restore, the operator's front and release, local start and peer hand-off.

## Evidence

On 20 December 2026, after a verifier install, #4834 and #4849 each ran a full run again on the same head and failed on their recorded cause. The installed line had forgotten both failures because its record index keeps only the running verifier's records.
