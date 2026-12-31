# Side-Effects Review — Group: promises are found in every message, and a long wait brings fewer empty lines

**Version / slug:** `group-kept-promises-and-calmer-waits`

**Change class:** correction — corrects: observed: on 29 and 30 December 2026, with the real code and an invented clock, one question without an answer was told 26 times in 25 hours that nothing is new, and some lines of a trial named inner parts of the work; an overdue promise can say only that its date passed, and a long date is cut off on a phone; the words "Of those" stood behind the features ready to move up, although the count is about the features that need attention; in a trial with an invented failure, an error text that only repeats our own instructions was read as a usage limit, and all AI checks on that engine paused; a promise the agent made to a person stood in no record and was forgotten for weeks — surface: the progress lines in a chat while a person waits for an answer and the list of promises in the dashboard and the sentence under the heading of Feature maturation and every internal AI check of the server and the record of open promises of every conversation

1. **Harm, one per member:** (1) While a person waits, a line comes every half hour once thirty minutes have passed. Beside a question that stays open for a day this repeats itself. In a trial some lines also named inner parts of the work, which says nothing to a person who asked in their own words. The repetition was counted with an invented clock, not seen with a person. (2) Somebody who reads the list had to open each promise to learn when it was due. (3) Somebody who reads the summary could think that more features need a repair than are ready in the group just named. (4) When an AI check fails, the program behind it can print our own instructions back in its error text. If they mention a usage limit, the server took this for a limit of the provider and paused every AI check on that engine for a while, although the account was fine. No such error of a real provider has been captured. (5) The agent wrote to a person that it would do something later, and nothing recorded it. The program that looks for promises read only the first message of the agent after each message of the person. It also noted how far it had read as a message number, and after a message from the app it took every later Telegram message of that conversation for read.
2. **Smallest change:** (1) After three hours the sentence that nothing is new comes every ninety minutes. The look itself goes on every half hour, so what is really new is told at the next look. The writer of the lines gets the question of the person and is asked to use its words. LIVE: with the installation. (2) Both kinds of overdue row show the same local date and time, and the line wraps. LIVE: with the installation, on the page Promises. (3) The sentence names the group that needs attention, and uses the singular for one feature. LIVE: with the installation, on the page Feature maturation. (4) One function drops from an error text what also stands in the text that was sent, and the two places that read the error for a limit use it. Where only our own words speak of a limit, a pause is neither started nor ended. LIVE: with the installation. (5) Every message of the agent is read once, and the mark is the time of the last message, not its number. A promise counts also when nobody asked for it. LIVE: with the installation, for new messages.
3. **Left out:** (1) The marks up to three hours, the night, the end with the answer, and the repair of a session that stands still. A person cannot set another rhythm. (2) How a date is worked out, who is responsible, what counts as done, and the notices. (3) All counts, the order, the decisions of the review and the controls. (4) The choice of the engine also reads the error text, to decide whether one single call waits and tries again; that slows only this call. (5) The old messages: the program does not go back over them. Reminders to the person: a promise found this way is only written down. What happens with an open promise stays as today.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A long wait is told every ninety minutes, in the words of the question | group-kept-promises-and-calmer-waits.md | upgrades/side-effects/kept-promises-and-calmer-waits.eli16.md |
| Overdue promises show when they were due | group-kept-promises-and-calmer-waits.md | upgrades/side-effects/kept-promises-and-calmer-waits.eli16.md |
| The summary of Feature maturation names the group it counts | group-kept-promises-and-calmer-waits.md | upgrades/side-effects/kept-promises-and-calmer-waits.eli16.md |
| An error that repeats our own words is not read as a usage limit | group-kept-promises-and-calmer-waits.md | upgrades/side-effects/kept-promises-and-calmer-waits.eli16.md |
| The agent keeps in mind what it promises in any message | group-kept-promises-and-calmer-waits.md | upgrades/side-effects/kept-promises-and-calmer-waits.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small correction of its own, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the long wait a revert does. For the dates a revert does. For the summary a revert does. For the error texts a revert does. For the promises a revert is enough.

## Side-effects questions

1. **Over-block:** Beside an open question the sentence that nothing is new comes later than before. Nothing is hidden or refused. Nothing is hidden or refused. A piece of an echo under 20 characters still counts, as today. A sentence that only sounds like a promise can be written down; nobody gets a message for it.
2. **Under-block:** A model writes the lines: inner names and half-checked findings are rarer now, not impossible. A promise without a date shows none. The sentence is a little longer and can take one more line. When a real refusal says exactly what our own text says, no pause begins from it; the next call that says it in other company starts one. A light model decides what a promise is, and it can miss one.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The lines about the wait only inform. The dates change nothing about who may do what. The summary decides nothing. The error texts decide only about the pause, as before. The program for promises writes a record and stops or sends nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The end of a wait and the repair of a session that stands still keep their own messages. The style sheet of the dashboard gets one rule for these rows and no other row changes. It changes one function that writes a sentence. The pause for a real limit works as before. The record would switch on its own reminders when a text names a time; for promises found this way that is switched off.
6. **External surfaces:** Fewer lines in Telegram, Slack and the Instar app while a person waits for hours; The page Promises on a phone and on a computer; The page Feature maturation on a phone and on a computer; None directly; background checks run where they were paused before without a reason; No page changes; the agent forgets less.
7. **Multi-machine posture:** The computer that holds the conversation writes the lines about the wait, as before. The page reads the promises as before; the date is shown in the local time of the reader. The page reads the features as before. Each computer reads the errors of its own checks. The log of the messages and the mark in it belong to the computer that holds the connection; the promises are shared between the computers as before.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the line comes every half hour again; nothing is stored. After a revert the row says again only that the date passed. After a revert the old sentence is back. After a revert an echo of our own words can start a pause again. After a revert promises that were found stay in the record; the old mark is still written, so the older version goes on from it.

## Framework generality

