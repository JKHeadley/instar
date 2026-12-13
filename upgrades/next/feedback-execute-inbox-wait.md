<!-- bump: patch -->
## What Changed
Tests only. The feedback execute lifecycle test gave the inbox drain a fixed two seconds and carried on silently when that ran out, so on a loaded machine its drain ticks ran before any report had arrived and the consumer promotion was refused as having no work. It now waits for all three submitted reports, up to thirty seconds, and fails naming the inbox status if they never arrive. The shared promotion helper and the test's other background waits (drain, triage and execute ticks) wait the same way.

## What to Tell Your User
Nothing changes for you. Full test runs fail less often for no real reason.

## Summary of New Capabilities
None.

## Evidence
Main run 4729b502 on 12 Dec 2026 08:14Z: first attempt 409 promotion-not-pending:no-work at the promote step, passed alone on retry, and the retry made the equal-tree credit rule decline the next head (ed8f7809). The same fixed loop was replaced in feedback-triage-lifecycle and feedback-factory-drain-lifecycle after main 95305b7e on 28 Nov 2026.
