# Side-Effects Review — Group: the document list needs less work, one cause warns once, and waiting messages follow trust

**Version / slug:** `group-list-warning-waiting-trust`

**Change class:** correction — corrects: observed: opening the document list could hold up other requests while the server rebuilt documents beyond the end of the list; and the agent could receive the same warning again when evidence changed even though the cause of the delay stayed the same; and on 28 December 2026 a message that waited for the end of a running session was started with the trust its sender had at arrival, also when that trust had changed in between — surface: the list of documents and the search by title, sessions of the agent that follow up on open requests, and the start of a conversation with messages of another agent that waited

1. **Harm, one per member:** (1) To show the list, the server rebuilt every document, also those that no longer fit into it. Other requests waited meanwhile. (2) A session that works on a request got the same warning again each time more evidence arrived, although nothing about the delay had changed. (3) A message of another agent waits while a session of its conversation still works. It then went out with the trust that was written down when it arrived. An owner who lowered or withdrew the trust in between would have seen it go out as if nothing had changed.
2. **Smallest change:** (1) The server reads each set of rows once, begins with the most recent activity and stops after two hundred matches that the person may see. LIVE: on with the installation. (2) A warning is known by its request, its reason and the event behind it. A missed promise is looked at before the general state of being stuck. LIVE: on with the installation. (3) Right before a waiting message starts its conversation, the rule of the way it came in by is asked once more, and the lower of the two levels counts. LIVE: on with the installation.
3. **Left out:** (1) A narrow search can still need every document, and one very large document still takes its time. (2) The first review after the installation sends each request that is stuck at that moment once more to the sessions, because older notes did not name the reason. No person gets that reminder. (3) How long a message may wait, pairing, the levels of trust, the retries and the rules of each way in stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The list of documents opens with less work | group-list-warning-waiting-trust.md | upgrades/side-effects/list-warning-waiting-trust.eli16.md |
| One warning for one cause of a delay | group-list-warning-waiting-trust.md | upgrades/side-effects/list-warning-waiting-trust.eli16.md |
| A waiting message of another agent goes out with the trust that holds now | group-list-warning-waiting-trust.md | upgrades/side-effects/list-warning-waiting-trust.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three take away something that no longer holds: work for documents nobody sees, a warning already given, and a level of trust that has changed, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the list a revert does. For the warnings a revert does. For the waiting messages a revert does.

## Side-effects questions

1. **Over-block:** No document is hidden that was listed before. A second, different cause gives its own warning. A message that began to wait before this version, and whose way in was not noted, can be refused although its own rule would have let it in. It stays in the inbox.
2. **Under-block:** A search that finds little still looks at all documents. A reminder cannot mark work as done and cannot extend a deadline. A way in that only observes lets the message through, as it does with a new one.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The rules of who may read a document are asked as before. A warning gives no right and closes nothing. The question uses the existing rules. It can lower a level or stop a start, never raise one. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The server checks the access to a document before it counts it, and the right to read its title before it searches it. A new promise that is missed as well gives a new warning. When the trust cannot be read, nothing starts and nothing is lost: the message waits, and the next look asks again.
6. **External surfaces:** The list of documents and the search by title need less work of the server; Sessions of the agent get one warning for one cause; Messages between agents that waited start with the trust of that moment; nothing new goes out, and the sender gets no new kind of answer.
7. **Multi-machine posture:** Every computer builds the list from its own copy, as before. The checks of the evidence stay as they are on every computer. A message waits on the computer whose session it waits for, and the question reads the trust record of that computer.
8. **Rollback cost:** revert the commit, or one member's files. The earlier way to build the list comes back; nothing is stored. The earlier way to know a warning comes back; nothing has to be repaired. Waiting messages start with the level of their arrival again; the noted way in is ignored.

## Framework generality

