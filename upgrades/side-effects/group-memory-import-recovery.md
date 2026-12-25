# Side-Effects Review — Keep imported memories during recovery

**Version / slug:** `memory-import-recovery`

**Change class:** correction — corrects: observed: on 25 December 2026 a full rebuild and a damaged database restart each lost one of two saved facts on main 02dc9ad1 — surface: imported memories and the existing restore command

## Summary of the change

1. **Harm.** The journal held import counts alone. A fresh database reconstructed from it on 25 December lost the imported fact. A full rebuild did the same. An absent file left zero facts. The four live stores were inspected read only. No current identifiers were missing in their journals.
2. **Smallest change.** Reuse remember, connect and forget records. Append only newly inserted items after all inserts succeed. A first check on an existing database records missing items and marks that database checked. Replay into a separate database when live records exist, then add missing rows in one transaction. Never empty the live tables.
3. **Left out.** The size limit, the timing of replay, new storage formats and rewriting older journal files. The evidence and vector tables on an existing database stay intact. Fresh recovery of evidence rows or embeddings is outside this correction.

## Decision points

Only an explicit boolean true requests full coverage. A missing or unreadable journal or a missing live fact or link stops that request. Incremental recovery adds records it can read. Startup sets a damaged database aside before opening its replacement. If the rename fails the error now reaches the caller.

## Side-effects questions

1. **Over-block.** A full check can refuse an older copy that lacks current data. Incremental recovery remains available.
2. **Under-block.** Reading identifiers alone cannot detect every stale value. A disk failure between an append and a database commit can still put the files out of step. This is not a distributed transaction.
3. **Level of abstraction.** SemanticMemory owns the journal, replay and integrity check. The HTTP route owns the default.
4. **Signal vs authority.** No heuristic decides whether to erase data. Existing rows are retained by construction, following docs/signal-vs-authority.md.
5. **Interactions.** The initial scan stores identifiers and streams the journal. Explicit checks use more memory while both graphs exist. The restore path keeps existing access times, confidence, privacy fields, evidence and embeddings. A duplicate import adds no journal entry.
6. **External surfaces.** POST /semantic/rebuild defaults to incremental import. There is no automatic caller of the full route in the shipped server, jobs, doctor or update scripts.
7. **Multi-machine posture.** Each machine checks its own journal and database. No data travels to a peer.
8. **Rollback cost.** Revert the change. Older readers understand the same journal entries. Reverting restores the unsafe default, so keep using explicit full false with an older server.

## Framework generality

The same database path serves every framework.

## Self-action

The check runs during an existing open and retries on a later open after a failure. It creates no timer or new job.

## 6b. Operator-surface quality

The existing error response says that the journal is incomplete and that nothing changed. A caller who supplies no mode gets the safer behavior.

## 6c. Delight the user

No screen changed. A missing recovery file can no longer quietly turn a full set of memories into an empty one.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop starts work on its own.

## Tests

On the Mini, the three changed test files on main failed in exactly the eight new cases. Six exercise the store and two use the HTTP pipeline. Tests cover damaged files, old imports, duplicate imports, unfinished last lines, erasure, failed writes, missing and incomplete journals, and the request default.

## Second-pass review

**Reviewer:** Ladder Operations, who did not write this change.

Independent readers flagged final lines without a newline, erasure, repeated edge scans and shared test state. The repair separates records, journals erasures, remembers the last removal position and seeds each HTTP test separately.

Ladder Operations found that a relationship under a second identifier rolled back the entire import. The repair skips a link when its identifier or its endpoints and relation already exist. Operations repeated the trial and confirmed that the missing fact now returns with one copy of the link.

## Constitution check

The final review checked 112 standards. Rules 57 and 78 raised two concerns about the same existing limit. Automatic recovery skips journals over 50 MiB and then requires a manual restore. One journal in use already measured 78.8 MB. An 80 MB synthetic replay took 5.94 seconds. S849 measures a larger replay separately before changing startup resource use. This change preserves imported facts in the journal and leaves that limit in place.
