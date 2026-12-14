# Side-Effects Review — Group: guard anchor test split by writer, last verified main kept through a lease change, docs coverage guide sections, stacked on group 47 (b04ccc5c)

**Version / slug:** `group-guard-split-main-green-b04ccc5c`

**Change class:** correction — corrects: observed: a late successful check replaced a newer verified main after the merge coordinator regained its lease, in the signed landing fixture on 4d39a70b — surface: main verification history and credit (src/localVerify/LocalVerifyService.ts, src/localVerify/serviceSeams.ts); the other members change only tests; the docs member changes one guide page

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The last verified main stays in place when a late check of an earlier commit finishes after a lease change | main-green-lease-order.md | Mini run on this code: unit 601 of 601, integration 114 of 116 with two cases skipped by their own platform condition, end to end 62 of 62, none failed |
| The slowest guard anchor test file is split by writer into three files with a shared helper; the original file is removed | guard-anchor-test-split-by-writer.md | Mini run on this code: the three new files, 742 of 742, none failed, every test title of the original file kept |
| The contributor checks guide documents two commands, so the docs coverage check passes | docs-coverage-command-floor.md | Mini run on this code: every test that names the docs coverage script or the guide pages, unit 125 of 125, integration 3 of 3, none failed |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Stacked one deep:** this group sits on group 47's head (b04ccc5c), which shares no path with it; its union trace covers every source, test and script path from main 4d39a70b to this tree, group 47's included.
- **Members screened alone on main:** each was screened on main 4d39a70b; group 47's members share no path with them, so the screened code is unchanged here.
- **Removed file:** the original tests/unit/dangerous-command-guard-anchor.test.ts is removed by the split and stays removed in this tree.

## Self-action
unbounded-self-action: none; the coordinator only keeps a saved result longer when the order is uncertain, and the other members change tests and documentation. Group 47's members carry their own declarations: the inbox read only stops earlier, and the restore helper only narrows lock takeover.

## Signal vs authority
The coordinator's credit decision is unchanged in kind: a later verified commit still advances it; an earlier or unrelated result can no longer replace a newer one.

## Multi-machine posture
The merge coordinator runs on several machines; each gets this with its next install, under the usual install order, with no setting change.

## Rollback cost
Revert the commit; each member can also be reverted alone, since they share no path.

## Seen before

- **Searched:** each member's own Seen before section, main's history for main-green ordering fixes, and the earlier group records on main.
- **Found:** 2026-12-13, pull request 4689 protected a newer result only while it was on the coordinator's temporary credit list; the guard anchor test file had not been split before.
- **Differs:** this group keeps the newer result after a lease change too, and splits the slowest test file so its cases run in separate workers.

## Second-pass review

**Reviewer:** Small Failures (non-author), 14 Dec 03:35 PT, CONCUR on tree 3c4af8d3: its code paths against group 47's head are exactly the union of the three members' paths against main 4d39a70b, each file byte-equal to its member; the original guard anchor test file is absent; none of these paths is touched by group 47; the record's member table, stacking, removed-file and self-action statements match the trees.
