# Side-Effects Review — Group: old open notes are checked, and fewer old rows and records are read again

**Version / slug:** `group-old-notes-checked-and-records-read-once`

**Change class:** correction — corrects: observed: on 29 December 2026 old notes of an agent still said that something was open or waiting, many without a date, and the regular memory review had no step for them; on 29 December 2026 the server of an agent stood still for 1.1 to 1.4 seconds when a person wrote in a long conversation, because every earlier row was opened; on 29 December 2026 about half of the standstills of the server longer than one second, seen in half an hour, held repeated reads of the whole record of projects, and the longest of these took 1.5 to 2.2 seconds — surface: the regular review of the memory file and the first moments after a person sends a message and the reading of the record of projects

1. **Harm, one per member:** (1) An agent writes down that something is open or waiting. Later it is done, but the note stays, and a new session reads it and takes it for true. (2) When a person wrote in a long conversation, the server opened every earlier message and answer, although at most 12 lines are used, and stood still for 1.1 to 1.4 seconds. (3) Whoever asked for the state of a project made the server read and take apart the whole record again, often dozens of times in one go, and it could do nothing else in that time.
2. **Smallest change:** (1) The existing memory review gets one more step: a small search lists the lines that say open or waiting and have no date or one older than 14 days, and the session checks each one at its source. New notes start with their date. LIVE: with the installation; no setting is needed. (2) The look at the earlier words goes from the newest row back and stops as soon as it has what it needs: 12 lines, or, once the last message of the agent is found, a full space of 4,000 characters or 100 opened rows. LIVE: with the installation; no setting is needed. (3) The last complete read stays in memory together with the size, time and identity of each file. If all of them are the same at the next question, the kept answer is given; if one differs, the files are read as before. LIVE: with the installation; no setting is needed.
3. **Left out:** (1) The review reads the main memory file only, as before. There is no new job, no new schedule and no message to a person. (2) A conversation in which no message of the agent can be opened is still walked to its end while fewer than 12 lines are found. The search for earlier requests of the same person opens one key for each of them, as before. (3) The files of the record still grow without an end. Above 32 MB for one kind of record nothing is kept, and every question reads the files again as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Old notes that still say open are checked | group-old-notes-checked-and-records-read-once.md | upgrades/side-effects/old-notes-checked-and-records-read-once.eli16.md |
| Judging a new message opens a few earlier rows, not the whole conversation | group-old-notes-checked-and-records-read-once.md | upgrades/side-effects/old-notes-checked-and-records-read-once.eli16.md |
| Unchanged records are read once instead of at every question | group-old-notes-checked-and-records-read-once.md | upgrades/side-effects/old-notes-checked-and-records-read-once.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the memory review a revert does. For the look at earlier rows a revert does. For the record of projects a revert does.

## Side-effects questions

1. **Over-block:** An old line that only contains the word open in another sense is listed too; the session reads it in context and leaves it. No message is refused or held; very short lines from more than 100 rows back are no longer shown to the judge and are counted as left out. The kept read refuses nothing.
2. **Under-block:** A stale note without the words open or waiting is not listed by this search. If no message of the agent can be opened, every row is still opened until 12 lines are found, so such a conversation stays slow. Files of the record above 32 MB are read again at every question, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The session may edit its own notes, as before, and must not change the words of the owner. It only collects words for a judge that already exists. A read stays a read. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the search cannot run or the file is missing, nothing is listed and nothing is changed; the rest of the review goes on as before. The same order, the same limits of 12 lines and 4,000 characters, and the same rule that the last message of the agent stays whole. A row whose words or key are gone is skipped and counted as left out, as before. If a file cannot be looked at, or a read is incomplete, or a file changes during the read, nothing is kept and the next question reads again. The server uses more memory, up to about 110 MB for each kind of record that is read this way.
6. **External surfaces:** The installed memory review skill and one sentence in the instructions of the agent; no route, page, button or message; The judge of a new message may see a few very short old lines less; no route, setting, button or message is new; The same answers come from memory when nothing has changed; no route, page, button or message.
7. **Multi-machine posture:** Each installation reviews its own memory file and updates its own copy of the instructions. Each machine judges the messages it receives with the rows it already holds. Each machine keeps only its own records in memory; nothing new is sent.
8. **Rollback cost:** revert the commit, or one member's files. After a revert of the notes step, installed copies keep it until a later update changes it; notes that were dated stay dated. The look at earlier rows stores nothing. The kept read stores nothing in a new form, and the memory is free after a restart.

