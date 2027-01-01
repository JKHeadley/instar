# Side-Effects Review — Group: Promises and conversations find a session or computer in time

**Version / slug:** `group-somebody-is-there-in-time`

**Change class:** correction — corrects: observed: In an exercise with test conversations, a conversation that had been taken over five times in its life was not taken over a sixth time, although its computer was gone.; The reminder for a promise that is nearly due looked for a running session in its conversation and did nothing when there was none.; The letter about a missing second computer said only that a computer is set never to take over, not which setting stands behind it, and a computer that may lead but reads no Telegram counted as ready. — surface: the automatic takeover of conversations when a computer stops answering and the reminder pass for promises that are nearly due and the letter to the repairing session and the status of the guard for a second computer

1. **Harm, one per member:** (1) After five takeovers in its whole life a conversation stayed on a computer that was gone. The agent sent one notice and tried no more. (2) The day of a promise could pass in silence when its conversation had gone quiet. This was seen on 31 December 2026. (3) Two different settings led to the same words, so the session that repairs had to search first. A computer counted as ready although it would lead without reading what the owner writes.
2. **Smallest change:** (1) One line in the takeover engine and one constant: takeovers count only while the newest takeover note of the conversation is less than 24 hours old. After that the count starts at zero. (2) A day before the promised time the existing reminder pass starts one session in that conversation, without a message to the person, and gives it the promise. At most three such starts happen in 24 hours on each computer. Where the reminders only practise, as in a new installation, nothing changes. (3) Each computer adds one of three causes to its report. The letter to the session puts it into words, and the status shows it. Whether a computer can use Telegram is asked with the rule that already decides whether it reads Telegram.
3. **Left out:** (1) Five attempts, each within 24 hours of the one before, still end in a stop with one notice. The growing pause between attempts, the checks before a takeover and the way the notice reads are unchanged. (2) The reminder to a running session and the notice to the person about a late promise keep their times and words. Work orders, conversations in the app and in Slack, and promises without a day are not covered. (3) Who leads, every setting, the fifteen minutes and the hour, and who hears first stay as they are. Nothing is switched on, and practice mode stays as it is.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A conversation can move off a dead computer again | group-somebody-is-there-in-time.md | upgrades/side-effects/somebody-is-there-in-time.eli16.md |
| A promise that is nearly due gets a session again | group-somebody-is-there-in-time.md | upgrades/side-effects/somebody-is-there-in-time.eli16.md |
| The repair letter says which setting keeps a computer from taking over | group-somebody-is-there-in-time.md | upgrades/side-effects/somebody-is-there-in-time.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three make sure that somebody is there in time: another computer for a conversation, a session for a promise that is nearly due, and a second computer when one stops, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the count of takeovers no setting is added. For the promise that is nearly due no setting is added. For the letter no setting is added.

## Side-effects questions

1. **Over-block:** Five attempts, each within 24 hours of the one before, end in a stop and one notice, as before. A refused attempt counts too. The limit of three starts can hold back a fourth promise on a busy day. It is named at once in one internal letter, a day ahead. The guard holds nothing back. It can now warn where it was silent before, when the only other computer may lead but reads no Telegram.
2. **Under-block:** A conversation that keeps changing computers slowly gets new attempts after 24 hours without a new takeover note. Each of them still has to pass every check of ownership and of the missing computer. A promise that needs more than a day of work is picked up too late by this alone. An agent without a Chief of Staff conversation gets the start but no letter. A computer with an older version names no cause and can still count as ready although it reads nothing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The engine could already take over a conversation from a computer that is gone; an old count no longer keeps it from doing so. The server uses the right to start a session that it already has for work orders, with the same checks, and lifts no stop. No setting is written. The letter asks to check with the keeper of the computer before a change. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A recorded no to a takeover is checked before the count and stays in force for the same outage. The growing pause is read from its own time and is not shortened. It builds on the change that hands promises on when a session ends, and both keep their own marks. Orders and promises now share one check for limits. The guard, its letter and its hour come from the change before this one and are not touched.
6. **External surfaces:** No new route, setting, notice or word for a person; No page changes. One internal letter can reach the Chief of Staff conversation, with numbers, time and reason and never the words of the promise; One sentence for each computer in the letter to the session, the field "cause" in an existing read-only address, one sentence in the notice to the owner, and one paragraph in the instructions of the agent.
7. **Multi-machine posture:** The note is shared between the computers of one agent, so every computer that leads reads the same count and the same time. A note from a clock that runs ahead counts as recent until the 24 hours are over by our own clock. Only the computer that keeps the promise acts, after it has read the sessions of all computers. If the one that serves the conversation is silent, nothing is started. Every computer reports about itself, so the cause comes from its own settings. An older version passes over the new word.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the engine uses the count in the present shared note again, without an end to it. Before a revert the reminders for promises can be set back to practice, which also turns this off. The three new fields in the records are then ignored. After a revert the letter is shorter again, and a computer that may lead but reads no Telegram counts as ready. No stored data changes.

## Framework generality

