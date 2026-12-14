# Side-Effects Review — Group: each machine keeps a verified copy of the build it runs; the held-import test stops waiting on real drive flushes

**Version / slug:** `group-held-copy-and-held-import-test`

**Change class:** correction — corrects: observed: on 14 Dec 2026 the restore helper added in pull request 4428 read held-previous copies that no code created, and one graph held-import case reached its 120 s limit in a full main run — surface: a machine that loses its install folder on a development build can restore it; integration test time

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Each machine keeps a verified copy of the build it runs: a pass about 16 minutes after start and every six hours checks eligibility, skips on low space, a held lock or an unsettled install, and otherwise copies the live install into a held copy the restore helper can use, with at most three recorded attempts per build identity; update switch steps wait up to 5 s for the swap lock | held-in-service-copy.md | one changed unit file and ten unchanged files run for additional coverage, the held-copy routes integration file and the lifecycle end-to-end file on the Mini publisher's node; type check passed |
| The graph held-import integration test replaces real drive flushes with descriptor checks; this member changes no production code. On the Mini the file took 14.3 s before and 4.5 s after; that comparison is separate from the full-run timeout and does not prove its cause | graph-held-import-skip-real-flush.md | its test file on the Mini publisher's node; type check passed |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Stacked on group 56:** composed on group 56's head (pull request 4713), on main after it lands; neither member touches group 56's files.
- **Shared files:** the two members share no file.
- **Before READY:** the Mini publisher's own node ran every changed test file on the composed tree: unit 1400 of 1400, integration 5 of 5, end-to-end 3 of 3; the Laptop ran the 31 ratchet tests as their own command, 279 of 279; static checks passed.
- **Comment-only fix after the screens:** three '@silent-fallback-ok' comments in src/core/HeldInServiceCopy.ts, written by the member's author, so the gate's silent-fallback count stays 0; no code bytes change. Turns ran the static check, the type check, the 31 ratchet files and any test that reads the file as text on this tree.

## Self-action
unbounded-self-action: none; bounded: the held-copy pass runs about 16 minutes after start and every six hours, checks eligibility first and skips on low space, a held restore or swap lock, or an unsettled install; it copies at most three times per build identity with each attempt recorded before copying, and acts only on folders it made and recorded. The test member changes a test file only; the combined change does change production code.

## Signal vs authority
The pass makes a copy for the restore helper to use; it decides nothing about updates, sessions or merges. Its route reports state and grants nothing. The test member changes a test file only.

## Multi-machine posture
Each machine keeps its own held copy of its own build; nothing is shared or synced between machines. The test member is a test file only.

## Rollback cost
Revert the commit. The restore helper from pull request 4428 still reads a held copy already made, which is the intended use; setting monitoring.heldInServiceCopy.enabled to false stops future passes without a revert. No migration.

## Seen before

- **Searched:** src/ for code that creates a held-previous copy, the git history of the restore helper, and the history of the graph held-import test and its sibling
- **Found:** 8 Dec 2026, pull request 4428 added the restore helper that reads held-previous copies, which no code created; 11 Dec 2026, pull request 4578 made the same flush change for the sibling graph test
- **Differs:** the held copy is now made, bounded and verified; this graph test file now gets the sibling's flush change

## Second-pass review

**Reviewer:** Scaling, independent non-author, CONCUR on the corrected record. The restore helper can use retained copies after revert. The graph timing comparison does not establish the timeout cause.
