# Side-Effects Review — Group: promises close with a word, a pause reads as a pause, and one list cleans the log

**Version / slug:** `group-a-word-at-closing-a-true-pause-one-list`

**Change class:** correction — corrects: observed: in the week before 27 December 2026 about half of all closed promises carried no word about what was done, and three promises to the owner that were not fully kept were among them; on 27 December 2026 a project that was paused by plan stood on the Work page as stalled for weeks; on 26 December 2026 the cleaning step for the repair log used a short list of its own beside the shared list, and its test ran a copy of the code — surface: closing a promise and the line under a project's name on the Work page and every log text written for a repair session

1. **Harm, one per member:** (1) A promise can be closed without a word about what was done. In the week before 27 December 2026 about half of all closed promises carried nothing, and among them were three promises to the owner that had not been fully kept. Nobody could see that from the record. (2) A project that rests by plan can stand on the Work page as "Stalled since" a day weeks ago. The owner reads that something is stuck, although nobody is meant to work on it. It happens to projects that the Chief of Staff also checks, because the page then shows only what the check says. (3) When a server keeps crashing, the lifeline writes the last log lines into a file for a repair session and cleans them first. That step kept a list of its own beside the shared one, and its test checked a copy of the code instead of the program.
2. **Smallest change:** (1) The route that closes a promise asks for one sentence or a message number. Without either it closes nothing and says in one line what to send. The two page buttons send a fixed sentence that is true: closed by hand on the page. LIVE: on with the installation. (2) When the check says "stalled" or "quiet" and the project's own record says "paused", the page says "Paused since" and the day. LIVE: on with the installation. (3) The text goes through the shared, maintained list as well. The test runs the real class; more than 800 lines of copies are gone. LIVE: after the next restart of the lifeline.
3. **Left out:** (1) Nothing judges the sentence, and nothing old is touched. The server's own closings do not use this route and stay as they are. (2) The checks go on, and nothing is started, stopped or asked. A project that is moving, waiting for the owner or finished keeps its words. (3) The step keeps its own list, because that one also covers shapes of its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Closing a promise asks for one sentence or a message number | group-a-word-at-closing-a-true-pause-one-list.md | upgrades/side-effects/a-word-at-closing-a-true-pause-one-list.eli16.md |
| The Work page reads the pause from the record of the project | group-a-word-at-closing-a-true-pause-one-list.md | upgrades/side-effects/a-word-at-closing-a-true-pause-one-list.eli16.md |
| The cleaning of the repair log uses the shared, maintained list | group-a-word-at-closing-a-true-pause-one-list.md | upgrades/side-effects/a-word-at-closing-a-true-pause-one-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one asks for a sentence when a promise is closed, one shows a planned pause on the Work page as a pause, and one cleans the log for a repair session with the shared list, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the sentence a revert does. For the words a revert does. For the cleaning a revert does.

## Side-effects questions

1. **Over-block:** A caller that closes a promise with an empty body is refused and must send one sentence; the promise stays open with its reminders. A pause that somebody forgot to end hides a stall; the page then shows the old day, and the project reads "Moving" again as soon as something happens. The shared list may paint over a harmless word that looks like a key; a test shows that an ordinary log line stays unchanged.
2. **Under-block:** A sentence can say nothing useful, such as "done"; no program judges the words. A project whose record is not paused still reads as stalled, also if somebody meant it to rest. No list knows every shape a secret can have.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The route checks only that a field is not empty; the same callers as before may close a promise. Words on a page decide nothing. Cleaning a text gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An older machine can still pass on a closing without a word until it is updated. If the project records cannot be read, the row keeps the words of the check, as before. If the shared cleaning step fails or gets more than a million characters, it replaces the whole text with a marker.
6. **External surfaces:** One route answers 400 where it closed a promise before, and the guide for agents names the field; On the Work page and in the project list of the app a paused project stands in the group "Paused"; The file that a repair session reads after repeated crashes may have more words painted over.
7. **Multi-machine posture:** The question is asked on the machine that receives the call, also when the promise lives on another machine. The page is built on the machine that answers, from its project records; an older one shows the old words until its next update. The file is written and read on the machine whose server crashed.
8. **Rollback cost:** revert the commit, or one member's files. A promise closes without a word again; sentences written by then stay with their promises. Such a project reads "Stalled since" again. The log is cleaned with the short list alone again.

