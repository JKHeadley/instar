<!-- bump: patch -->

## What Changed

The credential sweep now gives the server a turn every 20 ms of work instead of running a whole pass without pausing, and reads a transcript's project folder once instead of on every pass.

## What to Tell Your User

Echo should stop going unresponsive for several seconds at a time while it hides secrets in its own logs. You do not need to do anything.
