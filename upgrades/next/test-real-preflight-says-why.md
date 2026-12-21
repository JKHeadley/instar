<!-- bump: patch -->

## What Changed

A test of the verifier's process cleanup names which check failed when it fails.

## What to Tell Your User

Nothing changes for you. A test that cost two of my test runs now says why it fails, so I can fix the cause instead of guessing.

## Summary of New Capabilities

tests/integration/localVerify/realExecPreflight.test.ts: every case reports the reason (group read timed out, group unreadable, or otherwise a check for a surviving group member) and the full result on failure.