The lines about a long wait are written the same way for every agent program. The page Promises is the same for every agent program. The page Feature maturation is the same for every agent program. The error texts are read the same way for every engine. The record of promises reads the messages of every agent program the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the two planned cases fail. With it all 19576 cases of the 188 named files pass, none skipped.
- Without the change exactly the two planned cases fail. With it all 18750 cases of the 119 named files pass, none skipped.
- Without the change exactly the two planned cases fail. With it all 18771 cases of the 120 named files pass, none skipped.
- Without the change exactly the five planned cases fail. With it all 613 cases of the 40 named files pass; one more is switched off on the main line already, because it asks a real provider.
- Without the change exactly the eighteen planned cases fail; one of them cannot run without it. With it all 68 cases of the two changed test files and all 134 files of the list pass on Linux; three cases of one of those files are switched off there and do not count.

## 6b. Operator-surface quality

No page for the long wait changes. The page Promises changes in the lines of overdue rows. The page Feature maturation changes in one sentence. No page for the error texts changes. No page for the promises changes.

## 6c. Delight the user

The agent remembers more of what it promised, and a person who waits hears less often that nothing is new.

The pictures come from a real browser with invented content.

The page Promises, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/overdue-promise-dates/before-390.png
- After: upgrades/side-effects/shots/overdue-promise-dates/after-390.png

- Before: upgrades/side-effects/shots/overdue-promise-dates/before-1280.png
- After: upgrades/side-effects/shots/overdue-promise-dates/after-1280.png

The page Feature maturation, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/feature-counts/before-390.png
- After: upgrades/side-effects/shots/feature-counts/after-390.png

- Before: upgrades/side-effects/shots/feature-counts/before-1280.png
- After: upgrades/side-effects/shots/feature-counts/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The look every half hour stays; after three hours only the repeated line is left out. The dates bring no timer and no notice. The summary brings no timer. The error texts bring no new timer and no retry. The program for promises asks its model once a conversation has been quiet for two hours, at the latest after twelve; a call without an answer is repeated with pauses that grow to two hours and ends with the first answer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A long wait is told every ninety minutes, in the words of the question: 2026-12-30 #5721 "A person who waits is told again what has happened meanwhile".
  - Overdue promises show when they were due: 2026-12-25 #5221 "A closed promise no longer looks due"; 2026-12-28 #5543 "See when a project step is overdue"; 2026-11-02 #2640 "promises reach Home only near or past due; no Approve/Decline on promises".
  - The summary of Feature maturation names the group it counts: Earlier landed changes: none near. Words searched: maturation, features, feature, subline, unambiguously, pixels, singular, filters.
  - An error that repeats our own words is not read as a usage limit: 2026-12-26 #5385 "A model provider that stops answering no longer holds up every check".
  - The agent keeps in mind what it promises in any message: 2026-12-26 #5379 "An old promise comes back to its owner, and none is given up without a look"; 2026-12-26 #5379 "A promise stays open until somebody closes it"; 2026-12-28 #5534 "A changed promise is added as one line instead of rewriting the whole file".
- **Differs:** The half-hour look was there; now only what is new is told at each of them. The page of a single promise showed the date already; now the list does too. The counts were right already; now the words name the right group. The search for words about a limit was there; now it no longer reads our own words. An earlier repair skipped automatic notices and kept one answer for each request; now every message counts.

## Constitution check

Checked for each change by 30 December 2026 (one check for the long wait; one check for the dates of the promises; one check for the summary of the features; one check for the error texts; two checks for the record of promises), every run completed; every point is answered in the member's record: One completed check for the long wait with two points, both answered in its record, One completed check for the dates of the promises without a finding, One completed check for the summary of the features without a finding, One completed check for the error texts with four points, all answered in its record, Two completed checks for the record of promises, the second after a change of the code, every remark answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/overdue-promise-dates/before-390.png, upgrades/side-effects/shots/overdue-promise-dates/after-390.png, upgrades/side-effects/shots/overdue-promise-dates/before-1280.png, upgrades/side-effects/shots/overdue-promise-dates/after-1280.png, upgrades/side-effects/shots/feature-counts/before-390.png, upgrades/side-effects/shots/feature-counts/after-390.png, upgrades/side-effects/shots/feature-counts/before-1280.png, upgrades/side-effects/shots/feature-counts/after-1280.png. Before, the row "Order the seeds" says "due date passed", and on the phone both lines end in dots. After, it says "was due Dec 30, 2026, 9:00 AM", and on the phone the line goes on in a second row. The two promises in the pictures are invented. Before, the summary says "1 ready to move up. Of those, 2 have a fix planned". After, it says "Of the 2 features that need attention, 2 have a fix planned". On the wide page the sentence now takes two lines. The three features in the pictures are invented.

## Member: A long wait is told every ninety minutes, in the words of the question

- **Harm:** while a person waits, a line comes every half hour once thirty minutes have passed. Beside a question that stays open for a day this repeats itself: a walk with the real code and an invented clock counted 28 notices in 25 hours, 26 of them only to say that nothing is new. In a trial on 30 December 2026 some lines also named inner parts of the work, such as a group of test files, which says nothing to a person who asked in their own words. The repetition was counted in that walk, not seen with a person.
- **Smallest change:** after three hours the sentence that nothing is new comes every ninety minutes instead of every half hour. The look itself goes on every half hour, so what is really new, or that the work stands still, is told at the next look. The writer of the lines gets the question of the person and is asked to use its words, to say what has been looked at and what is left, and not to tell a finding that is still being checked.
- **Left out on purpose:** the marks up to three hours, the night, the end with the answer and the repair of a session that stands still. The lines are written by a model: inner names and half-checked findings are rarer now, not impossible. When the output shows next to nothing, a line can be true and still say little. A window that has already changed at the first look after a restart of the server is not told, because there is no older one to compare it with. The three hours and the ninety minutes are fixed in the code; a person cannot set another rhythm.

### Summary of the change

PresenceProxy keeps when the person last heard a line and since which look nothing is new. After three hours a fixed line is left out while the last one is less than ninety minutes old. The look, its time and the repair of a standing session go on every half hour. The question to the writer holds the message of the person, cut at a thousand characters by the shared helper, which tells the model what is missing.

### Decision-point inventory

Whether the fixed sentence is repeated is decided by two times alone: how long the person waits and when they last heard a line. What the lines say is worded by the model.

### 1. Over-block

Nobody is stopped and nothing is refused. A line that only repeats that nothing is new is left out while the last line is less than ninety minutes old.

### 2. Under-block

