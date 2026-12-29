# Side-Effects Review — Group: the list of projects reads its journal once, and an empty sorting run is no failure

**Version / slug:** `group-projects-list-one-read-and-empty-sorting-run`

**Change class:** correction — corrects: observed: on 28 December 2026 opening the list of projects could pause other requests for about a second, because the server read the same journal again for each project that shows a measurement, and on 28 December 2026 the job that sorts reports ended every run as a failure when no report carried an agreement to be read, though nothing was wrong — surface: the list of projects, and the scheduled job that sorts reports

1. **Harm, one per member:** (1) On 28 December 2026 opening the list of projects could pause other requests for about a second. (2) The sorting job rang as failed at every run, although it did what it should: nobody had agreed to have a report read, so it read none. It had to be switched off, and then it cannot sort the first report that carries an agreement.
2. **Smallest change:** (1) One read of the journal is shared within one build of the list. LIVE: on with the installation. (2) That nobody has agreed becomes a note of the run and is no longer its reason. A reason makes a run a failure, a note does not. LIVE: on with the installation, once the job is switched on again.
3. **Left out:** (1) How long a finished list counts stays as it is, and so does who may see which project. The page of a single project still reads afresh. (2) The job stays off until this is installed; its owner switches it on again after that.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The list of projects is built in one short step | group-projects-list-one-read-and-empty-sorting-run.md | upgrades/side-effects/projects-list-one-read-and-empty-sorting-run.eli16.md |
| Nothing to do is no longer shown as a failure | group-projects-list-one-read-and-empty-sorting-run.md | upgrades/side-effects/projects-list-one-read-and-empty-sorting-run.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the server from standing still while it builds the list of projects, and one ends a false alarm of the sorting job, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the list of projects a revert does. For the empty sorting run a revert does.

## Side-effects questions

1. **Over-block:** None: nothing is held back. None: nothing is held back.
2. **Under-block:** If the shared read is incomplete, all rows of that one build show it; the next build reads again. If an agreement is there and the program does not find it, the run looks empty; its note and the counts of the job show it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the list is filtered for each reader as before. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Each build has its own read, so two readers never share one, and a change by the owner drops the finished list as before. A group whose source is missing stays a reason and a failure, alone or among others.
6. **External surfaces:** None; the answer has the same fields; The list of runs of one scheduled job.
7. **Multi-machine posture:** Each machine builds its own list as before. The job runs on the one machine that collects reports.
8. **Rollback cost:** revert the commit, or one member's files. The journal is read once for each project again; nothing is stored. An empty run rings as failed again; nothing is stored.

## Framework generality

The list is the same for every engine. The job is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list of projects, joined with main, on 28 December 2026: without the change but with the new tests exactly the three planned cases of 60 fail. With it all 26554 cases that ran in 562 files pass; 14 more are switched off on main too.
- The empty sorting run, joined with main, on 28 December 2026: exactly the one planned case of 18 fails without the change. With it all 1892 cases of 114 files pass, none skipped.

## 6b. Operator-surface quality

The projects page keeps its form. The list of runs keeps its form.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats more often; one build does less. Nothing repeats more often; the job keeps its times.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The finished list was kept for a short time already; the reads within one build were not shared. A run already had a note for things that are no failure; this case did not use it.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the list of projects; one run for the empty sorting run), every run completed; every point is answered in the member's record: One completed run for the list of projects on 28 December 2026 with two points; both are answered in its record, One completed run for the empty sorting run on 28 December 2026 with four points; one was right and changed the code, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The list of projects reads the journal once

- **Harm:** On 28 December opening the projects list could pause other requests for about a second. The server read the same progress journal again for each project that showed a measurement.
- **Smallest change:** Read the journal once when building the list. Each project still uses its own entries to calculate its milestones.
- **Left out on purpose:** The separate metrics page, the ten second refresh schedule and background processing stay unchanged.

### Summary of the change

Read the journal once when building the list. Each project still uses its own entries to calculate its milestones.

### Decision-point inventory

The dashboard and phone show the same projects and measurements as before. People without owner access still receive an empty list.

### 1. Over-block

A partial journal read stays partial for the whole list. The next build reads again. A different journal reader cannot reuse that result.

### 2. Under-block

An isolated first comparison still took about 114 milliseconds per build after the change. A second comparison using the same data for both versions took about 61 milliseconds after warmup. A first read or a busy machine can still exceed the target of 100 milliseconds.

### 3. Level-of-abstraction fit

Simplest sound route: Read the journal once when building the list. Each project still uses its own entries to calculate its milestones.

### Framework generality

This works for any agent with project metrics. No particular project, reader identity or computer is assumed.

### 4. Signal and authority

The owner check precedes any journal read. A measurement cannot grant access or authorize an action. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

App summaries share the journal only while the server builds the list. Single project reads and decisions use the ordinary reader.

