<!-- bump: patch -->
## What Changed

The check for silent jobs passes over the script job supervisor while configuration holds it off. Before, it raised a warning every day for a job that could only be skipped. If the job is switched on and does not run, for example because of a safety hold, the warning still comes.

## What to Tell Your User

You no longer get a daily warning that the Script Job Supervisor is not running. That job is switched off on purpose for now.

## Summary of New Capabilities

None. A false warning is gone.
