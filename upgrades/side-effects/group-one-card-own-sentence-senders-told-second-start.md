# Side-Effects Review — Group: one card per request, only an exact yes counts, word of lost letters and a second start

**Version / slug:** `group-one-card-own-sentence-senders-told-second-start`

**Change class:** correction — corrects: observed: replacing a promise could leave multiple open cards for one request, also after new duplicates had been prevented; and the sorting of feedback reports took every kept text whose owner allows an AI to read it, without comparing the sentence the owner agreed to, and an agent that no longer receives reports ignored a withdrawal for one it still holds, both found on 29 December in the trial before receiving is switched on; and between 23 and 29 December 2026 none of the letters between sessions that were given up carried a mark whether its sender was told; and on 28 December 2026, in cases run on the unchanged monitor, a message waited, its session was gone, the one fresh start failed, and no second one followed — surface: the work board, and the sorting of feedback reports and the receiving of approved report texts, and an agent hears that its letter did not arrive, also after a restart, and conversations whose session ended

1. **Harm, one per member:** (1) When the agent replaced its promise to do a piece of work, the new promise got a card of its own and the first card stayed open. People saw one request several times. (2) The sorting looks only at whether an AI may read a report, not at what the owner was told it is for. And if receiving is switched off again, a report that is already here cannot be taken back until it is switched on. (3) When a letter between agents cannot be delivered, its sender is told. If that notice had to wait and the server restarted first, nobody knew of it any more, and the sender never heard of the loss. (4) A message waits, its session is gone, and the monitor starts the conversation exactly once. If that start falls into an outage of a few minutes, nothing follows, and the person has to write again.
2. **Smallest change:** (1) The sweep that runs over the board anyway adds the missing promises to the oldest open card of the same verified request. When that card covers them all, the untouched copy leaves the lists. LIVE: on with the installation. (2) One more condition where the agreed texts are collected: the sentence must be exactly the one our own question shows. With receiving off, a withdrawal is still opened by an agent that holds a record. LIVE: on with the installation; it switches nothing on. (3) The two marks, that a notice waits and that the sender was told, are written on the letter where it lies. A small list names the waiting ones, and a start of the server reads it. LIVE: on with the installation. (4) The monitor that makes the one start tries again after a start that failed: after 2, 5 and 15 minutes. LIVE: on with the installation.
3. **Left out:** (1) Different requests, work for others and cards somebody acted on stay separate. (2) The step that repairs reported problems asks for the permission in a change of its own. A text with another sentence stays kept until it is taken back or its 90 days are over; only no model gets it. (3) Which letters are given up, when, and the words of the notice stay as they are. No letter is sent again. (4) A session that ran and then ended gets no second start, as today. The two other places that start a conversation stay as they are until this one has been in use for a week.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Show one card for repeated copies of the same request | group-one-card-own-sentence-senders-told-second-start.md | upgrades/side-effects/one-card-own-sentence-senders-told-second-start.eli16.md |
| Only a yes to our own sentence lets an AI read a report | group-one-card-own-sentence-senders-told-second-start.md | upgrades/side-effects/one-card-own-sentence-senders-told-second-start.eli16.md |
| The sender of a letter that was given up is told | group-one-card-own-sentence-senders-told-second-start.md | upgrades/side-effects/one-card-own-sentence-senders-told-second-start.eli16.md |
| A conversation whose fresh start fails is started again | group-one-card-own-sentence-senders-told-second-start.md | upgrades/side-effects/one-card-own-sentence-senders-told-second-start.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each closes a gap in which something a person or an agent relied on was shown twice, taken for granted or lost, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the cards a revert does. For the reports a revert does. For the letters a revert does. For the starts a revert does.

## Side-effects questions

