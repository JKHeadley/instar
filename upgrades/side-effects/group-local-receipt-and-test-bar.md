# Side-Effects Review — Group: a message that a neighbouring agent already has is not repeated, and a bar for new tests

**Version / slug:** `group-local-receipt-and-test-bar`

**Change class:** correction — corrects: observed: in December 2026 an agent on the same machine reported many unconfirmed messages that had in fact reached a running session; on 26 December 2026 nineteen test files were counted that tested a copy of the code or nothing of ours — surface: messages between two agents on one machine and the testing standard for contributors

1. **Harm, one per member:** (1) When one agent writes to another on the same machine, the answer "accepted" comes before any session has the message, and the sender never learns that it arrived. After some hours it sends the same message again, up to its limit, and the other agent reads it again. (2) Every change waits for one full test run. Nineteen files tested a copy of the code or nothing of ours, and many cases repeat another one; they stay green when the real code breaks, and each landing pays for them.
2. **Smallest change:** (1) When a running session really has the message, the receiving server tells the sending server so once, with nothing but the number of the message, and the sender stops repeating that one message. LIVE: on with the installation. (2) Four short rules in docs/E2E-TESTING-STANDARD.md and one line in CLAUDE.md that points to them: name the fault only this test catches, run the real code, join the file of the area, do not wait for real seconds. LIVE: counts from the landing.
3. **Left out:** (1) A message that waits for a free session gets no receipt when it starts later, and is sent again as before. A receipt says that the message was handed to a session, not that anybody has read it. A neighbour without a key is not confirmed. (2) No program enforces the rules; a reader applies them. The three required kinds of tests stay required, and no test is removed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One signed receipt ends the repeats of one message | group-local-receipt-and-test-bar.md | upgrades/side-effects/local-receipt-and-test-bar.eli16.md |
| Four short rules say when one more test is worth its place | group-local-receipt-and-test-bar.md | upgrades/side-effects/local-receipt-and-test-bar.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one ends repeated messages between two agents on one computer and one says when a new test is worth its place, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the receipt a revert does. For the rules a revert does.

## Side-effects questions

1. **Over-block:** Somebody could use the bar to leave out a needed test; therefore the three kinds of tests stay required and a repaired bug always keeps its test.
2. **Under-block:** A message that starts its session only later is still repeated. A reader may let a repeated test pass; that only costs time.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the agent the message went to can confirm it, with a checked signature, for the same conversation. The rules guide a reader and stop nothing by themselves. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The message still waits for an answer, and the warning about a silent agent keeps its times. A receipt is never stored as a message, never starts a session and never asks for a receipt. The integrity standard for tests keeps its three kinds; the bar is added beside them.
6. **External surfaces:** One signed receipt between two servers on one machine, one added column in the record of sent messages, and one new sentence in the log, "sender not proven"; One section and one line for people and agents who write Instar.
7. **Multi-machine posture:** The receipt goes only between two agents on one machine; a message over the relay keeps its own. The documents are part of the repository and the same everywhere.
8. **Rollback cost:** revert the commit, or one member's files. Unconfirmed messages are repeated again; the added column stays empty and unread. The section and its pointer go; nothing is stored.

## Framework generality

The servers send and take the receipt, the same for claude-code, codex-cli, gemini-cli and any other framework an agent runs on. The rules are the same for whoever writes a test, on claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The receipt: joined with main, all 2224 cases of the 124 named files pass, 1324 unit, 673 integration and 227 end-to-end; 1 more is switched off in main itself. Without the change exactly the 25 planned cases fail.
- The rules: documents only, so no test run of their own; the checks that read these documents run in the joined run.

## 6b. Operator-surface quality

No page changes with the receipt. No page changes with the rules.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The receipt is sent once, in the background, and ends repeats that existed. The rules start nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Over the relay a receipt already followed the handoff; on the same machine only a written reply ended the repeats. The standard said which kinds of tests a feature needs, but not when one more test is worth its place.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the receipt; one run for the rules), every run completed; every point is answered in the member's record: three points for the receipt, two changed the text and all are answered, four points for the rules, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A message a neighbouring agent already has is not sent again

- **Harm:** When one agent writes to another on the same machine, the answer “accepted” comes before any session has the message. The sender never learns that it arrived. After some hours it sends the same message again, up to its limit, and the other agent reads it again.
- **Smallest change:** When a running session really has the message, the receiving server tells the sending server so once, with nothing but the number of the message. The sender then stops sending that one message again.
- **Left out on purpose:** A message that waits for a free session gets no receipt when it starts later, and is sent again as before. The same is true of a message that needs no reply and therefore starts no session, and of one that answers a request still waiting for its reply. A receipt says that the message was handed to a session, not that anybody has read it: a session that ends right afterwards no longer gets the message again, and what remains is the warning after the last attempt. A neighbour known only by name, without a key, is not confirmed and is written to again as before. If a receipt were ever faster than the record of the message, it would be lost and the message sent again.

