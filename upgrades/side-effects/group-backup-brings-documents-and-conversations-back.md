# Side-Effects Review — Group: a backup also brings documents and conversations back

**Version / slug:** `group-backup-brings-documents-and-conversations-back`

**Change class:** correction — corrects: observed: on 27 December 2026, in a trial with invented documents, nothing in the program ever made the copy of the documents its own description promises, and in a trial on 28 December 2026 with an invented agent a restored backup brought no conversation back — surface: the backup an agent makes and restores

1. **Harm, one per member:** (1) When the documents of an agent are lost or damaged, they are gone, although there are backups. The nightly copy on a second computer does not hold them either. (2) An owner whose agent folder is damaged, or whose computer dies while a second one holds the nightly copy, gets the agent back without a single conversation. The backup said it was complete.
2. **Smallest change:** (1) Each backup brings one copy of the documents up to date, and the restore that exists merges it at the next start. LIVE: on with the installation. (2) The database that was already on the list for some agents is now on it for all. A restore adds the old messages and keeps what was said since. LIVE: on with the installation.
3. **Left out:** (1) Who may read, comment on or decide about a document, how documents travel between the computers of one agent, how a document is deleted, how often a backup is made, and what the online copy holds. (2) How often a backup is made, how many are kept, who may read or search a conversation, the layers of summaries and their switch, and what an online copy holds.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A backup now also brings the documents and their comments back | group-backup-brings-documents-and-conversations-back.md | upgrades/side-effects/backup-brings-documents-and-conversations-back.eli16.md |
| A backup now also brings your conversations and the search over them back | group-backup-brings-documents-and-conversations-back.md | upgrades/side-effects/backup-brings-documents-and-conversations-back.eli16.md |

The second member stands on the first; both change the list and the restore of the backup, `src/core/BackupManager.ts`, and the answer of a restore in `src/server/routes.ts`. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one brings the documents and their comments back, and one brings the conversations and the search over them back, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the copy a revert does. For the conversations a revert does, with the copy named above.

## Side-effects questions

1. **Over-block:** A shared document stays hidden on a new computer until that computer knows the team. A restore of conversations beside a damaged backup is refused for this one file.
2. **Under-block:** Invented history in a changed backup can be read; it gives no key, no right and no decision. A backup from before an erasure brings the erased messages back.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; a no of this computer always counts more than the copy. None is added; what a team member was given is not in the backup and must be given again. See docs/signal-vs-authority.md.
5. **Interactions:** Both belong to the same backup: the second is built on the first and was tested on it. While a restore runs, the copy is not touched. If the copy fails, the backup is made without it and the list of backups says why. If the conversations in a backup cannot be read, the present ones stay, everything else is restored, and the answer names the file and the reason.
6. **External surfaces:** The list of backups has one more field about the documents; The answer of a restore says one half sentence more: messages until the restart are missing.
7. **Multi-machine posture:** Each computer copies the documents it holds; a restore gives it a new count for its own rows. Each computer backs up the conversations it holds; nothing new travels but inside the nightly copy to the paired computer of the owner.
8. **Rollback cost:** revert the commit, or one member's files. The folder with the copy stays and is not read; rows a restore marked as hidden stay hidden. Put a copy of the present database of the conversations aside before restoring such a backup with the older code, because that code copies over it.

## Framework generality

The server and the backup do this for every engine. The server and the command line do this for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The copy of the documents, on 28 December 2026: exactly the three planned cases and one file that does not load by plan fail without the change, and all pass with it.
- The conversations in the backup, on 28 December 2026: exactly the three planned cases and one file that does not load by plan fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The merge pauses after every write and ends when the rows are in. A restore reads the backup once.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Projects, promises, tasks and notices joined the backup before; documents need a merge and not a copy over. The entry existed behind the switch for layered summaries, and a restore would have copied over everything said since.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the copy of the documents; one run for the conversations in the backup), every run completed; every point is answered in the member's record: One completed run for the copy of the documents on 27 December 2026 with three possible points, all are answered in its record, One completed run for the conversations in the backup on 28 December 2026 with four possible points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Documents come back with a backup