## Framework generality

The route for promises is the same for every agent framework. The page reads project records and does not look at which engine a session runs. The cleaning does not look at which engine the repair session runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- With the new tests on the old code exactly the planned cases fail. With the change, joined with main, on 27 December 2026: 1,901 unit cases in 130 files, 377 integration cases in 31 files and 118 end-to-end cases in 20 files pass.
- With the new tests on the old code exactly the planned cases fail. With the change, joined with main, on 27 December 2026: 1,037 unit cases in 33 files, 316 integration cases in 17 files and 64 end-to-end cases in 10 files pass; ten unit cases that need a script outside the repository are skipped, as on main. One end-to-end case got a second question afterwards; the changed files ran again and pass.
- Joined with main, on our own Linux test machine on 27 December 2026: all 52 cases of 3 files pass, none skipped; sixteen invented shapes and one harmless line run through the real method.

## 6b. Operator-surface quality

Both buttons "Mark as done" keep their place, their label and their answer. The line of a paused project uses words the page already has for other paused projects. The log file has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

- Screenshots: no visible change — both buttons "Mark as done" look and read as before and only send a fixed sentence along; a paused project uses the words and the group the Work page already shows for other paused projects.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The route starts nothing. The page starts nothing. The repair session starts exactly as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The route already took the sentence, but never asked for it. The page already showed a pause from the record, but only for projects the Chief of Staff does not check. Other stored text already uses the shared list; one more place uses it now.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the promises; one run for the paused project; one run for the repair log), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, four possible points, all answered in the record of the change., One completed run on 27 December 2026, two possible points, both answered in the record of the change., One completed run on 26 December 2026, 113 standards, three possible points, all answered in the record of the change..

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A promise closes only with a word about what was done

- **Harm:** A promise can be closed without a word about what was done. In the week before 27 December 2026 about half of all closed promises carried nothing, and among them were three promises to the owner that had not been fully kept. Nobody could see that from the record; it took a reader and the owner's own messages to find out.
- **Smallest change:** The route that closes a promise asks for one sentence or a message number. Without either it closes nothing and says in one line what to send. The two page buttons send a fixed sentence that is true: closed by hand on the page.
- **Left out on purpose:** Nothing judges the sentence, and nothing old is touched. The server's own closings do not use this route and stay as they are. No setting, timer, store or review.

### Summary of the change

POST /commitments/:id/deliver answers 400 `proof-needed` when neither `evidence` nor `deliveryMessageId` holds anything, for an open promise here and for one that lives on another machine. The check stands before the forwarding. The two page buttons send the sentence "Closed by hand on the page.".

### Decision-point inventory

None. The field is empty or it is not.

### 1. Over-block

A caller that sends an empty body gets a 400 and must send one sentence. All callers were looked up: the two page buttons send it now, and the agent's written instruction asks for it. A program that calls this route by itself and ignores the answer would leave the promise open; none was found in the product. The safe side is that a promise stays on the list, where its reminder brings it back.

### 2. Under-block

A sentence can say nothing useful, such as "done". That is known and accepted: the point is a trace a person can follow, and a program that marks sentences would be a new judge. Closings by the server itself (a merged pull request, a sent update) do not use this route; three of those five places write no sentence today, and almost none of the bare closings counted came from them. An older machine can still pass on a bare closing until it is updated.

### 3. Level-of-abstraction fit

Simplest sound route: the question stands at the one place where agents and pages close a promise. A later review of bare closings would cost a reader each time, and the memory of what was done would be gone by then.

### Framework generality

The route is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The route checks only that a field is not empty, like the length limits beside it. It does not judge the words and has no authority over what counts as done. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No words are compared and no model is asked.

### 5. Interactions

A refusal changes nothing: the promise stays open with its reminders. An unknown or already closed promise on this machine gets the same answer as before. A promise that is already closed on another machine answers an empty call with the refusal first, and with the old answer once a sentence is sent. A work card tied to the promise gets its note as before, now with the sentence in it.

