# Side-Effects Review — Group: an agent keeps the order of messages and the last progress comparison

**Version / slug:** `group-message-order-and-progress-comparison-are-kept`

**Change class:** correction — corrects: observed: With a message from the app in a conversation, five places took the message with the highest number for the latest one; each fails a test on the program as it was.; A refused reminder erased the comparison with the previous turn, and this led to repeated reports that progress could not be checked although the source was readable. — surface: what the agent remembers of a conversation and project progress assessment

1. **Harm, one per member:** (1) A message typed in the app gets a far higher number than any Telegram message. Once somebody had written in the app, later Telegram messages were left out of what the agent reads after a summary, and an app message the summary already covered came again. Shown by tests; no case of it in use is claimed. (2) The agent compares the state of a project with the state after its last reminder or restart. A reminder that was refused counted as such a start, so the comparison was lost, and the agent reported again and again that it could not check the progress.
2. **Smallest change:** (1) Two Telegram messages are compared by their number, exactly as before. As soon as one of the two comes from the app, their time decides, and at the same time the place in the record. LIVE: after the installation; then a conversation with messages from both places is looked at for the right order. (2) Refused attempts are skipped when the last restart or redirect for the comparison is chosen. All outcomes are resolved first, so a later loss still starts a new comparison. LIVE: after the installation; then two assessments in a row around a refused reminder are compared on a running project.
3. **Left out:** (1) App messages keep their high numbers, because other parts of the program rely on them. Double answers to one message have another cause and are not repaired by this. (2) A check made while a claim is still open can still lack a comparison, and so can the first check after the installation. A source that really cannot be read still prevents the assessment.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| App and Telegram messages count in the order they came | group-message-order-and-progress-comparison-are-kept.md | upgrades/side-effects/message-order-and-progress-comparison-are-kept.eli16.md |
| A refused reminder no longer erases the last progress comparison | group-message-order-and-progress-comparison-are-kept.md | upgrades/side-effects/message-order-and-progress-comparison-are-kept.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both repair which earlier record the agent takes for the latest one, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the order of messages no setting is added. For the progress comparison no setting is added.

## Side-effects questions

1. **Over-block:** None. A message of the person is never held back, and an order that is not known is never taken for an answer. None for the progress comparison. A permitted reminder is no longer held back only because an earlier one was refused.
2. **Under-block:** Two computers with different clocks can still order two messages wrongly when they were written within moments of each other. Without a readable time the number decides as before. Refusals that repeat across several episodes stay possible and are counted separately.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The order of messages gives no permission; whether a written choice counts is still checked against who wrote it and where. The progress comparison gives no permission; the owner of a project conversation still checks whether an action may run. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The repair that decides by time whether a message was answered uses the same idea and stays as it is. Progress can again be credited to the earlier started attempt, which can change when a reminder is due. The pause, the permission and the time checks stay.
6. **External surfaces:** None for the order of messages; None for the progress comparison.
7. **Multi-machine posture:** Each computer orders the messages in its own record with the times that stand there; nothing new is shared. Each computer folds the same journal records for the progress comparison; there is no new field.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the older program reads the new parts of a conversation and takes the highest number for the end, as it does today. No old record is changed. After a revert a refused reminder erases the comparison again. Nothing is stored anew and nothing has to be repaired.

## Framework generality

The order of messages is worked out in the record and is the same for every engine. The progress comparison is made in the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- With the new tests on the program as it was exactly nine cases fail, each on its assertion. With the change 201 test files with 19907 cases pass on Linux.
- With the new case on the program as it was exactly one case fails, the comparison after the first refusal. With the change 167 test files with 20133 cases pass, and ten replay cases were skipped there because they need a helper of the agent home.

## 6b. Operator-surface quality

No page changes for the order of messages. No page changes for the progress comparison.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The order of messages starts nothing and repeats nothing. The progress comparison reads outcomes and sends nothing itself; a declined request keeps its attempt number and waits for the next permitted time.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - App and Telegram messages count in the order they came: 2026-12-31 #5741 "The agent keeps in mind what it promises in any message"; 2026-12-28 #5555 "The lists of messages between agents come from the index".
  - A refused reminder no longer erases the last progress comparison: Earlier landed changes: none near. Words searched: erases, reminder, selecting, progress, comparison, redirect, assessed, lack.
- **Differs:** One earlier repair decided by time whether a message was answered; these five places still compared by number. The rule for the time between reminders told a refusal from a delivery already; the comparison did not.

