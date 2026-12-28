# Side-Effects Review — Group: requests nobody has are listed, a notice opens its chat, a feature is ready only when it is

**Version / slug:** `group-listed-requests-notice-buttons-open-conditions`

**Change class:** correction — corrects: observed: on 28 December 2026 requests of the owner stood in projects without a running session and nobody was told about them, and the page Notifications showed notices about a conversation and offered no way into it, only Mark read, and the list of features called some of them ready although their own design still asked for more — surface: the list of requests of the owner, the notices on the page Notifications, and the list of features

1. **Harm, one per member:** (1) A request of the owner can belong to a project that no session is working on. Nobody was told, so it waited without an end. (2) The page Notifications lists what the agent wanted to say while the phone was quiet. To answer a notice, the reader had to leave the page and look for the right conversation. (3) The list of features looks only at measured numbers. Features whose design asks for more stood in it as ready, and a decision for all agents was taken on that word.
2. **Smallest change:** (1) The daily review marks such requests, and the coordinating agent gets them as one list a day; the existing route shows them too. The review now also reads the conversation of a project when it is written as text. LIVE: on with the installation. (2) Under the time of a notice stands one button that opens its conversation. It appears only when the conversation is on the list that this reader already receives. LIVE: on with the installation. (3) One optional field on an entry of the list, one state for it, and one line on the page. LIVE: on with the installation.
3. **Left out:** (1) Starting a session, and a message to the owner. (2) Stays as it is: the text and the order of the notices, Mark read, the choices what is pushed, and the warnings about computers. (3) Stays as it is: whether a feature is switched on is decided as before, and the numbers and their limits are not touched.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Requests of the owner that no session works on stand in one list for the coordinating agent | group-listed-requests-notice-buttons-open-conditions.md | upgrades/side-effects/listed-requests-notice-buttons-open-conditions.eli16.md |
| A notice on the page Notifications has a button that opens its conversation | group-listed-requests-notice-buttons-open-conditions.md | upgrades/side-effects/listed-requests-notice-buttons-open-conditions.eli16.md |
| The list of features names a condition of the design that is still open and does not call the feature ready | group-listed-requests-notice-buttons-open-conditions.md | upgrades/side-effects/listed-requests-notice-buttons-open-conditions.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shows the coordinating agent which requests nobody has, one puts a button on a notice that opens its conversation, and one names a condition that is still open before a feature is called ready, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the list a revert does. For the button a revert does. For the open condition a revert does.

## Side-effects questions

1. **Over-block:** A request can stay on the list although a new session is already working on it, until a card or a commitment carries it. A notice about a conversation in a chat service other than Telegram gets no button, because the stored notice does not say which one it was. A condition that has been met but still stands in the file keeps a feature from being called ready. The page names it with its place.
2. **Under-block:** A request that belongs to no project, or whose conversation two projects name, is not on this list. When the list of conversations cannot be read, no button is shown at all. A design with an open condition that nobody has entered is still called ready when its numbers are met.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list is a signal; the coordinating agent decides. The button only leads there; the server checks what a reader may read. The field can only hold back the word ready; it switches nothing on or off. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Stuck requests that have a session still go to that session. If the letter cannot be sent, the list stays at its route. Opening the conversation does not mark the notice as read; the links from a warning to a computer are not touched. The daily report also says who decides about each feature; both read the same entry and do not overlap.
6. **External surfaces:** The route for the requests of the owner has one more filter, and one internal letter a day goes to the coordinating agent; One more button on a notice on the page Notifications; One more state and one more line on the page of features.
7. **Multi-machine posture:** The review runs on the machine that leads; its results reach the others as before. The list of conversations comes from the server and covers all computers that answer. Each machine reads the list from its own version; an older machine sends no condition and calls the feature ready in its own answer.
8. **Rollback cost:** revert the commit, or one member's files. The marks stay in the records and older code ignores them. The buttons go away; the notices stay. The field and the eight conditions go away; nothing is stored on a machine.

## Framework generality

The review is the same for every engine. The page is the same for every engine. The list does not depend on the program that runs a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The list of requests, on 28 December 2026: exactly the planned cases fail without the change, and all pass with it.
- The button of a notice, on 28 December 2026: exactly the one planned case fails without the change, and all pass with it.
- The open condition of a feature, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

