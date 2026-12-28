# Side-Effects Review — Group: checked work leaves the open requests, an ordered model change is carried out

**Version / slug:** `group-checked-work-leaves-the-open-requests`

**Change class:** correction — corrects: observed: on 27 December 2026 a request of the owner whose work was finished and shown to be finished stayed open in the request record, because the record measures only what a program can read; on 25 and 27 December 2026 the server refused to replace an outdated model in a conversation of the agent, although the owner had ordered that change for all of them; ordinary messages and notes could use a model call simply because they contained a name or a word such as "asked" — surface: the record of requests and its part in the daily summary and the model in the profile of a conversation and the automatic check of sources in the background

1. **Harm, one per member:** (1) Finished work can stand open in the request record for ever, so the list of what is owed says less each day. Seen on 27 December 2026. (2) The owner had ordered an outdated model replaced in every conversation. Where only the agent writes no person is bound to the conversation, so the server refused the change and the outdated model stayed. Seen on 25 and 27 December 2026. (3) Ordinary messages and notes could use a model call simply because they contained a name or a word such as "asked".
2. **Smallest change:** (1) The nightly review reads one more result: a small file in which a session that did not do the work wrote down the proof of every part it opened. LIVE: with the installation, once that file exists. (2) A table with two exact changes of model that the owner ordered. Such a change is accepted without a bound person when the order itself is proven and the present choice is older than it. LIVE: with the installation and one setting that names the two orders. (3) While the check only records, it first looks for a source mark or label and asks a model only if there is one. LIVE: on with the installation, where the check of sources is on.
3. **Left out:** (1) No session can close a request by a call, and nothing looks for proofs by itself. A request closed this way says that the person has not confirmed it yet. (2) Every other model and setting, the conversations of a team or with a person, a model that a person chose by name, and every choice made after the order stay as they are. (3) A credit without a mark can now go uncounted in a message. The daily look at the notes still searches for missing sources, and explicit checks stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The nightly review also reads which finished requests somebody else has checked | group-checked-work-leaves-the-open-requests.md | upgrades/side-effects/checked-work-leaves-the-open-requests.eli16.md |
| Two exact changes of model that the owner ordered are accepted | group-checked-work-leaves-the-open-requests.md | upgrades/side-effects/checked-work-leaves-the-open-requests.eli16.md |
| A name or a word such as asked no longer costs a model call | group-checked-work-leaves-the-open-requests.md | upgrades/side-effects/checked-work-leaves-the-open-requests.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one closes a finished request when somebody else has opened the proof, one carries out an order of the owner about a model, and one keeps ordinary text from costing a model call, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the opened proofs a revert does, or the switch in their file. For the ordered change of a model a revert does, or removing the setting. For the check of sources a revert does.

## Side-effects questions

1. **Over-block:** A wrong entry can close a request that is not finished; the owner sees it the same day, and one word opens it again. If the order cannot be read, or another change of the same profile is waiting, the change of the model is refused as before. A mark with unusual spaces or capitals still goes to the model.
2. **Under-block:** Finished work whose proof nobody opened stays open, as before. An order for a third model needs its own entry in the table. A skipped text leaves no row in the record of sources and is not looked at again later.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A session gives evidence and fixed rules decide whether it counts; the word of the owner stands above it. Only an order of the owner that is proven word for word opens this one change; nothing else in the profile is opened. The filter only chooses what the check reads; it decides about no statement. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The opened proof is one more read beside the measured ones; there is no second way of closing a request. The ordered change of a model uses the proof of a standing instruction that exists; the list of worker conversations is not used. The check of sources runs beside the messages; sending, storing notes and the rules that refuse stay the same.
6. **External surfaces:** The daily summary of the owner gets a part "Closed today by a proof somebody opened", only on a day with such requests; The agent gets a yes where it got a refusal, for the ordered change only; How many model calls the check of sources makes.
7. **Multi-machine posture:** The file lies on the machine whose sessions opened the proofs; the state of the request travels to the others. The machine that runs the conversation reads the order and writes the profile. Each installation checks its own messages and notes.
8. **Rollback cost:** revert the commit, or one member's files. Requests closed by an opened proof stay so until the next review, which judges them like every other. The change of the model is refused again, and models changed meanwhile stay. Removing the setting does the same. Ordinary text costs model calls again; texts skipped in the meantime are not checked later.