1. **Over-block:** A personal edit, a question, evidence, a hold, a claim or a pickup keeps a copy separate, although it may be the same request. A yes to an older or a longer sentence does not count. Nothing is refused or held back. A start can be held back for up to 15 minutes after a failed one; before, there was no second start at all.
2. **Under-block:** If the older card is closed or full, it cannot take the missing promises and the copy stays visible. The comparison says that the sentence is ours; that the owner was really shown it is up to the program that asks. Letters given up before this change carry no mark and stay quiet. If the server stops between a notice and its mark, that notice can come twice, as before. An outage longer than about 22 minutes still ends with a notice, and the person has to write again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No approval moves from one card to another. For the reports a model may now read less than before, never more. For the letters no permission changes. For the starts no permission changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Finishing or archiving the older card does not undo a completed join. Records and histories stay separate. Both readers get their texts from the one function that now compares the sentence. The store of the letters writes the mark; who is told, and when, is still decided in the one place that did so before. Every try asks which computer has the conversation and whether an answer came meanwhile.
6. **External surfaces:** The board and the list above a conversation leave out joined copies; an old address leads to the card that stays; The answer to somebody who takes a report back; The present notice about a letter that did not arrive; A conversation goes on by itself after a short outage.
7. **Multi-machine posture:** Each computer derives the same result from the same records; one that misses a record can show both cards until it has caught up. The agent that holds a report compares and takes back. Each computer keeps the letters and the list of its own sessions. The count is held by the computer that has the conversation.
8. **Rollback cost:** revert the commit, or one member's files. Promises already added stay on the older card. Nothing new is stored for the reports. The older code ignores the small list. Nothing is stored for the starts.

## Framework generality

The board uses the same stored facts for every engine. The texts are chosen before any model is, alike for every engine. Letters are the same for every engine. The monitor starts conversations of every engine in the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The cards: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 72 of 80 cases of the four test files pass and exactly eight fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 892 cases of the 45 named files pass (685 unit, 195 integration, 12 end to end), none skipped.
- The reports: without the repair but with the new tests, joined with main, on the MacBook Pro on 29 December 2026: 4 of 6 cases of the two test files pass and exactly two fail. With the repair, joined with main, on the Mac mini on 29 December 2026: all 456 cases of the 69 named files pass (244 unit, 60 integration, 152 end to end), 4 more are switched off in main itself, before this change.
- The letters: on 29 December 2026, on the release this change is built on: without the change exactly two cases of its two test files fail, the one that restarts the server parts and the one that holds the two lines in the server. With it both files and two checks over the whole code pass on Linux, 57 cases. The two longer lists, 183 files, have no failed case on Linux on the same release; one of these files runs only on a Mac and passed there on the release before.
- The starts: joined with that day's main branch on 28 December 2026, without the change exactly the eight planned cases fail, seven new ones and an older one that was adapted. With it, on the release this change is built on, 68 files with 2,105 cases pass on Linux and 3 files with 40 cases on a Mac, none failed; three of the cases are skipped on every machine, because they need a voice tool. A trial with a test agent on 29 December started a conversation again after four failed starts.

## 6b. Operator-surface quality

The lists show fewer cards; one line names the join at an old address. No page changes for the reports. No page changes for the letters. No page changes for the starts.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The sweep that exists looks again for missing promises. The reports add no loop or timer. The letters add no loop or timer; the list is read once at the start. The tries use the look the monitor already makes once a minute, and they end after the last one.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The rule that finds the card of a request existed; the sweep now applies it to older copies too. The sentence was already kept with each report; it is now also compared. The marks were already there for letters that still wait; now letters that were given up get them too. The monitor already made one start; now a failed one is followed by others.

## Constitution check

Checked for each change by 29 December 2026 (one check for the cards; one check for the reports; one check for the letters; one check for the starts), every run completed; every point is answered in the member's record: One completed check for the cards against 113 standards with one question about the limit of references, answered in its record, One completed check for the reports against 113 standards with five points, each answered in its record, One completed check for the letters, every point answered in its record, One completed check for the starts against 113 standards with six remarks, each answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Show one card for repeated copies of the same request

