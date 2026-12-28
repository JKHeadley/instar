# Side-Effects Review — Group: written choices and lost yeses count, agents set up workers, a missing page stops no call

**Version / slug:** `group-choices-yeses-workers-and-limits`

**Change class:** correction — corrects: observed: on 27 December 2026 the code on main was read and refuses a milestone for a project that the owner chose only in a written message; on 27 December 2026 the server refused a deeper thinking mode for a worker conversation of the agent, because no person is bound to it; on 27 December 2026 a simulated provider reporting a missing billing page caused the next call to be refused; on 2 December 2026 the owner answered yes three times to the same question about the engine of a conversation before the change was made, and a yes to a question that a restart had wiped was not named at all — surface: the projects page and the route that writes milestones and the model, the thinking mode and the effort of a conversation and the calls to AI providers and the reply to a settings question in Telegram

1. **Harm, one per member:** (1) An owner can choose projects by writing "1, 3" under a numbered list. The server did not count that: a session that wanted to record a milestone for such a project was refused, and the projects page did not show the choice. (2) The server asks who the person of a conversation is before it changes a setting. In a worker conversation nobody but the agent writes, so the refusal had no way out and such a conversation kept the settings of its first day. (3) The word billing alone could pause later requests, and a limit that a provider named as such could leave the agent trying again too soon. No case from daily use is counted. (4) The open questions about the engine or model of a conversation live only in the memory of the server. After a restart a yes to such a question changed nothing and nobody said so.
2. **Smallest change:** (1) For a project prepared for this, the server reads the original messages itself: the list, the choice, the answer with the links and a later correction. If they fit together and nothing takes the choice back, the session of that project may record milestones. LIVE: on with the installation. (2) For conversations that the settings name as workers, and only there, a write of model, thinking mode or effort is accepted without a bound person. LIVE: on with the installation. (3) The rule that names the kind of an error now also decides when to pause. LIVE: on with the installation. (4) A reply yes that quotes a settings question the server does not hold gives the agent a note: this yes changed nothing, look at the current setting, say it and ask again. LIVE: on with the installation.
3. **Left out:** (1) The full confirmation of a project stays as it is. A written choice allows milestones only: no waits, no checks, no other rights. (2) Every other setting, a change of the engine in the same write, conversations nobody named as workers, and everything a person may have chosen stay as they are. (3) When a call is tried again and which account is chosen stay as they are. (4) Open questions are not stored, and an old yes is never carried out.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A written choice of a project counts for its milestones | group-choices-yeses-workers-and-limits.md | upgrades/side-effects/choices-yeses-workers-and-limits.eli16.md |
| The server accepts the settings of a conversation named as a worker | group-choices-yeses-workers-and-limits.md | upgrades/side-effects/choices-yeses-workers-and-limits.eli16.md |
| One rule tells a real limit from an error that only mentions billing | group-choices-yeses-workers-and-limits.md | upgrades/side-effects/choices-yeses-workers-and-limits.eli16.md |
| A lost settings question is asked again | group-choices-yeses-workers-and-limits.md | upgrades/side-effects/choices-yeses-workers-and-limits.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a choice made in writing count, one lets an agent set the model and thinking of its own workers, one keeps an error that only mentions billing from pausing later calls and one answers a yes that would otherwise vanish, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the written choice a revert does. For the settings of a worker a revert does. For the limits of providers a revert does. For the settings question nothing is stored.

## Side-effects questions

1. **Over-block:** If the reading of the messages says no twice by mistake, the written way stays closed for that project. A worker whose settings carry the general token stays refused, because nobody can tell who wrote them. A refusal about payment in words the rule does not know is treated as an ordinary error. Nothing is refused, and no message is held back.
2. **Under-block:** A choice that was written in other words than a number or a link under the list is not recognized. A person who wrote in a worker conversation only on a machine that is off now is not seen; the conversation still has to be named as a worker. An error text without a status that speaks of a limit it does not have still pauses the login. Only the single word yes counts, and a question worded differently in a later version is not recognized.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A written choice gives the right to record milestones and nothing else; a later message takes it away. The rule for a worker covers three settings in conversations named as workers and nothing a person chose. The rule for limits gives nobody a new right. The old yes never writes a setting. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The full confirmation of a project keeps its own way; the written choice stands beside it and is asked only when there is none. The move of a worker to another engine still works after such a change, and one call undoes it. The kind of an error in the records and the pause now come from one answer. A yes to an open, an expired or an answered question keeps its way; the question asked again counts against the same limit of five in ten minutes.
6. **External surfaces:** The project page shows the date of a written choice and, behind a tap, the words of the owner and what the agent understood; The record of changes names the rule for workers; None; The person sees one sentence and the settings question again.
7. **Multi-machine posture:** The server that answers asks every machine for later messages of the owner; if the history of one has a gap, the milestone of a written choice is refused and nothing is guessed. The machine that runs a worker decides by its own list, log and session. Each machine judges its own calls to a provider. The machine that holds the conversation looks into its own memory for the settings question.
8. **Rollback cost:** revert the commit, or one member's files. A project chosen in writing is refused its milestones again; the two small tables are then read by nobody. Settings of a worker already changed stay and can be undone as usual; new writes are refused as before. The word billing pauses calls again. A yes to a lost settings question stays without an answer again.

## Framework generality

