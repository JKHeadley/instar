<!-- bump: patch -->
## What Changed
One integration test of the Telegram detector health page waited a full minute for the detector's first self-check, because it used the production start delay. It now uses the short test-only start delay that the other detector test already uses, so its first self-check runs after a few seconds. Every check in the test is the same. No product code changes.

## What to Tell Your User
Nothing changes for you. Test runs finish nearly a minute sooner in total.

## Summary of New Capabilities
No new capability.

## Evidence
On 13 Dec 2026 this test file took 62.1 s on the Studio, most of it the fixed one-minute start delay. The expected saving is about 54 seconds at the default load scale; it is an estimate until a before-and-after screen.