- **Harm:** Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.
- **Smallest change:** The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.
- **Left out on purpose:** Different requests, outward work and cards with separate activity stay visible. If the older card is closed, waiting for confirmation or full, it cannot take missing references. The younger card remains visible until every reference is covered.

### Summary of the change

The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.

### Decision-point inventory

- No approval moves between cards. A person acting on a card protects it. Only the owner and agent see the related card addresses. The change grants no new access to conversations.
- Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.

### 1. Over-block

An automatic project assignment or a system note alone does not establish separate work. A personal edit, a question, evidence, a hold, a claim or a pickup keeps the copy separate.

### 2. Under-block

An incomplete link leaves the card visible. Finishing or archiving the older card does not undo a completed link. Records and histories stay separate.

### 3. Level-of-abstraction fit

Simplest sound route: The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.

### Framework generality

The board uses the same stored facts for every agent engine.

### 4. Signal and authority

No approval moves between cards. A person acting on a card protects it. Only the owner and agent see the related card addresses. The change grants no new access to conversations. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.

### 6. External surfaces

The board and the list above the conversation omit joined copies. The owner and agent can follow the older card from a direct link to the copy.

### 7. Multi-machine posture

Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.

### 8. Rollback cost

Reverting restores the previous lists. Promise references already added stay on the older card. The old reader can choose either card for a shared reference.

### Conclusion

Different requests, outward work and cards with separate activity stay visible. If the older card is closed, waiting for confirmation or full, it cannot take missing references. The younger card remains visible until every reference is covered. Compare the open board, the cards above the conversation and the original links. The tests exercise three copies, a second reader receiving records in reverse order and a server restart.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing sweep revisits missing references. No new job, timer or message is needed.

### Evidence pointers

tests/unit/agent-work-cards-store.test.ts, tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts and tests/e2e/agent-work-cards-alive.test.ts. Compare the open board, the cards above the conversation and the original links. The tests exercise three copies, a second reader receiving records in reverse order and a server restart.

### Seen before

Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.

### Constitution check

On 29 December 2026 at 09:42 Pacific, one completed run checked 113 standards and raised one question about the reference limit.

The store rejects any record with more than twenty references. Both the repair and the ordinary writer use that same limit. When there is no space for a reference, the younger card remains visible. No promise is dropped to make room.

### Second-pass review

**Reviewer:** Jobs and Projects

**Verdict:** CODE PASS on revision 3, subject to the type check and tests.

The reader identified two gaps in the first revision. An automatic note or a project assignment could keep a duplicate visible. A member opening a direct link could also receive an archive marker. The reader checked the revised rule and the new examples. A person setting the project keeps that card separate. A system note and an automatic filing alone do not. A member gets neither a link to another card nor a marker suggesting someone archived this one.

The reader independently checked which cards would qualify. The check found the intended duplicates and left distinct requests from one message separate. It did not exercise the installed page. That check follows installation.

The author checked the readers of the card list. The board and the source conversation list omit joined copies. The project graph excludes the archived status. The pickup controller can still check conversation ownership, but receives no pickup for a joined card. The runtime sees no pending work, no releasable hold and no quiet retry on that copy. Its history, creation records, replication checks and conversation setup still cover every card. The approval statistics count actual decisions. A policy change cannot start a joined card. The startup log and capability inventory still count stored records, including joined copies.

The reviewer confirmed that the only further change gives each example in the counting test its own message and promise. The expected counts and the production logic are unchanged.

