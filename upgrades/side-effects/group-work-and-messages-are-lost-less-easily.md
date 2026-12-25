# Side-Effects Review — Group: work and messages are lost less easily, the start waits less

**Version / slug:** `group-work-and-messages-are-lost-less-easily`

**Change class:** correction — corrects: observed: a report of 23 December 2026 (67555f14) of two working background programs that were interrupted after about 200 seconds, where a gap that can cause this is shown by a test; a report of December 2026 (563d2fa5) of a daily job whose sixth retry, planned in two hours, was lost when an update restarted the server three minutes later; a report of 25 December 2026 (8c0c42c9) of two handoffs that were answered with received and given up five minutes later without a reader; a report of 23 December 2026 (530ce9a0) that the start of the server waited 297, 587 and 335 seconds for the file sync after releases that removed many files — surface: the watchdog for stuck commands and the scheduler of the jobs and the answer to a message between conversations of one agent and the file sync at the start of the server

1. **Harm, one per member:** (1) The watchdog adds up the computing time of a program and its children. When one child finished, its time left the sum, and the program above could be taken for stuck although another child was working. Two working programs were interrupted after about 200 seconds; that this gap caused those two is not proven. (2) When a job fails, up to six new tries are planned. The plan was kept only in memory, so an update that restarted the server lost it, and a daily job stayed undone until the next day. (3) An agent sent a message to a conversation of its own that nobody held at that moment. The answer was "received", the server tried for about five minutes and gave up, and the sender believed that it had arrived. Two handoffs ended like that, and 51 messages to the same place were not delivered. (4) At the start the server saves changed files into its git store, with one call of git for each file. After a release that removed thousands of files the scheduled jobs began only minutes later. That all minutes of the report were spent in this step is not proven.
2. **Smallest change:** (1) A child seen at work also marks the programs above it as at work. (2) The planned try is stored in the state of the job; after a restart the look for missed jobs finds it once, with its old time. (3) The answer says that nobody has the message yet, why, and that the sender should look before sending again. (4) All chosen files go to git in one call; if that call fails, the old way follows, file by file.
3. **Left out:** (1) the limit of six hours, the question to the model before anything is stopped, and the check of neighbours. (2) the times and the number of tries, the line of jobs waiting for a free place, all settings, and what happens when another machine takes over. (3) how long it is tried, what happens to the saved message, and the status and all other fields of the answer. (4) which files are chosen, the order of the steps at the start, and what an owner keeps in the store.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A program that hangs beside a busy one is still found | group-work-and-messages-are-lost-less-easily.md | upgrades/side-effects/work-and-messages-are-lost-less-easily.eli16.md |
| The number of tries and the waiting times stay as they are | group-work-and-messages-are-lost-less-easily.md | upgrades/side-effects/work-and-messages-are-lost-less-easily.eli16.md |
| How long the server tries, and every other field of the answer, stay as they are | group-work-and-messages-are-lost-less-easily.md | upgrades/side-effects/work-and-messages-are-lost-less-easily.eli16.md |
| Which files are chosen and the order of the steps stay as they are | group-work-and-messages-are-lost-less-easily.md | upgrades/side-effects/work-and-messages-are-lost-less-easily.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes one way in which work, a message or time was lost, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A program whose helper computes without end is questioned after six hours, as before. A job that waits for a free place is still kept only in memory; the look for missed jobs finds most of them again. A sender that does not read the sentence still believes that its message arrived. The way back, file by file, is as slow as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Restored tries go through the same order and the same entry as missed jobs, so a restart does not start them all at once. The refusal for a session that takes no messages stays as it is.
6. **External surfaces:** working programs are interrupted less often; a failed job is tried again after a restart, and a notice that it keeps failing can come where it stayed silent before; an agent that sends to an empty conversation of its own reads one more sentence in the answer; scheduled jobs begin sooner after such a release.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration; an older state file is read as before.

