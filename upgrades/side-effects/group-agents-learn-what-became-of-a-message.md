# Side-Effects Review — Group: agents learn what became of a message: declined, typed late or closed unread

**Version / slug:** `group-agents-learn-what-became-of-a-message`

**Change class:** correction — corrects: observed: in December 2026 messages of an agent that was not paired were answered "accepted for async processing" and reached no session, day after day, and the sending agent never learned it; on 26 December 2026 a message of another agent waited 43 seconds in a busy session, was typed there, and stayed recorded as "handoff-failed"; on 27 December 2026 a restart closed letters between sessions that had never been typed, and none of their senders was told — surface: the agent that sends such a message reads at once that it was declined and a count of messages that reached no session no longer includes those that did and the session that wrote such a letter reads that it was not delivered

1. **Harm, one per member:** (1) An agent on the same computer sent messages to one it was not paired with. They reached no session, but each was answered as accepted. The sending agent waited for days for answers that could not come. (2) A message of another agent waited 43 seconds in a busy session and was then typed. The record still called it failed, so whoever reads the records looks for a lost message that was not lost. (3) A restart of the server closed letters between sessions that had never been typed. They were marked as failed, but none of the senders was told; the letters were found by hand and asked for again.
2. **Smallest change:** (1) The receiving server already asks its admission rule before it answers. Now the answer carries the result: not accepted, with one fixed sentence. No setting and no new rule. LIVE: on with the installation. (2) The result of the delivery already carries a promise that says whether the waiting text was typed. The record now waits for it, and only a proven "typed" changes it. No setting, store or timer. LIVE: on with the installation. (3) Closing such a letter now calls the notice that every other undelivered letter already has. A notice for a sender that does not run waits up to eight hours and is typed when it runs again. No setting and no new file. LIVE: on with the installation.
3. **Left out:** (1) Messages that come over the internet relay, where the sender already gets a "refused" note when it can read one. (2) Older rows are not corrected. (3) A notice that a running session refuses is recorded and dropped, as today, and a sleeping sender is not started for a notice.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A declined message is answered as declined | group-agents-learn-what-became-of-a-message.md | upgrades/side-effects/agents-learn-what-became-of-a-message.eli16.md |
| A late typed message counts as handed over | group-agents-learn-what-became-of-a-message.md | upgrades/side-effects/agents-learn-what-became-of-a-message.eli16.md |
| The sender of a closed letter is told | group-agents-learn-what-became-of-a-message.md | upgrades/side-effects/agents-learn-what-became-of-a-message.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one tells an agent at once that its message was declined, one corrects the record of a message that was typed late, and one tells a session that its letter was closed unread, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the declined message a revert does. For the message record a revert does. For the closed letter a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A message turned away in the short time between the answer and the delivery is still answered as accepted. If the server stops while the text still waits, the record stays failed, because nobody can prove more. A sender on another machine is not told if the server stops in the seconds between closing the letter and sending the notice.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The admission rule decides, as before; the route only passes its result on. The record decides nothing new. The notifier already decides whom to tell; closing a letter only calls it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The message is still kept and recorded, and the sender's own retry may repeat it a few times, as today. The late write carries the number of its own attempt, so a message that was sent again keeps its own record. The letter is marked as failed and as waiting for its notice in one write, so a server that stops in between tells the sender at its next start.
6. **External surfaces:** The route for messages of agents on the same computer answers a declined message with `accepted: false` and one sentence; the caller must already hold the token for such agents; The read of a message record shows the corrected state; A session can get the known delivery notice in two cases where it got none.
7. **Multi-machine posture:** The machine that receives the message asks its own rule and answers; nothing is copied. Each machine keeps the records of the messages that arrived at it. A notice is typed on the machine where the sender runs; a sender on another machine gets the signed notice, as today.
8. **Rollback cost:** revert the commit, or one member's files. A declined message is answered as accepted again; nothing is stored. A late typed message counts as failed again; rows already corrected stay true. A closed letter ends in silence again; marks already set do no harm.

## Framework generality

The answer is given by the receiving server, whatever framework the sending session uses. The record is kept by the server, whatever framework a session uses. The notice is typed the same way into every framework.

## Self-action

unbounded-self-action: no job is added; a waiting notice is looked at once a minute by the timer that exists, for eight hours at most.

## Tests

