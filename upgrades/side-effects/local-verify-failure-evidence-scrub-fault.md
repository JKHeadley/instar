# Side-Effects Review — unit test for failure evidence when credential masking throws

**Version / slug:** `local-verify-failure-evidence-scrub-fault`
**Date:** `2026-12-13`
**Author:** `Echo (Project Momentum rebuild helper, #3739 scrub fault coverage)`
**Second-pass reviewer:** Project Momentum (Codex)

**Change class:** no-behaviour-change — This change adds one unit test proving that the failure evidence of a local verify run withholds a process's step label, output and unhandled-error messages when the shared credential scrubber throws, and it changes no production code.
**Side effects:** upgrades/side-effects/local-verify-failure-evidence-scrub-fault.md (this file): one new unit test file and its records only, no production, route, config, policy, script or migration change, synthetic non-secret data in memory and nothing written to disk by the test

## Seen before

Searched: PR #3739 original head bf8a2dd1 (tests/unit/localVerify/failureEvidence.test.ts, "omits raw text if credential masking throws"), the #4669 group commit 33eff130 on main (src/localVerify/failureEvidence.ts and its unit test), tests/unit/durableSecretScrub.test.ts, and the 2026-12-13 #3739 coverage record (Group 22, commit 84c49027, not yet on main).
Found: 2026-11-24 #3739 tested a masking throw against its own interface; 2026-12-13 #4669 landed captureProcessExit relying on scrubForStore failing closed with no failureEvidence test forcing a fault; 2026-12-13 the coverage record listed this as inventory item 3, owed
Differs: the test is written for the landed interface (one processFailures entry, unhandled only above zero) and forces the fault inside the real scrubForStore try block through one pattern instance's exec, instead of #3739's own masking helper; nothing in production changes

## Summary of the change

- `tests/unit/localVerify/failureEvidence-scrub-fault.test.ts` (new, one test): spies on the `exec` of the first `DURABLE_SECRET_PATTERNS` regex instance (never `RegExp.prototype`), throwing only for inputs that carry a synthetic sentinel and calling the real `exec` otherwise. It runs the real `FailureEvidence.captureProcessExit` with a sentinel in the step label, stdout, stderr and one unhandled-error message, and asserts: the spy threw exactly four times (one per masked field, inside scrubForStore's try); each field equals the scrubber's real fail-closed marker `[REDACTED:scrub-error] (N chars withheld)` with the field's original length; `status`, `signal` and the unhandled count (2) survive; neither the sentinel, the thrown text nor any other raw fragment appears in the serialized evidence; the spy is restored in `finally` (including on a failed assertion) and the regex reads `RegExp.prototype.exec` again with no own property left; a clean capture afterwards keeps its text verbatim. The test is not concurrent.

## Inventory of the original #3739 tests and awareness notes

The 17 items of the #3739 coverage inventory (recorded with Group 22, upgrades/side-effects/local-verify-failure-diagnostics-coverage.md at commit 84c49027). This change pays item 3 only; every other item keeps the outcome that record gives it and none is claimed closed here.

1. failureEvidence "masks credentials across assertion, process, suite, reporter": unchanged (ported in part by #4669; owed for assertion and suite text).
2. failureEvidence "masks before tail, omits oversized": unchanged (ported by #4669).
3. failureEvidence "omits raw text if credential masking throws": ported here, for process evidence (step, stdout, stderr, unhandled messages), the only failureEvidence text that is masked on main. Named test text is not masked on main (item 1), so no masking fault applies to it.
4. failureEvidence "process tails + exact zero reporter count": unchanged (tails ported by #4669; zero ported via the raw copy by the coverage record).
5. failureEvidence it.each reporter states: unchanged (owed: unavailable, missing and malformed indistinguishable in the landed capsule).
6. failureEvidence "failed-suite context without passed suite": unchanged (owed in intent).
7. failureEvidence "never copies successful process output": unchanged (ported).
8. failureEvidence "summary allowance + UTF-8 bound": unchanged (ported by #4669, changed design).
9. orchestrator "verdict kept when capture throws, logger failure false/true": unchanged (false carried; true owed).
10. orchestrator "raw process stderr and suite context after cleanup": unchanged (ported).
11. orchestrator "raw reporter counts and messages before deleting reports": unchanged (ported).
12. orchestrator "missing reporter = unknown not zero": unchanged (owed).
13. tests/helpers/verificationDiagnosticsFixture.ts: unchanged (ported by the coverage record).
14. tests/integration/local-verify-failure-diagnostics.test.ts: unchanged (ported by the coverage record).
15. tests/e2e/local-verify-failure-diagnostics-alive.test.ts: unchanged (ported by the coverage record).
16. src/data/awareness/local-verify-failure-diagnostics.md: unchanged (ported by the coverage record). No awareness note is added or changed here: the test adds no capability.
17. Other #3739 records: unchanged (carried by #4669).

## Decision-point inventory

None. One unit test.

## 1. Over-block

Nothing can block: no gate or production path changes.

## 2. Under-block

Not applicable. The other owed items are left as reported.

## 3. Level-of-abstraction fit

The fault is injected at the lowest real point (one pattern's exec inside scrubForStore's try), so the real catch, marker and caller run unmocked.

## 4. Signal vs authority compliance

Not applicable: a test only.

## 5. Interactions

The spy is on a shared module-level regex instance. It is scoped to inputs carrying the sentinel, restored in finally, checked afterwards, and the file holds one non-concurrent test, so no other test in the same worker sees it.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: a test only.

## 8. Rollback cost

Revert the commit; no state.

## Evidence pointers

- Focused screen: tests/unit/localVerify/failureEvidence-scrub-fault.test.ts, with tests/unit/localVerify/failureEvidence.test.ts and tests/unit/durableSecretScrub.test.ts as neighbours.
- Tests written, not run (Token Pacing rule). Type check result is in the commit note.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 4d50c0ed2d. I checked the real masking and process exit paths against Group 23. The test forces four internal errors through one pattern instance with synthetic inputs. It checks all four withheld fields, retained exit metadata, absence of the original and thrown text, restoration in finally and a clean second capture. This covers only the process evidence portion of item 3. Execution is pending.