The pages look the same. A notice on the page Notifications has one more button above Mark read. The opened entry of a feature has one more line where something is open.

## 6c. Delight the user

A request is seen until somebody has it, an answer is one tap away, and the word ready can be trusted.

The pictures come from a real browser with invented content.

The notices on the page Notifications, 390 points wide:

- Before: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/before-1-notices-390.png
- After: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/after-1-notices-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/before-1-notices-1280.png
- After: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/after-1-notices-1280.png

The feature page, 390 points wide:

- Before: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-390.png
- After: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-1280.png
- After: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The daily review that exists sends one letter more; it is written anew from the records of that day. Nothing repeats. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The review left out requests without a session. The page offered no way into the conversation. The list looked only at the numbers.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the list of requests; one run for the button of a notice; one run for the open condition of a feature), every run completed; every point is answered in the member's record: One completed run for the list of requests on 28 December 2026, three points, all are answered in its record, One completed run for the button of a notice on 28 December 2026, 113 standards and three points, all are answered in its record, One completed run for the open condition of a feature on 28 December 2026, 113 standards and six points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/a-notice-leads-to-its-conversation/before-1-notices-390.png, upgrades/side-effects/shots/a-notice-leads-to-its-conversation/after-1-notices-390.png, upgrades/side-effects/shots/a-notice-leads-to-its-conversation/before-1-notices-1280.png, upgrades/side-effects/shots/a-notice-leads-to-its-conversation/after-1-notices-1280.png, upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-390.png, upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-390.png, upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-1280.png, upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-1280.png. A notice with a known conversation has a filled button with its name, one without a known name says Open the conversation, and a notice about no conversation looks as before. Before, three features are called ready to move up. Now it is one, and the opened entry says that a condition is still open and names it, at both widths.

## Member: Requests that nobody has stand in one list

- **Harm:** A request of the owner can belong to a project that no session is working on. Nobody is told about it, so it waits without an end. The review found several such requests, and none of them had a card or a commitment.
- **Smallest change:** The daily review marks such requests, and the coordinating agent gets them as one list a day. The list can be read at the route that already gives the requests. A project record gives its conversation as text; the review now reads that too, for the session, the pause and a request without a project.
- **Left out on purpose:** No session is started, the owner gets no message, and there is no new page, job or setting.

### Summary of the change

The daily review marks an owner's open request when its project and the chat it was asked in have no live session and no open card or commitment carries it. A second review in a row that finds the same puts it on the list. `GET /intent/requests?waiting=1` gives the list, and the coordinating agent gets it in one letter a day. An open card or commitment ends the wait, and so does the owner's own recorded pause of the project. When the card or commitment ends and the request is still open, the wait starts again.

A project record gives its conversation as text, and the review only read numbers. It now reads both, for the session of a project and for its pause. A request that has no project gets the one whose record names its conversation, when exactly one does; never in the coordinating agent's chat, which takes requests for every project.

### Decision-point inventory

None is added. The list follows records, and a request whose project is known from a record is no longer put before the judge that chooses one.

### 1. Over-block

A request can stay on the list although a new session is already working on it, until a card or a commitment carries it. The list then shows one line too many.

### 2. Under-block

A request without a project is not on this list; its session is chosen by the rule that exists. A chat that two project records name gives a request no project. A request from a private conversation is not on it either. A request asked in a chat with a live session has that session as its owner and is not on it, except in the coordinating agent's chat, which takes requests for every project. If a session writes a commitment and does nothing, the request leaves this list while the commitment is open, and the review of stuck requests has to find it.

### 3. Level-of-abstraction fit

Simplest sound route: one mark on the record the review already writes, and one filter on the route that already exists.

### Framework generality

The review of the owner's requests is the same for every framework.

### 4. Signal and authority

Code follows records and gives a signal; the coordinating agent decides. It gives no permission and starts nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the letter cannot be sent, the list stays at its route, and the next daily review sends it again. An agent without a coordinating agent has the list at that route. Stuck requests that have a session still go to that session, as before.

### 6. External surfaces

`GET /intent/requests?waiting=1` gives the list; each request shows since when it waits and whether it is late. One internal letter a day goes to the coordinating agent, with ids, project and days and never the words.

### 6b. Operator-surface quality

Nothing new to press, and nothing new for the owner to read.

