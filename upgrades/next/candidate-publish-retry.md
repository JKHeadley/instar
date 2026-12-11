# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The signed candidate's publish step retries up to three times. Before each retry it reads the registry for the exact version and stops if the version is already there. The verify step waits up to 10 minutes for npm's provenance bundle, which can lag the version.

## Evidence

Run 48787955868 failed at publish with TLOG_CREATE_ENTRY_ERROR. Run 48780601170 published, but verify got a provenance-bundle 404 15 s after the version was listed, about 9 minutes after publish. Stub-npm tests cover:

- **Publish:** a retry after a single failure; stopping without republishing when the version is present; and failure after three tries.
- **Verify:** a version read that succeeds on its fourth try; a provenance bundle that is readable after two 404s; the timeout line; and an immediate failure on any other error.
