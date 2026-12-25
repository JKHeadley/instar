# A planned retry survives a restart

## What Changed

When a job failed and a new try was planned, a restart of the server forgot the plan, and a daily job could stay undone until the next day. The plan is now kept, with its old time.

## What to Tell Your User

Nothing to do. Jobs of your agent that failed once are tried again even when an update comes in between.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report with one lost retry, sixth of six, planned in two hours, lost after three minutes. How many others were lost is not known, because nothing was written down. The test lets a daily job fail six times, restarts the server before and after the planned time, and checks one more try at the right time. A second restart does not start it again.
