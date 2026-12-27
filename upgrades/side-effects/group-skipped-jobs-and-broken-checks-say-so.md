# Side-Effects Review — Group: a skipped job says so, a broken check is no quiet day, a waiting question has its written rule

**Version / slug:** `group-skipped-jobs-and-broken-checks-say-so`

**Change class:** correction — corrects: observed: on 26 December 2026 a script job of the agent's own that printed "JOB_RESULT skipped" with its reason was stored as a success; between 21 and 26 December 2026 the run history of a job said "nothing to do, by its pre-flight check" five times although the check itself had broken; the design standard had no rule for a request that is still open when its chat is read, folded or cleared from view — surface: Work, Schedule, and the notice about a job that does not do its work and the run history of a job on that page and the written design standard

1. **Harm, one per member:** (1) A script job of the agent's own that ended early and said so, with the line "JOB_RESULT skipped" and a reason, was stored as a success. The page showed a tick, the streak of failures was cleared, and the notice about a job that does not do its work never came. Seen on 26 December 2026 in the new cases, run against the code of that day. (2) A job can have a small check that runs first and says whether there is work. When that check itself broke, the run history still said "nothing to do, by its pre-flight check". Seen five times between 21 and 26 December 2026. Whoever read the page took a broken check for a quiet day. (3) The design standard had no rule for a request that is still open when its chat is read, folded or cleared from view. A page could follow every rule and still hide a decision that waits for an answer. Read in the standard on 26 December 2026.
2. **Smallest change:** (1) The runner for these scripts asks the reader of result lines that the built-in script jobs already use, and takes over one answer only: an explicit "skipped" with its reason. The page shows it without the mark of a failure. (2) The record of a skipped run carries the answer the scheduler already had: the check found no work, or it broke. The page says "nothing to do" only for the first. (3) One written rule, DS-ACTION-12, with its entry in the list of rule numbers and the count in one test.
3. **Left out:** (1) Every other ending. A script that prints nothing or ordinary text and ends with 0 is a success, as before; an ending other than 0 is a failure. No script is changed by this: it has to print the line itself. (2) When a check counts as broken, how often it is tried again, and the notice after three broken checks in a row. No job is started or held back by this. (3) Every page. The rule says how it should be and does not claim that the pages of today already do it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A skipped run of an own script is shown as skipped, with its reason | group-skipped-jobs-and-broken-checks-say-so.md | upgrades/side-effects/skipped-jobs-and-broken-checks-say-so.eli16.md |
| "Nothing to do" stands only where the pre-flight check said so | group-skipped-jobs-and-broken-checks-say-so.md | upgrades/side-effects/skipped-jobs-and-broken-checks-say-so.eli16.md |
| The design standard says when a request may leave the list | group-skipped-jobs-and-broken-checks-say-so.md | upgrades/side-effects/skipped-jobs-and-broken-checks-say-so.eli16.md |

Two members stand on each other: the one about the pre-flight check was sealed on the one about skipped runs. They share dashboard/console/schedule-model.js, src/core/types.ts, src/scheduler/JobScheduler.ts, tests/unit/console-schedule.test.ts and tests/unit/job-continuity-alert.test.ts. The other members share no file with anybody. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use, shown by a test or read in our own rules, and all were seen on or before 26 December 2026. One test run serves them. Of the two about jobs, the one about the pre-flight check is undone first.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the page shows the answers of both members about jobs with the same mark, and neither changes the words of the other. The written rule is a text; no program part reads it, only one test counts it.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A script that ends early and prints nothing still counts as a success. A check that breaks and ends with the agreed sign for "no work" is still shown as nothing to do. Older records say only that the check did not start the job. The rule is checked by a reader, not by a program; which pages differ today is not part of this change.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** of the two about jobs the second stands on the first; each has its own words on the page. The claim of a run is released and a planned repeat is closed as after any finished run; a skip clears neither the failure notice nor the time of the last success. The notice after three broken checks reads the same answer, now from the record, in the same order as before. The written rule is read by people and by one test; no page reads it.
6. **External surfaces:** the Schedule page and the list of jobs on the phone show a skipped run as skipped, with its reason; the notice about a job that skips goes to the session that owns it, once a day, and to the person only when no session can be reached; the opened job has two new sentences for a skipped run; one more rule in the design standard.
7. **Multi-machine posture:** each machine records its own runs of jobs, as before; the page shows the machine it is opened on.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted. Two records of jobs have one new optional field each, which older code ignores; the one line added to the guide for agents stays after a revert and harms nothing.