- **Harm:** When the documents of an agent are lost or damaged, they are gone, although there are backups. The nightly copy on a second computer does not hold them either.
- **Smallest change:** each backup brings one copy of the documents up to date, and the restore that exists merges it at the next start. No new address, no new command, no screen.
- **Left out on purpose:** who may read, comment on or decide about a document, how documents travel between the computers of one agent, how a document is deleted, how often a backup is made, and what the online copy holds.

### Summary of the change

documents/backup.ts: the sheet, the copy, and the way back. store.ts: takes one row back as history, without telling anybody; hides first and writes then; the old, never called pair of functions is gone. BackupManager, backupSnapshotJob and BackupSecondCopy call it at the four places where a backup is made, packed or restored. AgentServer.ts: writes the sheet, and merges in the first minute after a start.

### Decision-point inventory

One for each row, by fixed facts: was it readable at the backup, by its exact content; did only the owner read this document in every place it had; is that so here and now; does it really stand where it stood. No model is asked.

### 1. Over-block

On a new computer a shared document and a row of a team member come back hidden. A computer that knows the old one and holds the team’s signed record checks them by that and shows them. Every decision stays hidden. Restoring the same backup again shows what was hidden only because a key or a conversation was not known yet.

### 2. Under-block

Whoever can change the files of a backup can add history that reads as the owner’s own. It gets no authority: no key, right or decision comes from it.

### 3. Level-of-abstraction fit

Simplest sound route: the backup for the copy, because every way of making one ends there, and the store for the way back, because only it knows what this computer may read.

### Framework generality

No framework difference. The server and the backup do this; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The keys beside a backup count for the listed rows only and are not kept. A no of this computer always counts more than the copy. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

This change stands on the one that brings projects, promises, tasks and notices into the backup, and that one lands first. A restore of the files and the merge of the documents are two steps; between them the documents are as they were. Documents written after the backup stay, because the merge only adds. The change before this one says in the answer of a restore that the agent must be restarted; the agent can do that itself, and the same restart brings the documents.

### 6. External surfaces

GET /backups has one more field, documents: when they were copied last, why not since then, whether a restore is running, and how many rows came back readable, hidden or not at all.

### 7. Multi-machine posture

Each computer copies the documents it holds. A restore gives this computer a new count for its own rows, so other computers do not mix up its next ones with old ones. What another computer sends goes on being merged as before.

### 8. Rollback cost

Revert the commit. The folder with the copy stays and is not read. Rows that a restore marked as hidden stay hidden with the older code too.

### Conclusion

Documents come back with a backup, as something to read and never as something that was decided again. The server itself writes one small sheet before a backup. The copy is made where the backup is made, not on the thread that answers. The texts are links to the same file, so they take no second room on the disk. The nightly copy for a second computer is packed whole each night; there the documents take their packed size, for each of the three nights that are kept. A restore gives the server its turn after every write.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The next backup makes the first copy. The note that asks for the merge is removed when the merge is finished. No repeating of a finished merge.

### Evidence pointers

tests/unit/documents-backup.test.ts, tests/unit/documents-store.test.ts, tests/unit/backup-second-copy.test.ts, tests/integration/backup-second-copy-routes.test.ts, tests/e2e/documents-alive.test.ts. The server itself writes one small sheet before a backup. The copy is made where the backup is made, not on the thread that answers. The texts are links to the same file, so they take no second room on the disk. The nightly copy for a second computer is packed whole each night; there the documents take their packed size, for each of the three nights that are kept. A restore gives the server its turn after every write.

### Seen before

