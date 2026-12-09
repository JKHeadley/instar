<!-- bump: patch -->

## What Changed

Three timed checks stop holding the server: the 10-minute orphaned-work scan lists worktrees with an awaited git read, the CI failure poller calls GitHub without blocking, and the 30-second job-supervision census skips runs it has already settled.

## What to Tell Your User

Echo should stall less often while its background checks run. You do not need to do anything.
