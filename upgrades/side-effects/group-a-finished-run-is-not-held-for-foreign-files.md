# Side-Effects Review — Group: a finished run is not held for the files of others, and two reminders say what helps

**Version / slug:** `group-a-finished-run-is-not-held-for-foreign-files`

**Change class:** correction — corrects: observed: a finished autonomous run was held for files that other sessions had made in the shared folder; a scheduled session could not acknowledge an upgrade, because it could not find the program by name, and the reminder kept returning; each handover opened another notice for the same job even when a review was already pending — surface: the check that decides whether an autonomous run may finish and the upgrade reminder at the start of a session and the notice about a missed job

1. **Harm, one per member:** (1) An autonomous run may not finish while it leaves new documents or scripts that nobody planned. The check also counted files of other conversations. Reported on 25 December 2026; a trial on a made-up repository showed five entries for three files, none of them made by the run. (2) A scheduled session could not acknowledge an upgrade because it could not find the program by name. The reminder kept returning. Reported on 20 December 2026. (3) On 26 November 2026 repeated handovers left up to 16 notices open for one job. It was hard to tell which notice still needed a decision.
2. **Smallest change:** (1) The server keeps, for each document or script, which conversation wrote it with the Write or Edit tool and when. The check leaves a file out only if this proves that another conversation made it since the run began. (2) The start script looks for the installed program in the home of the current agent and prints a command that also works with spaces in the folder name. (3) The same notice of the job is renewed after each handover. When a later success settles the question, that notice and the old form for the latest handover are closed.
3. **Left out:** (1) Everything that cannot be proven still holds the run: files made by shell commands, files of unknown sessions, files both have written, and all files if the record is damaged or begins after the run. (2) The steps for reading the guide, telling the user and clearing the reminder stay the same. (3) The history still records each handover. Older notices in the previous form stay open until someone closes them.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The check before an autonomous run may finish leaves out files that another conversation is proven to have made | group-a-finished-run-is-not-held-for-foreign-files.md | upgrades/side-effects/a-finished-run-is-not-held-for-foreign-files.eli16.md |
| The reminder at the start of a session finds the installed program itself | group-a-finished-run-is-not-held-for-foreign-files.md | upgrades/side-effects/a-finished-run-is-not-held-for-foreign-files.eli16.md |
| When another machine takes over the scheduled work, the notice about a missed job is renewed instead of opened again | group-a-finished-run-is-not-held-for-foreign-files.md | upgrades/side-effects/a-finished-run-is-not-held-for-foreign-files.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Files that other conversations made by shell commands are still counted. A notice that a person dismisses with "won't do" stays closed for 30 days, even if the same job misses another run.
2. **Under-block:** If the server misses the event of the run's own write and another conversation writes the same file during the run, that file is left out. If the installed program or its launcher is missing, the reminder still shows the old command. Older notices of the previous form are not closed by themselves.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A new small file, state/file-writers.json, holds at most 1,000 paths for seven days and only on its own machine. No route or setting is new. The script only prints a line; it acknowledges nothing by itself. It looks again at every start, so a copied script finds the programs of the machine it runs on. When another machine takes over the scheduled work, the job keeps the same notice; each handover still has its own entry in the history.
6. **External surfaces:** The list of files that hold a run back is shorter. No new route or setting.; The reminder shows the full command of the installed program.; The person who looks at missed work sees one current notice for each job..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. An update writes the start script of existing agents anew. The new small record of written files is ignored by an older version and may stay after a revert.

## Framework generality

The record of who wrote a file comes from the event that a program sends after it has written a file; where no such event comes, the file is counted as before. The upgrade reminder and the notice about a missed job are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The files of others: without the repair exactly the eight planned of 46 cases fail; with it all 550 cases of the 21 named files pass (521 unit, 24 integration, 5 end to end).
- The upgrade reminder: without the repair exactly the two planned cases of its test file fail; with it all 15086 cases of the 46 named files pass (14989 unit, 31 integration, 66 end to end).
- The missed job: without the repair exactly the two planned of 8 cases fail; with it all 1126 cases of the 93 named files pass (884 unit, 105 integration, 137 end to end), and 3 more are switched off in main itself.

## 6b. Operator-surface quality

No new button or page. The upgrade reminder shows a longer command, and a missed job has one notice.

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

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the files of others, with six possible points that are answered in its record, one for the upgrade reminder, with one possible point that is answered in its record, one for the missed job, with two possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A finished run is not held for the files of others

