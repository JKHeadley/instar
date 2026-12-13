<!-- bump: patch -->
## What Changed
Tests only, no product change. The conversation-graph normal CLI boot test now starts its server with npm set to offline, so the server's boot update check no longer waits on the network registry and ends far sooner after the test stops the server (npm can still start late or write logs, so this narrows the race rather than proving it gone); the final removal of that folder also retries for longer as a backstop.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
None.

## Evidence
On the Studio main check of 62c15b6d (13 Dec 2026), tests/e2e/conversation-graph-normal-cli-owned-boot.test.ts failed its final cleanup with ENOTEMPTY removing its temp folder (also on PR #4121, 29 Nov), and the retry cost a 37-minute confirmation rerun of main. Tests were not run for this change; the next main checks are the check.