A promise that belongs to another machine is closed there, and that machine takes a message number only as text; anything else it leaves out without a word. So the number is always handed on as text. A test holds this.

### 6. External surfaces

One route answers 400 `proof-needed` where it closed before. The old and the new page send a fixed sentence. The text of the agent's instructions and of the list of abilities names the field. Nothing is sent to a person.

### 6b. Operator-surface quality

The page looks the same and the buttons work the same. The owner never has to type a proof.

### 6c. Delight the user

Before and after look the same on every screen. The button "Mark as done" on the Promises page, and the same button on the older page, keep their place, their label and their answer "Marked as done."; the request behind them now carries one fixed sentence. No page shows that sentence, it stands in the record of the promise. The phone apps are not touched.

- Screenshots: no visible change — only the body of the request behind an existing button changes, and no text, button, size or place on any screen moves.

### 7. Multi-machine posture

The question is asked on the machine that receives the call, also when the promise lives on another machine; then nothing is sent on until there is a word. Mixed versions work: an updated machine accepts what an older one passes on.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

A closed promise now says why. One unit case sends an empty body, an empty sentence and an empty number: each is refused, the answer names the field, and the promise is still open; then one sentence closes it and is kept. One line over the forwarding route shows that nothing travels to the other machine without a word, one in the started server that the refusal is live there, and one on the page that its button sends the sentence. All of them are red without the change.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/commitment-routes.test.ts, tests/unit/console-promises.test.ts, tests/integration/commitments-deliver-same-origin.test.ts, tests/e2e/commitments-api-lifecycle.test.ts, tests/e2e/commitments-deliver-same-origin-lifecycle.test.ts, tests/e2e/agent-work-cards-alive.test.ts, tests/e2e/console-home-lifecycle.test.ts. One unit case sends an empty body, an empty sentence and an empty number: each is refused, the answer names the field, and the promise is still open; then one sentence closes it and is kept. One line over the forwarding route shows that nothing travels to the other machine without a word, one in the started server that the refusal is live there, and one on the page that its button sends the sentence. All of them are red without the change.

### Seen before

- **Searched:** the record of promises, the route, the review that closes promises by itself, and the pages and jobs that close one.
- **Found:** the review of promises refuses a closing without proof since it was built. The route agents use every day already took the sentence, but never asked for it.
- **Changed:** the existing route. Nothing stands beside it.

### Constitution check

One run, four points. The code stays; two were missing in the paper and stand here now.

- **Verify the state, not its symbol (any sentence is accepted, also the fixed one of the page):** right as a limit, and named above. The change does not claim that a closed promise was kept. It leaves a trace that a person or a later review can check; before, there was none. The page's sentence says only what is true, that a hand closed it, and it can be counted.
- **Coherence between machines (an older machine can pass on a bare closing):** only until that machine is updated. Refusing it at the receiving end would leave a promise open on one machine that the other already shows as closed.
- **Migration parity (no update path for existing agents):** there is one. The instruction stands in the template, and every update builds the reference files of each existing agent new from it; an agent that never read it gets the wording in the refusal itself. The program needs no stored data changed.
- **An agent serves a team (who may close, who may see):** unchanged. The same callers as before may close a promise, and the sentence is shown where the promise and its work card were already shown, to the same people.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- "Pending" is the only open state in which a promise can be closed, so an unknown or closed promise on this machine keeps its old answer. The refusal stands before the forwarding and changes nothing.
- A promise that is already closed on another machine answers an empty call with the refusal first and gives the old answer to the next call, which carries a sentence. Harmless, and named above.
- No caller was missed in the program, the pages, the scripts, the skills or the jobs, and none closes in the background.
- Two guide texts still showed the bare call. They ask for the sentence now.

Tier 1. Runtime files: src/server/routes.ts, src/server/CapabilityIndex.ts, src/scaffold/templates.ts, src/data/awareness/agent-work-cards.md, src/data/awareness/overdue-promise-follow-through.md, dashboard/index.html, dashboard/console/promises.js. Test file: tests/unit/commitment-routes.test.ts, tests/unit/console-promises.test.ts, tests/integration/commitments-deliver-same-origin.test.ts, tests/e2e/commitments-api-lifecycle.test.ts, tests/e2e/commitments-deliver-same-origin-lifecycle.test.ts, tests/e2e/agent-work-cards-alive.test.ts, tests/e2e/console-home-lifecycle.test.ts. The description docs/specs/user-intent-alignment.md names the kinds that are stored, and those stay the same.

