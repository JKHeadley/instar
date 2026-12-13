# Side-Effects Review — Alone re-run budget counts files, 6 per verify

**Version / slug:** `rerun-budget-per-file`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a named retry spent one budget unit per failed test, so one file with 3 failed tests used the whole shared budget of 3 and main adc2966c went red on three timing flakes that were refused a re-run — surface: Local Verify isolation re-run budget (orchestrator rerunPhase, LOCAL_VERIFY_LIMITS.isolationRerunBudget)`

Tier 1, reversible constant and one-line cost change. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

The shared alone re-run budget of one verify now counts files on every path: a named retry costs the number of files it re-runs, as the whole-file re-run already did. The budget moves from 3 to 6 files. It was the same constant as the per-lane cap (`isolationRerunMaxFiles: 3`, more than 3 failed files in a lane is a real break); that cap is a different rule and stays 3, so the budget gets its own constant `isolationRerunBudget: 6`.

## Decision-point inventory

- `rerunPhase` in `src/localVerify/orchestrator.ts` — modify — the named retry cost is `named.size` (files), and the budget starts at `isolationRerunBudget`.
- `LOCAL_VERIFY_LIMITS` in `src/localVerify/policy.ts` — modify — new `isolationRerunBudget: 6`; `isolationRerunMaxFiles` keeps its per-lane meaning.
- `validateRecord` in `src/localVerify/record.ts` — modify — the cap on named recovery counts named files (at most 6) instead of named tests (at most 3); each entry still names at most 3.
- named selection in `rerunPhase` — modify — a file with more than 3 failed names takes the whole-file re-run.
- `local-verify-flake-rerun` in `src/testing/selfActionRegistry.ts` — modify — the model and its bound use the new budget (6 files × 3 runs = 18).

## 1. Over-block

None added. Fewer re-runs are refused: up to 6 files per verify, and a file with many failed named tests is no longer refused for its test count.

## 2. Under-block

A real failure could be re-run more often before it reports, but a re-run that fails again is still a real failure, so no red result becomes green without a pass alone. A file with more than 3 failed named tests takes the whole-file re-run at cost 1 (a record entry names at most 3 tests), as every file did before named retries existed. The record validator's cap moves from at most 3 named tests in all to at most 6 named files, so a record this code writes is never invalid; an older verifier reading a newer record with more than 3 named tests treats it as invalid, which only means a re-verify. The per-lane real-break threshold of 3 failed files is unchanged.

## 3. Level-of-abstraction fit

The budget is the orchestrator's own per-verify counter; the change keeps it there and gives it its own constant instead of overloading the per-lane cap.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adjusts a bound on an existing check; it adds no new authority.

## 4b. Judgment-point check

The cost is an enumerable count of files. No judgment is added.

## 5. Interactions

- Worst case per verify rises from 3 to 6 files re-run alone, at most 18 solo runs with import-related three-pass files, each bounded by the lane deadline. A full verify takes longer only when several files fail.
- The `budget` refusal for named retries stays in the code; with a per-file cost it matches the existing per-file budget check in `decideIsolationRerun`.
- The quarantine refusal on main is untouched.
- `docs/specs/local-verify-merge-authority.md` still describes the cap of 3 for the whole verify; the per-lane part of that text stays true, and this note records the budget of 6.

## 6. External surfaces

None. Audit events keep their names and fields.

## 7. Multi-machine posture

Machine-local: the budget lives inside one verify run on whichever machine runs it.

## 8. Rollback cost

Revert the commit and ship the normal patch update. No state or data migration.

## Conclusion

The smallest change that stops one multi-test file from spending the whole re-run budget, plus the ordered raise to 6. Ready for independent review and the coordinator's focused screen.

## Screen

CONCUR at 91438ad9; this tree differs only in tests/unit/localVerify/orchestrator.test.ts (three assertions), no src change, so the concur holds per Chief 054496e4. Screen by Turns: failed files alone first, then the full screen.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 91a2e973-b095-4751-9538-c151ed5df4d6, harm-only, one round: "Both specs now match the code: 6 files per verify, at most 3 named tests per file, and at most 3 failed files per lane. I found no new verdict harm."