Tier 1. Runtime file: src/core/WorkBoardService.ts, src/core/WorkBoardRequestGate.ts, src/core/workBoardViews.ts and src/core/workSourceCards.ts. Test file: tests/unit/agent-work-cards-store.test.ts, tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts and tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.
- **Smallest change.** The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.
- **Left out on purpose.** Different requests, outward work and cards with separate activity stay visible. If the older card is closed, waiting for confirmation or full, it cannot take missing references. The younger card remains visible until every reference is covered.
- **Over-block and under-block.** An automatic project assignment or a system note alone does not establish separate work. A personal edit, a question, evidence, a hold, a claim or a pickup keeps the copy separate.
- **Failure.** An incomplete link leaves the card visible. Finishing or archiving the older card does not undo a completed link. Records and histories stay separate.
- **Does the server wait?** The existing sweep uses its current write budget. Reads use the local card records and do not contact another service.
- **Layer and authority.** No approval moves between cards. A person acting on a card protects it. Only the owner and agent see the related card addresses. The change grants no new access to conversations. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.
- **External surfaces.** The board and the list above the conversation omit joined copies. The owner and agent can follow the older card from a direct link to the copy.
- **Rollback.** Reverting restores the previous lists. Promise references already added stay on the older card. The old reader can choose either card for a shared reference.
- LIVE: After installation, compare the Work page and the list above the conversation at desktop and phone widths. Check the original links and confirm that different requests stay separate.

### Seen before

Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.

### Constitution check

On 29 December 2026 at 09:42 Pacific, one completed run checked 113 standards and raised one question about the reference limit.

The store rejects any record with more than twenty references. Both the repair and the ordinary writer use that same limit. When there is no space for a reference, the younger card remains visible. No promise is dropped to make room.

### Framework generality

The board uses the same stored facts for every agent engine.

## Member: Only a yes to our own sentence lets an AI read a report

- **Harm:** the sorting looks only at whether an AI may read a report, not at what the owner was told it is for. A yes to another sentence would count like a yes to ours. And if receiving is switched off again, a report that is already here cannot be taken back until it is switched on.
- **Smallest change:** one more condition where the agreed texts are collected: the sentence must be exactly the one our own question shows. And with receiving off, a withdrawal is still opened by an agent that holds a record.
- **Left out on purpose:** the step that repairs reported problems asks for the permission in a change of its own. A text with another sentence stays kept and visible to its reader until it is taken back or its 90 days are over; only no model gets it.

### Summary of the change

readAgreedTexts gives on a kept text only if aiMayRead is true and its use equals REPORT_TEXT_USE; any other kept text makes its number unusable, as a text without permission did before. In bootstrapThreadline the check for receiveReportTexts lets a withdrawal pass if the inbox has records. A withdrawal for a report that is not held is then noted within the existing limits, so that a late copy is refused. An agent without records opens nothing; the sender repeats its withdrawal, so it is written down as soon as receiving is on again.

### Decision-point inventory

The permission of the owner decides what a model may read, and it now covers the purpose too. No model decides it.

### 1. Over-block

A yes to an older or a longer sentence does not count.

### 2. Under-block

The comparison says that the sentence is ours. That the owner was really shown it is up to the program that asks; for ours that is the question in the private chat.

### 3. Level-of-abstraction fit

Simplest sound route: the one function from which both readers get their texts, and the one place that decides whether an incoming report message is opened.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The texts are chosen before any model is.

### 4. Signal and authority

The permission of the owner is read more strictly. Nobody gets a new right. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The sorting, the readiness review, the daily limit and the deletion after 90 days work as before. A new report is not opened while receiving is off.

### 6. External surfaces

The sorting of reports, and the answer to a withdrawal. No screen, no message to a person.

### 7. Multi-machine posture

Only the machine that collects the reports holds these texts, and it sorts them. They are not copied to another machine, because a report taken back must be gone everywhere at once. For a team nothing changes: nobody may read more than before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

No word reaches a model without a yes to our sentence, and a report can be taken back at any time. Without the change exactly the two new cases fail: the sorting takes the texts with another sentence, and the withdrawal is never confirmed while receiving is off.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A text without a fitting yes stays unread until its owner takes it back or its 90 days are over. A withdrawal is answered once for each time it is asked.

### Evidence pointers

