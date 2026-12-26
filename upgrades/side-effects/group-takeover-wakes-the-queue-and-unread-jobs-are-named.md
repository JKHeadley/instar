# Side-Effects Review — Group: a waiting message goes on right after a takeover, and the job list names a job whose file could not be read

**Version / slug:** `group-takeover-wakes-the-queue-and-unread-jobs-are-named`

**Change class:** correction — corrects: observed: A scheduled job disappeared from the list when its file could not be read, leaving the agent without an explanation; on 25 December 2026 a machine took over a conversation from one that was away, and the message that waited in it was delivered two minutes and eighteen seconds later — surface: the list of scheduled jobs that an agent checks and the takeover of conversations between an owner's machines

1. **Harm, one per member:** (1) On 1 and 14 December 2026, reports described scheduled work that never ran because the service could not load the job from its own file. The job list gave no explanation for its absence. (2) On 25 December 2026 a machine took over a conversation from one that was away, and the waiting message was delivered two minutes and eighteen seconds later, because the queue was in a long pause of its own. A machine the owner takes out of the automatic takeover was left out only after the next restart.
2. **Smallest change:** (1) One entry for each affected job whose short name can be shown safely, and the same entry is accepted when the lists of other machines are collected. (2) The takeover wakes the queue for exactly this conversation, and three settings are read again before each round: on or off, practice or real, and the machines that are left out.
3. **Left out:** (1) The rules for loading and running jobs. The service does not repair files, recreate jobs or send a new alert. (2) When a machine counts as gone, how many conversations one round may take, every other setting, and the queue's ordinary pace.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A scheduled job that could not load from its own file stands in the list with its short name and a reason | group-takeover-wakes-the-queue-and-unread-jobs-are-named.md | upgrades/side-effects/takeover-wakes-the-queue-and-unread-jobs-are-named.eli16.md |
| A machine that takes over a conversation delivers the waiting message at once, and an owner's switch for the takeover counts without a restart | group-takeover-wakes-the-queue-and-unread-jobs-are-named.md | upgrades/side-effects/takeover-wakes-the-queue-and-unread-jobs-are-named.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A job whose short name cannot be shown safely can still be missing from the list of rejected jobs. Switching the takeover on still needs a restart; only switching it off, practice mode and the machines that are left out count at once.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An older machine reports the whole list of rejected jobs of a newer one as unknown if it holds an entry without a position. The list of running jobs is separate and stays. The queue runs its ordinary round for this conversation, with its own checks for the owner and for a message that is already on its way.
6. **External surfaces:** The job list also names a job whose own file could not be read, without its contents or place.; A message in a conversation that was taken over arrives sooner. One more line stands in the server log if the wake fails..
7. **Multi-machine posture:** a machine that takes over wakes its own queue and reads its own settings; the job list of another machine with an entry without a position is accepted, and an older machine reports such a list as unknown.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The takeover and the job list are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The job files: without the repair exactly the five planned of the 98 cases of the two test files fail; with it all 1665 cases of the 78 named files pass (1443 unit, 186 integration, 36 end to end), none skipped.
- The takeover: without the repair exactly the six planned of the 118 cases of the three test files fail; with it, joined with main and two other changes, all 682 cases of the 19 named files pass (636 unit, 39 integration, 7 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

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

Checked once for each change on 25 December 2026, all two runs completed; every point is answered in the member's record: one for the job files, 112 standards, four possible points that are answered in its record, one for the takeover, 112 standards, two possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The job list names a job whose file could not be read

- **Harm:** On 1 and 14 December 2026, reports described scheduled work that never ran because the service could not load the job from its own file. The job list gave no explanation for its absence.
- **Smallest change:** Add one entry for each affected job whose short name can be shown safely. Accept that entry when collecting the lists from other machines too.
- **Left out on purpose:** The rules for loading and running jobs stay the same. The service does not repair files, recreate jobs or send a new alert.

### Summary of the change

JobLoader.loadJobsDetailed adds one invalid-job-file row per safe, unloaded per-file slug to rejectedJobs. GET /jobs?scope=pool accepts rows without an index only for that reason and projects them through rejectedJob. The awareness guide explains both forms and unknown results.

### Decision-point inventory

The service checks that a problem belongs to a job with a safe short name and that the job did not load successfully.

### 1. Over-block

A warning about a job that loaded successfully does not place that job on the rejection list.

### 2. Under-block

The general reason tells the agent which job to investigate. It leaves out the file contents, location and detailed error.

### 3. Level-of-abstraction fit

Simplest sound route: The service reading the schedule already knows which files failed and which jobs loaded. It can prepare the explanation while it has both lists.

### Framework generality

Every agent that checks the job list gets the same explanation, whichever program it uses.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Existing entries keep their position in the shared schedule. Entries for separate files can appear alongside them without a made-up position.

### 6. External surfaces

The agent checking scheduled work can see the short name of the missing job and a reason to check its file.

### 7. Multi-machine posture

An updated machine can read both forms together. An older machine reports the entire rejection list from a newer machine as unknown if it contains a new entry without a position. The list of running schedules remains separate.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The agent can identify a job that needs attention before creating a replacement. The first report on 1 December described a job that never ran after its file failed to load. The report on 14 December identified a job file missing the required opening section.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Checking the list does not start a job or trigger another attempt to load it.

### Evidence pointers

tests/integration/jobs-pool-scope.test.ts, tests/unit/scheduler/JobLoader.agentmd.test.ts. The first report on 1 December described a job that never ran after its file failed to load. The report on 14 December identified a job file missing the required opening section.

### Seen before

- **Searched:** I checked how the service reads separate job files, reports problems and collects job lists from other machines.
- **Found:** The list already explained problems in the shared schedule. It left out problems found while reading separate job files.
- **Differs:** A job in the shared schedule has a position in that list. A job kept in its own file has no such position. The receiving machine now recognizes both forms.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Can a job with an unusual file name stay invisible?** Yes, and the record names this as a limit. Before this change every rejected job was invisible in the list. A second entry without a name would tell nobody which file to look at.
- **Who may see the names of rejected jobs from other machines?** The same readers as before. The entries stand in the list of jobs that already names the healthy jobs of every machine, behind the same access. No new address and no new reader is added, and the text of the error stays out.
- **The named field on the simplest way is missing.** The three lines on top of this change say what was removed, which real harm it repairs and why this is the smallest change. The words are there under another name.
- **The list of questions for the operator is missing.** It is empty: nothing here needs a decision by a person.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 9602e903. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A job file that cannot be read now stands in the list with its name and a fixed reason. The text of the error is not shown.
2. The reader found that the server dropped the whole list of another machine as soon as one such row was in it; the present version accepts exactly this one kind of row without a place number.
3. One file gives one row, also when it has two faults. Healthy jobs and a failure of the whole list are treated as before.

Tier 1. Runtime file: src/data/awareness/rejected-jobs.md, src/scheduler/JobLoader.ts, src/server/routes.ts. Test file: tests/integration/jobs-pool-scope.test.ts, tests/unit/scheduler/JobLoader.agentmd.test.ts.

- **Harm removed.** On 1 and 14 December 2026, reports described scheduled work that never ran because the service could not load the job from its own file. The job list gave no explanation for its absence.
- **Smallest change.** Add one entry for each affected job whose short name can be shown safely. Accept that entry when collecting the lists from other machines too.
- **Left out on purpose.** The rules for loading and running jobs stay the same. The service does not repair files, recreate jobs or send a new alert.
- **Over-block and under-block.** A job whose short name cannot be shown safely can still be absent from the rejection list.
- **Failure.** An unreadable job stays off the schedule. If a machine cannot understand a rejection list, it reports the result as unknown.
- **Does the server wait?** The server uses the problems already collected while reading the schedule. It does not open the files again.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** An updated machine can read both forms together. An older machine reports the entire rejection list from a newer machine as unknown if it contains a new entry without a position. The list of running schedules remains separate.
- **External surfaces.** The agent checking scheduled work can see the short name of the missing job and a reason to check its file.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I checked how the service reads separate job files, reports problems and collects job lists from other machines.
- **Found:** The list already explained problems in the shared schedule. It left out problems found while reading separate job files.
- **Differs:** A job in the shared schedule has a position in that list. A job kept in its own file has no such position. The receiving machine now recognizes both forms.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Can a job with an unusual file name stay invisible?** Yes, and the record names this as a limit. Before this change every rejected job was invisible in the list. A second entry without a name would tell nobody which file to look at.
- **Who may see the names of rejected jobs from other machines?** The same readers as before. The entries stand in the list of jobs that already names the healthy jobs of every machine, behind the same access. No new address and no new reader is added, and the text of the error stays out.
- **The named field on the simplest way is missing.** The three lines on top of this change say what was removed, which real harm it repairs and why this is the smallest change. The words are there under another name.
- **The list of questions for the operator is missing.** It is empty: nothing here needs a decision by a person.

### Framework generality

Every agent that checks the job list gets the same explanation, whichever program it uses.

## Member: After a takeover the waiting message goes on at once

- **Harm:** on 25 December 2026 a machine took over a conversation from one that was away. The message that waited in it was delivered two minutes and eighteen seconds later, because the queue was in the middle of a long pause of its own. And a machine that the owner takes out of the automatic takeover was left out only after the next restart of the server.
- **Smallest change:** the takeover wakes the queue for exactly this conversation. Three settings are read again before each round: on or off, practice or real, and the machines that are left out.
- **Left out on purpose:** when a machine counts as gone, how many conversations one round may take, every other setting, and the queue's ordinary pace for everything else.

### Summary of the change

onClaimed in server.ts calls QueueDrainLoop.onOwnershipTransition for the claimed conversation. sorCfgRead reads multiMachine.sessionPool through liveConfig and merges enabled, dryRun and leaveOutMachineIds into the start configuration with mergeStaleOwnerReleaseLiveSettings. Tier 1.

### Decision-point inventory

None. Whether a conversation is taken over is decided by the same rules; only the owner's own switches count sooner.

### 1. Over-block

None. The takeover does nothing less, except where the owner switches it off or leaves a machine out.

### 2. Under-block

None. Switching on while running does nothing, and a round still takes at most the same number of conversations.

### 3. Level-of-abstraction fit

Simplest sound route: the place that hands over the conversation, because only there it is known that the waiting has ended.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the takeover does not ask which program runs in a conversation.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The queue runs its ordinary round for this conversation, with its own checks for the owner and for a message that is already on its way. At most the same small number of conversations is taken in one round, so few sessions start at once.

### 6. External surfaces

Messages in a conversation that was taken over arrive sooner. One more line in the server's log if a wake fails.

### 7. Multi-machine posture

This is about several machines. The machine that takes over wakes its own queue; each machine reads its own settings. With one machine nothing happens.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A takeover ends with the delivery of the message, and an owner's no counts without a restart. One takeover on 25 December 2026: taken over at 14:01:14 Pacific, the waiting message delivered at 14:03:32.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. The wake is one call, and its failure is logged.

### Evidence pointers

tests/unit/StaleOwnerReleaseEngine.test.ts, tests/integration/standdown-producer-wiring.test.ts, tests/unit/queue-drain-loop.test.ts. One takeover on 25 December 2026: taken over at 14:01:14 Pacific, the waiting message delivered at 14:03:32.

### Seen before

- **Searched:** the other places where a conversation changes its machine, and how other settings are read while the server runs.
- **Found:** two other places wake the queue in the same way already, and other settings of the machine pool are read again while running.
- **Differs:** this place waited for the queue's next look and kept the settings of the start.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the limit on how many conversations one round may take a fixed limit without a reason?** This change neither sets nor alters it. The number was there before and is read from the start configuration, as before. The record names it only to say that the new wake cannot start many conversations at once.
- **Is an old reading taken for the present state when the settings file cannot be read?** The last good reading is what the owner really wrote, and it stays only until the file can be read again. The careful side is kept: practice mode ends only on a clear "no" in a file that was read, and a takeover that was off at the start stays off. Treating an unreadable file as "off" would leave conversations of a machine that is gone without an answer.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 1a194e7a and again at e41ad395. Machine Stewardship, a session that did not write the change, read the code at 1a194e7a as well. Increasing Throughput gave the order, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The wake concerns only the conversation that was taken over and runs through the queue's ordinary round. The new owner is stored before the wake.
2. A wake that fails is caught, both at once and later, and written to the log.
3. Switching the takeover on while the server runs does nothing, because a part of it is prepared only at the start.
4. A settings file that cannot be read keeps the last good values; practice mode ends only on a clear "no".
5. Known: if the line with the left-out machines is removed, that counts as an empty list from the next round.

Tier 1. Runtime file: src/commands/server.ts, src/core/StaleOwnerReleaseEngine.ts. Test file: tests/unit/StaleOwnerReleaseEngine.test.ts, tests/integration/standdown-producer-wiring.test.ts, tests/unit/queue-drain-loop.test.ts.

- **Harm removed.** On 25 December 2026 a machine took over a conversation from one that was away. The message that waited in it was delivered two minutes and eighteen seconds later, because the queue was in the middle of a long pause of its own. And a machine that the owner takes out of the automatic takeover was left out only after the next restart of the server.
- **Smallest change.** The takeover wakes the queue for exactly this conversation. Three settings are read again before each round: on or off, practice or real, and the machines that are left out.
- **Left out on purpose.** When a machine counts as gone, how many conversations one round may take, every other setting, and the queue's ordinary pace for everything else.
- **Over-block and under-block.** A machine on the list of those left out is spared from the next round on; that is what the owner asked for.
- **Failure.** If the wake fails, it is written to the log and the message goes at the queue's next look, as before. If the line with the left-out machines is removed from the settings, that counts as an empty list from the next round.
- **Does the server wait?** None. The wake is not waited for, and the settings come from a copy that is read again only when the file has changed.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several machines. The machine that takes over wakes its own queue; each machine reads its own settings. With one machine nothing happens.
- **External surfaces.** Messages in a conversation that was taken over arrive sooner. One more line in the server's log if a wake fails.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the other places where a conversation changes its machine, and how other settings are read while the server runs.
- **Found:** two other places wake the queue in the same way already, and other settings of the machine pool are read again while running.
- **Differs:** this place waited for the queue's next look and kept the settings of the start.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the limit on how many conversations one round may take a fixed limit without a reason?** This change neither sets nor alters it. The number was there before and is read from the start configuration, as before. The record names it only to say that the new wake cannot start many conversations at once.
- **Is an old reading taken for the present state when the settings file cannot be read?** The last good reading is what the owner really wrote, and it stays only until the file can be read again. The careful side is kept: practice mode ends only on a clear "no" in a file that was read, and a takeover that was off at the start stays off. Treating an unreadable file as "off" would leave conversations of a machine that is gone without an answer.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the takeover does not ask which program runs in a conversation.
