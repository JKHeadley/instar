# Side-Effects Review — Group: three honest answers: a held message, a request that stays, and a message after a move

**Version / slug:** `group-held-kept-and-moved`

**Change class:** correction — corrects: observed: when the review of an outgoing message could not finish, the answer said that the message was queued for retry, although nothing had been queued; a second conversation of the same agent withdrew an open trust request that another conversation had raised, and the owner held a code that no longer worked; on 2026-12-25 in two trial moves a message that waited while its conversation went to another machine was never answered — surface: the outbound review answer and DELETE /trust/requests/:id and what happens to an open message when a conversation changes machines

1. **Harm, one per member:** (1) When the review of an outgoing message cannot finish, the agent was told that the message is queued for retry. Nothing is queued on this path, so an agent that believed it waited, and the person never got the message. Reported on 22 December 2026. (2) One conversation of an agent could take back a trust request that another conversation had raised. The owner then held a dead code, and the same request was barred for days. (3) On 25 December 2026 a conversation was moved to another computer twice while a message in it was still open. The new session saw the message only in its history, and nobody answered it, both times.
2. **Smallest change:** (1) The three places that gave this promise share one sentence that says what is true, and the guide for agents says the same, on new and on existing agents. (2) The request remembers the conversation that raised it, and only that one can take it back. (3) One question before the two existing holds: has the conversation gone to another computer since this message was last given in? If yes, it is given in once more and goes there.
3. **Left out:** (1) The decision to hold a message without a verdict, the time limits, every other refusal and the queue of messages that really are kept. (2) Who may approve, the code, the expiry, the waiting time after a valid withdrawal, requests of the board policy and the separate Slack route. (3) Starting a new session by itself after a move, a second copy of the open messages, and the waiting time of 5 to 10 minutes. No case with a real person is known.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answer says that this attempt did not send the message; the guide for agents says the same | group-held-kept-and-moved.md | upgrades/side-effects/held-kept-and-moved.eli16.md |
| The request remembers the conversation that raised it | group-held-kept-and-moved.md | upgrades/side-effects/held-kept-and-moved.eli16.md |
| It is given in once more after such a change, and goes to the computer that runs the conversation now | group-held-kept-and-moved.md | upgrades/side-effects/held-kept-and-moved.eli16.md |

Two members change src/server/routes.ts, in different routes far apart (the answer of the outbound review, and the trust requests); git joins them without a conflict. All other files belong to one member each. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A request saved without a conversation, also every one from before this change, cannot be taken back by the agent; it waits for the owner or for its expiry. A message can be answered twice when the old computer had answered and went silent before anybody could see it; two answers were chosen over none.
2. **Under-block:** The agent that reads the answer still has to send the message again itself. A session that holds the same key and uses the data of another one on purpose is not told apart. If the computer that receives the messages is lost, its notes are lost with it. A short first reply counts as an answer, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members: they share src/server/routes.ts, but no route and no function. Exactly the same messages are held back as before; only the words of the answer differ. If the conversation cannot be saved, the request goes out all the same and nobody can take it back. If the record of where the conversation ran cannot be read, the message stays held, as before.
6. **External surfaces:** The words of one answer to the agent, and one sentence in the guide for agents; The agent that is refused reads one plain sentence; An open message is given in once more after a change of computer and is marked as delivered again.
7. **Multi-machine posture:** the open message is about several computers: only the one that receives the messages gives it in again, and it goes to the computer that runs the conversation. The review answers for its own attempt. A trust request that comes from another machine has no conversation here and waits for the owner.
8. **Rollback cost:** revert the commit, or one member's files. The guide in existing agents is corrected by the updater; a sentence the owner wrote there stays. After a revert an older version ignores the record of the asking conversation.

## Framework generality

No difference: the answer of the review, the trust request and the open message after a move are the same for an agent on claude-code, codex-cli or gemini-cli, and the guide is corrected in the copies for the other programs too.

## Self-action

unbounded-self-action: no timer or job is added. An open message is given in at most once per change of the computer and at most three times in all; then the sender is told.

## Tests

- The held message: the old code fails exactly the five planned of 25 cases; with the change, joined with main, 1803 unit, 371 integration and 73 end-to-end cases of 156 files pass, none skipped.
- The trust request: the old code fails exactly the fourteen planned of 211 cases; with the change, joined with main, 1160 unit, 398 integration and 201 end-to-end cases of 90 files pass, none skipped. One older case failed first on a Linux machine and passed when its whole file ran on another machine.
- The message after a move: the old code fails exactly the six new cases, and the 109 older cases of the same files pass; with the change, joined with main, 600 unit, 115 integration and 24 end-to-end cases of 49 files pass, none skipped.

