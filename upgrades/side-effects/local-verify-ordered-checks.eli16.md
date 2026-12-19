# Keeping Test Results Attached to the Right Change

**Change class:** correction — corrects: observed: on 18 Dec 2026 change 4769 passed in 18 minutes but returned to the queue after releases 2245 and 2246 advanced main — surface: Local Verify scheduling, release proof and confirmation of failed main checks

## What this is

A test machine checks whether a proposed change works with the code already accepted.

## What changes

The checker can follow several verified releases and prepare a second change while the first is tested. It checks that the first landed exactly as expected before accepting the second result. If the shared code fails, the checker tries that same version again before moving on.

## Why it matters

An eighteen-minute pass went back into the queue when two releases arrived. Reusing a result safely can save that wait. Confirming a failure on the same version helps identify which changes to inspect.

## How to undo it

Disable prediction and train placement. Drain both slots before restoring capacity to one at both ends. Keep outstanding failures visible and confirm them on the tested revision. A code rollback requires a coordinated verifier update and fresh verification of unresolved work.

## Seen before

- **Searched:** Local Verify release and parallel test reviews in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers parallel processes within one run. Change 4763 covers a single release.
- **Differs:** This review covers the identity of each run, the order of landings and confirmation of a specific failed revision.

## What to decide

No action is required for the default single job. An operator must explicitly enable parallel jobs.