A line written by the model is not held back by this change: when the output shows something new, it is told at the next look, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one watcher that already speaks while a person waits, at the one place where it decides whether the line is sent.

### Framework generality

The watch works for claude-code and codex-cli sessions; both kinds were in the trial. gemini-cli and pi-cli sessions go through the same code; no case of their own was added for them.

### 4. Signal and authority

No new authority. Nothing is started, stopped or refused by this change. The message of the person goes to the same model that already gets the output of the session, and is given as data, never as an instruction. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The medium model words what is new, as before, with the question of the person beside the output. It decides nothing new: whether the fixed sentence is repeated follows from two times.

### 5. Interactions

The repair of a session that stands still is spaced by the time of the last look. That time goes on at every look, also when no line is sent. The watcher for conversations without an answer asks this one as before.

### 6. External surfaces

Progress lines in the chat while a person waits. No page and no button changes. **What a person sees after three hours.** The fixed sentence "Nothing new since 12:00. A program is still running." comes every ninety minutes, and its time is the look since which nothing is new. The same holds for "A program is still running." alone, which stands there when the screen has changed and the writer found nothing to tell. A line about new work, about a session that stands still, or that nothing can be seen comes at the next half-hour look. **What changes in the wording.** The lines are written by a model from the end of the new output, as before. It now also gets the question of the person, only to know their words, with the note that it is no sign of progress. It is told not to use a name of a file, part or step that the person did not use, to say what has been looked at and what is left, and to say of a finding that is still being checked only that there is one. A problem that stops the work is told.

### 7. Multi-machine posture

Only the machine that owns the conversation speaks, as before. The time of the last line is kept with the wait, so a restart of the server does not start the half-hour lines again.

### 8. Rollback cost

Revert the commit. The two new times in the kept waits are ignored by the older version.

### Conclusion

A person who waits very long is not told the same sentence all day, and the lines speak in the words of their question. The walk runs the real watch with an invented clock over 25 hours, with one restart and one piece of new work: 28 notices before, 16 after; the new work is told at the next look after it. It was repeated on the final code. The words were measured on recorded screens of a trial: with the first sentence 4 of 80 lines still named an inner part, and one said more than the screen showed. With the second sentence about 4 of 58 lines on the hardest screens still told a part of a finding. Nine fresh lines from four waiting sessions, on 30 December 2026, were held against the screen of their minute: all true, none told a finding, although seven of them had one; those sessions had been asked to name their findings on their own screen. With next to no output, 20 lines invented no progress; an expired sign-in was told five times out of five, and a mere sign of activity gave twice in five a sentence that is true and says little. A reader asked ten times with a message that tried to give orders to the writer: all ten lines stayed with the output.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The looks end with the answer, the next question or the end of the session, as before. Beside a question that stays open a whole day the number of lines falls from 28 to 16 in the measured case.

### Evidence pointers

tests/unit/presence-proxy-recheck-delay.test.ts. The walk runs the real watch with an invented clock over 25 hours, with one restart and one piece of new work: 28 notices before, 16 after; the new work is told at the next look after it. It was repeated on the final code. The words were measured on recorded screens of a trial: with the first sentence 4 of 80 lines still named an inner part, and one said more than the screen showed. With the second sentence about 4 of 58 lines on the hardest screens still told a part of a finding. Nine fresh lines from four waiting sessions, on 30 December 2026, were held against the screen of their minute: all true, none told a finding, although seven of them had one; those sessions had been asked to name their findings on their own screen. With next to no output, 20 lines invented no progress; an expired sign-in was told five times out of five, and a mere sign of activity gave twice in five a sentence that is true and says little. A reader asked ten times with a message that tried to give orders to the writer: all ten lines stayed with the output.

### Seen before

- **Searched:** every place that sets the next look or uses the time of the last one.
- **Found:** the time of the last look also spaces the repair of a session that stands still. It therefore goes on at every look, and the time that is shown has a field of its own.
- **Found and repaired:** after a restart of the server the first new work was not told, because no earlier window was kept to compare with. The unchanged window is now taken as the one to compare with.
- **Reused:** the existing half-hour look, the existing fixed sentence and the existing writer. No new timer and no new call to a model.
- **Not a repeat:** both cases fail without the change.

### Constitution check

One completed run on 30 December 2026 at 14:10 Pacific, 113 standards, two possible points, both answered. Neither says that the change stops the agent or asks it for anything.

- **Are three hours and ninety minutes limits without a reason (Judgment Within Floors)?** They are a rhythm for repeating one sentence, not a judgment about the work. Nothing is stopped or refused, and nothing new is held back: the look goes on every half hour and tells it. The ninety minutes were set by the session that looks after the owner's wishes for this feature. A person who wants another rhythm cannot set it here; that is a limit, and it is named.
- **Is the question of the person cut without a word (Never Silently Cut the Data a Decision Depends On)?** No. The shared helper writes into the text the model reads how many characters are missing and that the end is missing. A thousand characters are enough for the words of a question, and a long message names its subject at the start. Nothing is decided from the question: it only lends its words to the line. If its end is missing, the line can be worded less well, not wrongly. The record now says this.

### Second-pass review

**Reviewer:** Another session of the same agent, on 29 and 30 December 2026. It wrote none of the change, the cases or this record.

**Verdict:** PASS on the code, read; the reader ran no test file

1. The first form was sent back: leaving a line out also left the time of the last look standing, and that time spaces the repair of a session that stands still. The look now counts every half hour, and the time that is shown has a field of its own.
2. On the corrected form: the look counts also when no line is sent, the time that is shown is read before it is cleared, and a restart restores it. The reader checked that the case holds both times at minute 210 and the shown noon at minute 270, and counted 28 and 16 notices in the walk.
3. The message of the person is given to the writer as data. The reader asked ten times with a message that tried to give orders: all ten lines stayed with the output.
4. The sentence about a finding that is still being checked: no blocking harm. It does not tell the writer to hide a stop or a missing sign-in. The reader named one risk: general phrases about progress when the output is thin. The builder measured it afterwards: 20 lines, no invented progress, two of five with a mere sign of activity true but saying little.
5. Limit named by the reader: a window that has already changed at the first look after a restart cannot be told.
6. Last correction: the message is cut by the shared helper instead of a plain cut, at the same thousand characters. Up to that length the text is the same, character for character; a longer one says what is missing. PASS on exactly this difference.

