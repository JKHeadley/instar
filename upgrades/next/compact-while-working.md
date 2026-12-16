<!-- bump: patch -->
## What Changed
The recovery for a conversation that has run out of room no longer types "/compact" into a session, or restarts it, while the session's screen shows it is in the middle of a task. It waits until the session is idle.

## Why
A busy Codex session refuses "/compact", and the refused command stayed in its input box, so later messages piled up behind it unread.

## What Stays the Same
A session that is really stuck at its context limit, with no task running, is still compacted or restarted as before.

## What to Tell Your User
Your messages to a busy session are no longer held up by an automatic tidy-up command that the session could not take while working.

## Summary of New Capabilities
None; this is a correction.

## Evidence
Unit tests in tests/unit/context-exhaustion-recovery.test.ts and integration tests in tests/integration/context-compaction-control.test.ts: a working screen is never sent /compact or killed, even past the 30-minute limit, no recovery attempt is used up while it waits, and Codex's mid-task refusal is not counted as success.
