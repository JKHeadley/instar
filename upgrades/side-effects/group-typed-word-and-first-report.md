# Side-Effects Review — Group: a typed message and the first report after a start are no longer lost

**Version / slug:** `group-typed-word-and-first-report`

**Change class:** correction — corrects: observed: between 19 and 26 December 2026, 24 messages to standing conversations were typed into a session that ended before reading them, and were then given up; on 26 December 2026 a full test run was red because the computer had paused one test for a moment; on 25 December 2026 the check after a restart recorded that the message fetcher was missing, while its seven other checks passed — surface: messages between sessions around a restart and twelve cases in ten test files and the first report of the message fetcher to a newly started server

1. **Harm, one per member:** (1) A message that had been typed into a session was lost when that session ended before reading it. The second attempt after five minutes looked only for the ended session, also when the conversation had been running again for minutes. Each sender got a notice; the message itself never arrived. (2) A full test run of a change was red although that change had no part in it: a test measured 103 milliseconds where 70 were allowed. Seen once, on 26 December 2026; the run had to be repeated. Eleven more cases in nine other files have the same kind of limit and have not failed since 30 November. (3) After a start of the server the message fetcher reports once. When that report was lost, the next one followed only after 15 minutes, and the check after a restart could record that the message fetcher was missing although it was running. That this was the reason on that day is not proven, because a lost report left no line.
2. **Smallest change:** (1) When the session a message was typed into has ended, the message is unread and its address belongs to a Telegram topic, it goes back to the normal waiting for that conversation. The rule for a first message decides from there. (2) Twelve cases in ten test files. Six check the fact itself and need no clock. Five measure speed, keep their limit and take the fastest of five runs. One has a deadline to show and may take 5 seconds. (3) A report without an answer is sent again on the next round, every 15 seconds; after 40 lost ones in a row it rests 15 minutes. The first loss and the return are written to the log.
3. **Left out:** (1) Job runs, sessions without a topic, a topic held on another machine, and messages bound to one exact session: they end as before, with a notice. (2) One case that allows a whole second for a thousand calls, and all limits of 200 milliseconds and more. (3) The check after a restart itself, its time limit, and what the report contains.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The second attempt for an unread message reaches the next session of the same conversation | group-typed-word-and-first-report.md | upgrades/side-effects/typed-word-and-first-report.eli16.md |
| Twelve cases in ten test files check the fact itself or take the fastest of five runs | group-typed-word-and-first-report.md | upgrades/side-effects/typed-word-and-first-report.eli16.md |
| The first report of the message fetcher is repeated until the server answers | group-typed-word-and-first-report.md | upgrades/side-effects/typed-word-and-first-report.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use, in the code or in a test run, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A message that would have been given up waits up to five more minutes for its conversation before the sender hears that it failed. The first report blocks nothing.
2. **Under-block:** When the notes of an ended session are missing, the server cannot see whether a message had been read; such a message can arrive twice. A program that is slow only now and then passes the five speed cases; they are there to catch one that is always slow. A message fetcher that is really missing is recorded as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member may change or delete anything it could not change or delete before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The look whether a message was read comes first, so a message that was read is never typed again. After a second typing the existing limit holds. The test cases build their own objects and touch nothing outside. Two reports of the message fetcher are never on their way at the same time; a new server gives it all its tries again.
6. **External surfaces:** a message typed just before a restart arrives after it, some minutes late; a sender gets a failure notice less often; none for the tests; two lines in the log of the message fetcher; no page, button or message.
7. **Multi-machine posture:** as in the members' records: only the machine that typed a message sends it again, and a conversation held on another machine is not followed; each machine has its own message fetcher and server. The tests store and share nothing.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The second attempt for a message and the first report of the message fetcher are the same for every framework. Whether a message was read is known only where the framework tells it, as before. The third change touches test files only.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Messages around a restart: without the change exactly the three planned cases fail. With it, joined with the main branch of 26 December, 548 unit, 273 integration and 141 end-to-end cases pass; one is skipped, which the main branch itself skips.
- The short clock limits: 775 of 775 cases pass on the Mac mini on 26 December, none skipped. With four faults put into the program, exactly the four planned cases fail.
- The first report: without the change six of its 7 cases fail. With it, joined with the main branch of 26 December, 634 unit, 87 integration and 53 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer. An unread message gets one more delivery, and the limit of tries that is already there still holds. The first report of the message fetcher is repeated on a round that already runs, never two at once, and rests 15 minutes after 40 lost ones in a row.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for messages around a restart, six points in three groups, all answered in the record, one run for the short clock limits, three points, all answered in the record, one run for the first report, two points about the same place, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A typed message survives the restart of its conversation

