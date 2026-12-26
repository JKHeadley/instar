# An account move waits while a message may still stand unsent

## What Changed

Before: an account move closed an idle session at once, also seconds after a message was typed into it. After: within one minute of a typed text the move is answered with "busy, try again", or waits when the account is full. Without a recent text it goes at once, as before.

## What to Tell Your User

Where the check before a move is switched on: when a message has just reached me, a move to another account now waits up to a minute so that it can go in first.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A message that is typed while a session finishes its last command can stand unsent in the input box for some seconds. The session already reads idle then. An account move closed the window in that moment, and the message was lost while its record still said "delivered". Seen once, on 2026-12-26. Counted from the server log over the 20 hours before: 14 moves or restarts, 9 messages in the 95 seconds before one of them, 1 lost. New cases: 6 in tests/unit/session-refresh-work-gate.test.ts. Planned failures on the code before this change: exactly 4 of them; the other two describe what must stay unchanged. On the code before the change, exactly these 4 of the 31 cases in the file fail, as planned. With the change, joined with main of 26 December, 514 unit, 59 integration and 8 end-to-end cases pass and none fails; the silent-fallback check and the fixed-wait check are among them. All 58 lint steps and the type check pass. The session, its idle state and the clock are stand-ins. The part that restarts sessions and the two places that note a typed text are the real ones; one case types a message between sessions, as on 2026-12-26.
