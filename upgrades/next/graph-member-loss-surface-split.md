<!-- bump: patch -->
## What Changed
Tests only. graph-member-loss-surface ran 10 owner-route cases one after another in one file, each building its own two-runtime fixture and server (about 93 seconds). Five cases stay and five move unchanged to graph-member-loss-route-recovery.test.ts, so the test line can run the halves in parallel parts.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Studio full runs after 14:32 PT on 11 Dec 2026 (lane-file-timings): graph-member-loss-surface median 93 s. All 10 case names, the test name, helper and 120 s timeout are unchanged; 5 + 5 = 10.
