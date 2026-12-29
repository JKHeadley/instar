# Side-Effects Review — Group: one database question for each usage scan, and one reminder for a forgotten card

**Version / slug:** `group-one-usage-question-and-one-card-reminder`

**Change class:** correction — corrects: observed: the server asked its database for the last position of each conversation file separately, even when none of the files had grown; and on 28 December 2026, in a read of the rules for held cards, a running session that has forgotten a card keeps it without an end, and the board goes on saying that the agent works on it — surface: the background scan that keeps usage totals current, and the work board, where a session holds the card of a request it recorded

1. **Harm, one per member:** (1) The server asked its database for the last position of each conversation file separately, even when none of the files had grown. (2) A session that records a request keeps the card for itself as long as it is running. If it forgets the card, nobody else takes it, and the person who asked waits.
2. **Smallest change:** (1) The background usage scan reads the saved positions once for all folders. It still checks each file against the same rules. LIVE: on with the installation. (2) After the quiet time the running session gets one private reminder that names the card. After a second quiet time without a word it is told that its hold ends, and only when that letter has arrived another session gets the card. LIVE: on with the installation.
3. **Left out:** (1) A new file, a replacement or a change in size still prompts a read. The separate synchronous scan is unchanged. (2) The quiet time and the order of the cards stay as they are. A card that waits for a person is not reminded. Nothing is written into the conversation of the person, and no session is started or ended by a letter.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Read saved file positions once per usage scan | group-one-usage-question-and-one-card-reminder.md | upgrades/side-effects/one-usage-question-and-one-card-reminder.eli16.md |
| A session that holds a card and says nothing gets one reminder | group-one-usage-question-and-one-card-reminder.md | upgrades/side-effects/one-usage-question-and-one-card-reminder.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small repairs in the background of the server: one asks less, and one makes sure that a request is not forgotten, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the usage scan a revert does. For the reminder a revert does.

## Side-effects questions

1. **Over-block:** Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests; the length is measured after the installation. A session that works on a card for a whole quiet time and writes nothing gets a reminder; one line on the card is enough to keep it.
2. **Under-block:** If a file grows after its size was checked, the next scan picks up the extra lines. A running session can still keep a card without a word for two quiet times.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is touched. None is added. The board could end a hold before; now it says so first. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The reader checks the latest saved position when it opens a file, so a second reader can only cause one extra look. If the last letter cannot be delivered, the hold stays and the letter is tried again after an hour; other cards do not wait for it.
6. **External surfaces:** None for the usage scan; usage totals are calculated the same way; Two private letters from the server to a session of the agent; no page, setting or text for a person is new.
7. **Multi-machine posture:** Each computer scans its own files and reads its own saved positions. Only the machine that leads the board acts. A conversation that another paired machine owns is looked up there; no answer counts as unknown and never as not running.
8. **Rollback cost:** revert the commit, or one member's files. The server asks for each file separately again; nothing is migrated. The reminders end. An older version reads the new record as an ordinary quiet mark that changes nothing on a held card.

## Framework generality

The scan is the same for every engine. The board is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The usage scan, joined with main, on 28 December 2026: without the repair but with the new test exactly the one planned case of 17 fails. With it all 123 cases of the 11 named files pass, none skipped.
- The reminder, joined with main, on 28 December 2026: without the repair but with the new tests exactly the four planned cases of 13 fail. With it all 1787 cases of the 119 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new loop: the scan that is there asks once in place of many times. No new timer: the board already looks once in every step. One card has one letter on its way, once an hour at most, and it ends when the letter arrives, when the session writes, or when the session ends.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The saved positions were there; they were read one at a time. The record that marks a quiet card is reused, with its own key for the reminder.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the usage scan; one run for the reminder), every run completed; every point is answered in the member's record: One completed run for the usage scan with three points; all are answered in its record, One completed run for the reminder on 28 December 2026 with seven points; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Read saved file positions once per usage scan

- **Harm:** The server asked its database for the last position of each conversation file separately, even when none of the files had grown.
- **Smallest change:** The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules.
- **Left out on purpose:** A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.

### Summary of the change

The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules.

### Decision-point inventory

- The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules.
- A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.

### 1. Over-block

Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests.

### 2. Under-block

A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules.

