# Side-Effects Review — Group: a refused look no longer ends the server, and withdrawn machines leave the promises

**Version / slug:** `group-refused-look-and-withdrawn-machine`

**Change class:** correction — corrects: observed: on 28 December 2026 the server ended itself when the system did not permit the start of ps, and on 28 December 2026 the list of promises over all machines still held open promises of a machine that had been withdrawn, and no machine could close them — surface: the regular look at running sessions, and the list of promises over all machines

1. **Harm, one per member:** (1) When the system refuses to start ps, the error is thrown at once and passes by the catch that was meant for it. The timer that started the look does not take it either, so the server ends itself. (2) Each machine keeps a copy of the promises of the others. When a machine is withdrawn, its copy stays, and its open promises count as open and late forever, because only their own machine may close them.
2. **Smallest change:** (1) One function is put around the start of ps, two timers get a catch, and one answer now says unknown instead of zero. LIVE: on with the installation. (2) The one function that hands out the copies leaves out a withdrawn machine, and the answer says how many were left out. LIVE: on with the installation.
3. **Left out:** (1) Other timers of the server that start a function without a catch are not touched. The list of harmless errors is not made longer. (2) Nothing is deleted. A machine that is off, silent or not on the list stays in.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A refused look at the running programs no longer ends the server | group-refused-look-and-withdrawn-machine.md | upgrades/side-effects/refused-look-and-withdrawn-machine.eli16.md |
| Promises of a withdrawn machine leave the list over all machines | group-refused-look-and-withdrawn-machine.md | upgrades/side-effects/refused-look-and-withdrawn-machine.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the server up when the system refuses a look at the running programs, and one takes promises nobody can close off the list, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the refused look a revert does. For the withdrawn machine a revert does.

## Side-effects questions

1. **Over-block:** A session whose list could not be read is kept longer, because unknown is not idle. Finished promises of a withdrawn machine leave the merged list too; they stay in the copy on the disk.
2. **Under-block:** A list that can never be read leaves sessions unjudged; each failed look is one line in the log. An open promise of a withdrawn machine is no longer brought up by itself, so somebody must read the copy when a machine is withdrawn.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; one wrong reason for ending a session is taken away. None is added; code reads a recorded withdrawal. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the list cannot be read, the session counts as active or unknown and nothing is ended. The next look comes at its usual time. If the list of machines cannot be read, no machine is left out and the list reads as before.
6. **External surfaces:** One line in the log of the server for each failed look; The merged list of promises has one more field with a number.
7. **Multi-machine posture:** Each machine looks at its own programs only. Each machine asks its own copy of the list of machines; until a withdrawal has reached it, it shows the old promises.
8. **Rollback cost:** revert the commit, or one member's files. A refused look can end the server again; nothing is stored. The copies are still there and show again; no data changes.

## Framework generality

The server looks at the running programs in the same way for every engine. The list of promises is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The refused look, joined with main, on 28 December 2026: without the change but with the new tests exactly the five planned cases of 125 fail. With it all 28017 cases of 980 files pass, taken over nine runs; 4 more are switched off in main itself.
- The withdrawn machine, on 28 December 2026: the new tests fail on the old code exactly in the planned cases. The final version is green in 130 cases of 7 files, and the version before one joined line in 288 files, 3 cases skipped because they need a program on the machine.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The rhythm of the looks is fixed as before; a refused look does not bring the next one closer. Nothing repeats; each read of the copies reads one small file more.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A failed reading was caught already when ps had started; a refused start was not. The list of machines named the withdrawn ones already; the copies did not ask it.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the refused look; one run for the withdrawn machine), every run completed; every point is answered in the member's record: One completed run for the refused look on 28 December 2026 with three points; all are answered in its record, One run for the withdrawn machine with three points; the code stays, for the reasons in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A refused look at the running programs no longer ends the server

- **Harm:** when the system refuses to start ps, the error is thrown at once and passes by the catch that was meant for it. The timer that started the look does not take it either, so the server ends itself. Seen on 28 December 2026 in a server that runs with fewer rights (spawn EPERM, unhandled rejection).
- **Smallest change:** one function put around the start of ps, one catch at each of two timers, and one answer that now says unknown instead of zero. No new setting, file, timer or program.
- **Left out on purpose:** other timers of the server that start a function without a catch are not touched here. The list of harmless errors is not made longer.

### Summary of the change

