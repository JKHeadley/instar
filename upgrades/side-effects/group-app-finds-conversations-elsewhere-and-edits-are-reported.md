# Side-Effects Review — Group: the app finds conversations on your other computers, and abandoned edits are reported

**Version / slug:** `group-app-finds-conversations-elsewhere-and-edits-are-reported`

**Change class:** correction — corrects: observed: on 26 December 2026 the conversation list and the search of the app named computers as not answering although they were running; on 26 December 2026 the watcher for abandoned edits read every one of the work copies as still in use, while 48 copies held edits that nobody had touched for more than two hours; of 39 flags from 14 to 26 December 2026 that said an agent had claimed work it did not do, 36 were wrong — surface: the conversation list, the search and the reading of a conversation in the app and the watcher for abandoned edits and the check that compares what an agent says it has done with the steps of the same turn

1. **Harm, one per member:** (1) The conversation list, the search and the reading of a conversation asked other computers with a key those do not know. The other computers refused, so what is kept there was missing in the app. Seen on a running agent on 26 December 2026. (2) When a session ends in the middle of a change, its unsaved edits stay behind in their copy of the code. The watcher built to report them answered for every copy that its owner was still there, because a preparation step was never run. Counted by hand on 26 December 2026: 48 copies with edits untouched for more than two hours. (3) A check compares what an agent says it has done with the steps of the same turn. When it found no matching step, it wrote that the claim was contradicted. Of 39 such flags read one by one, 36 were wrong, and a signal that is nearly always wrong teaches everybody to ignore it.
2. **Smallest change:** (1) Three reads are entered, with exactly the questions their callers ask, in the existing list of signed reads. (2) The watcher prepares its look, does it in the existing background worker, and hands new finds to one named session, once. (3) No matching step is now called unknown, and the flag is no longer raised.
3. **Left out:** (1) No new way between computers, no new setting and no page; a computer that is off is still named. (2) Nothing in a copy is changed, saved or removed, and the older cleaner of work copies is not touched. (3) The check still runs, still matches steps to claims and still writes its record; old records with a flag stay readable.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The list, the search and the reading of a conversation ask other computers by signed read | group-app-finds-conversations-elsewhere-and-edits-are-reported.md | upgrades/side-effects/app-finds-conversations-elsewhere-and-edits-are-reported.eli16.md |
| The watcher prepares its look, runs it in the existing background worker and hands each new find once to one named session | group-app-finds-conversations-elsewhere-and-edits-are-reported.md | upgrades/side-effects/app-finds-conversations-elsewhere-and-edits-are-reported.eli16.md |
| When no matching step is found, the check records unknown instead of contradicted and raises no flag | group-app-finds-conversations-elsewhere-and-edits-are-reported.md | upgrades/side-effects/app-finds-conversations-elsewhere-and-edits-are-reported.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on a running agent or counted in its records, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A search text with a tab or a line break inside is searched only on this computer; the app names the computers that were not asked. A copy that somebody left alone on purpose for more than twelve hours is named once.
2. **Under-block:** A conversation deleted on another computer can still be shown until the deletion arrives here. Abandoned edits older than 72 hours are counted and not named. Without a named session nothing is reported and nothing is written down. A misspelt name of that session would not be noticed. A claim that is really false is no longer flagged by the check of finished work; it is recorded as unknown. One of the 39 flags had mattered.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority: a read between computers of one agent is now accepted by signature, and who may see a conversation is decided as before. The watcher only reports. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The read marks and the pins work on the rows that remain; the signed read itself is unchanged. The cleaner of work copies uses the same background worker; its own pass is unchanged, and both only read. No reader of the answer acts on the flag; they count it and show it.
6. **External surfaces:** the answers of three existing reads contain rows, hits and messages from computers that were refused before; their form does not change; the status of the watcher shows its last look and says that it does not know before the first one; a find goes to a session and no longer to the owner; the page of old flags shows them as before, and no new ones are added.
7. **Multi-machine posture:** the three reads go between computers of one agent, and one that still runs the older version is shown as not answering for them; each computer looks for abandoned edits in its own copies and tells a session on the same computer; the check of claims looks only at its own sessions.
8. **Rollback cost:** revert the commit, or one member's files. No migration; old records with a flag stay readable.

## Framework generality

The app's conversation reads, the watcher for abandoned edits and the check of finished work do not depend on the engine: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: one hourly look replaces one every ten minutes; no job is added.

