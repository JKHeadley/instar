# Side-Effects Review — Group: shorter time line and message frame for agents, and the log names a missing machine

**Version / slug:** `group-shorter-agent-texts-and-missing-machine`

**Change class:** capability — ladder: not applicable: two members shorten text that agents already read and one adds a line to the server log

1. **Harm, one per member:** (1) An agent reads the current time with each prompt. The same explanation of how to read it came along every time and filled its conversation. (2) Every message between two sessions comes in a frame of long lines and a long instruction for the answer. Both take room in the conversation of the reader each time. (3) When conversations were not shared between the machines of an agent, the log said only "not ready yet" with an internal reason. Which machine was missing had to be found by hand.
2. **Smallest change:** (1) The time and its two markers stand on one line. The explanation stays at the start of a session. LIVE: on with the installation. (2) The dividing lines are shorter, and for a sender on the same machine the instruction for the answer is shorter. LIVE: on with the installation. (3) One line in the log names each machine without a valid answer since the start of the server, and says so when that machine has no address the others may ask. It is written once, and again only when the list changes. LIVE: on with the installation.
3. **Left out:** (1) The time itself with date, seconds, offset and zone, and its place before every early end of the hook. (2) The warning about the sender, the check of the address, the message identifier and the ban on answers in a conversation with a person. (3) Which machines are asked, which addresses are allowed, when the state counts as ready, and every check of an answer. The state does not become ready by this change.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The time on one line | group-shorter-agent-texts-and-missing-machine.md | upgrades/side-effects/shorter-agent-texts-and-missing-machine.eli16.md |
| A shorter frame around internal messages | group-shorter-agent-texts-and-missing-machine.md | upgrades/side-effects/shorter-agent-texts-and-missing-machine.eli16.md |
| The log names the missing machine | group-shorter-agent-texts-and-missing-machine.md | upgrades/side-effects/shorter-agent-texts-and-missing-machine.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one puts the time that comes with each prompt on one line, one shortens the frame around messages between sessions, and one names a missing machine in the server log, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the time a revert does. For the frame a revert does. For the log line a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** An agent that never saw the start of its session reads the time without the explanation. A row of nine drawn line characters inside a message stays as it is, as before. A machine that sleeps is named without a reason, and if the list of machines cannot be read the line is left out.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The time of day gives no right. The frame gives no right, and the check of the sender stays. The line decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The comparison of repeated context cuts the text between the same two markers, as before. The parts that read a message on the screen look for its header and its identifier, and both stay the same. The lines about single questions between the machines stay, and nothing more is asked or sent.
6. **External surfaces:** The line with the time is shorter, 77 characters instead of 175 for a sample time; The frame of a sample message has 374 characters instead of 603, and the short notice about a message 328 instead of 460; The server log gets one warning line.
7. **Multi-machine posture:** Each machine gives the time of its own clock. The machine that delivers a message writes the frame; older and newer versions read each other’s messages. Each machine names the others in its own log and sends nothing more.
8. **Rollback cost:** revert the commit, or one member's files. The longer text comes back at the next update; nothing is stored. The longer frame comes back; nothing is stored. The line goes away; nothing is stored.

## Framework generality

Claude Code and Codex get the same line. The frame is the same for every framework. The line is written by the server, whatever framework a session uses.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The time on one line, joined with main, on a Mac on 27 December 2026: without the change but with the new test 13 of 14 cases of the test file pass and exactly the planned one fails; with it all 244 cases of 25 files pass, none skipped.
- The shorter frame, joined with main, on 27 December 2026: without the change but with the new test 29 of 30 cases of the test file pass and exactly the planned one fails; with it all 759 cases of 36 files pass, and one more is marked as skipped in its own file.
- The missing machine in the log, joined with main, on 27 December 2026: without the change but with the new tests 6 of 8 cases of the two test files pass and exactly the two planned ones fail; with it all 18408 cases of 149 files pass, and three more are switched off in main itself.