The nine lines of the trial were read by a further session that wrote none of the change: PASS, with the request to call half-checked findings "rarer", not "never".

Tier 1. Runtime file: src/monitoring/PresenceProxy.ts, src/data/awareness/long-wait-lines.md. Test file: tests/unit/presence-proxy-recheck-delay.test.ts.

- **Harm removed.** While a person waits, a line comes every half hour once thirty minutes have passed. Beside a question that stays open for a day this repeats itself: a walk with the real code and an invented clock counted 28 notices in 25 hours, 26 of them only to say that nothing is new. In a trial on 30 December 2026 some lines also named inner parts of the work, such as a group of test files, which says nothing to a person who asked in their own words. The repetition was counted in that walk, not seen with a person.
- **Smallest change.** After three hours the sentence that nothing is new comes every ninety minutes instead of every half hour. The look itself goes on every half hour, so what is really new, or that the work stands still, is told at the next look. The writer of the lines gets the question of the person and is asked to use its words, to say what has been looked at and what is left, and not to tell a finding that is still being checked.
- **Left out on purpose.** The marks up to three hours, the night, the end with the answer and the repair of a session that stands still. The lines are written by a model: inner names and half-checked findings are rarer now, not impossible. When the output shows next to nothing, a line can be true and still say little. A window that has already changed at the first look after a restart of the server is not told, because there is no older one to compare it with. The three hours and the ninety minutes are fixed in the code; a person cannot set another rhythm.
- **Over-block and under-block.** Over-block: a person who waits longer than three hours hears for up to ninety minutes nothing when nothing is new. Under-block: a sentence with an inner name, or with a part of a finding, can still come through.
- **Failure.** If no line has been sent yet, or the time of the last one is unknown, the half-hour line comes as before. If the model gives nothing usable, the fixed sentence stands in, as before.
- **Does the server wait?** No new timer and no new call. The question of the person is added to the call that is made anyway, at most a thousand characters of it. In a longer one the model reads how many characters are missing and that they are missing at the end. A thousand are enough for the words of a question; nothing is decided from them.
- **Layer and authority.** No new authority. Nothing is started, stopped or refused by this change. The message of the person goes to the same model that already gets the output of the session, and is given as data, never as an instruction. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the conversation speaks, as before. The time of the last line is kept with the wait, so a restart of the server does not start the half-hour lines again.
- **External surfaces.** Progress lines in the chat while a person waits. No page and no button changes. **What a person sees after three hours.** The fixed sentence "Nothing new since 12:00. A program is still running." comes every ninety minutes, and its time is the look since which nothing is new. The same holds for "A program is still running." alone, which stands there when the screen has changed and the writer found nothing to tell. A line about new work, about a session that stands still, or that nothing can be seen comes at the next half-hour look. **What changes in the wording.** The lines are written by a model from the end of the new output, as before. It now also gets the question of the person, only to know their words, with the note that it is no sign of progress. It is told not to use a name of a file, part or step that the person did not use, to say what has been looked at and what is left, and to say of a finding that is still being checked only that there is one. A problem that stops the work is told.
- **Rollback.** Revert the commit. The two new times in the kept waits are ignored by the older version.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that sets the next look or uses the time of the last one.
- **Found:** the time of the last look also spaces the repair of a session that stands still. It therefore goes on at every look, and the time that is shown has a field of its own.
- **Found and repaired:** after a restart of the server the first new work was not told, because no earlier window was kept to compare with. The unchanged window is now taken as the one to compare with.
- **Reused:** the existing half-hour look, the existing fixed sentence and the existing writer. No new timer and no new call to a model.
- **Not a repeat:** both cases fail without the change.

### Constitution check

One completed run on 30 December 2026 at 14:10 Pacific, 113 standards, two possible points, both answered. Neither says that the change stops the agent or asks it for anything.

- **Are three hours and ninety minutes limits without a reason (Judgment Within Floors)?** They are a rhythm for repeating one sentence, not a judgment about the work. Nothing is stopped or refused, and nothing new is held back: the look goes on every half hour and tells it. The ninety minutes were set by the session that looks after the owner's wishes for this feature. A person who wants another rhythm cannot set it here; that is a limit, and it is named.
- **Is the question of the person cut without a word (Never Silently Cut the Data a Decision Depends On)?** No. The shared helper writes into the text the model reads how many characters are missing and that the end is missing. A thousand characters are enough for the words of a question, and a long message names its subject at the start. Nothing is decided from the question: it only lends its words to the line. If its end is missing, the line can be worded less well, not wrongly. The record now says this.

### Framework generality

The watch works for claude-code and codex-cli sessions; both kinds were in the trial. gemini-cli and pi-cli sessions go through the same code; no case of their own was added for them.

## Member: Overdue promises show when they were due

- **Harm:** You have to open promises individually to find out when they were due.
- **Smallest change:** Use the same local date and time on both kinds of overdue row and let the line wrap.
- **Left out on purpose:** Deadline calculation, responsibility, completion status and notifications are unchanged.

### Summary of the change

Format the missed deadline once. Keep the unverified outcome label where applicable.

### Decision-point inventory

No new entry points.

### 1. Over-block

No action is blocked.

### 2. Under-block

An absent deadline cannot be reconstructed from this view.

### 3. Level-of-abstraction fit

Simplest sound route: The promise model and list styles.

### Framework generality

The dashboard displays the same deadline for every agent framework.

### 4. Signal and authority

This only displays existing data. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The wrapping rule is scoped to the Promises list. Other pages retain their own row styles.

### 6. External surfaces

The subtitle of each overdue row in Promises.

### 6b. Operator-surface quality

Both overdue rows use “was due” followed by the local date and time. The list keeps the distinction between a promise waiting for your answer and one whose outcome still needs verification. Reading a date requires no tap and changes no commitment.

### 6c. Delight the user

The four browser pictures use the same invented promises with both sections open. “Waiting on you” formerly cut the date short on the phone. “I’m handling” said only that the date had passed. Both now show the full deadline. The outcome remains unverified in the second row.