## Tests

- The conversations on other computers: two made-up computers with different keys; the search by words and by meaning, the list and the opening of a conversation fail without the change and work with it. In the first run one case of the search by meaning was red, because its made-up message was too short; with a longer one its file passes.
- The watcher for abandoned edits: nine planned cases on a real small repository fail without the change and pass with it. An earlier full run had five red cases, all from the tests; they were put right and the whole list ran again.
- The check of finished work: eight planned cases fail without the change and pass with it, two of them through the server. A real match still counts as confirmed.

## 6b. Operator-surface quality

One new message to a session; no new page or button.

## 6c. Delight the user

Conversations kept on another running computer appear and open in the app, abandoned edits reach a session that can look after them, and a claim without a matching step is recorded as unknown.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One hourly look in the background replaces the look the server did every ten minutes; no second one starts while one is running, and a message that was not taken is offered again at the next look. A signed read that is refused is not asked again with the key.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, all three runs completed; every point is answered in the member's record: one run for the conversations on other computers, 113 standards, four possible points, answered in the record, one run for the watcher for abandoned edits, 113 standards, five possible points, answered in the record, one run for the check of finished work, 113 standards, two possible points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The app finds and opens conversations that are kept on another computer

- **Harm:** Each computer of an agent has its own key. The conversation list, the search and the reading of a conversation still sent the key of the asking computer to the others. They refused it, or it was not sent at all. Seen on a running agent on 26 December 2026: the search named every other computer as failed, and the list gave a refused key and a refused address as reasons. What is kept on another computer was missing in the app.
- **Smallest change:** Three reads are entered, with exactly the questions their callers ask, in the existing list of signed reads. The two functions that ask the other computers use the check that belongs to it.
- **Left out on purpose:** No new way between computers, no new setting, no page. The other uses of the old address check stay. A computer that is off is still named.

### Summary of the change

ROUTES in poolRouteGet gets the list, the search and the message page, each with required and optional query rules built from the existing patterns for references, readers and conversation keys. fetchPeers and searchPeers use peerReadAllowed. deletedAppConversation drops app rows and hits whose conversation is tombstoned here.

### Decision-point inventory

A search text with a tab or a line break inside is refused by the signed read; the app then names the computers it did not search. A conversation this computer does not know at all is shown, as before; only one it knows as deleted is dropped.

### 1. Over-block

A search text with a tab or a line break inside is searched only on this computer.

### 2. Under-block

A conversation deleted on a computer that this one has not heard from yet can still be shown until the deletion arrives.

### 3. Level-of-abstraction fit

Simplest sound route: The rule stands in the one list of signed reads that both the asking and the answering side use.

### Framework generality

A computer proves who it is by its signature. A key that only one computer knows proves nothing to another.

### 4. Signal and authority

A read between computers of one agent that was refused is now allowed by signature. Who may see a conversation is decided on the asking computer as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The read marks and the pins work on the rows that remain. The tree of conversations uses the rows it is given. The signed read itself is unchanged.

### 6. External surfaces

The answers of three existing reads contain more: rows, hits and messages from computers that were refused before. Their form does not change.

### 7. Multi-machine posture

This is about agents on several computers. On a single computer nothing changes. While one computer still runs the older version, the newer one shows it as not answering for these three reads; that ends with its update.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The app reaches the conversations on all computers of the agent that run and are updated. Seen on a running agent on 26 December 2026: the search and the list of the app named other running computers as failed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop, no timer and no new question.

### Evidence pointers

tests/unit/pool-route-get.test.ts, tests/integration/conversation-search.test.ts. Seen on a running agent on 26 December 2026: the search and the list of the app named other running computers as failed.

### Seen before

- **Searched:** how the other pages of the app read from other computers.
- **Found:** a signed read exists and carries many of them. These three were not in its list, so they went out with the key of the asking computer.
- **Changed:** they are in the list now. A signed read that is refused is not tried again with the key.

### Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **A search text with a tab or a line break inside is refused by the signed read.** The rule for such texts is the one the signed reads already had, and the answering computer refuses the same forms. Such a search is not lost: this computer is searched, and the app names the computers that were not. Before this change no search at all reached them. Widening the rule for one read would be a second rule beside the first.
- **A team member does not reach other computers.** That is older than this change and stays on purpose. A conversation is shared by the record of the computer that keeps it. Letting a team member read across computers would be a new permission and needs its own decision; this change repairs a read of the owner.
- **A conversation still needs its computer to be running.** True, and named in the text: a computer that is off is shown as not answering. Copying all conversations to every computer is another matter and is not claimed here.
- **No proof yet on running computers.** Right. The run of the tests uses two real servers with different keys on one computer. The look at a running agent is owed after the installation: a search in the app must find a message that is kept only on another computer. Until then the record claims the tested behaviour only.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Two other sessions read the scope and the code on their own.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The three entries hold exactly the questions the callers build. A question with scope=pool is refused on both sides, so a computer never passes a question on.
2. The two functions ask peerReadAllowed, which stands before the signed read everywhere else. A refused signed read raises an error and is not repeated with the key.
3. A team member never reaches the part that asks other computers. Two cases count the requests: none.
4. A conversation deleted here is dropped from rows and hits before they are sorted and counted. An unknown one stays, under the existing permission check.
5. The forms were compared with a real list: every row and every message fitted.
6. Limit: a search text with a tab or a line break inside reaches only this computer.

Tier 1. Runtime file: src/core/poolRouteGet.ts, src/server/mobileConversationRoutes.ts, src/server/mobileConversationSearchRoutes.ts. Test file: tests/unit/pool-route-get.test.ts, tests/integration/conversation-search.test.ts.

- **Harm removed.** Each computer of an agent has its own key. The conversation list, the search and the reading of a conversation still sent the key of the asking computer to the others. They refused it, or it was not sent at all. Seen on a running agent on 26 December 2026: the search named every other computer as failed, and the list gave a refused key and a refused address as reasons. What is kept on another computer was missing in the app.
- **Smallest change.** Three reads are entered, with exactly the questions their callers ask, in the existing list of signed reads. The two functions that ask the other computers use the check that belongs to it.
- **Left out on purpose.** No new way between computers, no new setting, no page. The other uses of the old address check stay. A computer that is off is still named.
- **Over-block and under-block.** A question with an unknown form is refused, also if a later version of the app should ask it before it is entered in the list.
- **Failure.** If a computer does not answer or refuses, the answer names it as failed, as before. What is kept here is shown.
- **Does the server wait?** No longer than before. The time limits and size limits of both functions stay.
- **Layer and authority.** A read between computers of one agent that was refused is now allowed by signature. Who may see a conversation is decided on the asking computer as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about agents on several computers. On a single computer nothing changes. While one computer still runs the older version, the newer one shows it as not answering for these three reads; that ends with its update.
- **External surfaces.** The answers of three existing reads contain more: rows, hits and messages from computers that were refused before. Their form does not change.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** how the other pages of the app read from other computers.
- **Found:** a signed read exists and carries many of them. These three were not in its list, so they went out with the key of the asking computer.
- **Changed:** they are in the list now. A signed read that is refused is not tried again with the key.

### Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **A search text with a tab or a line break inside is refused by the signed read.** The rule for such texts is the one the signed reads already had, and the answering computer refuses the same forms. Such a search is not lost: this computer is searched, and the app names the computers that were not. Before this change no search at all reached them. Widening the rule for one read would be a second rule beside the first.
- **A team member does not reach other computers.** That is older than this change and stays on purpose. A conversation is shared by the record of the computer that keeps it. Letting a team member read across computers would be a new permission and needs its own decision; this change repairs a read of the owner.
- **A conversation still needs its computer to be running.** True, and named in the text: a computer that is off is shown as not answering. Copying all conversations to every computer is another matter and is not claimed here.
- **No proof yet on running computers.** Right. The run of the tests uses two real servers with different keys on one computer. The look at a running agent is owed after the installation: a search in the app must find a message that is kept only on another computer. Until then the record claims the tested behaviour only.

### Framework generality

A computer proves who it is by its signature. A key that only one computer knows proves nothing to another.

## Member: Edits that a session left behind are reported again

- **Harm:** An agent works in separate copies of the code. When a session ends in the middle, its edits stay behind unsaved. A watcher was built to report that. On 26 December 2026 it answered for every one of 83 copies that the owner was still there, because a preparation step was never run. By hand, 48 copies held edits untouched for more than two hours, 30 of them for more than a week.
- **Smallest change:** The watcher prepares its look, does it in the existing background worker, and hands new finds to one named session, once.
- **Left out on purpose:** Nothing in a copy is changed, saved or removed. The setting that would write a patch file stays off. The older cleaner of work copies is not touched.

### Summary of the change

