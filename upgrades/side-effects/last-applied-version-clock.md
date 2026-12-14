# Advance the test clock during two updater restarts

**Change class:** correction — corrects: observed: Scaling recorded 4.311 weighted seconds in Studio history for tests/unit/AutoUpdater-lastAppliedVersion.test.ts — surface: unit test runtime only

## Decision

The updater records which version was installed, then pauses for two seconds before a silent restart. Two tests waited for that pause in real time because their simulated clock followed the wall clock.

Start each manual update and advance the existing clock by two seconds. Wait for both operations together so an update error still fails the test.

## Side effects

A timeout could reject a working change. Checking too early could hide a failure. Both tests read the saved version after the update finishes. The three checks that start the updater on a schedule keep their original timing.

If a later change adds real work before the pause, the simulated clock could advance too early. The automatic clock still runs, so the symptom would be a slower test. Check the measured time for the whole file.

## Interactions and rollback

Only the test runner controls this clock. There is no new decision about sending messages or restarting services. Each test restores real time. There are no user, installation, or cross-machine changes. Revert this test change and its records to restore the previous timing.

## Test and awareness inventory

All existing cases and assertions remain. No product capability changes.

## Seen before

Searched: tests/unit/AutoUpdater-lastAppliedVersion.test.ts, its timer setup, the fixed wait baseline and Scaling’s unit wait inventory.
Found: 2026-12-14 the inventory recorded 4.311 weighted seconds for this file.
Differs: the inventory measured the whole file. This change targets only the deliberate delays.

## Second-pass review

**Reviewer:** Token Pacing concurred on 14 Dec 2026. Only the two manual updates advance the clock. Both still check the stored version.
