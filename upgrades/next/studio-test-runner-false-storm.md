# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The host test runner no longer counts failed writes to its witness directory as occupied slots. When a sandbox cannot write the lock, Vitest follows the existing degraded admission path and warns if it could not record a witness. A genuinely full set of witness slots still blocks the run.

## Evidence

The regression case uses an existing read-only witness directory. It reproduced eight false occupants before the change. Afterward, 137 targeted tests passed, including the real witness-ceiling cases. Codex CLI 0.172.0 with its workspace sandbox also ran the corrected Vitest setup and passed all six targeted tests, with the expected warning that its witness was unavailable.

## What to Tell Your User

A sandboxed pre-push test can proceed when the runner cannot write its shared lock. The warning tells you when the run started without a shared slot. The fix does not change sandbox permissions.

## Summary of New Capabilities

No new capability. The host test runner distinguishes an unavailable witness directory from occupied slots and reports whether it recorded a witness.