## Framework generality

The skill and the sentence in the instructions are plain text and the same for every framework. The look at earlier rows is the same for every framework; it runs in the server before a model is asked. The record of projects is read in the same way for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notes: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 19 of 23 cases of the test file pass and exactly four fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52615282594) and the Mac mini on 29 December 2026: all 24538 cases of the 646 named files pass (23594 unit, 389 integration, 555 end to end), none skipped.
- The look at earlier rows: without the repair but with the new test, joined with main, on a Linux machine on 29 December 2026: 39 of 40 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini on 29 December 2026: all 797 cases of the 16 named files pass (765 unit, 13 integration, 19 end to end), none skipped.
- The record of projects: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 4 of 5 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini on 29 December 2026: all 2269 cases of the 153 named files pass (1355 unit, 750 integration, 164 end to end), 2 more are switched off in main itself, before this change.

## 6b. Operator-surface quality

The memory review has no screen. The look at earlier rows has no screen. The record of projects has no new screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The memory review runs as often as before; it has one step more. The look at earlier rows adds no loop or timer; it ends sooner. The kept read adds no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The review looked for notes about things that no longer exist, for double entries and for size, not for open items. The loop went on after the last line it could use, only to count what it left out. The record was read in full for every question, also when nothing had changed.

## Constitution check

Checked for each change by 29 December 2026 (one check for the memory review; one check for the look at earlier rows; one check for the record of projects), every run completed; every point is answered in the member's record: One completed check for the memory review against 113 standards with seven points, all answered in its record, One completed check for the look at earlier rows against 113 standards with three points, all answered in its record, One completed check for the record of projects against 113 standards with three points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Old notes that still say open are checked

- **Harm:** an agent writes down that something is open or waiting. Later it is done, but the note stays. A new session reads it and takes it for true. On 29 December 2026 many such old notes were found, most of them without a date, so nobody could see how old they were. The regular memory review looks for notes about things that no longer exist, for double entries and for size. It did not ask whether an open item is still open.
- **Smallest change:** the existing memory review gets one more step. A small search lists the lines that say "open" or "waiting" and have no date or one older than 14 days. The session checks each one at its source and then dates, corrects or removes it. New notes start with their date.
- **Left out on purpose:** the review reads the main memory file only, as before. Notes in other folders of an agent are not covered. There is no new job, no new schedule and no message to a person.

### Summary of the change

src/scaffold/templates.ts holds the new sentence and the new step once. src/commands/init.ts uses both, for the skill and for the instructions added to an existing project. src/core/PostUpdateMigrator.ts brings both to installed agents, once, and leaves changed wording alone.

### Decision-point inventory

None in the program. Whether a note is still true is judged by the session that does the review, with the source in front of it. The search only selects lines.

### 1. Over-block

The search takes the first date on a line, and that can be the date of an event. Such a line is listed although it may be fresh. It costs one look.

### 2. Under-block

A line the session is not sure about, or one with the words of the owner, stays unchanged. If its date is missing or old, it is listed again at the next review, twice a day. An open item written in other words or in another language is not found. A line whose first date is recent or lies in the future is not listed, also when that date belongs to an event and nobody has checked the item.

### 3. Level-of-abstraction fit

Simplest sound route: the existing review, where stale notes are already looked for. A new job beside it would read the same file a second time.

### Framework generality

The skill and the sentence in the instructions are plain text and the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No new authority. The session may edit its own notes, as before. It must not change the words of the owner. Larger removals stay a proposal under the older rule of the same skill. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The updater changes exact sentences only. An installed skill that already has the step is left alone, and so is a sentence somebody changed. A second update changes nothing.