## Framework generality

The changes are the same for claude-code, codex-cli and gemini-cli sessions and jobs; none of them branches on the program.

## Self-action

unbounded-self-action: no timer or job is added; the number of tries stays the same.

## Tests

- Work in a child: without the repair 11 of 13 cases of the test file pass and exactly the two planned fail; with it all 992 cases of the 35 named files pass, none skipped.
- A planned retry: without the repair 55 of 59 cases of the two test files pass and exactly the four planned fail; with it all 1225 cases of the 102 named files that run pass, 3 are switched off in main itself.
- The answer to a waiting message: without the repair 24 of 25 cases of the two test files pass and exactly the planned one fails; with it all 1755 cases of the 79 named files that run pass, 1 is switched off in main itself.
- The file sync: without the repair 37 of 42 cases of the test file pass and exactly the five planned fail; with it all 808 cases of the 44 named files that run pass, 2 are switched off in main itself. In an empty trial store with 5,000 removed files the step took 50.6 seconds before and 0.35 seconds now, with the same result.

## 6b. Operator-surface quality

Work that was started is finished more often. One new sentence, which only agents read, and no new button.

## 6c. Delight the user

A job that failed is tried again although an update came in between.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the six tries stay six over a restart.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place that lost the work.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, all four runs completed; every point is answered in the member's record: two for the watchdog, three for the retry, one for the answer, two for the file sync.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A program at work through its children is not taken for stuck

- **Harm:** the session watchdog may interrupt a program that hangs. To see whether it works it adds up the computing time of the program and all its children. When one child finishes, its time drops out of the sum. The sum falls although another child is working, and the program above can be taken for stuck and be stopped.
- **Smallest change:** if a child is seen at work, all programs above it count as at work too.
- **Left out on purpose:** the limit of six hours, the question to the model before anything is stopped, and the check of neighbours: a program that hangs beside a busy one is still found.

### Summary of the change

SessionWatchdog propagates observed activity from a descendant to its ancestors in one reverse pass over the parent-first snapshot. Tier 1, six lines.

### Decision-point inventory

None added.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

A program whose helper computes without end is questioned after six hours, as today.

### 3. Level-of-abstraction fit

Simplest sound route: the watchdog is the only place that decides this, and it already holds the needed list.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Two other changes of the day touch the same file in other places; both were joined without a common line.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

Each machine watches only its own sessions.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Work in a helper counts for the program that started it. Two interruptions in the report of 23 December 2026, after about 200 seconds each. Their exact cause is not proven.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop over time; one pass over a list that is already there.

### Evidence pointers

tests/unit/watchdog-active-tree.test.ts. Two interruptions in the report of 23 December 2026, after about 200 seconds each. Their exact cause is not proven.

### Seen before

- **Searched:** how the watchdog finds programs, the protection for test runs, the declared long runs, and open changes in the same file.
- **Found:** the watchdog already knows which child belongs to which program and which child is at work. It did not pass that on upwards.
- **Differs:** no further look at the machine and no new limit.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The case with a busy helper beside one that has just finished fails without the change. That this gap caused the two reported interruptions is not proven, and the record says so.
- **Why six hours?** That limit is old and is not touched. This change only decides who counts as working before it.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the gap and proposed the solution.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The one backward pass is enough only if the list holds parents before children. It does: the list is built level by level from the top.
2. Activity goes up only. The test holds an idle neighbour that is still questioned.
3. The six hours are checked later and separately, so a busy tree does not escape them.
4. The cause of the two interruptions in the report is not proven. The record says so and does not claim otherwise.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts. Test file: tests/unit/watchdog-active-tree.test.ts.

