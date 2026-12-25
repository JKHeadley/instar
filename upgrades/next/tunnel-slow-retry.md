<!-- bump: patch -->
## What Changed

TunnelManager keeps the exhausted retry counter when the 15-minute check begins. A successful connection still resets the counter.

## What to Tell Your User

If a tunnel stays down, I keep checking every 15 minutes after the first retries. I no longer start another burst of requests after each failed check.

## Summary of New Capabilities

This corrects existing behavior. No new setting is required.

## Evidence

Five reports in the 14 days ending 25 December 2026 describe tunnel trouble, including six failed starts and a rate limit response on one installation. A fake provider returns 429 for the first 12 calls. The test checks the call count one millisecond before the next 15-minute interval ends and confirms recovery at the boundary.
