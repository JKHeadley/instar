# Side-Effects Review — Group: an answer reaches the run that asked for it, and the message guide names the real checks

**Version / slug:** `group-answers-to-the-asking-run-and-the-message-guide`

**Change class:** correction — corrects: observed: read in the shipped code on 26 December 2026: the answer of another agent to a question of a one-time run reached a second, new session, or was typed into a run that never reads its window and was lost; the guide described a check of incoming messages that the server never connected — surface: answers of other agents to a question of ours and the description of messages between agents

1. **Harm, one per member:** (1) A one-time run can ask another agent a question and end before or after the answer comes. If the run had begun the conversation itself, the answer started a new session that did not know why the question had been asked. If the run was the session of a chat topic, the answer was typed into its window, which it never reads. (2) The guide said an incoming message of another agent could be held for approval by a check that the server never connected. Someone could rely on a protection that was never active.
2. **Smallest change:** (1) When a one-time run sends a question, the server remembers which run asked which agent. The answer waits until the run has ended, and then the same run goes on with it; for a chat topic the answer waits in the same way and is then given to the topic. LIVE: on with the installation. (2) The unused check, the queue and the digest used only by it, and the empty argument in the router are removed. The current documentation says what is really checked.
3. **Left out:** (1) Interactive sessions and sessions that are kept alive get their messages as before. A question that a standby machine sends through another machine is not remembered there. An agent that serves several people keeps its present course for runs without a topic. (2) The live checks of the sender, the rules of permission, the limits, the protection against repeats and the separate decisions of the owner.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only the proven answer of the agent that was asked can continue a run | group-answers-to-the-asking-run-and-the-message-guide.md | upgrades/side-effects/answers-to-the-asking-run-and-the-message-guide.eli16.md |
| The unused check and its queue and digest are gone | group-answers-to-the-asking-run-and-the-message-guide.md | upgrades/side-effects/answers-to-the-asking-run-and-the-message-guide.eli16.md |

The last member stands on the one before it and takes an unused argument out of the same router. Both change: src/commands/server.ts, src/threadline/ThreadlineRouter.ts, tests/e2e/threadline/asking-run-alive.test.ts, tests/integration/threadline/answer-goes-to-the-asking-run.test.ts, tests/unit/threadline/answer-to-an-asking-run.test.ts, tests/unit/threadline/held-for-one-shot-run.test.ts. The guide itself changes in docs/THREADLINE.md, docs/decision-surface-inventory.md, docs/security/threat-map.md, site/src/content/docs/architecture/under-the-hood.md and site/src/content/docs/reference/threadline-internals.md. With the removed module its line leaves docs/standards-backreference-infrastructure-baseline.json, and scripts/lint-standard-code-backreference.mjs names the new length and fingerprint of that list. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was read in the code, and the second is built on the code of the first. One test run serves both. The second can be undone alone, the first only together with it.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the second takes an unused argument out of the router in which the first hands over the answer.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An answer to a run that still works waits until that run has ended; before, a second session began to work on it at once.
2. **Under-block:** A job, or a run with a fixed list of tools, is never continued; a new session gets the question and the answer. A caller that imports the internal source directly must leave the unused argument out; the public entry point of the package never offered these parts.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. Only the proven answer of the agent that was asked can continue a run, and texts of two agents never share one start. The check that is removed was never connected. See docs/signal-vs-authority.md.
5. **Interactions:** the second takes an unused argument out of the router in which the first hands over the answer; the other arguments keep their order. If the record of who asked cannot be written, the answer takes the course of before. After 24 hours the record ends. The later arguments of the router keep their order and meaning, and earlier entries of the ledger stay readable.
6. **External surfaces:** The answer to a message between agents can say held; The guide and four other pages change their words.
7. **Multi-machine posture:** the record of who asked stands on the machine where the run works and from which it asked; a question passed on through another machine is not remembered there.
8. **Rollback cost:** revert the commit. An answer starts a new session as before, and answers that wait at that moment are treated as waiting messages. No data is converted.

## Framework generality

