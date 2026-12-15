# Side-Effects Review — two unit test files use a fake clock instead of real waits

**Version / slug:** `unit-fake-clock-triage-health`
**Date:** `2026-12-14`
**Author:** `echo (Version Compatibility)`
**Second-pass reviewer:** `not required (test-only change); non-author read by Scaling the Test Line`
**Change class:** no-behaviour-change — test files and the fixed-wait baseline only; no product source changes

## Summary of the change

This is a Tier 1, test-only change to three files: `tests/unit/TriageOrchestrator.test.ts`, `tests/unit/HealthChecker.test.ts`, and `tests/unit/test-fixed-wait-ratchet.baseline.json`. It removes about 8 seconds of real waiting from two unit test files, which Scaling's M8 list of slow unit tests named.

- TriageOrchestrator, concurrency test: it advances fake timers through the orchestrator's 5 s startup wait instead of sleeping through it.
- TriageOrchestrator, auto_interrupt test: it now proves the 3 s pause on both sides. No follow-up note is sent at 2999 ms, and the note is sent at 3000 ms.
- HealthChecker, periodic checks: it keeps the immediate check, then proves there is no second check at 99 ms, a new check at 100 ms, and another at 200 ms. These replace two fixed real waits.
- The fixed-wait baseline drops HealthChecker's entry of 2, and the total goes from 334 to 332. TriageOrchestrator had no entry.

Every fake clock is restored in a finally block. The change took one review round.

## Decision-point inventory

None. No product source changes.

## 1. Over-block
No issue identified: no product logic changes.

## 2. Under-block
No issue identified. The tests assert more than before: both sides of the 3 s pause, and both sides of the 100 ms interval.

## 3. Level-of-abstraction fit
These are test-only changes, at the right layer.

## 4. Signal vs authority compliance
Not applicable: no decision point is involved.

## 4b. Judgment-point check
None.

## 5. Interactions
The fixed-wait ratchet now holds HealthChecker at 0. Jobs is lowering other entries separately, so a group that carries both needs total = the sum of the per-file counts.

## 6. External surfaces
None.

## 6b. Operator-surface quality
Not applicable.

## 6c. Delight the user
Not applicable.

## 7. Multi-machine posture
Not applicable: test-only.

## 8. Rollback cost
A revert.

## Seen before

- **Searched:** Scaling's M8 ownership ledger and the unit-waits shortlist (scaling/unit-waits-20261214/README.md); git history of both test files on main.
- **Found:** both files are listed as real-clock waits with no owner. Neither had been changed since 18 Nov 2026.
- **Differs:** this change replaces the waits with fake timers and lowers the baseline.

## Second-pass review

**Reviewer:** Scaling the Test Line, a non-author static read on 14 Dec 2026. CONCUR on the two fake-clock tests: the concurrency test keeps the first triage active during the second request, the follow-up checks both sides of the three-second delay, and the periodic checks cover the immediate call and two ticks. All three restore real timers. Scaling asked for the HealthChecker baseline entry to be removed and the total lowered by two in the same change, which is done.