one new case each in tests/unit/feedback-factory/agreed-reports.test.ts and tests/e2e/threadline/report-texts-sent-alive.test.ts; the fixture tests/fixtures/agreedReports.ts now uses our sentence unless a case names another. Without the change exactly the two new cases fail: the sorting takes the texts with another sentence, and the withdrawal is never confirmed while receiving is off.

### Seen before

- **Searched:** every place that reads the store of approved texts, every place that shows the sentence, and the open changes on the same files.
- **Found:** both readers, the sorting and the readiness review, take their texts from one function. The question of the owner uses one fixed sentence.
- **Differs:** the record already proves that text, sentence and permission belong together. It did not say whether the sentence is ours.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named five points.

- **A longer sentence with the same meaning does not count.** Intended. A yes is a promise about exact words, and nobody but the owner can say that other words are meant the same. The way back is easy: ask again with our sentence.
- **The sentence in the record does not prove that the owner saw it.** True, and it stands under under-block. Our own question shows it in the private chat of the owner right before the tap. For another program we can only say what it claims, as before.
- **With receiving off, an agent without any record ignores a withdrawal.** Right, and harmless; it stands in the summary now. The sender stops offering the report at once and repeats its withdrawal, and while receiving is off no report is opened. So nothing can arrive that was taken back.
- **The texts stay on one machine.** Unchanged. The reason stands here now: a report that is taken back must be gone everywhere at once.
- **A report is deleted after 90 days.** Unchanged. The question tells the owner so before the yes, so keeping it longer would break what was promised.

**Simplest route.** One comparison at the one place where both readers get their texts, and one condition at the one place that opens a report message.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code

- Both readers share the exact comparison of the sentence, and a report number that two records use stays excluded.
- With receiving off and records present, a withdrawal still reaches the inbox, while the text of a new report stays sealed.
- The reviewer read the tests and did not run them. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/feedback-factory/agreedReports.ts and src/threadline/ThreadlineBootstrap.ts. Test file: one new case each in tests/unit/feedback-factory/agreed-reports.test.ts and tests/e2e/threadline/report-texts-sent-alive.test.ts; the fixture tests/fixtures/agreedReports.ts now uses our sentence unless a case names another.

- **Harm removed.** The sorting looks only at whether an AI may read a report, not at what the owner was told it is for. A yes to another sentence would count like a yes to ours. And if receiving is switched off again, a report that is already here cannot be taken back until it is switched on.
- **Smallest change.** One more condition where the agreed texts are collected: the sentence must be exactly the one our own question shows. And with receiving off, a withdrawal is still opened by an agent that holds a record.
- **Left out on purpose.** The step that repairs reported problems asks for the permission in a change of its own. A text with another sentence stays kept and visible to its reader until it is taken back or its 90 days are over; only no model gets it.
- **Over-block and under-block.** If we change our sentence later, a yes to the old one no longer counts, and those reports stay unread until their owners agree again. That is intended: the new sentence may promise something else. If two records use one report number and one of them has another sentence, neither is read, as before for a text that no AI may read.
- **Failure.** A record that cannot be read gives no words, as before. If a withdrawal cannot be written down, nothing is confirmed and the sender asks again.
- **Does the server wait?** No. One comparison for each kept text at the start of a run, and one look into a folder when a withdrawal arrives while receiving is off.
- **Layer and authority.** The permission of the owner is read more strictly. Nobody gets a new right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that collects the reports holds these texts, and it sorts them. They are not copied to another machine, because a report taken back must be gone everywhere at once. For a team nothing changes: nobody may read more than before.
- **External surfaces.** The sorting of reports, and the answer to a withdrawal. No screen, no message to a person.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: with the installation. The receiving of reports stays off until it is switched on by a step of its own.

### Seen before

- **Searched:** every place that reads the store of approved texts, every place that shows the sentence, and the open changes on the same files.
- **Found:** both readers, the sorting and the readiness review, take their texts from one function. The question of the owner uses one fixed sentence.
- **Differs:** the record already proves that text, sentence and permission belong together. It did not say whether the sentence is ours.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named five points.