getPsSnapshotShared starts ps inside an async function, so a refused start is a rejection its catch takes. StaleSessionBackstop and SessionReaper catch a failed tick at the timer. descendantCpuSeconds answers NaN when the processes could not be read; the backstop starts the time of a scheduled session anew then, and the check for finite numbers in the reaper keeps the session.

### Decision-point inventory

Whether a session counts as standing still: only by processor times that were really read. Whether a session may be ended when memory is short: not by a time that was not read.

### 1. Over-block

If the list can never be read, a scheduled session that really stands still is not reported by this check. The other signs and the limits of time stay.

### 2. Under-block

A session whose list is read counts exactly as before.

### 3. Level-of-abstraction fit

Simplest sound route: the error is taken where ps is started, and once more at the two timers, because a look can fail for other reasons too.

### Framework generality

The server looks at the list of running programs from time to time, to see whether a session is still working. It asks the program ps for that list.

### 4. Signal and authority

It gives no new authority. It takes away one wrong reason for reporting or ending a session. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

warmProcessTable keeps its word that it never throws, so its other callers need no change. Both callers of descendantCpuSeconds treat unknown as described.

### 6. External surfaces

Two regular looks inside the server and one line each in its log.

### 7. Multi-machine posture

Each machine looks at its own programs only. Nothing goes to another machine and nothing is stored, so the order of the updates does not matter.

### 8. Rollback cost

Reverting the commit brings back the old behaviour. Nothing is stored, so nothing is left over.

### Conclusion

A refused look at the running programs is one line in the log, and never the end of the server or of a session. To be looked at after the installation: whether the server log of a machine still shows an end by an unhandled error with the words spawn EPERM.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is kept. The time of a scheduled session is the field that exists.

### Evidence pointers

tests/unit/session-manager-hotpath-helpers-async.test.ts, tests/unit/stale-session-backstop.test.ts, tests/unit/session-reaper.test.ts. To be looked at after the installation: whether the server log of a machine still shows an end by an unhandled error with the words spawn EPERM.

### Seen before

- **The server stays up** when the list of programs cannot be read. The next look runs as usual.
- **One line in the log** says that a look failed and why.
- **Not read means unknown.** Until now a failed reading counted as "this session used no processor". Twice zero looked like standing still. Now the time a scheduled session may stand still starts anew, and a session is kept.
- **Nothing is ended, called dead or called stale** because a list could not be read.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **A look that is refused again and again.** The rhythm of the looks is fixed and was there before: a refused look does not bring the next one closer, and no extra start is made. A refused start costs almost nothing, because no program runs. The log gets one line for a failed look, at the pace of the timer and never faster. Stopping the looks after some failures would be worse: the look is what notices that the list can be read again.
- **Proof on the real fault, before the installation.** The point was right, and the trial was made. The real session manager, the real timer and the real rule for unhandled errors ran in a throwaway process in which macOS itself refuses to start ps. Without the change the process ended with the same words as in the fault. With the change it stayed up. As a control, both ran where ps is permitted, and both stayed up.
- **The look after the installation.** It has a dated line on the list of looks its builder keeps. It is a count of ends of the server with these words, and the repair does not depend on it.

### Second-pass review

**Reviewer:** echo-claude-builder-two, not the author
**Verdict:** CODE PASS on 28 December 2026, read on 0ecbe42d4779522c52bd24ba45caef74c843baf3

- Read the whole difference and the callers of the shared process list; no test was run by the reader.
- Looked for a path on which "not read" still ends a session and found none: two failed reads in a row no longer count as standing still, and the check of scheduled sessions only reports.
- Noted without asking for a change: when the terminal program answers without a pane number, the processor time is still zero, as in the two sister checks.
- Read again after a carry to a newer version with the same own lines, and after one comment line more in each of two files; the pass was carried to this head.
- Laid on 28 December on the newest installed version. The own lines are the same, compared by program.

Tier 1. Runtime file: src/core/SessionManager.ts, src/monitoring/StaleSessionBackstop.ts, src/monitoring/SessionReaper.ts. Test file: tests/unit/session-manager-hotpath-helpers-async.test.ts, tests/unit/stale-session-backstop.test.ts, tests/unit/session-reaper.test.ts.