- **Harm removed.** The session watchdog may interrupt a program that hangs. To see whether it works it adds up the computing time of the program and all its children. When one child finishes, its time drops out of the sum. The sum falls although another child is working, and the program above can be taken for stuck and be stopped.
- **Smallest change.** If a child is seen at work, all programs above it count as at work too.
- **Left out on purpose.** The limit of six hours, the question to the model before anything is stopped, and the check of neighbours: a program that hangs beside a busy one is still found.
- **Over-block and under-block.** None known.
- **Failure.** If the list of programs cannot be read, the watchdog behaves as before.
- **Does the server wait?** A program with one busy and one hanging helper is itself questioned only after six hours. The hanging helper is found as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches only its own sessions.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** how the watchdog finds programs, the protection for test runs, the declared long runs, and open changes in the same file.
- **Found:** the watchdog already knows which child belongs to which program and which child is at work. It did not pass that on upwards.
- **Differs:** no further look at the machine and no new limit.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The case with a busy helper beside one that has just finished fails without the change. That this gap caused the two reported interruptions is not proven, and the record says so.
- **Why six hours?** That limit is old and is not touched. This change only decides who counts as working before it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A planned retry survives a restart

- **Harm:** when a job fails, the server plans up to six new tries, the last one two hours later. The plan was kept only in memory. An update restarts the server, and the plan was gone. The failed try had already been noted as the last run, so the look for missed jobs saw nothing wrong either. A daily job then stayed undone until the next day. Updates come every two hours now.
- **Smallest change:** the planned try is written into the small file that each job already has: when, which try, and why. After a restart the look for missed jobs finds it there and keeps the old time.
- **Left out on purpose:** the times and the number of tries, the line of jobs that wait for a free place, all settings, and what happens when another machine takes over.

### Summary of the change

A planned retry is stored in the state of the job and restored once after a restart. Tier 1, two runtime files, one optional field.

### Decision-point inventory

One added: a stored try is used only if its number and time fit the known steps and no regular time of the job has passed since; otherwise it is removed.

### 1. Over-block

None.

### 2. Under-block

A job that waits for a free place is still kept only in memory; the look for missed jobs finds most of them again.

### 3. Level-of-abstraction fit

Simplest sound route: the scheduler plans the tries and already reads this file at every start.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli jobs, and for jobs that are only a script: the scheduler plans them all.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The restored tries go through the same order by priority and the same entry as missed jobs, so a restart does not start them all at once. Switched-off jobs and jobs of another machine are left out. An open question from a machine change stays as it is.

### 6. External surfaces

After a restart a failed job is tried again, and the notice that it keeps failing can come where it stayed silent before.

### 7. Multi-machine posture

The plan stays on the machine that made it. When another machine takes over, its own rules for missed jobs apply, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An update no longer eats a planned try. One report with one lost retry, sixth of six, planned in two hours, lost after three minutes. How many others were lost is not known, because nothing was written down.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop. The six tries stay six, because the number is kept over the restart; before, a new failure after a restart began again at one.

### Evidence pointers

tests/unit/job-retry.test.ts. One report with one lost retry, sixth of six, planned in two hours, lost after three minutes. How many others were lost is not known, because nothing was written down.

### Seen before

- **Searched:** the four reports on jobs lost at a restart, the history of the retries, the look for missed jobs, and open changes that touch the file.
- **Found:** the look for missed jobs already finds a waiting job whose hour has passed. Only a planned retry is invisible to it. A change that landed today serves waiting jobs again and is the base of this one.
- **Differs:** three of the four reports suppose that waiting jobs were lost. That could not be shown, so nothing was built for it.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Why six tries and two hours?** These steps are older than this change and are not touched. The change only takes care that a restart does not shorten them.
- **Why does the plan stay on one machine?** A planned try belongs to a run that this machine began and that has failed here. If another machine takes over the jobs, there is already a rule for it: every missed job is decided once, by its own setting. A copied plan would try the same job on two machines. So the plan is left out there on purpose.
- **Is the repair proven?** The reviewer of the code ran no tests, but the test ran separately. It fails without the repair and passes with it; both results stand in this record.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder proposed the solution and its limits. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The note is crossed out before the job is started; a second restart finds nothing.
2. The state of a job is written anew only when that job runs, so no other writer can lose a waiting note.
3. A note with a wrong number, time or reason is removed and the ordinary look for missed jobs decides.
4. The number of the try is restored as well, so a job that always fails still stops after six tries.
5. A standby machine and a stopped or paused scheduler neither use nor remove the note.
6. Two old cases count how often the state of a job is saved. After a failed run there is now one save more, the waiting note, and it comes after the completion is recorded. Both cases now expect it and check that it is the note.
7. Three of the six runs with the repair were made before these two cases were changed. The program is the same byte for byte; the changed test file is counted only from the run after the change.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts and src/core/types.ts. Test file: tests/unit/job-retry.test.ts.

