# Side-Effects Review — Group: a note about waiting comes only after ten minutes, answered questions are done, and the list of orders names the open ones

**Version / slug:** `group-notes-and-lists-name-only-what-is-open`

**Change class:** correction — corrects: observed: between 20 November and 26 December 2026 thirty notes "still being worked on" were sent although the answer followed within ten minutes of the message; on 26 December 2026 the daily list of orders named six orders as needing their giver although all six were delivered and closed; on 26 December 2026 a question answered in the conversation within a minute was reported to the lead session as a stuck request — surface: the note a waiting person gets in the conversation and the daily list a session gets of the orders it gave and the open requests in the record and in the daily summary

1. **Harm, one per member:** (1) About two minutes after a message people were told "It's still being worked on", and 30 times between 20 November and 26 December 2026 the answer came within ten minutes of the message anyway. Each of these notes was one more message that said nothing new. (2) Once a day a session gets a list of the orders it gave that need it. On 26 December 2026 that list named six orders as needing their giver; all six were delivered and closed. An order that its receiver closed is left out only when the closing is signed, and 28 of 47 closings were not. (3) On 26 December 2026 a question the owner had asked, answered in the same conversation within a minute, was reported to the lead session as a stuck request. Pure questions with an answer stood as open.
2. **Smallest change:** (1) Only this one kind of note waits ten minutes from the arrival of the message. One minute without a session counts as stopped, so a stop in between is told and not lost. (2) An unsigned delivery counts as the act of the receiver and is not listed. The line that asks to close each order appears only when an open one is in the list. The subject says daily list, and each line carries the first words of its order. (3) The review that runs anyway also reads what the agent wrote after a question. The same judge decides, with one rule more.
3. **Left out:** (1) Every other note keeps its two minutes, the words of all notes, how a silence is judged, the pauses between two judgments, the switches, and who gets a note. (2) No check who closed an order and no change to the notice a receiver gets. A delivery signed by somebody else, and an unsigned withdrawal or new date, stay in the list. (3) No new kind of request, no list, route, switch or migration. In doubt a request stays open, also most messages that hold a question and a wish.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The note that work goes on is sent only when a message has waited ten minutes | group-notes-and-lists-name-only-what-is-open.md | upgrades/side-effects/notes-and-lists-name-only-what-is-open.eli16.md |
| An order finished without a name in its closing no longer looks like the act of a stranger | group-notes-and-lists-name-only-what-is-open.md | upgrades/side-effects/notes-and-lists-name-only-what-is-open.eli16.md |
| A request that only wants to know something is finished by the message that answers it | group-notes-and-lists-name-only-what-is-open.md | upgrades/side-effects/notes-and-lists-name-only-what-is-open.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was counted or seen on running machines, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** The note "still being worked on" comes later; nothing else is held back. A question may be called finished although the person expected more; when they ask again it is open again.
2. **Under-block:** A session that lives but is stuck is found at the next judgment, not at once, as before. Somebody else who finishes an order and leaves no name is no longer shown; before, that could not be told apart from the receiver either. A question without a question mark, a very long one, and one answered after more than a day stay open.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A standby line that was already sent still counts as told. The list is still made once a day by the pass that exists. The review of requests uses the same daily budget of judgments as before.
6. **External surfaces:** the conversation gets fewer notes that work goes on; the letter with the daily list has another subject and shows the first words of each order; the daily summary and the letter about stuck requests no longer name questions that were answered.
7. **Multi-machine posture:** each machine decides about the notes for the conversations it holds; the machine that holds the lead checks the requests, as before, and each list of orders is made where it was made before. No record changes its form.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Nothing is stored in a new form.

## Framework generality

