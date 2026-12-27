# Side-Effects Review — Group: a yes to work the agent offered is kept as a request, and an unused receipt rule is gone

**Version / slug:** `group-answered-offers-are-kept`

**Change class:** correction — corrects: observed: on 27 December 2026 the installed question was asked again about twelve yeses to work the agent had offered, and none became a request; after #5431 the record of sent messages still held 45 lines that nothing calls — surface: a yes to work the agent offered stands in the record of requests, with the agent's own words beside it and the unused lines are gone, and how a reply is handled stays the same

1. **Harm, one per member:** (1) When a person says yes to work the agent offered, the record of requests keeps the yes as a mere answer, and nobody checks whether the work was done. On 27 December 2026 the installed question was asked again about twelve such yeses whose work is unfinished or not proven: none became a request. (2) The record of sent messages still held 45 lines that confirm a message by its conversation alone, without asking who answered. Nothing has called them since #5431 landed. Whoever used them again by mistake would let a reply from the wrong agent count as the receipt.
2. **Smallest change:** (1) The question to the judge gets one more possible answer, the go-ahead, and it is kept as an ordinary request. The yes stays word for word; beside it stands the exact piece of the agent's own message, marked as the agent's. Of the agent's last message the judge now sees the last 4,000 characters instead of the first 1,200, because the offer usually stands at the end. LIVE: on with the installation. (2) The method goes, with the four test cases that only tested it. Two cases that guard something else now use the way that is in use.
3. **Left out:** (1) No new list, store, setting, route or model call. It opens no permission: spending, sign-ins, messages to people and other people's things still need what they needed before. Old yeses are not judged again. (2) The separate local rule for installations without the check of identity stays. Nothing changes about retries, trust, pairing or how a receipt is counted today.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A yes that starts work stands in the record of requests, with the agent's own words it answers beside it | group-answered-offers-are-kept.md | upgrades/side-effects/answered-offers-are-kept.eli16.md |
| A method that nothing calls any more is gone from the record of sent messages | group-answered-offers-are-kept.md | upgrades/side-effects/answered-offers-are-kept.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a yes to an offer as a request that is checked, and one removes a method that nothing calls, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the kept yes a revert does. For the removed method a revert does.

## Side-effects questions

1. **Over-block:** A plain answer can now be kept as a request by mistake; the daily check then looks at a request that needs nothing. In the trial three of 48 were of that kind.
2. **Under-block:** Not every yes is caught: of twelve known ones three or four stayed answers in a run. A yes to an offer the record does not hold is still an answer.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A model decides by meaning whether a yes starts work, and the code checks that the quoted pieces really stand in the two messages; the record approves nothing and starts nothing. The removed method decided nothing any more. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The daily second look reads the messages that were kept as answers, as before.
6. **External surfaces:** The answer for one request has one more field, agentHadOffered, and the judge sees the last 4,000 characters of the agent's last message instead of the first 1,200, at the same provider as before.
7. **Multi-machine posture:** The machine that receives the message records it, and the record is shared as before. A machine with the older version reads such an entry as an ordinary new request; it only does not show the piece of the agent's message. The stored rows and the messages between machines stay as they are.
8. **Rollback cost:** revert the commit, or one member's files. Requests made by then stay as ordinary requests. No stored data changes with the removed method.

## Framework generality

The record of requests is the same for claude-code, codex-cli, gemini-cli and any other framework; it does not look at which one runs. Messages between agents are kept by the server in the same way for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The kept yes: joined with main, 1846 unit cases in 112 files, 17 integration cases and 11 end-to-end cases pass; 3 did not run, they need a speech program that is not installed on that machine. Without the change exactly the planned cases fail. With the same model the server uses, eight, nine and eight of the twelve known yeses became requests in three runs; before the change none did.
- The removed method: joined with main, all 132 cases of the 6 named files pass, 127 unit and 5 integration. No failing run by plan: nothing calls the method, so no test can fail before it goes. A new case shows two waiting messages that stay open when another agent answers in the same conversation without naming one.

## 6b. Operator-surface quality

No page changes with the kept yes. No page changes with the removed method.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. For the kept yes the same question is asked once per message, as before. The removed method started nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The question and the record exist; they had no place for a yes that starts work. The change that made the method unused left it in place.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the kept yes; one run for the removed method), every run completed; every point is answered in the member's record: three points for the kept yes, all answered in the record, one possible point for the removed method, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A yes to the agent's offer is kept as a request

