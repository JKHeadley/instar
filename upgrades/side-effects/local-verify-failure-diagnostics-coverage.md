# Side-Effects Review — tests and agent note for the landed local verify failure diagnostics

**Version / slug:** `local-verify-failure-diagnostics-coverage`
**Date:** `2026-12-13`
**Author:** `Echo (Project Momentum rebuild helper, #3739 coverage port)`
**Second-pass reviewer:** Project Momentum (Codex)

**Change class:** no-behaviour-change — This change adds an integration test, an end-to-end test, their shared fixture and an agent awareness note for the local verify failure diagnostics that landed in #4669, and it changes no production code.
**Side effects:** upgrades/side-effects/local-verify-failure-diagnostics-coverage.md (this file): new test files and one new awareness entry only, no production, route, config, policy or migration change, synthetic data in temporary folders

## Seen before

Searched: PR #3739 original head bf8a2dd1, the #4669 group commit 33eff130 on main (src/localVerify/failureEvidence.ts, orchestrator.ts and their unit tests), src/data/awareness/failed-verification-evidence.md, and the earlier rebuild records from 2026-12-13.
Found: 2026-11-24 #3739 wrote these four files against its own interface (diagnostics[] with reporter states); 2026-12-10 #4563 landed raw lane-report copies; 2026-12-13 #4669 landed the process-exit capture (processFailures) and closed #3739 as carried for code only, naming these four paths as owed
Differs: the four files are ported to the landed interface (named failures in failures[], process tails in processFailures only when no failing file explains the exit, unhandled count only when above zero, raw reports in .local-verify-reports/) instead of #3739's diagnostics[]; nothing in production changes

## Summary of the change

- `tests/helpers/verificationDiagnosticsFixture.ts`: the real orchestrator and real filesystem seam run in a temporary home; Git and npm are controlled, and each lane runs a real owned one-shot child (`node owned-lane.mjs`) that writes a vitest-shaped JSON report and an unhandled-errors file. Modes: `pass`, `suite` (unit file-level failure from a hook that never initialized, unhandled count 1, native stderr, exit 1) and `crash` (every file passes, e2e exits 1 with native stderr and unhandled count 1). The suite-slot hold, leftover reaper, unit transcript writer and host sampler are turned off so nothing outside the temporary home is touched or signalled.
- `tests/integration/local-verify-failure-diagnostics.test.ts`: suite mode keeps the hook message in `failures`, no unit process entry, and byte copies of the raw report and reporter file (0600); crash mode keeps the e2e stderr tail and `unhandled: { count: 1, messages }` in `processFailures`, no entry for lanes that exited 0, and a raw `unit.errors.json` reading 0 (a known zero); pass mode keeps no checkout. The temporary report folder is gone in every case, the kept list names the failed checkout, the capsule is 0600 and within FAILURE_EVIDENCE_BYTES, and the verifier logs hold none of the native text.
- `tests/e2e/local-verify-failure-diagnostics-alive.test.ts`: production `buildLocalVerifyService` peer path runs the real orchestrator with the fixture; the record is a failure, the capsule and raw reporter copy keep the native text after service shutdown, and `GET /local-verify/peer-status` answers 200 without it.
- `src/data/awareness/local-verify-failure-diagnostics.md`: complements Failed Verification Evidence (not repeated): processFailures for every failed step, the raw copies folder, how to read zero versus unknown, and an honest masking scope (process output, labels and unhandled messages masked for recognized formats; named test text and raw copies not masked; the checkout stays private).

## Inventory of the original #3739 tests and awareness notes

Each item from head bf8a2dd1, marked carried (on main unchanged in intent), ported (rewritten to the landed interface, with where) or owed (no counterpart yet; a gap reported, no production change made).