### Framework generality

The background scan that keeps usage totals current.

### 4. Signal and authority

A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.

### 6. External surfaces

Usage totals are calculated the same way. You do not need to change any settings.

### 7. Multi-machine posture

Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Usage totals are calculated the same way. You do not need to change any settings. The earlier scan spent time repeating the same database query for each file. The reduction in time on a running server has yet to be measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.

### Evidence pointers

tests/unit/UsageLedger.asyncScan.test.ts. The earlier scan spent time repeating the same database query for each file. The reduction in time on a running server has yet to be measured.

### Seen before

The server asked its database for the last position of each conversation file separately, even when none of the files had grown.

### Constitution check

The review checked 113 standards and raised three points.

Each scan reads the saved positions from that machine’s own usage database. The list exists only in memory for that scan. The reader still uses the live position in the same database, including after another reader advances it. Machines do not exchange this list.

Team posture. The server owns the list. This change gives no one new access to usage records and changes neither the people who can see totals nor the actions they can take. It adds no sharing of paths or conversation contents.

The size concern is real. The query reads three fields per saved position in a single turn. There is no hard limit on the number of rows. A cap that simply dropped entries would make the scanner revisit those files. The follow-up measurement should include retained positions and the longest delay. If the list becomes too large, reading consecutive groups with a pause between them would limit the time per turn.

### Second-pass review

**Reviewer:** Small Failures and Token Pacing

**Verdict:** PASS on the code.

Both reviewers compared the carried trees in abcf2468 and 19f446fd. The scan uses the saved list only to select files. Each reader still checks the current position before counting.

Tier 1. Runtime file: src/monitoring/UsageLedger.ts. Test file: tests/unit/UsageLedger.asyncScan.test.ts.

- **Harm removed.** The server asked its database for the last position of each conversation file separately, even when none of the files had grown.
- **Smallest change.** The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules.
- **Left out on purpose.** A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.
- **Over-block and under-block.** Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests.
- **Failure.** Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests.
- **Does the server wait?** A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.
- **Layer and authority.** A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests.
- **External surfaces.** Usage totals are calculated the same way. You do not need to change any settings.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The background scan that keeps usage totals current uses this change after the next update.

### Seen before

The server asked its database for the last position of each conversation file separately, even when none of the files had grown.

### Constitution check

The review checked 113 standards and raised three points.

Each scan reads the saved positions from that machine’s own usage database. The list exists only in memory for that scan. The reader still uses the live position in the same database, including after another reader advances it. Machines do not exchange this list.

Team posture. The server owns the list. This change gives no one new access to usage records and changes neither the people who can see totals nor the actions they can take. It adds no sharing of paths or conversation contents.

The size concern is real. The query reads three fields per saved position in a single turn. There is no hard limit on the number of rows. A cap that simply dropped entries would make the scanner revisit those files. The follow-up measurement should include retained positions and the longest delay. If the list becomes too large, reading consecutive groups with a pause between them would limit the time per turn.

### Framework generality

The background scan that keeps usage totals current.

## Member: A session that holds a card and says nothing gets one reminder

- **Harm:** A session that records a request keeps the card for itself as long as it is running. If it forgets the card, nobody else takes it, and the board says that the agent works on it. The person who asked waits, and nothing shows that nobody is working.
- **Smallest change:** After the quiet time the running session gets one private reminder that names the card. After a second quiet time without a word it is told that its hold ends, and only when that letter has arrived another session gets the card. The look for the running session now also asks the paired machine that owns the conversation.
- **Left out on purpose:** The quiet time and the order of the cards stay as they are. A session that no longer runs loses its card as before, without a letter. A card that waits for a person is not reminded. Nothing is written into the conversation of the person, and no session is started or ended by a letter.

### Summary of the change

WorkBoardRuntime.liftOneHold reminds a running session once per quiet time and tells it before its hold ends. The reminder is a quiet-repickup record with the mark hold and a key of its own. RecordingSessionElsewhere reads the running session from the paired machine that owns the conversation.

### Decision-point inventory

Why does the hold not simply end after the first quiet time? Because the session may be in the middle of long work, and then two sessions would answer the same person. What if the session cannot be reached although it is running? Then the card stays with it and the letter is tried again, once an hour. How does a session give a card back? It writes nothing, and the hold ends by itself; the letter says so. Does a reminder count as work on the card? No, only a note, a result or another record of the agent does.

