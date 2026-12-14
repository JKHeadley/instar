<!-- bump: patch -->
## What Changed

Four unit test files avoid repeated key derivation and unnecessary waits while exercising real commands and child processes.

## What to Tell Your User

No action is needed. The change affects development checks only.

## Summary of New Capabilities

The lock tests now check which signal stopped the old holder. The stop hook test also checks that its background writer exited.

## Evidence

The tests cover command refusals, key revocation, lifeline lock ownership and the autonomous stop hook.