## Framework generality

The scheduler and the page are handled by the server: the same for claude-code, codex-cli and gemini-cli. A script job and a pre-flight check start no session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The skipped script job: without the change and with the new tests exactly the nineteen planned cases of 164 fail. With it, joined with the main branch of 26 December, 2,001 cases in 138 files pass (1,643 unit, 182 integration, 176 end to end); 3 more are switched off in the main branch itself.
- The broken pre-flight check: without the change and with the new tests exactly the three planned cases fail, 130 of 133 pass; with it all 1956 cases of the 132 named files pass, 3 more are switched off in main itself.
- The written rule: without it and with the new test 18 of 19 cases of the test file pass and exactly one fails; with it all 471 cases of the 25 named files pass (392 unit, 71 integration, 8 end to end), none skipped.

## 6b. Operator-surface quality

No new button. The words stand in lines that are already there: skipped, how long ago and why; and which of the two answers the small check gave.

## 6c. Delight the user

Nobody has to wonder whether a tick was true or whether a quiet job was a broken one.

The pictures show invented jobs, no live dashboard and no physical phone.

The list of jobs, phone:

Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-list-390.png
After: upgrades/side-effects/shots/script-job-can-say-skipped/after-list-390.png

The opened job, phone:

Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-sheet-390.png
After: upgrades/side-effects/shots/script-job-can-say-skipped/after-sheet-390.png

A job that failed twice and then skipped, phone:

Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-failed-390.png
After: upgrades/side-effects/shots/script-job-can-say-skipped/after-failed-390.png

The runs of a job, phone:

Before: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/before-390.png
After: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/after-390.png

The list of jobs, computer:

Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-list-1280.png
After: upgrades/side-effects/shots/script-job-can-say-skipped/after-list-1280.png

The opened job, computer:

Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-sheet-1280.png
After: upgrades/side-effects/shots/script-job-can-say-skipped/after-sheet-1280.png

A job that failed twice and then skipped, computer:

Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-failed-1280.png
After: upgrades/side-effects/shots/script-job-can-say-skipped/after-failed-1280.png

The runs of a job, computer:

Before: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/before-1280.png
After: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The notice about a job that does not do its work keeps its limit of one a day.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the skipped script job, 113 standards, four points, all answered, one run for the broken pre-flight check, 113 standards, three possible points, all answered, one run for the written rule, 113 standards, no point.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/script-job-can-say-skipped/before-list-390.png, upgrades/side-effects/shots/script-job-can-say-skipped/after-list-390.png, upgrades/side-effects/shots/script-job-can-say-skipped/before-sheet-390.png, upgrades/side-effects/shots/script-job-can-say-skipped/after-sheet-390.png, upgrades/side-effects/shots/script-job-can-say-skipped/before-failed-390.png, upgrades/side-effects/shots/script-job-can-say-skipped/after-failed-390.png, upgrades/side-effects/shots/broken-preflight-check-is-not-idle/before-390.png, upgrades/side-effects/shots/broken-preflight-check-is-not-idle/after-390.png, upgrades/side-effects/shots/script-job-can-say-skipped/before-list-1280.png, upgrades/side-effects/shots/script-job-can-say-skipped/after-list-1280.png, upgrades/side-effects/shots/script-job-can-say-skipped/before-sheet-1280.png, upgrades/side-effects/shots/script-job-can-say-skipped/after-sheet-1280.png, upgrades/side-effects/shots/script-job-can-say-skipped/before-failed-1280.png, upgrades/side-effects/shots/script-job-can-say-skipped/after-failed-1280.png, upgrades/side-effects/shots/broken-preflight-check-is-not-idle/before-1280.png, upgrades/side-effects/shots/broken-preflight-check-is-not-idle/after-1280.png. The words are as the record says. On the phone the row in the list is cut behind the word, or behind the time; the opened job shows the whole reason.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Nothing is proposed and nothing is approved here. The page shows what happened.
2. **Is the authority text authored by the server from structured data?** There is none; no approval is asked for.

## Member: A script job can say that it skipped its work

