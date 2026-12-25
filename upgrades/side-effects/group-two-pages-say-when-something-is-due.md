# Side-Effects Review — Group: two pages say when something is due

**Version / slug:** `group-two-pages-say-when-something-is-due`

**Change class:** correction — corrects: observed: on 25 December 2026, some closed promises on the promises page still said "due in" or "waiting on", so finished work looked open; on 25 December 2026, several enabled jobs on one installation ran at a fixed minute that the schedule page left out, so "25 * * * *" read "Every hour" — surface: the list of closed promises on the promises page and its details and the list, the details and the hint beside the schedule field on the Schedule page

1. **Harm, one per member:** (1) On the promises page, closed promises spoke as if they were open. On one installation a small part of them said "due in" or "waiting on"; in the details nearly all ended with a next step that will never come. (2) The Schedule page left out the minute of jobs that run every hour or every few hours. On 25 December 2026 this was so for several enabled jobs on one installation. A person could not tell when in the hour to expect the job.
2. **Smallest change:** (1) One rule for closed promises in the file that words this page: they say how they ended (Done, Dropped or Expired) and claim no upcoming date, wait, update or next step. (2) The words for these two forms name the minute when it is not zero: "Every hour at :25", "Every 6 hours at :15".
3. **Left out:** (1) open and missed promises, the history, the button that reopens a promise, and the due date in the details, which stays as a recorded fact. (2) jobs that run on the hour, every other form of schedule, and the phone app, which has its own copy of these words with the same gap.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Open and missed promises, and the stored record, stay as they are | group-two-pages-say-when-something-is-due.md | upgrades/side-effects/two-pages-say-when-something-is-due.eli16.md |
| Only the words change; no job runs at another time | group-two-pages-say-when-something-is-due.md | upgrades/side-effects/two-pages-say-when-something-is-due.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The link "Reply in the conversation" that the details of a few closed promises still offer is in another file and is not changed. The phone app still leaves the minute out; that is recorded separately.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** the words of closed promises on the promises page; none.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Both changes are words on dashboard pages and do not depend on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The closed promises: without the repair 22 of 26 cases of the test file pass and exactly the four planned ones fail; with it all 86 cases of the 5 named files pass (60 unit, 5 integration, 21 end to end), none skipped.
- The minute of a job: without the repair 36 of 38 cases of the test file pass and exactly the two planned ones fail; with it all 69 cases of the 4 named files pass (43 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

Other words in two lists and their details. No new button.

## 6c. Delight the user

A closed promise says how it ended, and an hourly job names its minute. The pictures show both pages with made-up entries at 390 by 844 pixels.

Before: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/before-390.png
After: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/after-390.png

Before: upgrades/side-effects/shots/the-schedule-page-names-the-minute/before-390.png
After: upgrades/side-effects/shots/the-schedule-page-names-the-minute/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Two pages use other words.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: two with one cause for the closed promises, one for the minute of a job.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither change):** upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/before-390.png shows closed promises that still speak of a date or a wait, upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/after-390.png shows how each of them ended; upgrades/side-effects/shots/the-schedule-page-names-the-minute/before-390.png says only "Every hour", upgrades/side-effects/shots/the-schedule-page-names-the-minute/after-390.png names the minute.

## Member: A closed promise no longer looks due

- **Harm:** on the promises page, closed promises speak as if they were open. Counted on 25 December 2026 on one installation: a small part of the promises closed in the last seven days said "due in ..." or "waiting on ...". In the details, some announced a next update or said that one was expected, and nearly all ended with "The next step is mine".
- **Smallest change:** one rule for closed promises in the file that words this page: they say how they ended (Done, Dropped or Expired) and claim no upcoming date, wait, update or next step.
- **Left out on purpose:** open and missed promises, the history, the button that reopens a promise, and the due date in the details, which stays as a recorded fact. The link "Reply in the conversation" that the details of a few closed promises still offer is in another file and is not changed.

### Summary of the change

promises-model.js gets one table, CLOSED_WORDS, for delivered, withdrawn and expired. toRow puts the word first and skips the due date and the wait. storyOf skips the lines "Waiting on", "Next update" and "Update expected". nextStepOf answers "This promise is closed. No action is needed from you." Tier 1.

### Decision-point inventory

None. The page only words what the record says.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None known. The link "Reply in the conversation" on closed promises that waited on the owner stays; it claims nothing.

### 3. Level-of-abstraction fit