## Framework generality

The review of requests runs on every engine. The table names the engine of each ordered model, and a model on another engine is refused. The check of sources uses the settings and the allowance that exist.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The opened proofs, joined with main, on 28 December 2026: on the old code exactly the planned new cases fail. With the change 2508 unit cases of 165 files, 14 integration and 11 end to end cases pass; 13 unit cases are skipped, as on main.
- The ordered change of a model, joined with main, on the Mac mini on 28 December 2026: without the repair but with the new tests 62 of 87 cases of the two test files pass and exactly the 25 planned ones fail. With it all 1069 cases of the 42 named files pass, none skipped.
- The check of sources, joined with main, on 28 December 2026: without the repair but with the new tests 63 of 70 cases of the three test files pass and exactly the seven planned ones fail. With it all 20969 cases of the 212 named files pass; 3 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes with the opened proofs. No page changes with the ordered change of a model. No page changes with the check of sources.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The opened proofs add no timer, no model call and no message. The ordered change of a model starts nothing. The check of sources adds no timer and no second try.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The record closed only by the word of the owner or by a measured read. The proof of a standing instruction existed; it did not cover a model. The check existed; it also asked about text without a mark.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the opened proofs; one run for the ordered change of a model; one run for the check of sources), every run completed; every point is answered in the member's record: One completed run for the opened proofs, seven points, all answered in the record of the change, One completed run on 28 December 2026 for the ordered change of a model, five points, all answered in the record of the change, One completed run for the check of sources, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A request closes by an opened proof

- **Harm:** Finished work can stand open in the request record for ever. It was seen on 27 December 2026. The record measures pull requests, releases, switches, page counts and documents; a request that ends in a rule, a changed page or an answer elsewhere never closes. So the list of what is owed grows and says less each day.
- **Smallest change:** The nightly review reads one more result: a small file in which a session that did not do the work has written the proof of every part it opened. No model, route, timer or message is added.
- **Left out on purpose:** No session can close a request by a call, and the words of the owner are never replaced: the request says that it is not yet confirmed. Nothing looks for proofs by itself.

### Summary of the change

`checked` reads the file and gives nothing when it is missing, broken or switched off. `checkedResult` says whether the entry of a request holds: every part finished, each proof something that can be opened, newer than the last word and the last further promise and not from the future, the reader not the worker. A merged request needs a valid entry for each of its parts. In the review a result that holds leaves one possible state: done, or lasting rule. The review looks again each night at what was closed this way.

### Decision-point inventory

One: does the entry hold. Code decides by the rules above. Whether the work is finished was decided by the reader who opened the proof.

### 1. Over-block

A wrong entry closes a request that is not finished. Four things stand against it: every part needs its own proof, the proof must be newer than the last word of the owner and the last promise to them, the reader is never who did the work, and the owner sees the same day what was closed. In the first week a part of all closed ones is read a second time by somebody else; if more than one in twenty is wrong, the route is switched off.

### 2. Under-block

Finished work whose proof nobody opened stays open, as before. A proof on the same moment as his last word does not count. A request closed this way is not put to the model, so it also gets no project from it.

### 3. Level-of-abstraction fit

Simplest sound route: the review already closes a request by a measured read, and this is one more read. A call to close a request would need its own rights, its own record and its own way back.

### Framework generality

A file and a review that run on every engine. No session program is asked for anything.

### 4. Signal and authority

A session gives evidence and the server decides by fixed rules whether it counts. The word of the owner always stands above it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Reading a proof against the words of the owner is a judgment and is made by a session, not by a list of words. The code only checks the form.

### 5. Interactions

