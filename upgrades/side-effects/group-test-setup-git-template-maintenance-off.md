# Side-Effects Review — Group: every test git repo starts with auto-maintenance off

**Version / slug:** `group-test-setup-git-template-maintenance-off`

**Change class:** capability — ladder: not applicable: no config flag, the change only gives every test git repo a template that turns off git auto-maintenance

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/vitest-setup.ts sets GIT_TEST_MAINT_AUTO_DETACH=false and a per-worker git template (maintenance.auto=false, git's default exclude and description, an empty hooks folder) via GIT_TEMPLATE_DIR, both after its GIT_* strip, plus a guard test | test-setup-git-template-maintenance-off.md | the guard test and the setup's importers through Turns on the main it is cut on; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** the focused route once, no retry. Test setup only: no Pi check.

## Self-action
unbounded-self-action: none; none added: test setup only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** GIT_TEST_MAINT_AUTO_DETACH, GIT_TEMPLATE_DIR, maintenance.auto
- **Found:** #4659 (12 Dec, above the strip, never applied), bm1 (today)
- **Differs:** set after the strip; a template every git reads

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for tests/vitest-setup.ts and the guard test at 796c5773; the GIT_* strip stays unconditional and both settings are assigned after it, the guard checks both and keeps a real SafeGitExecutor init, and the merge with the audit-folder change is clean.
