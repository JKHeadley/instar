# Side-Effects Review — Group: what you taught your agent counts on all its computers, and a backup holds its jobs with their programs

**Version / slug:** `group-wishes-everywhere-and-jobs-in-the-backup`

**Change class:** correction — corrects: observed: on 26 December 2026 one computer of an agent had none of the wishes its person had taught it elsewhere, and did not know whom most conversations belong to; on 26 December 2026 the list of the built-in backup named the list of jobs, but neither the folder with their definitions nor the folder with their programs — surface: the block a new session reads at its start on a computer other than the one that learned it and the built-in backup

1. **Harm, one per member:** (1) An owner wants to speak with one agent and not care which computer answers. On 26 December 2026 the start block of a new session was compared on two computers of the same agent: the first gave all wishes its person had taught it, the second gave none, and for most conversations it did not say whom they belong to. The records had arrived there; nothing read them. (2) On 26 December 2026 the list of what the built-in backup saves was read next to the job files. It holds the list of the jobs, but not their definitions and not the programs they run. After a restore on a new computer every job would be listed, and each one would run into nothing. It was found by reading; no restore is known in which it happened.
2. **Smallest change:** (1) Two reads over records that are already there. LIVE: on with the installation, without a switch of its own. (2) The two folders go into the list that exists, through one filter, and the snapshot says in numbers what it left out.
3. **Left out:** (1) Approvals and everything that needs a verified person: they keep asking the local record. Nothing is copied into a local file. (2) Programs outside the folder of the agent are only counted. How often a backup runs and how many are kept is the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Approvals keep asking the record of the computer itself | group-wishes-everywhere-and-jobs-in-the-backup.md | upgrades/side-effects/wishes-everywhere-and-jobs-in-the-backup.eli16.md |
| Programs outside the folder of the agent are counted, not saved | group-wishes-everywhere-and-jobs-in-the-backup.md | upgrades/side-effects/wishes-everywhere-and-jobs-in-the-backup.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or measured, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Where two computers name different people for one conversation, nothing is said. A program whose content looks like a known kind of key is left out, even if it is only sample text. The snapshot counts it and the log names it.
2. **Under-block:** A file of wishes put back from an older copy counts as the newest word, so wishes recorded after that copy are withdrawn everywhere until they are said once more. A wish taken back within a quarter of a second of being learned can come back from another computer. The check knows the shapes of common keys. A plain line with a password in a script is not found and would be saved with it, in the folder where the script itself lies.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The owner of a conversation quoted from another computer opens nothing: it is marked as not verified, and every check of a person asks the local record. See docs/signal-vs-authority.md.
5. **Interactions:** the backup saves the file of wishes as before, and neither member reads what the other one adds. Without the exchange of records, or if it cannot be read, only the own file counts, as before. The blocked list of the backup and the checks on restore run before the new filter.
6. **External surfaces:** A line in the log says when a withdrawn wish could not be announced; The record of a snapshot has one more field, and new lines in the log name files left out.
7. **Multi-machine posture:** the first member is about this: each computer reads the records it already received, and a computer that was removed or suspended is not read. A withdrawn wish is announced in the record kind that exists. A backup holds the folders of its own computer only.
8. **Rollback cost:** revert the commit, or one member's files. Older code ignores the one new field in the record of a snapshot and the time at which a file of wishes was started. Snapshots made meanwhile restore with older code too.

## Framework generality

The start block is the same text for claude-code, codex-cli and gemini-cli, and the backup is made by the server; neither change looks at which one runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The wishes: with the new cases on the old behaviour 7 of 17 fail; with the change, joined with main, all 324 named files ran in two runs, with 4126 unit, 407 integration and 563 end to end cases passing and twelve skipped that main skips too. One case failed in the first run because the test itself was too early; with one added line in that test the whole file passes, 17 of 17.
- The backup: without the repair 48 of 52 cases of the test file pass and exactly four fail; with it, joined with main, all 883 cases of the 64 named files pass (726 unit, 99 integration, 58 end to end), taken over two runs. In the first of them one older case failed, because it removed a file too early for the new order; only that test changed since.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The agent knows its person on every computer, and it comes back whole from its own backup.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. At the start of the server one pass over the wishes this computer once sent announces each withdrawn one once. Both folders together add at most 20 MB to a snapshot, and one file at most 1 MB.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: five points for the wishes, three of them changed the code and two are answered in the text, three possible points for the backup, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: What a person taught the agent on one computer counts on all of them