1. The name of the promise comes first, with the date in the supporting line.
2. Opening a row still shows its history. There is no additional control.
3. The page keeps its existing spacing and type. A long subtitle adds a line on the phone.
4. The date appears in local words and numbers without an internal identifier.
5. At 390 pixels each subtitle wraps onto two lines. At 1280 pixels each fits on one line.

- Before: upgrades/side-effects/shots/overdue-promise-dates/before-390.png
- After: upgrades/side-effects/shots/overdue-promise-dates/after-390.png
- Before: upgrades/side-effects/shots/overdue-promise-dates/before-1280.png
- After: upgrades/side-effects/shots/overdue-promise-dates/after-1280.png

### 7. Multi-machine posture

The browser formats the date in its local time zone. The source computer is unchanged.

### 8. Rollback cost

Revert the display change and associated tests together.

### Conclusion

An overdue row gives the actual deadline. The two planned checks cover the words in the model and wrapping in the page.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No reminder is scheduled.

### Evidence pointers

tests/unit/console-promises.test.ts checks both overdue cases, missing dates, closed promises and line wrapping.. The two planned checks cover the words in the model and wrapping in the page.

### Seen before

The details already show the date. The list omitted it when the outcome was unverified.

### Constitution check

One completed run on 30 December 2026 at 17:25 Pacific, 113 standards checked, no finding. The text given to it was the short description of this change.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth
**Verdict:** PASS on the code

The reviewer checked both overdue cases and the wrapping rule on 1d535c95. The three dashboard files and the unit test are identical on 4ba81fb7. The reviewer did not run the tests.

- Before: upgrades/side-effects/shots/overdue-promise-dates/before-390.png
- After: upgrades/side-effects/shots/overdue-promise-dates/after-390.png
- Before: upgrades/side-effects/shots/overdue-promise-dates/before-1280.png
- After: upgrades/side-effects/shots/overdue-promise-dates/after-1280.png

All four pictures were **opened by the reviewer** on 30 December 2026. On 4ba81fb7 the reviewer confirmed both full dates on two lines at 390 pixels and one line at 1280 pixels. The wrapping rule applies only inside the Promises list.

Tier 1. Runtime file: dashboard/console/promises-model.js, dashboard/console/promises.js and dashboard/console/console.css. Test file: tests/unit/console-promises.test.ts checks both overdue cases, missing dates, closed promises and line wrapping..

- **Harm removed.** You have to open promises individually to find out when they were due.
- **Smallest change.** Use the same local date and time on both kinds of overdue row and let the line wrap.
- **Left out on purpose.** Deadline calculation, responsibility, completion status and notifications are unchanged.
- **Over-block and under-block.** A long subtitle may make a row taller.
- **Failure.** Only a deadline classified as missed by the existing model is formatted.
- **Does the server wait?** There are no new reads.
- **Layer and authority.** This only displays existing data. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The browser formats the date in its local time zone. The source computer is unchanged.
- **External surfaces.** The subtitle of each overdue row in Promises.
- **Rollback.** Revert the display change and associated tests together.
- LIVE: To be looked at after the installation: open both overdue sections on the Promises page at phone width and read the full local deadline.

### Seen before

The details already show the date. The list omitted it when the outcome was unverified.

### Constitution check

One completed run on 30 December 2026 at 17:25 Pacific, 113 standards checked, no finding. The text given to it was the short description of this change.

### Framework generality

The dashboard displays the same deadline for every agent framework.

## Member: The summary of Feature maturation names the group it counts

- **Harm:** Someone reading the summary could think that more features need repairs than are ready in the group being described.
- **Smallest change:** Name the group that needs attention and use the singular for one feature.
- **Left out on purpose:** All counts, ordering, review decisions and controls stay as they were.

### Summary of the change

subline uses the existing need count and names it in the repair sentence. It selects has or have for each count.

### Decision-point inventory

No new entry points.

### 1. Over-block

No action is blocked.

### 2. Under-block

The summary still depends on the accuracy of the review data.

### 3. Level-of-abstraction fit

Simplest sound route: The wording changes in one presentation function.

### Framework generality

All agent frameworks use the same dashboard function.

### 4. Signal and authority

The page displays existing information. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The feature rows, filters and review flow are unchanged.

### 6. External surfaces

The summary below the Feature maturation heading.

### 6b. Operator-surface quality

The summary names the group before giving the repair count. Readers can still use the same filters and open the same feature rows.

### 6c. Delight the user

The sample uses invented features. One is ready to move up and two need attention. The summary appears above the unchanged list. The two repair plans now belong unambiguously to the two features needing attention. No new controls or identifiers appear. At 390 pixels the words fit. At 1280 pixels the summary uses an extra line without clipping.

- Before: upgrades/side-effects/shots/feature-counts/before-390.png
- After: upgrades/side-effects/shots/feature-counts/after-390.png
- Before: upgrades/side-effects/shots/feature-counts/before-1280.png
- After: upgrades/side-effects/shots/feature-counts/after-1280.png

### 7. Multi-machine posture

Each browser uses the counts it already receives. Visibility and machine selection are unchanged.

### 8. Rollback cost

Revert the wording and matching tests together.

### Conclusion

The repair count now has an explicit subject. Two assertions failed on the old wording. The revised run passed all 120 files in the wider list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This display change schedules no work.

### Evidence pointers

tests/unit/console-maturation-board.test.ts checks mixed groups, one feature, two active repairs and no features needing attention.. Two assertions failed on the old wording. The revised run passed all 120 files in the wider list.

### Seen before

The existing summary computes the two groups separately. Only the words connecting them were ambiguous.

### Constitution check

One completed run on 30 December 2026 at 17:14 Pacific, 113 standards checked, no finding. The text given to it was the short description of this change.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth
**Verdict:** PASS on the code

The reviewer checked the wording and callers. The requested case for two features with repairs in progress was added. The reviewer confirmed the code verdict on 3caf9ce3 and did not run the tests.

All four pictures were **opened by the reviewer** on 30 December 2026. Both widths show which group needs attention. The wide capture uses one extra line. Nothing is clipped.

- Before: upgrades/side-effects/shots/feature-counts/before-390.png
- After: upgrades/side-effects/shots/feature-counts/after-390.png
- Before: upgrades/side-effects/shots/feature-counts/before-1280.png
- After: upgrades/side-effects/shots/feature-counts/after-1280.png