- **Harm removed.** A promise can be closed without a word about what was done. In the week before 27 December 2026 about half of all closed promises carried nothing, and among them were three promises to the owner that had not been fully kept. Nobody could see that from the record; it took a reader and the owner's own messages to find out.
- **Smallest change.** The route that closes a promise asks for one sentence or a message number. Without either it closes nothing and says in one line what to send. The two page buttons send a fixed sentence that is true: closed by hand on the page.
- **Left out on purpose.** Nothing judges the sentence, and nothing old is touched. The server's own closings do not use this route and stay as they are. No setting, timer, store or review.
- **Over-block.** A caller that sends an empty body gets a 400 and must send one sentence. All callers were looked up: the two page buttons send it now, and the agent's written instruction asks for it. A program that calls this route by itself and ignores the answer would leave the promise open; none was found in the product. The safe side is that a promise stays on the list, where its reminder brings it back.
- **Under-block.** A sentence can say nothing useful, such as "done". That is known and accepted: the point is a trace a person can follow, and a program that marks sentences would be a new judge. Closings by the server itself (a merged pull request, a sent update) do not use this route; three of those five places write no sentence today, and almost none of the bare closings counted came from them. An older machine can still pass on a bare closing until it is updated.
- **Failure.** A refusal changes nothing: the promise stays open with its reminders. An unknown or already closed promise on this machine gets the same answer as before. A promise that is already closed on another machine answers an empty call with the refusal first, and with the old answer once a sentence is sent.
- **Does the server wait?** No. Nothing is read or asked.
- **Layer and authority.** The route checks only that a field is not empty, like the length limits beside it. It does not judge the words and has no authority over what counts as done. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The question is asked on the machine that receives the call, also when the promise lives on another machine; then nothing is sent on until there is a word. Mixed versions work: an updated machine accepts what an older one passes on.
- **External surfaces.** One route answers 400 `proof-needed` where it closed before. The old and the new page send a fixed sentence. The text of the agent's instructions and of the list of abilities names the field. Nothing is sent to a person.
- **Rollback.** Revert the commit. Sentences written by then stay with their promises.

### Seen before

- **Searched:** the record of promises, the route, the review that closes promises by itself, and the pages and jobs that close one.
- **Found:** the review of promises refuses a closing without proof since it was built. The route agents use every day already took the sentence, but never asked for it.
- **Changed:** the existing route. Nothing stands beside it.

### Constitution check

One run, four points. The code stays; two were missing in the paper and stand here now.

- **Verify the state, not its symbol (any sentence is accepted, also the fixed one of the page):** right as a limit, and named above. The change does not claim that a closed promise was kept. It leaves a trace that a person or a later review can check; before, there was none. The page's sentence says only what is true, that a hand closed it, and it can be counted.
- **Coherence between machines (an older machine can pass on a bare closing):** only until that machine is updated. Refusing it at the receiving end would leave a promise open on one machine that the other already shows as closed.
- **Migration parity (no update path for existing agents):** there is one. The instruction stands in the template, and every update builds the reference files of each existing agent new from it; an agent that never read it gets the wording in the refusal itself. The program needs no stored data changed.
- **An agent serves a team (who may close, who may see):** unchanged. The same callers as before may close a promise, and the sentence is shown where the promise and its work card were already shown, to the same people.

### Framework generality

The route is the same for every agent framework; the change does not look at which one runs.

## Member: A paused project reads as paused, not as stalled

- **Harm:** A project that rests by plan can stand on the Work page as "Stalled since" a day weeks ago. It was seen on 27 December 2026. The owner reads that something is stuck, although nobody is meant to work on it. It happens only to projects that the Chief of Staff also checks, because the page then shows only what the check says.
- **Smallest change:** When the check says "stalled" or "quiet" and the project's own record says "paused", the page says "Paused since" and the day. A few lines, with the words the page already uses for other paused projects.
- **Left out on purpose:** The checks go on, and nothing is started, stopped or asked. A project that is moving, waiting for the owner or finished keeps its words, also when a paused record exists.

