# Side-Effects Review — Group: a message and two pages say only what is known

**Version / slug:** `group-a-message-and-two-pages-say-only-what-is-known`

**Change class:** correction — corrects: observed: a report of 24 December 2026, confirmed on the current code, that a failed scheduled script is announced as a missing sign-in only because the script contains the word AUTH; on 25 December 2026 the page said "Only you can reach this agent." while a machine had not answered; on 25 December 2026, in a trial with made-up promises, the page said "Nothing is waiting on you." while a promise outside the filter waited — surface: the message about a scheduled script that failed several times and the first line of the page "Who can reach me" and the headline of the page Promises

1. **Harm, one per member:** (1) When a scheduled script fails several times in a row, the owner gets a message with the cause. The cause was guessed from words in the error text, and that text repeats the whole script. Nearly every built-in script contains the word AUTH, so the owner could read that an account needs to be signed in again, whatever had really failed. In the same way a script that ran out of time was never booked as a time-out. (2) The page "Who can reach me" is there to check who has a way to the agent. When a machine does not answer, its largest line still says "Only you can reach this agent.", and only the smaller line says that the list may be incomplete. The first line promises something nobody knows. Seen on 25 December 2026 on the shipped page with made-up answers; nobody has reported it. (3) With a priority filter on, the headline of the page Promises counted only what the filter shows. If a promise with normal priority waited for you and the filter was "High", the page said "Nothing is waiting on you." If no promise with high priority was left, its button was gone too, and nothing showed that a filter was on. Found by a trial on 25 December 2026; nobody has reported it.
2. **Smallest change:** (1) The cause is taken from facts: whether the timer ended the script, and whether its own output says that a sign-in is missing. Otherwise the message says only that the script could not start or finish. (2) When a machine did not answer, the number is called the least there can be: "At least 1 person", "At least 3 people". (3) What waits is counted before the filter. The headline names the filter and says how many others wait. A line under it says which open promises are shown.
3. **Left out:** (1) the messages about jobs that run in a session, when a message is sent and how often, and the full error in the history. (2) "Only you" and "3 people" when every machine answered, "Anyone" in every case, the second line, the notes, the warning about memory privacy, and access itself. (3) the filters and their buttons, the sections, the actions, the list of closed promises, and every word when no filter is on.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The cause comes from the timer and from the output of the script, not from the text of the script | group-a-message-and-two-pages-say-only-what-is-known.md | upgrades/side-effects/a-message-and-two-pages-say-only-what-is-known.eli16.md |
| A number is the least there can be until every machine has answered | group-a-message-and-two-pages-say-only-what-is-known.md | upgrades/side-effects/a-message-and-two-pages-say-only-what-is-known.eli16.md |
| The headline counts before the filter, names the filter and says how many others wait | group-a-message-and-two-pages-say-only-what-is-known.md | upgrades/side-effects/a-message-and-two-pages-say-only-what-is-known.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A sign-in problem that the output of the script does not name is announced as a failure without a cause. The small mark under the headline counts only what the filter shows; the headline says the rest.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** the message about a failed script names another cause than before in many cases; one new form of an existing sentence, "At least 1 person can reach this agent."; the headline of the page Promises and one line under it while a filter is on.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The cause of a failed script does not depend on the program that runs a session (claude-code, codex-cli or gemini-cli), because a script runs without one; the two pages do not depend on it either.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The cause of a failed script: without the repair 63 of 72 cases of the three test files pass and exactly the nine planned ones fail; four of them prove the fault, the other five test the new function, which does not exist without the repair. With it all 1252 cases of the 103 named files pass (980 unit, 106 integration, 166 end to end); 3 more are switched off in main itself.
- The page "Who can reach me": without the repair 8 of 11 cases of the test file pass and exactly the three planned ones fail; with it all 25 cases of the 3 named files pass (20 unit, 5 integration), none skipped.
- The page Promises: without the repair 27 of 34 cases of the test file pass and exactly the seven planned ones fail; with it all 209 cases of the 6 named files pass (183 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

Other words in the first line of two pages, and one more line on the page Promises while a filter is on. No new button.

## 6c. Delight the user

A first line says only what is known. The pictures show both pages with made-up data at 390 pixels width, and the page Promises at 1280 too.

Before: upgrades/side-effects/shots/reach-at-least/before-390.png
After: upgrades/side-effects/shots/reach-at-least/after-390.png
Before: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/before-390.png
After: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/after-390.png
Before: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/before-1280.png
After: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A failed script is tried again as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the cause of a failed script, one for the page "Who can reach me", two for the page Promises.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/reach-at-least/before-390.png shows "Only you can reach this agent." above the line that some machines did not answer, upgrades/side-effects/shots/reach-at-least/after-390.png shows "At least 1 person can reach this agent." there; upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/before-390.png and upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/before-1280.png show "Nothing is waiting on you." with the filter High, upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/after-390.png and upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/after-1280.png show "Nothing with high priority is waiting on you, but 1 other promise is."

## Member: The message about a failed script names a cause only if it is known

- **Harm:** when a scheduled script fails several times in a row, the owner gets a message with the cause. The cause was guessed from words in the error text, and that text repeats the whole script. Nearly every built-in script contains the word AUTH. So the owner could read that an account needs to be signed in again, whatever had really failed. In the same way a script that ran out of time was never booked as a time-out.
- **Smallest change:** the cause of a failed script is now taken from facts: whether the timer ended it, and whether its own output says that a sign-in is missing. Otherwise the message says only that it could not start or finish.
- **Left out on purpose:** the messages about jobs that run in a session, when a message is sent and how often, and the full error in the history.

### Summary of the change

A small pure function turns the error and the output of a failed script job into one of three fixed texts the existing notice understands; the time-out result uses the same fact. Tier 1, one file.

### Decision-point inventory

None added.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

A script that describes a missing sign-in in unusual words gets the general sentence.

### 3. Level-of-abstraction fit

Simplest sound route: the script runner is the only place that has the real error and the output apart from each other.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Script jobs run without a model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Three other changes of the day touch the same file in other places; they land one after the other.

### 6. External surfaces

The message about a failed script names another cause than before in many cases.

### 7. Multi-machine posture

Each machine names the cause of its own runs, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A cause is named only if it is known. Measured with a real script on 25 December 2026: a script ended by the timer reports that it was stopped and never contains the words the server looked for.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no message.

### Evidence pointers

tests/unit/job-failure-notice-script.test.ts, tests/unit/JobScheduler-script-job.test.ts and tests/unit/JobScheduler.test.ts. Measured with a real script on 25 December 2026: a script ended by the timer reports that it was stopped and never contains the words the server looked for.

### Seen before

- **Searched:** every place that makes or stores the error of a script job, and open changes in the same file.
- **Found:** the notice already knows a sentence for each of the three causes. Only the text it was given was wrong.
- **Differs:** jobs that run in a session hand over a short reason and not a script, so their way stays.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is a word in the output not a brittle sign?** It decides only which sentence the owner reads, never whether the job runs or a message is sent. Before, the word was looked for in the whole script; now only a few plain phrases count, and only in what the script itself wrote. If none is there, the message names no cause. A model for one sentence about a failed script would cost more than it is worth.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session. It sent the first version back and named the simpler way, then narrowed the function and wrote one of the test files itself. The independent reading is therefore the one before the package is accepted.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests of the project.

1. The first version still guessed from words, now in the output, and stored the whole output beside the alert. Both are gone.
2. A real script stopped by the timer was measured before: the error carries a flag for it and never the words that were looked for.
3. The word "unauthorized" alone is not taken as a missing sign-in, because the agent's own server answers scripts with it.
4. Jobs that run in a session keep every word of their messages.
5. The older test for a job stopped by the timer got its result from the printed words "operation timed out" and so held the fault in place. It is now two cases: printed words alone are a failure, and a script that is really stopped is a time-out. The second one ends only the process this test itself started, found by a mark of its own in the command.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-failure-notice-script.test.ts, tests/unit/JobScheduler-script-job.test.ts and tests/unit/JobScheduler.test.ts.

- **Harm removed.** When a scheduled script fails several times in a row, the owner gets a message with the cause. The cause was guessed from words in the error text, and that text repeats the whole script. Nearly every built-in script contains the word AUTH. So the owner could read that an account needs to be signed in again, whatever had really failed. In the same way a script that ran out of time was never booked as a time-out.
- **Smallest change.** The cause of a failed script is now taken from facts: whether the timer ended it, and whether its own output says that a sign-in is missing. Otherwise the message says only that it could not start or finish.
- **Left out on purpose.** The messages about jobs that run in a session, when a message is sent and how often, and the full error in the history.
- **Over-block and under-block.** None known.
- **Failure.** If nothing is known about the cause, the message says only that the job could not start or finish.
- **Does the server wait?** No. The same number of messages as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine names the cause of its own runs, as before.
- **External surfaces.** The message about a failed script names another cause than before in many cases.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that makes or stores the error of a script job, and open changes in the same file.
- **Found:** the notice already knows a sentence for each of the three causes. Only the text it was given was wrong.
- **Differs:** jobs that run in a session hand over a short reason and not a script, so their way stays.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is a word in the output not a brittle sign?** It decides only which sentence the owner reads, never whether the job runs or a message is sent. Before, the word was looked for in the whole script; now only a few plain phrases count, and only in what the script itself wrote. If none is there, the message names no cause. A model for one sentence about a failed script would cost more than it is worth.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Script jobs run without a model.

## Member: "Who can reach me" says at least when a machine is silent

- **Harm:** the page "Who can reach me" is there to check who has a way to the agent. When a machine does not answer, its largest line still says "Only you can reach this agent.", and only the smaller line says that the list may be incomplete. The first line promises something nobody knows. The same holds for "3 people". Reproduced on 25 December 2026 in Chrome on the shipped page with made-up answers; no person has reported it.
- **Smallest change:** when a machine did not answer, the number is called the least there can be: "At least 1 person", "At least 3 people".
- **Left out on purpose:** "Only you" and "3 people" when every machine answered, "Anyone" in every case, the second line, the notes, the warning about memory privacy, and everything about access itself.

### Summary of the change

In reachHeadline of dashboard/console/reach-model.js a number is worded as "At least …" when the pool read is not complete. "Anyone" and complete reads keep their words. Tier 1.

### Decision-point inventory

None. Who may reach the agent is decided elsewhere and does not change.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The page does not say which people the silent machine might know; nobody can know that until it answers. The machine is named in the note under the list, as it was.

### 3. Level-of-abstraction fit

Simplest sound route: the model of the page, where the sentence is made.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page counts people and their ways in, whichever framework runs.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The warning about memory privacy still appears only when more than one person is known, as it did.

### 6. External surfaces

One new form of an existing sentence: "At least 1 person can reach this agent." No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** The page leads with its answer; there is nothing to press.
2. **Zero raw internals as primary content?** Yes. One plain sentence.
3. **Destructive actions de-emphasized?** There are none.
4. **Plain language and phone width?** The new line takes two lines at phone width, like the old one.

### 6c. Delight the user (Delight the User standard)

The largest line can be trusted now. The pictures show the shipped page code with made-up answers at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

One person known and one machine silent.

Before: upgrades/side-effects/shots/reach-at-least/before-390.png

![Before](shots/reach-at-least/before-390.png)

After: upgrades/side-effects/shots/reach-at-least/after-390.png

![After](shots/reach-at-least/after-390.png)

### 7. Multi-machine posture

No new state. This is about several machines: when one does not answer, the number of the others is now called a least number.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The first line claims no more than the machines that answered can know. In Chrome on 25 December 2026, on the shipped page with made-up answers and one silent machine, the first line said "Only you" for one known person and "3 people" for three. With the change it says "At least 1 person" and "At least 3 people". With every answer, and for "Anyone", the line is the same before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-reach.test.ts. In Chrome on 25 December 2026, on the shipped page with made-up answers and one silent machine, the first line said "Only you" for one known person and "3 people" for three. With the change it says "At least 1 person" and "At least 3 people". With every answer, and for "Anyone", the line is the same before and after.

### Seen before

- **Searched:** the page, its model, its tests, the server that counts, open changes and changes not yet landed in the same file.
- **Found:** the page already says that a partial list may be incomplete. Only its first line did not follow.
- **Differs:** the server never counts fewer than one person, the owner, so there is no case of zero to word.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up answers. This change is not called done by this record. It gets one look at the real page after it is installed. With every machine answering, that look shows the old words; the new ones can be seen there only while a machine is silent, and no machine is made silent for it.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened both pictures.

**Verdict:** pass on the code and the pictures, by reading. "At least" stands only while the reading of the machines is incomplete; "Anyone" and complete readings keep their words; the colour and who has access are untouched.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/reach-at-least/before-390.png and upgrades/side-effects/shots/reach-at-least/after-390.png. Before, "Only you can reach this agent." stands above "Some machines did not answer"; after, "At least 1 person can reach this agent."

Tier 1. Runtime file: dashboard/console/reach-model.js. Test file: tests/unit/console-reach.test.ts.

- **Harm removed.** The page "Who can reach me" is there to check who has a way to the agent. When a machine does not answer, its largest line still says "Only you can reach this agent.", and only the smaller line says that the list may be incomplete. The first line promises something nobody knows. The same holds for "3 people". Reproduced on 25 December 2026 in Chrome on the shipped page with made-up answers; no person has reported it.
- **Smallest change.** When a machine did not answer, the number is called the least there can be: "At least 1 person", "At least 3 people".
- **Left out on purpose.** "Only you" and "3 people" when every machine answered, "Anyone" in every case, the second line, the notes, the warning about memory privacy, and everything about access itself.
- **Over-block and under-block.** None. The page shows a sentence and decides nothing.
- **Failure.** If the whole reading fails, the page says that it can’t tell, as it did.
- **Does the server wait?** None. The page asks and waits as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. This is about several machines: when one does not answer, the number of the others is now called a least number.
- **External surfaces.** One new form of an existing sentence: "At least 1 person can reach this agent." No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, the server that counts, open changes and changes not yet landed in the same file.
- **Found:** the page already says that a partial list may be incomplete. Only its first line did not follow.
- **Differs:** the server never counts fewer than one person, the owner, so there is no case of zero to word.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up answers. This change is not called done by this record. It gets one look at the real page after it is installed. With every machine answering, that look shows the old words; the new ones can be seen there only while a machine is silent, and no machine is made silent for it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page counts people and their ways in, whichever framework runs.

## Member: A priority filter does not hide what waits

- **Harm:** with a priority filter on, the headline counted only what the filter shows. If a promise with normal priority waited for you and the filter was "High", the page said "Nothing is waiting on you." If no promise with high priority was left, its button was gone too, and nothing showed that a filter was on. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change:** what waits is counted before the filter. The headline names the filter and says how many others wait. A line under it says which open promises are shown.
- **Left out on purpose:** the filters and their buttons, the sections, the actions, the list of closed promises, and every word when no filter is on.

### Summary of the change

buildPromisesPage in promises-model.js counts what waits before the filter and makes the headline, the line under it and the colour from both counts. Tier 1, the lightest of the review levels: words on one page, undone by a revert.

### Decision-point inventory

None. The page tells; it decides nothing about a promise.

### 1. Over-block

None. Nothing is hidden or refused.

### 2. Under-block

The small mark under the headline counts only what the filter shows.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that sorts the promises and makes the headline.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The home page has its own count and does not change. The link from the small mark leads to the filtered list, as before.

### 6. External surfaces

The headline and the line under it on the page Promises in the dashboard. No route, request format or stored data changes.

### 6b. Operator-surface quality

No control is moved or added. The buttons of the filter stay the way to see the others. No raw values or ids are added. At 390 pixels the longer headline takes three lines and nothing runs off the side.

### 6c. Delight the user

The large sentence is true whatever is filtered.

1. Clear visual hierarchy: the headline says what waits, the line under it says what is shown.
2. One obvious next action: the button "All".
3. Calm spacing and type: the existing headline and the line under it.
4. No internal ids or raw formatting: plain words and one number.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page of both versions with made-up promises, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Filter "High", one normal promise waits: before, the page says that nothing waits; after, it says that one other does.

Phone

- Before: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/before-390.png

![Before: Phone](shots/the-filter-does-not-hide-what-waits/before-390.png)

- After: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/after-390.png

![After: Phone](shots/the-filter-does-not-hide-what-waits/after-390.png)

Computer

- Before: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/before-1280.png

![Before: Computer](shots/the-filter-does-not-hide-what-waits/before-1280.png)

- After: upgrades/side-effects/shots/the-filter-does-not-hide-what-waits/after-1280.png

![After: Computer](shots/the-filter-does-not-hide-what-waits/after-1280.png)

### 7. Multi-machine posture

No state. The filter is part of the address of the page, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A filter changes what is listed, not whether something waits for you. The shipped page of both versions in Chrome on 25 December 2026, made-up promises. Filter "High", one normal promise waiting: before "Nothing is waiting on you."; after "Nothing with high priority is waiting on you, but 1 other promise is." One high and one normal waiting: before "1 promise is waiting on you."; after "1 promise with high priority is waiting on you, and 1 other." Without a filter both versions say the same.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-promises.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up promises. Filter "High", one normal promise waiting: before "Nothing is waiting on you."; after "Nothing with high priority is waiting on you, but 1 other promise is." One high and one normal waiting: before "1 promise is waiting on you."; after "1 promise with high priority is waiting on you, and 1 other." Without a filter both versions say the same.

### Seen before

- **Searched:** the page, the code that sorts the promises, the home page, the tests, open pull requests and waiting changes.
- **Found:** the headline was made from the count after the filter.
- **Differs:** it asks the same question as the list, "does this wait for the person", only earlier. No new control.

### Constitution check

One completed run, 112 standards, two possible points, both answered here; the code stays.

- **Does a sentence belong at the top of the page?** The headline is not new; every page of this dashboard begins with one. This change makes it true when a filter is on, and it adds one short line that names the filter. The line is needed: without it the page does not show that a filter is on when no promise of that priority is left. Without a filter the line is not there.
- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up promises. The page as installed was not part of that. A look at the page with a filter on on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of f08ddde5 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Waiting promises are counted before the filter by the same question as the list itself, so the two cannot disagree.
2. The colour follows the whole count. Without a filter every word is as before.
3. The line under the headline speaks of open promises, because closed ones are not filtered. Project Momentum found this; the first version was withdrawn.
4. The small mark under the headline counts only what the filter shows. It is no fault: the headline says the rest.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png. All four were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/promises-model.js. Test file: tests/unit/console-promises.test.ts.

- **Harm removed.** With a priority filter on, the headline counted only what the filter shows. If a promise with normal priority waited for you and the filter was "High", the page said "Nothing is waiting on you." If no promise with high priority was left, its button was gone too, and nothing showed that a filter was on. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change.** What waits is counted before the filter. The headline names the filter and says how many others wait. A line under it says which open promises are shown.
- **Left out on purpose.** The filters and their buttons, the sections, the actions, the list of closed promises, and every word when no filter is on.
- **Over-block and under-block.** Over-block: none, nothing is hidden or refused. Under-block: the small mark under the headline counts only what the filter shows; the headline says the rest.
- **Failure.** If the promises cannot be read, the page says so, as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The filter is part of the address of the page, as before.
- **External surfaces.** The headline and the line under it on the page Promises in the dashboard. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, the code that sorts the promises, the home page, the tests, open pull requests and waiting changes.
- **Found:** the headline was made from the count after the filter.
- **Differs:** it asks the same question as the list, "does this wait for the person", only earlier. No new control.

### Constitution check

One completed run, 112 standards, two possible points, both answered here; the code stays.

- **Does a sentence belong at the top of the page?** The headline is not new; every page of this dashboard begins with one. This change makes it true when a filter is on, and it adds one short line that names the filter. The line is needed: without it the page does not show that a filter is on when no promise of that priority is left. Without a filter the line is not there.
- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up promises. The page as installed was not part of that. A look at the page with a filter on on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.
