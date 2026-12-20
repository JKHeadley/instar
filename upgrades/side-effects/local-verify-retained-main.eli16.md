# Resuming a Passing Change When Main Recovers

**Change class:** correction — corrects: observed: a retained pass waited after main recovered because an unrelated coordinator check still occupied the local slot — surface: Local Verify scheduling

## What this is

When the main branch recovers, Local Verify can offer a passing change for merge while a routine check of that same revision continues.

## What changes

Recovery wakes the existing handoff. The only permitted overlap is a single local routine main check of the exact tested revision. The coordinator checks the live base again after asynchronous reads. If the check ends before handoff, the coordinator keeps the pass for one idle attempt. An operator pause preserves the pass unless a newer request or result takes its place.

## Why it matters

A change can finish testing while the main branch is unhealthy. Previously it could wait for a long check to finish even after main recovered. The coordinator can now try again sooner. If the change lands, the older check still covers only the revision it started on. The new revision needs its own coverage.

## How to undo it

Revert this change and install matching verifier builds to restore the previous idle-only scheduling rule.

## Seen before

- **Searched:** The earlier review in upgrades/side-effects/retain-health-declined-green.md.
- **Found:** On 2026-12-12 the original scheduling tradeoff required an idle slot so a merge could not move main underneath an active pull request.
- **Differs:** The idle rule still protects pull requests. A single routine check of the same main may continue through a landing.

## What to decide

No saved settings, operator commands, guide sections or endpoints change.