### 6. External surfaces

The dashboard and phone show the same projects and measurements as before. People without owner access still receive an empty list.

### 7. Multi-machine posture

Each server reads its own journal and the peer data available there. No list is sent to another machine.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

Read the journal once when building the list. Each project still uses its own entries to calculate its milestones. Compare pauses attributed to both project list routes for two days before and after installation. Check the longest build and the total time other requests waited.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The server discards the shared read when the list is built. No new timer or stored record is needed.

### Evidence pointers

tests/e2e/project-apps-alive.test.ts, tests/integration/project-list-journal.test.ts, tests/unit/work-projects-read.test.ts. Compare pauses attributed to both project list routes for two days before and after installation. Check the longest build and the total time other requests waited.

### Seen before

- **Searched:** src/server/workProjectsRoutes.ts, src/commands/server.ts, ProjectMetricsService.ts, ProjectAppsRuntime.ts and ProjectMomentumUnion.ts.
- **Who calls it:** The dashboard and mobile list handlers ask for app summaries.
- **Reused:** The existing journal reader, milestone calculation and list lifetime.

### Constitution check

One completed run on 28 December 2026 checked 113 standards. It reported two possible violations. I reviewed both and found no change to access rights or the lifetime of the existing list.

- Team access follows the existing Work page rule in work-front-doors.md section 4.4. A team member or guest receives the same empty project list before the server reads any measurements. This change grants no rights and removes none.
- The simplest robust route starts with the first requested measurement. The server uses the same journal snapshot for each remaining measurement in this list and discards it at the end. The reader itself distinguishes journals. The next build and individual project reads start fresh. No new timer or stored state is needed.

### Second-pass review

**Reviewer:** Small Failures
**Verdict:** PASS on the code.

The reviewer checked the shared read, the per-project calculations and the lifetime of each read. The same lines on the new base produce the same combined tree. Jobs reviewed the meaning and App Performance reviewed the measurement.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts, src/commands/server.ts. Test file: tests/e2e/project-apps-alive.test.ts, tests/integration/project-list-journal.test.ts, tests/unit/work-projects-read.test.ts.

- **Harm removed.** On 28 December opening the projects list could pause other requests for about a second. The server read the same progress journal again for each project that showed a measurement.
- **Smallest change.** Read the journal once when building the list. Each project still uses its own entries to calculate its milestones.
- **Left out on purpose.** The separate metrics page, the ten second refresh schedule and background processing stay unchanged.
- **Over-block and under-block.** A partial journal read stays partial for the whole list. The next build reads again. A different journal reader cannot reuse that result.
- **Failure.** The existing reader still reports an incomplete journal. A failed summary still leaves its project visible. No result is written back.
- **Does the server wait?** An isolated first comparison still took about 114 milliseconds per build after the change. A second comparison using the same data for both versions took about 61 milliseconds after warmup. A first read or a busy machine can still exceed the target of 100 milliseconds.
- **Layer and authority.** The owner check precedes any journal read. A measurement cannot grant access or authorize an action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server reads its own journal and the peer data available there. No list is sent to another machine.
- **External surfaces.** The dashboard and phone show the same projects and measurements as before. People without owner access still receive an empty list.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation

### Seen before

- **Searched:** src/server/workProjectsRoutes.ts, src/commands/server.ts, ProjectMetricsService.ts, ProjectAppsRuntime.ts and ProjectMomentumUnion.ts.
- **Who calls it:** The dashboard and mobile list handlers ask for app summaries.
- **Reused:** The existing journal reader, milestone calculation and list lifetime.

### Constitution check

One completed run on 28 December 2026 checked 113 standards. It reported two possible violations. I reviewed both and found no change to access rights or the lifetime of the existing list.

- Team access follows the existing Work page rule in work-front-doors.md section 4.4. A team member or guest receives the same empty project list before the server reads any measurements. This change grants no rights and removes none.
- The simplest robust route starts with the first requested measurement. The server uses the same journal snapshot for each remaining measurement in this list and discards it at the end. The reader itself distinguishes journals. The next build and individual project reads start fresh. No new timer or stored state is needed.

### Framework generality

This works for any agent with project metrics. No particular project, reader identity or computer is assumed.

## Member: A sorting run without an agreed report is no failure

- **Harm:** the sorting job rang as failed at every run, although it did what it should: nobody had agreed to have a report read, so it read none. It had to be switched off, and then it cannot sort the first report that carries an agreement.
- **Smallest change:** one place: "nobody has agreed" becomes a note of the run and is no longer its reason. A reason makes a run a failure, a note does not.
- **Left out on purpose:** the job is off until this is installed. echo-jobs-projects-and-one-source-of-truth switches it on again after the installation of 30 December and tells echo-feedback-reports, who reads its first two runs.