The written choice is read from the messages and is the same for every engine. The rule for a worker accepts settings on the engine the conversation already has. The rule for limits serves every engine. The settings question is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The written choice, joined with main, on 27 December 2026: without the repair but with the new tests 39 of 54 cases of the four test files pass and exactly the fifteen planned ones fail. With it all 6473 cases of the 361 named files pass, taken over eight runs; 13 more are switched off in main itself.
- The settings of a worker, joined with main, on 27 December 2026: without the repair but with the new tests 52 of 70 cases of the three test files pass and exactly the eighteen planned ones fail. With it all 1163 cases of the 55 named files pass, none skipped.
- The limits of providers, joined with main, on 27 December 2026: without the repair but with the new tests 16 of 22 cases of the test file pass and exactly the six planned ones fail. With it all 1019 cases of the 57 named files pass, taken over two runs; one case there first asked for an entry in a list of error signatures, which was added. 1 more is switched off in main itself.
- The lost settings question, joined with main, on 27 December 2026: without the repair but with the new tests exactly the two planned cases fail. With it all 135 cases of the four named files pass.

## 6b. Operator-surface quality

The page of a chosen project gets one line with the date and one tap that opens the words. No page is added for the settings of a worker. No page is added for the limits of providers. No page shows the settings question.

## 6c. Delight the user

The owner can answer where the question is read, and no yes disappears in silence.

The pictures come from a real browser with invented content.

A project without and with a written choice. Phone:

- Before: upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-390.png
- After: upgrades/side-effects/shots/a-written-project-choice-counts/after-projects-390.png

The same choice, opened. Phone:

- Before: upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-390.png
- After: upgrades/side-effects/shots/a-written-project-choice-counts/after-open-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-1280.png
- After: upgrades/side-effects/shots/a-written-project-choice-counts/after-projects-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The written choice starts nothing by itself. The rule for a worker starts nothing by itself. The rule for limits starts nothing; a real limit pauses as before. The settings question keeps its limit of five in ten minutes.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A choice by tap already counted; a choice in writing did not. The rule for workers accepted one kind of write, the move to another engine. Two rules judged the same error; now there is one. The function that already explains an open question to the agent explains the lost one too.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the written choice; one run for the settings of a worker; one run for the limits of providers; one run for the settings question), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, five points, all answered in the record of the change, One completed run on 27 December 2026, five points, all answered in the record of the change, One completed run on 27 December 2026, one point about the reach of a file-wide exception, answered in the record of the change, One completed run on 27 December 2026, five points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-390.png, upgrades/side-effects/shots/a-written-project-choice-counts/after-projects-390.png, upgrades/side-effects/shots/a-written-project-choice-counts/after-open-390.png, upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-1280.png, upgrades/side-effects/shots/a-written-project-choice-counts/after-projects-1280.png. Before, the project shows its milestone without a word about a choice. After, one line says "Chosen by you on January 2"; a tap opens the original request and the goal of the owner and, under headings of their own, the interpretation and the proposed checks of the agent. Nothing is cut off or overlaps. The other pictures stand in the record of the member below.

## Member: A project you chose in writing can record its milestones

- **Harm:** an owner can choose projects by writing "1, 3" under a numbered list. The server does not count that: a session that wants to record a milestone for such a project is refused with "not-a-project", and the projects page does not show that the owner chose it. The choice was made and nothing comes of it.
- **Smallest change:** for a project that was prepared for this, the server reads the original messages itself: the list, the choice, the answer with the links, and a later correction. If they fit together and no later message takes the choice back, the working session of that project may record milestones, and nothing else.
- **Left out on purpose:** the full confirmation of a project stays as it is. A written choice allows milestones only: no waits, no checks, no other rights. It is no yes to anything else.

### Summary of the change

WrittenProjectChoice.ts proves the choice from the original messages by fixed rules. writtenChoiceReader.ts asks the model and keeps each verdict. The write route uses it only for milestones and only when the project has no confirmed binding.

### Decision-point inventory

Two. Fixed rules decide who wrote what, in which order, and whether the link leads to this project. A model decides whether the words are a choice and whether a later message takes it back.

### 1. Over-block

If two readings wrongly say no or see a withdrawal, milestones stay refused with a clear reason. A withdrawal read by mistake holds until the owner chooses again.

### 2. Under-block

If the model wrongly says yes, a milestone could be recorded for a project that was not chosen. The fixed rules must hold first: the owner is the writer, the message is the original one, the link leads to exactly this project.

### 3. Level-of-abstraction fit

Simplest sound route: the route that writes milestones, where the refusal happened; the proof stands in a file of its own.

### Framework generality

Messages, projects and milestones belong to the server, not to a framework. The two readings go through the shared way to a model and are not bound to one provider.

### 4. Signal and authority

One narrow right: the working session of a project may record milestones when the owner chose the project in writing. It is no confirmed binding and gives no other right. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

**The model question:** does the owner choose this project, and does no later message take that back? Answer YES or NO, anything else counts as no answer. A NO is asked a second time. A text rule cannot do this: "leave that one for now" has many forms. The message texts go to the model as evidence, and orders inside them are to be ignored. It can only refuse; the fixed rules must have agreed first.

### 5. Interactions

The confirmed binding is asked first and stays the stronger one. A closed project is refused here too, and if the list of closed projects cannot be read, the answer is no.

### 6. External surfaces

