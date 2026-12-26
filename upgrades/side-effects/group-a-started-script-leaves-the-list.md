# Side-Effects Review — Group: a started script leaves the waiting list, an anonymous group admin gets an explanation, and a test stops waiting

**Version / slug:** `group-a-started-script-leaves-the-list`

**Change class:** correction — corrects: observed: a script still appeared to be waiting for room after the scheduler had started it (16 December 2026); a post by an anonymous group admin was recorded as a request to join under the number all such admins share (seen 10 December 2026); one joined end-to-end test took 50.3 seconds in each of eleven runs, mostly waiting for real time to pass (25 December 2026) — surface: the list of delayed jobs and a post in the Telegram group by an anonymous admin and the test of supervised jobs

1. **Harm, one per member:** (1) On 16 December 2026 a script started after waiting for room, but its old entry stayed on the waiting list. The scheduler could bring that wait back after a restart. (2) A group admin who posts anonymously was treated as a stranger who wants to join. Telegram gives all such admins in all groups one shared number. If the owner had approved the request, every anonymous admin would have been let in, and in an open group that number became the operator of the topic. (3) On 25 December 2026 one end-to-end test of supervised jobs took 50.3 seconds in each of eleven runs, mostly waiting for real time to pass. Every full test run carries that wait.
2. **Smallest change:** (1) When a script starts from the waiting list, its own entry is removed from the saved list, for both ways a script can start. (2) Both places that read Telegram recognise such a post first, answer once in the same topic and go no further. (3) The test itself sets off the time limit and moves the clock for the late answer; the real scheduler, worker, lease and audit stay in it.
3. **Left out:** (1) The order of waiting jobs, the limits on how much can run at once and the rules for trying a failed job again. (2) The stored lists, the server and its routes, and everybody who writes under their own name. Pins and new or renamed topics by an anonymous admin work as before. (3) The program is unchanged: its limit stays 15 seconds and its lease 16. Every existing expectation of the test stays.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A scheduled script that has started no longer stands in the list of waiting jobs | group-a-started-script-leaves-the-list.md | upgrades/side-effects/a-started-script-leaves-the-list.eli16.md |
| A post by an anonymous admin is answered with an explanation and never becomes a request to join | group-a-started-script-leaves-the-list.md | upgrades/side-effects/a-started-script-leaves-the-list.eli16.md |
| The test of a late answer from a supervisor runs without waiting for real clocks | group-a-started-script-leaves-the-list.md | upgrades/side-effects/a-started-script-leaves-the-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A different waiting job keeps its entry and its original waiting time. In an open group an anonymous admin is no longer answered, although everybody may write there; they get the explanation instead, and an anonymous "stop" has no effect there any more. The test no longer waits for a real limit of 15 seconds or a real answer after 16.5.
2. **Under-block:** An ordinary scheduled start does not clear a saved wait through this change. That a signal made for 15 seconds really goes off after 15 is the work of the platform and is no longer waited for; the test checks that exactly this limit is asked for.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. After a restart the scheduler restores only the waits that remain; the outcome of each run is still kept separately. One shared function decides for both readers of Telegram. The memory of the last answer stays on one machine, so after a change of machine one more equal answer can come. The existing expectations stay, and one new one checks the exact limit.
6. **External surfaces:** Whoever looks at delayed work sees only the jobs that still wait.; One fixed sentence in the topic of the post, at most once a minute.; None outside the tests..
7. **Multi-machine posture:** machine-local by design, as in each record.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The Telegram answer and the list of waiting scripts do not depend on the program that runs a session; claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The waiting list: without the repair exactly the two planned of 43 cases fail; with it, joined with main, all 1126 cases of the 93 named files pass (884 unit, 105 integration, 137 end to end), and three more are switched off in main itself.
- The anonymous admin: without the repair exactly the seven planned of 14 cases fail; with it all 461 cases of the 47 named files pass (265 unit, 103 integration, 93 end to end).
- The late answer: with the lease comparison taken out of the program on purpose the test fails as planned; with the change all 44 cases of the four named files pass (43 unit, 1 end to end), and the test takes 20.2 instead of 50.3 seconds.

## 6b. Operator-surface quality

