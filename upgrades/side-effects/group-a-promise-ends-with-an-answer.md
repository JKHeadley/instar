# Side-Effects Review — Group: a promise ends when it is kept or taken back, never by its age, and a new session sees it

**Version / slug:** `group-a-promise-ends-with-an-answer`

**Change class:** correction — corrects: observed: on 26 December 2026 a sweep closed several promises to people because of their age, although nobody had kept them and nobody was told; in December 2026 old promises of an agent were kept again and again without a new day, and the review could give one up without looking whether a person had asked for it; in December 2026 the guide of an agent said that open promises a person waits for lead its start, and the start text that is installed never showed them — surface: the list of promises an agent keeps and the review an agent makes of its own open promises and the list a session gets for its conversation at its start

1. **Harm, one per member:** (1) A promise to a person was closed when three weeks had passed without a note, or two weeks when it waited for an answer. Nobody had decided that it was done, and nobody was told. Reopening it was refused. Seen on 26 December 2026. (2) The review of open promises could answer "keep" without end. It could also give a promise up with a reason of its own, although a person had asked for it or had been told that it would come. Nobody heard of it. Seen in December 2026. (3) The guide tells every agent that its open promises with high priority lead the start of a session. The start text that is installed never asked for them, so a new session did not see what a person there was waiting for. Seen in December 2026.
2. **Smallest change:** (1) Only orders between the own sessions of an agent still end by their age. A promise stays open however old it is, and the sweep counts it. One that ended by time can be reopened. A delivered promise stays delivered. (2) The review that exists gets one new answer, a new day, and one duty: before a promise in a conversation is given up, it says whether a person asked for it, was told of it, or neither, and names the message. (3) The route that the installed start text already asks gives these lines too: at most five promises of this conversation, the oldest first, and how many more there are.
3. **Left out:** (1) What happens when a promise gets old; the change behind it answers that. The rule for orders and all settings stay as they are. (2) No new timer, no message of its own to a person. The one sentence about a promise that is given up is only recorded at first; it reaches a note when its practice mode is switched off. Orders between own sessions stay as they are. (3) Promises nobody waits for, promises of other conversations, conversations outside Telegram, and the unused second copy of the start script.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Age alone no longer closes a promise; only orders between own sessions still end by age | group-a-promise-ends-with-an-answer.md | upgrades/side-effects/a-promise-ends-with-an-answer.eli16.md |
| The review of open promises asks for a new day, and for the origin before it gives a promise up | group-a-promise-ends-with-an-answer.md | upgrades/side-effects/a-promise-ends-with-an-answer.eli16.md |
| The list a new session gets for its conversation | group-a-promise-ends-with-an-answer.md | upgrades/side-effects/a-promise-ends-with-an-answer.eli16.md |

The changes stand on each other in this order, and each was sealed on the one before it. They share src/data/awareness/commitment-reopen-own-close.md, src/monitoring/CommitmentTracker.ts, src/server/orderRoutes.ts, src/server/routes.ts, tests/unit/PromiseReview.test.ts. The third one shows the promises that the first two keep open. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the first two say how a promise may end, the third shows the open ones to a new session, and each stands on the one before it. One test run serves them. They are undone from the last to the first.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the review of the second change reads the promises that the first one leaves open; that is why they go together.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A promise may stay open although nobody needs it, when the review finds nothing certain. It comes back at a later review. When a start text is too long its end is cut, and the orders stand at the end; an order can be read again with one request.
2. **Under-block:** A row that carries an end date of its own still ends on that date. The server checks that a message named by the review exists and who wrote it, not what it means. A promise whose priority was never set to high is not in the lines.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** the members stand on each other and share files, as named under the composition. The reminders of a promise go on when it is reopened; at a start at most the newest twenty are reminded. The new day of a promise is a field of its own, so it sends no reminder to a person. The review stands on the change that lets no promise end by its age. The new lines stand before the orders in the same block. The sentence about a promise that was given up moves into that block, so it is not dropped from a long start text.
6. **External surfaces:** the log line and the record of the sweep name how many promises stay open past each age; two new refusals when somebody tries to reopen an order or a rule; the answer of the review route names the new refusals, and the list a session gets for its conversation can carry one sentence more once practice mode is off; the start list of a conversation begins with up to seven lines more; no page and no message to a person changes.
7. **Multi-machine posture:** each machine sweeps and reviews only its own promises, as before. The new texts of a promise travel to other machines masked and cut to length, like the others. An older version ignores the new fields.
8. **Rollback cost:** revert the commit. The new fields stay in the rows and are ignored; promises then end by their age again. The corrected sentences in the guide of an agent stay.