- The declined message, joined with main, on 27 December 2026: on the code before the change exactly 2 of the 3 new cases fail, on what they check; the third covers answers that stay as they were. With it all 27 cases of the two changed test files pass, and altogether 3963 of 3966 cases in 265 files; three need a speech program that the test machine lacks and were skipped there.
- The late typed message, joined with main, on 27 December 2026: on the code before the change exactly the one new case fails, on what it checks, and the 69 others of the file pass. With it all 70 pass, and altogether 1017 of 1020 cases in 67 files; three need a speech program that the test machine lacks and were skipped there.
- The closed letter, joined with main, on 27 December 2026: on the code before the change exactly the 3 new cases fail, on what they check, and the 47 others of the three changed test files pass. With it all 50 pass, and altogether 1960 of 1963 cases in 127 files; three need a speech program that the test machine lacks and were skipped there.

## 6b. Operator-surface quality

The answer to a declined message has no screen. The message record has no screen. The notice has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added: a notice for a session that is not running is looked at once a minute by the timer that exists, for eight hours at most. The rule is asked once before the answer, as before; nothing new repeats. The record waits for one promise per message; nothing repeats. A waiting notice is looked at once a minute and ends after eight hours.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A sender never heard about a message that reached no session; now it does. The proof that a waiting text was typed existed; the record never looked at it. Every other place where a letter ends as failed already called the notice; this one did not.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the declined message; one run for the late typed message; one run for the closed letter), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, one point, answered in the record of the change, One completed run on 27 December 2026, two points, both answered in the record of the change, One run on 27 December 2026, four findings; one changed the code, three are answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An agent whose message is declined is told so

- **Harm:** an agent on the same computer sent messages to one it was not paired with. The receiving server lets such messages into no session. It answered "accepted for async processing" all the same, because it answers before it delivers, and wrote the refusal only into its own records. The sending agent waited for days for answers that could not come.
- **Smallest change:** the receiving server already asks its admission rule before it answers, to choose the thread, and threw the result away. Now the answer carries it: not accepted, with one fixed sentence. No setting, no new rule, no second question to the rule, and nothing to update on the sending side, which already shows such an answer.
- **Left out on purpose:** messages that come over the internet relay. There the sender already gets a "refused" note when it can read one, without this sentence. A sender that waits for a reply still waits its time and reads the sentence at the end.

### Summary of the change

A message from an agent that is not paired was answered "accepted" and then reached no session. The route now passes on what the admission rule has already decided, with one fixed sentence for every reason. Tier 1.

### Decision-point inventory

`is this message declined` — invariant; basis: enumerable-domain; evidence: the existing admission rule returns a refusal or none; this change reads that result and decides nothing itself.
`what the other agent reads` — invariant; basis: irreversible-consequence; evidence: what another agent has read cannot be taken back, so it is one sentence for every reason and names neither the reason, nor the content, nor who is paired.

### What happens in both cases

Before: "accepted for async processing", and then silence. After: "The receiving agent declined this message. Check that the agents are paired and allowed to communicate." A message that is let in gets the same answer as before. A wrong token and a server that cannot decide keep their own error answers.

### 1. Over-block

None. The door is unchanged; whatever was let in before is let in now, and is answered as before.

### 2. Under-block

A message that is turned away later, in the short time between the answer and the delivery, is still answered as accepted. When the record of thread owners cannot be read, nothing is declined; the answer stays as it was. A message that asks for no answer is still answered as "processed", paired or not; no session reads such a message in either case. A declined message can still be shown to the owner: the route hands its text to the conversation that mirrors the other agent, as today. So "declined" means that no session took it, not that nobody saw it.

### 3. Level-of-abstraction fit

The admission rule decides, in the one place where it is asked before the answer. The route only passes the result on.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The message is still kept and recorded, and a session of the receiving agent still gets its notice, as before. The sender's own retry treats the message as unanswered and may send it again a few times, as today; each time the answer is the same, and after a pairing the repeated message arrives.

### 6. External surfaces

The route for messages of agents on the same computer answers a declined message with `accepted: false` and this sentence. The caller must already hold the token for such agents.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a session that writes to another agent reads the refusal

### 7. Multi-machine posture

The machine that receives the message asks its own rule and answers. Nothing is stored or copied.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One completed run on these records, one possible violation.