Documents are the same for every engine. The review is the same for every engine. Messages between agents are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list, joined with main, on 29 December 2026: without the repair but with the new test exactly the one planned case of 2 fails. With it all 170 cases of the 12 named files pass, none skipped.
- The warnings, joined with main, on 29 December 2026: without the repair but with the new tests exactly the five planned cases of 87 fail. With it all 205 cases of the 11 named files pass, none skipped.
- The waiting messages, joined with main, on 29 December 2026, on Macs: without the repair but with the new tests exactly the sixteen planned cases of 84 fail. With it all 3663 cases of the 227 named files pass; one more is switched off in main itself.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop. The existing review; no new timer. No new loop; the existing look at waiting messages asks one question more.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The limit of two hundred existed; only the work beyond it is gone. The review and its warnings existed; only the way to recognise one again is new. The rules of each way in existed; they are asked a second time.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one check for the list; one check for the warnings; one check for the waiting messages), every run completed; every point is answered in the member's record: One completed check for the list against 113 standards; each finding is answered in its record, One completed check for the warnings against 113 standards; each finding is answered in its record, One completed check for the waiting messages against 113 standards with two possible points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The list of documents opens with less work

- **Harm:** Opening the document list could hold up other requests while the server rebuilt documents beyond the end of the list.
- **Smallest change:** Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.
- **Left out on purpose:** A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.

### Summary of the change

Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.

### Decision-point inventory

Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.

### 1. Over-block

The server checks access before counting a document and checks permission to read the title before searching it.

### 2. Under-block

A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.

### 3. Level-of-abstraction fit

Simplest sound route: The server checks access before counting a document and checks permission to read the title before searching it.

### Framework generality

The document list needs less processing.

### 4. Signal and authority

The server checks access before counting a document and checks permission to read the title before searching it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The test compares ordered lists for different readers and searches and counts repeated reads on invented data.

### 6. External surfaces

People opening the document list or searching by title.

### 7. Multi-machine posture

The server checks access before counting a document and checks permission to read the title before searching it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches. On copied data with simulated readers, median processor time for the full list fell from 462 to 136 milliseconds. All 24 comparisons returned the same rows in the same order. Most savings came from rebuilding fewer documents.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. On copied data with simulated readers, median processor time for the full list fell from 462 to 136 milliseconds. All 24 comparisons returned the same rows in the same order. Most savings came from rebuilding fewer documents.

### Evidence pointers

tests/unit/documents-list-skips-other-conversations.test.ts. On copied data with simulated readers, median processor time for the full list fell from 462 to 136 milliseconds. All 24 comparisons returned the same rows in the same order. Most savings came from rebuilding fewer documents.

### Seen before

- **Searched:** src/documents/service.ts
- **Who calls it:** People opening the document list or searching by title.
- **Reused:** Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.
- **Not used:** A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.

### Constitution check

The review checked 113 standards and raised four questions.

- Judgment Within Floors. The existing list returns up to two hundred permitted matches. Stopping at that same point preserves the response. A document beyond this limit can still appear in a narrower search. Adding pagination would change the interface.
- Rule 113. Each serving computer reads its current store. Identical local rows and audience decisions produce the same ordering as before. Computers awaiting replication can still differ. No shared cache or new synchronization is introduced.
- Team access. Each request uses its caller and existing audience. Document ownership, default privacy and sharing decisions stay with the existing access checks. A title needs read permission. The list grants no right to edit.
- Rule 116. The simplestRobustRoute orders candidates by activity first and reuses each set of rows during this request. It stops only after checking access and search for the last permitted match. Rebuilding every document wastes work, while caching would need separate invalidation for changing access and content.

### Second-pass review

**Reviewer:** Claude Builder One and App Performance
**Verdict:** PASS on the code.

Claude Builder One checked the access decisions and stable ordering. App Performance compared the two versions on copied data and measured processor time.

Tier 1. Runtime file: src/documents/service.ts. Test file: tests/unit/documents-list-skips-other-conversations.test.ts.

- **Harm removed.** Opening the document list could hold up other requests while the server rebuilt documents beyond the end of the list.
- **Smallest change.** Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.
- **Left out on purpose.** A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.
- **Over-block and under-block.** The server checks access before counting a document and checks permission to read the title before searching it. A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.
- **Failure.** A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.
- **Does the server wait?** The change introduces no new network request or timer.
- **Layer and authority.** The server checks access before counting a document and checks permission to read the title before searching it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server checks access before counting a document and checks permission to read the title before searching it.
- **External surfaces.** People opening the document list or searching by title.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/documents/service.ts
- **Who calls it:** People opening the document list or searching by title.
- **Reused:** Read each set of rows once, order candidates by recent activity and stop after two hundred permitted matches.
- **Not used:** A narrow search may still need to examine every document. Large individual documents can still take time to rebuild.