## Framework generality

The server keeps the promises, and the review runs as a job: the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The open promise: without the change exactly the ten planned cases of 89 fail. With it, joined with the main branch of 26 December, 3,629 unit, 261 integration and 233 end-to-end cases pass, none skipped.
- The review of promises: without the change exactly the fifteen planned cases of 74 fail. With it, joined with the main branch of 26 December, 3,667 unit, 489 integration and 408 end-to-end cases pass, none skipped.
- The start of a session: without the change exactly the four new cases fail. With it, joined with the main branch of 26 December and the two changes before it, 559 unit, 26 integration and 4 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new button and no page. The guide of the agent says how a promise ends.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A promise that may not be given up comes back at the next review, behind the others.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the open promise, seven possible points, two of which corrected the record, one run for the review of promises, six possible points, all answered in the record, the code stays, one run for the start of a session, seven possible points, all answered in the record, the code stays.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A promise stays open until somebody closes it

- **Harm:** a promise to a person was closed when three weeks had passed without a note, or two weeks when it waited for an answer. Nobody had decided that it was done, and nobody was told. The closing note said to reopen it if it still mattered, but reopening was refused. Seen on 26 December 2026.
- **Smallest change:** only orders between the own sessions of an agent still end by their age. A promise stays open however old it is. One that ended by time can be reopened.
- **Left out on purpose:** what happens when a promise gets old: asking its owner once for a new date or a reason is a separate change, already ordered and due on 28 December 2026. The rule for orders, all settings and the review of open promises stay as they are.

### Summary of the change

The sweep by age leaves every row without an order block open and counts it. The check of end dates skips delivered rows. Reopening accepts a promise that ended by time, without a time window, and drops an end date that has passed. The two guide sentences that said otherwise are corrected, also for installed agents. Tier 1.

### Decision-point inventory

One: whether a row is an order. The row says so itself, by the block that only the order store writes.

### 1. Over-block

None. The two new refusals of the reopen route concern rows that could not be reopened before either.

### 2. Under-block

A row that carries an end date of its own still ends on that date. Two makers set one: the wait for the answer of another agent, seven days, and, where it is switched on, the catching of promises from the wording of a message, six hours. The second can be about a promise to a person; it is a guess with a limit of open ones per conversation. Without its end date such guesses would pile up, because nothing else clears them; so it stays.

### 3. Level-of-abstraction fit

Simplest sound route: the one sweep that closes by age, not the places that read the list.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the promises are kept by the server.

### 4. Signal and authority

Less than before: the sweep may no longer close a promise. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The reminders of a promise go on when it is reopened. At a start at most the newest twenty are reminded, so old ones do not push new ones aside. The start text of a session shows at most twenty rows.

### 6. External surfaces

The log line of the sweep and its record name how many promises stay open past each age. The answer of the reopen route has two new refusals, for an order and for a rule. No page changes.

### 7. Multi-machine posture

Each machine closes only its own rows, as before.

### 8. Rollback cost

Revert the commit. Rows reopened meanwhile stay open; the older version would close old ones again at its next sweep.

### Conclusion

Age alone no longer closes a promise. An end date that a row itself carries still does. Tried on 26 December 2026 with made-up rows, old code against new: four old promises were closed before and stay open now; the old order ends in both; a delivered row past its end date was marked as expired before and stays delivered now; the guide of an installed agent is corrected once and a second update changes nothing; a row that ended by time years ago could not be reopened before and stays open after reopening now.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer and no new loop.

### Evidence pointers

