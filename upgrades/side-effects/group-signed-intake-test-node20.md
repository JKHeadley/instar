# Side-Effects Review — Group: the signed history test runs on Node 20 again

**Version / slug:** `group-signed-intake-test-node20`

**Change class:** correction — corrects: observed: one test on main failed in GitHub's Node 20 jobs because it calls a function that Node 20 does not have, while the package supports Node 20 — surface: the test makes its four promises with a small local helper

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| the signed local history intake test | signed-intake-test-node20.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the test's history, `withResolvers` in src, tests and scripts on main, and the two failed job logs
- **Found:** 2026-12-20 #4850 (added the test with these calls)
- **Differs:** this is the first change to the test since it was added

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