- **Searched:** the description of the documents, the store, the backup in all its ways, and every place that decides who may read a row.
- **Found:** a copy and a way back were described and half written, but nothing called them. Every row is signed by the computer that wrote it, and a new computer does not know the old keys, so the rows would have come back unread.
- **Not a repeat:** projects, promises, tasks and notices joined the backup in the change before this one. Documents were left out there on purpose, because they need a merge and not a copy over.
- **Honest limit:** a public key that lies beside a backup cannot prove where the backup came from. Whoever can change the files of a backup can put invented history into it. It can be read then, and nothing more. The copy on the same disk does not help when that disk is lost. Entered with an owner in the list of looks after an installation: a throwaway agent writes, comments, makes a backup and gets it back in a new folder.

### Constitution check

One completed run on the final record on 27 December 2026 at 21:27 Pacific, 113 standards, three possible points:

- **Invented history in a changed backup (Attributed Statements Trace to Their Source):** true, and named as the limit of this change, in the record and in the spec. What comes back that way is a text to read. It gives no key, no right and no decision, and nobody is told of it.
- **Decisions come back hidden (Boundaries Come From Governance):** on purpose, and asked for by the security reading. A decision counts only when the owner’s own phone is known on the computer that shows it. A decision shown beside a bundled key could be an invented one. The row itself is kept.
- **Three nights on the second computer (Judgment Within Floors):** the number stands in the nightly copy as it is today and is not changed here. The copy of the documents on the computer itself has no such limit: a document that is lost here stays in it.

### Second-pass review

**Reviewer:** Ladder Operations read the code, and Identity and Security Levels read it for security, both on 27 December 2026. Neither session wrote the change.

**Verdict:** PASS

1. Only a row that the server could read right before the backup, by its exact content, may be read again. A first draft took a missing entry in the list of hidden rows for a yes.
2. What counts is where the document really stands after the restore, not where the copy meant to put it. A document that stands elsewhere is not moved.
3. Who can read a conversation is asked after all its rows are noted, so sharing in between counts for every row.
4. A text leaves the copy only when every version that uses it was pruned. A first draft also dropped a text that was only lost.
5. A backup made while a restore runs leaves the copy as it is. While a restore cannot end, the copy stands still, and the list of backups says so.
6. A public key that lies beside a backup cannot prove where the backup came from. It lets history be read and gives no authority.
7. Two cases were also run on the version before the last repair, joined with main, on a Linux machine: both fail there, each on its own assertion, and the seven other cases of that file pass. They are "a conversation that is shared while the sheet is made counts as shared for every row in it" and "a backup made while a restore runs leaves the copy as it is".

Tier 1. Runtime file: src/documents/backup.ts, src/documents/store.ts, src/documents/service.ts, src/core/BackupManager.ts, src/core/backupSnapshotJob.ts, src/core/BackupSecondCopy.ts, src/server/AgentServer.ts, src/server/routes.ts, docs/specs/instar-document-viewer.md. Test file: tests/unit/documents-backup.test.ts, tests/unit/documents-store.test.ts, tests/unit/backup-second-copy.test.ts, tests/integration/backup-second-copy-routes.test.ts, tests/e2e/documents-alive.test.ts.

- **Harm removed.** When the documents of an agent are lost or damaged, they are gone, although there are backups. The nightly copy on a second computer does not hold them either.
- **Smallest change.** Each backup brings one copy of the documents up to date, and the restore that exists merges it at the next start. No new address, no new command, no screen.
- **Left out on purpose.** Who may read, comment on or decide about a document, how documents travel between the computers of one agent, how a document is deleted, how often a backup is made, and what the online copy holds.
- **Over-block and under-block.** Over-block: a shared document stays hidden on a new computer until that computer knows the team. Under-block: invented history in a changed backup can be read.
- **Failure.** If the copy of the documents fails, the backup is made without it and GET /backups says why. While a restore runs, the copy is not touched. While a restore cannot end, the copy stands still; GET /backups says "restoring". If a restore stops in between, it goes on at the next minute or the next start. Without a sheet of the server nothing new is marked as readable.
- **Does the server wait?** No. The merge runs beside the other work and pauses after every write.
- **Layer and authority.** None is added. The keys beside a backup count for the listed rows only and are not kept. A no of this computer always counts more than the copy. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer copies the documents it holds. A restore gives this computer a new count for its own rows, so other computers do not mix up its next ones with old ones. What another computer sends goes on being merged as before.
- **External surfaces.** GET /backups has one more field, documents: when they were copied last, why not since then, whether a restore is running, and how many rows came back readable, hidden or not at all.
- **Rollback.** Revert the commit. The folder with the copy stays and is not read. Rows that a restore marked as hidden stay hidden with the older code too.
- LIVE: on with the installation

