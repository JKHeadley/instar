# Side-Effects Review — Group: missing names, a recorded filter check and one full count of openings

**Version / slug:** `group-names-records-and-counts`

**Change class:** capability — ladder: not applicable: one more word on an existing route that works only when it is asked for, one more record of a comparison that exists, one signed question between paired machines that only reads numbers, and no switch

1. **Harm, one per member:** (1) Some Telegram conversations stood in the list as "Unnamed conversation", because the agent never saw their name. It could not say what such a conversation is about without renaming it in Telegram. (2) The last rollout step of the "Needs you" filter waited for a record that no part of the program writes. A working filter was reported as failing, and that led to a planned repair of something that was not broken. (3) An agent counts how often its old dashboard is still opened, to decide when that page can go. On an agent with several machines the sum never came together, because the other machines did not accept the way it was asked.
2. **Smallest change:** (1) The existing route for the name of a conversation takes one more word. With it the agent gives a name to a conversation that has none, in its own lists only. LIVE: on with the installation; nothing uses it until the agent asks for it. (2) The comparison that exists writes one record when it finds nothing lost, and the last step reads that record. LIVE: on with the installation. (3) This one question is asked in the signed way that other views between machines already use. LIVE: on with the installation; until every machine runs it, the sum names the machines that are missing.
3. **Left out:** (1) Conversations that have a name stay as they are. Nothing is renamed in Telegram, and the program makes up no name by itself. (2) A record for a lost question, and any change of what the filter shows or hides. (3) The general list of machines keeps its old way, and so does every other question between machines.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A conversation without a name can be given one | group-names-records-and-counts.md | upgrades/side-effects/names-records-and-counts.eli16.md |
| The check of the "Needs you" filter is recorded | group-names-records-and-counts.md | upgrades/side-effects/names-records-and-counts.eli16.md |
| Openings of the old dashboard are counted on every machine | group-names-records-and-counts.md | upgrades/side-effects/names-records-and-counts.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each lets the agent say something it could not say before: a name, a result or a sum, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the names a revert does. For the record a revert does. For the count a revert does.

## Side-effects questions

1. **Over-block:** A name is given only when all conditions hold; everything else is refused with its reason. If one of the lists could not be read completely, no record is written, although perhaps nothing was lost. The same question with anything added to it is refused.
2. **Under-block:** The program cannot judge whether a name fits the conversation; the agent chooses it. The record does not prove that each reason for hiding an item was right. A comparison of empty lists writes a record with the number zero. A paired machine learns on which day the old dashboard was opened how often, and nothing else.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The request needs the same access as a rename and does less. The record is evidence for a rollout step and gives no right. A paired machine may read days and numbers, nothing more. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The ordinary rename still asks Telegram first. A name that is in use is refused. The record that is written when a device reads its list is unchanged. All other views between machines are unchanged.
6. **External surfaces:** The list of conversations can show a name where none was known; one more word on an existing route; None for a person; one more line with numbers in the log of rollout records; The sum of openings over all machines, or the names of the machines that are missing.
7. **Multi-machine posture:** Only the machine that speaks for the agent on Telegram takes such a name, and the shared record carries it to the others. Each machine writes the record for the comparison it answered itself. Each machine keeps its own counts and answers with days and numbers only.
8. **Rollback cost:** revert the commit, or one member's files. Names already filled in stay in the record, which older versions understand. Records already written do no harm. The counts on each machine stay.

## Framework generality

The names belong to the Telegram conversations, whichever program answers in them. The comparison runs in the server for every engine. The question goes from server to server.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The names: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 20 of 26 cases of the three test files pass and exactly six fail. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026, taken over three runs: all 142 cases of the 9 named files pass (66 unit, 53 integration, 23 end to end), none skipped.
- The record: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 52 of 55 cases of the test file pass and exactly three fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 1301 cases of the 45 named files pass (1081 unit, 197 integration, 23 end to end), none skipped.
- The count: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 337 of 348 cases of the four test files pass and exactly eleven fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 629 cases of the 24 named files pass (390 unit, 226 integration, 13 end to end), none skipped.

## 6b. Operator-surface quality

The list can show a name where none was known. No page changes for the record. No page changes for the count.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One request writes one name once. The record is written only as part of an answer to a request. The question is asked only when somebody asks for the sum.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The route and the shared record existed; one more case is added to them. The comparison existed; only its result is written down. The signed way existed; one question is added to it.