### 7. Multi-machine posture

The review runs on the machine that leads. Its results reach the others as before.

### 8. Rollback cost

Revert the commit. The marks stay in the records and older code ignores them. LIVE: on with the installation.

### Conclusion

A request nobody has is now seen every day until somebody has it. Ten cases run the whole review: one line per request, the longest wait first, late after three days; the same request twice is one line; a session that is off during one review lists nothing; a session that starts later does not end the wait, an open commitment does, until it ends; a pause by the owner does; a request asked elsewhere belongs to the session in its project's conversation; one asked in the coordinating agent's chat is that agent's only when its project is; a project that got a new key is found again; a review that cannot read the projects changes nothing. Three cases cover the project of a request: one record that names its chat gives it, two give none, the coordinating agent's chat gives none, and a choice already made stays. One case checks where such a pause is read, one the route with its order and its readers, and one the running server.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added; the daily review that exists sends one letter more.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/unit/intent-alignment-wiring.test.ts, tests/integration/intent-alignment-routes.test.ts, tests/e2e/intent-alignment-alive.test.ts. Ten cases run the whole review: one line per request, the longest wait first, late after three days; the same request twice is one line; a session that is off during one review lists nothing; a session that starts later does not end the wait, an open commitment does, until it ends; a pause by the owner does; a request asked elsewhere belongs to the session in its project's conversation; one asked in the coordinating agent's chat is that agent's only when its project is; a project that got a new key is found again; a review that cannot read the projects changes nothing. Three cases cover the project of a request: one record that names its chat gives it, two give none, the coordinating agent's chat gives none, and a choice already made stays. One case checks where such a pause is read, one the route with its order and its readers, and one the running server.

### Seen before

- **Searched:** our records, the pull requests, the spec of the review and the code that finds a session for a request.
- **Found:** the review already sends stuck requests to their session, and it skips those without one.
- **Also found:** a project record gives its conversation as text, and the review only read numbers, so it never matched the two.
- **Changed:** the skipped requests now stand in one list for the coordinating agent, and the conversation of a project is read either way.

### Constitution check

One run, three points. The code stays as it is, for these reasons.

- **A second daily review before a request is listed costs an urgent one a day.** Without it, every request of a project whose session happens to restart during the review would be listed, and it would stay there. One day more is small beside three days on the list and beside no list at all, as today. A request with a passed due time is still shown as such in the owner's own list.
- **Without a coordinating agent the list is only at its route.** That is on purpose: such an agent already reads its open requests there, and a letter to nobody helps nobody.
- **A letter that failed is sent again without an end.** It isn't sent again. Each daily review writes one new letter from the records of that day, and none when the list is empty.

### Second-pass review

**Reviewer:** Constitutional Alignment

**Concur: PASS.** Read by a non-author on 28 December 2026, in several readings, the last one on the final code.

- The first reading said not yet: a finished commitment still kept a request off the list, and the session in the project's own conversation was not asked. Both were repaired.
- All commitments of a request are looked at; ended ones do not carry it, and one that cannot be read does.
- The card words were compared with the real route.
- One new case proved nothing as first written; it was repaired and is red on the old code, green on the new one.
- The first test run found what the readings had missed: a project record gives its conversation as text, and the code read only numbers. Repaired and read again.
- A request without a project gets one from a record only when exactly one record names its conversation, never in the coordinating agent's chat, and a choice already made is not replaced. Read and passed.
- No test and no type check was run by the reader; the rows decide that.

