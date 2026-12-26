# Side-Effects Review — Group: no answer to a message nobody sent, no message lost in an outage, and nobody named by guess

**Version / slug:** `group-no-answer-to-a-message-nobody-sent`

**Change class:** correction — corrects: observed: reported once on 14 December 2026: after a restart without a new message, the agent sent an acknowledgment nobody had asked for; a conversation moved by an agent was written down as fixed to its machine by the operator; reported on 9 December 2026: a message sent while Slack was cut off never arrived when the server was restarted before Slack was back — surface: the first instructions of a restarted conversation and the transfer route and messages from Slack to the agent

1. **Harm, one per member:** (1) When a conversation is restarted and nothing is open in it, the agent is told to wait silently, and the same instructions ended with the order to send a short acknowledgment first. The person then got an acknowledgment for a message they had never sent. Reported once on 14 December 2026. (2) On 25 December 2026 an agent moved two conversations to another machine in the ordinary way. Afterwards the record of each said that the operator had fixed it there. The operator had done nothing, and whoever reads such a record takes it for a decision of that person. (3) When Slack was cut off and the server was restarted before it was back, a message sent in between was never seen: the agent asked Slack only for messages newer than its last save, and it saves every minute, also during the outage. Reported on 9 December 2026.
2. **Smallest change:** (1) If no new message comes with the start, the last part of the instructions says so and asks for no acknowledgment. Once a message arrives, it is acknowledged as before. (2) The ordinary move writes no author any more, and the lookup of the bound operator is removed. (3) Beside the last save, the start of the outage is remembered. The next look into Slack goes back to it, and it is forgotten once the message was handed over.
3. **Left out:** (1) The instructions when a message does come with the start, letter for letter, and the two other places that use the same text. (2) The move itself, whether a conversation is fixed to the machine, the time stamp, and all records that exist already. (3) How often is saved, that only the latest message of each channel is handed over, who may write to the agent, and the time without an outage.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The instructions of a restarted conversation ask for an acknowledgment only when a message came with the start | group-no-answer-to-a-message-nobody-sent.md | upgrades/side-effects/no-answer-to-a-message-nobody-sent.eli16.md |
| The record of an ordinary move to another machine no longer claims who decided it | group-no-answer-to-a-message-nobody-sent.md | upgrades/side-effects/no-answer-to-a-message-nobody-sent.eli16.md |
| After a restart the agent looks back to the start of the outage, not only to its last save | group-no-answer-to-a-message-nobody-sent.md | upgrades/side-effects/no-answer-to-a-message-nobody-sent.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** These are words to a model: they ask, they do not enforce. No real restart was made for this. Older records are not changed: a wrong author that stands there already stays. Only the latest missed message of each channel is handed over, as before. If the log cannot be read, a message can be handed over twice.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The start already knew whether a message came with it; the last part of the instructions now asks the same question. The machine that holds the conversation writes the record; a forwarded move is treated the same. The way for a failed shared step always wrote no author. The list of open Slack conversations gets one optional field, only during an outage. An older version ignores it.
6. **External surfaces:** The last part of the first instructions of a restarted conversation.; One field of a private record is no longer written. The answer of the route has never shown it.; A message sent during a Slack outage gets its answer after the restart..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. The saved list of Slack conversations gets one optional field during an outage, and an older version ignores it.

## Framework generality

The instructions of a restarted conversation, the messages from Slack and the record of a move are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The restart without a message: without the repair exactly the five planned of 7 cases fail; with it all 431 cases of the 28 named files pass (330 unit, 85 integration, 16 end to end).
- The move: without the repair exactly the two planned of 40 cases fail; with it all 830 cases of the 43 named files pass (645 unit, 144 integration, 41 end to end).
- The Slack outage: without the repair exactly the six planned of 8 cases fail; with it all 113 cases of the 7 named files pass (113 unit).

## 6b. Operator-surface quality

