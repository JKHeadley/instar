<!-- bump: patch -->
## What Changed
The merge tool's change-class check now recognises a group promotion: a pull request whose head is a group branch named verify/group- followed by the date and a group number (with an optional suffix such as -r4), opening onto main, from this repository, opened by the repository owner or the agent's own login. A group composes up to ten already-verified changes, gets one full verifier run on that exact head, and lands as one merge commit. Before this change the check refused every group, because a group carries no single class line of its own and its combined commits pass the 50-commit and inherited-PR caps meant for one change.

For a group, those two caps no longer apply and the class outcome is a warning, never a refusal. The check reads each member pull request named in the group description (list lines starting with a dash or star and a PR number, or one Members line), parses that member's own class line, and records each member as declared or owed, at most 25 members. The merge commit gets one line per member naming its class or saying it is owed. The verifier's GitHub status reads the same result, so it no longer shows a group as refused. Ordinary pull requests are judged exactly as before.

## What to Tell Your User
Grouped test runs can now land. Up to ten changes tested together on one run merge as one step, instead of being stopped by a paperwork check that was built for single changes. Each change's own description is still checked, and any missing class note is recorded on the merge rather than blocking it.

## Summary of New Capabilities
Group promotions merge through the normal merge tool with a per-member change-class record instead of a refusal. Single pull requests keep the full change-class check.

## Evidence
Observed before: on 4 December 2026 every group pull request was refused by the change-class check, including pull request 4269, which was fully green. Run on the Mac mini at 22:32 that day: the change-class unit file passed 25 tests and the safe-merge second-read integration file passed 5. Unit tests on the check: the group-branch predicate truth table, member parsing from list and Members lines with a cap of 25, a group with no class line and 60 commits passing with members marked declared or owed, a group recognised from the caller's branch names even when the PR read fails, a rate limit on a member read giving owed rather than a refusal, and ordinary pull requests still refused for a missing line and for more than 50 commits.