- **Harm:** When a person says yes to work the agent offered, the record of requests keeps the yes as a mere answer, and nobody checks whether the work was done. On 27 December 2026 the installed question was asked again about twelve such yeses whose work is unfinished or not proven: none became a request.
- **Smallest change:** The question to the judge gets one more possible answer, the go-ahead, and it is kept as an ordinary request. The yes stays word for word; beside it stands the exact piece of the agent's own message, marked as the agent's. Of the agent's last message the judge now sees the last 4,000 characters instead of the first 1,200, because the offer usually stands at the end.
- **Left out on purpose:** No new list, store, setting, route or model call. It opens no permission: spending, sign-ins, messages to people and other people's things still need what they needed before. Old yeses are not judged again.

### Summary of the change

intakePrompt offers the answer "go-ahead"; checkIntake keeps it as a new-request with `proposed`, the pieces of the agent's message that really stand there. contextFor shows the last 4,000 characters of the agent's last message. wordsWithOurs puts the piece, marked as the agent's, behind the person's words wherever a request is summed up. The route for one request names it agentHadOffered.

### Decision-point inventory

One. Does this yes start work for the agent? The judge that already reads every message decides it.

### 1. Over-block

Nothing is refused that was allowed before. A plain answer can now be kept as a request by mistake; then the daily check looks at a request that needs nothing. The trial below counts how often.

### 2. Under-block

Not every yes is caught: of twelve known ones three or four stayed answers in a run. A yes to an offer the record does not hold is still an answer. The agent's messages are recorded only while the conversation has an open or unread request. A yes given by a button is not a message and is not touched.

### 3. Level-of-abstraction fit

Simplest sound route: the question that already sorts each message gets the answer it lacked. A second pass over all answers would ask a model twice for the same message.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

A model decides by meaning whether a yes starts work. The code only checks that the quoted pieces really stand in the two messages. The record approves nothing and starts nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No fixed list of yes-words is used. The model reads the message and the conversation before it.

The installed question and the new one were asked about real messages, with the same model the server uses. The words stay out of this record.

- **Ninety-eight messages that the record holds as a mere answer:** with the new question 48 became a request and 25 more were tied to a request that already stood there. The rest are codes, sign-ins, addresses and steps of the person.
- **Twelve yeses whose work is unfinished or not proven:** none became a request with the installed question; with the new one eight, nine and eight in three runs.
- **Too much:** three of the 48 only say that the person is ready for a step or wants a code again.
- **Forty-five ordinary messages:** the installed question found a wish in 33 and 31 of them in two runs, the new one in 31, 36 and 33 in three. The new answer takes nothing away from them.
- **The second look:** once a day the server asks its stronger model again about every message kept as an answer. Of the 25 that were left it moved nine more to requests; one of those only says that a step is done.
- **The quoted piece:** 49 of 54 pieces stood word for word in the agent's message. The other five are left out by the code.

### 5. Interactions

If the judge gives no usable answer, the message stays unread and is asked again, as before. A piece that does not stand in the agent's message is left out; the request stays and says that the offer is in the conversation. The daily check looks at such a request like at any other, and joins it with an older request for the same work.

### 6. External surfaces

The answer for one request has one more field, agentHadOffered. The judge sees the last 4,000 characters of the agent's last message instead of the first 1,200, and it goes to the same provider as before.

### 6b. Operator-surface quality

No page or form is touched. The owner's daily summary links to the message, as for every request, and copies no words.

### 7. Multi-machine posture

The machine that receives the message records it, and the record is shared as before. A machine with the older version reads such an entry as an ordinary new request; it only does not show the piece of our message.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

Most yeses that start work now reach the record; before, none of the twelve known ones did. Not every one is caught, see the trial. Two tests in the existing file: a yes to an offer at the end of a long message becomes a request that shows the offer as the agent's words; and a yes that leaves open which of two offers it means names both, while a piece that does not stand in the agent's message is left out.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added. The same question is asked as often as before.

### Evidence pointers

tests/unit/intent-alignment-intake.test.ts. Two tests in the existing file: a yes to an offer at the end of a long message becomes a request that shows the offer as the agent's words; and a yes that leaves open which of two offers it means names both, while a piece that does not stand in the agent's message is left out.

### Seen before

- **Searched:** the record of requests, its two questions, and the changes in work on the same files.
- **Found:** an earlier order about a written yes concerns the approval of a project page. It decides a card; this one only records.
- **Changed:** the existing question and the existing record. Nothing stands beside them.

### Constitution check

One completed run, three points.

- **Verify the state, not its symbol (the conclusion said more than the trial shows):** right, corrected. The record now says that most such yeses are caught, and how many are not.
- **Never silently cut the data (4,000 characters):** the text said "whole" and now names the limit. It is more than three times what the judge saw before, and it keeps the end, where the offer stands. A Telegram message is hardly longer than that.
- **Close the loop (old yeses are not judged again):** the known old ones already stand on the list of unfinished requests that the project alignment work keeps and closes one by one. Judging them again here would put the same work on two lists.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** One reading by a non-author on 27 December 2026, all five source files and their readers.