The projects page after unlocking, and the answer of the route that writes milestones.

### 6b. Operator-surface quality

The page still shows one project at a time, opened by a tap and after unlocking. One line names the date of the choice; a tap opens it, and it stays open when the page refreshes, until the page is locked. The owner's own words and what the agent understood stand under separate headings, so nobody takes our reading for their choice. The page asks for nothing and has no new button; a wrong reading is corrected by a message. Agent proposes, operator approves: a written choice opens milestones only. Nothing runs off the side at 390 or 1280 pixels.

### 6c. Delight the user

A choice made in one short message is not lost any more.

1. Clear visual hierarchy: one line for the choice, and the milestone directly below it.
2. One obvious next action: open the project conversation, as before.
3. Calm spacing and type: the same headings and lines as in the rest of the page.
4. No internal ids or raw formatting: plain words and a date.
5. Polish matched across surfaces: the same content on the phone and on the computer.

The pictures come from the real page code in a real browser with invented answers. All of them show this version: "Before" is a project without a proven choice, "After" the same project with one.

- Before: upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-390.png

![Before](shots/a-written-project-choice-counts/before-projects-390.png)

- Before, wide window: upgrades/side-effects/shots/a-written-project-choice-counts/before-projects-1280.png

![Before, wide window](shots/a-written-project-choice-counts/before-projects-1280.png)

- After: upgrades/side-effects/shots/a-written-project-choice-counts/after-projects-390.png

![After](shots/a-written-project-choice-counts/after-projects-390.png)

- After, wide window: upgrades/side-effects/shots/a-written-project-choice-counts/after-projects-1280.png

![After, wide window](shots/a-written-project-choice-counts/after-projects-1280.png)

- After, opened. Phone: upgrades/side-effects/shots/a-written-project-choice-counts/after-open-390.png

![After, opened. Phone](shots/a-written-project-choice-counts/after-open-390.png)

- After, opened. Wide window: upgrades/side-effects/shots/a-written-project-choice-counts/after-open-1280.png

![After, opened. Wide window](shots/a-written-project-choice-counts/after-open-1280.png)

- After, opened, with a correction. Phone: upgrades/side-effects/shots/a-written-project-choice-counts/after-correction-390.png

![After, opened, with a correction. Phone](shots/a-written-project-choice-counts/after-correction-390.png)

- After, the choice could not be checked. Phone: upgrades/side-effects/shots/a-written-project-choice-counts/after-unchecked-390.png

![After, the choice could not be checked. Phone](shots/a-written-project-choice-counts/after-unchecked-390.png)

### 7. Multi-machine posture

The server that answers asks every machine for later messages of the owner. If the history of one machine has a gap, the milestone is refused and nothing is guessed. The prepared reference lies on the serving machine; if a project moves, it must be prepared there again.

### 8. Rollback cost

Revert the commit. The two small tables with verdicts and the prepared references are then read by nobody.

### Conclusion

With invented messages, a written choice opens milestones and nothing else, and a withdrawal closes them again. Nothing was counted. The refusal was read in the code.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every write checks the messages that are new since the last one, in at most twelve parts. A withdrawal stays until a new choice is proven.

### Evidence pointers

tests/unit/written-project-choice.test.ts, tests/unit/console-project-milestones.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/SqliteRegistry-wiring.test.ts, tests/integration/project-momentum-write-routes.test.ts, tests/e2e/project-momentum-alive.test.ts. Nothing was counted. The refusal was read in the code.

### Seen before

- **Searched:** the routes that read and write milestones, the way a session is bound to its project, the list of closed projects, the reader for the owner's own words, and the projects page.
- **Found:** all parts to prove a written choice existed; nothing put them together.
- **Not a repeat:** main refuses the milestone; the planned cases fail there.
- **Honest limit:** shown with invented projects and invented messages. No real project has been prepared yet.

### Constitution check

One completed run on 27 December 2026 at 13:43 Pacific, 113 standards, five possible points:

- **At most twelve parts of later messages (Judgment Within Floors):** the limit keeps one attempt to write a milestone from starting an unlimited number of model questions; opening the page asks none. It does not refuse for good: every part that was read stays noted, so the next attempt goes on behind it. Until all later messages are read, nothing is written.
- **A second reading after a "no" (Judgment Within Floors):** a single wrong "no" refused a valid choice in an earlier version. The second reading makes that rarer. If both say no, the safe side is not to write. The refusal says why, and the owner can repeat the choice in one message.
- **A recorded withdrawal stays (A Conclusion and Its Reason Are Separately Falsifiable):** this is on purpose. Asking again and again until a reading says "not withdrawn" would let an agent talk itself past the owner's stop. The messages it rests on are kept beside it, and a new choice or correction by the owner starts a new reading.
- **The prepared reference stays on its machine (Always a Multi-Machine Entity):** it is only a pointer to original messages and proves nothing by itself. After a move it is prepared again from the same messages; until then a milestone is refused as before this change, and nothing is lost.
- **Proof on the real page (Live-User-Channel Proof Before Done):** correct, and the record says so: the tests use invented messages. The look at a prepared project on a real installation follows after the installation and is not claimed here.

### Second-pass review

**Reviewer:** Ladder Operations and Identity, two sessions that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS, by both