tests/unit/CommitmentTracker-auto-expiry.test.ts, tests/unit/commitment-operator-wait-expiry.test.ts, tests/unit/PromiseReview.test.ts, tests/unit/PostUpdateMigrator-attentionLifecycle.test.ts, tests/integration/commitment-auto-expiry-lifecycle.test.ts, tests/e2e/commitment-auto-expiry-api-lifecycle.test.ts. Tried on 26 December 2026 with made-up rows, old code against new: four old promises were closed before and stay open now; the old order ends in both; a delivered row past its end date was marked as expired before and stays delivered now; the guide of an installed agent is corrected once and a second update changes nothing; a row that ended by time years ago could not be reopened before and stays open after reopening now.

### Seen before

- **Searched:** every place that ends a promise, every place that sets an end date, everything that reads the open ones, the tests, and open changes.
- **Found:** one sweep closed by age in two ways, and one check closes at an end date that the row itself carries. No counter of tries closes a promise.
- **Differs:** the sweep stays, because orders need it. The change is one condition in it, not a new clock.

### Constitution check

One completed run, 113 standards, seven possible points. Two of them corrected this record; the code stays.

- **Does the closing sentence say too much?** It did. It said that nobody finds a promise closed that nobody kept. An end date that a row itself carries still closes it. The sentence and the page for people now say so.
- **Can an end date still close a promise to a person?** Yes, in one case: where an agent is set to guess promises from its own wording, a guess ends after six hours. It is a guess and not a promise somebody recorded; without an end such guesses would pile up, because nothing else clears them. The other maker of an end date waits for the answer of another agent, not of a person. Before this change both could also close by age.
- **Is the rest put off without an owner?** No. What happens when a promise gets old is ordered as a change of its own, with an owner, a page that is written and answered, and a day: 28 December 2026.
- **Should orders end by their age?** That rule is older and stays as it is. An order is a small task between two sessions of the same agent; a closed one is kept on record. This change only takes promises out of the rule.
- **Is the limit of guessed promises in a conversation founded?** It is not touched here. It keeps guesses from piling up.
- **Can the limit of twenty hide an old urgent promise?** It limits reminders and the start text, not the list. The review of open promises reads the whole list and takes those first for which a person waits. The limit was there before.
- **Is it shown on the real surface?** Not yet. Made-up rows ran through the routes of a running server in the tests. After the installation the count of open promises past each age is read from the record of the sweep.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change, read the code.

**Verdict:** PASS on the code, on 26 December 2026. The proof are the runs named in this record, not this reading.

1. The first version left a sentence in the guide that said promises end after 14 days. It is corrected, for new and for installed agents.
2. Each older guard is still tested, now on orders: only an order can end by age, so a guard that failed would close exactly these rows.
3. The reader looked for another way in which age closes a promise and found none. This change must not stand beside another change of the update step or of the guide without a reading of both together.

Tier 1. Runtime file: src/monitoring/CommitmentTracker.ts, src/data/awareness/commitment-reopen-own-close.md, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/CommitmentTracker-auto-expiry.test.ts, tests/unit/commitment-operator-wait-expiry.test.ts, tests/unit/PromiseReview.test.ts, tests/unit/PostUpdateMigrator-attentionLifecycle.test.ts, tests/integration/commitment-auto-expiry-lifecycle.test.ts, tests/e2e/commitment-auto-expiry-api-lifecycle.test.ts.

- **Harm removed.** A promise to a person was closed when three weeks had passed without a note, or two weeks when it waited for an answer. Nobody had decided that it was done, and nobody was told. The closing note said to reopen it if it still mattered, but reopening was refused. Seen on 26 December 2026.
- **Smallest change.** Only orders between the own sessions of an agent still end by their age. A promise stays open however old it is. One that ended by time can be reopened.
- **Left out on purpose.** What happens when a promise gets old: asking its owner once for a new date or a reason is a separate change, already ordered and due on 28 December 2026. The rule for orders, all settings and the review of open promises stay as they are.
- **Over-block and under-block.** The list of open promises gets longer when nobody closes what is done. That is wanted: it shows what is open. Closed rows were kept in the same file before, so the file does not grow faster.
- **Failure.** If the sweep fails, nothing is closed, as before.
- **Does the server wait?** Nothing waits longer. The sweep looks at the same rows as before.
- **Layer and authority.** Less than before: the sweep may no longer close a promise. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine closes only its own rows, as before.
- **External surfaces.** The log line of the sweep and its record name how many promises stay open past each age. The answer of the reopen route has two new refusals, for an order and for a rule. No page changes.
- **Rollback.** Revert the commit. Rows reopened meanwhile stay open; the older version would close old ones again at its next sweep.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that ends a promise, every place that sets an end date, everything that reads the open ones, the tests, and open changes.
- **Found:** one sweep closed by age in two ways, and one check closes at an end date that the row itself carries. No counter of tries closes a promise.
- **Differs:** the sweep stays, because orders need it. The change is one condition in it, not a new clock.