- **Harm:** an autonomous run may not finish while it leaves new documents or scripts that nobody planned. The check also counted files of other conversations in the shared folder and in their own checkouts. Reported on 25 December 2026. A trial on a made-up repository showed five entries for three files, none of them made by the run.
- **Smallest change:** the server keeps, for each document or script, which conversation wrote it with the Write or Edit tool and when. The check leaves a file out only if this record proves that another conversation made it since the run began.
- **Left out on purpose:** everything that cannot be proven: files made by shell commands, files of unknown sessions, files that both have written, and all files if the record is damaged or begins after the run. They still hold the run.

### Summary of the change

FileWriterRecord keeps path, conversation and time of each Write or Edit. The sweep asks it before it adds a path. A foreign commit that shows up as deleted in another checkout is left out only if no other branch brought the same path. Tier 1, the lightest of the review levels: a narrower count, undone by a revert.

### Decision-point inventory

One: whether a file is proven to be the work of another conversation. It can only take a file off the list, and only with proof.

### 1. Over-block

Files that another conversation made by a shell command, or that an unknown session wrote, still hold the run, as before.

### 2. Under-block

A write of the run is not seen if its event is lost, if a shell command made it, or if a program writes in another way than Write and Edit. If another conversation also wrote the same file with these tools during the run, the file is left out. Both must happen; no case is known. The same is true for a file that another conversation writes on behalf of the run. And if saving the record fails and emptying the old one fails too, that older record can survive a restart.

### 3. Level-of-abstraction fit

Simplest sound route: the sweep, which is the one place that builds the list; the record is fed where the event already arrives.

### Framework generality

No difference: the record comes from the event the server already receives after a Write or Edit. A framework that sends no such event gives no proof, and its files are counted as before.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing list of a run's own tool events is unchanged. The limit of 200 paths now applies after foreign files are left out, so they cannot hide an own file.

### 6. External surfaces

The list of unbuilt files in the answer of the completion check is shorter. One new state file, state/file-writers.json, at most 1,000 paths and seven days, readable by its owner only. No new route or setting.

### 7. Multi-machine posture

One new small file on each machine. It speaks about checkouts on that machine's own disk and is not shared.

### 8. Rollback cost

Revert the commit. The file state/file-writers.json then stays unused and can be left.

### Conclusion

A run is held for its own open work and for what nobody can place, and no longer for what the record shows to be the work of others. The record can miss an event; the known limit is written in this review. Real git checkouts with made-up files, and the real routes from the tool event to the answer. No real run was looked at.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/scope-accretion-foreign-files.test.ts, tests/integration/scope-accretion-routes.test.ts. Real git checkouts with made-up files, and the real routes from the tool event to the answer. No real run was looked at.

### Seen before

- **Searched:** the check, its caller, both ways in which tool events reach the server, the run records, every test that names them, open pull requests and waiting changes.
- **Found:** the server already received these events and dropped those of sessions without a run. Git lists the branches of all linked checkouts in each of them, so one foreign commit was counted once per checkout and called deleted where the file had never been.
- **Same file:** waiting changes touch other places in routes.ts; they are never published beside this one.

### Constitution check

One completed run, 112 standards, six possible points, answered here.