All three rules are in the server and look at messages, times and records, never at the engine: the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The note: without the change exactly the fifteen planned cases of 79 fail. With it, joined with the main branch of 26 December, 577 unit, 17 integration and 10 end-to-end cases pass, none skipped.
- The list of orders: without the change exactly the five planned cases fail. With it, joined with the main branch of 26 December, 1,276 unit, 191 integration and 104 end-to-end cases pass.
- Answered questions: without the change exactly the two planned cases fail. With it, joined with the main branch of 26 December, 654 unit, 29 integration and 5 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new text for a person and no new button.

## 6c. Delight the user

A person gets one message less when the answer is on its way, and what is finished no longer asks for attention.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A new reply of the agent in the day after a question can cause one more judgment of that request, at most five, inside the same daily budget.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the note, 113 standards, three possible points, answered; one sentence was corrected, one run for the list of orders, five possible points, each answered in the record; the specification was corrected because of it, one run for the answered questions, three possible points, each answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: "It's still being worked on" comes after ten minutes, not after two

- **Harm:** seen between 20 November and 26 December 2026: about two minutes after a message people were told "It's still being worked on", and 30 times the answer came within ten minutes of the message anyway. Each of these notes was one more message that said nothing new.
- **Smallest change:** only this one kind of note waits ten minutes from the arrival of the message. One minute without a session counts as stopped, so a stop in between is told and not lost.
- **Left out on purpose:** every other note keeps its two minutes, the words of all notes, how a silence is judged, the pauses between two judgments, the switches, and who gets a note.

### Summary of the change

One kind of note later, one minute without a session counts as stopped. Tier 1, the lightest of the review levels: it changes when a note is sent, loses no message, and going back undoes it.

### Decision-point inventory

One: when a working session is told about. It is decided by the age of the message and by whether the session lives, both plain facts, not by a model.

### 1. Over-block

The note "still being worked on" comes later. Nothing else is held back.

### 2. Under-block

A session that lives but is stuck is found at the next judgment, not at once. That was so before as well; only the early note is missing now.

### 3. Level-of-abstraction fit

Simplest sound route: the watcher already knows the arrival of each message, the judgment and the session, so the wait is decided there. The words and the judge do not have to know it.

### Framework generality

The rule is in the server and looks only at how long a message waits and whether its session lives. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A standby line that was already sent still counts as told. A note that is on its way when the change is installed is carried to its end by its record.

### 6. External surfaces

The conversation in Telegram, Slack or the app: fewer notes. No page, button or word changes.

### 7. Multi-machine posture

Each machine decides for the conversations it holds, as before. Nothing new is sent to another machine. The ten minutes count from the arrival of the message, so they also hold after a restart.

### 8. Rollback cost

Go back to the earlier version. Nothing is stored in a new form.

### Conclusion

A note that was often followed by the answer within minutes is now sent only when the wait is really long. What a person must know, that a session stopped, still reaches them. Counted in the delivery record between 20 November and 26 December 2026: 30 notes of this kind were followed by the answer within ten minutes of the message.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The existing sweep looks again until the message is answered or told; the list of missing sessions is emptied when a session is back.

### Evidence pointers

tests/unit/neverSilent-watcher.test.ts, tests/unit/neverSilent-notice-delivery.test.ts. Counted in the delivery record between 20 November and 26 December 2026: 30 notes of this kind were followed by the answer within ten minutes of the message.

### Seen before

- **Searched:** every place that sends such a note, the store that remembers what was told, the judgment and its pauses, the design, the tests and open pull requests.
- **Found:** the two minutes were a default of our own design, not a wish of a person. The design is corrected in the same commit, only for this kind.
- **Found in the design of the pauses:** while a judgment is kept, a session that ended was still called working. Without a repair a stop between minute two and ten would have been told late or wrongly.
- **Reused:** the sweep that looks again every few seconds, the record of what was told, the existing words for a stopped session. No new store, timer or message.
- **Honest limits:** a stop is told about one minute later than it happens. A session that runs on but got stuck is found at the next judgment, up to some minutes later. The minute without a session is counted in memory, so a restart of the server begins it again.
- **Found by the reader and repaired:** the first form still sent "being worked on" when the session had just disappeared at minute ten.