## Constitution check

Checked for each change by 31 December 2026 (one check for the order of messages; one check for the progress comparison), every run completed; every point is answered in the member's record: One completed check for the order of messages with six remarks, all answered in the record, One completed check for the progress comparison with two questions, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: App and Telegram messages count in the order they came

### Three questions

1. **Harm removed, and how often:** a message typed in the app gets a far higher number than any Telegram message. Five places took "higher number" for "came later". Once somebody had written in the app, later Telegram messages were left out of what the agent reads after a summary, and an app message the summary already covered came again. Shown by tests on the program as it was; the paper claims no case of it in use.
2. **Smallest change:** two Telegram messages are compared by their number, exactly as before. As soon as one of the two comes from the app, their time decides, and at the same time the place in the record. One small function holds this rule.
3. **Left out on purpose:** app messages keep their high numbers, because other parts of the program rely on them; double answers to one message have another cause and are not repaired by this.

### What is known and what is inferred

- Between an app message and a Telegram message the time decides now. If two computers with different clocks wrote them down within moments of each other, the order can be wrong by that difference. Before, the order was wrong whenever the app message came first.
- If a time cannot be read, or the last message of a summary is no longer in the record, the number decides as before. In a conversation with app messages that can still be wrong. There is nothing else in the record to go by.
- Summaries written earlier keep their old order inside. The next new part of the conversation sets the right end.
- A very long part of a conversation keeps only its newest 2,000 message numbers, several parts together 4,000. If the start of the current phase is not among them, the number decides as before. That can choose the wrong parts to read in full; nothing is deleted by it.

### What changes

- **The rule** (`src/core/topicMessageOrder.ts`): which of two messages came first.
- **Messages since the summary** (`src/memory/TopicMemory.ts`): everything that came after the last message the summary covers.
- **Parts of a conversation** (`src/monitoring/contextLayers/chunkBuilder.ts`, `h3Builder.ts`, `layerCaptureWiring.ts`): the message numbers stay in the order of the conversation, the last one is the end, and the current phase begins at the part that holds its first message.
- **Was the last message answered?** (`src/core/ForwardedTopicContext.ts`): an answer has to come after every message of the person. At the same time the place in the history decides; an answer that stands before the message is no answer to it.
- **A project chosen in writing** (`src/core/WrittenProjectChoice.ts`): a choice typed in the app is accepted when it came after the question and before the answer. At the same time as one of them it is not accepted.

### 1. Over-block

None. A message of the person is never held back by this; an order that is not known is never taken for an answer.

### 2. Under-block

An order that depends on two clocks, as named under the known limits.

### 3. Level-of-abstraction fit

One function for the rule, used at the places that had their own comparison. The search in the message store states the same rule in its query, because it runs inside the database.

### 4. Signal vs authority compliance

No permission is touched. Whether a written choice counts is still checked against who wrote it and where.

### 4b. Judgment-point check

None is added. The order of two messages is a fact of the record, not a judgment. The two existing list limits stay at 2,000 and 4,000 numbers. They bound one stored record; no prompt reads the list. They now keep the newest numbers, so that the end is never cut off. Measure: a test with an app message followed by a Telegram message, through the real writer of the parts.

### 5. Interactions

The earlier repair that decides "was it answered?" by time uses the same idea: the time of a message, not its number. The setting that lets a computer step back from a conversation stays in practice mode.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Write in the app, go on in Telegram, and the agent keeps the thread.

### Self-action
none. The change starts nothing, repeats nothing and sends nothing; it only orders rows that are read anyway.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Verify the State, Not Its Symbol: the number of a message was the symbol, the order of arrival is the state. Required outcome: in a conversation with app and Telegram messages the later one counts as later. Failure prevented: messages that the agent does not read again, or reads twice, after a summary. Guard: one test for each place, with the app message first and with the Telegram message first, and one for the same second. When the time cannot be read, the old rule by number applies and the limit is named.

### 7. Multi-machine posture
machine-local BY DESIGN: Each computer orders the messages in its own record, with the times that stand there. Nothing new is shared. Two computers with the same rows and times come to the same order, except for an app message with the very same time as another message, where the place in the own record decides. Reason for working it out on each computer: the order follows from the messages themselves each time they are read. A shared order would be a second copy of the same fact that can fall out of step.

### Team posture
Who may see: the same people as before; no message is shown to anybody new. Who may act: nobody new. Default: on with the installation. Shared: nothing; each computer orders its own record.

