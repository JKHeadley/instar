<!-- bump: patch -->

## What Changed

The worktree cleanup that runs inside the server used to write its small progress files with blocking disk calls, including a forced flush to disk. On a busy disk one such flush could hold the whole server still for seconds. Those writes now run in the background with the same order and the same durability, and a second cleanup can no longer start while the first one is still recording its start.

## What to Tell Your User

Nothing changes for you. The server no longer pauses for a few seconds when old worktrees are cleaned up while the disk is busy.

## Summary of New Capabilities

None.

## Evidence

src/monitoring/agentWorktreeReclaimRunner.ts (writeDurable, appendRow, startRun and its exclusion, shared recover), src/monitoring/agentWorktreeReclaimMain.ts (appendDurableRowAsync), tests/unit/agent-worktree-reclaim-runner.test.ts (event-loop, held-write and failed-start cases), and the unchanged tests/integration/agent-worktree-reclaim-live.test.ts with its 1 s event-loop limit.
