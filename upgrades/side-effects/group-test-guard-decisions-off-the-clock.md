# Side-Effects Review — Group: the command-guard decision tests no longer depend on the lookup time budget

**Version / slug:** `group-test-guard-decisions-off-the-clock`

**Change class:** capability — ladder: not applicable: no config flag, two guard test files check the guard's decisions with its lookup time budget out of play

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/helpers/guardWithoutLookupBudget.ts and two dangerous-command-guard unit test files | test-guard-decisions-off-the-clock.md | the two changed test files through Turns; receipt named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the guard's test files and their time limits
- **Found:** two files whose decision cases ran the shipped guard against its own lookup clock
- **Differs:** the decision cases run an untimed copy with an outer limit; the shipped-text and timing cases are unchanged

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations passed the change on 2026-12-20 (7e23f673). This record was added after that review; no reviewed file changed.
