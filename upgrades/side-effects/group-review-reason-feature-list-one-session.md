# Side-Effects Review — Group: a reason for every second look, each feature listed once, one session for each request

**Version / slug:** `group-review-reason-feature-list-one-session`

**Change class:** correction — corrects: observed: the review record could claim unsupported review counts, on 28 December 2026 the page of features showed some features twice, once as not reviewed, and on 28 December 2026 the work board handed a card to a second session although the session that had recorded it was still running — surface: design review, the page of features in the console, and the work board, when it decides whether a held card still waits for its first session

1. **Harm, one per member:** (1) The record of a design review accepted any number of rounds without saying what the first round had found. (2) The page of features showed some features twice, once under an older name and marked as not reviewed. The page and the review then never agree on how many features there are, so nobody can trust either number. (3) After a day without a note the board looked whether the session that keeps a card was still running, and for a Telegram conversation the answer was always no. Two sessions could then answer the same person.
2. **Smallest change:** (1) The record takes one parallel review, or a second look with a written finding of the first. LIVE: on with the installation. (2) A record under an older name joins the row of its feature when the records of that feature write the older name down. It is one step in the function that already builds the rows. LIVE: on with the installation. (3) The look reads the topic a running session carries, or the topic its terminal is registered for. LIVE: on with the installation.
3. **Left out:** (1) The program checks that the finding contains text; whether it describes a real harm is judged by the reviewer. (2) No list of names is kept, no title is compared, and nothing is deleted. The files of the page stay as they are. (3) The quiet time, the order of the cards, the text for a new session and every other rule of the board. For Slack the look still says that it cannot tell.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A second look in a design review names the harm the first one found | group-review-reason-feature-list-one-session.md | upgrades/side-effects/review-reason-feature-list-one-session.eli16.md |
| The page of features shows each feature once, also when it had an older name | group-review-reason-feature-list-one-session.md | upgrades/side-effects/review-reason-feature-list-one-session.eli16.md |
| A request stays with the session that already works on it | group-review-reason-feature-list-one-session.md | upgrades/side-effects/review-reason-feature-list-one-session.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one records the reason for a second look at a design, one lists each feature once, and one leaves a request with the session that works on it, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the program a revert does; the renewed instructions stay as they are. For the page of features a revert does. For the held card a revert does.

## Side-effects questions

1. **Over-block:** A second look without a written finding is refused. An older name that nobody wrote down still stands in a row of its own, as before. A card stays with a session that runs but is silent.
2. **Under-block:** A finding of empty words with some text in it is accepted. An older name that two features claim joins neither of them, so it still shows as not reviewed. A session of the same conversation on another machine is not seen, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the reviewer judges the finding. None is added. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An invalid or repeated count writes no record. Work that is linked under an older name counts as work on the feature it belongs to. If the list of sessions cannot be read, the step of the board fails and is tried again; no card changes hands because of it.
6. **External surfaces:** The instructions for design reviews and their record; The page of features in the console lists fewer rows under Not reviewed; Fewer double answers to one request.
7. **Multi-machine posture:** Each installation updates its own copy of the instructions. Each computer builds the page from the records it has, as before. The machine that leads the board looks at its own sessions, as before.
8. **Rollback cost:** revert the commit, or one member's files. Review instructions that an installation has already renewed keep the new text after the commit is reverted. The older names stand in rows of their own again; nothing is stored. The old look comes back; nothing has to be cleaned up.

## Framework generality

The rule is about the record and holds for every engine. The page is built by the server and is the same for every engine. The topic belongs to the session, not to the program that runs in it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The review record, on 28 December 2026: exactly the ten planned cases fail without the change, and all pass with it.
- The page of features, on 28 December 2026: exactly the planned cases fail without the change, and all pass with it.
- The held card, on 28 December 2026: exactly the one planned case fails without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page file changes; one group of an existing page gets shorter. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The check runs once, when the reviewer writes the record. Nothing repeats; the rows are built when the page asks, as before. The look happens in the step the board takes anyway.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The record existed and took any count. The rows were already built from these records; an older name was not followed. The hold existed; its question about Telegram was always answered with no.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the review record; one run for the page of features; one run for the held card), every run completed; every point is answered in the member's record: One run for the review record against 113 standards, its three points are answered in its record, One completed run for the page of features on 28 December 2026 with two points, both are answered in its record, One completed run for the held card on 28 December 2026 with five points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Record one design review and explain a focused follow-up