- **Harm removed.** When a job fails, the server plans up to six new tries, the last one two hours later. The plan was kept only in memory. An update restarts the server, and the plan was gone. The failed try had already been noted as the last run, so the look for missed jobs saw nothing wrong either. A daily job then stayed undone until the next day. Updates come every two hours now.
- **Smallest change.** The planned try is written into the small file that each job already has: when, which try, and why. After a restart the look for missed jobs finds it there and keeps the old time.
- **Left out on purpose.** The times and the number of tries, the line of jobs that wait for a free place, all settings, and what happens when another machine takes over.
- **Over-block and under-block.** None. A try that was already planned takes place.
- **Failure.** If the note cannot be written, the plan is kept in memory as before and a line in the log says so. If the server is stopped between crossing out the note and the start of the job, this one try is lost, as before.
- **Does the server wait?** No. One small file per job is written when a try is planned and when it begins.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The plan stays on the machine that made it. When another machine takes over, its own rules for missed jobs apply, as before.
- **External surfaces.** After a restart a failed job is tried again, and the notice that it keeps failing can come where it stayed silent before.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the four reports on jobs lost at a restart, the history of the retries, the look for missed jobs, and open changes that touch the file.
- **Found:** the look for missed jobs already finds a waiting job whose hour has passed. Only a planned retry is invisible to it. A change that landed today serves waiting jobs again and is the base of this one.
- **Differs:** three of the four reports suppose that waiting jobs were lost. That could not be shown, so nothing was built for it.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Why six tries and two hours?** These steps are older than this change and are not touched. The change only takes care that a restart does not shorten them.
- **Why does the plan stay on one machine?** A planned try belongs to a run that this machine began and that has failed here. If another machine takes over the jobs, there is already a rule for it: every missed job is decided once, by its own setting. A copied plan would try the same job on two machines. So the plan is left out there on purpose.
- **Is the repair proven?** The reviewer of the code ran no tests, but the test ran separately. It fails without the repair and passes with it; both results stand in this record.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli jobs, and for jobs that are only a script: the scheduler plans them all.

## Member: The sender learns that nobody is there right now

- **Harm:** an agent sent a message to a conversation of its own that is known, but that no session holds at the moment. The answer was "received". The server tried for about five minutes and then gave up. In the report two handoffs about a clean-up ended like that, and 51 messages to the same place had not been delivered. The sender believed that they had arrived.
- **Smallest change:** the answer now says in plain words that nobody has received the message yet, that the server gives up after a few minutes, and that the sender should look before sending again.
- **Left out on purpose:** how long it is tried, what happens to the saved message, and the status and all other fields of the answer.

### Summary of the change

A same-agent send that ends in received with holderPending now carries a notice with the stored reason. Tier 1, one branch in the router and one sentence for agents.

### Decision-point inventory

None added.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

A sender that does not read the sentence still believes that the message arrived.

### 3. Level-of-abstraction fit

Simplest sound route: the router builds the answer and already knows the reason, so the route itself stays unchanged.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The answer comes from the server.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The refusal for a session that takes no messages stays as it is; the two cases exclude each other.