## Constitution check

Checked for each change by 29 December 2026 (one check for the names; one check for the record; one check for the count), every run completed; every point is answered in the member's record: One completed check for the names against 113 standards with five possible points, all answered in its record, One completed check for the record against 113 standards with two possible points, both answered in its record, One completed check for the count against 113 standards with three possible points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A conversation without a name can be given one

- **Harm:** some Telegram conversations stood in the list as "Unnamed conversation", because the agent never saw their name. There was no way to say what such a conversation is about without renaming it in Telegram itself. Seen in December 2026.
- **Smallest change:** the existing route for a conversation's name takes one more word, "onlyIfUnnamed". With it the agent gives a name to a conversation that has none, in its own lists only.
- **Left out on purpose:** names for conversations that have one, conversations of the group for problems, a name made up by the program itself, and any rename in Telegram.

### Summary of the change

PATCH /telegram/topics/:topicId takes "onlyIfUnnamed": true. The conversation has to be without a name in the newest list of all machines, belong to the main group, and get a name nobody else uses. The name is written into the shared record as filled in, with the time zero, so that every name learned from Telegram is newer and wins on every machine.

### Decision-point inventory

Whether a conversation may be named: it has no name on any machine that answered, its number stands in the newest list, it belongs to the main group, the name is free, and this machine speaks for the agent.

### 1. Over-block

If one machine does not answer, conversations that only this machine knows are missing from the newest list and are refused until it answers. After a start of the server the whole list has to be read once first; the answer says so.

### 2. Under-block

The program cannot judge whether the name fits the conversation. The agent chooses it. A wrong name can be replaced by renaming the conversation in Telegram. The branch that lets a name from a message the agent itself sent replace a filled-in one has no case of its own; the usual way by which names arrive has one.

### 3. Level-of-abstraction fit

Simplest sound route: the shared record of names already carries filled-in names and decides which name wins, so only the way in was missing.

### Framework generality

No framework difference. The names belong to the Telegram conversations, whichever program answers in them.

### 4. Signal and authority

Only the machine that speaks for the agent may write a name, as before. The request needs the same access as a rename and does less. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The program makes no judgment about the words of a name. No model call is added.

### 5. Interactions

The ordinary rename is unchanged and still asks Telegram first. A conversation is opened by name, so a name that is in use is refused. The list for all machines now also names conversations without a name that only the speaking machine knows; it leaves none out that it showed before.

### 6. External surfaces

One more word in the request of an existing route, with its answers described in the reference page. In the list for all machines, more conversation numbers can stand under those without a name. Nothing is sent to Telegram.

### 7. Multi-machine posture

Only the machine that speaks for the agent on Telegram takes such a name. The existing shared record carries it to the others. A machine with an older version understands it too, because it already knows filled-in names, and a name learned from Telegram wins there as well.

### 8. Rollback cost

Revert the commit. Names already filled in stay in the record, which older versions understand, and a name from Telegram still replaces them.

### Conclusion

A conversation without a name can say what it is about, and a real name always wins. To be looked at after the installation: whether conversations that were given a name show it on every machine, and whether a later rename in Telegram replaces it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One request writes one name once. Nothing starts it by itself and nothing repeats it.

### Evidence pointers

tests/integration/telegram-issue-topics-route.test.ts, tests/integration/telegram-topic-name-replication.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts. To be looked at after the installation: whether conversations that were given a name show it on every machine, and whether a later rename in Telegram replaces it.

### Seen before

- **Searched:** every writer of conversation names and the shared record that carries names between machines.
- **Found:** the record already knew names that were filled in and lets a rename win over them. No route could write one, and the existing route renames in Telegram.
- **Reused:** that record, its way to the other machines, its rule for which name wins, and the existing route with its checks.
- **Who calls it:** the agent, on request, once for each conversation without a name.

### Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **Why only the main group?** The existing look for a name in use covers the main group only. In the group for problems two conversations could get the same name, and conversations are opened by name. The refusal says so.
- **Why can a filled-in name not be corrected here?** Because the route then would have to change a name that is shown. A wrong name is corrected by renaming the conversation in Telegram; that name wins on every machine. This limit is accepted so that the route never changes an existing name.
- **What if a machine that is away already has a name?** A conversation that only this machine knows is missing from the list and is refused. If another machine lists the same conversation without a name, it can get a stand-in. The stand-in carries the time zero, so the name of the returning machine is newer and replaces it everywhere.
- **Why is there no ladder of steps?** It is one more choice on an existing route and acts only when it is asked for. It sends nothing and renames nothing in Telegram. A name from Telegram undoes it.
- **Is the check after the installation left open?** The two questions named there, the second machine and the later name from Telegram, are both tested before the change lands. The project that asked for the names writes them after the installation and reads the list on every machine.