- **Harm:** a script job of the agent's own that ended early and said so, with the line "JOB_RESULT skipped" and a reason, was stored as a success. The page showed a tick, the streak of failures was cleared, and the notice about a job that does not do its work never came. Seen on 26 December 2026 in the new cases, run against the code of that day.
- **Smallest change:** the runner for these scripts asks the reader of result lines that the built-in script jobs already use, and takes over one answer only: an explicit "skipped" with its reason.
- **Left out on purpose:** every other ending. A script that prints nothing, prints ordinary text, prints two result lines or says "failed" and ends with 0 is a success, as before. An ending other than 0 is a failure, whatever the script says. No script is changed by this: a script has to print the line itself.

### Summary of the change

JobScheduler.ts reads the result line of an own script and keeps the streak on a skip; the silence notice names a skipping job truthfully and uses the owner route that failure notices have. schedule-model.js shows a skipped run without the mark of a failure, and mobileOpsRoutes.ts gives the phone list the same words. PostUpdateMigrator.ts adds one line to the guide for agents, once. Tier 1, the lightest of the review levels: an existing value reaches one more runner, undone by a revert.

### Decision-point inventory

One. It rests on one exact line that the script itself prints, read by the parser that built-in jobs use. No free text is interpreted.

### 1. Over-block

None. Nothing is refused or held back.

### 2. Under-block

A script that ends early and prints nothing, or prints the line with anything in front of it, still counts as a success. The guide for agents now says how to print it. Both notices share the limit of one a day, so a job that stops right after a notice about skipping is reported as not running up to a day later.

### 3. Level-of-abstraction fit

Simplest sound route: the runner that starts these scripts, the one check that notices silence, and the one model behind the page.

### Framework generality

The change is in the scheduler and the dashboard. It is the same on every framework, claude-code, codex-cli or gemini-cli; a script job starts no session.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The claim is released and a planned repeat is closed as after any finished run. A skip clears neither the failure notice nor the time of the last success, so both still work on true facts.

### 6. External surfaces

Work, Schedule: the row, the opened job and the words after Run now; the list of jobs on the phone. The state of a job has one new optional field, lastSkipReason, cut openly at 200 characters and cleaned of secrets. The notice about a job whose last run skipped has its own words and goes to its owner session. This is more than the agent's own scripts: built-in script jobs and session jobs whose last run skipped get the same words, and their notice now goes to the owner or fallback session too. The person's conversation gets it only when no session can be reached. In that state jobs that rest on purpose appear there too, one line for each job and day; that is accepted, because then something bigger is wrong. An installation with no way to a person at all tries the sessions again every hour.

### 6b. Operator-surface quality

The row says in plain words that the run was skipped, how long ago and why. The word stands first, so it can be read on a phone where the row is cut. No code or id is shown: a reason such as garden-closed reads as words.

### 6c. Delight the user

Nobody has to wonder whether a tick was true or a red cross was serious.

1. Clear visual hierarchy: jobs that need a look stay on top; a skipped run stands calmly in its usual place.
2. One obvious next action: Run now is still the one filled button of the opened job.
3. Calm spacing and type: no new element, only words in the lines that are already there.
4. No internal ids or raw formatting: plain words, with the reason in brackets.
5. Polish matched across surfaces: phone and computer show the same words, and the list of runs uses its existing dashed mark.

The pictures show made-up jobs.

The list of jobs. Phone

- Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-list-390.png

![Before: The list of jobs. Phone](shots/script-job-can-say-skipped/before-list-390.png)

- After: upgrades/side-effects/shots/script-job-can-say-skipped/after-list-390.png

![After: The list of jobs. Phone](shots/script-job-can-say-skipped/after-list-390.png)

The list of jobs. Computer

- Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-list-1280.png

![Before: The list of jobs. Computer](shots/script-job-can-say-skipped/before-list-1280.png)

- After: upgrades/side-effects/shots/script-job-can-say-skipped/after-list-1280.png

![After: The list of jobs. Computer](shots/script-job-can-say-skipped/after-list-1280.png)

The opened job. Phone

- Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-sheet-390.png

![Before: The opened job. Phone](shots/script-job-can-say-skipped/before-sheet-390.png)

- After: upgrades/side-effects/shots/script-job-can-say-skipped/after-sheet-390.png

![After: The opened job. Phone](shots/script-job-can-say-skipped/after-sheet-390.png)

The opened job. Computer

- Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-sheet-1280.png

