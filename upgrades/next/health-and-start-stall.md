<!-- bump: patch -->

## What Changed

The health check reuses its 24-hour reliability reading for 15 seconds, and server start no longer blocks on the project map, a second ladder read, a full read of the server log, a worktree listing or the metrics prune.

## What to Tell Your User

Echo should answer health checks faster and come back sooner after a restart. You do not need to do anything.
