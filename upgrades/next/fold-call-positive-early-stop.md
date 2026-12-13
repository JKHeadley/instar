<!-- bump: patch -->
## What Changed
The fold-call isolation tests run the real Claude command line twice per input: once to show the input takes effect, and once, locked down, to show it does not. The test server refuses every request, so the command line kept retrying until a 30-second timeout, even after the first run had already shown what it needed. For the three inputs proved by a marker file, that first run now ends as soon as the marker appears. The locked-down run, and both inputs read from the test server, still run in full. No product code changes.

## What to Tell Your User
Nothing changes for you. Three slow test files should finish about a minute sooner in total.

## Summary of New Capabilities
No new capability.

## Evidence
Timing screen 917 (13 Dec 2026): four first runs each waited the full 30 s. The saving is an estimate until a before-and-after screen.