- **Harm:** The record could accept extra review rounds without explaining what the first review found.
- **Smallest change:** Record one parallel review. Allow a second look only with a written finding from the first review.
- **Left out on purpose:** The recorder checks that the finding contains text. A reviewer still judges whether it describes a concrete harm.

### Summary of the change

Keep one review round and record the reason for a focused follow-up.

### Decision-point inventory

Only the reviewer who found the harm follows it up. The installed copies keep local edits.

### 1. Over-block

The first review can still run in parallel.

### 2. Under-block

Duplicate counts cannot override the earlier value.

### 3. Level-of-abstraction fit

Simplest sound route: The existing review authority stays in place.

### Framework generality

A second look must cite the harm found in the first review.

### 4. Signal and authority

The reviewer judges the evidence. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The update recognizes previously shipped sections and preserves custom wording.

### 6. External surfaces

The change affects the design review instructions and record.

### 7. Multi-machine posture

Each installation updates its own copies of the review instructions.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The record states why a second look was needed. Check the next recorded reviews for a finding whenever a second look was recorded.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A repeated update leaves the guide unchanged.

### Evidence pointers

tests/integration/cross-model-review-flow.test.ts, tests/unit/PostUpdateMigrator-fractalEightyTwentyTriage.test.ts, tests/unit/write-convergence-tag-crossmodel.test.ts, tests/unit/write-convergence-tag-decision-completeness.test.ts, tests/unit/write-convergence-tag-decision-points.test.ts. Check the next recorded reviews for a finding whenever a second look was recorded.

### Seen before

- **Searched:** The review instructions, recording script and update path.
- **Who calls it:** The design reviewer writes the record.
- **Reused:** The existing record and the update of installed skill copies.
- **Not used:** Replacing the whole guide would erase local edits.

### Constitution check

The review checked 113 standards.

- Rule 65. The record describes a parallel review and a targeted check of a concrete finding. Recording a round count is not evidence that the design is sound. A new material defect still requires attention and cannot be counted as a completed check of the original harm.
- Rule 57. Asking the original reviewer to check the repair links the decision to the finding that prompted it. This can delay the check if the reviewer is unavailable. The record cannot establish a substitute reviewer's authority or the quality of a finding.
- Rule 116. simplestRobustRoute checks the declared count and presence of a reason before writing through the existing recorder. Free-form evidence for an arbitrary count would still allow unsupported rounds. The recorder does not judge substance or introduce a second review service.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

The reviewer checked the recorded count, the required finding for a second look and the preservation of edited instructions. The revised text explains the reasoning without quoting a private conversation. The update recognizes nine shipped sections, including the separate section on deferred findings. Repeating it preserves the updated text and local notes. The reviewer judges whether the finding describes concrete harm.

The test “updates shipped sections once across all three copies and preserves local wording” stops before its first assertion on the old version because that version lacks the new migrateDesignRoundLimit method.

Tier 1. Runtime file: skills/spec-converge/SKILL.md, skills/spec-converge/scripts/write-convergence-tag.mjs, src/core/PostUpdateMigrator.ts. Test file: tests/integration/cross-model-review-flow.test.ts, tests/unit/PostUpdateMigrator-fractalEightyTwentyTriage.test.ts, tests/unit/write-convergence-tag-crossmodel.test.ts, tests/unit/write-convergence-tag-decision-completeness.test.ts, tests/unit/write-convergence-tag-decision-points.test.ts.

- **Harm removed.** The record could accept extra review rounds without explaining what the first review found.
- **Smallest change.** Record one parallel review. Allow a second look only with a written finding from the first review.
- **Left out on purpose.** The recorder checks that the finding contains text. A reviewer still judges whether it describes a concrete harm.
- **Over-block and under-block.** A focused second look remains available for a specific finding.
- **Failure.** The recorder rejects an invalid or repeated count and a second look without a finding.
- **Does the server wait?** The check runs when a reviewer records the result.
- **Layer and authority.** The reviewer judges the evidence. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation updates its own copies of the review instructions.
- **External surfaces.** The change affects the design review instructions and record.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** The review instructions, recording script and update path.
- **Who calls it:** The design reviewer writes the record.
- **Reused:** The existing record and the update of installed skill copies.
- **Not used:** Replacing the whole guide would erase local edits.

### Constitution check

The review checked 113 standards.