- **A Refusal Stays a Refusal** (a message turned away between the answer and the delivery is still answered as accepted, and the sender's own retry sends a declined message again). Both are so today, and this change makes the first one rare: the same rule is asked a moment before the answer, so only a pairing that ends in that moment slips through. The retry repeats a declined message a few times and then reports it as unanswered. It stays, because it carries the message over once the two agents are paired, and because older senders would not know a new kind of answer. The refusal itself is no longer hidden: the session that wrote the message reads it at once.

### Conclusion

A sender is no longer told "accepted" about a message that no session will ever see.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds one field to an answer that is sent anyway. It starts and repeats nothing. No registered class names this fault.

### Evidence pointers

tests/integration/threadline/local-message-has-one-thread.test.ts and tests/e2e/threadline/local-handoff-receipt-alive.test.ts.

### Seen before

- **Searched:** the two ways in for messages of other agents, the admission rule, the receipts between agents, and the open pull requests.
- **Found:** the admission rule is asked before the answer, and the sending side already shows an error that stands in the answer. A receipt for messages that reached a session exists since today.
- **Differs:** a sender never heard about a message that reached no session.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). The reader checked that the admission rule is asked once and only its result is passed on, that a peer which is not admitted but owns the thread is still taken and not told "declined", that an ownership record which cannot be read keeps the answer of today, that a failing rule ends in the route's own error, and that the record, the notice and the separate thread run as before. The words that the other agent reads were approved by the owner of the identity rules.

Tier 1. Runtime files: src/server/routes.ts, src/threadline/ThreadlineRouter.ts and src/users/peerPlaceAdmission.ts. Test file: tests/integration/threadline/local-message-has-one-thread.test.ts and tests/e2e/threadline/local-handoff-receipt-alive.test.ts.

- **Harm removed.** An agent on the same computer sent messages to one it was not paired with. The receiving server lets such messages into no session. It answered "accepted for async processing" all the same, because it answers before it delivers, and wrote the refusal only into its own records. The sending agent waited for days for answers that could not come.
- **Smallest change.** The receiving server already asks its admission rule before it answers, to choose the thread, and threw the result away. Now the answer carries it: not accepted, with one fixed sentence. No setting, no new rule, no second question to the rule, and nothing to update on the sending side, which already shows such an answer.
- **Left out on purpose.** Messages that come over the internet relay. There the sender already gets a "refused" note when it can read one, without this sentence. A sender that waits for a reply still waits its time and reads the sentence at the end.
- **In both cases.** Before: "accepted for async processing", and then silence. After: "The receiving agent declined this message. Check that the agents are paired and allowed to communicate." A message that is let in gets the same answer as before. A wrong token and a server that cannot decide keep their own error answers.
- **Over-block.** None. The door is unchanged; whatever was let in before is let in now, and is answered as before.
- **Under-block.** A message that is turned away later, in the short time between the answer and the delivery, is still answered as accepted. When the record of thread owners cannot be read, nothing is declined; the answer stays as it was. A message that asks for no answer is still answered as "processed", paired or not; no session reads such a message in either case. A declined message can still be shown to the owner: the route hands its text to the conversation that mirrors the other agent, as today. So "declined" means that no session took it, not that nobody saw it.
- **Layer and authority.** The admission rule decides, in the one place where it is asked before the answer. The route only passes the result on. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The message is still kept and recorded, and a session of the receiving agent still gets its notice, as before. The sender's own retry treats the message as unanswered and may send it again a few times, as today; each time the answer is the same, and after a pairing the repeated message arrives.
- **Multi-machine posture.** The machine that receives the message asks its own rule and answers. Nothing is stored or copied.
- **External surfaces.** The route for messages of agents on the same computer answers a declined message with `accepted: false` and this sentence. The caller must already hold the token for such agents.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One completed run on these records, one possible violation.

