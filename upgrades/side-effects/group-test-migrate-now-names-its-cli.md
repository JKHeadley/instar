# Side-Effects Review — Group: the migrate --now test names its own Claude program

**Version / slug:** `group-test-migrate-now-names-its-cli`

**Change class:** capability — ladder: not applicable: no config flag, the migrate --now test names its own stand-in for the Claude program

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/e2e/migrate-defers-child-process.test.ts: the `--now` case names a stand-in program | test-migrate-now-names-its-cli.md | the changed test file through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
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

- **Searched:** this file's history on main and GitHub's finished runs on main since 2026-12-12
- **Found:** 2026-12-19 #4823 made the child's error visible; the cause stayed
- **Differs:** this removes the dependence on the host

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations is asked to read this carrier on 2026-12-20. Its answer is named in the pull request's description.