## 6b. Operator-surface quality

The time has no screen. The frame has no screen. The log line has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The hook prints one line and starts nothing. The frame is text and starts nothing. The line is written in steps that ran before, only when the list changes.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The explanation came into the hook because old times were quoted in long conversations; it stays at the start of a session. The rule that cuts long rows of the line character out of a message stays, because the new line is still longer than its limit. The older lines gave a reason without the machine; this one names it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the time on one line; one run for the shorter frame; one run for the missing machine in the log), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, 113 standards, two possible points, both answered in the record of the change, One completed run on 27 December 2026, 113 standards, one possible point, answered in the record of the change, One completed run on 27 December 2026, 113 standards, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The current time stands on one line with each prompt

- **Harm:** A full explanation of how to read a timestamp repeats on every prompt.
- **Smallest change:** Put the prompt time and its two markers on one line.
- **Left out on purpose:** The time still appears before early exits. A failed date command still emits no empty time marker.

### Summary of the change

The current time now appears on one line with each prompt. The reminder to use the latest reading stays at session start.

### Decision-point inventory

The original time injection addressed stale times in long conversations. The reminder to quote the fresh clock came from the built-in hook and remains at session start. The context budget comparison strips text between the same two markers. The Codex recovery tests check the opening marker. Both session engines receive the same date format.

### 1. Over-block

The change introduces no new refusal.

### 2. Under-block

The time still appears before early exits. A failed date command still emits no empty time marker.

### 3. Level-of-abstraction fit

Simplest sound route: src/core/PostUpdateMigrator.ts produces the text.

### Framework generality

The context budget comparison strips text between the same two markers. The Codex recovery tests check the opening marker. Both session engines receive the same date format.

### 4. Signal and authority

Existing permissions and checks stay in effect. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model decision is added or changed.

### 5. Interactions

The context budget comparison strips text between the same two markers. The Codex recovery tests check the opening marker. Both session engines receive the same date format.

### 6. External surfaces

The current time now appears on one line with each prompt. The reminder to use the latest reading stays at session start.

### 7. Multi-machine posture

Each machine puts the time of its own clock, with its offset and zone, into the prompts of the sessions that run on it. Nothing is shared or sent between machines. An older and a newer version can run side by side, because the two marks around the time are the same. To be looked at after the installation: the time on one prompt in a running session.

### 8. Rollback cost

Installing the previous release restores the longer format. No stored records need conversion.

### Conclusion

The current time now appears on one line with each prompt. The reminder to use the latest reading stays at session start. For a sample timestamp with a three-letter zone, the prompt clock fell from 175 to 77 characters, excluding trailing newlines.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. To be looked at after the installation: the time on one prompt in a running session.

### Evidence pointers

tests/unit/PostUpdateMigrator-time-injection.test.ts, tests/e2e/compaction-telegram-context.test.ts, tests/e2e/context-budget-codex-seed-alive.test.ts, tests/e2e/context-budget-delta-hook-alive.test.ts, tests/e2e/redelivery-marker-e2e.test.ts, tests/integration/codex-project-init-hooks.test.ts, tests/integration/context-budget-delta-hook.test.ts. For a sample timestamp with a three-letter zone, the prompt clock fell from 175 to 77 characters, excluding trailing newlines.

### Seen before

- **Searched:** src/core/PostUpdateMigrator.ts and its readers.
- **Found:** The original time injection addressed stale times in long conversations. The reminder to quote the fresh clock came from the built-in hook and remains at session start.
- **Differs:** The context budget comparison strips text between the same two markers. The Codex recovery tests check the opening marker. Both session engines receive the same date format.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **What happens on several machines?** Each machine puts the time of its own clock, with its offset and zone, into the prompts of its own sessions. Nothing is shared between machines. The machine section says this now.
- **Who receives the time, and who can act on it?** The agent's own session on that machine, for whoever wrote the message. It is the time of day and gives nobody a right. Access and sharing stay as they are.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code, by reading, on 27 December 2026, on the final version.