1. The right is narrow: milestones only, only for the working session of exactly this project, and only when a full confirmation does not exist.
2. Only the original messages count. A forwarded message, a quotation, another writer or a line outside the chosen section is refused.
3. The reading found three faults in an earlier version and they were corrected: a milestone could still be written after the time had run out, one wrong "no" was enough to refuse, and the page dropped the choice when only the goal was missing.
4. A withdrawal that was recorded once cannot be undone by asking for a new reading; only a new choice replaces it.

**Pictures reviewed (Design Standards, which did not write the change):** before-projects-390.png, before-projects-1280.png, after-projects-390.png, after-projects-1280.png, after-open-390.png, after-open-1280.png, after-correction-390.png and after-unchecked-390.png, opened by the reviewer of the pictures on 27 December 2026. Nothing is cut off or covered, and the milestone stands directly below the closed line. An earlier version showed all details at once and pushed the milestone down; it was changed after that reading. The set shows the line "Has a correction" only when opened; that it also stands on the closed line is proven by a page case, not by a picture.

Identity verified the earlier head ed052b94. That reading included the isolated withdrawal case and image checks. No project was enrolled.

Identity confirmed f8b82dd5. The identifier now matches the decision name. The error path still refuses the write if the model does not give a clear answer.

Operations passed f8b82dd5. The review confirmed that an error, timeout or unclear answer prevents a milestone write. The remaining results from the prior version count for unchanged files after repeating the affected checks.

Identity and Operations reviewed 8f6c7b7e. The package check found the missing declaration for the local database of written choices. This revision registers that database and its SQLite companion files. No decision logic changed.

Identity and Operations cleared 031894ac. The registry check failed on the split path literal in 8f6c7b7e. The registered path is now written in one literal. The database stays in place. All 30 files passed on this revision, including the three behavior checks.

Operations and Identity approved 2fc0ac63. The joined storage response test flagged an exception message in the write route. The route now selects one of two fixed refusal codes. Other errors still return a retryable response without a write. The nine files include the storage test, all six changed tests and the other direct readers.

Tier 1. Runtime file: src/core/WrittenProjectChoice.ts, src/server/writtenChoiceReader.ts, src/data/state-coherence-registry.json, src/server/projectMomentumWriteRoutes.ts, src/server/projectMomentumRoutes.ts, src/server/routes.ts, src/core/ChiefOfStaffLoop.ts, dashboard/console/projects-model.js, dashboard/console/projects.js, and four entries in lists that every model question must have. Test file: tests/unit/written-project-choice.test.ts, tests/unit/console-project-milestones.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/SqliteRegistry-wiring.test.ts, tests/integration/project-momentum-write-routes.test.ts, tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** An owner can choose projects by writing "1, 3" under a numbered list. The server does not count that: a session that wants to record a milestone for such a project is refused with "not-a-project", and the projects page does not show that the owner chose it. The choice was made and nothing comes of it.
- **Smallest change.** For a project that was prepared for this, the server reads the original messages itself: the list, the choice, the answer with the links, and a later correction. If they fit together and no later message takes the choice back, the working session of that project may record milestones, and nothing else.
- **Left out on purpose.** The full confirmation of a project stays as it is. A written choice allows milestones only: no waits, no checks, no other rights. It is no yes to anything else.
- **Over-block and under-block.** Over-block: a real choice can be refused if a message cannot be read or the model says no twice. Under-block: a wrong yes of the model, which the fixed rules narrow and which opens milestones only.
- **Failure.** If a message, the history of a machine or the model is not available, the milestone is refused and can be tried again. The page then says that the choice could not be checked.
- **Does the server wait?** The writing of a milestone waits up to 25 seconds for the readings; after that nothing is written, also not later. The page never waits for a model.
- **Layer and authority.** One narrow right: the working session of a project may record milestones when the owner chose the project in writing. It is no confirmed binding and gives no other right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server that answers asks every machine for later messages of the owner. If the history of one machine has a gap, the milestone is refused and nothing is guessed. The prepared reference lies on the serving machine; if a project moves, it must be prepared there again.
- **External surfaces.** The projects page after unlocking, and the answer of the route that writes milestones.
- **Rollback.** Revert the commit. The two small tables with verdicts and the prepared references are then read by nobody.
- LIVE: on with the installation. It acts only for projects that were prepared for it: Project Momentum prepares the chosen projects within one day after the installation.

### Seen before

- **Searched:** the routes that read and write milestones, the way a session is bound to its project, the list of closed projects, the reader for the owner's own words, and the projects page.
- **Found:** all parts to prove a written choice existed; nothing put them together.
- **Not a repeat:** main refuses the milestone; the planned cases fail there.
- **Honest limit:** shown with invented projects and invented messages. No real project has been prepared yet.

### Constitution check

One completed run on 27 December 2026 at 13:43 Pacific, 113 standards, five possible points:

