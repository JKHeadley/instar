# Side effects: commitment sync pages never split a group of records sharing one change number

**Change class:** correction — corrects: observed: Studio commitment store 12 Dec 2026, 960 records share lastMutatedSeq 1 (758 KB) against the 256 KB sync page, so a pull from 0 served about a third and moved its cursor past the rest — surface: commitment replication to peers serves every record, and peers holding incomplete copies replay once

## Summary
`buildCommitmentsSyncPage` (src/core/CommitmentsSync.ts) serves records with `lastMutatedSeq > sinceSeq`, cut at a 256 KB page, and returns the highest seq served as the next exclusive cursor. When a page ended inside a group sharing one seq, the rest of that group was never served. It now takes whole seq groups: a page stops only between groups; a group that passes the page cap still ships whole up to MAX_TIED_GROUP_PAGE_BYTES (4 MB); a group of more than one record over 4 MB returns `tiedGroupTooLarge` with no records and the cursor unchanged (the pull loop in server.ts stops for that pass; an older peer simply asks again). A single oversize record ships alone as before.

Repair for copies already incomplete (Chief condition): the CommitmentTracker constructor re-mints `storeIncarnation` once when the store lacks `tiedPagingRepair: 1` and writes it to disk at once, before any sync handler can read the advert; if that write fails the old incarnation is kept (no repeated resets across restarts). New stores are born with the marker. Every peer then gets `incarnationChanged` and replays from 0 with the fixed paging. Fixing the cursor alone would leave today's copies incomplete, because their cursors already passed the skipped records.

Replica preservation (Identity hold, round 1): on an incarnation change the receiver no longer empties the replica. It keeps the previous rows readable, records the ids received under the new incarnation (`replaySeen`), and only when the replay reaches `done` drops rows the new incarnation did not re-send. A fence followed by a refused page or a failed fetch leaves the previous copy as it was, across restarts. A first contact (no replica) is unchanged.

## Behaviour change
- Sync pages may exceed 256 KB when a tied group needs it (Studio today: one 758 KB page for the seq-1 group, once).
- One replay from 0 per peer per machine after the update (Studio store 5.1 MB, served over several ticks at four pages per tick).
- replicationSeq and every record's lastMutatedSeq are unchanged.

## Over-block
A tied group over 4 MB of more than one record is never served and is retried every pass. No store has one today (largest group 758 KB); the refusal is visible on the page and does not advance.

## Under-block
None known: every page ends on a group boundary, so no record at or below the returned cursor is left unserved.

## Fit
Found by Identity in round 1 of the commitment archive review; the Chief ruled it a live coordination defect and its own car ahead of the archive (12 Dec 03:16 PT). It changes the serve side only; the wire shape gains one optional field.

## Self-action
The one-time incarnation re-mint runs once per store (guarded by a persisted marker) and causes one replay per peer; no loop, timer or retry is added.

unbounded-self-action: n/a. A one-time, marker-guarded re-mint at load; no recurring or self-triggered action is added.

## Signal and authority
Not applicable: no gate or decision changes.

## Data and state
commitments.json gains `tiedPagingRepair: 1` (written once at start). Peer replica files under state/commitment-replicas/ carry `replaySeen` while a replay runs; rows the owner no longer has are dropped when it completes (the same end state as the old wholesale replacement, without the empty window).

## Migration parity
No agent-installed files. The repair runs from the tracker's own load on update.

## Rollback
Revert the commit. Replicas stay complete; an older version ignores the marker.

## Screen
To run: tsc, lint, tests/unit/CommitmentsSync.test.ts (new: tied group past the cap, multipage replay over tied and distinct seqs, page stops before a tied group, group over the ceiling refused without advancing, single oversize record, a peer at the old high-water cursor replays to the full set after the repair, a fence plus a refused first page keeps a populated replica readable across a restart and drops only unsent rows at done, the repair is on disk before any ordinary save and a restart keeps it, one-time re-mint then stable, fresh store born repaired), tests/integration/commitments-sync-roundtrip.test.ts.

## Seen before

Searched: commitments sync paging skipped records | lastMutatedSeq tied cursor page cap (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: none found for this defect; nearest hits are tonight's Chief ruling log entries on commitment-store whole-file rewrites (12 Dec 2026) and the 2026-07-09 standby write hang memory, both about write cost, not paging
Differs: this fixes the sync page boundary and repairs existing incomplete replicas once; no earlier change touched commitment sync paging

## Second-pass review

**Reviewer:** Identity (echo-identity-and-security-levels), non-author, 12 Dec 2026 03:25 PT, CONCUR by source review on tree ca1f1b7e: "the repair commits the new incarnation and marker before advertisement, and the receiver keeps existing rows through a refused first page and across restart until replay finishes." Round 1 HOLD on the earlier tree (repair advertised before it was saved; the fence emptied a populated replica) is met here. Nothing run by the reader; the restart and refused-page tests go into the screen.