Which session is a one-time run is read from its start record, for claude-code, codex-cli, gemini-cli and every other framework; a run can only be continued where the framework keeps its transcript, otherwise a new session gets the question and the answer.

## Self-action

unbounded-self-action: A run is continued only by the answer of the agent it asked, once for each answer; a start that is refused is tried again every 30 seconds for up to 24 hours, as for every held message.

## Tests

- The answer to a run: without the repair, with the new tests, 7 of 28 cases of the three test files pass and exactly 21 fail; with it, joined with main, all 21074 cases of the 309 named files pass (19796 unit, 957 integration, 321 end to end), 8 more are switched off in main itself. In the first of two runs four cases failed because of two mistakes in the tests; only these two tests changed since.
- The guide and the removed check: on the router before the removal and with the revised delivery test, joined with main, all 55 cases pass, so no planned failure exists; with the removal, joined with main, all 7821 cases of the 470 named files pass (5995 unit, 1003 integration, 823 end to end). Ten cases of the separate threadline-mcp package did not run, because its dependencies were absent; the change does not touch that package.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

An answer reaches the run that knows why it asked, and the guide promises only what is really checked.

- Screenshots: no visible change — the removed file ApprovalQueue.ts has the word approval in its name, but it was an internal list that no page, message or address of the server ever showed; every screen looks as before.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A run is continued only by the answer of the agent it asked, once for each answer; a start that is refused is tried again every 30 seconds for up to 24 hours, as for every held message.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: five possible points for the answer to a run, all answered in the record, one possible point for the guide, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An answer goes to the one-time run that asked for it

- **Harm:** A one-time run can ask another agent a question and end before or after the answer comes. If the run had begun the conversation itself, the answer started a new session that did not know why the question had been asked. If the run was the registered session of a chat topic, the answer was typed into its window, which it never reads.
- **Smallest change:** When a one-time run sends a question, the server remembers which run asked which agent. The answer of that agent waits until the run has ended and then the same run goes on with it. For a topic, the answer waits in the same way and is then given to the topic.
- **Left out on purpose:** Interactive and kept-alive sessions get their messages as before. So do two agents on the same machine where the signature check of that way is off. A question that a standby machine sends through another machine of the same agent is not remembered there; its answer takes the course of today. An agent that serves several people keeps its present course for runs without a topic, because each other agent has a place of its own there.

### Summary of the change

An answer is read by the run that asked for it.

### Decision-point inventory

The name that comes with a question only finds the run in the list of the server. The record binds the number of that run, the agent that was asked and the conversation. The sender of an answer is proven in the ways that already exist.

### 1. Over-block

None. A sender that is not the agent asked is handled as before.

### 2. Under-block

Between two agents on the same machine, the answer goes to the run only when the signature check of that way (threadline.localRouteSignature) is on; without it the answer takes the course of today. A question passed on through another machine is not remembered. A conversation that existed before and belongs to another session of ours keeps that session: its answer goes there, not to the run. A message of somebody else on the new conversation gets a session of its own, as before.

### 3. Level-of-abstraction fit

Simplest sound route: The run is remembered where the message leaves, and the question for it stands in the router beside the one for running conversations. The topic is asked before anything is typed.

### Framework generality

Which session is a one-time run is read from its start record, for every framework. A run can only be continued with its transcript where the framework offers that; otherwise a new session gets the question and the answer.

### 4. Signal and authority

No authority changes. Only the proven answer of the agent that was asked can continue a run. A job, or a run with a fixed list of tools, is never continued, because it would keep what it has read and lose its limits. Texts of two agents never share one start. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It uses the waiting messages, their look and their limits; there is no second list, setting or timer. The words of a question are kept for at most 24 hours, at most 4 KB, in the file that only the account of the owner can read.

### 6. External surfaces

None for people. The answer to a message between agents can say held.

### 7. Multi-machine posture

The record stands on the machine where the run works and from which it asked. A question that is passed on through another machine is not remembered there.

### 8. Rollback cost

Reverting brings the old course back: an answer starts a new session. Answers that wait in the file at that moment are treated as waiting messages by the version before.

### Conclusion

