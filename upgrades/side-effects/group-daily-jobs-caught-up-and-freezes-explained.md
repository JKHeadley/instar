# Side-Effects Review — Group: daily jobs are caught up, and freezes are explained

**Version / slug:** `group-daily-jobs-caught-up-and-freezes-explained`

**Change class:** correction — corrects: observed: three reports of 22 and 23 December describe daily jobs that lost their run to a server restart at the scheduled time and waited a whole day; and on 2026-12-24 in 115 of 129 server freezes the step named in the log filled less than half of the freeze — surface: job scheduler, catch-up after a start, and the log line about a server freeze

1. **Harm, one per member:** (1) Three reports of 22 and 23 December say that a daily job lost its run because the server restarted at its scheduled time, and waited until the next day; nobody was told. (2) On 24 December 2026, between 06:08 and 10:00 Pacific, one server froze 129 times, 262 seconds in all. In 115 of these freezes, 231 seconds, the step named in the log filled less than half of the freeze, so the line pointed to the wrong repair.
2. **Smallest change:** after a start, a job whose scheduled time passed and whose next time is more than an hour away runs at once; the steps that are measured already are also added up by name for the frozen stretch, and the same log line shows the processor time and the three largest sums.
3. **Left out:** a stored waiting line for jobs, a message about a lost run, the repeat of a job that ran and failed; any repair of a freeze, a profiler, a new page, setting or log file. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A job whose time passed and whose next one is more than an hour away runs after the start | group-daily-jobs-caught-up-and-freezes-explained.md | upgrades/side-effects/daily-jobs-caught-up-and-freezes-explained.eli16.md |
| Measured steps are added up by name for the frozen stretch | group-daily-jobs-caught-up-and-freezes-explained.md | upgrades/side-effects/daily-jobs-caught-up-and-freezes-explained.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One decides which jobs were missed after a start, the other describes a freeze in the log.
- **Which setting removes it?** None. A job that must run only at its exact minute has the catch-up policy `skip`.

## Side-effects questions

1. **Over-block:** none. Nothing is refused or delayed.
2. **Under-block:** a job that runs once an hour or more often still waits for its next time, and a job that ran and failed is not repeated here. Work outside the named steps still has no name in the freeze line.
3. **Level of abstraction:** the first rule stands in the method that already decides which jobs were missed; the sums sit next to the measurement of the longest step.
4. **Signal vs authority:** the scheduler decides about its own jobs, as before. The sums have no authority. See docs/signal-vs-authority.md.
5. **Interactions:** `src/core/eventLoopSpans.ts` is entered in the list of files left out of the Stage B evidence, because the recorder of blocking calls now reads it. The pause after a start, the order by priority, the limit of jobs at the same time, the quota brake and the job gates apply to a caught-up job as to every other. Sums can overlap: a program started inside a request counts for both, and the awareness text says so.
6. **External surfaces:** a caught-up job does what it does on its schedule, once. The freeze line gets more words at its end, also in the field "detail" on /health for signed-in readers.
7. **Multi-machine posture:** the machine that runs the jobs decides, as before; the claim that keeps two machines from running the same job is not touched. Each server describes its own freezes.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

Framework-agnostic: neither member has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: at most one run for each job at a start, only for a scheduled time that passed since its last run; the run itself moves the last run forward. The timer that adds up the times starts nothing and sends nothing.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one run for each job at a start; the freeze member only adds up times that are measured already.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #5007 changed the same scheduler method so that a job is caught up only when a scheduled time passed; #4611, #5032 and #5035 name the longest step of a freeze, the hour and memory cleaning.
- **Differs:** the lost run is the opposite fault of the runs corrected before; the freeze line now covers the whole freeze and not only its longest step.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Missed jobs: three advisory findings, no change to the code; the hour separates jobs that come back soon by themselves from jobs that lose half a day or more. Freeze line: four points, two of them correct and changed: duration, processor time and sums cover the same stretch, and every step counts.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A daily job runs after a restart at its time

