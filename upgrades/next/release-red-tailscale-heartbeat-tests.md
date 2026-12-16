<!-- bump: patch -->
## What Changed

Two tests that failed the release check on a busy machine no longer race the clock. Test files only; no product behavior or time limit changed.
- The Tailscale recipe precedence test runs its two stand-in programs once, under one shared setup budget and checked, before the product's timed read; it warms only when the test limit is at least the normal 120 seconds.
- The resume-heartbeat test requires a full scan when its lookup completes, and accepts a partial scan only when the lookup settled as cancelled by its time limit, followed by a full scan with no limit.

## What to Tell Your User

Nothing. These are internal test fixes.

## Summary of New Capabilities

None.