If the file is missing or broken, nothing is closed by it, and what it closed stays closed until the file is back or anything more is said about the request. Otherwise one lost file would send every such request back as stuck. A challenge of the owner that is older than the proof no longer holds the request, a newer one does. A confirmation of the owner goes first, and then his word is shown and not the check.

### 6. External surfaces

The daily summary of the owner gets a part "Closed today by a proof somebody opened". It is shown only on a day with such requests. No message is sent.

### 6b. Operator-surface quality

The summary says in one line for each request who checked it, when, and what the proof is, and how to open it again: by saying so. Nothing to press.

### 7. Multi-machine posture

The file lies on the machine whose sessions opened the proofs. The state it leads to travels between the machines like every other state. If another machine runs the review for a while, it has no file and therefore changes nothing here.

### 8. Rollback cost

Revert the commit, or write `"on": false` into the file. No other stored data. LIVE: on with the installation.

### Conclusion

What is finished leaves the list, and nobody is made to say that he confirmed it. Seven new cases in the existing test file of the review and one in the existing end to end file. A request closes without a model, says who checked it, and stands in the summary of that day. Eleven entries that break one rule each close nothing: a part unfinished, a proof too old, from the future or without a time, our own record as proof, no parts, the reader who did the work, no reader, no worker, an unknown verdict. A missing, broken or switched-off file closes nothing and reopens nothing; an entry taken out reopens the request with its old date. A later word of the owner opens it whatever the file says. A lasting rule is never done. End to end, the server that was started reads the file from its own folder. A message that was read late, a request merged into it and a later promise of further work each open it again. On the old code six of the eight fail; the two others guard what must never happen.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts. Seven new cases in the existing test file of the review and one in the existing end to end file. A request closes without a model, says who checked it, and stands in the summary of that day. Eleven entries that break one rule each close nothing: a part unfinished, a proof too old, from the future or without a time, our own record as proof, no parts, the reader who did the work, no reader, no worker, an unknown verdict. A missing, broken or switched-off file closes nothing and reopens nothing; an entry taken out reopens the request with its old date. A later word of the owner opens it whatever the file says. A lasting rule is never done. End to end, the server that was started reads the file from its own folder. A message that was read late, a request merged into it and a later promise of further work each open it again. On the old code six of the eight fail; the two others guard what must never happen.

### Seen before

- **Searched:** our records, the pull requests and the code of the request record.
- **Found:** the record closes by the word of the owner or by a measured read, and a rule of ours said that nothing is built for work that was checked by hand.
- **Changed:** that rule was replaced for this one case, because many open requests of older days turned out to be finished. The proof becomes one more read beside the others; there is no second way of closing.

### Constitution check

One run, seven points; nothing in the change came out of them, for these reasons.

- **A session must remember to open proofs.** True, and it is so today for all finished work that cannot be measured. This change gives the opened proof a place; it does not promise that somebody opens it.
- **A proof of the same moment as the last word is refused.** On purpose. A finished request that stays open a day longer costs little; a wrong closing hides a wish.
- **One wrong in twenty has no basis as a limit.** It is a rule for people for the first week, not code. The one who reads the sample decides on it.
- **The file lies on one machine.** The result travels to the others with the proof and the reader in it. Another machine without the file changes nothing.
- **A missing file is not reported.** The request itself keeps the proof, the reader and the day, so nothing that led to the closing is lost.
- **The server cannot know that the reader opened the proof.** Right. That is why a part is read a second time by somebody else, and why the words are "checked by" and "not yet confirmed".
- **Who in a team may see it.** Unchanged: the routes show a request only to those who could see it before.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- A first reading found four ways in which a wrong closing could outlive a later word: a proof dated in the future, a word that was read late, a request merged in, and a promise made after the proof. All four are repaired and have a case.
- A broken, missing or switched-off file closes nothing.
- A lasting rule is never called done, and whoever did the work cannot be the reader.