### Constitution check

One completed run, 113 standards, seven possible points. Two of them corrected this record; the code stays.

- **Does the closing sentence say too much?** It did. It said that nobody finds a promise closed that nobody kept. An end date that a row itself carries still closes it. The sentence and the page for people now say so.
- **Can an end date still close a promise to a person?** Yes, in one case: where an agent is set to guess promises from its own wording, a guess ends after six hours. It is a guess and not a promise somebody recorded; without an end such guesses would pile up, because nothing else clears them. The other maker of an end date waits for the answer of another agent, not of a person. Before this change both could also close by age.
- **Is the rest put off without an owner?** No. What happens when a promise gets old is ordered as a change of its own, with an owner, a page that is written and answered, and a day: 28 December 2026.
- **Should orders end by their age?** That rule is older and stays as it is. An order is a small task between two sessions of the same agent; a closed one is kept on record. This change only takes promises out of the rule.
- **Is the limit of guessed promises in a conversation founded?** It is not touched here. It keeps guesses from piling up.
- **Can the limit of twenty hide an old urgent promise?** It limits reminders and the start text, not the list. The review of open promises reads the whole list and takes those first for which a person waits. The limit was there before.
- **Is it shown on the real surface?** Not yet. Made-up rows ran through the routes of a running server in the tests. After the installation the count of open promises past each age is read from the record of the sweep.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the promises are kept by the server.

## Member: An old promise comes back to its owner, and none is given up without a look

- **Harm:** a promise that nobody moved was either closed by its age or kept for ever. The review of open promises could answer "keep" without end. It could also give a promise up with a reason of its own, although a person had asked for it or had been told that it would come. Nobody heard of it. Seen in December 2026.
- **Smallest change:** the review that exists gets one new answer, a new day, and one duty: before a promise in a conversation is given up, it says whether a person asked for it, was told of it, or neither, and names the message.
- **Left out on purpose:** no new timer, no message of its own to a person, and no general daily note. Promises that were only guessed from the wording of a message keep their end after six hours. Orders between own sessions stay as they are. How often the review runs is a setting and not part of this.

### Summary of the change

The review gets the answer "new day", refuses to simply keep an old promise, and refuses to give one up in a conversation without its origin. The server checks that a named message exists in this conversation and who wrote it; it does not judge what it means. Tier 1.

### Decision-point inventory

Two: whether a promise is old and has no day ahead, by its stored times; and whether a promise may be given up, by the origin the review names and the message that shows it.

### 1. Over-block

A promise may stay open although nobody needs it, when the review finds nothing certain or an old message of the owner cannot be proven to be theirs. It comes back at a later review.

### 2. Under-block

The server does not read what a message means. A review that names the wrong message of ours as the one that told a person leads to a sentence about something they may not know. That is why the sentence starts in practice mode.

### 3. Level-of-abstraction fit

Simplest sound route: the server-side floor of the review that exists, not a new check beside it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server keeps the promises and the review runs as a job.

### 4. Signal and authority

Less than before: the review may close fewer promises by itself. The word of the owner counts only from their verified number, not forwarded, and later than the promise. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The reminders are not touched: the new day is a field of its own, so it sends nothing to a person. The message found for a promise is kept apart from the field that opens a work card. Stands on the change that lets no promise end by its age.

### 6. External surfaces

The answer of the review route names the new refusals. The list a session gets for its conversation (follow-through digest) can carry one sentence more. The record of the review names the origin and the sentence. No page changes.

### 7. Multi-machine posture

