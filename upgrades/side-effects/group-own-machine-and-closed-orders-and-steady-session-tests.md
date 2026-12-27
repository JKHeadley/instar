# Side-Effects Review — Group: an agent may restart its own machine, an order closes with its result, and session tests keep tmux

**Version / slug:** `group-own-machine-and-closed-orders-and-steady-session-tests`

**Change class:** capability — ladder: not applicable: one optional field on a letter between sessions of one agent starts the closing that existed before, a letter without it behaves as today, and a revert takes it away

1. **Harm, one per member:** (1) The instructions forbid an agent to restart a machine by hand, on every machine and in four places. An operator who has given a machine to the agent is asked again each time, and an update that needs the restart waits. In four of six trials with the old text the agent asked again. (2) One part of an agent gives another part an order by letter. The answer with the result left the order open, and a second call was needed to close it. Most answers came without that call, so nearly every order in the list looked open although its work was done. (3) A test run of a change was red although that change had no part in it, seen on 27 December 2026. tmux ends when its last session ends, and a start in that moment is refused; the same refusal had failed other tests seven times from 12 to 19 December.
2. **Smallest change:** (1) Five sentences of the instructions. They tell a machine given to the agent from a computer a person works on, and name the live status for a machine that restarts by itself. LIVE: on with the installation, also for existing agents. (2) One field, closesOrder, on the letter that carries the result. The server then makes the closing that existed before, with the letter as the proof; there is no second store and no second way of closing. LIVE: on with the installation. (3) One line in each of thirteen test files; it calls the helper that repaired the same fault in December. The case that failed now also says why a start failed. LIVE: from its landing, in the tests only.
3. **Left out:** (1) The Restart now card, its routes, the countdown, the weekly restart and the restart by itself after one yes work as before. (2) Who may close an order by the older call, the morning list, the notices, the dates and all orders that are open today stay as they are. Nothing closes by its age. (3) A second attempt in the product, because the product tells tmux to stay before every start; and one shared server for all test files, because its sessions would run with the environment of the file that started it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The instructions tell a machine given to the agent from a computer a person works on | group-own-machine-and-closed-orders-and-steady-session-tests.md | upgrades/side-effects/own-machine-and-closed-orders-and-steady-session-tests.eli16.md |
| One field on the letter with the result makes the closing that existed before | group-own-machine-and-closed-orders-and-steady-session-tests.md | upgrades/side-effects/own-machine-and-closed-orders-and-steady-session-tests.eli16.md |
| Thirteen test files that start real sessions one after the other get their own tmux server | group-own-machine-and-closed-orders-and-steady-session-tests.md | upgrades/side-effects/own-machine-and-closed-orders-and-steady-session-tests.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one corrects an instruction that made agents ask again, one lets the answer with the result close its order, and one ends a chance failure of tests, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the restart sentences a revert does. For the orders a revert does. For the session tests a revert does.

## Side-effects questions

1. **Over-block:** An agent that does not know whose machine it is asks once more than needed. A letter that has not reached its reader yet does not close its order; the answer then holds the finished line that closes it. No test is refused by it.
2. **Under-block:** An agent could take a machine for its own by mistake; the text asks for the own words of the operator and names its limits. A letter with the field closes the order even if its text holds no result; whoever sets the field says that the work is done, as with the older call. A new test file that starts real sessions and does not call the helper has the old gap again; the text of the helper says who needs it. That the red start was refused by tmux is inferred, because that run did not keep the words of the error.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The agent gets no new right on a system; it may use one it has where the operator has given it the machine. An order closes by a letter only if its sender owes the order and its receiver gave it. The session tests give nobody a right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The update step replaces the old sentences in the instruction files of every engine, once. The guides src/data/awareness/machine-restart-now.md and src/data/awareness/machine-care-page.md say the same. The letter route in src/server/routes.ts and src/orders/OrderService.ts use the closing that existed before. The design docs/specs/orders-come-back.md with its overview docs/specs/orders-come-back.eli16.md and the guide src/data/awareness/orders-come-back.md name the new field. Each of the thirteen files has its own server and its own folder and ends the server by its own socket.
6. **External surfaces:** An agent restarts a machine it was given without asking again, and tells the operator after; POST /messages/send takes one new field and its answer has two new words; GET /orders shows a row nobody confirmed as unconfirmed; Nothing of the session tests is visible outside the tests.
7. **Multi-machine posture:** The restart sentences are the same on every machine and ask whose machine it is. An order held on another machine is closed there, over the existing way. The session tests are no part of a running server.
8. **Rollback cost:** revert the commit, or one member's files. New agents get the old restart sentences again; an agent that was updated keeps the new ones until its files are written again. Orders that were closed by a letter stay closed; they are ordinary deliveries. The session tests use the common server again.

