# Side-Effects Review — claim-intercept test hook deadlines scale with load

**Version / slug:** `claim-hook-deadline-scaled`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: #4727 failed on the Studio at 00:20 on 15 Dec (run 67c64a21) on tests/e2e/claim-intercept-lifecycle.test.ts:1701 with "expected 1 to be +0": the hook had a fixed 3 s limit at a load of about 26, and the same file passed 117/117 alone on the Mini — surface: tests/e2e/claim-intercept-lifecycle.test.ts only

Test-only. The claim-intercept hooks themselves are unchanged.

## Summary of the change

The test ran each hook with a fixed limit (3 s or 5 s) and read any failure, including a kill, as an exit code (a killed process has no status, so it became 1). Every limit in the file now goes through the shared load-scaled waitDeadlineMs (runHook, the two node --check calls, the two Phase 11 direct calls; the regex case passes through runHook, so it is scaled once). A hook stopped by its deadline now throws saying so (err.code ETIMEDOUT); a hook ended by any other signal throws naming that signal. Both give elapsed time, the limit and stderr.

## Decision-point inventory

None in production.

## 1. Over-block

None.

## 2. Under-block

A real regex hang still fails: it has to outlast the scaled limit, and the failure now says it hit the deadline. The limit is capped by waitDeadlineMs at 80 percent of the 120 s test timeout.

## 3. Level-of-abstraction fit

Test file only, using the shared helper in tests/helpers/loadScale.ts.

## 4. Signal vs authority compliance

No gate.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

No fixed sleep is added, so the fixed-wait ratchet is unaffected. The performance assertions in the file are unchanged.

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

The old helper read every kill as exit 1, so the run log cannot prove the 00:20 failure was a timeout. The load at the time and the 117/117 pass alone on the Mini make it the likely cause.

## Seen before

- **Searched:** the flake-class file.
- **Found:** two other fixed-clock races fixed tonight (the serendipity capture flush and the sentinel lifecycle tmux probe).
- **Differs:** first fix for this file; same class of a test racing a fixed clock on a loaded machine and misreading the result.

## Conclusion

The test no longer fails a healthy hook on a busy machine, and a real failure says whether it was the deadline or another signal.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR, static, on the second version. Only a timeout gets timeout wording, other signals are named separately, and the comment qualifies the earlier diagnosis. Deadline scaling and the performance assertions are unchanged. The first version was held on exactly those two points and corrected.