### 6. External surfaces

The installed memory review skill and one sentence in the instructions of the agent. No route, setting, button or message is new.

### 7. Multi-machine posture

Each installation reviews its own memory file and updates its own copy of the instructions. Nothing new is sent between machines. Where an agent already shares its memory file between machines, a corrected note travels with it as before.

### 8. Rollback cost

Revert the commit. New installations then get the old text. Installed copies keep the new step until a later update changes it; notes that were dated stay dated.

### Conclusion

The regular review now asks for a check of old open items in the main memory file, and the instructions ask for a date in new notes. Whether sessions do both well is looked at after the installation. The search reads one file and prints only line numbers. It runs inside a review that takes place anyway.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no loop is added. The review keeps its schedule. A checked line rests for 14 days before it is listed again.

### Evidence pointers

tests/unit/approval-where-required-skill-text.test.ts. The search reads one file and prints only line numbers. It runs inside a review that takes place anyway.

### Seen before

- **Searched:** the memory review, both texts that tell an agent how to write a note, the updater, and open pull requests.
- **Found:** the review runs twice a day and had no step for open items. The sentence about writing notes exists in two forms, one for new projects and one for projects that already had their own instructions.
- **Reused:** the same review, the same way of updating an installed skill, and the same place in the instructions.
- **Not a repeat:** four cases fail without the change.
- **Honest limit:** the cases show that the search finds the right lines and that the instructions arrive. They cannot show that a later session follows them. That is looked at after the installation.

### Constitution check

One completed run on 29 December 2026 at 12:36 Pacific, 113 standards, seven possible points, all answered. Two were right about this record, and it now says so. None asks for another change of the code.

- **Does the search miss open items written in other words (Recall by meaning)?** Yes, and the record says it. The search is one extra step for the most common words. The rest of the review reads the whole file, as before, and judges by meaning.
- **Is 14 days a fixed limit without a reason (Judgment Within Floors)?** It only decides which lines are looked at again without another reason. Without a pause, every open line would be checked twice a day. A session that sees that a younger note is out of date may correct it, as before.
- **Why only the main memory file (Judgment Within Floors)?** This review has always read that one file. Other folders of notes can be very large and need a way of their own. The record names this as not covered.
- **Can the first date on a line hide an unchecked note (Verify the State, Not Its Symbol)?** Yes. This point is right, and the record now names it. A line with a recent date of an event is not listed until that date is older than 14 days. After its first check, the date of the check stands in front.
- **Does each machine correct only its own copy (Always a Multi-Machine Entity)?** The review writes to the memory file as it did before, and whatever carries that file between machines carries the corrected note too. This change adds no other way.
- **Is there a measurement of the effect (Observability)?** No number is added. After the installation one looks at the lines that were listed and what became of them after two reviews.
- **Does the conclusion claim more than was shown?** It did, and it was changed. The cases show that the right lines are found and that the instructions arrive. What sessions do with them is looked at after the installation.

### Second-pass review

**Reviewer:** The session that looks after how much an agent has to read at its start, on 29 December 2026. It wrote none of the change, the cases or this record.

**Verdict:** PASS on the meaning, read as text

1. The first form was not passed. It could have replaced a date that says when something happened. Now the date of the check goes in front, and only an earlier date of a check is replaced.
2. The reader asked for a shorter sentence in the instructions, because every session reads them. How the review picks its lines stands in the skill alone.
3. The reader found the second place where the old sentence is written, for projects that already had their own instructions. Both places now use the same sentence, fresh and by the update.
4. The reader names the limit: the case for the dates checks the wording. That a session follows it is not proven.
5. After that three passages moved to other places, so that the change fits beside its neighbours. The reader compared both forms by program and confirmed the verdict for the last one.
6. This is a reading of the text. The test runs are listed apart.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts. Test file: tests/unit/approval-where-required-skill-text.test.ts.

