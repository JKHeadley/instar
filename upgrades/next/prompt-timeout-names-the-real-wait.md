# A prompt that runs out of time names the time that really applied

## What Changed

When a prompt does not complete in time, the error names the limit that applied to this prompt. Before, it always named the general setting.

## What to Tell Your User

Nothing to do. If a prompt runs out of time, the error in the log now shows the limit that was really used.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After an installation, read the next such error in the server log and compare its number with the limit of the caller. One new case runs the real function with a general limit of 30 seconds and an own limit of a tenth of a second. The error must say 0.1s. Without the change it says 30s and the case fails; the other eight cases of the file pass on both versions.
