<!-- internal-only -->
<!-- bump: patch -->

## What Changed

The host spawn cap reads a holders-file path from `INSTAR_HOST_SPAWN_HOLDERS_PATH` when the home in use is the real account home. The shared vitest setup sets it to a per-worker temp file, so no test can take or wait on the live agent's spawn slots. Production never sets it; the default path is unchanged.

## What to Tell Your User

Nothing changes in how your agent behaves. Tests on a machine where your agent runs no longer touch its spawn-slot list, which removes one cause of unrelated test failures holding up fixes.

## Summary of New Capabilities

No new capability.

## Evidence

`tests/unit/test-setup-hermetic-spawn-holders.test.ts` covers both sides: an un-isolated semaphore gets the per-worker file, a mocked fixture home keeps its own path, and with the variable unset the path is the old `~/.instar/host-spawn-holders.json`.
