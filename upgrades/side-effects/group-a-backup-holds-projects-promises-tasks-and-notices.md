- **Harm:** When these files of an agent are lost or damaged, its projects, promises, tasks and open notices are gone for good, although there are backups. The copy that goes to a second computer at night did not hold them either.
- **Smallest change:** four more names in the list of what a backup holds. After a restore the promises count as a new list, and the answer says that the agent must be restarted.
- **Left out on purpose:** every file that is blocked, how often a backup is made, how many are kept, the second copy on another computer, and the documents, which are blocked on purpose and get a way of their own.

# Side-Effects Review — Group: a backup now holds projects, promises, tasks and open notices

**Version / slug:** `group-a-backup-holds-projects-promises-tasks-and-notices`

**Change class:** correction — corrects: observed: on 27 December 2026 no backup of an agent held its projects, its promises, its task list or its open notices — surface: the backup an agent makes and restores

## Summary of the change

BackupManager.ts: four names in the default list; after state/commitments.json was copied back, a side file is written that lets the store of promises take a new identity at its next start. routes.ts and backup.ts say that the restart is needed.

## Composition

The single member is upgrades/side-effects/a-backup-holds-projects-promises-tasks-and-notices.md, with its plain record upgrades/side-effects/a-backup-holds-projects-promises-tasks-and-notices.eli16.md and its release fragment upgrades/next/a-backup-holds-projects-promises-tasks-and-notices.md.

## Decision-point inventory

None. A fixed list of names and one fixed step after a copy.

## 1. Over-block

None is added. Nothing that was in a backup leaves it.

## 2. Under-block

What was promised, noted or closed after the last backup is not in it.

## 3. Level-of-abstraction fit

Simplest sound route: the default list, so that every agent has it without a setting.

## Framework generality

No framework difference. The backup reads files of the agent; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## 4. Signal and authority

None is added. Who may restore is as before, and a restore is still refused while sessions run. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model takes part.

## 5. Interactions

A restore also puts these four back to the time of the backup on an agent that still works. Every restore makes a backup first, so the later state is not lost, but it is not merged. A promise that was kept after the backup can be reminded of once more, and a new promise can get a number that was already given after the backup.

## 6. External surfaces

A backup lists four more files. The answer of POST /backups/ID/restore has two more fields, restartNeeded and next. The command line prints one more line after a restore.

## 7. Multi-machine posture

Each machine backs up its own four files. After a restore the promises get a new identity, so the other machines read them anew instead of missing what comes next.

## 8. Rollback cost

Revert the commit. Backups that already hold the four files can still be restored; the older code copies every file a backup lists.

## Conclusion

What an agent is working on can be brought back from a backup, as it stood when the backup was made. With a second computer that holds after the loss of the first one too. Four more files per backup. For a new agent this is a few kilobytes; it grows with the projects and promises an agent keeps.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The next backup after the installation holds the four files. The side file is replaced by the first save of the promises.

## Evidence pointers

tests/unit/backup-manager.test.ts, tests/unit/CommitmentTracker-verify-batches-saves.test.ts, tests/integration/backup-second-copy-routes.test.ts. Four more files per backup. For a new agent this is a few kilobytes; it grows with the projects and promises an agent keeps.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. None of the four files is blocked, and nothing that is blocked was opened.
2. First reading: back with one repair. In an empty folder nothing would have said that the restored promises are older, and other machines would have missed later ones. A restored list now takes a new identity; its first save writes the identity and the real number together.
3. A running agent keeps promises, projects and notices in memory and would write over the restored files. The answer of a restore now asks for the restart.
4. Notices do not go out again after a restore. A promise settled after the backup can be told once more.
5. One older case from another change still expected a backup without the promises. A joined run with other changes showed it. Its expectation was corrected; no program line changed.
6. To be looked at after the installation: the project list of a real backup, restored into an empty folder and compared by number and check value.