- **At most twelve parts of later messages (Judgment Within Floors):** the limit keeps one attempt to write a milestone from starting an unlimited number of model questions; opening the page asks none. It does not refuse for good: every part that was read stays noted, so the next attempt goes on behind it. Until all later messages are read, nothing is written.
- **A second reading after a "no" (Judgment Within Floors):** a single wrong "no" refused a valid choice in an earlier version. The second reading makes that rarer. If both say no, the safe side is not to write. The refusal says why, and the owner can repeat the choice in one message.
- **A recorded withdrawal stays (A Conclusion and Its Reason Are Separately Falsifiable):** this is on purpose. Asking again and again until a reading says "not withdrawn" would let an agent talk itself past the owner's stop. The messages it rests on are kept beside it, and a new choice or correction by the owner starts a new reading.
- **The prepared reference stays on its machine (Always a Multi-Machine Entity):** it is only a pointer to original messages and proves nothing by itself. After a move it is prepared again from the same messages; until then a milestone is refused as before this change, and nothing is lost.
- **Proof on the real page (Live-User-Channel Proof Before Done):** correct, and the record says so: the tests use invented messages. The look at a prepared project on a real installation follows after the installation and is not claimed here.

### Framework generality

Messages, projects and milestones belong to the server, not to a framework. The two readings go through the shared way to a model and are not bound to one provider.

## Member: An agent sets the model and thinking of its own worker conversations

- **Harm:** on 27 December 2026 the server refused to give a worker conversation of the agent a deeper thinking mode. The server asks who the person of a conversation is before it changes a setting. In a worker conversation nobody but the agent writes, so there never is one, and the refusal had no way out. Such a conversation kept the settings of its first day.
- **Smallest change:** for conversations that the settings name as workers, and only there, a write of model, thinking mode or effort is accepted without a bound person. The engine stays as it is.
- **Left out on purpose:** every other setting, a reset, a change of the engine in the same write, conversations of a team, conversations nobody named as workers, and every setting that a person may have chosen. The existing rule for the move to another engine keeps all its conditions.

### Summary of the change

standingEngineRule.ts gives a write that carries only model, thinkingMode and effort its own short list of conditions and its own mark, standing-rule:worker. The move to another engine accepts that mark too, because the engine under it was not touched. readForStandingRule in TelegramAdapter.ts calls an empty conversation complete only when the first message of the log is older than it.

### Decision-point inventory

One, by fixed rules: does this write belong to a named worker of ours that no person has touched. No text is interpreted and no model is asked.

### 1. Over-block

A worker whose settings carry the general token stays refused, because nobody can tell whether the owner or an agent wrote them. Setting it with the owner’s yes works as before.

### 2. Under-block

A person who wrote in a worker conversation only on a machine that is off now is not seen. Against that stands that the conversation has to be named as a worker.

### 3. Level-of-abstraction fit

Simplest sound route: the rule that already decides about worker conversations, asked at the one place where the refusal stands. No second door.

### Framework generality

Worker conversations on claude-code and codex-cli are covered. On gemini-cli or another framework the refusal stays as it is.

### 4. Signal and authority

A little is added, on purpose: an agent decides three settings of conversations that are named as its own workers. It gets no right in a conversation of a person, and none over an engine, an account or money. A missing or unreadable answer is a no. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The move to another engine still works after such a change. An undo takes the change back with one call; after that the value counts as written with the general token, and the rule leaves it alone.

### 6. External surfaces

No new setting, no new address, no new text. The record of changes names standing-rule:worker.

### 7. Multi-machine posture

The machine that runs the worker decides by its own list, its own log and its own running session. A copy of the profile on another machine changes nothing there.

### 8. Rollback cost

Revert the commit. The changed values stay and can be undone as usual; new writes are refused as before. A worker that carries the new mark is then no longer moved to another engine by the existing rule until its engine is set again.

### Conclusion

A worker gets the settings its task needs, and every sign of a person still stops the write. One read through the message log per such write, as the existing rule makes it. No model is asked and nothing goes to the network.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each write ends as done with its mark, or as refused with its reason, both in the record of changes. Nothing repeats by itself.

### Evidence pointers

tests/unit/standing-engine-rule.test.ts, tests/unit/telegram-standing-rule-log.test.ts, tests/integration/standing-engine-rule-real-parts.test.ts. One read through the message log per such write, as the existing rule makes it. No model is asked and nothing goes to the network.

### Seen before

- **Searched:** every way to change the profile of a conversation, the refusal and who can lift it, the existing rule for worker conversations, the record of who set a value, and the message log it reads.
- **Found:** the existing rule accepts one single kind of write, the move to another engine when the allowance of the first is used up. The list of workers and all checks of whose conversation it is stand there already and are used again.
- **Not a repeat:** on main the new tests end in the refusal.
- **Honest limits:** the general token of the server proves nobody, because the dashboard of the owner uses it too. So a value written with it counts as chosen by a person and stays. After an undo the same is true. The log is that of this machine: a message that only another, switched-off machine saw can be missed.

### Constitution check

One completed run, 113 standards, five possible points, answered here; the code stays.

- **Only two engines are covered, others are refused.** The existing rule for worker conversations covers these two, and a named worker runs on nothing else today. For every other engine the refusal stays exactly as it was; nothing is taken away from anybody. A third engine is one more name in one list, with a test of its own, when a worker runs there.
- **A machine that is switched off can hold a message of a person that is not known here.** True, and named as a limit. It is never the only sign: the conversation has to be named as a worker in the settings, have nobody bound to it, belong to no team, have the agent's own running session and carry no value a person may have chosen. What can happen then is a different depth of thinking in that conversation, taken back with one call. Asking every machine first would refuse the setting whenever one of them sleeps.
- **The name as a worker and the log are taken as proof that nobody took part.** Not alone: see the list above. Where the log cannot show that it reaches back before the conversation, the write is refused; that is one of the repaired cases.
- **A value written with the general token is always refused, also when an agent wrote it.** On purpose. The owner's own dashboard uses the same token, so the record cannot tell the two apart, and a guess could undo a choice of a person. Setting it with the owner's yes works as before.
- **Authority grows without a recorded grant.** The grant is the list of workers in the settings: only a conversation named there is covered, and an agent cannot name one by this change. It decides three settings there, no engine, no account and no money. A session that looks after identity read the design and the code before and had no objection.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 27 December 2026.

