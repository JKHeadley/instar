# Side-Effects Review — The Voice Queue Test No Longer Races the Clock

**Version / slug:** test-voice-queue-ceiling-held-slot
**Date:** 2026-12-19
**Author:** Echo, Small Failures (carried from #4691 per the Chief of Staff, 9d2504ae)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the voice queue-ceiling unit test holds the provider slot until the test releases it

## Summary of the change

tests/unit/app-voice-transcript-event.test.ts, 'queue time counts toward the ceiling': the fake provider settles only when the test calls finishProvider, instead of after a fixed 150 ms. The wait for the first note to reach the provider becomes a 4 s deadline on that signal (it was 200 sleeps of 1 ms), and a new check asserts the first note holds the slot before the second starts. The assertions on both notes' outcomes are unchanged.

The test change is byte-for-byte #4691's, applied to current main with no conflict. #4691's branch is not touched.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

If the second note can still win the slot another way, the new check names it instead of a wrong outcome.

## 3. Level-of-abstraction fit

The test itself.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

Test-only; no src file changes.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** earlier fixes to this test.
- **Found:** 1f396ae5a, the first fix for this race.
- **Differs:** removes the remaining fixed delay.
