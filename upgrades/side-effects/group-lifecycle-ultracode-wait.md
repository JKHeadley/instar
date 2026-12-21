# Side-Effects Review — Group: the lifecycle test's ultracode wait polls at its normal pace and says how far the spawn got

**Version / slug:** `group-lifecycle-ultracode-wait`

**Change class:** correction — corrects: observed: the lifecycle test's ultracode case timed out twice on 20 December (Studio main 27e1199a, M5 #4876), and its wait passed a label where the poll interval goes, so it polled about every millisecond — surface: one end-to-end test

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| tests/e2e/lifecycle.test.ts | lifecycle-ultracode-wait.md | the test file |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: a test's wait and its failure message.

## Signal vs authority
No authority added.

## Multi-machine posture
None.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the run logs for this case
- **Found:** 2 timeouts (20 Dec 2026, Studio and M5)
- **Differs:** the timeout names the stage reached

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.