## Framework generality

The restart sentences are the same in CLAUDE.md, AGENTS.md and GEMINI.md, so every engine reads the same rule. The orders are the same for every engine: letters between sessions go through the server. The session tests start sessions without depending on one engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The restart sentences: without the change, with the new tests, both cases of the test file fail; with it, joined with main, all 16708 cases of the 88 named files pass (16675 unit, 15 integration, 18 end to end), none skipped. In invented cases an agent with the new text decided right in 22 of 22 trials; no real machine was restarted in them.
- The orders: without the change, with the new tests, 18 of 22 cases of the test file pass and exactly the four new ones fail; with it, joined with main, all 4697 cases of the 266 named files pass (3726 unit, 663 integration, 308 end to end), 4 more are switched off in main itself.
- The session tests: joined with main, all 365 cases of 29 test files pass (169 unit, 117 integration, 79 end to end), none skipped; with one planted refused start exactly the lifecycle case fails and names the reason. 3 of 1,280 starts were refused while tmux may end, none of 2,640 when it is told to stay.

## 6b. Operator-surface quality

No page changes with the restart sentences. No page changes with the orders. No page changes with the session tests.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The restart sentences start nothing by themselves. The orders get no timer that repeats; one answer waits at most five seconds for another machine. The helper of the session tests starts one server per file and ends it after the last case.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The earlier change let the program restart a machine after one yes; the sentences about a restart by hand had stayed. The closing with proof existed; the field only starts it, and a number in the text still closes nothing. The helper of December exists; the session tests only start to use it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (two runs for the restart sentences, on 26 and 27 December, the second on the present wording; one run for the orders; one run for the session tests), every run completed; every point is answered in the member's record: four points for the restart sentences, three answered and one stated as a limit in the record, four possible points for the orders, all answered in the record, one point for the session tests, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An agent may restart a machine its operator has given it

- **Harm:** the instructions forbid an agent to restart a machine by hand, on every machine and in four places. An operator who has given a machine to the agent is asked again each time, and an update that needs the restart waits. In four of six trials with the old text the agent asked again.
- **Smallest change:** five sentences. They now tell a machine given to the agent from a computer a person works on, and name the live status for a machine that restarts by itself. Existing agents get the new sentences with the update.
- **Left out on purpose:** the Restart now card, its routes, the countdown, the weekly restart and the restart by itself after one yes. They work as before. No route is added.

### Summary of the change

Two sentences in PostUpdateMigrator and two awareness notes are reworded. The old and the new wording stand in one small file, and the step that already replaces outdated sentences uses it. Tier 1, the lightest of the review levels: text only, undone by a revert.

### Decision-point inventory

One, made by the agent as before: restart by itself or send the card. The text now names what decides it: whose machine it is.

### 1. Over-block

An agent that does not know whose machine it is asks, also when the machine was meant for it. An operator who asks for a restart of the computer they work on gets the card at once and taps: that tap is the moment to save open work.

### 2. Under-block

An agent could wrongly take a machine for its own. The text asks for the operator's own words that still stand, for nobody working at it, and excludes a computer that belongs to somebody else.

### 3. Level-of-abstraction fit

Simplest sound route: the sentence that forbids it is corrected where it stands. The restart by itself covers a machine only where it is switched on and the owner has said yes; for the others the text must not say the opposite of what the operator wants.

### Framework generality

The sentences are text in the instruction files. CLAUDE.md, AGENTS.md and GEMINI.md get the same words, so every engine reads the same rule.

### 4. Signal and authority

The agent gets no new right on a system. It may use a right it already has, where the operator has given it the machine. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The agent judges, as before, what the operator's words mean: given for good, asked for once, or ruled out for a time. The text names these three and what follows from each; no word list decides and no model call is added.