1. Everything that reads the two marks around the time still finds them.
2. The time still comes before the early exits of the hook.
3. The advice to use the newest reading stays at the start of a session.
4. The test of the deferral check, which the reviewer asked for, is in the list of tests.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/unit/PostUpdateMigrator-time-injection.test.ts, tests/e2e/compaction-telegram-context.test.ts, tests/e2e/context-budget-codex-seed-alive.test.ts, tests/e2e/context-budget-delta-hook-alive.test.ts, tests/e2e/redelivery-marker-e2e.test.ts, tests/integration/codex-project-init-hooks.test.ts, tests/integration/context-budget-delta-hook.test.ts.

- **Harm removed.** A full explanation of how to read a timestamp repeats on every prompt.
- **Smallest change.** Put the prompt time and its two markers on one line.
- **Left out on purpose.** The time still appears before early exits. A failed date command still emits no empty time marker.
- **Over-block and under-block.** A full explanation of how to read a timestamp repeats on every prompt.
- **Failure.** The time still appears before early exits. A failed date command still emits no empty time marker.
- **Does the server wait?** The shorter text requires no additional request or waiting period.
- **Layer and authority.** Existing permissions and checks stay in effect. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine puts the time of its own clock, with its offset and zone, into the prompts of the sessions that run on it. Nothing is shared or sent between machines. An older and a newer version can run side by side, because the two marks around the time are the same. To be looked at after the installation: the time on one prompt in a running session.
- **External surfaces.** The current time now appears on one line with each prompt. The reminder to use the latest reading stays at session start.
- **Rollback.** Installing the previous release restores the longer format. No stored records need conversion.
- LIVE: on installation

### Seen before

- **Searched:** src/core/PostUpdateMigrator.ts and its readers.
- **Found:** The original time injection addressed stale times in long conversations. The reminder to quote the fresh clock came from the built-in hook and remains at session start.
- **Differs:** The context budget comparison strips text between the same two markers. The Codex recovery tests check the opening marker. Both session engines receive the same date format.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **What happens on several machines?** Each machine puts the time of its own clock, with its offset and zone, into the prompts of its own sessions. Nothing is shared between machines. The machine section says this now.
- **Who receives the time, and who can act on it?** The agent's own session on that machine, for whoever wrote the message. It is the time of day and gives nobody a right. Access and sharing stay as they are.

### Framework generality

The context budget comparison strips text between the same two markers. The Codex recovery tests check the opening marker. Both session engines receive the same date format.

## Member: Shorter separators and reply instructions for internal messages

- **Harm:** Long separators and repeated routing instructions take space in every internal exchange.
- **Smallest change:** Shorten the separators and the reply hint for a known local sender.
- **Left out on purpose:** The sender warning, address checks, message identifier and restriction on user topics remain.

### Summary of the change

Internal messages now use shorter dividing lines. Sessions on the same machine also see a shorter reply instruction.

### Decision-point inventory

The inline format uses four separators and the pointer uses three. MessageDelivery uses MessageFormatter. InputGuard checks the header. SessionManager skips the leading rule. earlierSessionCloseout reads the Message ID line. The emptyPromptCanary and rateLimitDetection screen readers accept shorter rules. wakeForMessage refers to the header. ThreadlineRouter has its own format. The local recurring-causes hook looks for the header.

### 1. Over-block

The change introduces no new refusal.

### 2. Under-block

The sender warning, address checks, message identifier and restriction on user topics remain.

### 3. Level-of-abstraction fit

Simplest sound route: src/messaging/MessageFormatter.ts produces the text.

### Framework generality

MessageDelivery uses MessageFormatter. InputGuard checks the header. SessionManager skips the leading rule. earlierSessionCloseout reads the Message ID line. The emptyPromptCanary and rateLimitDetection screen readers accept shorter rules. wakeForMessage refers to the header. ThreadlineRouter has its own format. The local recurring-causes hook looks for the header.

