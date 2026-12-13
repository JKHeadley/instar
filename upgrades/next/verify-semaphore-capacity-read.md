# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Local Verify's two capacity checks (other suite holders on the machine, and the suite slot count) no longer read the test-runner semaphore's diagnostic event history. They read only the current holders and caps, which is all they use. `status()` takes an optional `{ includeRecentEvents: false }` for this capacity-only read; the diagnostic view is unchanged.

## What to Tell Your User

None — internal change.

## Summary of New Capabilities

None — internal change.
