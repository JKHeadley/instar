# Side-Effects Review — Group: a project number is called worse only after days, and missing numbers are asked for

**Version / slug:** `group-project-numbers-start-and-are-asked-for`

**Change class:** capability — ladder: not applicable: both follow the existing switch of the project metrics and add none of their own

1. **Harm, one per member:** (1) The page of a project called a number "Getting worse" on the second day it was read, because one day was a little worse than the day before. It also took the first reading as the start, although an older record showed that the number began much further away. (2) Every project is meant to have one to three measured results. A project that nobody gave numbers simply showed an empty page. It could run for weeks before somebody noticed that nothing is measured.
2. **Smallest change:** (1) A number needs three days with readings before it can be called worse, and seven before it can be called turned back. A project may name the first seven or fourteen full days of an older record as the start. LIVE: on with the installation. (2) The round that already runs every minute asks such a project once, and once more a day later, at most one project in ten minutes. LIVE: on with the installation, wherever the metrics of projects are switched on; the machine that leads asks.
3. **Left out:** (1) What is measured and how often, goals, dates, milestones and the stored readings stay as they are. (2) What a project measures, the metrics page itself, and any message to a person. No session is started for it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project number is called worse only after several days | group-project-numbers-start-and-are-asked-for.md | upgrades/side-effects/project-numbers-start-and-are-asked-for.eli16.md |
| A project without numbers is asked for them | group-project-numbers-start-and-are-asked-for.md | upgrades/side-effects/project-numbers-start-and-are-asked-for.eli16.md |

In `src/data/awareness/project-metrics.md` S2417 explains the start of a number and S2427 the question to a project; both parts of the text stand beside each other. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both concern the measured results of a project and one text about them, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** A project that is asked for its numbers gets them judged by the new rule from their first day.
- **Which setting removes it?** For the project numbers a revert does. For the question a revert does; without the metrics of projects nobody is asked.

## Side-effects questions

1. **Over-block:** A start needs seven or fourteen full days and a source, not one lucky day somebody picked. If the machine that measures a project does not answer right after a start, the project is asked although it has numbers; the text says that there is nothing to do then.
2. **Under-block:** A number that is read once a week is never called turned back; it still turns red when it is worse than its start. After the second time the project is not asked again; its page and the overview of all projects keep saying that nothing is measured.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may open the page or write the list of a project is decided as before. The server writes to a session of its own agent, as the Work Board already does. See docs/signal-vs-authority.md.
5. **Interactions:** A project that is asked for its numbers gets them judged by the new rule from their first day. The machine that measures gives the colour and the start, and the others show its answer. It uses the same way to a session as the Work Board. Only the machine that leads asks.
6. **External surfaces:** The colour and the state of a number on the metrics pages, and one sentence behind the tap "How this is measured"; No page changes; the session that works on a project is asked.
7. **Multi-machine posture:** The machine that measures gives the colour and the start; an answer from a computer without this change names no day. Only the machine that leads asks, and the session may run on another machine; if the lead changes, two more questions are possible.
8. **Rollback cost:** revert the commit, or one member's files. A revert brings the old colours back; a list that names a start is still accepted and the field is ignored. A revert ends the questions; the small record of who was asked stays and does nothing.

## Framework generality

The page shows measured numbers, whichever program works on the project. The question goes to the running session of a project, whichever program works in it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The start of a project number: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 38 of 42 cases of the two test files pass and exactly four fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52635169821) on 29 December 2026: all 241 cases of the 12 named files pass (209 unit, 2 integration, 30 end to end), none skipped.
- The question about missing numbers: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 48 of 55 cases of the two test files pass and exactly seven fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52625152702) and the Mac mini and the MacBook Pro on 29 December 2026, taken over three runs: all 1442 cases of the 94 named files pass (1166 unit, 99 integration, 177 end to end), none skipped.

## 6b. Operator-surface quality

The metrics pages of projects. No page for the question about numbers.

## 6c. Delight the user

A project page turns red only for a reason, and no project stays without numbers unnoticed.

The pictures come from a real browser with invented content.

The metrics page of a project, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/project-metrics-start-days/before-390.png
- After: upgrades/side-effects/shots/project-metrics-start-days/after-390.png
- Before: upgrades/side-effects/shots/project-metrics-start-days/before-1280.png
- After: upgrades/side-effects/shots/project-metrics-start-days/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The project numbers add no loop or timer. The question uses the round that already runs every minute and ends after two times for each project.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The page took the first reading as the start and one day as a trend. The page said openly that nothing is measured, but nothing asked for the numbers.