No new button, page or text.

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

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the restart without a message, with two possible points that are answered in its record, one for the move, with one possible point that is answered in its record, one for the Slack outage, with six possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: No acknowledgment without a message

- **Harm:** when a conversation is restarted and nothing is open in it, the agent is told to wait silently. The same instructions end with the words "Send a short ACK first". The person then got an acknowledgment for a message they had never sent. Reported once on 14 December 2026.
- **Smallest change:** if no new message comes with the start, the last part of the instructions says so and asks for no acknowledgment. Once a message arrives, it is acknowledged as before.
- **Left out on purpose:** the instructions when a message does come with the start, letter for letter, the command that sends an answer, and the two other places that use the same text.

### Summary of the change

buildTelegramRelayBlock takes noMessageYet, and spawnSessionForTopic sets it from the fact that already chooses the text about waiting. Tier 1, the lightest of the review levels: words in two files, undone by a revert.

### Decision-point inventory

None new. The start already decides whether a message came with it.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The words ask a model for silence; they do not enforce it.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that writes these instructions, and the one place that knows whether a message came.

### Framework generality

The instructions go to every framework in the same words, claude-code, codex-cli and gemini-cli, as before.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A question from before the restart that has no answer yet is still answered: the part about waiting says so, and the last part allows it.

### 6. External surfaces

The last part of the first instructions of a restarted conversation. No route, request format, limit or screen changes.

### 7. Multi-machine posture

No state. Each machine writes the instructions for the conversations it starts, as before.

### 8. Rollback cost

Revert the commit. No data changes.

### Conclusion

The two halves of the instructions now say the same, and a real message is acknowledged as before. The real function that starts a conversation, with made-up content. No conversation was started and nothing was sent. Whether a model then stays silent is only seen after the installation; that look is owed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/idle-start-asks-for-no-ack.test.ts. The real function that starts a conversation, with made-up content. No conversation was started and nothing was sent. Whether a model then stays silent is only seen after the installation; that look is owed.

### Seen before

- **Searched:** every place that uses these instructions, the text that asks for silence, the tests of both, open pull requests and waiting changes.
- **Found:** the start already knows whether a message came with it, and chooses the text about waiting by that. The last part now asks the same question.
- **Same file:** three waiting changes touch other places in one of the two files.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Was it seen in a real conversation?** Not yet, and the record does not claim it. What is proven is the text: with a message it is the same as before, letter for letter; without one it no longer contradicts itself. A real restart was not made for this, because it would interrupt a real conversation.
- **Is the look after the installation tracked (No Deferrals)?** Yes, in the list of looks that Claude Builder One owes after an installation.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 90f0ad29 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The switch uses the same fact that chooses the text about waiting, so both halves of the instructions now say the same.
2. A message that was still unanswered before the restart gets its answer: the text about waiting says so, and the new last part allows it.
3. With a message every letter is as before, and the two other places that use the text are untouched.
4. How a model behaves is only seen after the installation.
5. The planned red run was accepted: exactly five of seven.

Tier 1. Runtime file: src/messaging/shared/telegramRelayPrompt.ts, src/commands/server.ts. Test file: tests/unit/idle-start-asks-for-no-ack.test.ts.

- **Harm removed.** When a conversation is restarted and nothing is open in it, the agent is told to wait silently. The same instructions end with the words "Send a short ACK first". The person then got an acknowledgment for a message they had never sent. Reported once on 14 December 2026.
- **Smallest change.** If no new message comes with the start, the last part of the instructions says so and asks for no acknowledgment. Once a message arrives, it is acknowledged as before.
- **Left out on purpose.** The instructions when a message does come with the start, letter for letter, the command that sends an answer, and the two other places that use the same text.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: these are words to a model; they ask, they do not enforce.
- **Failure.** If the instructions cannot be made, the start goes on without them and the log says so, as before.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Each machine writes the instructions for the conversations it starts, as before.
- **External surfaces.** The last part of the first instructions of a restarted conversation. No route, request format, limit or screen changes.
- **Rollback.** Revert the commit. No data changes.

