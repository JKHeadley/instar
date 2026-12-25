# Side-Effects Review — Group: finished cards leave the list, and a failing job is always shown

**Version / slug:** `group-two-lists-tell-the-truth`

**Change class:** correction — corrects: observed: on 25 December 2026 the live Work Board of one agent held 789 open cards whose promise was already recorded as delivered or withdrawn and that no call could close; reports (fc8a78f1, 573e2ce2) of 22 and 25 December 2026 of a scheduled job that failed 236 times in a row while nobody was told, because the agent had no messaging service — surface: the list of cards that have not started on the Work Board and the notice about a scheduled job that keeps failing

1. **Harm, one per member:** (1) 789 of the 1,119 agent cards on one live Work Board stood open although the promise behind them was recorded as delivered (473) or withdrawn (316). About 27 new cards come every day, and no call could close them. (2) An agent can work without Telegram and without another messenger. If one of its scheduled jobs fails again and again, the notice for the owner has nowhere to go. It was tried again for ever and nobody ever saw it.
2. **Smallest change:** (1) The sweep that already exists archives a card that never started once every promise it names is delivered or withdrawn, with that reason, at most 25 cards in one pass. The card is kept and can be put back. (2) Such a notice is kept on the attention list the agent already has for this case, one entry for each job. When the job works again, the entry is closed.
3. **Left out:** (1) expired promises, because nobody touching a promise does not show that it is done, and making fewer new cards at the source. (2) agents with Telegram or another messenger, the times between two reminders, and a push to a paired phone.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Cards a person touched or asked for, cards with recorded work and cards of expired promises stay | group-two-lists-tell-the-truth.md | upgrades/side-effects/two-lists-tell-the-truth.eli16.md |
| Agents with Telegram or another messenger get the notice as before | group-two-lists-tell-the-truth.md | upgrades/side-effects/two-lists-tell-the-truth.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An agent may now take back its own inward card while it never started.
2. **Under-block:** Expired, violated and unread promises keep their card, and so do cards without a promise. The entry is only listed; a paired phone gets no push for it. With Telegram, the notice stays pending as today while the topic for alerts could not be created at the start.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Work recorded later brings an archived card back; a card that was put back is not archived again by the sweep.
6. **External surfaces:** fewer cards in the list of cards not started, each with its reason in its history; one entry for each failing job on the attention list of an agent without a messaging service.
7. **Multi-machine posture:** the cards are written only by the machine that holds the lease, and only while every other active machine reports that it can read an agent archive; the notice about a failing job stays on its machine.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Neither change depends on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The finished cards: without the change exactly the six planned cases fail (5 unit, 1 end to end); with it all 1514 cases of the 89 named files pass (1133 unit, 193 integration, 188 end to end), none skipped.
- The notice about a failing job: without the repair 15 of 17 cases of the test file pass and exactly the two planned ones fail; with it all 1272 cases of the 110 named files that run pass (988 unit, 110 integration, 174 end to end), 3 are switched off in main itself.

## 6b. Operator-surface quality

One reason in the history of an archived card, and one entry on the attention list; no new button.

## 6c. Delight the user

Two lists the owner reads now show what is really open.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The existing sweep gets one more step: at most 25 cards in one pass, each at most once.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the finished cards, three for the notice about a failing job.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A finished promise takes its never-started card with it

### Summary of the change

Harm. 789 of the 1,119 agent cards on the live Work Board stand open although the promise behind them is recorded as delivered (473) or withdrawn (316). About 27 new cards come every day and no call can close them. Counted on December 25.
Smallest change. The existing sweep archives a card that never started once every promise it names is delivered or withdrawn, with that reason, within the limit of the sweep. The archive is the existing one: the card is kept and can be put back.
Left out. Expired promises, because nobody touching a promise does not show that it is done. Fewer new cards at the source is the next change. A card does not come back by itself when its promise is reopened.

### Decision-point inventory

One new decision: whether a card has nothing left to do. It is a fixed check over recorded states: the card never started, no person touched it, it does not come from a verified message of a person, and every promise it names is delivered or withdrawn. No model call. The decision stays with the owner of a promise in every other state.

### 1. Over-block

Nothing new is refused. One refusal gets smaller: an agent may withdraw its own inward card while it never started.

### 1b. Simplest robust route