## Constitution check

Checked for each change by 29 December 2026 (one check for the start of a project number; one check for the question about missing numbers), every run completed; every point is answered in the member's record: One completed check for the start of a project number against 113 standards with six points, all answered in its record, One completed check for the question about missing numbers against 113 standards with nine points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/project-metrics-start-days/before-390.png, upgrades/side-effects/shots/project-metrics-start-days/after-390.png, upgrades/side-effects/shots/project-metrics-start-days/before-1280.png, upgrades/side-effects/shots/project-metrics-start-days/after-1280.png. Before, the text behind "How this is measured" says "started at 12%" and "started at 50%" without a day. Now it says "started at 12% in the days from Dec 11 to Dec 17" and "started at 50% on Dec 28". Everything else on the page stands as before, at both widths.

## Member: A project number is called worse only after several days

- **Harm:** The page of a project called a number "Getting worse" on the second day it was read, because one day was a little worse than the day before. It also took the first reading as the start, although an older record showed that the number began much further away. The owner saw red where the project was doing better.
- **Smallest change:** two small rules in the one function that gives a number its colour, one optional field in the list of numbers, and a day in one sentence of the page.
- **Left out on purpose:** what is measured and how often, goals, dates, levels to hold, days in a row, milestones, and the stored readings. Nothing is moved or rewritten.

### Summary of the change

judgeMetric in ProjectMetrics.ts takes startFrom as the start when a list names it, and says too-early under three days with readings and for a way back under seven. checkDefinitions refuses an incomplete start. project-metrics-model.js gets startText, which project-metrics.js uses in the details. The guide for agents explains the field.

### Decision-point inventory

When a number may be called worse, and which value is its start. Both are fixed rules in one function.

### 1. Over-block

A list with a start of any other number of days, without a source or with a broken day is refused in plain words, as every other mistake in a list is today.

### 2. Under-block

A number that really gets worse is called so one day later than before, and one that turns back after getting better up to four days later. Until then it is amber and says "Too early to say", never green. Whether the named record is the same count is not checked by the program.

### 3. Level-of-abstraction fit

Simplest sound route: one function gives the colour for every page, so the rule is changed there and not on the page.

### Framework generality

No framework difference. The page shows measured numbers, whichever program works on the project.

### 4. Signal and authority

No new authority. Who may open the page or write the list of a project is decided as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. The colour follows from counted days and fixed limits.

### 5. Interactions

The number of days needed for a trend stays three. A goal that is reached stays green from the first day. A new start does not change the fingerprint of a milestone check, so no milestone is lost.

### 6. External surfaces

The colour and the state of a number on the metrics pages, and one sentence behind the existing tap "How this is measured".

### 6b. Operator-surface quality

The colours of the page of one project change on fewer days. Behind the existing tap "How this is measured" the start of a number also says its day, or the days it was taken from. No line is added to the first screen.

### 6c. Delight the user

A person no longer sees a red page because one day was worse than the day before.

1. Clear visual hierarchy: nothing moves. The state still leads and the picture still follows.
2. One obvious next action: there is nothing to do; the detail stands behind the existing tap.
3. Calm spacing and type: the day of the start stands inside a sentence that was there before.
4. No internal ids or raw formatting: days are written as days, and the place of the record is not shown.
5. On a phone the sentence wraps like the other text.

The pictures show an invented project.

One project page, "How this is measured" opened. Phone

- Before: upgrades/side-effects/shots/project-metrics-start-days/before-390.png

![Before: One project page, details opened. Phone](shots/project-metrics-start-days/before-390.png)

- After: upgrades/side-effects/shots/project-metrics-start-days/after-390.png

![After: One project page, details opened. Phone](shots/project-metrics-start-days/after-390.png)

One project page, "How this is measured" opened. Computer

- Before: upgrades/side-effects/shots/project-metrics-start-days/before-1280.png

![Before: One project page, details opened. Computer](shots/project-metrics-start-days/before-1280.png)

- After: upgrades/side-effects/shots/project-metrics-start-days/after-1280.png

![After: One project page, details opened. Computer](shots/project-metrics-start-days/after-1280.png)

### 7. Multi-machine posture

The machine that measures gives the colour and the start, the others show its answer. An answer from a computer without this change names no day for the start, and the page shows the sentence as before.

### 8. Rollback cost