### Constitution check

One completed run, 113 standards, three possible points, answered.

- **Is ten minutes a floor where judgment should decide?** It holds back only the sentence that nothing is wrong. The judgment still runs at two minutes, and every cause it finds is told at once. The agent itself can write an earlier word about long work at any time; this note only stands in when it does not.
- **Is one minute without a session proof that it stopped?** Not proof, a limit. Before, a missing session was called stopped at the first look; the minute is there so that a short restart is not. If a restart takes longer, the person hears that the session stopped, and the message stays open until it is answered.
- **Does the count carry the claim?** The sentence was too wide and is corrected. What was counted: 30 notes of this kind were followed by the answer within ten minutes of the message. How long before the answer each note came is not claimed.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

**Found in reading and repaired:** between two judgments the kept one was used also when the session was gone. A session that disappeared shortly before minute ten would have been called "still being worked on". Now the note needs a living session, and one minute without one counts as stopped.

**Looked at and accepted:** nothing is marked as told before minute ten; the ten minutes count from the arrival of the message; a single missing look, as in a restart, does no harm; every other note keeps its deadline. A stop is told about a minute later, and a living but stuck session at the next judgment: both stand openly in the design.

Tier 1. Runtime file: src/monitoring/neverSilent/NeverSilentWatcher.ts. Test file: tests/unit/neverSilent-watcher.test.ts, tests/unit/neverSilent-notice-delivery.test.ts.

- **Harm removed.** Seen between 20 November and 26 December 2026: about two minutes after a message people were told "It's still being worked on", and 30 times the answer came within ten minutes of the message anyway. Each of these notes was one more message that said nothing new.
- **Smallest change.** Only this one kind of note waits ten minutes from the arrival of the message. One minute without a session counts as stopped, so a stop in between is told and not lost.
- **Left out on purpose.** Every other note keeps its two minutes, the words of all notes, how a silence is judged, the pauses between two judgments, the switches, and who gets a note.
- **Over-block and under-block.** Over-block: a note about a session that works longer comes eight minutes later than before. Under-block: a stop could be hidden by the wait; the minute without a session closes that, and tests show it for several minutes in between.
- **Failure.** If the notice cannot be sent, it is tried again through its record, as before. If the server restarts, the ten minutes still count from the message, and the minute without a session begins again.
- **Does the server wait?** No person waits longer for an answer. One kind of note waits ten minutes instead of two.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine decides for the conversations it holds, as before. Nothing new is sent to another machine. The ten minutes count from the arrival of the message, so they also hold after a restart.
- **External surfaces.** The conversation in Telegram, Slack or the app: fewer notes. No page, button or word changes.
- **Rollback.** Go back to the earlier version. Nothing is stored in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that sends such a note, the store that remembers what was told, the judgment and its pauses, the design, the tests and open pull requests.
- **Found:** the two minutes were a default of our own design, not a wish of a person. The design is corrected in the same commit, only for this kind.
- **Found in the design of the pauses:** while a judgment is kept, a session that ended was still called working. Without a repair a stop between minute two and ten would have been told late or wrongly.
- **Reused:** the sweep that looks again every few seconds, the record of what was told, the existing words for a stopped session. No new store, timer or message.
- **Honest limits:** a stop is told about one minute later than it happens. A session that runs on but got stuck is found at the next judgment, up to some minutes later. The minute without a session is counted in memory, so a restart of the server begins it again.
- **Found by the reader and repaired:** the first form still sent "being worked on" when the session had just disappeared at minute ten.

### Constitution check

One completed run, 113 standards, three possible points, answered.

