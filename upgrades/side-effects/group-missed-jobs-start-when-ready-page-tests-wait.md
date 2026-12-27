# Side-Effects Review — Group: missed jobs start once the server is ready, and two page tests wait for the last frame

**Version / slug:** `group-missed-jobs-start-when-ready-page-tests-wait`

**Change class:** correction — corrects: observed: on 27 December 2026 a scheduled job did not start at its time after a server start, and at the next start it was made up before the server was ready and failed; on 27 December 2026 a full test run was red although every case in it had passed — surface: scheduled jobs after a start of the server and two tests of the document page

1. **Harm, one per member:** (1) Two faults around a start of the server cost a scheduled job its run. A missed job was made up a fixed five seconds after the scheduler began, while the server needed 17 to 37 seconds to be ready; seen on 27 December 2026. And the first run of a job after a start could be dropped without a trace; seen four times within three days. (2) A full test run was red on 27 December 2026 with every case green. The error "window.matchMedia is not a function" came after a test of the document page had cleaned up. It was seen once, on a rented test server.
2. **Smallest change:** (1) Missed jobs wait until the server says it is ready, five minutes at most. Each job timer makes one empty run when it is created, so that it counts from there. LIVE: on with the installation. (2) The two test files let the last frame of the page run before they take their stand-ins away, as a third file already does.
3. **Left out:** (1) Other timers in the server, a newer version of the timer library and a setting for the five minutes. Jobs that ask before they are made up still ask. (2) The page itself stays as it is: in a real browser matchMedia never goes away.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Missed jobs wait until the server is ready | group-missed-jobs-start-when-ready-page-tests-wait.md | upgrades/side-effects/missed-jobs-start-when-ready-page-tests-wait.eli16.md |
| Two tests of the document page wait for one frame before they clean up | group-missed-jobs-start-when-ready-page-tests-wait.md | upgrades/side-effects/missed-jobs-start-when-ready-page-tests-wait.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one makes missed jobs wait until the server is ready and keeps the first run of a job, and one lets two page tests wait before they clean up, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the start of missed jobs a revert does. For the two tests a revert does.

## Side-effects questions

1. **Over-block:** If the server never becomes ready, missed jobs start after five minutes instead of five seconds.
2. **Under-block:** A run that falls into the seconds without a server is still made up only if its next time is more than an hour away. A page test that is written later and forgets this wait can have the same fault.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The scheduler decides when a job starts, as before. A test gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If nobody tells the scheduler when the server is ready, only the old short pause counts. Each case of the two files ends one frame later, a few hundredths of a second.
6. **External surfaces:** Missed jobs start some seconds later than before, once the server answers; Two test files take a moment longer than before.
7. **Multi-machine posture:** Each machine looks at its own server; the machine that holds the lead starts the jobs, as before. A test holds no state that machines could share.
8. **Rollback cost:** revert the commit, or one member's files. Missed jobs start after five seconds again. The two tests clean up without waiting again.

## Framework generality

The scheduler starts jobs of every engine the same way. The two tests do not depend on a framework.

## Self-action

unbounded-self-action: the existing wait before missed jobs is prolonged until the server is ready, with one look a second and five minutes at most; it then starts the same missed jobs as before, once.

## Tests

- With the new tests on the old code exactly the three planned cases fail. With the change, joined with main, on 27 December 2026: 2,895 unit cases in 158 files, 216 integration cases in 22 files and 477 end-to-end cases in 61 files pass; ten unit cases that need a script outside the repository are skipped, as on main.
- On 27 December 2026 a proof version let the last frame come after the clean-up on purpose: with the old tests the run failed although 9 of 9 cases passed, with the repair the same late frame does no harm. The change itself, joined with main: 232 cases in 15 test files pass (180 unit, 50 integration, 2 end-to-end), none skipped.

## 6b. Operator-surface quality

Scheduled jobs have no new screen. The document page is unchanged.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The one short wait before missed jobs becomes a wait for the server: the scheduler looks once a second at one field in its own process, five minutes at most, and stops with the scheduler. No retry is added. While the server is starting, the scheduler looks once a second at one field in its own process, five minutes at most. The two tests start nothing by themselves.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The short pause was meant for the server to be ready, but its length was guessed. The third test of the same page already waits; the other two use the same two lines now.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the scheduled jobs; one run for the page tests), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, six possible points, all answered in the record of the change., One completed run on 27 December 2026, no point named..

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: No scheduled job is lost around a server start