**Verdict:** PASS

1. The rule is asked at one place only, after the server found no bound person here or on another machine. The list of fields is closed: no reset, and no engine beside them. The existing check whether a model fits the engine runs behind it, unchanged.
2. The whole profile and the message counter are compared again under the lock, so two writes at the same time cannot both count.
3. The session that looks after identity read the design first and corrected it: a worker that never posted a line must pass too, or the rule would refuse the very case it was made for. It then ran the new log check on a real log of that shape, and on an empty file, a shortened start with a late old line, a line of a person and an unreadable path.
4. Asked before the seal: do the refused workers pass? Their marks, the list and the running sessions were read from the server; they do. Nothing was written for it.
5. For later rules: a mark that begins like this one counts as made by an agent. A setting that the owner ordered needs another mark.

Tier 1. Runtime file: src/core/standingEngineRule.ts, src/messaging/TelegramAdapter.ts, src/core/types.ts. Test file: tests/unit/standing-engine-rule.test.ts, tests/unit/telegram-standing-rule-log.test.ts, tests/integration/standing-engine-rule-real-parts.test.ts.

- **Harm removed.** On 27 December 2026 the server refused to give a worker conversation of the agent a deeper thinking mode. The server asks who the person of a conversation is before it changes a setting. In a worker conversation nobody but the agent writes, so there never is one, and the refusal had no way out. Such a conversation kept the settings of its first day.
- **Smallest change.** For conversations that the settings name as workers, and only there, a write of model, thinking mode or effort is accepted without a bound person. The engine stays as it is.
- **Left out on purpose.** Every other setting, a reset, a change of the engine in the same write, conversations of a team, conversations nobody named as workers, and every setting that a person may have chosen. The existing rule for the move to another engine keeps all its conditions.
- **Over-block and under-block.** Over-block: a worker whose settings were once written with the general token stays refused, also when an agent did it. Under-block: a person’s message that only a switched-off machine saw is not known here.
- **Failure.** If the list, the log, the profile or the owner of the conversation cannot be read, the write is refused as before, and the record names the reason. Nothing is changed halfway.
- **Does the server wait?** None. The log is read in pieces in the background, and the write waits for the usual lock of its own conversation only.
- **Layer and authority.** A little is added, on purpose: an agent decides three settings of conversations that are named as its own workers. It gets no right in a conversation of a person, and none over an engine, an account or money. A missing or unreadable answer is a no. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the worker decides by its own list, its own log and its own running session. A copy of the profile on another machine changes nothing there.
- **External surfaces.** No new setting, no new address, no new text. The record of changes names standing-rule:worker.
- **Rollback.** Revert the commit. The changed values stay and can be undone as usual; new writes are refused as before. A worker that carries the new mark is then no longer moved to another engine by the existing rule until its engine is set again.
- LIVE: on with the installation, for the conversations that are already named as workers.

### Seen before

- **Searched:** every way to change the profile of a conversation, the refusal and who can lift it, the existing rule for worker conversations, the record of who set a value, and the message log it reads.
- **Found:** the existing rule accepts one single kind of write, the move to another engine when the allowance of the first is used up. The list of workers and all checks of whose conversation it is stand there already and are used again.
- **Not a repeat:** on main the new tests end in the refusal.
- **Honest limits:** the general token of the server proves nobody, because the dashboard of the owner uses it too. So a value written with it counts as chosen by a person and stays. After an undo the same is true. The log is that of this machine: a message that only another, switched-off machine saw can be missed.

### Constitution check

One completed run, 113 standards, five possible points, answered here; the code stays.

- **Only two engines are covered, others are refused.** The existing rule for worker conversations covers these two, and a named worker runs on nothing else today. For every other engine the refusal stays exactly as it was; nothing is taken away from anybody. A third engine is one more name in one list, with a test of its own, when a worker runs there.
- **A machine that is switched off can hold a message of a person that is not known here.** True, and named as a limit. It is never the only sign: the conversation has to be named as a worker in the settings, have nobody bound to it, belong to no team, have the agent's own running session and carry no value a person may have chosen. What can happen then is a different depth of thinking in that conversation, taken back with one call. Asking every machine first would refuse the setting whenever one of them sleeps.
- **The name as a worker and the log are taken as proof that nobody took part.** Not alone: see the list above. Where the log cannot show that it reaches back before the conversation, the write is refused; that is one of the repaired cases.
- **A value written with the general token is always refused, also when an agent wrote it.** On purpose. The owner's own dashboard uses the same token, so the record cannot tell the two apart, and a guess could undo a choice of a person. Setting it with the owner's yes works as before.
- **Authority grows without a recorded grant.** The grant is the list of workers in the settings: only a conversation named there is covered, and an agent cannot name one by this change. It decides three settings there, no engine, no account and no money. A session that looks after identity read the design and the code before and had no objection.

