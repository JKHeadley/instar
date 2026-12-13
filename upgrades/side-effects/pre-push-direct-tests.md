# Side-Effects Review — tests for the pre-push smoke direct selection and failed-file retry

**Version / slug:** `pre-push-direct-tests`
**Date:** `2026-12-13`
**Author:** `Echo`
**Change class:** no-behaviour-change — this change adds one test file and its records, and no production code, selector, cap, script or hook changes.
**Side effects:** none outside the test run, because the new tests start the existing smoke runner with synthetic git and npx inside a private temporary folder that each test removes afterwards.
**Second-pass reviewer:** Project Momentum (Codex)

This is a Tier 1 change: one new test file plus records. No file under `src/`, `scripts/` or `.husky/` changes.

## Summary of the change

Rebuild of the two owed test paths from PR #3957 (original head 98b314aa, base 8b44bb34) on Group 22 head 3eb03b1a. The timing part of #3957 is included in Group 22 as `pre-push-discovery-timing`; its record and the group commit name "its selector test and retry case stay owed". This change pays the part of that debt that still applies to today's code. It does not retire #3957.

New file `tests/unit/scripts/pre-push-direct.test.ts` starts `scripts/pre-push-smoke.mjs` in a disposable fixture with a synthetic `git` (fixed changed-file list, fixed 40-character merge-base) and a synthetic `npx` (a node script that logs every argv and writes the Vitest JSON the runner expects). No push, no real Vitest, no nested suite. The tests check command arguments, call counts and exit status. The selection cases also check the discovery counts.

Cases:

1. Shared verifier input (`src/localVerify/worker.ts`) with a unit and an integration test that exist, one changed test that no longer exists and one E2E test: direct mode, exactly the two existing tests listed and run, the missing file dropped, the E2E file deferred with its message, no `--changed` and no `--filesOnly`, two npx calls, exit 0.
2. Test-only change (two tests plus a markdown file): direct mode, exactly the two tests listed and run, no shared-input message, exit 0.
3. Test-only change of only an E2E file and a missing file: zero test files, npx never called, exit 0.
4. Product change outside the shared inputs (`src/core/narrow.ts`): related mode, one files-only listing with `--changed <merge-base>`, then the exact listing and run of the returned file, three npx calls, exit 0.
5. Failed-file retry: a first run with one failed file of two and exit 1 leads to exactly one retry, `vitest run --config vitest.push.config.ts tests/unit/a.test.ts` (the failed subset, relative to the checkout, with no reporter or report file). Retry exit 0 gives exit 0, retry exit 3 gives exit 3.
6. No-result failure: a first run with exit 7 whose report names no failed file, and one that wrote no report at all, both exit 7 with the "preserving original failure" warning and no retry (two npx calls).

## Original #3957 inventory (for the retirement reader)

