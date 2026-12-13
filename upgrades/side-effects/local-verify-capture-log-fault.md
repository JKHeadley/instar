# Side-Effects Review — keep the verification verdict when the capture fault log throws

**Version / slug:** `local-verify-capture-log-fault`
**Date:** `2026-12-13`
**Author:** `Echo (Project Momentum rebuild helper, #3739 inventory item 9)`
**Second-pass reviewer:** Project Momentum (Codex)

**Change class:** correction — corrects: observed: a diagnostic logger exception could replace a failed run verdict (#3739 item 9) — surface: A local verify run now keeps its own failed outcome and reason when recording a failure-evidence capture fault makes the logger throw.
**Side effects:** upgrades/side-effects/local-verify-capture-log-fault.md (this file): the two failure-evidence capture catches in the local verify orchestrator now swallow a throw from their own diagnostic log call, the event is still logged once per fault when the logger works, and no retry, decision, cleanup, policy, route, config, logger or migration change is made

## Seen before

Searched: PR #3739 original head bf8a2dd1 (tests/unit/localVerify/orchestrator.test.ts, "preserves the failed verdict when capture throws and logger failure is false/true"), the #4669 group commit 33eff130 on main (src/localVerify/orchestrator.ts capture catches), the 2026-12-13 #3739 coverage record (upgrades/side-effects/local-verify-failure-diagnostics-coverage.md, item 9) and the 2026-12-13 scrub fault record in f7a95bda (item 3).
Found: 2026-11-24 #3739 guarded the capture fault log and tested a throwing logger; 2026-12-13 #4669 landed the two capture catches calling seams.log unguarded; 2026-12-13 the coverage record listed the logger-throws case as item 9, owed
Differs: the guard is one small helper shared by exactly the two landed capture catches (FailureEvidence.capture and captureProcessExit), and the tests drive both paths through runVerify against the landed interface instead of #3739's own diagnostics interface

## Summary of the change

- `src/localVerify/orchestrator.ts`: a local `logCaptureFault()` wraps `seams.log({ event: 'failure-evidence-capture-failed' })` in its own try/catch. The two catches around `failureEvidence.capture` and `failureEvidence.captureProcessExit` call it instead of `seams.log` directly. No other log call, catch or path changes; an ordinary non-diagnostic error elsewhere still propagates as before.
- `tests/unit/localVerify/orchestrator.test.ts`: one new test per path (`capture` through a failed unit lane, `captureProcessExit` through a failed npm ci). Each takes a baseline run with no fault, then runs with the named method throwing a synthetic error, once with the logger working and once with the logger throwing only for `failure-evidence-capture-failed`. It asserts the exact method ran (npm ci step and status for the process path, and no `capture` call there), the outcome, errorStep and reasons equal the baseline, the event is logged once per fault with no extra fields when the logger works, every logger throw was absorbed, and neither synthetic error text appears in any log. Spies are restored in `finally`. Existing cases are unchanged.

## Inventory of the original #3739 tests and awareness notes

The 17 items of the #3739 coverage inventory (upgrades/side-effects/local-verify-failure-diagnostics-coverage.md). Item 3 is addressed separately in f7a95bda. This change updates item 9 only; every other item keeps the outcome that record gives it.

1. failureEvidence "masks credentials across assertion, process, suite, reporter": unchanged (ported in part by #4669; owed for assertion and suite text).
2. failureEvidence "masks before tail, omits oversized": unchanged (ported by #4669).
3. failureEvidence "omits raw text if credential masking throws": addressed separately in f7a95bda (ported for process evidence).
4. failureEvidence "process tails + exact zero reporter count": unchanged (tails ported by #4669; zero ported via the raw copy by the coverage record).
5. failureEvidence it.each reporter states: unchanged (owed: unavailable, missing and malformed indistinguishable in the landed capsule).
6. failureEvidence "failed-suite context without passed suite": unchanged (owed in intent).
7. failureEvidence "never copies successful process output": unchanged (ported).
8. failureEvidence "summary allowance + UTF-8 bound": unchanged (ported by #4669, changed design).
9. orchestrator "verdict kept when capture throws, logger failure false/true": false case carried (existing capture-throws test) and now also ported for both capture paths; true case ported here, with the production guard it needs, for `capture` and `captureProcessExit` through runVerify.
10. orchestrator "raw process stderr and suite context after cleanup": unchanged (ported).
11. orchestrator "raw reporter counts and messages before deleting reports": unchanged (ported).
12. orchestrator "missing reporter = unknown not zero": unchanged (owed).
13. tests/helpers/verificationDiagnosticsFixture.ts: unchanged (ported by the coverage record).
14. tests/integration/local-verify-failure-diagnostics.test.ts: unchanged (ported by the coverage record).
15. tests/e2e/local-verify-failure-diagnostics-alive.test.ts: unchanged (ported by the coverage record).
16. src/data/awareness/local-verify-failure-diagnostics.md: unchanged (ported by the coverage record). No awareness note is added or changed here: the guard adds no capability.
17. Other #3739 records: unchanged (carried by #4669).

## Decision-point inventory

None. The verdict, reasons, retry and cleanup decisions are untouched; only a diagnostic log call can no longer throw out of the two capture catches.

## 1. Over-block

Nothing new can block: no gate is added.

## 2. Under-block

A logger fault on this one event is now silent. That is the intended trade: the event was diagnostic, and losing it is smaller harm than losing the run's verdict. Other log calls keep their current behaviour.

## 3. Level-of-abstraction fit

The guard sits at the two call sites, beside the existing guarded first-part evidence log, not in the shared logger.

## 4. Signal vs authority compliance

The capture fault event stays signal; it never decided a verdict and now cannot override one.

## 5. Interactions

The test spies are on `FailureEvidence.prototype` and are restored in `finally`, like the existing capture-throws test. The logger override is per fake.

## 6. External surfaces

None. The logged event keeps its exact shape.

## 7. Multi-machine posture

Each machine's verifier is independent; no shared state.

## 8. Rollback cost

Revert the commit; no state.

## Evidence pointers

- Focused screen: tests/unit/localVerify/orchestrator.test.ts (the two new "keeps the failed outcome and reason when ... throws" cases and the existing "preserves the failed verdict if evidence capture throws").
- Tests written, not run (Token Pacing rule). Full tsc clean; narrow tsc over the test file shows the same 12 errors as the base file and none in the new lines.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening c999048e29. I checked both capture paths. Each still attempts to report the capture failure once. If that report throws, the original failed outcome survives. The tests compare the outcome with a baseline and cover both working and throwing loggers. No retry or verdict rule changes.
