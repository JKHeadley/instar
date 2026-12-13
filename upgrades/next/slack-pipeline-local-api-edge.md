<!-- bump: patch -->
## What Changed
The Slack permission pipeline test sent a real Slack name lookup for every test message, with a fake token, so it paid real network time and could slow down or fail with the network. It now answers those Slack calls locally, the way other Slack tests already do. The permission checks it proves are unchanged. No product code changes.

## What to Tell Your User
Nothing changes for you. One slow test no longer depends on reaching Slack, so test runs should be a little faster and steadier.

## Summary of New Capabilities
No new capability.

## Evidence
Studio run 9e1a4e7d (13 Dec 00:13 PST): the file took 119.3 s for 5 tests. The saving is not measured yet; a before-and-after focused run on the Mini reads it.
