# Side-Effects Review — Group: a check and three pages say what they know and what is missing

**Version / slug:** `group-a-check-and-three-pages-say-what-they-know`

**Change class:** correction — corrects: observed: a report of 24 December 2026, shown on the current code, that the scheduled capability check prints "no drift" when the server refuses or gives no answer; on 25 December 2026, in a trial with made-up plans, the filter "Paused" stayed on without a button after the last paused plan had resumed, and the list said that no plan is there; on 25 December 2026, in a trial with made-up machines, the page said "No overdue unpushed work found" without any limit while a machine had not answered; on 25 December 2026, in a trial with made-up runs, a finished run was gone from the history of its job after 50 newer skips — surface: the scheduled job that checks the list of what an agent can do and the lists of the page Plans and the first line of the page Repositories and the page Schedule, the sheet of a job

1. **Harm, one per member:** (1) A scheduled job compares what an agent can do with what is written down. If the server refused or gave an empty answer, the job took every number for zero, wrote "no drift detected" and ended as a success, so a check that never happened looked like a good result. When it did find a change, it left out the names and ended as failed, because quotation marks were lost in the shipped script. Reported on 24 December 2026. (2) On the page Plans a person can show only the paused plans. The button for it is there only while a plan is paused. When the last one resumed, the button went but the choice stayed, so the list looked empty although a plan was running. Only loading the whole page again cleared it. The finished plans had the same fault. Found by a trial on 25 December 2026; nobody has reported it. (3) The page Repositories is there so that no work is lost with a machine. Its first line gave a plain all clear also when a machine did not answer, when only its last shared state was known, when the list was switched off there, or while the search was still running. The note about it was behind a tap. Found by a trial on 25 December 2026; nobody has reported it. (4) The history of a job keeps the newest 50 entries, runs and skips together. After 50 skips the last finished run was gone, also from "Show all", and the sheet no longer said how long it took. Found by a trial on 25 December 2026; nobody has reported it.
2. **Smallest change:** (1) The job ends as failed if one of its two calls fails or the answer lacks its numbers. One block of code reads the answer, so a found change is listed with its names and ends as done. An update replaces the shipped script only where nobody has changed it. (2) When the plan list was read and a chosen state has no button any more, the choice goes with it, before the page is drawn. (3) When something was not looked at, the first line says so: "on the machines I could check", "so far", or "At least" before a number of things. (4) The last finished run stays at the end of the list, however many skips came after it. One line says when something is left out.
3. **Left out:** (1) the words of a good run, the times, a script that somebody has changed, and all other jobs. (2) a choice whose button is there, every choice while the plan list cannot be read, the buttons, the counts, the words, and the order of the lists. (3) every complete reading, the flagged things and their order, a single flagged thing with its own words, the cards, the notes, the list of what needs the person, and the server. (4) the order, the strip with the newest 20 entries, how runs and skips are read, and the number of 50.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A failed call or an answer without its numbers ends the job as failed | group-a-check-and-three-pages-say-what-they-know.md | upgrades/side-effects/a-check-and-three-pages-say-what-they-know.eli16.md |
| A chosen state without a button is cleared before the page is drawn | group-a-check-and-three-pages-say-what-they-know.md | upgrades/side-effects/a-check-and-three-pages-say-what-they-know.eli16.md |
| The first line names the gap when a machine is missing or a search still runs | group-a-check-and-three-pages-say-what-they-know.md | upgrades/side-effects/a-check-and-three-pages-say-what-they-know.eli16.md |
| The last finished run stays at the end of the list, and one line says what is left out | group-a-check-and-three-pages-say-what-they-know.md | upgrades/side-effects/a-check-and-three-pages-say-what-they-know.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** 
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** a scheduled capability check that could not be made is shown as failed in the list of jobs; a filter on the page Plans is cleared together with its button; the first line of the page Repositories, only when something was not checked; one new line in the sheet of a job, only when older entries are left out.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. An update replaces the shipped script of the capability check only where nobody has changed it; after a revert the new script stays there and goes on working.

## Framework generality