1. failureEvidence.test.ts "masks recognized credentials across assertion, process, suite and reporter evidence": ported in part by #4669 (step label, output tails, unhandled messages). Owed for assertion and suite text: landed `capture()` stores test names, file paths and messages unmasked, and raw report copies are unmasked.
2. failureEvidence.test.ts "masks before taking a diagnostic tail and omits oversized input": ported by #4669 (masks before cutting a tail; keeps nothing of one unbroken over-window line).
3. failureEvidence.test.ts "omits raw text if credential masking throws": owed. The landed code relies on scrubForStore failing closed; no failureEvidence test forces a scrubber fault.
4. failureEvidence.test.ts "preserves process failure tails and an exact zero reporter count": process tails ported by #4669 (npm ci, lint, e2e exit tests). The exact zero is ported here through the raw reporter copy (integration crash test), because the landed capsule records an unhandled count only above zero.
5. failureEvidence.test.ts it.each "keeps reporter state distinct" (unavailable, missing, malformed, present 0, present 2): present above zero ported by #4669 and here; present 0 ported here through the raw copy. Owed: the landed capsule cannot tell unavailable, missing and malformed apart (all leave no `unhandled` field); only the presence and content of a raw copy separates them.
6. failureEvidence.test.ts "retains raw failed-suite context without retaining an unrelated passed suite": the failed-suite context is ported here (raw unit.json copy holds the hook message). Owed in intent: #4563's raw copies keep the whole report, passing suites included, by design.
7. failureEvidence.test.ts "never copies successful process output": ported (#4669 captures only a non-zero or signalled exit; the integration crash test asserts no entry for lanes that exited 0).
8. failureEvidence.test.ts "keeps the original summary allowance independently of diagnostics and bounds escaped UTF-8 JSON": ported by #4669 with a changed design (one 64 KB budget, named failures ahead of process entries; UTF-8 bound and full-budget tests).
9. orchestrator.test.ts "preserves the failed verdict when capture throws and logger failure is false/true": the false case is carried (existing capture-throws test). Owed for the true case: the landed capture catch blocks call `seams.log` without a guard, so a throwing logger there is not covered.
10. orchestrator.test.ts "keeps raw process stderr and suite context after failure cleanup": ported by #4669 (non-unit lane exit test) and here (integration suite and crash tests).
11. orchestrator.test.ts "keeps raw reporter counts and messages before deleting lane reports": ported here (integration crash test `unhandled: { count: 1, messages }`, suite test raw reporter copy) and in #4669 unit tests.
12. orchestrator.test.ts "keeps raw missing reporter state as unknown rather than zero": owed. No landed capsule field; not asserted for a run without a reporter.
13. tests/helpers/verificationDiagnosticsFixture.ts: ported here.
14. tests/integration/local-verify-failure-diagnostics.test.ts (2 tests): ported here (3 tests).
15. tests/e2e/local-verify-failure-diagnostics-alive.test.ts: ported here.
16. src/data/awareness/local-verify-failure-diagnostics.md: ported here, rewritten for the landed behaviour.
17. Other #3739 records (ELI16, upgrades/next fragment, side-effects, decision, trace for `local-verify-failure-diagnostics`): carried by #4669 under the same slug.

## Decision-point inventory

None. Tests and an awareness entry only.

## 1. Over-block

Nothing can block: no gate or production path changes.

## 2. Under-block

Not applicable. The owed gaps above are reported, not closed.

## 3. Level-of-abstraction fit

The fixture follows the existing `local-verify-first-part-report-lifecycle` pattern (production service, controlled spawn) and the real orchestrator seams.

## 4. Signal vs authority compliance

The awareness note is signal: it says where diagnostics live and that they never decide a verdict.

## 5. Interactions

The new awareness entry sits beside `failed-verification-evidence.md`, whose "unit process diagnostics" clause is narrower than the landed behaviour; the new entry names every step and does not repeat the older text. Test children run only `node` on a script in the temporary home.

## 6. External surfaces

One more Feature notes paragraph in agent instructions. No route, config or message.

## 7. Multi-machine posture

Not applicable: tests and instruction text.

## 8. Rollback cost

Revert the commit; no state.

## Evidence pointers

- Focused screen: tests/integration/local-verify-failure-diagnostics.test.ts, tests/e2e/local-verify-failure-diagnostics-alive.test.ts, tests/unit/awareness-entry-registry.test.ts (entry format).
- Tests written, not run (Token Pacing rule). `tsc --noEmit -p tsconfig.json` result is in the commit note.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 9547bafb. The fixtures use temporary files and owned child processes. The integration checks distinguish a failed suite from a process that fails after passing tests and check cleanup on success. The lifecycle test uses the verifier service and its status route. The awareness note distinguishes masked process output from private raw reports. Production behavior is unchanged. The additional differences recorded in the inventory remain open for review. Execution is pending.