### Framework generality

Worker conversations on claude-code and codex-cli are covered. On gemini-cli or another framework the refusal stays as it is.

## Member: A missing billing page no longer pauses later requests

- **Harm:** A missing billing page can pause later requests. A typed limit from Pi can leave the agent trying again too soon.
- **Smallest change:** Use the same error classification to label the failure and decide when to pause.
- **Left out on purpose:** Retry timing and account selection stay unchanged. No production incident count is available.

### Summary of the change

The classifier and pause decision now agree.

### Decision-point inventory

The test checks both the response and the following call.

### 1. Over-block

A missing page is not a usage limit.

### 2. Under-block

An explicit hard limit still pauses calls, including a billing refusal with status 400.

### 3. Level-of-abstraction fit

Simplest sound route: A service error is a structured program signal. The matcher reads provider errors. No model judgment of a person’s intent is involved.

### Framework generality

The shared provider test covers representative errors from Claude Code, Codex CLI, Gemini CLI and Pi CLI.

### 4. Signal and authority

No account permissions change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing provider wrapper invokes the classifier.

### 6. External surfaces

The next request for the same login depends on the provider error.

### 7. Multi-machine posture

Each process handles the failure for the affected login locally.

### 8. Rollback cost

Revert the classifier, wrapper and tests together.

### Conclusion

The simulated failures reproduce the issue. Their frequency in production is unknown. Compare the returned error and whether the next request reaches the simulated provider.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The provider error entry makes the intent rule skip all of LlmCircuitBreaker.ts. It would miss a future keyword decision about a person’s intent inside this file.

### Evidence pointers

tests/unit/CircuitBreakingIntelligenceProvider.test.ts and tests/unit/keyword-intent-decision-ratchet.test.ts. Compare the returned error and whether the next request reaches the simulated provider.

### Seen before

- **Searched:** The provider adapters, error classifier and circuit breaker.
- **Who calls it:** The shared provider wrapper checks failures before allowing a later request.

### Constitution check

The check of 113 standards raised one concern about coverage. The documented exception applies to the entire circuit breaker. A future rule in this file that infers a person’s intent from keywords would escape this check. The reviewer verified that both current callers pass only provider errors. The decision here concerns a provider refusal. The shared provider tests check both whether the error is labeled correctly and whether the following call runs. Keep decisions about a person’s intent outside this file.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code

The reviewer compared cd0806d5 with 15949197. The single new line records a provider error matcher. The entire file is excluded from the keyword rule, so any future check of a person’s intent there would go unnoticed by this rule. The reviewer checked both callers. The source and the baseline remain unchanged.

Tier 1. Runtime file: src/core/LlmCircuitBreaker.ts, src/core/CircuitBreakingIntelligenceProvider.ts and src/core/llmErrorClass.ts. Test file: tests/unit/CircuitBreakingIntelligenceProvider.test.ts and tests/unit/keyword-intent-decision-ratchet.test.ts.

- **Harm removed.** A missing billing page can pause later requests. A typed limit from Pi can leave the agent trying again too soon.
- **Smallest change.** Use the same error classification to label the failure and decide when to pause.
- **Left out on purpose.** Retry timing and account selection stay unchanged. No production incident count is available.
- **Over-block and under-block.** An unrelated billing error must leave the next call available.
- **Failure.** An explicit provider refusal still pauses requests.
- **Does the server wait?** The retry duration is unchanged.
- **Layer and authority.** No account permissions change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each process handles the failure for the affected login locally.
- **External surfaces.** The next request for the same login depends on the provider error.
- **Rollback.** Revert the classifier, wrapper and tests together.
- LIVE: on with the installation

### Seen before

- **Searched:** The provider adapters, error classifier and circuit breaker.
- **Who calls it:** The shared provider wrapper checks failures before allowing a later request.

### Constitution check

The check of 113 standards raised one concern about coverage. The documented exception applies to the entire circuit breaker. A future rule in this file that infers a person’s intent from keywords would escape this check. The reviewer verified that both current callers pass only provider errors. The decision here concerns a provider refusal. The shared provider tests check both whether the error is labeled correctly and whether the following call runs. Keep decisions about a person’s intent outside this file.

### Framework generality

The shared provider test covers representative errors from Claude Code, Codex CLI, Gemini CLI and Pi CLI.

## Member: A yes to a lost settings question is answered and asked again

- **Harm:** The agent asks before it changes the engine or model of a conversation. The open questions live only in the memory of the server. When the server restarts in between, the question stays readable in Telegram, but a yes to it changes nothing and nobody says so.
- **Smallest change:** a reply yes that quotes a settings question the server does not hold gets a note for the agent: this yes changed nothing, look at the current setting, say it in one sentence and ask the same question again at once.
- **Left out on purpose:** storing the open questions, carrying out an old yes, questions that expired while the server ran (they already get their own answer), and a plain yes that is no reply.

### Summary of the change

handleProfileProposalReply.ts: the note for the agent gets one more case, a reply yes to a quoted settings question that the server does not hold. ProfileProposalRequests.ts: one reading function says whether the question behind a message is still held, also when it was answered or has just expired. server.ts hands over the quoted text, which was already there.

### Decision-point inventory

One, by a fixed rule: is the reply the single word yes, does it quote a settings question, and is that question unknown? No model is asked. What the agent says and whether the setting already is as proposed stays its judgment.