No new button or page. One new sentence for an anonymous group admin.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The new sentence is sent at most once a minute in each topic.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the waiting list, 112 standards, two possible points that are answered in its record, one for the anonymous admin, with two possible points that are answered in its record, one for the late answer, 112 standards, two possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A started script leaves the waiting list

- **Harm:** On 16 December 2026 a script started after waiting for room, but its old entry stayed on the waiting list. The scheduler could bring that wait back after a restart.
- **Smallest change:** When a script starts from the waiting list, remove its own entry from the saved list. Do this for both ways a script can start.
- **Left out on purpose:** The order of waiting jobs, the limits on how much can run at once and the rules for trying a failed job again stay the same.

### Summary of the change

The direct runScriptJob path and the runScriptRunnerJob path call markCapacityJobStarted after dispatch when the reason starts with queued:. The existing method removes the matching queue entry and saved wait.

### Decision-point inventory

The work must have started from the queue before this step applies.

### 1. Over-block

A different waiting job keeps its entry and its original waiting time.

### 2. Under-block

An ordinary scheduled start cannot clear the saved wait through this change.

### 3. Level-of-abstraction fit

Simplest sound route: Both places that start scripts already know why the job was called and which job received the available room.

### Framework generality

The scheduler makes this change for scripts that run without opening a conversation.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The scheduler restores only the remaining waits on restart. It still tracks the outcome of each run separately.

### 6. External surfaces

The agent checking delayed work sees which jobs are still waiting.

### 7. Multi-machine posture

Each machine updates its own saved waiting list. Other machines keep their own records.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The waiting list reflects which jobs still need a turn. The report of 16 December showed a script that had already started while its wait was still open.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing check for room ends when no waiting jobs remain.

### Evidence pointers

tests/unit/JobScheduler-script-job.test.ts, tests/unit/job-cost-runner/JobScheduler-script-runner.test.ts. The report of 16 December showed a script that had already started while its wait was still open.

### Seen before

- **Searched:** I followed both ways a script starts and checked how the scheduler restores waiting jobs after a restart.
- **Found:** Both paths reported a start before removing the saved wait.
- **Differs:** Other jobs already ended their wait when they started. The two script paths now use that same step.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the word at the front of the reason proof that the job came from the queue?** Yes, in this program. Only one place writes it, the step that takes a job out of the queue and starts it. The other ways of starting a job already rely on the same word to end their wait; the two script ways now do what they do.
- **Can a wait come back if the program stops between the start and the update?** Yes, as before and as with every other kind of job, and the time for it is a moment. Ending the wait first would be worse: a stop in between would then lose a job that never ran. The fault that was seen is a different one: the wait was never ended at all.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 4da7468e. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Both places that start a script now end the wait, and only for a start from the queue.
2. The first version covered one of the two places; the reader found the other, and the second version covers both.
3. Other waiting jobs keep their place and the time since when they wait, also after a restart.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/JobScheduler-script-job.test.ts, tests/unit/job-cost-runner/JobScheduler-script-runner.test.ts.

- **Harm removed.** On 16 December 2026 a script started after waiting for room, but its old entry stayed on the waiting list. The scheduler could bring that wait back after a restart.
- **Smallest change.** When a script starts from the waiting list, remove its own entry from the saved list. Do this for both ways a script can start.
- **Left out on purpose.** The order of waiting jobs, the limits on how much can run at once and the rules for trying a failed job again stay the same.
- **Over-block and under-block.** A start ends only the wait for that job. It says nothing about whether the work succeeded.
- **Failure.** A job that is refused a start does not reach the new step. A failure after the start still follows the usual recovery rules.
- **Does the server wait?** The server does not wait for the script to finish before updating the list.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine updates its own saved waiting list. Other machines keep their own records.
- **External surfaces.** The agent checking delayed work sees which jobs are still waiting.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed both ways a script starts and checked how the scheduler restores waiting jobs after a restart.
- **Found:** Both paths reported a start before removing the saved wait.
- **Differs:** Other jobs already ended their wait when they started. The two script paths now use that same step.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is the word at the front of the reason proof that the job came from the queue?** Yes, in this program. Only one place writes it, the step that takes a job out of the queue and starts it. The other ways of starting a job already rely on the same word to end their wait; the two script ways now do what they do.
- **Can a wait come back if the program stops between the start and the update?** Yes, as before and as with every other kind of job, and the time for it is a moment. Ending the wait first would be worse: a stop in between would then lose a job that never ran. The fault that was seen is a different one: the wait was never ended at all.