Tier 1. Runtime files: src/intentAlignment/IntentLedger.ts, src/intentAlignment/IntentRecords.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/intentAlignment/types.ts, src/server/AgentServer.ts, src/server/intentAlignmentRoutes.ts. Test files: tests/unit/intent-alignment-review.test.ts, tests/unit/intent-alignment-wiring.test.ts, tests/integration/intent-alignment-routes.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** A request of the owner can belong to a project that no session is working on. Nobody is told about it, so it waits without an end. The review found several such requests, and none of them had a card or a commitment.
- **Smallest change.** The daily review marks such requests, and the coordinating agent gets them as one list a day. The list can be read at the route that already gives the requests. A project record gives its conversation as text; the review now reads that too, for the session, the pause and a request without a project.
- **Left out on purpose.** No session is started, the owner gets no message, and there is no new page, job or setting.
- **Over-block.** A request can stay on the list although a new session is already working on it, until a card or a commitment carries it. The list then shows one line too many.
- **Under-block.** A request without a project is not on this list; its session is chosen by the rule that exists. A chat that two project records name gives a request no project. A request from a private conversation is not on it either. A request asked in a chat with a live session has that session as its owner and is not on it, except in the coordinating agent's chat, which takes requests for every project. If a session writes a commitment and does nothing, the request leaves this list while the commitment is open, and the review of stuck requests has to find it.
- **Failure.** If the letter cannot be sent, the list stays at its route, and the next daily review sends it again. An agent without a coordinating agent has the list at that route.
- **Does the server wait?** No. The list is made in the daily review, from records it has already read.
- **Layer and authority.** Code follows records and gives a signal; the coordinating agent decides. It gives no permission and starts nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review runs on the machine that leads. Its results reach the others as before.
- **External surfaces.** `GET /intent/requests?waiting=1` gives the list; each request shows since when it waits and whether it is late. One internal letter a day goes to the coordinating agent, with ids, project and days and never the words.
- **Rollback.** Revert the commit. The marks stay in the records and older code ignores them.

### Seen before

- **Searched:** our records, the pull requests, the spec of the review and the code that finds a session for a request.
- **Found:** the review already sends stuck requests to their session, and it skips those without one.
- **Also found:** a project record gives its conversation as text, and the review only read numbers, so it never matched the two.
- **Changed:** the skipped requests now stand in one list for the coordinating agent, and the conversation of a project is read either way.

### Constitution check

One run, three points. The code stays as it is, for these reasons.

- **A second daily review before a request is listed costs an urgent one a day.** Without it, every request of a project whose session happens to restart during the review would be listed, and it would stay there. One day more is small beside three days on the list and beside no list at all, as today. A request with a passed due time is still shown as such in the owner's own list.
- **Without a coordinating agent the list is only at its route.** That is on purpose: such an agent already reads its open requests there, and a letter to nobody helps nobody.
- **A letter that failed is sent again without an end.** It isn't sent again. Each daily review writes one new letter from the records of that day, and none when the list is empty.

### Framework generality

The review of the owner's requests is the same for every framework.

## Member: A notice leads to its conversation

- **Harm:** The page Notifications lists what the agent wanted to say while the phone was quiet. Almost every notice is about one conversation. The page showed the text and the time and offered only Mark read. To answer, the reader had to leave the page, open the list of conversations and look for the right one.
- **Smallest change:** Under the time of a notice stands one button that opens its conversation. It appears only when the conversation is on the list this reader already receives.
- **Left out on purpose:** The text of the notices, their order, Mark read, the choices what is pushed, and the warnings about computers stay as they are.

### Summary of the change

noticeLink in notifications.js makes one button for a notice whose conversation stands on the list of this reader, and nothing otherwise. The button is put in behind the time of the notice.

### Decision-point inventory

Which notices get a button? Those whose conversation this reader's own list holds. What is written on it? Open and the name, or Open the conversation when it has none. What does it do? It leads there and changes nothing.

### 1. Over-block

A notice about a conversation in a chat service other than Telegram has no button, because the stored notice does not say which conversation it was. The notice itself is shown as before.

### 2. Under-block

None known. The button is only a way to a page that the reader can already open.

### 3. Level-of-abstraction fit

Simplest sound route: The page, which already holds both answers. The server still decides which conversations a reader sees.

### Framework generality

The same for every framework: this is a page of the dashboard and does not touch a session.

### 4. Signal and authority

No decision is new. The button opens a conversation; the server checks there, as before, what this reader may read and write. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The links from a warning to a computer stand in the same file and are not touched. Mark read stays its own button: opening the conversation does not mark the notice as read.

### 6. External surfaces

The page Notifications of the dashboard.

### 6b. Operator-surface quality

On the page Notifications each notice has one more button, above Mark read: it opens the conversation the notice is about. The button only leads there; it sends nothing and marks nothing as read. Agent proposes, operator approves: nothing is decided on this page, and what a conversation asks is still answered inside it.

### 6c. Delight the user

A person who reads a notice is one tap away from the place where they can answer.