### Summary of the change

A message that a running session has confirmed is not sent again.

### Decision-point inventory

The sender asks for the receipt inside its signed message. An older agent asks for none and gets none.

### 1. Over-block

None. No message is refused by this change.

### 2. Under-block

A message that starts its session only later is still repeated.

### 3. Level-of-abstraction fit

Simplest sound route: The receipt is sent where the result of the handoff is first known, and taken before a message is stored or counted.

### Framework generality

The servers send and take the receipt, the same for every framework an agent runs on.

### 4. Signal and authority

Only the agent the message went to can confirm it, with a checked signature, for the same conversation. A receipt can end the repeats of one message and nothing else. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The message still waits for an answer, and the times the warning about a silent agent reads do not move. A receipt is never stored as a message, never starts a session and never asks for a receipt.

### 6. External surfaces

None for people. The messages between two agents on one machine.

### 7. Multi-machine posture

Only two agents on one machine. A message over the relay keeps its own receipt. The receipt goes only to the agent whose signature proves that it sent the message, and it holds only the number of that message: no text, no person and no conversation. Who in a team may read a conversation is decided where it was, and this change does not ask or alter it.

### 8. Rollback cost

Reverting sends unconfirmed messages again. The added column stays empty and unread.

### Conclusion

The sender learns of the handoff, and nothing else changes. After an installation, a message between two agents of our own on one machine must show the time of its handoff at the sender, and must not be sent again after six hours. A message that no session took must still be sent again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The receipt ends the repeats; a real answer still settles the message.

### Evidence pointers

tests/e2e/threadline/local-handoff-receipt-alive.test.ts, tests/integration/threadline/a2a-local-route-signed-envelope.test.ts, tests/unit/A2ARedeliverySentinel.test.ts. After an installation, a message between two agents of our own on one machine must show the time of its handoff at the sender, and must not be sent again after six hours. A message that no session took must still be sent again.

### Seen before

- **Searched:** every place that sends a message again, every result the receiving server can reach, and every place that takes a confirmation.
- **Found:** over the relay a receipt already follows the handoff. On the same machine only a written reply ended the repeats.
- **Changed:** only the way between two agents on one machine.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; two of them changed the text.

- **Judgment within floors.** One receipt, one attempt, is a choice for simplicity, not a claim that a second one would be unsafe. A lost receipt costs what every message cost before: the sender repeats it, within the same limit of repeats. A retry would need its own timer and its own memory of what was confirmed, to save one repeat in a rare case.
- **Verify the state, not its symbol.** Right. The summary said that a message that has arrived is not sent again. True is less: a message that a running session has confirmed is not sent again. A message that still waits for a session is repeated as before. The summary and the text for users now say this.
- **An agent always serves a team.** The text now says who gets a receipt: only the agent whose signature proves that it sent the message. The receipt holds the number of that message and nothing else, so it tells nobody anything about a person or a conversation. Who in a team may read a conversation is not touched.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference and the places around it on 27 December 2026. Identity and Security Levels, also not an author, compared both heads with the patch it had read before.

**Verdict:** CODE PASS on 27 December 2026 on head f236d33fbce6c5357e19fdacae36f944a0ba60a9

1. A receipt is believed only from a proven sender. It ends the repeats of that one message and moves neither the wait for an answer nor the times the warning about a silent agent reads.
2. The record of a message is written before the first wait, so a fast receipt finds it. A malformed receipt never becomes a message, and an older neighbour gets nothing.
3. Both found that the stand-in for the delivery in the two router cases stood in the wrong place, so these cases did not test what they say. Repaired: it stands in its place and has its type.

Tier 1. Runtime file: src/threadline/localHandoffReceipt.ts, src/server/routes.ts, src/threadline/A2ADeliveryTracker.ts, src/monitoring/A2ARedeliverySentinel.ts. Test file: tests/e2e/threadline/local-handoff-receipt-alive.test.ts, tests/integration/threadline/a2a-local-route-signed-envelope.test.ts, tests/unit/A2ARedeliverySentinel.test.ts.