## 6b. Operator-surface quality

One sentence of the review answer and of the guide is changed, and a refused withdrawal says why. No new button.

## 6c. Delight the user

An agent no longer waits for a message that nobody sends, a code stays good, and a message gets its answer after a move.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, for the open message that is given in once more. No new loop or timer. An open message is given in at most once per change of the computer and at most three times in all, held by cases in tests/unit/stuck-message-recovery.test.ts and tests/e2e/session-pool-delivermessage-e2e.test.ts.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the held message, 112 standards, one possible point that is answered in its record, one for the trust request, 112 standards, two possible points that are answered in its record, one for the message after a move, eleven possible findings that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A held message no longer promises that it is sent again

- **Harm:** when the review of an outgoing message cannot finish, the agent is told that the message is queued for retry. Nothing is queued on this path, so an agent that believes it waits, and the person never gets the message. Reported on 22 December 2026.
- **Smallest change:** the three places that gave this promise share one sentence that says what is true: the review could not finish, and this attempt did not send the message. The guide for agents says the same, on new and on existing agents.
- **Left out on purpose:** the decision to hold a message without a verdict, the time limits, every other refusal, the queue of messages that really are kept, and the script that sends replies.

### Summary of the change

INCOMPLETE_REVIEW_SUGGESTION replaces the promise in MessagingToneGate.failClosed, reviewWithinBudget and the b17 confirmation in routes.ts. OUTBOUND_REVIEW_GUIDANCE replaces it in the guide; refreshOutboundReviewGuidance corrects the exact shipped sentence in CLAUDE.md and its copies, inside its own section only. Tier 1.

### Decision-point inventory

None. Whether a message goes out is decided as before; only the explanation differs.

### 1. Over-block

None. The change refuses nothing new.

### 2. Under-block

None. No message passes that was held back before.

### 3. Level-of-abstraction fit

Simplest sound route: the review, because the false promise began there. Whether something is tried again is known only to the part that called the review.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The guide is corrected in the copies for the other programs too.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The parts that keep a message for later write their own answer and do not use this sentence. The update looks for the exact shipped words inside the section about the outbound review, so a second run finds nothing to do.

### 6. External surfaces

The words of one answer to the agent, and one sentence in the guide for agents.

### 7. Multi-machine posture

Each machine answers for its own attempt. Nothing is stored or shared.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An agent whose message was held back is told so, and is promised nothing. One report on 22 December 2026 of a reply that was refused with this promise and never sent again. The path was then followed in the code on 25 December: the sending script stops at this answer, before its queue.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/outbound-review-guidance.test.ts, tests/unit/outbound-gate-budget.test.ts, tests/integration/sibling-machine-reach-routes.test.ts. One report on 22 December 2026 of a reply that was refused with this promise and never sent again. The path was then followed in the code on 25 December: the sending script stops at this answer, before its queue.

### Seen before

- **Searched:** every place that says a message is queued for retry, the queue behind the reply script, and open changes in the same files.
- **Found:** the same promise in the review itself, in its time limit and in the second confirmation, and once more in the guide for agents.
- **Differs:** the reply script ends on this answer before it reaches its own queue, so the promise was never kept on this path.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the old promise shown to happen, and is it shown to be gone?** Yes, by cases and not by reading alone. Five of the new cases fail on the code before this change, because the old answer still promises a retry there: the review that cannot finish, its time limit, the second confirmation, and the guide on new and on existing agents. The same cases pass with the change. The counts and heads of both runs stand under "Evidence" and in the note that goes with the package.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 7cb3785f. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. All three places that promised a retry on this path use the one new sentence. No other text promises one here.
2. Whether a message is held back is decided exactly as before; rule names, times and the flags of the answer are the same.
3. Parts that really keep a message for later write their own answer, and that stays.
4. The update changes only the exact shipped sentence, only inside its own section, and nothing on a second run. The copies of the guide for other programs are treated the same way.
5. Known and left for its own change: the script that sends replies still advises to revise the message before trying again, although in this case the wording was not the cause.

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/server/outboundGateBudget.ts, src/server/routes.ts, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/outbound-review-guidance.test.ts, tests/unit/outbound-gate-budget.test.ts, tests/integration/sibling-machine-reach-routes.test.ts.