### 1. Over-block

A session that is working without a note gets a letter it did not need. It answers with one line on the card. If it says nothing twice, it loses the card although it was working; the last letter tells it to stop then.

### 2. Under-block

A card whose conversation belongs to a machine that does not answer waits for the quiet time, also after a person has said yes; unknown is never taken for not running. A conversation in Slack is treated as before: the look cannot tell there whether its session is running. A session that writes a note and then forgets the card gets its reminder one quiet time later.

### 3. Level-of-abstraction fit

Simplest sound route: The place where the board already decides whether a hold ends.

### Framework generality

It holds for every session program alike: a letter goes to the session, not to the program that runs in it.

### 4. Signal and authority

None is added. The board could end a hold before; now it says so first. The letters ask for something and forbid nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An approval or an answer by a person still lifts the hold only when no session of the conversation is running. It builds on the change that recognizes the running session of a Telegram conversation.

### 6. External surfaces

Two private letters from the server to a session of the agent. No page, setting or text for a person is new.

### 7. Multi-machine posture

Only the machine that leads the board acts. A conversation that another paired machine owns is looked up there; the answer counts for ten minutes. While the question is on its way the card waits for the next look. A machine that does not answer counts as unknown, as before, and never as not running. That machine confirms only that it has a letter; it counts as arrived ten minutes later when no refusal has come back.

### 8. Rollback cost

Reverting ends the reminders. An older version reads the new record as an ordinary quiet mark that changes nothing on a held card. Nothing has to be cleaned up.

### Conclusion

A silent holder is asked once, told once, and then the card moves on. To be looked at after the installation, reading only: how many reminders the log of the board shows in a week, and how many of them were followed by a note.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One reminder per card and quiet time. The last letter is repeated only when it is known not to have arrived. Both end when the card is written on, moves on or is done.

### Evidence pointers

tests/unit/agent-work-cards-runtime.test.ts. To be looked at after the installation, reading only: how many reminders the log of the board shows in a week, and how many of them were followed by a note.

### Seen before

- **Searched:** the hold and the re-pickup of quiet cards, the letters that the server already writes to sessions, the look for a session on another machine, and the letters between sessions.
- **Reused:** the record that already marks a quiet card, with its own key for the reminder; the way letters go to a session here or on a paired machine; the list of running sessions that every machine already gives.
- **Not used:** a new timer or a new store. The board already looks once in every step.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Judgment within floors.** The session itself is the judge: one line on the card is enough to keep it, as often as needed. The hold ends only for a session that was asked, had a whole quiet time to answer, and wrote nothing. A model that guesses whether a silent session is busy would know less than the session.
- **Verify the state, not its symbol.** Right, and named in this record. The other machine confirms that it has the letter and reports a refusal; it does not say when the session has read it. That is why ten minutes must pass without a refusal. If the session is stalled all that time, it is not working on the card either.
- **Cross-machine coherence.** The answer is asked for a card that has been silent for the whole quiet time. A session that starts in these ten minutes and takes the card up writes on it, and that note keeps the card. Asking anew at every look would send a question between the machines every minute, for the same answer.
- **No unbounded loops, and capacity.** The letter goes only to a session that is running, once an hour at most, and one card has one letter on its way. It ends when the letter arrives, when the session writes, or when the session ends; a session does not run without an end. Without an answer from the other machine no letter is sent at all.
- **Channel parity.** Slack keeps the rule it has today. The look for the running session there is a matter of its own and is not made better or worse here.
- **Observability.** The log of the board names every reminder, every lifted hold and every letter that could not be sent, each with its card. The records of the card show what came after it. So it can be read for each case whether work went on, and whether a session wrote after its hold had ended.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, read the design, the product code and the tests on 28 December 2026.
**Verdict:** CODE PASS on 28 December 2026 on head b7371613f669504c66b16de78bfa7c475d3db057.

