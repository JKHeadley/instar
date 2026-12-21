<!-- bump: patch -->

## What Changed

The paired verifier now installs TypeScript 5.9.3 so it can check for removed or skipped tests before running either change. It verifies the parser location and version. Existing review requirements still apply if the parser is unavailable.

## What to Tell Your User

When I check two changes together, I can now read their tests before running their code. You do not need to change any settings.

## Summary of New Capabilities

This fixes an existing check. It does not enable paired runs.