### 4. Signal and authority

Existing permissions and checks stay in effect. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model decision is added or changed.

### 5. Interactions

MessageDelivery uses MessageFormatter. InputGuard checks the header. SessionManager skips the leading rule. earlierSessionCloseout reads the Message ID line. The emptyPromptCanary and rateLimitDetection screen readers accept shorter rules. wakeForMessage refers to the header. ThreadlineRouter has its own format. The local recurring-causes hook looks for the header.

### 6. External surfaces

Internal messages now use shorter dividing lines. Sessions on the same machine also see a shorter reply instruction.

### 7. Multi-machine posture

The machine that delivers a message writes the frame. Machines with an older and a newer version can exchange messages, because the header and the line with the message identifier are the same in both. To be looked at after the installation: one message from this machine and one from another, and their reply addresses.

### 8. Rollback cost

Installing the previous release restores the longer format. No stored records need conversion.

### Conclusion

Internal messages now use shorter dividing lines. Sessions on the same machine also see a shorter reply instruction. For a sample message from a local session called desk, the frame shrank from 603 to 374 characters. The short notice pointing to the message shrank from 460 to 328 characters. Both counts exclude the subject and body.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. To be looked at after the installation: one message from this machine and one from another, and their reply addresses.

### Evidence pointers

tests/unit/message-formatter.test.ts, tests/e2e/codex-never-started-alive-cmt2795.test.ts, tests/e2e/input-guard-e2e.test.ts, tests/e2e/messaging-lifecycle.test.ts, tests/e2e/messaging-multi-agent.test.ts, tests/integration/context-compaction-control.test.ts, tests/integration/message-starts-closed-conversation.test.ts, tests/integration/messaging-routes.test.ts, tests/integration/threadline/local-message-has-one-thread.test.ts. For a sample message from a local session called desk, the frame shrank from 603 to 374 characters. The short notice pointing to the message shrank from 460 to 328 characters. Both counts exclude the subject and body.

### Seen before

- **Searched:** src/messaging/MessageFormatter.ts and its readers.
- **Found:** The inline format uses four separators and the pointer uses three.
- **Differs:** MessageDelivery uses MessageFormatter. InputGuard checks the header. SessionManager skips the leading rule. earlierSessionCloseout reads the Message ID line. The emptyPromptCanary and rateLimitDetection screen readers accept shorter rules. wakeForMessage refers to the header. ThreadlineRouter has its own format. The local recurring-causes hook looks for the header.

### Constitution check

One completed run, 113 standards, one possible point, answered here. It did not change the code.

- **Does cutting long rows of drawn characters damage a real drawing in a message?** That rule was there before, with the same limit, and this change does not touch it. It cuts only rows of ten or more of this one heavy line, so that no text inside a message can look like the frame around it. The new frame uses twelve of them, so the rule still protects it. A row of nine stays as it is. Both sides are tested.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, by reading, on 27 December 2026, on the final version.

1. The shorter reply text appears only when the sender is known to be on this machine. A sender on another machine and an unknown address keep the longer instructions.
2. The programs that read these letters still find the header, the line with the message identifier and the marks they look for.
3. The warning about the sender and the identifier at the end are unchanged.
4. A row of drawn characters inside a message is still cut before it can look like the frame. Both sides of that limit are tested.

Tier 1. Runtime file: src/messaging/MessageFormatter.ts. Test file: tests/unit/message-formatter.test.ts, tests/e2e/codex-never-started-alive-cmt2795.test.ts, tests/e2e/input-guard-e2e.test.ts, tests/e2e/messaging-lifecycle.test.ts, tests/e2e/messaging-multi-agent.test.ts, tests/integration/context-compaction-control.test.ts, tests/integration/message-starts-closed-conversation.test.ts, tests/integration/messaging-routes.test.ts, tests/integration/threadline/local-message-has-one-thread.test.ts.

