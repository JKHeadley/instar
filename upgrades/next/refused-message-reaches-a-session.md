# A refused message from another agent reaches a running session

<!-- bump: patch -->

## What Changed

When memory privacy refuses a message from another agent, a notice goes to the session that last wrote to that agent. If there was none, or it had ended, the notice went only to the attention topic, where it could be filed without anyone reading it. Now the running session of the Chief of Staff conversation, or else of the attention topic, is told first. The refusal itself stays as it was.

## What to Tell Your User

If another agent writes to me and I do not accept its messages yet, I notice it and can ask you about it, instead of the message lying unread.

## Summary of New Capabilities

A notice about a refused message reaches a session that is running.

## Evidence

Between 7 and 22 December nine messages of three agents were refused on one agent and nobody saw it; one carried a request of its owner. The new case in `tests/unit/refused-peer-notice.test.ts` fails on the code before this change.