![Before: The opened job. Computer](shots/script-job-can-say-skipped/before-sheet-1280.png)

- After: upgrades/side-effects/shots/script-job-can-say-skipped/after-sheet-1280.png

![After: The opened job. Computer](shots/script-job-can-say-skipped/after-sheet-1280.png)

A job that failed twice and then skipped. Phone

- Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-failed-390.png

![Before: A job that failed twice and then skipped. Phone](shots/script-job-can-say-skipped/before-failed-390.png)

- After: upgrades/side-effects/shots/script-job-can-say-skipped/after-failed-390.png

![After: A job that failed twice and then skipped. Phone](shots/script-job-can-say-skipped/after-failed-390.png)

A job that failed twice and then skipped. Computer

- Before: upgrades/side-effects/shots/script-job-can-say-skipped/before-failed-1280.png

![Before: A job that failed twice and then skipped. Computer](shots/script-job-can-say-skipped/before-failed-1280.png)

- After: upgrades/side-effects/shots/script-job-can-say-skipped/after-failed-1280.png

![After: A job that failed twice and then skipped. Computer](shots/script-job-can-say-skipped/after-failed-1280.png)

### 7. Multi-machine posture

Each machine records its own runs, as before. The page shows each machine's own last result, now with the reason where a run was skipped.

### 8. Rollback cost

Revert the commit. The new field is optional and older code ignores it; "skipped" was already a known value.

### Conclusion

A run that left its work out is no longer written down as work done. The new cases start real small scripts through the real scheduler and read the stored state and the run record. The Schedule page was opened in Chrome with made-up jobs at 390 and 1280 pixels, before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The notice comes at most once a day for each job and ends with the next real success. A job that skips after failures sends no more failure reminders while it skips; the failure itself stays open until a real success. A job that worked until now gets no notice for a single skip; one that had already failed for longer gets the notice at its first skip. No timer or loop is added.

### Evidence pointers

tests/unit/JobScheduler-script-job.test.ts, tests/unit/job-continuity-alert.test.ts, tests/unit/console-schedule.test.ts, tests/unit/PostUpdateMigrator-scriptJobs.test.ts, tests/unit/mobile-native-ops-screens.test.ts, tests/e2e/mobile-native-ops-screens-alive.test.ts. The new cases start real small scripts through the real scheduler and read the stored state and the run record. The Schedule page was opened in Chrome with made-up jobs at 390 and 1280 pixels, before and after.

### Seen before

- **Searched:** every place that reads the last result of a job in the source, the dashboard and the commands, the reader of result lines, the notices about failures and about silence, all tests that name them, open pull requests and the history of the files.
- **Found:** built-in script jobs and session jobs can already be skipped, with the same rule for the streak of failures. The value is known to the state, the history and the other pages. Only the runner for the agent's own scripts never looked, and the Schedule page showed any skipped run with the cross of a failure.
- **Not a repeat:** the earlier work on result lines covered built-in jobs and left the agent's own scripts as they were.
- **Honest limit:** a script that ends early and says nothing still counts as a success. Most such scripts print no line at all, so treating silence as a fault would raise false alarms.

### Constitution check

One completed run, 113 standards, four possible points, all answered. One repair came after it: when no session can be reached, the person is told by the ordinary way. It restores what was there before the change and adds no rule.

- **A script that says "failed" and ends with 0 is still a success. Does that lose a refusal?** It is how these scripts were read before, and the change neither adds nor hides it. A script of an agent's own reports a failure by its exit code, and that is still always a failure. Taking over the word "failed" too would change how existing scripts are judged, which nobody has measured; it is left out openly and named in the record.
- **Can the limit of one notice a day hide a job that stops right after a notice about skipping?** For up to a day, yes, and the record says so. The owner session has then just been told that the job is not doing its work, so nobody believes it is. The limit is the existing one against repeated notices; a second limit would be more machinery for a few hours.
- **May the reason be cut at 200 characters?** The cut shows as an ellipsis at the end, and it applies to the short field for the page and the notice. The run record keeps the last part of the script's own output, where the line stands in full. No decision is made from the reason; it is only shown.
- **Is there proof through the real page and a real notice?** Not before the installation. The cases start real scripts through the real scheduler, and the pictures show the real page with made-up jobs. After the installation one real skipped run is looked at on the page; until then nothing here claims it.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 26 December 2026. Jobs and Projects read the meaning and the words, and Design Standards looked at the pictures, both on the same day and neither of them the author.