- **Is ten minutes a floor where judgment should decide?** It holds back only the sentence that nothing is wrong. The judgment still runs at two minutes, and every cause it finds is told at once. The agent itself can write an earlier word about long work at any time; this note only stands in when it does not.
- **Is one minute without a session proof that it stopped?** Not proof, a limit. Before, a missing session was called stopped at the first look; the minute is there so that a short restart is not. If a restart takes longer, the person hears that the session stopped, and the message stays open until it is answered.
- **Does the count carry the claim?** The sentence was too wide and is corrected. What was counted: 30 notes of this kind were followed by the answer within ten minutes of the message. How long before the answer each note came is not claimed.

### Framework generality

The rule is in the server and looks only at how long a message waits and whether its session lives. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

## Member: The list of given orders names only those that need their giver

- **Harm:** Once a day a session gets a list of the orders it gave that need it. On 26 December 2026 that list named six orders as needing their giver; all six were delivered and closed. An order that its receiver closed is left out only when the closing is signed, and 28 of 47 closings were not.
- **Smallest change:** An unsigned delivery now counts as the receiver's own and is not listed. The line that asks to close each order appears only when an open one is in the list. The subject says daily list, because it can come in the evening, and each line carries the first words of its order.
- **Left out on purpose:** No check who closed an order and no change to the notice a receiver gets. A delivery signed by somebody else, and an unsigned withdrawal or new date, stay in the list.

### Summary of the change

buildIssuerDigest skips a delivery whose actor names neither a conversation nor a session. renderIssuerDigest adds the first twelve words of the order, fenced, to the lines that had only an id, and prints the closing line only with a late or an often moved order. The subject says daily list.

### Decision-point inventory

One: does a delivery name who made it? No: it is the receiver's own. Yes: as before.

### 1. Over-block

Nothing is refused. Not shown any more: somebody else who finishes an order and leaves no name. Before, such an act stood in the list, but so did every ordinary closing without a name, and the two looked the same. The order itself still says who closed it, when it is known, and with what evidence.

### 2. Under-block

A receiver that withdraws or moves its order without a name still appears as somebody else. That is on purpose: a stranger doing the same would be news.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that already leaves out the receiver's own acts.

### Framework generality

Orders are the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The list only informs. It closes nothing, refuses nothing and starts nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call.

### 5. Interactions

The list is built from the stored orders as before; a failed send is counted and tried again as before. The same list is what GET /follow-through/digest returns, so both say the same. The specification docs/specs/orders-come-back.md and its short version are corrected in the same change.

### 6. External surfaces

An internal letter between sessions of one agent. No person gets it.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The computer that holds the lead builds and sends the list, as before. No record changes its form. An older computer in the lead sends the old wording.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

The list names what is late, moved or done by somebody else, and says what each order is about. The tests build the list from real orders: a delivery without a name lists nothing; a delivery signed by another session or conversation is listed; an unsigned withdrawal and an unsigned new date are listed; each line carries the first twelve words behind the fence; the closing line is there with a late or an often moved order and missing without one. The pass and the server test send the list once a day under its new subject.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added. The list is sent at most once a day to each session, as before.

### Evidence pointers

tests/unit/orders-model.test.ts, tests/unit/orders-pass.test.ts, tests/e2e/orders-come-back-alive.test.ts. The tests build the list from real orders: a delivery without a name lists nothing; a delivery signed by another session or conversation is listed; an unsigned withdrawal and an unsigned new date are listed; each line carries the first twelve words behind the fence; the closing line is there with a late or an often moved order and missing without one. The pass and the server test send the list once a day under its new subject.

### Seen before

- **Searched:** the earlier changes to orders and their daily list, and the changes in work on the same files.
- **Found:** the list came with the orders themselves; later changes sent it also to a session whose name is not proven, and kept orders read out of letters away from it. None of them looks at a delivery without a name. Nobody else works on these files.
- **Changed:** one condition and the wording of the existing list. No new list was built.

### Constitution check

One completed run, five points, each answered here. The specification was corrected because of it; the code stays.