1. The first reading tried two silent cards with a look every minute for five hours and found two faults: a last letter that never arrives held up every other card, and a lost one was written again at every look. Both are repaired, and one case catches both.
2. Tried again on the repaired head: the newer card is freed in both situations, and a lost last letter is written once an hour instead of at every look.
3. The two changed texts fit the behaviour.
4. After that reading the change was carried onto the present base as 43ce2d3db3e4c2c6436ca4f7312a49af4ff95d43. Compared line by line, two things are new: a comment that says why a letter that fails is only logged, and one unchanged line in server.ts stands a few lines higher, so that it does not meet another change.
5. The session that owns the rules for held cards read the meaning and agreed: the reminder goes to the session and never into a person's conversation, and a card that waits for a person is not reminded.

Tier 1. Runtime file: src/core/WorkBoardRuntime.ts, src/core/WorkCardStore.ts, src/core/WorkBoardService.ts, src/commands/server.ts. Test file: tests/unit/agent-work-cards-runtime.test.ts.

- **Harm removed.** A session that records a request keeps the card for itself as long as it is running. If it forgets the card, nobody else takes it, and the board says that the agent works on it. The person who asked waits, and nothing shows that nobody is working.
- **Smallest change.** After the quiet time the running session gets one private reminder that names the card. After a second quiet time without a word it is told that its hold ends, and only when that letter has arrived another session gets the card. The look for the running session now also asks the paired machine that owns the conversation.
- **Left out on purpose.** The quiet time and the order of the cards stay as they are. A session that no longer runs loses its card as before, without a letter. A card that waits for a person is not reminded. Nothing is written into the conversation of the person, and no session is started or ended by a letter.
- **Over-block and under-block.** How long a running session may keep a card without a word.
- **Failure.** The reminder is written down before the letter goes out. If the server stops in between, one reminder is lost and none is sent twice. If the last letter cannot be delivered, the hold stays and the letter is tried again after an hour; other cards do not wait for it; when the session ends, its card is free as before. If the server stops while the last letter is on its way, the session can get that one letter twice.
- **Does the server wait?** None. The question to the other machine and the letters run beside the step of the board, which reads the answer at a later look.
- **Layer and authority.** None is added. The board could end a hold before; now it says so first. The letters ask for something and forbid nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the board acts. A conversation that another paired machine owns is looked up there; the answer counts for ten minutes. While the question is on its way the card waits for the next look. A machine that does not answer counts as unknown, as before, and never as not running. That machine confirms only that it has a letter; it counts as arrived ten minutes later when no refusal has come back.
- **External surfaces.** Two private letters from the server to a session of the agent. No page, setting or text for a person is new.
- **Rollback.** Reverting ends the reminders. An older version reads the new record as an ordinary quiet mark that changes nothing on a held card. Nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** the hold and the re-pickup of quiet cards, the letters that the server already writes to sessions, the look for a session on another machine, and the letters between sessions.
- **Reused:** the record that already marks a quiet card, with its own key for the reminder; the way letters go to a session here or on a paired machine; the list of running sessions that every machine already gives.
- **Not used:** a new timer or a new store. The board already looks once in every step.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Judgment within floors.** The session itself is the judge: one line on the card is enough to keep it, as often as needed. The hold ends only for a session that was asked, had a whole quiet time to answer, and wrote nothing. A model that guesses whether a silent session is busy would know less than the session.
- **Verify the state, not its symbol.** Right, and named in this record. The other machine confirms that it has the letter and reports a refusal; it does not say when the session has read it. That is why ten minutes must pass without a refusal. If the session is stalled all that time, it is not working on the card either.
- **Cross-machine coherence.** The answer is asked for a card that has been silent for the whole quiet time. A session that starts in these ten minutes and takes the card up writes on it, and that note keeps the card. Asking anew at every look would send a question between the machines every minute, for the same answer.
- **No unbounded loops, and capacity.** The letter goes only to a session that is running, once an hour at most, and one card has one letter on its way. It ends when the letter arrives, when the session writes, or when the session ends; a session does not run without an end. Without an answer from the other machine no letter is sent at all.
- **Channel parity.** Slack keeps the rule it has today. The look for the running session there is a matter of its own and is not made better or worse here.
- **Observability.** The log of the board names every reminder, every lifted hold and every letter that could not be sent, each with its card. The records of the card show what came after it. So it can be read for each case whether work went on, and whether a session wrote after its hold had ended.

### Framework generality

It holds for every session program alike: a letter goes to the session, not to the program that runs in it.