- Rule 65. The record describes a parallel review and a targeted check of a concrete finding. Recording a round count is not evidence that the design is sound. A new material defect still requires attention and cannot be counted as a completed check of the original harm.
- Rule 57. Asking the original reviewer to check the repair links the decision to the finding that prompted it. This can delay the check if the reviewer is unavailable. The record cannot establish a substitute reviewer's authority or the quality of a finding.
- Rule 116. simplestRobustRoute checks the declared count and presence of a reason before writing through the existing recorder. Free-form evidence for an arbitrary count would still allow unsupported rounds. The recorder does not judge substance or introduce a second review service.

### Framework generality

A second look must cite the harm found in the first review.

## Member: The page of features shows each feature once

- **Harm:** The page of features showed some features twice, once under an older name and marked as not reviewed. The page and the review then never agree on how many features there are, so nobody can trust either number.
- **Smallest change:** A record under an older name joins the row of its feature when that feature's own records write the older name down. The change is one step in the function that already builds the rows.
- **Left out on purpose:** No list of names is kept, no title is compared, and nothing is deleted. The page's files stay as they are.

### Summary of the change

The page joins the records of several sources into one row per feature. A record whose id is an older name got a row of its own, although the feature it belongs to writes that name down. It now joins that row. An older name written down for two features joins neither, and an equal title joins nothing.

### Decision-point inventory

None. No judge is asked; the join follows names that are written down.

### 1. Over-block

An older name that was written down for the wrong feature would put a record into the wrong row. The record shows its own name there, so the mistake can be seen.

### 2. Under-block

A feature whose former name nobody wrote down still stands twice, once as not reviewed. An older name written down for two features joins neither, so its record keeps a row of its own.

### 3. Level-of-abstraction fit

Simplest sound route: one step in the function that builds the rows, over the names it already collects.

### Framework generality

The page reads records of the agent server, the same for every framework.

### 4. Signal and authority

A page that reads. It decides nothing, gives no permission and starts nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If a source cannot be read, the page names it, as before. A record that finds no feature keeps its own row. A conflict between two sources is still shown, now also for a joined record.

### 6. External surfaces

`GET /maturation/board` keeps its shape. The totals get smaller by the double rows, and a row can hold more records.

### 6b. Operator-surface quality

Nothing new to press. The page shows fewer rows under Not reviewed; its own legend shows that number beside the others.

### 7. Multi-machine posture

The page joins the records of every machine that answered, now also when one machine still uses the older name.

### 8. Rollback cost

Revert the commit. Nothing is stored. LIVE: on with the installation.

### Conclusion

A record whose older name is written down for one feature no longer makes a second row. One case puts three older records of one feature and the work linked under the older name into its row, keeps a feature with the same title apart, and checks that the total is the reviewed ones plus the others. One case leaves an older name alone that two features claim; it is green on the old code too, a guard and not the proof. The cases that exist keep what a real conflict of names looks like.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added; a page joins its records.

### Evidence pointers

tests/unit/maturation-board.test.ts. One case puts three older records of one feature and the work linked under the older name into its row, keeps a feature with the same title apart, and checks that the total is the reviewed ones plus the others. One case leaves an older name alone that two features claim; it is green on the old code too, a guard and not the proof. The cases that exist keep what a real conflict of names looks like.

### Seen before

- **Searched:** our records, the pull requests, the spec of the page and the code that collects its records.
- **Found:** the page already joins a record by its id, and one source left out names the feature list knows, but only on the same machine.
- **Changed:** every source and every machine now joins by the names that are written down.

### Constitution check

One run, two points. The first draft claimed more than the change does; the claim is now smaller, and the code stays.

- **The cases are unit cases, not the live page.** The function they call builds the whole answer of the route, and the route has its own cases in the green run. After the installation we open the page once and compare its total with the review of that day.
- **An older name that nobody wrote down, or that two features claim, still gives a second row.** That is true and on purpose: joining by likeness could hide a feature. The record says so under Under-block, and the conclusion no longer says that the page and the review agree.

### Second-pass review

**Reviewer:** Claude Builder Four

**Concur: PASS.** Read by a non-author on 28 December 2026, and tried with invented records.

- The first reading found that work linked under an older name was lost. Three lines repaired it.
- On the new head the active project under the older name stands on the reviewed row.
- One of the two new cases is green on the old program too. It is a guard, not the proof.
- After the installation: open the page once; reviewed plus not reviewed is the total.

Tier 1. Runtime files: src/monitoring/MaturationBoard.ts. Test files: tests/unit/maturation-board.test.ts.