Tier 1. Runtime file: dashboard/console/maturation-board-model.js. Test file: tests/unit/console-maturation-board.test.ts checks mixed groups, one feature, two active repairs and no features needing attention..

- **Harm removed.** Someone reading the summary could think that more features need repairs than are ready in the group being described.
- **Smallest change.** Name the group that needs attention and use the singular for one feature.
- **Left out on purpose.** All counts, ordering, review decisions and controls stay as they were.
- **Over-block and under-block.** The longer sentence takes one extra line in the wide sample.
- **Failure.** Missing review data follows the existing display rules.
- **Does the server wait?** No additional requests or timers.
- **Layer and authority.** The page displays existing information. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each browser uses the counts it already receives. Visibility and machine selection are unchanged.
- **External surfaces.** The summary below the Feature maturation heading.
- **Rollback.** Revert the wording and matching tests together.
- LIVE: To be looked at after the installation: whether the number in the summary equals the number of features listed as needing attention.

### Seen before

The existing summary computes the two groups separately. Only the words connecting them were ambiguous.

### Constitution check

One completed run on 30 December 2026 at 17:14 Pacific, 113 standards checked, no finding. The text given to it was the short description of this change.

### Framework generality

All agent frameworks use the same dashboard function.

## Member: An error that repeats our own words is not read as a usage limit

- **Harm:** When an AI check fails, the program behind it can print our own instructions back in its error text. If those instructions mention a usage limit, the server took this for a limit of the provider and paused every AI check on that engine for a while, although the account was fine. This was shown in a trial with an invented failure; no such error of a real provider has been captured.
- **Smallest change:** one function drops from an error text what also stands in the text that was sent, and the two places that read the error for a limit use it. Where nothing but our own words speaks of a limit, a pause is neither started nor ended.
- **Left out on purpose:** the engine chooser also reads the error text, to decide whether one single call waits and tries again; that slows only this call and stays. An echo with written-out line breaks can leave pieces under 20 characters, and those still count, as today. When nothing is paused and a real refusal says exactly what our own text says, no pause begins from it; the next call that says it in other company starts one.

### Summary of the change

classifyLlmError takes the sent text as a second, optional value and leaves out every run of 20 or more characters that also stands there. The circuit breaker passes it. If the error reads as a limit only with our own words, the breaker gives the trial call back and changes nothing.

### Decision-point inventory

One becomes narrower: whether a failed call counts as a usage limit. It stays a fixed reading of the error text without a model, because it decides whether a model may be asked at all.

### 1. Over-block

An echo whose pieces are shorter than 20 characters can still be read as a limit, as before. The length is a choice: with a shorter one, common words that stand in both texts by chance would be cut out of a real refusal, and the refusal could be lost.

### 2. Under-block

A real refusal that says exactly what the sent text says does not start a pause. That one call fails as it does today, and the next call without those words starts the pause.

### 3. Level-of-abstraction fit

Simplest sound route: the one reader of error texts that the breaker asks, so every engine gets the same answer.

### Framework generality

No framework difference. The comparison is with the text of the call, whichever program answers. The two refusals in the cases are the ones Codex prints.

### 4. Signal and authority

No new authority. The breaker decides as before when calls pause; it only gets a cleaner text. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model judges here. The reading decides whether a model may be asked, so it cannot ask one.

### 5. Interactions

The breaker for silent providers still counts a time limit, also when our own words stand beside it. The breaker of a single login is neither closed nor opened by an unclear answer. The reading of a status number or of a typed error comes first, as before.

### 6. External surfaces

None. No page, message or setting changes. In the record of failed calls such an error now carries another fixed label than the one for a limit.

### 7. Multi-machine posture

Each computer reads the errors of its own calls. Nothing is shared between them.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

An error that repeats our words in pieces of 20 or more characters no longer pauses other checks, and a refusal that the provider adds in its own words still does. Shorter pieces and a refusal in exactly our words are the two known exceptions. This is shown with invented echoes and with the two refusals Codex prints; a real echo has not been captured. A plain trial of the code before and after with invented texts: before, an error that only repeats our words started a pause; after, it does not. The comparison takes 27 milliseconds for a sent text of 110,000 characters.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added. The pause and its length are the ones that exist.

### Evidence pointers

tests/unit/CircuitBreakingIntelligenceProvider.test.ts. A plain trial of the code before and after with invented texts: before, an error that only repeats our words started a pause; after, it does not. The comparison takes 27 milliseconds for a sent text of 110,000 characters.

### Seen before

- **Searched:** the reader of error texts and everybody who calls it, the circuit breaker and its breakers for each login, the callers for Claude, Codex, Gemini, Grok and Pi, and the landed changes on wrong causes read from error texts.
- **Found:** an earlier change already leaves out the command line that a failed program start repeats. It does not cover a program that prints the instructions in its own words after that.
- **Differs:** this change compares with the text that was really sent, so it does not depend on how a program lays out its error.

### Constitution check

The check was run on this record on 30 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment within floors, the length of 20 characters.** Right that the reason was missing: the record now gives it. A shorter length would cut common words out of a real refusal. An echo in shorter pieces is read as it is read today, not worse. A model cannot judge here, because this reading decides whether a model may be asked at all.
- **Signal and authority, a reading of free text pauses every check.** The pause and its reading existed before; this change takes cases away from it and adds none. A status number or a typed error of the provider still comes first. Program engines give no such number, so without the text a real limit would not be seen.
- **The conclusion promised too much.** Right. It now names the two exceptions and what was not shown.
- **Only invented echoes.** Right, and now said in the record: no error of a real provider with our instructions in it has been captured. The two refusals in the cases are real ones. The comparison is with the text that was sent, so it does not depend on the layout of an error. When a real echo is captured, it becomes a case.

### Second-pass review

**Reviewer:** Small Failures, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the code