- **A Refusal Stays a Refusal** (a message turned away between the answer and the delivery is still answered as accepted, and the sender's own retry sends a declined message again). Both are so today, and this change makes the first one rare: the same rule is asked a moment before the answer, so only a pairing that ends in that moment slips through. The retry repeats a declined message a few times and then reports it as unanswered. It stays, because it carries the message over once the two agents are paired, and because older senders would not know a new kind of answer. The refusal itself is no longer hidden: the session that wrote the message reads it at once.

### Seen before

- **Searched:** the two ways in for messages of other agents, the admission rule, the receipts between agents, and the open pull requests.
- **Found:** the admission rule is asked before the answer, and the sending side already shows an error that stands in the answer. A receipt for messages that reached a session exists since today.
- **Differs:** a sender never heard about a message that reached no session.

## Member: A message typed late into a busy session is recorded as handed over

- **Harm:** on 2026-12-26 a message of another agent waited 43 seconds in the prompt of a busy session and was then typed. The record kept "handoff-failed", although the server had the proof seconds later. Whoever reads the records sees a lost message that was not lost, and looks for it.
- **Smallest change:** the result of the delivery already carries a promise that says whether the waiting text was typed. The record now waits for it, and only a proven "typed" changes it. No setting, no new store, no timer.
- **Left out on purpose:** older rows are not corrected. The count of failed handoffs still includes a message that is typed later, because at that moment it had not arrived.

### Summary of the change

A message that waited in a busy session was recorded as failed and stayed so when it was typed seconds later. The record now follows the proof that the delivery already gives, for the same attempt only. Tier 1.

### Decision-point inventory

`was the message handed over` — invariant; basis: enumerable-domain; evidence: the delivery answers yes only when the text has left the prompt of the session; everything else leaves the record as it is.

### What happens in both cases

Before: a message that waited in a busy session stayed "handoff-failed" for good. After: it becomes "handed-off" when the session has proved that it was typed. A message that was never typed stays failed.

### 1. Over-block

None. A record changes only from failed to handed over, never the other way.

### 2. Under-block

If the server stops while the text still waits, the record stays failed, because nobody can prove more.

### 3. Level-of-abstraction fit

The part that writes the record receives the delivery result and is used by both ways in, so both are repaired in one place.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The write carries the number of its own attempt. If the same message was sent again in between, the newer attempt keeps its own record, and the late write is only counted as stale. No message is sent or typed again because of this change. A second copy of the same message is delivered as before, marked as a resent copy: a typed text does not count as final in the rules for repeated messages, and this change leaves those rules alone.

### 6. External surfaces

The read of a message record shows the corrected state. Nothing else changes.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; only a record is corrected

### 7. Multi-machine posture

Each machine keeps the records of the messages that arrived at it. Nothing is copied.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One completed run on these records, two possible violations.

- **Verify the State, Not Its Symbol** (a message whose fate is open is recorded as failed). True, and it is so today; this change removes the case in which the proof exists and was not used. The word means "not proven to be handed over", and a sender that repeats the message gets it delivered again. A state of its own for "still open" would change the rules for repeated messages, which is more than this fault needs.
- **Always a Multi-Machine Entity** (the record stays on the machine that received the message). It describes what happened in a session of that machine, and that machine alone decides about a repeated message. This change does not touch where it is kept.

### Conclusion

A record says that a message failed only when nothing proves the contrary.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds one write that follows a delivery already under way. It starts and repeats nothing. No registered class names this fault.

### Evidence pointers

tests/unit/a2a-inbound-id-ledger.test.ts.

### Seen before

- **Searched:** the record of incoming messages, both ways in, the receipts between agents, and the open pull requests.
- **Found:** the delivery result already says later whether a waiting text was typed; the receipts use it.
- **Differs:** the record never looked at it.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). The reader checked that only a proven delivery changes the record, that the write asks for its own attempt so that a newer attempt keeps its row, that nothing is sent or typed by it, that the counter of failed handoffs stays, and that all three places that record a delivery result go through this one function. A closed store only counts the failed write; it does not throw.

Tier 1. Runtime files: src/threadline/InboundIdLedger.ts. Test file: tests/unit/a2a-inbound-id-ledger.test.ts.

- **Harm removed.** On 2026-12-26 a message of another agent waited 43 seconds in the prompt of a busy session and was then typed. The record kept "handoff-failed", although the server had the proof seconds later. Whoever reads the records sees a lost message that was not lost, and looks for it.
- **Smallest change.** The result of the delivery already carries a promise that says whether the waiting text was typed. The record now waits for it, and only a proven "typed" changes it. No setting, no new store, no timer.
- **Left out on purpose.** Older rows are not corrected. The count of failed handoffs still includes a message that is typed later, because at that moment it had not arrived.
- **In both cases.** Before: a message that waited in a busy session stayed "handoff-failed" for good. After: it becomes "handed-off" when the session has proved that it was typed. A message that was never typed stays failed.
- **Over-block.** None. A record changes only from failed to handed over, never the other way.
- **Under-block.** If the server stops while the text still waits, the record stays failed, because nobody can prove more.
- **Layer and authority.** The part that writes the record receives the delivery result and is used by both ways in, so both are repaired in one place. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The write carries the number of its own attempt. If the same message was sent again in between, the newer attempt keeps its own record, and the late write is only counted as stale. No message is sent or typed again because of this change. A second copy of the same message is delivered as before, marked as a resent copy: a typed text does not count as final in the rules for repeated messages, and this change leaves those rules alone.
- **Multi-machine posture.** Each machine keeps the records of the messages that arrived at it. Nothing is copied.
- **External surfaces.** The read of a message record shows the corrected state. Nothing else changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One completed run on these records, two possible violations.

