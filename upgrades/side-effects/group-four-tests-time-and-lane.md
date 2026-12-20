# Side-Effects Review — Group: four tests that cost full runs time or went unseen

**Version / slug:** `group-four-tests-time-and-lane`

**Change class:** correction — corrects: observed: four tests cost full runs time or went unseen: the signed release candidate test ran in no lane and failed 2 of 9 cases unnoticed, the package test packed the product twice (35 of its 38 s), two queue cases polled real files about 840 times (32 of 51 s), and the constitution packaging case packed more than 9,700 files to check seven (13 to 49 s) — surface: those four test files, the reviewed publish-step fixture and one line of the signed candidate document

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/unit/signed-candidate-release.test.ts, its publish-step fixture and one line of docs/signed-npm-candidates.md | release-test-runs-in-unit-lane.md | one screen of the composed commit through Turns; receipt named in the description |
| tests/unit/package-completeness.test.ts | package-test-reads-modes-from-the-list.md | one screen of the composed commit through Turns; receipt named in the description |
| tests/unit/host-test-runner-semaphore.test.ts | semaphore-test-fewer-simulated-polls.md | one screen of the composed commit through Turns; receipt named in the description |
| tests/unit/standards-registry-asset.test.ts | registry-tarball-small-folder.md | one screen of the composed commit through Turns; receipt named in the description |

Each member keeps its own record with its decision points and its rollback. pack1d's own record declares the capability class with no ladder; this group declares one correction class for all four.

## Decision points
- **Shared files:** none. No two members change the same file.
- **Why together:** Ladder Operations and the Chief of Staff agent made the four one change on 2026-12-20, so that they take one full run, not four. Each was screened alone and passed before the group was formed.
- **Base:** main at the cut, the commit's only parent. The members were merged onto it in the order of the table, without a conflict.
- **Before READY:** one non-author read of the combined change, then one focused screen with every member's test and the eleven test-tree checks.
- **Failure terms:** the first screen failure removes the failing member, a second splits the group.

## Self-action
unbounded-self-action: none; no new controller, loop or timer, and no source file changes.

## Signal vs authority
No authority added. Tests only, plus one fixture and one document line.

## Multi-machine posture
Not a verifier change. Each test runs on whichever machine runs the suite.

## Rollback cost
Revert the commit, which undoes every member.

## Seen before

- **Searched:** each member's own Seen before section, and earlier groups of test-only changes
- **Found:** #4207 (2026-12-02) added the release candidate test outside every lane; groups of independent test changes travelled together before, for example #4503 and #4504 (2026-12-09)
- **Differs:** none of those changes these four tests

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Each member was read on 2026-12-20; the answer on the combined change is recorded in the pull request's description.