**Verdict:** PASS on the meaning and words, PASS on the pictures, PASS on the code

1. Only the explicit line counts. Every other ending of an own script stays as it was.
2. The streak of failures and the last error stay, and no success is noted.
3. The notice about a job whose last run skipped goes to the session that owns it, then to the fallback session, once a day. This also holds for built-in jobs, which is right.
4. The code reader found one fault in the first draft: a job that skipped once and then stopped running would have been reported as skipping for good. Now such a job is reported as not running once its last skip is itself overdue, with a case for it. The sentence was also made exact: the job has not done its work since a day, and its last run skipped it.
5. The author found while tracing that the first draft hid the word "skipped" on a phone, where the row is cut. The word now stands first.
6. The author also found that one new case could pass without the second attempt it was about. It now counts the attempts.
7. A second reader found that nobody would have been told when no session was running, while copies of the notice piled up every hour. Now the person is told instead, once a day, with two cases over 25 hours.
8. After a later look, a job that failed and then skipped says so in one short sentence, "skipped after 2 failed runs", on the page, in the headline and in the list of the phone. The code reader passed this last version too.
9. The test run of a change built on this one found the last fault: cutting the reason used a shared helper that refuses short limits, so every skip with a reason would have failed while it was saved. Now it is a plain cut that shows an ellipsis, with three new cases.

**Pictures reviewed (Design Standards):** before-list-390.png, after-list-390.png, before-sheet-390.png, after-sheet-390.png, before-list-1280.png, after-list-1280.png, before-sheet-1280.png and after-sheet-1280.png. Later also before-failed-390.png, after-failed-390.png, before-failed-1280.png and after-failed-1280.png.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts, src/server/mobileOpsRoutes.ts, src/core/types.ts, src/core/PostUpdateMigrator.ts, dashboard/console/schedule-model.js. Test file: tests/unit/JobScheduler-script-job.test.ts, tests/unit/job-continuity-alert.test.ts, tests/unit/console-schedule.test.ts, tests/unit/PostUpdateMigrator-scriptJobs.test.ts, tests/unit/mobile-native-ops-screens.test.ts, tests/e2e/mobile-native-ops-screens-alive.test.ts.

- **Harm removed.** A script job of the agent's own that ended early and said so, with the line "JOB_RESULT skipped" and a reason, was stored as a success. The page showed a tick, the streak of failures was cleared, and the notice about a job that does not do its work never came. Seen on 26 December 2026 in the new cases, run against the code of that day.
- **Smallest change.** The runner for these scripts asks the reader of result lines that the built-in script jobs already use, and takes over one answer only: an explicit "skipped" with its reason.
- **Left out on purpose.** Every other ending. A script that prints nothing, prints ordinary text, prints two result lines or says "failed" and ends with 0 is a success, as before. An ending other than 0 is a failure, whatever the script says. No script is changed by this: a script has to print the line itself.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a script that ends early without the line still counts as a success.
- **Failure.** A line that is not exactly right leaves the run a success, as before. If no session can be reached with the notice, it is tried again after an hour and the failed try is in the server log.
- **Does the server wait?** None. The output that is already at hand is read once more.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine records its own runs, as before. The page shows each machine's own last result, now with the reason where a run was skipped.
- **External surfaces.** Work, Schedule: the row, the opened job and the words after Run now; the list of jobs on the phone. The state of a job has one new optional field, lastSkipReason, cut openly at 200 characters and cleaned of secrets. The notice about a job whose last run skipped has its own words and goes to its owner session. This is more than the agent's own scripts: built-in script jobs and session jobs whose last run skipped get the same words, and their notice now goes to the owner or fallback session too. The person's conversation gets it only when no session can be reached. In that state jobs that rest on purpose appear there too, one line for each job and day; that is accepted, because then something bigger is wrong. An installation with no way to a person at all tries the sessions again every hour.
- **Rollback.** Revert the commit. The new field is optional and older code ignores it; "skipped" was already a known value.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that reads the last result of a job in the source, the dashboard and the commands, the reader of result lines, the notices about failures and about silence, all tests that name them, open pull requests and the history of the files.
- **Found:** built-in script jobs and session jobs can already be skipped, with the same rule for the streak of failures. The value is known to the state, the history and the other pages. Only the runner for the agent's own scripts never looked, and the Schedule page showed any skipped run with the cross of a failure.
- **Not a repeat:** the earlier work on result lines covered built-in jobs and left the agent's own scripts as they were.
- **Honest limit:** a script that ends early and says nothing still counts as a success. Most such scripts print no line at all, so treating silence as a fault would raise false alarms.