### Seen before

- **Searched:** every place that uses these instructions, the text that asks for silence, the tests of both, open pull requests and waiting changes.
- **Found:** the start already knows whether a message came with it, and chooses the text about waiting by that. The last part now asks the same question.
- **Same file:** three waiting changes touch other places in one of the two files.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Was it seen in a real conversation?** Not yet, and the record does not claim it. What is proven is the text: with a message it is the same as before, letter for letter; without one it no longer contradicts itself. A real restart was not made for this, because it would interrupt a real conversation.
- **Is the look after the installation tracked (No Deferrals)?** Yes, in the list of looks that Claude Builder One owes after an installation.

### Framework generality

The instructions go to every framework in the same words, claude-code, codex-cli and gemini-cli, as before.

## Member: A move names no unchecked author

- **Harm:** an agent moved two conversations to another machine by the ordinary way on 25 December 2026. Afterwards the record of each said that the operator had fixed it there. The operator had done nothing, and anybody who reads such a record takes it for a decision of that person.
- **Smallest change:** the ordinary move writes no author any more. The lookup of the bound operator is removed.
- **Left out on purpose:** the move itself, whether a conversation is fixed to the machine, the time stamp, forwarding to the machine that holds the conversation, and all records that exist already.

### Summary of the change

The transfer route in routes.ts drops the operator lookup and calls setPinWithOneHlc without its optional fifth argument, so pinnedBy is left out for new pins. Tier 1.

### Decision-point inventory

None. No decision reads this field to allow or refuse a move.

### 1. Over-block

None. No move is refused that worked before.

### 2. Under-block

None. The field gave no protection; it only named somebody.

### 3. Level-of-abstraction fit

Simplest sound route: the route, because the guess was made there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the route is the same for all.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A record without an author is a form that exists already: the way for a failed shared step has always written it, and readers accept it.

### 6. External surfaces

One field of a private record is no longer written.

### 7. Multi-machine posture

The machine that holds the conversation writes the record. A move that is forwarded to it is treated the same. The author was never shared between machines, so nothing changes there.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A record says who decided only when that is known. Two moves by an agent on 25 December 2026, about 10:40 Pacific, both recorded in the operator's name although no person had asked for them.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or new state.

### Evidence pointers

tests/integration/pool-placement-transfer-routes.test.ts. Two moves by an agent on 25 December 2026, about 10:40 Pacific, both recorded in the operator's name although no person had asked for them.

### Seen before

- **Searched:** every place that writes an author into such a record, and everything that reads it.
- **Found:** the way that is taken when the shared step fails already writes none, and the answer of the route leaves the author out already.
- **Differs:** the design paper of this record (docs/specs/u4-1-pin-persistence.md, section 2.F) describes the author as the verified operator bound to the conversation. This change departs from it on purpose: a bound operator is known, but not that this move came from them. The paper stays as the record of its time.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Should the record say "author unknown" instead of leaving the author out?** Leaving it out is how this record says "unknown" already: older records and the way for a failed shared step have always been written like that, and the readers accept it. A new word would need a change in the stored form and in every reader, and it would tell a reader nothing more. The rule behind the question is served: no statement is put into a person's mouth any longer.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at c6f3ed82. Identity and Security Levels read it as well. Increasing Throughput gave the order, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The lookup of the bound operator is gone, and no other author takes its place.
2. The move, the pin, its time stamp and the forwarding are as before; existing records are not touched.
3. A record without an author is a form that readers accept already.
4. The cases cover the machine that writes the record. They are not a test from a phone to the end.
5. Left for its own change: carrying the verified phone along, so that a person's move can be named truthfully.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/pool-placement-transfer-routes.test.ts.

