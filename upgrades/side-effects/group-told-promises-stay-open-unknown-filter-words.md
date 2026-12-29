# Side-Effects Review — Group: promises a person was told of stay open, and unknown filter words are refused

**Version / slug:** `group-told-promises-stay-open-unknown-filter-words`

**Change class:** correction — corrects: observed: in a trial on 28 December 2026 the sentence that was to tell a person that a promise is given up was unclear or untrue each time, and on the same day the list of promises answered an unknown filter word with every promise, closed ones too — surface: the regular review of the own promises of the agent and the filter of the lists of promises and orders

1. **Harm, one per member:** (1) A person is told that something comes, and later the agent gives it up by itself and says so in one sentence that a program wrote. In a trial none of these sentences was fit to be sent. (2) An agent asked its server for the open promises with a word the server does not know, and got every promise, closed ones too. The answer looked like the filtered one, so a wrong count followed. This happened once in our own work.
2. **Smallest change:** (1) The way to give up such a promise is taken out, together with its sentence, its place in the daily note and its practice mode. LIVE: on with the installation. (2) The words that exist are taken from the one list of statuses the program has, and any other word is refused with that list. LIVE: on with the installation.
3. **Left out:** (1) Promises nobody knew of, duplicates, finished promises with proof, and the later word of the owner, which still ends any promise. (2) Both lists without a filter, the word for active promises and what it counts, and the filter for priority.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A promise your agent told you about stays on its list until it is done or you say you no longer need it | group-told-promises-stay-open-unknown-filter-words.md | upgrades/side-effects/told-promises-stay-open-unknown-filter-words.eli16.md |
| The lists of promises and orders refuse an unknown filter word instead of silently returning everything | group-told-promises-stay-open-unknown-filter-words.md | upgrades/side-effects/told-promises-stay-open-unknown-filter-words.eli16.md |

Both members change three files at different places: `src/monitoring/CommitmentTracker.ts`, `src/server/orderRoutes.ts` and `src/server/routes.ts`. They join without a conflict, and the joined run holds the own tests of both. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a promise that a person was told of on the list, and one refuses a filter word the lists do not know, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the review a revert does. For the filter a revert does.

## Side-effects questions

1. **Over-block:** A promise a person was told of stays open with a new day also when it has become pointless, until the owner says a word. An empty word and one with a capital letter are refused too; each of them gave a wrong answer before.
2. **Under-block:** Whether a person was told is read by the review, as before, and a miss is still possible. An older version on another machine still ignores an unknown word when it is asked directly.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** One way to close a promise is gone. No record is changed by these addresses. See docs/signal-vs-authority.md.
5. **Interactions:** Both belong to the promises of the agent: one decides what stays on the list, one how the list is asked. The new mark travels with the record; an older machine keeps its old rule for its own promises until it is updated. Every caller in the program sends a word that is known.
6. **External surfaces:** The daily digest of the follow-through no longer has the field for the sentence; The two addresses for the lists of promises and orders refuse unknown words and name the ones that exist.
7. **Multi-machine posture:** Each machine reviews its own promises. The list over all machines uses the same words and the same refusal.
8. **Rollback cost:** revert the commit, or one member's files. The review may give up such promises again; the mark on a record is then ignored. An unknown word sends the whole list again.

## Framework generality

The review runs in the server, for every engine. The server answers every engine the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The review of promises, on 28 December 2026: exactly the four planned cases fail without the change, and all pass with it.
- The filter word, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The review runs as often as before and closes less. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The part was built this month as practice and never sent anything. The filter for priority on the same address already refused unknown words.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the review of promises; one run for the filter word), every run completed; every point is answered in the member's record: One completed run for the review of promises on 28 December 2026 with six possible points, all are answered in its record, One completed run for the filter word on 28 December 2026 with one possible point, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A promise somebody was told about is never given up by the review

- **Harm:** A person is told that something comes. Later the agent gives it up by itself and says so in one sentence that a program wrote. In a trial none of these sentences was fit to be sent. A person would have read that something does not come although it was done, or would not have understood what was meant.
- **Smallest change:** the way to give up such a promise is taken out, together with its sentence, its place in the daily note and its practice mode. This is the simplest way that holds: a trial on open promises showed that the part had no work. Better wording would have kept a part that nobody needs.
- **Left out on purpose:** promises a person asked for, promises nobody knew of, duplicates, finished promises with proof, the limits per run, and the owner’s own later word, which still ends any promise.