### Constitution check

One completed run, 113 standards, four possible points, all answered. One repair came after it: when no session can be reached, the person is told by the ordinary way. It restores what was there before the change and adds no rule.

- **A script that says "failed" and ends with 0 is still a success. Does that lose a refusal?** It is how these scripts were read before, and the change neither adds nor hides it. A script of an agent's own reports a failure by its exit code, and that is still always a failure. Taking over the word "failed" too would change how existing scripts are judged, which nobody has measured; it is left out openly and named in the record.
- **Can the limit of one notice a day hide a job that stops right after a notice about skipping?** For up to a day, yes, and the record says so. The owner session has then just been told that the job is not doing its work, so nobody believes it is. The limit is the existing one against repeated notices; a second limit would be more machinery for a few hours.
- **May the reason be cut at 200 characters?** The cut shows as an ellipsis at the end, and it applies to the short field for the page and the notice. The run record keeps the last part of the script's own output, where the line stands in full. No decision is made from the reason; it is only shown.
- **Is there proof through the real page and a real notice?** Not before the installation. The cases start real scripts through the real scheduler, and the pictures show the real page with made-up jobs. After the installation one real skipped run is looked at on the page; until then nothing here claims it.

### Framework generality

The change is in the scheduler and the dashboard. It is the same on every framework, claude-code, codex-cli or gemini-cli; a script job starts no session.

## Member: The run history tells a broken pre-flight check from one that found nothing to do

- **Harm:** a job can have a small check that runs first and says whether there is work. When that check itself broke, the run history on the Schedule page still said "nothing to do, by its pre-flight check". Seen five times between 21 and 26 December 2026, on four days: four times the check ended with an error code, once it was ended by a signal. Whoever read the page took a broken check for a quiet day.
- **Smallest change:** the record of a skipped run now carries the answer the scheduler already had: the check found no work, or it broke. The page says "nothing to do" only for the first.
- **Left out on purpose:** when a check counts as broken, how often it is tried again, and the notice after three broken checks in a row. No job is started or held back by this. The words for every other reason of a skip are the same.

### Summary of the change

JobScheduler.ts hands the answer of the check to the record and no longer keeps it in memory; SkipLedger.ts stores it; schedule-model.js picks the sentence by it. Tier 1, the lightest of the review levels: one optional field and two sentences, undone by a revert.

### Decision-point inventory

One. It rests on the exit code of the check, which the scheduler already uses for its notice. No text is interpreted.

### 1. Over-block

None. Nothing is refused or held back.

### 2. Under-block

A check that breaks and ends with 1, the agreed sign for no work, is still shown as nothing to do. Older records show the careful sentence even where the check had truly found no work.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that records skipped runs and the one model behind the page.

### Framework generality

The change is in the scheduler and the dashboard. It is the same on every framework, claude-code, codex-cli or gemini-cli; the check runs before any session is started.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The notice after three broken checks reads the same answer, now from the record. The order is the same as before: stored first, then the notice is considered.

### 6. External surfaces

Work, Schedule, the opened job, its list of runs: two new sentences for a skipped run. A record of a skipped run has one new optional field, noWork, and the existing read of these records hands it on.

### 6b. Operator-surface quality

The line says in plain words why the run did not start, names a check that failed, and claims nothing it does not know. No exit code or id is shown.

### 6c. Delight the user

Nobody has to ask why a job that should have worked was "idle" all day.

1. Clear visual hierarchy: the list of runs is unchanged, newest first.
2. One obvious next action: Run now is still the one filled button of the opened job.
3. Calm spacing and type: no new element, only the words of a line that is already there.
4. No internal ids or raw formatting: plain words, no exit code.
5. Polish matched across surfaces: phone and computer show the same sentence with the same dashed mark.

The pictures show made-up jobs.

The runs of a job. Phone

- Before: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/before-390.png

![Before: The runs of a job. Phone](shots/broken-preflight-check-is-not-idle/before-390.png)