- **Harm:** Two faults around a start of the server cost a scheduled job its run. A missed job was made up a fixed five seconds after the scheduler began, while the server needed 17 to 37 seconds to be ready; seen on 27 December 2026, a script that calls the server failed that way. And the first run of a job after a start could be dropped without a trace; seen four times within three days.
- **Smallest change:** The catch-up waits until the server says it is ready, five minutes at most. Each job timer makes one empty run when it is created, so that it counts from there. Two short lines go with it: how the distance between two runs is read, and that a regular run which falls into the wait counts.
- **Left out on purpose:** Other timers in the server, a newer version of the timer library, and a setting for the five minutes. Jobs that ask before they are made up still ask.

### Summary of the change

`JobScheduler.start()` asks `serverReady`, which `server.ts` answers from `bootReadiness()`, once a second before it looks for missed jobs. In `rebuildCronTasks` each new timer gets one empty `trigger()`, so the library computes both the wait and the target from that moment. The interval of a job is read as the time between its next run and the one after. A job whose regular time came since the start is left out of the catch-up.

### Decision-point inventory

None. The server is ready or it is not.

### 1. Over-block

If the server never becomes ready, missed jobs start after five minutes, as they do today after five seconds. A missed run is not made up when the regular time of the same job came during the wait: that run counts for both.

### 2. Under-block

A job whose script calls something else that is not ready yet can still fail; its ordinary retry follows. A run that falls into the seconds in which no server runs is still made up only if its next time is more than an hour away.

### 3. Level-of-abstraction fit

Simplest sound route: the ready mark already exists and is what the health answer shows. A longer guessed time was weighed; it would be too short on a slow start and too long on a fast one. Another version of the timer library was weighed too; it would be a new dependency for one line.

### Framework generality

The scheduler starts jobs of every engine the same way.

### 4. Signal and authority

The scheduler decides when a job starts, as before; only the moment of the catch-up is no longer guessed. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No words are compared and no model is asked.

### 5. Interactions

If nobody tells the scheduler when the server is ready, only the grace time counts, as before. Retries that were waiting before the start go through the same catch-up and wait with it. After a takeover by another machine the regular times are held until the catch-up is done; that now lasts until the server is ready, so a few more jobs can appear there for review.

### 6. External surfaces

None. Jobs that call the server find it ready.

### 6b. Operator-surface quality

No page and no message to a person changes.

### 7. Multi-machine posture

Each machine looks at its own server. The machine that holds the lead starts the jobs, as before.

### 8. Rollback cost

Revert the commit. No stored data. LIVE: on with the installation.

### Conclusion

A scheduled job survives a start of the server. Three new cases in the existing test file: a missed job waits for the server and starts after five minutes in any case; the first run after a start happens although the clock reaches its second while the timer is being set; a missed job whose regular time falls into the wait runs once. On the old code exactly these three fail.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One wait is added: it asks once a second whether the server is ready and ends after five minutes.

### Evidence pointers

tests/unit/job-scheduler-edge.test.ts. Three new cases in the existing test file: a missed job waits for the server and starts after five minutes in any case; the first run after a start happens although the clock reaches its second while the timer is being set; a missed job whose regular time falls into the wait runs once. On the old code exactly these three fail.

### Seen before

- **Searched:** our records, the pull requests and the earlier changes to the catch-up of missed jobs.
- **Found:** the five seconds were meant for the server to be ready, but the time was guessed. An earlier change keeps a job whose first time lies ahead from starting early.
- **Changed:** the same function. That earlier rule stays, because it asks for the next time after a given day and not after the last run.

### Constitution check

One run, six points. The code stays.

- **No unbounded loops (a look every second, without growing pauses):** the look reads one field in the same process, costs nothing and calls nobody. It ends when the server is ready, otherwise after five minutes.
- **Judgment within floors (five minutes, although a start could take six):** the limit is there so that a mark that never comes does not cost every missed job its run. After it the jobs start as they do today after five seconds, and an ordinary retry follows a failure.
- **Judgment within floors (a run whose next time is less than an hour away is not made up):** an older rule with its own reason; this change does not touch it.
- **Verify the state, not its symbol (a time that passed is taken for a run that happened):** the same timer that would make this run no longer drops it; that is the other half of this change. If the run fails, its own retry follows.
- **Judgment within floors (one run counts for two times):** the catch-up has always made one run for all missed times of a job. Nothing changes there.
- **Bug-fix evidence bar (three unit cases):** each fails on the old code. After the installation the runs of three days are counted against the times that were due, as they were before the change.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** Two readings by a non-author on 27 December 2026.

- The first reading found a start time that can be empty; it is handled now.
- Nothing else in the scheduler reads the last run of a timer; only the distance between two runs did, and that line changed with it.
- A run left out of the catch-up is one whose regular time came during the wait. It keeps its own queue and its retry after a failure.

Tier 1. Runtime files: src/scheduler/JobScheduler.ts, src/commands/server.ts. Test file: tests/unit/job-scheduler-edge.test.ts.