### Summary of the change

PromiseReview.ts: "told" is always refused and marks the record; the sentence, its length limit and its practice setting are gone; orderRoutes.ts: the block for the next note is gone; promise-review.md: the rule for "told" and for a day that was named to a person.

### Decision-point inventory

The review, a model, judges whether a person was told and whether work can be done sooner. The server decides by fixed rules what may be closed.

### 1. Over-block

If the review wrongly believes that a person was told, that run is refused. A lasting mark needs a message of the agent that really stands in the conversation, so without one a later run decides afresh. A marked promise can still be finished with proof, get a new day, or end on the owner’s word.

### 2. Under-block

If the review does not find the message that told a person, it may still give the promise up as one that nobody knew of, after naming what it searched for.

### 3. Level-of-abstraction fit

Simplest sound route: the server, because the review must not be able to talk itself past the rule.

### Framework generality

No framework difference. The rules are checked by the server; the review runs as a job on claude-code, codex-cli, gemini-cli or any other framework.

### 4. Signal and authority

Less than before: one way to close a promise is gone. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The review job is a model. Its rule text loses one way to close and gains one question before a day is moved. It can do less than before, not more.

### 5. Interactions

A day this week with high priority puts the promise at the top of what a new session of that conversation sees. That list exists already.

### 6. External surfaces

The answer GET /follow-through/digest no longer has the field "note". Nothing but the start text of a session read it.

### 7. Multi-machine posture

Each machine reviews its own promises. The new mark travels with the record. A machine with an older version may still send a record with the old sentence. The sentence is dropped when it is received and never sent on. Such an older machine could still give up its own promises in the old way until it is updated; practice mode is its default, in which it writes the sentence down and sends nothing.

### 8. Rollback cost

Revert the commit. The mark on a record is then ignored.

### Conclusion

The agent can no longer drop by itself what it told a person, and the unused sentence is gone. The log of the review already names each refusal, so the new one can be counted there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Such a promise ends when it is done with proof or when the owner says so. Until then it comes back on its day.

### Evidence pointers

tests/unit/PromiseReview-giving-up.test.ts, tests/integration/promise-review-giving-up-routes.test.ts, tests/e2e/promise-review-lifecycle.test.ts, tests/unit/promise-priority-surfaces.test.ts. The log of the review already names each refusal, so the new one can be counted there.

### Seen before

- **Searched:** every place that writes, stores, sends or reads the sentence, and the work that brought it in.
- **Found:** it was built this month as a practice part and never sent to anybody.
- **Also found:** when only the wording of a refusal showed that a person had been told, a second refusal wiped it out and the next run could give the promise up. The record now has a mark of its own that stays. It is set only when the named message is the agent’s own and really stands in that conversation, so a wrong word of the review leaves no mark.
- **Honest limit:** whether a person was told is read by the review, as before. Not finding a message is no proof that nobody knew. The review must name what it searched, and a miss is still possible.

### Constitution check

One completed run on the final record on 28 December 2026 at 15:17 Pacific, 113 standards, six possible points. An earlier run asked how a wrong mark could ever go away; since then the mark needs a message of the agent that really stands in the conversation.