1. Clear visual hierarchy: the notice first, then its time, then the way into the conversation, then Mark read.
2. One obvious next action: Open, followed by the name of the conversation.
3. Calm spacing and type: one filled button and one outlined button, and a notice without a conversation looks as before.
4. No internal ids or raw formatting: a conversation without a name is called the conversation, never by its number.
5. On a phone the button is 44 pixels high and nothing runs over the edge of the screen.

The pictures show invented notices.

The notices on the page Notifications. Phone

- Before: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/before-1-notices-390.png

![Before: The notices on the page Notifications. Phone](shots/a-notice-leads-to-its-conversation/before-1-notices-390.png)

- After: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/after-1-notices-390.png

![After: The notices on the page Notifications. Phone](shots/a-notice-leads-to-its-conversation/after-1-notices-390.png)

The notices on the page Notifications. Computer

- Before: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/before-1-notices-1280.png

![Before: The notices on the page Notifications. Computer](shots/a-notice-leads-to-its-conversation/before-1-notices-1280.png)

- After: upgrades/side-effects/shots/a-notice-leads-to-its-conversation/after-1-notices-1280.png

![After: The notices on the page Notifications. Computer](shots/a-notice-leads-to-its-conversation/after-1-notices-1280.png)

### 7. Multi-machine posture

The list of conversations comes from the server and covers all computers of the agent that answer; the server has already left out what this reader may not see. A conversation that is not on it gets no button and no hint. If the list cannot be read, no button is shown at all.

### 8. Rollback cost

Reverting removes the buttons; the notices stay.

### Conclusion

Whoever reads a notice gets to its conversation with one tap. To be looked at after the installation: a real notice on the page opens its own conversation; reading only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored.

### Evidence pointers

tests/unit/console-notifications-partial.test.ts. To be looked at after the installation: a real notice on the page opens its own conversation; reading only.

### Seen before

- **Searched:** every place on the page that shows a notice. There is one, the list of notices; the opened tile shows the same list.
- **Reused:** the function that builds the address of a conversation on the other pages, the list of conversations that this page already reads for its names, and the shared rule for what counts as a name.
- **Notices of other chat services:** a stored notice names its conversation only by the number of a Telegram conversation. For another service nothing is stored that could be opened, so such a notice has no button, as before.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Channel parity.** A stored notice names its conversation by a number that only Telegram conversations have; for any other chat service nothing is stored that a button could open. The record now says so. The page guesses no conversation, and such a notice is shown as before.
- **Live proof.** The shipped page was opened in a real browser at phone and computer width, the button was clicked and the address of the conversation opened. The answers were invented, so that no real notice stands in a public picture. The record claims no more than that.
- **No deferrals.** Kept. Nothing of the change is put off. The look at a real notice after the installation has an owner and stands on their list outside this record.

### Second-pass review

**Reviewer:** Constitutional Alignment, a session that wrote the first patch but not this version, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 584afd1a; after the move onto the change before it, the difference was read again and the reading stands for head 2bb8d9cee779f6bb8e5ad9dcf610a5395e6dbd1f, carried without a changed line to 7c2e2f315e4fbe8cfec5e1d87ca7bcbd3f20a3ae.

1. A conversation that is not on the list of this reader gives no name, no button and no hint. Checked; the first patch showed that such a conversation exists, and this version does not.
2. A list that could not be read gives no button. Checked.
3. The button stands behind the time of the notice, the only small line directly in the card, for short and for long notices. Checked.
4. The server decides which conversations are on the list, as before. Checked.
5. **Pictures reviewed (c3-noticelink):** before-1-notices-390.png, after-1-notices-390.png, before-1-notices-1280.png, after-1-notices-1280.png, on 28 December 2026, opened by the reviewer, who approved all four.

Tier 1. Runtime file: dashboard/console/notifications.js. Test file: tests/unit/console-notifications-partial.test.ts.