- **Harm removed.** When the review of an outgoing message cannot finish, the agent is told that the message is queued for retry. Nothing is queued on this path, so an agent that believes it waits, and the person never gets the message. Reported on 22 December 2026.
- **Smallest change.** The three places that gave this promise share one sentence that says what is true: the review could not finish, and this attempt did not send the message. The guide for agents says the same, on new and on existing agents.
- **Left out on purpose.** The decision to hold a message without a verdict, the time limits, every other refusal, the queue of messages that really are kept, and the script that sends replies.
- **Over-block and under-block.** None. Exactly the same messages are held back as before.
- **Failure.** If the review cannot finish, the message is held back as before. Only the words of the answer differ.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers for its own attempt. Nothing is stored or shared.
- **External surfaces.** The words of one answer to the agent, and one sentence in the guide for agents.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that says a message is queued for retry, the queue behind the reply script, and open changes in the same files.
- **Found:** the same promise in the review itself, in its time limit and in the second confirmation, and once more in the guide for agents.
- **Differs:** the reply script ends on this answer before it reaches its own queue, so the promise was never kept on this path.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the old promise shown to happen, and is it shown to be gone?** Yes, by cases and not by reading alone. Five of the new cases fail on the code before this change, because the old answer still promises a retry there: the review that cannot finish, its time limit, the second confirmation, and the guide on new and on existing agents. The same cases pass with the change. The counts and heads of both runs stand under "Evidence" and in the note that goes with the package.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The guide is corrected in the copies for the other programs too.

## Member: Only the conversation that asked can take a trust request back

- **Harm:** one conversation of an agent could take back a trust request that another conversation had raised. The owner then held a dead code, and the same request was barred for days.
- **Smallest change:** the request remembers the conversation that raised it, and only that one can take it back.
- **Left out on purpose:** who may approve, the code, the expiry, the waiting time after a valid withdrawal, requests of the board policy, and the separate Slack route.

### Summary of the change

A new record type beside the request holds the conversation the server verified. It is written before the first durable write of a new request, and only for a new one. DELETE compares it with the calling conversation and answers 409 if it is missing or different. The parts of a long text take it only from the saved record, after the writes. The spec of the work cards says it in three places. Tier 1.

### Decision-point inventory

One: the withdrawal of a trust request is now refused for a conversation that did not raise it.

### 1. Over-block

Only a conversation with a Telegram topic on this machine, or one with its own scoped key, can take a request back. Slack, the app with the full key, and a call passed on from another machine cannot. Every request that is open at the update belongs to nobody. A request without a saved conversation cannot be taken back by the agent. It still ends by the answer of the owner or by its expiry. It holds its place among the open requests until then; these are counted after the roll-out.

### 2. Under-block

The conversation is told apart by the session number and name. That protects against mistakes between conversations of one agent. It does not prove one session against another that uses the same key on purpose.

### 3. Level-of-abstraction fit

Simplest sound route: the request service, which already decides on the withdrawal. The route only hands over who is calling.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The conversation comes from the session the server started.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The gate that opens requests by itself looks up the conversation only when it really saves one. A request of the board policy is refused before, as today. An older version ignores the new record and keeps the request open.

### 6. External surfaces

No page changes. The agent that is refused reads one plain sentence.

### 7. Multi-machine posture

A call that is passed on from another machine has no conversation here, so its request is saved without one. Such a request stays open for the owner and cannot be taken back.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The conversation is kept once, at the first saving, and asked for once, at the withdrawal. One report of 21 December 2026: a withdrawn request, a dead code with the owner, the same request barred for six days. How many open requests have no conversation is counted after the roll-out.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One small record for each new request with a known conversation. It stays in the same log as the other records of the request and is not removed separately.

### Evidence pointers

tests/unit/trust-journey-account-path-service.test.ts, tests/unit/trust-journey-store.test.ts, tests/unit/trust-journey-approve-tap.test.ts, tests/unit/agent-work-cards-trust.test.ts, tests/integration/trust-account-path-routes.test.ts, tests/integration/pr-description-diff-card-routes.test.ts. One report of 21 December 2026: a withdrawn request, a dead code with the owner, the same request barred for six days. How many open requests have no conversation is counted after the roll-out.

### Seen before

- **Searched:** the request service, its store, the routes, the gate that opens requests by itself, the split of a long text into parts, reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the server can already tell which conversation is calling, from the session number and name it knows itself. The request did not keep that.
- **Differs:** the first form added a field to the stored request. An older version treats a request with an unknown field as closed. The conversation is therefore an own record beside the request.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Know Your Principal: is a session number and name a verified identity?** They are not taken on trust: the server compares them with the sessions it started itself and takes the conversation from its own list. A call it cannot place has no conversation and can withdraw nothing. What remains open is written down in this record: a session that holds the same key and uses the data of another one on purpose is not told apart. The change gives nobody more than before; it takes the withdrawal away from everybody else.
- **Which rule asks for the new limit?** The same one, Know Your Principal: a caller the server cannot place must not act for somebody else. Before, any conversation could do it. The limit ends with the request, by the answer of the owner or by the expiry, both as before.