- **Harm removed.** An owner wants to speak with one agent and not care which computer answers. On 26 December 2026 the start block of a new session was compared on two computers of the same agent: the first gave all wishes its person had taught it, the second gave none, and for most conversations it did not say whom they belong to. The records had arrived there; nothing read them.
- **Smallest change.** Two reads over records that are already there. A wish learned on another active computer appears in the start block, once, and a withdrawn one stays gone. Where a computer has no record of whom a conversation belongs to, the start block quotes what another one recorded, marked as not verified.
- **Left out on purpose.** Approvals and everything that needs a verified person: they keep asking the local record. Nothing is copied into a local file. The list of known people, old records without a proven sender, and conversations outside Telegram.

### Over-block and under-block

Where two computers name different people for one conversation, or the group is not known to the sender, nothing is said. A wish file that was lost and started anew takes nothing back elsewhere: it notes when it was started, and older wishes missing in it count as lost, not as withdrawn. Old records without a proven sender are not passed on, so for those a computer still does not know the person. A withdrawal on one computer also hides the same wish in the files of the others until it is learned again; its text stays there. That is wanted, but it lets one known limit reach all computers: a file put back from an older copy counts as the newest word, so wishes recorded after that copy are withdrawn on all computers. Saying such a wish once more brings it back everywhere. A wish taken back within a quarter of a second of being learned, before it is first written down, can come back from another computer.

### Failure modes

Without the exchange of records only the own file is read, as before. If the list of computers or their records cannot be read, only the own file counts, nothing is said about a foreign owner, and one line stands in the log; the start of the session goes on. A failed announcement is one line in the log and is tried at the next start.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. One pass at the start of the server over the wishes this computer once sent; each withdrawn one is announced once, and tests/e2e/peer-memory-two-homes.test.ts holds that.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is what the change is about. Each computer reads the records it already received; no new exchange, no new record kind. A computer that was removed or suspended is not read.

### Team posture

There is no new permission. A quoted owner opens nothing: it is marked as not verified, and every check of a person keeps asking the local record.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the exchange of preferences and of conversation owners between computers, their design texts, and the notes in the server code about readers that were prepared and not used.
- **Found:** the exchange itself, the quoted form for a foreign owner, and a reader for wishes that was built with an empty source for the other computers.
- **Differs:** those stopped at receiving. This change reads what was received.

### Constitutional review

One run on this record on 26 December 2026, completed, five possible findings.

- **Cross-Machine Coherence.** Right, and it changed the code. Each computer kept its own wording of a wish both had learned, so one agent could follow two wordings. Now the wording recorded last counts on all of them; a test compares both sides.
- **Verify the State, Not Its Symbol.** Partly right, and it changed the code. A missing wish is not always a withdrawn one: a lost file that starts anew with one wish would have withdrawn all others everywhere. The file now notes when it was started anew, and older wishes missing in it count as lost and are not announced. A slightly older copy put back stays a known limit and is named above.
- **Judgment Within Floors.** Right, and it changed the code. Taking back the last wish is now passed on like any other; only a missing or unreadable file stays silent, because it says nothing about wishes. A test takes back the oldest and then the last one.
- **Accepted Intake Must Drain.** The announcement runs at each server start, and a server restarts with every update. The computer where the wish was taken back stops following it at once. Announcing it sooner would need a second trigger; left out as long as nobody misses it.
- **An Instar Agent Always Serves a Team.** The start block already gives the wishes of the local file to every session, by the rules in force there. This change adds the wishes the same agent learned on its other computers under the same rules, and none of another agent.

### Second-pass review

**Reviewer:** Echo's Ladder Operations session, which did not write the change

Read in full, then the difference to each later version. Two faults were found and repaired before the pass:

- A wish saved while the server was starting could have been announced as withdrawn, because the file was read before the journal. The journal is read first now, and a case saves a wish in exactly that moment.
- A damaged list of computers would have cost a computer even its own wishes at the start of a session. Only the own file counts then, with one line in the log, and a case covers it.