- **Harm removed.** The page Notifications lists what the agent wanted to say while the phone was quiet. Almost every notice is about one conversation. The page showed the text and the time and offered only Mark read. To answer, the reader had to leave the page, open the list of conversations and look for the right one.
- **Smallest change.** Under the time of a notice stands one button that opens its conversation. It appears only when the conversation is on the list this reader already receives.
- **Left out on purpose.** The text of the notices, their order, Mark read, the choices what is pushed, and the warnings about computers stay as they are.
- **Over-block and under-block.** Which notice gets a button.
- **Failure.** If the list of conversations cannot be read, no notice has a button and the page works as before. If a conversation was deleted after the page was loaded, the page of conversations says so itself, as with any other link to it.
- **Does the server wait?** None is added. The page uses the answer it already asks for.
- **Layer and authority.** No decision is new. The button opens a conversation; the server checks there, as before, what this reader may read and write. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list of conversations comes from the server and covers all computers of the agent that answer; the server has already left out what this reader may not see. A conversation that is not on it gets no button and no hint. If the list cannot be read, no button is shown at all.
- **External surfaces.** The page Notifications of the dashboard.
- **Rollback.** Reverting removes the buttons; the notices stay.
- LIVE: on with the installation

### Seen before

- **Searched:** every place on the page that shows a notice. There is one, the list of notices; the opened tile shows the same list.
- **Reused:** the function that builds the address of a conversation on the other pages, the list of conversations that this page already reads for its names, and the shared rule for what counts as a name.
- **Notices of other chat services:** a stored notice names its conversation only by the number of a Telegram conversation. For another service nothing is stored that could be opened, so such a notice has no button, as before.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Channel parity.** A stored notice names its conversation by a number that only Telegram conversations have; for any other chat service nothing is stored that a button could open. The record now says so. The page guesses no conversation, and such a notice is shown as before.
- **Live proof.** The shipped page was opened in a real browser at phone and computer width, the button was clicked and the address of the conversation opened. The answers were invented, so that no real notice stands in a public picture. The record claims no more than that.
- **No deferrals.** Kept. Nothing of the change is put off. The look at a real notice after the installation has an owner and stands on their list outside this record.

### Framework generality

The same for every framework: this is a page of the dashboard and does not touch a session.

## Member: A feature with an open condition is not called ready

- **Harm:** the list of features looks only at measured numbers. A design can ask for more, for example that the operator reads a report first. Read on 28 December 2026: features with such a condition stood in the list as ready, and a decision for all agents was taken on that word.
- **Smallest change:** one optional field on an entry of the list that exists, one state for it, and one line on the page that exists. No new program, setting, service or question to a person.
- **Left out on purpose:** whether a feature is switched on is decided as before, by nobody else and at no other place. The numbers and their limits are not touched. The guide text of the agents stays as it is, because the answer of the list itself now carries the state, the reason and the place.

### Summary of the change

MaturationLadder.ts reads and checks the field and gives the state condition-open instead of ready-to-advance. MaturationLadderService.ts does not propose such an entry. maturationBoardRoutes.ts hands kind, reason and place on as plain values, because facts of another machine keep only those. The page model shows them.

### Decision-point inventory

Whether a feature counts as ready: its numbers as before, and now also that no condition is written in its entry for this step.

### 1. Over-block

A condition that has been met but is still in the file keeps a feature from being called ready. The page names it with its place, so it can be seen and taken out.

### 2. Under-block

A design with an open condition that nobody has entered is still called ready when its numbers are met, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the place that already decides whether a feature is called ready, so the report, the page and the proposal follow by themselves.

### Framework generality

Instar keeps a list of features that are switched on step by step. Each step has numbers to meet, and the list says when a feature is ready for the next one. The list does not depend on which program runs a session.

### 4. Signal and authority

None is added. The field can only hold back the word ready. It switches nothing on or off and asks nobody. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An earlier change made the daily report say who decides about each feature. This one adds what is still missing. Both read the same entry and do not overlap.

### 6. External surfaces

The feature list, its page and its daily report. One more state and up to three more text fields in the answer of the existing address.

### 6b. Operator-surface quality

The page has one more line in the opened entry of a feature, only where something is open. Agent proposes, operator approves: the page shows the condition and changes nothing; no button is added.

### 6c. Delight the user

The word ready can be trusted again, and what is missing stands beside it in one sentence.

1. Clear visual hierarchy: unchanged; the new line has the same form as its neighbours.
2. One obvious next action: read what is open; the place in the design stands behind it.
3. Calm spacing and type: no part of the page changes its place; entries without a condition look as before.
4. No internal ids or raw formatting: the sentence is written for people; the file and line of the design are its source.
5. Polish matched across surfaces: the console and the page of its own use the same code.