- **Harm removed.** An agent writes down that something is open or waiting. Later it is done, but the note stays. A new session reads it and takes it for true. On 29 December 2026 many such old notes were found, most of them without a date, so nobody could see how old they were. The regular memory review looks for notes about things that no longer exist, for double entries and for size. It did not ask whether an open item is still open.
- **Smallest change.** The existing memory review gets one more step. A small search lists the lines that say "open" or "waiting" and have no date or one older than 14 days. The session checks each one at its source and then dates, corrects or removes it. New notes start with their date.
- **Left out on purpose.** The review reads the main memory file only, as before. Notes in other folders of an agent are not covered. There is no new job, no new schedule and no message to a person.
- **Over-block and under-block.** Over-block: an old line that only contains the word "open" in another sense is listed too; the session reads it in context and leaves it. Under-block: a stale note without the words "open" or "waiting" is not listed by this search.
- **Failure.** If the search cannot run or the file is missing, nothing is listed and nothing is changed. The rest of the review goes on as before.
- **Does the server wait?** No. The search runs in the session that does the review.
- **Layer and authority.** No new authority. The session may edit its own notes, as before. It must not change the words of the owner. Larger removals stay a proposal under the older rule of the same skill. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation reviews its own memory file and updates its own copy of the instructions. Nothing new is sent between machines. Where an agent already shares its memory file between machines, a corrected note travels with it as before.
- **External surfaces.** The installed memory review skill and one sentence in the instructions of the agent. No route, setting, button or message is new.
- **Rollback.** Revert the commit. New installations then get the old text. Installed copies keep the new step until a later update changes it; notes that were dated stay dated.
- LIVE: on with the installation.

### Seen before

- **Searched:** the memory review, both texts that tell an agent how to write a note, the updater, and open pull requests.
- **Found:** the review runs twice a day and had no step for open items. The sentence about writing notes exists in two forms, one for new projects and one for projects that already had their own instructions.
- **Reused:** the same review, the same way of updating an installed skill, and the same place in the instructions.
- **Not a repeat:** four cases fail without the change.
- **Honest limit:** the cases show that the search finds the right lines and that the instructions arrive. They cannot show that a later session follows them. That is looked at after the installation.

### Constitution check

One completed run on 29 December 2026 at 12:36 Pacific, 113 standards, seven possible points, all answered. Two were right about this record, and it now says so. None asks for another change of the code.

- **Does the search miss open items written in other words (Recall by meaning)?** Yes, and the record says it. The search is one extra step for the most common words. The rest of the review reads the whole file, as before, and judges by meaning.
- **Is 14 days a fixed limit without a reason (Judgment Within Floors)?** It only decides which lines are looked at again without another reason. Without a pause, every open line would be checked twice a day. A session that sees that a younger note is out of date may correct it, as before.
- **Why only the main memory file (Judgment Within Floors)?** This review has always read that one file. Other folders of notes can be very large and need a way of their own. The record names this as not covered.
- **Can the first date on a line hide an unchecked note (Verify the State, Not Its Symbol)?** Yes. This point is right, and the record now names it. A line with a recent date of an event is not listed until that date is older than 14 days. After its first check, the date of the check stands in front.
- **Does each machine correct only its own copy (Always a Multi-Machine Entity)?** The review writes to the memory file as it did before, and whatever carries that file between machines carries the corrected note too. This change adds no other way.
- **Is there a measurement of the effect (Observability)?** No number is added. After the installation one looks at the lines that were listed and what became of them after two reviews.
- **Does the conclusion claim more than was shown?** It did, and it was changed. The cases show that the right lines are found and that the instructions arrive. What sessions do with them is looked at after the installation.

### Framework generality

The skill and the sentence in the instructions are plain text and the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: Judging a new message opens a few earlier rows