Tier 1. Runtime files: src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/data/awareness/user-intent-alignment.md. Test files: tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** Finished work can stand open in the request record for ever. It was seen on 27 December 2026. The record measures pull requests, releases, switches, page counts and documents; a request that ends in a rule, a changed page or an answer elsewhere never closes. So the list of what is owed grows and says less each day.
- **Smallest change.** The nightly review reads one more result: a small file in which a session that did not do the work has written the proof of every part it opened. No model, route, timer or message is added.
- **Left out on purpose.** No session can close a request by a call, and the words of the owner are never replaced: the request says that it is not yet confirmed. Nothing looks for proofs by itself.
- **Over-block.** A wrong entry closes a request that is not finished. Four things stand against it: every part needs its own proof, the proof must be newer than the last word of the owner and the last promise to them, the reader is never who did the work, and the owner sees the same day what was closed. In the first week a part of all closed ones is read a second time by somebody else; if more than one in twenty is wrong, the route is switched off.
- **Under-block.** Finished work whose proof nobody opened stays open, as before. A proof on the same moment as his last word does not count. A request closed this way is not put to the model, so it also gets no project from it.
- **Failure.** If the file is missing or broken, nothing is closed by it, and what it closed stays closed until the file is back or anything more is said about the request. Otherwise one lost file would send every such request back as stuck.
- **Does the server wait?** No. One small file on this machine is read in the background review.
- **Layer and authority.** A session gives evidence and the server decides by fixed rules whether it counts. The word of the owner always stands above it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The file lies on the machine whose sessions opened the proofs. The state it leads to travels between the machines like every other state. If another machine runs the review for a while, it has no file and therefore changes nothing here.
- **External surfaces.** The daily summary of the owner gets a part "Closed today by a proof somebody opened". It is shown only on a day with such requests. No message is sent.
- **Rollback.** Revert the commit. Requests closed this way stay as they are until the next review, which then judges them like every other. To stop the route without a new version, write `"on": false` into the file.

### Seen before

- **Searched:** our records, the pull requests and the code of the request record.
- **Found:** the record closes by the word of the owner or by a measured read, and a rule of ours said that nothing is built for work that was checked by hand.
- **Changed:** that rule was replaced for this one case, because many open requests of older days turned out to be finished. The proof becomes one more read beside the others; there is no second way of closing.

### Constitution check

One run, seven points; nothing in the change came out of them, for these reasons.

- **A session must remember to open proofs.** True, and it is so today for all finished work that cannot be measured. This change gives the opened proof a place; it does not promise that somebody opens it.
- **A proof of the same moment as the last word is refused.** On purpose. A finished request that stays open a day longer costs little; a wrong closing hides a wish.
- **One wrong in twenty has no basis as a limit.** It is a rule for people for the first week, not code. The one who reads the sample decides on it.
- **The file lies on one machine.** The result travels to the others with the proof and the reader in it. Another machine without the file changes nothing.
- **A missing file is not reported.** The request itself keeps the proof, the reader and the day, so nothing that led to the closing is lost.
- **The server cannot know that the reader opened the proof.** Right. That is why a part is read a second time by somebody else, and why the words are "checked by" and "not yet confirmed".
- **Who in a team may see it.** Unchanged: the routes show a request only to those who could see it before.

### Framework generality

A file and a review that run on every engine. No session program is asked for anything.

## Member: A model the owner ordered away can be replaced where only the agent writes

- **Harm:** on 25 and 27 December 2026 the server refused to replace an outdated model in a conversation of the agent. The owner had ordered this change for every conversation. The server asks who the person of a conversation is before it changes a setting, and where only the agent writes there is none. So the order could not be carried out there, and the outdated model stayed.
- **Smallest change:** a table with two exact changes of model that the owner ordered. Such a change is accepted without a bound person when the order itself is proven and the present choice is older than it. Nothing else is opened.
- **Left out on purpose:** every other model and setting, a reset, an engine, conversations of a team or with a person, a choice a person made by name, every choice made after the order, and a parked or waiting change. The list of worker conversations is not used and not changed.

