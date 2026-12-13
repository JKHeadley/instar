<!-- bump: patch -->
## What Changed
Tests only, no product change. The principal-coherence integration test now stops the test server it built before removing that server's folder, so background work the server started can no longer write into the folder while it is being removed.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
None.

## Evidence
On the Studio main check of 20227e79 (12 Dec 2026), tests/integration/principal-coherence-signal.test.ts failed its first pass with ENOTEMPTY removing its state folder, because the server it built was never stopped. The mechanism is proven; which background writer put the late file into the folder is inferred.