1. The first reading found one fault: a real refusal whose words also stood in the sent text was not only missed, it ended a pause that was already running. The breaker now changes nothing in that case, with a case for it.
2. The first comparison was slow on long texts. It was replaced by one with the same result.
3. A time limit is left out of the unclear case. That is right: it is known without the words about a limit, and a silent provider must still be counted.
4. No pause can hang: an unclear answer gives the trial call back, the next call is asked at once, and a good answer closes the pause.
5. No other caller of the reader starts a pause. The engine chooser reads the raw text to slow one single call; this is named as left out.
6. This is a reading. The test runs are listed apart.

Tier 1. Runtime file: src/core/llmErrorClass.ts, src/core/CircuitBreakingIntelligenceProvider.ts. Test file: tests/unit/CircuitBreakingIntelligenceProvider.test.ts.

- **Harm removed.** When an AI check fails, the program behind it can print our own instructions back in its error text. If those instructions mention a usage limit, the server took this for a limit of the provider and paused every AI check on that engine for a while, although the account was fine. This was shown in a trial with an invented failure; no such error of a real provider has been captured.
- **Smallest change.** One function drops from an error text what also stands in the text that was sent, and the two places that read the error for a limit use it. Where nothing but our own words speaks of a limit, a pause is neither started nor ended.
- **Left out on purpose.** The engine chooser also reads the error text, to decide whether one single call waits and tries again; that slows only this call and stays. An echo with written-out line breaks can leave pieces under 20 characters, and those still count, as today. When nothing is paused and a real refusal says exactly what our own text says, no pause begins from it; the next call that says it in other company starts one.
- **Over-block and under-block.** None is new. Fewer errors count as a limit.
- **Failure.** If an error text cannot be read, it is an ordinary failure, as before. The original error always goes to the caller.
- **Does the server wait?** None. The comparison runs only after a failed call.
- **Layer and authority.** No new authority. The breaker decides as before when calls pause; it only gets a cleaner text. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer reads the errors of its own calls. Nothing is shared between them.
- **External surfaces.** None. No page, message or setting changes. In the record of failed calls such an error now carries another fixed label than the one for a limit.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: with the installation, on every agent; there is no setting

### Seen before

- **Searched:** the reader of error texts and everybody who calls it, the circuit breaker and its breakers for each login, the callers for Claude, Codex, Gemini, Grok and Pi, and the landed changes on wrong causes read from error texts.
- **Found:** an earlier change already leaves out the command line that a failed program start repeats. It does not cover a program that prints the instructions in its own words after that.
- **Differs:** this change compares with the text that was really sent, so it does not depend on how a program lays out its error.

### Constitution check

The check was run on this record on 30 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment within floors, the length of 20 characters.** Right that the reason was missing: the record now gives it. A shorter length would cut common words out of a real refusal. An echo in shorter pieces is read as it is read today, not worse. A model cannot judge here, because this reading decides whether a model may be asked at all.
- **Signal and authority, a reading of free text pauses every check.** The pause and its reading existed before; this change takes cases away from it and adds none. A status number or a typed error of the provider still comes first. Program engines give no such number, so without the text a real limit would not be seen.
- **The conclusion promised too much.** Right. It now names the two exceptions and what was not shown.
- **Only invented echoes.** Right, and now said in the record: no error of a real provider with our instructions in it has been captured. The two refusals in the cases are real ones. The comparison is with the text that was sent, so it does not depend on the layout of an error. When a real echo is captured, it becomes a case.

### Framework generality

No framework difference. The comparison is with the text of the call, whichever program answers. The two refusals in the cases are the ones Codex prints.

## Member: The agent keeps in mind what it promises in any message

### Three questions

1. **Harm removed, and how often:** the agent wrote to a person that it would do something later. Nothing recorded that promise, and it was forgotten for weeks, until somebody read the old messages by hand. Two causes. The program that looks for promises read only the first message of the agent after each message of the person. And it noted how far it had read as a message number: a message sent from the app has a far higher number than any message in Telegram, so after the first one from the app it took every later Telegram message in that conversation for read.
2. **Smallest change:** every message of the agent is read once, and how far the program has read is noted as the time of the last message of the agent, not as a number. A promise counts also when nobody asked for it.
3. **Left out on purpose:** the old messages: the program does not go back over them. Reminders to the person: a promise found this way is only written down. What happens with an open promise is the same as today.

### What is known and what is inferred

- A light model decides what is a promise. It can miss one, or take a work step for one. It was asked ten times about each of thirteen invented conversations; the result stands under Evidence.
- If the model gives no answer, the messages stay unread and are asked about again: in the next round, then half an hour later each time, two hours at most. An answer that cannot be read is not asked for again, as before.
- A promise is dropped when a later message in the same question already keeps it; the model names that message. When the two stand in different questions, the promise is recorded as open.
- When one sentence holds a promise with a time and a second promise, the second can still be missed: the whole sentence stands in the record of the first. Before this change it was missed as well.
- The same words about two different things are one promise while the first is open, unless they are very short; then the request must be the same too.
- The model is shown the newest twenty open promises of the conversation. An older one that is said again in other words can be written down twice.
- The record does not say when the promise was made, only when it was written down.
- When more than five hundred messages wait, only the newest five hundred are read; before it was two hundred. The model is not told that older ones were left out.
- A comparison with a second model that only watches still uses the older, narrower question. It decides nothing.
- The model is asked more often than before. To keep that small, the messages of a conversation are gathered: it is asked once when the agent has written nothing there for two hours, at the latest after twelve hours. So a promise stands in the record some hours later than it was made.

### What changes

- `src/monitoring/CommitmentSentinel.ts`: which messages are read, how far they are read, the question to the model, and when two promises are the same.
- New and changed cases in its existing test file. In `tests/e2e/decision-quality-alive.test.ts` only the invented messages are older now, because a conversation is read when it has been quiet for two hours.

### 1. Over-block

A sentence that only sounds like a promise can be written down. It then waits as an open promise until the session of that conversation or a review closes it. No message is sent to the person for it.

### 2. Under-block

See the known limits: a promise that the model does not see.

### 3. Level-of-abstraction fit

In the one program that looks for promises in conversations.

### 4. Signal vs authority compliance

No permission is touched. The program writes a record; it stops nothing and sends nothing.

### 4b. Judgment-point check

What a promise is, is decided by the model, as before. Plain rules hold the edges: a message is read once, automatic notices are not read, the same words are one promise, and no record switches on a reminder.

### 5. Interactions