### Summary of the change

orderedModelAllows in standingEngineRule.ts holds the table and the conditions; it is asked only after the rule for worker conversations said no. The proof of the message and the question whose conversation it is are taken out of that rule and shared. Undo in topicProfileWriteSurface.ts knows the new mark.

### Decision-point inventory

One, by fixed rules: is this exactly the change the owner ordered, and is the present choice older than the order. No text is interpreted and no model is asked.

### 1. Over-block

A conversation whose old model was set after the order stays refused, even if an agent set it by mistake. One without a running session waits until it is started.

### 2. Under-block

If the owner takes the order back in other words, the server does not notice; the setting has to be removed. A message of a person that only another, switched-off machine saw is not known here.

### 3. Level-of-abstraction fit

Simplest sound route: beside the rule that already proves an order of the owner, asked at the one place where the refusal stands. No second door.

### Framework generality

One change is for conversations on codex-cli, one for conversations on claude-code. gemini-cli and other frameworks have no such order and stay as they are.

### 4. Signal and authority

A little is added, on purpose and exactly bounded: an agent carries out one of two changes of model that the owner has already ordered. The mark of it gives no right to any other setting. A missing or unreadable answer is a no. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule for worker conversations is asked first and is unchanged. Its mark and this one are different on purpose: after this change, effort, thinking mode and the move to another engine are still refused in that conversation. After an undo the value counts as chosen now, so after the order, and stays.

### 6. External surfaces

One optional setting, topicProfiles.orderedModels, that names where each order stands. Without it nothing changes. The record of changes names ordered-model with the place of the order.

### 7. Multi-machine posture

The machine that runs the conversation decides by its own settings, its own log and its own running session.

### 8. Rollback cost

Revert the commit, or remove the setting. The changed models stay and can be set again as usual.

### Conclusion

An order for every conversation now reaches the ones without a person too, and only that order. At most one more read through the message log for such a write, and only when the model is in the table and the setting exists. No model is asked and nothing goes to the network.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each write ends as done with its mark, or as refused with its reason, both in the record of changes. Nothing repeats by itself.

### Evidence pointers

tests/unit/standing-engine-rule.test.ts, tests/integration/standing-engine-rule-real-parts.test.ts. At most one more read through the message log for such a write, and only when the model is in the table and the setting exists. No model is asked and nothing goes to the network.

### Seen before

- **Searched:** every way to change the profile of a conversation, the refusal and who can lift it, the two existing rules, and the record of who set a value.
- **Found:** the existing rule for worker conversations already proves a message of the owner by its whole text, and whose conversation it is. Both are used again and not written twice.
- **Not a repeat:** on main the new cases end in the refusal.
- **Not used:** naming the conversation as a worker. That would also have opened its engine and its other settings.
- **Honest limits:** the general token proves nobody. For the one order that names every session on its model it need not, because that order covers whoever chose; for the other one a choice with the token stays. The log is that of this machine; an order given later on another machine is not seen.

### Constitution check

One completed run on 28 December 2026 at 01:30 Pacific, 113 standards, five possible points, all answered. No repair followed.

- **Exact text instead of understanding (Intelligence Infers, Keywords Only Guard)?** The exact text does not read a wish out of a sentence. It proves that one message, named in the settings beforehand, is really in the log, was written by the owner, and has not been changed. That is a guard and stays a fixed rule on purpose: a model that judged "this sounds like an order" could open the change by mistake. An owner who takes the order back in other words is a real limit, named in the record; the effect is only that a conversation keeps or gets the newer model, and every such change can be set back by the owner in one step.
- **Another machine may know a later order (Cross-Machine Coherence)?** True, and named in the record. The change writes only on the machine that runs the conversation, and the log of that machine holds that conversation. The worst case is a model the owner no longer wants, with a mark that names the order it came from.
- **A choice after the order is always kept, also an accidental one (Judgment Within Floors)?** Yes, on purpose. The cut errs on one side only: it refuses the change and leaves the present choice in place. Whether a later choice was a slip cannot be proven, and an owner's later choice must never be overwritten by an older order.
- **Why only a running conversation (Boundaries Come From Governance)?** The running session is the proof that this is a working conversation of the agent and that no person's conversation is changed. For a stopped one that proof is missing. It is not locked out: it gets the model of the present rule when it is started again.
- **Where do the two orders stand (Attributed Statements Trace to Their Source)?** Their message pointers are deliberately not in a public text, because they lead into a private conversation. They are kept in the internal letter of this change and in the settings of the installation, and the server itself checks them against the log before every single change.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, decided the design and read the code on 28 December 2026.