Archive in the existing sweep. Keep: one step reaches the old cards and the new ones.
A new route or a job for closing. Cut: the archive, its history and its undo already exist.
Close the card at the moment the promise is delivered. Cut: it would miss the 789 old ones and withdrawn promises, and needs a second path.
Stop making these cards. Not cut, but a change of its own: real requests of the owner must keep their card.

### 2. Under-block

Expired, violated and unread promises keep their card, so do cards without a promise. Those are read by their owners. A card with recorded work stays, even if its promise is over.

### 3. Level-of-abstraction fit

The sweep already pairs promises with cards. The rule for an archive stays in one function that every machine uses.

### Framework generality

The change is framework-agnostic. It launches and addresses no session.

### 4. Signal and authority

The archive gives no permission. A tap of a person always wins, before or after it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

A card that was archived and put back is not archived again by the sweep. Work recorded later brings the card back on every machine. An archive writes one record and no line into a conversation, so nobody gets messages.
On the first day agentWithdrawalsByDay shows several hundred withdrawals. That is this change and no fault; their writer is server:promise-over.

### 6. External surfaces

The number of cards not started falls. The card itself shows the reason in its history. No page or route changes its shape.

### 7. Multi-machine posture

Only the machine that holds the lease writes, 25 cards per pass at most. It reads its own promises and the copies from the other machines; a promise it cannot read keeps the card. It writes nothing until every other active machine has recently reported that it can read an agent archive. That report says a machine reads the record, not which rule it has: a machine on an older build keeps showing the card until it updates and then comes to the same answer.

### 8. Rollback cost

Revert the commit. The archives already written then have no effect and the cards show as open again. No stored data changes.

### Installed agents

The change is in the server program and works after the next update. The sentences for the agents are part of the reference files that every update writes anew.

### Conclusion

Tier 1. One step in an existing sweep, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, enforcement existing: the sweep runs only on the lease holder, at most sweepPerTick archives per pass, each card at most once, and it stops for the pass when another machine is not ready.

### Evidence pointers

tests/unit/agent-work-cards-gate.test.ts holds five new cases, among them "expired stays". tests/unit/work-card-agent-withdraw.test.ts holds the rule and the check of the other machines. tests/e2e/agent-work-cards-alive.test.ts runs the real server with its own wiring.
Older cases changed on purpose: the case that refused every archive of an inward card now asks for recorded work, and the case for the refusal of agentWithdraw names the state it tests. In the gate tests the setup answers that the other machines are ready.

### Seen before

- **Searched:** the request gate, the archive rule, the sweep, their tests, open and recent changes on these files, and the reports on the Work Board.
- **Found:** #5171, #5114, #5098, #4575 and #4477 touch these files. None closes a card when its promise ends. The delivery of a promise writes only a note on the card.
- **Differs:** the archive by an agent was made for cards that wait on the owner and refused the own inward work of the agent.

### Constitution check

The change serves the standard Close the Loop: what is finished must reach a recorded end by itself.
One run on this record on December 25, completed, 112 rules, one possible violation. No code was changed.

- **Judgment within floors.** Named because the limit of 25 per pass is a fixed number. It is the existing setting sweepPerTick, which an owner can change, and it protects the shared journal. What is left over is done in the next pass, so no card is left open for good: 789 cards need 32 passes.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (6e40eb3b on f42a3217, f14ab91b on 0f3268c9, and 9263ed49 on the last head cc797dee, which differs in one line of one test file). The reviewer confirmed the behaviour with a machine on an older build, the order of the checks and the budget, and asked for the two sentences on the readiness report and on agentWithdrawalsByDay, now in sections 5 and 7. No type check or test by the reviewer.

## Member: A failing job is listed for the owner when no messaging service exists

- **Harm:** an agent can work without Telegram and without another messenger. If one of its scheduled jobs fails again and again, the notice for the owner has nowhere to go. It is tried again for ever and nobody ever sees it.
- **Smallest change:** such a notice is kept on the attention list the agent already has for this case, one entry for each job. When the job works again, the entry is closed.
- **Left out on purpose:** agents with Telegram or another messenger, the times between two reminders, and a push to a paired phone.

### Summary of the change

The missing-sink branch of the failure alert gets LocalAttentionItems as third delivery path, active only after activateFailureAlertDelivery. clearFailureAlertState closes the entry. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