Simplest sound route: the model file of the page, because list and details both take their words from it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The sections, their order and their counts come from other lines and stay the same. The reopen button depends on the status, not on these words.

### 6. External surfaces

The Promises page of the dashboard: the second line of closed promises, and the details that open with a tap. No route, request or stored data changes.

### 6b. Operator-surface quality

No control is added or moved. The primary action of the page stays the same. No raw values or ids are shown, and nothing destructive is offered. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Finished work reads as finished: one word under each closed promise tells how it ended.

1. Clear visual hierarchy: the title stays first, the outcome is the calm second line.
2. One obvious next action: none is needed, and the details say so.
3. Calm spacing and type: unchanged; every closed row now has the same height.
4. No internal ids or raw formatting: the stored status words are never shown.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page code of both versions with made-up promises, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. Real data were used for counting only (see the evidence), because a picture of them would show private texts.

List, phone

- Before: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/before-390.png

![Before: List, phone](shots/a-closed-promise-no-longer-looks-due/before-390.png)

- After: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/after-390.png

![After: List, phone](shots/a-closed-promise-no-longer-looks-due/after-390.png)

List, computer

- Before: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/before-1280.png

![Before: List, computer](shots/a-closed-promise-no-longer-looks-due/before-1280.png)

- After: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/after-1280.png

![After: List, computer](shots/a-closed-promise-no-longer-looks-due/after-1280.png)

Details, phone

- Before: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/before-details-390.png

![Before: Details, phone](shots/a-closed-promise-no-longer-looks-due/before-details-390.png)

- After: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/after-details-390.png

![After: Details, phone](shots/a-closed-promise-no-longer-looks-due/after-details-390.png)

Details, computer

- Before: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/before-details-1280.png

![Before: Details, computer](shots/a-closed-promise-no-longer-looks-due/before-details-1280.png)

- After: upgrades/side-effects/shots/a-closed-promise-no-longer-looks-due/after-details-1280.png

![After: Details, computer](shots/a-closed-promise-no-longer-looks-due/after-details-1280.png)

### 7. Multi-machine posture

No state. A promise from another machine is worded by the same rule.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A finished promise reads as finished, in the list and in the details. Counted on 25 December 2026 with the page code before and after the change on the same list: both texts were there before, and none was left after. The real page, run in Chrome with the old and the new code against a running server, read only, showed the same with all closed promises unfolded.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened, sent or repeated by itself.

### Evidence pointers

tests/unit/console-promises.test.ts. Counted on 25 December 2026 with the page code before and after the change on the same list: both texts were there before, and none was left after. The real page, run in Chrome with the old and the new code against a running server, read only, showed the same with all closed promises unfolded.

### Seen before

- **Searched:** the wording of this page, its tests, open pull requests, waiting changes and the history of the file.
- **Found:** the details already had the words Done, Dropped and Expired; the list did not use them. No open work on it.
- **Differs:** list and details now take these words, and the rule, from one table.

### Constitution check

One completed run, 112 standards, two possible points with one cause: the proof used made-up data only. The point was right and was answered with a new measurement; the code stays.

- **Is the fix proven on the real surface, and was the original failure reproduced there?** The original failure was reproduced on the real page: Chrome ran the page code from before and after the change against a running server with its real data, read only. Some closed promises said "due in" or "waiting on" before; none did after, and each one said how it ended. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 865d4497 on 25 December 2026. Claude Builder One wrote the code, the tests and this record. Increasing Throughput read the same head before and found that it holds.

**Verdict:** PASS on the code

1. One change. Only delivered, withdrawn and expired promises get the closed words.
2. A violated promise keeps its row, because the missed and the review rule never apply to a closed one.
3. Without the change exactly the four planned cases fail, each by its own assertion.
4. The due date stays in the details as a recorded fact.

**Pictures reviewed (Ladder Operations):** at 390 pixels, before-390.png: closed promises say "due in 9 h" and "waiting on your answer"; after-390.png: they say Done, Dropped and Expired. before-details-390.png and after-details-390.png: the details now say "This promise is closed. No action is needed from you." and offer no wait. At 1280 pixels, before-1280.png and after-1280.png: "due in 9 h", "due in 3 d", "waiting on your answer" and an empty line become Done, Dropped, Done and Expired; before-details-1280.png and after-details-1280.png: "Next update" is gone and the details say "This promise is closed." All eight were opened by the reviewer. Verdict: good.