The engine runs in the server and does not depend on the program behind a session. The server starts the session in the program that the conversation uses anyway. The guard runs in the server and is the same for every program behind a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case of 49 fails. With it all 18921 cases of the 113 named files pass.
- Without the change exactly the eighteen planned cases of 56 fail. With it all 20665 cases of the 232 named files pass.
- Without the change exactly the six planned cases of 36 fail. With it all 22736 cases of the 270 named files pass, and 14 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the count of takeovers. The start of the session has no screen of its own. The letter has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Attempts come in bursts of at most five with a growing pause between them, and a new burst needs 24 hours since the newest note. One start for each promise and day, at most three in 24 hours on each computer, noted in the record before it happens. Seven days after the time nothing more happens. The cause is part of each report and goes with it. Nothing is stored and nothing repeats more often than before.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A conversation can move off a dead computer again: 2026-12-31 #5761 "A message for a conversation whose computer is away is kept until a computer can answer it"; 2026-12-31 #5761 "Group: a message for a conversation whose computer is away is kept until a computer can answer it"; 2026-12-25 #5259 "After a takeover the waiting message goes on at once".
  - A promise that is nearly due gets a session again: 2026-12-31 #5797 "Open promises are handed on when a conversation ends"; 2026-12-31 #5742 "Quiet request cards ask in one letter a day, and not before the promised day"; 2026-12-26 #5331 "Group: a promise made before a stop does not start the conversation again".
  - The repair letter says which setting keeps a computer from taking over: 2026-12-31 #5797 "A gap in the takeover goes first to a session that can repair it"; 2026-12-31 #5772 "A letter between sessions waits while its computer is away".
- **Differs:** The note already carried the time it was written, but the count was read without looking at that time. The notice for a late promise starts a conversation again only after the time has passed. The guard named the computer and that it may not lead, never the setting behind it.

## Constitution check

Checked for each change by 1 January 2027 (one check for the count of takeovers; one check for the promise that is nearly due; one check for the letter of the guard), every run completed; every point is answered in the member's record: One completed check for the count of takeovers with two points, both answered in the record, One completed check for the promise that is nearly due with nine points, all answered in the record, One completed check for the letter of the guard with five points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A conversation can move off a dead computer again

- **Harm:** After five takeovers in its whole life, a conversation stayed on a computer that was gone. The agent sent one notice and tried no more. This was seen in an exercise with test conversations.
- **Smallest change:** One line in the takeover engine and one constant: takeovers count only while the newest takeover note of the conversation is less than 24 hours old. After that the count starts at zero.
- **Left out on purpose:** Five attempts, each within 24 hours of the one before, still end in a stop with one notice. The growing pause between attempts, the checks before a takeover and the way the notice reads are unchanged.

### Summary of the change

StaleOwnerReleaseEngine reads the count of a conversation only while its newest note is younger than 24 hours. Both spec pages say so.

### Decision-point inventory

None by a model. The engine compares the time in the note with its own clock.

### 1. Over-block

Five attempts, each within 24 hours of the one before, end in a stop and one notice, as before. A refused attempt counts too.

### 2. Under-block

A conversation that keeps changing computers slowly gets new attempts after 24 quiet hours. Each of them still has to pass every check of ownership and of the missing computer.

### 3. Level-of-abstraction fit

Simplest sound route: the place where the engine reads the count. The shared note keeps its form. It holds the newest count only, as before.

### Framework generality

The engine runs in the server and does not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new right. The engine could already take over a conversation from a computer that is gone; an old count no longer keeps it from doing so. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A recorded "no" to a takeover is checked before the count and stays in force for the same outage. The growing pause is read from its own time and is not shortened. The limit of takeovers in one round is unchanged.

### 6. External surfaces

No new route, setting, notice or word for a person. The one notice after five attempts reads as before.

### 7. Multi-machine posture

The note is shared between the computers of one agent, so every computer that leads reads the same count and the same time. A note written by a clock that runs ahead counts as recent until the 24 hours are over by our own clock.

### 8. Rollback cost

Revert the commit. The engine then uses the count in the present shared note again, without an end to it. It does not bring back an earlier lifetime count: a takeover after the 24 hours has written a new count of one.

### Conclusion

Five attempts without a quiet day between them still stop, and an old count no longer keeps a conversation on a computer that is gone. The new case failed on the code before this change: nothing was taken over. With the change the conversation is taken over and the count reads one. To be looked at after the installation: the counts of real conversations on two computers.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. After 24 hours without a new note the count starts at zero. Without such a pause it ends at five. So attempts come in bursts of at most five, with a growing pause between them, and a new burst needs 24 hours since the newest note. Over the life of a conversation, real outages can renew the five attempts again and again.

### Evidence pointers

tests/unit/StaleOwnerReleaseEngine.test.ts. The new case failed on the code before this change: nothing was taken over. With the change the conversation is taken over and the count reads one. To be looked at after the installation: the counts of real conversations on two computers.

### Seen before

- **Searched:** the takeover engine, the shared note it writes for each conversation, both spec pages, and earlier repairs of takeovers that stopped.
- **Found:** the note already carries the time it was written. The count was read without looking at that time.
- **Reused:** that time and the engine's own clock. No new field, no new setting.
- **Not a repeat:** an earlier repair removed old pins to a computer that is gone. This one is about the count.
- **Honest limit:** the 24 hours run from the newest note, and a recorded "no" to a takeover writes a note too.

### Constitution check

One completed run on 31 December 2026 at 15:13 Pacific, 113 standards, 2 possible points. One changed the text, one is kept:

