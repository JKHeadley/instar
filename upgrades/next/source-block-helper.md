<!-- bump: patch -->
## What Changed
A new test helper (tests/helpers/sourceBlock.ts) reads a piece of source up to its closing brace instead of a fixed number of characters. tests/e2e/planned-restart-keeps-lead-boot-path.test.ts uses it for its five wiring checks. A 1500-character window there failed two full runs on 9 Dec when an unrelated check was added at the top of the restart block. Development tooling only; no agent behaviour changes.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
No new capability.

## Evidence
tests/unit/sourceBlock.test.ts covers nested blocks, strings, comments, template literals and a missing marker.