Revert the commit. The old colours come back. A list that already names a start is still accepted, and the field is then ignored.

### Conclusion

A red number now rests on several days, and its start can be the real one. To be looked at after the installation: the project that keeps these pages enters the older starts and compares the colours of its pages before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each number leaves "Too early to say" by itself when enough days have been read.

### Evidence pointers

tests/unit/ProjectMetrics.test.ts, tests/unit/project-metrics-model.test.ts. To be looked at after the installation: the project that keeps these pages enters the older starts and compares the colours of its pages before and after.

### Seen before

- **Searched:** the function that judges a number, the check of a list of numbers, the service that hands them to the page, the words of the page, and the check of a milestone.
- **Found:** the first stored reading was always taken as the start, and a change for the worse was called red from the second day.
- **Used again:** the existing count of days with readings, the existing words "Too early to say", and the existing check that refuses a wrong list.
- **Honest limit:** a number that stands still but is better than its old start still reads "Getting closer". That is so today as well.
- **Also a limit:** a number that is read once a week is never called "turned back". It still turns red when it is worse than its start.

### Constitution check

One completed run on the record on 29 December 2026 at 12:40 Pacific, 113 standards, 6 possible points, all answered here:

- **Three and seven days are fixed (Judgment Within Floors):** three days is the limit the page already uses before it speaks of a trend at all. Seven covers every day of the week once, so a quiet weekend does not read as a way back. They only decide when a hard word may be used. Until then the page says "Too early to say" and still shows the value. The weekly number is named as a limit; it turns red when it is worse than its start.
- **A start of seven or fourteen days only (Judgment Within Floors):** the readings of a number cover one week or two, and a start must be counted in the same way, or the two values cannot be compared. A start over thirty days would be a different count. A project that needs one can ask for it, and it is one number in the check.
- **The program does not check that the record counts the same (Quantitative Claims Must Bind a Subject):** right, and it is named as a limit. The place of the record is a required part of the list, so whoever doubts a start can open it. The session that writes the list answers for the comparison, as it already does for the program that reads the number.
- **"Getting closer" for a number that stands still (Verify the State, Not Its Symbol):** this is how the page works today, and it is named as a limit. This change neither adds nor widens it. The picture beside the word shows the still line.
- **The older starts are entered after the installation (No Deferrals):** the field does not exist before. The project that owns these pages enters them, and the look is in the list of looks with that project as its owner.
- **The real pages are looked at after the installation (Live-User-Channel Proof Before Done):** before the seal the real page code is shown at two sizes with an invented project, and the real function runs on invented readings. Nobody calls it done for a person before the look at the real pages.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. A number is judged against its start from the third day with a reading. Four readings on two days do not count as four days.
2. The first form showed "Getting closer" for a number that was going back in its first week. The reviewer tried this with invented numbers, and it was repaired: the page now says "Too early to say".
3. A start needs seven or fourteen full days and a source. Six wrong lists are refused.
4. A new start leaves the fingerprint of a milestone check unchanged, so no milestone is lost.
5. An answer without the new field shows the start as before.
6. The project that measures these numbers wrote the change and did not give this verdict. The test runs are listed apart.
7. After the pass only tests changed: older cases gave two days of readings and expected a red number. They now give three, as the new rule asks. The reviewer compared both versions; no source line differs.
8. One more case was added for the page of the change before this one: a missing number names its day on the page and its reason behind the tap. With those two places taken out, that case stops at the day; the missing reason was seen by building the page alone, not by a test. No source line differs.
9. All four pictures were **opened by the reviewer**. They show the opened details. Before, a number "started at 12%" without a day. After, it "started at 12% in the days from Dec 11 to Dec 17", and the second number "started at 50% on Dec 28". Nothing is cut off at either width. All names and numbers in them are invented.
- Before: upgrades/side-effects/shots/project-metrics-start-days/before-390.png
- After: upgrades/side-effects/shots/project-metrics-start-days/after-390.png
- Before: upgrades/side-effects/shots/project-metrics-start-days/before-1280.png
- After: upgrades/side-effects/shots/project-metrics-start-days/after-1280.png

Tier 1. Runtime file: src/core/ProjectMetrics.ts, src/data/awareness/project-metrics.md, dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js. Test file: tests/unit/ProjectMetrics.test.ts, tests/unit/project-metrics-model.test.ts.