- **A longer sentence with the same meaning does not count.** Intended. A yes is a promise about exact words, and nobody but the owner can say that other words are meant the same. The way back is easy: ask again with our sentence.
- **The sentence in the record does not prove that the owner saw it.** True, and it stands under under-block. Our own question shows it in the private chat of the owner right before the tap. For another program we can only say what it claims, as before.
- **With receiving off, an agent without any record ignores a withdrawal.** Right, and harmless; it stands in the summary now. The sender stops offering the report at once and repeats its withdrawal, and while receiving is off no report is opened. So nothing can arrive that was taken back.
- **The texts stay on one machine.** Unchanged. The reason stands here now: a report that is taken back must be gone everywhere at once.
- **A report is deleted after 90 days.** Unchanged. The question tells the owner so before the yes, so keeping it longer would break what was promised.

**Simplest route.** One comparison at the one place where both readers get their texts, and one condition at the one place that opens a report message.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The texts are chosen before any model is.

## Member: The sender of a letter that was given up is told

- **Harm:** when a letter between agents cannot be delivered, its sender is told. If the sender does not run at that moment, or several letters fail within a minute, the notice waits, and a mark on the letter says so, for the case that the server restarts first. A letter that is given up lies in another folder, and there the mark was never written. After a restart nobody knew of the waiting notice, and the sender never heard of the loss.
- **Smallest change:** the two marks, that a notice waits and that the sender was told, are now written on the letter where it lies. The numbers of letters given up whose notice waits stand in one small list; a start of the server reads that list and tells the senders.
- **Left out on purpose:** Which letters are given up, when, and the words of the notice stay as they are. No letter is sent again. Notices for letters that lie in the ordinary folder work as before.

### Summary of the change

A letter that is given up moves to another folder, where the marks of the notice to its sender were never written. A notice that waited was lost with a restart. The marks are written where the letter lies, and a small list names the waiting ones for the next start. Tier 1.

### Decision-point inventory

`is the sender of this letter told at the start` — invariant; basis: enumerable-domain; evidence: the letter stands in the list, its mark was not taken back, and it carries no time at which its sender was told; every other letter stays quiet.

### What happens after a restart

A letter was given up while its sender slept. The server restarts. When the sender runs, it gets the notice once. At the next start nothing more is said about this letter.

### 1. Over-block

None. Nothing is refused or held back.

### 2. Under-block

If the server stops between typing a notice and writing the mark, the same notice can come a second time, as it already could for other letters. Letters given up before this change carry no mark and stay quiet.

### 3. Level-of-abstraction fit

The store of the letters knows where a letter lies, so it writes the mark. Who is told, and when, is still decided in the one place that did so before.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The folder of letters given up can hold tens of thousands of files. A start does not read it: it opens the list and only the letters named there. The list names a letter before the letter carries its mark and lets it go afterwards, so a stop in between loses no notice: a letter that is listed and has no mark yet counts as waiting.

### 6. External surfaces

None to people. An agent can get a delivery notice that was lost before; its words are the present ones.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; an agent gets a notice that was lost before

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The letter, its folder and the session of its sender are on this machine; a sender on another machine is told by the present way between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 3 findings. One changed the code.

- Nothing that mattered is silently lost, a stop between the list and the mark: right. A listed letter without a mark was passed over. It now counts as waiting, and a case holds it.
- An irreversible act follows its durable cause, a second notice after a stop between typing and marking: known and unchanged, it holds for every letter today. The notice is a line to an agent; twice is better than never.
- Judgment Within Floors, letters given up before this change stay quiet: on purpose. They carry nothing that says whether their sender was told, so a notice could come a second time, for many letters at once.

### Conclusion

A letter that is given up no longer disappears without its sender hearing of it because of a restart.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At a start each waiting letter gives one notice, and its mark is then cleared, so nothing repeats. No registered class names this fault.

### Evidence pointers