**Verdict:** PASS on the code

1. The design was corrected first: the change must not be made by naming the conversation as a worker, and its mark must not begin like the mark of the standing rule, because that would open the engine and the other settings.
2. The first reading asked that a choice written with the general token counts only for the order that names every session on its model. For the other order such a choice now stays, with a case.
3. It asked that the replacement is always a later stable version of the same family, and that the refusals afterwards are tried with the conversation on the list of workers too, where a wrong mark would show. Both are in.
4. Both message counters, the whole profile, the owner's verification and the setting are compared again under the lock.

Tier 1. Runtime file: src/core/standingEngineRule.ts, src/core/topicProfileWriteSurface.ts, src/core/types.ts, src/commands/server.ts. Test file: tests/unit/standing-engine-rule.test.ts, tests/integration/standing-engine-rule-real-parts.test.ts.

- **Harm removed.** On 25 and 27 December 2026 the server refused to replace an outdated model in a conversation of the agent. The owner had ordered this change for every conversation. The server asks who the person of a conversation is before it changes a setting, and where only the agent writes there is none. So the order could not be carried out there, and the outdated model stayed.
- **Smallest change.** A table with two exact changes of model that the owner ordered. Such a change is accepted without a bound person when the order itself is proven and the present choice is older than it. Nothing else is opened.
- **Left out on purpose.** Every other model and setting, a reset, an engine, conversations of a team or with a person, a choice a person made by name, every choice made after the order, and a parked or waiting change. The list of worker conversations is not used and not changed.
- **Over-block and under-block.** Over-block: a choice made after the order stays, also when an agent made it by mistake. Under-block: an order that was withdrawn in other words is not noticed; removing the setting ends it.
- **Failure.** If the order, the log, the profile or the owner of the conversation cannot be read, the write is refused as before, and the record names the reason. Nothing is changed halfway.
- **Does the server wait?** None. The log is read in pieces in the background, and the write waits for the usual lock of its own conversation only.
- **Layer and authority.** A little is added, on purpose and exactly bounded: an agent carries out one of two changes of model that the owner has already ordered. The mark of it gives no right to any other setting. A missing or unreadable answer is a no. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the conversation decides by its own settings, its own log and its own running session.
- **External surfaces.** One optional setting, topicProfiles.orderedModels, that names where each order stands. Without it nothing changes. The record of changes names ordered-model with the place of the order.
- **Rollback.** Revert the commit, or remove the setting. The changed models stay and can be set again as usual.
- LIVE: on with the installation; it acts where the setting names an order, and both orders are entered at the installation.

### Seen before

- **Searched:** every way to change the profile of a conversation, the refusal and who can lift it, the two existing rules, and the record of who set a value.
- **Found:** the existing rule for worker conversations already proves a message of the owner by its whole text, and whose conversation it is. Both are used again and not written twice.
- **Not a repeat:** on main the new cases end in the refusal.
- **Not used:** naming the conversation as a worker. That would also have opened its engine and its other settings.
- **Honest limits:** the general token proves nobody. For the one order that names every session on its model it need not, because that order covers whoever chose; for the other one a choice with the token stays. The log is that of this machine; an order given later on another machine is not seen.

### Constitution check

One completed run on 28 December 2026 at 01:30 Pacific, 113 standards, five possible points, all answered. No repair followed.