- After: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/after-390.png

![After: The runs of a job. Phone](shots/broken-preflight-check-is-not-idle/after-390.png)

The runs of a job. Computer

- Before: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/before-1280.png

![Before: The runs of a job. Computer](shots/broken-preflight-check-is-not-idle/before-1280.png)

- After: upgrades/side-effects/shots/broken-preflight-check-is-not-idle/after-1280.png

![After: The runs of a job. Computer](shots/broken-preflight-check-is-not-idle/after-1280.png)

### 7. Multi-machine posture

Each machine writes its own record of skipped runs, as before. A machine with an older version leaves the new answer out, and the page then claims nothing about the work.

### 8. Rollback cost

Revert the commit. The new field is optional and older code ignores it.

### Conclusion

The history no longer calls a check a quiet day when its exit code shows that it broke. The new checks let the real scheduler run a real small check that finds no work and one that breaks, and read the stored record. The Schedule page was opened in Chrome with made-up jobs at 390 and 1280 pixels, before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or repeated action is added. The notice keeps its limit.

### Evidence pointers

tests/unit/console-schedule.test.ts, tests/unit/job-continuity-alert.test.ts, tests/unit/job-failure-alert-escalation.test.ts. The new checks let the real scheduler run a real small check that finds no work and one that breaks, and read the stored record. The Schedule page was opened in Chrome with made-up jobs at 390 and 1280 pixels, before and after.

### Seen before

- **Searched:** every place that writes or reads the record of a skipped run in the source, the dashboard, the commands and the tests; open pull requests and the history of the files.
- **Found:** the scheduler has told the two apart for its own notice since the notice was built, but kept the answer in its memory for the length of one call. The stored record had one word for both, and the page had one sentence for that word.
- **Not a repeat:** the change before this one gave a skipped run of a script its own words. It did not touch the pre-flight check.
- **Honest limit:** a check that breaks and happens to end with 1 still reads as "nothing to do". That is the agreed sign for "no work", in the scheduler as well.

### Constitution check

One completed run, 113 standards, three possible points, answered.

- **Is exit code 1 proof that there was no work?** It is the agreed sign for it, and nothing more is known. A check that breaks and happens to end with 1 still reads as "nothing to do". The limit stood in the record; now the conclusion and the text for users say it too.
- **Is the notice after three broken checks too late for a rare job?** That number is not touched here. This change makes every single broken check visible in the history at once, which it was not before.
- **Was a real failed check seen on the live page?** Not yet, and the record does not claim it. The scheduler was tested with a real check that breaks, the page with the record it writes. The first real case on the live page is looked at after the installation.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read all four source files and every caller on 26 December 2026.

**Verdict:** PASS on the code

**Looked at:** the answer now travels in the record itself, so nothing kept beside it can get out of step. An older record without the answer keeps the neutral words on the page and counts for the notice as before. Every other caller is unchanged.

**Pictures reviewed (Design Standards):** before-390.png, after-390.png, before-1280.png and after-1280.png. The first look asked for a clearer sentence: a check that is known to have failed is now called failed. The second look passed.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts, src/scheduler/SkipLedger.ts, src/core/types.ts, dashboard/console/schedule-model.js. Test file: tests/unit/console-schedule.test.ts, tests/unit/job-continuity-alert.test.ts, tests/unit/job-failure-alert-escalation.test.ts.

- **Harm removed.** A job can have a small check that runs first and says whether there is work. When that check itself broke, the run history on the Schedule page still said "nothing to do, by its pre-flight check". Seen five times between 21 and 26 December 2026, on four days: four times the check ended with an error code, once it was ended by a signal. Whoever read the page took a broken check for a quiet day.
- **Smallest change.** The record of a skipped run now carries the answer the scheduler already had: the check found no work, or it broke. The page says "nothing to do" only for the first.
- **Left out on purpose.** When a check counts as broken, how often it is tried again, and the notice after three broken checks in a row. No job is started or held back by this. The words for every other reason of a skip are the same.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a check that breaks and ends with 1 still reads as nothing to do.
- **Failure.** A record without the answer is read as "not known", and the page shows the careful sentence. Nothing else depends on it.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own record of skipped runs, as before. A machine with an older version leaves the new answer out, and the page then claims nothing about the work.
- **External surfaces.** Work, Schedule, the opened job, its list of runs: two new sentences for a skipped run. A record of a skipped run has one new optional field, noWork, and the existing read of these records hands it on.
- **Rollback.** Revert the commit. The new field is optional and older code ignores it.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that writes or reads the record of a skipped run in the source, the dashboard, the commands and the tests; open pull requests and the history of the files.
- **Found:** the scheduler has told the two apart for its own notice since the notice was built, but kept the answer in its memory for the length of one call. The stored record had one word for both, and the page had one sentence for that word.
- **Not a repeat:** the change before this one gave a skipped run of a script its own words. It did not touch the pre-flight check.
- **Honest limit:** a check that breaks and happens to end with 1 still reads as "nothing to do". That is the agreed sign for "no work", in the scheduler as well.

