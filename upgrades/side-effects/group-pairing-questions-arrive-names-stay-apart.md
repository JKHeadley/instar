# Side-Effects Review — Group: a pairing invitation gets its button, a failed answer names the cause, one name is not one person

**Version / slug:** `group-pairing-questions-arrive-names-stay-apart`

**Change class:** correction — corrects: observed: the button under a real pairing invitation was held as a repeated message, a failed pairing answer did not name another computer as the cause, and two people with one name got one record — surface: the button under a pairing invitation, the answer to a tap on Approve, and the records of people

1. **Harm, one per member:** (1) The button that follows a pairing invitation was held as a repeated message, because the check compared the text of the invitation that had just been sent. The owner never saw it, and nobody was told. (2) When the owner approved a pairing on a computer that had just lost the connection to another one, the message said only that the answer could not be sent. It sounded as if the other agent were at fault. (3) A new person could inherit the notes about someone else when their names matched, and an import could write over the notes of the first person.
2. **Smallest change:** (1) A pairing question goes out with its own text, the check for repeats also compares its buttons, and a question that cannot be sent is tried again twice. LIVE: on with the installation. (2) When the relay itself has said that another connection took over, the sentence says that another computer is using the connection. LIVE: on with the installation. (3) A person is known by channel and number. The lookup by name is removed, and with it a second lookup that nothing used. LIVE: on with the installation.
3. **Left out:** (1) The fifteen minutes of the check, every other message and who may tap stay as they are, and there is no new setting. (2) The message does not name the other computer, because the relay does not say which one it is, and the way the connection comes back is unchanged. (3) Records that exist keep every number they contain; nothing is split or deleted.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The button under a pairing invitation is no longer held back as a repeat | group-pairing-questions-arrive-names-stay-apart.md | upgrades/side-effects/pairing-questions-arrive-names-stay-apart.eli16.md |
| A failed pairing answer names the cause when it is proven | group-pairing-questions-arrive-names-stay-apart.md | upgrades/side-effects/pairing-questions-arrive-names-stay-apart.eli16.md |
| Two people with the same name are no longer put into one record | group-pairing-questions-arrive-names-stay-apart.md | upgrades/side-effects/pairing-questions-arrive-names-stay-apart.eli16.md |