- **Harm removed.** Long separators and repeated routing instructions take space in every internal exchange.
- **Smallest change.** Shorten the separators and the reply hint for a known local sender.
- **Left out on purpose.** The sender warning, address checks, message identifier and restriction on user topics remain.
- **Over-block and under-block.** Long separators and repeated routing instructions take space in every internal exchange.
- **Failure.** The sender warning, address checks, message identifier and restriction on user topics remain.
- **Does the server wait?** The shorter text requires no additional request or waiting period.
- **Layer and authority.** Existing permissions and checks stay in effect. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that delivers a message writes the frame. Machines with an older and a newer version can exchange messages, because the header and the line with the message identifier are the same in both. To be looked at after the installation: one message from this machine and one from another, and their reply addresses.
- **External surfaces.** Internal messages now use shorter dividing lines. Sessions on the same machine also see a shorter reply instruction.
- **Rollback.** Installing the previous release restores the longer format. No stored records need conversion.
- LIVE: on installation

### Seen before

- **Searched:** src/messaging/MessageFormatter.ts and its readers.
- **Found:** The inline format uses four separators and the pointer uses three.
- **Differs:** MessageDelivery uses MessageFormatter. InputGuard checks the header. SessionManager skips the leading rule. earlierSessionCloseout reads the Message ID line. The emptyPromptCanary and rateLimitDetection screen readers accept shorter rules. wakeForMessage refers to the header. ThreadlineRouter has its own format. The local recurring-causes hook looks for the header.

### Constitution check

One completed run, 113 standards, one possible point, answered here. It did not change the code.

- **Does cutting long rows of drawn characters damage a real drawing in a message?** That rule was there before, with the same limit, and this change does not touch it. It cuts only rows of ten or more of this one heavy line, so that no text inside a message can look like the frame around it. The new frame uses twelve of them, so the rule still protects it. A row of nine stays as it is. Both sides are tested.

### Framework generality

MessageDelivery uses MessageFormatter. InputGuard checks the header. SessionManager skips the leading rule. earlierSessionCloseout reads the Message ID line. The emptyPromptCanary and rateLimitDetection screen readers accept shorter rules. wakeForMessage refers to the header. ThreadlineRouter has its own format. The local recurring-causes hook looks for the header.

## Member: The log names the machine the shared conversation state waits for

- **Harm:** on 27 December 2026 the shared state of the conversations was found never to become ready, on any machine. The log said “not ready yet” and an internal reason, but not which machine was missing. The reason was found only by running the address rule by hand: one member had no address that the others are allowed to ask, so it could never answer.
- **Smallest change:** one line in the log names each machine without a valid answer since this server started, and says “no allowed address” where that is so. One step earlier it names the machines that have not confirmed the state at all. It is written once, and again only when the list changes.
- **Left out on purpose:** which machines are asked, which addresses are allowed, when the state counts as ready, and every check of an answer. The state does not become ready by this change.

### Summary of the change

GraphCustodyPeerFrontier.unansweredMachines is the condition that already decided about the missing answers, now as a list. ConversationGraphDefault.noteMissing writes it, and asks the existing address rule for each address of a named machine.

### Decision-point inventory

None. The line reports what the existing check found.

### 1. Over-block

None. The line decides nothing.

### 2. Under-block

None. A machine whose answer is behind is named too, because the line speaks of a valid answer.

### 3. Level-of-abstraction fit

Simplest sound route: the class that already asks the other machines and already writes why the state is not ready.

### Framework generality

It is about one line in the log, on an agent that runs on several machines.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing line “not ready yet, stopped at” stays. Both begin with the same words, so one search finds them.

### 6. External surfaces

One warning line in the server log. No page, button or message.

### 7. Multi-machine posture

Each machine writes the line about the others in its own log. Nothing more is asked or sent.

### 8. Rollback cost