- **Harm:** a message that had been typed into a session was lost when that session ended before reading it. The resend after five minutes looked only for the ended session, also when the conversation had been running again for minutes. Counted from the message store: 24 messages to standing conversations from 2026-12-19 to 2026-12-26, three of them on the last day. Each sender got a notice; the message itself never arrived.
- **Smallest change:** when the session a message was typed into has ended, the message is unread, and its address belongs to a Telegram topic, the message goes back to the normal waiting for that conversation. The rule for a first message to a restarted conversation decides from there. No setting removes the fault, and none is added.
- **Left out on purpose:** job runs, sessions without a topic, a topic held on another machine, and messages their sender bound to one exact session: all of them end as before, with a notice.

### Summary of the change

A message typed into a session that ended before reading it was given up: the resend looked only for the ended session. When the address belongs to a Telegram topic, the message now waits for the next session of that conversation and is typed there once. Tier 1, two runtime files.

### Decision-point inventory

`whether an unread message leaves its ended session` — invariant; basis: enumerable-domain; evidence: only the next session of the same Telegram topic continues a conversation, and the existing address rule answers exactly that; every other case keeps the old ending.

### What happens in both cases

Before: the resend looked for the ended session, gave up and told the sender, although the conversation was running again. After: the resend reaches the next session of the same conversation once. If the conversation does not come back in time, the sender is told, as before.

### 1. Over-block

None found. A message that would have been given up now waits up to five more minutes for its conversation before the sender hears that it failed.

### 2. Under-block

A message to a session without a Telegram topic is still given up when that session ends. A message is also given up when the conversation does not come back within the usual wait, and when a session ends between the look and the typing.

### 3. Level-of-abstraction fit

The retry loop finds that the session has ended; the router, which already owns the rule for the first delivery, decides whether the conversation goes on. No second rule was written.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The check whether a message was read comes first, so one that was read is never typed again. After a second typing the existing limit holds: still unread means failed, and the sender is told. If the conversation is closed, the existing waker may start it, as for a first message. When the record of the ended session is missing or unreadable, the read check answers "not read", as before; such a message can then be typed a second time.

### 6. External surfaces

A message typed just before a restart now arrives after it, some minutes late. A sender gets a failure notice less often, and up to five minutes later.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; messages between sessions arrive after a restart

### 7. Multi-machine posture

The same on every machine: only the machine that typed the message does the resend. A conversation that is now held on another machine is not followed; the sender is told, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, six possible violations, in three groups.

- **Bug-Fix Evidence Bar.** Right, and corrected in the public sentences: they now say what the server does, not that every message arrives. The failure itself was read in the message store 24 times; the cases reproduce its order of events with stand-in sessions. The live proof is the next natural case after installation.
- **Verify the State, Not Its Symbol.** Right as a description, and named in the limits: when the record of the ended session is missing or unreadable, a message counts as not read, as before this change, and can then be typed twice. Accepted by the author and the reader, because a message that comes twice carries the same id, and a lost one is worse.
- **Judgment Within Floors (two entries), Ownership-Gated Side Effects, Channel Parity.** These name limits that this change found and did not make: the five-minute read check, the five-minute wait, the single resend, and the notice instead of a transfer to another machine. The address rule for a first delivery knows only Telegram topics as conversations, and this change uses that rule unchanged. All 24 counted messages went to such topics.

### Conclusion

A typed message no longer dies with its session when the conversation goes on. The live proof is the next count of messages given up for an ended session.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/delivered-means-read.test.ts.

### Seen before

- **Searched:** the retry loop, the router, the address rule, their specification, open pull requests on the same files, and our own notes about messages lost at a restart.
- **Found:** the first delivery already follows a conversation into its next session; the resend was held to the old session on purpose, so that no stranger under the same name gets a message.
- **Differs:** that protection stays; only the next session of the same Telegram topic is now accepted.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading (2026-12-26), on the exact commit of this package. The reader checked that there is no endless loop (the mark of the one resend stays, so a second session that does not read the message ends it with a notice), that the binding to a session is dropped only when that session has ended and the rule of first delivery finds the conversation, and that a message bound to one exact session never gets there. The reader accepted that a message can arrive twice when the record of the ended session is missing, and asked for one sentence on the remaining gap, which is there.