### Summary of the change

`composeProjects` takes the pause from the project records it already gets. If the settled state is `stalled` or `quiet` and the topic has a paused record and no active one, the row gets the state `paused` and the words the page uses for other paused projects.

### Decision-point inventory

None. The record says paused or it does not.

### 1. Over-block

A paused record that somebody forgot to end would hide a stall. The page then says "Paused since" with the day, so the old date is in sight; as soon as something happens in the project, it reads "Moving" again. The pause also wins when work went on after it and then stopped: such a project lies among the paused ones, because its record says so. The Chief of Staff still checks it.

### 2. Under-block

The single row in the answer to a tap is built without the project records and still carries the old words. The Work page does not use it: it reads the whole list again. A project whose record is not paused still reads as stalled, also if somebody meant it to rest.

### 3. Level-of-abstraction fit

Simplest sound route: both facts already meet in this one function. A second pause in the Chief of Staff's record would have to be kept in step by hand.

### Framework generality

The page reads project records; it does not look at which engine a session runs.

### 4. Signal and authority

Words on a page. Nothing is decided, started or held. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No words are compared and no model is asked.

### 5. Interactions

If the project records cannot be read, the page says so as before and the row keeps the words of the check. The page already has a group for paused projects and sorts it last. The buttons of the row stay, because the check goes on.

### 6. External surfaces

The Work page and the project list of the app, which read the same answer. The row stands in the group "Paused" instead of among the open ones.

### 6b. Operator-surface quality

The word that worries falls away, and the row moves to the group "Paused". The day of the pause is shown. Nothing new to press.

### 7. Multi-machine posture

The page is built on the machine that answers, from its project records. An older machine shows the old words until its next update.

### 8. Rollback cost

Revert the commit. No stored data. LIVE: on with the installation.

### Conclusion

A pause reads as a pause. One new case in the existing test file: with a paused record, a stalled and a quiet project read "Paused since" and the day, a moving one stays "Moving"; without the record the stalled one stays "Stalled". And one existing end to end case asks the real server for a project that is quiet and paused in its own record. On the old code exactly these two cases fail.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/work-projects-quiet-stalled.test.ts, tests/e2e/work-door-project-rows-alive.test.ts. One new case in the existing test file: with a paused record, a stalled and a quiet project read "Paused since" and the day, a moving one stays "Moving"; without the record the stalled one stays "Stalled". And one existing end to end case asks the real server for a project that is quiet and paused in its own record. On the old code exactly these two cases fail.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page.
- **Found:** the page already shows a pause from the record, but only for projects the Chief of Staff does not check.
- **Changed:** the same function; it now reads the pause for both kinds. Nothing stands beside it.

### Constitution check

One run, two points. The code stays; both are made clearer here.

- **Verify the state, not its symbol (the single row in the answer to a tap):** the Work page does not use that row. After a tap it reads the whole list again, and there the pause is read. Only a caller that keeps the single row sees the old word until its next read.
- **Live proof before done (the case is a unit test):** the case runs the real function that writes the words for the page and the app. After the installation the page is opened once at phone and computer width, and the paused project is looked at. That is an open point of the author until it is done.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- One place. Only "stalled" and "quiet" change; the buttons of the row and what the owner is asked stay as they are.
- The pause also wins when something happened after it. Accepted, because the record says paused and the check goes on; it is named above.

Tier 1. Runtime files: src/server/workProjectsRoutes.ts. Test files: tests/unit/work-projects-quiet-stalled.test.ts, tests/e2e/work-door-project-rows-alive.test.ts.