The entry is only listed; a paired phone gets no push for it. With Telegram, the notice stays pending as today while the topic for alerts could not be created at the start; no report of this case is known.

### 3. Level-of-abstraction fit

Simplest sound route: the place in the scheduler that already chooses between Telegram and another messenger.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

S1015, S889 and S891 change other parts of the same file; it joins cleanly with main and with S1015.

### 6. External surfaces

A new entry on the attention list of agents without a messaging service.

### 7. Multi-machine posture

Each machine keeps its own list, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The existing list closes the gap; nothing new has to be looked after. Eight reports from 22 to 25 December, from agents without such a service. In one a job had failed 236 times in a row and nobody had been told; in all of them the notice was tried again every hour with the reason "No scheduler delivery sink is configured".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One entry for each job with a fixed name, closed on recovery. The list has its own upper limit.

### Evidence pointers

tests/unit/job-failure-alert-escalation.test.ts. Eight reports from 22 to 25 December, from agents without such a service. In one a job had failed 236 times in a row and nobody had been told; in all of them the notice was tried again every hour with the reason "No scheduler delivery sink is configured".

### Seen before

- **Searched:** every place that decides where the notice goes, every use of the local attention list, and what has landed on the scheduler since the report.
- **Found:** the list exists since the repair for locked security items, and the app already reads it. Only the scheduler did not know it.
- **Differs:** no new list and no new route; the scheduler uses the existing one as its third way.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Is the retry without a brake, and can it go on for ever?** The change ends the endless case. Until now the notice had nowhere to go, so every try failed. Now the first try succeeds and the notice counts as delivered; after that only the existing reminders remain, whose distances the code already sets and widens, and they refresh the same entry. A list that cannot be written keeps the retry of today, with growing distances up to one hour. A test walks through these distances.
- **Does it settle when the job keeps failing?** Yes: one entry for each job, refreshed and never doubled, closed when the job works again. A test counts exactly one entry after a reminder.
- **Is one entry for each job a limit without a reason?** It holds nothing back. The entry carries the newest text and counts how often it was raised; a second entry for the same job would only say the same again.

### Second-pass review

**Reviewer:** Increasing Throughput. It wrote the final form, so it is not an independent reader. The independent reading is the one of Ladder Operations, which also asked that an entry marked as seen is closed too.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The local list is used only when neither Telegram nor a messenger is there and the start has settled which services exist. A Telegram that is only late is not passed over.
2. A list that cannot be written throws, and the notice is tried again as today.
3. The bookkeeping for a delivered notice is the one Telegram and the messenger use; nothing is written twice.
4. A waiting job clears the notice as well, so the closing text does not claim that the job recovered.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-failure-alert-escalation.test.ts.

- **Harm removed.** An agent can work without Telegram and without another messenger. If one of its scheduled jobs fails again and again, the notice for the owner has nowhere to go. It is tried again for ever and nobody ever sees it.
- **Smallest change.** Such a notice is kept on the attention list the agent already has for this case, one entry for each job. When the job works again, the entry is closed.
- **Left out on purpose.** Agents with Telegram or another messenger, the times between two reminders, and a push to a paired phone.
- **Over-block and under-block.** An owner who closes the entry sees it again with the next reminder while the job still fails.
- **Failure.** If the list cannot be written, the notice stays pending and is tried again, as today.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own list, as before.
- **External surfaces.** A new entry on the attention list of agents without a messaging service.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that decides where the notice goes, every use of the local attention list, and what has landed on the scheduler since the report.
- **Found:** the list exists since the repair for locked security items, and the app already reads it. Only the scheduler did not know it.
- **Differs:** no new list and no new route; the scheduler uses the existing one as its third way.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **Is the retry without a brake, and can it go on for ever?** The change ends the endless case. Until now the notice had nowhere to go, so every try failed. Now the first try succeeds and the notice counts as delivered; after that only the existing reminders remain, whose distances the code already sets and widens, and they refresh the same entry. A list that cannot be written keeps the retry of today, with growing distances up to one hour. A test walks through these distances.
- **Does it settle when the job keeps failing?** Yes: one entry for each job, refreshed and never doubled, closed when the job works again. A test counts exactly one entry after a reminder.
- **Is one entry for each job a limit without a reason?** It holds nothing back. The entry carries the newest text and counts how often it was raised; a second entry for the same job would only say the same again.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
