# Side-Effects Review — Group: the branch manager test fixture turns off git auto-maintenance

**Version / slug:** `group-branch-manager-fixture-maintenance-off`

**Change class:** capability — ladder: not applicable: no config flag, the change only turns off git auto-maintenance in one unit test fixture repo

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/unit/branch-manager.test.ts runs git config maintenance.auto false in its fixture repo before the commit, so no background maintenance touches .git/objects during the copies; no assertion changes | branch-manager-fixture-maintenance-off.md | a focused screen through Turns on the main it is cut on; receipt named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** the focused route once, no retry. Test only: no Pi check (Chief 8bcd96d4).

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** GIT_TEST_MAINT_AUTO_DETACH, maintenance.auto, branch-manager
- **Found:** #4659 (12 Dec, the env switch for every test)
- **Differs:** a repo-local setting that Apple git also reads

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for the branch-manager fixture change at 55e7b90b; a fixture and its copy were checked on Homebrew git 2.56.1 and Apple git 2.50.1 with global and system config off, and all four commits read the local setting and started no maintenance. The 03:26 failure stays unexplained and the #4787 report has no assertion line.