Original tests and awareness notes on 98b314aa, each marked carried (already on main), ported (rebuilt here for today's code) or owed (not covered, still open).

Tests in `tests/unit/scripts/pre-push-direct.test.ts` (original, 8 cases, imported `scripts/lib/pre-push-direct.mjs`, which never landed):

| Original case | Status | Where / why |
|---|---|---|
| selects direct logic and both shared route checks without following the whole route fan-out | ported (current semantics) | Case 1. Today a shared input selects only the directly changed tests and defers related coverage to CI. The old expectation that two named route checks are always added (`local-verify-routes`, `local-verify-peer-routes`) is obsolete: no current code adds them. |
| does not use ignored inventory files to establish direct coverage | owed, obsolete selector | Today's runner has no tracked-file inventory filter. It uses the changed-file list and drops files that do not exist (Case 1). The tracked-only rule is owed with the old selector. |
| requires exactly the planned files and case counts on execution and retry | owed, obsolete selector | Today's runner does not reconcile the executed report against the planned files and counts. It reads the first report only for failed files and judges the retry by exit status. Owed with the old selector. |
| rejects opposite case-count changes even when the total is unchanged | owed, obsolete selector | Same reason: no per-file case reconciliation exists today. |
| keeps changed tests and the ladder audit in the smoke set | partly ported | Changed tests kept: Case 1 and 2. Adding `feature-ladders-coverage.test.ts` when `src/data/feature-ladders.json` changes is owed: no current code does it. |
| keeps the wiring checks while adding whole direct files up to the case cap | owed, obsolete selector | Today's runner skips the whole local smoke when over the case cap (existing tests in `pre-push-scope.test.ts`); there is no partial fill that keeps mandatory files. |
| uses the exact selection only when its inputs match the checked-out commit | owed, obsolete selector | Today's runner has no clean-checkout check. |
| falls back if the diff crosses product scope or a required wiring check is unavailable | partly ported | Product change takes the related path: Case 4 here, and `classifySmokeInputs` cases already on main in `pre-push-scope.test.ts`. Fallback when a wiring check file is missing or has no runtime import is owed with the old selector. |

Test in `tests/unit/scripts/worktree-runtime-readiness.test.ts` (original, 1 added case):

| Original case | Status | Where / why |
|---|---|---|
| requires the direct smoke retry to report the selected failed file and its executed test | partly ported, retry report owed | Ported: the retry runs once on just the failed file, with both outcomes (Case 5), and a first run with no failed-file result preserves its failure (Case 6). Owed: the original assertion that an empty retry report fails ("Direct smoke retry did not contain the expected files and case counts"). Today's retry requests no report and is judged by exit status only. These tests do not assert that an empty retry is correct, and the gate is unchanged. Its `PRE_PUSH_SMOKE_LISTING ... candidates=3` line expectation is carried in a new form by the Group 22 `PRE_PUSH_SMOKE_DISCOVERY` tests in `pre-push-discovery-timing.test.ts`. |

Awareness notes and records on 98b314aa:

| Original file | Status | Where / why |
|---|---|---|
| `docs/specs/direct-local-verify-smoke.eli16.md` | partly carried, rest owed | The timing paragraph is carried by the Group 22 `docs/specs/pre-push-discovery-timing.eli16.md`. The direct-selection paragraphs describe the obsolete selector and are owed with it. This change adds `docs/specs/pre-push-direct-tests.eli16.md` for the tests only. |
| `docs/specs/direct-local-verify-smoke.md` (spec) | owed | Describes the obsolete selector. Not carried. |
| `docs/specs/reports/direct-local-verify-smoke-convergence.md` | owed | Convergence of the obsolete spec. Not carried. |
| `upgrades/next/direct-local-verify-smoke.md` | partly carried, rest owed | Timing line carried by the Group 22 `upgrades/next/pre-push-discovery-timing.md`. Direct-selection text owed with the selector. This change adds `upgrades/next/pre-push-direct-tests.md`. |
| `upgrades/side-effects/direct-local-verify-smoke.md` | partly carried, rest owed | Timing part carried by the Group 22 `upgrades/side-effects/pre-push-discovery-timing.md`. Selector part owed. |
| `src/data/feature-ladders.json` entry `local-verify-direct-smoke` | owed | Names the obsolete selector. Not added: this change adds no production data. |
| Six trace and decision JSON files under `.instar/` | not carried | They record the original commits. This change writes its own trace. |

## Seen before

- Searched: git history of `tests/unit/scripts/` and `scripts/pre-push-smoke.mjs` on main, the #3957 head 98b314aa in the original pull request, and the Group 22 `pre-push-discovery-timing` record.
- Found: 2026-11-26, PR #3957 (98b314aa) added the original selector tests and the retry-report case, never landed. 2026-12-13, `pre-push-discovery-timing` (Group 22, 3eb03b1a) includes the timing part and lists these tests as outstanding. Main already has `reuses a single related scan in the smoke CLI` in `pre-push-scope.test.ts`, which checks the call order but not exact arguments, retry or exit status.
- Differs: these tests target today's runner, check exact argv, call counts and exit status, and cover the retry and no-result paths that no test on main covers. They assert nothing about the obsolete selector.

## Decision-point inventory

- None added or changed. Tests only.

## 1. Over-block

None. No production code changes, so nothing that passed before can now be refused.

## 2. Under-block

None. No production code changes. The tests pin the present behaviour, so a later change that widens the retry or drops the preserved failure would turn them red.

## 3. Level-of-abstraction fit

The tests drive the real script end to end through its two external commands, the same pattern as the Group 22 `pre-push-discovery-timing.test.ts` and `worktree-runtime-readiness.test.ts`, so they check the wiring and not just the helpers.

## 4. Signal vs authority compliance

No authority changes. The local smoke stays a signal and the shared verification keeps sole merge authority.

## 4b. Judgment-point check

No judgment added.

## 5. Interactions

- The synthetic `npx` writes only inside the fixture's temporary folder, and the runner's own report folders are removed by the runner.
- The tests depend on today's exact messages and argument order in `scripts/pre-push-smoke.mjs`. A deliberate change there will need these expectations updated.

## 6. External surfaces

None. No routes, config, stored state, messages or telemetry.

## 7. Multi-machine posture

Not applicable. Tests only, nothing replicated.

## 8. Rollback cost

Delete the test file and records. No state or migration.

## Conclusion

Tests only, narrow, matches today's runner. The tests were written and type checked but not run in this rebuild. The focused screen is pending.

## Evidence pointers

- `tests/unit/scripts/pre-push-direct.test.ts` (written, not run in this rebuild; narrow `tsc --strict` over the file passed, and the full project `tsc --noEmit` passed).
- Focused screen targets: `tests/unit/scripts/pre-push-direct.test.ts`, with `tests/unit/scripts/pre-push-discovery-timing.test.ts`, `tests/unit/scripts/pre-push-scope.test.ts` and `tests/unit/scripts/worktree-runtime-readiness.test.ts` alongside.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 03125838e9. I compared the fixture commands and assertions with the Group 22 runner and scope helpers. The synthetic commands record the selected paths, distinguish listing from execution and exercise success, failure and absent first reports without a push. The retry checks only the failed subset and exit status. The original selector and independent proof of retry execution remain open in #3957. No production or gate changes. Execution is pending.
