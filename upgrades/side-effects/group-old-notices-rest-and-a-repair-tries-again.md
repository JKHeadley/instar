# Side-Effects Review — Group: old notices rest, and a repair may try again

**Version / slug:** `group-old-notices-rest-and-a-repair-tries-again`

**Change class:** correction — corrects: observed: two reports of 2026-12-24 and 2026-12-25 (d30bd128, 812ef1a5) say that closed notices never leave a list that is written again at every change, and on 2026-12-25 a saved case of 2026-11-26 was found that would have kept one self-repair from ever running or reporting again — surface: the stored list of notices and the self-repair of the feedback settings

1. **Harm, one per member:** (1) Every notice an agent ever raised stays in one file, and each change writes that whole file again while the server waits. On one agent it held 3,219 notices on 25 December 2026, 3.8 MB; 1,820 of them had been closed for more than a week. (2) When the repair of the feedback settings gives up once, that case is kept for ever, and a later new fault of the same settings is neither repaired nor told to the owner. On one agent such a case has been kept since 26 November 2026.
2. **Smallest change:** (1) At start, notices closed for more than seven days move into a second file beside the first; both are read into one list. (2) If the stored case was given up, the clean-up that exists is called once before the check. It forgets the case only after a day and only when its notice went out.
3. **Left out:** (1) deleting anything, the way the list is shown, and a move while the server runs; (2) the clean-up itself, the day, and cases that were repaired, because they carry the count that stops a repair needed three times in one day.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every notice is still found; a broken archive is never written over | group-old-notices-rest-and-a-repair-tries-again.md | upgrades/side-effects/old-notices-rest-and-a-repair-tries-again.eli16.md |
| Only a case that was given up is forgotten; the count of repaired ones stays | group-old-notices-rest-and-a-repair-tries-again.md | upgrades/side-effects/old-notices-rest-and-a-repair-tries-again.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both concern old entries that were kept in the wrong place for ever, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused, and no notice is dropped.
2. **Under-block:** notices closed between two starts stay in the first file until the next start. A fault that comes back within a day after the repair gave up stays quiet until that day is over.
3. **Level of abstraction:** the part that owns the list moves its rows; the clean-up belongs to the shared repair part and only its call was missing.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** every place that changes a closed notice brings it back into the first file. The archive is written before the first file shrinks, and an unreadable archive is never written over.
6. **External surfaces:** a new file attention-items-archive.json beside the first, one line in the log, and at most one more notice when a fault is still there a day after the repair gave up.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine keeps its own list with its archive and repairs its own settings. The joined list still asks every machine.
8. **Rollback cost:** revert the commit, or one member's files. No migration is needed. An older version shows only the notices of the first file; the archive stays and is read again after the next update.

## Framework generality

No member branches on the program that runs a session (claude-code, codex-cli or gemini-cli).

## Self-action

unbounded-self-action: no timer, retry or job is added. One move of old notices and at most one repair, both only at a start.

## Tests

- Closed notices: without the repair 12 of 18 cases of the test file pass and exactly the six planned fail; with it all 1,321 cases of the 112 named files pass, none skipped.
- Self-repair: without the repair 7 of 8 cases of the test file pass and exactly the planned one fails; with it all 8 cases pass, none skipped. Shortly before, with the first form of that test and the same source, all 190 cases of 21 named files passed.

## 6b. Operator-surface quality

The list shows the same notices as before. No new button.

## 6c. Delight the user

A repair that once gave up helps again, and the owner hears of a new fault instead of silence.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** nothing is thrown away, and the clean-up that existed is only called where it was missing.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, both runs completed; every point is answered in the member's record: three for the closed notices and two for the self-repair.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Old closed notices move into an archive

- **Harm:** every notice an agent ever raised stays in one file, and each change writes that whole file again while the server waits. On one agent it held 3,219 notices on 25 December 2026, 3.8 MB; 1,820 of them had been closed for more than a week. Two reports of 24 and 25 December name it.
- **Smallest change:** at start, notices that have been closed for more than seven days move into a second file beside the first. Both are read into one list, so every old number is still found. From then on a change writes only the first file.
- **Left out on purpose:** deleting anything, the way the list is shown, and a move while the server runs. The archive grows with time, but it is written only at a start.

### Summary of the change

Notices closed for more than seven days move at start into an archive file that is read into the same list. Tier 1, one runtime file, two lists that name the file.

### Decision-point inventory

One added: closed, and for more than seven days by the date of the last change.

### 1. Over-block

None. No row is refused or dropped.

### 2. Under-block

Between two starts newly closed notices gather in the first file. An agent that runs for weeks without a restart moves them later.

### 3. Level-of-abstraction fit

Simplest sound route: the adapter owns the file and the list in memory. Every reader asks it, so no reader had to change.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the server keeps the list of notices.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Three places can change a closed row: a new observation, a refresh by name, and a change of state. All three bring the row back into the first file. The clean-ups that close notices look only at open rows. Archived rows come first in the list, so a shared alias finds the open notice.

### 6. External surfaces