Each machine reviews only its own promises, as before. The two new texts travel to other machines masked and cut to length, like the others.

### 8. Rollback cost

Revert the commit. The new fields stay in the rows and are ignored; promises are then kept and given up as before.

### Conclusion

A promise a person asked for is not given up by an agent, and an old one gets a day, a proof or an end with a reason. Tried on 26 December 2026 with made-up promises: an old one was not simply kept and came back at the next run; one with a new day rested until that day; one a person had asked for stayed open until their own later word; one they had been told of waited for its sentence and closed only on the message that carried it; one that nobody knew of closed with what had been searched for. Nothing came out wrong.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer and no new loop. A refused promise comes back at the next review, behind the others, so it crowds nobody out.

### Evidence pointers

tests/unit/PromiseReview-giving-up.test.ts, tests/integration/promise-review-giving-up-routes.test.ts, tests/unit/PromiseReview.test.ts, tests/integration/promise-review-routes.test.ts, tests/e2e/promise-review-lifecycle.test.ts. Tried on 26 December 2026 with made-up promises: an old one was not simply kept and came back at the next run; one with a new day rested until that day; one a person had asked for stayed open until their own later word; one they had been told of waited for its sentence and closed only on the message that carried it; one that nobody knew of closed with what had been searched for. Nothing came out wrong.

### Seen before

- **Searched:** the review of promises, the reminders, the check-in pass, the way back of orders, every place that gives up after some tries, and open changes.
- **Found:** the review already brings every promise back, most of them once a week. It lacked a day as an answer and a look into the conversation.
- **Differs:** no fourth clock. The sentence for a person stands in the list a session of that conversation already gets at its start.

### Constitution check

One completed run, 113 standards, six possible points. One of them made this record more exact; the code stays.

- **Is the end after six hours for guessed promises founded?** It is older and is not touched here. It holds only where an agent is set to guess promises from its own wording. In one kind of conversation the review can close nothing, so guesses without an end would stay there for ever. A promise that somebody recorded has no such end.
- **Does the server judge what a message means?** No. The agent reads the conversation and answers: asked, told, or neither. The server checks what can be checked: the message exists in this conversation, who wrote it, and that the owner's word is later than the promise. A later word of the owner on another matter could be named by mistake. The message then stands in the record of the row, so the mistake can be found.
- **Can an unrelated message serve as proof?** The server cannot rule that out, as said above. Before this change no message was asked for at all: a reason of the agent's own was enough. Uncertain means the promise stays open; the guide of the review says so.
- **What about the promises of a computer that is away?** They stay open. Only the computer that holds a row may close it, so that two reviews never decide the same row. Nothing is lost by waiting: age no longer closes a promise, and the row is reviewed when the computer is back.
- **When does the sentence for a person leave practice mode?** Not by the clock. After at most three days the recorded sentences are read, one by one: is each true, and is it one a person can use? Only then is the switch asked for. Three days without a sentence prove nothing; then a new day is named and the switch stays.
- **Can one promise be refused for ever and use up the review?** It can be refused again, but it takes no place from others. A refused row goes to the end of the next review, a third of each review is kept for the rows that wait longest, and the number of rows in a review is limited as before. The change starts no review of its own.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change, read the code and all cases.

**Verdict:** PASS on the code, on 26 December 2026. The proof are the runs named in this record, not this reading.

1. In the first version a team member's older app message could count as the owner's word. Now a message from the memory counts only when it is proven not forwarded; unknown does not count.
2. In the first version an older message of the owner could close a promise a person waits for. Now their word must be later than the promise.
3. A refused promise crowds nobody out: it stands last at the next review.
4. The refusals close nothing; they only ask for a day or a look. The guide's words about the sentence for the next note take effect when its practice mode is switched off, after three days of reading.

Tier 1. Runtime file: src/monitoring/PromiseReview.ts, src/monitoring/CommitmentTracker.ts, src/core/CommitmentsSync.ts, src/memory/TopicMemory.ts, src/server/routes.ts, src/server/orderRoutes.ts, src/core/types.ts, src/config/ConfigDefaults.ts, src/scaffold/templates/jobs/instar/promise-review.md, src/data/awareness/commitment-reopen-own-close.md. Test file: tests/unit/PromiseReview-giving-up.test.ts, tests/integration/promise-review-giving-up-routes.test.ts, tests/unit/PromiseReview.test.ts, tests/integration/promise-review-routes.test.ts, tests/e2e/promise-review-lifecycle.test.ts.

