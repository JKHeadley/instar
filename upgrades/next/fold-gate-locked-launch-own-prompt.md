<!-- bump: patch -->
## What Changed
An internal safety test that checks a locked-down background call cannot load a person's plugins or memory file now also checks that the call really ran far enough to prove it. Before, a call that stopped early could count as a pass.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
No new capability.

## Evidence
On 13 Dec 2026 a measured test run showed both locked-down calls reach the local test endpoint, so the stronger check holds today.
