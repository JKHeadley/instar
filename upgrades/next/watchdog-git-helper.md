# The watchdog leaves Claude Code's own git helper alone

<!-- bump: patch -->

## What Changed

Claude Code runs a small helper in each session that watches the git folder for changes. The session watchdog took every new copy for a command that might be stuck, asked a model about it, and sometimes stopped it. It now knows this helper and leaves it alone. Every other command is checked as before.

## What to Tell Your User

You no longer get a notice that a command looked stuck when it was only this helper. I also use fewer tokens for my own checks.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one machine the watchdog made 2,651 model calls with 39.9 million input tokens in 24 hours (33.3 million of them cached). In a sample of 130 minutes 332 of 354 answers were about this helper. In 7 days it was stopped 13 times in 9 sessions. The new case in `tests/unit/session-watchdog-poll-loop-wiring.test.ts` fails on the code before this change.