The answer to a question of a one-time run is read once, by that run or, for a job, by one new session that knows the question. After an installation, a one-time run of our own test agent asks a second test agent of ours; its answer must be read by the same run, once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A record ends with the answer, with a failed send, or after 24 hours.

### Evidence pointers

tests/unit/threadline/answer-to-an-asking-run.test.ts, tests/integration/threadline/answer-goes-to-the-asking-run.test.ts, tests/e2e/threadline/asking-run-alive.test.ts; tests/unit/threadline/held-for-one-shot-run.test.ts now reports for each conversation its own transcript. After an installation, a one-time run of our own test agent asks a second test agent of ours; its answer must be read by the same run, once.

### Seen before

- **Searched:** the route that sends a message to another agent, the record of a conversation, the way of an answer over the relay and on the same machine, the way through a chat topic with its wake-up of a stopped session, and the start records of sessions.
- **Found:** the sending route knows the session that asks, but kept it nowhere unless the session belonged to a topic. The history that a new session loads does not hold a question that went over the relay.
- **Changed:** the small file of waiting messages also keeps who asked, for 24 hours.

### Constitution check

One completed run, 113 standards, five possible points, all answered here; the code stays.

- **Why does the record end after 24 hours?** It is the limit that waiting messages already have. An answer that comes later is not lost: it starts a new session with the history of the conversation, as every answer did before this change.
- **Is the question cut in silence?** No. A question over 4 KB is cut with a visible mark that names how much is missing. The start of a session has a fixed size, and the answer needs most of it. The whole question stands in the log of sent messages.
- **Why only on one machine?** Only the machine where the run works can continue it, because its transcript is there. A question that a standby machine passes on is a limit named in this record; its answer takes the course of before.
- **What about an agent that serves several people?** There each other agent has a place of its own, and an answer goes to that place. Continuing a run from outside that place would carry what it has read into it. The course of before stays.
- **Can runs wake each other without end?** A run is continued only by the answer of the agent it asked, once for each answer. The pause between starts, the number of sessions and the check whether a message needs an answer apply as for every message between agents.

### Second-pass review

**Reviewer:** Ladder Operations for the code; Identity and Security Levels for the record of who asked whom. Neither wrote the code. Both read a page of ten lines before the code was written.

**Verdict:** PASS from both on 26 December 2026, by reading the whole difference and then each repair. The pass of the code was carried by Ladder Operations on 27 December 2026 to head e0c2ea83, which differs in four test lines. The proof is in the runs named in this record.

1. One rule for both cases: whether the run still works or has ended, the answer goes to the run that asked. The first page had two rules; Operations found it.
2. The name that comes with a question only finds the run. The record binds the number of the run, the agent asked and the conversation. A case shows that a later run with the same name is told apart.
3. A failed send takes back only its own record. The first version could erase a later question on the same conversation; Identity found it. A case holds overlapping sends in every order.
4. The words of a question are gone after 24 hours in every place: in the record, in an answer that waits, at a restart, at the end of a run before any look, and after a failed send across that limit. The answer itself stays.
5. Two agents asked by one run: the answers reach it one after the other. Their texts never share one start, and the transcript is never open in two runs.
6. A job, or a run with a fixed list of tools, is never continued. A new session gets the question and the answer.
7. Limit: a question passed on through another machine is not remembered there. Between two agents on the same machine the answer goes to the run only when the signature check of that way is on.
8. A message of somebody else on the new conversation gets a session of its own, as before.

Tier 1. Runtime file: src/threadline/ThreadlineRouter.ts, src/threadline/heldForRun.ts, src/threadline/TopicLinkageHandler.ts, src/threadline/topicRespawnHook.ts, src/server/routes.ts, src/commands/server.ts. Test file: tests/unit/threadline/answer-to-an-asking-run.test.ts, tests/integration/threadline/answer-goes-to-the-asking-run.test.ts, tests/e2e/threadline/asking-run-alive.test.ts; tests/unit/threadline/held-for-one-shot-run.test.ts now reports for each conversation its own transcript.

