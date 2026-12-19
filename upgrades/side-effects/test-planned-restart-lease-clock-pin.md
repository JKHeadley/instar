# Side-Effects Review — The Lease-Admission Test Pins Its Clock Before the First Deferral Stamp

**Version / slug:** test-planned-restart-lease-clock-pin
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, one test pins its fake clock before the first deferral stamp

## Summary of the change

tests/integration/planned-restart-lease-admission.test.ts, one added line plus a two-line comment.

The test spies on Date.now and reads `now`. It then writes an expired request and runs one supervisor check. That check stamps the first deferral through markRestartAdmissionTimeout (src/core/plannedRestartAdmissionTimeout.ts), using the real clock, because the spy has no return value yet. The test then sets the clock to `now + 15 min + 1 s` and expects the admission wait to have timed out.

If writing the file and running the check take more than 1 s on a loaded host, the stamp is later than `now` by more than 1 s. The 15-minute wait has then not elapsed, and line 99 fails with "expected true to be false". That happened on main 269c9315 on 17 Dec 2026, and a retry passed.

The added `clock.mockReturnValue(now)` pins the clock before the stamp, so the jump is exactly 15 min + 1 s past it. The existing try/finally now starts before the pin and covers both checks, so a failure in either still restores Date.now for the next test (Ladder Operations 595b6d6a). No assertion, timeout or other step changes. No src file changes.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

None. The test still checks the same boundary: the request times out at 15 minutes plus 1 second, not before.

## 3. Level-of-abstraction fit

The test's own clock setup.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

None: the code paths under test read Date.now once per call and do not loop on it.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Seen before

- **Searched:** this test's history and the flaky list.
- **Found:** #3942, #3975 and #4420 built and moved the test. The unpinned stamp dates from the first of them.
- **Differs:** first fix for the timing race.