- **Does a record prove that a file is unrelated to the run (Verify the State, Not Its Symbol; Occam's Razor)?** Not in every case, and the review says so. A file is wrongly left out if the server misses the event of the run's own write AND another conversation writes the same file during that run. Both must happen. Ending all proofs at each restart would close this, but would also bring the reported fault back after every update. The review found one more way, a record that could not be saved before a restart; that one is closed and has its own case.
- **Why 200 paths (Judgment Within Floors)?** This limit is older than the change and is not touched. The change makes it bite less: foreign files no longer use it up.
- **Why 1,000 paths and seven days (Judgment Within Floors)?** They only keep the file small. Forgetting never lets a file off: a run that began before the forgotten moment gets no proof, so its files are counted.
- **What about a framework without Write or Edit events (Framework-Agnostic)?** Its files are counted exactly as before. Nothing gets worse there, and any framework that sends the event has the benefit.
- **Why no real run (Testing Integrity)?** The cases use real git checkouts and the real routes, from the tool event to the verdict. The look at a real run after the installation is in the list of looks that Claude Builder One owes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 4087b0c7 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. A session that is unknown, or whose two sources differ, counts as unknown, and the file still holds the run.
2. A foreign commit goes only if one checkout proves it and no other branch brought the same path. A git error keeps it.
3. The first reading found one gap: after a save that failed, a restart trusted the older record. The old record is now emptied, and a case covers it.
4. Known limit: a write of the run that nobody saw (a lost event, a shell command, a tool without Write and Edit), together with a write of the same file by another conversation in that run, drops the file. If saving and emptying both fail, an older record can survive a restart.
5. The proof begins with the first write after the installation.
6. The planned red run is exactly eight of the new cases.
7. The change touches routes.ts. It is never open beside another change of that file.
8. The screen carries the 21 tested files, every test that names the changed functions or the address of the event route, the tests that quote text around the changed lines, and the folder tests. 778 other tests that name routes.ts do not fit its limits; they run in the full joined run.

Tier 1. Runtime file: src/core/FileWriterRecord.ts, src/core/ScopeAccretionSweep.ts, src/server/hookEventDispatch.ts, src/server/routes.ts, src/data/state-coherence-registry.json. Test file: tests/unit/scope-accretion-foreign-files.test.ts, tests/integration/scope-accretion-routes.test.ts.

- **Harm removed.** An autonomous run may not finish while it leaves new documents or scripts that nobody planned. The check also counted files of other conversations in the shared folder and in their own checkouts. Reported on 25 December 2026. A trial on a made-up repository showed five entries for three files, none of them made by the run.
- **Smallest change.** The server keeps, for each document or script, which conversation wrote it with the Write or Edit tool and when. The check leaves a file out only if this record proves that another conversation made it since the run began.
- **Left out on purpose.** Everything that cannot be proven: files made by shell commands, files of unknown sessions, files that both have written, and all files if the record is damaged or begins after the run. They still hold the run.
- **Over-block and under-block.** Over-block: files of other conversations made by shell commands are still counted. Under-block: if the run's own write is not seen (a lost event, a shell command, another kind of tool) and another conversation writes the same file during the run, that file is left out.
- **Failure.** Every doubt counts the file: no record, a damaged record, a record that could not be saved, also after a restart, a run that began before the record, an unreadable start, or a git error.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** One new small file on each machine. It speaks about checkouts on that machine's own disk and is not shared.
- **External surfaces.** The list of unbuilt files in the answer of the completion check is shorter. One new state file, state/file-writers.json, at most 1,000 paths and seven days, readable by its owner only. No new route or setting.
- **Rollback.** Revert the commit. The file state/file-writers.json then stays unused and can be left.

### Seen before

- **Searched:** the check, its caller, both ways in which tool events reach the server, the run records, every test that names them, open pull requests and waiting changes.
- **Found:** the server already received these events and dropped those of sessions without a run. Git lists the branches of all linked checkouts in each of them, so one foreign commit was counted once per checkout and called deleted where the file had never been.
- **Same file:** waiting changes touch other places in routes.ts; they are never published beside this one.

### Constitution check

One completed run, 112 standards, six possible points, answered here.

- **Does a record prove that a file is unrelated to the run (Verify the State, Not Its Symbol; Occam's Razor)?** Not in every case, and the review says so. A file is wrongly left out if the server misses the event of the run's own write AND another conversation writes the same file during that run. Both must happen. Ending all proofs at each restart would close this, but would also bring the reported fault back after every update. The review found one more way, a record that could not be saved before a restart; that one is closed and has its own case.
- **Why 200 paths (Judgment Within Floors)?** This limit is older than the change and is not touched. The change makes it bite less: foreign files no longer use it up.
- **Why 1,000 paths and seven days (Judgment Within Floors)?** They only keep the file small. Forgetting never lets a file off: a run that began before the forgotten moment gets no proof, so its files are counted.
- **What about a framework without Write or Edit events (Framework-Agnostic)?** Its files are counted exactly as before. Nothing gets worse there, and any framework that sends the event has the benefit.
- **Why no real run (Testing Integrity)?** The cases use real git checkouts and the real routes, from the tool event to the verdict. The look at a real run after the installation is in the list of looks that Claude Builder One owes.

### Framework generality

No difference: the record comes from the event the server already receives after a Write or Edit. A framework that sends no such event gives no proof, and its files are counted as before.

## Member: The upgrade reminder names a command that works

- **Harm:** A scheduled session could not acknowledge an upgrade because it could not find the program by name. The reminder kept returning. Reported on 20 December 2026.
- **Smallest change:** Find the installed program in the current agent home when the reminder appears and print a command that works with spaces in the folder name.
- **Left out on purpose:** The steps for reading the guide, informing the user and clearing the reminder stay the same.

### Summary of the change

getSessionStartHook resolves INSTAR_AGENT_HOME or CLAUDE_PROJECT_DIR at runtime. It prints the executable bin/node and shadow CLI paths with Bash printf %q, falling back to instar upgrade-ack. Tier 1.

### Decision-point inventory

Both the executable launcher and the installed program must be present.

### 1. Over-block

The ordinary command remains available when the local copy cannot be found.

### 2. Under-block

The agent still has to perform the acknowledgment itself.

### 3. Level-of-abstraction fit

Simplest sound route: The session start script knows which home is current when it prints the guide.

### Framework generality

The correction applies to sessions that read the shared start script. Other ways of starting a session are unchanged.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The updater replaces the built-in script. The separate notification manager has no live caller and is unchanged.

### 6. External surfaces

The agent sees a command in the upgrade guide at session start.

### 7. Multi-machine posture

A copied script finds the programs in the home of the machine running it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The instruction follows the current installation. The report of 20 December 2026 described an acknowledgment that failed in a scheduled session because a command available in an ordinary terminal was missing there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/unit/upgrade-guide-check.test.ts. The report of 20 December 2026 described an acknowledgment that failed in a scheduled session because a command available in an ordinary terminal was missing there.

### Seen before

- **Searched:** I searched both sources of the instruction, their callers, the update path and pending changes.
- **Found:** The session start script supplies the live instruction. The second source has no active caller in the shipped code.
- **Differs:** A path written during installation could point back to another computer after a copy. The script now looks it up each time it runs.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the old failure shown, and does the printed command really work?** Yes, in a case and not by reading alone. The case builds the script as an update installs it, runs the part that prints the line, and then runs the printed command itself, once with an empty program search path. It checks that the installed program is started with the right word. Two cases fail on the code before this change. Not shown is a real scheduled session on an installed agent; that look follows after the installation.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at c052e125. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The script looks when it runs, in its own home, and needs both files: the launcher and the program.
2. Both paths are printed safely quoted; without them the line is the same as before.
3. The same sentence stands in one more class that nothing in the product starts today, so leaving it out is right.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/unit/upgrade-guide-check.test.ts.

- **Harm removed.** A scheduled session could not acknowledge an upgrade because it could not find the program by name. The reminder kept returning. Reported on 20 December 2026.
- **Smallest change.** Find the installed program in the current agent home when the reminder appears and print a command that works with spaces in the folder name.
- **Left out on purpose.** The steps for reading the guide, informing the user and clearing the reminder stay the same.
- **Over-block and under-block.** The script only prints an instruction. It cannot acknowledge a guide on its own.
- **Failure.** If the local program or its launcher is missing, the original command remains in the reminder.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A copied script finds the programs in the home of the machine running it.
- **External surfaces.** The agent sees a command in the upgrade guide at session start.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I searched both sources of the instruction, their callers, the update path and pending changes.
- **Found:** The session start script supplies the live instruction. The second source has no active caller in the shipped code.
- **Differs:** A path written during installation could point back to another computer after a copy. The script now looks it up each time it runs.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the old failure shown, and does the printed command really work?** Yes, in a case and not by reading alone. The case builds the script as an update installs it, runs the part that prints the line, and then runs the printed command itself, once with an empty program search path. It checks that the installed program is started with the right word. Two cases fail on the code before this change. Not shown is a real scheduled session on an installed agent; that look follows after the installation.

### Framework generality

The correction applies to sessions that read the shared start script. Other ways of starting a session are unchanged.

## Member: One notice for a missed job

- **Harm:** On 26 November 2026 repeated handovers left up to 16 notices open for one job. It was hard to tell which notice still needed a decision.
- **Smallest change:** Update the same notice for the job after each handover. When a later success settles the question, close that notice and the old form for the latest handover.
- **Left out on purpose:** The history still records each handover. Older notices in the previous format stay open until someone closes them.

### Summary of the change

noticeMissedPromotionJob uses the job slug alone for the attention id and conditionKey. retryUnresolvedCatchUpNotices clears both that key and the key for the latest promotion on success. The per-promotion journal remains unchanged.

### Decision-point inventory

The job determines which notice to update. The latest handover determines which older notice a successful run can close.

### 1. Over-block

Earlier notices created under the old rule remain open until someone closes them.

### 2. Under-block

A person who dismisses the work for 30 days may miss a new request to review that same job during that period.

### 3. Level-of-abstraction fit

Simplest sound route: The list of open notices is where the duplicates appeared. The history still needs to distinguish separate handovers.

### Framework generality

The same review rule applies regardless of which program handles a job.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Updating a review does not start the job. Marking a notice done allows a later handover to reopen it.

### 6. External surfaces

The person reviewing missed work sees one current notice for that job.

### 7. Multi-machine posture

When another machine takes over scheduling, the job keeps the same notice. Each handover still has its own history entry.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One current item represents the decision for a job while the history preserves each handover. The report of 26 November counted up to 16 notices open at once for a single job.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The scheduler continues to use the existing review and reminder process.

### Evidence pointers

tests/unit/promotion-catch-up.test.ts. The report of 26 November counted up to 16 notices open at once for a single job.

### Seen before

- **Searched:** I checked how a missed job gets a notice, how a later handover updates it and what happens after a successful run.
- **Found:** Each notice used to carry the identity of the handover as well as the job, so a new handover opened another item.
- **Differs:** The notice now follows the job. The history still distinguishes each handover and identifies the most recent one for cleanup.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Can a dismissal for 30 days hide a new missed run of the same job?** Yes, and the record names it. The 30 days are the existing rule for every notice a person dismisses with "won't do"; this change does not set them. What is new is that the notice belongs to the job and no longer to one handover. Before, each handover opened another notice for the same job, up to 16 at once, and a dismissal helped only until the next one. "Done" does not hide anything: the next missed run opens the notice again.
- **Must a person close the old notices by hand?** When the job next succeeds, the change closes the new notice and the old form of the latest handover. Older ones stay because the program does not keep a list of their names; closing by a guess could close a notice about something else. It is a one-time rest, and no new ones of that kind arise.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at ba37db4f. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One notice for each job; the history still names each handover.
2. A later success closes the notice and the one of the old form for the latest handover. Older notices of the old form stay open until somebody closes them.
3. A notice marked as done is opened again at the next handover. One put away with "won't do" stays closed for 30 days, also for a new missed run of the same job.
4. One test case first ended before the part it should prove, because the scheduler was not running. It now starts the scheduler, and it fails without the repair.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/promotion-catch-up.test.ts.

- **Harm removed.** On 26 November 2026 repeated handovers left up to 16 notices open for one job. It was hard to tell which notice still needed a decision.
- **Smallest change.** Update the same notice for the job after each handover. When a later success settles the question, close that notice and the old form for the latest handover.
- **Left out on purpose.** The history still records each handover. Older notices in the previous format stay open until someone closes them.
- **Over-block and under-block.** Choosing "won't do" keeps the notice closed for 30 days even if the same job misses another run. A notice marked done can reopen at the next handover.
- **Failure.** If the latest run is still in doubt, the usual reminder rules continue to apply.
- **Does the server wait?** The server does not wait for a person to close the notice.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** When another machine takes over scheduling, the job keeps the same notice. Each handover still has its own history entry.
- **External surfaces.** The person reviewing missed work sees one current notice for that job.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I checked how a missed job gets a notice, how a later handover updates it and what happens after a successful run.
- **Found:** Each notice used to carry the identity of the handover as well as the job, so a new handover opened another item.
- **Differs:** The notice now follows the job. The history still distinguishes each handover and identifies the most recent one for cleanup.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Can a dismissal for 30 days hide a new missed run of the same job?** Yes, and the record names it. The 30 days are the existing rule for every notice a person dismisses with "won't do"; this change does not set them. What is new is that the notice belongs to the job and no longer to one handover. Before, each handover opened another notice for the same job, up to 16 at once, and a dismissal helped only until the next one. "Done" does not hide anything: the next missed run opens the notice again.
- **Must a person close the old notices by hand?** When the job next succeeds, the change closes the new notice and the old form of the latest handover. Older ones stay because the program does not keep a list of their names; closing by a guess could close a notice about something else. It is a one-time rest, and no new ones of that kind arise.

### Framework generality

The same review rule applies regardless of which program handles a job.
