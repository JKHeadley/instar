# A stopped conversation is not started again on the wrong computer

## What Changed

When a stopped conversation is to be started again, the server first checks whether it belongs to another computer or is pinned to one. It checks once more directly before the start. If so, it does not start it, keeps the saved conversation, and answers with the name of the other computer.

## What to Tell Your User

If you use your agent on several computers, a conversation that has moved is no longer started a second time on the old one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read in the log of 25 December 2026: the restorer used this path, and no start on a wrong computer was found. Four planned cases fail without the change and pass with it. They use made-up sessions; no real conversation was started again.