- **The number five and the 24 hours (Judgment Within Floors):** kept. The stop after five attempts exists today and is not added here; this change only makes it end by itself. Five separate outages, each within 24 hours of the one before, can still reach it. The person then gets one notice and can move the conversation by hand, as today. Whether a takeover is right is still decided by the checks of ownership and of the missing computer.
- **Five more attempts after every quiet day (No Unbounded Self-Action):** changed. The paper now names the bound: at most five attempts in a burst, with a growing pause between them, and a new burst only 24 hours after the newest note. Real outages can renew the five attempts again and again over the life of a conversation; that is the purpose.

### Second-pass review

**Reviewer:** echo-instar-agent-management, a session that did not write the code, on 31 December 2026. The session that proposed the change, echo-machine-stewardship, read the finished code too and wrote these papers.

**Verdict:** PASS on the code

1. The change does what it says: a count whose newest note is at least 24 hours old is read as zero, and nothing else in the engine moves.
2. This is not a limit of one takeover a day. Up to five attempts can follow each other, with a growing pause between them, and a refused attempt counts too. Only a pause of 24 hours without a new note starts the count again.
3. Over its life a conversation can now be taken over again and again. Each time the checks of ownership and of the missing computer decide, as before.
4. The reviewer asked for one point to be written down: the owner's "no" to a takeover also writes a note. So the 24 hours run from the newest note and not always from the last takeover. Both spec pages speak of the newest note.
5. The reviewer also read these papers and asked for three exact sentences: that another computer takes over only when the checks allow it, that the five attempts can be renewed again and again, and that a revert does not bring back an earlier count. All three are in.
6. The reviewer read the source and ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/core/StaleOwnerReleaseEngine.ts, docs/specs/u4-2-stale-owner-release.md, docs/specs/u4-2-stale-owner-release.eli16.md. Test file: tests/unit/StaleOwnerReleaseEngine.test.ts.

- **Harm removed.** After five takeovers in its whole life, a conversation stayed on a computer that was gone. The agent sent one notice and tried no more. This was seen in an exercise with test conversations.
- **Smallest change.** One line in the takeover engine and one constant: takeovers count only while the newest takeover note of the conversation is less than 24 hours old. After that the count starts at zero.
- **Left out on purpose.** Five attempts, each within 24 hours of the one before, still end in a stop with one notice. The growing pause between attempts, the checks before a takeover and the way the notice reads are unchanged.
- **Over-block and under-block.** Over-block: five attempts, each within 24 hours of the one before, still end in a stop, also if every one of them had a good reason. Under-block: a conversation that is passed back and forth with more than 24 hours in between is no longer stopped after the fifth time.
- **Failure.** If the note cannot be read, the count is zero, as before. If the clock of the computer that wrote it runs ahead, the note counts as recent for longer and the conversation waits longer.
- **Does the server wait?** Nothing waits. One comparison of two times is added to a check that already runs.
- **Layer and authority.** No new right. The engine could already take over a conversation from a computer that is gone; an old count no longer keeps it from doing so. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The note is shared between the computers of one agent, so every computer that leads reads the same count and the same time. A note written by a clock that runs ahead counts as recent until the 24 hours are over by our own clock.
- **External surfaces.** No new route, setting, notice or word for a person. The one notice after five attempts reads as before.
- **Rollback.** Revert the commit. The engine then uses the count in the present shared note again, without an end to it. It does not bring back an earlier lifetime count: a takeover after the 24 hours has written a new count of one.
- LIVE: on wherever the automatic takeover is on; nothing to set.

### Seen before

- **Searched:** the takeover engine, the shared note it writes for each conversation, both spec pages, and earlier repairs of takeovers that stopped.
- **Found:** the note already carries the time it was written. The count was read without looking at that time.
- **Reused:** that time and the engine's own clock. No new field, no new setting.
- **Not a repeat:** an earlier repair removed old pins to a computer that is gone. This one is about the count.
- **Honest limit:** the 24 hours run from the newest note, and a recorded "no" to a takeover writes a note too.

### Constitution check

One completed run on 31 December 2026 at 15:13 Pacific, 113 standards, 2 possible points. One changed the text, one is kept:

- **The number five and the 24 hours (Judgment Within Floors):** kept. The stop after five attempts exists today and is not added here; this change only makes it end by itself. Five separate outages, each within 24 hours of the one before, can still reach it. The person then gets one notice and can move the conversation by hand, as today. Whether a takeover is right is still decided by the checks of ownership and of the missing computer.
- **Five more attempts after every quiet day (No Unbounded Self-Action):** changed. The paper now names the bound: at most five attempts in a burst, with a growing pause between them, and a new burst only 24 hours after the newest note. Real outages can renew the five attempts again and again over the life of a conversation; that is the purpose.

### Framework generality

The engine runs in the server and does not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: A promise that is nearly due gets a session again

- **Harm:** an agent had promised something for a certain day. When the day came near, the reminder looked for a running session in that conversation. There was none, so it did nothing, and the day could pass in silence. This was seen on 31 December 2026.
- **Smallest change:** a day before the promised time, the existing reminder pass starts one session in that conversation, without a message to the person, and gives it the promise. At most three such starts happen in 24 hours. Where a start is not allowed or does not work, and where the time passes and nobody is there, the Chief of Staff's conversation gets one internal letter.
- **Left out on purpose:** The reminder to a running session and the notice to the person about a late promise keep their times and words. Work orders are left out. Only conversations in Telegram are covered, because the existing start that is used here knows only those. A promise without a day is never picked up by this.

### Summary of the change