- **Harm:** when a person writes, the agent judges what they ask for. For that it looks at the words before the message. It opened every earlier message and answer of the conversation, one small key file for each, although at most 12 lines are used. On 29 December 2026 the whole server stood still for 1.1 to 1.4 seconds each time a person wrote in a long conversation. Nothing else was answered in that time.
- **Smallest change:** the look goes from the newest row back and stops as soon as it has what it needs: 12 lines, or, once the last message of the agent is found, a full space of 4,000 characters or 100 opened rows. The number of lines left out is counted without opening them.
- **Left out on purpose:** a conversation in which no message of the agent can be opened is still walked to its end, as long as fewer than 12 lines are found, because that message is wanted also from far back. The search for earlier requests of the same person opens one key for each of them, as before.

### Summary of the change

src/intentAlignment/IntentIntake.ts stops the loop that collects the earlier words as soon as nothing more is needed, and counts the lines left out as all rows minus the shown ones.

### Decision-point inventory

What a message asks for is judged as before, by the same judge with the same question. Only the end of the search for earlier words is new, and that is a fixed rule.

### 1. Over-block

Very short lines from more than 100 rows back, which sometimes filled the last bit of space, are no longer shown to the judge. They are counted as left out.

### 2. Under-block

If no message of the agent can be opened, every row is still opened until 12 lines are found. A conversation like that stays slow.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that collects these words. A store of opened rows beside it would keep private words in memory longer than needed.

### Framework generality

The step works the same for claude-code, codex-cli, gemini-cli and every other framework. It runs in the server, before any model is asked.

### 4. Signal and authority

No new authority. The step only collects words for a judge that already exists. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment is made and no model call is added. An existing judge may see a few tiny old lines less. The owner of that judgment read the change and agreed.

### 5. Interactions

The order of the lines, the whole last message of the agent and the limit of 12 lines stay. The text for the judge names the number of lines left out, and that number is still exact.

### 6. External surfaces

The judge of a new message may see a few tiny old lines less. No route, setting, button or message is new.

### 7. Multi-machine posture

Each machine judges the messages it receives, with the rows and keys it already holds. Nothing new is sent between machines.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The number of rows opened for one message no longer grows with the conversation, except when no message of the agent can be read. How much time that saves is measured after the installation. In the test a conversation of 3,000 short rows opens 12 instead of 3,000, and one of 3,000 long rows opens 100.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no loop is added. An existing loop ends earlier.

### Evidence pointers

tests/unit/intent-alignment-intake.test.ts. In the test a conversation of 3,000 short rows opens 12 instead of 3,000, and one of 3,000 long rows opens 100.

### Seen before

- **Searched:** the place that collects the earlier words, its one caller, the text for the judge, the key store, and open pull requests.
- **Found:** the loop went on after the last line it could use, only to count what it left out. That number is known without opening anything.
- **Reused:** the same order, the same limits of 12 lines and 4,000 characters, and the same rule that the last message of the agent stays whole.
- **Not a repeat:** one case fails without the change.
- **Honest limit:** the standstill was measured on a running server, the cause was found by reading, and the test counts opened rows, not seconds. The time is measured again after the installation.

### Constitution check

One completed run on 29 December 2026 at 13:47 Pacific, 113 standards, three possible points, all answered. One was right about this record, and it was corrected. None asks for another change of the code.

- **Can a decisive line stand 101 rows back (Judgment Within Floors)?** The newest lines come first. Row 101 is reached only when fewer than 12 lines were taken from the last 100 rows, so the space of 4,000 characters is nearly full and only a very short line would still fit. Such a line came without the longer ones around it. The owner of this judgment read the limit and agreed that a lone short line can mislead more than it helps. The number itself is a chosen one: without any limit the test conversation with long rows would still open all 3,000 rows. After the installation the next 20 judged messages are compared with the old look.
- **Do 12 lines and 4,000 characters cut what the judge needs (Never Silently Cut the Data)?** Both limits are older than this change and stay as they are. Nothing is cut in silence: the judge is told how many earlier lines are left out, and that number is exact.
- **Was the saved time measured (Verify the State)?** No. The test counts opened rows. The conclusion said more than that, and it was corrected. The time is measured on a running server after the installation.

### Second-pass review