- **Harm removed.** When one agent writes to another on the same machine, the answer “accepted” comes before any session has the message. The sender never learns that it arrived. After some hours it sends the same message again, up to its limit, and the other agent reads it again.
- **Smallest change.** When a running session really has the message, the receiving server tells the sending server so once, with nothing but the number of the message. The sender then stops sending that one message again.
- **Left out on purpose.** A message that waits for a free session gets no receipt when it starts later, and is sent again as before. The same is true of a message that needs no reply and therefore starts no session, and of one that answers a request still waiting for its reply. A receipt says that the message was handed to a session, not that anybody has read it: a session that ends right afterwards no longer gets the message again, and what remains is the warning after the last attempt. A neighbour known only by name, without a key, is not confirmed and is written to again as before. If a receipt were ever faster than the record of the message, it would be lost and the message sent again.
- **Over-block and under-block.** Nothing is blocked.
- **Failure.** If a receipt is lost or cannot be checked, the message is sent again as before.
- **Does the server wait?** No. The receipt is sent in the background, once, and nothing waits for it.
- **Layer and authority.** Only the agent the message went to can confirm it, with a checked signature, for the same conversation. A receipt can end the repeats of one message and nothing else. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only two agents on one machine. A message over the relay keeps its own receipt. The receipt goes only to the agent whose signature proves that it sent the message, and it holds only the number of that message: no text, no person and no conversation. Who in a team may read a conversation is decided where it was, and this change does not ask or alter it.
- **External surfaces.** None for people. The messages between two agents on one machine.
- **Rollback.** Reverting sends unconfirmed messages again. The added column stays empty and unread.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sends a message again, every result the receiving server can reach, and every place that takes a confirmation.
- **Found:** over the relay a receipt already follows the handoff. On the same machine only a written reply ended the repeats.
- **Changed:** only the way between two agents on one machine.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; two of them changed the text.

- **Judgment within floors.** One receipt, one attempt, is a choice for simplicity, not a claim that a second one would be unsafe. A lost receipt costs what every message cost before: the sender repeats it, within the same limit of repeats. A retry would need its own timer and its own memory of what was confirmed, to save one repeat in a rare case.
- **Verify the state, not its symbol.** Right. The summary said that a message that has arrived is not sent again. True is less: a message that a running session has confirmed is not sent again. A message that still waits for a session is repeated as before. The summary and the text for users now say this.
- **An agent always serves a team.** The text now says who gets a receipt: only the agent whose signature proves that it sent the message. The receipt holds the number of that message and nothing else, so it tells nobody anything about a person or a conversation. Who in a team may read a conversation is not touched.

### Framework generality

The servers send and take the receipt, the same for every framework an agent runs on.

## Member: The bar for a new test

### What this change holds

Harm. Every change waits for one full test run. On 26 December we read our tests and found nineteen files that tested a copy of the code or nothing of ours, and many cases that repeat another one. They stay green when the real code breaks, and each landing pays for them. Nothing in our testing standard says when one more test is worth its place.
Smallest change. Four short rules in the testing standard and one line that points to them: name the fault only this test catches, run the real code, join the file of the area, do not wait for real seconds.
Left out. No gate and no program enforces it; a reader applies it. The three required kinds of tests stay required.

### Decision points

None in the program. A reader decides with these rules; nothing blocks automatically.

### Over-block and under-block

Somebody could use the bar to leave out a needed test. Therefore the three kinds of tests stay required, and a bug repair always keeps its test. The other way round, a reader may let a repeated test pass; that only costs time.

### Failure modes

The words could be read as permission to delete. The section says that a removal names what still covers the behavior, and that a test written for a real bug goes only if another test was shown to turn red for the same bug.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, only documents change and no action is added.

### Signal vs authority

Signal only. The text guides a reader; it adds no check with the power to stop anything.

### Multi-machine posture

unified: the documents are part of the repository and the same everywhere. They hold no state.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. Nothing is stored.

### Seen before

- **Searched:** the testing standard, the integrity spec and the landed changes to both.
- **Found:** which kinds of tests a feature needs, but not when one more test is worth its place.
- **Differs:** this adds the bar and takes nothing from the three required kinds.

### Constitutional review

One run on 26 December 2026, 113 standards, four possible findings, each answered:

- **A second test of the same fault on another way through the program.** Right, and now in the text: another way through the program that can break on its own is another fault.
- **Joining a file and not waiting for real seconds sound like blanket orders.** They are not: the section itself says that a file with its own server needs a written reason, and that real waiting goes only when a controlled clock or a stand-in proves the same.
- **The owner's rule has no pointer.** The rule that every repaired bug keeps a test is the owner's own and older than this change; where it was said is kept in our own records.
- **Who may see and change the standard.** Everybody who can read the repository can read it; it changes only through a reviewed change like this one. It holds nothing about any person.

### Second-pass review

**simplestRobustRoute** Outcome: new tests catch faults nothing else catches. Failure prevented: a slowly growing test run full of copies and repetitions. Simpler route: a sentence in a chat would be forgotten. A program that judges tests would be larger and would judge badly; a reader does it. Guard: the three kinds and the test for each repaired bug stay required.

**Reviewer:** Three readers who did not write it, 26 December 2026. The alignment reader gave two sentences on what always stays; both are in, word for word. The security reader gave one ("tests that keep somebody out who has no right or refuse an action nobody approved"); it is in: PASS. The owner rule of 30 March, a test for every repaired bug, is the first rule.