CheckInReminderReconciler.ts gets one step that goes through the promises that are nearly due. lateNoticeCore.ts reads the due time and writes the text for the session. CommitmentTracker.ts keeps the starts, the letters and a close by hand with the promise. routes.ts connects the step with the existing start, the list of sessions and the letters.

### Decision-point inventory

Is the promise due within a day? Does a session run? Did a person stop, close or pause the conversation? Is a start allowed now? All of it is read from records. Whether the work is still wanted is judged by the session.

### 1. Over-block

The limit of three starts can hold back a fourth promise on a busy day. It goes into the one letter at once, a day ahead, so the Chief of Staff's conversation can decide to start it.

### 2. Under-block

A promise that needs more than a day of work is picked up too late by this alone; its day has to be set with that in mind. Conversations in the app and in Slack are not covered, because the start that is used here knows only Telegram; connecting the other two is the next piece of this work and has been ordered. When their session ends, their promises are handed on by the change before this one. An agent without a Chief of Staff's conversation gets the start but no letter. If the server stops hard just after it has noted a start, that start can be lost; when the time passes, the letter still comes.

### 3. Level-of-abstraction fit

Simplest sound route: The step sits in the pass that already reminds about these promises, and it uses the start that work orders already use. So there is one place that looks at the day of a promise, and one way to start a session.

### Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

The server uses the right to start a session that it already has for work orders, with the same checks. It gives no right to send a message to a person and lifts no stop, and the text for the session says so. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The code decides from facts: the time, a running session, a stop, a pause, the limits. Whether the promise is still wanted is a question of meaning, and it is left to the session that is started.

### 5. Interactions

It builds on the change that hands promises on when a session ends, and both keep their own marks. A session that runs gets its ordinary reminder as before. A stop that was saved earlier holds here too. The check for limits was moved so that orders and promises share it, and its lines are the same.

### 6. External surfaces

No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds only the number, the conversation, the time and the reason, and never the words.

### 7. Multi-machine posture

Only the computer that keeps the promise acts. It first reads the sessions of all computers. If the computer that serves the conversation does not answer, or if nobody knows which one serves it and any computer is silent, no session is started. In the last look before the time, a letter says that the conversation could not be found. The start itself also asks for the right to the conversation first. If another computer holds it, nothing is started and the letter says that it did not work. The number of three starts counts on each computer by itself.

### 8. Rollback cost

Revert the commit, or set the reminders for promises back to practice, which also turns this off. The three new fields in the records are then ignored and need no repair.

### Conclusion

A promise with a day now finds a session in time, or the Chief of Staff's conversation learns why not. After the installation, within two days, the session that wrote these papers looks at the first promise that comes due in a conversation without a session: one start the day before, no message to the person, and no second start. That look is recorded as a promise with a day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each promise leads to at most one start for one day, and all of them together to at most three in 24 hours on each computer. The start is noted before it happens, in the record, so a restart of the server does not reset it. A session that was started and ended again is not started a second time for that day. Seven days after the time nothing more happens. New promises with new days can lead to new starts, but never to more than three a day, and every start belongs to a promise that somebody made.

### Evidence pointers

tests/unit/check-in-reminder-reconciler.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts. After the installation, within two days, the session that wrote these papers looks at the first promise that comes due in a conversation without a session: one start the day before, no message to the person, and no second start. That look is recorded as a promise with a day.

### Seen before

- **Searched:** the reminders for due and late promises, the way a session is started for a work order, the records of stopped and paused conversations, the limits on sessions, and the list of sessions on all computers.
- **Found:** the notice for a late promise already starts a conversation again, but only after the time has passed and only for one kind of date. Using it a day early would have told the session that the person had been informed, which would be false.
- **Used again:** the pass that runs every few minutes, the silent start that work orders use, its checks for pauses and limits, and the record of the promise for every mark.
- **Not a repeat:** eighteen cases fail without the change and pass with it. The change before this one hands promises on when a session ends. This one catches what is still open when the day comes near.

### Constitution check

One completed run on 31 December 2026 at 21:48 Pacific, 113 standards, nine possible points, all answered. None of them asks for another change of the code here. Three led to clearer words in this record, and one led to an order for the next piece of work.

- **Is one day ahead too short for a large promise (Judgment Within Floors)?** It can be. The day is the last net under a promise and not its plan. Whoever promises something large names an earlier day for the next step, and that day counts first. The record now says this.
- **Why at most three starts in 24 hours (Judgment Within Floors)?** Kept, for a harm that was seen: in practice mode an older reminder for promises wanted to start sessions again and again for the same few promises, many times more starts than promises. The fourth promise is not refused in silence. The letter names it at once, a day ahead, and the Chief of Staff's conversation judges whether to start it.
- **Why only one start for a promise and a day (Judgment Within Floors)?** For the same reason. If the session ends again without keeping the promise, the change before this one hands the promise on after a day, and when the time passes a letter goes out. So a failed attempt is seen, only not tried again by itself.
- **Does the follow-up end after seven days (Close the Loop)?** Only this step ends. The promise stays open and in the regular review of promises, and the letter about it has gone out before.
- **What about the app and Slack (Channel Parity)?** A true gap. The start that is used here knows only Telegram. Connecting the app and Slack is ordered as the next piece of work, and until then the handing on at the end of a session covers those conversations.
- **Can a session start on the wrong computer (Ownership-Gated Side Effects)?** No. This was checked in the code: the start asks for the right to the conversation directly before it begins, and it refuses if another computer holds it. The record now says so.
- **Does the letter tell the Chief of Staff's conversation too much (An Instar Agent Always Serves a Team)?** It holds the number, the conversation's number, the time and the reason, and no words and no name. Whoever wants to know more must be allowed to open the record.
- **Can a start that was noted but never happened be lost?** Yes, if the server stops hard in that moment. When the time passes, the promise is looked at again and the letter goes. An agent without a Chief of Staff's conversation has what it had before, and the start.
- **Is a daily limit a proof that it settles (No Unbounded Self-Action)?** Not by itself, and the declaration now says it better: the starts are bound to promises that somebody made, one for each promise and day.