- **Harm removed.** Two faults around a start of the server cost a scheduled job its run. A missed job was made up a fixed five seconds after the scheduler began, while the server needed 17 to 37 seconds to be ready; seen on 27 December 2026, a script that calls the server failed that way. And the first run of a job after a start could be dropped without a trace; seen four times within three days.
- **Smallest change.** The catch-up waits until the server says it is ready, five minutes at most. Each job timer makes one empty run when it is created, so that it counts from there. Two short lines go with it: how the distance between two runs is read, and that a regular run which falls into the wait counts.
- **Left out on purpose.** Other timers in the server, a newer version of the timer library, and a setting for the five minutes. Jobs that ask before they are made up still ask.
- **Over-block.** If the server never becomes ready, missed jobs start after five minutes, as they do today after five seconds. A missed run is not made up when the regular time of the same job came during the wait: that run counts for both.
- **Under-block.** A job whose script calls something else that is not ready yet can still fail; its ordinary retry follows. A run that falls into the seconds in which no server runs is still made up only if its next time is more than an hour away.
- **Failure.** If nobody tells the scheduler when the server is ready, only the grace time counts, as before.
- **Does the server wait?** No. Nothing is read or asked.
- **Layer and authority.** The scheduler decides when a job starts, as before; only the moment of the catch-up is no longer guessed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own server. The machine that holds the lead starts the jobs, as before.
- **External surfaces.** None. Jobs that call the server find it ready.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** our records, the pull requests and the earlier changes to the catch-up of missed jobs.
- **Found:** the five seconds were meant for the server to be ready, but the time was guessed. An earlier change keeps a job whose first time lies ahead from starting early.
- **Changed:** the same function. That earlier rule stays, because it asks for the next time after a given day and not after the last run.

### Constitution check

One run, six points. The code stays.

- **No unbounded loops (a look every second, without growing pauses):** the look reads one field in the same process, costs nothing and calls nobody. It ends when the server is ready, otherwise after five minutes.
- **Judgment within floors (five minutes, although a start could take six):** the limit is there so that a mark that never comes does not cost every missed job its run. After it the jobs start as they do today after five seconds, and an ordinary retry follows a failure.
- **Judgment within floors (a run whose next time is less than an hour away is not made up):** an older rule with its own reason; this change does not touch it.
- **Verify the state, not its symbol (a time that passed is taken for a run that happened):** the same timer that would make this run no longer drops it; that is the other half of this change. If the run fails, its own retry follows.
- **Judgment within floors (one run counts for two times):** the catch-up has always made one run for all missed times of a job. Nothing changes there.
- **Bug-fix evidence bar (three unit cases):** each fails on the old code. After the installation the runs of three days are counted against the times that were due, as they were before the change.

### Framework generality

The scheduler starts jobs of every engine the same way.

## Member: Two page tests wait for the last frame of the page

### Three questions

1. **Harm removed, and how often:** a full test run was red on 27 December 2026 with every case green. The error "window.matchMedia is not a function" came after a test of the document page had cleaned up. It was seen once, on a rented test server, and not on our own test machines since 18 December.
2. **Smallest change:** two test files let the last frame of the page run before they take their stand-ins away. A third file that opens the same page already does this.
3. **Left out on purpose:** a change of the page itself: in a real browser matchMedia never goes away, so the page is right.

### What is known and what is inferred

- Known: the document page places its comments in the next frame after it is drawn.
- Known: an error in such a frame belongs to no case, so the run is red although every case passed.
- Known: whether it happens depends on how busy the machine is.

### What changes

- `tests/unit/doc-page-full-screen.test.ts` and `tests/unit/doc-page-app-selection.test.ts`: the clean-up after each case first waits for one frame. What the cases check is unchanged.

### 1. Over-block

None.

### 2. Under-block

A page test that is written later and forgets this wait can have the same fault. Today three files open this page in the small test browser, and all three then wait. The other pages of the dashboard were looked through for the same gap: their drawing steps do not ask for a stand-in that a test takes away.

### 3. Level-of-abstraction fit

In the clean-up of the two tests that had the gap, in the same words as in the third.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

Each case ends one frame later, a few hundredths of a second.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: nothing of the page runs after its test has cleaned up. Keeping the stand-in for ever is out: it would leak into the next test. Failure prevented: a red run with every case green. Guard: the clean-up itself.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all tests that open the document page
- **Found:** three in the small test browser; one already waits for the frame
- **Differs:** nothing new is built, the same two lines are used.

### Constitution check

The constitution check was run once on 27 December 2026, at 12:11. It completed and named no point.

### Second-pass review

**Reviewer:** No Security Stalls (non-author) read the code on 27 December 2026. VERDICT: PASS. It checked that frames run in the order they were asked for, so one waited frame at the end comes after the frame of the page itself; that no other late caller is left once the selection is cleared; and that no false clock in the two files could make the wait hang.