The pictures show both versions with invented features in a real browser on 28 December 2026. They do not show a live dashboard or a physical phone.

The feature page. Phone

- Before: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-390.png

![Before: The feature page. Phone](shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-390.png)

- After: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-390.png

![After: The feature page. Phone](shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-390.png)

The feature page. Computer

- Before: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-1280.png

![Before: The feature page. Computer](shots/a-feature-with-an-open-condition-is-not-called-ready/before-board-1280.png)

- After: upgrades/side-effects/shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-1280.png

![After: The feature page. Computer](shots/a-feature-with-an-open-condition-is-not-called-ready/after-board-1280.png)

### 7. Multi-machine posture

Each machine reads the list from its own installed version. The page puts the facts of all machines together; one with this version is enough for the condition to be shown. An older machine sends no condition and goes on calling the feature ready in its own answer.

### 8. Rollback cost

Reverting the commit removes the field and the eight conditions. Nothing is stored on a machine, so nothing is left over.

### Conclusion

Met numbers are one half. The other half stands in the design, and now the list reads both. To be looked at after the installation: the eight entries are read once on the list, none of them may be called ready, and one entry without the field must read as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A condition stays until a change takes it out of the file. The page shows it as long as it is there, and a test compares it with the design each time the tests run.

### Evidence pointers

tests/unit/MaturationLadder.test.ts, tests/unit/MaturationLadderService.test.ts, tests/unit/console-maturation-board.test.ts, tests/unit/feature-ladders-coverage.test.ts, tests/integration/maturation-board-route.test.ts. To be looked at after the installation: the eight entries are read once on the list, none of them may be called ready, and one entry without the field must read as before.

### Seen before

- **What one sees:** such a feature reads “Numbers met; a condition is still open” instead of “Has met its numbers; waiting on the review”, and one more line, “Still open”, says what is missing and where the design says so.
- **Two kinds only:** evidence is missing, or the operator has to decide. The second kind needs a sentence of the design in its own words; without it the entry is refused.
- **Eight entries carry a condition with this change.** Each was compared with its design. A ninth was dropped before the seal because its condition is met.
- **An entry without the field** behaves exactly as before.
- **The condition does not end by itself.** Whoever meets it takes the field out of the file in the change that carries the proof. If the design no longer contains the quoted sentence, a test says so.
- **Several machines:** a machine that knows of the condition goes before one that still has older facts.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named six points; all are answered here.

- **The field is a statement, not a proof.** True, and it works in one direction only: it can hold back the word ready, never give it. Today the list knows numbers and nothing else, so an open condition is never seen at all. The entry carries the place in the design, and the page shows it, so everybody can compare the two.
- **Somebody has to enter and remove a condition.** That is so. A condition is a sentence in a design, and whether it is met is a decision or a proof that no counter holds. The quoted sentence is compared with the design by a test, so a changed design is noticed. A condition that nobody entered stays invisible, as before; the paper names this as its limit.
- **A feature could stay away from the review.** It does not vanish. It stays in the list and in the daily report, with its numbers, its days and the open condition. Only the claim that it is ready is missing.
- **Only two kinds.** They answer the one question a reader has: does somebody have to bring evidence, or does the operator have to decide. A review by another session on complete evidence is missing evidence until its result is written down. A third kind can be added at one place when a design needs it.
- **An older machine still says ready in its own answer.** Until it is updated, yes. This change cannot alter a program that is already installed elsewhere. The page that joins all machines shows the condition as soon as one machine knows it, and the word ready switches nothing on by itself.
- **The look after the installation.** It confirms on a running agent what the cases already show on the real code. It is entered with its date in the list of looks that is worked through after an installation, so it is not left to memory.

### Second-pass review

**Reviewer:** echo-codex-builder-two, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on c0df400af752c12667e2a026f7a53334e8ad5e01

- The red head changes tests alone, and both heads have the same tests. Without the eight conditions the shipped list is exactly the one before.
- The design lines were compared, with the four quoted sentences for the operator.
- Earlier steps, the state for harm and the own local trial work as before.
- The page prefers the machine that knows the condition, in either order, and the three plain values pass the filter for facts of another machine.
- The guide lists only states an agent acts on, so leaving it alone fits.
- **Pictures reviewed (S2125):** before-board-390.png, after-board-390.png, before-board-1280.png, after-board-1280.png; opened by the reviewer, echo-codex-builder-two, not the author. Both widths go from three ready to one and keep two of two measurements.