### Seen before

- **Searched:** the description of the documents, the store, the backup in all its ways, and every place that decides who may read a row.
- **Found:** a copy and a way back were described and half written, but nothing called them. Every row is signed by the computer that wrote it, and a new computer does not know the old keys, so the rows would have come back unread.
- **Not a repeat:** projects, promises, tasks and notices joined the backup in the change before this one. Documents were left out there on purpose, because they need a merge and not a copy over.
- **Honest limit:** a public key that lies beside a backup cannot prove where the backup came from. Whoever can change the files of a backup can put invented history into it. It can be read then, and nothing more. The copy on the same disk does not help when that disk is lost. Entered with an owner in the list of looks after an installation: a throwaway agent writes, comments, makes a backup and gets it back in a new folder.

### Constitution check

One completed run on the final record on 27 December 2026 at 21:27 Pacific, 113 standards, three possible points:

- **Invented history in a changed backup (Attributed Statements Trace to Their Source):** true, and named as the limit of this change, in the record and in the spec. What comes back that way is a text to read. It gives no key, no right and no decision, and nobody is told of it.
- **Decisions come back hidden (Boundaries Come From Governance):** on purpose, and asked for by the security reading. A decision counts only when the owner’s own phone is known on the computer that shows it. A decision shown beside a bundled key could be an invented one. The row itself is kept.
- **Three nights on the second computer (Judgment Within Floors):** the number stands in the nightly copy as it is today and is not changed here. The copy of the documents on the computer itself has no such limit: a document that is lost here stays in it.

### Framework generality

No framework difference. The server and the backup do this; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: Every backup holds the conversations

- **Harm:** An owner whose agent folder is damaged, or whose computer dies while a second one holds the nightly copy, gets the agent back without a single conversation. The backup said it was complete.
- **Smallest change:** the database that was already on the list for some agents is now on it for all. Then a restore must not lose what was said since, so it adds instead of replacing. No setting, no address, no screen.
- **Left out on purpose:** how often a backup is made, how many are kept, who may read or search a conversation, the layers of summaries and their switch, and what an online copy holds.

### Summary of the change

conversationsBackup.ts (new): one copy from one moment, and the way back that adds. BackupManager.ts: the database and its log stand on the list for every agent; the restore hands them to the new file. backup.ts and routes.ts: the half sentence.

### Decision-point inventory

One, by a fixed rule: can the copy be read whole. No model is asked.

### 1. Over-block

While another program writes to the database for more than five seconds, a backup from the command line stops and asks to be made again. Half a copy would be worse.

### 2. Under-block

Messages erased with /forget come back when a backup from before that is restored. That was so for agents with layered summaries and now holds for all. Backups go by themselves after the last twenty.

### 3. Level-of-abstraction fit

Simplest sound route: the backup, because every way of making and restoring one ends there.

### Framework generality

No framework difference. The server and the command line do this; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who may see a conversation is no part of a backup. The rules for the owner and for team members are the same as before the restore; what a member was given is not in the backup, so a member finds nothing until it is given again. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

This change stands on the two that bring projects and documents into the backup. The layers of summaries name rows of this database; both come from the same backup, so the names fit. The backup made before every restore holds what was there.

### 6. External surfaces

The answer of a restore says one half sentence more: messages until the restart are missing. The command line says the same.

### 7. Multi-machine posture

