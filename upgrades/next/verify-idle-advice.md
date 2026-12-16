<!-- bump: patch -->
## What Changed

If a session asks to restart its own server and the local test record points to a missing file, the refusal now says that it cannot tell whether a run is active. Previously it could report an idle machine.

## What to Tell Your User

When the run state is unclear, treat the machine as busy and ask the test-line owner for a safe restart window.

## Summary of New Capabilities

The restart and scheduling rules are unchanged.

## Evidence

The regression in `tests/unit/server-commands.test.ts` checks the refusal and advice for a dangling link alongside the existing empty-directory and valid-record cases.
