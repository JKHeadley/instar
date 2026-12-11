<!-- bump: patch -->
## What Changed
Local Verify's alone re-run budget now counts files, not failed tests, and is 6 files per verify instead of 3. A named retry of one file costs one of the budget however many of its tests failed. This repairs the red main recorded on `adc2966c` by restoring the alone re-run of `tests/integration/timed-sync-log.test.ts`, `tests/integration/passkey-browser-fixture.test.ts` and `tests/integration/telegram-origin-test-groups.test.ts`, which were refused with `rerun-budget-spent`.

The signed record's cap on named recovery follows: at most 6 named files per record, each still naming at most 3 tests (it was at most 3 named tests in all). The budget is a new setting, `LOCAL_VERIFY_LIMITS.isolationRerunBudget`. The per-lane rule is unchanged: a lane with more than 3 failed files (`isolationRerunMaxFiles`) is still a real break and nothing in it is re-run.

## Why
On 10 December 2026, main `adc2966c` run 11663270: `tests/unit/codexCapabilities.test.ts` had 3 failed tests in one file. Its named retry cost 3, the whole shared budget, and it passed alone. The three integration files above then failed on timing and were refused a re-run, so main went red, and a red main holds every merge. Chief order 53556791.

## What Stays the Same
Each failed file still gets at most its one bounded re-run (or three for an import-related file), a file that fails alone again is still a real failure, and the quarantine, lane-exit and unreadable-history refusals are unchanged. A lane part that does not fit what is left of the budget is still refused whole.

## What to Tell Your User
Nothing needs telling. A few slow tests that fail only under load no longer turn the main line red and hold every merge when they pass on their own.

## Summary of New Capabilities
No new capability.

## Evidence
Focused cases in `tests/unit/localVerify/orchestrator.test.ts` (a file with 3 failed named tests spends 1 and another lane's failed file still gets its re-run; 4 failed tests in one file take the whole-file re-run, since a record entry names at most 3; 3 + 3 + 3 failed files re-run 6) and `tests/unit/localVerify/firstPartFlow.test.ts` (six re-runs across parts, a seventh refused). The self-action registry bound for `local-verify-flake-rerun` follows the new budget (18 solo runs). Not run by the author; the coordinator owns the test slots.