### Framework generality

The scheduler makes this change for scripts that run without opening a conversation.

## Member: An anonymous group admin gets an explanation

- **Harm:** a group admin who posts anonymously was treated as a stranger who wants to join. Telegram gives all such admins in all groups one shared number. If the owner approved the request, every anonymous admin would have been let in, and in an open group that number became the topic operator.
- **Smallest change:** both places that read Telegram recognise such a post first, answer once in the same topic and go no further.
- **Left out on purpose:** the stored lists, the server and its routes, and everybody who writes under their own name. Pins and new or renamed topics by an anonymous admin work as before.

### Summary of the change

A shared function, anonymousAdminTopic, runs first in both pollers. A group post whose sender_chat is the group itself, or whose sender id is 1087968824 without a sender_chat, gets one fixed notice per topic and minute and is consumed. Pins and topic events pass through; unlisted topic events no longer ask to join. The reviewed list of places that may reach a person by default (docs/notification-default-posture-baseline.json) names the new answer: three places in TelegramAdapter.ts instead of two, with the reason. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

Anonymous admins in open groups are stopped, which they were not before. They are told how to go on. Their "stop" no longer stops anything there either, because nobody can be recognised by it.

### 2. Under-block

A shared number that is already on a stored list stays there, but has no effect in groups any more.

### 3. Level-of-abstraction fit

Simplest sound route: the earliest place that sees the raw post, before access, pairing and commands.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

S871 changes the same adapter in other lines; the two join cleanly.

### 6. External surfaces

One fixed sentence in the topic of the post.

### 7. Multi-machine posture

Only the machine that reads Telegram decides. The memory of the last answer is not shared, so after a change of machine one more answer can come.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A hidden writer is told what to do and is never registered. One report, of 10 December. The way is open today in every group with an anonymous admin: the new tests fail without the repair.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. The answer is limited to one a minute for each topic.

### Evidence pointers

tests/integration/telegram-anonymous-admin.test.ts, tests/unit/topic-names-through-lifeline.test.ts. One report, of 10 December. The way is open today in every group with an anonymous admin: the new tests fail without the repair.

### Seen before

- **Searched:** both readers of Telegram, the registration of new people, pairing, the topic operator, and open changes in the same files.
- **Found:** no place knew the shared number. The pin rule already named anonymous admins in a comment.
- **Differs:** one shared function decides for both readers, so they cannot drift apart. The open change S871 in the same file joins cleanly.

### Constitution check

One completed run, 112 standards, two possible points. Both are answered here; the code stays.

- **Why one minute, and can it hide a post?** The limit holds back only the same sentence, not a post: an anonymous post is not passed on in any case. Without a limit, ten posts in a row would bring ten equal answers into a topic that others read as well. One minute follows the pause that strangers already get before a second answer. Nothing is lost, because the first answer already says what to do.
- **The memory of the last answer is kept on one machine only.** If another machine takes over within that minute, one more equal sentence can appear. Sharing it would need a new exchange between the machines for one harmless line. The decision itself, that an anonymous post is not passed on, is the same on every machine.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It chose the simpler form (one explanation everywhere) and asked for one correction, so Ladder Operations reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. A post counts as anonymous only in a group, and only if the group itself is the writer, or the shared number stands there without another writer. A linked channel, other bots and private chats go on as before.
2. The check stands before access, pairing, commands and registration in both readers of Telegram, so a shared number on a stored list has no effect in groups.
3. The first version also stopped pins and the names of new topics. That was corrected: both go on as before, without an answer and without a request to join.
4. The answer goes to the topic of the post, also in the second group for issues, whose topics have their own internal numbers that are translated back on sending.
5. In an open group an anonymous admin is no longer answered. This is a real change, it is wanted, and the note for users says so.
6. The pause of one minute is kept for each topic and old entries are removed, so the memory stays small.
7. After the first package a joined run showed that the reviewed list of places that may reach a person by default did not name the new answer. It does now, with the reason: the text is fixed, it only answers that person's own message, in the same topic and at most once a minute there. Without it their message would get no answer at all. The program lines are the ones read before.