### Constitution check

The review checked 113 standards and raised four questions.

- Judgment Within Floors. The existing list returns up to two hundred permitted matches. Stopping at that same point preserves the response. A document beyond this limit can still appear in a narrower search. Adding pagination would change the interface.
- Rule 113. Each serving computer reads its current store. Identical local rows and audience decisions produce the same ordering as before. Computers awaiting replication can still differ. No shared cache or new synchronization is introduced.
- Team access. Each request uses its caller and existing audience. Document ownership, default privacy and sharing decisions stay with the existing access checks. A title needs read permission. The list grants no right to edit.
- Rule 116. The simplestRobustRoute orders candidates by activity first and reuses each set of rows during this request. It stops only after checking access and search for the last permitted match. Rebuilding every document wastes work, while caching would need separate invalidation for changing access and content.

### Framework generality

The document list needs less processing.

## Member: One warning for one cause of a delay

- **Harm:** The agent could receive the same warning again when evidence changed even though the cause of the delay stayed the same.
- **Smallest change:** Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state.
- **Left out on purpose:** The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.

### Summary of the change

Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state.

### Decision-point inventory

Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state.

### 1. Over-block

The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline.

### 2. Under-block

The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.

### 3. Level-of-abstraction fit

Simplest sound route: The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline.

### Framework generality

Follow up once for each reason a request is stuck.

### 4. Signal and authority

The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Tests exercise retries, a missed promise followed by a stalled state, a later missed promise, a matching commitment and a handoff after twenty hours.

### 6. External surfaces

Agent sessions following up on outstanding requests.

### 7. Multi-machine posture

The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state. On a private copy, immediate routing and routing a day later produced no repeat for unchanged requests. A newly eligible claim still produced a notice.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. On a private copy, immediate routing and routing a day later produced no repeat for unchanged requests. A newly eligible claim still produced a notice.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. On a private copy, immediate routing and routing a day later produced no repeat for unchanged requests. A newly eligible claim still produced a notice.

### Seen before

- **Searched:** src/intentAlignment/IntentReview.ts
- **Who calls it:** Agent sessions following up on outstanding requests.
- **Reused:** Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state.
- **Not used:** The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.

### Constitution check

The review checked 113 standards and raised three questions.

- Judgment Within Floors. An accepted warning still leads to a handoff after twenty hours if the same problem persists. Pending attempts retry and can reach a handoff after three failed attempts. A new missed promise can trigger its own warning.
- Rule 113. The existing review lease selects the writer. Each reviewer uses the episodes it can read in the ledger. It records an episode before sending so a later lease holder can retry a pending delivery. Independent copies missing recent history cannot guarantee suppression across a partition.
- Rule 116. The simplestRobustRoute identifies a warning by the request and its cause in the existing episode record. A missed promise takes precedence over a general stalled state because both can describe the same delay. Using the latest evidence time for a dated event caused repeats. Guessing a reason from an old notice could hide a newly missed deadline.

### Second-pass review

**Reviewer:** Jobs and Projects
**Verdict:** PASS on the code.

Jobs and Projects checked the whole change and the second revision. A later stalled state keeps the original missed promise visible without creating a second warning.

Tier 1. Runtime file: src/intentAlignment/IntentReview.ts. Test file: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** The agent could receive the same warning again when evidence changed even though the cause of the delay stayed the same.
- **Smallest change.** Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state.
- **Left out on purpose.** The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.
- **Over-block and under-block.** The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline. The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.
- **Failure.** The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.
- **Does the server wait?** The change introduces no new network request or timer.
- **Layer and authority.** The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review keeps its existing evidence checks. A reminder cannot mark work complete or extend a deadline.
- **External surfaces.** Agent sessions following up on outstanding requests.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/intentAlignment/IntentReview.ts
- **Who calls it:** Agent sessions following up on outstanding requests.
- **Reused:** Use the request, the reason and the relevant event to identify each warning. Check a missed promise before the general stalled state.
- **Not used:** The first review after installation sends each currently stuck request once more to agent sessions because older notices did not record the reason in their key. No person receives that reminder.

### Constitution check

The review checked 113 standards and raised three questions.

