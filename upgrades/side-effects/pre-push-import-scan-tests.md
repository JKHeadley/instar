# Side-Effects Review — end-to-end tests for the pre-push related listing's import-scan candidates

**Version / slug:** `pre-push-import-scan-tests`
**Date:** `2026-12-13`
**Author:** `Echo`
**Change class:** no-behaviour-change — this change extends one test file and adds its records; no production code, selector, cap, retry, script or hook changes.
**Side effects:** none outside the test run, because the new cases start the existing smoke runner with synthetic git and npx inside the same private temporary folder each test removes afterwards.
**Second-pass reviewer:** an independent read-only subagent session (agent a9264829), which wrote none of this change

This is a Tier 1 change: one existing test file extended plus records. No file under `src/`, `scripts/` or `.husky/` changes.

## Summary of the change

`tests/unit/scripts/pre-push-direct.test.ts` (on bef70c93) gains a describe block, `related selection with the import-scan candidates`, with four cases that run the real `scripts/pre-push-smoke.mjs`:

1. Transitive `.js` to `.ts` import: `src/core/widget.ts` changes; `src/core/barrel.ts` re-exports it as `./widget.js`; `tests/unit/core/widget.test.ts` imports the barrel as `barrel.js`; an unrelated `tests/unit/core/other.test.ts` imports a different source. Asserts the exact normalized argv of all three npx calls: the files-only listing carries `--changed <merge-base>` followed only by the reached test, and the collection and run name only that file. The unrelated test appears in no call. Discovery line `related selected 1 1 2`.
2. Setup dependency: `src/core/shared.ts` is imported by a reachable test and by `tests/setup/env.ts`. The scan returns no candidates, so the files-only listing carries `--changed <merge-base>` with no file filters. The hook still collects and runs exactly the two files the fixture listing returns, in that order.
3. and 4. A new fixture flag, `FIXTURE_CASE_LIST=malformed|missing`, makes only the second (case) listing write broken JSON or no report while exiting 0; the files-only listing is unaffected. Both modes exit 1, start no `vitest run`, print exactly one `PRE_PUSH_SMOKE_DISCOVERY` line (`related discovery-failed 1 1 unavailable`), and print the hook's actual warning, matched as a whole line: `could not determine the affected test set from Vitest JSON (...) — refusing a reassuring local pass.` with the parse error or the ENOENT message inside.

Fixture hardening: `smoke()` now drops every `FIXTURE_*` variable inherited from the outer environment, so only the values a case passes reach the synthetic npx; a stray outer value cannot make a case pass. The synthetic npx is still the first `npx` on PATH and logs every call, so a real npx would leave no call log and fail the argv assertions. The existing eight cases are unchanged.

## Inventory of the original tests and awareness notes

| Original | Status | Where / why |
|---|---|---|
| The eight existing cases in `pre-push-direct.test.ts` (direct selection x3, related selection x1, retry x2, preserved failure x2 as it.each) | carried | Unchanged; the only edits outside the new block are the inherited `FIXTURE_*` filter, a `discoveryLines` field, the `source()` helper and the new npx flag, none of which changes what the existing cases assert. |
| `relatedCandidateTests` unit cases in `pre-push-scope.test.ts` (reach, vi.mock, JSON, changed test, setup file, outside dirs) | carried | On main from Group 25 (#4676). Those check the helper alone; the new cases check the same rules through the real hook argv. |
| `reuses a single related scan in the smoke CLI` in `pre-push-scope.test.ts` | carried | Checks call order; the new cases add exact argv with candidates. |
| `upgrades/side-effects/pre-push-candidate-listing.md`, `upgrades/next/pre-push-candidate-listing.md` | carried | The behaviour record for the candidate listing; unchanged. Its performance figures are not restated or extended here. |
| `upgrades/side-effects/pre-push-direct-tests.md`, `upgrades/next/pre-push-direct-tests.md`, `docs/specs/pre-push-direct-tests.eli16.md` | carried | Records for the existing cases; unchanged. |
| Hook-level proof of a template-string or `createRequire` import (the candidate listing's named blind spots) | owed | Not covered here; the hook cannot see those edges and the record says so. |
| #3957 owed items listed in `pre-push-direct-tests.md` | owed | Untouched; this change does not retire #3957. |

## Seen before

- Searched: `tests/unit/scripts/` on bef70c93 for `relatedCandidateTests`, `--filesOnly`, `FIXTURE_`, `discovery-failed`; the Group 25 (#4676) `pre-push-candidate-listing` record; the `pre-push-direct-tests` record (2026-12-13).
- Found: 2026-12-13, Group 25 (#4676) added the candidate listing with helper-level tests in `pre-push-scope.test.ts`, but no hook-level test passes a candidate through to the listing argv. 2026-12-13, `pre-push-direct-tests` added the synthetic checkout used here; its only related case has no candidate (empty checkout). No test on bef70c93 drives a malformed or missing second listing that exits 0.
- Differs: these cases check the candidate filters and the setup-file fallback in the exact hook argv, and the fail-closed path when only the case listing is unusable.

## Decision-point inventory

- None added or changed. Tests only.

## 1. Over-block

None. No production code changes.

## 2. Under-block

None. The cases pin present behaviour: a change that drops the candidate filters, keeps them when a setup file is reached, or lets an unusable case listing pass would turn them red.

## 3. Level-of-abstraction fit

Same pattern as the existing cases: the real script end to end through its two external commands.

## 4. Signal vs authority compliance

No authority changes. The local smoke stays a signal; CI keeps merge authority.

## 4b. Judgment-point check

No judgment added.

## 5. Interactions

- The new cases write small source files into the private checkout; the static scan reads only that checkout (the runner's cwd).
- They depend on today's exact messages in `scripts/pre-push-smoke.mjs`; a deliberate wording change there needs these expectations updated.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable.

## 8. Rollback cost

Revert the test file edit and delete the records.

## Conclusion

Tests only, no behaviour change, no performance claim. Written and not run on the Studio (no tests, type checks or builds there). The four assumptions the cases rest on (the reached candidate, no unrelated candidate, the setup fallback to an empty candidate list, no static skip) were checked by one direct call of the library helpers on a throwaway folder; the cases themselves await the Mini screen.

## Evidence pointers

- `tests/unit/scripts/pre-push-direct.test.ts` (written, not run here).
- Mini screen targets: `tests/unit/scripts/pre-push-direct.test.ts`, `tests/unit/scripts/pre-push-scope.test.ts`, `tests/unit/scripts/pre-push-discovery-timing.test.ts`, `tests/unit/scripts/worktree-runtime-readiness.test.ts`.

## Second-pass review

**Reviewer:** independent read-only subagent (a9264829), non-author, 13 Dec 2026 about 12:42 PT. Traced all four new cases through the real `scripts/pre-push-smoke.mjs` and `scripts/lib/pre-push-scope.mjs` without running anything: resolution of the `.js` imports, no static skip, exact argv order, the realpath'd checkout, the setup-file fallback, the U+2014 dash and regex escaping, the ENOENT text and the single discovery line. One record fix asked (the existing case count is eight, not seven), applied. VERDICT: CONCUR.

## Verification

Execution is pending the Mini screen.