- **Harm removed.** When the system refuses to start ps, the error is thrown at once and passes by the catch that was meant for it. The timer that started the look does not take it either, so the server ends itself. Seen on 28 December 2026 in a server that runs with fewer rights (spawn EPERM, unhandled rejection).
- **Smallest change.** One function put around the start of ps, one catch at each of two timers, and one answer that now says unknown instead of zero. No new setting, file, timer or program.
- **Left out on purpose.** Other timers of the server that start a function without a catch are not touched here. The list of harmless errors is not made longer.
- **Over-block and under-block.** Over-block and under-block: when a session counts as standing still.
- **Failure.** If the list cannot be read, the session counts as active or unknown, and nothing is ended. If a whole look fails, one line is written and the next look runs.
- **Does the server wait?** Nobody waits longer. No program is started more often than before, and no model is asked.
- **Layer and authority.** It gives no new authority. It takes away one wrong reason for reporting or ending a session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own programs only. Nothing goes to another machine and nothing is stored, so the order of the updates does not matter.
- **External surfaces.** Two regular looks inside the server and one line each in its log.
- **Rollback.** Reverting the commit brings back the old behaviour. Nothing is stored, so nothing is left over.
- LIVE: on with the installation

### Seen before

- **The server stays up** when the list of programs cannot be read. The next look runs as usual.
- **One line in the log** says that a look failed and why.
- **Not read means unknown.** Until now a failed reading counted as "this session used no processor". Twice zero looked like standing still. Now the time a scheduled session may stand still starts anew, and a session is kept.
- **Nothing is ended, called dead or called stale** because a list could not be read.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **A look that is refused again and again.** The rhythm of the looks is fixed and was there before: a refused look does not bring the next one closer, and no extra start is made. A refused start costs almost nothing, because no program runs. The log gets one line for a failed look, at the pace of the timer and never faster. Stopping the looks after some failures would be worse: the look is what notices that the list can be read again.
- **Proof on the real fault, before the installation.** The point was right, and the trial was made. The real session manager, the real timer and the real rule for unhandled errors ran in a throwaway process in which macOS itself refuses to start ps. Without the change the process ended with the same words as in the fault. With the change it stayed up. As a control, both ran where ps is permitted, and both stayed up.
- **The look after the installation.** It has a dated line on the list of looks its builder keeps. It is a count of ends of the server with these words, and the repair does not depend on it.

### Framework generality

The server looks at the list of running programs from time to time, to see whether a session is still working. It asks the program ps for that list.

## Member: A withdrawn machine leaves the list of promises

- **Harm:** Each machine keeps a copy of the promises of the others. When a machine is withdrawn, its copy stays, and its open promises count as open and late forever. No machine can close them, because only their own machine may.
- **Smallest change:** The one function that hands out the copies asks the list of machines and leaves out a withdrawn one. All readers use that function. The answer says how many machines were left out.
- **Left out on purpose:** Nothing is deleted. A machine that is off, silent or not on the list stays in.

### Summary of the change

`allReplicas` asks the machine list for withdrawn machines and skips their copies. `withdrawnLeftOut` counts them, and the merged read of `GET /commitments` returns that number.

### Decision-point inventory

None by a model.

### 1. Over-block

Finished promises of a withdrawn machine leave the merged list too, not only the open ones. They stay in the copy on the disk.

### 2. Under-block

Three limits. An open promise of a withdrawn machine is no longer brought up by itself, so somebody must read the copy when a machine is withdrawn. Only a withdrawal counts: a machine that never comes back but was not withdrawn stays in the list. A card that was never started and whose promise was finished on the withdrawn machine is no longer put away by itself.

### 3. Level-of-abstraction fit

Simplest sound route: one check in the one function that all readers use.

### Framework generality

The list of promises is the same for every framework.

### 4. Signal and authority

Code reads a recorded withdrawal. It judges nothing and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the list of machines cannot be read, no machine is left out and the list reads as before. A request to close such a promise by its number alone now finds no record; before, it waited for a machine that never answers. A number that exists here and there now means the one here. The review of the owner's requests asks whether every copy is fresh; the old copy no longer makes it say no.

### 6. External surfaces

The merged list of promises has one more field, `withdrawnMachinesLeftOut`, with a number. The other fields are the same.

### 6b. Operator-surface quality

Nothing new to press. The number of machines left out is in the answer.

### 7. Multi-machine posture

Each machine asks its own copy of the machine list. Until a withdrawal has reached a machine, that machine still shows the old promises.

### 8. Rollback cost

Revert the commit. The copies are still there and show again. No data changes. LIVE: on with the installation.

### Conclusion