### Constitution check

One completed run, 113 standards, three possible points, answered.

- **Is exit code 1 proof that there was no work?** It is the agreed sign for it, and nothing more is known. A check that breaks and happens to end with 1 still reads as "nothing to do". The limit stood in the record; now the conclusion and the text for users say it too.
- **Is the notice after three broken checks too late for a rare job?** That number is not touched here. This change makes every single broken check visible in the history at once, which it was not before.
- **Was a real failed check seen on the live page?** Not yet, and the record does not claim it. The scheduler was tested with a real check that breaks, the page with the record it writes. The first real case on the live page is looked at after the installation.

### Framework generality

The change is in the scheduler and the dashboard. It is the same on every framework, claude-code, codex-cli or gemini-cli; the check runs before any session is started.

## Member: An unanswered request stays within reach

- **Harm:** the design standard had no rule for a request that is still open when its chat is read, folded or cleared from view. A page could follow every rule and still hide a decision that waits for an answer.
- **Smallest change:** one rule, DS-ACTION-12, with its entry in the list of rule numbers and the count in one test.
- **Left out on purpose:** every page. The rule describes how it should be and does not claim that the pages of today already do it. Which pages differ is named to their owner separately.

### Summary of the change

One rule is added to a document, with its number and the count in a test. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: the standard, where builders and reviewers look, not a check in one page.

### Framework generality

The rule holds for all surfaces, whatever framework an agent uses.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands beside DS-ACTION-10 and DS-ACTION-11 and repeats neither. New pages are reviewed against it from now on.

### 6. External surfaces

None. A document for builders and reviewers.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

Reviewers have a rule for requests that are still open. The standard now holds 74 rules, before it 73. The number of rules a machine checks stays at 29.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit/design-standard-parser.test.ts. The standard now holds 74 rules, before it 73. The number of rules a machine checks stays at 29.

### Seen before

- **Searched:** the rules about actions, above all DS-ACTION-10 and DS-ACTION-11, and the design paper on the front doors to work.
- **Found:** the paper decides on one list and one count. The two rules say what happens to an answered and to a changed item, not to one that is still open.
- **Extend:** the rule joins the same section and is checked by review like its neighbours.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. The rule fits the decision it names: one list of open requests and one count.
2. It does not clash with its two neighbours: an answered item stays away, and a changed one comes back.
3. A person can check it step by step.
4. Asked for by the reader and written here: the rule describes how it should be. It does not claim that today's pages already do it.

Tier 1. Runtime file: none; docs/DESIGN-STANDARD.md and docs/design/rule-ids.lock.json. Test file: tests/unit/design-standard-parser.test.ts.

- **Harm removed.** The design standard had no rule for a request that is still open when its chat is read, folded or cleared from view. A page could follow every rule and still hide a decision that waits for an answer.
- **Smallest change.** One rule, DS-ACTION-12, with its entry in the list of rule numbers and the count in one test.
- **Left out on purpose.** Every page. The rule describes how it should be and does not claim that the pages of today already do it. Which pages differ is named to their owner separately.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** Nothing that runs can fail. If the rule were written in a wrong form, the test that reads the standard would say so.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None. A document for builders and reviewers.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** the rules about actions, above all DS-ACTION-10 and DS-ACTION-11, and the design paper on the front doors to work.
- **Found:** the paper decides on one list and one count. The two rules say what happens to an answered and to a changed item, not to one that is still open.
- **Extend:** the rule joins the same section and is checked by review like its neighbours.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Framework generality

The rule holds for all surfaces, whatever framework an agent uses.
