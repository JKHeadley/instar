# Side-Effects Review — Group: a review after midnight sees the evening, a job that cannot run is not counted as healthy, and the spare copy is kept

**Version / slug:** `group-a-review-after-midnight-sees-the-evening`

**Change class:** correction — corrects: observed: a review of recent work just after midnight saw only the new day and missed the work of the hours before, reported on 24 December 2026; a summary counted a supervisor as healthy because it had no recorded failures, although the job list showed that it was inactive; since 23 December 2026 every checked copy of the running version was refused with verify:manifest — surface: the list of recent activity an agent reads before it decides what to remember and the category report about the scheduled jobs and after an update the machine has a local copy from which a damaged install can be restored

1. **Harm, one per member:** (1) A review of recent work just after midnight saw only the new day of activity and missed the work of the hours before. Reported on 24 December 2026. (2) A summary counted a supervisor as healthy because it had no recorded failures, although the job list showed that it was inactive. Reported on 26 November 2026. (3) After an update each machine keeps a checked copy of the version it runs, so that a damaged install can be repaired without a download. Since 23 December 2026 every such copy was refused: an install made with stricter permissions has links with another permission number than the copy gets.
2. **Smallest change:** (1) The review reads the days that the last four hours cover and shares the existing reading limit between them; an update replaces the two exact old instructions. (2) Both reports use the same check to find out how each job can run, and only a job that can run is counted as healthy. (3) The permission number of a link is no longer part of the comparison, one line.
3. **Left out:** (1) the schedule, the limits on how much the agent reads, and instructions that somebody has changed. (2) Schedules, past results, disabled jobs and the choice of how a job runs. (3) The time limit of a pass, the folders left by earlier passes that were broken off, and the installer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The review of recent work reads the days that the last four hours cover | group-a-review-after-midnight-sees-the-evening.md | upgrades/side-effects/a-review-after-midnight-sees-the-evening.eli16.md |
| The category report uses the same runner as the job list before it counts a job as healthy | group-a-review-after-midnight-sees-the-evening.md | upgrades/side-effects/a-review-after-midnight-sees-the-evening.eli16.md |
| The permission number of a link no longer stops the checked copy of the running version | group-a-review-after-midnight-sees-the-evening.md | upgrades/side-effects/a-review-after-midnight-sees-the-evening.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Review instructions that somebody has changed do not receive the automatic replacement.
2. **Under-block:** The earlier day is read only for the space that is left, so the reading limit stays as it was. While nobody can tell whether a job can run, it is counted neither as healthy nor as failing, so the two counts can add up to less than the total. A link whose own permission number differs is no longer noticed. The system does not use that number when it follows a link.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The updater changes only the text of a recognized job of the same kind. The report uses the scheduler of the machine that answers and starts no check elsewhere. Once a new copy is verified, the older copy made in the same way is removed, as designed. Copies made by hand are never touched.
6. **External surfaces:** the agent sees recent activity in time order, also across midnight; The category report names the runner of each job, and its healthy count is right.; The route that shows the kept copy can name one again..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. An update replaces the exact old instructions of the review; after a revert the new instructions stay where they are and go on working.

## Framework generality

The review of recent work, the category report and the checked copy of the running version are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The review after midnight: without the repair exactly the five planned of 14 cases fail; with it all 472 cases of the 45 named files pass (329 unit, 125 integration, 18 end to end), none skipped.
- The job report: without the repair exactly the one planned of 12 cases fails; with it all 426 cases of the 22 named files pass (363 unit, 37 integration, 26 end to end).
- The checked copy: without the repair exactly the one planned of 77 cases fails; with it all 122 cases of the 6 named files pass (116 unit, 3 integration, 3 end to end).

## 6b. Operator-surface quality

No new button or page. The category report has one more field for each job.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the review after midnight, with three possible points that are answered in its record, one for the job report, with one possible point that is answered in its record, one for the checked copy, with two possible points about the wording that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A review after midnight sees the evening

- **Harm:** A review just after midnight saw only the new day of activity and missed work from the previous few hours. Reported on 24 December 2026.
- **Smallest change:** Read the days covered by the last four hours and share the existing sample limit between them.
- **Left out on purpose:** The schedule, the limits on how much the agent reads and any customized review instructions stay in place.

### Summary of the change

Both prompts derive distinct UTC dates and filter by timestamp. migrateLegacyDefaultJobs recognizes the port-normalized SHA256 values of both previous reflection prompts and requires matching execution types. Tier 1.

### Decision-point inventory

The time window and the shared sample limit both apply.

### 1. Over-block

A customized prompt does not receive this automatic replacement.

### 2. Under-block

Taking the earlier file only for the remaining space keeps the original reading limit.

### 3. Level-of-abstraction fit

Simplest sound route: The review selects its sample. The activity writer already uses the right dates.

### Framework generality

The same review instructions serve all supported session programs.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The updater changes only the execution text of a recognized job of the same kind.

### 6. External surfaces

The agent sees recent activity in time order before deciding what to remember.

