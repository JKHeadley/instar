# Side-Effects Review — Group: your job priority survives an update, and a stuck backup says why

**Version / slug:** `group-own-choice-stays-and-reason-named`

**Change class:** correction — corrects: observed: reports (889fafc5, dafc9eae) of 23 and 25 December 2026 of a priority set by the owner that the next update replaced by the shipped one; reports (499cb480, dc4ed4b0, e9769955, e4cff0aa) of 18 to 25 December 2026 of a git backup that stood still for a week while the notice advised the command that had just been refused — surface: the priority of a built-in job and the notice about a stuck git backup

1. **Harm, one per member:** (1) At every update the priority of each built-in job was written anew from the template. A priority the owner had set was lost without a word. (2) When the folder of an agent stands on no branch in git, the agent tries to go back to its branch by itself. When git refused, the notice only said that it had not worked and advised the very command that had just been refused. The backup stood still for days and nobody saw why.
2. **Smallest change:** (1) The installer remembers the shipped priority beside the job, as it already does for the time of a job, and keeps a value that differs from it. (2) The notice names the kind of refusal for each branch that was tried, and the step that fits it.
3. **Left out:** (1) the other fields of a job, jobs of the owner, and the running of jobs. (2) what the agent tries and in which order, the skipped backup, and every file. Nothing is forced and nothing is put aside.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Priorities that were already lost do not come back | group-own-choice-stays-and-reason-named.md | upgrades/side-effects/own-choice-stays-and-reason-named.eli16.md |
| What the agent tries, and in which order, stays the same | group-own-choice-stays-and-reason-named.md | upgrades/side-effects/own-choice-stays-and-reason-named.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A priority that an earlier update has already replaced does not come back; the owner sets it once more. A refusal of a kind that is not known is called "other reason", and the notice points to the log of the server.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A job the owner has not touched follows the new shipped priority. The full words of git stay in the log; the notice names no path.
6. **External surfaces:** one more field, shippedPriority, in the file of a built-in job; the words of one notice.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Neither change depends on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The priority: without the repair 23 of 27 cases of the test file pass and exactly the four planned ones fail; with it all 398 cases of the 31 named files pass (334 unit, 43 integration, 21 end to end), none skipped.
- The notice: without the repair 4 of 8 cases of the test file pass and exactly the four planned ones fail; with it all 813 cases of the 44 named files that run pass (509 unit, 114 integration, 190 end to end), 2 are switched off in main itself.

## 6b. Operator-surface quality

The words of one notice, and no new button.

## 6c. Delight the user

A choice of the owner stays, and one notice says what is wrong.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The backup tries the same two branches once each, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the priority, one for the notice.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A priority the owner set for a built-in job survives an update

- **Harm:** at every update the priority of each built-in job is written anew from the template. A priority the owner has set is lost without a word.
- **Smallest change:** the installer remembers the shipped priority beside the job, as it already does for the schedule, and keeps a value that differs from it.
- **Left out on purpose:** the other fields of a job, jobs of the owner, and the running of jobs.

### Summary of the change

shippedPriority is carried in the manifest beside shippedSchedule. A valid priority that differs from the last shipped one is kept. For the first upgrade the last shipped value comes from the installed Markdown, read before it is replaced. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing new; a template with an invalid priority was refused before as well.

### 2. Under-block

Other fields that the owner may change and that are not remembered are not part of this change. When the owner copies a built-in job for themselves, the remembered value stays in the file without effect.

### 3. Level-of-abstraction fit

Simplest sound route: the installer, the one place that writes these files.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The kept schedule, the switch for on and off, and the thinking mode are read as before; the new part stands last, so an unreadable old text cannot lose them.

### 6. External surfaces

None on a page. The job runs with the priority the owner chose.

### 7. Multi-machine posture

Every machine keeps its own job files, as before, because each installs its own version and may run other jobs; the remembered value belongs to the file beside it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One field follows the rule that the schedule already follows. Six reports in seven days, the last on 23 and 25 December 2026. Priorities that earlier updates already replaced do not come back; the owner sets them once more, then they stay.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The remembered value is written anew at every update.

### Evidence pointers

tests/unit/scheduler/InstallBuiltinJobs.test.ts. Six reports in seven days, the last on 23 and 25 December 2026. Priorities that earlier updates already replaced do not come back; the owner sets them once more, then they stay.

### Seen before

- **Searched:** the installer, the reader of the job files, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the schedule of a job is already kept in this way (shippedSchedule); the priority was left out.
- **Differs:** at the first update the old value is read from the installed job text, before that text is replaced.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Always a multi-machine entity: why does every machine keep its own job files?** That is so today and is not changed here. The value remembered is the one that the installed version of this very machine shipped. Two machines may run different versions during an update, so a shared value would be wrong on one of them. It therefore stands in the same file as the priority it belongs to.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order and chose the rule, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The old job text is read before the new one is written; before, it was written first and the old value was gone.
2. The new part stands last in its block. If the old text cannot be read, what was read before it (on or off, schedule, thinking mode) stays.
3. An invalid saved priority falls back to the shipped one; an invalid template is refused as before and leaves the saved file alone.
4. An unedited job follows a new default, before and after the first update; a test asks for both.

Tier 1. Runtime file: src/scheduler/InstallBuiltinJobs.ts, src/scheduler/AgentMdJobLoader.ts, src/scheduler/buildPerSlugManifest.ts. Test file: tests/unit/scheduler/InstallBuiltinJobs.test.ts.