- **A document may not assert what it cannot keep current (the specification would be wrong):** right. This change corrects the sentence about who is listed and the name of the list, in the specification and in its short version.
- **Verify the state, not its symbol (a missing name is taken as the receiver):** it is an assumption, not proof, and this record says so. The order keeps its own history, where the closing still stands without a name. The count speaks for it: 28 of 47 closings had no name, and all six in that evening's list were the receiver's.
- **Judgment within floors (twelve words may leave out what matters):** the words are there to recognise the order. The whole text is one read away by its number, and a late order still shows its full text in the list.
- **Judgment within floors (once a day):** the rule exists already and is not touched.
- **Least revelation (the text of an order in a list to a session whose name is not proven):** the list already carried the full text of every late order to the same session of the same agent. No new reader is added.

### Second-pass review

**Reviewer:** No Security Stalls

PASS by No Security Stalls (ddd36d82, 26 December) on red 175a18e8 and fix 9b771c07: only an unsigned delivery goes quiet; a signed one by somebody else and an unsigned withdrawal or new date stay visible; the text of the order goes through the same fence. Asked for two lines in this record: what is no longer shown, and that the specification would say something else; the specification is corrected instead.

Carried by the same reader to red 8606d795 and fix f8d21198 (df436143): every added and removed line is the same.

Tier 1. Runtime file: src/orders/orderModel.ts, src/orders/FollowThroughPass.ts. Test file: tests/unit/orders-model.test.ts, tests/unit/orders-pass.test.ts, tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** Once a day a session gets a list of the orders it gave that need it. On 26 December 2026 that list named six orders as needing their giver; all six were delivered and closed. An order that its receiver closed is left out only when the closing is signed, and 28 of 47 closings were not.
- **Smallest change.** An unsigned delivery now counts as the receiver's own and is not listed. The line that asks to close each order appears only when an open one is in the list. The subject says daily list, because it can come in the evening, and each line carries the first words of its order.
- **Left out on purpose.** No check who closed an order and no change to the notice a receiver gets. A delivery signed by somebody else, and an unsigned withdrawal or new date, stay in the list.
- **Over-block.** Nothing is refused. Not shown any more: somebody else who finishes an order and leaves no name. Before, such an act stood in the list, but so did every ordinary closing without a name, and the two looked the same. The order itself still says who closed it, when it is known, and with what evidence.
- **Under-block.** A receiver that withdraws or moves its order without a name still appears as somebody else. That is on purpose: a stranger doing the same would be news.
- **Failure.** The list is built from the stored orders as before; a failed send is counted and tried again as before.
- **Does the server wait?** No. The same pass builds the list.
- **Layer and authority.** The list only informs. It closes nothing, refuses nothing and starts nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that holds the lead builds and sends the list, as before. No record changes its form. An older computer in the lead sends the old wording.
- **External surfaces.** An internal letter between sessions of one agent. No person gets it.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the earlier changes to orders and their daily list, and the changes in work on the same files.
- **Found:** the list came with the orders themselves; later changes sent it also to a session whose name is not proven, and kept orders read out of letters away from it. None of them looks at a delivery without a name. Nobody else works on these files.
- **Changed:** one condition and the wording of the existing list. No new list was built.

### Constitution check

One completed run, five points, each answered here. The specification was corrected because of it; the code stays.

- **A document may not assert what it cannot keep current (the specification would be wrong):** right. This change corrects the sentence about who is listed and the name of the list, in the specification and in its short version.
- **Verify the state, not its symbol (a missing name is taken as the receiver):** it is an assumption, not proof, and this record says so. The order keeps its own history, where the closing still stands without a name. The count speaks for it: 28 of 47 closings had no name, and all six in that evening's list were the receiver's.
- **Judgment within floors (twelve words may leave out what matters):** the words are there to recognise the order. The whole text is one read away by its number, and a late order still shows its full text in the list.
- **Judgment within floors (once a day):** the rule exists already and is not touched.
- **Least revelation (the text of an order in a list to a session whose name is not proven):** the list already carried the full text of every late order to the same session of the same agent. No new reader is added.

### Framework generality