### 1. Over-block

None. Nothing is refused, and no message is held back.

### 2. Under-block

Only the single word yes counts. A question whose first words are worded differently in a later version is not recognized. An end-to-end case sends a real question and fails then.

### 3. Level-of-abstraction fit

Simplest sound route: the same function that already explains an open question to the agent.

### 4. Signal and authority

The note is a signal. The old yes never writes a setting. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The agent reads the current setting and decides whether to ask again. The fixed rule only says that this yes changed nothing.

### 5. Interactions

A yes to an open question, to an expired one and to an answered one keeps its way, because the server still holds those. The question asked again counts against the same limit of five questions in ten minutes.

### 6. External surfaces

No route, setting or stored state changes. The person sees one sentence and the question again.

### 7. Multi-machine posture

The machine that holds the conversation looks into its own memory. After a move the question is unknown there, and the same note helps.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up.

### Conclusion

A yes to a question that is gone no longer ends in silence. The person hears that nothing changed and gets the question again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added. One yes leads to one question at most.

### Evidence pointers

tests/unit/profile-proposal-requests.test.ts, tests/e2e/owner-framework-confirm-lifecycle.test.ts. On 27 December 2026, joined with main on a Windows computer: without the repair but with the new tests exactly the two planned cases fail; with it all 135 cases of the four named files pass.

### Seen before

- **Searched:** every place that reads a yes to a settings question, the notes the agent gets with a reply, and the questions in the message log of this machine.
- **Found:** an open question already gets a note, and an expired one a plain answer. Only a question the server does not hold at all fell through without a word.
- **Not a repeat:** the repairs of December made capital letters count, lengthened the time to 30 minutes and explained a yes that is no reply. None of them covers a question that is gone.
- **Honest limit:** the three attempts of 2 December had other causes. The restart in between was read in the code and is shown by the tests, it was not seen alone.

### Constitution check

Checked once on 27 December 2026, five points. No code changed after it.
- Only the single word yes counts: this is the rule that already decides what is a yes to a settings question. Other words reach the agent as an ordinary reply with the quoted text, and it answers them by its own judgment.
- Five questions in ten minutes: an existing limit, unchanged. A sixth question is refused and the agent sees that.
- One sentence: it asks for a short answer. When the setting already is as proposed, the agent says that instead.
- A move to another machine: the note speaks of this one yes only, and that yes changed nothing. An earlier yes may have; that is why the agent reads the current setting first.
- Who may see it: the note is made only for the verified owner of the conversation. A forwarded yes and a yes of somebody else get no note; a case holds that.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** CODE PASS on 27 December 2026.

Operations, independent of the author, read exactly the tested code on 27 December 2026 and passed it. Both planned red cases were accepted by name.

Tier 1. Runtime files: src/core/handleProfileProposalReply.ts, src/core/ProfileProposalRequests.ts, src/commands/server.ts. Test files: tests/unit/profile-proposal-requests.test.ts, tests/e2e/owner-framework-confirm-lifecycle.test.ts.

- **Harm removed.** The agent asks before it changes the engine or model of a conversation. The open questions live only in the memory of the server. When the server restarts in between, the question stays readable in Telegram, but a yes to it changes nothing and nobody says so.
- **Smallest change.** A reply yes that quotes a settings question the server does not hold gets a note for the agent: this yes changed nothing, look at the current setting, say it in one sentence and ask the same question again at once.
- **Left out on purpose.** Storing the open questions, carrying out an old yes, questions that expired while the server ran (they already get their own answer), and a plain yes that is no reply.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: only the single word yes as a reply counts. Other words reach the agent as before, with the quoted question.
- **Failure.** If the note cannot be made, the message reaches the agent as before.
- **Layer and authority.** The note gives no right. The old yes never writes a setting, and the new question needs its own yes. Only the verified owner of the conversation gets the note. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the conversation looks into its own memory. After a move the question is unknown there, and the same note helps.
- **External surfaces.** No route and no setting changes. The person sees one sentence and the question again.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that reads a yes to a settings question, the notes the agent gets with a reply, and the questions in the message log of this machine.
- **Found:** an open question already gets a note, and an expired one a plain answer. Only a question the server does not hold at all fell through without a word.
- **Not a repeat:** the repairs of December made capital letters count, lengthened the time to 30 minutes and explained a yes that is no reply. None of them covers a question that is gone.
- **Honest limit:** the three attempts of 2 December had other causes. The restart in between was read in the code and is shown by the tests, it was not seen alone.

### Constitution check

Checked once on 27 December 2026, five points. No code changed after it.
- Only the single word yes counts: this is the rule that already decides what is a yes to a settings question. Other words reach the agent as an ordinary reply with the quoted text, and it answers them by its own judgment.
- Five questions in ten minutes: an existing limit, unchanged. A sixth question is refused and the agent sees that.
- One sentence: it asks for a short answer. When the setting already is as proposed, the agent says that instead.
- A move to another machine: the note speaks of this one yes only, and that yes changed nothing. An earlier yes may have; that is why the agent reads the current setting first.
- Who may see it: the note is made only for the verified owner of the conversation. A forwarded yes and a yes of somebody else get no note; a case holds that.

### Framework generality

No framework difference. The note is plain text in the message, whether the session runs on claude-code, codex-cli, gemini-cli or another framework.