- **Harm removed.** The page of a project called a number "Getting worse" on the second day it was read, because one day was a little worse than the day before. It also took the first reading as the start, although an older record showed that the number began much further away. The owner saw red where the project was doing better.
- **Smallest change.** Two small rules in the one function that gives a number its colour, one optional field in the list of numbers, and a day in one sentence of the page.
- **Left out on purpose.** What is measured and how often, goals, dates, levels to hold, days in a row, milestones, and the stored readings. Nothing is moved or rewritten.
- **Over-block and under-block.** A start needs seven or fourteen full days and a source, and not one lucky or unlucky day somebody picked.
- **Failure.** Without the new field the first reading is the start, as before. If the measuring machine does not answer, the page says that.
- **Does the server wait?** Nobody waits. The rules use the readings that are already loaded.
- **Layer and authority.** No new authority. Who may open the page or write the list of a project is decided as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that measures gives the colour and the start, the others show its answer. An answer from a computer without this change names no day for the start, and the page shows the sentence as before.
- **External surfaces.** The colour and the state of a number on the metrics pages, and one sentence behind the existing tap "How this is measured".
- **Rollback.** Revert the commit. The old colours come back. A list that already names a start is still accepted, and the field is then ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** the function that judges a number, the check of a list of numbers, the service that hands them to the page, the words of the page, and the check of a milestone.
- **Found:** the first stored reading was always taken as the start, and a change for the worse was called red from the second day.
- **Used again:** the existing count of days with readings, the existing words "Too early to say", and the existing check that refuses a wrong list.
- **Honest limit:** a number that stands still but is better than its old start still reads "Getting closer". That is so today as well.
- **Also a limit:** a number that is read once a week is never called "turned back". It still turns red when it is worse than its start.

### Constitution check

One completed run on the record on 29 December 2026 at 12:40 Pacific, 113 standards, 6 possible points, all answered here:

- **Three and seven days are fixed (Judgment Within Floors):** three days is the limit the page already uses before it speaks of a trend at all. Seven covers every day of the week once, so a quiet weekend does not read as a way back. They only decide when a hard word may be used. Until then the page says "Too early to say" and still shows the value. The weekly number is named as a limit; it turns red when it is worse than its start.
- **A start of seven or fourteen days only (Judgment Within Floors):** the readings of a number cover one week or two, and a start must be counted in the same way, or the two values cannot be compared. A start over thirty days would be a different count. A project that needs one can ask for it, and it is one number in the check.
- **The program does not check that the record counts the same (Quantitative Claims Must Bind a Subject):** right, and it is named as a limit. The place of the record is a required part of the list, so whoever doubts a start can open it. The session that writes the list answers for the comparison, as it already does for the program that reads the number.
- **"Getting closer" for a number that stands still (Verify the State, Not Its Symbol):** this is how the page works today, and it is named as a limit. This change neither adds nor widens it. The picture beside the word shows the still line.
- **The older starts are entered after the installation (No Deferrals):** the field does not exist before. The project that owns these pages enters them, and the look is in the list of looks with that project as its owner.
- **The real pages are looked at after the installation (Live-User-Channel Proof Before Done):** before the seal the real page code is shown at two sizes with an invented project, and the real function runs on invented readings. Nobody calls it done for a person before the look at the real pages.

### Framework generality

No framework difference. The page shows measured numbers, whichever program works on the project.

## Member: A project without numbers is asked for them

- **Harm:** Every project is meant to have one to three measured results. A project that nobody gave numbers simply showed an empty page, and nobody was told. It could run for weeks before somebody noticed that nothing is measured.
- **Smallest change:** one check in the round that already runs every minute, one small file that remembers who was asked, and the letter that the Work Board already sends, moved to one place so that both can use it.
- **Left out on purpose:** what a project measures, the metrics page itself, and any message to a person. No session is started for it.

### Summary of the change

ProjectMetricsService.ts asks at the end of its round, at most every ten minutes, the first project that is running, has no numbers here or on another machine, and was asked fewer than two times and not within the last day. server.ts moves the letter to a session into one shared function and hands it to the service, for the machine that leads.

### Decision-point inventory

Whether a project has no numbers, whether it may be asked again, and which machine asks. All three follow from stored facts.

### 1. Over-block

A project whose letter went out but could not be written down is not asked again until the next start of the server.

### 2. Under-block

A project that ignores both letters is not asked again. Its page still says openly that nothing is measured.

### 3. Level-of-abstraction fit

Simplest sound route: the service that reads the numbers is the only place that knows which project has none.

