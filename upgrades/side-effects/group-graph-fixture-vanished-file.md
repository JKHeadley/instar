# Side-Effects Review — Group: the graph live fixture survives a file deleted during its copy

**Version / slug:** `group-graph-fixture-vanished-file`

**Change class:** correction — corrects: observed: one full run failed because a file was deleted while the graph live fixture copied the built program — surface: the fixture retries its copy and names the file when a built file disappears after it was listed

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/helpers/conversation-graph-frozen-dist.mjs and its test file | graph-fixture-vanished-file.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of conversation-graph-frozen-dist.mjs and the recorded full runs since 2026-12-01
- **Found:** 2026-11-10, temporary native helpers were left out of the copy; 2026-11-29, a build that changes during the copy is retried
- **Differs:** the first removed the names only after each file had been read, and the second did not cover a file that is gone, so a deletion after the listing still stopped the fixture

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