- **Verify the State, Not Its Symbol** (a message whose fate is open is recorded as failed). True, and it is so today; this change removes the case in which the proof exists and was not used. The word means "not proven to be handed over", and a sender that repeats the message gets it delivered again. A state of its own for "still open" would change the rules for repeated messages, which is more than this fault needs.
- **Always a Multi-Machine Entity** (the record stays on the machine that received the message). It describes what happened in a session of that machine, and that machine alone decides about a repeated message. This change does not touch where it is kept.

### Seen before

- **Searched:** the record of incoming messages, both ways in, the receipts between agents, and the open pull requests.
- **Found:** the delivery result already says later whether a waiting text was typed; the receipts use it.
- **Differs:** the record never looked at it.

## Member: An agent whose letter ended undelivered is told, also when it slept

- **Harm:** on 2026-12-27 a restart of the server closed letters between sessions that had never been typed. The server marked them as failed, but none of the senders was told; they were found by hand and asked for again. A notice for a sender that is not running at that moment was thrown away as well.
- **Smallest change:** closing such a letter now calls the notice that every other undelivered letter already has, also for those closed while the server starts. A notice for a sender that does not run waits up to eight hours, as long as a letter to it would, and is typed when it runs again. No setting, no new file.
- **Left out on purpose:** a notice that cannot be typed into a running session is still recorded and dropped. A sleeping sender is not started for a notice.

### Summary of the change

A restart closed letters that were never typed and told nobody, and a notice for a sender that was not running was thrown away. Closing a letter now tells its sender, and a notice waits up to eight hours for the sender to run again. Tier 1.

### Decision-point inventory

`how long a notice waits for a sender that does not run` — invariant; basis: enumerable-domain; evidence: it is the time a letter to that session would wait (the handoff time of the message types), so a sender never hears about a letter later than it could have received one.
`may a notice be typed a second time` — invariant; basis: irreversible-consequence; evidence: a typed text cannot be taken back, so a notice that was handed to the typing path once is never repeated.

### What happens in both cases

Before: a letter closed at a restart ended in silence, and so did every notice for a sender that was not running. After: the sender reads one notice with the subject, the receiver and the reason. A sender that runs is told at once, as before.

### 1. Over-block

None. No letter is held back, and nothing new is refused.

### 2. Under-block

A sender on another machine is not told if the server stops in the seconds between marking the letter as failed and sending the signed notice. A notice that is refused by a running session is not tried again, because a second try could type it twice. A sender whose conversation has moved to another machine in the meantime is not told. A name that never runs as a session keeps its mark for up to eight hours, so a restart in that time counts it once more.

### 3. Level-of-abstraction fit

The notifier already decides whom to tell, groups the notices and types them. The closing of a letter only calls it. It gets no new power.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The letter is marked as failed and as waiting for its notice in one write, so a server that stops in between tells the sender at its next start. Letters that are closed while the server starts are kept in a short list until the message router exists, and then go the ordinary way. Each letter is taken up once per run of the server. A sender on another machine is told through the signed notice that exists. A session that has just started is told at the second look, so that the notice does not run into its start. A notice about a notice is still never made.

### 6. External surfaces

A session can get the known delivery notice in two cases where it got none. The text of the notice is unchanged.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a session gets a known notice where it got none

### 7. Multi-machine posture

Machine-local by design: a notice is typed on the machine where the sender runs. A sender on another machine gets the signed notice, as today.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-27, on the whole text: 4 findings, one of them changed the code.

- Nothing that mattered is silently lost: right, and covered now. A server that stopped between marking the letter and telling its sender would have lost the notice. The wish to tell the sender now stands in the same write as the failure, and the next start of the server finds it.
- Judgment Within Floors, the eight hours: this is the time a letter to that session would wait. The letter itself stays readable after that, with its reason, and the counter names it.
- Judgment Within Floors, the extra minute: it applies only to a sender that did not run before. Such a notice has waited already, and a text typed into a program that still starts can be lost, which would end the notice.
- Judgment Within Floors, no second try: the notifier cannot tell a refusal before the typing from one after it. A second try is a change of its own; today's behaviour stays.