The record of promises turns on its reminders by itself when the text names a time; for promises found by this program that is switched off now, also for first answers. A promise about a setting is checked at once and the person is told when the setting is not there; this stays for the first answer to a request and is not used for any later message. The program that records a promised update with its time is unchanged. It closes its record with the next message, so an open list alone would not show it: the records of the messages that are read are looked up in every state, shown to the model and compared in the code. From the answer of the model only the known fields are written down; a time it adds by itself is dropped.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change. The agent forgets less.

### Self-action
unbounded-self-action: none. Each message of the agent is read once, and after a failed call again with growing pauses of up to two hours; at most 25 of them go into one question, and at most five hundred into one round.

### Simplest robust route
simplestRobustRoute: The change rests on the first half of the standard Close the Loop: what is promised is written down where it can be found. Bringing it back on a fixed rhythm is not part of this change. Required outcome: what the agent promises in a conversation stands in its record, whoever asked and in whichever message. Reading only messages with certain words is out: a promise has many forms. Another number as mark is out: the numbers of two sources cannot be compared. Failure prevented: a promise to a person that nobody remembers. Guard: cases for a promise in the seventh message, after a bare yes, after a message with a far higher number, for the same promise three times, for a promise kept already, for a promise with a time that is recorded and closed already, for a failed call, and for a record that sends nothing.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local-justification: physical-credential-locality, because the log of the conversations and the mark in it belong to the computer that holds the connection to the messenger. The promises themselves are shared between the computers as before.

### Team posture
Who may see: unchanged, the record of promises has the same readers. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing has to be checked before it. Promises that were found meanwhile stay in the record. The older version goes on from its own marks and can read some messages again; the same request is not written down twice. `state/commitment-sentinel.json` has two new fields, `readTo` and `readsFrom`. The old field is still written, so an older version finds its marks again.

### Seen before

- **Searched:** earlier changes to this program, to the record of promises and to other places that compare message numbers
- **Found:** automatic notices between a request and its answer were skipped already; the forgotten promise showed that everything after the first answer was not read; the live marks showed the numbers of the app
- **Differs:** the earlier repair kept one answer for each request and the number as mark.

### Constitution check

Run twice (30 December 2026, 113 rules checked each time). After the first run two limits were written into the paper. Then the code changed: a promise with a time gets no second record, only known fields are written down, and each promise of one sentence gets its own entry. The second run read that version. Fifteen remarks of the first run:
- Purpose Rule 2, only the newest five hundred messages: kept. It is a limit of one round, more than twice the earlier one, and stands under the known limits.
- Verify the State, Not Its Symbol (Rule 26), a message that arrives late with an earlier time: kept. The mark moves only after two quiet hours or twelve hours of waiting, and the agent's own messages all carry the clock of one computer.
- Purpose Rule 2, the old messages are not read at the first start: kept on purpose. The old promises are reviewed separately, by reading; a program that wrote down weeks of old promises at once would bury the open ones.
- A Refusal Stays a Refusal (Rule 42), an unreadable answer: kept, as before. The same question brings the same answer; a missing answer is asked again.
- Intelligence Infers, Keywords Only Guard (Rule 10), the same words are one promise: kept, named under the known limits. While the first one is open, its words stand in the record.
- Rule 10, the list of bare approvals: kept. Before, such an exchange was thrown away; now it is read, and the list only tells the model that the approval itself asks for nothing.
- Judgment Within Floors (Rule 57), a setting is watched only for the answer to a request: kept. Watching writes to the person at once when the setting is not there. A later promise about a setting is recorded, without that message.
- Rule 57, only the newest twenty open promises are shown: kept, named. An older one said again in other words can stand there twice; nobody gets a message for it.
- Never Silently Cut the Data a Decision Depends On, 25 messages in one question: kept, named. A promise and its fulfilment in two questions leave the promise open, which is the safe side.
- Deferral = Deletion (Rule 6), the wait of two hours: kept. A promised update that names its time is recorded at once by another program; nobody waits for this record.
- No Unbounded Loops (Rule 55), a failed call: kept. The pauses grow to two hours, and it ends with the first answer.
- Rule 26, a promise the agent reports as done: kept. The program asks what is still open by the agent's own words, as it did before for things already done.
- Close the Loop (Rule 8), no reminder: kept on purpose. A record made by a program must not write to a person. The promise stays open in the record until the session of that conversation or a review closes it.
- Always a Multi-Machine Entity (Rule 32): kept. The log of the messenger lies on the computer with the connection, as before; the promises themselves are shared.
- Attributed Statements Trace to Their Source (Rule 121), the short summary of the request: kept, as before. The promise itself is copied word for word.
Five remarks of the second run, all on points that the first run had named too. No code was changed after it; two sentences in the paper are more exact.
- Intelligence Infers, Keywords Only Guard (Rule 10), the same words are one promise: kept. The model sees the open promises and decides about other wordings; the comparison of words only stops an exact repeat.
- Close the Loop (Rule 8), no fixed rhythm that brings an open promise back: right, the paper claimed the whole standard. It now claims only the first half. A reminder to the person stays out on purpose.
- No Unbounded Loops (Rule 55), a breaker for a model that stays away: kept. All calls to a model go through one shared breaker, which pauses them when the provider reports a limit or does not answer; the pauses here come on top of it.
- Judgment Within Floors, the fixed limits: kept. They decide when and how much is read at once, not what a promise is. No measurement stands behind the exact numbers of hours and messages.
- Never Silently Cut the Data a Decision Depends On, more than five hundred waiting messages: kept, and the paper now says that the model is not told. A message left out cannot turn a sentence that is read into a promise; it can hide a promise, or that one was kept.

### Second-pass review

**Reviewer:** Jobs and Projects (non-author) read four versions of the code and its tests, by reading, without running tests. The first reading asked for two changes: a call without an answer must not lose the messages, and a promise that a later message already keeps must not stand there as open. Both were built. The last two readings covered the promise with a time, which gets no second record, and one more sentence for the model: CODE PASS on the final head, if the invented conversations come out right again. It named one limit: when one sentence holds a promise with a time and a second promise, the second can still be missed. It is missed today as well. After that reading one made-up number in one test case was written in another way; the reader sees this line with the package.