Tier 1. Runtime file: dashboard/console/promises-model.js. Test file: tests/unit/console-promises.test.ts.

- **Harm removed.** On the promises page, closed promises speak as if they were open. Counted on 25 December 2026 on one installation: a small part of the promises closed in the last seven days said "due in ..." or "waiting on ...". In the details, some announced a next update or said that one was expected, and nearly all ended with "The next step is mine".
- **Smallest change.** One rule for closed promises in the file that words this page: they say how they ended (Done, Dropped or Expired) and claim no upcoming date, wait, update or next step.
- **Left out on purpose.** Open and missed promises, the history, the button that reopens a promise, and the due date in the details, which stays as a recorded fact. The link "Reply in the conversation" that the details of a few closed promises still offer is in another file and is not changed.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: none known.
- **Failure.** No new way to fail. A promise with a status the page does not know is worded as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. A promise from another machine is worded by the same rule.
- **External surfaces.** The Promises page of the dashboard: the second line of closed promises, and the details that open with a tap. No route, request or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the wording of this page, its tests, open pull requests, waiting changes and the history of the file.
- **Found:** the details already had the words Done, Dropped and Expired; the list did not use them. No open work on it.
- **Differs:** list and details now take these words, and the rule, from one table.

### Constitution check

One completed run, 112 standards, two possible points with one cause: the proof used made-up data only. The point was right and was answered with a new measurement; the code stays.

- **Is the fix proven on the real surface, and was the original failure reproduced there?** The original failure was reproduced on the real page: Chrome ran the page code from before and after the change against a running server with its real data, read only. Some closed promises said "due in" or "waiting on" before; none did after, and each one said how it ended. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The Schedule page names the minute of an hourly job

- **Harm:** the schedule page leaves out the minute of jobs that run every hour or every few hours. On one installation, on 25 December 2026, this was so for several enabled jobs. "25 * * * *" read "Every hour" and "15 */6 * * *" read "Every 6 hours", so a person cannot tell when in the hour to expect the job.
- **Smallest change:** the words for these two forms name the minute when it is not zero: "Every hour at :25", "Every 6 hours at :15".
- **Left out on purpose:** jobs that run on the hour, and every other form of schedule, read as before. The phone app has its own copy of these words in the server, with the same gap; it is known, recorded separately and not part of this change.

### Summary of the change

scheduleWords in schedule-model.js adds " at :MM" to its two hourly forms when the minute is not zero. Tier 1.

### Decision-point inventory

None. The page only words the schedule.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None known on this page.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that words every schedule on this page.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The details put these words into a sentence and make the first letter small; "Runs every hour at :25." reads well. The words are a little longer: at 390 pixels the end of the second line ("last ran 7 min ago") can be cut off for some jobs. The details show it in full, and a failing or late job has its own wording and is not affected.

### 6. External surfaces

The Schedule page of the dashboard: the second line of a job, the first sentence of its details, and the hint beside the schedule field. No route, request or stored data changes.

### 6b. Operator-surface quality

No control is added or moved. The primary action of the page stays the same. No raw values or ids are shown, and nothing destructive is offered. At 390 pixels nothing runs off the side; the end of a long second line is cut with dots, as before.

### 6c. Delight the user

One look at a job now tells when in the hour it runs.

1. Clear visual hierarchy: unchanged; the minute stands in the calm second line, where the schedule already was.
2. One obvious next action: unchanged.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: the code of the schedule stays out of the list.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page code of both versions with made-up jobs, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. Real data were used for counting only (see the evidence), because a picture of them would show private texts. At 390 pixels the end of one second line is cut off after the change; the details show it in full.

List, phone

- Before: upgrades/side-effects/shots/the-schedule-page-names-the-minute/before-390.png

![Before: List, phone](shots/the-schedule-page-names-the-minute/before-390.png)

- After: upgrades/side-effects/shots/the-schedule-page-names-the-minute/after-390.png

![After: List, phone](shots/the-schedule-page-names-the-minute/after-390.png)

List, computer

- Before: upgrades/side-effects/shots/the-schedule-page-names-the-minute/before-1280.png

![Before: List, computer](shots/the-schedule-page-names-the-minute/before-1280.png)

- After: upgrades/side-effects/shots/the-schedule-page-names-the-minute/after-1280.png

![After: List, computer](shots/the-schedule-page-names-the-minute/after-1280.png)