Tier 1. Two runtime files: src/messaging/MessageRouter.ts, src/messaging/DeliveryRetryManager.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** A message that had been typed into a session was lost when that session ended before reading it. The resend after five minutes looked only for the ended session, also when the conversation had been running again for minutes. Counted from the message store: 24 messages to standing conversations from 2026-12-19 to 2026-12-26, three of them on the last day. Each sender got a notice; the message itself never arrived.
- **Smallest change.** When the session a message was typed into has ended, the message is unread, and its address belongs to a Telegram topic, the message goes back to the normal waiting for that conversation. The rule for a first message to a restarted conversation decides from there. No setting removes the fault, and none is added.
- **Left out on purpose.** Job runs, sessions without a topic, a topic held on another machine, and messages their sender bound to one exact session: all of them end as before, with a notice.
- **In both cases.** Before: the resend looked for the ended session, gave up and told the sender, although the conversation was running again. After: the resend reaches the next session of the same conversation once. If the conversation does not come back in time, the sender is told, as before.
- **Over-block.** None found. A message that would have been given up now waits up to five more minutes for its conversation before the sender hears that it failed.
- **Under-block.** A message to a session without a Telegram topic is still given up when that session ends. A message is also given up when the conversation does not come back within the usual wait, and when a session ends between the look and the typing.
- **Layer and authority.** The retry loop finds that the session has ended; the router, which already owns the rule for the first delivery, decides whether the conversation goes on. No second rule was written. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The check whether a message was read comes first, so one that was read is never typed again. After a second typing the existing limit holds: still unread means failed, and the sender is told. If the conversation is closed, the existing waker may start it, as for a first message. When the record of the ended session is missing or unreadable, the read check answers "not read", as before; such a message can then be typed a second time.
- **Multi-machine posture.** The same on every machine: only the machine that typed the message does the resend. A conversation that is now held on another machine is not followed; the sender is told, as before.
- **External surfaces.** A message typed just before a restart now arrives after it, some minutes late. A sender gets a failure notice less often, and up to five minutes later.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, six possible violations, in three groups.

- **Bug-Fix Evidence Bar.** Right, and corrected in the public sentences: they now say what the server does, not that every message arrives. The failure itself was read in the message store 24 times; the cases reproduce its order of events with stand-in sessions. The live proof is the next natural case after installation.
- **Verify the State, Not Its Symbol.** Right as a description, and named in the limits: when the record of the ended session is missing or unreadable, a message counts as not read, as before this change, and can then be typed twice. Accepted by the author and the reader, because a message that comes twice carries the same id, and a lost one is worse.
- **Judgment Within Floors (two entries), Ownership-Gated Side Effects, Channel Parity.** These name limits that this change found and did not make: the five-minute read check, the five-minute wait, the single resend, and the notice instead of a transfer to another machine. The address rule for a first delivery knows only Telegram topics as conversations, and this change uses that rule unchanged. All 24 counted messages went to such topics.

### Seen before

- **Searched:** the retry loop, the router, the address rule, their specification, open pull requests on the same files, and our own notes about messages lost at a restart.
- **Found:** the first delivery already follows a conversation into its next session; the resend was held to the old session on purpose, so that no stranger under the same name gets a message.
- **Differs:** that protection stays; only the next session of the same Telegram topic is now accepted.

## Member: Tests with a very short time limit no longer fail when the computer pauses them

### Three questions

1. **Harm removed, and how often:** a full test run of a change was red although that change had no part in it. Seen once, on 26 December 2026, on the M5; the run has to be repeated. Eleven more cases in nine other files have the same kind of limit; none of those nine files has failed in the record since 30 November.
2. **Smallest change:** twelve cases in ten test files. Six check the fact itself and need no clock any more. Five measure speed; they keep their limit and take the fastest of five runs. One has a deadline to show and may take 5 seconds, far more than any pause.
3. **Left out on purpose:** one case that allows a whole second for a thousand calls, and all limits of 200 ms and more. A pause of the size seen does not reach those.

### What is known and what is inferred

- Known: with pauses of 83 ms put in from outside, the old check of the event-loop case failed 8 times in 55 rounds, the new one in none of 30. Without pauses the old check failed 2 times in 234 rounds on a busy computer.
- Known: the program does not count the wait in that case. With a wait of 800 ms instead of 80 the longest value stayed at 107 ms.
- Known: the search found limits written as a number; limits written as a name were looked through by hand. A limit hidden in a helper would not show.
- Inferred: that the M5 paused the process at that moment. The run keeps no record of it.

### What changes

- `tests/unit/event-loop-freeze-attribution.test.ts`: the span must be there when the callback hands back, with at least 18 ms, and the wait adds nothing.
- `tests/unit/JevSignalShadow.test.ts`, `tests/unit/telegram-origin/source-poller.test.ts`: the call comes back without a promise.
- `tests/unit/ReplicatedPeerStreamReader.test.ts`, `tests/e2e/integration-gate-e2e.test.ts`: only the time limit goes; the count of reads and the skipped mark were checked already.
- `tests/unit/a2a-cross-machine-route.test.ts`: the probe gets 60 seconds, so a search that waits for the silent peer runs into the limit of the test.
- `tests/unit/subscription-account-email-repair.test.ts`: the slow answer comes only after the sweep has come back, and the sweep may take 5 seconds at most.
- `tests/unit/TreeTriage.test.ts`, `tests/unit/telegram-markdown-formatter.test.ts`, `tests/unit/providers/adapters/openai-codex/canary/codexEventNormalizerCanary.test.ts`: the fastest of five runs is compared with the same limit as before.