tests/unit/messages-reach-renamed-sessions.test.ts, tests/e2e/messages-reach-renamed-sessions-wiring.test.ts.

### Seen before

- **Searched:** every place that writes or reads the two marks, every way in which a letter is given up, and what a start of the server finishes.
- **Found:** the notice, its wait for a sleeping sender and its recovery at a start exist; they only looked in the ordinary folder.
- **Differs:** no second way to tell a sender; the existing one gets the letters it could not see.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-29 by a session that did not write it, after one round. It asked for one sentence in the comment of the new method: a failure is reported only after the letter has moved. The sentence was added; no line of the program changed after the reading. It ran nothing itself.

Tier 1. Runtime files: src/messaging/MessageStore.ts, src/commands/server.ts. Test file: tests/unit/messages-reach-renamed-sessions.test.ts, tests/e2e/messages-reach-renamed-sessions-wiring.test.ts.

- **Harm removed.** When a letter between agents cannot be delivered, its sender is told. If the sender does not run at that moment, or several letters fail within a minute, the notice waits, and a mark on the letter says so, for the case that the server restarts first. A letter that is given up lies in another folder, and there the mark was never written. After a restart nobody knew of the waiting notice, and the sender never heard of the loss.
- **Smallest change.** The two marks, that a notice waits and that the sender was told, are now written on the letter where it lies. The numbers of letters given up whose notice waits stand in one small list; a start of the server reads that list and tells the senders.
- **Left out on purpose.** Which letters are given up, when, and the words of the notice stay as they are. No letter is sent again. Notices for letters that lie in the ordinary folder work as before.
- **In both cases.** A letter was given up while its sender slept. The server restarts. When the sender runs, it gets the notice once. At the next start nothing more is said about this letter.
- **Over-block.** None. Nothing is refused or held back.
- **Under-block.** If the server stops between typing a notice and writing the mark, the same notice can come a second time, as it already could for other letters. Letters given up before this change carry no mark and stay quiet.
- **Layer and authority.** The store of the letters knows where a letter lies, so it writes the mark. Who is told, and when, is still decided in the one place that did so before. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The folder of letters given up can hold tens of thousands of files. A start does not read it: it opens the list and only the letters named there. The list names a letter before the letter carries its mark and lets it go afterwards, so a stop in between loses no notice: a letter that is listed and has no mark yet counts as waiting.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The letter, its folder and the session of its sender are on this machine; a sender on another machine is told by the present way between machines.
- **External surfaces.** None to people. An agent can get a delivery notice that was lost before; its words are the present ones.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 3 findings. One changed the code.

- Nothing that mattered is silently lost, a stop between the list and the mark: right. A listed letter without a mark was passed over. It now counts as waiting, and a case holds it.
- An irreversible act follows its durable cause, a second notice after a stop between typing and marking: known and unchanged, it holds for every letter today. The notice is a line to an agent; twice is better than never.
- Judgment Within Floors, letters given up before this change stay quiet: on purpose. They carry nothing that says whether their sender was told, so a notice could come a second time, for many letters at once.

### Seen before

- **Searched:** every place that writes or reads the two marks, every way in which a letter is given up, and what a start of the server finishes.
- **Found:** the notice, its wait for a sleeping sender and its recovery at a start exist; they only looked in the ordinary folder.
- **Differs:** no second way to tell a sender; the existing one gets the letters it could not see.

## Member: A conversation whose fresh start fails is started again

### Three questions

1. **Harm removed, and how often:** a message waits, its session is gone, and the monitor starts the conversation exactly once. If that start falls into an outage of a few minutes, nothing follows: the person reads that the conversation could not be restored and has to write again.
2. **Smallest change:** the monitor that makes the one start tries again after a start that failed: after 2, 5 and 15 minutes, then it gives its own notice, in the words it has.
3. **Left out on purpose:** a session that ran and then ended gets no second start, as today. The two other places that start a conversation stay as they are until this one has been in use for a week.

### What is known and what is inferred

