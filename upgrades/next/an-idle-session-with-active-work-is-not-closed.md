# An idle session with active work is not closed

## What Changed

An agent that was working by itself for a long time could be closed after 15 quiet minutes if the server had lost the link between the session and its conversation. The server now recognises the conversation by the number that the session itself carries.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One case on 25 December 2026, reported twice: closed after 15 minutes at the prompt with 28 hours of work left. On another machine every running conversation session that was looked at carried the number. The real idle check closes a session after five minutes when no conversation is found, and keeps the very same session when its record carries the number. With a real work file the guard now sees the active work; if the time of the work is over, it no longer protects the session.
