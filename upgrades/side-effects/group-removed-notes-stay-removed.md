# Side-Effects Review — Group: removed notes stay removed, and two more gaps are closed

**Version / slug:** `group-removed-notes-stay-removed`

**Change class:** correction — corrects: observed: an entry that the memory cleanup removed came back within a minute, taken from the transcript of the cleanup itself; a report (fb-1fe252a2-c) of 25 December 2026 of a file sent by iMessage that the agent could not read, and nothing said why; on 25 December 2026 the count of revivals of a conversation, meant for 24 hours, was found to be still reported afterwards — surface: the memory entries of the activity observer and the text the agent gets for a file sent by iMessage and the count of revivals of a stopped run

1. **Harm, one per member:** (1) The job that removes duplicate memory entries talks about them. The activity observer read that talk and wrote the entry again under a slightly different name. (2) Files sent by iMessage are linked into a folder the agent may read. If that failed, the agent got the protected original without a word and ran into a refusal. (3) The count of revivals of a conversation is meant for 24 hours. The part that revives stopped runs still got the old count afterwards, and could leave a run lying until some other event reset it.
2. **Smallest change:** (1) For the runs of the memory-hygiene job the observer writes its summary and learnings as before, but makes no memory entries. (2) Such an attachment is marked, and one sentence beside it says that it was not mirrored and may need extra access. (3) The reading side uses the same 24-hour test as the writing side.
3. **Left out:** (1) all other jobs and conversations, the summaries, and the entries already stored. (2) the path, which files are mirrored, who may read what, and every attachment that was mirrored or where no such folder is set up. (3) how many revivals are allowed, how often is checked, the stored form, and the count inside the 24 hours.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A duplicate from another conversation is still written | group-removed-notes-stay-removed.md | upgrades/side-effects/removed-notes-stay-removed.eli16.md |
| The path and every copied attachment stay the same | group-removed-notes-stay-removed.md | upgrades/side-effects/removed-notes-stay-removed.eli16.md |
| How many revivals are allowed stays the same | group-removed-notes-stay-removed.md | upgrades/side-effects/removed-notes-stay-removed.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A duplicate that comes from another conversation is still written. A linked file that cannot be read for another reason is not marked. A run that keeps stopping can be tried again after 24 hours instead of never; the own limit of the reviver, three starts in six hours, still holds.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An older version reads a waiting window with the new flag without trouble and acts as before. The tag with the path keeps its form, so everything that reads it still finds it.
6. **External surfaces:** a duplicate that was removed from the memory stays removed; one sentence more in the text the agent gets for such a file; a stopped run may be started again once the 24 hours are over.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

