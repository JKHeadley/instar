# Side-Effects Review — Group: surface child stderr when migrate --now exits non-zero

**Version / slug:** `group-test-migrate-now-child-stderr`

**Change class:** capability — ladder: not applicable: no config flag, the migrate --now e2e test prints the child's stderr and stdout tail when it fails

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/e2e/migrate-defers-child-process.test.ts; carried unchanged from #4710 onto current main | test-migrate-now-child-stderr.md | the touched test files through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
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

- **Searched:** the e2e migrate tests and their failure output
- **Found:** no earlier change for this case
- **Differs:** adds diagnostics only

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for 62b2f9a5 (Ladder Operations 539e73e0): the carried test change equals #4710's patch; its screen required the built CLI so a skip could not count, and the build-enabled rerun passed 9 of 9 (Turns db65aaeb).