### Second-pass review

**Reviewer:** Codex Builder Two, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first reading asked for three corrections: a conversation that already holds exactly the wanted name is refused too, conversations of the group for problems are refused, and a number that no machine knows gets no name.
2. The second reading asked that the names of all machines count, not only those of the machine that answers, and that a conversation without a name that only the speaking machine knows stands in the list. Both have a case.
3. After the pass only a test changed: it compared a list in the order of arrival, which the list does not promise. It now compares sorted. The program is the same.
4. This is a reading of the code. The test runs are listed apart.

Tier 1. Runtime file: src/server/routes.ts, src/messaging/TelegramAdapter.ts, src/messaging/TelegramTopicNameReplication.ts, src/messaging/TelegramTopicNameReplicationWiring.ts, src/data/awareness/telegram-topic-names-shared.md, site/src/content/docs/reference/api.md. Test file: tests/integration/telegram-issue-topics-route.test.ts, tests/integration/telegram-topic-name-replication.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts.

- **Harm removed.** Some Telegram conversations stood in the list as "Unnamed conversation", because the agent never saw their name. There was no way to say what such a conversation is about without renaming it in Telegram itself. Seen in December 2026.
- **Smallest change.** The existing route for a conversation's name takes one more word, "onlyIfUnnamed". With it the agent gives a name to a conversation that has none, in its own lists only.
- **Left out on purpose.** Names for conversations that have one, conversations of the group for problems, a name made up by the program itself, and any rename in Telegram.
- **Over-block and under-block.** A name is given only when all conditions hold; everything else is refused with its reason.
- **Failure.** If the shared record is off or cannot be written, the answer says that the name was not kept, and nothing is shown.
- **Does the server wait?** No. One small record is written, as for every other name.
- **Layer and authority.** Only the machine that speaks for the agent may write a name, as before. The request needs the same access as a rename and does less. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that speaks for the agent on Telegram takes such a name. The existing shared record carries it to the others. A machine with an older version understands it too, because it already knows filled-in names, and a name learned from Telegram wins there as well.
- **External surfaces.** One more word in the request of an existing route, with its answers described in the reference page. In the list for all machines, more conversation numbers can stand under those without a name. Nothing is sent to Telegram.
- **Rollback.** Revert the commit. Names already filled in stay in the record, which older versions understand, and a name from Telegram still replaces them.
- LIVE: on with the installation

### Seen before

- **Searched:** every writer of conversation names and the shared record that carries names between machines.
- **Found:** the record already knew names that were filled in and lets a rename win over them. No route could write one, and the existing route renames in Telegram.
- **Reused:** that record, its way to the other machines, its rule for which name wins, and the existing route with its checks.
- **Who calls it:** the agent, on request, once for each conversation without a name.

### Constitution check

One completed run on 29 December 2026, 113 standards, five possible points, all answered.

- **Why only the main group?** The existing look for a name in use covers the main group only. In the group for problems two conversations could get the same name, and conversations are opened by name. The refusal says so.
- **Why can a filled-in name not be corrected here?** Because the route then would have to change a name that is shown. A wrong name is corrected by renaming the conversation in Telegram; that name wins on every machine. This limit is accepted so that the route never changes an existing name.
- **What if a machine that is away already has a name?** A conversation that only this machine knows is missing from the list and is refused. If another machine lists the same conversation without a name, it can get a stand-in. The stand-in carries the time zero, so the name of the returning machine is newer and replaces it everywhere.
- **Why is there no ladder of steps?** It is one more choice on an existing route and acts only when it is asked for. It sends nothing and renames nothing in Telegram. A name from Telegram undoes it.
- **Is the check after the installation left open?** The two questions named there, the second machine and the later name from Telegram, are both tested before the change lands. The project that asked for the names writes them after the installation and reads the list on every machine.

### Framework generality

No framework difference. The names belong to the Telegram conversations, whichever program answers in them.

## Member: The check of the "Needs you" filter is recorded