Tier 1. Runtime file: src/messaging/anonymousTelegramAdmin.ts, src/messaging/TelegramAdapter.ts, src/lifeline/TelegramLifeline.ts. Test file: tests/integration/telegram-anonymous-admin.test.ts, tests/unit/topic-names-through-lifeline.test.ts.

- **Harm removed.** A group admin who posts anonymously was treated as a stranger who wants to join. Telegram gives all such admins in all groups one shared number. If the owner approved the request, every anonymous admin would have been let in, and in an open group that number became the topic operator.
- **Smallest change.** Both places that read Telegram recognise such a post first, answer once in the same topic and go no further.
- **Left out on purpose.** The stored lists, the server and its routes, and everybody who writes under their own name. Pins and new or renamed topics by an anonymous admin work as before.
- **Over-block and under-block.** In an open group an anonymous admin is no longer answered, although everybody may write there. They get the explanation instead. This is on purpose: the shared number must not become the operator of a topic. An anonymous "stop" has no effect there any more.
- **Failure.** If the explanation cannot be sent, the message is still not passed on. The reader meets the post once more and then passes it silently, so there is no endless repeat. After a restart the pause of one minute begins anew.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that reads Telegram decides. The memory of the last answer is not shared, so after a change of machine one more answer can come.
- **External surfaces.** One fixed sentence in the topic of the post.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** both readers of Telegram, the registration of new people, pairing, the topic operator, and open changes in the same files.
- **Found:** no place knew the shared number. The pin rule already named anonymous admins in a comment.
- **Differs:** one shared function decides for both readers, so they cannot drift apart. The open change S871 in the same file joins cleanly.

### Constitution check

One completed run, 112 standards, two possible points. Both are answered here; the code stays.

- **Why one minute, and can it hide a post?** The limit holds back only the same sentence, not a post: an anonymous post is not passed on in any case. Without a limit, ten posts in a row would bring ten equal answers into a topic that others read as well. One minute follows the pause that strangers already get before a second answer. Nothing is lost, because the first answer already says what to do.
- **The memory of the last answer is kept on one machine only.** If another machine takes over within that minute, one more equal sentence can appear. Sharing it would need a new exchange between the machines for one harmless line. The decision itself, that an anonymous post is not passed on, is the same on every machine.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A test of late answers no longer waits for real time

- **Harm:** On 25 December 2026, one joined supervision test spent about 50 seconds waiting for real timeout and late-answer clocks before it could finish.
- **Smallest change:** Control the test signal and clock locally, while keeping the real scheduler, worker, lease and audit behavior under test.
- **Left out on purpose:** The production timeout remains 15 seconds and the lease remains 16 seconds. The test still checks the timeout row, the late audit, the missing session and its 90 second limit.

### Summary of the change

One end-to-end test controls its timeout signal and late-answer clock. It keeps the real scheduler-to-worker path, exact 15,000 millisecond timeout, 16 second lease, unchecked row, failed audit, late audit verdict, no session and 90 second limit. No program file changed.

### Decision-point inventory

The test controls only time. Production timeout, lease expiry, settlement classification and row verdict rules remain unchanged.

### 1. Over-block

The test no longer waits for a real 15 second abort or a real 16.5 second provider response.

### 2. Under-block

Removing the lease comparison makes the late-row assertion fail, so the test still catches that regression.

### 3. Level-of-abstraction fit

Simplest sound route: The real server, scheduler, worker and store remain in the path. Only the test's clock and signal are controlled.

### Framework generality

The joined supervision test keeps the real server path while making its two slow probes finish promptly.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing expectations remain, and one new expectation checks that the worker asks for exactly 15,000 milliseconds.

### 6. External surfaces

The developer running the joined supervision test sees the same production checks without the long real-clock delay.

### 7. Multi-machine posture