Three reports of 22 and 23 December say that a daily job lost its run because the server restarted at its scheduled time, and waited until the next day; nobody was told.
After a start, a job whose scheduled time passed and whose next time is more than an hour away now runs at once.
Left out: a stored waiting line for jobs, a new message about a lost run, a setting, and the repeat of a job that ran and failed.

### Summary of the change

Tier 1. In `src/scheduler/JobScheduler.ts` the search for missed jobs after a start gets one more condition: the next scheduled time is more than an hour away. As before, a scheduled time must also have passed since the last run. This is not only for daily jobs: every job whose next time is more than an hour away is meant, so also one that runs every two, four or six hours.

### Decision-point inventory

One: does this job count as missed after a start. Before: more than 1.5 intervals since the last run and a scheduled time passed. Now: more than 1.5 intervals or a next time more than an hour away, and a scheduled time passed.

### 1. Over-block

Nothing is blocked. A job may now run a little later than its time instead of not on that day. A job that must run only at its exact minute has the catch-up policy `skip`, where the job uses one.

### 1b. Simplest robust route

Dropping the 1.5 test would be shorter, but then every job whose minute fell into the restart would start at once, also those that run every few minutes. Storing the waiting line would need a new file and its repair. No setting exists for this.

### 2. Under-block

A job that runs once an hour or more often still waits for its next time. A job that ran at its time and failed is not repeated here; its own retry does that. A daily job that a gate held back is asked again after each start on that day.

### 3. Level-of-abstraction fit

The rule stands in the method that already decides which jobs were missed.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the scheduler decides about its own jobs. No authority changes.

### 4b. Judgment-point check

No judgment by a model is added. The rule compares times.

### 5. Interactions

The pause after a start, the order by priority, the limit of jobs at the same time, the quota brake and the job gates apply to a caught-up job as to every other. After a machine takes over, a missed job goes through its catch-up policy, as before; a daily job can now be among them.

### 6. External surfaces

A caught-up job does what it does on its schedule, once.

### 6b. Operator-surface quality

No screen changes. The job's history shows the run on the day it belongs to.

### 6c. Delight the user

The morning report comes in the morning.

### 7. Multi-machine posture

The machine that runs the jobs decides, as before. The claim that keeps two machines from running the same job is not touched.

### 8. Rollback cost

A revert. Nothing is stored.

### Self-action

Bounded: at most one run for each job at a start, only when a scheduled time passed since its last run; the run itself moves the last run forward.

### Related work

#5007 changed the same method on 23 December so that a job is caught up only when a scheduled time passed. That condition stays and also guards the new one.

### Seen before

Yes: the method was corrected before for jobs that ran too early or again after their day. This is the opposite fault, a run that was lost.

### Class-Closure Declaration

unbounded-self-action: closed for this path, one run at a start and only for a scheduled time that passed.

### Tests

Three unit cases: a daily job whose time fell into a restart runs at once; a daily job that did run at its time does not run again; a half-hourly job waits for its next time. No integration or e2e test is added: no route, setting or stored format changes.

### Constitution check

One run at 10:14 Pacific on 24 December on the side-effects record, 112 standards, three advisory findings, no change to the code made.

- **"Judgment Within Floors", the hour:** an hourly job that lost its minute can wait up to an hour, as before this change. The hour separates jobs that come back soon by themselves from jobs that lose half a day or more. Without it every frequent job whose minute fell into a restart would start at the same moment.
- **"Capacity Safety", repeated restarts:** a start, and also a start that fails, writes the time of the last run at once, so the next restart finds nothing missed. Only a job that its gate held back is asked again, which runs the gate's own short check and nothing more.
- **"Bug-Fix Evidence Bar", unit cases only:** the cases go through the scheduler's real start, with a stored last run and a set clock, which is the path of a server start. After the installation the job history of the machines is read for caught-up runs.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 10:14 on 24 December. It passed the code and wanted no change to it. It checked that a job that ran at its time is not started again, that jobs that never ran keep their own rule, and that the way after a change of the machine in charge is untouched. It asked that this record say that the condition holds for every job whose next time is more than an hour away, not only for daily ones.

