<!-- bump: patch -->
## What Changed
The end-to-end test that proves an app-only agent keeps its serving lease waited out the real 65-second lease window twice, one case after the other. The two cases share nothing (each builds its own temporary folder, machine identity, lease store and coordinator), so they now run side by side. Each case still waits the full real window and checks the same things; each case now closes its own lease when it finishes.

## Why
The end-to-end lane runs its files one at a time, and this file cost about 130 seconds of every full verification run. Verification time is the merge pipeline's bottleneck.

## What Stays the Same
Both cases still use real timers, still wait past the 60-second lease window, and still check that the lease is held at epoch 1. No product code changes.

## What to Tell Your User
Nothing needs telling. This only makes the automatic checks finish about a minute sooner; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Lane timings from the two newest Local Verify runs put tests/e2e/app-conversations-lease-renewal.test.ts at 130.2 seconds, almost all of it two back-to-back 65-second waits. The saving of about 65 seconds per full run is an estimate; it has not been measured after the change.