The pass moves into the existing worktree worker with deferSurface: it returns candidates and writes nothing. The main thread sends one grouped handoff and records an event with deliveredTo only when the router has taken it. Quiet time has a floor of twelve hours.

### Decision-point inventory

An earlier full run of this change had five red cases, all from the tests: a temporary folder that is a link on the test computer, and an older case without a named reader. Both test files were put right and the whole list ran again on the final version. The check of the package then found two error branches that nobody would have seen; they now write a line into the server log. Without a named reader the watcher keeps its finds to itself and writes nothing down, so the first reader gets them all. That is on purpose: a line in a file nobody reads was the fault before.

### 1. Over-block

A copy left on purpose is named once.

### 2. Under-block

Edits older than 72 hours at the first look are counted and not named. A session in another folder that edits a copy from outside is not seen as its owner; the twelve hours cover that. A copy in which files were only deleted has no last edit and is named at once. Only copies in the ordinary folder for them are looked at.

### 3. Level-of-abstraction fit

Simplest sound route: The look stands in the worker that already evaluates the same copies, the decision to report in the watcher, the sending in the ordinary message router.

### Framework generality

A watcher that can never report looks the same as one that has nothing to report. The failure is now visible in its status, and a find counts as reported only when somebody has received it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The cleaner of work copies uses the same worker code; its own pass is unchanged. The two can run at the same time and only read.

### 6. External surfaces

No page changes. The status shows the last look, and says that it does not know before the first one. The notice to the owner that this watcher could have raised is gone; the find goes to a session.

### 7. Multi-machine posture

Each computer looks at its own copies and tells a session on the same computer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Abandoned edits are found and handed over once. The first real handover is still to be shown after the installation. 26 December 2026, on a running agent: 83 of 83 copies read as in use. The same minute by hand: 48 copies with edits quiet for more than two hours.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds one hourly look in the background, with no second one while one is running, and replaces the look the server did every ten minutes.

### Evidence pointers

tests/unit/OrphanedWorkSentinel.test.ts, tests/unit/orphanedWorkGit.test.ts. 26 December 2026, on a running agent: 83 of 83 copies read as in use. The same minute by hand: 48 copies with edits quiet for more than two hours.

### Seen before

- **Searched:** the watcher, the cleaner it borrows its signals from, the background worker of the cleaner, and the road by which sessions send each other messages.
- **Found:** the cleaner counts a copy as in use until an index of links has been built. Only the cleaner built it, the watcher never did.
- **Changed:** the watcher prepares its own look. The index protects a removal, which the watcher never does, so it gets an empty one.

### Constitution check

One completed run, 113 standards, five possible points, answered here; the code stays, the conclusion was already worded with its limit.

- **Twelve hours as a floor:** a session here often edits a copy from another folder, so an ended process does not prove that nobody works on it. Twelve hours is longer than such a pause and shorter than the time after which old copies are cleaned up. Judgment comes afterwards: the reader decides what to do with each copy.
- **Three days as a ceiling:** older copies are not forgotten. Their number stands in every message, and the session that cleans up copies goes through them on its own list. Without the ceiling the first message would consist of them and hide the fresh ones.
- **Close the loop:** the message goes through the ordinary handoff, which keeps what is still open for the session that received it. A copy whose edits change is reported again. The status goes on counting every copy with abandoned edits, reported or not.
- **Verify the state:** right as a limit. Delivered means here that the message service has taken the message and delivers it itself. A misspelt name of the reader would not be noticed. The first real message is therefore looked at together with the reader.
- **Evidence for a repair:** the conclusion says that the first real handover is still to be shown after the installation. It counts as done only then.

After this run one point of a code reader was built in: the status shows the last look of the background worker instead of a look of its own that always said in use.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session. It gave the order and read three versions; Codex Builder One and Two wrote the code. In the last version the reviewer corrected two places and added their cases; those are read by No Security Stalls. Disk Steward read the meaning: PASS.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The first version recorded a find inside the worker, before anything was sent. A failed message would never have been repeated. The worker now writes nothing.
2. Without a named reader nothing counts as reported.
3. A failed listing of the copies was an empty list that looked healthy. It now comes back as a failure and stands in the status.
4. The first look was an hour after each start. With hourly installations it would never have run. It now runs after five minutes.
5. Copies older than 72 hours would have been the whole first message. They are only counted, and the count alone sends no message.
6. Limit: a person who leaves a copy alone on purpose for twelve hours is named once.
7. No Security Stalls found that the status went on saying that nothing is abandoned, because it looked for itself without the preparation. It now shows the last look of the worker.