- **No model may give up a promise that a person was told of (Boundaries Come From Governance):** the boundary is not of the program's own making. It is the owner's rule for his agents: do what was promised first, move it last, and only his own word ends it. Another session that keeps the owner's words checked the rule text against them. The case of a promise whose subject no longer exists is looked at after the installation, with a count, and decided then.
- **A search that finds no message is no proof that nobody was told (Verify the State):** true, and the record says so. It is not new. The review must name what it searched, and the server refuses without that. This change makes the case rarer, because a message once found is remembered.
- **An older machine can still follow the old rule (Cross-Machine Coherence):** each machine reviews only its own promises, so no two machines decide on the same one. Until it is updated, an older machine keeps its old rule for its own promises. In its default setting it writes such a sentence down and does not end the promise with a message to anybody.
- **The owner's rule is named without its source (Attributed Statements Trace to Their Source):** the source exists and is known. The logged messages were opened and compared by another session, and their numbers stand in the private record of this change. A public paper does not carry words or message numbers of a person.
- **A mark set for the wrong message (Judgment Within Floors):** the promise then stays open, which is the harmless side. It can still be done, get a new day, or end on the owner's word. A way for the review to take its own mark back would open the door again that this change closes.
- **What happens with promises whose subject is gone (No Deferrals):** nothing is left to chance. The look has a day and an owner, the session that packed this change, and counts them. Until then such a promise stays open and visible.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again. Project Alignment, another session, read the rule text.

**Verdict:** PASS

1. No way is left on which the review gives up a promise that a person was told of. The refusal also holds after a second refusal in between and after a new day.
2. The mark on the record appears only with a message of the agent that stands in that conversation. Without it the answer is a refusal and nothing is remembered.
3. The regular clean-up of old records closes only orders, so it cannot end such a promise either.
4. A record of an older machine that still carries the sentence is received and sent on without it, and nothing fails. A record without the sentence stays the same object.
5. A sentence in the guide for every agent still named the removed block. It was found in this reading and taken out.
6. The rule text says it plainly: do the work first, move the day last, and only the person's own word ends the promise.
7. To be looked at after the installation: whether there are promises whose subject no longer exists, which then get a new day again and again.

Tier 1. Runtime file: src/monitoring/PromiseReview.ts, src/monitoring/CommitmentTracker.ts, src/server/orderRoutes.ts, src/server/routes.ts, src/core/CommitmentsSync.ts, src/core/types.ts, src/config/ConfigDefaults.ts, src/scaffold/templates/jobs/instar/promise-review.md, src/data/awareness/commitment-reopen-own-close.md. Test file: tests/unit/PromiseReview-giving-up.test.ts, tests/integration/promise-review-giving-up-routes.test.ts, tests/e2e/promise-review-lifecycle.test.ts, tests/unit/promise-priority-surfaces.test.ts.

- **Harm removed.** A person is told that something comes. Later the agent gives it up by itself and says so in one sentence that a program wrote. In a trial none of these sentences was fit to be sent. A person would have read that something does not come although it was done, or would not have understood what was meant.
- **Smallest change.** The way to give up such a promise is taken out, together with its sentence, its place in the daily note and its practice mode. This is the simplest way that holds: a trial on open promises showed that the part had no work. Better wording would have kept a part that nobody needs.
- **Left out on purpose.** Promises a person asked for, promises nobody knew of, duplicates, finished promises with proof, the limits per run, and the owner’s own later word, which still ends any promise.
- **Over-block and under-block.** A promise that a person was told of is not given up any more, also when it has become pointless. It then stays open with a new day until the owner says a word.
- **Failure.** If the messages of a conversation cannot be read, nothing is given up on the word of a message, as before.
- **Does the server wait?** Nobody waits. A person is not asked anything.
- **Layer and authority.** Less than before: one way to close a promise is gone. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reviews its own promises. The new mark travels with the record. A machine with an older version may still send a record with the old sentence. The sentence is dropped when it is received and never sent on. Such an older machine could still give up its own promises in the old way until it is updated; practice mode is its default, in which it writes the sentence down and sends nothing.
- **External surfaces.** The answer GET /follow-through/digest no longer has the field "note". Nothing but the start text of a session read it.
- **Rollback.** Revert the commit. The mark on a record is then ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes, stores, sends or reads the sentence, and the work that brought it in.
- **Found:** it was built this month as a practice part and never sent to anybody.
- **Also found:** when only the wording of a refusal showed that a person had been told, a second refusal wiped it out and the next run could give the promise up. The record now has a mark of its own that stays. It is set only when the named message is the agent’s own and really stands in that conversation, so a wrong word of the review leaves no mark.
- **Honest limit:** whether a person was told is read by the review, as before. Not finding a message is no proof that nobody knew. The review must name what it searched, and a miss is still possible.

### Constitution check