- **Harm removed.** The page of features showed some features twice, once under an older name and marked as not reviewed. The page and the review then never agree on how many features there are, so nobody can trust either number.
- **Smallest change.** A record under an older name joins the row of its feature when that feature's own records write the older name down. The change is one step in the function that already builds the rows.
- **Left out on purpose.** No list of names is kept, no title is compared, and nothing is deleted. The page's files stay as they are.
- **Over-block.** An older name that was written down for the wrong feature would put a record into the wrong row. The record shows its own name there, so the mistake can be seen.
- **Under-block.** A feature whose former name nobody wrote down still stands twice, once as not reviewed. An older name written down for two features joins neither, so its record keeps a row of its own.
- **Failure.** If a source cannot be read, the page names it, as before. A record that finds no feature keeps its own row.
- **Does the server wait?** No. The join runs over records the page has already read.
- **Layer and authority.** A page that reads. It decides nothing, gives no permission and starts nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page joins the records of every machine that answered, now also when one machine still uses the older name.
- **External surfaces.** `GET /maturation/board` keeps its shape. The totals get smaller by the double rows, and a row can hold more records.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** our records, the pull requests, the spec of the page and the code that collects its records.
- **Found:** the page already joins a record by its id, and one source left out names the feature list knows, but only on the same machine.
- **Changed:** every source and every machine now joins by the names that are written down.

### Constitution check

One run, two points. The first draft claimed more than the change does; the claim is now smaller, and the code stays.

- **The cases are unit cases, not the live page.** The function they call builds the whole answer of the route, and the route has its own cases in the green run. After the installation we open the page once and compare its total with the review of that day.
- **An older name that nobody wrote down, or that two features claim, still gives a second row.** That is true and on purpose: joining by likeness could hide a feature. The record says so under Under-block, and the conclusion no longer says that the page and the review agree.

### Framework generality

The page reads records of the agent server, the same for every framework.

## Member: A held card waits for the running session that recorded it

- **Harm:** A session that records a request keeps the card for itself, so that nobody else begins the same work. After a day without a note the board looks whether that session is still running. For a Telegram conversation this look always said no, also when the session was running. The card then went to a second session, and two sessions could answer the same person.
- **Smallest change:** The look now reads the topic that a running session carries, or the topic its terminal is registered for. It is a small function with the real type of a session, so that a wrong field name fails the type check.
- **Left out on purpose:** The quiet time, the order of the cards, the text for a new session and every other rule of the board stay as they are. Conversations in the app are looked up by their alias as before. For Slack the look still says that it cannot tell. No session is started, ended or written to by this change.

### Summary of the change

isRecordingSessionLive(conversationKey, running, find) in WorkBoardRuntime.ts takes the place of the look written inside server.ts, which asked for topicId on records that carry telegramTopicId.

### Decision-point inventory

When does a held card go to another session? When its own session is not running any more, as the design says. What if the session is only silent? It keeps the card: a long silent run is not a dead session. Why a function of its own? So that the type check and a test can reach it.

### 1. Over-block

A card can wait longer than before, for as long as its session runs. If that session has forgotten the card, nobody else takes it in the meantime. One reminder to the session after the quiet time is ordered as the next change of this place.

### 2. Under-block

None new. A conversation in Slack is treated as before.

### 3. Level-of-abstraction fit

Simplest sound route: The place where the board already asks whether the recording session is running.

### Framework generality

It holds for every session program alike: the topic belongs to the session, not to the program that runs in it.

### 4. Signal and authority

None is added. The board may do what it could do before; it now does it on a true answer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An approval or an answer by a person lifts a hold only when no session of the conversation is running. That rule reads the same look, so it now works as it was written.

### 6. External surfaces

Fewer double answers to one request. No page, setting or text is new.

### 7. Multi-machine posture

The machine that leads the board looks at the sessions it runs itself, as before. A session of the conversation on another machine is not seen by this look, as before; that belongs to the same next change.

### 8. Rollback cost

Reverting brings back the look that never finds a Telegram session. Nothing has to be cleaned up.

### Conclusion

A running session keeps the card it recorded. To be looked at after the installation, reading only: in the log of the board, does any card leave its first session while that session is still running?

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored by this change.

### Evidence pointers

tests/unit/agent-work-cards-runtime.test.ts. To be looked at after the installation, reading only: in the log of the board, does any card leave its first session while that session is still running?

### Seen before

