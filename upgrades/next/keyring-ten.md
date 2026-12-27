<!-- bump: patch -->
# On Linux the agent asks the key store less often

## What Changed

On Linux the agent now remembers for ten minutes what the key store of the system answered. Until now it asked again every minute, and on a busy computer each question could stop its server for about half a second.

A failed question is still never remembered. Before the agent saves a secret it now always asks afresh, on a Mac too; there the minute stays.

**What takes longer:** if another program changes the key in the key store, a running agent on Linux can notice it up to ten minutes later.

## What to Tell Your User

If your agent runs on Linux, it stands still a little less often. There is nothing to set up.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The agent's own record of slow calls was added up on 27 December 2026: 66 questions to the key store in 35 minutes, 30 seconds together. Five new test cases hold the change: a found key and a confirmed "not there" are remembered for ten minutes and no longer; a key another program stored or changed meanwhile is the one used for saving; and if the fresh look fails, the remembered key is kept.