- **Exact text instead of understanding (Intelligence Infers, Keywords Only Guard)?** The exact text does not read a wish out of a sentence. It proves that one message, named in the settings beforehand, is really in the log, was written by the owner, and has not been changed. That is a guard and stays a fixed rule on purpose: a model that judged "this sounds like an order" could open the change by mistake. An owner who takes the order back in other words is a real limit, named in the record; the effect is only that a conversation keeps or gets the newer model, and every such change can be set back by the owner in one step.
- **Another machine may know a later order (Cross-Machine Coherence)?** True, and named in the record. The change writes only on the machine that runs the conversation, and the log of that machine holds that conversation. The worst case is a model the owner no longer wants, with a mark that names the order it came from.
- **A choice after the order is always kept, also an accidental one (Judgment Within Floors)?** Yes, on purpose. The cut errs on one side only: it refuses the change and leaves the present choice in place. Whether a later choice was a slip cannot be proven, and an owner's later choice must never be overwritten by an older order.
- **Why only a running conversation (Boundaries Come From Governance)?** The running session is the proof that this is a working conversation of the agent and that no person's conversation is changed. For a stopped one that proof is missing. It is not locked out: it gets the model of the present rule when it is started again.
- **Where do the two orders stand (Attributed Statements Trace to Their Source)?** Their message pointers are deliberately not in a public text, because they lead into a private conversation. They are kept in the internal letter of this change and in the settings of the installation, and the server itself checks them against the log before every single change.

### Framework generality

One change is for conversations on codex-cli, one for conversations on claude-code. gemini-cli and other frameworks have no such order and stay as they are.

## Member: Automatic source checks skip text without a source mark

- **Harm:** Ordinary messages and notes could use a model call simply because they contained a name or a word such as “asked”.
- **Smallest change:** In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry.
- **Left out on purpose:** An unmarked credit in a message can now go uncounted. A skipped check creates no ledger entry and queues no retry. The daily audit still looks for missing sources in notes.

### Summary of the change

In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry. A source mark with unusual spacing or capitalization still goes to the checker. Both supported labels count. A note includes its surrounding block, and a send includes the recent conversation supplied to the checker.

### Decision-point inventory

- In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry.
- An unmarked credit in a message can now go uncounted. A skipped check creates no ledger entry and queues no retry. The daily audit still looks for missing sources in notes.

### 1. Over-block

A source mark with unusual spacing or capitalization still goes to the checker. Both supported labels count. A note includes its surrounding block, and a send includes the recent conversation supplied to the checker.

### 2. Under-block

An unmarked credit in a message can now go uncounted. A skipped check creates no ledger entry and queues no retry. The daily audit still looks for missing sources in notes.

### 3. Level-of-abstraction fit

Simplest sound route: One shared filter uses the existing source labels and recognizes possible marks before the background check. It needs no extra model or queue.

### Framework generality

Each installation uses its own attribution settings and budget. No new setting is required.

### 4. Signal and authority

The filter chooses which text reaches the checker. Only the existing checker evaluates a claim. Explicit checks and enforcement keep their previous behavior. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

**Applied through.** When enabled, the attribution service checks source marks and labels in messages and notes, keeps a record for tracing claims, and audits notes daily for missing sources.
The attribution rule grew out of a request to trace a claim back to the conversation it came from after a note was mistaken for a standing instruction. This change preserves source checks. It does not establish that an unmarked claim is true.

### 5. Interactions

The change runs in the background. Delivery, note storage and the existing enforcement rules stay the same.

### 6. External surfaces

The change runs in the background. Delivery, note storage and the existing enforcement rules stay the same.

### 7. Multi-machine posture

Each installation uses its own attribution settings and budget. No new setting is required.

### 8. Rollback cost

Reverting restores the previous selection of messages. It does not reconstruct checks skipped in the meantime.

### Conclusion

In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry. Seven regression cases cover unmarked notes, sends, memory writes, agent messages, source labels, unusual or malformed marks, and the installed note hook.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop or retry is added.