None of the three changes branches on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The memory cleanup: without the repair 11 of 13 cases of the test file pass and exactly the two planned ones fail; with it all 409 cases of the 21 named files pass (275 unit, 62 integration, 72 end to end), none skipped.
- The attachments: without the repair 13 of 14 cases of the test file pass and exactly the planned one fails; with it all 117 cases of the 6 named files pass (35 unit, 82 integration), none skipped.
- The count of revivals: without the repair 82 of 85 cases of the two test files pass and exactly the three planned ones fail; with it all 1015 cases of the 42 named files pass (925 unit, 48 integration, 42 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A removed note stays away, a file that could not be mirrored says so, and an old count ends on time.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The limits on starting a stopped run stay; only the expired count no longer adds to them.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: three for the memory cleanup, two for the attachments, two for the count of revivals.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The memory cleanup no longer re-creates what it removes

- **Harm:** the job that removes duplicate memory entries talks about them. The activity observer reads that talk and writes the entry again under a slightly different name.
- **Smallest change:** for the runs of the memory-hygiene job the observer writes its summary and learnings as before, but makes no memory entries.
- **Left out on purpose:** all other jobs and conversations, the summaries, and the entries already stored.

### Summary of the change

The window of a digest carries skipEntityMaterialization when the job is exactly memory-hygiene. digestUnit checks it at the first attempt and at the retry and keeps it out of the finished digest. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A duplicate that comes from another conversation is still written; comparing by meaning is not part of this change.

### 3. Level-of-abstraction fit

Simplest sound route: the observer, at the one place where entries are made.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A waiting window with the flag is read by an older version without trouble; it only does not know the flag and acts as before.

### 6. External surfaces

None on a page.

### 7. Multi-machine posture

The rule goes by the name of the job, which is the same on every machine. Nothing new has to be shared.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The cleanup is no longer a source of the entries it removes. One counted case on 25 December 2026: an entry came back 53 seconds after it had been removed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The flag lives only in a waiting window and goes with it.

### Evidence pointers

tests/unit/SessionActivitySentinel-entity-extraction.test.ts. One counted case on 25 December 2026: an entry came back 53 seconds after it had been removed.

### Seen before

- **Searched:** the observer, the store of the summaries, the cleanup job, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the only check for doubles compares exact names, so a renamed copy passes it.
- **Differs:** the report also asks for a comparison by meaning and for two more jobs to be left out. Neither is part of this change: no case was counted for those jobs, and they may find something new.

### Constitution check

One completed run, 112 standards, three possible points. Two are answered here, the third is about the paper; the code stays.

- **Is the flag missing on another machine?** A waiting window lies in the store of the machine that watched the session, and only that machine makes the second attempt. The flag lies in the same record as the window, so it goes wherever the window goes. The rule itself goes by the name of the job, which is the same on every machine.
- **Is the name of a job only a label?** The name is set by the scheduler when it starts the run, not by the text of the session, and it is compared exactly. The harm comes from this one job by its purpose. Judging the content of a conversation instead would be a guess; that is why it is not done.
- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. It stands here now.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order after the reading of the builder, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The name of the job is compared exactly. A job with a similar name still writes its entries; a test asks for it.
2. The flag is stored with a waiting window, so the second attempt after a restart decides in the same way, even when the session is gone.
3. The finished digest does not carry the flag.
4. An older version reads such a window as plain JSON and does not refuse it. It then behaves as today.

Tier 1. Runtime file: src/monitoring/SessionActivitySentinel.ts, src/memory/EpisodicMemory.ts. Test file: tests/unit/SessionActivitySentinel-entity-extraction.test.ts.

- **Harm removed.** The job that removes duplicate memory entries talks about them. The activity observer reads that talk and writes the entry again under a slightly different name.
- **Smallest change.** For the runs of the memory-hygiene job the observer writes its summary and learnings as before, but makes no memory entries.
- **Left out on purpose.** All other jobs and conversations, the summaries, and the entries already stored.
- **Over-block and under-block.** If the cleanup really learned something new, it does not become an entry of its own. It still stands in the learnings of the summary.
- **Failure.** A summary that had to wait from before the update is handled as until now.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The rule goes by the name of the job, which is the same on every machine. Nothing new has to be shared.
- **External surfaces.** None on a page.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the observer, the store of the summaries, the cleanup job, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the only check for doubles compares exact names, so a renamed copy passes it.
- **Differs:** the report also asks for a comparison by meaning and for two more jobs to be left out. Neither is part of this change: no case was counted for those jobs, and they may find something new.

### Constitution check

One completed run, 112 standards, three possible points. Two are answered here, the third is about the paper; the code stays.

- **Is the flag missing on another machine?** A waiting window lies in the store of the machine that watched the session, and only that machine makes the second attempt. The flag lies in the same record as the window, so it goes wherever the window goes. The rule itself goes by the name of the job, which is the same on every machine.
- **Is the name of a job only a label?** The name is set by the scheduler when it starts the run, not by the text of the session, and it is compared exactly. The harm comes from this one job by its purpose. Judging the content of a conversation instead would be a guess; that is why it is not done.
- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. It stands here now.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: An attachment that could not be copied says so

- **Harm:** files sent by iMessage are linked into a folder the agent may read. If that fails, the agent gets the protected original without a word and runs into a refusal.
- **Smallest change:** such an attachment is marked, and one sentence beside it says that it was not mirrored and may need extra access.
- **Left out on purpose:** the path, which files are mirrored, who may read what, and every attachment that was mirrored or where no such folder is set up.

### Summary of the change

NativeBackend sets mirrorFailed when a mirror folder is set up and no link came about; inlineIMessageAttachments adds one sentence beside the tag. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A linked file that cannot be read for another reason is not marked.

### 3. Level-of-abstraction fit

Simplest sound route: the reader of the messages marks, the text helper writes; each at the place where it knows it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The tag with the path keeps its form, so everything that reads it still finds it. A file that an outside helper has mirrored before counts as mirrored.

### 6. External surfaces

None on a page. One sentence in the text the agent gets.

### 7. Multi-machine posture

iMessage is read on the Mac that has it; the mark travels with the message it belongs to.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The agent learns of the obstacle before it runs into it. One counted case, 24 December 2026, reported on 25 December.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The mark belongs to one message and ends with it.

### Evidence pointers

tests/unit/imessage-native-backend.test.ts. One counted case, 24 December 2026, reported on 25 December.

### Seen before

- **Searched:** the reader of the messages, the text the agent gets, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the reader falls back to the original on purpose, because some sessions may read it; it only did not say so.
- **Differs:** the report also asks for more kinds of files to be mirrored. That would change what is copied and is not part of this change.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. The standard served is that a failure is never silent: the obstacle is named where it arises.
- **Was the failure reproduced on the shipped path?** Yes. The case uses a real message database and the shipped reader, lets the link into the attachment folder fail, and compares the finished text the session gets. It fails on the code of today for exactly this sentence and passes with the change.

### Second-pass review

**Reviewer:** Increasing Throughput. The change was written by a Codex builder after its own reading of the report.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The mark is set only when a mirror folder is set up; without one nothing was expected.
2. The tag with the path keeps its form; the sentence stands behind it.
3. The mark reaches the text of the session with the message, together with the path.

Tier 1. Runtime file: src/messaging/imessage/NativeBackend.ts, src/messaging/imessage/inlineAttachments.ts, src/messaging/imessage/types.ts. Test file: tests/unit/imessage-native-backend.test.ts.

- **Harm removed.** Files sent by iMessage are linked into a folder the agent may read. If that fails, the agent gets the protected original without a word and runs into a refusal.
- **Smallest change.** Such an attachment is marked, and one sentence beside it says that it was not mirrored and may need extra access.
- **Left out on purpose.** The path, which files are mirrored, who may read what, and every attachment that was mirrored or where no such folder is set up.
- **Over-block and under-block.** A session that may read the original sees the sentence too; it says may, not must.
- **Failure.** If the attachment has no path at all, the text of before is shown.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** iMessage is read on the Mac that has it; the mark travels with the message it belongs to.
- **External surfaces.** None on a page. One sentence in the text the agent gets.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the reader of the messages, the text the agent gets, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the reader falls back to the original on purpose, because some sessions may read it; it only did not say so.
- **Differs:** the report also asks for more kinds of files to be mirrored. That would change what is copied and is not part of this change.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Was the constitution check itself pending?** Yes, at the moment of the run, because this answer is written from its result. The standard served is that a failure is never silent: the obstacle is named where it arises.
- **Was the failure reproduced on the shipped path?** Yes. The case uses a real message database and the shipped reader, lets the link into the attachment folder fail, and compares the finished text the session gets. It fails on the code of today for exactly this sentence and passes with the change.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The count of revivals ends after its 24 hours

- **Harm:** the count of revivals of a conversation is meant for 24 hours. The part that revives stopped runs still got the old count afterwards, and could leave a run lying until some other event reset it.
- **Smallest change:** the reading side uses the same 24-hour test as the writing side.
- **Left out on purpose:** how many revivals are allowed, how often is checked, the stored form, and the count inside the 24 hours.

### Summary of the change

resurrectionCountForTopic applies the window test of considerEnqueue through one shared helper and returns 0 outside the window. It does not write. Tier 1.

### Decision-point inventory

None added. One existing limit now ends when its own window ends.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A run that keeps stopping can be tried again after 24 hours instead of never. The own limit of the reviver, three starts in six hours, still holds.

### 3. Level-of-abstraction fit

Simplest sound route: the queue, which owns the count and its window.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The reviver adds this count to its own. Both limits stay; only the expired part no longer adds to the sum.

### 6. External surfaces

None.

### 7. Multi-machine posture

The count belongs to the machine that holds the queue, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One test of the window for both sides, so they cannot drift apart. How often an expired count has held a run back was not counted. The failing test shows that it can.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/resume-queue.test.ts, tests/unit/AutonomousLivenessReconciler.test.ts. How often an expired count has held a run back was not counted. The failing test shows that it can.

### Seen before

- **Searched:** the queue, the part that revives runs, its own limits, reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the writing side already tests the 24 hours, but only when a new entry comes. The reading side gave out the stored number at any time.
- **Differs:** the report about a run that sat idle for almost three hours led to this place. The cause of that case is not proven, and this change does not claim to repair it.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the fixed cap of three starts in six hours justified?** This change neither sets nor alters it. It is an existing limit of another part and is named in the record only to show that a run which stops again and again is still left alone.
- **Is it right that the count belongs to one machine?** It counts the starts of sessions on the machine that holds the queue, as before. This change adds nothing to that; it only ends the count at the time already written in it. After a move the other machine counts its own starts.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order and named the solution, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Reading and writing use one helper for the window. The comparison is the same as before, so the limit falls on the same millisecond.
2. A date that cannot be read makes the comparison false on both sides: expired. This was already so for the writing side.
3. Reading does not write; a test compares the file byte for byte.
4. The own limit of the reviver stays, so a run that stops again and again is not started without end.
5. The report that led here is not claimed as repaired.
6. The runs hold all 42 test files that name ResumeQueue or its file. Three more files hold the name but are lists, not tests: two fixtures and the list of whole-source scans.

Tier 1. Runtime file: src/monitoring/ResumeQueue.ts. Test file: tests/unit/resume-queue.test.ts, tests/unit/AutonomousLivenessReconciler.test.ts.

- **Harm removed.** The count of revivals of a conversation is meant for 24 hours. The part that revives stopped runs still got the old count afterwards, and could leave a run lying until some other event reset it.
- **Smallest change.** The reading side uses the same 24-hour test as the writing side.
- **Left out on purpose.** How many revivals are allowed, how often is checked, the stored form, and the count inside the 24 hours.
- **Over-block and under-block.** None known. A count whose date cannot be read is treated as expired, as the writing side already does.
- **Failure.** If the queue cannot be read, the count is nought, as today.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The count belongs to the machine that holds the queue, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the queue, the part that revives runs, its own limits, reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the writing side already tests the 24 hours, but only when a new entry comes. The reading side gave out the stored number at any time.
- **Differs:** the report about a run that sat idle for almost three hours led to this place. The cause of that case is not proven, and this change does not claim to repair it.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the fixed cap of three starts in six hours justified?** This change neither sets nor alters it. It is an existing limit of another part and is named in the record only to show that a run which stops again and again is still left alone.
- **Is it right that the count belongs to one machine?** It counts the starts of sessions on the machine that holds the queue, as before. This change adds nothing to that; it only ends the count at the time already written in it. After a move the other machine counts its own starts.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