A second reader who did not write the change either, Echo's Throughput session, found that a lost file which starts anew would have withdrawn the old wishes later on. The file now notes when it was started.

Confirmed: the quoted owner is only returned, never stored, and says itself that it is not a verified operator; the journal's newest word decides; the start time is set only on a truly new file and runs on the same clock as the entries.

**Result:** pass on the final code. Named limit: a file put back from an older copy counts as the newest word. Owed at the time of reading: the failing run on the old code and the passing run on the new one; both stand in this record.

After this reading one line was added to one test, and nothing in the product code: the journal of B is written out before B takes the wish back. The reader saw the line and carried the pass over to head 83aa9db5. Second named limit: a wish taken back within a quarter of a second of being learned can come back from another computer.

### Framework generality

The change is framework-agnostic: the start block is the same text for claude-code, codex-cli and gemini-cli, and no branch depends on one of them.

## Member: A backup holds the scheduled jobs with the programs they run

- **Harm:** on 26 December 2026 the list of what the built-in backup saves was read next to the job files. It holds the list of the jobs, but not the folder with their definitions and not the folder with the programs they run. After a restore on a new machine every job is listed, and each one runs into nothing. It was found by reading; no restore is known in which it happened.
- **Smallest change:** the two folders go into the list that exists, through one filter, and the snapshot says in numbers what it left out.
- **Left out on purpose:** the blocked list of the backup stays in front of everything. Programs outside the state folder are not saved, only counted. How often a backup runs and how many are kept is the same.

### Summary of the change

jobFilesForBackup.ts picks the files and counts; BackupManager.ts copies them in the way it copies everything else, and after a restore of such files removes the note of the last renewed version; types.ts describes the new field.

### Decision-point inventory

Two, both by fixed rules: which file is saved, and whether the built-in files must be renewed after a restore. The content check is the one that already guards outgoing messages. No model is asked.

### 1. Over-block

A program whose content looks like a known kind of key is left out, even if it is only sample text. A file with "candidate" in its name is left out as a copy. Both show in the numbers of the snapshot.

### 2. Under-block

The check knows the shapes of common keys and key blocks. A plain line such as password=something in a script is not found and would be saved with it. A wider check would leave out many ordinary programs. The snapshot lies in the same state folder as the script itself.

### 3. Level-of-abstraction fit

Simplest sound route: the backup itself, which already decides what goes into a snapshot.

### Framework generality

The backup is made by the server. It is the same for jobs run with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The blocked list and the checks on restore run before the new filter, as for every other file. An agent that had listed one of the two folders itself now gets the filter too, so it may save fewer files than before.

### 6. External surfaces

No new setting, no new route. The record of a snapshot, which the list of backups returns, has one more field. New lines in the log name files left out.

### 7. Multi-machine posture

Each machine saves its own two folders. Nothing is sent to another machine by this change.

### 8. Rollback cost

Revert the commit. Snapshots made meanwhile restore with the older code as well; it ignores the new field.

### Conclusion

A restored agent has its jobs back with the programs they run, and the snapshot says which ones it does not hold. The new checks run the real backup on made-up homes: a snapshot is restored into an empty home and every job finds its program there, still executable. Files with a made-up key inside, key files, copies, links and large files stay out and are counted. A snapshot made before this change still restores. Four of the five checks fail without the change; the fifth guards the old snapshots and passes on both. One older test about a file that disappears during a snapshot removed it too early for the new order; it now does so at that very file.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The number of kept snapshots is unchanged and old ones are removed as before. Both folders together never add more than 20 MB to one snapshot; one file never more than 1 MB.

### Evidence pointers

tests/unit/backup-manager.test.ts, tests/unit/BackupManager-staged-sources.test.ts. The new checks run the real backup on made-up homes: a snapshot is restored into an empty home and every job finds its program there, still executable. Files with a made-up key inside, key files, copies, links and large files stay out and are counted. A snapshot made before this change still restores. Four of the five checks fail without the change; the fifth guards the old snapshots and passes on both. One older test about a file that disappears during a snapshot removed it too early for the new order; it now does so at that very file.

### Seen before

