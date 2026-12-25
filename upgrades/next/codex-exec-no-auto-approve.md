# A sandboxed Codex job stays in its sandbox

## What Changed

Codex 0.180.0 approves requests to leave the sandbox by itself in background runs. Instar now starts its Codex jobs with the approval policy set to never, so such a request is refused, as it was with the older Codex.

## What to Tell Your User

Background jobs that run on Codex keep to their own work folder, also after Codex updates itself to 0.180.0 or newer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 25 December 2026 with the launch options that Instar uses: with Codex 0.180.0 a job made a file outside its sandbox in 3 of 3 runs, with 0.177.3 in 0 of 3, and with 0.180.0 and the new setting in 0 of 2. The tests check the setting in the launch line of a job.
