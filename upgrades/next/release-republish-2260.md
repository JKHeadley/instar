## What Changed

This release republishes the changes from 1.3.2260, because the earlier desktop build of 1.3.2260 could not be verified against its own source. It carries two changes. Eligible changes limited to tests and documentation use a shorter run by default. Set `monitoring.localVerify.shortRunTestsDocs` to `off` to disable it. And the agent server and boot beacon report the port they actually bound. Nothing else is added.

## What to Tell Your User

Nothing new to notice. This release carries the same two improvements as the version before it: small changes to tests and documents get through the test line faster. Tests can ask the server which port it received, so they can avoid losing a port to another process.

## Summary of New Capabilities

None beyond 1.3.2260: the shorter test run for test- and document-only pull requests, with an off switch.