### Second-pass review

**Reviewer:** echo-small-failures-big-delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code, also as it stands on the change that hands promises on when a session ends.

1. The reviewer read every version and the places where the two changes meet.
2. Earlier versions were sent back. In one, a close by hand was never lifted again, also not when the person wrote once more, and it held back the notice about a late promise too. Now the mark carries its time, counts only for this step, and ends when the person writes or a new session starts.
3. An agent without a Chief of Staff's conversation gets no letter, no error and no needless question to other computers.
4. Three limits belong into the record, and they stand there: a close on another computer than the one that keeps the promise is not known there; after the letter about a promise and its day no second one follows; and a promise that was handed on and is still open starts its old conversation as well.
5. A second session, echo-nothing-falls-through, which wrote these papers and not the code, read the meaning. It asked that a start does not count as a kept promise: when the time has passed, the promise is still open and no session runs, the letter goes. This is in and has its own case. It read the final source again for this record.
6. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/monitoring/CheckInReminderReconciler.ts, src/monitoring/CommitmentTracker.ts, src/monitoring/lateNoticeCore.ts, src/server/routes.ts. Test file: tests/unit/check-in-reminder-reconciler.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts.

- **Harm removed.** An agent had promised something for a certain day. When the day came near, the reminder looked for a running session in that conversation. There was none, so it did nothing, and the day could pass in silence. This was seen on 31 December 2026.
- **Smallest change.** A day before the promised time, the existing reminder pass starts one session in that conversation, without a message to the person, and gives it the promise. At most three such starts happen in 24 hours. Where a start is not allowed or does not work, and where the time passes and nobody is there, the Chief of Staff's conversation gets one internal letter.
- **Left out on purpose.** The reminder to a running session and the notice to the person about a late promise keep their times and words. Work orders are left out. Only conversations in Telegram are covered, because the existing start that is used here knows only those. A promise without a day is never picked up by this.
- **Over-block and under-block.** Over: a session can be started for a promise that is no longer wanted. It is told to check that first and to do nothing if so. A promise that was already handed on and is still open a day before its time also starts the conversation it came from; the two can lead to two internal letters, and neither of them writes to the person. Under: when a conversation is closed by hand on another computer than the one that keeps the promise, that computer is not told, and it may start a session there. After one letter about a promise and its day no second one follows, even if something else fails later.
- **Failure.** Every doubt means no start: an unreadable list of sessions, a silent computer that matters, a pause, a full session limit or a used up allowance. The promise is looked at again in the next pass. A start is noted before it happens, so a failure cannot lead to a row of starts. A letter that is refused stays noted and is tried again in the next pass, as long as the promise is open and its day is not more than seven days past.
- **Does the server wait?** No request of a person waits for it. Closing a conversation answers first and then sets its marks.
- **Layer and authority.** The server uses the right to start a session that it already has for work orders, with the same checks. It gives no right to send a message to a person and lifts no stop, and the text for the session says so. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer that keeps the promise acts. It first reads the sessions of all computers. If the computer that serves the conversation does not answer, or if nobody knows which one serves it and any computer is silent, no session is started. In the last look before the time, a letter says that the conversation could not be found. The start itself also asks for the right to the conversation first. If another computer holds it, nothing is started and the letter says that it did not work. The number of three starts counts on each computer by itself.
- **External surfaces.** No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds only the number, the conversation, the time and the reason, and never the words.
- **Rollback.** Revert the commit, or set the reminders for promises back to practice, which also turns this off. The three new fields in the records are then ignored and need no repair.
- LIVE: on with the installation where the reminders for promises are set to act. Where they only practise, as they do in a new installation, this part does nothing either. Seen in the settings of the agent that reported the fault: they act there.

### Seen before

- **Searched:** the reminders for due and late promises, the way a session is started for a work order, the records of stopped and paused conversations, the limits on sessions, and the list of sessions on all computers.
- **Found:** the notice for a late promise already starts a conversation again, but only after the time has passed and only for one kind of date. Using it a day early would have told the session that the person had been informed, which would be false.
- **Used again:** the pass that runs every few minutes, the silent start that work orders use, its checks for pauses and limits, and the record of the promise for every mark.
- **Not a repeat:** eighteen cases fail without the change and pass with it. The change before this one hands promises on when a session ends. This one catches what is still open when the day comes near.

### Constitution check

One completed run on 31 December 2026 at 21:48 Pacific, 113 standards, nine possible points, all answered. None of them asks for another change of the code here. Three led to clearer words in this record, and one led to an order for the next piece of work.