- **Harm removed.** A promise that nobody moved was either closed by its age or kept for ever. The review of open promises could answer "keep" without end. It could also give a promise up with a reason of its own, although a person had asked for it or had been told that it would come. Nobody heard of it. Seen in December 2026.
- **Smallest change.** The review that exists gets one new answer, a new day, and one duty: before a promise in a conversation is given up, it says whether a person asked for it, was told of it, or neither, and names the message.
- **Left out on purpose.** No new timer, no message of its own to a person, and no general daily note. Promises that were only guessed from the wording of a message keep their end after six hours. Orders between own sessions stay as they are. How often the review runs is a setting and not part of this.
- **Over-block and under-block.** A review takes a little longer, because a promise in a conversation needs a look before it is given up. More promises stay open than before. That is wanted.
- **Failure.** If a named message is not found, the promise stays open. If the memory of a conversation is missing, nothing is given up there.
- **Does the server wait?** A promise that is given up after a person was told waits for the next note of that conversation. While the practice mode of that sentence is on, it waits until that mode is switched off.
- **Layer and authority.** Less than before: the review may close fewer promises by itself. The word of the owner counts only from their verified number, not forwarded, and later than the promise. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reviews only its own promises, as before. The two new texts travel to other machines masked and cut to length, like the others.
- **External surfaces.** The answer of the review route names the new refusals. The list a session gets for its conversation (follow-through digest) can carry one sentence more. The record of the review names the origin and the sentence. No page changes.
- **Rollback.** Revert the commit. The new fields stay in the rows and are ignored; promises are then kept and given up as before.
- LIVE: the refusals and the new day on with the installation; only the sentence for a person: practice until the third day after the installation at the latest, Claude Builder Four, because it is sent to people

### Seen before

- **Searched:** the review of promises, the reminders, the check-in pass, the way back of orders, every place that gives up after some tries, and open changes.
- **Found:** the review already brings every promise back, most of them once a week. It lacked a day as an answer and a look into the conversation.
- **Differs:** no fourth clock. The sentence for a person stands in the list a session of that conversation already gets at its start.

### Constitution check

One completed run, 113 standards, six possible points. One of them made this record more exact; the code stays.

- **Is the end after six hours for guessed promises founded?** It is older and is not touched here. It holds only where an agent is set to guess promises from its own wording. In one kind of conversation the review can close nothing, so guesses without an end would stay there for ever. A promise that somebody recorded has no such end.
- **Does the server judge what a message means?** No. The agent reads the conversation and answers: asked, told, or neither. The server checks what can be checked: the message exists in this conversation, who wrote it, and that the owner's word is later than the promise. A later word of the owner on another matter could be named by mistake. The message then stands in the record of the row, so the mistake can be found.
- **Can an unrelated message serve as proof?** The server cannot rule that out, as said above. Before this change no message was asked for at all: a reason of the agent's own was enough. Uncertain means the promise stays open; the guide of the review says so.
- **What about the promises of a computer that is away?** They stay open. Only the computer that holds a row may close it, so that two reviews never decide the same row. Nothing is lost by waiting: age no longer closes a promise, and the row is reviewed when the computer is back.
- **When does the sentence for a person leave practice mode?** Not by the clock. After at most three days the recorded sentences are read, one by one: is each true, and is it one a person can use? Only then is the switch asked for. Three days without a sentence prove nothing; then a new day is named and the switch stays.
- **Can one promise be refused for ever and use up the review?** It can be refused again, but it takes no place from others. A refused row goes to the end of the next review, a third of each review is kept for the rows that wait longest, and the number of rows in a review is limited as before. The change starts no review of its own.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server keeps the promises and the review runs as a job.

## Member: A session sees at its start what a person of its conversation waits for