One completed run on the final record on 28 December 2026 at 15:17 Pacific, 113 standards, six possible points. An earlier run asked how a wrong mark could ever go away; since then the mark needs a message of the agent that really stands in the conversation.

- **No model may give up a promise that a person was told of (Boundaries Come From Governance):** the boundary is not of the program's own making. It is the owner's rule for his agents: do what was promised first, move it last, and only his own word ends it. Another session that keeps the owner's words checked the rule text against them. The case of a promise whose subject no longer exists is looked at after the installation, with a count, and decided then.
- **A search that finds no message is no proof that nobody was told (Verify the State):** true, and the record says so. It is not new. The review must name what it searched, and the server refuses without that. This change makes the case rarer, because a message once found is remembered.
- **An older machine can still follow the old rule (Cross-Machine Coherence):** each machine reviews only its own promises, so no two machines decide on the same one. Until it is updated, an older machine keeps its old rule for its own promises. In its default setting it writes such a sentence down and does not end the promise with a message to anybody.
- **The owner's rule is named without its source (Attributed Statements Trace to Their Source):** the source exists and is known. The logged messages were opened and compared by another session, and their numbers stand in the private record of this change. A public paper does not carry words or message numbers of a person.
- **A mark set for the wrong message (Judgment Within Floors):** the promise then stays open, which is the harmless side. It can still be done, get a new day, or end on the owner's word. A way for the review to take its own mark back would open the door again that this change closes.
- **What happens with promises whose subject is gone (No Deferrals):** nothing is left to chance. The look has a day and an owner, the session that packed this change, and counts them. Until then such a promise stays open and visible.

### Framework generality

No framework difference. The rules are checked by the server; the review runs as a job on claude-code, codex-cli, gemini-cli or any other framework.

## Member: An unknown word in the lists of promises and orders is refused

- **Harm:** An agent asks its server for the open promises and uses a word the server does not know. The list of orders has the same fault. The server ignores the word and sends all promises, closed ones too. The answer looks like the filtered one, so a wrong count or a wrong decision follows. This happened once in our own work, with the list of promises.
- **Smallest change:** the words that exist are taken from the one list of statuses the program has (for orders: the four states it can sort by), and any other word is refused with that list. This is the simplest way that holds: the filter for priority on the same address already answers like this. A guess at what a word might mean would again be an answer nobody can trust.
- **Left out on purpose:** both lists without a filter, the word "active" and what counts as active, the filter for priority, and every caller.

### Summary of the change

orderRoutes.ts: the asked state is checked before the orders are read; routes.ts: the word is checked against the statuses of the records before the list is read; CommitmentTracker.ts: these statuses stand in one list, from which the type is made.

### Decision-point inventory

One, by a fixed list: whether the word exists.

### 1. Over-block

A caller outside this program that sends such a word gets a refusal instead of the whole list. The refusal says what to send.

### 2. Under-block

A caller that sends no filter still gets everything, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the address itself, because it is the only place that knows the word was meant as a filter.

### Framework generality

No framework difference. The server answers claude-code, codex-cli, gemini-cli and every other framework the same way.

### 4. Signal and authority

None is added. No row is changed by this address. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The filters for priority and for missing cards work on the rows that are left, as before.

### 6. External surfaces

The address GET /commitments takes every status of the records beside "active", and refuses other words. The address GET /orders refuses a state other than open, overdue, closed or unconfirmed.

### 7. Multi-machine posture

The list over all machines uses the same words and the same refusal. An older version on another machine still ignores an unknown word when it is asked directly. The list of orders that one machine reads from another is asked without a word and answers as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A word the list does not know can no longer look like an answer. Nothing new is counted. The refusal itself is the sign.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each question is answered at once. Nothing stays open.

### Evidence pointers

tests/unit/commitment-routes.test.ts, tests/integration/orders-routes.test.ts, tests/e2e/commitments-api-lifecycle.test.ts. Nothing new is counted. The refusal itself is the sign.

### Seen before