## Member: The freeze line says what the whole freeze was made of

Tier 1. Files: src/core/eventLoopSpans.ts (the sums and the beat), src/core/WriteAdmission.ts (starts and stops it, passes the text on), src/core/BlockingIntervalLog.ts (one line: a started program counts as a step), src/data/awareness/event-loop-freeze-attribution.md, tests/unit/event-loop-freeze-attribution.test.ts, upgrades/next/freeze-line-names-the-whole-freeze.md (release note).

- **Harm removed.** 115 of 129 freezes had no usable cause in the log. The line also misled: the conversation list was named for six freezes of 35 s and accounts for 0.3 s of them.
- **Smallest change.** The steps are already measured; they are now also added up per name. One beat every 100 ms marks the frozen stretch, so work earlier than 100 ms before it, or after it, is not counted. The time, the processor time and the sums all cover that same stretch.
- **Left out on purpose.** No repair of a freeze, no profiler, no new route, setting or log file, no stack capture. The hourly summary keeps its form. Memory cleaning may be missing from the sums, because Node reports it after the step it interrupted: for a freeze inside a timer that is after the beat, for one inside a request before it.

### Review

- **Over-block.** None. Nothing is refused or delayed.
- **Under-block.** Work outside the named steps still has no name. It is now visible as such: much computing and small sums. Started programs are counted only where the existing recorder of blocking calls sees them and is switched on.
- **Layer and authority.** The sums sit next to the measurement of the longest step. They have no authority. See docs/signal-vs-authority.md.
- **Observability.** The new text stands at the end of the existing line, so the start of the line reads as before, and in the field "detail" of each entry on /health for signed-in readers.
- **Interactions.** Sums can overlap: a program started inside a request counts for both, and the awareness text says so. If two freezes fall in one window of five seconds, the longer one is described, as the line already names the longest delay. A freeze between 1.0 and 1.1 s, or one whose five-second reading comes just before the beat, gets the line without the new part; that text is dropped with the next window, never put on a later freeze. If Node does not offer the processor time of one thread, that part is left out.
- **Cost.** Measured on a Mac: 5 ns for each step, 0.8 microseconds for each beat. The table is emptied ten times a second; its names are route patterns and task names, never addresses or ids.
- **External surfaces.** None beyond the log line and the health field.
- **Certified list.** The recorder of blocking calls now reads `src/core/eventLoopSpans.ts`, so the file is entered in `src/data/stageBCertifiedSet.ts` among the files left out of the Stage B evidence, beside that recorder and for the same reason: it only measures.
- **Multi-machine posture.** Machine-local by design: each server describes its own thread.
- **Migration.** No separate step. The awareness text reaches existing agents by itself with the normal update.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every change that touched the freeze measurement and every use of its list.
- **Found:** #4611 (names the longest step), #5032 (summary of the hour), #5035 (names memory cleaning).
- **Differs:** all three keep one longest step for each freeze. This adds what the whole freeze was made of.

### Constitution check

Run once on 24 December 2026 at 18:28 UTC (112 standards, four findings):

- **Verify the State, Not Its Symbol:** the beat's 100 ms were taken off the duration but not off the processor time and the sums. Correct, and changed: all three cover the same stretch, and the texts say that it can begin up to 100 ms before the freeze.
- **Judgment Within Floors:** steps under 1 ms were left out of the sums. Correct, and changed: every step counts. The limit of three names stays, to keep one line readable; the processor time beside them shows when they do not explain the freeze.
- **Bounded Blast Radius:** the table holds one entry for each name, and names are route patterns, task names and labels written in the code, so their number is fixed by the program. It is emptied at every beat.
- **An Instar Agent Always Serves a Team:** the new field sits in the same block of /health, with the same access, as the freeze list it belongs to. Access is not changed.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