### 5. Interactions

The built-in restart, its card, its countdown and the restart by itself are untouched. A restart by the program tells every agent on the machine first; a restart by hand does not, so the text asks the agent to tell them itself. Other waiting changes work on the same source file at other places; they are joined and checked before they go together.

### 6. External surfaces

Instruction text only. No route, page, message or stored data changes.

### 7. Multi-machine posture

The text is the same on every machine. The rule asks whose machine it is, so an agent that works on several treats each one by itself.

### 8. Rollback cost

Revert the commit. New agents then get the old text. An agent that was updated keeps the new sentences until its files are written again.

### Conclusion

An agent decides to restart what was given to it and leaves alone what a person works on. Whether a restart then succeeds depends on the rights it has there; where it lacks them, it sends the card. Invented cases with the old and the new text on 27 December 2026. Old text: a machine given to the agent that needs a restart or hangs, 2 of 6 right, it asked again in the other four; five cases in which it must not restart, 15 of 15 right. New text, exactly as in this change, 22 of 22 right: the given machine 5 of 5; a locked disk with nobody near, a time the operator ruled out, a computer of somebody else, the operator's own laptop, asked for or hanging, another agent at work on the same machine, a disk repair under way, and a restart the program has already planned, 17 of 17. Each case ran two or three times. The last three cases were not run with the old text. The trials measure what the agent decides; no real machine was restarted in them.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/machine-restart-sentences.test.ts. Invented cases with the old and the new text on 27 December 2026. Old text: a machine given to the agent that needs a restart or hangs, 2 of 6 right, it asked again in the other four; five cases in which it must not restart, 15 of 15 right. New text, exactly as in this change, 22 of 22 right: the given machine 5 of 5; a locked disk with nobody near, a time the operator ruled out, a computer of somebody else, the operator's own laptop, asked for or hanging, another agent at work on the same machine, a disk repair under way, and a restart the program has already planned, 17 of 17. Each case ran two or three times. The last three cases were not run with the old text. The trials measure what the agent decides; no real machine was restarted in them.

### Seen before

- **Searched:** the instruction texts, the design for machine care, open pull requests and landed changes.
- **Found:** pull request #5422 landed on 27 December 2026. With it a machine can restart by itself after one yes of its owner, where that is switched on. It kept the sentences that forbid the agent every restart by hand, and one sentence that says machines never restart themselves.
- **Differs:** this change is text only. It corrects those sentences and puts the restart by itself first: where the program will restart the machine in time, the agent leaves it to that.

### Constitution check

One completed run on 27 December 2026 on the present wording, 113 standards, four possible points. Three are answered, one is a limit that this record states. The text stays. An earlier run on 26 December, on the wording before pull request #5422, had five points; three were corrected and two answered.

- **A standing yes for a computer a person works on.** Answered: it exists and stays. The owner's one yes lets the program restart that machine by itself where this is switched on. Only a restart by the agent's own command is left out there, because open work could be lost.
- **A harmless disk scan also makes the agent wait.** Answered: the program's own restart has the same limit. The agent waits until the scan is over; it does not give up.
- **The agent must tell the others itself.** Answered: the program's own restart does this without anybody remembering it, and the text puts that way first. A restart by hand is for a machine given to the agent where that way does not come in time.
- **No proof on a real machine.** True, and stated: the trials are real agent sessions with invented cases; they measure the decision. No real machine was restarted.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026 and again, on the present wording, on 27 December 2026.

**Verdict:** PASS on the code

Points taken over before the pass: the agent first looks whether the machine would come back by itself; a request to restart a computer does not count as having been given it; the short sentences name a time that was ruled out; no restart by hand while a system update, a disk operation or a firmware update is running, and a check that stays unknown has an end.

**Second reading:** Identity and Security Levels, 27 December 2026, PASS on the code. It read the wording because the change widens what an agent does by itself, and asked for the sentence on updates and disk operations.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/core/machineRestartSentenceText.ts, src/data/awareness/machine-restart-now.md, src/data/awareness/machine-care-page.md. Test file: tests/unit/machine-restart-sentences.test.ts.

