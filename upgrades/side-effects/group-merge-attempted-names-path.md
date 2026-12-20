# Side-Effects Review — Group: the merger's merge-attempted line names the path that merged

**Version / slug:** `group-merge-attempted-names-path`

**Change class:** capability — ladder: not applicable: no config flag, the merger's merge-attempted audit line also records the path, floor, check rollup and any hand-off proof

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/monitoring/GreenPrAutoMerger.ts: act() takes `via` ('tick' by default, 'hand-off' from the Local Verify hand-off call) and the merge-attempted audit line adds via, floor, rollup and, when present, proof and expectedBaseSha; tests/unit/green-pr-local-floor.test.ts adds a tick case and a hand-off case | merge-attempted-names-path.md | the touched test file and the importers of GreenPrAutoMerger.ts through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: audit fields only.

## Signal vs authority
No authority added.

## Multi-machine posture
Per-machine audit file, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** readers of the merge-attempted line in src, tests and scripts
- **Found:** one test counts the lines; nothing reads their fields
- **Differs:** the line now says which path merged

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. On e1109cfe they verified the bundle, parent f8b0d0d5, tree df16a19b and the code diff, and found that both act call sites label the route correctly, the runner arguments and gates are unchanged, the rollup is the target's snapshot and the tests cover both routes (b9c90360). Their stated limits: the event records an attempt, so completion is read from the result, and the proof and expectedBaseSha values on a hand-off were checked by inspection only.