- Known: a session that starts and ends between two looks of the monitor (one minute) counts as a failed start. If it had begun work in that minute without a word to the person, the message is handed over a second time. An answer since the message stops the next start.
- Known: a start that hangs for more than a minute and then ends counts as a session that ran: no second start, and the person is told, as today.
- Known: the count is held in memory. After a restart of the server a new series begins; if the person had already been told, only one more start is made.
- Known: the count is held by one machine. If another machine takes over the conversation, it begins its own series of tries.
- Known: if the old session broke off in the middle of work, an older step makes its own start first and can call it a success although the session ends at once. The monitor then waits 30 minutes before it looks at that conversation again. That was so before; this change does not alter it.
- Known: when every try fails the person hears that the conversation could not be restored after about 22 minutes, not at once. An older notice of another part, that the message was not answered, came after about 2 minutes in the live trial, so the person can read two notices. That part is not changed here.
- Known: the count covers the starts of this monitor only. Two older places can start the conversation too; in the live trial they made the first two of five starts.

### What changes

- `src/monitoring/SessionMonitor.ts`: `deadRecoveryDue` now answers now, later or over; the monitor remembers how many starts one message had and whether a session was seen running.
- `src/testing/selfActionRegistry.ts`: the entry for this start, with its new bound of four.
- `tests/unit/SessionMonitor.test.ts`: eight more cases in the existing file, two older ones adapted.

### 1. Over-block

A start can be held back for up to 15 minutes after a failed one. Before, there was no second start at all.

### 2. Under-block

An outage longer than about 22 minutes still ends with the notice, and the person has to write again.

### 3. Level-of-abstraction fit

In the monitor that already makes this start and asks the four questions before it.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. Time, a session seen running and an answer since the message decide.

### 5. Interactions

Before every try the monitor asks anew: did the person stop the conversation, does another machine have it, is a start under way, was it answered. Its own notice stays one per message, also after a restart of the server.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

After a short outage the person finds an answer instead of a request to write again.

### Self-action
one existing action, a fresh start of a conversation by this monitor, now up to four times for one message instead of once. Bound: four starts with waits of 2, 5 and 15 minutes, none for a message older than 24 hours. The bound is entered in the registry of such actions and tested there.

### Simplest robust route
simplestRobustRoute: Required outcome: a message that waits gets its session as soon as the outage is over. Failure prevented: a conversation that stays silent after one failed start. Guard: the cases let the start fail and count every start, minute by minute, on the real monitor.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: the machine that has the conversation starts it; the monitor asks before each try whether another machine has it.

### Team posture
Who may see: unchanged, by conversation. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every place in the server that starts a conversation again
- **Found:** three of them: this monitor, the start after an early end, and the start after a dropped message
- **Differs:** no new one is built; the monitor gets the second try it lacked

### Constitution check

The constitution check has run once, on 29 December 2026 at 04:11: 113 rules, six remarks. None changed the code.
- The waits of 2, 5 and 15 minutes and the four starts are chosen, not measured. They grow, so a longer outage costs few starts, and together they cover about 22 minutes. The 24 hours were there before.
- One look a minute decides whether a session ran. Both ways this can be wrong are named under what is known. A wrong "it ran" gives the notice, as today.
- Server restarts: they are named under what is known and in the registry entry. Before this change every restart allowed one more start too; once the person has been told, that is still all it allows.
- Another machine that takes the conversation counts anew. This is now named under what is known. The machine that lost it stops, because every try asks who has the conversation.
- After the last try the person has to write again. That is so today, after the first failed start; the change makes it rarer, it does not end it.
- The two other places that start a conversation are not promised here. Whether they are still needed is looked at once this one has been in use for a week.

### Second-pass review

**Reviewer:** Echo Bugs (non-author, reader named by the order), CODE PASS on c2872948 on 28 December 2026. It read the difference, the monitor around it, both ways of a fresh start and the crash step before them, and ran no tests.