- **Harm removed.** At every update the priority of each built-in job is written anew from the template. A priority the owner has set is lost without a word.
- **Smallest change.** The installer remembers the shipped priority beside the job, as it already does for the schedule, and keeps a value that differs from it.
- **Left out on purpose.** The other fields of a job, jobs of the owner, and the running of jobs.
- **Over-block and under-block.** A priority changed by mistake stays too, until somebody changes it back.
- **Failure.** If the old job file cannot be read, or an old value is unknown, the shipped priority is used once, as today.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine keeps its own job files, as before, because each installs its own version and may run other jobs; the remembered value belongs to the file beside it.
- **External surfaces.** None on a page. The job runs with the priority the owner chose.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the installer, the reader of the job files, the reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the schedule of a job is already kept in this way (shippedSchedule); the priority was left out.
- **Differs:** at the first update the old value is read from the installed job text, before that text is replaced.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Always a multi-machine entity: why does every machine keep its own job files?** That is so today and is not changed here. The value remembered is the one that the installed version of this very machine shipped. Two machines may run different versions during an update, so a shared value would be wrong on one of them. It therefore stands in the same file as the priority it belongs to.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The notice about a stuck git backup says why

- **Harm:** sometimes the folder of an agent stands on no branch in git. The agent then tries to go back to its branch by itself. When git refuses, the notice only says that it did not work and advises the very command that was just refused. The backup stands still for days and nobody sees why.
- **Smallest change:** the notice names the kind of refusal for each branch it tried, and the step that fits it.
- **Left out on purpose:** what the agent tries and in which order, the skipped backup, and every file. Nothing is forced and nothing is put aside.

### Summary of the change

The detached-HEAD branch of GitSync.sync collects both checkout refusals, maps each to a kind with a next step, and logs both texts. LC_ALL=C only for these two calls. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

This does not repair the agent that has stood still since 18 December; there is no checked way to answer its reports. It installs every update by itself, so it gets the reason and the step with this one; its next reports are watched. An agent whose folder has changed files stays without a backup until the agent has dealt with the reason.

### 3. Level-of-abstraction fit

Simplest sound route: the place that tries to return to the branch and knows both answers.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

S1001 changes how files are staged in the same file; both join cleanly. The shared helper for git calls stays as it is.

### 6. External surfaces

The text of one notice about the git backup.

### 7. Multi-machine posture

Each machine backs up its own folder, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A notice with the reason can be acted on; a forced switch would be a risk for the work of the owner. Four reports between 18 and 25 December 2026 from one agent. One counts 10 such notices, a later one 16, the newest five more; the counts may overlap. All carry the same sentence.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No state is kept.

### Evidence pointers

tests/unit/git-sync-push-upstream.test.ts. Four reports between 18 and 25 December 2026 from one agent. One counts 10 such notices, a later one 16, the newest five more; the counts may overlap. All carry the same sentence.

### Seen before

- **Searched:** every place that handles a folder without a branch, the reports of the last week, open changes to the backup, and what has landed on it.
- **Found:** the reason for the first branch was thrown away, the one for the second stood only in the log.
- **Differs:** no new way to repair the state; without knowing which branch owns the work, a forced switch could lose changes.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is a person asked to do work the agent should do?** No, but the first text of this record sounded like it, and it is corrected. The notice stands in the fault list the agent reads; all four reports were written by the agent itself from this list. Until now it had no reason in hand and could only report the same sentence again. With the reason it can act: keep its changed files, use the right branch, or look at the other folder. The server does not force the switch by itself, because that could lose work.

### Second-pass review

**Reviewer:** Increasing Throughput. It wrote the order and took one part out of the final form, so this is not an independent reading. The independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The agent tries the same two branches in the same order and stops at the first that works. Nothing is forced, put aside or created.
2. The notice carries only fixed words. Names of files and folders stay in the log of the server.
3. The language is fixed for these two calls only, so the kinds are recognised on machines with another language too. What is not recognised is called other.
4. The shared helper for git calls is untouched, so all other calls run as before.

Tier 1. Runtime file: src/core/GitSync.ts. Test file: tests/unit/git-sync-push-upstream.test.ts.

- **Harm removed.** Sometimes the folder of an agent stands on no branch in git. The agent then tries to go back to its branch by itself. When git refuses, the notice only says that it did not work and advises the very command that was just refused. The backup stands still for days and nobody sees why.
- **Smallest change.** The notice names the kind of refusal for each branch it tried, and the step that fits it.
- **Left out on purpose.** What the agent tries and in which order, the skipped backup, and every file. Nothing is forced and nothing is put aside.
- **Over-block and under-block.** The notice is a little longer.
- **Failure.** A refusal the agent does not know is called other, and the log has the full text.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine backs up its own folder, as before.
- **External surfaces.** The text of one notice about the git backup.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that handles a folder without a branch, the reports of the last week, open changes to the backup, and what has landed on it.
- **Found:** the reason for the first branch was thrown away, the one for the second stood only in the log.
- **Differs:** no new way to repair the state; without knowing which branch owns the work, a forced switch could lose changes.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is a person asked to do work the agent should do?** No, but the first text of this record sounded like it, and it is corrected. The notice stands in the fault list the agent reads; all four reports were written by the agent itself from this list. Until now it had no reason in hand and could only report the same sentence again. With the reason it can act: keep its changed files, use the right branch, or look at the other folder. The server does not force the switch by itself, because that could lose work.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