- **Harm:** the guide tells every agent that its open promises with high priority lead the start of a session. The start text that is installed never asked for them. A new session of a conversation did not see what a person there was waiting for. Seen in December 2026.
- **Smallest change:** the route the installed start text already asks gets the lines. No change of the start script and none of the update step.
- **Left out on purpose:** promises nobody waits for, promises of other conversations, and orders between own sessions, which stood there before. Conversations outside Telegram get no lines yet. The unused second copy of the start script (src/templates/hooks/session-start.sh), which asks for a longer list and is installed nowhere, is not removed here.

### Summary of the change

One more reader of the stored promises in a route that exists: filter by conversation, open, high priority and no order; the oldest first; at most five. Tier 1.

### Decision-point inventory

None that decides anything. It chooses which stored promises stand in a start text.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

A promise whose priority was never set to high is not in the lines, also when somebody waits for it. The review of promises sets that priority.

### 3. Level-of-abstraction fit

Simplest sound route: the route that the installed start text asks already. A second list beside it would not survive the shortening of a long start.

### Framework generality

The start text of claude-code asks this route. Sessions of codex-cli and gemini-cli that do not run that script see the lines when they read the route.

### 4. Signal and authority

None. The lines are data for the session and are marked so; angle brackets and line breaks are taken out of the text of a promise. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

They stand before the orders in the same block, because that block is cut at its end when a start text is too long: about 1,350 characters at most before the orders, of 2,000 that are kept. The sentence of a given-up promise moves into the same block for the same reason. Stands on the change that brings old promises back to their owner.

### 6. External surfaces

GET /follow-through/digest: the block for a conversation starts with up to seven lines more. No page and no message to a person changes.

### 7. Multi-machine posture

Each machine shows the promises it keeps itself. A promise kept on another machine is not in the lines.

### 8. Rollback cost

Revert the commit. The start text shows the orders alone, as before.

### Conclusion

A new session sees what a person of its conversation waits for, also in a long conversation. Tried on 26 December 2026 with made-up promises and 300 made-up orders behind them: the real script that shortens a long start text kept every line, and the first order too. With orders alone the text is letter for letter as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. A promise leaves the lines when it is closed.

### Evidence pointers

tests/integration/follow-through-waiting-promises.test.ts. Tried on 26 December 2026 with made-up promises and 300 made-up orders behind them: the real script that shortens a long start text kept every line, and the first order too. With orders alone the text is letter for letter as before.

### Seen before

- **Searched:** the installed start script, its unused second copy, the script that shortens a long start text, the routes both ask, and open changes.
- **Found:** only the unused copy asked for the list, twenty promises of the whole agent. The installed one asks for the list of orders of its own conversation.
- **Differs:** nothing new is asked for at the start; the answer that is already printed carries at most five lines more, and only of this conversation.

### Constitution check

One completed run, 113 standards, seven possible points, all answered here; the code stays.

- **Why five and not as many as fit?** Five lines and one with the number of the rest take about a third of the room of a start text. The orders of the conversation and what the agent learned need the rest. The number says that there are more, and one read shows them all. All of them already have high priority, so the oldest first is a plain order that needs no judgment.
- **Why not the promises stored on other machines?** This route reads the store of the machine it runs on, as it did before for orders. A session that starts right after its conversation has moved can miss a promise made on the other machine. That is as today, not worse. The review of open promises on the machine that holds the row still looks at it.
- **Does every engine get the lines?** The route is the same for all. Claude Code asks it at each start through the installed script. An engine that starts without this script gets them when it reads the route, as with the orders that stand there today. This change adds no new difference.
- **Why only Telegram conversations?** A promise is stored with the number of its Telegram conversation. For other channels there is no such link in the store yet, and a guess would show promises in the wrong place. The record names this as left out.
- **No lines when orders between sessions are switched off?** Yes. The start script asks one route, and that route is off then. The promises themselves stay, and their review goes on. A second route would mean changing the installed script on every machine.
- **Can somebody see a promise who should not?** The lines go to the agent's own session for the conversation in which the promise was made. The route asks for the agent's own key, as before, and nothing is shown to a person. A promise of another conversation is never listed; one case checks that.
- **Can the new lines push out orders that stood there before?** Yes, when a start text is too long: then its end is cut, and the orders stand at the end. This was weighed. What a person waits for comes first, and an order can be read again with one request. The script says when it has shortened a text.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change, read the code and all cases.