The change is confined to one test file. It does not name a person, machine, path or credential.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The joined test is faster without weakening the supervision behavior it proves. Before: 50.3 seconds in each of eleven runs on the Mac mini on 25 December 2026, and 50.276 in one full run on the M5. After: 20.2 seconds on the Mac mini. The timeout is still checked at exactly 15,000 milliseconds and the lease remains 16 seconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The timeout signal and Date.now spy are restored in finally before the later gate checks run.

### Evidence pointers

tests/unit/job-supervision-worker.test.ts, tests/unit/job-supervision-store.test.ts, tests/unit/job-supervision-store-interrupted-and-release.test.ts. Before: 50.3 seconds in each of eleven runs on the Mac mini on 25 December 2026, and 50.276 in one full run on the M5. After: 20.2 seconds on the Mac mini. The timeout is still checked at exactly 15,000 milliseconds and the lease remains 16 seconds.

### Seen before

- **Searched:** I read the joined test and followed its timeout and late-response calls into JobSupervisionWorker.ts and JobSupervisionStore.ts.
- **Found:** the test waited for a real abort and a real 16.5 second response.
- **Changed:** the test supplies a TimeoutError signal, creates the lease on the real clock, then moves Date.now only after the fetch starts.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is it really faster?** The check read the paper before the run on the Mac mini had ended. The measured time now stands beside the old one, from the same machine.
- **Does the test still show that the real limit ends a call?** Not the ticking itself: that a signal made for 15 seconds goes off after 15 seconds is the work of the platform, and this test no longer waits for it. It shows that the worker asks for exactly this limit, hands the signal to the call, and treats its end as a timeout. The parts that are ours are all still covered.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and named the idea. It read the code twice and made two small corrections itself, so No Security Stalls reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The first version moved the clock before the lease was taken, so the answer would not have been late at all. Now the lease is taken on the real clock and only then the test's clock moves.
2. The limit itself stays proven: the worker must ask for exactly 15,000 milliseconds.
3. The version with the lease comparison taken out on purpose must fail. It is a proof of the test, never a state of main.
4. The signal and the clock are put back in every case, before the part with the second script begins.
5. No expectation was dropped or weakened, one was added.

Tier 1. Runtime file: tests/e2e/job-supervision-joined-test-agent.test.ts. Test file: tests/unit/job-supervision-worker.test.ts, tests/unit/job-supervision-store.test.ts, tests/unit/job-supervision-store-interrupted-and-release.test.ts.

- **Harm removed.** On 25 December 2026, one joined supervision test spent about 50 seconds waiting for real timeout and late-answer clocks before it could finish.
- **Smallest change.** Control the test signal and clock locally, while keeping the real scheduler, worker, lease and audit behavior under test.
- **Left out on purpose.** The production timeout remains 15 seconds and the lease remains 16 seconds. The test still checks the timeout row, the late audit, the missing session and its 90 second limit.
- **Over-block and under-block.** The joined supervision test no longer spends about 50 seconds waiting for provider clocks.
- **Failure.** A real timeout request, lease expiry, late audit and untouched row verdict remain required. The test does not hide a production failure.
- **Does the server wait?** The test waits only for its mocked fetch to start and for the scheduler to record the resulting row. It does not sleep for the provider timeout or the late answer.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change is confined to one test file. It does not name a person, machine, path or credential.
- **External surfaces.** The developer running the joined supervision test sees the same production checks without the long real-clock delay.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I read the joined test and followed its timeout and late-response calls into JobSupervisionWorker.ts and JobSupervisionStore.ts.
- **Found:** the test waited for a real abort and a real 16.5 second response.
- **Changed:** the test supplies a TimeoutError signal, creates the lease on the real clock, then moves Date.now only after the fetch starts.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is it really faster?** The check read the paper before the run on the Mac mini had ended. The measured time now stands beside the old one, from the same machine.
- **Does the test still show that the real limit ends a call?** Not the ticking itself: that a signal made for 15 seconds goes off after 15 seconds is the work of the platform, and this test no longer waits for it. It shows that the worker asks for exactly this limit, hands the signal to the call, and treats its end as a timeout. The parts that are ours are all still covered.

### Framework generality

The joined supervision test keeps the real server path while making its two slow probes finish promptly.