### 8. Rollback cost
Revert the commit. No new field and no change of old records. New parts of a conversation store their message numbers in the order of the conversation instead of by size. The older program reads them and takes the highest number for the end, as it does today.

### Seen before

- **Searched:** the landed changes, orders and notes about message order, summaries and answered messages
- **Nearest record:** the landed change "A stuck message comes to an end", which decides by time whether a message was answered
- **Found:** its rule for the same time; it did not cover these five places
- **Differs:** the other places that compared by number use the order of arrival too

### Constitution check

One run was completed on 31 December 2026, 18:44, with 113 standards checked. Six remarks:

- **Judgment Within Floors:** kept. The two list limits are the existing ones and bound one stored record; they were not chosen here. What changed is which end is kept: the newest numbers instead of the smallest. The limit is now named with its effect under the known limits.
- **Never Silently Cut the Data a Decision Depends On:** taken into the paper. Before, the cut took the end of the list away; now it takes the beginning. What follows when the start of the phase is not in the list is written down.
- **Verify the State, Not Its Symbol (missing time or boundary):** kept and named. Without a readable time there is nothing else to go by, so the rule of today stays for that case.
- **Verify the State, Not Its Symbol (same time):** right, and taken. The paper said that at the same time no answer counts. In truth the place in the history decides. The paper now says so at every place.
- **Cross-Machine Coherence Under Degraded Conditions:** kept and named. Only an app message with the very same time as another message, or two clocks that differ, can lead to another order. Before, every app message did.
- **Always a Multi-Machine Entity:** taken. The reason for working out the order on each computer now stands in the paper.

No line of the program changed after the run.

### Second-pass review

**Reviewer:** Reader: Jobs and Projects, a session that did not write this change. First reading, 30 December 2026: no pass. The writer of the parts sorted the message numbers by size, so the end was still the app message, and the start of the current phase was still found by number. Both were repaired and each got a test. PASS on the code, 30 December 2026. Since then the change was moved to a newer main version; its own lines are the same, compared line by line.

## Member: A refused reminder no longer erases the last progress comparison

- **Harm:** A refused reminder erased the comparison with the previous turn. This led to repeated reports that progress could not be checked even though the source was readable.
- **Smallest change:** Skip rejected attempts when selecting the last restart or redirect for a progress comparison. Resolve all outcomes first so a later loss still starts a new comparison.
- **Left out on purpose:** A check made while a claim is still open can still lack a baseline. The first check after installation may still report that progress could not be assessed because the previous comparison used the old rule. A genuinely unreadable source can still prevent assessment.

### Summary of the change

Skip rejected attempts when selecting the last restart or redirect for a progress comparison. Resolve all outcomes first so a later loss still starts a new comparison.

### Decision-point inventory

The binding and earlier started attempt keep their identities. A loss following a rejection remains a distinct outcome.

### 1. Over-block

A check made while a claim is still open can still lack a baseline. The first check after installation may still report that progress could not be assessed because the previous comparison used the old rule. A genuinely unreadable source can still prevent assessment.

### 2. Under-block

The owner still checks whether the action may run. The stored refusal remains available for audit.

### 3. Level-of-abstraction fit

Simplest sound route: Skip rejected attempts when selecting the last restart or redirect for a progress comparison. Resolve all outcomes first so a later loss still starts a new comparison.

### Framework generality

All agent frameworks use the same server comparison.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A permitted reminder is no longer held back by an earlier refused one. Progress can again be credited to the earlier started attempt, which can affect when a reminder is due. The existing pause and time checks remain. The existing check for repeated inconclusive assessments still reports genuine gaps.

### 6. External surfaces

The existing assessment uses the previous reading. No controls change.

### 7. Multi-machine posture

Each machine folds the same journal records. There are no new fields, permissions or settings.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Your agent can still check project progress after it declines to send a reminder. A permitted reminder is no longer held back by an earlier refused one. You do not need to change anything. The regression case follows the same project through a refusal, a start, another refusal and a loss. The original version lost the previous comparison immediately after the first refusal. The repaired version passed the same test on the Mac.

### Class-Closure Declaration

`unbounded-self-action`: The comparison reads existing outcomes and creates no reminders itself. An eligible reminder still needs current evidence and permission. Within one episode a declined request keeps its attempt number and waits for the next permitted time, with a minimum delay. A new episode can make a fresh claim. Repeated refusals across episodes remain possible and will be measured separately.

### Evidence pointers