- **Harm removed.** An agent moved two conversations to another machine by the ordinary way on 25 December 2026. Afterwards the record of each said that the operator had fixed it there. The operator had done nothing, and anybody who reads such a record takes it for a decision of that person.
- **Smallest change.** The ordinary move writes no author any more. The lookup of the bound operator is removed.
- **Left out on purpose.** The move itself, whether a conversation is fixed to the machine, the time stamp, forwarding to the machine that holds the conversation, and all records that exist already.
- **Over-block and under-block.** None. The same moves are possible as before.
- **Failure.** If the shared step fails, the record is written locally as before, also without an author.
- **Does the server wait?** None. One lookup less.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the conversation writes the record. A move that is forwarded to it is treated the same. The author was never shared between machines, so nothing changes there.
- **External surfaces.** One field of a private record is no longer written.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that writes an author into such a record, and everything that reads it.
- **Found:** the way that is taken when the shared step fails already writes none, and the answer of the route leaves the author out already.
- **Differs:** the design paper of this record (docs/specs/u4-1-pin-persistence.md, section 2.F) describes the author as the verified operator bound to the conversation. This change departs from it on purpose: a bound operator is known, but not that this move came from them. The paper stays as the record of its time.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Should the record say "author unknown" instead of leaving the author out?** Leaving it out is how this record says "unknown" already: older records and the way for a failed shared step have always been written like that, and the readers accept it. A new word would need a change in the stored form and in every reader, and it would tell a reader nothing more. The rule behind the question is served: no statement is put into a person's mouth any longer.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the route is the same for all.

## Member: A message from a Slack outage is found

- **Harm:** when Slack is cut off and the server is restarted before it is back, a message sent in between was never seen. Every minute the agent saves which conversations are open, also during the outage. After the restart it asked Slack only for messages newer than the last save. Reported on 9 December 2026.
- **Smallest change:** beside the last save, the start of the outage is remembered. The next look into Slack goes back to it, and it is forgotten once Slack has answered.
- **Left out on purpose:** how often is saved, that only the latest message of each channel is handed over, who may write to the agent, and the time without an outage.

### Summary of the change

The saved entry keeps missedSince while Slack is cut off; both recoveries look back to it, skip what the message log already holds, and remove it after an answer. Tier 1, the lightest of the review levels: one file, one optional field, undone by a revert.

### Decision-point inventory

One: whether a message from before the last save was already handled, by the message log.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

If a recovery failed and a command was handled before the next restart, that command can be handed over once more, because commands are not in the log.

### 3. Level-of-abstraction fit

Simplest sound route: the adapter that already looks for missed messages, in its two places.

### Framework generality

No difference: messages from Slack are read in the same way for an agent on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The save every minute goes on as before. The log is read only when a message from before the last save is found, at most its newest 5,000 rows.

### 6. External surfaces

The list of open Slack conversations gets one field, only during an outage. No route, request format, limit or screen changes.

### 7. Multi-machine posture

The start of the outage stands in the list that each machine keeps for its own Slack connection. An older version ignores it.

### 8. Rollback cost

Revert the commit. An older version ignores the extra field.

### Conclusion

A message from a Slack outage is found also after a restart, and one that was handled is not handed over again. A made-up Slack and a simulated clock only. No real message was sent, and no real channel was read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/slack-missed-during-outage.test.ts. A made-up Slack and a simulated clock only. No real message was sent, and no real channel was read.

### Seen before

- **Searched:** both places that look for missed messages, every writer of the saved list, the tests of both, open pull requests and waiting changes.
- **Found:** both places had the same filter written out twice; it is now one.
- **Joins:** one waiting change touches another place in the same file and joins without a conflict. The two are not published at the same time.

### Constitution check

One completed run, 112 standards, six possible points, answered here; the code stays.

