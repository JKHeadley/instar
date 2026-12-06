# Group-aware change class — Plain-English Overview

> The one-line version: when the test line lands a tested group of up to ten changes as one step, the paperwork check now notes each change's own label instead of blocking the whole group.

## The problem in one breath

Every change to Instar has to carry one short label in its description saying what kind of change it is: a correction of something broken, a new capability, or a change with no behaviour difference. A merge-time check refuses any change without that label. Since the evening of 4 December, the test line tests changes in groups of up to ten and lands each group as one combined change. A group has no single label of its own and contains many more commits than one change normally does, so the check refused every group, even ones that had passed every test. One fully green group sat blocked, and with groups now the main path, nothing tested could land.

## What already exists

- **The label check** — at merge time it reads the one label line in a change's description and refuses the change if the line is missing, malformed, or wrong for what the change does. It also refuses a change with more than 50 commits of its own.
- **The test line's groups** — the verifier puts up to ten changes together on one branch named after the date and a group number, runs the full test suite once on exactly that combination, and lands it on main as one step. Each member change is then closed as landed through its group.
- **The merge tool** — besides the label check, it confirms that every required test result is present and green on the exact version being landed.

## What this adds

When the change being landed is a test-line group (its branch name has exactly the group shape and it lands on main), the label check no longer refuses. Instead it opens each member change, reads that member's own label, and writes down whether the label is present and valid or still owed. The merge record gets one line per member naming its label, or saying it is owed. The 50-commit limit does not apply to a group, because a group is many changes added together. Single changes are checked exactly as before.

## The safeguards

**A fake group name does not skip anything.** The branch name alone is not trusted. The merge tool treats a pull request as a group only when its branch lives in this repository and it was opened by the owner or the agent's own account. Anyone else who names a branch like a group is checked exactly like any other pull request, label rules included. And every group still needs the verifier's green test result on its exact version before it can merge.

**Nothing disappears silently.** A member whose label is missing or wrong is written into the merge record as owed, and the Small Failures project reports it, so the gap is visible after landing instead of blocking the landing.

**Single changes keep the full check.** Nothing about how ordinary changes are judged has changed, and their merge records read exactly as they did.

## What ships when

This is one small change to the merge tool and its label check, with its tests, shipped in one step. Until it is installed, the Throughput session posts each group's status under a limited, Chief-of-Staff-approved route. Undoing it is a plain revert.

## What you actually need to decide

Nothing new: this carries out the Chief of Staff's 4 December ruling, based on the owner's request to stop process hoops from blocking the merge path. The one trade it accepts is that a member with a wrong label can now land, recorded as owed rather than refused.