### Framework generality

No framework difference. The letter goes to the running session of a project, whichever program works in it.

### 4. Signal and authority

No new authority. The server writes to a session of its own agent, as the Work Board already does. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added by the server. The session decides which numbers fit the project.

### 5. Interactions

The Work Board uses the same function as before for its letters; only its place in the file changed. A paused project is not asked. A project with a refused list of numbers has one, so it is not asked; its page says what is wrong.

### 6. External surfaces

No page changes. The session that works on a project gets a letter.

### 7. Multi-machine posture

Only the machine that leads asks. The session may run on another machine; the letter goes there. The record of who was asked stays on the machine that asked.

### 8. Rollback cost

Revert the commit, or take the line "tell" out of server.ts. The record of asked projects stays and does nothing.

### Conclusion

A project that nobody measures is noticed on its first day. To be looked at after the installation: the record of asked projects holds no project more than twice, and no two letters stand closer together than ten minutes. A week later: how many running projects still have no numbers.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Two letters, then silence. The record ends the matter for each project.

### Evidence pointers

tests/unit/ProjectMetricsService.test.ts, tests/e2e/project-metrics-alive.test.ts. To be looked at after the installation: the record of asked projects holds no project more than twice, and no two letters stand closer together than ten minutes. A week later: how many running projects still have no numbers.

### Seen before

- **Searched:** the round that reads the numbers, the two existing places that write a letter to the session of a conversation, and the rule for which machine leads.
- **Found:** the page said openly that nothing is measured, but nothing ever asked the project for its numbers.
- **Used again:** the round, the letter of the Work Board, and the lease that says which machine leads.
- **Found in review:** a letter that went out but could not be written down would have been sent again and again. Now that project rests until the next start, and one failed letter holds up nobody else.
- **Honest limit:** a project gets at most two letters from each machine that leads. If another machine takes over, two more are possible.
- **Also a limit:** if the machine that measures a project does not answer at the first round after a start, the project is asked although it has numbers. The letter says that there is nothing to do then.

### Constitution check

One completed run on the record on 29 December 2026 at 12:37 Pacific, 113 standards, 9 possible points, all answered here:

- **One to three results (Judgment Within Floors):** this limit is not part of this change. It is the existing rule of the metrics page. The letter repeats it.
- **One letter in ten minutes (Judgment Within Floors):** a letter can wake work in a session. An update can meet many old projects at once, and all their sessions starting at the same moment would slow down everything a person is waiting for. A project loses at most some hours, once in its life.
- **One day between two letters, then an end (Judgment Within Floors):** a letter counts only when a session was there to take it. While none runs, nothing is counted, and the project is asked as soon as one does. So no letter is lost to a session that sleeps.
- **After two letters there is silence (Close the Loop):** the page of the project keeps saying openly that nothing is measured, and the overview of all projects shows it. The project that owns the metrics looks at that overview. A server that asks without end would be noise.
- **A silent machine and a refused list (Verify the State, Not Its Symbol):** a refused list is a list; its page names the mistake, and a letter "you have none" would be false. A silent machine leads to one needless letter at most, and the letter says that there is nothing to do if another machine measures. Both are named as limits.
- **The record stays on the machine that asked (Always a Multi-Machine Entity):** if another machine takes over the lead, a project can get two more letters. That is the whole cost, and it is named as a limit. Sharing the record would need a new kind of exchange between machines for a small file.
- **No letter without a record (Capacity Safety):** if a letter cannot be written down, the project rests until the next start of the server. Each start could then bring one more letter, as long as the disk refuses to write. A server in that state reports the trouble in every round, and the ten minutes between letters still hold.
- **No ladder of its own (Maturation Path):** it follows the switch of the project metrics, which are already in use. It starts nothing, stops nothing and writes to no person, so there is no step to prove in between. The line "tell" takes it away.
- **What shows that it helps (Observability):** the look after the installation counts letters and also how many running projects still have no numbers. The project that owns the metrics reads that number every day on its own page.

### Second-pass review

**Reviewer:** Claude Builder Two, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first reading found one fault: a letter that went out but could not be written down was sent again in every round, and a letter that failed held up the next project. Both are repaired, each with a case.
2. The reviewer tried the second version with invented projects: an ordinary run gives two letters a day apart; no running session gives none; a record that cannot be written gives one.
3. Three limits stay and are named in the paper: two letters from each machine that leads, a project that rests until the next start after a failed record, and one needless letter when the measuring machine is silent at the first round.
4. The test runs are listed apart.
5. After the pass only one invented project number in the end-to-end case changed, because an earlier case had already given that project its numbers. No source line differs.