- **Is one day ahead too short for a large promise (Judgment Within Floors)?** It can be. The day is the last net under a promise and not its plan. Whoever promises something large names an earlier day for the next step, and that day counts first. The record now says this.
- **Why at most three starts in 24 hours (Judgment Within Floors)?** Kept, for a harm that was seen: in practice mode an older reminder for promises wanted to start sessions again and again for the same few promises, many times more starts than promises. The fourth promise is not refused in silence. The letter names it at once, a day ahead, and the Chief of Staff's conversation judges whether to start it.
- **Why only one start for a promise and a day (Judgment Within Floors)?** For the same reason. If the session ends again without keeping the promise, the change before this one hands the promise on after a day, and when the time passes a letter goes out. So a failed attempt is seen, only not tried again by itself.
- **Does the follow-up end after seven days (Close the Loop)?** Only this step ends. The promise stays open and in the regular review of promises, and the letter about it has gone out before.
- **What about the app and Slack (Channel Parity)?** A true gap. The start that is used here knows only Telegram. Connecting the app and Slack is ordered as the next piece of work, and until then the handing on at the end of a session covers those conversations.
- **Can a session start on the wrong computer (Ownership-Gated Side Effects)?** No. This was checked in the code: the start asks for the right to the conversation directly before it begins, and it refuses if another computer holds it. The record now says so.
- **Does the letter tell the Chief of Staff's conversation too much (An Instar Agent Always Serves a Team)?** It holds the number, the conversation's number, the time and the reason, and no words and no name. Whoever wants to know more must be allowed to open the record.
- **Can a start that was noted but never happened be lost?** Yes, if the server stops hard in that moment. When the time passes, the promise is looked at again and the letter goes. An agent without a Chief of Staff's conversation has what it had before, and the start.
- **Is a daily limit a proof that it settles (No Unbounded Self-Action)?** Not by itself, and the declaration now says it better: the starts are bound to promises that somebody made, one for each promise and day.

### Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: The repair letter says which setting keeps a computer from taking over

- **Harm:** the letter said that a computer “is set never to take over” and not which setting stands behind it. Two different ones lead to the same words, so the session that repairs had to search first. And a computer that may lead while its Telegram polling is switched off was called ready, although it would lead without reading what the owner writes.
- **Smallest change:** each computer adds one of three causes to its report. The letter to the session puts it into words, and the status shows it. Whether a computer can use Telegram is now asked with the rule that already decides whether it reads Telegram.
- **Left out on purpose:** who leads, every setting, the fifteen minutes and the hour, and who hears first stay as they are. Nothing is switched on. No setting is changed by this, and the letter does not advise to override one. The owner gets no setting names. Practice mode stays as it is.

### Summary of the change

ownTakeover adds cause to the report: explicit-role or polling-default when the coordinator says that this computer may not lead, telegram-muted when it may lead and polling is muted. telegramUsable asks resolvePollOverride, the rule by which a computer decides whether it reads Telegram. readPeer takes over only the three known words. buildAttention has an audience; only the one for the session adds the words for the cause. server.ts hands over the same settings object that the coordinator got. pollDecision.ts is entered in the list of files that the certified delivery path reaches without using them.

### Decision-point inventory

Is a computer ready? Decision point: invariant, as before, with one more fact: muted polling counts as no Telegram. Which cause is named? The explicit role first, then the polling default, then muted polling. Who reads the cause? Only the session and the status, never the notice to the owner.

### 1. Over-block

The guard holds nothing back. It can now warn where it was silent before, when the only other computer may lead but reads no Telegram.

### 2. Under-block

A computer with an older version names no cause, and its Telegram polling is not looked at, so it can still count as ready although it reads nothing. The letter then has the words from before, until that computer is updated.

### 3. Level-of-abstraction fit

Simplest sound route: in the one place where a computer says about itself whether it could take over, and in the one place that puts the warning into words.

### Framework generality

An agent on several computers keeps answering when one stops, because another takes over. A guard on the leading computer asks all the time whether one could, and warns when none has been ready for fifteen minutes. The warning can go to a session of the agent first.

### 4. Signal and authority

None. The cause explains a decision of the coordinator and makes none. No setting is written, and the letter asks to check with the keeper of the computer before a change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made and no model is called. The cause is read from the settings that the coordinator itself uses.

### 5. Interactions

The guard, its letter and its hour come from the change before this one and are not touched. The rule for reading Telegram has one source now for both questions: whether a computer reads, and whether it could answer.

### 6. External surfaces

One sentence for each computer in the letter to the session, the field `cause` in an existing read-only address, one sentence in the notice to the owner, and one paragraph in the instructions of the agent.

### 7. Multi-machine posture

Every computer reports about itself, so the cause comes from its own settings and not from a guess of the leading one. It travels in the report that the computers exchange already. An older version that gets the new word passes over it.

### 8. Rollback cost

Reverting the commit brings back the shorter letter. A computer that may lead but reads no Telegram counts as ready again. The extra word in a report of a newer version is passed over. No stored data changes.

### Conclusion

A session learns at once which setting to ask about, and a computer that would not hear the owner no longer counts as ready. To be looked at after the installation: GET /pool/failover-gap on the leading computer shows the cause for each other computer that is set not to lead, and it agrees with the settings there. Machine Stewardship looks at this together with the guard on 7 January 2027, before practice mode is switched off. Until then nobody is written to.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The cause is part of each report and goes with it. When the setting changes and the server has started again, the next report no longer has it. Nothing is stored.

### Evidence pointers