A new file attention-items-archive.json beside the first one. One line in the log says how many notices moved. Every view shows the same rows.

### 7. Multi-machine posture

Each machine keeps its own list and now its own archive, as before without a git copy. The joined list over all machines is asked from each server and still shows every row.

### 8. Rollback cost

Revert the commit. An older version shows only the notices of the first file; the archive stays and is read again after the next update. To bring them back at once, the rows of the archive can be added to the first file.

### Conclusion

The first file stays small. Its size is looked at again after the first start with this change. Measured on one agent on 25 December 2026 at 05:18 Pacific: the first move takes 1,820 of 3,219 notices; the first file shrinks from 3,846,173 to 1,754,060 bytes and the archive gets 2,092,132 bytes. One write takes 6.3 ms instead of 13.7 ms (middle of 30).

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one move at each start.

### Evidence pointers

tests/unit/attention-lifecycle-store.test.ts. Measured on one agent on 25 December 2026 at 05:18 Pacific: the first move takes 1,820 of 3,219 notices; the first file shrinks from 3,846,173 to 1,754,060 bytes and the archive gets 2,092,132 bytes. One write takes 6.3 ms instead of 13.7 ms (middle of 30).

### Seen before

- **Searched:** the history of the list, everything that reads its file by name, the update steps, and open changes that touch the adapter.
- **Found:** notices close by themselves since the autumn, which is why so many closed ones gather. S835 changes another part of the same file. Two lists name the file: one keeps it out of the shared git copy, one describes who may read it from another machine.
- **Differs:** nothing that was closed is thrown away. The new file stands in both lists.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Why seven days, and why only at a start?** The age decides nothing about a notice: every row stays in the same list and is found the same way. So no case is refused by it. Counted on the largest list: 30 days would move 158 rows, 14 days 1,268, 7 days 1,820. Moving only at a start keeps the running server free of that write.
- **Who notices a broken or missing archive?** A broken archive is named in the log at every start and is never written over. A missing one is written new with the next move; its rows are then gone, as they would be if somebody removed the first file today. The row that stands in both files is decided by the first one.
- **Why does each machine keep its own list?** That was so before and is not changed. The joined list asks every machine and shows all rows, also the archived ones.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the solution; the reader named the age of seven days, the move at start only, and two faults. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading, after one repair. It ran no tests.

1. Repaired: one double or broken row in the first file would have emptied the list, and the next write would have made that permanent. The file is now read as tolerantly as before, with a test.
2. Repaired: an alias shared by a superseded and an open notice would have found the closed one. Archived rows now come first, with a test.
3. Every place that can change a closed row was looked up; all of them bring it back into the first file.
4. The archive is written before the first file shrinks. A stop in between doubles a row and loses none.

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts, src/core/FileClassifier.ts and src/data/state-coherence-registry.json. Test file: tests/unit/attention-lifecycle-store.test.ts.

- **Harm removed.** Every notice an agent ever raised stays in one file, and each change writes that whole file again while the server waits. On one agent it held 3,219 notices on 25 December 2026, 3.8 MB; 1,820 of them had been closed for more than a week. Two reports of 24 and 25 December name it.
- **Smallest change.** At start, notices that have been closed for more than seven days move into a second file beside the first. Both are read into one list, so every old number is still found. From then on a change writes only the first file.
- **Left out on purpose.** Deleting anything, the way the list is shown, and a move while the server runs. The archive grows with time, but it is written only at a start.
- **Over-block and under-block.** No notice is hidden. Rows without a readable date stay in the first file.
- **Failure.** If the archive cannot be read or written, nothing leaves the first file, a line goes to the log, and the server works as before. A broken archive is never written over. If the first file cannot be read, the archive is not touched either.
- **Does the server wait?** Once at start: the first start with the move took 28 ms on the largest list, the next one 10 ms. Every later change writes less than before, 6.3 ms instead of 13.7 ms.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own list and now its own archive, as before without a git copy. The joined list over all machines is asked from each server and still shows every row.
- **External surfaces.** A new file attention-items-archive.json beside the first one. One line in the log says how many notices moved. Every view shows the same rows.
- **Rollback.** Revert the commit. An older version shows only the notices of the first file; the archive stays and is read again after the next update. To bring them back at once, the rows of the archive can be added to the first file.

### Seen before

- **Searched:** the history of the list, everything that reads its file by name, the update steps, and open changes that touch the adapter.
- **Found:** notices close by themselves since the autumn, which is why so many closed ones gather. S835 changes another part of the same file. Two lists name the file: one keeps it out of the shared git copy, one describes who may read it from another machine.
- **Differs:** nothing that was closed is thrown away. The new file stands in both lists.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Why seven days, and why only at a start?** The age decides nothing about a notice: every row stays in the same list and is found the same way. So no case is refused by it. Counted on the largest list: 30 days would move 158 rows, 14 days 1,268, 7 days 1,820. Moving only at a start keeps the running server free of that write.
- **Who notices a broken or missing archive?** A broken archive is named in the log at every start and is never written over. A missing one is written new with the next move; its rows are then gone, as they would be if somebody removed the first file today. The row that stands in both files is decided by the first one.
- **Why does each machine keep its own list?** That was so before and is not changed. The joined list asks every machine and shows all rows, also the archived ones.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the server keeps the list of notices.