Each computer backs up the conversations it holds itself. Nothing new travels between computers except inside the nightly copy that exists, to the owner’s own paired computer.

### 8. Rollback cost

Revert the commit. Backups made meanwhile hold the database, and the older code restores it by copying it over the present one, as it did before for agents with layered summaries. So after a revert, put a copy of the present database aside before restoring such a backup.

### Conclusion

A restored agent has its conversations again, and nothing that was said since is written over. Where the disk can share the parts of a file, a snapshot takes almost no room for the database. Elsewhere, for instance on many Linux computers, each snapshot is a full copy, and as before twenty are kept: up to twenty times the size of the database. The nightly copy is packed whole; as before three are kept.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing stays open. A restore either finishes or leaves the present file.

### Evidence pointers

tests/unit/conversations-backup.test.ts, tests/unit/context-layer-store.test.ts, tests/unit/SqliteRegistry-wiring.test.ts, tests/integration/conversation-search.test.ts, tests/e2e/trust-profile-restore-alive.test.ts. Where the disk can share the parts of a file, a snapshot takes almost no room for the database. Elsewhere, for instance on many Linux computers, each snapshot is a full copy, and as before twenty are kept: up to twenty times the size of the database. The nightly copy is packed whole; as before three are kept.

### Seen before

- **Searched:** the list of files in a backup, every way a backup is made (command line, server, before a restore, nightly copy), every way one is restored, and what else names rows of this database.
- **Found:** the entry existed behind the switch for layered summaries. A restore copied the file over the present one, so everything said since would have been gone. The database alone brings back every message and the search; the older message file is not needed.
- **Not a repeat:** projects, promises, tasks and documents joined the backup in the two changes before this one. Conversations were not in them.
- **Honest limit:** a backup on the same disk does not help when that disk dies. An owner with one computer is not protected from that by this change; one with a second paired computer is, by the nightly copy.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:35 Pacific, 113 standards, four possible points; one more below comes from an earlier run. An earlier run found a gap in the rollback; the record names it now.

- **The five seconds, and twenty and three copies (Judgment Within Floors, twice):** the wait concerns only a backup by command line while another program writes without a pause. A normal write takes far less; the one who asked is told at once to ask again, and the backups of the server itself do not wait at all. How many copies are kept is not touched by this change; it is as before.
- **Erased messages come back with a backup from before (Archiving May Never Mean Deleting):** right, and the record says it plainly to the owner and in the review. It holds for every backup of anything. Restoring one is a deliberate act, and such backups go by themselves after the last twenty.
- **Someone must try again or put a file aside (No Manual Work):** the agent makes and restores backups itself, so the owner does neither. The file put aside concerns only a revert of this change, done by whoever reverts it.
- **Is there a simpler way (Simplest Robust Route):** yes, and it was tried first: only the entry in the list. Then a restore would have copied an old database over everything said since. The new file is what prevents exactly that.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again.

**Verdict:** PASS

1. The copy from the command line is of one moment: nobody can write between the database and its log. The server's own way takes both in one step. An earlier version lost the log there; it was found in this reading, repaired, and a case holds it that fails without the repair.
2. The restore builds the result beside the present file and swaps it in at the end. If the backup cannot be read, the present conversations stay as they are and the answer says so.
3. A new home without names and with a short summary would have wiped out the name and the long summary of the backup. This was found in this reading and repaired; the case goes both ways.
4. Row numbers held elsewhere: the search by meaning keeps its own keys, and the saved layers find a message by its message number. Nothing outside depends on them.
5. The answer of the restore and the command line now say that messages until the restart are missing.
6. Only the database, its log and its shared-memory file are treated as one. A copy somebody left there under another name is not taken along and not swallowed.
7. Limits that stand in the record: a backup on the same disk goes with that disk; erased messages come back with a backup from before; without shared parts each snapshot is a full copy.
8. A file under the name of the database that does not begin like one is copied as it is and never opened: opening and closing it would have removed the log beside it. This was found in a run and repaired; I read that difference too.
9. The two places that open the database close it again in the same call, also after an error. The list of such places names the new file with this reason. Read by Ladder Operations, which also did not write the change.