### Second-pass review

**Reviewer:** Increasing Throughput. It gave the order, and it wrote the split part and its tests itself, so this is not an independent reading. The independent readings are those of Identity and Security Levels, for the design and the difference, and of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The conversation is written only for a new request, before its first durable write. A repeat never fills it in, not even while the first delivery is running.
2. A withdrawal without a saved conversation, or from a different one, answers 409. The request, its code and its waiting time stay as they were.
3. The conversation is an own record. A new field in the request would have made an older version treat the request as closed.
4. The first part of a long text takes its conversation only from the saved record, after the writes. If that write failed, the part belongs to nobody. An earlier form let the caller become the owner there; Identity found it.
5. The conversation protects against mistakes between conversations of one agent. This record does not claim that it proves one session against another.

After this reading two test files were changed, no program line: their test server now has the real sign-in step in front, because only that step marks a call with the full key. Head e8049782 instead of b8aec8b5.
The first full run on b8aec8b5 failed in five cases for that reason and counts for nothing. The reviewer compared both heads on 25 December 2026 and confirmed the verdict for e8049782.
The first seal stopped at two old sentences of the design document that this change also edits. Both were reworded without changing what they say: one tells of an earlier step, one names a rule. Program and tests are the same as in e8049782, on which all runs were made. New head f42863f4.

Tier 1. Runtime file: src/core/trustJourney/AccountPathService.ts, src/core/trustJourney/TrustJourneyRuntime.ts, src/core/trustJourney/TrustJourneyStore.ts, src/server/routes.ts, src/server/CapabilityIndex.ts. Test file: tests/unit/trust-journey-account-path-service.test.ts, tests/unit/trust-journey-store.test.ts, tests/unit/trust-journey-approve-tap.test.ts, tests/unit/agent-work-cards-trust.test.ts, tests/integration/trust-account-path-routes.test.ts, tests/integration/pr-description-diff-card-routes.test.ts.

- **Harm removed.** One conversation of an agent could take back a trust request that another conversation had raised. The owner then held a dead code, and the same request was barred for days.
- **Smallest change.** The request remembers the conversation that raised it, and only that one can take it back.
- **Left out on purpose.** Who may approve, the code, the expiry, the waiting time after a valid withdrawal, requests of the board policy, and the separate Slack route.
- **Over-block and under-block.** A request saved without a conversation, also every one from before this change, cannot be taken back by the agent, even by the conversation that raised it. It waits for the owner or for its expiry.
- **Failure.** When a tool call opens a request, the server asks once which session is calling, at most five seconds if that hangs; a tool call that needs no request asks nothing. If the conversation cannot be saved, the request goes out all the same and nobody can take it back.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A call that is passed on from another machine has no conversation here, so its request is saved without one. Such a request stays open for the owner and cannot be taken back.
- **External surfaces.** No page changes. The agent that is refused reads one plain sentence.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the request service, its store, the routes, the gate that opens requests by itself, the split of a long text into parts, reports of the last seven days, what has landed on these files, and open changes.
- **Found:** the server can already tell which conversation is calling, from the session number and name it knows itself. The request did not keep that.
- **Differs:** the first form added a field to the stored request. An older version treats a request with an unknown field as closed. The conversation is therefore an own record beside the request.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Know Your Principal: is a session number and name a verified identity?** They are not taken on trust: the server compares them with the sessions it started itself and takes the conversation from its own list. A call it cannot place has no conversation and can withdraw nothing. What remains open is written down in this record: a session that holds the same key and uses the data of another one on purpose is not told apart. The change gives nobody more than before; it takes the withdrawal away from everybody else.
- **Which rule asks for the new limit?** The same one, Know Your Principal: a caller the server cannot place must not act for somebody else. Before, any conversation could do it. The limit ends with the request, by the answer of the owner or by the expiry, both as before.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The conversation comes from the session the server started.

## Member: An unanswered message follows its conversation to the new computer

- **Harm removed.** On 25 December 2026 a conversation was moved to another computer twice while a message in it was still open. The old session was closed after 30 seconds. The new one saw the message only in its history, and nobody answered it, both times. The computer that receives the messages keeps each one until an answer has gone out, and gives an open one in again after 5 to 10 minutes. But it left out every conversation that another reachable computer runs, on the thought that this one does it itself. It cannot: the note about the message lies only with the computer that received it. The same is true when a computer goes silent in the middle of an answer and another one takes its conversations.
- **Smallest change.** One question before those two holds: has the conversation gone to another computer since this message was last given in? If yes, the message is given in once more and goes to the computer that runs the conversation now. The new session sees the mark that it was delivered again.
- **Left out on purpose.** Starting a new session by itself after a move; a copy of the open messages on a second computer, so when the receiving computer itself is lost its note is lost too; and the waiting time of 5 to 10 minutes.