**Reviewer:** Another session of the same agent, on 29 December 2026, for the code. The session that owns this judgment read what the judge will see. Neither wrote the change, the cases or this record.

**Verdict:** PASS on the code, read, no test run by the reader

1. The first idea was to stop as soon as the space is full. That could have lost the last message of the agent, which is taken even over the space. The look now ends there only once that message is found. A case has 150 long messages before it.
2. The number of lines left out is all rows minus the shown ones. That is the same number as before.
3. The limit of 100 rows changes one thing: tiny old lines from further back, which sometimes filled the last bit of space, are no longer shown. The owner of the judgment agreed, because a lone "ok" without its question can mislead more than it helps.
4. A conversation in which no message of the agent can be opened is still walked to its end. That is rare and is named in this record.

Tier 1. Runtime file: src/intentAlignment/IntentIntake.ts. Test file: tests/unit/intent-alignment-intake.test.ts.

- **Harm removed.** When a person writes, the agent judges what they ask for. For that it looks at the words before the message. It opened every earlier message and answer of the conversation, one small key file for each, although at most 12 lines are used. On 29 December 2026 the whole server stood still for 1.1 to 1.4 seconds each time a person wrote in a long conversation. Nothing else was answered in that time.
- **Smallest change.** The look goes from the newest row back and stops as soon as it has what it needs: 12 lines, or, once the last message of the agent is found, a full space of 4,000 characters or 100 opened rows. The number of lines left out is counted without opening them.
- **Left out on purpose.** A conversation in which no message of the agent can be opened is still walked to its end, as long as fewer than 12 lines are found, because that message is wanted also from far back. The search for earlier requests of the same person opens one key for each of them, as before.
- **Over-block and under-block.** Over-block: none; no message is refused or held. Under-block: a conversation without any readable message of the agent is still opened to its end.
- **Failure.** A row whose words or key are gone is skipped and counted as left out, as before.
- **Does the server wait?** Less than before. The look runs in the server while it judges a new message; it now opens a few rows instead of all.
- **Layer and authority.** No new authority. The step only collects words for a judge that already exists. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine judges the messages it receives, with the rows and keys it already holds. Nothing new is sent between machines.
- **External surfaces.** The judge of a new message may see a few tiny old lines less. No route, setting, button or message is new.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** the place that collects the earlier words, its one caller, the text for the judge, the key store, and open pull requests.
- **Found:** the loop went on after the last line it could use, only to count what it left out. That number is known without opening anything.
- **Reused:** the same order, the same limits of 12 lines and 4,000 characters, and the same rule that the last message of the agent stays whole.
- **Not a repeat:** one case fails without the change.
- **Honest limit:** the standstill was measured on a running server, the cause was found by reading, and the test counts opened rows, not seconds. The time is measured again after the installation.

### Constitution check

One completed run on 29 December 2026 at 13:47 Pacific, 113 standards, three possible points, all answered. One was right about this record, and it was corrected. None asks for another change of the code.

- **Can a decisive line stand 101 rows back (Judgment Within Floors)?** The newest lines come first. Row 101 is reached only when fewer than 12 lines were taken from the last 100 rows, so the space of 4,000 characters is nearly full and only a very short line would still fit. Such a line came without the longer ones around it. The owner of this judgment read the limit and agreed that a lone short line can mislead more than it helps. The number itself is a chosen one: without any limit the test conversation with long rows would still open all 3,000 rows. After the installation the next 20 judged messages are compared with the old look.
- **Do 12 lines and 4,000 characters cut what the judge needs (Never Silently Cut the Data)?** Both limits are older than this change and stay as they are. Nothing is cut in silence: the judge is told how many earlier lines are left out, and that number is exact.
- **Was the saved time measured (Verify the State)?** No. The test counts opened rows. The conclusion said more than that, and it was corrected. The time is measured on a running server after the installation.

### Framework generality

The step works the same for claude-code, codex-cli, gemini-cli and every other framework. It runs in the server, before any model is asked.

## Member: Unchanged records are read once