Tier 1. Runtime file: src/monitoring/MaturationLadder.ts, src/monitoring/MaturationLadderService.ts, src/server/maturationBoardRoutes.ts, src/data/feature-ladders.json, dashboard/console/maturation-board-model.js, site/src/content/docs/features/maturation-ladder.md. Test file: tests/unit/MaturationLadder.test.ts, tests/unit/MaturationLadderService.test.ts, tests/unit/console-maturation-board.test.ts, tests/unit/feature-ladders-coverage.test.ts, tests/integration/maturation-board-route.test.ts.

- **Harm removed.** The list of features looks only at measured numbers. A design can ask for more, for example that the operator reads a report first. Read on 28 December 2026: features with such a condition stood in the list as ready, and a decision for all agents was taken on that word.
- **Smallest change.** One optional field on an entry of the list that exists, one state for it, and one line on the page that exists. No new program, setting, service or question to a person.
- **Left out on purpose.** Whether a feature is switched on is decided as before, by nobody else and at no other place. The numbers and their limits are not touched. The guide text of the agents stays as it is, because the answer of the list itself now carries the state, the reason and the place.
- **Over-block and under-block.** Over-block and under-block: which features count as ready.
- **Failure.** If the field is incomplete, the entry is refused by the check that reads the file, and the tests fail before a release. A page that gets no condition shows what it showed before.
- **Does the server wait?** Nobody waits. The list reads one more field from a file it reads already. No model is asked.
- **Layer and authority.** None is added. The field can only hold back the word ready. It switches nothing on or off and asks nobody. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the list from its own installed version. The page puts the facts of all machines together; one with this version is enough for the condition to be shown. An older machine sends no condition and goes on calling the feature ready in its own answer.
- **External surfaces.** The feature list, its page and its daily report. One more state and up to three more text fields in the answer of the existing address.
- **Rollback.** Reverting the commit removes the field and the eight conditions. Nothing is stored on a machine, so nothing is left over.
- LIVE: on with the installation

### Seen before

- **What one sees:** such a feature reads “Numbers met; a condition is still open” instead of “Has met its numbers; waiting on the review”, and one more line, “Still open”, says what is missing and where the design says so.
- **Two kinds only:** evidence is missing, or the operator has to decide. The second kind needs a sentence of the design in its own words; without it the entry is refused.
- **Eight entries carry a condition with this change.** Each was compared with its design. A ninth was dropped before the seal because its condition is met.
- **An entry without the field** behaves exactly as before.
- **The condition does not end by itself.** Whoever meets it takes the field out of the file in the change that carries the proof. If the design no longer contains the quoted sentence, a test says so.
- **Several machines:** a machine that knows of the condition goes before one that still has older facts.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named six points; all are answered here.

- **The field is a statement, not a proof.** True, and it works in one direction only: it can hold back the word ready, never give it. Today the list knows numbers and nothing else, so an open condition is never seen at all. The entry carries the place in the design, and the page shows it, so everybody can compare the two.
- **Somebody has to enter and remove a condition.** That is so. A condition is a sentence in a design, and whether it is met is a decision or a proof that no counter holds. The quoted sentence is compared with the design by a test, so a changed design is noticed. A condition that nobody entered stays invisible, as before; the paper names this as its limit.
- **A feature could stay away from the review.** It does not vanish. It stays in the list and in the daily report, with its numbers, its days and the open condition. Only the claim that it is ready is missing.
- **Only two kinds.** They answer the one question a reader has: does somebody have to bring evidence, or does the operator have to decide. A review by another session on complete evidence is missing evidence until its result is written down. A third kind can be added at one place when a design needs it.
- **An older machine still says ready in its own answer.** Until it is updated, yes. This change cannot alter a program that is already installed elsewhere. The page that joins all machines shows the condition as soon as one machine knows it, and the word ready switches nothing on by itself.
- **The look after the installation.** It confirms on a running agent what the cases already show on the real code. It is entered with its date in the list of looks that is worked through after an installation, so it is not left to memory.

### Framework generality

Instar keeps a list of features that are switched on step by step. Each step has numbers to meet, and the list says when a feature is ready for the next one. The list does not depend on which program runs a session.