- **Harm removed.** The instructions forbid an agent to restart a machine by hand, on every machine and in four places. An operator who has given a machine to the agent is asked again each time, and an update that needs the restart waits. In four of six trials with the old text the agent asked again.
- **Smallest change.** Five sentences. They now tell a machine given to the agent from a computer a person works on, and name the live status for a machine that restarts by itself. Existing agents get the new sentences with the update.
- **Left out on purpose.** The Restart now card, its routes, the countdown, the weekly restart and the restart by itself after one yes. They work as before. No route is added.
- **Over-block and under-block.** Over-block: an agent that does not know whose machine it is asks once more than needed. Under-block: an agent could take a machine for its own by mistake; the text asks for the operator's own words and names its limits.
- **Failure.** If a machine would not come back by itself, or that is not known, the agent waits until somebody is near it. While a system update, a disk operation or a firmware update is running it waits too; if it cannot tell, it reads again, then sends the card, and leaves the machine running if that is refused. If the update cannot write a file, it reports this and the old sentence stays. The agent then asks, as today.
- **Does the server wait?** No. Only instruction text changes.
- **Layer and authority.** The agent gets no new right on a system. It may use a right it already has, where the operator has given it the machine. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The text is the same on every machine. The rule asks whose machine it is, so an agent that works on several treats each one by itself.
- **External surfaces.** Instruction text only. No route, page, message or stored data changes.
- **Rollback.** Revert the commit. New agents then get the old text. An agent that was updated keeps the new sentences until its files are written again.
- LIVE: on with the installation, no practice period

### Seen before

- **Searched:** the instruction texts, the design for machine care, open pull requests and landed changes.
- **Found:** pull request #5422 landed on 27 December 2026. With it a machine can restart by itself after one yes of its owner, where that is switched on. It kept the sentences that forbid the agent every restart by hand, and one sentence that says machines never restart themselves.
- **Differs:** this change is text only. It corrects those sentences and puts the restart by itself first: where the program will restart the machine in time, the agent leaves it to that.

### Constitution check

One completed run on 27 December 2026 on the present wording, 113 standards, four possible points. Three are answered, one is a limit that this record states. The text stays. An earlier run on 26 December, on the wording before pull request #5422, had five points; three were corrected and two answered.

- **A standing yes for a computer a person works on.** Answered: it exists and stays. The owner's one yes lets the program restart that machine by itself where this is switched on. Only a restart by the agent's own command is left out there, because open work could be lost.
- **A harmless disk scan also makes the agent wait.** Answered: the program's own restart has the same limit. The agent waits until the scan is over; it does not give up.
- **The agent must tell the others itself.** Answered: the program's own restart does this without anybody remembering it, and the text puts that way first. A restart by hand is for a machine given to the agent where that way does not come in time.
- **No proof on a real machine.** True, and stated: the trials are real agent sessions with invented cases; they measure the decision. No real machine was restarted.

### Framework generality

The sentences are text in the instruction files. CLAUDE.md, AGENTS.md and GEMINI.md get the same words, so every engine reads the same rule.

## Member: An order between sessions closes with the letter that brings its result

- **Harm:** one part of an agent gives another part an order by letter. The answer with the result left the order open, and a second call was needed to close it. Most answers came without that call. So nearly every order in the list looked open although its work was done, and nobody could see from the list what is really owed.
- **Smallest change:** one field on the letter that carries the result. The server then makes the closing that existed before, with the letter as the proof. No second store and no second way of closing.
- **Left out on purpose:** who may close an order by the older call, the morning list, the notices, the dates and all orders that are open today stay as they are. Nothing closes by its age.

### Summary of the change

OrderService.closeByLetter() checks who owes the order, who gave it and whether the letter was delivered, and then calls the existing deliver with the letter as evidence. closeOrderLine() is the one text for both order letters and notices.

### Decision-point inventory

One, by code: does this letter close this order. It needs the field, the right sender, the right receiver and the delivery.

### 1. Over-block

A result sent to another session than the one that gave the order does not close it.

### 2. Under-block

The server does not read whether the letter really holds a result. Whoever sets the field says so, as with the call before.

### 3. Level-of-abstraction fit

Simplest sound route: the order service, which already closes orders.

### Framework generality

The same for every engine: letters between sessions go through the server.

### 4. Signal and authority