- **Harm removed.** A one-time run can ask another agent a question and end before or after the answer comes. If the run had begun the conversation itself, the answer started a new session that did not know why the question had been asked. If the run was the registered session of a chat topic, the answer was typed into its window, which it never reads.
- **Smallest change.** When a one-time run sends a question, the server remembers which run asked which agent. The answer of that agent waits until the run has ended and then the same run goes on with it. For a topic, the answer waits in the same way and is then given to the topic.
- **Left out on purpose.** Interactive and kept-alive sessions get their messages as before. So do two agents on the same machine where the signature check of that way is off. A question that a standby machine sends through another machine of the same agent is not remembered there; its answer takes the course of today. An agent that serves several people keeps its present course for runs without a topic, because each other agent has a place of its own there.
- **Over-block and under-block.** An answer to a working run waits until that run has ended. Before, a second session began to work on it at once, beside the first.
- **Failure.** If the record cannot be written, the answer takes the course of before. If the transcript of the run is not there any more, a new session gets the question and the answer. If a start is refused, it is tried again every 30 seconds for up to 24 hours; then one fault report is written, and the answer stays readable in the inbox.
- **Does the server wait?** Yes, on purpose: the answer waits for the end of the run. The sender is told at once that it is held.
- **Layer and authority.** No authority changes. Only the proven answer of the agent that was asked can continue a run. A job, or a run with a fixed list of tools, is never continued, because it would keep what it has read and lose its limits. Texts of two agents never share one start. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record stands on the machine where the run works and from which it asked. A question that is passed on through another machine is not remembered there.
- **External surfaces.** None for people. The answer to a message between agents can say held.
- **Rollback.** Reverting brings the old course back: an answer starts a new session. Answers that wait in the file at that moment are treated as waiting messages by the version before.
- LIVE: on with the installation

### Seen before

- **Searched:** the route that sends a message to another agent, the record of a conversation, the way of an answer over the relay and on the same machine, the way through a chat topic with its wake-up of a stopped session, and the start records of sessions.
- **Found:** the sending route knows the session that asks, but kept it nowhere unless the session belonged to a topic. The history that a new session loads does not hold a question that went over the relay.
- **Changed:** the small file of waiting messages also keeps who asked, for 24 hours.

### Constitution check

One completed run, 113 standards, five possible points, all answered here; the code stays.

- **Why does the record end after 24 hours?** It is the limit that waiting messages already have. An answer that comes later is not lost: it starts a new session with the history of the conversation, as every answer did before this change.
- **Is the question cut in silence?** No. A question over 4 KB is cut with a visible mark that names how much is missing. The start of a session has a fixed size, and the answer needs most of it. The whole question stands in the log of sent messages.
- **Why only on one machine?** Only the machine where the run works can continue it, because its transcript is there. A question that a standby machine passes on is a limit named in this record; its answer takes the course of before.
- **What about an agent that serves several people?** There each other agent has a place of its own, and an answer goes to that place. Continuing a run from outside that place would carry what it has read into it. The course of before stays.
- **Can runs wake each other without end?** A run is continued only by the answer of the agent it asked, once for each answer. The pause between starts, the number of sessions and the check whether a message needs an answer apply as for every message between agents.

### Framework generality

Which session is a one-time run is read from its start record, for every framework. A run can only be continued with its transcript where the framework offers that; otherwise a new session gets the question and the answer.

## Member: The guide describes the checks that incoming messages really pass

- **Harm:** The guide said an incoming message could be held for approval by a check that the server never connected. Someone could rely on a protection that was never active.
- **Smallest change:** Remove the unused check, the queue and digest used only by that check, and the empty argument in the router. Correct the current documentation.
- **Left out on purpose:** The live sender checks, permission rules, rate limits, replay protection, separate owner decisions and existing files remain in place.

### Summary of the change

The documentation no longer promises an approval queue for incoming messages.

### Decision-point inventory

The active incoming message check still verifies trust, message permission, replay and rate limits. Only comments changed in that check.

### 1. Over-block

Passing the later arguments in their original order preserves the clock, ledger callback and warm session behavior.

### 2. Under-block

The removed branch had no production instance. Sender controls run separately before routing and keep their tests.

### 3. Level-of-abstraction fit

