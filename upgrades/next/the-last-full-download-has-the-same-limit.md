# The last job that downloads the whole history also gives up on a download that hangs

## What Changed

The standards check on GitHub ends a download that hangs after a minute and starts it again.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One of the last 600 runs since 24 December 2026: run 52059081444, the download took 14 minutes 58 seconds and the job was cut off at 15 minutes.