Orders are the same for every agent framework; the change does not look at which one runs.

## Member: A question is done when it is answered

- **Harm:** On 26 December 2026 a question the owner had asked, answered in the same conversation within a minute, was reported to the lead session as a stuck request. In a sample of question-like requests about a third were pure questions with an answer, and every one stood as open.
- **Smallest change:** The review that runs anyway also reads what the agent wrote after a question. The specification already names the message that carries the information as its delivery; only this read was missing. The same judge decides, with one rule more.
- **Left out on purpose:** No new kind of request, no list, route, switch or migration. In doubt a request stays open: about two thirds of the question-like ones do, because they also ask for work or point at something wrong.

### Summary of the change

IntentReview.repliesAfterQuestion gives the judge the whole messages of the person and up to five replies of the day after the last one, when they hold a question mark. The read counts as an outcome but not as a change, so stalls are seen as before. statePrompt gets one rule for it. capturePrompt says that an answer and news of other work are neither promise nor claim.

### Decision-point inventory

Two. Is there a question mark, a reply within a day and a message short enough to be shown whole? Otherwise nothing changes. Did the person only want to know something, and was it given? The judge decides, in doubt for open.

### 1. Over-block

Nothing is refused. A question may be called finished although the person expected more. They see the answer in the conversation; when they ask again or say it is not right, the request is open again, and only replies after that count.

### 2. Under-block

Most mixed messages stay open, also when every question in them was answered. A question put without a question mark, one longer than three thousand characters together with its repeats, and one answered after more than a day stay open too. That is on purpose: a wish closed by mistake is worse than a question too many.

### 3. Level-of-abstraction fit

Simplest sound route: the check that already reads documents as deliveries.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The judge decides by meaning, from reads the server made, inside the same floors: it must name the read it rests on, a dispute of the person keeps the request open, and a named page that could not be read rules out finished. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

One judgment that existed before gets one more read and one more rule. It runs again when what it reads changes, so each of the first five replies in the day after a question can cause one more judgment of that request, inside the same daily budget. The same request is not judged the same each time; in doubt it stays open.

### 5. Interactions

If a message or a reply cannot be read, or the judge gives no valid answer, the request stays as it would be today. The ranking, the merging of repeats and the routing are not touched: they look at open requests only, as before. The words of the person and of the reply go to the same judge that gets their words today, and the reason it gives may not repeat them.

### 6. External surfaces

The daily summary for the owner and the letter to a session about stuck requests no longer name questions that were answered.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The computer that holds the lead checks, as before. No record changes its form. The record keeps how many messages there were, never their words. An older computer in the lead does not close such a question.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

A question that was answered leaves the open requests; everything else stays. The tests run the real store, intake and review with a made-up judge: the answer after a question reaches the judge and may finish the request; the whole message reaches the judge, with a wish beside the question; a message too long, a request without a question and a question asked again after the answer are not finished by a reply; a reply never counts as a change of what was asked. A trial of the real wording on real requests, twice, finished none of the known mixed ones.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added. The same check runs as often as before.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. The tests run the real store, intake and review with a made-up judge: the answer after a question reaches the judge and may finish the request; the whole message reaches the judge, with a wish beside the question; a message too long, a request without a question and a question asked again after the answer are not finished by a reply; a reply never counts as a change of what was asked. A trial of the real wording on real requests, twice, finished none of the known mixed ones.

### Seen before

- **Searched:** the changes to the record of requests, its check and its judges, and the changes in work on the same files.
- **Found:** the specification names the message that carries an information as its delivery, but the read was never built; only documents were read. Nobody else works on these files.
- **Changed:** one read in the existing check and one rule for its judge. No second check was built.

### Constitution check

One completed run, three points, each answered here. The code stays.

