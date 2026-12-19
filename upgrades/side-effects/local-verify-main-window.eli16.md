# Keeping the Main Branch Verified

**Change class:** correction — corrects: observed: the coordinator started a replacement change with nine minutes left before main was due and merging later paused for overdue verification — surface: Local Verify scheduling

## What this is

When ordinary changes are reserved for a preferred machine, the coordinator checks the main branch sooner so waiting changes are less likely to stall.

## What changes

While main is healthy, a ready main check gets the next free local slot when the older coverage clock reaches 45 minutes, when its age is unknown, or when an independent baseline is due. Competing local work gets a 65-minute estimate because the test selection is decided after startup. Even a change that may be quick can therefore wait behind main. A running check keeps its slot.

## Why it matters

A passing check covers only the changes it tested. On December 19, the first uncovered change was observed at 10:03 Pacific. A check that passed at 10:48 covered its parent. A planned restart later interrupted the next check after 56 minutes. Merging paused at 13:03.

## How to undo it

To undo only this change, revert it and install matching verifier builds. Turning off the existing reservation also changes where ordinary work runs. Drain active dispatches before changing that policy.

## Seen before

- **Searched:** The routine main dispatch and preferred peer reviews in upgrades/side-effects.
- **Found:** On 2026-12-12, studio-routine-main-dispatch.md documented the five-minute grace and 65-minute budget. On 2026-12-19, local-verify-reserved-peer.md described how the coordinator assigns ordinary changes.
- **Differs:** This change protects the next local main start before optional waits and resumed changes.

## What to decide

No saved setting changes. New guides and existing guides with Local Verify gain the same explanation once. The existing preferred peer reservation controls this behavior.