### 7. Multi-machine posture

The review reads local activity using the same universal dates the writer uses. It never combines records from different machines.

### 8. Rollback cost

Revert the commit. An installed job that was already corrected keeps its text, which goes on working without the new code. No state repair.

### Conclusion

Midnight no longer cuts the review short by itself. The report of 24 December 2026 described a review starting just after midnight that missed the preceding part of its four-hour window.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/unit/reflection-trigger-activity-digest.test.ts. The report of 24 December 2026 described a review starting just after midnight that missed the preceding part of its four-hour window.

### Seen before

- **Searched:** I checked how daily files are named, both shipped review instructions, the updater, earlier versions and pending changes.
- **Found:** The files change at midnight in universal time. Both instructions chose only the newest file. Two earlier standard instructions can remain on installed agents.
- **Differs:** The built-in job is refreshed on update. Older saved jobs need an exact match against either of the two shipped texts.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is the window of four hours a fixed border without a reason?** This change does not set it. The job runs every four hours and has always promised the last four hours; the change makes that promise true around midnight.
- **Can the limit of 500 lines leave out work inside the window?** Yes, as before, and the record says so. This change neither raises nor lowers it. It only makes sure that the sample is not cut at midnight as well. Telling the reviewer that the sample was full would be a change of its own.
- **Is a revert really enough to undo it?** For the code, yes. An installed job that was already corrected keeps the corrected text after a revert, which still works, because it needs nothing from the new code. The section about undoing now says that.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 30e6fa20 and again at 9bc1a059, where one entry of a list was moved. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The window is yesterday before today, each file once, with both borders inside.
2. A job is replaced only when its text is exactly one of the two shipped ones and it is a job of the same kind. The reader computed the checksums independently.
3. An unreadable file ends in the warning, not in "quiet". Entries that are all older than four hours give an empty list without a warning, because the log was readable.
4. Known limit, as before: the sample ends at 500 lines, and on a busy agent that can be less than four hours.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates/jobs/instar/reflection-trigger.md. Test file: tests/unit/reflection-trigger-activity-digest.test.ts.

- **Harm removed.** A review just after midnight saw only the new day of activity and missed work from the previous few hours. Reported on 24 December 2026.
- **Smallest change.** Read the days covered by the last four hours and share the existing sample limit between them.
- **Left out on purpose.** The schedule, the limits on how much the agent reads and any customized review instructions stay in place.
- **Over-block and under-block.** An especially busy period can still fill the sample before the review reaches midnight.
- **Failure.** The review warns the agent if it cannot read any usable records.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review reads local activity using the same universal dates the writer uses. It never combines records from different machines.
- **External surfaces.** The agent sees recent activity in time order before deciding what to remember.
- **Rollback.** Revert the commit. An installed job that was already corrected keeps its text, which goes on working without the new code. No state repair.

### Seen before

- **Searched:** I checked how daily files are named, both shipped review instructions, the updater, earlier versions and pending changes.
- **Found:** The files change at midnight in universal time. Both instructions chose only the newest file. Two earlier standard instructions can remain on installed agents.
- **Differs:** The built-in job is refreshed on update. Older saved jobs need an exact match against either of the two shipped texts.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is the window of four hours a fixed border without a reason?** This change does not set it. The job runs every four hours and has always promised the last four hours; the change makes that promise true around midnight.
- **Can the limit of 500 lines leave out work inside the window?** Yes, as before, and the record says so. This change neither raises nor lowers it. It only makes sure that the sample is not cut at midnight as well. Telling the reviewer that the sample was full would be a change of its own.
- **Is a revert really enough to undo it?** For the code, yes. An installed job that was already corrected keeps the corrected text after a revert, which still works, because it needs nothing from the new code. The section about undoing now says that.

### Framework generality

The same review instructions serve all supported session programs.

## Member: A job that cannot run is not counted as healthy

- **Harm:** A summary counted a supervisor as healthy because it had no recorded failures, although the job list showed that it was inactive. Reported on 26 November 2026.
- **Smallest change:** Use the same check in both reports to find out how each job can run before counting it as healthy.
- **Left out on purpose:** The change leaves schedules, past results, disabled jobs and the choice of how to run a job alone.

### Summary of the change

Both GET routes call jobRunner. The category summary excludes inactive and census-unavailable runners from healthy and excludes census-unavailable from failing. Historical state remains visible. Tier 1.

### Decision-point inventory

An enabled job needs an available way to run and no consecutive failures to count as healthy.

### 1. Over-block

A regular session fallback remains eligible for a healthy result.

### 2. Under-block

An unavailable reading cannot give a job a healthy result.

### 3. Level-of-abstraction fit

Simplest sound route: Both answers come from the same server and can use one decision about the runner.

### Framework generality

All session programs read the same report. Jobs that can run in an ordinary session still count as available.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A disabled job stays out of the healthy count. The summary still uses the recorded results of jobs with known availability.

### 6. External surfaces

The category report shows how each job can run and gives a corrected healthy count.