Tier 1. Runtime file: src/server/ProjectMetricsService.ts, src/commands/server.ts, src/data/awareness/project-metrics.md. Test file: tests/unit/ProjectMetricsService.test.ts, tests/e2e/project-metrics-alive.test.ts.

- **Harm removed.** Every project is meant to have one to three measured results. A project that nobody gave numbers simply showed an empty page, and nobody was told. It could run for weeks before somebody noticed that nothing is measured.
- **Smallest change.** One check in the round that already runs every minute, one small file that remembers who was asked, and the letter that the Work Board already sends, moved to one place so that both can use it.
- **Left out on purpose.** What a project measures, the metrics page itself, and any message to a person. No session is started for it.
- **Over-block and under-block.** At most two letters for each project and one in ten minutes over all, so an update that meets many old projects does not send them all at once.
- **Failure.** If the record cannot be read, nobody is asked and the trouble is written to the log. The round goes on, and the numbers of other projects are read as before.
- **Does the server wait?** Nobody waits. The check runs at the end of the existing round.
- **Layer and authority.** No new authority. The server writes to a session of its own agent, as the Work Board already does. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads asks. The session may run on another machine; the letter goes there. The record of who was asked stays on the machine that asked.
- **External surfaces.** No page changes. The session that works on a project gets a letter.
- **Rollback.** Revert the commit, or take the line "tell" out of server.ts. The record of asked projects stays and does nothing.
- LIVE: on with the installation, wherever the metrics of projects are switched on; the machine that leads asks

### Seen before

- **Searched:** the round that reads the numbers, the two existing places that write a letter to the session of a conversation, and the rule for which machine leads.
- **Found:** the page said openly that nothing is measured, but nothing ever asked the project for its numbers.
- **Used again:** the round, the letter of the Work Board, and the lease that says which machine leads.
- **Found in review:** a letter that went out but could not be written down would have been sent again and again. Now that project rests until the next start, and one failed letter holds up nobody else.
- **Honest limit:** a project gets at most two letters from each machine that leads. If another machine takes over, two more are possible.
- **Also a limit:** if the machine that measures a project does not answer at the first round after a start, the project is asked although it has numbers. The letter says that there is nothing to do then.

### Constitution check

One completed run on the record on 29 December 2026 at 12:37 Pacific, 113 standards, 9 possible points, all answered here:

- **One to three results (Judgment Within Floors):** this limit is not part of this change. It is the existing rule of the metrics page. The letter repeats it.
- **One letter in ten minutes (Judgment Within Floors):** a letter can wake work in a session. An update can meet many old projects at once, and all their sessions starting at the same moment would slow down everything a person is waiting for. A project loses at most some hours, once in its life.
- **One day between two letters, then an end (Judgment Within Floors):** a letter counts only when a session was there to take it. While none runs, nothing is counted, and the project is asked as soon as one does. So no letter is lost to a session that sleeps.
- **After two letters there is silence (Close the Loop):** the page of the project keeps saying openly that nothing is measured, and the overview of all projects shows it. The project that owns the metrics looks at that overview. A server that asks without end would be noise.
- **A silent machine and a refused list (Verify the State, Not Its Symbol):** a refused list is a list; its page names the mistake, and a letter "you have none" would be false. A silent machine leads to one needless letter at most, and the letter says that there is nothing to do if another machine measures. Both are named as limits.
- **The record stays on the machine that asked (Always a Multi-Machine Entity):** if another machine takes over the lead, a project can get two more letters. That is the whole cost, and it is named as a limit. Sharing the record would need a new kind of exchange between machines for a small file.
- **No letter without a record (Capacity Safety):** if a letter cannot be written down, the project rests until the next start of the server. Each start could then bring one more letter, as long as the disk refuses to write. A server in that state reports the trouble in every round, and the ten minutes between letters still hold.
- **No ladder of its own (Maturation Path):** it follows the switch of the project metrics, which are already in use. It starts nothing, stops nothing and writes to no person, so there is no step to prove in between. The line "tell" takes it away.
- **What shows that it helps (Observability):** the look after the installation counts letters and also how many running projects still have no numbers. The project that owns the metrics reads that number every day on its own page.

### Framework generality

No framework difference. The letter goes to the running session of a project, whichever program works in it.