tests/unit/MomentumCaptureService.test.ts. The regression case follows the same project through a refusal, a start, another refusal and a loss. The original version lost the previous comparison immediately after the first refusal. The repaired version passed the same test on the Mac.

### Seen before

- **Searched:** Reminder spacing and restart outcomes.
- **Found:** The spacing rule already distinguishes delivery from refusal. The comparison still treated a refusal as an attempt.
- **Difference:** Skip rejected attempts when selecting the last restart or redirect for a progress comparison. Resolve all outcomes first so a later loss still starts a new comparison.

### Constitution check

The December 31 review checked 113 standards and raised two questions.

**Capacity safety.** A refusal can leave an earlier comparison usable when a reminder becomes due. The comparison reads records without submitting a claim. The reminder service still checks the pause, the current evidence and the allowed time. In the same episode a decline waits for the deadline with a minimum delay and reuses its attempt number. A new episode can try again. The change does not guarantee that repeated refusals across episodes stop. Check that separately after installation.

**Evidence for the repair.** The comparison after the first refusal was the only planned failure on the original implementation. The same test passed on the Mac with the repair, including the later start and loss. That verifies the comparison in the test. After installation, compare consecutive assessments around a refused reminder on a running project and count repeated attempts separately.

### Second-pass review

**Reviewer:** Claude Builder Three, December 31, 2026.
**Verdict:** PASS on the code on 38b83362 against 501c618b. The reader inspected the change without running the tests.

The filter applies after the journal resolves outcomes. A later loss therefore still changes the comparison. A refusal leaves the earlier started attempt available for credit. An aborted attempt remains in scope because the outcome can be uncertain.

The review identified a timing effect. A permitted reminder is no longer held back by an earlier refused one. The final permission, pause and timing checks remain. A check during an open claim can still lack a comparison, as can the first check after an upgrade. The test list now includes the seven indirect consumers the reader identified.

The move to 7f816cf3 preserves both edited files byte for byte before and after the repair. The reviewed fix corresponds to 895eb293.

Tier 1. Runtime file: src/core/ChiefOfStaffStore.ts. Test file: tests/unit/MomentumCaptureService.test.ts.

- **Harm removed.** A refused reminder erased the comparison with the previous turn. This led to repeated reports that progress could not be checked even though the source was readable.
- **Smallest change.** Skip rejected attempts when selecting the last restart or redirect for a progress comparison. Resolve all outcomes first so a later loss still starts a new comparison.
- **Left out on purpose.** A check made while a claim is still open can still lack a baseline. The first check after installation may still report that progress could not be assessed because the previous comparison used the old rule. A genuinely unreadable source can still prevent assessment.
- **Over-block and under-block.** A check made while a claim is still open can still lack a baseline. The first check after installation may still report that progress could not be assessed because the previous comparison used the old rule. A genuinely unreadable source can still prevent assessment.
- **Failure.** A check made while a claim is still open can still lack a baseline. The first check after installation may still report that progress could not be assessed because the previous comparison used the old rule. A genuinely unreadable source can still prevent assessment.
- **Does the server wait?** The existing 20-second and 30-minute minimum waits still apply where required.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine folds the same journal records. There are no new fields, permissions or settings.
- **External surfaces.** The existing assessment uses the previous reading. No controls change.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Compare consecutive turns around a refused reminder. Check whether new episodes still produce repeated claims before the allowed time.

### Seen before

- **Searched:** Reminder spacing and restart outcomes.
- **Found:** The spacing rule already distinguishes delivery from refusal. The comparison still treated a refusal as an attempt.
- **Difference:** Skip rejected attempts when selecting the last restart or redirect for a progress comparison. Resolve all outcomes first so a later loss still starts a new comparison.

### Constitution check

The December 31 review checked 113 standards and raised two questions.

**Capacity safety.** A refusal can leave an earlier comparison usable when a reminder becomes due. The comparison reads records without submitting a claim. The reminder service still checks the pause, the current evidence and the allowed time. In the same episode a decline waits for the deadline with a minimum delay and reuses its attempt number. A new episode can try again. The change does not guarantee that repeated refusals across episodes stop. Check that separately after installation.

**Evidence for the repair.** The comparison after the first refusal was the only planned failure on the original implementation. The same test passed on the Mac with the repair, including the later start and loss. That verifies the comparison in the test. After installation, compare consecutive assessments around a refused reminder on a running project and count repeated attempts separately.

### Framework generality

All agent frameworks use the same server comparison.
