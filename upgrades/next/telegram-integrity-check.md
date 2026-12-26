<!-- bump: patch -->
## What Changed

The state review checks user-telegram in the local channel report. It skips topic checks unless Telegram is enabled and the mapping file exists. The upgrade replaces stock instructions in the canonical skill and its installed copies.

## What to Tell Your User

I check Telegram only when it is configured. If the local service cannot confirm the connection, I say the result is uncertain. A failed lookup alone cannot tell me that a topic was deleted.

## Summary of New Capabilities

This corrects existing behavior. No new setting is required.

## Evidence

Fourteen reports in the 14 days ending 25 December 2026 described a missing Telegram health field, eight in the last week. Two additional reports on 22 and 24 December described topic checks without Telegram. The fresh install and upgrade tests require a quoted local address. Two more cases check the canonical stamp on a clean copy and one with local notes. The upgrade runs again to check that nothing is rewritten.