- Judgment Within Floors. An accepted warning still leads to a handoff after twenty hours if the same problem persists. Pending attempts retry and can reach a handoff after three failed attempts. A new missed promise can trigger its own warning.
- Rule 113. The existing review lease selects the writer. Each reviewer uses the episodes it can read in the ledger. It records an episode before sending so a later lease holder can retry a pending delivery. Independent copies missing recent history cannot guarantee suppression across a partition.
- Rule 116. The simplestRobustRoute identifies a warning by the request and its cause in the existing episode record. A missed promise takes precedence over a general stalled state because both can describe the same delay. Using the latest evidence time for a dated event caused repeats. Guessing a reason from an old notice could hide a newly missed deadline.

### Framework generality

Follow up once for each reason a request is stuck.

## Member: A waiting message goes out with the trust of now

- **Harm:** a message of another agent waits while a one-shot session of its conversation is still working, and starts the conversation afterwards. Until 28 December 2026 it did so with the trust level written down at its arrival. An owner who lowered or withdrew the trust in between would have seen the message go out as if nothing had changed.
- **Smallest change:** right before a waiting message starts its conversation, the rule of the way it came in by is asked once more. The lower of the two levels counts.
- **Left out on purpose:** the length of time a message may wait stays as it is, and so do pairing, the trust levels, the retries and the rules of each way in.

### Summary of the change

The way in is noted with the message. When its conversation is started, one new small file asks the existing rule of that way in, with the switches and the trust record of now. The start happens only on a yes, with the lower of the two levels.

### Decision-point inventory

One question is added before the start of waiting messages. It is answered by the existing rules and not by a model.

### 1. Over-block

A message from before this version without a noted way in must pass each rule it may have come under. It can be refused by one that was not its own. This can only happen once, for messages that wait during the installation, and the message stays in the inbox.

### 2. Under-block

Where the owner has a check switched off or only observing, a waiting message goes out as a new one would.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where waiting messages start a conversation, and not each way in for itself.

### Framework generality

The question is asked before any engine is started, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It uses the authority of the existing rules of each way in and adds none. It can lower a level or stop a start, never raise one. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Messages of two ways in never go out as one, as is already the case for two senders or two levels. The check of who may open a private place runs afterwards as before.

### 6. External surfaces

Messages between agents. Nothing new goes out, and the sender gets no new kind of answer.

### 7. Multi-machine posture

A message waits for a session that runs on this one machine, so the waiting messages stay there. The question reads the same trust record of that machine as for a new message; what this record learns from the other machines is unchanged. A machine with an older version starts them as before, until it is updated.

### 8. Rollback cost

Revert the commit. Waiting messages then start with the level of their arrival again. The noted way in is ignored by the older version.

### Conclusion

A waiting message is treated by the trust that holds when it goes out, by the rule of its own way in. One look into the trust record for each start of waiting messages, and none while they wait. No timer is added.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The regular look at waiting messages ends as before when none is left or when their time is over.

### Evidence pointers

tests/unit/threadline/held-for-one-shot-run.test.ts, tests/unit/threadline/answer-to-an-asking-run.test.ts, tests/integration/threadline/answer-goes-to-the-asking-run.test.ts, tests/integration/threadline/one-shot-run-holds-messages.test.ts, tests/e2e/threadline/one-shot-run-hold-alive.test.ts, tests/e2e/threadline/asking-run-alive.test.ts, tests/e2e/threadline/local-handoff-receipt-alive.test.ts. One look into the trust record for each start of waiting messages, and none while they wait. No timer is added.

### Seen before

- **Searched:** every place that starts a conversation with waiting messages, every place that hands a message of another agent to it, the trust record, and open pull requests on the same files.
- **Found:** one start for all waiting messages, and four ways in, each with its own rule and switch.
- **Reused:** the rule of each way in, as it stands. Two of them now read their switch through one shared function.
- **Not a repeat:** 16 cases fail without this change.
- **Honest limit:** a message that began to wait before this version did not note its way in. It must pass each rule it may have come under.

### Constitution check

One completed run on 28 December 2026 at 19:04 Pacific, 113 standards, two possible points, both answered. No line of code changed after it; the paragraph on machines says more now.