- The pieces are compared with exactly the lines the judge saw. One that is not there is left out, the request stays.
- Only the agent's newest message gets 4,000 characters; the other lines keep their budget and the limit of twelve.
- No place was found where the agent's words can be taken for the person's. They have a field of their own, stand behind the person's words with "the agent had offered", and go with the message when it is deleted.
- No permission is opened.

A note that holds nothing: the review withholds a judge's reason when it repeats four words in a row of the request. The agent's piece now counts as well, so more reasons on such requests will read as withheld. That is the safe side.

Jobs and Projects looks at the first real yes after the installation.

Tier 1. Runtime files: src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentIntake.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/types.ts, src/server/intentAlignmentRoutes.ts. Test file: tests/unit/intent-alignment-intake.test.ts. The description docs/specs/user-intent-alignment.md names the kinds that are stored, and those stay the same.

- **Harm removed.** When a person says yes to work the agent offered, the record of requests keeps the yes as a mere answer, and nobody checks whether the work was done. On 27 December 2026 the installed question was asked again about twelve such yeses whose work is unfinished or not proven: none became a request.
- **Smallest change.** The question to the judge gets one more possible answer, the go-ahead, and it is kept as an ordinary request. The yes stays word for word; beside it stands the exact piece of the agent's own message, marked as the agent's. Of the agent's last message the judge now sees the last 4,000 characters instead of the first 1,200, because the offer usually stands at the end.
- **Left out on purpose.** No new list, store, setting, route or model call. It opens no permission: spending, sign-ins, messages to people and other people's things still need what they needed before. Old yeses are not judged again.
- **Over-block.** Nothing is refused that was allowed before. A plain answer can now be kept as a request by mistake; then the daily check looks at a request that needs nothing. The trial below counts how often.
- **Under-block.** Not every yes is caught: of twelve known ones three or four stayed answers in a run. A yes to an offer the record does not hold is still an answer. The agent's messages are recorded only while the conversation has an open or unread request. A yes given by a button is not a message and is not touched.
- **Failure.** If the judge gives no usable answer, the message stays unread and is asked again, as before. A piece that does not stand in the agent's message is left out; the request stays and says that the offer is in the conversation.
- **Does the server wait?** No. The same question is asked once per message, away from the delivery.
- **Layer and authority.** A model decides by meaning whether a yes starts work. The code only checks that the quoted pieces really stand in the two messages. The record approves nothing and starts nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the message records it, and the record is shared as before. A machine with the older version reads such an entry as an ordinary new request; it only does not show the piece of our message.
- **External surfaces.** The answer for one request has one more field, agentHadOffered. The judge sees the last 4,000 characters of the agent's last message instead of the first 1,200, and it goes to the same provider as before.
- **Rollback.** Revert the commit. Requests made by then stay as ordinary requests.

### Trial on real messages

The installed question and the new one were asked about real messages, with the same model the server uses. The words stay out of this record.

- **Ninety-eight messages that the record holds as a mere answer:** with the new question 48 became a request and 25 more were tied to a request that already stood there. The rest are codes, sign-ins, addresses and steps of the person.
- **Twelve yeses whose work is unfinished or not proven:** none became a request with the installed question; with the new one eight, nine and eight in three runs.
- **Too much:** three of the 48 only say that the person is ready for a step or wants a code again.
- **Forty-five ordinary messages:** the installed question found a wish in 33 and 31 of them in two runs, the new one in 31, 36 and 33 in three. The new answer takes nothing away from them.
- **The second look:** once a day the server asks its stronger model again about every message kept as an answer. Of the 25 that were left it moved nine more to requests; one of those only says that a step is done.
- **The quoted piece:** 49 of 54 pieces stood word for word in the agent's message. The other five are left out by the code.

### Seen before

- **Searched:** the record of requests, its two questions, and the changes in work on the same files.
- **Found:** an earlier order about a written yes concerns the approval of a project page. It decides a card; this one only records.
- **Changed:** the existing question and the existing record. Nothing stands beside them.

### Constitution check

One completed run, three points.

- **Verify the state, not its symbol (the conclusion said more than the trial shows):** right, corrected. The record now says that most such yeses are caught, and how many are not.
- **Never silently cut the data (4,000 characters):** the text said "whole" and now names the limit. It is more than three times what the judge saw before, and it keeps the end, where the offer stands. A Telegram message is hardly longer than that.
- **Close the loop (old yeses are not judged again):** the known old ones already stand on the list of unfinished requests that the project alignment work keeps and closes one by one. Judging them again here would put the same work on two lists.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

