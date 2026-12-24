# The reminder to step back counts each session's own work

<!-- bump: patch -->

## What Changed

After 20 edits without a look at a plan, a session is stopped once and reminded to step back. All sessions of an agent shared one count for this. Each session now has its own count. The total stays readable as before.

## What to Tell Your User

When I work on several things at once, one busy session no longer interrupts a quiet one with a reminder that was not meant for it.

## Summary of New Capabilities

The step-back reminder judges each session by its own work.

## Evidence

Reported in #133, where a new session was stopped after about four actions. The new case in `tests/unit/scope-coherence-reentry.test.ts` fails on the code before this change.