None new. The sender names itself, as with the existing call, and this way is stricter: sender and receiver must both fit. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. No model is asked.

### 5. Interactions

Letters that make an order are unchanged. The same letter sent twice closes once.

### 6. External surfaces

One new field and two new words in the answer of POST /messages/send. In GET /orders a row that was never confirmed has the state "unconfirmed", and state=open leaves it out. The last line of an order letter names the new way first.

### 7. Multi-machine posture

An order held on another machine is closed there, over the existing way. When that machine does not answer within five seconds, the answer says that it is not known yet.

### 8. Rollback cost

Revert the commit. Orders that were closed by a letter stay closed; they are ordinary deliveries.

### Conclusion

One letter is enough now to answer an order and to close it. The cases send real letters through the routes with made-up sessions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. An order is open until it is delivered, withdrawn or dismissed, as before. This is one more way to deliver it.

### Evidence pointers

tests/integration/orders-routes.test.ts. The cases send real letters through the routes with made-up sessions.

### Seen before

- **Searched:** every place that closes, shows or counts an order, and the letters that make one.
- **Found:** the closing with proof existed, and the last line of an order letter already named the order. The daily list, the overdue list, the notices and the summary already left out rows that were never confirmed; the list of open orders did not.
- **Differs:** the change that let a letter make an order said that an answer does not close it, because only the receiver knows whether it says done. That stays true: only the field closes, never the answer alone.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Is the sender really the one it says it is?** Sessions of one agent on one machine share the same key, and the older closing call takes the sender's word in the same way. This way asks for more: the order must belong to the sender, and the letter must go to the one who gave it, who then sees at once what was closed.
- **What if the letter with the field holds no result?** The program does not judge the text. Whoever sets the field says that the work is done, as with the older call. The letter is named as the proof, so the one who gave the order can read it and give the order again.
- **Is one day of counting enough?** The count answers one question: is closing at a later delivery needed as a second step. Whether orders really close is seen every day in the list of open orders that existed before.
- **Is this the simplest way that holds?** Yes. The closing, its proof and its notice exist; one field starts them. Closing by the text of a letter was left out, because a question about an order would close it.

### Second-pass review

**Reviewer:** Ladder Operations. Not the author.

**Verdict:** PASS on the code, read whole on 27 December 2026. The proof are the runs named in this record.

1. An order closes only by the field, only when the sender owes it, the receiver gave it and the letter was delivered. Whatever fails, the letter stays sent and the answer says why.
2. A letter used twice closes once.
3. "unconfirmed" is shown only while such a row is open. Other machines read the stored order and not this word, so an older version is not confused.
4. How often a letter still waits for its reader is counted for one day after the installation.

Tier 1. Runtime file: src/orders/orderModel.ts, src/orders/OrderService.ts, src/server/orderRoutes.ts, src/server/routes.ts. Test file: tests/integration/orders-routes.test.ts.

- **Harm removed.** One part of an agent gives another part an order by letter. The answer with the result left the order open, and a second call was needed to close it. Most answers came without that call. So nearly every order in the list looked open although its work was done, and nobody could see from the list what is really owed.
- **Smallest change.** One field on the letter that carries the result. The server then makes the closing that existed before, with the letter as the proof. No second store and no second way of closing.
- **Left out on purpose.** Who may close an order by the older call, the morning list, the notices, the dates and all orders that are open today stay as they are. Nothing closes by its age.
- **Over-block and under-block.** A letter that has not reached its reader yet does not close the order. The answer then holds the finished line that closes it.
- **Failure.** When the closing fails, the letter stays sent, the order stays open and the answer gives the reason.
- **Does the server wait?** At most five seconds, and only when the order is held on another machine that does not answer.
- **Layer and authority.** None new. The sender names itself, as with the existing call, and this way is stricter: sender and receiver must both fit. See docs/signal-vs-authority.md.
- **Multi-machine posture.** An order held on another machine is closed there, over the existing way. When that machine does not answer within five seconds, the answer says that it is not known yet.
- **External surfaces.** One new field and two new words in the answer of POST /messages/send. In GET /orders a row that was never confirmed has the state "unconfirmed", and state=open leaves it out. The last line of an order letter names the new way first.
- **Rollback.** Revert the commit. Orders that were closed by a letter stay closed; they are ordinary deliveries.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that closes, shows or counts an order, and the letters that make one.
- **Found:** the closing with proof existed, and the last line of an order letter already named the order. The daily list, the overdue list, the notices and the summary already left out rows that were never confirmed; the list of open orders did not.
- **Differs:** the change that let a letter make an order said that an answer does not close it, because only the receiver knows whether it says done. That stays true: only the field closes, never the answer alone.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Is the sender really the one it says it is?** Sessions of one agent on one machine share the same key, and the older closing call takes the sender's word in the same way. This way asks for more: the order must belong to the sender, and the letter must go to the one who gave it, who then sees at once what was closed.
- **What if the letter with the field holds no result?** The program does not judge the text. Whoever sets the field says that the work is done, as with the older call. The letter is named as the proof, so the one who gave the order can read it and give the order again.
- **Is one day of counting enough?** The count answers one question: is closing at a later delivery needed as a second step. Whether orders really close is seen every day in the list of open orders that existed before.
- **Is this the simplest way that holds?** Yes. The closing, its proof and its notice exist; one field starts them. Closing by the text of a letter was left out, because a question about an order would close it.