### 7. Multi-machine posture

The report uses the scheduler on the machine answering the request. It does not start a check on another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The summary no longer treats a lack of failures as proof that the supervisor can run. The report of 26 November 2026 described a disagreement between the detailed list and the category summary about an inactive supervisor.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/integration/jobs-pool-scope.test.ts. The report of 26 November 2026 described a disagreement between the detailed list and the category summary about an inactive supervisor.

### Seen before

- **Searched:** I compared the job list, the category summary, the scheduler decision for the supervisor and pending edits to the route.
- **Found:** The summary checked only whether the job was enabled and had no consecutive failures. The list already showed whether anything could run it.
- **Differs:** Some jobs can switch back to a regular session. The inactive supervisor has no such fallback.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Does "healthy" still say more than is known?** The count has always meant "switched on and without failures in a row". This change takes away the case that was seen to be wrong, a job that nothing can run. A job that is late or has never run is shown by its own times in the same report. Giving the word a wider meaning would be a change of its own.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at ed32bc57. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The job list gives the same runner as before; the decision only moved into one function.
2. Inactive is no longer healthy; unknown is neither healthy nor failing, and earlier failures stay readable.
3. Healthy, failing and disabled no longer add up to the total. An inactive or unknown job is in none of them; the reader finds it by its runner.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/jobs-pool-scope.test.ts.

- **Harm removed.** A summary counted a supervisor as healthy because it had no recorded failures, although the job list showed that it was inactive. Reported on 26 November 2026.
- **Smallest change.** Use the same check in both reports to find out how each job can run before counting it as healthy.
- **Left out on purpose.** The change leaves schedules, past results, disabled jobs and the choice of how to run a job alone.
- **Over-block and under-block.** An unknown job can make the healthy and failing counts add up to less than the total.
- **Failure.** When the service cannot determine availability, the report keeps the history and leaves current health undecided.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The report uses the scheduler on the machine answering the request. It does not start a check on another machine.
- **External surfaces.** The category report shows how each job can run and gives a corrected healthy count.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I compared the job list, the category summary, the scheduler decision for the supervisor and pending edits to the route.
- **Found:** The summary checked only whether the job was enabled and had no consecutive failures. The list already showed whether anything could run it.
- **Differs:** Some jobs can switch back to a regular session. The inactive supervisor has no such fallback.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Does "healthy" still say more than is known?** The count has always meant "switched on and without failures in a row". This change takes away the case that was seen to be wrong, a job that nothing can run. A job that is late or has never run is shown by its own times in the same report. Giving the word a wider meaning would be a change of its own.

### Framework generality

All session programs read the same report. Jobs that can run in an ordinary session still count as available.

## Member: The spare copy of the running version is kept

Tier 1. Files: src/core/HeldInServiceCopy.ts, tests/unit/held-in-service-copy.test.ts, upgrades/next/held-copy-links.md (release note).

- **Harm removed.** No machine whose install was made under a strict umask ever got its checked copy. Each attempt copied the whole install and threw it away.
- **Smallest change.** The permission number of a link is no longer part of the comparison. One line.
- **Left out on purpose.** The time limit of a pass. Staging folders left by earlier passes that were broken off. The installer, which may keep its strict umask.

### Review

- **Over-block.** Removed: a copy that is right was refused.
- **Under-block.** What is no longer noticed: a link whose own permission number differs. On macOS the system does not use it when a link is followed, on Linux it is always the same. The target of a link is still compared, and it must still exist inside the copy; the test holds both sides.
- **Files and folders.** Their permissions are compared as before.
- **Copies that already exist.** Both sides of a comparison are always read anew; no stored value is compared, so nothing has to be converted.
- **Layer and authority.** See docs/signal-vs-authority.md. No new authority. The check still decides alone whether a copy may be published.
- **Interactions.** Once a new copy is verified, the older copy this module made is removed, as designed. Copies made by hand are never touched.
- **External surfaces.** None. The route that shows the held copy now names one.
- **Multi-machine posture.** Machine-local by design: each machine copies its own install.
- **Migration.** None.
- **Rollback.** Revert the commit. A copy already made stays on disk, and the restore can still use it, since the restore asks for the version and the program file, not for this comparison. The old check would call that copy a conflict and make no new one until the next version.

### Seen before

- **Searched:** the reasons in the record of the passes, and the tests of the module.
- **Found:** the same comparison was once refused because of an ignore file in the install folder; that file is left out since then.
- **Differs:** that was an extra file, this is a property of links.

### Constitution check

One run on the full text, 112 standards, two findings, both about the wording and both answered above.

- **Bug-Fix Evidence Bar.** The release note said the copy is made again, which nobody has seen on a running server yet. It now says what is proven: this reason to refuse is gone.
- **Side-Effects Review Gate.** The rollback line did not say what the old check does with a copy made meanwhile. It does now.

### Framework generality

The copy is the same for claude-code, codex-cli and gemini-cli; which program runs in a session makes no difference to it.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