tests/unit/singleMachineFailoverGapWiring.test.ts, tests/e2e/single-machine-failover-gap-alive.test.ts. To be looked at after the installation: GET /pool/failover-gap on the leading computer shows the cause for each other computer that is set not to lead, and it agrees with the settings there. Machine Stewardship looks at this together with the guard on 7 January 2027, before practice mode is switched off. Until then nobody is written to.

### Seen before

- **Telegram polling is off and no role is set:** the letter says that the computer follows by default because of `multiMachine.telegramPolling`, and that the permission to lead and the ability to read Telegram are checked separately.
- **The role is set to “observe-only”:** the letter names `multiMachine.leaseSelfHeal.leaseRole`. This cause goes first when both settings are there.
- **The computer may lead, but its Telegram polling is switched off:** it no longer counts as ready. The letter says that it would lead without reading Telegram.
- **Telegram is read there all the same, because that is set by hand, or the agent has no Telegram:** nothing is missing on that account.
- **All three end alike:** “This may be deliberate. Ask whoever looks after that computer before you change it.”
- **What the owner reads:** the same notice without any name of a setting. One sentence is new: a computer without a usable Telegram connection “is not ready to answer you on Telegram.” The old one spoke of a missing key, which is not true of a computer that has the key and is set not to read.
- **Limit:** the guard can warn where it was silent before, namely when the only other computer may lead but reads no Telegram. That is the gap it is there to find.
- **Limit:** a computer with an older version does not report a cause, and one whose cause is unknown to the reader counts as having none. The letter then has the words from before.
- **Limit:** the letter names the setting, not who set it or why.
- **Limit:** “ready” means that the settings and the key are there. It does not prove that the connection to Telegram works at this moment.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on this record on 31 December 2026, against 113 standards. The run named five points; all are answered here. One of them says that the change asks the agent something without reading the case.

- **“Ask whoever looks after that computer before you change it” (Sovereignty).** Kept, for a harm that was seen. On 31 May 2026 a standby computer with its Telegram polling off took the lead role by itself, and two computers disagreed about who leads; the comment at the coordinator records it. The two settings that the letter names are the ones that hold such a computer back today. Changing one of them without knowing why it is there takes that protection away. The sentence is advice in a letter: no program stops the session, and nothing waits for an answer. A session that looks after that computer itself has nobody to ask.
- **Settings are not proof that Telegram works (Verify the State, Not Its Symbol).** Right, and named as a limit now. The report says what a computer is set to do. It does not ask Telegram. Before this change it looked at the key alone, so it is nearer to the truth than it was. That a computer with an older version can still count as ready although it reads nothing is named as well, and it ends with the update of that computer.
- **Fifteen minutes before a warning (Judgment Within Floors).** Not part of this change. The time belongs to the guard as it stands on main and was answered there: a server that has just started takes every other computer for switched off until it has heard from it. The reading itself is shown at once at GET /pool/failover-gap.
- **Practice mode (User-Facing Fixes Ship Live).** The status shows the cause as soon as this is installed, without any switch. Only the writing to somebody waits, and it waits for the guard and not for this change: Machine Stewardship enters the session that hears first and switches practice mode off on 7 January 2027.
- **The entry of pollDecision.ts (A Conclusion and Its Reason Are Separately Falsifiable).** Right that “it imports nothing” alone does not show that the certified path never calls it. A search through the whole source on 31 December 2026 does: three files import it, the two that run the Telegram connection and takeoverReadiness.ts, and none of them is on the certified list. The certified files reach it only through the form of a report.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the code on 31 December 2026
**Verdict:** CODE PASS on 31 December 2026 on head dab5c2b75e9b6e40d8c8ae95359d9c185ff54c1f, by reading. It was confirmed the same day for 17e56d799afa891c65aca49d6d8865111791bb99, which changes one sentence to the owner and adds one to the letter.

1. The first version did not pass. It advised to set the role to “active”. A computer set like that would lead while its Telegram polling is still off, so nobody would answer. The advice is gone: the letter names the setting, says what it does and sends the reader to the one who looks after that computer.
2. The same reading found a second fault, older than this change: a computer that may lead but reads no Telegram counted as ready. It no longer does, and a case holds that.
3. Whether a computer can use Telegram is asked with the same rule that decides whether it reads Telegram, so reading that is set by hand wins here too.
4. The cause is given only when it explains something, an explicit role goes before the default, and an unknown word from another version is dropped.
5. The entry of pollDecision.ts in the list of files outside the certified delivery path was read and accepted. Why it holds stands in the answers to the constitution check.
6. Post-Mortem read the meaning of the words as a second session. Its one point was taken: the owner reads “is not ready to answer you on Telegram”, because a computer that does not read may still be able to send.
7. Neither reader ran the test files. The runs are listed apart.

**Carried:** the same own lines stand on release 1.3.3129 as c64bef9828f5db6066bd8640204a9e27a2fd6b87, compared by program on 31 December 2026. One comment mark on an existing line of server.ts came after the reading, for the rule about silent fallbacks; it changes no behaviour.

**Carried again:** the same own lines stand on release 1.3.3147 as bc20379657899cc5d7a67611864855e05d5b37e6, compared by program on 1 January 2027. Only the base changed. The runs named here were made on release 1.3.3129.

Tier 1. Runtime file: src/core/takeoverReadiness.ts, src/commands/server.ts, src/monitoring/SingleMachineFailoverGapDetector.ts, src/data/awareness/failover-gap-reader.md, src/data/stageBCertifiedSet.ts. Test file: tests/unit/singleMachineFailoverGapWiring.test.ts, tests/e2e/single-machine-failover-gap-alive.test.ts.