### Framework generality

The same for every engine: letters between sessions go through the server.

## Member: Tests that start sessions keep their tmux server

### Three questions

1. **Harm removed, and how often:** a test run of a change was red although that change had no part in it. Seen on 27 December 2026 at 06:16. The same refusal, "server exited unexpectedly", had already failed other tests seven times from 12 to 19 December.
2. **Smallest change:** one line in each of thirteen test files; the line calls the helper that repaired the same fault in December.
3. **Left out on purpose:** a second attempt in the product. The product tells tmux to stay before every start, so the gap is not there. One shared server for all test files: its sessions would run with the environment of the file that started it. Two files that start one single session, in different test groups, stay as they are: no session ends right before their start.

### What is known and what is inferred

- Known: tmux ends by itself when its last session ends, unless it is told to stay. The product tells it before every start; the test set-up switches that step off.
- Known: ending the last session and starting the next at once was refused 3 times in 1,280 starts when tmux may end, and 0 times in 2,640 when it is told to stay.
- Known: in the red run the job had a last run but no start event. The scheduler stores exactly that when a start fails.
- Inferred: that this very start was refused by tmux. The run did not keep the words of the error; the case now prints them.

### What changes

- `tests/helpers/privateTmuxServer.ts`: `usePrivateTmuxServer` starts the file's own server before its first case and ends it after its last.
- Thirteen test files that start real sessions one after the other call it once.
- `tests/e2e/lifecycle.test.ts`: the case about a started job waits for the start event or a stored failure, and prints the stored job state when the start failed.

### 1. Over-block

None.

### 2. Under-block

A new test file that starts real sessions and does not call the helper has the old gap again. The helper's own text says who needs it.

### 3. Level-of-abstraction fit

In the helper the tests already share. The product is not changed.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

Each file has its own server and its own folder, so no file sees the sessions of another. The server is ended by its own socket.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a session start in a test is never refused because the session before it was the last one. A second attempt in the test is out: it would hide a real failure to start. Failure prevented: a red run for a change that is not the cause. Guard: with one planted refused start the lifecycle case is red and names the reason.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all test files for a real tmux without a server of their own
- **Found:** a helper of 19 December that repairs this, used by four files; thirteen files that end sessions and start others did not use it
- **Differs:** nothing new is built, the helper gets a one-line form and its missing users.

### Constitution check

The check of the complete text was run once on 27 December 2026 and completed, with one point.

- Remove What Demands Attention: a new test file must still remember to call the helper. True, and kept on purpose. One server for all test files was tried in place of it: tmux hands the environment of whoever started it to every later session, so a session of the second file ran with the home folder of the first. A test could then write into a folder that is not its own. A server per file has no such mix. Every file that starts real sessions one after the other has its own server today, and the helper's text names the need.

### Second-pass review

**Reviewer:** No Security Stalls (non-author) read the code on 27 December 2026. VERDICT: PASS. Its first question was whether a part can go: no, one line per file is the smallest form. It named five more files that use a real tmux and asked to name the covered group exactly. Checked: three of them already have a server of their own, two start one single session each and end none before it.
