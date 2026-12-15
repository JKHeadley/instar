# Side-Effects Review — the sentinel lifecycle test waits for a definite tmux answer

**Version / slug:** `tmux-probe-waits-for-a-definite-answer`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: tests/e2e/context-budget-sentinel-lifecycle.test.ts needed a retry in two Studio main checks on 14 Dec (17:07 on f57303a6 and 22:49 on cdc9d4bd), each failing once at its post-kill probe with "expected 'unknown' to be false" and passing alone — surface: tests/e2e/context-budget-sentinel-lifecycle.test.ts only

This is a test-only change. The production probe and the sentinel are unchanged.

## Summary of the change

The test asked the real tmux probe (tmuxHasSession) once, right after creating and right after ending a session. That probe answers 'unknown' when tmux exceeds its own 5 s limit or prints something it does not recognise, which happens on a loaded machine. The test now asks again until the probe gives a definite answer, through the shared waitFor (load-scaled deadline, 15 s asked, 250 ms between asks). If it never does, the test fails with the status, signal, error and stderr of one follow-up probe (labelled as such, since it may differ from the last 'unknown'), so the next failure points at its cause.

## Decision-point inventory

None in production. The test's two assertions keep their meaning: the session exists before, and is really gone after.

## 1. Over-block

None.

## 2. Under-block

A probe that stays 'unknown' for the whole deadline still fails the test, now with tmux's words. A probe that answers 'unknown' and then false passes; the production sentinel already treats 'unknown' as "not proven gone" and tries again on its next tick, so the test now matches how the code is used.

## 3. Level-of-abstraction fit

Test file only, using the shared waitFor from tests/helpers/setup.ts.

## 4. Signal vs authority compliance

No gate.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The fixed-wait ratchet counts no new line: the interval is a waitFor argument, not a sleep. The wait sits inside the test's 120 s timeout (waitDeadlineMs caps it at 80 percent).

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

None.

## 8. Rollback cost

Revert the commit.

## Migration parity

None needed: test only.

## Unverified, stated plainly

Which of the two 'unknown' causes hit tonight is not known; the run logs keep only the assertion. The new failure text will say.

## Seen before


- **Searched:** the flake-class file and the records for this test.
- **Found:** 14 Dec 2026: the same retry in the 17:07 main check, recorded only as a retried file.
- **Differs:** first fix for this file.

## Conclusion

The test no longer fails on a slow tmux answer, and a real failure names what tmux said.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 14 Dec 2026: CONCUR, static. Only an 'unknown' answer is asked again; the first definite answer goes to the original assertion, so a session still alive after the kill still fails. Lasting uncertainty throws, and the tmux cleanup stays in finally. The diagnostic now says it comes from a follow-up probe, as asked.