- **Harm:** the last rollout step of the "Needs you" filter waited for a record that no part of the program writes. The regular review therefore reported a working filter as failing, again and again, and that led to a planned repair of something that was not broken.
- **Smallest change:** the comparison that already exists writes one record when it finds nothing lost, and the last step reads that record. No new route, job, setting or page.
- **Left out on purpose:** a record for a lost question, any change of what the filter shows or hides, and any judgment whether the reason for a hidden item was right. That judgment stays with the daily look at the list and a separate benchmark.

### Summary of the change

recordOwnerAskPreservation in needsRoutes.ts writes the record "owner-ask-preservation" after a complete comparison with the filter on, if all four numbers of losses are zero. The last step in feature-ladders.json asks for this record, as the step before it already does. The design page says what the record proves and what it does not.

### Decision-point inventory

Whether a comparison counts as "nothing lost": the filter is on, all three lists are complete, every left-out item has a reason, and no card waiting for the person was hidden. Each of these is a fact the comparison already gives.

### 1. Over-block

If one of the lists could not be read completely, no record is written, although perhaps nothing was lost. The next complete comparison writes one.

### 2. Under-block

The record does not prove that each reason was right. An item with a wrong reason still counts as explained. A comparison of empty lists writes a record too; its number of items is then zero. The design page says so, and the daily look at the list stays.

### 3. Level-of-abstraction fit

Simplest sound route: the record is written where the comparison is answered, by the code that already knows the result.

### Framework generality

No framework difference. The comparison runs in the server, whichever framework a session uses.

### 4. Signal and authority

It gives no new authority. The record is evidence for a rollout step; the filter itself is neither switched nor changed by it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other record of this filter, written when a device reads its list, is unchanged. The earlier rollout step already asked for the new record and can now pass too.

### 6. External surfaces

None for a person. The answer of the comparison is unchanged. One more line with numbers only stands in the log of rollout records.

### 7. Multi-machine posture

Each machine writes the record for the comparison it answered itself, into its own log. Nothing is sent between machines, and an older version simply writes no such record.

### 8. Rollback cost

Reverting the commit stops the record and brings back the old last step. Records already written do no harm.

### Conclusion

A check that was already made is now also written down, and the last step reads what is really written. To be looked at after the installation: whether the daily comparison leaves its record, and whether the last step of this filter is no longer reported as failing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The record is written only as part of an answer to a request; nothing starts it by itself, and it starts nothing.

### Evidence pointers

tests/unit/needs-owner-source-adapters.test.ts. To be looked at after the installation: whether the daily comparison leaves its record, and whether the last step of this filter is no longer reported as failing.

### Seen before

- **Searched:** every place that writes or reads the records of this filter, the list of rollout steps, and the design page.
- **Found:** the record "fleet-acceptance" stood only in the list of steps and in the design page; nothing wrote it. The step before it already asked for "owner-ask-preservation", and a comment in the code promised that the comparison would write it one day.
- **Reused:** the existing comparison, the existing record log, and the number the earlier step already uses.
- **Who calls it:** a scheduled daily look at the list already asks for this comparison.

### Constitution check

One completed run on 29 December 2026, 113 standards, two possible points, both answered.

- **Is the check after the installation left open?** No new task is left behind. The regular review of rollout steps reads this very record: until the first one is there, it goes on reporting the last step as not reached, by name. The daily look at the list, which already exists, asks for the comparison that writes it.
- **Can a comparison of empty lists write the record?** Yes, and this is a real limit. With no items at all nothing can be lost, but such a record does not show that the filter kept a real question. The record therefore carries the number of items, so that an empty comparison can be recognized. Whether an empty one should count at all is a question for the project that owns the list; this change does not decide it. The step that came before already used the same rule.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The reading covered the condition for the record, the changed step, the design page and the five new tests.
2. It asked for three things: an updated overview and a renewed related-work stamp for the design page, a request without a visible answer in the first case, and assertions as the cause of the two other planned failures. The first two were added after the reading. They change no program code.
3. A condition that a comparison must hold at least one item was considered and left out: that is a question for the project that owns the list.
4. This is a reading. The test runs are listed apart.

Tier 1. Runtime file: src/server/needsRoutes.ts, src/data/feature-ladders.json, docs/specs/needs-you-owner-source-adapters.md, docs/specs/needs-you-owner-source-adapters.eli16.md. Test file: tests/unit/needs-owner-source-adapters.test.ts.

