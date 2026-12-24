# Side-Effects Review — A check may repeat ten failed files alone, not six

**Version / slug:** `group-repeat-allowance-ten-files`

**Change class:** correction — corrects: observed: the check of main on 23 December 2026 (126956c6) stayed red with seven failed files, three repeated and passed, four never repeated because six is the limit — surface: how many failed files one check may repeat alone

## Three questions

1. **Harm removed, and how often:** TWO cases under the present limit, in two hours: 23 December 2026, 23:53 PT, and 24 December, 01:24 PT. A 48-minute and a 54-minute check of main ended red with files that were never repeated; main counted as suspect, and landings waited. Twelve older cases (24 November to 10 December) fell under the earlier limit of three.
2. **Smallest change:** one number, six to ten. A second, hard-written six in the record check is removed; it would have refused such a check as invalid. Two lines of product code.
3. **Left out on purpose:** twelve, because a record names at most ten repeated files and cuts the rest silently; the limit of six per part; any rule for kinds of failure; a longer time limit in the four tests.

## What is known and what is inferred

- Known: a file clears only by passing alone, so a real defect stays red.
- Known: a repeat took 5 to 11 seconds per file in that check; long files take longer.
- During an install only: a machine on the new version may send a result with seven to ten repeated files to a machine still on the old one. The old one refuses it as invalid and the check runs again. This ends when both are updated, minutes later.
- Known: on 24 December five repeats were used and five more were needed; ten is exactly enough. One further file failed alone as well there, on its own 10-second limit, so that check needed its own correction too.
- Not known: whether the files left out would have passed alone in those two checks.

## What changes

- `src/localVerify/policy.ts`: `isolationRerunBudget` is 10.
- `src/localVerify/record.ts`: the separate limit of six named repeats goes; the limit of ten entries on a record stays and covers it.
- `src/testing/selfActionRegistry.ts` and the spec name the new number; the bound itself is computed.

## 1. Over-block

None. Nothing that passed before is refused.

## 2. Under-block

An eleventh failed file still leaves its part without repeats, and more than six in one part still count as a real break.

## 3. Level-of-abstraction fit

The number stands in the one place all checks read.

## 4. Signal vs authority compliance

No new authority: the same proof, a pass alone, for more files.

## 4b. Judgment-point check

Invariant: a count with a fixed bound, tied to what a record can hold.

## 5. Interactions

The rule that a file repeated twice within 24 hours earns no credit for main sees every repeated file, because all ten fit on the record.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A finished change does not wait 48 minutes because one file too many was slow.

## Self-action
bounded: at most ten files per check, each once, or three times for a file related to the change; the registry computes the bound.

## Simplest robust route
simplestRobustRoute: this is it: one existing number, and one duplicate limit removed.

## 7. Multi-machine posture
machine-local BY DESIGN: each machine applies the number of its installed version; the case during an install is named above.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. No stored format changes; a record may name up to ten repeated files, as its own limit already allowed.

## Seen before

- **Searched:** 1133 kept run logs of one machine, 24 November to 23 December 2026; the comments and tests of both limits
- **Found:** 13 checks that lost their repeats to this limit, 12 of them under the old limit of three; one more on 24 December, after that search
- **Differs:** the earlier step raised three to six and left a second six in the record check.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