Tier 1. Runtime file: src/commands/server.ts, src/core/types.ts, src/monitoring/OrphanedWorkSentinel.ts, src/monitoring/agentWorktreeEvaluationJob.ts, src/monitoring/orphanedWorkGit.ts. Test file: tests/unit/OrphanedWorkSentinel.test.ts, tests/unit/orphanedWorkGit.test.ts.

- **Harm removed.** An agent works in separate copies of the code. When a session ends in the middle, its edits stay behind unsaved. A watcher was built to report that. On 26 December 2026 it answered for every one of 83 copies that the owner was still there, because a preparation step was never run. By hand, 48 copies held edits untouched for more than two hours, 30 of them for more than a week.
- **Smallest change.** The watcher prepares its look, does it in the existing background worker, and hands new finds to one named session, once.
- **Left out on purpose.** Nothing in a copy is changed, saved or removed. The setting that would write a patch file stays off. The older cleaner of work copies is not touched.
- **Over-block and under-block.** A copy that somebody left alone on purpose for more than twelve hours is named once. If its edits change and then rest again, it is named again.
- **Failure.** If the look fails, the status of the watcher says so and nothing is recorded as reported.
- **Does the server wait?** No. The look runs in a background worker and not in the server.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer looks at its own copies and tells a session on the same computer.
- **External surfaces.** No page changes. The status shows the last look, and says that it does not know before the first one. The notice to the owner that this watcher could have raised is gone; the find goes to a session.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the watcher, the cleaner it borrows its signals from, the background worker of the cleaner, and the road by which sessions send each other messages.
- **Found:** the cleaner counts a copy as in use until an index of links has been built. Only the cleaner built it, the watcher never did.
- **Changed:** the watcher prepares its own look. The index protects a removal, which the watcher never does, so it gets an empty one.

### Constitution check

One completed run, 113 standards, five possible points, answered here; the code stays, the conclusion was already worded with its limit.

- **Twelve hours as a floor:** a session here often edits a copy from another folder, so an ended process does not prove that nobody works on it. Twelve hours is longer than such a pause and shorter than the time after which old copies are cleaned up. Judgment comes afterwards: the reader decides what to do with each copy.
- **Three days as a ceiling:** older copies are not forgotten. Their number stands in every message, and the session that cleans up copies goes through them on its own list. Without the ceiling the first message would consist of them and hide the fresh ones.
- **Close the loop:** the message goes through the ordinary handoff, which keeps what is still open for the session that received it. A copy whose edits change is reported again. The status goes on counting every copy with abandoned edits, reported or not.
- **Verify the state:** right as a limit. Delivered means here that the message service has taken the message and delivers it itself. A misspelt name of the reader would not be noticed. The first real message is therefore looked at together with the reader.
- **Evidence for a repair:** the conclusion says that the first real handover is still to be shown after the installation. It counts as done only then.

After this run one point of a code reader was built in: the status shows the last look of the background worker instead of a look of its own that always said in use.

### Framework generality

A watcher that can never report looks the same as one that has nothing to report. The failure is now visible in its status, and a find counts as reported only when somebody has received it.

## Member: A missing record no longer counts as a false claim

- **Harm:** A check compares what an agent says it has done with the steps of the same turn. When it found no matching step, it wrote that the claim was contradicted. Of 39 judgeable flags from 14 to 26 December 2026, read one by one, 36 were wrong, two were minor and one mattered. A signal that is wrong nine times out of ten teaches everybody to ignore it.
- **Smallest change:** No matching step is now called unknown. The flag is no longer raised.
- **Left out on purpose:** The check still runs, still matches steps to claims, and still writes its record. Old records with a flag stay readable. Nothing was ever held back because of this flag, and that stays so.

### Summary of the change

decideVerdict returns uncorroborated-unknown when nothing matches. observe prefers an unknown clause over a supported one and always records flagged false. The old value stays in the type, because old rows are read.

### Decision-point inventory

One flag of the 39 mattered, and two were minor. Those would no longer be raised. That is the price of taking away 36 wrong ones.

### 1. Over-block

None. The check never blocks.

### 2. Under-block

A claim that is really false is no longer flagged by this check. It is recorded as unknown.

### 3. Level-of-abstraction fit