### Over-block and under-block

A message can be answered twice: when the old computer had answered and went silent before anybody could see it. Two answers were chosen over none. It can also reach a session a second time that is still working on it, if the message itself caused the move; it is then marked as delivered again, and this happens once. A short first reply such as "I am looking into it" counts as an answer, as before, so such a message is not given in again. If the computer that receives the messages is lost, its notes are lost with it.

### Failure modes

If the record of where the conversation ran cannot be read, or is cut off, the answer is "nobody can tell" and the message stays held, as today. If the new computer refuses it or cannot be reached, the ordinary queue for messages keeps it. If it stays open for a day after that, the sender is asked to send it again, as today. A message that has had its three tries when its conversation moves is now given back to the sender too, instead of being held.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, a message is given in at most once per change of owner and at most three times in all, held by tests in tests/unit/stuck-message-recovery.test.ts and tests/e2e/session-pool-delivermessage-e2e.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several computers. Only the one that receives the messages does it, and only while it holds that role. An older computer needs no update to take such a message; it only lacks the mark until it is updated.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the history of giving open messages in again, the record of owners, earlier changes about moved conversations, and open changes that touch the same function.
- **Found:** the hold for conversations of a reachable computer, and the hold while an earlier owner cannot be asked, were both added to prevent double answers. The recovery itself and the mark "delivered again" exist.
- **Differs:** those changes prevent two answers while the owner stays the same. This one covers the case that the owner changed, where both holds together mean no answer at all.

### Constitutional review

One run on this record on 25 December 2026, completed, eleven possible findings.

- **An irreversible act follows its durable cause.** A second answer is possible and was chosen: when the old computer can no longer be asked, nobody can tell whether it answered. Swallowing the message was judged worse for the person than hearing twice. If the answer is visible anywhere, the message is not given in again. The session sees that it is delivered again.
- **Always a Multi-Machine Entity.** The note lies on the computer that received the message, as before; this record says so as a named limit. The change moves the message to the computer that runs the conversation, which is the case that was seen. A second copy of the notes would be a new store and is left out.
- **Verify the State, Not Its Symbol.** That a short first reply counts as an answer is the existing rule and is not touched here. It is named as under-block.
- **Accepted Intake Must Drain.** This is the rule the change serves: a message that was held for good is now worked on. Where the record cannot be read, the message stays held and is asked about after a day, as before.
- **Judgment Within Floors, three times.** One more delivery per change, five to ten minutes, and the day are not judgments about the person's wish. The first is the smallest number that ends the harm; the ordinary tries go on beside it when the owner stays the same and is this computer. The other two exist and stay.
- **No Unbounded Self-Action.** A message is given in at most three times in all, however often the conversation moves; after that it is closed with a notice to the sender. This bound exists and is not changed.
- **The Person Decides; the Agent Does the Rest.** The request to send again after a day exists. This change makes it rarer.
- **An Instar Agent Always Serves a Team.** The message goes to the same conversation, with its sender, and to no other reader. Nobody sees or does anything they could not see or do before.
- **Simplest Robust Route.** One question before two holds that exist, answered from a record that exists. Weighed against it: sending the open messages along with every move, which needs a new kind of transfer and does not help when a computer has gone silent.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (note b0e77a39)

Read on 25 December 2026, on the code of 308c72f3: pass. The same lines were later moved to another base (7f611ba8), compared line by line without a difference. Three questions were asked and answered from the code:

1. An answer that can be seen anywhere still stops the delivery, also after a change of owner. Only an earlier owner that cannot be asked no longer holds it.
2. A message is given in once per change of owner. Each try starts the count anew, and there and back in between is one change. Three tries are the end, then the sender is told.
3. If the record of owners cannot be read, is empty or cut off, the message stays held. The same holds if the first known row already names the later owner.

Asked for the record, no change asked: (a) if the message itself moved the conversation, the new owner has it already; if it works on it longer than the time limit without a word, it gets it a second time, once, with the mark. (b) If the earlier owner answered but cannot be asked, the person may get a second answer. (c) A message with three tries whose conversation moved is now given back to the sender instead of being held.

### Framework generality

The change is framework-agnostic: it is about messages between computers and has no branch on claude-code, codex-cli or gemini-cli.
