# Side-Effects Review — Group: test git repos start with auto-maintenance off

**Version / slug:** `group-test-setup-git-template-maintenance-off`

**Change class:** capability — ladder: not applicable: no config flag, the change only gives test git repos made with the default test template a setting that turns off git auto-maintenance

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/vitest-setup.ts sets GIT_TEST_MAINT_AUTO_DETACH=false and a per-worker git template (maintenance.auto=false, git's default exclude and description, an empty hooks folder) via GIT_TEMPLATE_DIR, both after its GIT_* strip, plus a guard test; the #4476 strip test also allows exactly those two names at their exact values | test-setup-git-template-maintenance-off.md | the guard test, the strip test tests/unit/vitest-setup-git-env-strip.test.ts and the setup's importers through Turns on the main it is cut on; receipts named in the description |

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

**Reviewer:** Scaling the Test Line (non-author), 2026-12-19. Source review and an isolated probe passed for cl1e 9663f3f1 (Scaling 298535b0): the strip test accepts this worker's own template folder and rejects a well-formed sibling folder, a missing slot, an extra GIT_PREFIX and a wrong maintenance value; the 84-file screen selection and both merge previews were verified. Source and probe only; the focused screen is separate.