Reverting the commit removes the line. No data is written.

### Conclusion

A wait that can never end is told from one that only needs time. To be looked at after the installation: that the line stands in the log of each machine and names the machine known to be missing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. When the last machine has answered, the list is empty and the existing line “ready” follows.

### Evidence pointers

tests/integration/graph-peer-policy-blocked-planning.test.ts, tests/unit/conversation-graph-pin-failure-throttle.test.ts. To be looked at after the installation: that the line stands in the log of each machine and names the machine known to be missing.

### Seen before

- **Searched:** every place that decides “ready”, every reason that is written when it is not, and the rule for allowed addresses.
- **Limit:** the machine without an allowed address still has none. Giving it one is a setting, done apart from this change.
- **Limit:** a machine that sleeps is named without a reason; the lines about single questions, which exist already, say what happened to them.
- **Limit:** the line names machines by the start of their identifier, as the other lines of this log do.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Verify the State, Not Its Symbol:** right, and changed. A machine that answers but is behind has not given an answer that counts, so the line now says “no valid answer” instead of “no answer”.
- **Judgment Within Floors:** the comparison covers the whole line, the remark about the address included. A machine that gains or loses an allowed address therefore gets a new line at once; a test shows it.
- **No Deferrals:** the look at the logs after the installation has an owner and stands in the work record of this change. It does not check the code, which the tests do, but the address that is set apart from it.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on ae06d8fa610b25714999151c7ec71adf12b48f30

- The condition is the same as before, only turned round into a list.
- Looked for: two callers that share one remembered line and overwrite each other. They cannot, because the round of questions does not start while a confirmation is missing, so only one of the two speaks at a time.
- After the reading one word in a comment of the integration case was changed, on 91373afe5b60e70c17d7a29358ce5197d9426df1; no code.

Tier 1. Runtime file: src/server/ConversationGraphDefault.ts, src/core/GraphCustodyPeerFrontier.ts. Test file: tests/integration/graph-peer-policy-blocked-planning.test.ts, tests/unit/conversation-graph-pin-failure-throttle.test.ts.

- **Harm removed.** On 27 December 2026 the shared state of the conversations was found never to become ready, on any machine. The log said “not ready yet” and an internal reason, but not which machine was missing. The reason was found only by running the address rule by hand: one member had no address that the others are allowed to ask, so it could never answer.
- **Smallest change.** One line in the log names each machine without a valid answer since this server started, and says “no allowed address” where that is so. One step earlier it names the machines that have not confirmed the state at all. It is written once, and again only when the list changes.
- **Left out on purpose.** Which machines are asked, which addresses are allowed, when the state counts as ready, and every check of an answer. The state does not become ready by this change.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let through by this line.
- **Failure.** If the list of machines cannot be read, the line is left out and everything else goes on.
- **Does the server wait?** No wait is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the line about the others in its own log. Nothing more is asked or sent.
- **External surfaces.** One warning line in the server log. No page, button or message.
- **Rollback.** Reverting the commit removes the line. No data is written.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that decides “ready”, every reason that is written when it is not, and the rule for allowed addresses.
- **Limit:** the machine without an allowed address still has none. Giving it one is a setting, done apart from this change.
- **Limit:** a machine that sleeps is named without a reason; the lines about single questions, which exist already, say what happened to them.
- **Limit:** the line names machines by the start of their identifier, as the other lines of this log do.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Verify the State, Not Its Symbol:** right, and changed. A machine that answers but is behind has not given an answer that counts, so the line now says “no valid answer” instead of “no answer”.
- **Judgment Within Floors:** the comparison covers the whole line, the remark about the address included. A machine that gains or loses an allowed address therefore gets a new line at once; a test shows it.
- **No Deferrals:** the look at the logs after the installation has an owner and stands in the work record of this change. It does not check the code, which the tests do, but the address that is set apart from it.

### Framework generality

It is about one line in the log, on an agent that runs on several machines.