Simplest sound route: The verdict is decided where the evidence is compared. The readers of the record are unchanged.

### Framework generality

Finding nothing is not finding the opposite. The check sees one turn and the kinds of steps it knows; a claim it cannot match may still be true.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check that looks for unfinished work before a session ends is separate and unchanged, and so are open promises and message delivery.

### 6. External surfaces

The page that shows old flags still shows them. No new ones are added. The number of flagged turns stays where it is and from now on means before this change.

### 7. Multi-machine posture

Each computer checks its own sessions. Nothing is sent between them.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The record now says only what the check can know. Of 39 judgeable whole messages sampled across 14 to 26 December 2026 (UTC), 36 flags were wrong, two were minor and one mattered. Coverage was incomplete on 23 to 25 December.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/turn-evidence-completion-verifier.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-class-review-verify-done-lifecycle.test.ts. Of 39 judgeable whole messages sampled across 14 to 26 December 2026 (UTC), 36 flags were wrong, two were minor and one mattered. Coverage was incomplete on 23 to 25 December.

### Seen before

- **Searched:** the check, everything that reads its answer, both of its logs, and the page that shows old flags.
- **Found:** no reader acts on the flag. It is counted and shown.
- **Changed:** one file of the program, four lines fewer than before.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays.

- **Observability:** the count that tells something is the count of each verdict, and it goes on: unknown and confirmed are counted for every message and stand in the same record. The number of flagged turns stays readable for the time before this change, and the overview says so. A counter that was wrong 36 times in 39 did not detect false claims before either.
- **Judgment within floors:** right that one flag mattered, and the overview names it. This check has no way to tell that one from the others: it sees the steps of one turn. Nothing is thrown away, because the claim and its unknown verdict stay in the record, where a later reader with more of the facts can work with them. Comparing a statement with the facts while it is being written is tried separately, and the wish behind it stays open.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session. It gave the order and read the code; Codex Builder Two wrote it. No Security Stalls read the code on its own: PASS on fa3cf900. Simplify read the meaning, PASS, and had found two tests outside the first patch that still expected the flag.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. No reader of the answer acts on the flag. They count it and show it.
2. With two claims in one message the unmatched one is recorded, not the confirmed one.
3. The old value stays in the type and in the display, because older rows carry it.
4. The one flag that mattered would no longer be raised. That is named in the overview.

Tier 1. Runtime file: src/monitoring/CompletionClaimVerifier.ts. Test file: tests/unit/turn-evidence-completion-verifier.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-class-review-verify-done-lifecycle.test.ts.

- **Harm removed.** A check compares what an agent says it has done with the steps of the same turn. When it found no matching step, it wrote that the claim was contradicted. Of 39 judgeable flags from 14 to 26 December 2026, read one by one, 36 were wrong, two were minor and one mattered. A signal that is wrong nine times out of ten teaches everybody to ignore it.
- **Smallest change.** No matching step is now called unknown. The flag is no longer raised.
- **Left out on purpose.** The check still runs, still matches steps to claims, and still writes its record. Old records with a flag stay readable. Nothing was ever held back because of this flag, and that stays so.
- **Over-block and under-block.** Nothing is stopped by this check, before or after.
- **Failure.** If the check itself fails, it says so as before and the message goes out.
- **Does the server wait?** No. The check runs after the answer.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer checks its own sessions. Nothing is sent between them.
- **External surfaces.** The page that shows old flags still shows them. No new ones are added. The number of flagged turns stays where it is and from now on means before this change.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the check, everything that reads its answer, both of its logs, and the page that shows old flags.
- **Found:** no reader acts on the flag. It is counted and shown.
- **Changed:** one file of the program, four lines fewer than before.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays.

- **Observability:** the count that tells something is the count of each verdict, and it goes on: unknown and confirmed are counted for every message and stand in the same record. The number of flagged turns stays readable for the time before this change, and the overview says so. A counter that was wrong 36 times in 39 did not detect false claims before either.
- **Judgment within floors:** right that one flag mattered, and the overview names it. This check has no way to tell that one from the others: it sees the steps of one turn. Nothing is thrown away, because the claim and its unknown verdict stay in the record, where a later reader with more of the facts can work with them. Comparing a statement with the facts while it is being written is tried separately, and the wish behind it stays open.

### Framework generality

Finding nothing is not finding the opposite. The check sees one turn and the kinds of steps it knows; a claim it cannot match may still be true.