- **Harm removed.** The letter said that a computer “is set never to take over” and not which setting stands behind it. Two different ones lead to the same words, so the session that repairs had to search first. And a computer that may lead while its Telegram polling is switched off was called ready, although it would lead without reading what the owner writes.
- **Smallest change.** Each computer adds one of three causes to its report. The letter to the session puts it into words, and the status shows it. Whether a computer can use Telegram is now asked with the rule that already decides whether it reads Telegram.
- **Left out on purpose.** Who leads, every setting, the fifteen minutes and the hour, and who hears first stay as they are. Nothing is switched on. No setting is changed by this, and the letter does not advise to override one. The owner gets no setting names. Practice mode stays as it is.
- **Over-block and under-block.** Over-block and under-block: when the guard warns.
- **Failure.** A cause that is missing or unknown is left out, and the warning goes out in the words from before. The cause never decides whether a computer counts as ready. If a computer cannot tell whether it could use Telegram, it says so, as before.
- **Does the server wait?** Nobody waits. Each computer adds one word to the report about itself that it sends anyway, and the guard looks every half minute, as before.
- **Layer and authority.** None. The cause explains a decision of the coordinator and makes none. No setting is written, and the letter asks to check with the keeper of the computer before a change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every computer reports about itself, so the cause comes from its own settings and not from a guess of the leading one. It travels in the report that the computers exchange already. An older version that gets the new word passes over it.
- **External surfaces.** One sentence for each computer in the letter to the session, the field `cause` in an existing read-only address, one sentence in the notice to the owner, and one paragraph in the instructions of the agent.
- **Rollback.** Reverting the commit brings back the shorter letter. A computer that may lead but reads no Telegram counts as ready again. The extra word in a report of a newer version is passed over. No stored data changes.
- LIVE: together with the guard: nobody is written to until Machine Stewardship switches practice mode off on 7 January 08:45

### Seen before

- **Telegram polling is off and no role is set:** the letter says that the computer follows by default because of `multiMachine.telegramPolling`, and that the permission to lead and the ability to read Telegram are checked separately.
- **The role is set to “observe-only”:** the letter names `multiMachine.leaseSelfHeal.leaseRole`. This cause goes first when both settings are there.
- **The computer may lead, but its Telegram polling is switched off:** it no longer counts as ready. The letter says that it would lead without reading Telegram.
- **Telegram is read there all the same, because that is set by hand, or the agent has no Telegram:** nothing is missing on that account.
- **All three end alike:** “This may be deliberate. Ask whoever looks after that computer before you change it.”
- **What the owner reads:** the same notice without any name of a setting. One sentence is new: a computer without a usable Telegram connection “is not ready to answer you on Telegram.” The old one spoke of a missing key, which is not true of a computer that has the key and is set not to read.
- **Limit:** the guard can warn where it was silent before, namely when the only other computer may lead but reads no Telegram. That is the gap it is there to find.
- **Limit:** a computer with an older version does not report a cause, and one whose cause is unknown to the reader counts as having none. The letter then has the words from before.
- **Limit:** the letter names the setting, not who set it or why.
- **Limit:** “ready” means that the settings and the key are there. It does not prove that the connection to Telegram works at this moment.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on this record on 31 December 2026, against 113 standards. The run named five points; all are answered here. One of them says that the change asks the agent something without reading the case.

- **“Ask whoever looks after that computer before you change it” (Sovereignty).** Kept, for a harm that was seen. On 31 May 2026 a standby computer with its Telegram polling off took the lead role by itself, and two computers disagreed about who leads; the comment at the coordinator records it. The two settings that the letter names are the ones that hold such a computer back today. Changing one of them without knowing why it is there takes that protection away. The sentence is advice in a letter: no program stops the session, and nothing waits for an answer. A session that looks after that computer itself has nobody to ask.
- **Settings are not proof that Telegram works (Verify the State, Not Its Symbol).** Right, and named as a limit now. The report says what a computer is set to do. It does not ask Telegram. Before this change it looked at the key alone, so it is nearer to the truth than it was. That a computer with an older version can still count as ready although it reads nothing is named as well, and it ends with the update of that computer.
- **Fifteen minutes before a warning (Judgment Within Floors).** Not part of this change. The time belongs to the guard as it stands on main and was answered there: a server that has just started takes every other computer for switched off until it has heard from it. The reading itself is shown at once at GET /pool/failover-gap.
- **Practice mode (User-Facing Fixes Ship Live).** The status shows the cause as soon as this is installed, without any switch. Only the writing to somebody waits, and it waits for the guard and not for this change: Machine Stewardship enters the session that hears first and switches practice mode off on 7 January 2027.
- **The entry of pollDecision.ts (A Conclusion and Its Reason Are Separately Falsifiable).** Right that “it imports nothing” alone does not show that the certified path never calls it. A search through the whole source on 31 December 2026 does: three files import it, the two that run the Telegram connection and takeoverReadiness.ts, and none of them is on the certified list. The certified files reach it only through the form of a report.

### Framework generality

An agent on several computers keeps answering when one stops, because another takes over. A guard on the leading computer asks all the time whether one could, and warns when none has been ready for fifteen minutes. The warning can go to a session of the agent first.