**Verdict:** PASS on the code, on 26 December 2026. The proof are the runs named in this record, not this reading.

1. Nobody else reads this block: only the start text prints it.
2. In the first version the lines stood in a block of their own. The script that shortens a long start text would have dropped it. Now they stand in the block that script keeps.
3. Where the orders between sessions are switched off, the route answers 503 and these lines are missing too.
4. The unused second copy of the start script stays; removing it is not part of this change.

Tier 1. Runtime file: src/server/orderRoutes.ts, src/server/routes.ts. Test file: tests/integration/follow-through-waiting-promises.test.ts.

- **Harm removed.** The guide tells every agent that its open promises with high priority lead the start of a session. The start text that is installed never asked for them. A new session of a conversation did not see what a person there was waiting for. Seen in December 2026.
- **Smallest change.** The route the installed start text already asks gets the lines. No change of the start script and none of the update step.
- **Left out on purpose.** Promises nobody waits for, promises of other conversations, and orders between own sessions, which stood there before. Conversations outside Telegram get no lines yet. The unused second copy of the start script (src/templates/hooks/session-start.sh), which asks for a longer list and is installed nowhere, is not removed here.
- **Over-block and under-block.** A session may see a promise that was done but never marked as done. It then closes it with a proof, which is wanted.
- **Failure.** If the list of promises cannot be read, the start goes on without the lines, as before.
- **Does the server wait?** Nothing waits. Where the orders between sessions are switched off, the route answers 503 as before, and these lines are missing there too.
- **Layer and authority.** None. The lines are data for the session and are marked so; angle brackets and line breaks are taken out of the text of a promise. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine shows the promises it keeps itself. A promise kept on another machine is not in the lines.
- **External surfaces.** GET /follow-through/digest: the block for a conversation starts with up to seven lines more. No page and no message to a person changes.
- **Rollback.** Revert the commit. The start text shows the orders alone, as before.
- LIVE: on with the installation

### Seen before

- **Searched:** the installed start script, its unused second copy, the script that shortens a long start text, the routes both ask, and open changes.
- **Found:** only the unused copy asked for the list, twenty promises of the whole agent. The installed one asks for the list of orders of its own conversation.
- **Differs:** nothing new is asked for at the start; the answer that is already printed carries at most five lines more, and only of this conversation.

### Constitution check

One completed run, 113 standards, seven possible points, all answered here; the code stays.

- **Why five and not as many as fit?** Five lines and one with the number of the rest take about a third of the room of a start text. The orders of the conversation and what the agent learned need the rest. The number says that there are more, and one read shows them all. All of them already have high priority, so the oldest first is a plain order that needs no judgment.
- **Why not the promises stored on other machines?** This route reads the store of the machine it runs on, as it did before for orders. A session that starts right after its conversation has moved can miss a promise made on the other machine. That is as today, not worse. The review of open promises on the machine that holds the row still looks at it.
- **Does every engine get the lines?** The route is the same for all. Claude Code asks it at each start through the installed script. An engine that starts without this script gets them when it reads the route, as with the orders that stand there today. This change adds no new difference.
- **Why only Telegram conversations?** A promise is stored with the number of its Telegram conversation. For other channels there is no such link in the store yet, and a guess would show promises in the wrong place. The record names this as left out.
- **No lines when orders between sessions are switched off?** Yes. The start script asks one route, and that route is off then. The promises themselves stay, and their review goes on. A second route would mean changing the installed script on every machine.
- **Can somebody see a promise who should not?** The lines go to the agent's own session for the conversation in which the promise was made. The route asks for the agent's own key, as before, and nothing is shown to a person. A promise of another conversation is never listed; one case checks that.
- **Can the new lines push out orders that stood there before?** Yes, when a start text is too long: then its end is cut, and the orders stand at the end. This was weighed. What a person waits for comes first, and an order can be read again with one request. The script says when it has shortened a text.

### Framework generality

The start text of claude-code asks this route. Sessions of codex-cli and gemini-cli that do not run that script see the lines when they read the route.