- **Searched:** every place in the program, its pages, its job texts and its scripts that asks for this list, with the word it sends, and the lists beside it: orders and needs.
- **Found:** every caller that filters sends "active". None sends a word that is refused now.
- **The lists beside it:** the list of orders ignored a word it does not know in the same way. No case of a wrong answer from it is recorded, but a caller could not have noticed one either, so it is repaired here too. The list of needs has no filter of this kind.
- **Honest limit:** a script outside this program that sends an unknown word gets a refusal from now on. The refusal names the words that exist.

### Constitution check

One completed run on the final record on 28 December 2026 at 15:17 Pacific, 113 standards, one possible point. An earlier run found that the same fault in the list of orders was named and left, and a sentence that claimed more than was shown; the list of orders is repaired now, and the sentence says what is known.

- **The refused words are not counted (Observability):** the caller gets the refusal at once, with the words that exist, and it is the only one who can do something about it. A counter would tell nobody anything that leads to an action. If a caller of the program ever sent such a word, its own request would fail visibly.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, read the full difference on 28 December 2026, and the later small difference again.

**Verdict:** PASS

1. Every caller in the program sends "active" for promises and one of the four known words for orders. None is refused now.
2. The words for promises come from the one list the records use, so a new status cannot be forgotten in the filter.
3. The check stands before the list is read, on this machine and for the list over all machines. A word given twice is refused too.
4. An empty word is refused. That is right, because it gave everything before and looked like an answer.
5. The list of orders knows exactly the four words that its filter below uses. The reading between machines is answered before the check, so an older machine is not touched.

Tier 1. Runtime file: src/server/routes.ts, src/server/orderRoutes.ts, src/monitoring/CommitmentTracker.ts, src/server/CapabilityIndex.ts. Test file: tests/unit/commitment-routes.test.ts, tests/integration/orders-routes.test.ts, tests/e2e/commitments-api-lifecycle.test.ts.

- **Harm removed.** An agent asks its server for the open promises and uses a word the server does not know. The list of orders has the same fault. The server ignores the word and sends all promises, closed ones too. The answer looks like the filtered one, so a wrong count or a wrong decision follows. This happened once in our own work, with the list of promises.
- **Smallest change.** The words that exist are taken from the one list of statuses the program has (for orders: the four states it can sort by), and any other word is refused with that list. This is the simplest way that holds: the filter for priority on the same address already answers like this. A guess at what a word might mean would again be an answer nobody can trust.
- **Left out on purpose.** Both lists without a filter, the word "active" and what counts as active, the filter for priority, and every caller.
- **Over-block and under-block.** A word that does not exist is refused, also an empty one and one with a capital letter. That is wanted: each of them gave a wrong answer before.
- **Failure.** If promises are switched off, the answer is the same empty list as before.
- **Does the server wait?** Nobody waits.
- **Layer and authority.** None is added. No row is changed by this address. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list over all machines uses the same words and the same refusal. An older version on another machine still ignores an unknown word when it is asked directly. The list of orders that one machine reads from another is asked without a word and answers as before.
- **External surfaces.** The address GET /commitments takes every status of the records beside "active", and refuses other words. The address GET /orders refuses a state other than open, overdue, closed or unconfirmed.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in the program, its pages, its job texts and its scripts that asks for this list, with the word it sends, and the lists beside it: orders and needs.
- **Found:** every caller that filters sends "active". None sends a word that is refused now.
- **The lists beside it:** the list of orders ignored a word it does not know in the same way. No case of a wrong answer from it is recorded, but a caller could not have noticed one either, so it is repaired here too. The list of needs has no filter of this kind.
- **Honest limit:** a script outside this program that sends an unknown word gets a refusal from now on. The refusal names the words that exist.

### Constitution check

One completed run on the final record on 28 December 2026 at 15:17 Pacific, 113 standards, one possible point. An earlier run found that the same fault in the list of orders was named and left, and a sentence that claimed more than was shown; the list of orders is repaired now, and the sentence says what is known.

- **The refused words are not counted (Observability):** the caller gets the refusal at once, with the words that exist, and it is the only one who can do something about it. A counter would tell nobody anything that leads to an action. If a caller of the program ever sent such a word, its own request would fail visibly.

### Framework generality

No framework difference. The server answers claude-code, codex-cli, gemini-cli and every other framework the same way.
