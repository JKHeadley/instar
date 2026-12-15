<!-- bump: patch -->
## What Changed
A message for a conversation is no longer handed to the session registered for it without a check. If the registered session belongs to a different conversation, or is a scheduled job run, the message goes to the live session that serves the conversation, or a new one starts.

## Why
A security review found that the registered session was trusted on its name alone. Only the other candidates were checked for the right conversation and for job sessions. No wrong delivery was found; the check was missing.

## What Stays the Same
The ordinary case is unchanged: the registered session for the conversation gets the message after one liveness check. A session that is still starting, or one started for the conversation through the spawn route, keeps its messages although it carries no conversation stamp yet.

## What to Tell Your User
Nothing changes in normal use. A crossed registration can no longer send their message into another conversation or a background job.

## Summary of New Capabilities
Inbound conversation messages are delivered only to a session whose own record agrees with the conversation.

## Evidence
Unit tests in tests/unit/session-topic-live-guard.test.ts cover both sides: a registered session stamped for another conversation (live or starting) and a registered scheduled job run get no message; an unstamped starting session, an unstamped spawn-route session, a name with no record yet, and a finished record that reused the name keep it; the ordinary case still makes one liveness check and no roster scan.