- **Harm removed.** A project that rests by plan can stand on the Work page as "Stalled since" a day weeks ago. It was seen on 27 December 2026. The owner reads that something is stuck, although nobody is meant to work on it. It happens only to projects that the Chief of Staff also checks, because the page then shows only what the check says.
- **Smallest change.** When the check says "stalled" or "quiet" and the project's own record says "paused", the page says "Paused since" and the day. A few lines, with the words the page already uses for other paused projects.
- **Left out on purpose.** The checks go on, and nothing is started, stopped or asked. A project that is moving, waiting for the owner or finished keeps its words, also when a paused record exists.
- **Over-block.** A paused record that somebody forgot to end would hide a stall. The page then says "Paused since" with the day, so the old date is in sight; as soon as something happens in the project, it reads "Moving" again. The pause also wins when work went on after it and then stopped: such a project lies among the paused ones, because its record says so. The Chief of Staff still checks it.
- **Under-block.** The single row in the answer to a tap is built without the project records and still carries the old words. The Work page does not use it: it reads the whole list again. A project whose record is not paused still reads as stalled, also if somebody meant it to rest.
- **Failure.** If the project records cannot be read, the page says so as before and the row keeps the words of the check.
- **Does the server wait?** No. Nothing is read or asked.
- **Layer and authority.** Words on a page. Nothing is decided, started or held. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page is built on the machine that answers, from its project records. An older machine shows the old words until its next update.
- **External surfaces.** The Work page and the project list of the app, which read the same answer. The row stands in the group "Paused" instead of among the open ones.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page.
- **Found:** the page already shows a pause from the record, but only for projects the Chief of Staff does not check.
- **Changed:** the same function; it now reads the pause for both kinds. Nothing stands beside it.

### Constitution check

One run, two points. The code stays; both are made clearer here.

- **Verify the state, not its symbol (the single row in the answer to a tap):** the Work page does not use that row. After a tap it reads the whole list again, and there the pause is read. Only a caller that keeps the single row sees the old word until its next read.
- **Live proof before done (the case is a unit test):** the case runs the real function that writes the words for the page and the app. After the installation the page is opened once at phone and computer width, and the paused project is looked at. That is an open point of the author until it is done.

### Framework generality

The page reads project records; it does not look at which engine a session runs.

## Member: The log for a repair session is cleaned with the shared list too

### What this change holds

Harm. When a server keeps crashing, the lifeline writes the last log lines into a file for a repair session and cleans them first. That step kept a list of its own beside the shared one, and its test checked a copy of the code instead of the program.
Smallest change. The text goes through the shared, maintained list as well. The test runs the real class; more than 800 lines of copies are gone.
Left out. The step keeps its own list, because that one also covers shapes of its own.

### Decision points

None that blocks anything. The step only paints over parts of a text.

### Over-block and under-block

The shared list may paint over a harmless word that looks like a key. A test proves that an ordinary log line stays unchanged.

### Failure modes

If the shared cleaning step fails or gets more than a million characters, it replaces the whole text with a marker, so nothing leaks but the repair session reads no log from that source. Both logs are cut to their last 100 lines before that.

### Self-action

None. The repair session starts exactly as before.

### Class-Closure Declaration

`unbounded-self-action`: n/a, a cleaning step for text is widened and no action is added.

### Signal vs authority

Unchanged. The change adds no check and no permission; it only cleans text.

### Multi-machine posture

machine-local BY DESIGN: the file is written and read on the machine whose server crashed. An update brings the change to every machine.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the cleaning lists in the program, and earlier changes to the shared one.
- **Found:** src/core/durableSecretScrub.ts, written because several copies of such a list had drifted apart; other stored text already uses it (#3621).
- **Differs:** nothing new is built. One more place uses the shared list.

### Constitutional review

One run on 26 December 2026, 113 standards, three possible findings, each answered:

- **The limits of the shared list.** They are older than this change and are not touched here. The list is kept in one place, so a later improvement there reaches this log as well.
- **Only the last 100 lines are kept.** Older than this change and not touched. The output of the crash itself is taken separately at the moment of the crash, so it does not depend on those lines.
- **The file may hold material of several people.** It lies in the folder of the agent on the machine whose server crashed, as before, and is read only by the repair session. This change makes it hold less, not more.

### Second-pass review

**simplestRobustRoute** Outcome: one maintained list decides what is painted over in the repair log. Failure prevented: a second list that nobody keeps up to date. Simpler route: extending the short list would drift again. Guard: sixteen shapes run through the real method.

**Reviewer:** A second reader who did not write this change (another model) read both files against the old version on 26 December 2026, asked for two repairs with a test row each, and passed the final head on 27 December 2026.