The scheduled check runs as a script without a session, so it is the same for claude-code, codex-cli and gemini-cli; the three pages do not depend on the program that runs in a session either.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The capability check: without the repair 12 of 16 cases of the test file pass and exactly four fail; with it all 684 cases of the 38 named files pass (540 unit, 100 integration, 44 end to end), none skipped.
- The page Plans: without the repair 4 of 11 cases of the test file pass and exactly the seven planned ones fail; with it all 222 cases of the 5 named files pass (217 unit, 5 integration), none skipped.
- The page Repositories: without the repair 3 of 16 cases of the test file pass and exactly the thirteen planned ones fail; with it all 32 cases of the 4 named files pass (22 unit, 10 integration), none skipped.
- The history of a job: without the repair 2 of 8 cases of the test file pass and exactly the six planned ones fail; with it all 192 cases of the 6 named files pass (166 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

Other words in the first line of one page, only when something was not checked, and one line in the sheet of a job, only when older entries are left out. No new button.

## 6c. Delight the user

A page says only what was looked at, and what it leaves out. The pictures show the three pages with made-up data at 390 and 1280 pixels width.

Before: upgrades/side-effects/shots/plans-filter/before-390.png
After: upgrades/side-effects/shots/plans-filter/after-390.png
Before: upgrades/side-effects/shots/plans-filter/before-1280.png
After: upgrades/side-effects/shots/plans-filter/after-1280.png
Before: upgrades/side-effects/shots/repos-partial/before-390.png
After: upgrades/side-effects/shots/repos-partial/after-390.png
Before: upgrades/side-effects/shots/repos-partial/before-1280.png
After: upgrades/side-effects/shots/repos-partial/after-1280.png
Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-sheet-390.png
After: upgrades/side-effects/shots/the-last-finished-run-stays/after-sheet-390.png
Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-sheet-1280.png
After: upgrades/side-effects/shots/the-last-finished-run-stays/after-sheet-1280.png
Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-list-390.png
After: upgrades/side-effects/shots/the-last-finished-run-stays/after-list-390.png
Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-list-1280.png
After: upgrades/side-effects/shots/the-last-finished-run-stays/after-list-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The check runs at the same times as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the capability check, one for the page Plans, one for the page Repositories, one for the history of a job.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/plans-filter/before-390.png and upgrades/side-effects/shots/plans-filter/before-1280.png show "1 plan in flight." above an empty list, upgrades/side-effects/shots/plans-filter/after-390.png and upgrades/side-effects/shots/plans-filter/after-1280.png show the plan in it; upgrades/side-effects/shots/repos-partial/before-390.png and upgrades/side-effects/shots/repos-partial/before-1280.png show the plain all clear beside a machine that did not answer, upgrades/side-effects/shots/repos-partial/after-390.png and upgrades/side-effects/shots/repos-partial/after-1280.png show "No overdue unpushed work found on the machines I could check"; upgrades/side-effects/shots/the-last-finished-run-stays/before-sheet-390.png, upgrades/side-effects/shots/the-last-finished-run-stays/before-sheet-1280.png, upgrades/side-effects/shots/the-last-finished-run-stays/before-list-390.png, upgrades/side-effects/shots/the-last-finished-run-stays/before-list-1280.png show the sheet of a job without the duration of its last run and a list that ends with skips, upgrades/side-effects/shots/the-last-finished-run-stays/after-sheet-390.png, upgrades/side-effects/shots/the-last-finished-run-stays/after-sheet-1280.png, upgrades/side-effects/shots/the-last-finished-run-stays/after-list-390.png, upgrades/side-effects/shots/the-last-finished-run-stays/after-list-1280.png show the duration, the new line, and the run at the end of the list.

## Member: The capability check says when it could not check

- **Harm:** a scheduled job compares what the agent can do with what is written down. If the server refused or gave an empty answer, the job took every number for zero and wrote: no drift. It ended as a success, so a check that never happened looked like a good result. And when it did find a change, it left out the names and ended as failed, because quotation marks were lost in the shipped script.
- **Smallest change:** the job ends as failed if one of the two calls fails or the answer lacks its numbers, and one block of code now reads the answer, so that a found change is listed with its names and ends as done.
- **Left out on purpose:** the texts of a good run, word for word, the times, and all other jobs.

### Summary of the change

capability-audit reads both answers with curl -fsS and one python block without fallbacks; existing agents get it by the checksum of the old text. Tier 1, two runtime files.

### Decision-point inventory

None added.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

An answer with all four fields but wrong contents is taken as it is.

### 3. Level-of-abstraction fit

Simplest sound route: the script itself is the only place that sees the answer.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Script jobs run without a model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on two changes of the same day that repair three other scripts in the same two places; it lands after them.

### 6. External surfaces

A failed check is now seen as failed in the list of jobs.

### 7. Multi-machine posture

Each machine checks itself, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A check that did not happen no longer looks like a good result. Shown on the current code. A real run in which it happened is not counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. A job that keeps failing is paused by the usual rule.

### Evidence pointers

tests/unit/job-script-reports.test.ts. Shown on the current code. A real run in which it happened is not counted.

### Seen before

- **Searched:** the other shipped scripts of the same form, and open changes in the same file.
- **Found:** three of them were or are being repaired in the same way today. The step that brings a new script to agents that already exist is there.
- **Differs:** one more line in that step, no new way.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The script itself is run in a shell against a refusal, an empty answer and an answer without numbers: without the change it ends as a success, with it as failed. A real run in which this happened is not counted, and the record says so.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session. It corrected two places itself, so the independent reading is the one before the package is accepted.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests of the project.

1. The first version still read a missing field as an empty list, so a refusal with status 200 would have given "no drift" again. The fields are read directly now.
2. The shared test case that shows this had left out this one script. It is back in.
3. The old script in the test was compared with the shipped one: the same, byte for byte. The updater holds its checksum.
4. The sentences are the old ones, and the test compares them word for word.
5. The run without the repair showed one failing case more than the builder and I had planned. I looked at it: the shipped script loses the quotation marks around the names, so every run that finds a change ended as failed and without the names. The repair cures this too, and the texts now say so.

Tier 1. Runtime file: src/commands/init.ts and src/core/PostUpdateMigrator.ts. Test file: tests/unit/job-script-reports.test.ts.

- **Harm removed.** A scheduled job compares what the agent can do with what is written down. If the server refused or gave an empty answer, the job took every number for zero and wrote: no drift. It ended as a success, so a check that never happened looked like a good result. And when it did find a change, it left out the names and ended as failed, because quotation marks were lost in the shipped script.
- **Smallest change.** The job ends as failed if one of the two calls fails or the answer lacks its numbers, and one block of code now reads the answer, so that a found change is listed with its names and ends as done.
- **Left out on purpose.** The texts of a good run, word for word, the times, and all other jobs.
- **Over-block and under-block.** If the server is busy for a moment, one run counts as failed. The next one follows by the timetable.
- **Failure.** If the server cannot be reached, the job ends as failed.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks itself, as before.
- **External surfaces.** A failed check is now seen as failed in the list of jobs.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the other shipped scripts of the same form, and open changes in the same file.
- **Found:** three of them were or are being repaired in the same way today. The step that brings a new script to agents that already exist is there.
- **Differs:** one more line in that step, no new way.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The script itself is run in a shell against a refusal, an empty answer and an answer without numbers: without the change it ends as a success, with it as failed. A real run in which this happened is not counted, and the record says so.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Script jobs run without a model.

## Member: A filter on the Plans page goes when its button goes

- **Harm:** on the page "Plans" a person can show only the paused plans. The button for it is there only while a plan is paused. When the last one resumes, the button goes but the choice stays: the headline says "1 plan in flight." and the list under it says "No plan in flight is paused." Nothing on the page clears it; only loading the whole page again does. The finished plans have the same fault. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up plans; no person has reported it.
- **Smallest change:** when the plan list was read and a chosen state has no button any more, the choice goes with it, before the page is drawn.
- **Left out on purpose:** a choice whose button is there, every choice while the plan list can not be read, the buttons, the counts, the words, and the order of the lists.

### Summary of the change

paint() of dashboard/console/plans.js builds the page as before. If the plan list was read and a chosen state has no pressed button, that choice is cleared and the page is built once more, then drawn once. Tier 1.

### Decision-point inventory

None. The page changes only what it shows.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The page does not say that the choice was cleared. The button is gone and the lists are full, which shows it.

### 3. Level-of-abstraction fit

Simplest sound route: the page, where the choice is kept.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists plans, whichever framework works on them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The two choices, for open and for finished plans, are cleared each on its own. A tap on a button works as before.

### 6. External surfaces

No new words, no new button, no new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** The page leads with its answer, and the list agrees with it.
2. **Zero raw internals as primary content?** Yes. Plain words, all of them known.
3. **Destructive actions de-emphasized?** Unchanged; there are none in the lists.
4. **Plain language and phone width?** The layout is the same at phone width and at wide width.

### 6c. Delight the user (Delight the User standard)

The list shows the plan the headline counts. The pictures show the shipped page code with made-up plans in Chrome on 25 December 2026, after "Paused" was tapped and the plan resumed. They do not show a live dashboard or a physical phone.

Phone width, 390 by 844.

Before: upgrades/side-effects/shots/plans-filter/before-390.png

![Before](shots/plans-filter/before-390.png)

After: upgrades/side-effects/shots/plans-filter/after-390.png

![After](shots/plans-filter/after-390.png)

Wide, 1280 by 800.

Before: upgrades/side-effects/shots/plans-filter/before-1280.png

![Before, wide](shots/plans-filter/before-1280.png)

After: upgrades/side-effects/shots/plans-filter/after-1280.png

![After, wide](shots/plans-filter/after-1280.png)

### 7. Multi-machine posture

No new state. The page shows the plans of this machine, as it did, and the choice lives in the open page only.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A choice lives as long as its button. In Chrome on 25 December 2026, on the shipped page with made-up plans and its own refresh, the resumed plan was missing from the list after one refresh and still after the second, at 390 and at 1280 pixels, and no button was left. With the change it is listed after the first refresh. A choice whose button is there stays in both, also after a failed read in between.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-plans-filter.test.ts. In Chrome on 25 December 2026, on the shipped page with made-up plans and its own refresh, the resumed plan was missing from the list after one refresh and still after the second, at 390 and at 1280 pixels, and no button was left. With the change it is listed after the first refresh. A choice whose button is there stays in both, also after a failed read in between.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the choice is kept over every refresh on purpose. The missing part was what happens when its button goes.
- **Differs:** nothing else holds this file; its last change was on 1 December 2026.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Runtime End-to-End Proof, the canary standard.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up plans. This change is not called done by this record. It gets one look at the real page after it is installed. That look taps a filter on and off and changes no plan; the new behavior itself is seen there only if a plan leaves its state in that moment, and no plan is moved for it.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. A choice is cleared only when its button is gone and the plan list was really read; a failed list clears nothing; the page is built at most once more.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/plans-filter/before-390.png, upgrades/side-effects/shots/plans-filter/after-390.png, upgrades/side-effects/shots/plans-filter/before-1280.png and upgrades/side-effects/shots/plans-filter/after-1280.png. Before, "1 plan in flight." stands above "No plan in flight is paused." with no button; after, "Example plan A, in progress" is listed.

Tier 1. Runtime file: dashboard/console/plans.js. Test file: tests/unit/console-plans-filter.test.ts.

- **Harm removed.** On the page "Plans" a person can show only the paused plans. The button for it is there only while a plan is paused. When the last one resumes, the button goes but the choice stays: the headline says "1 plan in flight." and the list under it says "No plan in flight is paused." Nothing on the page clears it; only loading the whole page again does. The finished plans have the same fault. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up plans; no person has reported it.
- **Smallest change.** When the plan list was read and a chosen state has no button any more, the choice goes with it, before the page is drawn.
- **Left out on purpose.** A choice whose button is there, every choice while the plan list can not be read, the buttons, the counts, the words, and the order of the lists.
- **Over-block and under-block.** A choice goes only when nothing is listed under it, so no plan disappears while somebody reads; the others come back. If a plan pauses again later, the person taps "Paused" again.
- **Failure.** If the plan list can’t be read, the page says so, as it did, and keeps the choice for the next good answer.
- **Does the server wait?** None. The page asks and waits as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The page shows the plans of this machine, as it did, and the choice lives in the open page only.
- **External surfaces.** No new words, no new button, no new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the choice is kept over every refresh on purpose. The missing part was what happens when its button goes.
- **Differs:** nothing else holds this file; its last change was on 1 December 2026.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Runtime End-to-End Proof, the canary standard.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up plans. This change is not called done by this record. It gets one look at the real page after it is installed. That look taps a filter on and off and changes no plan; the new behavior itself is seen there only if a plan leaves its state in that moment, and no plan is moved for it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists plans, whichever framework works on them.

## Member: Repositories gives the all clear only for what was checked

- **Harm:** the page "Repositories" is there so that no work is lost with a machine. Its largest line says "No overdue unpushed work found" also when a machine did not answer, when only its last shared state is known, when the list is switched off there, or while the search on this machine is still running. The note about such a machine is behind a tap. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up machines; no person has reported it.
- **Smallest change:** when something was not looked at, the first line says so: "on the machines I could check", "so far", or "At least 2 things need copying off a machine".
- **Left out on purpose:** every complete reading, the flagged things and their order, a single flagged thing with its own words, the cards, the notes, the list of what needs the person, and the server.

### Summary of the change

In buildReposPage of dashboard/console/repos-model.js the first line and its tone look for gaps: a machine without an answer or with its list switched off, a machine shown from its last shared state, and an unfinished search on this machine. "At least" is used only when no flagged thing was counted beside an older report. Tier 1.

### Decision-point inventory

None. What is flagged is decided by the server and does not change.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The first line does not name the machine; its section does, as before. One flagged thing keeps its own words also when a machine is missing, because it counts nothing. While a new search runs on this machine, the first line says "so far", also when an earlier search was complete; the note says so already.

### 3. Level-of-abstraction fit

Simplest sound route: the model of the page, where the first line is made.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists repositories, whichever framework works in them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list of what needs the person uses another function of the same file, which is not touched.

### 6. External surfaces

New forms of the first line, and its calm tone instead of the all clear when something was not looked at. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Flagged things still lead, each with its button. Without any, the page leads with its answer.
2. **Zero raw internals as primary content?** Yes. One plain sentence.
3. **Destructive actions de-emphasized?** There are none; the page changes no repository.
4. **Plain language and phone width?** The new line takes three lines at phone width and nothing is cut off.

### 6c. Delight the user (Delight the User standard)

The all clear can be trusted, because it names its limit. The pictures show the shipped page code with made-up machines in Chrome on 25 December 2026; the second machine did not answer. They do not show a live dashboard or a physical phone.

Phone width, 390 by 844.

Before: upgrades/side-effects/shots/repos-partial/before-390.png

![Before](shots/repos-partial/before-390.png)

After: upgrades/side-effects/shots/repos-partial/after-390.png

![After](shots/repos-partial/after-390.png)

Wide, 1280 by 800.

Before: upgrades/side-effects/shots/repos-partial/before-1280.png

![Before, wide](shots/repos-partial/before-1280.png)

After: upgrades/side-effects/shots/repos-partial/after-1280.png

![After, wide](shots/repos-partial/after-1280.png)

### 7. Multi-machine posture

No new state. This is about several machines: one that did not answer now limits the first line instead of passing as clean.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The all clear covers what was checked and nothing more. In Chrome on 25 December 2026, on the shipped page with made-up machines, the first line was word for word the same whether the second machine answered, was silent, showed its last shared state or had its list switched off. With the change only the complete reading keeps the plain all clear.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-repos-partial.test.ts. In Chrome on 25 December 2026, on the shipped page with made-up machines, the first line was word for word the same whether the second machine answered, was silent, showed its last shared state or had its list switched off. With the change only the complete reading keeps the plain all clear.

### Seen before

- **Searched:** the page, its model, its tests, the server route behind it, open changes and changes not yet landed in the same file.
- **Found:** the server already says of each machine where its answer comes from. Only the first line did not use it.
- **Differs:** "Who can reach me" and "Machine care" had the same kind of first line and have changes of their own. There, a machine that is switched off is an answer; here it is a gap, because nobody has looked at its repositories.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up machines. This change is not called done by this record. It gets one look at the real page after it is installed. With every machine answering and the search complete, that look shows the old words; the new ones can be seen there only while something is missing, and no machine is made silent for it.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. The plain all clear stays only when every machine answered and the search on this machine is complete; one flagged thing keeps its own words; with an older copy among them the number is called what it is, a count of the reports; what is flagged, the cards and the notes are unchanged. While a new search runs here, the first line says "so far", as the note did already.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/repos-partial/before-390.png, upgrades/side-effects/shots/repos-partial/after-390.png, upgrades/side-effects/shots/repos-partial/before-1280.png and upgrades/side-effects/shots/repos-partial/after-1280.png. Before, "No overdue unpushed work found" although Machine B did not answer; after, "on the machines I could check", three lines on a phone, two at 1280 pixels, nothing cut off.

Tier 1. Runtime file: dashboard/console/repos-model.js. Test file: tests/unit/console-repos-partial.test.ts.

- **Harm removed.** The page "Repositories" is there so that no work is lost with a machine. Its largest line says "No overdue unpushed work found" also when a machine did not answer, when only its last shared state is known, when the list is switched off there, or while the search on this machine is still running. The note about such a machine is behind a tap. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up machines; no person has reported it.
- **Smallest change.** When something was not looked at, the first line says so: "on the machines I could check", "so far", or "At least 2 things need copying off a machine".
- **Left out on purpose.** Every complete reading, the flagged things and their order, a single flagged thing with its own words, the cards, the notes, the list of what needs the person, and the server.
- **Over-block and under-block.** None. The page shows a sentence and decides nothing.
- **Failure.** If the whole list can’t be read, the page says so, as it did.
- **Does the server wait?** None. The page asks and waits as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. This is about several machines: one that did not answer now limits the first line instead of passing as clean.
- **External surfaces.** New forms of the first line, and its calm tone instead of the all clear when something was not looked at. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, the server route behind it, open changes and changes not yet landed in the same file.
- **Found:** the server already says of each machine where its answer comes from. Only the first line did not use it.
- **Differs:** "Who can reach me" and "Machine care" had the same kind of first line and have changes of their own. There, a machine that is switched off is an answer; here it is a gap, because nobody has looked at its repositories.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up machines. This change is not called done by this record. It gets one look at the real page after it is installed. With every machine answering and the search complete, that look shows the old words; the new ones can be seen there only while something is missing, and no machine is made silent for it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists repositories, whichever framework works in them.

## Member: The last finished run of a job stays in its history

- **Harm:** the history of a job keeps the newest 50 entries, runs and skips together. After 50 skips the last finished run was gone, also from "Show all". The sheet then no longer said how long it took. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change:** the last finished run stays at the end of the list, however many skips came after it. One line says when something is left out.
- **Left out on purpose:** the order, the strip with the newest 20 entries, how runs and skips are read, and the number of 50.

### Summary of the change

buildHistory in schedule-model.js adds the newest finished run when it is older than the newest 50 entries, and one note when entries are left out. Tier 1, the lightest of the review levels: one list, undone by a revert.

### Decision-point inventory

None. The sheet tells; it decides nothing about a job.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Skips are read for the last 30 days only, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that puts runs and skips together.

### Framework generality

No difference: the history is read in the same way for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The waiting changes 1078 and 1163 work in schedule.js, this one only in schedule-model.js. Every order works.

### 6. External surfaces

The sheet of a job on the page Schedule in the dashboard. No route, request format or stored data changes.

### 6b. Operator-surface quality

No control is moved or added. "Show all" counts what it opens. The new line uses the shared note of the sheet. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The question "when did it last really run" always has an answer.

1. Clear visual hierarchy: the sentence at the top answers first, the list is for who wants more.
2. One obvious next action: "Run now", as before.
3. Calm spacing and type: the shared note.
4. No internal ids or raw formatting: dates and plain words.
5. Polish matched across surfaces: one sheet serves phone and computer.

The pictures show both versions with made-up entries, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. The heading "Last 20 runs" in them gets its own change.

The sheet. Phone

- Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-sheet-390.png

![Before: The sheet. Phone](shots/the-last-finished-run-stays/before-sheet-390.png)

- After: upgrades/side-effects/shots/the-last-finished-run-stays/after-sheet-390.png

![After: The sheet. Phone](shots/the-last-finished-run-stays/after-sheet-390.png)

The sheet. Computer

- Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-sheet-1280.png

![Before: The sheet. Computer](shots/the-last-finished-run-stays/before-sheet-1280.png)

- After: upgrades/side-effects/shots/the-last-finished-run-stays/after-sheet-1280.png

![After: The sheet. Computer](shots/the-last-finished-run-stays/after-sheet-1280.png)

The end of the opened list. Phone

- Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-list-390.png

![Before: The end of the opened list. Phone](shots/the-last-finished-run-stays/before-list-390.png)

- After: upgrades/side-effects/shots/the-last-finished-run-stays/after-list-390.png

![After: The end of the opened list. Phone](shots/the-last-finished-run-stays/after-list-390.png)

The end of the opened list. Computer

- Before: upgrades/side-effects/shots/the-last-finished-run-stays/before-list-1280.png

![Before: The end of the opened list. Computer](shots/the-last-finished-run-stays/before-list-1280.png)

- After: upgrades/side-effects/shots/the-last-finished-run-stays/after-list-1280.png

![After: The end of the opened list. Computer](shots/the-last-finished-run-stays/after-list-1280.png)

### 7. Multi-machine posture

No state. The history is read each time the sheet opens, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

What the sheet says about the last run no longer depends on how often the job was skipped since. The function of both versions and the shipped sheet in Chrome on 25 December 2026, one made-up run and made-up skips after it. 49 skips: the run is there in both versions. 50 and more: before, it is gone; after, it is the last entry, and "Show all 51" opens 51. In the sheet with 55 skips: before "Last run 10 d ago succeeded."; after "Last run 10 d ago took 1 min and succeeded." It is called by dashboard/console/schedule.js:195.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-schedule-last-run.test.ts. The function of both versions and the shipped sheet in Chrome on 25 December 2026, one made-up run and made-up skips after it. 49 skips: the run is there in both versions. 50 and more: before, it is gone; after, it is the last entry, and "Show all 51" opens 51. In the sheet with 55 skips: before "Last run 10 d ago succeeded."; after "Last run 10 d ago took 1 min and succeeded." It is called by dashboard/console/schedule.js:195.

### Seen before

- **Searched:** the function that makes the history, the sheet that shows it, both routes, the tests, open pull requests and waiting changes.
- **Found:** the sheet looks for the last finished run in a list that was cut before.
- **Differs:** the waiting change 1078 gives the heading above this list a truer name; it works in another file. The line about what is left out uses the notes that the sheet already shows.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Are the limits of 50 entries, 20 entries and 30 days fixed without a reason?** They were there before and this change does not touch them. It takes away the harm one of them did: the last finished run stays, however many entries came after it. The list now also says when it is not complete, so a limit no longer looks like the whole history. No judgment is needed to find the newest finished run.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 9cb9feca and opened all eight pictures. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The added entry is the newest finished one of a list sorted newest first, so it stands rightly at the end. Skipped and pending never count as finished. If it is among the 50, nothing changes.
2. The strip of 20 and its heading stay. "Show all" counts what it opens.
3. The line appears only when something is left out.
4. The only caller is dashboard/console/schedule.js, line 197. It takes the duration of the last run from this list. All older tests that name the file are in the run list.
5. The reader asked that the record says only what was lost: the run in the list and how long it took. The sheet still said when it was and that it succeeded.

**Pictures reviewed (No Security Stalls):** before-sheet-390.png, after-sheet-390.png, before-sheet-1280.png, after-sheet-1280.png, before-list-390.png, after-list-390.png, before-list-1280.png and after-list-1280.png. All eight were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/schedule-model.js. Test file: tests/unit/console-schedule-last-run.test.ts.

- **Harm removed.** The history of a job keeps the newest 50 entries, runs and skips together. After 50 skips the last finished run was gone, also from "Show all". The sheet then no longer said how long it took. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change.** The last finished run stays at the end of the list, however many skips came after it. One line says when something is left out.
- **Left out on purpose.** The order, the strip with the newest 20 entries, how runs and skips are read, and the number of 50.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: skips are read for the last 30 days only, as before, and the line does not say so.
- **Failure.** If the runs cannot be read, the sheet says so, as before. If only the skips cannot be read, the runs are shown with a note, as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The history is read each time the sheet opens, as before.
- **External surfaces.** The sheet of a job on the page Schedule in the dashboard. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the function that makes the history, the sheet that shows it, both routes, the tests, open pull requests and waiting changes.
- **Found:** the sheet looks for the last finished run in a list that was cut before.
- **Differs:** the waiting change 1078 gives the heading above this list a truer name; it works in another file. The line about what is left out uses the notes that the sheet already shows.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Are the limits of 50 entries, 20 entries and 30 days fixed without a reason?** They were there before and this change does not touch them. It takes away the harm one of them did: the last finished run stays, however many entries came after it. The list now also says when it is not complete, so a limit no longer looks like the whole history. No judgment is needed to find the newest finished run.

### Framework generality

No difference: the history is read in the same way for an agent on any framework, claude-code, codex-cli or gemini-cli.