- **Harm:** an agent keeps a record of its projects in a file that only grows. Whoever asked for the state of a project made the server read and take apart the whole file again, often dozens of times in one go. On 29 December 2026 about half of the standstills of more than one second that were seen in half an hour held such reads, and the longest of these took 1.5 to 2.2 seconds.
- **Smallest change:** the last complete read stays in memory together with the size, time and identity of each file. If all of them are the same at the next question, the kept answer is given. If one differs, the files are read as before.
- **Left out on purpose:** the files still grow without an end, and that is not solved here. Above 32 MB for one kind of record nothing is kept, and every question reads the files again as before. The callers still ask as often as they did.

### Summary of the change

src/core/CoherenceJournal.ts takes a stamp of all files before and after a complete read and keeps the entries when both are equal and the files are not larger than 32 MB. Each caller gets a list of its own around the shared entries.

### Decision-point inventory

None. The stamp of the files decides by a fixed rule whether they are read again.

### 1. Over-block

None. A read that is not kept only costs the time it cost before.

### 2. Under-block

A file that is rewritten with the same size, the same time to the millisecond and the same identity would not be noticed. These records are only added to or moved into the archive, and both are noticed.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that makes the complete read. A store in each caller would have to be right several times.

### Framework generality

The record belongs to the server and is read the same way for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No new authority. A read stays a read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The callers share the entries, so none of them may change one. Today none does, and the comment at the function says so. The smaller limit of a caller still counts, also for a kept answer.

### 6. External surfaces

None. The same answers come from memory when nothing has changed. The server uses more memory, up to about 110 MB for each kind of record that is read this way; two kinds are today.

### 7. Multi-machine posture

Each machine keeps only its own records in memory. The records of other machines are read where they were read before. Nothing new is sent.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form, and the memory is free after a restart.

### Conclusion

The same questions get the same answers, and the files are read only after a change. The standstills and the number of reads are measured again after the installation. The growth of the files stays a task of its own. On a copy of a record file, one read cost 14 milliseconds and a kept answer less than 0.01. Kept entries take about three and a half times the size of the files: at the limit of 32 MB about 110 MB for one kind of record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no loop is added. Nothing is read ahead.

### Evidence pointers

tests/unit/CoherenceJournal-read-complete.test.ts. On a copy of a record file, one read cost 14 milliseconds and a kept answer less than 0.01. Kept entries take about three and a half times the size of the files: at the limit of 32 MB about 110 MB for one kind of record.

### Seen before

- **Searched:** all callers of the complete read, the reader for the records of other machines, and open pull requests.
- **Found:** the reader for other machines already keeps its last answer in the same way. The one for the own records did not.
- **Reused:** the same idea of a stamp per file, and the existing rules for a complete read.
- **Not a repeat:** one case fails without the change.
- **Honest limit:** that no caller changes a kept entry was checked by a search and by reading, not by a test. The time is measured again after the installation.

### Constitution check

One completed run on 29 December 2026 at 13:47 Pacific, 113 standards, three possible points, all answered. None asks for another change of the code.

- **Is 32 MB a limit without a reason (Judgment Within Floors)?** It is a ceiling for memory, not a judgment. Kept entries take about three and a half times the size of the files, measured on one file, so the limit means about 110 MB for one kind of record. Above it every answer is still right and only takes as long as before. A limit that follows the free memory would be a larger change.
- **Do the callers share entries that one of them could change (Structure Beats Willpower)?** Yes. Each caller gets a list of its own, and a test shows that emptying it harms nobody. The entries inside are shared. A copy or a lock of every entry at every question would bring back a part of the cost. All callers were searched and read, and none changes an entry. The comment stands at the function where a new caller looks. That is weaker than a lock, and the record says so.
- **Is the growth of the files only put off (No Deferrals)?** This change does not claim to solve it. It takes away the repeated reading, which is a fault of its own. A change of its own that slows the growth is ordered, with a builder and a day in January 2027. If the limit is passed, the standstills return, and the measurement after the installation looks at exactly these reads.