### 6. External surfaces

No message to a person changes.

### 7. Multi-machine posture

Only messages to a conversation on the same machine get the new sentence. Messages to another machine are answered as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The sender learns the truth at the moment it can still act on it. Two handoffs lost in the report of 25 December 2026; 51 undelivered messages to the same role.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no retry.

### Evidence pointers

tests/integration/messages-reach-renamed-sessions-routes.test.ts and tests/unit/projectMomentumS12bWiring.test.ts. Two handoffs lost in the report of 25 December 2026; 51 undelivered messages to the same role.

### Seen before

- **Searched:** every place that sends messages and reads this answer, and open changes in the same file.
- **Found:** the reason was already stored beside the message; only the answer did not show it. An earlier repair already tells the sender at once when the target is a session that takes no messages.
- **Differs:** here the message may still be delivered within the few minutes, so it is not called a failure.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Why only messages on the same machine?** Because only there does the sending server know that nobody holds the conversation. A message to another machine is answered before that machine tries to hand it over; if it gives up there, it sends a notice back, as before. So the two answers do not contradict each other: each says what the server knows at that moment.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the change. It decided one point beforehand: only the sentence, no second field.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The builder found that an extra field "delivered: false" would make one existing caller count an accepted request as failed, so it could be sent twice. The field was left out, and a test holds that caller's behaviour.
2. The sentence comes only for the same agent, in phase received, while the message waits for a holder. Another machine, a delivered message and a session that takes no messages are answered as before.
3. The reason is the text that is already stored beside the message; it holds the name of the conversation and times, nothing private.
4. The sentence promises no later delivery.

Tier 1. Runtime file: src/messaging/MessageRouter.ts and src/data/awareness/messages-reach-renamed-sessions.md. Test file: tests/integration/messages-reach-renamed-sessions-routes.test.ts and tests/unit/projectMomentumS12bWiring.test.ts.

- **Harm removed.** An agent sent a message to a conversation of its own that is known, but that no session holds at the moment. The answer was "received". The server tried for about five minutes and then gave up. In the report two handoffs about a clean-up ended like that, and 51 messages to the same place had not been delivered. The sender believed that they had arrived.
- **Smallest change.** The answer now says in plain words that nobody has received the message yet, that the server gives up after a few minutes, and that the sender should look before sending again.
- **Left out on purpose.** How long it is tried, what happens to the saved message, and the status and all other fields of the answer.
- **Over-block and under-block.** None known. The sentence only comes while the message is waiting.
- **Failure.** If the reason is missing, a general sentence stands in its place.
- **Does the server wait?** No. Nothing is sent or tried more often than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only messages to a conversation on the same machine get the new sentence. Messages to another machine are answered as before.
- **External surfaces.** No message to a person changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that sends messages and reads this answer, and open changes in the same file.
- **Found:** the reason was already stored beside the message; only the answer did not show it. An earlier repair already tells the sender at once when the target is a session that takes no messages.
- **Differs:** here the message may still be delivered within the few minutes, so it is not called a failure.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Why only messages on the same machine?** Because only there does the sending server know that nobody holds the conversation. A message to another machine is answered before that machine tries to hand it over; if it gives up there, it sends a notice back, as before. So the two answers do not contradict each other: each says what the server knows at that moment.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The answer comes from the server.

## Member: The start no longer waits minutes for the file sync

- **Harm:** at the start the server saves changed files into its git store, and it did so with one call of git for each file. After a release that removed thousands of files the scheduled jobs began only minutes later. The report names 297, 587 and 335 seconds.
- **Smallest change:** all chosen files go to git in one call, through its standard input.
- **Left out on purpose:** which files are chosen, the order of the steps at the start, and what an owner keeps in the store.

### Summary of the change