## Member: A self-repair that gave up may try again after a day

- **Harm:** when the repair of the feedback settings gives up once, that case is kept for ever. A later new fault of the same settings that could be repaired is then neither repaired nor told to the owner. (A file that cannot be read at all was told, and still is.) On one agent such a case has been kept since 26 November 2026. The two other repairs built on the same part forget a case that was given up after one day; this one never did.
- **Smallest change:** if the stored case was given up, the clean-up that exists is called once before the check. It forgets the case only after a day and only when its notice went out.
- **Left out on purpose:** the clean-up itself, the day, and cases that were repaired. Those are not touched, because they carry the count that stops a repair which is needed three times in one day.

### Summary of the change

A case of the self-repair for the feedback settings that was given up is forgotten after a day. Tier 1, one runtime file.

### Decision-point inventory

One added: only a case that was given up is offered to the clean-up.

### 1. Over-block

None.

### 2. Under-block

A fault that comes back within a day of giving up stays quiet until the day is over, as with the other repairs.

### 3. Level-of-abstraction fit

Simplest sound route: the clean-up belongs to the shared part and exists. Only the call was missing.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the repair concerns a settings file of the server.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check for an open restart comes after the clean-up. When the old case is gone and the settings are healthy, one quiet round writes a fresh healthy case. A change sealed today settles open restarts within the first day; both fit together and touch different files.

### 6. External surfaces

If the same fault is still there a day after the repair gave up, the owner hears about it once more at the next start. Before, never again.

### 7. Multi-machine posture

Each machine repairs its own settings file and keeps its own case, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A given-up case no longer blocks the next one. One saved case on one agent, given up on 26 November 2026 and still kept on 25 December. No later fault of these settings has been seen there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. At most one new case a day, at a start.

### Evidence pointers

tests/unit/feedback-factory-generated-defaults.test.ts. One saved case on one agent, given up on 26 November 2026 and still kept on 25 December. No later fault of these settings has been seen there.

### Seen before

- **Searched:** the history of the shared repair part, all its users, and open changes that touch the files.
- **Found:** two other repairs call the clean-up at each round. A change sealed today settles an open restart on a case that was given up; its review found this gap and left it to a change of its own.
- **Differs:** the clean-up is called here only for a case that was given up. The other two call it always, but they run every few minutes and not only at a start.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why one day?** The day is the one the shared part already has, and the two other repairs live with it. This change does not set it. Before, the limit was for ever, so nothing is held back that was free.
- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new test with an old case fails, joined with main. The reader reads the code and runs no tests; the runs are separate.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The gap was found by Ladder Operations, which agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading, after two repairs. It ran no tests.

1. The first version called the clean-up at every start. That would also have removed repaired cases and with them the count that stops a repair needed three times in one day. Now it is called only for a case that was given up.
2. The day and the rule that every notice must have gone out stay in the shared part.
3. Two tests first expected a field that the function does not return, and the relapse test began with a row that could not be lost. Both were corrected.

Tier 1. Runtime file: src/feedback-factory/drain/FeedbackFactoryDefaultsSelfHeal.ts. Test file: tests/unit/feedback-factory-generated-defaults.test.ts.

- **Harm removed.** When the repair of the feedback settings gives up once, that case is kept for ever. A later new fault of the same settings that could be repaired is then neither repaired nor told to the owner. (A file that cannot be read at all was told, and still is.) On one agent such a case has been kept since 26 November 2026. The two other repairs built on the same part forget a case that was given up after one day; this one never did.
- **Smallest change.** If the stored case was given up, the clean-up that exists is called once before the check. It forgets the case only after a day and only when its notice went out.
- **Left out on purpose.** The clean-up itself, the day, and cases that were repaired. Those are not touched, because they carry the count that stops a repair which is needed three times in one day.
- **Over-block and under-block.** None. A repair that was refused for ever may run again after a day.
- **Failure.** If the store cannot be read, the notice about that comes as before. If the clean-up fails, it is noted and the case stays.
- **Does the server wait?** No. One small row is read at a start, and one is removed at most.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine repairs its own settings file and keeps its own case, as before.
- **External surfaces.** If the same fault is still there a day after the repair gave up, the owner hears about it once more at the next start. Before, never again.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the shared repair part, all its users, and open changes that touch the files.
- **Found:** two other repairs call the clean-up at each round. A change sealed today settles an open restart on a case that was given up; its review found this gap and left it to a change of its own.
- **Differs:** the clean-up is called here only for a case that was given up. The other two call it always, but they run every few minutes and not only at a start.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why one day?** The day is the one the shared part already has, and the two other repairs live with it. This change does not set it. Before, the limit was for ever, so nothing is held back that was free.
- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the new test with an old case fails, joined with main. The reader reads the code and runs no tests; the runs are separate.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the repair concerns a settings file of the server.