## Member: An unused way of confirming a message is removed

- **Harm:** the record of sent messages still held 45 lines that confirm a message by its conversation alone, without asking who answered. Nothing has called them since #5431 landed. Whoever used them again by mistake would let a reply from the wrong agent count as the receipt.
- **Smallest change:** the method goes, with the four test cases that only tested it. Two cases that guard something else now use the way that is in use.
- **Left out on purpose:** the separate local rule for installations without the check of identity stays. Nothing changes about retries, trust, pairing or how a receipt is counted today. Older design texts still name the method; they describe what was built then.

### Summary of the change

The method recordAckByThread of the record of sent messages is removed with its own test cases.

### Decision-point inventory

None. A decision that nothing asked for any more is taken out.

### 1. Over-block

None.

### 2. Under-block

The way in use asks who answered. One exception stays as it was: where the check of identity is switched off, a local reply still counts by its conversation. That is a separate method and not part of this change.

### 3. Level-of-abstraction fit

Simplest sound route: the class that held the unused method.

### Framework generality

Messages between agents are kept by the server. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other ways to confirm a message (by its number, by the exact reply, and by an unrecorded reply from the right agent) stay as they are.

### 6. External surfaces

None. The method was internal.

### 7. Multi-machine posture

No difference. The stored rows and the messages between machines stay as they are.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

45 lines without a caller are gone, and the case they would have got wrong has a test. A search of the whole program found no caller of the method.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing grows. One test case read the source files for calls of the removed method; it goes too, because the type check now refuses such a call.

### Evidence pointers

tests/unit/A2ADeliveryTracker.test.ts, tests/unit/a2a-honest-delivery.test.ts, tests/unit/a2a-required-ack.test.ts, tests/unit/exact-reply-unrecorded.test.ts, tests/integration/a2a-delivery-wiring.test.ts, tests/integration/threadline/inbound-ack-wiring.test.ts. A search of the whole program found no caller of the method.

### Seen before

- **Searched:** the program, the scripts, the page files, the packages and all tests for the name of the method.
- **Found:** outside of tests only the method itself; seven older mentions stand in design texts.
- **Not a repeat:** the change that made the method unused left it in place.
- **Honest limit:** no harm from it was seen. It is removed because it is dead and would be wrong to use.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **Does a reply still count by its conversation alone where the check of identity is switched off?** Yes, as before this change, and only there. The program says so at that place: it is a rule for local messages without the check, it applies never after a failed check, and it is never proof of who answered. A reply that names its message confirms only that message there too. This change neither adds nor widens that rule; it removes another method that nothing calls

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The removed method has no caller. Only its own test cases go with it.
2. Two cases that guard something else are kept and use the way that is in use today.

Tier 1. Runtime file: src/threadline/A2ADeliveryTracker.ts. Test file: tests/unit/A2ADeliveryTracker.test.ts, tests/unit/a2a-honest-delivery.test.ts, tests/unit/a2a-required-ack.test.ts, tests/unit/exact-reply-unrecorded.test.ts, tests/integration/a2a-delivery-wiring.test.ts, tests/integration/threadline/inbound-ack-wiring.test.ts.

- **Harm removed.** The record of sent messages still held 45 lines that confirm a message by its conversation alone, without asking who answered. Nothing has called them since #5431 landed. Whoever used them again by mistake would let a reply from the wrong agent count as the receipt.
- **Smallest change.** The method goes, with the four test cases that only tested it. Two cases that guard something else now use the way that is in use.
- **Left out on purpose.** The separate local rule for installations without the check of identity stays. Nothing changes about retries, trust, pairing or how a receipt is counted today. Older design texts still name the method; they describe what was built then.
- **Over-block and under-block.** Over-block and under-block: none, the way in use is untouched.
- **Failure.** A caller that was overlooked would fail in the type check of the whole program, which is green.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No difference. The stored rows and the messages between machines stay as they are.
- **External surfaces.** None. The method was internal.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation; nothing in use changes.

### Seen before

- **Searched:** the program, the scripts, the page files, the packages and all tests for the name of the method.
- **Found:** outside of tests only the method itself; seven older mentions stand in design texts.
- **Not a repeat:** the change that made the method unused left it in place.
- **Honest limit:** no harm from it was seen. It is removed because it is dead and would be wrong to use.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **Does a reply still count by its conversation alone where the check of identity is switched off?** Yes, as before this change, and only there. The program says so at that place: it is a rule for local messages without the check, it applies never after a failed check, and it is never proof of who answered. A reply that names its message confirms only that message there too. This change neither adds nor widens that rule; it removes another method that nothing calls

### Framework generality

Messages between agents are kept by the server. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.