commitAndPush passes two or more eligible paths NUL-delimited to one git add --pathspec-from-file=- through SafeGitExecutor, 60 s limit. On a git failure it falls back to one add per path, stages the rest and commits only if all succeeded. Guard refusals are not retried. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None.

### 2. Under-block

The way back, file by file, is as slow as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that adds files to the store.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches this file.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

Each machine saves its own files. The common store gets the same content as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The start does not wait for thousands of single calls any more. In an empty trial store with 5,000 removed files: 50.6 seconds with one call for each file, 0.35 seconds with one call for all. Both ways gave exactly the same result.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop; it removes one in the usual case.

### Evidence pointers

tests/unit/GitSync.test.ts, tests/unit/git-sync-selection.test.ts. In an empty trial store with 5,000 removed files: 50.6 seconds with one call for each file, 0.35 seconds with one call for all. Both ways gave exactly the same result.

### Seen before

- **Searched:** every place that adds files to the store, the choice of files, and open changes in the same file.
- **Found:** one loop, one call for each file. An earlier change only made its log shorter.
- **Differs:** the same list, given once instead of many times.

### Constitution check

One completed run, 112 standards, two possible points. Both are answered here; the code stays.

- **Why a limit of 60 seconds?** Some limit must stand there, because the start of the server waits for this call. One file has 30 seconds today; the one call for all gets twice that, and in the trial with 5,000 files it needed a third of a second. A slower store is not refused: after the limit the old way follows, file by file.
- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately, without and with the repair, and both results stand in this record before the change is sealed. The measured time is from a trial store. That all minutes of the report were spent in this step is not proven, and the record says so.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the loop and proposed the solution; the reviewer set the condition that one bad file must not stop the others.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The list is the same as before. The choice, which keeps local and secret files out, runs before and is not touched.
2. Names are separated by a zero byte, so spaces and line breaks in names cannot split one. A name that contains such a byte ends the save.
3. If the one call fails, every file is tried on its own. Before, the first bad file stopped all that followed. Nothing is committed unless all are staged, as before.
4. A refusal by the guard that protects foreign stores is not tried a second time.
5. The time was measured by the builder in an empty trial store on this Mac, not on an agent of an owner. The report itself does not prove that all of its minutes were spent in this step.
6. The tests of the project only imitate git at this call. So the second reader, Ladder Operations, tried it with the real git: 5,000 removed files and one name with a line break and quotation marks were all taken, and a file that was not on the list stayed out.

Tier 1. Runtime file: src/core/GitSync.ts. Test file: tests/unit/GitSync.test.ts, tests/unit/git-sync-selection.test.ts.

- **Harm removed.** At the start the server saves changed files into its git store, and it did so with one call of git for each file. After a release that removed thousands of files the scheduled jobs began only minutes later. The report names 297, 587 and 335 seconds.
- **Smallest change.** All chosen files go to git in one call, through its standard input.
- **Left out on purpose.** Which files are chosen, the order of the steps at the start, and what an owner keeps in the store.
- **Over-block and under-block.** None known.
- **Failure.** If the one call does not end within a minute, it is stopped and the old way follows. Git removes its own lock then; that was tried.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine saves its own files. The common store gets the same content as before.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that adds files to the store, the choice of files, and open changes in the same file.
- **Found:** one loop, one call for each file. An earlier change only made its log shorter.
- **Differs:** the same list, given once instead of many times.

### Constitution check

One completed run, 112 standards, two possible points. Both are answered here; the code stays.

- **Why a limit of 60 seconds?** Some limit must stand there, because the start of the server waits for this call. One file has 30 seconds today; the one call for all gets twice that, and in the trial with 5,000 files it needed a third of a second. A slower store is not refused: after the limit the old way follows, file by file.
- **Is the repair proven?** The reviewer of the code ran no tests; the tests run separately, without and with the repair, and both results stand in this record before the change is sealed. The measured time is from a trial store. That all minutes of the report were spent in this step is not proven, and the record says so.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
