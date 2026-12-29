# A backup now holds projects, promises, tasks and open notices: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 no backup of an agent held its projects, its promises, its task list or its open notices — surface: the backup an agent makes and restores

Tier 1. Runtime file: src/core/BackupManager.ts, src/server/routes.ts, src/commands/backup.ts, site/src/content/docs/reference/cli.md. Test file: tests/unit/backup-manager.test.ts, tests/unit/CommitmentTracker-verify-batches-saves.test.ts, tests/integration/backup-second-copy-routes.test.ts.

- **Harm removed.** When these files of an agent are lost or damaged, its projects, promises, tasks and open notices are gone for good, although there are backups. The copy that goes to a second computer at night did not hold them either.
- **Smallest change.** Four more names in the list of what a backup holds. After a restore the promises count as a new list, and the answer says that the agent must be restarted.
- **Left out on purpose.** Every file that is blocked, how often a backup is made, how many are kept, the second copy on another computer, and the documents, which are blocked on purpose and get a way of their own.
- **Over-block and under-block.** Over-block: none is added. Under-block: documents are still in no backup; that is a change of its own.
- **Failure.** If one of the four files does not exist, the backup leaves it out, as with every other name in the list.
- **Does the server wait?** No. The copy is made in a separate thread, as before.
- **Layer and authority.** None is added. Who may restore is as before, and a restore is still refused while sessions run. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine backs up its own four files. After a restore the promises get a new identity, so the other machines read them anew instead of missing what comes next.
- **External surfaces.** A backup lists four more files. The answer of POST /backups/ID/restore has two more fields, restartNeeded and next. The command line prints one more line after a restore.
- **Rollback.** Revert the commit. Backups that already hold the four files can still be restored; the older code copies every file a backup lists.
- LIVE: on with the installation

## Seen before

- **Searched:** the list of what a backup holds, everything that is blocked, the way back, and how each of the four files is read and replaced.
- **Found:** none of the four was in the list and none is blocked. All four are finished files that are written whole and then put in place; no database is among them.
- **Not a repeat:** jobs with their programs and the trust list joined the backup before. These four were not among them.
- **Honest limit:** a backup lies on the same disk as the agent. Against the loss of that disk only a copy elsewhere helps: the nightly one on a second computer, or one a person keeps. An agent on one computer without such a copy still loses these files with its disk. Tested with a made-up agent in an empty folder, not with a broken computer. To be looked at after the installation: the project list of a real backup restored into an empty folder and compared with the original by number and check value.

## Constitution check

One completed run on the draft of the record on 27 December 2026 at 19:53 Pacific, 113 standards, five possible points:

- **A conclusion that said too much (Verify the State, Not Its Symbol):** correct. The draft said that the work survives the loss of the only disk, but a backup lies on that disk. The record now says what is true: it helps when files are lost or damaged, and against a broken disk only together with a copy elsewhere, such as the nightly one on a second computer.
- **The restart is left to somebody (No Manual Work):** a restore has always needed it, because the agent keeps its state in memory; until now nothing said so. A restore is refused while sessions run, and it is started by a person or an agent who reads the answer. A restart by the program itself changes how every restore works and is a decision of its own.
- **Older promises come back (Close the Loop):** that is what a restore does. No promise disappears without a trace: the state before the restore is saved first, a promise that was settled is at most asked about once more, and other machines read the list anew.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation, with an owner: the project list of a real backup, restored into an empty folder and compared by number and check value.
- **Records of several people (An Agent Always Serves a Team):** the right to restore is unchanged and belongs to whoever runs the agent. The restore puts the files back where they were, with the same rights to read them; nobody sees more than before.

## Framework generality

No framework difference. The backup reads files of the agent; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