Tier 1. Runtime file: src/core/conversationsBackup.ts, src/core/BackupManager.ts, src/commands/backup.ts, src/server/routes.ts. Test file: tests/unit/conversations-backup.test.ts, tests/unit/context-layer-store.test.ts, tests/unit/SqliteRegistry-wiring.test.ts, tests/integration/conversation-search.test.ts, tests/e2e/trust-profile-restore-alive.test.ts.

- **Harm removed.** An owner whose agent folder is damaged, or whose computer dies while a second one holds the nightly copy, gets the agent back without a single conversation. The backup said it was complete.
- **Smallest change.** The database that was already on the list for some agents is now on it for all. Then a restore must not lose what was said since, so it adds instead of replacing. No setting, no address, no screen.
- **Left out on purpose.** How often a backup is made, how many are kept, who may read or search a conversation, the layers of summaries and their switch, and what an online copy holds.
- **Over-block and under-block.** Over-block: a restore of conversations beside a damaged backup is refused for this one file. Under-block: a backup from before an erasure brings the erased messages back.
- **Failure.** If the conversations in a backup cannot be read, the present ones stay, everything else is restored, and the answer names the file and the reason.
- **Does the server wait?** The server copies the database and its log in one moment, as it does with its other databases. A restore takes a few seconds for a long history.
- **Layer and authority.** None is added. Who may see a conversation is no part of a backup. The rules for the owner and for team members are the same as before the restore; what a member was given is not in the backup, so a member finds nothing until it is given again. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer backs up the conversations it holds itself. Nothing new travels between computers except inside the nightly copy that exists, to the owner’s own paired computer.
- **External surfaces.** The answer of a restore says one half sentence more: messages until the restart are missing. The command line says the same.
- **Rollback.** Revert the commit. Backups made meanwhile hold the database, and the older code restores it by copying it over the present one, as it did before for agents with layered summaries. So after a revert, put a copy of the present database aside before restoring such a backup.
- LIVE: on with the installation

### Seen before

- **Searched:** the list of files in a backup, every way a backup is made (command line, server, before a restore, nightly copy), every way one is restored, and what else names rows of this database.
- **Found:** the entry existed behind the switch for layered summaries. A restore copied the file over the present one, so everything said since would have been gone. The database alone brings back every message and the search; the older message file is not needed.
- **Not a repeat:** projects, promises, tasks and documents joined the backup in the two changes before this one. Conversations were not in them.
- **Honest limit:** a backup on the same disk does not help when that disk dies. An owner with one computer is not protected from that by this change; one with a second paired computer is, by the nightly copy.

### Constitution check

One completed run on the final record on 28 December 2026 at 16:35 Pacific, 113 standards, four possible points; one more below comes from an earlier run. An earlier run found a gap in the rollback; the record names it now.

- **The five seconds, and twenty and three copies (Judgment Within Floors, twice):** the wait concerns only a backup by command line while another program writes without a pause. A normal write takes far less; the one who asked is told at once to ask again, and the backups of the server itself do not wait at all. How many copies are kept is not touched by this change; it is as before.
- **Erased messages come back with a backup from before (Archiving May Never Mean Deleting):** right, and the record says it plainly to the owner and in the review. It holds for every backup of anything. Restoring one is a deliberate act, and such backups go by themselves after the last twenty.
- **Someone must try again or put a file aside (No Manual Work):** the agent makes and restores backups itself, so the owner does neither. The file put aside concerns only a revert of this change, done by whoever reverts it.
- **Is there a simpler way (Simplest Robust Route):** yes, and it was tried first: only the entry in the list. Then a restore would have copied an old database over everything said since. The new file is what prevents exactly that.

### Framework generality

No framework difference. The server and the command line do this; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
