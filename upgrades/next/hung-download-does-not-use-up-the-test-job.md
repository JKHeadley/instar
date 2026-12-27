# A download that hangs no longer uses up the whole test job

## What Changed

Test jobs on GitHub end a download that hangs after a minute and start it again.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Checkout times of 2,035 downloads of the full history on main since 19 December 2026: median 46 seconds, 99 of 100 within 64 seconds, two of 27.5 and 30.9 minutes. Both jobs were cut off at 60 minutes. In a trial git ended a stopped transfer and one of 20 kB a second with the same kind of setting.