- **Harm removed.** The last rollout step of the "Needs you" filter waited for a record that no part of the program writes. The regular review therefore reported a working filter as failing, again and again, and that led to a planned repair of something that was not broken.
- **Smallest change.** The comparison that already exists writes one record when it finds nothing lost, and the last step reads that record. No new route, job, setting or page.
- **Left out on purpose.** A record for a lost question, any change of what the filter shows or hides, and any judgment whether the reason for a hidden item was right. That judgment stays with the daily look at the list and a separate benchmark.
- **Over-block and under-block.** Over-block and under-block: when the record is written.
- **Failure.** If the record cannot be written, it is missing, and the answer of the comparison stays the same.
- **Does the server wait?** Nobody waits longer than before. One line is added to a log after the comparison, which is made anyway.
- **Layer and authority.** It gives no new authority. The record is evidence for a rollout step; the filter itself is neither switched nor changed by it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the record for the comparison it answered itself, into its own log. Nothing is sent between machines, and an older version simply writes no such record.
- **External surfaces.** None for a person. The answer of the comparison is unchanged. One more line with numbers only stands in the log of rollout records.
- **Rollback.** Reverting the commit stops the record and brings back the old last step. Records already written do no harm.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes or reads the records of this filter, the list of rollout steps, and the design page.
- **Found:** the record "fleet-acceptance" stood only in the list of steps and in the design page; nothing wrote it. The step before it already asked for "owner-ask-preservation", and a comment in the code promised that the comparison would write it one day.
- **Reused:** the existing comparison, the existing record log, and the number the earlier step already uses.
- **Who calls it:** a scheduled daily look at the list already asks for this comparison.

### Constitution check

One completed run on 29 December 2026, 113 standards, two possible points, both answered.

- **Is the check after the installation left open?** No new task is left behind. The regular review of rollout steps reads this very record: until the first one is there, it goes on reporting the last step as not reached, by name. The daily look at the list, which already exists, asks for the comparison that writes it.
- **Can a comparison of empty lists write the record?** Yes, and this is a real limit. With no items at all nothing can be lost, but such a record does not show that the filter kept a real question. The record therefore carries the number of items, so that an empty comparison can be recognized. Whether an empty one should count at all is a question for the project that owns the list; this change does not decide it. The step that came before already used the same rule.

### Framework generality

No framework difference. The comparison runs in the server, whichever framework a session uses.

## Member: Openings of the old dashboard are counted on every machine

- **Harm:** an agent counts how often its old dashboard is still opened, to decide when that page can go. On an agent with several machines the sum never came together: the question went to the other machines with a token they do not accept, or was not asked at all.
- **Smallest change:** this one question is now asked in the signed way that other views between machines already use. One line allows exactly this question, and one check keeps it from ever going out with a token.
- **Left out on purpose:** the general list of machines, which keeps its old way, and every other question between machines.

### Summary of the change

classifyPoolRouteGet allows exactly "/pool?legacyDays=1" and refuses every other question to /pool that carries an addition. The plain "/pool" is unchanged. signedPoolRouteGet refuses this one question when no signed way is set up, so that it can never go out with a token.

### Decision-point inventory

Whether the question may be answered for another machine: it has exactly the one allowed form, and the existing check says that the asking machine is paired.

### 1. Over-block

Any other question with the same beginning and something added is refused. Nothing in the program asks another machine in such a form.

### 2. Under-block

A paired machine learns on which day the old dashboard was opened how often. It learns nothing else.

### 3. Level-of-abstraction fit

Simplest sound route: the rule stands in the one list that both the asking and the answering machine use. It starts when somebody asks for the sum, ends with the sum or with the names of missing machines, and has the time limit of the other views.

### Framework generality

No framework difference. The question goes from server to server.

### 4. Signal and authority

It gives no right to act. A paired machine may read one more thing: days and numbers. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The look for the own nickname on another machine uses the plain list of machines and is unchanged. All other views between machines are unchanged.

### 6. External surfaces

The answer of the route that adds up the counts. No page changes.

### 7. Multi-machine posture

Each machine keeps its own counts and answers with days and numbers only. A machine with an older version cannot answer this question yet: it is named as missing, and no partial sum is shown.

### 8. Rollback cost

Reverting the commit makes the sum unavailable again. The counts on each machine stay.

### Conclusion

The machines can now answer each other this question. The sum is complete once all of them run this version; between two installed machines it has not been tried yet. To be looked at after the installation on all machines: whether the sum appears and no machine is named as missing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question is asked only when somebody asks for the sum. Nothing starts by itself and nothing is repeated.

