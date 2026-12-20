# Side-Effects Review — Group: test databases skip the disk sync on every commit

**Version / slug:** `group-test-databases-skip-commit-sync`

**Change class:** capability — ladder: not applicable: no config flag, the shared test setup opens test databases in a lighter sync setting and no source file changes

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/setup/light-sync.cjs, its guard test, tests/helpers/realCommitSync.ts, tests/vitest-setup.ts and the five test files that keep the full setting | test-databases-skip-commit-sync.md | the setup's guard tests and tests of the affected stores through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review on which tests keep the full setting, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** tests/vitest-setup.ts and tests/setup for anything about sync, and `synchronous` in all tests
- **Found:** 2026-11-13, in tests/vitest-setup.ts: the Telegram origin time budgets were lifted for every test because healthy commits outlast them on a busy disk
- **Differs:** that change waits longer for the disk; this one stops most of the waiting

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations is asked to read this carrier on 2026-12-20. Its answer is named in the pull request's description.