- **Intelligence infers, keywords only guard (a question mark decides who may be answered):** the question mark decides only whether the judge gets one more read; it never finishes a request, and without it the request stays exactly as today. It was tried without: of about 150 real requests without that filter three more would have been finished, all three correctly, while every open request would have been judged again after each reply. The filter spares those judgments and errs to the open side.
- **Judgment within floors (one day):** a reply after more than a day keeps the request open, as today; it is not lost. The first replies are the ones that answer; later ones mostly speak of something else in the same conversation. When the person asks again, the day starts anew.
- **Never silently cut the data a decision depends on (five replies, three thousand characters):** a message that is too long is not cut; it is not offered at all, so no unread wish can be closed. Replies beyond the fifth can only be missing evidence for finished, never for open, so a cut keeps the request open.

### Second-pass review

**Reviewer:** Ladder Operations

PASS by Ladder Operations (0ea56148, 26 December) on red 23ed0ab7 and fix 04bb8dd3: read the review function to the end, the judge's rules and their check, how sources are collected, and all requests the trial ended, each a pure question with its answer. A later complaint or repeated question is itself a source, so only replies after it are read. Asked for two sentences in this record, which are in: a new reply can cause another judgment, and the same request is not judged the same each time. After the installation the first ten requests ended by a reply are read once against the real messages.

Tier 1. Runtime files: src/intentAlignment/IntentReview.ts, src/intentAlignment/IntentJudges.ts. Test file: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** On 26 December 2026 a question the owner had asked, answered in the same conversation within a minute, was reported to the lead session as a stuck request. In a sample of question-like requests about a third were pure questions with an answer, and every one stood as open.
- **Smallest change.** The review that runs anyway also reads what the agent wrote after a question. The specification already names the message that carries the information as its delivery; only this read was missing. The same judge decides, with one rule more.
- **Left out on purpose.** No new kind of request, no list, route, switch or migration. In doubt a request stays open: about two thirds of the question-like ones do, because they also ask for work or point at something wrong.
- **Over-block.** Nothing is refused. A question may be called finished although the person expected more. They see the answer in the conversation; when they ask again or say it is not right, the request is open again, and only replies after that count.
- **Under-block.** Most mixed messages stay open, also when every question in them was answered. A question put without a question mark, one longer than three thousand characters together with its repeats, and one answered after more than a day stay open too. That is on purpose: a wish closed by mistake is worse than a question too many.
- **Failure.** If a message or a reply cannot be read, or the judge gives no valid answer, the request stays as it would be today.
- **Does the server wait?** No. The same check reads a few more stored messages.
- **Layer and authority.** The judge decides by meaning, from reads the server made, inside the same floors: it must name the read it rests on, a dispute of the person keeps the request open, and a named page that could not be read rules out finished. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that holds the lead checks, as before. No record changes its form. The record keeps how many messages there were, never their words. An older computer in the lead does not close such a question.
- **External surfaces.** The daily summary for the owner and the letter to a session about stuck requests no longer name questions that were answered.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the changes to the record of requests, its check and its judges, and the changes in work on the same files.
- **Found:** the specification names the message that carries an information as its delivery, but the read was never built; only documents were read. Nobody else works on these files.
- **Changed:** one read in the existing check and one rule for its judge. No second check was built.

### Constitution check

One completed run, three points, each answered here. The code stays.

- **Intelligence infers, keywords only guard (a question mark decides who may be answered):** the question mark decides only whether the judge gets one more read; it never finishes a request, and without it the request stays exactly as today. It was tried without: of about 150 real requests without that filter three more would have been finished, all three correctly, while every open request would have been judged again after each reply. The filter spares those judgments and errs to the open side.
- **Judgment within floors (one day):** a reply after more than a day keeps the request open, as today; it is not lost. The first replies are the ones that answer; later ones mostly speak of something else in the same conversation. When the person asks again, the day starts anew.
- **Never silently cut the data a decision depends on (five replies, three thousand characters):** a message that is too long is not cut; it is not offered at all, so no unread wish can be closed. Replies beyond the fifth can only be missing evidence for finished, never for open, so a cut keeps the request open.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.
