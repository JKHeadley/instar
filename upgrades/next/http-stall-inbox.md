# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The message inbox reads its stored envelopes in small asynchronous batches. Other requests can continue while the inbox waits for disk, including health checks that help the machine decide whether it should keep serving.

## What to Tell Your User

Opening the message inbox no longer makes other requests wait for those disk reads.

## Summary of New Capabilities

Authenticated health diagnostics can report recent starts for selected routes after a stall. The trace stays in memory on the serving machine and contains no message contents or raw query parameters.