### Second-pass review

**Reviewer:** Another session of the same agent, on 29 December 2026. It wrote none of the change, the cases or this record.

**Verdict:** PASS on the code, read, no test run by the reader

1. The stamp is taken before and after the read. An added line, a file moved into the archive, an incomplete read and the limit of a caller are handled as they should be.
2. The entries are shared between callers. The reader searched the parts of the program that use them and opened every place that looked like a change. All of them change their own new objects. This was a search and a reading, not a proof by a run.
3. The first form kept files up to 16 MB. The record grows fast enough to pass that within days, and then the standstills would have come back without a word. The limit is now 32 MB. The reader named this one number in advance and confirmed that the reading covers it.
4. The growth of the record itself is not solved by this change.

Tier 1. Runtime file: src/core/CoherenceJournal.ts. Test file: tests/unit/CoherenceJournal-read-complete.test.ts.

- **Harm removed.** An agent keeps a record of its projects in a file that only grows. Whoever asked for the state of a project made the server read and take apart the whole file again, often dozens of times in one go. On 29 December 2026 about half of the standstills of more than one second that were seen in half an hour held such reads, and the longest of these took 1.5 to 2.2 seconds.
- **Smallest change.** The last complete read stays in memory together with the size, time and identity of each file. If all of them are the same at the next question, the kept answer is given. If one differs, the files are read as before.
- **Left out on purpose.** The files still grow without an end, and that is not solved here. Above 32 MB for one kind of record nothing is kept, and every question reads the files again as before. The callers still ask as often as they did.
- **Over-block and under-block.** Over-block: none; nothing is refused. Under-block: files above 32 MB are read again at every question, as before.
- **Failure.** If a file cannot be looked at, or a read is incomplete, or a file changes during the read, nothing is kept and the next question reads again.
- **Does the server wait?** Less than before. The files are read in the server as until now, but only after a change.
- **Layer and authority.** No new authority. A read stays a read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps only its own records in memory. The records of other machines are read where they were read before. Nothing new is sent.
- **External surfaces.** None. The same answers come from memory when nothing has changed. The server uses more memory, up to about 110 MB for each kind of record that is read this way; two kinds are today.
- **Rollback.** Revert the commit. Nothing is stored in a new form, and the memory is free after a restart.
- LIVE: on with the installation.

### Seen before

- **Searched:** all callers of the complete read, the reader for the records of other machines, and open pull requests.
- **Found:** the reader for other machines already keeps its last answer in the same way. The one for the own records did not.
- **Reused:** the same idea of a stamp per file, and the existing rules for a complete read.
- **Not a repeat:** one case fails without the change.
- **Honest limit:** that no caller changes a kept entry was checked by a search and by reading, not by a test. The time is measured again after the installation.

### Constitution check

One completed run on 29 December 2026 at 13:47 Pacific, 113 standards, three possible points, all answered. None asks for another change of the code.

- **Is 32 MB a limit without a reason (Judgment Within Floors)?** It is a ceiling for memory, not a judgment. Kept entries take about three and a half times the size of the files, measured on one file, so the limit means about 110 MB for one kind of record. Above it every answer is still right and only takes as long as before. A limit that follows the free memory would be a larger change.
- **Do the callers share entries that one of them could change (Structure Beats Willpower)?** Yes. Each caller gets a list of its own, and a test shows that emptying it harms nobody. The entries inside are shared. A copy or a lock of every entry at every question would bring back a part of the cost. All callers were searched and read, and none changes an entry. The comment stands at the function where a new caller looks. That is weaker than a lock, and the record says so.
- **Is the growth of the files only put off (No Deferrals)?** This change does not claim to solve it. It takes away the repeated reading, which is a fault of its own. A change of its own that slows the growth is ordered, with a builder and a day in January 2027. If the limit is passed, the standstills return, and the measurement after the installation looks at exactly these reads.

### Framework generality

The record belongs to the server and is read the same way for claude-code, codex-cli, gemini-cli and every other framework.