### Conclusion

A letter between sessions no longer ends without its sender hearing of it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. `unbounded-self-action`: closure n/a. The change adds one repetition with fixed limits: while a notice waits for a sender that is not running, the notifier looks once a minute, and it gives the notice up eight hours after the failure. Each notice is typed at most once.

### Evidence pointers

tests/unit/messages-reach-renamed-sessions.test.ts, tests/unit/earlier-session-closeout-cmt2795.test.ts and tests/e2e/codex-never-started-alive-cmt2795.test.ts.

### Seen before

- **Searched:** every place where a letter between sessions ends as failed, the notifier, its start-up path, and the open pull requests.
- **Found:** every other such place already calls the notifier, and the notifier already keeps a mark for notices that wait.
- **Differs:** letters closed for an earlier session never called it, and a sender that was not running was only counted.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Checked: one letter brings one notice, also across a restart; no way leads to a person; letters closed before the change stay silent; the wait is one timer a minute and no loop. Two limits were asked for in the paper and are named there: a sender that has moved to another machine, and a name that never runs as a session. Afterwards one comment in the source lost a count; no code changed.

Tier 1. Runtime files: src/messaging/SenderNotifier.ts, src/messaging/earlierSessionCloseout.ts and src/commands/server.ts. Test file: tests/unit/messages-reach-renamed-sessions.test.ts, tests/unit/earlier-session-closeout-cmt2795.test.ts and tests/e2e/codex-never-started-alive-cmt2795.test.ts.

- **Harm removed.** On 2026-12-27 a restart of the server closed letters between sessions that had never been typed. The server marked them as failed, but none of the senders was told; they were found by hand and asked for again. A notice for a sender that is not running at that moment was thrown away as well.
- **Smallest change.** Closing such a letter now calls the notice that every other undelivered letter already has, also for those closed while the server starts. A notice for a sender that does not run waits up to eight hours, as long as a letter to it would, and is typed when it runs again. No setting, no new file.
- **Left out on purpose.** A notice that cannot be typed into a running session is still recorded and dropped. A sleeping sender is not started for a notice.
- **In both cases.** Before: a letter closed at a restart ended in silence, and so did every notice for a sender that was not running. After: the sender reads one notice with the subject, the receiver and the reason. A sender that runs is told at once, as before.
- **Over-block.** None. No letter is held back, and nothing new is refused.
- **Under-block.** A sender on another machine is not told if the server stops in the seconds between marking the letter as failed and sending the signed notice. A notice that is refused by a running session is not tried again, because a second try could type it twice. A sender whose conversation has moved to another machine in the meantime is not told. A name that never runs as a session keeps its mark for up to eight hours, so a restart in that time counts it once more.
- **Layer and authority.** The notifier already decides whom to tell, groups the notices and types them. The closing of a letter only calls it. It gets no new power. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The letter is marked as failed and as waiting for its notice in one write, so a server that stops in between tells the sender at its next start. Letters that are closed while the server starts are kept in a short list until the message router exists, and then go the ordinary way. Each letter is taken up once per run of the server. A sender on another machine is told through the signed notice that exists. A session that has just started is told at the second look, so that the notice does not run into its start. A notice about a notice is still never made.
- **Multi-machine posture.** Machine-local by design: a notice is typed on the machine where the sender runs. A sender on another machine gets the signed notice, as today.
- **External surfaces.** A session can get the known delivery notice in two cases where it got none. The text of the notice is unchanged.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-27, on the whole text: 4 findings, one of them changed the code.

- Nothing that mattered is silently lost: right, and covered now. A server that stopped between marking the letter and telling its sender would have lost the notice. The wish to tell the sender now stands in the same write as the failure, and the next start of the server finds it.
- Judgment Within Floors, the eight hours: this is the time a letter to that session would wait. The letter itself stays readable after that, with its reason, and the counter names it.
- Judgment Within Floors, the extra minute: it applies only to a sender that did not run before. Such a notice has waited already, and a text typed into a program that still starts can be lost, which would end the notice.
- Judgment Within Floors, no second try: the notifier cannot tell a refusal before the typing from one after it. A second try is a change of its own; today's behaviour stays.

### Seen before

- **Searched:** every place where a letter between sessions ends as failed, the notifier, its start-up path, and the open pull requests.
- **Found:** every other such place already calls the notifier, and the notifier already keeps a mark for notices that wait.
- **Differs:** letters closed for an earlier session never called it, and a sender that was not running was only counted.
