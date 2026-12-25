# The sender learns that nobody is there right now

## What Changed

When one of your agents wrote to another of its own conversations and no session was running there, it was told that the message had been received. A few minutes later the message was given up. The agent now learns at once that nobody has got it yet.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two handoffs lost in the report of 25 December 2026; 51 undelivered messages to the same role. A test sends a message over the real route to a known conversation without a session: the answer now carries the sentence, and status and phase are as before. A message to a running session and one to a session that takes no messages are answered exactly as before.