### 1. Over-block

None.

### 2. Under-block

A program that is slow only now and then passes the five speed cases; they are there to catch one that is always slow.

### 3. Level-of-abstraction fit

In the cases themselves. The program is not changed.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None: each case builds its own objects.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a case fails only when the program is at fault. The wider way, higher limits everywhere, is out: it only moves the point at which a pause breaks a case. Failure prevented: a red run for a change that is not the cause. Guard: with four faults put into the program, four of the cases fail.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all test files for a clock time compared with a limit, the record of test runs since 30 November, the program behind each case
- **Found:** twelve cases in ten files with a limit under 200 ms; one failure, on 26 December
- **Differs:** earlier repairs of this kind gave a longer limit to tests that start programs; these start none.

### Constitution check

26 December 2026, 15:13 PT, one run on the draft, completed, 113 standards, THREE POINTS. (1) The formatter case still called itself p99 although it takes the fastest of five runs: RIGHT, the case has a new name. (2) The case of the account repair no longer shows that the sweep ends near its deadline: RIGHT, and measured: a deadline 60 seconds late passed in the full lane. The case now has a limit of 5 seconds, far above any pause. (3) A program that blocks and then returns nothing would pass in two cases: in the first the network never answers, so a blocking wait never comes back; in the second closing only stops a timer. An earlier run on the first, smaller draft at 15:10 had ONE POINT: the length of the span was not checked. RIGHT, a lower limit of 18 ms was added.

### Second-pass review

**Reviewer:** Ladder Operations (non-author): CODE PASS on 0b5ff2fc, 26 December 2026. The wider form was read in full on c780ef10; since then one case got a new name and one a limit of 5 seconds.

## Member: A lost sign of life after a restart is sent again

- **Harm removed.** When the server starts, the part that fetches the messages from Telegram reports to it once. The report waits at most five seconds. If the server is still busy starting, the report is lost, and the next one went out only after fifteen minutes. The check that asks after a restart whether everything came back looks for about eight and a half minutes. On one of our machines it recorded "no sign of the message fetcher" after 5 of 11 restarts, the last time on 25 December 2026. Such a record speaks against a restart that nobody watches.
- **Smallest change.** The time of the last report is noted only when the server has answered. Until then the round that runs every 15 seconds anyway sends it again, never two at once, and after ten minutes without an answer it rests for fifteen. The first lost report and the first one that arrives write one line each into the log.
- **Left out on purpose.** The check after a restart itself, its times, and the fifteen minutes between two reports that arrived.

### Over-block and under-block

none known. While a server is reachable but broken, one small local request goes out every 15 seconds for ten minutes, then it rests for fifteen; before, it was one every 15 minutes. A message fetcher that is really not running still sends nothing, and the check still records it. If the server needs longer than the check looks, the check still fails. The check counts a report only when the server could also verify who sent it. A server that answers but could not verify it at that moment gets the next report after 15 minutes, as before; if one of the failed checks was of that kind, this change does not cure it. The next eleven restarts are counted the same way.

### Failure modes

A report without an answer changes nothing else: messages are fetched and passed on as before.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. No new timer: the round that runs every 15 seconds sends at most one small local request, never two at once, and rests fifteen minutes after an answer or after 40 lost reports in a row.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about one machine and its own server. Each machine does it for itself.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the change that brought this report in, the ones about the check after a restart, and open changes that touch the message fetcher.
- **Found:** the change that brought the report in, with the sentence that the next real message does the same. The check after a restart came later and does not count a message.
- **Differs:** none of them repeats a lost report.

### Constitutional review

One run on this record on 26 December 2026, completed, two possible findings, both about the same place.

- **No Unbounded Loops.** Right, and it changed the code. A lost report was repeated every 15 seconds without an end. Now it rests fifteen minutes after 40 lost reports in a row, which is ten minutes, a little longer than the check after a restart looks.
- **Capacity Safety, No Unbounded Self-Action.** The same point. One attempt is one small request to the server on the same machine, never two at once; the number in a row is now limited, and a test counts it.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change

Read in three versions on 26 December 2026, the last one at head a02e2e26. Result: PASS for the code. The runs are read separately.

What the reading changed on the way:

1. A new server now gets all its tries. Before, reports lost by the old server counted against the new one, which could leave it a single try and then the fifteen minutes again.
2. The limit of the change stands in this record: a server that answers without having verified the sender still gets the next report after fifteen minutes.

### Framework generality

The change is framework-agnostic: it is about the message fetcher and its server and has no branch on claude-code, codex-cli or gemini-cli.
