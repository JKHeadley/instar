# Side-Effects Review — The Guard's Decision Tests Run With the Lookup Budget Out of Play

**Version / slug:** test-guard-decisions-off-the-clock
**Date:** 2026-12-20
**Author:** Echo, Small Failures (offered to and ordered by the Chief of Staff, a8fdb70f)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, two guard test files check the guard's decisions with its lookup time budget out of play

## Summary of the change

The built-in dangerous-command guard gives all its GitHub lookups one wall-clock budget of 4 seconds, counted from the start of the script. The budget must stay under the 5-second hook limit of the strictest engine, so the shipped value stays.
- New tests/helpers/guardWithoutLookupBudget.ts returns the rendered guard with that one number set to 3600. It throws unless it finds exactly one budget line, so a renamed or second budget fails the tests.
- tests/unit/dangerous-command-guard-gh-pr-merge-gate.test.ts: every behaviour case uses that copy.
- tests/unit/dangerous-command-guard-fail-closed.test.ts: the decision cases of the two inline copies use it. The two cases about the budget (its value, and a hung lookup cut off in time), the content checks and the end-to-end hook case keep the shipped text.
- The limits that end a hung guard process stay as they were (5 s and 10 s). The helper in the second file that had none gets the same 10 s for the copy without a budget. On a machine slow enough to hold a guard for 5 seconds the first file can still fail, then with no exit code in place of exit 124; no run has shown that.
- No expected value and no src file changes.

**Observed:** one screen receipt, 190101ac on 20 Dec 2026: 'ALLOWS when every check is SUCCESS' got exit 2 with "gh exit 124" after 3,620 ms, beside a full main check. The other cases in the file took 272 to 826 ms. The guard text and the test were the same bytes on the change and on its base. That machine load caused it is inferred; the budget is the only path in the guard to exit 124 with a lookup that answers at once.

## Decision-point inventory

None in the product. No test stops checking a decision.

## 1. Over-block

None.

## 2. Under-block

A guard whose own work became so slow that it used up the budget would no longer fail these decision cases. The shipped-text cases still bound the budget and the hung lookup. Before, a slow guard showed up here only as an unexplained refusal.

## 3. Level-of-abstraction fit

One helper, used by the only two test files that run the merge check.

## 4. Signal vs authority compliance

No authority change. The shipped guard is untouched.

## 5. Interactions

Cases that expect a refusal could pass before for the wrong reason, a budget that had run out. They can no longer do that.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** tests/ for commands that run the guard's merge check with a fake GitHub program.
- **Found:** the two files named above.
- **Differs:** the 15 December fix gave the hung-lookup measurement a stated margin; this removes the clock from cases that do not measure time.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
