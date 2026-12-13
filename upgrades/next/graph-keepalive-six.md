<!-- bump: patch -->
## What Changed
Six more graph test files now hold their test server connections open and close them for real, the same fix the shared graph fixtures got. Test-only; production servers are unchanged.

## What to Tell Your User
Nothing changes for you. Fewer graph tests fail once and pass on retry.

## Summary of New Capabilities
No new capability.

## Evidence
On 12 Dec 2026, #4654's run failed with graph-bootstrap-peer-unavailable, a transport error before any response from the in-process peer. These six files start their own servers and did not use the shared fix yet.