- **Why the newest 5,000 rows of the log, and what if an older one is needed (Judgment Within Floors, Never Silently Cut)?** Compared are only messages between the start of an outage and the last save. They are recent by nature. Should one be missing from those rows, it is handed over a second time and not lost. That is the harmless side.
- **Does handing over only the latest message lose earlier ones (The Operator Channel Is Sacred)?** That was so before and is not changed here. The earlier ones go to the agent as context after a restart. Handing over each of them would start several answers at once; that is a question of its own.
- **Is a message that is not in the log really unhandled (Verify the State)?** For ordinary messages yes: they are written to the log before they are handed over. Commands are not in it. The record names the one case in which a command could run again.
- **Can a crash lose the start of the outage (Purpose Rule 2)?** No. It is removed after the message was handed over, not when Slack answers.
- **Was the fault seen on a real Slack (Rule 70)?** It was reported from one on 9 December 2026. The tests use a made-up Slack, because no real channel may be read or cut off for a test.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 86f99111 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The cause is confirmed: the save every minute went on during the outage, and a restart looked back only to the last one.
2. The first version was not passed: after a start whose first attempt to connect had failed, every later save would have noted an outage that was over. A new start of an outage is now written only while Slack is cut off, and one case more holds that.
3. The start of the outage is forgotten only after Slack has answered for that channel, and the message log keeps out what was handled.
4. Only the latest message of each channel is handed over, as today. Agreed.
5. What remains: a recovery that failed AND a command after it AND a restart before the next good recovery could carry out that command once more. Agreed; the record says it.
6. The planned red run was accepted: exactly six of eight.

Tier 1. Runtime file: src/messaging/slack/SlackAdapter.ts. Test file: tests/unit/slack-missed-during-outage.test.ts.

- **Harm removed.** When Slack is cut off and the server is restarted before it is back, a message sent in between was never seen. Every minute the agent saves which conversations are open, also during the outage. After the restart it asked Slack only for messages newer than the last save. Reported on 9 December 2026.
- **Smallest change.** Beside the last save, the start of the outage is remembered. The next look into Slack goes back to it, and it is forgotten once Slack has answered.
- **Left out on purpose.** How often is saved, that only the latest message of each channel is handed over, who may write to the agent, and the time without an outage.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: only the latest missed message of each channel is handed over, as before.
- **Failure.** If Slack does not answer for a channel, the start of the outage is kept for the next try. If the log cannot be read, the message is handed over: better twice than never.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The start of the outage stands in the list that each machine keeps for its own Slack connection. An older version ignores it.
- **External surfaces.** The list of open Slack conversations gets one field, only during an outage. No route, request format, limit or screen changes.
- **Rollback.** Revert the commit. An older version ignores the extra field.

### Seen before

- **Searched:** both places that look for missed messages, every writer of the saved list, the tests of both, open pull requests and waiting changes.
- **Found:** both places had the same filter written out twice; it is now one.
- **Joins:** one waiting change touches another place in the same file and joins without a conflict. The two are not published at the same time.

### Constitution check

One completed run, 112 standards, six possible points, answered here; the code stays.

- **Why the newest 5,000 rows of the log, and what if an older one is needed (Judgment Within Floors, Never Silently Cut)?** Compared are only messages between the start of an outage and the last save. They are recent by nature. Should one be missing from those rows, it is handed over a second time and not lost. That is the harmless side.
- **Does handing over only the latest message lose earlier ones (The Operator Channel Is Sacred)?** That was so before and is not changed here. The earlier ones go to the agent as context after a restart. Handing over each of them would start several answers at once; that is a question of its own.
- **Is a message that is not in the log really unhandled (Verify the State)?** For ordinary messages yes: they are written to the log before they are handed over. Commands are not in it. The record names the one case in which a command could run again.
- **Can a crash lose the start of the outage (Purpose Rule 2)?** No. It is removed after the message was handed over, not when Slack answers.
- **Was the fault seen on a real Slack (Rule 70)?** It was reported from one on 9 December 2026. The tests use a made-up Slack, because no real channel may be read or cut off for a test.

### Framework generality

No difference: messages from Slack are read in the same way for an agent on claude-code, codex-cli or gemini-cli.