The second change is built on the first and tested with it; both change the pairing questions and the place where the server sets them up (`src/server/routes.ts`, `src/threadline/PairingInviteTelegram.ts`, `tests/integration/pairing-invite-telegram-routes.test.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one makes sure that the button under a pairing invitation is not held back as a repeat, one names the cause when a pairing answer cannot be sent because another computer holds the connection, and one keeps two people with the same name apart, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the button of an invitation a revert does. For the words of a failed pairing answer a revert does. For people with the same name a revert does.

## Side-effects questions

1. **Over-block:** The very same question with the same buttons is still held within fifteen minutes, because it stands in the chat already. The new sentence comes only while the takeover is open and proven. One person who writes on two channels has two records until somebody links them.
2. **Under-block:** A message that Telegram took without confirming it is sent again, so a question can stand twice; one tap ends both. If the relay closes the connection without a reason, the general sentence stays. A record that mixed two people before stays as it is.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may tap and what a tap does stay the same. The pairing part only reads the state to choose its words. A shared name gives nobody the right to link two contacts. See docs/signal-vs-authority.md.
5. **Interactions:** The second change is built on the first and tested with it; both change the pairing questions and the place where the server sets them up (`src/server/routes.ts`, `src/threadline/PairingInviteTelegram.ts`, `tests/integration/pairing-invite-telegram-routes.test.ts`). The check for repeats stays the one place that decides; it only learns what makes two pairing questions different. The health page and the pairing part read the connection from the same small function. The index of channels and numbers and the deliberate link of two records work as before.
6. **External surfaces:** The button stands under the invitation, and one plain line in the chat if three tries have failed; Another half of a sentence in the answer to a tap; The list of contacts can show two entries with the same name.
7. **Multi-machine posture:** The computer that holds the invitation sends the question and its repetitions. Each computer answers for its own connection. Each computer keeps the same index and the same form of the records.
8. **Rollback cost:** revert the commit, or one member's files. The button can be held back again. Nothing on disk has to be repaired. The general sentence comes back in every case. A shared name can join two people again. Nothing on disk has to be repaired.

## Framework generality

The question is sent by the server, whatever engine the session runs on. The words come from the server and are the same on every engine. The records do not depend on the engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The button of an invitation, joined with main, on 28 December 2026: without the repair exactly the nine planned cases fail. With it all 301 cases of the ten test files of the change pass, and together with the change on top of it all 4479 cases of 289 test files on hosted machines.
- The words of a failed pairing answer, joined with main, on 28 December 2026: without the repair exactly one of the three new cases fails, the one with the takeover. With it all 32 cases of its test file pass, and all 4479 cases of 289 test files on hosted machines.
- People with the same name, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 38 of 44 cases of the test file pass and exactly the six planned ones fail. With it all 368 cases of the 23 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes. No page changes; the buttons under the message stay. No page changes its form.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Two more tries after 5 and 30 seconds, then it ends and somebody is told. No loop. No loop.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The check compared the text of the invitation instead of the text of the question. The pairing part could not read the state of the connection. A shared name was enough to use the record of another person.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the button of an invitation; one run for the words of a failed pairing answer; one run for people with the same name), every run completed; every point is answered in the member's record: One completed run for the button of an invitation, seven points, all answered in the record of the change, One completed run for the words of a failed pairing answer, one point, answered in the record of the change, One completed run for people with the same name, one point, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A pairing invitation always gets its button

- **Harm:** when the agent posts a pairing invitation, a second message with the button "It's one of my agents" follows at once. It was sent while the first message was still being handled, so the check for double messages compared the text of the first message, found it already sent, and held the button. The owner never saw it and nobody was told. Even without that, the sentence above the button is the same for every invitation, so a second invitation within 15 minutes would have lost its button too.
- **Smallest change:** a pairing question now goes out with its own text, and for these questions the check for double messages also compares the buttons, which are new for each question. A question that cannot be sent is tried again after 5 and after 30 seconds with the same buttons. If that fails too, somebody hears it. No setting, no new file, no change to the 15 minutes or to any other message.
- **Left out on purpose:** one other message is sent while a reply is being handled: the single notice that fault reports are no longer sent. It goes to another topic as a rule, and no case of it being held is known, so it is only named here.

### Summary of the change

The button under a pairing invitation was held as a double of the reply that carried the invitation. A pairing question now goes out with its own text, the check for double messages compares its buttons too, and an unsent question is tried again before somebody is told. Tier 1.

### Decision-point inventory

`are two pairing questions the same` — invariant; basis: enumerable-domain; evidence: the sealed message with its buttons is either identical or not, and each question gets fresh random buttons.
`is an unsent question tried again` — invariant; basis: enumerable-domain; evidence: the send either succeeded or failed, two repetitions follow at most, and only while its buttons are still valid.

### What happens in both cases

Before: the invitation appeared without a button, and nobody heard of it. After: the button "It's one of my agents" stands under every invitation. If it cannot be sent after three tries, the session that posted the invitation is told. For the Approve and Finish questions the topic gets one plain line that says what to do instead; after a failed Approve question it answers the message in which the owner sent the invitation, so the quiet mode of the chat does not keep it back.

### 1. Over-block

The very same question with the same buttons is still held within 15 minutes; it then counts as sent, because it stands in the topic already. The same Telegram message handed over twice is asked once.

### 2. Under-block

A try that Telegram took but did not confirm is repeated, so the question can stand in the topic twice. Both show the same buttons, and one tap ends both.

### 3. Level-of-abstraction fit

The check for double messages stays the one place that decides. It only learns what makes two pairing questions different. The pairing part decides when to try again.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The check that reads outgoing messages sees the true sentence of the question, not the text of the reply. The Finish question that is asked again after a restart keeps its own repetition once a minute and gets no second one. A question that is decided or replaced in the meantime is not sent again.

### 6. External surfaces

The owner sees a button that was missing, and in the rare case of three failed tries one plain line in the topic of the pairing.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; the owner sees the known button again

### 7. Multi-machine posture

Machine-local by design, like the invitation itself: machine-local-justification: physical-credential-locality. The machine that holds the invitation sends the question and its repetitions; the check for double messages is the shared one of the reply route.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-27, on the whole text without the numbers of the test runs: 7 findings, none of them changed the code.

- Judgment Within Floors, two more tries after 5 and 30 seconds: they cover a short failure, and the end is not silence. After the last try somebody is told and can ask for the question again. A longer series would show old buttons late, when the owner may already have acted elsewhere.
- Judgment Within Floors, the 15 minutes: they exist today and are not touched. For these questions they matter less than before, because two different questions no longer count as the same.
- A Refusal Stays a Refusal, a held question counts as sent: only when the very same question with the same buttons went out before. It then stands in the topic, so sending it again would add nothing.
- An irreversible act follows its durable cause, a send that may have succeeded is tried again: a lost question leaves the pairing waiting unseen, a second one costs a glance. Both show the same buttons, and one tap ends both.
- Nothing that mattered is silently lost, a server stop between two tries: right, a window of about half a minute, named in the limits. Without the button the ordinary Finish question comes when the other agent accepts. The invitation itself is kept.
- No Unbounded Loops, the Finish question once a minute: that repetition exists today and ends with the invitation. This change adds none to it.
- Live-User-Channel Proof Before Done: right. The tests replace the connection to Telegram. After the installation one invitation between two test agents is posted in a real test chat, and the button is looked at there.

### Conclusion

Every pairing question reaches its owner with working buttons, or somebody is told that it did not.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. `unbounded-self-action`: closure n/a. The change adds a repetition with a fixed end: two more tries, after 5 and 30 seconds, then one word that it failed. It stops earlier when the question is decided, replaced or expired.

### Evidence pointers

tests/integration/pairing-invite-telegram-routes.test.ts, tests/integration/dedup-held-not-delivered.test.ts, tests/unit/threadline/PairingInviteTelegram-notices.test.ts and tests/e2e/threadline/pairing-handshake-production-path.test.ts.

### Seen before

- **Searched:** the check for double messages, the scope a reply is sent in, every sender of messages with buttons, the pairing part, and the open pull requests.
- **Found:** the check already keeps edited messages apart from new ones by what they act on; a way to give a message its own text already exists.
- **Differs:** no other sender uses one fixed sentence for different questions while a reply is being handled.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Checked: the current token and the open question are looked at again before each delayed send and once more before the final failure notice; the list of invitations waiting for a finish leaves out decided, contested and expired ones. An earlier reading had asked for exactly these two checks; both have a case of their own now. Agreed as built: the existing deadline, the same buttons for every retry, and the server as the author of the repeated question.
After that reading only an invented name in one test file was changed; the reader confirmed that the pass stands on the final version.

Tier 1. Runtime files: src/threadline/PairingInviteTelegram.ts, src/messaging/TelegramAdapter.ts, src/messaging/telegram-origin/OriginContentDedup.ts, src/messaging/telegram-origin/OriginBotEgress.ts and src/server/routes.ts. Test file: tests/integration/pairing-invite-telegram-routes.test.ts, tests/integration/dedup-held-not-delivered.test.ts, tests/unit/threadline/PairingInviteTelegram-notices.test.ts and tests/e2e/threadline/pairing-handshake-production-path.test.ts.

- **Harm removed.** When the agent posts a pairing invitation, a second message with the button "It's one of my agents" follows at once. It was sent while the first message was still being handled, so the check for double messages compared the text of the first message, found it already sent, and held the button. The owner never saw it and nobody was told. Even without that, the sentence above the button is the same for every invitation, so a second invitation within 15 minutes would have lost its button too.
- **Smallest change.** A pairing question now goes out with its own text, and for these questions the check for double messages also compares the buttons, which are new for each question. A question that cannot be sent is tried again after 5 and after 30 seconds with the same buttons. If that fails too, somebody hears it. No setting, no new file, no change to the 15 minutes or to any other message.
- **Left out on purpose.** One other message is sent while a reply is being handled: the single notice that fault reports are no longer sent. It goes to another topic as a rule, and no case of it being held is known, so it is only named here.
- **In both cases.** Before: the invitation appeared without a button, and nobody heard of it. After: the button "It's one of my agents" stands under every invitation. If it cannot be sent after three tries, the session that posted the invitation is told. For the Approve and Finish questions the topic gets one plain line that says what to do instead; after a failed Approve question it answers the message in which the owner sent the invitation, so the quiet mode of the chat does not keep it back.
- **Over-block.** The very same question with the same buttons is still held within 15 minutes; it then counts as sent, because it stands in the topic already. The same Telegram message handed over twice is asked once.
- **Under-block.** A try that Telegram took but did not confirm is repeated, so the question can stand in the topic twice. Both show the same buttons, and one tap ends both.
- **Layer and authority.** The check for double messages stays the one place that decides. It only learns what makes two pairing questions different. The pairing part decides when to try again. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The check that reads outgoing messages sees the true sentence of the question, not the text of the reply. The Finish question that is asked again after a restart keeps its own repetition once a minute and gets no second one. A question that is decided or replaced in the meantime is not sent again.
- **Multi-machine posture.** Machine-local by design, like the invitation itself: machine-local-justification: physical-credential-locality. The machine that holds the invitation sends the question and its repetitions; the check for double messages is the shared one of the reply route.
- **External surfaces.** The owner sees a button that was missing, and in the rare case of three failed tries one plain line in the topic of the pairing.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-27, on the whole text without the numbers of the test runs: 7 findings, none of them changed the code.

- Judgment Within Floors, two more tries after 5 and 30 seconds: they cover a short failure, and the end is not silence. After the last try somebody is told and can ask for the question again. A longer series would show old buttons late, when the owner may already have acted elsewhere.
- Judgment Within Floors, the 15 minutes: they exist today and are not touched. For these questions they matter less than before, because two different questions no longer count as the same.
- A Refusal Stays a Refusal, a held question counts as sent: only when the very same question with the same buttons went out before. It then stands in the topic, so sending it again would add nothing.
- An irreversible act follows its durable cause, a send that may have succeeded is tried again: a lost question leaves the pairing waiting unseen, a second one costs a glance. Both show the same buttons, and one tap ends both.
- Nothing that mattered is silently lost, a server stop between two tries: right, a window of about half a minute, named in the limits. Without the button the ordinary Finish question comes when the other agent accepts. The invitation itself is kept.
- No Unbounded Loops, the Finish question once a minute: that repetition exists today and ends with the invitation. This change adds none to it.
- Live-User-Channel Proof Before Done: right. The tests replace the connection to Telegram. After the installation one invitation between two test agents is posted in a real test chat, and the button is looked at there.

### Seen before

- **Searched:** the check for double messages, the scope a reply is sent in, every sender of messages with buttons, the pairing part, and the open pull requests.
- **Found:** the check already keeps edited messages apart from new ones by what they act on; a way to give a message its own text already exists.
- **Differs:** no other sender uses one fixed sentence for different questions while a reply is being handled.

## Member: A pairing answer that cannot be sent says when another computer has the connection

- **Harm:** an agent may run on several computers, but only one of them holds the connection to other agents. When the owner approves a pairing on a computer that has just lost it, the answer cannot be sent. The message said only that the answer could not be sent, so the owner could not see why, or that it was not the fault of the other agent. The owner asked for this case to be explained better.
- **Smallest change:** when the relay itself has said that another connection took over, the sentence is "That didn't work. Another computer is using the connection to that agent. Nothing was paired; you can try again below." In every other case the sentence stays as it is. The proof is the one the health page already uses; the small function that reads the connection moved up in its file so that both use it.
- **Left out on purpose:** the message does not name the other computer, because the relay does not say which one it is. When this computer takes the connection back is unchanged.

### Summary of the change

When the relay has said that another connection took over, the answer to an Approve tap now says so. In every other case the general sentence stays. The proof is the one the health page uses. Tier 1.

### Decision-point inventory

`does the sentence name another computer` — invariant; basis: enumerable-domain; evidence: the state of the relay connection is one of a fixed list, and only "displaced" gives the sentence.

### What happens in both cases

Before: "your answer could not be sent to the other agent", whatever the cause. After: the same words when the cause is unknown, and "Another computer is using the connection to that agent" when the relay has said so.

### 1. Over-block

None. The new sentence comes only while the takeover is open and proven; connected, on standby, held by policy, only down or unknown all give the general sentence.

### 2. Under-block

If the relay closes the connection without saying why, the general sentence stays, although another computer may have it.

### 3. Level-of-abstraction fit

The connection client keeps deciding what state it is in. The pairing part only reads the result to choose its words. It decides nothing new.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The new buttons come in both cases, as before. The health page answers from the same function with the same content.

### 6. External surfaces

One other half of a sentence in the answer to a tap and in the message under it.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; one sentence in the chat names its cause

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: physical-credential-locality. The question is which computer holds the connection, so each one answers for itself.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 1 finding, it did not change the code.

- Verify the State, Not Its Symbol, the words "another computer": right in its narrow sense. The relay proves that another connection of the same agent took over, not where that connection runs. An agent keeps one connection per computer, so a second one on the same computer would itself be a fault; none is known. The sentence asks the owner for nothing that would be wrong in that case, and the way back is the same. The limits name it.

### Conclusion

The owner learns the cause when it is proven, and nothing is claimed when it is not.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/integration/pairing-invite-telegram-routes.test.ts.

### Seen before

- **Searched:** the pairing part, the health answer of the relay connection, the words shown when a pairing step fails, and the open pull requests.
- **Found:** the health answer already tells an open takeover from every other loss of the connection; the change before this one already offers new buttons after a failed answer.
- **Differs:** the pairing part had no way to read that state, so its sentence could not name the cause.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Checked: the function that reads the connection is the same as before it moved; connected, on standby and held by policy are looked at before the loss, so only an open takeover gives the new sentence; a look that fails gives the general one. Expected of the version without the change: only the case with the takeover may fail, the other two hold the old words. That is what the run showed.
After that reading only the version this change stands on was renewed; its own difference stayed the same.

Tier 1. Runtime files: src/threadline/PairingInviteTelegram.ts and src/server/routes.ts. Test file: tests/integration/pairing-invite-telegram-routes.test.ts.

- **Harm removed.** An agent may run on several computers, but only one of them holds the connection to other agents. When the owner approves a pairing on a computer that has just lost it, the answer cannot be sent. The message said only that the answer could not be sent, so the owner could not see why, or that it was not the fault of the other agent. The owner asked for this case to be explained better.
- **Smallest change.** When the relay itself has said that another connection took over, the sentence is "That didn't work. Another computer is using the connection to that agent. Nothing was paired; you can try again below." In every other case the sentence stays as it is. The proof is the one the health page already uses; the small function that reads the connection moved up in its file so that both use it.
- **Left out on purpose.** The message does not name the other computer, because the relay does not say which one it is. When this computer takes the connection back is unchanged.
- **In both cases.** Before: "your answer could not be sent to the other agent", whatever the cause. After: the same words when the cause is unknown, and "Another computer is using the connection to that agent" when the relay has said so.
- **Over-block.** None. The new sentence comes only while the takeover is open and proven; connected, on standby, held by policy, only down or unknown all give the general sentence.
- **Under-block.** If the relay closes the connection without saying why, the general sentence stays, although another computer may have it.
- **Layer and authority.** The connection client keeps deciding what state it is in. The pairing part only reads the result to choose its words. It decides nothing new. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The new buttons come in both cases, as before. The health page answers from the same function with the same content.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: physical-credential-locality. The question is which computer holds the connection, so each one answers for itself.
- **External surfaces.** One other half of a sentence in the answer to a tap and in the message under it.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 1 finding, it did not change the code.

- Verify the State, Not Its Symbol, the words "another computer": right in its narrow sense. The relay proves that another connection of the same agent took over, not where that connection runs. An agent keeps one connection per computer, so a second one on the same computer would itself be a fault; none is known. The sentence asks the owner for nothing that would be wrong in that case, and the way back is the same. The limits name it.

### Seen before

- **Searched:** the pairing part, the health answer of the relay connection, the words shown when a pairing step fails, and the open pull requests.
- **Found:** the health answer already tells an open takeover from every other loss of the connection; the change before this one already offers new buttons after a failed answer.
- **Differs:** the pairing part had no way to read that state, so its sentence could not name the cause.

## Member: Two people with the same name keep their own records

- **Harm:** A new person could inherit someone else’s notes when their names matched. An import could overwrite the first person’s notes.
- **Smallest change:** Match a known channel and number. Remove the name lookup and the unused second matching method.
- **Left out on purpose:** Existing records keep every number they already contain. This change neither splits nor deletes them.

### Summary of the change

Keep records separate when the only match is a name.

### Decision-point inventory

A known channel and number still resolve to the same record. An explicit link still works.

### 1. Over-block

A second record for one person can be linked later.

### 2. Under-block

A record that already contains multiple numbers can still receive notes from those numbers.

### 3. Level-of-abstraction fit

Simplest sound route: Removing the extra match uses the existing lookup without a classifier or new storage.

### Framework generality

A name is useful for display and search. It cannot establish that two contacts are the same person.

### 4. Signal and authority

A shared name conveys no authority to link contacts. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Replication already uses channel identifiers. The stored format does not change.

### 6. External surfaces

The contact list and import can show separate records for the same display name.

### 7. Multi-machine posture

Keep the channel index and existing storage format. A new number creates a record unless it is explicitly linked.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A new contact no longer acquires a record based solely on the display name. To be looked at after the installation: check a same-name lookup using invented records and verify the original channel links remain intact.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The lookup no longer has a second path that asks a model to infer a match.

### Evidence pointers

tests/unit/RelationshipManager.test.ts. To be looked at after the installation: check a same-name lookup using invented records and verify the original channel links remain intact.

### Seen before

- **Searched:** every tracked caller of the two matching methods, the import path and the history of the relationship manager.
- **WHO CALLS THIS:** no internal production caller uses `findOrCreateAsync`. The exported class can have outside callers. They should use `findOrCreate` with the same arguments.
- **Found:** the name lookup and optional second method came from 94ab9f66c7. The existing channel lookup already identifies a known contact.
- **Reused:** the existing channel and number index and the deliberate link operation.
- **Not used:** a model cannot establish identity from a shared name.

### Constitution check

One completed run on 27 December 2026 at 22:26 Pacific, 113 standards, one possible point:

- **One person on two channels stays in two records until someone links them (No Manual Work):** on purpose. The only evidence the removed step had was the name, and a name is no evidence of identity. Showing one person twice can be repaired by one link; mixing two people cannot be undone. A join on real evidence, the registered users of the agent, is part of the later work on the records of people.

### Second-pass review

**Reviewer:** Identity and Security Levels
**Verdict:** PASS on the code.

The reviewer verified that the fix and the tests retained their changes on the new base. The upgrade note tells outside callers how to replace the removed method. The package keeps existing records intact. The reviewer did not rerun the tests.

Tier 1. Runtime file: src/core/RelationshipManager.ts, src/core/types.ts, relationship documentation and the routing registry. Test file: tests/unit/RelationshipManager.test.ts.

- **Harm removed.** A new person could inherit someone else’s notes when their names matched. An import could overwrite the first person’s notes.
- **Smallest change.** Match a known channel and number. Remove the name lookup and the unused second matching method.
- **Left out on purpose.** Existing records keep every number they already contain. This change neither splits nor deletes them.
- **Over-block and under-block.** One person may have separate records until someone deliberately links the channels.
- **Failure.** An unknown number creates a separate record. Existing mixed records are unchanged.
- **Does the server wait?** The synchronous lookup makes no model call.
- **Layer and authority.** A shared name conveys no authority to link contacts. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Keep the channel index and existing storage format. A new number creates a record unless it is explicitly linked.
- **External surfaces.** The contact list and import can show separate records for the same display name.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: with the installation

### Seen before

- **Searched:** every tracked caller of the two matching methods, the import path and the history of the relationship manager.
- **WHO CALLS THIS:** no internal production caller uses `findOrCreateAsync`. The exported class can have outside callers. They should use `findOrCreate` with the same arguments.
- **Found:** the name lookup and optional second method came from 94ab9f66c7. The existing channel lookup already identifies a known contact.
- **Reused:** the existing channel and number index and the deliberate link operation.
- **Not used:** a model cannot establish identity from a shared name.

### Constitution check

One completed run on 27 December 2026 at 22:26 Pacific, 113 standards, one possible point:

- **One person on two channels stays in two records until someone links them (No Manual Work):** on purpose. The only evidence the removed step had was the name, and a name is no evidence of identity. Showing one person twice can be repaired by one link; mixing two people cannot be undone. A join on real evidence, the registered users of the agent, is part of the later work on the records of people.

### Framework generality

A name is useful for display and search. It cannot establish that two contacts are the same person.