- **Searched:** every place in server.ts that reads a topic from a session, the runtime of the work board, and its tests.
- **Reused:** the list of running sessions, and the same two questions that the server already asks before it restarts a session that died at its start.
- **Not used:** a new list of who works on what. The sessions already carry their topic.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Verify the state, not its symbol.** A conversation has one session at a time, and a hold belongs to the conversation: the card names the conversation, not a process. When the first session has been replaced by a new one of the same conversation, that new one reads the same messages and is the right holder. That is the rule of the approved design, and this change does not alter it.
- **Cross-machine coherence.** Right, and not new: a session of the conversation on another machine was not seen before and is not seen now. This change makes nothing worse there. The next change of this place, already ordered with a date, lets the look also ask the paired machines, and treats a silent machine as unknown.
- **Accepted intake must drain.** Right as a limit, and named in this record. Until now such a card came free only because the look was always wrong, and two sessions then worked on one request. The same next change gives the running session one reminder, and after a second quiet time the hold ends.
- **Judgment within floors.** Kept: that a silent session is no dead session was decided in the approved design. This change only makes the look tell the truth about it.
- **No deferrals.** The next change has an owner, the builder of this one, a number of its own, and a date: its code is due on 31 December 2026.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, read the whole difference on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 92a73d7e660cc3378a3de25d787a20b0af702936.

1. The look reads the topic that a running session carries, or the topic its terminal is registered for. A terminal without a registration never matches. Checked.
2. Slack still answers that it cannot tell, and an unknown app conversation counts as not running, both as before. Checked.
3. Every other place in server.ts that reads a topic in this way was looked at. The only one left reads it from a job, which has that field. Checked.
4. Without the change, the same case fails at the comparison that is replaced here, so it shows the fault itself. Checked.
5. Accepted: until now a hold always ended after the quiet time. From now on a running session keeps its card also when it has forgotten it. A reminder to that session is ordered as the next change of this place.

Tier 1. Runtime file: src/core/WorkBoardRuntime.ts, src/commands/server.ts. Test file: tests/unit/agent-work-cards-runtime.test.ts.

- **Harm removed.** A session that records a request keeps the card for itself, so that nobody else begins the same work. After a day without a note the board looks whether that session is still running. For a Telegram conversation this look always said no, also when the session was running. The card then went to a second session, and two sessions could answer the same person.
- **Smallest change.** The look now reads the topic that a running session carries, or the topic its terminal is registered for. It is a small function with the real type of a session, so that a wrong field name fails the type check.
- **Left out on purpose.** The quiet time, the order of the cards, the text for a new session and every other rule of the board stay as they are. Conversations in the app are looked up by their alias as before. For Slack the look still says that it cannot tell. No session is started, ended or written to by this change.
- **Over-block and under-block.** Whether a held card still waits for the session that recorded it.
- **Failure.** If the list of sessions cannot be read, the step of the board fails as before and is tried again at the next step; no card is handed over because of it.
- **Does the server wait?** None. The list of running sessions was already read at this place.
- **Layer and authority.** None is added. The board may do what it could do before; it now does it on a true answer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads the board looks at the sessions it runs itself, as before. A session of the conversation on another machine is not seen by this look, as before; that belongs to the same next change.
- **External surfaces.** Fewer double answers to one request. No page, setting or text is new.
- **Rollback.** Reverting brings back the look that never finds a Telegram session. Nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in server.ts that reads a topic from a session, the runtime of the work board, and its tests.
- **Reused:** the list of running sessions, and the same two questions that the server already asks before it restarts a session that died at its start.
- **Not used:** a new list of who works on what. The sessions already carry their topic.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Verify the state, not its symbol.** A conversation has one session at a time, and a hold belongs to the conversation: the card names the conversation, not a process. When the first session has been replaced by a new one of the same conversation, that new one reads the same messages and is the right holder. That is the rule of the approved design, and this change does not alter it.
- **Cross-machine coherence.** Right, and not new: a session of the conversation on another machine was not seen before and is not seen now. This change makes nothing worse there. The next change of this place, already ordered with a date, lets the look also ask the paired machines, and treats a silent machine as unknown.
- **Accepted intake must drain.** Right as a limit, and named in this record. Until now such a card came free only because the look was always wrong, and two sessions then worked on one request. The same next change gives the running session one reminder, and after a second quiet time the hold ends.
- **Judgment within floors.** Kept: that a silent session is no dead session was decided in the approved design. This change only makes the look tell the truth about it.
- **No deferrals.** The next change has an owner, the builder of this one, a number of its own, and a date: its code is due on 31 December 2026.

### Framework generality

It holds for every session program alike: the topic belongs to the session, not to the program that runs in it.