Details, phone

- Before: upgrades/side-effects/shots/the-schedule-page-names-the-minute/before-details-390.png

![Before: Details, phone](shots/the-schedule-page-names-the-minute/before-details-390.png)

- After: upgrades/side-effects/shots/the-schedule-page-names-the-minute/after-details-390.png

![After: Details, phone](shots/the-schedule-page-names-the-minute/after-details-390.png)

Details, computer

- Before: upgrades/side-effects/shots/the-schedule-page-names-the-minute/before-details-1280.png

![Before: Details, computer](shots/the-schedule-page-names-the-minute/before-details-1280.png)

- After: upgrades/side-effects/shots/the-schedule-page-names-the-minute/after-details-1280.png

![After: Details, computer](shots/the-schedule-page-names-the-minute/after-details-1280.png)

### 7. Multi-machine posture

No state. Jobs of every machine are worded by the same function.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The page says when in the hour a job runs. Counted on 25 December 2026 with the page code before and after the change on the same list of jobs: minute left out before, for no enabled job after. The real page, run in Chrome with the old and the new code against a running server, read only, showed no job with its minute before and jobs with their minute after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened, sent or repeated by itself.

### Evidence pointers

tests/unit/console-schedule.test.ts. Counted on 25 December 2026 with the page code before and after the change on the same list of jobs: minute left out before, for no enabled job after. The real page, run in Chrome with the old and the new code against a running server, read only, showed no job with its minute before and jobs with their minute after.

### Seen before

- **Searched:** the words of this page, their callers and tests, open pull requests, waiting changes and the history of the file.
- **Found:** daily, weekly, monthly and yearly schedules already name the minute; only the two hourly forms do not. No open work on it.
- **Differs:** the two hourly forms now do the same.

### Constitution check

One completed run, 112 standards, one possible point: the proof used made-up jobs only. The point was right and was answered with a new measurement; the code stays.

- **Is the fix proven on the real surface?** The original failure was reproduced on the real page: Chrome ran the page code from before and after the change against a running server with its real data, read only. No job showed a minute in its hourly words before; jobs at a fixed minute did after. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 9f542804 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. One change. Minute 0 and every other form keep their words.
2. The second line that is cut off at 390 pixels stays: the full words are one tap away, and failing or late jobs have their own wording.

**Pictures reviewed (Ladder Operations):** at 390 pixels, before-390.png and after-390.png: "Every hour" becomes "Every hour at :25"; before-details-390.png and after-details-390.png: the details read "Runs every hour at :25". At 1280 pixels, before-1280.png and after-1280.png: "Every hour at :25" and "Every 6 hours at :15", nothing is cut there; before-details-1280.png and after-details-1280.png: the same sentence in the details. All eight were opened by the reviewer. Verdict: good.

Tier 1. Runtime file: dashboard/console/schedule-model.js. Test file: tests/unit/console-schedule.test.ts.

- **Harm removed.** The schedule page leaves out the minute of jobs that run every hour or every few hours. On one installation, on 25 December 2026, this was so for several enabled jobs. "25 * * * *" read "Every hour" and "15 */6 * * *" read "Every 6 hours", so a person cannot tell when in the hour to expect the job.
- **Smallest change.** The words for these two forms name the minute when it is not zero: "Every hour at :25", "Every 6 hours at :15".
- **Left out on purpose.** Jobs that run on the hour, and every other form of schedule, read as before. The phone app has its own copy of these words in the server, with the same gap; it is known, recorded separately and not part of this change.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: codes the page does not translate are shown as they are, as before.
- **Failure.** No new way to fail. A code the page does not know is shown as it is.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Jobs of every machine are worded by the same function.
- **External surfaces.** The Schedule page of the dashboard: the second line of a job, the first sentence of its details, and the hint beside the schedule field. No route, request or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the words of this page, their callers and tests, open pull requests, waiting changes and the history of the file.
- **Found:** daily, weekly, monthly and yearly schedules already name the minute; only the two hourly forms do not. No open work on it.
- **Differs:** the two hourly forms now do the same.

### Constitution check

One completed run, 112 standards, one possible point: the proof used made-up jobs only. The point was right and was answered with a new measurement; the code stays.

- **Is the fix proven on the real surface?** The original failure was reproduced on the real page: Chrome ran the page code from before and after the change against a running server with its real data, read only. No job showed a minute in its hourly words before; jobs at a fixed minute did after. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
