# Side-Effects Review — A Fired Child-Process Time Limit Names Itself

**Version / slug:** child-deadline-names-itself
**Date:** 2026-12-19
**Author:** Echo, Small Failures (Chief of Staff f52422e4, second change after the tmux fix)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** correction — corrects: observed: a child call ended by its own timeout was reported like a real failure, in main-check failures that then passed alone since 12 Dec — surface: an isolated preflight's timed-out ps read and the grok --version probe now say their timeout fired, with no timeout value changed

## Summary of the change

Why: Scaling's list of main-check failures since 12 Dec that passed alone (80313ce7) has two whose message pointed at the wrong cause:
- tests/integration/localVerify/realExecPreflight.test.ts, twice: quiescent false where it expected true.
- tests/unit/grok-build-adapter-policy.test.ts, once: 'VERSION PROBE FAILED ... (Command failed ...)' where it expected 'VERSION DRIFT'.

Under load, both helpers can be stopped by their own time limit. The result then looked the same as a real failure.

1. **src/localVerify/orchestratorSeams.ts.**
   - New exported killedByOwnTimeout(err): true when node reports code ETIMEDOUT, which is how execFileSync marks a call ended by its timeout option.
   - In realExec, groupMembers() records whether its last ps read was ended that way, and the 5,000 ms bound gets a name (GROUP_READ_PS_TIMEOUT_MS).
   - When an isolated result is not quiescent and the last read was such a timeout, the result adds groupReadDeadlineKilled: true. quiescent itself is computed exactly as before.
2. **src/localVerify/orchestrator.ts.** ExecResult gains the optional groupReadDeadlineKilled?: true.
3. **src/localVerify/runFocusedPreflight.ts.**
   - New exported groupNotQuiescentReason(r): "process group unknown: its last ps read was ended by its own timeout" when the field is set, else the old "process group did not exit".
   - It and src/localVerify/runRuleTestsFirst.ts use it in their PreflightCleanupError. The error is still thrown in the same cases.
4. **src/providers/adapters/grok-build/policy.ts.**
   - New exported versionProbeFailureReason(err, timeoutMs): "timed out after <ms> ms (killed by <signal>)" when execFile reports killed with a signal and no code; otherwise the old message.
   - The 5000 ms bound gets a name (VERSION_PROBE_TIMEOUT_MS). The retry and warn logic is unchanged.

Not changed:
- MacDesktopHost already rejects with 'mac-desktop-host-timeout', and DirectDesktopAccess compares host messages exactly, so its text stays.
- tests/unit/signin-profile-guard.test.ts's own 3 s spawnSync is a test-side limit, listed for the Chief, not changed.
- No timeout value changes.

Tests:
- tests/unit/localVerify/deadline-names-itself.test.ts: killedByOwnTimeout on a real 50 ms timeout and a real exit 3; groupNotQuiescentReason on both branches.
- tests/unit/localVerify/realExecGroupReadDeadline.test.ts: realExec with isolatedGroup when every ps read reports ETIMEDOUT, with process.kill stubbed so no real pid is signalled. It reports quiescent false and groupReadDeadlineKilled true; without isolatedGroup the field is absent.
- tests/unit/grok-version-probe-timeout-reason.test.ts: versionProbeFailureReason on a real 50 ms execFile timeout and a real exit 3.
- No test is deleted, skipped or relaxed. The existing "process group did not exit" assertions keep passing, because that text is unchanged when the field is absent.

## Decision-point inventory

None changed: the preflight still refuses an unknown group, and the probe still counts a failure.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The cause is recorded where the child call fails and is read where the message is written.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- Every reader of quiescent sees the same value. groupReadDeadlineKilled is optional and new; no existing reader reads it.
- runFailedFileDiagnosis uses diagnosisSeams' own exec, which is unchanged.

## 6. External surfaces

A preflight cleanup error message and a Grok warning text, in the case where a time limit fired.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per-process, as before.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** isolation-passed main-check failures since 12 Dec, deadlineKilled readers, PreflightCleanupError matches in tests.
- **Found:** three main-check failures with misleading causes on 19 Dec 2026 in two test files, each passing alone when isolated: realExecPreflight twice (first isolated 14:30 PT on main 432c2155 and 15:26 PT on a613b1fc) and grok-build-adapter-policy once (15:27 PT on a613b1fc); these are isolation times, not exact failure times. Two tests match "process group did not exit", which stays.
- **Differs:** first change to name these two time limits.
