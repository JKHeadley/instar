# Side-Effects Review — A missing error report leaves the count unknown

**Version / slug:** `local-verify-missing-reporter-test`
**Change class:** no-behaviour-change — An integration test exercises a failed process that omitted its error report. Only the test fixture, its test and records change.
**Side effects:** upgrades/side-effects/local-verify-missing-reporter-test.md covers tests/helpers/verificationDiagnosticsFixture.ts, tests/integration/local-verify-failure-diagnostics.test.ts and records only.
**Second-pass reviewer:** One Decision Card

## Seen before

Searched: local-verify-failure-diagnostics-coverage.md, failureEvidence.test.ts and local-verify-failure-diagnostics.test.ts on bef70c93.
Found: 2026-12-13, Group 23 checked a real zero alongside a positive count.
Differs: The integration case runs the verifier with a synthetic child that omits only its own error report. It checks the failed exit, private error output, raw lane copy, confirmed zero on the unit lane, cleanup and logs.

## Decision points

A test process can stop after its last test passes and before it saves the number of unexpected errors. A new integration test checks that verification still fails and keeps the reason for the crash. It also checks that the missing report stays absent while a different process in the same run has a saved report showing zero errors.

Over-blocking risk is limited to test assertions about the recorded fields. A new summary format may require updating the tests. The tests do not diagnose every cause of a missing report or classify new states. Existing test helpers isolate each case. No production interaction, external interface or installed file changes.

## Signal vs authority

The tests observe the current contract. The verifier decides the outcome exactly as before.

## Self-action

unbounded-self-action: n/a. The test uses only the existing fixture and its temporary directory. It starts no new verification or retry.

## Multi-machine posture

Each test uses isolated synthetic inputs with no shared machine state.

## Rollback cost

Revert the test changes and records. No migration or state repair is needed.

## Original coverage inventory for #3739

1. failureEvidence.test.ts named text masking was ported in Group 28 and process masking in Group 19.
2. Masking before tail truncation was ported in Group 19.
3. The masking fault test was ported in Group 24.
4. Process tails and a confirmed zero in the raw copy were ported.
5. Zero and positive counts are covered. Missing, unavailable and malformed input coverage belongs to a separate change.
6. Failed-suite context was ported. Exclusion of unrelated passing suites from raw copies remains owed.
7. Successful process output exclusion was ported.
8. The byte budget was ported under the current design.
9. orchestrator.test.ts covers a working and throwing logger in Group 27.
10. Retained process and suite context was ported.
11. Retained reporter counts and messages were ported.
12. Missing reporter coverage is ported here through the real orchestrator in integration. There is no new state field.
13. tests/helpers/verificationDiagnosticsFixture.ts was ported in Group 23.
14. tests/integration/local-verify-failure-diagnostics.test.ts was ported in Group 23.
15. tests/e2e/local-verify-failure-diagnostics-alive.test.ts was ported in Group 23.
16. src/data/awareness/local-verify-failure-diagnostics.md was ported in Group 23 and updated in Group 28.
17. Original records were carried by Group 19.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 12:24 PT: CONCUR on the missing-reporter regression (test-only, a missing reporter file keeps the count unknown, a real zero is read only from the raw copy).
