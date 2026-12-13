# Side-Effects Review — How verification keeps evidence when an error report is incomplete

**Version / slug:** `local-verify-reporter-input-tests`
**Change class:** no-behaviour-change — Seven unit cases cover the private summary and raw copy for valid and unusable reporter inputs. Only tests and records change.
**Side effects:** upgrades/side-effects/local-verify-reporter-input-tests.md covers tests/unit/localVerify/failureEvidence.test.ts and records only.
**Second-pass reviewer:** One Decision Card

## Seen before

Searched: local-verify-failure-diagnostics-coverage.md, failureEvidence.test.ts and local-verify-failure-diagnostics.test.ts on bef70c93.
Found: 2026-12-13, Group 23 checked a real zero alongside a positive count.
Differs: The unit cases call captureProcessExit, serialize and keepRawReports with synthetic data. They check the recorded exit, count, message, copied contents and skip reason.

## Decision points

The private summary of a failed check shows an unexpected error count only when a valid report gives a positive number. Seven new tests check what happens when a report is missing, unreadable, malformed, unsupported, invalid or valid. They also check that readable reports retain their original bytes, including a confirmed zero.

Over-blocking risk is limited to test assertions about the recorded fields. A new summary format may require updating the tests. The tests do not diagnose every cause of a missing report or classify new states. Existing test helpers isolate each case. No production interaction, external interface or installed file changes.

## Signal vs authority

The tests observe the current contract. The verifier decides the outcome exactly as before.

## Self-action

unbounded-self-action: n/a. Only in-memory examples are exercised. They cannot start work or request retries.

## Multi-machine posture

Each test uses isolated synthetic inputs with no shared machine state.

## Rollback cost

Revert the test changes and records. No migration or state repair is needed.

## Original coverage inventory for #3739

1. failureEvidence.test.ts named text masking was ported in Group 28 and process masking in Group 19.
2. Masking before tail truncation was ported in Group 19.
3. The masking fault test was ported in Group 24.
4. Process tails and a confirmed zero in the raw copy were ported.
5. Seven reporter inputs are covered here. Explicit states for unavailable, missing and malformed reports remain owed.
6. Failed-suite context was ported. Exclusion of unrelated passing suites from raw copies remains owed.
7. Successful process output exclusion was ported.
8. The byte budget was ported under the current design.
9. orchestrator.test.ts covers a working and throwing logger in Group 27.
10. Retained process and suite context was ported.
11. Retained reporter counts and messages were ported.
12. Missing reporter behavior in the orchestrator belongs to the separate Group 30 integration change.
13. tests/helpers/verificationDiagnosticsFixture.ts was ported in Group 23.
14. tests/integration/local-verify-failure-diagnostics.test.ts was ported in Group 23.
15. tests/e2e/local-verify-failure-diagnostics-alive.test.ts was ported in Group 23.
16. src/data/awareness/local-verify-failure-diagnostics.md was ported in Group 23 and updated in Group 28.
17. Original records were carried by Group 19.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 12:25 PT: CONCUR on the seven reporter-input cases (test-only, the summary never invents a reporter count, raw copies stay byte-exact).
