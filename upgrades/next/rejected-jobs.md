<!-- bump: patch -->
## What Changed

The jobs list now reports rejected entries from the last load of jobs.json separately from scheduled jobs.

## What to Tell Your User

If a scheduled job seems to have disappeared, ask me to check why. I can now point to the rejected entry and tell you whether its required file paths were the problem. Other valid jobs keep running.

## Summary of New Capabilities

Read rejectedJobs on GET /jobs or pool.rejectedJobsByMachine with scope=pool. An empty array means no invalid entries in the loaded JSON list. A missing or null value means the result is unavailable.