### Evidence pointers

tests/e2e/attribution-feature-alive.test.ts, tests/integration/attribution-routes.test.ts, tests/unit/attribution/attributionRuntime.test.ts. Seven regression cases cover unmarked notes, sends, memory writes, agent messages, source labels, unusual or malformed marks, and the installed note hook.

### Seen before

Ordinary messages and notes could use a model call simply because they contained a name or a word such as “asked”.

### Constitution check

The review checked 113 standards and raised three concerns. The first concerns attribution without a source. In record mode, an unmarked credit no longer receives an automatic judgment. A missed attribution in a sent message cannot be recovered by the daily review of notes. Explicit checks and enforcement still apply. The daily review reads the notes independently.

The second concern was whether this filter decides what a person meant. It checks for the presence of a source mark or one of the two labels defined in the judge's instructions. It also sends uncertain spellings of a source mark for review. The judge still decides what the words mean. A claim without a mark or label can fall outside this automatic review.

The third concern was visibility into missed checks. A skipped text creates no judgment record. Comparing model calls before and after the update will measure the savings. That comparison cannot measure the number of missed credits. The standards registry remains unchanged.

### Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code at cd162343.

The filter chooses which text reaches the checker. Only the existing checker evaluates a claim. Explicit checks and enforcement keep their previous behavior. A source mark with unusual spacing or capitalization still goes to the checker. Both supported labels count. A note includes its surrounding block, and a send includes the recent conversation supplied to the checker.

Tier 1. Runtime file: src/core/attribution/attributionRuntime.ts. Test file: tests/e2e/attribution-feature-alive.test.ts, tests/integration/attribution-routes.test.ts, tests/unit/attribution/attributionRuntime.test.ts.

- **Harm removed.** Ordinary messages and notes could use a model call simply because they contained a name or a word such as “asked”.
- **Smallest change.** In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry.
- **Left out on purpose.** An unmarked credit in a message can now go uncounted. A skipped check creates no ledger entry and queues no retry. The daily audit still looks for missing sources in notes.
- **Over-block and under-block.** A source mark with unusual spacing or capitalization still goes to the checker. Both supported labels count. A note includes its surrounding block, and a send includes the recent conversation supplied to the checker.
- **Failure.** A malformed mark still reaches the existing checker. When that checker cannot reach its model it retains its normal failure handling. Text skipped by the filter creates no retry.
- **Does the server wait?** Automatic checks run in the background. An unmarked item skips the model queue. Enforced writes retain their existing time limit.
- **Layer and authority.** The filter chooses which text reaches the checker. Only the existing checker evaluates a claim. Explicit checks and enforcement keep their previous behavior. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation uses its own attribution settings and budget. No new setting is required.
- **External surfaces.** The change runs in the background. Delivery, note storage and the existing enforcement rules stay the same.
- **Rollback.** Reverting restores the previous selection of messages. It does not reconstruct checks skipped in the meantime.
- LIVE: With the next installation where record mode is enabled.

### Seen before

Ordinary messages and notes could use a model call simply because they contained a name or a word such as “asked”.

### Constitution check

The review checked 113 standards and raised three concerns. The first concerns attribution without a source. In record mode, an unmarked credit no longer receives an automatic judgment. A missed attribution in a sent message cannot be recovered by the daily review of notes. Explicit checks and enforcement still apply. The daily review reads the notes independently.

The second concern was whether this filter decides what a person meant. It checks for the presence of a source mark or one of the two labels defined in the judge's instructions. It also sends uncertain spellings of a source mark for review. The judge still decides what the words mean. A claim without a mark or label can fall outside this automatic review.

The third concern was visibility into missed checks. A skipped text creates no judgment record. Comparing model calls before and after the update will measure the savings. That comparison cannot measure the number of missed credits. The standards registry remains unchanged.

### Framework generality

Each installation uses its own attribution settings and budget. No new setting is required.