What nobody can close no longer counts as late. One new case in the existing unit file: a withdrawn machine is left out, one that is off and one that is not listed stay, the copy stays on the disk, and an unreadable list leaves out nobody. One new case in the existing end-to-end file reads the merged list through the served route.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/CommitmentsSync.test.ts, tests/e2e/commitments-deliver-same-origin-lifecycle.test.ts. One new case in the existing unit file: a withdrawn machine is left out, one that is off and one that is not listed stay, the copy stays on the disk, and an unreadable list leaves out nobody. One new case in the existing end-to-end file reads the merged list through the served route.

### Seen before

- **Searched:** our records, the pull requests and the code of the copies.
- **Found:** the list of machines already names the withdrawn ones, and all three readers of the copies use one function.
- **Changed:** that function. No second list.

### Constitution check

One run, three points. The code stays as it is, for these reasons.

- **Open promises of a withdrawn machine no longer come back by themselves.** That is true, and it is the named limit. They came back before only as late rows that nobody could close. Before this change was handed over, the open rows of the withdrawn machine were read one by one, and each one that is still owed got an owner. The answer names how many machines are left out, so the copy is not forgotten silently.
- **Somebody must read the copy when a machine is withdrawn.** Yes. Whether a promise is still owed needs a reading of its text and of what happened since. A program that moved all of them to another machine would bring back the finished ones too.
- **A number that exists in two places now means the one here.** The other machine is withdrawn, so the only record that can still be closed is the one here. The full address with the machine still tells the two apart.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Read by a non-author on 28 December 2026.

- All three readers of the copies were followed: the merged list, the Work Board, and the way a change finds the machine that owns a promise.
- The last one gets better. A change to a promise of a withdrawn machine gets "not found" at once and no longer waits for a machine that never answers.
- The Work Board closes nothing and writes nothing because of a missing row.
- One limit is named: a card that was never started and whose promise was finished on the withdrawn machine is no longer put away by itself.

Tier 1. Runtime files: src/core/CommitmentsSync.ts, src/server/routes.ts. Test files: tests/unit/CommitmentsSync.test.ts, tests/e2e/commitments-deliver-same-origin-lifecycle.test.ts.

- **Harm removed.** Each machine keeps a copy of the promises of the others. When a machine is withdrawn, its copy stays, and its open promises count as open and late forever. No machine can close them, because only their own machine may.
- **Smallest change.** The one function that hands out the copies asks the list of machines and leaves out a withdrawn one. All readers use that function. The answer says how many machines were left out.
- **Left out on purpose.** Nothing is deleted. A machine that is off, silent or not on the list stays in.
- **Over-block.** Finished promises of a withdrawn machine leave the merged list too, not only the open ones. They stay in the copy on the disk.
- **Under-block.** Three limits. An open promise of a withdrawn machine is no longer brought up by itself, so somebody must read the copy when a machine is withdrawn. Only a withdrawal counts: a machine that never comes back but was not withdrawn stays in the list. A card that was never started and whose promise was finished on the withdrawn machine is no longer put away by itself.
- **Failure.** If the list of machines cannot be read, no machine is left out and the list reads as before.
- **Does the server wait?** No. Each read of the copies reads one small file more.
- **Layer and authority.** Code reads a recorded withdrawal. It judges nothing and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine asks its own copy of the machine list. Until a withdrawal has reached a machine, that machine still shows the old promises.
- **External surfaces.** The merged list of promises has one more field, `withdrawnMachinesLeftOut`, with a number. The other fields are the same.
- **Rollback.** Revert the commit. The copies are still there and show again. No data changes.

### Seen before

- **Searched:** our records, the pull requests and the code of the copies.
- **Found:** the list of machines already names the withdrawn ones, and all three readers of the copies use one function.
- **Changed:** that function. No second list.

### Constitution check

One run, three points. The code stays as it is, for these reasons.

- **Open promises of a withdrawn machine no longer come back by themselves.** That is true, and it is the named limit. They came back before only as late rows that nobody could close. Before this change was handed over, the open rows of the withdrawn machine were read one by one, and each one that is still owed got an owner. The answer names how many machines are left out, so the copy is not forgotten silently.
- **Somebody must read the copy when a machine is withdrawn.** Yes. Whether a promise is still owed needs a reading of its text and of what happened since. A program that moved all of them to another machine would bring back the finished ones too.
- **A number that exists in two places now means the one here.** The other machine is withdrawn, so the only record that can still be closed is the one here. The full address with the machine still tells the two apart.

### Framework generality

The list of promises is the same for every framework.