### Summary of the change

In the branch where no due group may be read, tick() sets out.note to no-agreed-report instead of out.reason. If any due group has lost its source, readiness-source-missing is the reason. The run row stores reason or note as before, so the text in it does not change; its state is no-op or succeeded instead of degraded.

### Decision-point inventory

Nothing is refused or allowed that was not before. Which report a model may read does not change.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

If at least one group is read in a run, a group without a source is put on hold with its own reason and does not make the run a failure. That is as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that gives the run its reason.

### Framework generality

No model is asked in such a run. The change is the same whichever model reads agreed reports.

### 4. Signal and authority

No limit, switch or right changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The groups are put back by a day as before. The daily limits, the switches and the agreement check stay as they are.

### 6. External surfaces

The scheduled job that sorts reports.

### 7. Multi-machine posture

The job runs on the one machine that collects reports. Nothing new is stored or shared.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

An empty run is called empty. On the code before this change the new case fails, because the run ends as degraded.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The run ends by itself; its row says why nothing was read.

### Evidence pointers

tests/unit/feedback-factory/drain-readiness-chunking.test.ts. On the code before this change the new case fails, because the run ends as degraded.

### Seen before

- **Searched:** every reader of the state and the reason of a sorting run.
- **Found:** a run already has a note for things that are worth knowing and no failure, and the job reads such a run as good.
- **Differs:** a group whose source is missing stays a reason and a failure.
- **Same line of work:** the change that lets a model read only reports with an agreement brought this in.

### Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named four points.

- **A run with some groups that lost their source counted as empty.** Right, and repaired in the code: one such group makes the run a failure, alone or among others. The case covers both.
- **Somebody has to remember to switch the job on again.** It has an owner and a day now: echo-jobs-projects-and-one-source-of-truth does it after the installation of 30 December, and echo-feedback-reports reads the first two runs.
- **A group nobody agreed to is put back by a day.** Not part of this change. An agreement that comes in between is seen at the next look, a day later at most. Without the day these groups would take the places of those that may be read.
- **The daily limits stand here without a number.** Not part of this change. They are settings with their own reasons, and this change does not touch them.

**Simplest route.** A run already has a note for things that are no failure. Teaching the job to forgive one word would hide it from every other reader of the run.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read: the difference of both versions, every reader of the two words, and the end of the run.
- One group without its source makes the run a failure. Such a group is put on hold afterwards, so it rings once and not at every run.
- The row still says why a run was empty, and what a model may read is unchanged.

Tier 1. Runtime file: src/feedback-factory/drain/FeedbackDrainService.ts. Test file: tests/unit/feedback-factory/drain-readiness-chunking.test.ts.

- **Harm removed.** The sorting job rang as failed at every run, although it did what it should: nobody had agreed to have a report read, so it read none. It had to be switched off, and then it cannot sort the first report that carries an agreement.
- **Smallest change.** One place: "nobody has agreed" becomes a note of the run and is no longer its reason. A reason makes a run a failure, a note does not.
- **Left out on purpose.** The job is off until this is installed. echo-jobs-projects-and-one-source-of-truth switches it on again after the installation of 30 December and tells echo-feedback-reports, who reads its first two runs.
- **Over-block and under-block.** If an agreement is there and the program does not find it, the run looks empty and not broken. The note says "no agreed report", and the counts of the job show it.
- **Failure.** Other faults of a run keep their reason and still ring.
- **Does the server wait?** No new wait.
- **Layer and authority.** No limit, switch or right changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The job runs on the one machine that collects reports. Nothing new is stored or shared.
- **External surfaces.** The scheduled job that sorts reports.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation; the job itself is switched on again by its operator.

### Seen before

- **Searched:** every reader of the state and the reason of a sorting run.
- **Found:** a run already has a note for things that are worth knowing and no failure, and the job reads such a run as good.
- **Differs:** a group whose source is missing stays a reason and a failure.
- **Same line of work:** the change that lets a model read only reports with an agreement brought this in.

### Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named four points.

- **A run with some groups that lost their source counted as empty.** Right, and repaired in the code: one such group makes the run a failure, alone or among others. The case covers both.
- **Somebody has to remember to switch the job on again.** It has an owner and a day now: echo-jobs-projects-and-one-source-of-truth does it after the installation of 30 December, and echo-feedback-reports reads the first two runs.
- **A group nobody agreed to is put back by a day.** Not part of this change. An agreement that comes in between is seen at the next look, a day later at most. Without the day these groups would take the places of those that may be read.
- **The daily limits stand here without a number.** Not part of this change. They are settings with their own reasons, and this change does not touch them.

**Simplest route.** A run already has a note for things that are no failure. Teaching the job to forgive one word would hide it from every other reader of the run.

### Framework generality

No model is asked in such a run. The change is the same whichever model reads agreed reports.
