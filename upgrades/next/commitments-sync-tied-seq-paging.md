<!-- bump: patch -->
## What Changed
Commitment replication between an agent's machines could leave a peer's copy permanently incomplete. Pages are cut at 256 KB and the cursor moves past the highest change number served; when many records share one change number (every record from before replication existed has number 1), a page ended in the middle of that group and the next request skipped the rest. On the Studio 960 records share number 1, so a fresh peer received about a third of them. Pages now end only between change numbers: a group that shares one number ships whole, even past 256 KB, up to 4 MB; a single group over 4 MB is refused without moving the cursor. Each store also re-mints its replication identity once on the first start after this update, so every peer that already passed the skipped records replays from the start and ends up complete.

## What to Tell Your User
If your agent runs on more than one machine, each machine's view of the others' older promises becomes complete. Nothing to do.

## Summary of New Capabilities
None.

## Evidence
Studio commitments.json on 12 Dec 2026: 4,011 records, 960 with lastMutatedSeq 1 totalling 758 KB; DEFAULT_SYNC_PAGE_BYTES is 256 KB and the cursor is exclusive on lastMutatedSeq. Found by Identity reviewing the commitment archive spec.
