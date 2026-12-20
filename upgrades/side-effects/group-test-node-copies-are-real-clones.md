# Side-Effects Review — Group: test fixtures make a real clone of the Node program on a Mac

**Version / slug:** `group-test-node-copies-are-real-clones`

**Change class:** capability — ladder: not applicable: no config flag, test fixtures make a real clone of the Node program on a Mac where they wrote a full copy

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/helpers/cloneFile.ts with its test, tests/helpers/recoverySlotReuse.ts, and seven recovery test files | test-node-copies-are-real-clones.md | the changed tests and the helpers' importers through Turns; receipt named in the description |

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

- **Searched:** every use of `COPYFILE_FICLONE` in tests, src and scripts
- **Found:** none found: no earlier change notes that the option does not clone on a Mac
- **Differs:** the copy is made by the system's own tool, which does clone

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations is asked to read this carrier on 2026-12-20. Its answer is named in the pull request's description.
