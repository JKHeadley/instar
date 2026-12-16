<!-- bump: patch -->

## What Changed

The cleanup of old local-verify attempt folders now also checks when a folder and its marker were created or last changed, not just their disk identity numbers. On Linux a removed folder's identity number can be handed straight to a new folder with the same name, so the old check could mistake the new folder for the old one and delete it.

## What to Tell Your User

Nothing changes in normal use. On Linux, a verification folder that was replaced while cleanup was running is now kept instead of removed.

## Summary of New Capabilities

None. This is a correction to an existing safety check.

## Evidence

Two existing unit tests in tests/unit/local-verify-attempt-sweep.test.ts failed on Linux main CI (runs 49656938777, 49674985202) and pass on macOS, where identity numbers are not reused. This PR's Linux CI shard runs them.