### Evidence pointers

tests/unit/pool-route-get.test.ts, tests/integration/pool-views-signed.test.ts, tests/integration/dashboard-scoped-session-token.test.ts, tests/e2e/dashboard-scoped-session-token-alive.test.ts. To be looked at after the installation on all machines: whether the sum appears and no machine is named as missing.

### Seen before

- **Searched:** every place that asks another machine for the list of machines or for these counts, and the list of questions that may go signed.
- **Found:** the signed way exists and is used by many views. This question was missing from its list.
- **Reused:** the signed way with its own check of who is paired, and the rule that a missing machine gives no sum.
- **Who calls it:** only the route that adds up the counts.

### Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Does the paper claim more than was shown?** The conclusion did, and it is corrected: the machines can now answer each other this question, the sum is complete once all of them run this version, and between two installed machines it has not been tried yet.
- **Is the look after the installation left open?** The answer itself says whether it works. It shows either the sum or the names of the machines that are missing, so a failure cannot pass for a result.
- **Is this the simplest sound way?** Yes. The signed way between machines exists, and this question joins its list. It starts when somebody asks, ends with the sum or the names of missing machines, and keeps the time limit of the other views. Making the tokens of all machines equal would open far more than one question.

### Second-pass review

**Reviewer:** Identity and Security, a session that did not write the change, and Machine Stewardship, on 29 December 2026.

**Verdict:** PASS on the code

1. The first reading asked for one correction: an asking machine without the signed way would still have sent this question with a token. It now refuses before any request, and a case counts the requests that arrive.
2. The second reading passed. Exactly one form of the question is allowed, the plain list of machines is unchanged, and a refusal gives no partial sum and no second try with a token.
3. After the second reading one end-to-end case was added for the same rule. It changes a test file only.
4. This is a reading. The test runs are listed apart.

Tier 1. Runtime file: src/core/poolRouteGet.ts, src/server/poolPeerFetch.ts. Test file: tests/unit/pool-route-get.test.ts, tests/integration/pool-views-signed.test.ts, tests/integration/dashboard-scoped-session-token.test.ts, tests/e2e/dashboard-scoped-session-token-alive.test.ts.

- **Harm removed.** An agent counts how often its old dashboard is still opened, to decide when that page can go. On an agent with several machines the sum never came together: the question went to the other machines with a token they do not accept, or was not asked at all.
- **Smallest change.** This one question is now asked in the signed way that other views between machines already use. One line allows exactly this question, and one check keeps it from ever going out with a token.
- **Left out on purpose.** The general list of machines, which keeps its old way, and every other question between machines.
- **Over-block and under-block.** Over-block and under-block: which question may go signed.
- **Failure.** If a machine does not answer, refuses, or does not know the question, it is named as missing and no sum is shown. There is no second try with a token.
- **Does the server wait?** Nobody waits longer than before. Each machine has the same time limit as in the other views.
- **Layer and authority.** It gives no right to act. A paired machine may read one more thing: days and numbers. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own counts and answers with days and numbers only. A machine with an older version cannot answer this question yet: it is named as missing, and no partial sum is shown.
- **External surfaces.** The answer of the route that adds up the counts. No page changes.
- **Rollback.** Reverting the commit makes the sum unavailable again. The counts on each machine stay.
- LIVE: on with the installation; until every machine runs it, the sum stays unavailable and names the machines that are missing

### Seen before

- **Searched:** every place that asks another machine for the list of machines or for these counts, and the list of questions that may go signed.
- **Found:** the signed way exists and is used by many views. This question was missing from its list.
- **Reused:** the signed way with its own check of who is paired, and the rule that a missing machine gives no sum.
- **Who calls it:** only the route that adds up the counts.

### Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Does the paper claim more than was shown?** The conclusion did, and it is corrected: the machines can now answer each other this question, the sum is complete once all of them run this version, and between two installed machines it has not been tried yet.
- **Is the look after the installation left open?** The answer itself says whether it works. It shows either the sum or the names of the machines that are missing, so a failure cannot pass for a result.
- **Is this the simplest sound way?** Yes. The signed way between machines exists, and this question joins its list. It starts when somebody asks, ends with the sum or the names of missing machines, and keeps the time limit of the other views. Making the tokens of all machines equal would open far more than one question.

### Framework generality

No framework difference. The question goes from server to server.