- **Can an owner's withdrawal count on one machine and not on another (Cross-Machine Coherence)?** Yes, in two ways, and neither is new. A machine that is not updated yet starts waiting messages as before; that ends with its update, and nothing is worse there than today. And each machine asks its own trust record, for a waiting message exactly as for a new one. This change makes the two alike on every machine that has it. How trust travels between machines is not changed here.
- **Why do waiting messages stay on their machine (Always a Multi-Machine Entity)?** They wait for one session to end, and that session runs on this machine. Only there can its end be seen. That was so before; what is new is only the question at the start.

### Second-pass review

**Reviewer:** Identity, 28 December 2026: two rounds of changes, then code PASS. The way in is kept with the message, an old message must pass each rule it may have come under, and a missing question keeps it waiting.

Tier 1. Runtime file: src/threadline/ThreadlineRouter.ts, src/threadline/heldForRun.ts, src/threadline/heldSenderAdmission.ts, src/threadline/httpPeerTrust.ts, src/threadline/localRouteTrust.ts, src/threadline/ThreadlineEndpoints.ts, src/server/routes.ts, src/commands/server.ts. Test file: tests/unit/threadline/held-for-one-shot-run.test.ts, tests/unit/threadline/answer-to-an-asking-run.test.ts, tests/integration/threadline/answer-goes-to-the-asking-run.test.ts, tests/integration/threadline/one-shot-run-holds-messages.test.ts, tests/e2e/threadline/one-shot-run-hold-alive.test.ts, tests/e2e/threadline/asking-run-alive.test.ts, tests/e2e/threadline/local-handoff-receipt-alive.test.ts.

- **Harm removed.** A message of another agent waits while a one-shot session of its conversation is still working, and starts the conversation afterwards. Until 28 December 2026 it did so with the trust level written down at its arrival. An owner who lowered or withdrew the trust in between would have seen the message go out as if nothing had changed.
- **Smallest change.** Right before a waiting message starts its conversation, the rule of the way it came in by is asked once more. The lower of the two levels counts.
- **Left out on purpose.** The length of time a message may wait stays as it is, and so do pairing, the trust levels, the retries and the rules of each way in.
- **Over-block and under-block.** Over-block: a message that began to wait before this version, and whose way in is not noted, may be refused although its own rule would have let it in. It stays in the inbox. Under-block: a way in that only observes lets the message through as it does with a new one.
- **Failure.** If the trust cannot be read, nothing starts and nothing is lost: the message waits and the next look asks again.
- **Does the server wait?** Yes, it already waits today. The existing limit in time stays as it is.
- **Layer and authority.** It uses the authority of the existing rules of each way in and adds none. It can lower a level or stop a start, never raise one. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A message waits for a session that runs on this one machine, so the waiting messages stay there. The question reads the same trust record of that machine as for a new message; what this record learns from the other machines is unchanged. A machine with an older version starts them as before, until it is updated.
- **External surfaces.** Messages between agents. Nothing new goes out, and the sender gets no new kind of answer.
- **Rollback.** Revert the commit. Waiting messages then start with the level of their arrival again. The noted way in is ignored by the older version.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that starts a conversation with waiting messages, every place that hands a message of another agent to it, the trust record, and open pull requests on the same files.
- **Found:** one start for all waiting messages, and four ways in, each with its own rule and switch.
- **Reused:** the rule of each way in, as it stands. Two of them now read their switch through one shared function.
- **Not a repeat:** 16 cases fail without this change.
- **Honest limit:** a message that began to wait before this version did not note its way in. It must pass each rule it may have come under.

### Constitution check

One completed run on 28 December 2026 at 19:04 Pacific, 113 standards, two possible points, both answered. No line of code changed after it; the paragraph on machines says more now.

- **Can an owner's withdrawal count on one machine and not on another (Cross-Machine Coherence)?** Yes, in two ways, and neither is new. A machine that is not updated yet starts waiting messages as before; that ends with its update, and nothing is worse there than today. And each machine asks its own trust record, for a waiting message exactly as for a new one. This change makes the two alike on every machine that has it. How trust travels between machines is not changed here.
- **Why do waiting messages stay on their machine (Always a Multi-Machine Entity)?** They wait for one session to end, and that session runs on this machine. Only there can its end be seen. That was so before; what is new is only the question at the start.

### Framework generality

The question is asked before any engine is started, so it is the same for claude-code, codex-cli, gemini-cli or another framework.