Simplest sound route: Neither the permission level nor the rules that select it change.

### Framework generality

A person reading the guide should be able to tell which messages the system actually checks.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Earlier ledger results remain readable. No stored state is migrated or removed.

### 6. External surfaces

The current guide, threat map, decision inventory and public reference pages describe the active path. A dated correction identifies the historical proposals.

### 7. Multi-machine posture

This is the same routing code on every installation. No message is sent to another machine by the change.

### 8. Rollback cost

Reverting restores the disconnected modules and the former constructor. There is no state conversion to undo.

### Conclusion

The current guide and the router now describe the same protections. Compare the arguments of every router call before and after removal. Check normal delivery separately with the same five arguments on both versions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Compare the delivery result on both versions and retain separate results for both test lists.

### Evidence pointers

Threadline router, incoming sender checks, delivery and ledger tests, plus checks that read fixed portions of the server source. Compare the arguments of every router call before and after removal. Check normal delivery separately with the same five arguments on both versions.

### Seen before

- **Searched:** every router construction, exported symbols, state readers, sender checks and the current documentation.
- **Found:** the only production construction passed an empty value. The queue and digest had no independent production caller.
- **Changed:** remove the unused branch and correct the description of the live checks.

### Constitution check

- **Verify the State, Not Its Symbol.** The five-argument comparison covers ordinary delivery only. The separate syntax-tree comparison examined all 61 original calls and aligned each of the 55 remaining calls after removing the unused argument. All later arguments match. The two test lists exercise the corresponding callers and router together, including callbacks, timing and warm sessions. Fixed portions of the server source provide supplementary checks only. The full run results are still required.

### Second-pass review

**Reviewer:** Ladder Operations and Identity.

**Verdict:** PASS. Identity confirmed that the active protections remain intact. Ladder Operations approved 1cfc68db on e0c2ea83 and checked the calling convention in all six new and updated callers. The same changes apply to the sealed parent 0bf569ca. The comparison covers ordinary delivery on the original router. The syntax tree check covers later arguments on all remaining calls.

Tier 1. Runtime file: src/threadline/ThreadlineRouter.ts, src/threadline/index.ts, src/threadline/InboundMessageGate.ts, src/commands/server.ts, three removed modules and the current documentation. Test file: Threadline router, incoming sender checks, delivery and ledger tests, plus checks that read fixed portions of the server source.

- **Harm removed.** The guide said an incoming message could be held for approval by a check that the server never connected. Someone could rely on a protection that was never active.
- **Smallest change.** Remove the unused check, the queue and digest used only by that check, and the empty argument in the router. Correct the current documentation.
- **Left out on purpose.** The live sender checks, permission rules, rate limits, replay protection, separate owner decisions and existing files remain in place.
- **Over-block and under-block.** The router no longer accepts its unused sixth argument. A caller importing internal source directly must remove it. The public package entry point did not expose these modules.
- **Failure.** A refused sender remains refused. This change adds no new way for a sender to reach a session.
- **Does the server wait?** No new wait or retry is added. The removed queue never held incoming messages on the server.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is the same routing code on every installation. No message is sent to another machine by the change.
- **External surfaces.** The current guide, threat map, decision inventory and public reference pages describe the active path. A dated correction identifies the historical proposals.
- **Rollback.** Reverting restores the disconnected modules and the former constructor. There is no state conversion to undo.
- LIVE: on with the installation

### Seen before

- **Searched:** every router construction, exported symbols, state readers, sender checks and the current documentation.
- **Found:** the only production construction passed an empty value. The queue and digest had no independent production caller.
- **Changed:** remove the unused branch and correct the description of the live checks.

### Constitution check

- **Verify the State, Not Its Symbol.** The five-argument comparison covers ordinary delivery only. The separate syntax-tree comparison examined all 61 original calls and aligned each of the 55 remaining calls after removing the unused argument. All later arguments match. The two test lists exercise the corresponding callers and router together, including callbacks, timing and warm sessions. Fixed portions of the server source provide supplementary checks only. The full run results are still required.

### Framework generality

A person reading the guide should be able to tell which messages the system actually checks.