- **Searched:** the list of the backup, every place that adds to it, the open pull requests and the history of the files.
- **Found:** nothing else carries the two folders.
- **Not a repeat:** earlier changes to the list added other files.
- **Honest limit:** no agent is known that lost its jobs this way. The gap was seen in the code.

### Constitution check

One completed run, 113 standards, three possible points, all answered; none led to a change in the code.

- **Are the limits of 1 MB for a file and 20 MB for both folders supported by anything?** They bound what the kept snapshots can grow by. A large set of these folders was measured at a small part of the limit. What is over it is never lost without a word: the snapshot counts it, the log says it, and the count of jobs without their program shows what it means
- **Can an ordinary program be left out because of its name or of sample text?** Yes, and it is named in this record. The original stays where it is. The file is counted with its reason, a file left out for its content is named in the log, and every active job that uses such a program is counted
- **Is a restore called good although the renewal of built-in programs may not follow?** The restore did bring back every file. Only the removal of one small note can fail. Then the log says so, and the next update renews the built-in programs in any case

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code and the tests on 26 December 2026.

**Verdict:** PASS on the code

1. The first version left the built-in programs as old as the snapshot after a restore, because the next start renews them only when the installed version is new. The change now removes the note of the last renewed version when job files came back. The reader asked for it and read the repair.
2. The built-in files are not left out of the snapshot. An empty home needs them at once.
3. A plain password line in a script is not found by the content check. That limit is named in this record.
4. The filter is not shorter without losing one of its reasons.
5. One line changed in an older test, about a file that disappears while a snapshot is made. It now removes the file at the look at that file, as its title says. The rule it guards is unchanged.

Tier 1. Runtime file: src/core/BackupManager.ts, src/core/jobFilesForBackup.ts, src/core/types.ts. Test file: tests/unit/backup-manager.test.ts, tests/unit/BackupManager-staged-sources.test.ts.

- **Harm removed.** On 26 December 2026 the list of what the built-in backup saves was read next to the job files. It holds the list of the jobs, but not the folder with their definitions and not the folder with the programs they run. After a restore on a new machine every job is listed, and each one runs into nothing. It was found by reading; no restore is known in which it happened.
- **Smallest change.** The two folders go into the list that exists, through one filter, and the snapshot says in numbers what it left out.
- **Left out on purpose.** The blocked list of the backup stays in front of everything. Programs outside the state folder are not saved, only counted. How often a backup runs and how many are kept is the same.
- **Over-block and under-block.** Over-block: a program that seems to hold a key is left out and named in the log. Under-block: a plain password written in a script is not recognized and would be saved.
- **Failure.** A file that vanishes or cannot be read during the backup is counted as left out; the backup goes on. If the note that makes the next start renew the built-in files cannot be removed, a line in the log says so and the restore still counts.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine saves its own two folders. Nothing is sent to another machine by this change.
- **External surfaces.** No new setting, no new route. The record of a snapshot, which the list of backups returns, has one more field. New lines in the log name files left out.
- **Rollback.** Revert the commit. Snapshots made meanwhile restore with the older code as well; it ignores the new field.
- LIVE: on with the installation.

### Seen before

- **Searched:** the list of the backup, every place that adds to it, the open pull requests and the history of the files.
- **Found:** nothing else carries the two folders.
- **Not a repeat:** earlier changes to the list added other files.
- **Honest limit:** no agent is known that lost its jobs this way. The gap was seen in the code.

### Constitution check

One completed run, 113 standards, three possible points, all answered; none led to a change in the code.

- **Are the limits of 1 MB for a file and 20 MB for both folders supported by anything?** They bound what the kept snapshots can grow by. A large set of these folders was measured at a small part of the limit. What is over it is never lost without a word: the snapshot counts it, the log says it, and the count of jobs without their program shows what it means
- **Can an ordinary program be left out because of its name or of sample text?** Yes, and it is named in this record. The original stays where it is. The file is counted with its reason, a file left out for its content is named in the log, and every active job that uses such a program is counted
- **Is a restore called good although the renewal of built-in programs may not follow?** The restore did bring back every file. Only the removal of one small note can fail. Then the log says so, and the next update renews the built-in programs in any case

### Framework generality

The backup is made by the server. It is the same for jobs run with claude-code, codex-cli, gemini-cli or another framework.
